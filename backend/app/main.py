import csv
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.engine import make_url
from sqlalchemy.exc import OperationalError

from .database import Base, DATABASE_URL, SessionLocal, engine
from .routers import folders, quiz, users, words

DATA_KANJI = Path(__file__).resolve().parent / "data" / "kanji_info.csv"


def _tambah_kolom_baru() -> None:
    """Tambahkan kolom baru pada tabel lama yang dibuat sebelum kolomnya ada.

    create_all() hanya membuat tabel baru, tidak mengubah tabel yang sudah ada —
    jadi kolom seperti users.full_name/bio/avatar atau examples.sentence_ruby
    perlu ditambahkan manual lewat ALTER TABLE.
    """
    from sqlalchemy import inspect, text

    try:
        inspector = inspect(engine)
        tabel_ada = set(inspector.get_table_names())
        tambahan = {
            "users": {
                "full_name": "VARCHAR(100) NULL",
                "bio": "VARCHAR(255) NULL",
                "avatar": "TEXT NULL",
            },
            "examples": {
                "sentence_ruby": "TEXT NULL",
            },
        }
        for tabel, kolom_baru in tambahan.items():
            if tabel not in tabel_ada:
                continue
            kolom = {c["name"] for c in inspector.get_columns(tabel)}
            kurang = {nama: tipe for nama, tipe in kolom_baru.items() if nama not in kolom}
            if not kurang:
                continue
            with engine.begin() as koneksi:
                for nama, tipe in kurang.items():
                    koneksi.execute(text(f"ALTER TABLE {tabel} ADD COLUMN {nama} {tipe}"))
            print(f"Migrasi: kolom ditambahkan ke tabel {tabel} →", ", ".join(kurang))
    except Exception as exc:  # pragma: no cover - hanya untuk database baru/lama
        print("Peringatan migrasi kolom:", exc)


def _isi_kanji_info_bawaan() -> None:
    """Isi tabel kanji_info dari berkas data bawaan bila tabelnya masih kosong.

    Data arti/bacaan/goresan kanji ikut repo di app/data/kanji_info.csv sehingga
    deployment baru atau database baru langsung punya isi halaman Daftar Kanji,
    tanpa perlu menjalankan skrip KANJIDIC2 atau akses internet.
    """
    from sqlalchemy import inspect, text

    try:
        inspector = inspect(engine)
        if "kanji_info" not in inspector.get_table_names() or not DATA_KANJI.exists():
            return

        with engine.connect() as koneksi:
            jumlah = koneksi.execute(text("SELECT COUNT(*) FROM kanji_info")).scalar() or 0
        if jumlah > 0:
            return

        baris = []
        with DATA_KANJI.open(newline="", encoding="utf-8") as f:
            for r in csv.DictReader(f):
                baris.append(
                    {
                        "kanji": r["kanji"],
                        "arti_id": r["arti_id"] or None,
                        "arti_en": r["arti_en"] or None,
                        "onyomi": r["onyomi"] or None,
                        "kunyomi": r["kunyomi"] or None,
                        "jlpt_level": r["jlpt_level"] or None,
                        "stroke_count": int(r["stroke_count"]) if r["stroke_count"] else None,
                    }
                )
        if not baris:
            return

        from .models import KanjiInfo

        with SessionLocal() as sesi:
            sesi.bulk_insert_mappings(KanjiInfo, baris)
            sesi.commit()
        print(f"Migrasi: kanji_info diisi dari data bawaan ({len(baris)} kanji)")
    except Exception as exc:  # pragma: no cover - jangan menggagalkan start aplikasi
        print("Peringatan mengisi kanji_info:", exc)


DATA_FURIGANA = Path(__file__).resolve().parent / "data" / "furigana_contoh.csv"


def _isi_furigana_bawaan() -> None:
    """Isi furigana contoh kalimat berkanji dari berkas data bawaan (bila belum terisi).

    Berkas app/data/furigana_contoh.csv memuat pasangan kalimat Jepang → token furigana
    (JSON). Contoh yang sentence_ruby-nya masih NULL dicocokkan berdasarkan kalimatnya,
    sehingga deployment baru / database baru langsung punya furigana tanpa menjalankan
    skrip fugashi.
    """
    from sqlalchemy import inspect

    try:
        inspector = inspect(engine)
        if "examples" not in inspector.get_table_names() or not DATA_FURIGANA.exists():
            return

        from .models import Example

        with SessionLocal() as sesi:
            kosong = (
                sesi.query(Example)
                .filter(Example.sentence_ruby.is_(None))
                .all()
            )
            if not kosong:
                return
            peta = {}
            with DATA_FURIGANA.open(newline="", encoding="utf-8") as f:
                for baris in csv.DictReader(f):
                    peta[baris["sentence_jp"]] = baris["ruby"]
            if not peta:
                return
            diisi = 0
            for contoh in kosong:
                ruby = peta.get(contoh.sentence_jp)
                if ruby:
                    contoh.sentence_ruby = ruby
                    diisi += 1
            sesi.commit()
        if diisi:
            print(f"Migrasi: furigana contoh kalimat diisi dari data bawaan ({diisi} kalimat)")
    except Exception as exc:  # pragma: no cover - jangan menggagalkan start aplikasi
        print("Peringatan mengisi furigana:", exc)


def _pastikan_database_terhubung() -> None:
    """Buat tabel, dan beri pesan jelas bila database belum menyala."""
    try:
        Base.metadata.create_all(bind=engine)
        _tambah_kolom_baru()
        _isi_kanji_info_bawaan()
        _isi_furigana_bawaan()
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
