from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .database import engine, Base
from .routers import words, users, quiz

# Pastikan tabel sinkron dengan model
Base.metadata.create_all(bind=engine)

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
