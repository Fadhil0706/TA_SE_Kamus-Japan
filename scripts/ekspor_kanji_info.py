#!/usr/bin/env python3
"""Ekspor tabel kanji_info dari database ke backend/app/data/kanji_info.csv.

Berkas CSV ini ikut repo dan dipakai backend untuk mengisi otomatis tabel
kanji_info saat database masih kosong (deploy baru / database baru).

Pakai (dari folder kamus-jepang/, container db hidup):
    python3 scripts/ekspor_kanji_info.py
"""

import csv
import subprocess
import sys
from pathlib import Path

AKAR = Path(__file__).resolve().parent.parent
TUJUAN = AKAR / "backend" / "app" / "data" / "kanji_info.csv"
KOLOM = ["kanji", "arti_id", "arti_en", "onyomi", "kunyomi", "jlpt_level", "stroke_count"]


def mysql(sql: str) -> str:
    perintah = [
        "docker", "compose", "exec", "-T", "db", "sh", "-c",
        'mysql --default-character-set=utf8mb4 -N -B -uroot -p"$MYSQL_ROOT_PASSWORD" "$MYSQL_DATABASE"',
    ]
    proses = subprocess.run(
        perintah, cwd=AKAR, input=sql, capture_output=True, text=True, encoding="utf-8"
    )
    if proses.returncode != 0:
        sys.stderr.write(proses.stderr)
        raise SystemExit("Gagal menjalankan SQL")
    return proses.stdout


def main() -> None:
    keluaran = mysql(
        "SELECT kanji, IFNULL(arti_id,''), IFNULL(arti_en,''), IFNULL(onyomi,''), "
        "IFNULL(kunyomi,''), IFNULL(jlpt_level,''), IFNULL(stroke_count,'') "
        "FROM kanji_info ORDER BY kanji;"
    )
    baris = [b.split("\t")[:7] for b in keluaran.splitlines() if b.strip()]
    TUJUAN.parent.mkdir(parents=True, exist_ok=True)
    with TUJUAN.open("w", newline="", encoding="utf-8") as f:
        penulis = csv.writer(f)
        penulis.writerow(KOLOM)
        penulis.writerows(baris)
    print(f"{len(baris)} baris ditulis ke {TUJUAN}")


if __name__ == "__main__":
    main()
