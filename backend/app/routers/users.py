from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy.orm import Session
from typing import List, Optional

from ..database import get_db
from ..models import User, Word, Bookmark
from ..auth import hash_password, verify_password, create_access_token, get_current_user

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


class ResetPasswordRequest(BaseModel):
    username: str = Field(min_length=3, max_length=50)
    email: EmailStr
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


# --- 2b. Lupa Password (verifikasi lewat username + email) ---
@router.post("/reset-password")
def reset_password(payload: ResetPasswordRequest, db: Session = Depends(get_db)):
    """Mengganti password bila username dan email cocok.

    Catatan keamanan: aplikasi ini belum memakai layanan email, jadi verifikasi
    dilakukan dengan mencocokkan username + email. Untuk penggunaan publik,
    alur sebaiknya diganti dengan token sekali pakai yang dikirim ke email.
    """
    user = db.query(User).filter(User.username == payload.username.strip()).first()

    # Pesan seragam supaya tidak membocorkan bagian mana yang salah
    if not user or user.email.lower() != payload.email.strip().lower():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Username dan email tidak cocok dengan akun mana pun",
        )

    user.password_hash = hash_password(payload.new_password)
    db.commit()

    return {
        "message": "Password berhasil diganti. Silakan masuk dengan password baru.",
        "username": user.username,
    }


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