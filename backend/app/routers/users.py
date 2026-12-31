import hashlib
import threading
import time
import os
import secrets
from datetime import datetime, timedelta, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.security import OAuth2PasswordRequestForm
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from ..database import get_db
from ..mailer import is_configured as smtp_is_configured, send_reset_email, send_test_email
from ..models import (
    Bookmark,
    Folder,
    PasswordReset,
    PersonalQuizSession,
    QuizAnswer,
    QuizSession,
    User,
    UserWord,
    Word,
)
from ..auth import (
    create_access_token,
    get_current_admin,
    get_current_user,
    hash_password,
    verify_password,
)

router = APIRouter()


# --- Pydantic Schemas ---
class UserRegisterRequest(BaseModel):
    username: str = Field(
        min_length=3,
        max_length=50,
        pattern=r"^[A-Za-z0-9_.\-]+$",
        description="3–50 karakter: huruf, angka, titik, garis bawah, atau strip",
    )
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class UserResponse(BaseModel):
    id: int
    username: str
    email: str
    role: str
    full_name: Optional[str] = None
    avatar: Optional[str] = None

    class Config:
        from_attributes = True


class TokenResponse(BaseModel):
    access_token: str
    token_type: str
    user: UserResponse


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordTokenRequest(BaseModel):
    token: str = Field(min_length=10, max_length=200)
    new_password: str = Field(min_length=8, max_length=128)


class MyCredentialsRequest(BaseModel):
    """Pengguna mengubah email dan/atau password miliknya sendiri."""
    email: Optional[EmailStr] = None
    current_password: str
    new_password: Optional[str] = Field(default=None, max_length=128)


class BookmarkItemResponse(BaseModel):
    bookmark_id: int
    word_id: int
    kanji: Optional[str]
    kana: str
    romaji: str
    meaning_id: str
    jlpt_level: str


# --- 1. Register User Baru (Default Role: 'user') ---
@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def register_user(payload: UserRegisterRequest, db: Session = Depends(get_db)):
    existing_user = (
        db.query(User)
        .filter((User.username == payload.username) | (User.email == payload.email))
        .first()
    )
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Username atau email sudah terdaftar",
        )

    new_user = User(
        username=payload.username.strip(),
        email=payload.email.strip().lower(),
        password_hash=hash_password(payload.password),
        role="user",
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)
    return new_user


# --- Pembatas percobaan login (rate limit sederhana di memori) ---
BATAS_GAGAL_LOGIN = 5          # percobaan gagal per ...
JENDELA_LOGIN_DETIK = 60       # ... 60 detik per kombinasi username + IP
_gagal_login: dict[str, list[float]] = {}
_kunci_login = threading.Lock()


def reset_login_limiter() -> None:
    """Dipakai pengujian agar hitungan percobaan tidak menular ke tes lain."""
    with _kunci_login:
        _gagal_login.clear()


def _kunci_login_untuk(username: str, request: Request) -> str:
    ip = getattr(getattr(request, "client", None), "host", "lokal") or "lokal"
    return f"{username.strip().lower()}|{ip}"


def _pastikan_tidak_terblokir(kunci: str) -> None:
    sekarang = time.time()
    with _kunci_login:
        daftar = [t for t in _gagal_login.get(kunci, []) if sekarang - t < JENDELA_LOGIN_DETIK]
        _gagal_login[kunci] = daftar
        if len(daftar) >= BATAS_GAGAL_LOGIN:
            sisa = int(JENDELA_LOGIN_DETIK - (sekarang - daftar[0])) + 1
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Terlalu banyak percobaan login. Coba lagi dalam {max(sisa, 1)} detik.",
            )


def _catat_gagal_login(kunci: str) -> None:
    with _kunci_login:
        _gagal_login.setdefault(kunci, []).append(time.time())


def _hapus_catatan_login(kunci: str) -> None:
    with _kunci_login:
        _gagal_login.pop(kunci, None)


# --- 2. Login & Generate Token JWT ---
@router.post("/login", response_model=TokenResponse)
def login_user(
    request: Request,
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db),
):
    kunci = _kunci_login_untuk(form_data.username, request)
    _pastikan_tidak_terblokir(kunci)

    # Mendukung login memakai username maupun email
    user = (
        db.query(User)
        .filter(
            (User.username == form_data.username) | (User.email == form_data.username)
        )
        .first()
    )

    if not user or not verify_password(form_data.password, user.password_hash):
        _catat_gagal_login(kunci)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Username/email atau password salah",
            headers={"WWW-Authenticate": "Bearer"},
        )

    _hapus_catatan_login(kunci)
    access_token = create_access_token(data={"sub": user.username, "role": user.role})
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": user,
    }


# --- 2b. Lupa Password (tautan sekali pakai lewat email) ---
RESET_TOKEN_MINUTES = 30
FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:8080").rstrip("/")


def _hash_token(token: str) -> str:
    """Token disimpan sebagai hash, jadi isi database tidak bisa dipakai untuk reset."""
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _utc_now_naive() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


@router.post("/forgot-password")
def forgot_password(payload: ForgotPasswordRequest, db: Session = Depends(get_db)):
    """Membuat token reset dan mengirim tautan ke email.

    Respons selalu sama, baik email terdaftar maupun tidak, supaya tidak bisa
    dipakai menebak email mana yang ada di database.
    """
    pesan = {
        "message": "Jika email terdaftar, tautan pengaturan password sudah dikirim. "
        "Periksa kotak masuk (dan folder spam)."
    }

    user = (
        db.query(User)
        .filter(func.lower(User.email) == payload.email.strip().lower())
        .first()
    )
    if not user:
        return pesan

    # Batalkan token lama yang belum terpakai
    db.query(PasswordReset).filter(
        PasswordReset.user_id == user.id, PasswordReset.used_at.is_(None)
    ).delete(synchronize_session=False)

    token = secrets.token_urlsafe(32)
    db.add(
        PasswordReset(
            user_id=user.id,
            token_hash=_hash_token(token),
            expires_at=_utc_now_naive() + timedelta(minutes=RESET_TOKEN_MINUTES),
        )
    )
    db.commit()

    reset_url = f"{FRONTEND_URL}/reset-password?token={token}"
    terkirim = send_reset_email(user.email, user.username, reset_url)

    return {
        **pesan,
        "email_sent": terkirim,
        "smtp_configured": smtp_is_configured(),
    }


@router.post("/reset-password-token")
def reset_password_with_token(
    payload: ResetPasswordTokenRequest, db: Session = Depends(get_db)
):
    """Mengganti password memakai token dari tautan email (sekali pakai, 30 menit)."""
    record = (
        db.query(PasswordReset)
        .filter(PasswordReset.token_hash == _hash_token(payload.token.strip()))
        .first()
    )
    now = _utc_now_naive()

    if record is None or record.used_at is not None or record.expires_at < now:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tautan reset tidak valid atau sudah kedaluwarsa. Silakan minta tautan baru.",
        )

    user = db.query(User).filter(User.id == record.user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Akun tidak ditemukan."
        )

    user.password_hash = hash_password(payload.new_password)
    record.used_at = now
    db.commit()

    return {
        "message": "Password berhasil diganti. Silakan masuk dengan password baru.",
        "username": user.username,
    }


class TestEmailRequest(BaseModel):
    email: EmailStr


@router.post("/admin/test-email")
def admin_test_email(
    payload: TestEmailRequest, admin: User = Depends(get_current_admin)
):
    """Kirim email percobaan (khusus admin) untuk memastikan konfigurasi SMTP benar."""
    berhasil, pesan = send_test_email(payload.email)
    if not berhasil:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=pesan
        )
    return {"message": pesan}


# --- 3. Cek Profil User yang Sedang Login ---
@router.get("/me", response_model=UserResponse)
def get_my_profile(current_user: User = Depends(get_current_user)):
    return current_user


# --- 4. Lihat Daftar Bookmark User ---
@router.patch("/me/credentials")
def ubah_kredensial_saya(
    payload: MyCredentialsRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Pengguna (atau admin) mengganti email dan/atau password dari halaman profil."""
    if not verify_password(payload.current_password, current_user.password_hash):
        raise HTTPException(status_code=400, detail="Password saat ini salah")

    diubah = []

    if payload.email is not None:
        email = payload.email.strip().lower()
        bentrok = (
            db.query(User)
            .filter(func.lower(User.email) == email, User.id != current_user.id)
            .first()
        )
        if bentrok:
            raise HTTPException(status_code=400, detail="Email sudah dipakai pengguna lain")
        if email != (current_user.email or "").lower():
            current_user.email = email
            diubah.append("email")

    if payload.new_password:
        if len(payload.new_password) < 8:
            raise HTTPException(status_code=400, detail="Password baru minimal 8 karakter")
        if payload.new_password == payload.current_password:
            raise HTTPException(
                status_code=400, detail="Password baru tidak boleh sama dengan password saat ini"
            )
        current_user.password_hash = hash_password(payload.new_password)
        diubah.append("password")

    if not diubah:
        raise HTTPException(status_code=400, detail="Tidak ada perubahan yang dikirim")

    db.commit()
    return {
        "message": f"Akun kamu diperbarui ({', '.join(diubah)}).",
        "username": current_user.username,
        "email": current_user.email,
        "role": current_user.role,
    }


@router.get("/bookmarks", response_model=List[BookmarkItemResponse])
def get_user_bookmarks(
    current_user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    results = (
        db.query(Bookmark, Word)
        .join(Word, Bookmark.word_id == Word.id)
        .filter(Bookmark.user_id == current_user.id)
        .order_by(Bookmark.created_at.desc())
        .all()
    )

    return [
        {
            "bookmark_id": bookmark.id,
            "word_id": word.id,
            "kanji": word.kanji,
            "kana": word.kana,
            "romaji": word.romaji,
            "meaning_id": word.meaning_id,
            "jlpt_level": word.jlpt_level,
        }
        for bookmark, word in results
    ]


# --- 5. Toggle Bookmark (Simpan jika belum ada, Hapus jika sudah ada) ---
@router.post("/bookmarks/{word_id}")
def toggle_bookmark(
    word_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    word = db.query(Word).filter(Word.id == word_id).first()
    if not word:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Kosakata tidak ditemukan"
        )

    existing_bookmark = (
        db.query(Bookmark)
        .filter(Bookmark.user_id == current_user.id, Bookmark.word_id == word_id)
        .first()
    )

    if existing_bookmark:
        db.delete(existing_bookmark)
        db.commit()
        return {"status": "removed", "message": "Kosakata dihapus dari bookmark"}

    new_bookmark = Bookmark(user_id=current_user.id, word_id=word_id)
    db.add(new_bookmark)
    db.commit()
    return {"status": "added", "message": "Kosakata disimpan ke bookmark"}

# --- 4. Profil pengguna ---
class ProfileUpdateRequest(BaseModel):
    full_name: Optional[str] = Field(default=None, max_length=100)
    bio: Optional[str] = Field(default=None, max_length=255)
    avatar: Optional[str] = Field(default=None, max_length=400_000, description="data URL gambar")


class ProfileResponse(BaseModel):
    id: int
    username: str
    email: str
    role: str
    full_name: Optional[str] = None
    bio: Optional[str] = None
    avatar: Optional[str] = None
    created_at: Optional[str] = None
    stats: dict


def _statistik_user(db: Session, user: User) -> dict:
    jumlah_bookmark = db.query(Bookmark).filter(Bookmark.user_id == user.id).count()
    jumlah_kata_pribadi = db.query(UserWord).filter(UserWord.user_id == user.id).count()
    jumlah_folder = db.query(Folder).filter(Folder.user_id == user.id).count()

    sesi = db.query(QuizSession).filter(QuizSession.user_id == user.id).all()
    total_jawaban = sum(s.total_questions for s in sesi)
    benar = sum(s.correct_answers for s in sesi)

    sesi_pribadi = (
        db.query(PersonalQuizSession).filter(PersonalQuizSession.user_id == user.id).all()
    )
    total_pribadi = sum(s.total_questions for s in sesi_pribadi)
    benar_pribadi = sum(s.correct_answers for s in sesi_pribadi)

    return {
        "bookmarks": jumlah_bookmark,
        "personal_words": jumlah_kata_pribadi,
        "folders": jumlah_folder,
        "quiz_sessions": len(sesi),
        "quiz_answers": total_jawaban,
        "quiz_accuracy": round(benar / total_jawaban * 100, 1) if total_jawaban else 0.0,
        "personal_sessions": len(sesi_pribadi),
        "personal_accuracy": round(benar_pribadi / total_pribadi * 100, 1) if total_pribadi else 0.0,
    }


@router.get("/me/profile", response_model=ProfileResponse)
def ambil_profil(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return {
        "id": current_user.id,
        "username": current_user.username,
        "email": current_user.email,
        "role": current_user.role,
        "full_name": current_user.full_name,
        "bio": current_user.bio,
        "avatar": current_user.avatar,
        "created_at": current_user.created_at.isoformat() if current_user.created_at else None,
        "stats": _statistik_user(db, current_user),
    }


@router.put("/me/profile", response_model=ProfileResponse)
def ubah_profil(
    payload: ProfileUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.avatar is not None and payload.avatar != "":
        if not payload.avatar.startswith("data:image/"):
            raise HTTPException(status_code=400, detail="Foto profil harus berupa gambar")
        if len(payload.avatar) > 400_000:
            raise HTTPException(status_code=400, detail="Ukuran foto terlalu besar (maksimal ±300 KB)")

    if "full_name" in payload.model_fields_set:
        current_user.full_name = (payload.full_name or "").strip() or None
    if "bio" in payload.model_fields_set:
        current_user.bio = (payload.bio or "").strip() or None
    if "avatar" in payload.model_fields_set:
        current_user.avatar = payload.avatar or None

    db.commit()
    db.refresh(current_user)
    return ambil_profil(current_user=current_user, db=db)


# --- 5. Manajemen pengguna (khusus admin) ---
class AdminUserItem(BaseModel):
    id: int
    username: str
    email: str
    role: str
    full_name: Optional[str] = None
    created_at: Optional[str] = None
    bookmarks: int = 0
    personal_words: int = 0
    quiz_sessions: int = 0
    accuracy: float = 0.0


class RoleUpdateRequest(BaseModel):
    role: str


URUTAN_LEVEL = ["N5", "N4", "N3", "N2", "N1", "Umum"]


def _persen(benar: int, total: int) -> float:
    return round(benar / total * 100, 1) if total else 0.0


def _ke_waktu(nilai):
    if nilai is None or isinstance(nilai, datetime):
        return nilai
    try:
        return datetime.fromisoformat(str(nilai))
    except ValueError:
        return None


def _iso(nilai) -> Optional[str]:
    if nilai is None:
        return None
    if isinstance(nilai, str):
        return nilai.replace(" ", "T")
    return nilai.isoformat()


def _hitung_progres(db: Session, ids: List[int]) -> dict:
    """Hitung agregat progres belajar beberapa pengguna sekaligus (tanpa query per pengguna)."""
    hasil = {
        i: {
            "bookmarks": 0,
            "folders": 0,
            "personal_words": 0,
            "quiz_sessions": 0,
            "personal_sessions": 0,
            "total_questions": 0,
            "correct_answers": 0,
            "personal_total": 0,
            "personal_correct": 0,
            "mastered": 0,
            "last_active": None,
        }
        for i in ids
    }
    if not ids:
        return hasil

    for i, n in (
        db.query(Bookmark.user_id, func.count(Bookmark.id))
        .filter(Bookmark.user_id.in_(ids))
        .group_by(Bookmark.user_id)
    ):
        hasil[i]["bookmarks"] = int(n)
    for i, n in (
        db.query(Folder.user_id, func.count(Folder.id))
        .filter(Folder.user_id.in_(ids))
        .group_by(Folder.user_id)
    ):
        hasil[i]["folders"] = int(n)
    for i, n in (
        db.query(UserWord.user_id, func.count(UserWord.id))
        .filter(UserWord.user_id.in_(ids))
        .group_by(UserWord.user_id)
    ):
        hasil[i]["personal_words"] = int(n)

    for i, n, tq, cq in (
        db.query(
            QuizSession.user_id,
            func.count(QuizSession.id),
            func.coalesce(func.sum(QuizSession.total_questions), 0),
            func.coalesce(func.sum(QuizSession.correct_answers), 0),
        )
        .filter(QuizSession.user_id.in_(ids))
        .group_by(QuizSession.user_id)
    ):
        hasil[i]["quiz_sessions"] = int(n)
        hasil[i]["total_questions"] = int(tq or 0)
        hasil[i]["correct_answers"] = int(cq or 0)

    for i, n, tq, cq in (
        db.query(
            PersonalQuizSession.user_id,
            func.count(PersonalQuizSession.id),
            func.coalesce(func.sum(PersonalQuizSession.total_questions), 0),
            func.coalesce(func.sum(PersonalQuizSession.correct_answers), 0),
        )
        .filter(PersonalQuizSession.user_id.in_(ids))
        .group_by(PersonalQuizSession.user_id)
    ):
        hasil[i]["personal_sessions"] = int(n)
        hasil[i]["personal_total"] = int(tq or 0)
        hasil[i]["personal_correct"] = int(cq or 0)

    # "dikuasai" = kata yang pernah dijawab BENAR minimal sekali di kuis kamus
    for i, n in (
        db.query(QuizSession.user_id, func.count(func.distinct(QuizAnswer.word_id)))
        .join(QuizAnswer, QuizAnswer.session_id == QuizSession.id)
        .filter(QuizSession.user_id.in_(ids), QuizAnswer.is_correct.is_(True))
        .group_by(QuizSession.user_id)
    ):
        hasil[i]["mastered"] = int(n)

    # aktivitas terakhir = waktu paling baru dari sesi kuis kamus / latihan koleksi / simpan bookmark
    kegiatan = (
        db.query(
            QuizSession.user_id.label("uid"), QuizSession.created_at.label("t")
        )
        .filter(QuizSession.user_id.in_(ids))
        .union_all(
            db.query(PersonalQuizSession.user_id, PersonalQuizSession.created_at).filter(
                PersonalQuizSession.user_id.in_(ids)
            ),
            db.query(Bookmark.user_id, Bookmark.created_at).filter(
                Bookmark.user_id.in_(ids)
            ),
        )
        .subquery()
    )
    for i, t in db.query(kegiatan.c.uid, func.max(kegiatan.c.t)).group_by(kegiatan.c.uid):
        hasil[i]["last_active"] = t

    return hasil


def _baris_pengguna(u: User, p: dict) -> dict:
    return {
        "id": u.id,
        "username": u.username,
        "email": u.email,
        "role": u.role,
        "full_name": u.full_name,
        "created_at": u.created_at.isoformat() if u.created_at else None,
        "bookmarks": p["bookmarks"],
        "personal_words": p["personal_words"],
        "folders": p["folders"],
        "quiz_sessions": p["quiz_sessions"],
        "personal_sessions": p["personal_sessions"],
        "accuracy": _persen(p["correct_answers"], p["total_questions"]),
        "personal_accuracy": _persen(p["personal_correct"], p["personal_total"]),
        "mastered": p["mastered"],
        "progress": _persen(p["mastered"], p["bookmarks"]),
        "last_active": _iso(p["last_active"]),
    }


@router.get("/admin/users")
def daftar_pengguna(
    q: Optional[str] = Query(None, description="Cari username atau email"),
    status: Optional[str] = Query(
        None, description="Filter: 'pernah' (pernah latihan) atau 'belum' (belum pernah)"
    ),
    sort: str = Query("default", description="Urutan: default (id) atau aktif (aktivitas terbaru)"),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    query = db.query(User)
    if q and q.strip():
        kata = f"%{q.strip()}%"
        query = query.filter((User.username.ilike(kata)) | (User.email.ilike(kata)))

    if status in {"pernah", "belum"}:
        # "pernah aktif" = punya minimal satu dari: sesi kuis kamus, latihan koleksi, atau bookmark
        aktif = (
            db.query(QuizSession.user_id)
            .union(
                db.query(PersonalQuizSession.user_id),
                db.query(Bookmark.user_id),
            )
        )
        query = query.filter(User.id.in_(aktif) if status == "pernah" else ~User.id.in_(aktif))

    total = query.count()

    if sort == "aktif":
        semua = query.order_by(User.id.asc()).all()
        progres_semua = _hitung_progres(db, [u.id for u in semua])
        semua.sort(
            key=lambda u: (_iso(progres_semua[u.id]["last_active"]) or "", -u.id),
            reverse=True,
        )
        halaman = semua[(page - 1) * limit : (page - 1) * limit + limit]
    else:
        halaman = (
            query.order_by(User.id.asc()).offset((page - 1) * limit).limit(limit).all()
        )

    progres = _hitung_progres(db, [u.id for u in halaman])
    items = [_baris_pengguna(u, progres[u.id]) for u in halaman]

    # ringkasan global (tidak terpengaruh filter/pencarian)
    semua_user = db.query(User).all()
    semua_progres = _hitung_progres(db, [u.id for u in semua_user])
    batas = datetime.now() - timedelta(days=7)
    aktif_7_hari = 0
    for p in semua_progres.values():
        waktu = _ke_waktu(p["last_active"])
        if waktu and waktu >= batas:
            aktif_7_hari += 1
    total_jawaban = sum(p["total_questions"] for p in semua_progres.values())
    total_benar = sum(p["correct_answers"] for p in semua_progres.values())

    return {
        "total": total,
        "page": page,
        "limit": limit,
        "items": items,
        "ringkasan": {
            "total_users": len(semua_user),
            "aktif_7_hari": aktif_7_hari,
            "rata_akurasi": _persen(total_benar, total_jawaban),
        },
    }


@router.get("/admin/users/{user_id}/progress")
def progres_pengguna(
    user_id: int,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    """Rincian progres belajar satu pengguna untuk modal 'Lihat progres' di panel admin."""
    target = db.query(User).filter(User.id == user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="Pengguna tidak ditemukan")

    p = _hitung_progres(db, [target.id])[target.id]

    # disimpan (bookmark) per level JLPT
    disimpan = {
        (lvl or "Umum"): int(n)
        for lvl, n in db.query(Word.jlpt_level, func.count(Word.id))
        .join(Bookmark, Bookmark.word_id == Word.id)
        .filter(Bookmark.user_id == target.id)
        .group_by(Word.jlpt_level)
        .all()
    }
    # dikuasai (pernah benar) per level JLPT
    dikuasai = {
        (lvl or "Umum"): int(n)
        for lvl, n in db.query(
            Word.jlpt_level, func.count(func.distinct(QuizAnswer.word_id))
        )
        .join(QuizAnswer, QuizAnswer.word_id == Word.id)
        .join(QuizSession, QuizSession.id == QuizAnswer.session_id)
        .filter(QuizSession.user_id == target.id, QuizAnswer.is_correct.is_(True))
        .group_by(Word.jlpt_level)
        .all()
    }
    # dijawab & benar per level JLPT (dari riwayat jawaban kuis)
    dijawab = {
        (lvl or "Umum"): int(n)
        for lvl, n in db.query(Word.jlpt_level, func.count(QuizAnswer.id))
        .join(QuizAnswer, QuizAnswer.word_id == Word.id)
        .join(QuizSession, QuizSession.id == QuizAnswer.session_id)
        .filter(QuizSession.user_id == target.id)
        .group_by(Word.jlpt_level)
        .all()
    }
    benar_level = {
        (lvl or "Umum"): int(n)
        for lvl, n in db.query(Word.jlpt_level, func.count(QuizAnswer.id))
        .join(QuizAnswer, QuizAnswer.word_id == Word.id)
        .join(QuizSession, QuizSession.id == QuizAnswer.session_id)
        .filter(QuizSession.user_id == target.id, QuizAnswer.is_correct.is_(True))
        .group_by(Word.jlpt_level)
        .all()
    }
    level_ada = [
        lvl
        for lvl in URUTAN_LEVEL
        if disimpan.get(lvl) or dikuasai.get(lvl) or dijawab.get(lvl)
    ]
    per_level = [
        {
            "level": lvl,
            "disimpan": disimpan.get(lvl, 0),
            "dikuasai": dikuasai.get(lvl, 0),
            "dijawab": dijawab.get(lvl, 0),
            "akurasi": _persen(benar_level.get(lvl, 0), dijawab.get(lvl, 0)),
        }
        for lvl in level_ada
    ]

    # 5 kata paling sering salah
    benar_per_kata = dict(
        db.query(QuizAnswer.word_id, func.count(QuizAnswer.id))
        .join(QuizSession, QuizSession.id == QuizAnswer.session_id)
        .filter(QuizSession.user_id == target.id, QuizAnswer.is_correct.is_(True))
        .group_by(QuizAnswer.word_id)
        .all()
    )
    salah_q = (
        db.query(
            Word.id,
            Word.kanji,
            Word.kana,
            Word.meaning_id,
            func.count(QuizAnswer.id).label("salah"),
        )
        .join(QuizAnswer, QuizAnswer.word_id == Word.id)
        .join(QuizSession, QuizSession.id == QuizAnswer.session_id)
        .filter(QuizSession.user_id == target.id, QuizAnswer.is_correct.is_(False))
        .group_by(Word.id, Word.kanji, Word.kana, Word.meaning_id)
        .order_by(func.count(QuizAnswer.id).desc(), Word.id.asc())
        .limit(5)
        .all()
    )
    sering_salah = [
        {
            "word_id": wid,
            "kanji": kanji,
            "kana": kana,
            "meaning_id": arti,
            "salah": int(salah),
            "benar": int(benar_per_kata.get(wid, 0)),
        }
        for wid, kanji, kana, arti, salah in salah_q
    ]

    # riwayat 5 sesi terakhir (kuis kamus + latihan koleksi pribadi)
    riwayat = []
    for sesi in (
        db.query(QuizSession)
        .filter(QuizSession.user_id == target.id)
        .order_by(QuizSession.created_at.desc(), QuizSession.id.desc())
        .limit(5)
        .all()
    ):
        riwayat.append(
            {
                "jenis": "kamus",
                "label": f"Kuis kamus {sesi.jlpt_level}"
                if sesi.jlpt_level
                else "Kuis kamus (semua level)",
                "total": sesi.total_questions,
                "benar": sesi.correct_answers,
                "akurasi": _persen(sesi.correct_answers, sesi.total_questions),
                "created_at": _iso(sesi.created_at),
            }
        )
    for sesi in (
        db.query(PersonalQuizSession)
        .filter(PersonalQuizSession.user_id == target.id)
        .order_by(PersonalQuizSession.created_at.desc(), PersonalQuizSession.id.desc())
        .limit(5)
        .all()
    ):
        riwayat.append(
            {
                "jenis": "koleksi",
                "label": sesi.folder_name or "Latihan koleksi pribadi",
                "total": sesi.total_questions,
                "benar": sesi.correct_answers,
                "akurasi": _persen(sesi.correct_answers, sesi.total_questions),
                "created_at": _iso(sesi.created_at),
            }
        )
    riwayat.sort(key=lambda r: r["created_at"] or "", reverse=True)
    riwayat = riwayat[:5]

    return {
        "user": {
            "id": target.id,
            "username": target.username,
            "email": target.email,
            "role": target.role,
            "full_name": target.full_name,
            "created_at": _iso(target.created_at),
        },
        "ringkasan": {
            "bookmarks": p["bookmarks"],
            "mastered": p["mastered"],
            "progress": _persen(p["mastered"], p["bookmarks"]),
            "folders": p["folders"],
            "personal_words": p["personal_words"],
            "quiz_sessions": p["quiz_sessions"],
            "personal_sessions": p["personal_sessions"],
            "accuracy": _persen(p["correct_answers"], p["total_questions"]),
            "personal_accuracy": _persen(p["personal_correct"], p["personal_total"]),
            "last_active": _iso(p["last_active"]),
        },
        "per_level": per_level,
        "sering_salah": sering_salah,
        "riwayat": riwayat,
    }


@router.patch("/admin/users/{user_id}")
def ubah_peran(
    user_id: int,
    payload: RoleUpdateRequest,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    peran = payload.role.strip().lower()
    if peran not in {"admin", "user"}:
        raise HTTPException(status_code=400, detail="Peran harus 'admin' atau 'user'")

    target = db.query(User).filter(User.id == user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="Pengguna tidak ditemukan")

    if target.id == admin.id and peran != "admin":
        raise HTTPException(status_code=400, detail="Tidak bisa menurunkan peran akun sendiri")

    if peran == "user" and target.role == "admin":
        sisa_admin = db.query(User).filter(User.role == "admin", User.id != target.id).count()
        if sisa_admin == 0:
            raise HTTPException(status_code=400, detail="Harus ada minimal satu admin")

    target.role = peran
    db.commit()
    return {"message": f"Peran {target.username} sekarang {peran}", "id": target.id, "role": peran}


@router.delete("/admin/users/{user_id}")
def hapus_pengguna(
    user_id: int,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    target = db.query(User).filter(User.id == user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="Pengguna tidak ditemukan")

    if target.id == admin.id:
        raise HTTPException(status_code=400, detail="Tidak bisa menghapus akun sendiri")

    if target.role == "admin":
        sisa_admin = db.query(User).filter(User.role == "admin", User.id != target.id).count()
        if sisa_admin == 0:
            raise HTTPException(status_code=400, detail="Harus ada minimal satu admin")

    username = target.username
    # hapus data milik pengguna (portabel untuk MySQL & SQLite)
    db.query(Bookmark).filter(Bookmark.user_id == target.id).delete(synchronize_session=False)
    db.query(UserWord).filter(UserWord.user_id == target.id).delete(synchronize_session=False)
    db.query(PersonalQuizSession).filter(PersonalQuizSession.user_id == target.id).delete(synchronize_session=False)
    db.query(QuizSession).filter(QuizSession.user_id == target.id).delete(synchronize_session=False)
    db.query(PasswordReset).filter(PasswordReset.user_id == target.id).delete(synchronize_session=False)
    db.query(Folder).filter(Folder.user_id == target.id, Folder.parent_id.isnot(None)).delete(synchronize_session=False)
    db.query(Folder).filter(Folder.user_id == target.id).delete(synchronize_session=False)
    db.delete(target)
    db.commit()

    return {"message": f"Pengguna {username} dihapus"}
