#!/usr/bin/env python3
"""Terjemahkan arti Inggris kanji (KANJIDIC2) ke Bahasa Indonesia untuk kanji yang belum punya arti_id.

Mengisi kolom kanji_info.arti_id dari kanji_info.arti_en memakai terjemahan otomatis
(Google Translate endpoint publik; fallback MyMemory). Hasil disimpan ke database sehingga
tidak perlu diterjemahkan ulang; laporan ditulis ke backups/arti_kanji_terjemahan.csv.

Pakai (dari folder kamus-jepang/, container db hidup):
    python3 scripts/terjemahkan_arti_kanji.py              # simulasi 5 kanji pertama
    python3 scripts/terjemahkan_arti_kanji.py --batas 20   # simulasi 20 kanji
    python3 scripts/terjemahkan_arti_kanji.py --terapkan   # terjemahkan semua yang belum punya arti_id
"""

import argparse
import csv
import json
import re
import subprocess
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

AKAR = Path(__file__).resolve().parent.parent
LAPORAN = AKAR / "backups" / "arti_kanji_terjemahan.csv"
URL_GOOGLE = "https://translate.googleapis.com/translate_a/single"
URL_MYMEMORY = "https://api.mymemory.translated.net/get"
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36"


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


def esc(teks) -> str:
    return (teks or "").replace("\\", "\\\\").replace("'", "\\'")


def rapikan_teks_en(teks: str) -> str:
    """Buang penanda seperti '(no.1)' agar hasil terjemahan lebih bersih."""
    teks = re.sub(r"\s*\(no\.\s*\d+\)", "", teks or "", flags=re.I)
    return re.sub(r"\s+", " ", teks).strip(" ,;")


def terjemahkan(teks: str) -> str | None:
    """Terjemahkan teks Inggris -> Indonesia; coba Google lalu MyMemory."""
    q = urllib.parse.quote(teks)
    try:
        req = urllib.request.Request(
            f"{URL_GOOGLE}?client=gtx&sl=en&tl=id&dt=t&q={q}", headers={"User-Agent": UA}
        )
        with urllib.request.urlopen(req, timeout=20) as r:
            data = json.loads(r.read().decode("utf-8"))
        hasil = "".join(seg[0] for seg in data[0] if seg and seg[0]).strip()
        if hasil:
            return hasil
    except Exception as exc:  # pragma: no cover - tergantung jaringan
        print("  Google gagal:", exc, file=sys.stderr)

    try:
        req = urllib.request.Request(
            f"{URL_MYMEMORY}?q={q}&langpair=en|id", headers={"User-Agent": UA}
        )
        with urllib.request.urlopen(req, timeout=20) as r:
            data = json.loads(r.read().decode("utf-8"))
        hasil = (data.get("responseData") or {}).get("translatedText") or ""
        if hasil:
            return hasil.strip()
    except Exception as exc:  # pragma: no cover
        print("  MyMemory gagal:", exc, file=sys.stderr)
    return None


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--terapkan", action="store_true", help="tulis hasil ke database")
    parser.add_argument("--batas", type=int, default=0, help="batasi jumlah kanji (0 = semua)")
    args = parser.parse_args()

    keluaran = mysql(
        "SELECT kanji, IFNULL(arti_en,'') FROM kanji_info "
        "WHERE (arti_id IS NULL OR arti_id='') AND arti_en IS NOT NULL AND arti_en<>'' "
        "ORDER BY kanji;"
    )
    baris = [b.split("\t") for b in keluaran.splitlines() if b.strip()]
    if args.batas:
        baris = baris[: args.batas]

    print(f"kanji tanpa arti Indonesia: {len(baris)}")
    if not baris:
        print("Semua kanji sudah punya arti_id. Tidak ada yang diterjemahkan.")
        return

    hasil_semua, gagal = [], []
    for i, (kanji, en) in enumerate(baris, 1):
        bersih = rapikan_teks_en(en)
        id_teks = terjemahkan(bersih) if bersih else None
        if not id_teks:
            gagal.append(kanji)
            print(f"[{i}/{len(baris)}] {kanji} GAGAL ({en})")
            continue
        id_teks = id_teks[:255]
        hasil_semua.append((kanji, en, id_teks))
        if i <= 8 or i % 100 == 0:
            print(f"[{i}/{len(baris)}] {kanji}: {en!r} -> {id_teks!r}")
        time.sleep(0.12)   # sopan ke layanan terjemahan

    print(f"\nberhasil diterjemahkan: {len(hasil_semua)} · gagal: {len(gagal)} {gagal[:10] if gagal else ''}")

    if not args.terapkan:
        print("\nMode simulasi — jalankan dengan --terapkan untuk menulis ke database.")
        return

    if hasil_semua:
        LAPORAN.parent.mkdir(exist_ok=True)
        with LAPORAN.open("w", newline="", encoding="utf-8-sig") as f:
            w = csv.writer(f)
            w.writerow(["kanji", "arti_en", "arti_id"])
            w.writerows(hasil_semua)
        print("laporan:", LAPORAN)

        sql = []
        for i in range(0, len(hasil_semua), 200):
            potongan = hasil_semua[i:i + 200]
            sql.append(
                "UPDATE kanji_info SET arti_id = CASE kanji "
                + " ".join(f"WHEN '{esc(k)}' THEN '{esc(v)}'" for k, _, v in potongan)
                + " END WHERE kanji IN ("
                + ", ".join(f"'{esc(k)}'" for k, _, _ in potongan)
                + ");"
            )
        mysql("\n".join(sql))
        print(f"Selesai: {len(hasil_semua)} arti kanji diterjemahkan & disimpan.")


if __name__ == "__main__":
    main()
