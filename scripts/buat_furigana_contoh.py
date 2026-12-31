#!/usr/bin/env python3
"""Buat furigana (ruby) untuk contoh kalimat berkanji lalu simpan ke database + data bawaan.

Memakai fugashi + unidic-lite (analisis morfologi Jepang) untuk membaca bacaan tiap token
kanji. Kalimat yang murni hiragana/katakana (tanpa kanji) dilewati — tidak dikonversi.

Persiapan sekali (contoh di WSL):
    uv venv /tmp/furi-env
    uv pip install --python /tmp/furi-env/bin/python fugashi unidic-lite

Pakai (dari folder kamus-jepang/, container db hidup):
    /tmp/furi-env/bin/python scripts/buat_furigana_contoh.py            # simulasi
    /tmp/furi-env/bin/python scripts/buat_furigana_contoh.py --terapkan # tulis DB + data bawaan
"""

import argparse
import csv
import json
import re
import subprocess
import sys
from pathlib import Path

AKAR = Path(__file__).resolve().parent.parent
DATA_BAWAAN = AKAR / "backend" / "app" / "data" / "furigana_contoh.csv"
CADANGAN_JSON = AKAR / "backups" / "furigana_contoh.json"

POLA_KANJI = re.compile(r"[\u4e00-\u9fff]")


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


def esc(teks: str) -> str:
    return (teks or "").replace("\\", "\\\\").replace("'", "\\'")


def katakana_ke_hiragana(teks: str) -> str:
    hasil = []
    for c in teks:
        kode = ord(c)
        if 0x30A1 <= kode <= 0x30F6:      # katakana → hiragana
            hasil.append(chr(kode - 0x60))
        else:
            hasil.append(c)
    return "".join(hasil)


def buat_token(kalimat: str, tagger):
    """Kalimat → [[permukaan, bacaan], [teks_biasa]]; None bila hasil tak cocok kalimat aslinya."""
    token = []
    for kata in tagger(kalimat):
        permukaan = kata.surface
        if not permukaan:
            continue
        baca = None
        if POLA_KANJI.search(permukaan):
            kana = getattr(kata.feature, "kana", None)
            if kana and kana != "*":
                baca = katakana_ke_hiragana(kana)
        if baca and baca != permukaan:
            token.append([permukaan, baca])
        elif token and len(token[-1]) == 1:
            token[-1][0] += permukaan
        else:
            token.append([permukaan])
    if "".join(t[0] for t in token) != kalimat:
        return None
    return token


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--terapkan", action="store_true", help="tulis ke database + data bawaan")
    args = parser.parse_args()

    from fugashi import Tagger

    tagger = Tagger()

    keluaran = mysql("SELECT id, sentence_jp FROM examples ORDER BY id;")
    baris = []
    for teks in keluaran.splitlines():
        if "\t" not in teks:
            continue
        id_teks, kalimat = teks.split("\t", 1)
        if id_teks.isdigit():
            baris.append((int(id_teks), kalimat))

    berkanji = [(i, k) for i, k in baris if POLA_KANJI.search(k)]
    hasil = {}
    gagal = []
    for id_contoh, kalimat in berkanji:
        token = buat_token(kalimat, tagger)
        if token is None or len(token) <= 1 and not any(len(t) == 2 for t in token):
            gagal.append(kalimat)
            continue
        hasil[id_contoh] = token

    print(f"total contoh          : {len(baris)}")
    print(f"berkanji              : {len(berkanji)}")
    print(f"dapat furigana        : {len(hasil)}")
    print(f"dilewati (gagal)      : {len(gagal)} {gagal[:3]}")
    print("contoh:")
    for i, k in berkanji[:2]:
        print("  ", k, "→", json.dumps(hasil.get(i), ensure_ascii=False)[:150])

    CADANGAN_JSON.parent.mkdir(exist_ok=True)
    CADANGAN_JSON.write_text(json.dumps(hasil, ensure_ascii=False), encoding="utf-8")
    print("cadangan json:", CADANGAN_JSON)

    if not args.terapkan:
        print("\nMode simulasi — jalankan dengan --terapkan untuk menulis ke database.")
        return

    # 1) data bawaan (per kalimat unik) — dipakai auto-seed deployment baru
    unik = {}
    for id_contoh, kalimat in berkanji:
        if id_contoh in hasil:
            unik[kalimat] = json.dumps(hasil[id_contoh], ensure_ascii=False, separators=(",", ":"))
    DATA_BAWAAN.parent.mkdir(exist_ok=True)
    with DATA_BAWAAN.open("w", newline="", encoding="utf-8") as f:
        penulis = csv.writer(f)
        penulis.writerow(["sentence_jp", "ruby"])
        for kalimat, ruby in sorted(unik.items()):
            penulis.writerow([kalimat, ruby])
    print(f"data bawaan ditulis: {len(unik)} kalimat → {DATA_BAWAAN}")

    # 2) tulis ke database (batch 200 per UPDATE CASE)
    daftar = list(hasil.items())
    for mulai in range(0, len(daftar), 200):
        potongan = daftar[mulai:mulai + 200]
        nilai = " ".join(
            f"WHEN {i} THEN '{esc(json.dumps(t, ensure_ascii=False, separators=(',', ':')))}'"
            for i, t in potongan
        )
        ids = ", ".join(str(i) for i, _ in potongan)
        mysql(f"UPDATE examples SET sentence_ruby = CASE id {nilai} END WHERE id IN ({ids});")
    print(f"Selesai: {len(daftar)} contoh kalimat diberi furigana.")


if __name__ == "__main__":
    main()
