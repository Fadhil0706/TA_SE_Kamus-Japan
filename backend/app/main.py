from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.engine import make_url
from sqlalchemy.exc import OperationalError

from .database import Base, DATABASE_URL, engine
from .routers import quiz, users, words


def _pastikan_database_terhubung() -> None:
    """Buat tabel, dan beri pesan jelas bila database belum menyala."""
    try:
        Base.metadata.create_all(bind=engine)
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


@app.get("/")
def root():
    return {"status": "ok", "message": "API Kamus Bahasa Jepang aktif"}
