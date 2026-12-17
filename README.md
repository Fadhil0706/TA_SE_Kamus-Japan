# NihongoHub — Kamus Bahasa Jepang

Aplikasi kamus Jepang–Indonesia dengan fokus latihan kosakata: cari arti kata, lihat urutan
goresan kanji, dengar pelafalan, simpan kata, dan uji hafalan lewat flashcard.

## Fitur

- **Pencarian multi-mode** — kanji, hiragana, romaji, atau arti Indonesia; mendukung input
  hiragana langsung (IME mode) lewat `wanakana`.
- **Filter JLPT & jenis kata** — N5–N1, kata benda, kata sifat -i/-na, kata kerja golongan 1–3,
  jidoshi, tadoshi.
- **Urutan goresan kanji** — animasi SVG dari KanjiVG, lengkap dengan onyomi/kunyomi dari
  kanjiapi.dev dan pengaturan kecepatan.
- **Audio pelafalan** — Web Speech API (`ja-JP`) untuk kata dan contoh kalimat.
- **Hafalan pribadi** — bookmark per akun dan mode kuis flashcard.
- **Panel admin** — import massal kosakata via CSV (anti-duplikat), pencarian, filter, dan hapus entri.

## Stack

| Bagian | Teknologi |
| --- | --- |
| Frontend | React 19, Vite 8, React Router, wanakana |
| Backend | FastAPI, SQLAlchemy, JWT (OAuth2 password flow) |
| Database | PostgreSQL (via `DATABASE_URL`) |

## Struktur Proyek

```
kamus-jepang/
├── backend/            # FastAPI: app/ (models, routers, auth), schema.sql, seed CSV
├── frontend/           # React + Vite: src/pages, src/components, src/index.css (design system)
├── Kotoba/             # Dataset kosakata (CSV)
└── Kanji_N5_Lengkap.csv
```

## Menjalankan

**Backend** (butuh Python ≥ 3.11 dan [uv](https://docs.astral.sh/uv/)):

```bash
cd backend
# buat file .env berisi DATABASE_URL dan SECRET_KEY
uv sync
uv run uvicorn app.main:app --reload
```

API tersedia di `http://127.0.0.1:8000` (dokumentasi: `/docs`).

**Frontend**:

```bash
cd frontend
npm install
npm run dev
```

Buka `http://localhost:5173`. Backend mengizinkan origin `localhost:5173`, jadi jalankan
frontend di port tersebut (atau sesuaikan `allow_origins` di `backend/app/main.py`).
