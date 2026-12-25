import hashlib
import os
import secrets
from datetime import datetime, timedelta, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from ..database import get_db
from ..mailer import is_configured as smtp_is_configured, send_reset_email, send_test_email
from ..models import Bookmark, PasswordReset, User, Word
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


# --- 2. Login & Generate Token JWT ---
@router.post("/login", response_model=TokenResponse)
def login_user(
    form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)
):
    # Mendukung login memakai username maupun email
    user = (
        db.query(User)
        .filter(
            (User.username == form_data.username) | (User.email == form_data.username)
        )
        .first()
    )

    if not user or not verify_password(form_data.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Username/email atau password salah",
            headers={"WWW-Authenticate": "Bearer"},
        )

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