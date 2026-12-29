"""Menebak golongan kata kerja (Gol 1/2/3) dari akhiran kana.

Dipakai saat impor CSV: baris dengan `part_of_speech` = "Kata Kerja" (tanpa
keterangan golongan) otomatis diisi "Kata Kerja (Gol 1/2/3)" bila bentuknya
dikenali. Entri yang jelas bukan verba (kata benda tanpa okurigana, katakana
semua, frasa) dibiarkan "Kata Kerja" apa adanya.

Aturannya sama dengan scripts/klasifikasi_verba.py:
  - akhiran する            → Gol 3 (サ変)
  - 来る / 〜て来る          → Gol 3 (tak beraturan)
  - -iru / -eru (baris i/e) → Gol 2 (ichidan), kecuali daftar pengecualian
  - う く ぐ す つ ぬ ぶ む  → Gol 1 (godan), termasuk -る baris a/u/o
"""

DAN_I = set("いきぎしじちにひびみり")
DAN_E = set("えけげせぜてでねへべめれ")
AKHIRAN_GODAN = set("うくぐすつぬぶむ")

# (kanji, kana) berakhiran -iru/-eru yang sebenarnya Gol 1 (godan)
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

LABEL_GOL = {"kerja-1": "Kata Kerja (Gol 1)", "kerja-2": "Kata Kerja (Gol 2)", "kerja-3": "Kata Kerja (Gol 3)"}

# Nilai part_of_speech yang dianggap "kata kerja tanpa golongan"
NILAI_TANPA_GOLONGAN = {"kata kerja", "verba", "verb", "doushi", "kata kerja (umum)"}


def _ke_hiragana(teks: str) -> str:
    hasil = []
    for c in teks:
        o = ord(c)
        hasil.append(chr(o - 0x60) if 0x30A1 <= o <= 0x30F6 else c)
    return "".join(hasil)


def _ada_hiragana(teks: str) -> bool:
    return any(0x3040 <= ord(c) <= 0x309F for c in teks)


def _semua_katakana(teks: str) -> bool:
    return bool(teks) and all(0x30A0 <= ord(c) <= 0x30FF or c == "ー" for c in teks)


def klasifikasi_kata_kerja(kanji: str, kana: str) -> str | None:
    """Kembalikan label golongan ('Kata Kerja (Gol 1)' dst.) atau None bila tak yakin."""
    kanji = (kanji or "").strip()
    kana = (kana or "").strip()

    if not kana:
        return None
    if _semua_katakana(kana):
        return None
    if any(c in kana for c in " 　、。？?！!"):
        return None
    if len(kana) == 1:
        return None
    # Kanji tanpa okurigana & bukan する/くる → hampir pasti kata benda
    if kanji and not _ada_hiragana(kanji) and not kana.endswith(("する", "くる")):
        return None

    h = _ke_hiragana(kana)

    if h.endswith("する"):
        return LABEL_GOL["kerja-3"]
    if h.endswith("くる"):
        return LABEL_GOL["kerja-3"] if "来" in kanji else LABEL_GOL["kerja-1"]

    akhir = h[-1]
    if akhir == "ぬ":
        return LABEL_GOL["kerja-1"]
    if akhir == "る":
        sebelum = h[-2]
        if (kanji, kana) in PENGECUALIAN_GODAN:
            return LABEL_GOL["kerja-1"]
        if sebelum in DAN_I or sebelum in DAN_E:
            return LABEL_GOL["kerja-2"]
        return LABEL_GOL["kerja-1"]
    if akhir in AKHIRAN_GODAN:
        return LABEL_GOL["kerja-1"]
    return None


def lengkapi_jenis(part_of_speech: str | None, kanji: str, kana: str) -> str | None:
    """Isi golongan bila part_of_speech hanya 'Kata Kerja'; nilai lain tidak diubah."""
    if part_of_speech is None:
        return None
    teks = part_of_speech.strip()
    if not teks:
        return None
    if teks.lower() not in NILAI_TANPA_GOLONGAN:
        return teks
    return klasifikasi_kata_kerja(kanji, kana) or teks
