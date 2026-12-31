import csv
import io
import json
from datetime import datetime
from typing import List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import case, func, or_
from sqlalchemy.orm import Session, joinedload

from ..auth import get_current_admin
from ..database import get_db
from ..models import Example, KanjiInfo, User, Word, WordStroke
from ..furigana import ruby_otomatis
from ..verb_classifier import lengkapi_jenis
from ..jenis_kata import JENIS, ke_key, ke_label

router = APIRouter()

VALID_JLPT = {"N5", "N4", "N3", "N2", "N1", "Umum"}

# Pemetaan jenis kata -> kata kunci pada kolom part_of_speech.
# Dipakai agar filter berjalan di server (akurat untuk semua halaman, bukan hanya yang tampil).
POS_KEYWORDS = {
    "noun": ["benda", "noun", "meishi"],
    "adj-i": ["sifat-i", "sifat - i", "i-adj", "keiyoushi"],
    "adj-na": ["sifat-na", "sifat - na", "na-adj"],
    "verb-1": ["gol 1", "gol. 1", "golongan 1", "kel 1", "kelompok 1", "godan", "grup 1"],
    "verb-2": ["gol 2", "gol. 2", "golongan 2", "kel 2", "kelompok 2", "ichidan", "grup 2"],
    "verb-3": ["gol 3", "gol. 3", "golongan 3", "kel 3", "kelompok 3", "irregular", "grup 3"],
    # Ejaan data bisa "Jidoushi"/"Tadoushi" (pakai u) — sertakan kedua bentuk
    "jidoshi": ["jidoshi", "jidoushi", "intransitif", "intransitive", "自動詞"],
    "tadoshi": ["tadoshi", "tadoushi", "transitif", "transitive", "他動詞"],
}

SORT_OPTIONS = {"newest", "az", "level", "strokes"}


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
    """Serialisasi kata untuk daftar/pencarian: 1 contoh utama + jumlah_contoh total.

    Dengan ~25 contoh per kata, mengirim semua contoh pada daftar 20 kata akan membuat
    respons sangat besar; contoh lainnya diambil lewat GET /api/words/{id}/examples.
    """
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
    """Satu kata dengan SEMUA contoh kalimat (untuk detail / hasil tambah-ubah)."""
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
    """True bila karakter berada di blok Kanji (CJK Unified Ideographs)."""
    code = ord(char)
    return 0x4E00 <= code <= 0x9FFF or 0x3400 <= code <= 0x4DBF


# ==========================================
# ENDPOINT PUBLIK / USER (PENCARIAN & DETAIL)
# ==========================================


def _filter_jenis(query, jenis: Optional[str]):
    """Filter kolom part_of_speech untuk filter jenis kosakata di panel admin.

    jenis bisa berupa kunci kanonik ('benda', 'kerja-1'), alias ('godan'), label
    ('Kata Kerja (Gol 1)'), atau 'lainnya' (semua di luar 8 jenis kanonik).
    """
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
        keyword = f"%{kata}%"
        query = query.filter(
            or_(
                Word.kanji.ilike(keyword),
                Word.kana.ilike(keyword),
                Word.romaji.ilike(keyword),
                Word.meaning_id.ilike(keyword),
            )
        )
        # Urutan relevansi (paling atas = paling sesuai kata yang dicari):
        # 0 kata persis · 1 awalan kanji/kana/romaji · 2 arti persis ·
        # 3 awalan arti · 4 mengandung di tengah kata · 5 mengandung di arti
        kecil = kata.lower()
        persis_kata = or_(
            func.lower(func.coalesce(Word.kanji, "")) == kecil,
            func.lower(Word.kana) == kecil,
            func.lower(Word.romaji) == kecil,
        )
        awalan_kata = or_(
            Word.kanji.ilike(f"{kata}%"),
            Word.kana.ilike(f"{kata}%"),
            Word.romaji.ilike(f"{kata}%"),
        )
        mengandung_kata = or_(
            Word.kanji.ilike(keyword),
            Word.kana.ilike(keyword),
            Word.romaji.ilike(keyword),
        )
        urut_relevansi = case(
            (persis_kata, 0),
            (awalan_kata, 1),
            (func.lower(Word.meaning_id) == kecil, 2),
            (Word.meaning_id.ilike(f"{kata}%"), 3),
            (mengandung_kata, 4),
            else_=5,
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

    total = query.count()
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
    """Mengunduh file template CSV siap pakai untuk Admin."""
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

    # Tambahkan BOM UTF-8 agar tidak berantakan jika dibuka langsung di Microsoft Excel
    csv_bytes = ("\ufeff" + output.getvalue()).encode("utf-8")
    return StreamingResponse(
        io.BytesIO(csv_bytes),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": "attachment; filename=template_kamus_jepang.csv"},
    )


@router.get("/admin/export-csv")
def export_words_csv(
    q: Optional[str] = Query(None, description="Filter pencarian (opsional)"),
    jlpt: Optional[str] = Query(None, description="Filter level JLPT (opsional)"),
    pos: Optional[str] = Query(None, description="Filter jenis kata (opsional)"),
    jenis: Optional[str] = Query(None, description="Filter jenis kosakata kanonik / 'lainnya' (opsional)"),
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    """Ekspor kamus ke CSV dengan format yang sama seperti template import.

    Hasilnya bisa langsung diunggah kembali lewat Import CSV — kata yang sudah ada
    akan diperbarui, contoh kalimat tidak terduplikasi.
    """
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
    writer.writerow(
        [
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
        ]
    )

    contoh_total = 0
    for word in words:
        contoh = word.examples or []
        if not contoh:
            # Kata tanpa contoh tetap diekspor (kolom contoh dikosongkan)
            writer.writerow(
                [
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
                ]
            )
            continue

        # Satu baris per contoh kalimat: importer akan upsert kata yang sama
        # dan menambahkan contohnya, jadi seluruh contoh ikut tersimpan.
        for example in contoh:
            contoh_total += 1
            writer.writerow(
                [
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
                ]
            )

    # BOM UTF-8 supaya rapi saat dibuka langsung di Excel (importer sudah menanganinya)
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
    """Daftar seluruh kanji yang muncul di kamus beserta jumlah kosakatanya."""
    rows = (
        db.query(Word.kanji)
        .filter(Word.kanji.isnot(None), Word.kanji != "")
        .all()
    )

    counter: dict[str, int] = {}
    words_with_kanji = 0

    for (kanji_value,) in rows:
        chars = {c for c in (kanji_value or "") if is_kanji_char(c)}
        if not chars:
            continue
        words_with_kanji += 1
        for char in chars:
            counter[char] = counter.get(char, 0) + 1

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
                "jlpt_level": (info.jlpt_level or "Umum") if info else "Umum",
                "stroke_count": info.stroke_count if info else None,
            }
        )

    return {
        "total_kanji": len(items),
        "total_words_with_kanji": words_with_kanji,
        "items": items,
    }


@router.get("/kanji/{kanji_char}", response_model=KanjiWordsResponse)
def words_by_kanji(kanji_char: str, db: Session = Depends(get_db)):
    """Semua kosakata yang memuat karakter kanji tertentu."""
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
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Kosakata tidak ditemukan",
        )
    return _kata_lengkap(word)


@router.get("/{word_id}/examples", response_model=ContohHalamanResponse)
def contoh_kalimat_kata(
    word_id: int,
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=50),
    db: Session = Depends(get_db),
):
    """Contoh kalimat satu kosakata, berpaginasi (dipakai modal 'Lihat N contoh kalimat')."""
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


# ==========================================
# ENDPOINT KHUSUS ADMIN (BULK IMPORT & CRUD)
# ==========================================


@router.post("/admin/import-csv")
async def import_words_csv(
    file: UploadFile = File(...),
    default_jenis: Optional[str] = Form(
        None, description="Jenis bawaan bila kolom jenis kosong (benda, sifat-i, ...)"
    ),
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    if not file.filename.lower().endswith(".csv"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Format file wajib .csv (UTF-8)",
        )

    raw_bytes = await file.read()
    try:
        decoded_text = raw_bytes.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Encoding file tidak valid. Simpan CSV dengan format UTF-8.",
        )

    reader = csv.DictReader(io.StringIO(decoded_text))
    required_cols = {"kana", "romaji", "meaning_id"}
    if not reader.fieldnames or not required_cols.issubset(set(reader.fieldnames)):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Header CSV wajib memiliki kolom minimal: {', '.join(required_cols)}",
        )

    label_default = None
    if default_jenis and default_jenis.strip():
        kunci_default = ke_key(default_jenis)
        if not kunci_default:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Jenis bawaan tidak dikenal. Pilihan: " + ", ".join(JENIS),
            )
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

        # Catatan MySQL UNIQUE KEY: NULL != NULL di MySQL, jadi kosong diisi string ''
        kanji = (row.get("kanji") or "").strip()
        nilai_jenis = (row.get("jenis") or "").strip() or None
        label_jenis = ke_label(nilai_jenis)
        pos_awal = (row.get("part_of_speech") or "").strip() or None

        if label_jenis:
            part_of_speech = label_jenis
        elif label_default:
            part_of_speech = label_default
        else:
            # perilaku lama: "Kata Kerja" tanpa golongan -> Gol 1/2/3 dari akhiran kana
            part_of_speech = lengkapi_jenis(pos_awal, kanji, kana)
            if part_of_speech != pos_awal and part_of_speech in (
                "Kata Kerja (Gol 1)",
                "Kata Kerja (Gol 2)",
                "Kata Kerja (Gol 3)",
            ):
                auto_golongan += 1

        kunci_baris = ke_key(part_of_speech)
        if kunci_baris:
            per_jenis[kunci_baris] += 1
        else:
            per_jenis["lainnya"] += 1
        raw_jlpt = (row.get("jlpt_level") or "Umum").strip().upper()
        jlpt_level = raw_jlpt if raw_jlpt in VALID_JLPT else "Umum"

        # 1. UPSERT ke tabel words (anti-duplikat berdasarkan kombinasi kanji + kana).
        #    Ditulis portabel (bukan ON DUPLICATE KEY MySQL) agar mudah diuji di SQLite.
        word_obj = (
            db.query(Word)
            .filter(Word.kanji == kanji, Word.kana == kana)
            .first()
        )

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

        # 2. flush agar ID kata tersedia untuk menyisipkan contoh kalimat
        db.flush()

        example_jp = (row.get("example_jp") or "").strip()
        example_romaji = (row.get("example_romaji") or "").strip() or None
        example_id = (row.get("example_id") or "").strip()

        if word_obj and example_jp and example_id:
            existing_ex = (
                db.query(Example)
                .filter(
                    Example.word_id == word_obj.id,
                    Example.sentence_jp == example_jp,
                )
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

    rincian = ", ".join(
        f"{JENIS[k]} {n}" for k, n in per_jenis.items() if k != "lainnya" and n
    )
    if per_jenis["lainnya"]:
        rincian = (rincian + ", " if rincian else "") + f"lainnya {per_jenis['lainnya']}"

    pesan = f"Berhasil memproses {processed_count} kosakata."
    if auto_golongan:
        pesan += f" {auto_golongan} kata kerja diisi golongannya otomatis."
    if rincian:
        pesan += f" Rincian jenis: {rincian}."

    return {
        "message": pesan,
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
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Kosakata dengan Kanji dan Kana tersebut sudah ada.",
        )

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

    # Perbarui contoh kalimat jika dikirimkan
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
    """Ubah jenis kata (part_of_speech) satu kosakata dari panel admin.

    Menerima kunci kanonik (mis. 'kerja-1'), alias (mis. 'godan'), atau label
    kanonik (mis. 'Kata Kerja (Gol 1)') — semuanya dipetakan lewat jenis_kata.ke_label.
    """
    label = ke_label(payload.jenis)
    if not label:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Jenis kosakata '{payload.jenis}' tidak dikenal.",
        )

    word = db.query(Word).filter(Word.id == word_id).first()
    if not word:
        raise HTTPException(status_code=404, detail="Kosakata tidak ditemukan")

    word.part_of_speech = label
    db.commit()
    db.refresh(word)
    return word


class HapusMassalRequest(BaseModel):
    word_ids: List[int] = Field(min_length=1, max_length=1000)


@router.post("/admin/batch-delete")
def hapus_kosakata_massal(
    payload: HapusMassalRequest,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    """Hapus banyak kosakata sekaligus (khusus admin). Contoh & bookmark ikut terhapus."""
    kata = db.query(Word).filter(Word.id.in_(payload.word_ids)).all()
    if not kata:
        raise HTTPException(status_code=404, detail="Kosakata tidak ditemukan")

    jumlah = len(kata)
    for w in kata:
        db.delete(w)  # cascade ORM menghapus examples & bookmarks
    db.commit()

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
    return {"message": f"Kosakata '{word.kana}' berhasil dihapus"}