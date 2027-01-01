import csv
import io
import json
import time
from datetime import datetime
from typing import List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import and_, case, func, or_
from sqlalchemy.orm import Session, joinedload

from ..auth import get_current_admin
from ..database import get_db
from ..models import Example, KanjiInfo, User, Word, WordStroke
from ..furigana import ruby_otomatis
from ..verb_classifier import lengkapi_jenis
from ..jenis_kata import JENIS, ke_key, ke_label

router = APIRouter()

VALID_JLPT = {"N5", "N4", "N3", "N2", "N1", "Umum"}
JLPT_EASINESS = {"N5": 5, "N4": 4, "N3": 3, "N2": 2, "N1": 1, "Umum": 0}

POS_KEYWORDS = {
    "noun": ["benda", "noun", "meishi"],
    "adj-i": ["sifat-i", "sifat - i", "i-adj", "keiyoushi"],
    "adj-na": ["sifat-na", "sifat - na", "na-adj"],
    "verb-1": ["gol 1", "gol. 1", "golongan 1", "kel 1", "kelompok 1", "godan", "grup 1"],
    "verb-2": ["gol 2", "gol. 2", "golongan 2", "kel 2", "kelompok 2", "ichidan", "grup 2"],
    "verb-3": ["gol 3", "gol. 3", "golongan 3", "kel 3", "kelompok 3", "irregular", "grup 3"],
    "jidoshi": ["jidoshi", "jidoushi", "intransitif", "intransitive", "自動詞"],
    "tadoshi": ["tadoshi", "tadoushi", "transitif", "transitive", "他動詞"],
}

SORT_OPTIONS = {"newest", "az", "level", "strokes"}

# --- Cache TTL ringan di memori proses (cocok untuk single-worker Uvicorn) ---
_TOTAL_CACHE: dict[tuple, tuple[float, int]] = {}
_KANJI_INDEX_CACHE: tuple[float, dict] | None = None
_TOTAL_TTL_SEC = 60.0
_KANJI_TTL_SEC = 600.0


def _get_cached_total(key: tuple) -> Optional[int]:
    entry = _TOTAL_CACHE.get(key)
    if not entry:
        return None
    expires_at, value = entry
    if time.monotonic() > expires_at:
        _TOTAL_CACHE.pop(key, None)
        return None
    return value


def _set_cached_total(key: tuple, value: int) -> None:
    if len(_TOTAL_CACHE) > 2000:
        _TOTAL_CACHE.clear()
    _TOTAL_CACHE[key] = (time.monotonic() + _TOTAL_TTL_SEC, value)


def invalidate_words_cache() -> None:
    """Dipanggil saat admin menambah/mengubah/menghapus/mengimpor kosakata."""
    global _KANJI_INDEX_CACHE
    _TOTAL_CACHE.clear()
    _KANJI_INDEX_CACHE = None


# --- Pydantic Schemas ---
class ExampleSchema(BaseModel):
    id: Optional[int] = None
    sentence_jp: str
    sentence_romaji: Optional[str] = None
    sentence_id: str
    sentence_ruby: Optional[List[List[str]]] = None

    @field_validator("sentence_ruby", mode="before")
    @classmethod
    def _uraikan_ruby(cls, nilai):
        if isinstance(nilai, str):
            try:
                hasil = json.loads(nilai)
                return hasil if isinstance(hasil, list) else None
            except ValueError:
                return None
        return nilai

    class Config:
        from_attributes = True


class WordCreateUpdate(BaseModel):
    kanji: Optional[str] = None
    kana: str
    romaji: str
    meaning_id: str
    part_of_speech: Optional[str] = None
    jlpt_level: str = "Umum"
    examples: List[ExampleSchema] = []


class WordResponse(BaseModel):
    id: int
    kanji: Optional[str]
    kana: str
    romaji: str
    meaning_id: str
    part_of_speech: Optional[str]
    jlpt_level: str
    examples: List[ExampleSchema] = []
    jumlah_contoh: int = 0

    class Config:
        from_attributes = True


class ContohHalamanResponse(BaseModel):
    word_id: int
    total: int
    page: int
    limit: int
    total_pages: int
    items: List[ExampleSchema] = []


class PaginatedWordsResponse(BaseModel):
    total: int
    page: int
    limit: int
    items: List[WordResponse]


class KanjiGroupItem(BaseModel):
    kanji: str
    count: int
    arti: Optional[str] = None
    onyomi: List[str] = []
    kunyomi: List[str] = []
    jlpt_level: str = "Umum"
    stroke_count: Optional[int] = None


class KanjiIndexResponse(BaseModel):
    total_kanji: int
    total_words_with_kanji: int
    items: List[KanjiGroupItem]


class KanjiWordsResponse(BaseModel):
    kanji: str
    total: int
    items: List[WordResponse]


def _kata_ringkas(db: Session, kata_kata: List[Word]) -> List[dict]:
    ids = [w.id for w in kata_kata]
    if not ids:
        return []
    jumlah = dict(
        db.query(Example.word_id, func.count(Example.id))
        .filter(Example.word_id.in_(ids))
        .group_by(Example.word_id)
        .all()
    )
    contoh_pertama = dict(
        db.query(Example.word_id, func.min(Example.id))
        .filter(Example.word_id.in_(ids))
        .group_by(Example.word_id)
        .all()
    )
    utama = {}
    if contoh_pertama:
        for ex in db.query(Example).filter(Example.id.in_(list(contoh_pertama.values()))).all():
            utama[ex.id] = ex
    hasil = []
    for w in kata_kata:
        ex_id = contoh_pertama.get(w.id)
        contoh = utama.get(ex_id) if ex_id else None
        hasil.append(
            {
                "id": w.id,
                "kanji": w.kanji,
                "kana": w.kana,
                "romaji": w.romaji,
                "meaning_id": w.meaning_id,
                "part_of_speech": w.part_of_speech,
                "jlpt_level": w.jlpt_level,
                "examples": [contoh] if contoh else [],
                "jumlah_contoh": int(jumlah.get(w.id, 0)),
            }
        )
    return hasil


def _kata_lengkap(word: Word) -> dict:
    contoh = sorted(word.examples, key=lambda e: e.id or 0)
    return {
        "id": word.id,
        "kanji": word.kanji,
        "kana": word.kana,
        "romaji": word.romaji,
        "meaning_id": word.meaning_id,
        "part_of_speech": word.part_of_speech,
        "jlpt_level": word.jlpt_level,
        "examples": contoh,
        "jumlah_contoh": len(contoh),
    }


def is_kanji_char(char: str) -> bool:
    code = ord(char)
    return 0x4E00 <= code <= 0x9FFF or 0x3400 <= code <= 0x4DBF


def _filter_jenis(query, jenis: Optional[str]):
    if not jenis or not jenis.strip():
        return query
    if jenis.strip().lower() == "lainnya":
        return query.filter(
            or_(
                Word.part_of_speech.is_(None),
                Word.part_of_speech == "",
                ~Word.part_of_speech.in_(list(JENIS.values())),
            )
        )
    kunci = ke_key(jenis)
    label = JENIS[kunci] if kunci else jenis.strip()
    return query.filter(Word.part_of_speech == label)


def _escape_like(value: str) -> str:
    return value.replace("!", "!!").replace("%", "!%").replace("_", "!_")


@router.get("/", response_model=PaginatedWordsResponse)
def search_words(
    q: Optional[str] = Query(None, description="Cari Kanji, Kana, Romaji, atau Arti"),
    jlpt: Optional[str] = Query(None, description="Filter level: N5, N4, N3, N2, N1, Umum"),
    pos: Optional[str] = Query(
        None,
        description="Filter jenis kata: noun, adj-i, adj-na, verb-1, verb-2, verb-3, jidoshi, tadoshi",
    ),
    jenis: Optional[str] = Query(
        None,
        description="Filter jenis kosakata kanonik (benda, sifat-i, sifat-na, kerja-1, kerja-2, kerja-3, jidoshi, tadoshi) atau 'lainnya'",
    ),
    sort: str = Query("newest", description="Urutan: newest, az, level, strokes"),
    strokes_min: Optional[int] = Query(None, ge=1, le=40, description="Goresan minimal"),
    strokes_max: Optional[int] = Query(None, ge=1, le=40, description="Goresan maksimal"),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
):
    query = db.query(Word)

    urut_relevansi = None
    if q and q.strip():
        kata = q.strip()
        pola_literal = _escape_like(kata)
        prefix = f"{pola_literal}%"
        keyword = f"%{pola_literal}%"
        kecil = kata.lower()
        hiragana = "".join(
            chr(ord(char) - 0x60) if "\u30a1" <= char <= "\u30f6" else char
            for char in kata
        )
        kana_terms = {kata, hiragana}
        katakana = "".join(
            chr(ord(char) + 0x60) if "\u3041" <= char <= "\u3096" else char
            for char in kata
        )
        kana_terms.add(katakana)
        kana_filters = [
            Word.kana.ilike(f"%{_escape_like(term)}%", escape="!")
            for term in kana_terms
        ]
        fields = (Word.kanji, Word.romaji, Word.meaning_id)
        exact_fields = (Word.kanji, Word.kana, Word.romaji)
        prefix_fields = (Word.kanji, Word.kana, Word.romaji)

        query = query.filter(
            or_(
                *[
                    field.ilike(keyword, escape="!")
                    for field in fields
                ],
                *kana_filters,
                and_(*[
                    Word.meaning_id.ilike(
                        f"%{_escape_like(token)}%",
                        escape="!",
                    )
                    for token in kata.split()
                ]),
            )
        )
        persis_kata = or_(*[field.ilike(kecil, escape="!") for field in exact_fields])
        awalan_kata = or_(
            *[field.ilike(prefix, escape="!") for field in prefix_fields],
            *[Word.kana.ilike(f"{_escape_like(term)}%", escape="!") for term in kana_terms],
        )
        urut_relevansi = case(
            (persis_kata, 0),
            (awalan_kata, 1),
            (Word.meaning_id.ilike(kecil, escape="!"), 2),
            (Word.meaning_id.ilike(prefix, escape="!"), 3),
            else_=4,
        )

    if jlpt and jlpt in VALID_JLPT:
        query = query.filter(Word.jlpt_level == jlpt)

    if pos and pos in POS_KEYWORDS:
        query = query.filter(
            or_(*[Word.part_of_speech.ilike(f"%{kw}%") for kw in POS_KEYWORDS[pos]])
        )

    query = _filter_jenis(query, jenis)

    needs_strokes = bool(strokes_min or strokes_max) or sort == "strokes"
    if needs_strokes:
        query = query.outerjoin(WordStroke, WordStroke.word_id == Word.id)
        if strokes_min:
            query = query.filter(WordStroke.strokes >= strokes_min)
        if strokes_max:
            query = query.filter(WordStroke.strokes <= strokes_max)

    cache_key = (
        (q or "").strip().lower(),
        jlpt if jlpt in VALID_JLPT else "",
        pos if pos in POS_KEYWORDS else "",
        (jenis or "").strip().lower(),
        strokes_min,
        strokes_max,
    )
    cached_total = _get_cached_total(cache_key)
    if cached_total is not None:
        total = cached_total
    else:
        total = query.count()
        _set_cached_total(cache_key, total)

    offset = (page - 1) * limit

    if sort == "az":
        query = query.order_by(Word.romaji.asc(), Word.id.asc())
    elif sort == "level":
        query = query.order_by(Word.jlpt_level.asc(), Word.kana.asc())
    elif sort == "strokes":
        query = query.order_by(func.coalesce(WordStroke.strokes, 999).asc(), Word.romaji.asc())
    elif urut_relevansi is not None:
        query = query.order_by(urut_relevansi.asc(), Word.id.desc())
    else:
        query = query.order_by(Word.id.desc())

    items = query.offset(offset).limit(limit).all()

    return {
        "total": total,
        "page": page,
        "limit": limit,
        "items": _kata_ringkas(db, items),
    }


@router.get("/admin/template-csv")
def download_csv_template():
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow([
        "kanji",
        "kana",
        "romaji",
        "meaning_id",
        "part_of_speech",
        "jenis",
        "jlpt_level",
        "example_jp",
        "example_romaji",
        "example_id",
    ])
    writer.writerow([
        "食べる",
        "たべる",
        "taberu",
        "makan",
        "Kata Kerja (Gol 2)",
        "Kata Kerja Gol. 2",
        "N5",
        "朝ごはんを食べます。",
        "Asagohan o tabemasu.",
        "Saya makan sarapan.",
    ])

    csv_bytes = ("\ufeff" + output.getvalue()).encode("utf-8")
    return StreamingResponse(
        io.BytesIO(csv_bytes),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": "attachment; filename=template_kamus_jepang.csv"},
    )


@router.get("/admin/export-csv")
def export_words_csv(
    q: Optional[str] = Query(None),
    jlpt: Optional[str] = Query(None),
    pos: Optional[str] = Query(None),
    jenis: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    query = db.query(Word).options(joinedload(Word.examples))

    if q and q.strip():
        keyword = f"%{q.strip()}%"
        query = query.filter(
            or_(
                Word.kanji.ilike(keyword),
                Word.kana.ilike(keyword),
                Word.romaji.ilike(keyword),
                Word.meaning_id.ilike(keyword),
            )
        )

    if jlpt and jlpt in VALID_JLPT:
        query = query.filter(Word.jlpt_level == jlpt)

    if pos and pos in POS_KEYWORDS:
        query = query.filter(
            or_(*[Word.part_of_speech.ilike(f"%{kw}%") for kw in POS_KEYWORDS[pos]])
        )

    query = _filter_jenis(query, jenis)
    words = query.order_by(Word.id.asc()).all()

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow([
        "kanji",
        "kana",
        "romaji",
        "meaning_id",
        "part_of_speech",
        "jenis",
        "jlpt_level",
        "example_jp",
        "example_romaji",
        "example_id",
    ])

    contoh_total = 0
    for word in words:
        contoh = word.examples or []
        if not contoh:
            writer.writerow([
                word.kanji or "",
                word.kana,
                word.romaji,
                word.meaning_id,
                word.part_of_speech or "",
                ke_key(word.part_of_speech) or "",
                word.jlpt_level,
                "",
                "",
                "",
            ])
            continue

        for example in contoh:
            contoh_total += 1
            writer.writerow([
                word.kanji or "",
                word.kana,
                word.romaji,
                word.meaning_id,
                word.part_of_speech or "",
                ke_key(word.part_of_speech) or "",
                word.jlpt_level,
                example.sentence_jp,
                example.sentence_romaji or "",
                example.sentence_id,
            ])

    csv_bytes = ("\ufeff" + output.getvalue()).encode("utf-8")
    nama_berkas = f"kamus-jepang-{datetime.now().strftime('%Y%m%d-%H%M')}.csv"

    return StreamingResponse(
        io.BytesIO(csv_bytes),
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": f"attachment; filename={nama_berkas}",
            "X-Total-Words": str(len(words)),
            "X-Total-Examples": str(contoh_total),
        },
    )


@router.get("/kanji-index", response_model=KanjiIndexResponse)
def kanji_index(db: Session = Depends(get_db)):
    global _KANJI_INDEX_CACHE
    now = time.monotonic()
    if _KANJI_INDEX_CACHE and now <= _KANJI_INDEX_CACHE[0]:
        return _KANJI_INDEX_CACHE[1]

    rows = (
        db.query(Word.kanji, Word.jlpt_level)
        .filter(Word.kanji.isnot(None), Word.kanji != "")
        .all()
    )

    counter: dict[str, int] = {}
    levels: dict[str, str] = {}
    words_with_kanji = 0

    for kanji_value, word_level in rows:
        chars = {c for c in (kanji_value or "") if is_kanji_char(c)}
        if not chars:
            continue
        words_with_kanji += 1
        normalized_level = (word_level or "Umum").strip().upper()
        level = normalized_level if normalized_level in VALID_JLPT else "Umum"
        for char in chars:
            counter[char] = counter.get(char, 0) + 1
            current_level = levels.get(char, "Umum")
            if JLPT_EASINESS[level] > JLPT_EASINESS[current_level]:
                levels[char] = level

    info_kanji = {info.kanji: info for info in db.query(KanjiInfo).all()}

    def _bacaan(teks: Optional[str]) -> List[str]:
        return [b.strip() for b in (teks or "").split(",") if b.strip()]

    items = []
    for k, c in sorted(counter.items(), key=lambda kv: (-kv[1], kv[0])):
        info = info_kanji.get(k)
        items.append(
            {
                "kanji": k,
                "count": c,
                "arti": (info.arti_id or info.arti_en) if info else None,
                "onyomi": _bacaan(info.onyomi) if info else [],
                "kunyomi": _bacaan(info.kunyomi) if info else [],
                "jlpt_level": levels.get(k, "Umum"),
                "stroke_count": info.stroke_count if info else None,
            }
        )

    result = {
        "total_kanji": len(items),
        "total_words_with_kanji": words_with_kanji,
        "items": items,
    }
    _KANJI_INDEX_CACHE = (now + _KANJI_TTL_SEC, result)
    return result


@router.get("/kanji/{kanji_char}", response_model=KanjiWordsResponse)
def words_by_kanji(kanji_char: str, db: Session = Depends(get_db)):
    char = (kanji_char or "").strip()
    if len(char) != 1 or not is_kanji_char(char):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Parameter harus berupa satu karakter kanji.",
        )

    words = (
        db.query(Word)
        .filter(Word.kanji.like(f"%{char}%"))
        .order_by(Word.id.desc())
        .all()
    )
    return {"kanji": char, "total": len(words), "items": _kata_ringkas(db, words)}


@router.get("/{word_id}", response_model=WordResponse)
def get_word_detail(word_id: int, db: Session = Depends(get_db)):
    word = (
        db.query(Word)
        .options(joinedload(Word.examples))
        .filter(Word.id == word_id)
        .first()
    )
    if not word:
        raise HTTPException(status_code=404, detail="Kosakata tidak ditemukan")
    return _kata_lengkap(word)


@router.get("/{word_id}/examples", response_model=ContohHalamanResponse)
def contoh_kalimat_kata(
    word_id: int,
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=50),
    db: Session = Depends(get_db),
):
    word = db.query(Word).filter(Word.id == word_id).first()
    if not word:
        raise HTTPException(status_code=404, detail="Kosakata tidak ditemukan")

    query = db.query(Example).filter(Example.word_id == word_id)
    total = query.count()
    total_pages = max(1, (total + limit - 1) // limit)
    items = (
        query.order_by(Example.id.asc())
        .offset((page - 1) * limit)
        .limit(limit)
        .all()
    )
    return {
        "word_id": word_id,
        "total": total,
        "page": page,
        "limit": limit,
        "total_pages": total_pages,
        "items": items,
    }


@router.post("/admin/import-csv")
async def import_words_csv(
    file: UploadFile = File(...),
    default_jenis: Optional[str] = Form(None),
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    if not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Format file wajib .csv (UTF-8)")

    raw_bytes = await file.read()
    try:
        decoded_text = raw_bytes.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise HTTPException(status_code=400, detail="Encoding file tidak valid. Simpan CSV UTF-8.")

    reader = csv.DictReader(io.StringIO(decoded_text))
    required_cols = {"kana", "romaji", "meaning_id"}
    if not reader.fieldnames or not required_cols.issubset(set(reader.fieldnames)):
        raise HTTPException(
            status_code=400,
            detail=f"Header CSV wajib memiliki kolom minimal: {', '.join(required_cols)}",
        )

    label_default = None
    if default_jenis and default_jenis.strip():
        kunci_default = ke_key(default_jenis)
        if not kunci_default:
            raise HTTPException(status_code=400, detail="Jenis bawaan tidak dikenal.")
        label_default = JENIS[kunci_default]

    processed_count = 0
    skipped_rows = []
    auto_golongan = 0
    per_jenis = {kunci: 0 for kunci in JENIS}
    per_jenis["lainnya"] = 0

    for row_num, row in enumerate(reader, start=2):
        kana = (row.get("kana") or "").strip()
        romaji = (row.get("romaji") or "").strip()
        meaning_id = (row.get("meaning_id") or "").strip()
        if not kana or not romaji or not meaning_id:
            skipped_rows.append(row_num)
            continue

        kanji = (row.get("kanji") or "").strip()
        nilai_jenis = (row.get("jenis") or "").strip() or None
        label_jenis = ke_label(nilai_jenis)
        pos_awal = (row.get("part_of_speech") or "").strip() or None

        if label_jenis:
            part_of_speech = label_jenis
        elif label_default:
            part_of_speech = label_default
        else:
            part_of_speech = lengkapi_jenis(pos_awal, kanji, kana)
            if part_of_speech != pos_awal and part_of_speech in (
                "Kata Kerja (Gol 1)",
                "Kata Kerja (Gol 2)",
                "Kata Kerja (Gol 3)",
            ):
                auto_golongan += 1

        kunci_baris = ke_key(part_of_speech)
        per_jenis[kunci_baris if kunci_baris else "lainnya"] += 1

        raw_jlpt = (row.get("jlpt_level") or "Umum").strip().upper()
        jlpt_level = raw_jlpt if raw_jlpt in VALID_JLPT else "Umum"

        word_obj = db.query(Word).filter(Word.kanji == kanji, Word.kana == kana).first()
        if word_obj:
            word_obj.romaji = romaji
            word_obj.meaning_id = meaning_id
            word_obj.part_of_speech = part_of_speech
            word_obj.jlpt_level = jlpt_level
        else:
            word_obj = Word(
                kanji=kanji,
                kana=kana,
                romaji=romaji,
                meaning_id=meaning_id,
                part_of_speech=part_of_speech,
                jlpt_level=jlpt_level,
            )
            db.add(word_obj)

        db.flush()

        example_jp = (row.get("example_jp") or "").strip()
        example_romaji = (row.get("example_romaji") or "").strip() or None
        example_id = (row.get("example_id") or "").strip()

        if word_obj and example_jp and example_id:
            existing_ex = (
                db.query(Example)
                .filter(Example.word_id == word_obj.id, Example.sentence_jp == example_jp)
                .first()
            )
            if not existing_ex:
                db.add(
                    Example(
                        word_id=word_obj.id,
                        sentence_jp=example_jp,
                        sentence_romaji=example_romaji,
                        sentence_id=example_id,
                        sentence_ruby=ruby_otomatis(example_jp),
                    )
                )
            elif not existing_ex.sentence_ruby:
                existing_ex.sentence_ruby = ruby_otomatis(example_jp)

        processed_count += 1

    db.commit()
    invalidate_words_cache()

    return {
        "message": f"Berhasil memproses {processed_count} kosakata.",
        "processed": processed_count,
        "skipped_rows": skipped_rows,
        "auto_grouped": auto_golongan,
        "per_jenis": per_jenis,
        "jenis_default": label_default,
    }


@router.post("/", response_model=WordResponse, status_code=status.HTTP_201_CREATED)
def create_word(
    payload: WordCreateUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    kanji_val = (payload.kanji or "").strip()
    existing = (
        db.query(Word)
        .filter(Word.kanji == kanji_val, Word.kana == payload.kana.strip())
        .first()
    )
    if existing:
        raise HTTPException(status_code=400, detail="Kosakata dengan Kanji dan Kana tersebut sudah ada.")

    new_word = Word(
        kanji=kanji_val,
        kana=payload.kana.strip(),
        romaji=payload.romaji.strip(),
        meaning_id=payload.meaning_id.strip(),
        part_of_speech=payload.part_of_speech,
        jlpt_level=payload.jlpt_level if payload.jlpt_level in VALID_JLPT else "Umum",
    )
    db.add(new_word)
    db.flush()

    for ex in payload.examples:
        db.add(
            Example(
                word_id=new_word.id,
                sentence_jp=ex.sentence_jp,
                sentence_romaji=ex.sentence_romaji,
                sentence_id=ex.sentence_id,
                sentence_ruby=ruby_otomatis(ex.sentence_jp),
            )
        )

    db.commit()
    db.refresh(new_word)
    invalidate_words_cache()
    return _kata_lengkap(new_word)


@router.put("/{word_id}", response_model=WordResponse)
def update_word(
    word_id: int,
    payload: WordCreateUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    word = db.query(Word).filter(Word.id == word_id).first()
    if not word:
        raise HTTPException(status_code=404, detail="Kosakata tidak ditemukan")

    word.kanji = (payload.kanji or "").strip()
    word.kana = payload.kana.strip()
    word.romaji = payload.romaji.strip()
    word.meaning_id = payload.meaning_id.strip()
    word.part_of_speech = payload.part_of_speech
    word.jlpt_level = payload.jlpt_level if payload.jlpt_level in VALID_JLPT else "Umum"

    if payload.examples is not None:
        db.query(Example).filter(Example.word_id == word.id).delete()
        for ex in payload.examples:
            db.add(
                Example(
                    word_id=word.id,
                    sentence_jp=ex.sentence_jp,
                    sentence_romaji=ex.sentence_romaji,
                    sentence_id=ex.sentence_id,
                    sentence_ruby=ruby_otomatis(ex.sentence_jp),
                )
            )

    db.commit()
    db.refresh(word)
    invalidate_words_cache()
    return _kata_lengkap(word)


class JenisKataUpdate(BaseModel):
    jenis: str


@router.patch("/{word_id}/jenis", response_model=WordResponse)
def ubah_jenis_kata(
    word_id: int,
    payload: JenisKataUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    label = ke_label(payload.jenis)
    if not label:
        raise HTTPException(status_code=400, detail=f"Jenis kosakata '{payload.jenis}' tidak dikenal.")

    word = db.query(Word).filter(Word.id == word_id).first()
    if not word:
        raise HTTPException(status_code=404, detail="Kosakata tidak ditemukan")

    word.part_of_speech = label
    db.commit()
    db.refresh(word)
    invalidate_words_cache()
    return word


class HapusMassalRequest(BaseModel):
    word_ids: List[int] = Field(min_length=1, max_length=1000)


@router.post("/admin/batch-delete")
def hapus_kosakata_massal(
    payload: HapusMassalRequest,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    kata = db.query(Word).filter(Word.id.in_(payload.word_ids)).all()
    if not kata:
        raise HTTPException(status_code=404, detail="Kosakata tidak ditemukan")

    jumlah = len(kata)
    for w in kata:
        db.delete(w)
    db.commit()
    invalidate_words_cache()

    return {
        "message": f"{jumlah} kosakata berhasil dihapus",
        "deleted": jumlah,
        "missing": len(payload.word_ids) - jumlah,
    }


@router.delete("/{word_id}")
def delete_word(
    word_id: int,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    word = db.query(Word).filter(Word.id == word_id).first()
    if not word:
        raise HTTPException(status_code=404, detail="Kosakata tidak ditemukan")

    db.delete(word)
    db.commit()
    invalidate_words_cache()
    return {"message": f"Kosakata '{word.kana}' berhasil dihapus"}