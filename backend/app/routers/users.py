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


class AdminCredentialsRequest(BaseModel):
    """Diisi admin untuk mengganti email dan/atau password pengguna."""
    email: Optional[EmailStr] = None
    new_password: Optional[str] = Field(default=None, max_length=128)


@router.get("/admin/users")
def daftar_pengguna(
    q: Optional[str] = Query(None, description="Cari username atau email"),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    query = db.query(User)
    if q and q.strip():
        kata = f"%{q.strip()}%"
        query = query.filter((User.username.ilike(kata)) | (User.email.ilike(kata)))

    total = query.count()
    pengguna = (
        query.order_by(User.id.asc()).offset((page - 1) * limit).limit(limit).all()
    )

    items = []
    for u in pengguna:
        sesi = db.query(QuizSession).filter(QuizSession.user_id == u.id).all()
        total_jawaban = sum(s.total_questions for s in sesi)
        benar = sum(s.correct_answers for s in sesi)
        items.append(
            {
                "id": u.id,
                "username": u.username,
                "email": u.email,
                "role": u.role,
                "full_name": u.full_name,
                "created_at": u.created_at.isoformat() if u.created_at else None,
                "bookmarks": db.query(Bookmark).filter(Bookmark.user_id == u.id).count(),
                "personal_words": db.query(UserWord).filter(UserWord.user_id == u.id).count(),
                "quiz_sessions": len(sesi),
                "accuracy": round(benar / total_jawaban * 100, 1) if total_jawaban else 0.0,
            }
        )

    return {"total": total, "page": page, "limit": limit, "items": items}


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


@router.patch("/admin/users/{user_id}/credentials")
def ubah_kredensial_pengguna(
    user_id: int,
    payload: AdminCredentialsRequest,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_admin),
):
    """Admin mengganti email dan/atau password milik pengguna tertentu."""
    target = db.query(User).filter(User.id == user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="Pengguna tidak ditemukan")

    diubah = []

    if payload.email is not None:
        email = payload.email.strip().lower()
        bentrok = (
            db.query(User)
            .filter(func.lower(User.email) == email, User.id != target.id)
            .first()
        )
        if bentrok:
            raise HTTPException(status_code=400, detail="Email sudah dipakai pengguna lain")
        if email != (target.email or "").lower():
            target.email = email
            diubah.append("email")

    if payload.new_password:
        if len(payload.new_password) < 8:
            raise HTTPException(
                status_code=400, detail="Password baru minimal 8 karakter"
            )
        target.password_hash = hash_password(payload.new_password)
        diubah.append("password")

    if not diubah:
        raise HTTPException(status_code=400, detail="Tidak ada perubahan yang dikirim")

    db.commit()
    return {
        "message": f"Akun {target.username} diperbarui ({', '.join(diubah)}).",
        "id": target.id,
        "email": target.email,
    }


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
