#!/usr/bin/env python3
"""Klasifikasi kata kerja yang belum punya golongan (part_of_speech = 'Kata Kerja').

Aturan (berdasarkan akhiran kana / 送り仮名):
  - berakhiran する            → Gol 3 (verba サ変)
  - 来る / 〜て来る            → Gol 3 (verba tak beraturan)
  - berakhiran -iru / -eru     → Gol 2 (ichidan), kecuali daftar pengecualian
  - berakhiran うくぐすつぬぶむる lainnya → Gol 1 (godan)
  - entri yang jelas bukan verba (kata benda ber-kanji tanpa okurigana,
    katakana semua, frasa, dsb.) → dibiarkan, dicatat sebagai PERIKSA

Pakai:
    python3 scripts/klasifikasi_verba.py            # simulasi (tidak mengubah DB)
    python3 scripts/klasifikasi_verba.py --terapkan # tulis perubahan ke DB
"""

import argparse
import csv
import subprocess
import sys
from collections import Counter
from pathlib import Path

AKAR = Path(__file__).resolve().parent.parent

# (kanji, kana) yang berakhiran -iru/-eru tetapi sebenarnya Gol 1 (godan)
PENGECUALIAN_GODAN = {
    ("帰る", "かえる"), ("入る", "はいる"), ("走る", "はしる"), ("切る", "きる"),
    ("知る", "しる"), ("要る", "いる"), ("減る", "へる"), ("限る", "かぎる"),
    ("握る", "にぎる"), ("混じる", "まじる"), ("滑る", "すべる"), ("すべる", "すべる"),
    ("喋る", "しゃべる"), ("しゃべる", "しゃべる"), ("蹴る", "ける"), ("焦る", "あせる"),
    ("練る", "ねる"), ("照る", "てる"), ("湿る", "しめる"), ("茂る", "しげる"),
    ("覆る", "くつがえる"), ("遮る", "さえぎる"), ("罵る", "ののしる"), ("散る", "ちる"),
    ("契る", "ちぎる"), ("弄る", "いじる"), ("蘇る", "よみがえる"), ("捻る", "ひねる"),
    ("参る", "まいる"), ("齧る", "かじる"), ("うねる", "うねる"), ("せびる", "せびる"),
    ("びびる", "びびる"), ("みなぎる", "みなぎる"), ("まみれる", "まみれる"),
}

DAN_I = set("いきぎしじちにひびみり")
DAN_E = set("えけげせぜてでねへべめれ")
AKHIRAN_GODAN = set("うくぐすつぬぶむ")
LABEL = {"kerja-1": "Kata Kerja (Gol 1)", "kerja-2": "Kata Kerja (Gol 2)", "kerja-3": "Kata Kerja (Gol 3)"}


def ke_hiragana(teks: str) -> str:
    hasil = []
    for c in teks:
        o = ord(c)
        hasil.append(chr(o - 0x60) if 0x30A1 <= o <= 0x30F6 else c)
    return "".join(hasil)


def ada_hiragana(teks: str) -> bool:
    return any(0x3040 <= ord(c) <= 0x309F for c in teks)


def semua_katakana(teks: str) -> bool:
    return bool(teks) and all(0x30A0 <= ord(c) <= 0x30FF or c == "ー" for c in teks)


def klasifikasi(kanji: str, kana: str):
    """Kembalikan (jenis, alasan). jenis: kerja-1|kerja-2|kerja-3|periksa."""
    kana = kana.strip()
    if not kana:
        return "periksa", "kana kosong"
    if semua_katakana(kana):
        return "periksa", "kana katakana semua (kemungkinan kata benda)"
    if any(c in kana for c in " 　、。？?！!"):
        return "periksa", "berisi spasi/tanda baca (kemungkinan frasa)"
    if len(kana) == 1:
        return "periksa", "hanya 1 kana (kemungkinan kata benda)"

    # Kanji tanpa okurigana hiragana & bukan する/くる → hampir pasti kata benda
    if kanji and not ada_hiragana(kanji) and not kana.endswith(("する", "くる")):
        return "periksa", "tanpa okurigana (kemungkinan kata benda)"

    h = ke_hiragana(kana)

    if h.endswith("する"):
        return "kerja-3", "akhiran する (サ変)"
    if h.endswith("くる"):
        if "来" in kanji:
            return "kerja-3", "〜来る (tak beraturan)"
        return "kerja-1", "akhiran くる (bukan 来る)"

    akhir = h[-1]
    if akhir == "ぬ":
        return "kerja-1", "akhiran ぬ"
    if akhir == "る":
        sebelum = h[-2]
        if (kanji, kana) in PENGECUALIAN_GODAN:
            return "kerja-1", "akhiran -る tetapi pengecualian Gol 1"
        if sebelum in DAN_I or sebelum in DAN_E:
            return "kerja-2", f"akhiran -{sebelum}る (baris i/e)"
        return "kerja-1", "akhiran -る (baris a/u/o)"
    if akhir in AKHIRAN_GODAN:
        return "kerja-1", f"akhiran {akhir}"
    return "periksa", f"akhiran tidak dikenal ({akhir})"


def mysql(sql: str) -> str:
    """Jalankan SQL di container db lewat docker compose."""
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
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--terapkan", action="store_true", help="tulis perubahan ke database")
    args = parser.parse_args()

    keluaran = mysql(
        "SELECT id, IFNULL(kanji,''), kana, romaji, part_of_speech FROM words "
        "WHERE part_of_speech IN ('Kata Kerja','Kata Kerja (Gol 1)','Kata Kerja (Gol 2)','Kata Kerja (Gol 3)') "
        "ORDER BY id;"
    )
    baris = [g.split("\t") for g in keluaran.splitlines() if g.strip()]
    print(f"Kata kerja diperiksa: {len(baris)}")

    hasil = []
    for id_, kanji, kana, romaji, label_lama in baris:
        jenis, alasan = klasifikasi(kanji, kana)
        hasil.append({
            "id": int(id_), "kanji": kanji, "kana": kana, "romaji": romaji,
            "jenis": jenis, "label": LABEL.get(jenis, "Kata Kerja (PERIKSA)"),
            "alasan": alasan, "lama": label_lama,
        })

    hitung = Counter(h["jenis"] for h in hasil)
    print("\nRingkasan keputusan:")
    for k in ("kerja-1", "kerja-2", "kerja-3", "periksa"):
        print(f"  {k:8} : {hitung.get(k, 0)}")
    print("\n10 contoh per kelompok:")
    for k in ("kerja-1", "kerja-2", "kerja-3", "periksa"):
        contoh = [h for h in hasil if h["jenis"] == k][:10]
        print(f"  [{k}]")
        for h in contoh:
            print(f"    {h['kanji'] or h['kana']:<10} {h['kana']:<10} → {h['alasan']}")

    folder = AKAR / "backups"
    folder.mkdir(exist_ok=True)
    laporan = folder / "klasifikasi_verba.csv"
    with laporan.open("w", newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(
            f, fieldnames=["id", "kanji", "kana", "romaji", "jenis", "label", "alasan", "lama"]
        )
        w.writeheader()
        w.writerows(hasil)
    print(f"\nLaporan lengkap: {laporan}")

    if not args.terapkan:
        print("\nMode simulasi — jalankan dengan --terapkan untuk menyimpan ke database.")
        return

    # simpan nilai lama untuk jaga-jaga
    cadangan = folder / "verba_sebelum_diklasifikasi.csv"
    with cadangan.open("w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f)
        w.writerow(["id", "kanji", "kana", "part_of_speech_lama", "part_of_speech_baru"])
        for h in hasil:
            w.writerow([h["id"], h["kanji"], h["kana"], h["lama"], h["label"]])
    print(f"Cadangan nilai lama: {cadangan}")

    perbarui = [h for h in hasil if h["jenis"] in LABEL]
    per_kelompok = {}
    for h in perbarui:
        per_kelompok.setdefault(h["label"], []).append(str(h["id"]))
    kembali = [str(h["id"]) for h in hasil if h["jenis"] == "periksa" and h["lama"] != "Kata Kerja"]

    semua_label = "'Kata Kerja','Kata Kerja (Gol 1)','Kata Kerja (Gol 2)','Kata Kerja (Gol 3)'"
    sql = ["START TRANSACTION;"]
    for label, ids in per_kelompok.items():
        for i in range(0, len(ids), 500):
            potongan = ",".join(ids[i:i + 500])
            sql.append(
                f"UPDATE words SET part_of_speech = '{label}' "
                f"WHERE id IN ({potongan}) AND part_of_speech IN ({semua_label});"
            )
    if kembali:
        for i in range(0, len(kembali), 500):
            potongan = ",".join(kembali[i:i + 500])
            sql.append(
                f"UPDATE words SET part_of_speech = 'Kata Kerja' WHERE id IN ({potongan});"
            )
    sql.append("COMMIT;")
    sql.append("SELECT 'diperbarui', COUNT(*) FROM words WHERE part_of_speech LIKE 'Kata Kerja (Gol%';")

    mysql("\n".join(sql))
    print(f"\nSelesai: {len(perbarui)} kata diperbarui, {hitung.get('periksa', 0)} ditandai PERIKSA (dibiarkan).")


if __name__ == "__main__":
    main()
