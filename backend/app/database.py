import os
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

# Muat backend/.env lebih dulu (lokasi tetap, walaupun perintah dijalankan dari folder lain),
# lalu .env di direktori kerja bila ada.
BACKEND_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BACKEND_DIR / ".env")
load_dotenv()


def _resolve_database_url() -> str:
    """Ambil DATABASE_URL dari lingkungan, atau susun dari variabel MYSQL_*.

    Bila keduanya tidak tersedia, beri pesan yang jelas — bukan error SQLAlchemy
    'Expected string or URL object, got None' yang membingungkan.
    """
    url = (os.getenv("DATABASE_URL") or "").strip()
    if url:
        return url

    user = os.getenv("MYSQL_USER")
    password = os.getenv("MYSQL_PASSWORD")
    database = os.getenv("MYSQL_DATABASE")
    if user and password and database:
        host = os.getenv("MYSQL_HOST", "127.0.0.1")
        port = os.getenv("MYSQL_PORT", "3306")
        return f"mysql+pymysql://{user}:{password}@{host}:{port}/{database}"

    raise RuntimeError(
        "DATABASE_URL belum diatur, jadi backend tidak tahu harus menyambung ke database mana.\n"
        "Cara memperbaiki:\n"
        "  1) Buat berkas backend/.env (contoh ada di .env.example) lalu isi, misalnya:\n"
        "     DATABASE_URL=mysql+pymysql://kamus:password@127.0.0.1:3307/kamus_jepang\n"
        "  2) Atau jalankan semuanya lewat Docker: docker compose up -d\n"
        f" (berkas yang dicari: {BACKEND_DIR / '.env'})"
    )


DATABASE_URL = _resolve_database_url()

engine = create_engine(
    DATABASE_URL,
    pool_pre_ping=True,
    pool_recycle=3600,
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
