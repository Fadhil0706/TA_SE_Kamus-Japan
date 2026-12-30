#!/usr/bin/env python3
"""Isi tabel kanji_info (arti, onyomi, kunyomi, level, goresan) untuk semua kanji di kamus.

Sumber: KANJIDIC2 (EDRDG) untuk bacaan/arti Inggris, dan tabel `words` untuk arti Indonesia
(kata ber-kanji tunggal) serta level JLPT (level termudah kata yang memuat kanji tsb).

Pakai (dari folder kamus-jepang/, setelah container api/db hidup):
    python3 scripts/isi_info_kanji.py            # simulasi, hanya laporan
    python3 scripts/isi_info_kanji.py --terapkan # tulis/refresh ke tabel kanji_info
"""

import argparse
import gzip
import subprocess
import sys
import urllib.request
import xml.etree.ElementTree as ET
from collections import Counter
from pathlib import Path

AKAR = Path(__file__).resolve().parent.parent
CACHE = AKAR / "backups" / "kanjidic2.xml.gz"
URL = "https://www.edrdg.org/pub/Nihongo/kanjidic2.xml.gz"
URUTAN_LEVEL = {"N5": 5, "N4": 4, "N3": 3, "N2": 2, "N1": 1, "Umum": 0}


def is_kanji(c: str) -> bool:
    return "\u4e00" <= c <= "\u9fff"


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


def unduh_kanjidic() -> None:
    if CACHE.exists() and CACHE.stat().st_size > 100_000:
        return
    CACHE.parent.mkdir(exist_ok=True)
    print("Mengunduh KANJIDIC2:", URL)
    with urllib.request.urlopen(URL, timeout=90) as r, open(CACHE, "wb") as f:
        f.write(r.read())
    print("tersimpan:", CACHE, f"({CACHE.stat().st_size / 1e6:.1f} MB)")


def baca_kanjidic() -> dict:
    data = {}
    with gzip.open(CACHE, "rb") as f:
        akar = ET.parse(f).getroot()
    for karakter in akar.iter("character"):
        literal = karakter.findtext("literal")
        if not literal:
            continue
        on, kun, arti_en = [], [], []
        for baca in karakter.iter("reading"):
            tipe, isi = baca.attrib.get("r_type"), (baca.text or "").strip()
            if tipe == "ja_on":
                on.append(isi)
            elif tipe == "ja_kun":
                kun.append(isi.replace(".", "-").rstrip("-"))   # "ひと-" -> "ひと"
        for m in karakter.iter("meaning"):
            if "m_lang" not in m.attrib and m.text:      # hanya arti berbahasa Inggris
                arti_en.append(m.text.strip())
        goresan = karakter.findtext("misc/stroke_count")
        data[literal] = {
            "onyomi": on,
            "kunyomi": kun,
            "arti_en": ", ".join(arti_en[:3]),
            "stroke_count": int(goresan) if goresan and goresan.isdigit() else None,
        }
    return data


def kumpulkan_dari_kamus():
    keluaran = mysql("SELECT IFNULL(kanji,''), jlpt_level, meaning_id FROM words;")
    level_kanji: dict[str, str] = {}
    arti_tunggal: dict[str, tuple[int, str]] = {}

    for baris in keluaran.splitlines():
        bagian = baris.split("\t")
        if len(bagian) < 3:
            continue
        kanji, lvl, arti = bagian[0].strip(), bagian[1].strip(), bagian[2].strip()
        if not kanji:
            continue
        skor = URUTAN_LEVEL.get(lvl, 0)
        for c in {x for x in kanji if is_kanji(x)}:
            if c not in level_kanji or skor > URUTAN_LEVEL.get(level_kanji[c], 0):
                level_kanji[c] = lvl if lvl in URUTAN_LEVEL else "Umum"
        if len(kanji) == 1:
            lama = arti_tunggal.get(kanji)
            if lama is None or skor > lama[0]:
                arti_tunggal[kanji] = (skor, arti)

    return level_kanji, arti_tunggal


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--terapkan", action="store_true", help="tulis ke tabel kanji_info")
    args = parser.parse_args()

    unduh_kanjidic()
    kanjidic = baca_kanjidic()
    level_kanji, arti_tunggal = kumpulkan_dari_kamus()

    baris = []
    ada_di_kd, ada_arti_id, tanpa_data = 0, 0, 0
    for kanji in sorted(level_kanji):
        kd = kanjidic.get(kanji)
        if kd:
            ada_di_kd += 1
        else:
            tanpa_data += 1
            kd = {"onyomi": [], "kunyomi": [], "arti_en": "", "stroke_count": None}
        arti_id = arti_tunggal.get(kanji, (0, ""))[1] or None
        if arti_id:
            ada_arti_id += 1
        baris.append({
            "kanji": kanji,
            "arti_id": arti_id,
            "arti_en": kd["arti_en"] or None,
            "onyomi": ", ".join(kd["onyomi"]) or None,
            "kunyomi": ", ".join(kd["kunyomi"]) or None,
            "jlpt_level": level_kanji[kanji],
            "stroke_count": kd["stroke_count"],
        })

    print(f"kanji unik di kamus : {len(baris)}")
    print(f"ada di KANJIDIC2    : {ada_di_kd} (tidak ada: {tanpa_data})")
    print(f"punya arti Indonesia: {ada_arti_id} (fallback arti Inggris: {len(baris) - ada_arti_id})")
    print("sebaran level       :", dict(Counter(b["jlpt_level"] for b in baris)))
    print("contoh:")
    for b in baris[:3]:
        print("  ", b)

    if not args.terapkan:
        print("\nMode simulasi — jalankan dengan --terapkan untuk menulis ke database.")
        return

    def nilai(v):
        return "NULL" if v is None else "'" + esc(str(v)) + "'"

    sql = []
    for i in range(0, len(baris), 200):
        potongan = baris[i:i + 200]
        values = ",\n".join(
            "(" + ", ".join([
                nilai(b["kanji"]), nilai(b["arti_id"]), nilai(b["arti_en"]),
                nilai(b["onyomi"]), nilai(b["kunyomi"]), nilai(b["jlpt_level"]),
                "NULL" if b["stroke_count"] is None else str(b["stroke_count"]),
            ]) + ")"
            for b in potongan
        )
        sql.append(
            "INSERT INTO kanji_info (kanji, arti_id, arti_en, onyomi, kunyomi, jlpt_level, stroke_count) "
            "VALUES " + values + " "
            "ON DUPLICATE KEY UPDATE arti_id=VALUES(arti_id), arti_en=VALUES(arti_en), "
            "onyomi=VALUES(onyomi), kunyomi=VALUES(kunyomi), jlpt_level=VALUES(jlpt_level), "
            "stroke_count=VALUES(stroke_count);"
        )
    mysql("\n".join(sql))
    print(f"\nSelesai: {len(baris)} baris kanji_info ditulis.")


if __name__ == "__main__":
    main()
