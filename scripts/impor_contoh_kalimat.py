#!/usr/bin/env python3
"""Impor contoh kalimat massal dari CSV berulang (format Kotoba/kotoba-*.csv).

Format CSV: satu baris = satu contoh kalimat; kata diulang tiap baris.
Kolom: kanji, kana, romaji, meaning_id, part_of_speech, jlpt_level,
       example_jp, example_romaji, example_id

Aturan:
- Kata dicocokkan lewat (kanji, kana); kalimat duplikat per kata dibuang.
- Furigana (sentence_ruby) diisi otomatis lewat app.furigana.ruby_otomatis —
  kalimat murni hiragana dibiarkan tanpa furigana.
- Tidak mengubah data kata (kanji/kana/arti/level); hanya menambah baris examples.

Pakai (dari folder backend, venv backend punya fugashi + SQLAlchemy):
    uv run python ../scripts/impor_contoh_kalimat.py            # simulasi
    uv run python ../scripts/impor_contoh_kalimat.py --terapkan # tulis ke database
    uv run python ../scripts/impor_contoh_kalimat.py --pola "../Kotoba/kotoba-1.csv" --terapkan
"""

import argparse
import csv
import glob
import sys
from collections import Counter
from pathlib import Path

AKAR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(AKAR / "backend"))

from app.database import SessionLocal  # noqa: E402
from app.furigana import ruby_otomatis  # noqa: E402
from app.models import Example, Word  # noqa: E402

KOLOM = ["kanji", "kana", "romaji", "meaning_id", "part_of_speech", "jlpt_level",
         "example_jp", "example_romaji", "example_id"]


def baca_csv(pola: str):
    berkas = sorted(glob.glob(str(AKAR / pola)))
    baris = []
    for f in berkas:
        with open(f, newline="", encoding="utf-8-sig") as fh:
            for r in csv.DictReader(fh):
                baris.append(r)
    return berkas, baris


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pola", default="Kotoba/kotoba-*.csv", help="pola berkas CSV (relatif akar proyek)")
    parser.add_argument("--terapkan", action="store_true", help="tulis ke database")
    args = parser.parse_args()

    berkas, baris = baca_csv(args.pola)
    print(f"berkas CSV     : {len(berkas)} ({', '.join(Path(b).name for b in berkas[:3])} ...)")
    print(f"baris dibaca   : {len(baris)}")

    sesi = SessionLocal()
    try:
        peta_kata = {
            ((w.kanji or "").strip(), w.kana.strip()): w.id
            for w in sesi.query(Word.id, Word.kanji, Word.kana).all()
        }
        sudah_ada = set(
            sesi.query(Example.word_id, Example.sentence_jp).all()
        )

        # kumpulkan contoh per kata (dedupe dalam CSV)
        contoh_baru = {}          # word_id -> list dict
        terlihat = set()
        kata_csv = set()
        duplikat_csv = 0
        duplikat_db = 0
        kosong = 0
        tidak_ketemu = Counter()
        kalimat_tidak_ketemu = set()

        for r in baris:
            kanji = (r.get("kanji") or "").strip()
            kana = (r.get("kana") or "").strip()
            kalimat = (r.get("example_jp") or "").strip()
            if not kana or not kalimat:
                kosong += 1
                continue
            kata_csv.add((kanji, kana))
            wid = peta_kata.get((kanji, kana))
            if wid is None:
                tidak_ketemu[(kanji, kana)] += 1
                kalimat_tidak_ketemu.add(kalimat)
                continue
            kunci = (wid, kalimat)
            if kunci in terlihat:
                duplikat_csv += 1
                continue
            terlihat.add(kunci)
            if kunci in sudah_ada:
                duplikat_db += 1
                continue
            contoh_baru.setdefault(wid, []).append(
                {
                    "word_id": wid,
                    "sentence_jp": kalimat,
                    "sentence_romaji": (r.get("example_romaji") or "").strip() or None,
                    "sentence_id": (r.get("example_id") or "").strip() or kalimat,
                    "sentence_ruby": ruby_otomatis(kalimat),
                }
            )

        total_baru = sum(len(v) for v in contoh_baru.values())
        ber_ruby = sum(1 for v in contoh_baru.values() for c in v if c["sentence_ruby"])
        print(f"kata unik di CSV       : {len(kata_csv)}")
        print(f"kata cocok di DB       : {len(kata_csv) - len(tidak_ketemu)}")
        print(f"kata TIDAK ketemu      : {len(tidak_ketemu)}")
        if tidak_ketemu:
            print("  contoh tak ketemu    :", [f"{k}{v}" for (k, v), n in list(tidak_ketemu.items())[:5]])
        print(f"baris kosong dilewati  : {kosong}")
        print(f"duplikat dalam CSV     : {duplikat_csv}")
        print(f"sudah ada di DB        : {duplikat_db}")
        print(f"contoh baru akan masuk : {total_baru} (ber-furigana: {ber_ruby}, kana-only: {total_baru - ber_ruby})")

        if not args.terapkan:
            print("\nMode simulasi — jalankan dengan --terapkan untuk menulis ke database.")
            return

        ditulis = 0
        for wid, daftar in contoh_baru.items():
            for c in daftar:
                sesi.add(Example(**c))
            ditulis += len(daftar)
        sesi.commit()
        print(f"Selesai: {ditulis} contoh kalimat ditambahkan ke database.")
    finally:
        sesi.close()


if __name__ == "__main__":
    main()
