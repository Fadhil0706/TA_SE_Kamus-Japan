from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.engine import make_url
from sqlalchemy.exc import OperationalError

from .database import Base, DATABASE_URL, engine
from .routers import folders, quiz, users, words


def _tambah_kolom_baru() -> None:
    """Tambahkan kolom profil pada tabel users bila database lama belum memilikinya.

    create_all() hanya membuat tabel baru, tidak mengubah tabel yang sudah ada —
    jadi kolom full_name/bio/avatar perlu ditambahkan manual (khusus MySQL).
    """
    from sqlalchemy import inspect, text

    try:
        inspector = inspect(engine)
        if "users" not in inspector.get_table_names():
            return
        kolom = {c["name"] for c in inspector.get_columns("users")}
        tambahan = {
            "full_name": "VARCHAR(100) NULL",
            "bio": "VARCHAR(255) NULL",
            "avatar": "TEXT NULL",
        }
        kurang = {nama: tipe for nama, tipe in tambahan.items() if nama not in kolom}
        if not kurang:
            return
        with engine.begin() as koneksi:
            for nama, tipe in kurang.items():
                koneksi.execute(text(f"ALTER TABLE users ADD COLUMN {nama} {tipe}"))
        print("Migrasi: kolom ditambahkan ke tabel users →", ", ".join(kurang))
    except Exception as exc:  # pragma: no cover - hanya untuk database baru/lama
        print("Peringatan migrasi kolom users:", exc)


def _pastikan_database_terhubung() -> None:
    """Buat tabel, dan beri pesan jelas bila database belum menyala."""
    try:
        Base.metadata.create_all(bind=engine)
        _tambah_kolom_baru()
    except OperationalError as exc:
        alamat = make_url(DATABASE_URL)
        tujuan = f"{alamat.host or '?'}:{alamat.port or '?'}"
        raise RuntimeError(
            f"Backend tidak bisa menyambung ke database di {tujuan}.\n"
            f"Penyebab paling umum: database belum dinyalakan.\n"
            f"  • Kalau memakai Docker (disarankan):  docker compose up -d db\n"
            f"  • Kalau memakai MySQL sendiri: pastikan MySQL jalan, lalu sesuaikan\n"
            f"    DATABASE_URL di backend/.env (host/port/user/password).\n"
            f"Detail error: {exc.orig if hasattr(exc, 'orig') else exc}"
        ) from exc


# Pastikan tabel sinkron dengan model (sekaligus memeriksa koneksi database)
_pastikan_database_terhubung()

app = FastAPI(
    title="API Kamus Bahasa Jepang",
    description="Backend kamus Jepang-Indonesia dengan sistem Admin Bulk Import & User Bookmark",
    version="1.0.0",
)

# Izinkan akses dari Frontend React (Vite default port 5173)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",  # dev server Vite
        "http://127.0.0.1:5173",
        "http://localhost:8080",  # frontend dari Docker (nginx)
        "http://127.0.0.1:8080",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    # Agar frontend bisa membaca nama berkas & jumlah baris dari header respons
    expose_headers=["Content-Disposition", "X-Total-Words", "X-Total-Examples"],
)

# Daftarkan router (akan kita isi di langkah berikutnya)
app.include_router(users.router, prefix="/api/users", tags=["Users & Auth"])
app.include_router(words.router, prefix="/api/words", tags=["Words & Kamus"])
app.include_router(quiz.router, prefix="/api/quiz", tags=["Kuis & Statistik"])
app.include_router(folders.router, prefix="/api/folders", tags=["Koleksi Pribadi"])


@app.get("/")
def root():
    return {"status": "ok", "message": "API Kamus Bahasa Jepang aktif"}
