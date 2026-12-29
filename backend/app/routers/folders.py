"""Koleksi pribadi pengguna: folder bersarang, kosakata hasil impor sendiri, dan latihan."""

import csv
import io
from typing import List, Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..auth import get_current_user
from ..database import get_db
from ..models import Folder, PersonalQuizSession, User, UserWord

router = APIRouter()

VALID_JLPT = {"N5", "N4", "N3", "N2", "N1", "Umum"}
MAX_FOLDER_DEPTH = 12


# ---------- Skema ----------
class FolderCreate(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    parent_id: Optional[int] = None


class FolderUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=60)
    parent_id: Optional[int] = None


class UserWordOut(BaseModel):
    id: int
    folder_id: Optional[int]
    kanji: Optional[str]
    kana: str
    romaji: str
    meaning_id: str
    part_of_speech: Optional[str]
    jlpt_level: str
    example_jp: Optional[str]
    example_romaji: Optional[str]
    example_id: Optional[str]

    class Config:
        from_attributes = True


class MoveWordRequest(BaseModel):
    folder_id: Optional[int] = None


class PracticeSessionIn(BaseModel):
    folder_id: Optional[int] = None
    total_questions: int = Field(ge=1, le=500)
    correct_answers: int = Field(ge=0, le=500)


class PracticeSessionOut(BaseModel):
    id: int
    folder_id: Optional[int]
    folder_name: Optional[str]
    total_questions: int
    correct_answers: int
    accuracy: float
    created_at: Optional[str]

    class Config:
        from_attributes = True


# ---------- Pembantu ----------
def _folder_milik_user(db: Session, user: User, folder_id: int) -> Folder:
    folder = (
        db.query(Folder)
        .filter(Folder.id == folder_id, Folder.user_id == user.id)
        .first()
    )
    if not folder:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Folder tidak ditemukan",
        )
    return folder


def _turunan_ids(db: Session, user: User, root_id: int) -> set[int]:
    """Semua id folder di bawah root_id (termasuk root itu sendiri)."""
    semua = db.query(Folder.id, Folder.parent_id).filter(Folder.user_id == user.id).all()
    anak = {}
    for fid, pid in semua:
        anak.setdefault(pid, []).append(fid)

    hasil, tumpukan = set(), [root_id]
    while tumpukan:
        now = tumpukan.pop()
        if now in hasil:
            continue
        hasil.add(now)
        tumpukan.extend(anak.get(now, []))
    return hasil


def _kedalaman(db: Session, user: User, folder_id: Optional[int]) -> int:
    """Berapa tingkat folder di atas folder_id (root = 0)."""
    if folder_id is None:
        return 0
    peta = dict(db.query(Folder.id, Folder.parent_id).filter(Folder.user_id == user.id).all())
    if folder_id not in peta:
        raise HTTPException(status_code=404, detail="Folder induk tidak ditemukan")
    kedalaman, now, penjaga = 1, peta[folder_id], 0
    while now is not None and penjaga < 100:
        kedalaman += 1
        now = peta.get(now)
        penjaga += 1
    return kedalaman


def _nama_kembar(db: Session, user: User, name: str, parent_id: Optional[int], abaikan_id: Optional[int] = None) -> bool:
    query = db.query(Folder).filter(Folder.user_id == user.id, Folder.name == name)
    query = query.filter(Folder.parent_id.is_(None)) if parent_id is None else query.filter(Folder.parent_id == parent_id)
    if abaikan_id is not None:
        query = query.filter(Folder.id != abaikan_id)
    return query.first() is not None


# ---------- Folder ----------
@router.get("/")
def daftar_folder(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """Seluruh folder pengguna dalam bentuk pohon (bersarang)."""
    folders = db.query(Folder).filter(Folder.user_id == user.id).order_by(Folder.name.asc()).all()

    # jumlah kata per folder (dihitung di Python agar portabel untuk MySQL & SQLite)
    hitung: dict[int, int] = {}
    for (folder_id,) in (
        db.query(UserWord.folder_id)
        .filter(UserWord.user_id == user.id, UserWord.folder_id.isnot(None))
        .all()
    ):
        hitung[folder_id] = hitung.get(folder_id, 0) + 1

    simpul = {
        f.id: {
            "id": f.id,
            "name": f.name,
            "parent_id": f.parent_id,
            "word_count": hitung.get(f.id, 0),
            "total_words": hitung.get(f.id, 0),
            "children": [],
        }
        for f in folders
    }

    akar = []
    for f in folders:
        if f.parent_id and f.parent_id in simpul:
            simpul[f.parent_id]["children"].append(simpul[f.id])
        else:
            akar.append(simpul[f.id])

    def hitung_total(node: dict) -> int:
        total = node["word_count"]
        for anak in node["children"]:
            total += hitung_total(anak)
        node["total_words"] = total
        return total

    for node in akar:
        hitung_total(node)

    return {
        "folders": akar,
        "total_words": db.query(UserWord).filter(UserWord.user_id == user.id).count(),
        "words_without_folder": db.query(UserWord)
        .filter(UserWord.user_id == user.id, UserWord.folder_id.is_(None))
        .count(),
    }


@router.post("/", status_code=status.HTTP_201_CREATED)
def buat_folder(
    payload: FolderCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)
):
    nama = payload.name.strip()
    if not nama:
        raise HTTPException(status_code=400, detail="Nama folder wajib diisi")

    if payload.parent_id is not None:
        _folder_milik_user(db, user, payload.parent_id)
        if _kedalaman(db, user, payload.parent_id) >= MAX_FOLDER_DEPTH:
            raise HTTPException(status_code=400, detail="Folder terlalu dalam (maksimal 12 tingkat)")

    if _nama_kembar(db, user, nama, payload.parent_id):
        raise HTTPException(status_code=400, detail="Nama folder sudah dipakai di lokasi ini")

    folder = Folder(user_id=user.id, parent_id=payload.parent_id, name=nama)
    db.add(folder)
    db.commit()
    db.refresh(folder)
    return {"id": folder.id, "name": folder.name, "parent_id": folder.parent_id}


@router.patch("/{folder_id}")
def ubah_folder(
    folder_id: int,
    payload: FolderUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Ganti nama dan/atau pindah folder (termasuk memindahkan beserta seluruh isinya)."""
    folder = _folder_milik_user(db, user, folder_id)

    if payload.name is not None:
        nama = payload.name.strip()
        if not nama:
            raise HTTPException(status_code=400, detail="Nama folder wajib diisi")
        if _nama_kembar(db, user, nama, folder.parent_id, abaikan_id=folder.id):
            raise HTTPException(status_code=400, detail="Nama folder sudah dipakai di lokasi ini")
        folder.name = nama

    if "parent_id" in payload.model_fields_set:
        tujuan = payload.parent_id
        if tujuan == folder.id:
            raise HTTPException(status_code=400, detail="Folder tidak bisa menjadi induk dirinya sendiri")
        if tujuan is not None:
            _folder_milik_user(db, user, tujuan)
            if tujuan in _turunan_ids(db, user, folder.id):
                raise HTTPException(
                    status_code=400,
                    detail="Tidak bisa dipindah ke dalam folder turunannya sendiri",
                )
            if _kedalaman(db, user, tujuan) >= MAX_FOLDER_DEPTH:
                raise HTTPException(status_code=400, detail="Folder terlalu dalam (maksimal 12 tingkat)")
        if _nama_kembar(db, user, folder.name, tujuan, abaikan_id=folder.id):
            raise HTTPException(status_code=400, detail="Nama folder sudah dipakai di lokasi ini")
        folder.parent_id = tujuan

    db.commit()
    db.refresh(folder)
    return {"id": folder.id, "name": folder.name, "parent_id": folder.parent_id}


@router.delete("/{folder_id}")
def hapus_folder(folder_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """Hapus folder beserta seluruh subfolder dan kata di dalamnya."""
    _folder_milik_user(db, user, folder_id)
    semua_id = _turunan_ids(db, user, folder_id)

    kata = db.query(UserWord).filter(UserWord.user_id == user.id, UserWord.folder_id.in_(semua_id))
    jumlah_kata = kata.count()
    kata.delete(synchronize_session=False)

    db.query(Folder).filter(Folder.id.in_(semua_id)).delete(synchronize_session=False)
    db.commit()

    return {"message": "Folder dihapus", "folders_deleted": len(semua_id), "words_deleted": jumlah_kata}


# ---------- Kosakata pribadi ----------
@router.post("/import-csv", status_code=status.HTTP_201_CREATED)
async def impor_csv_pribadi(
    file: UploadFile = File(...),
    folder_id: Optional[int] = Query(None, description="Folder tujuan (kosongkan untuk tanpa folder)"),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Impor CSV milik pengguna sendiri. Tidak menyentuh kamus utama."""
    if folder_id is not None:
        _folder_milik_user(db, user, folder_id)

    if not (file.filename or "").lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Format file wajib .csv (UTF-8)")

    try:
        teks = (await file.read()).decode("utf-8-sig")
    except UnicodeDecodeError:
        raise HTTPException(status_code=400, detail="Encoding file tidak valid. Simpan CSV sebagai UTF-8.")

    reader = csv.DictReader(io.StringIO(teks))
    wajib = {"kana", "romaji", "meaning_id"}
    if not reader.fieldnames or not wajib.issubset({h.strip() for h in reader.fieldnames if h}):
        raise HTTPException(
            status_code=400,
            detail="Header CSV wajib memiliki kolom minimal: kana, romaji, meaning_id",
        )

    ditambah = diperbarui = 0
    dilewati: List[int] = []

    for nomor, row in enumerate(reader, start=2):
        kana = (row.get("kana") or "").strip()
        romaji = (row.get("romaji") or "").strip()
        arti = (row.get("meaning_id") or "").strip()
        if not kana or not romaji or not arti:
            dilewati.append(nomor)
            continue

        kanji = (row.get("kanji") or "").strip()
        raw_jlpt = (row.get("jlpt_level") or "Umum").strip().upper()
        jlpt = raw_jlpt if raw_jlpt in VALID_JLPT else "Umum"

        ada = (
            db.query(UserWord)
            .filter(
                UserWord.user_id == user.id,
                UserWord.folder_id == folder_id if folder_id is not None else UserWord.folder_id.is_(None),
                UserWord.kanji == kanji,
                UserWord.kana == kana,
            )
            .first()
        )

        data = dict(
            romaji=romaji,
            meaning_id=arti,
            part_of_speech=(row.get("part_of_speech") or "").strip() or None,
            jlpt_level=jlpt,
            example_jp=(row.get("example_jp") or "").strip() or None,
            example_romaji=(row.get("example_romaji") or "").strip() or None,
            example_id=(row.get("example_id") or "").strip() or None,
        )

        if ada:
            for k, v in data.items():
                setattr(ada, k, v)
            diperbarui += 1
        else:
            db.add(UserWord(user_id=user.id, folder_id=folder_id, kanji=kanji, kana=kana, **data))
            ditambah += 1

    db.commit()
    return {
        "message": f"Berhasil menyimpan {ditambah + diperbarui} kata ke koleksi pribadi.",
        "added": ditambah,
        "updated": diperbarui,
        "skipped_rows": dilewati,
    }


@router.get("/words", response_model=List[UserWordOut])
def daftar_kata_pribadi(
    folder_id: Optional[int] = Query(None, description="Kosongkan untuk semua folder"),
    include_children: bool = Query(True, description="Sertakan subfolder"),
    q: Optional[str] = Query(None),
    limit: int = Query(500, ge=1, le=2000),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    query = db.query(UserWord).filter(UserWord.user_id == user.id)

    if folder_id is not None:
        _folder_milik_user(db, user, folder_id)
        if include_children:
            query = query.filter(UserWord.folder_id.in_(_turunan_ids(db, user, folder_id)))
        else:
            query = query.filter(UserWord.folder_id == folder_id)

    if q and q.strip():
        kata = f"%{q.strip()}%"
        query = query.filter(
            (UserWord.kanji.ilike(kata))
            | (UserWord.kana.ilike(kata))
            | (UserWord.romaji.ilike(kata))
            | (UserWord.meaning_id.ilike(kata))
        )

    return query.order_by(UserWord.id.desc()).limit(limit).all()


@router.patch("/words/{word_id}", response_model=UserWordOut)
def pindah_kata(
    word_id: int,
    payload: MoveWordRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    kata = (
        db.query(UserWord)
        .filter(UserWord.id == word_id, UserWord.user_id == user.id)
        .first()
    )
    if not kata:
        raise HTTPException(status_code=404, detail="Kata tidak ditemukan")

    if payload.folder_id is not None:
        _folder_milik_user(db, user, payload.folder_id)

    kata.folder_id = payload.folder_id
    db.commit()
    db.refresh(kata)
    return kata


@router.delete("/words/{word_id}")
def hapus_kata_pribadi(
    word_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)
):
    kata = (
        db.query(UserWord)
        .filter(UserWord.id == word_id, UserWord.user_id == user.id)
        .first()
    )
    if not kata:
        raise HTTPException(status_code=404, detail="Kata tidak ditemukan")
    db.delete(kata)
    db.commit()
    return {"message": "Kata dihapus dari koleksi pribadi"}


# ---------- Catatan latihan dari folder pribadi ----------
@router.post("/sessions", response_model=PracticeSessionOut, status_code=status.HTTP_201_CREATED)
def simpan_sesi_pribadi(
    payload: PracticeSessionIn,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    if payload.correct_answers > payload.total_questions:
        raise HTTPException(status_code=400, detail="Jawaban benar tidak boleh melebihi jumlah soal")

    nama_folder = None
    if payload.folder_id is not None:
        folder = _folder_milik_user(db, user, payload.folder_id)
        nama_folder = folder.name

    sesi = PersonalQuizSession(
        user_id=user.id,
        folder_id=payload.folder_id,
        folder_name=nama_folder,
        total_questions=payload.total_questions,
        correct_answers=payload.correct_answers,
    )
    db.add(sesi)
    db.commit()
    db.refresh(sesi)
    return _keluar_sesi(sesi)


@router.get("/sessions", response_model=List[PracticeSessionOut])
def riwayat_sesi_pribadi(
    limit: int = Query(10, ge=1, le=50),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    sesi = (
        db.query(PersonalQuizSession)
        .filter(PersonalQuizSession.user_id == user.id)
        .order_by(PersonalQuizSession.id.desc())
        .limit(limit)
        .all()
    )
    return [_keluar_sesi(s) for s in sesi]


def _keluar_sesi(sesi: PersonalQuizSession) -> dict:
    akurasi = (
        round(sesi.correct_answers / sesi.total_questions * 100, 1)
        if sesi.total_questions
        else 0.0
    )
    return {
        "id": sesi.id,
        "folder_id": sesi.folder_id,
        "folder_name": sesi.folder_name,
        "total_questions": sesi.total_questions,
        "correct_answers": sesi.correct_answers,
        "accuracy": akurasi,
        "created_at": sesi.created_at.isoformat() if sesi.created_at else None,
    }
