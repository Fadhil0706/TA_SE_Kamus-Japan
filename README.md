# NihonggoHub — Kamus Bahasa Jepang

![React](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646cff?logo=vite&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.168-009688?logo=fastapi&logoColor=white)
![MySQL](https://img.shields.io/badge/MySQL-8-4479a1?logo=mysql&logoColor=white)

Kamus Jepang–Indonesia berbasis web yang tidak berhenti di "mencari arti kata". Setiap entri
dilengkapi cara baca, audio pelafalan, animasi urutan goresan kanji, dan contoh kalimat — serta
bisa disimpan ke daftar hafalan pribadi lalu diuji dengan flashcard.

Dibuat sebagai **Tugas Akhir** program *Industrial Software Engineer* (Bootcamp Japan).

---

## Daftar Isi

- [Latar Belakang](#latar-belakang)
- [Fitur](#fitur)
- [Teknologi](#teknologi)
- [Arsitektur & Struktur Proyek](#arsitektur--struktur-proyek)
- [Skema Database](#skema-database)
- [Daftar Endpoint API](#daftar-endpoint-api)
- [Format CSV untuk Import Massal](#format-csv-untuk-import-massal)
- [Menjalankan Proyek](#menjalankan-proyek)
- [Menjalankan dengan Docker](#menjalankan-dengan-docker)
- [Pengujian Otomatis](#pengujian-otomatis)
- [Membuat Akun Admin](#membuat-akun-admin)
- [Dataset](#dataset)
- [Batasan & Rencana Pengembangan](#batasan--rencana-pengembangan)

---

## Latar Belakang

Pembelajar bahasa Jepang sering memakai kamus digital yang hanya menampilkan arti kata. Padahal
untuk benar-benar menguasai kosakata, pembelajar perlu tahu **cara baca**, **cara menulis kanji**,
**pelafalan**, **pemakaian dalam kalimat**, dan yang paling penting: **mengulang hafalan**.

NihonggoHub menggabungkan semua itu dalam satu aplikasi:

1. **Cari** — pencarian cepat lintas kanji, kana, romaji, dan arti Indonesia.
2. **Pahami** — cara baca, kelas kata, level JLPT, contoh kalimat, audio, dan urutan goresan kanji.
3. **Hafalkan** — simpan kata favorit, lalu latih dengan flashcard yang bisa diacak.
4. **Kelola** — admin dapat mengimpor ribuan kosakata sekaligus lewat satu file CSV.

---

## Fitur

### Untuk Pengguna

| Fitur | Keterangan |
| --- | --- |
| Pencarian multi-mode | Satu kolom pencarian untuk kanji, hiragana/katakana, romaji, maupun arti Indonesia. Hasil diurutkan relevansi: **kata persis** paling atas → **berawalan** kata dicari → mengandung di tengah kata → arti (mis. cari `kaku` → `書く (kaku)` dulu, `確認 (kakunin)` berikutnya, `近く (chikaku)` paling bawah) |
| Input hiragana langsung | Mode ketik "Hiragana" mengubah `taberu` → `たべる` saat mengetik, memakai `wanakana` |
| Filter JLPT | N5, N4, N3, N2, N1 dengan jumlah kata per level |
| Filter jenis kata | Kata benda, kata sifat -i/-na, kata kerja golongan 1–3, *jidoshi*, *tadoshi* — diproses di server sehingga jumlah dan pagination selalu akurat |
| Kartu kosakata | Kana, kanji besar, romaji, kelas kata, badge level JLPT, dan arti |
| Audio pelafalan | Membaca kata dan contoh kalimat dengan suara Jepang (`ja-JP`) lewat Web Speech API |
| Kelompok kanji dari kartu | Di dalam modal goresan ada tombol **"Lihat kelompok kanji"** yang langsung membuka daftar kosakata yang memakai kanji tersebut |
| Profil pengguna | Foto profil (otomatis diperkecil ke 256 px), nama lengkap, bio, statistik akun, dan panel **Email & Password** untuk mengganti email dan/atau password sendiri (wajib memasukkan password saat ini) |
| Laporan hafalan | Ringkasan bookmark, koleksi pribadi, sesi kuis, akurasi, progres per level JLPT, serta riwayat latihan folder |
| Koleksi pribadi (folder) | Folder **bersarang tanpa batas** — bisa dibuat anak, dipindah ke folder lain, diganti nama, dan dihapus; satu folder bisa punya banyak subfolder |
| Impor CSV pribadi | Unggah CSV milik sendiri ke folder tertentu. **Tidak mengubah kamus utama** — hanya tersimpan untuk pengguna itu |
| Latihan dari folder | Flashcard dan kuis yang dijalankan dari isi folder (termasuk subfoldernya), skor tercatat di riwayat pribadi |
| Flashcard bernilai | Setelah kartu dibalik muncul tombol **← Belum ingat / Sudah ingat →**; di akhir muncul ringkasan ("Sudah ingat 67%") + daftar *Perlu diulang*, dan hasilnya masuk statistik hafalan |
| Ekspor koleksi pribadi | Tombol **⬇ Ekspor CSV** mengunduh isi folder aktif (atau seluruh koleksi) dengan format yang sama seperti template impor |
| Latihan dari pilihan (checkbox) | Centang beberapa folder dan/atau kata → tombol **🎴 Flashcard** / **🎯 Kuis** di bilah aksi memakai gabungan isi folder terpilih (termasuk subfolder) + kata terpilih; label hasil mis. "3 folder" |
| Pindah kata antar folder | Setiap kata punya pilihan folder di tabel koleksi, jadi bisa dipindah tanpa impor ulang |
| Pilih banyak item | Centang beberapa folder dan/atau kata sekaligus → **Kelompokkan ke folder…** (folder yang ada atau folder baru) atau **Hapus** semuanya dalam satu klik; ada tombol pilih-semua di tabel |
| Tampilan responsif | Semua halaman menyesuaikan layar ponsel, tablet, dan desktop: di **desktop** menu utama tampil di **atas** (topbar), di **ponsel/tablet (≤900px)** menu memakai tombol ☰ dengan **drawer kanan** (klik latar/Esc menutup); grid jadi satu kolom, tabel bisa digulir mendatar, tombol folder tetap tampak tanpa hover |
| Kelola folder akar | Tombol aksi (＋ subfolder, ✎ ganti nama, ⇄ pindah, 🗑 hapus) **selalu terlihat** di setiap folder — termasuk folder paling luar — sehingga bisa diubah dari layar sentuh sekalipun |
| Urutan goresan kanji | Klik kanji mana pun → animasi menulis SVG dari KanjiVG, lengkap dengan jumlah goresan, kecepatan animasi, tampil/sembunyi nomor goresan, serta onyomi & kunyomi dari kanjiapi.dev |
| Contoh kalimat + furigana | Kartu kata menampilkan **1 contoh utama** (Jepang + furigana + romaji + terjemahan + 🔊) dan tombol **"📖 Lihat N contoh kalimat →"** yang membuka **modal berpaginasi** (10 contoh per halaman, ← Sebelumnya / Berikutnya, Esc tutup) — siap untuk ±25 contoh per kata tanpa membuat halaman berat. Contoh berkanji otomatis ber-furigana (ruby); kalimat murni kana tetap apa adanya |
| Bookmark / Hafalan Saya | Simpan kata ke akun sendiri, lihat daftarnya, dan jumlahnya tampil di sidebar |
| Kuis hafalan | Diawali layar **pengantar (muqaddimah)**: tujuan kuis, info jumlah kartu & level, 4 langkah cara bermain, dan ringkasan pintasan keyboard. Setelah menekan **"Saya paham, mulai kuis →"**: kartu dua sisi dengan **animasi flip 3D**, mode **acak**, penilaian sendiri (Benar/Salah), skor langsung, dan ringkasan hasil di akhir sesi |
| Statistik hafalan | Halaman statistik: jumlah sesi, total jawaban, akurasi, progres per level JLPT, daftar kata yang sering salah, dan riwayat latihan |
| Halaman per level JLPT | Klik N5–N1 untuk melihat seluruh kosakata level tersebut dengan pagination sendiri plus progres hafalanmu |
| Pencarian lanjutan | Urutkan hasil (terbaru / A–Z / level / jumlah goresan) dan saring berdasarkan jumlah goresan kanji — semuanya dijalankan di server |
| Mode gelap | Tema gelap mengikuti pengaturan sistem, bisa diganti manual lewat tombol di navbar |
| PWA | Bisa dipasang seperti aplikasi (manifest + service worker); halaman tetap terbuka saat offline, data API selalu diambil segar |
| Daftar Kanji (漢字一覧) | Halaman daftar kanji bergaya kartu: **pencarian** (kanji / onyomi & kunyomi kana / romaji / arti), **chip filter level** Semua–N5–N1, penghitung "N Kanji ditemukan", tiap kartu menampilkan kanji besar, arti utama, Onyomi, Kunyomi, dan badge level. Klik kartu → semua kosakata yang memuat kanji itu (lalu klik kanji pada kartu kata untuk animasi goresan) |
| Kuis pra-login (layar tamu) | Pengunjung yang belum login tidak langsung melihat kamus: beranda menampilkan sambutan + **5 soal pilihan ganda** (kanji/kana → arti, level N5) dengan umpan balik instan per soal, skor akhir, tombol **↺ Coba kuisnya lagi**, lalu ajakan **Daftar Gratis / Masuk**; kuis diingat per browser (`localStorage`) sehingga kunjungan berikutnya langsung ke layar ajakan; setelah login kamus penuh terbuka |
| Pencarian tahan sesi | Token JWT disimpan di browser; bila kedaluwarsa, aplikasi memberi tahu dan mengarahkan ke halaman login |
| Responsif | Tata letak menyesuaikan desktop, tablet, dan ponsel |

### Untuk Admin

| Fitur | Keterangan |
| --- | --- |
| Dashboard admin | Statistik total kosakata, pencarian, dan filter level JLPT |
| Import massal CSV | Unggah sekali untuk ribuan baris; ada **pratinjau** sebelum disimpan, baris tidak lengkap ditandai. Kolom `part_of_speech` = `Kata Kerja` (tanpa golongan) otomatis diisi **Gol 1/2/3** dari akhiran kana. Kolom opsional **`jenis`** menerima kunci/alias (`benda`/`noun`/`meishi`, `Gol 1`/`godan`/`Kelompok 1`, `Jidoushi`/`Intransitif`, …), dan form impor punya pilihan **“Jika kolom `jenis` kosong, anggap: ___”** (mis. Kata Benda untuk file kosakata benda). Ringkasan impor menyebut rincian per jenis + `lainnya`. Pilihan jenis bawaan tampil **berdampingan** dengan area unggah berkas agar rapi (di layar ≤760px bertumpuk) |
| Unduh template CSV | Endpoint menyediakan template kolom yang siap diisi |
| Export CSV | Mengunduh seluruh kamus (atau hasil filter) dalam format yang **sama persis** dengan template import, jadi bisa langsung diunggah kembali |
| Anti-duplikat | Kombinasi `kanji` + `kana` yang sama akan **diperbarui**, bukan digandakan |
| Filter jenis kosakata | Dropdown **Semua Jenis Kata** di toolbar tabel kamus (sebelah filter level JLPT): 8 jenis kanonik + **Lainnya (belum bergolongan)**; difilter di server (`?jenis=`) sehingga jumlah & pagination akurat, ikut dipakai Export CSV |
| Ubah jenis kata per baris | Kolom **Jenis Kata** di tabel kamus berupa **dropdown** — pilih jenis baru (8 jenis kanonik) dan perubahan langsung tersimpan (`PATCH /api/words/{id}/jenis`, menerima kunci/alias/label) dengan notifikasi; nilai lama yang tidak kanonik (mis. `Kata Bilangan`) tetap ditampilkan sampai diubah |
| Hapus entri | Tombol ikon 🗑 per baris (dengan tooltip & konfirmasi) — menghapus kosakata beserta contoh kalimat dan bookmark terkait via `ON DELETE CASCADE` |
| Pilih banyak & hapus massal | Kotak centang di tabel kamus (plus pilih-semua per halaman) → bilah **"N kosakata dipilih"** dengan tombol **🗑 Hapus terpilih**; contoh kalimat & bookmark ikut terhapus |
| Manajemen pengguna | Tab **Pengguna** di dashboard admin: daftar akun + jumlah kata tersimpan, koleksi pribadi, sesi kuis, akurasi; tombol jadikan admin/pengguna dan hapus akun |
| Progres belajar pengguna | Kartu ringkas (total pengguna · aktif 7 hari terakhir · rata-rata akurasi), kolom **Progres** berisi bar "kata dikuasai / kata disimpan" (dikuasai = pernah dijawab benar di kuis) + akurasi + terakhir aktif, filter status (Semua / Pernah aktif / Belum mulai) dan urut "paling aktif"; tombol **Lihat progres** membuka modal rinci: ringkasan, progres per level JLPT, 5 kata paling sering salah, dan 5 sesi terakhir (kuis kamus & latihan koleksi) |
| Pengaman peran | Admin tidak bisa menurunkan atau menghapus akunnya sendiri, dan sistem menolak bila admin terakhir akan hilang |

### Keamanan Akun

| Fitur | Keterangan |
| --- | --- |
| Pembatas percobaan login | Maksimal **5 kali gagal / 60 detik** per kombinasi username + IP → balasan `429` "Terlalu banyak percobaan login…"; login berhasil mereset hitungan |
| Token JWT 24 jam | Token ditandatangani HS256; berlaku 24 jam, lalu pengguna login ulang |
| Reset password aman | Token sekali pakai, disimpan sebagai hash SHA-256, berlaku 30 menit |

### Autentikasi & Peran

- Registrasi memakai **username**, **email**, dan **password** dengan aturan: username 3–50
  karakter (huruf, angka, `.`, `_`, `-`) dan password minimal 8 karakter.
- Login bisa memakai **username atau email**.
- **Lupa password**: permintaan reset mengirim **tautan sekali pakai** (berlaku 30 menit) ke email
  terdaftar. Tanpa konfigurasi SMTP, tautan dicetak ke log backend agar fitur tetap bisa didemokan.
- Password di-hash dengan **bcrypt**; sesi memakai **JWT** berlaku 24 jam.
- Dua peran: `user` (fitur hafalan) dan `admin` (dashboard pengelolaan).
- Route `/admin` dijaga di sisi klien dan setiap aksi tulis divalidasi kembali di server.

---

## Teknologi

| Lapisan | Teknologi |
| --- | --- |
| Frontend | React 19, Vite 8, React Router 7, `wanakana` (konversi kana/romaji) |
| Komponen UI | `@radix-ui/react-dialog` (modal aksesibel), `sonner` (notifikasi toast) |
| Styling | CSS murni dengan design token (`src/index.css`) — tanpa framework CSS |
| Backend | FastAPI, Pydantic, SQLAlchemy 2, Uvicorn |
| Autentikasi | `python-jose` (JWT), `passlib[bcrypt]` |
| Database | MySQL 8 (`utf8mb4`), driver PyMySQL |
| API eksternal | [KanjiVG](https://kanjivg.tagaini.net/) (SVG goresan), [kanjiapi.dev](https://kanjiapi.dev/) (onyomi/kunyomi) |
| Audio | Web Speech API bawaan browser |

---

## Aksesibilitas & Pengalaman Pengguna

Target yang diikuti: **WCAG 2.2** (kontras, keyboard, fokus, target sentuh).

| Aspek | Implementasi |
| --- | --- |
| Modal | Semua modal (flashcard, kuis, goresan kanji) memakai `@radix-ui/react-dialog` lewat komponen `src/components/Modal.jsx`: **focus trap**, tombol **Esc** menutup, klik latar menutup, `role="dialog"` + `aria-modal="true"` + `aria-labelledby` |
| Fokus | Setelah modal ditutup, fokus dikembalikan ke tombol pemicu |
| Keyboard | Tombol kanji pada kartu kata memakai elemen `<button>` (bisa dijangkau Tab dan diaktifkan Enter/Spasi); flashcard & kuis punya navigasi ← → Spasi Esc — di kuis: Spasi balik kartu, **→ Benar**, **← Salah** |
| Notifikasi | Pesan aksi (ekspor CSV, email uji, hapus kata, sukses/gagal bookmark) memakai **toast** `sonner` (`aria-live="polite"`), bukan `alert()` browser |
| Tema | Dark mode berbasis design token; modal kanji tidak lagi memaksa warna putih di tema gelap |
| Gerak | Semua animasi berhenti otomatis saat pengguna memilih `prefers-reduced-motion: reduce` |
| PWA | `sw.js` versi cache dinaikkan + `index.html`/`sw.js` selalu diambil dari jaringan; nginx memberi `Cache-Control` tepat sehingga **tidak ada halaman blank** setelah build ulang |

> **Tips:** setelah `docker compose up -d --build`, kalau halaman terasa masih memakai versi lama, tekan `Ctrl+Shift+R` (hard refresh) sekali.

---

## Arsitektur & Struktur Proyek

```
kamus-jepang/
├── backend/
│   ├── app/
│   │   ├── main.py           # Inisialisasi FastAPI, CORS, registrasi router
│   │   ├── database.py       # Engine & session SQLAlchemy (DATABASE_URL dari .env)
│   │   ├── models.py         # Model User, Word, Example, Bookmark
│   │   ├── auth.py           # Hash password, JWT, dependency get_current_user
│   │   └── routers/
│   │       ├── users.py      # Registrasi, login, profil, bookmark
│   │       └── words.py      # Pencarian, detail, kanji, import CSV (admin), CRUD
│   ├── schema.sql            # DDL MySQL (users, words, examples, bookmarks)
│   ├── seed_kamus.csv        # Contoh data untuk uji import
│   └── pyproject.toml        # Dependency (dikelola uv)
├── frontend/
│   ├── src/
│   │   ├── api.js            # Pembungkus fetch, token, penanganan error
│   │   ├── index.css         # Design system (token, komponen, responsif)
│   │   ├── App.jsx           # Navbar, routing, guard admin
│   │   ├── pages/            # HomePage, LoginPage, AdminDashboard
│   │   └── components/       # WordCard, FlashcardModal, KanjiStrokeModal, CsvUploader
│   └── vite.config.js        # Konfigurasi Vite (polling untuk WSL /mnt/c)
├── db/
│   ├── schema.sql            # DDL MySQL (dijalankan otomatis oleh container db)
│   └── seed.sql              # data awal: 343 kosakata + contoh kalimat + akun admin
├── docker-compose.yml        # menyalakan db + api + web sekaligus
├── .env.example              # contoh konfigurasi (salin jadi .env)
├── Kotoba/                   # 25 file CSV dataset kosakata
├── Kanji_N5_Lengkap.csv      # Dataset kanji/kosakata N5 (327 entri)
└── jlpt_n5_40_words.csv      # Sampel 40 kata N5
```

**Alur data singkat**

```
Browser (React SPA)
   │  fetch + Bearer token
   ▼
FastAPI  ──►  SQLAlchemy  ──►  MySQL
   │
   └─►  KanjiVG & kanjiapi.dev (hanya dari browser, untuk modal goresan)
```

Frontend memakai `API_BASE_URL = http://127.0.0.1:8000/api`, sehingga backend harus berjalan
sebelum frontend dibuka.

---

## Skema Database

```
users                        words
─────                        ─────
id            PK             id            PK
username      UNIQUE         kanji         NULL-able
email         UNIQUE         kana          NOT NULL
password_hash                romaji        NOT NULL
role          admin|user     meaning_id    TEXT
full_name / bio / avatar
created_at                   part_of_speech
                             jlpt_level    N5..N1|Umum
                             created_at, updated_at
                             UNIQUE (kanji, kana)   ← kunci anti-duplikat

password_resets
───────────────
id          PK
user_id     FK → users
token_hash  UNIQUE (hash SHA-256 dari token email)
expires_at  TIMESTAMP
used_at     NULL-able (sekali pakai)
created_at

quiz_sessions                quiz_answers
─────────────                ────────────
id            PK             id         PK
user_id       FK → users     session_id FK → quiz_sessions
jlpt_level    NULL-able      word_id    FK → words
total_questions              is_correct BOOLEAN
correct_answers
created_at

folders                              user_words
───────                              ──────────
id          PK                       id              PK
user_id     FK → users               user_id         FK → users
parent_id   FK → folders (NULL =      folder_id       FK → folders (NULL = tanpa folder)
            folder paling luar)      kanji / kana / romaji
name        VARCHAR(60)              meaning_id      TEXT
created_at / updated_at              part_of_speech / jlpt_level
(bersarang bebas: folder bisa        example_jp / example_romaji / example_id
 punya anak & dipindah)              created_at
                                     (terpisah dari tabel `words` → tidak
                                      mengubah kamus utama)

personal_quiz_sessions
──────────────────────
id, user_id FK → users, folder_id FK → folders (NULL-able)
folder_name VARCHAR(60), total_questions, correct_answers, created_at

word_strokes
────────────
word_id  PK, FK → words
strokes  INT (jumlah goresan kanji, sumber KanjiVG)

examples                     bookmarks
────────                     ─────────
id            PK             id         PK
word_id       FK → words     user_id    FK → users
sentence_jp   TEXT           word_id    FK → words
sentence_romaji NULL-able    created_at
sentence_id   TEXT           UNIQUE (user_id, word_id)
```

`examples` dan `bookmarks` memakai `ON DELETE CASCADE`, jadi menghapus satu kata otomatis
membersihkan contoh kalimat dan bookmark yang menunjuk ke kata tersebut.

---

## Daftar Endpoint API

Base URL: `http://127.0.0.1:8000/api`

### Users (`/api/users`)

| Method | Endpoint | Akses | Keterangan |
| --- | --- | --- | --- |
| POST | `/register` | Publik | Daftar akun baru (peran default `user`) |
| POST | `/login` | Publik | Login via username/email, mengembalikan JWT + data user |
| POST | `/forgot-password` | Publik | Kirim tautan reset ke email terdaftar (respons selalu sama) |
| POST | `/reset-password-token` | Publik | Ganti password memakai token dari tautan email |
| POST | `/admin/test-email` | Admin | Kirim email percobaan untuk memeriksa pengaturan SMTP |
| GET | `/me` | Login | Profil user yang sedang login |
| GET | `/bookmarks` | Login | Daftar kata yang disimpan |
| POST | `/bookmarks/{word_id}` | Login | Toggle simpan/hapus bookmark |

### Words (`/api/words`)

| Method | Endpoint | Akses | Keterangan |
| --- | --- | --- | --- |
| GET | `/` | Publik | Pencarian berhalaman (`q`, `jlpt`, `pos`, `jenis`, `sort`, `strokes_min`/`strokes_max`, `page`, `limit`). `jenis` menerima kunci kanonik (`benda`, `sifat-i`, `sifat-na`, `kerja-1/2/3`, `jidoshi`, `tadoshi`), alias (`godan`), label, atau `lainnya` (di luar 8 jenis). Tiap item membawa `examples` **1 contoh utama** + `jumlah_contoh` (total) agar respons tetap ringan |
| GET | `/{word_id}` | Publik | Detail satu kosakata beserta **semua** contoh kalimat + `jumlah_contoh` |
| GET | `/{word_id}/examples` | Publik | Contoh kalimat berpaginasi (`page`, `limit` maks 50; default 10): `total`, `total_pages`, `items` (dengan `sentence_ruby`) — dipakai modal "Lihat N contoh kalimat" |
| GET | `/kanji-index` | Publik | Indeks seluruh kanji: `kanji`, `count`, `arti` (Bahasa Indonesia), `onyomi[]`, `kunyomi[]`, `jlpt_level`, `stroke_count` |
| GET | `/kanji/{karakter}` | Publik | Semua kosakata yang memuat kanji tersebut |
| GET | `/admin/template-csv` | Publik | Unduh template CSV import (kolom `kanji, kana, romaji, meaning_id, part_of_speech, jenis, jlpt_level, example_jp, example_romaji, example_id`) |
| GET | `/admin/export-csv` | Admin | Ekspor kamus ke CSV (format identik dengan template import); mendukung filter `q`, `jlpt`, `pos`, `jenis` |
| POST | `/admin/import-csv` | Admin | Import massal dari file CSV; field multipart opsional `default_jenis` (kunci kanonik `benda`, `sifat-i`, `sifat-na`, `kerja-1`, `kerja-2`, `kerja-3`, `jidoshi`, `tadoshi`) untuk baris yang kolom `jenis`-nya kosong. Respons memuat `per_jenis` (8 jenis + `lainnya`) dan `jenis_default` |
| POST | `/` | Admin | Tambah satu kosakata |
| PUT | `/{word_id}` | Admin | Perbarui kosakata |
| PATCH | `/{word_id}/jenis` | Admin | Ubah jenis kata (`part_of_speech`) satu kosakata; body `{"jenis": "kerja-1"}` (kunci/alias/label) → 400 bila jenis tidak dikenal, 404 bila kata tidak ada |
| DELETE | `/{word_id}` | Admin | Hapus kosakata |
| POST | `/admin/batch-delete` | Admin | Hapus banyak kosakata sekaligus (body `{word_ids: [...]}`) |

### Profil & Manajemen Pengguna (`/api/users`)

| Method | Endpoint | Akses | Keterangan |
| --- | --- | --- | --- |
| GET | `/me/profile` | Login | Profil + statistik (bookmark, koleksi, sesi kuis, akurasi) |
| PUT | `/me/profile` | Login | Ubah nama lengkap, bio, foto profil (data URL) |
| GET | `/admin/users` | Admin | Daftar pengguna + progres: `bookmarks`, `mastered` (kata pernah benar), `progress` (%), `folders`, `personal_words`, `quiz_sessions`, `personal_sessions`, `accuracy`, `personal_accuracy`, `last_active`; parameter `q`, `status` (`pernah`/`belum` aktif), `sort` (`aktif` = aktivitas terbaru), `page`, `limit`; respons menyertakan `ringkasan` (`total_users`, `aktif_7_hari`, `rata_akurasi`) |
| GET | `/admin/users/{id}/progress` | Admin | Rincian progres satu pengguna: `ringkasan`, `per_level` (disimpan/dikuasai/dijawab/akurasi per JLPT), `sering_salah` (5 kata), `riwayat` (5 sesi terakhir kuis kamus + latihan koleksi) |
| PATCH | `/admin/users/{id}` | Admin | Ubah peran (`admin`/`user`) |
| PATCH | `/me/credentials` | Login | Pengguna/admin mengganti email & password sendiri (wajib `current_password`) |
| DELETE | `/admin/users/{id}` | Admin | Hapus pengguna beserta seluruh datanya |

### Koleksi Pribadi (`/api/folders`)

| Method | Endpoint | Akses | Keterangan |
| --- | --- | --- | --- |
| GET | `/` | Login | Pohon folder bersarang + jumlah kata |
| POST | `/` | Login | Buat folder (opsional `parent_id` untuk subfolder) |
| PATCH | `/{id}` | Login | Ganti nama dan/atau pindah folder (menolak perpindahan ke turunannya sendiri) |
| DELETE | `/{id}` | Login | Hapus folder beserta subfolder & katanya |
| POST | `/import-csv` | Login | Impor CSV ke koleksi pribadi (`?folder_id=`) |
| GET | `/words` | Login | Daftar kata (filter `folder_id`, `include_children`, `q`) |
| PATCH | `/words/{id}` | Login | Pindahkan kata ke folder lain |
| DELETE | `/words/{id}` | Login | Hapus kata dari koleksi pribadi |
| POST | `/sessions` | Login | Simpan skor latihan dari folder (atau `label` bebas, mis. "3 folder") |
| POST | `/words/pick` | Login | Ambil semua kata dari folder terpilih (termasuk subfolder) + kata terpilih, untuk latihan |
| GET | `/export-csv` | Login | Unduh koleksi pribadi (atau satu folder) sebagai CSV format template |
| GET | `/sessions` | Login | Riwayat latihan folder |
| POST | `/batch/move` | Login | Pindahkan banyak folder & kata ke satu folder tujuan (menolak ke subfolder sendiri / nama kembar) |
| POST | `/batch/delete` | Login | Hapus banyak folder (beserta isinya) dan kata sekaligus |

### Kuis & Statistik (`/api/quiz`)

| Method | Endpoint | Akses | Keterangan |
| --- | --- | --- | --- |
| GET | `/pra-login` | Publik | Kuis pra-login: 5 soal pilihan ganda acak (`id`, `kanji`, `kana`, `romaji`, `jlpt_level`, `pilihan[4]`, `jawaban` = indeks benar) dari kosakata N5; tidak menyimpan sesi/skor |
| POST | `/sessions` | Login | Menyimpan satu sesi latihan (`answers: [{word_id, is_correct}]`) |
| GET | `/sessions` | Login | Riwayat sesi latihan (terbaru dulu) |
| GET | `/stats` | Login | Total, akurasi, progres per JLPT, kata tersulit, sesi terakhir |
| DELETE | `/sessions` | Login | Menghapus seluruh riwayat latihan milik user |

Dokumentasi interaktif (Swagger) tersedia di `http://127.0.0.1:8000/docs`.

---

## Format CSV untuk Import Massal

Kolom **wajib**: `kana`, `romaji`, `meaning_id`
Kolom **opsional**: `kanji`, `part_of_speech`, `jlpt_level`, `example_jp`, `example_romaji`, `example_id`

```csv
kanji,kana,romaji,meaning_id,part_of_speech,jlpt_level,example_jp,example_romaji,example_id
食べる,たべる,taberu,makan,Kata Kerja (Gol 2),N5,朝ごはんを食べます。,Asagohan o tabemasu.,Saya makan sarapan.
先生,せんせい,sensei,"guru, dosen",Kata Benda,N5,先生は毎日日本語を教えています。,Sensei wa mainichi nihongo o oshiete imasu.,Guru mengajar bahasa Jepang setiap hari.
```

**Export CSV (tombol ⬇ Export CSV di panel admin)**

Hasil export memakai kolom dan urutan yang sama dengan tabel di atas, sehingga bisa langsung
di-import kembali:

- **Satu baris per contoh kalimat.** Kata dengan 3 contoh menjadi 3 baris dengan kolom kata yang
  sama — importer memperbarui kata yang sama (upsert) lalu menambahkan contohnya, bukan
  menggandakan kata.
- Kata tanpa contoh tetap diekspor (kolom `example_*` kosong).
- Berkas memakai BOM UTF-8 agar rapi saat dibuka di Excel; importer mengabaikan BOM.
- Filter pencarian/level yang aktif di panel admin ikut diterapkan saat export.
- Ekspor lalu impor ulang **tidak mengubah apa pun** (idempoten) — diuji otomatis.

Aturan import:

- File harus **UTF-8** (BOM boleh, akan diabaikan) dan berekstensi `.csv`.
- Baris dengan kolom wajib kosong akan **dilewati**, dan nomor barisnya dilaporkan pada hasil import.
- Kata dengan `kanji` + `kana` yang sudah ada akan **diperbarui** (upsert), bukan digandakan.
- `jlpt_level` di luar `N5..N1`/`Umum` otomatis dianggap `Umum`.

---

## Menjalankan Proyek

### Prasyarat

- Python ≥ 3.12 dan [`uv`](https://docs.astral.sh/uv/)
- Node.js 22 LTS dan npm (Vite 8 mensyaratkan minimal 20.19+ atau 22.12+)
- MySQL 8 yang aktif

### 1. Siapkan database

Pilihan paling mudah: pakai MySQL milik Docker. Cukup menyalakan layanan `db` saja — port-nya
dibuka di `127.0.0.1:3307` (3307 dipakai agar tidak bentrok dengan MySQL yang sudah terpasang di
port 3306) dan seluruh tabel + data contoh sudah terisi otomatis.

```bash
docker compose up -d db
```

Kalau ingin memakai MySQL sendiri di komputer:

```bash
mysql -u root -p < db/schema.sql
mysql -u root -p < db/seed.sql
```

### 2. Backend

```bash
cd backend

# buat file .env (berisi alamat database yang akan dipakai)
cat > .env <<'EOF'
DATABASE_URL=mysql+pymysql://kamus:<PASSWORD>@127.0.0.1:3307/kamus_jepang
SECRET_KEY=ganti-dengan-string-acak-panjang
EOF

uv sync
uv run uvicorn app.main:app --reload
```

API berjalan di `http://127.0.0.1:8000` (dokumentasi: `/docs`).

- Isi `<PASSWORD>` disamakan dengan `MYSQL_PASSWORD` di `.env` root (dipakai Docker).
- Kalau memakai MySQL sendiri, ganti `127.0.0.1:3307` menjadi `127.0.0.1:3306` dan sesuaikan
  user/password-nya.
- `DATABASE_URL` boleh dikosongkan **asal** variabel `MYSQL_USER`, `MYSQL_PASSWORD`, dan
  `MYSQL_DATABASE` tersedia — backend akan menyusun alamatnya otomatis. Bila semuanya tidak ada,
  backend berhenti dengan pesan yang menjelaskan apa yang harus diisi (bukan error SQLAlchemy
  `Expected string or URL object, got None`).
- **Kalau muncul `Backend tidak bisa menyambung ke database di 127.0.0.1:3307`**: database belum
  menyala. Jalankan `docker compose up -d db` (container mati ketika WSL/komputer di-restart).
  Layanan `db` sudah diberi `restart: unless-stopped`, jadi ia ikut menyala otomatis begitu Docker
  berjalan.

> Menjalankan dari WSL dengan proyek di `/mnt/c`? Tambahkan `WATCHFILES_FORCE_POLLING=1` di depan
> perintah uvicorn agar auto-reload bekerja:
> `WATCHFILES_FORCE_POLLING=1 uv run uvicorn app.main:app --reload`

### 3. Frontend

```bash
cd frontend
npm install
npm run dev
```

Buka `http://localhost:5173`.

> Backend hanya mengizinkan origin `http://localhost:5173` dan `http://127.0.0.1:5173`
> (lihat `allow_origins` di `backend/app/main.py`). Menjalankan frontend di port lain akan membuat
> semua request gagal dengan pesan "Tidak bisa terhubung ke server".

### 4. Build produksi (opsional)

```bash
cd frontend
npm run build     # hasil di frontend/dist
npm run preview
```

---

## Menjalankan dengan Docker

Cara tercepat mencoba aplikasi: satu perintah menyalakan database, API, dan web sekaligus.

```bash
cp .env.example .env      # lalu isi password MySQL & SECRET_KEY
docker compose up --build
```

| Alamat | Isi |
| --- | --- |
| http://localhost:8080 | Aplikasi web (React, disajikan nginx) |
| http://localhost:8000/docs | Dokumentasi API (Swagger) |
| `db:3306` | MySQL, hanya bisa diakses dari jaringan internal Compose |

**Layanan pada `docker-compose.yml`**

| Service | Folder | Keterangan |
| --- | --- | --- |
| `db` | `db/` | MySQL 8.4. `db/schema.sql` lalu `db/seed.sql` dijalankan **sekali** saat volume masih kosong, sehingga kamus langsung berisi 343 kosakata + 2.868 contoh kalimat |
| `api` | `backend/` | FastAPI (uvicorn, `0.0.0.0:8000`), dependensi dipasang dengan `uv sync --frozen --no-dev` |
| `web` | `frontend/` | Multi-stage build: Vite membangun berkas statis, lalu disajikan nginx |

**Akun admin contoh (dari seed):** `admin` / `admin12345`

**Hal yang perlu diingat**

- Di dalam container, alamat database adalah **`db`**, bukan `localhost`.
- Data tersimpan di volume `db-data`, jadi tetap ada setelah `docker compose down` maupun `up` ulang. Untuk menghapusnya: `docker compose down -v`.
- `schema.sql`/`seed.sql` hanya dijalankan saat volume **masih kosong**. Setelah mengubahnya: `docker compose down -v` lalu `up --build`.
- Alamat API ditanam ke JavaScript saat build (`ARG VITE_API_URL=http://localhost:8000`), jadi mengubahnya butuh build ulang (`up --build`).
- Bila password MySQL mengandung karakter khusus (`@`, `:`, `/`), URL-encode dulu di `DATABASE_URL`.
- Berkas `.env`, `node_modules`, dan `.venv` tidak ikut ke image maupun ke repo (lihat `.gitignore` dan `.dockerignore`).

## Pengujian Otomatis

Backend dilengkapi test suite (`backend/tests/`) berbasis **pytest** + `TestClient`. Seluruh test
berjalan di atas **SQLite sementara**, jadi tidak menyentuh database MySQL produksi.

```bash
cd backend
uv sync            # memasang dev dependency (pytest, httpx)
uv run pytest      # menjalankan seluruh test
```

| Berkas | Cakupan |
| --- | --- |
| `tests/test_auth.py` | Registrasi, validasi input, login via username/email, password salah, token tidak valid |
| `tests/test_words.py` | Pencarian (kanji/romaji/arti), filter JLPT, pagination, detail kata, indeks kanji, kata per kanji, karakter kanji tidak valid |
| `tests/test_bookmarks.py` | Toggle bookmark, daftar hafalan, isolasi data antar user, cascade saat kata dihapus admin |
| `tests/test_admin.py` | Hak akses admin, import CSV (valid, upsert tanpa duplikat, baris tidak lengkap, header salah), kolom `jenis` + alias + `default_jenis` + ringkasan `per_jenis`, template CSV, CRUD kata |

Status terakhir: **187 passed** (termasuk kuis/statistik, filter lanjutan, lupa password + SMTP, ekspor CSV, koleksi pribadi + folder bersarang, aksi massal, profil + avatar, manajemen pengguna, pembatas percobaan login, ekspor koleksi pribadi, klasifikasi golongan kata kerja otomatis saat impor, kolom `jenis` + jenis bawaan saat impor, pemetaan alias jenis kata, pengaturan email/password sendiri di halaman profil, info kanji pada indeks kanji, pengisian otomatis kanji_info dari data bawaan, ubah jenis kata per baris + filter jenis kosakata di panel admin, kuis pra-login untuk pengunjung, progres belajar pengguna di manajemen pengguna admin, furigana contoh kalimat, urutan relevansi pencarian, furigana otomatis saat impor/tambah/ubah kata, serta contoh kalimat berpaginasi + impor contoh massal).

## Membuat Akun Admin

Registrasi publik **selalu** menghasilkan peran `user` — tidak ada tombol daftar admin, supaya
siapa pun tidak bisa membuat akun pengelola sendiri. Ada dua cara menjadi admin:

**1. Pakai akun admin bawaan (Docker)**

Data awal (`db/seed.sql`) sudah berisi satu akun admin:

| Username | Password |
| --- | --- |
| `admin` | `admin12345` |

Langsung masuk lewat `/login`, aplikasi akan mengarahkan ke `/admin`.

**2. Promosikan akun yang sudah terdaftar**

Daftar dulu lewat aplikasi (peran `user`), lalu ubah perannya:

```bash
# Docker
docker compose exec db mysql -uroot -p"$MYSQL_ROOT_PASSWORD" kamus_jepang \
  -e "UPDATE users SET role='admin' WHERE username='username_kamu';"

# MySQL lokal (mode dev)
mysql -u USER -p kamus_jepang \
  -e "UPDATE users SET role='admin' WHERE username='username_kamu';"
```

Logout lalu login lagi (token baru membawa peran `admin`), kemudian buka `/admin`.
Alternatif tanpa SQL: minta bantuan akun admin yang sudah ada.

## Lupa Password

Alur: `/login` → **Lupa password?** → masukkan email → buka tautan di email → isi password baru
di halaman `/reset-password`.

Detail teknis:

- Token acak 32 byte; yang disimpan di database hanya **hash SHA-256**-nya.
- Berlaku **30 menit**, hanya bisa dipakai **sekali**, dan permintaan baru otomatis membatalkan
  token sebelumnya.
- Respons API selalu sama ("jika email terdaftar, tautan sudah dikirim") agar tidak bisa dipakai
  menebak email mana yang ada.

**Konfigurasi email.** Isi variabel berikut di `.env` agar email benar-benar terkirim:

```env
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=akun@gmail.com
SMTP_PASSWORD=app-password-gmail
SMTP_FROM=akun@gmail.com
SMTP_USE_SSL=false
FRONTEND_URL=http://localhost:8080
```

- **Gmail:** aktifkan 2FA lalu buat *App Password* (jangan pakai password akun).
- **Mailtrap / Ethereal:** cocok untuk demo — email tidak masuk ke penerima asli, cukup dilihat di
  dashboard mereka.
- **Port 465 (SSL):** `SMTP_USE_SSL` boleh dikosongkan, backend mendeteksinya otomatis dari port.
- **Tanpa `SMTP_HOST`:** tautan tidak terkirim, tetapi tercetak di log:

  ```bash
  docker compose logs api | grep "LUPA PASSWORD"
  ```

**Memeriksa pengaturan email.** Panel uji email di dashboard admin sudah dihapus — alur lupa password
ada di halaman login. Untuk memeriksa konfigurasi SMTP, pakai endpoint API (khusus admin):

```bash
curl -X POST http://127.0.0.1:8000/api/users/admin/test-email \
  -H "Authorization: Bearer <TOKEN_ADMIN>" \
  -H "Content-Type: application/json" \
  -d '{"email":"emailkamu@gmail.com"}'
```

Respons `POST /api/users/forgot-password` juga menyertakan `email_sent` dan `smtp_configured`
supaya frontend bisa menjelaskan ke pengguna apakah email benar-benar terkirim.

> **Catatan keamanan:** belum ada pembatasan jumlah permintaan (rate limit). Untuk produksi,
> tambahkan pembatasan per IP/email dan pertimbangkan verifikasi tambahan sebelum mengganti
> password.

---

## Dataset

| Berkas | Isi |
| --- | --- |
| `Kotoba/kotoba-1.csv` … `kotoba-25.csv` | ±3.700 baris data kosakata mentah (kanji, kana, romaji, arti, kelas kata, JLPT, contoh kalimat) |
| `Kanji_N5_Lengkap.csv` | 327 entri kosakata/kanji level N5 |
| `backend/seed_kamus.csv` | Contoh kecil untuk menguji fitur import |
| `jlpt_n5_40_words.csv` | Sampel 40 kata N5 |

Data disimpan ke database melalui fitur **Import CSV** di dashboard admin (bukan dibaca langsung
oleh frontend), sehingga kamus bisa diperluas tanpa mengubah kode.

### Klasifikasi golongan kata kerja

Kolom `part_of_speech` sebagian berisi "Kata Kerja" tanpa keterangan golongan. Skrip
`scripts/klasifikasi_verba.py` menebak golongan dari akhiran kana:

| Akhiran | Golongan |
| --- | --- |
| `する` (サ変), `来る`/`〜て来る` | **Gol 3** |
| `-iru` / `-eru` (baris i/e), kecuali daftar pengecualian (帰る, 入る, 走る, 切る, 知る, 要る, …) | **Gol 2** (ichidan) |
| `う く ぐ す つ ぬ ぶ む` dan `-る` baris a/u/o | **Gol 1** (godan) |
| Tanpa okurigana (kata benda), katakana semua, frasa | dibiarkan — ditandai `PERIKSA` |

Aturan yang sama dipakai **otomatis saat Import CSV** (`backend/app/verb_classifier.py`):
baris dengan `part_of_speech` = `Kata Kerja` langsung tersimpan sebagai `Kata Kerja (Gol 1/2/3)`;
yang tidak dikenali dibiarkan `Kata Kerja` dan tidak dihitung. Respons impor memuat `auto_grouped`.

```bash
python3 scripts/klasifikasi_verba.py            # simulasi, laporan → backups/klasifikasi_verba.csv
python3 scripts/klasifikasi_verba.py --terapkan # tulis ke database (data lama)
```

Hasil pada data saat ini: 431 Gol 1 · 212 Gol 2 · 202 Gol 3 · **378 ditandai PERIKSA**
(321 kata benda ber-kanji tanpa okurigana seperti 牛乳, 音楽, 銀行; 53 katakana seperti ミルク,
ペットボトル; sisanya frasa/1 kana). Daftar lengkap ada di `backups/klasifikasi_verba.csv`.

### Info kanji (arti, bacaan, level)

Kolom pencarian & kartu Daftar Kanji memerlukan arti, Onyomi, Kunyomi, dan level per kanji.
Data ini disimpan di tabel `kanji_info`. Untuk **deploy baru / database baru**, data bawaan 1.325 kanji
disimpan di **`backend/app/data/kanji_info.csv`** dan otomatis diisikan backend saat start bila tabel
`kanji_info` masih kosong (log API: `Migrasi: kanji_info diisi dari data bawaan (1325 kanji)`) — jadi
deploy tidak perlu menjalankan skrip KANJIDIC2 maupun akses internet. Isi awal itu dibuat oleh skrip
`scripts/isi_info_kanji.py`:

- **Bacaan & arti Inggris** dari [KANJIDIC2](https://www.edrdg.org/wiki/index.php/KANJIDIC_Project) (diunduh sekali ke `backups/kanjidic2.xml.gz`).
- **Arti Indonesia** dari kata ber-kanji tunggal di kamus (mis. `一 → satu`, 359 kanji). Untuk 966 kanji lainnya, arti Inggris KANJIDIC2 **diterjemahkan otomatis ke Bahasa Indonesia** oleh `scripts/terjemahkan_arti_kanji.py` sehingga **semua 1.325 kanji berbahasa Indonesia**.
- **Level JLPT** = level paling dasar di antara kata kamus yang memuat kanji itu (N5 → N1; sisanya `Umum`).
- **Goresan** dari `stroke_count` KANJIDIC2.

```bash
python3 scripts/isi_info_kanji.py            # simulasi + laporan
python3 scripts/isi_info_kanji.py --terapkan # tulis/refresh tabel kanji_info
python3 scripts/terjemahkan_arti_kanji.py --terapkan  # arti kanji tanpa arti Indonesia → diterjemahkan (en→id)
```

`terjemahkan_arti_kanji.py` memakai endpoint terjemahan publik Google (`translate.googleapis.com`,
fallback MyMemory), melewati kanji yang sudah punya `arti_id`, menyimpan laporan ke
`backups/arti_kanji_terjemahan.csv`, dan aman dijalankan ulang (melanjutkan yang belum selesai).

Hasil pada data saat ini: **1.325 kanji** (N5 143 · N4 373 · N3 805 · Umum 4), **1.325 punya arti
Indonesia** (359 dari kosakata, 966 hasil terjemahan otomatis; kolom `arti_en` asli tetap disimpan).
Jalankan ulang kedua skrip setelah menambah kosakata baru berkanji, lalu perbarui berkas data bawaan:

```bash
python3 scripts/ekspor_kanji_info.py   # tulis ulang backend/app/data/kanji_info.csv dari database
```

commit `backend/app/data/kanji_info.csv` agar deploy berikutnya ikut membawa data terbaru.

### Furigana contoh kalimat

Contoh kalimat berkanji diberi **furigana** (token ruby `[["漢字","かんじ"], ...]`) di kolom
`examples.sentence_ruby` (kolom ditambahkan otomatis oleh migrasi di `main.py`).

**Otomatis untuk data baru:** `fugashi` + `unidic-lite` (analisis morfologi Jepang) adalah
dependensi backend (`pyproject.toml`/`uv.lock`, ikut terpasang di image Docker saat deploy).
Modul `backend/app/furigana.py` (`ruby_otomatis()`) dipanggil setiap kali contoh kalimat masuk
lewat **Import CSV admin**, **tambah kata**, atau **ubah kata** — contoh berkanji langsung
mendapat `sentence_ruby`; kalimat murni hiragana/katakana tidak dikonversi (menghindari salah
kanji). Bila paket tidak tersedia, fungsi mengembalikan `None` dan aplikasi tetap jalan.
Skrip `scripts/buat_furigana_contoh.py` tetap dipakai untuk **backfill** contoh lama &
memperbarui data bawaan (memakai logika modul yang sama):

```bash
# persiapan sekali (di luar dependensi backend)
uv venv /tmp/furi-env && uv pip install --python /tmp/furi-env/bin/python fugashi unidic-lite
/tmp/furi-env/bin/python scripts/buat_furigana_contoh.py            # simulasi
/tmp/furi-env/bin/python scripts/buat_furigana_contoh.py --terapkan # tulis DB + data bawaan
```

`--terapkan` juga menulis `backend/app/data/furigana_contoh.csv` (4.354 kalimat unik, ±585 KB)
yang otomatis mengisi `sentence_ruby` yang masih kosong saat backend start di database baru
(log: `Migrasi: furigana contoh kalimat diisi dari data bawaan (N kalimat)`). Hasil saat ini:
**4.462 dari 4.470** contoh berkanji mendapat furigana (8 kalimat bervariasi garis miring dilewati).

### Impor contoh kalimat massal (format berulang)

Untuk menambah banyak contoh kalimat per kata dari CSV berulang (satu baris = satu contoh,
kata diulang tiap baris — format sama dengan `Kotoba/kotoba-*.csv`), gunakan skrip:

```bash
cd backend
uv run python ../scripts/impor_contoh_kalimat.py                                   # simulasi
uv run python ../scripts/impor_contoh_kalimat.py --terapkan                        # tulis ke DB
uv run python ../scripts/impor_contoh_kalimat.py --pola "../Kotoba/kotoba-1.csv" --terapkan
```

Skrip mencocokkan kata lewat (`kanji`, `kana`), membuang duplikat kalimat per kata, mengisi
furigana otomatis untuk kalimat berkanji, tidak mengubah data kata, dan melaporkan jumlah
contoh baru. Disarankan `bash scripts/backup.sh` dulu sebelum `--terapkan`.

---

## Backup & Restore Database

Database MySQL berjalan di container `db` dengan volume `kamus-jepang_db-data` — data tetap aman
walau container dihapus, asalkan volume tidak ikut dihapus (`docker compose down -v`).

```bash
# Backup → berkas backups/kamus_jepang-YYYYMMDD-HHMMSS.sql
bash scripts/backup.sh

# Kembalikan dari berkas backup
bash scripts/restore.sh backups/kamus_jepang-20261229-061900.sql
```

Folder `backups/` sudah masuk `.gitignore` (tidak ikut ter-commit).

---

## Integrasi Berkelanjutan (CI)

`.github/workflows/ci.yml` berjalan otomatis pada setiap push ke `main` dan pull request:

| Job | Isi |
| --- | --- |
| **backend** | `uv sync` + `uv run pytest` (tes memakai SQLite, tidak butuh MySQL) |
| **frontend** | `npm ci` + `npx vite build` — memastikan halaman tetap bisa dibangun |

Selain itu ada `release.yml` (bawaan repo) yang membangun image Docker `api` & `web` saat tag `v*` dibuat.

---

## Batasan & Rencana Pengembangan

**Batasan saat ini**

- Audio pelafalan memakai Web Speech API; kualitas suara berbeda tiap browser/sistem operasi.
- Modal urutan goresan butuh koneksi internet (KanjiVG & kanjiapi.dev diambil langsung dari browser).
- Pencarian memakai `LIKE %kata%`; untuk data puluhan ribu kata perlu full-text index.
- Foto profil disimpan sebagai teks data URL di database (maks ±300 KB setelah diperkecil di browser); untuk skala besar sebaiknya dipindah ke penyimpanan berkas.
- Pengulangan kata salah masih manual ("Ulangi" di akhir sesi); belum ada penjadwalan *spaced repetition* otomatis.
- Pembatas percobaan login disimpan di memori proses (cukup untuk satu server; untuk beberapa worker perlu Redis).
- Belum ada tes frontend otomatis (baru 113 tes API/backend).
- Belum ada halaman detail per level JLPT (daftar kata seluruh level + progres).

**Rencana pengembangan**

- *Spaced repetition* sederhana: kata yang sering salah dijadwalkan muncul lagi (1 → 3 → 7 hari).
- Pencarian lanjutan (radikal kanji, jumlah goresan) dan indeks full-text.
- Tes frontend (Vitest + React Testing Library) dan tes end-to-end.
- Deploy ke server dengan HTTPS + domain, serta penyimpanan foto profil di object storage.

---

## Penulis

**Muhammad Fadhil** — ID Peserta: **P05**

Tugas Akhir *Industrial Software Engineer*, Bootcamp Japan.

Repo: [github.com/Fadhil0706/TA_SE_Kamus-Japan](https://github.com/Fadhil0706/TA_SE_Kamus-Japan)
