"""Pemetaan alias jenis kata -> label kanonik yang disimpan di kolom part_of_speech.

Label kanonik sengaja dipilih supaya cocok dengan POS_KEYWORDS (filter sidebar
di words.py), jadi tidak perlu kolom/tabel database baru.
"""

import re

JENIS: dict[str, str] = {
    "benda": "Kata Benda",
    "sifat-i": "Kata Sifat-i",
    "sifat-na": "Kata Sifat-na",
    "kerja-1": "Kata Kerja (Gol 1)",
    "kerja-2": "Kata Kerja (Gol 2)",
    "kerja-3": "Kata Kerja (Gol 3)",
    "jidoshi": "Kata Kerja (Jidoushi)",
    "tadoshi": "Kata Kerja (Tadoushi)",
}

# Semua alias ditulis bebas; saat modul dimuat, kuncinya dinormalkan lewat normalisasi().
_ALIAS_MENTAH = {
    # --- Kata benda ---
    "benda": "benda", "kata benda": "benda", "kb": "benda", "noun": "benda",
    "meishi": "benda", "nomina": "benda", "名詞": "benda",
    # --- Kata sifat -i ---
    "sifat-i": "sifat-i", "sifat i": "sifat-i", "kata sifat-i": "sifat-i",
    "kata sifat i": "sifat-i", "kata sifat - i": "sifat-i", "i-adj": "sifat-i",
    "adj-i": "sifat-i", "adj i": "sifat-i", "keiyoushi": "sifat-i", "形容詞": "sifat-i",
    # --- Kata sifat -na ---
    "sifat-na": "sifat-na", "sifat na": "sifat-na", "kata sifat-na": "sifat-na",
    "kata sifat na": "sifat-na", "kata sifat - na": "sifat-na", "na-adj": "sifat-na",
    "adj-na": "sifat-na", "adj na": "sifat-na", "形容動詞": "sifat-na",
    # --- Kata kerja gol 1 (godan) ---
    "kerja-1": "kerja-1", "kerja 1": "kerja-1", "gol 1": "kerja-1", "gol. 1": "kerja-1",
    "golongan 1": "kerja-1", "kelompok 1": "kerja-1", "kel 1": "kerja-1", "grup 1": "kerja-1",
    "godan": "kerja-1", "verba 1": "kerja-1", "verb-1": "kerja-1", "verb 1": "kerja-1",
    "kata kerja 1": "kerja-1", "kata kerja gol 1": "kerja-1", "kata kerja gol. 1": "kerja-1",
    "kata kerja golongan 1": "kerja-1", "kata kerja kelompok 1": "kerja-1",
    "kata kerja (gol 1)": "kerja-1", "kata kerja (gol. 1)": "kerja-1",
    # --- Kata kerja gol 2 (ichidan) ---
    "kerja-2": "kerja-2", "kerja 2": "kerja-2", "gol 2": "kerja-2", "gol. 2": "kerja-2",
    "golongan 2": "kerja-2", "kelompok 2": "kerja-2", "kel 2": "kerja-2", "grup 2": "kerja-2",
    "ichidan": "kerja-2", "verba 2": "kerja-2", "verb-2": "kerja-2", "verb 2": "kerja-2",
    "kata kerja 2": "kerja-2", "kata kerja gol 2": "kerja-2", "kata kerja gol. 2": "kerja-2",
    "kata kerja golongan 2": "kerja-2", "kata kerja kelompok 2": "kerja-2",
    "kata kerja (gol 2)": "kerja-2", "kata kerja (gol. 2)": "kerja-2",
    # --- Kata kerja gol 3 (tak beraturan / サ変) ---
    "kerja-3": "kerja-3", "kerja 3": "kerja-3", "gol 3": "kerja-3", "gol. 3": "kerja-3",
    "golongan 3": "kerja-3", "kelompok 3": "kerja-3", "kel 3": "kerja-3", "grup 3": "kerja-3",
    "irregular": "kerja-3", "fukisoku": "kerja-3", "fukisokudoushi": "kerja-3",
    "verba 3": "kerja-3", "verb-3": "kerja-3", "verb 3": "kerja-3", "sahen": "kerja-3",
    "kata kerja 3": "kerja-3", "kata kerja gol 3": "kerja-3", "kata kerja gol. 3": "kerja-3",
    "kata kerja golongan 3": "kerja-3", "kata kerja kelompok 3": "kerja-3",
    "kata kerja (gol 3)": "kerja-3", "kata kerja (gol. 3)": "kerja-3",
    # --- Jidoushi / Tadoushi ---
    "jidoshi": "jidoshi", "jidoushi": "jidoshi", "intransitif": "jidoshi",
    "intransitive": "jidoshi", "verba intransitif": "jidoshi",
    "kata kerja intransitif": "jidoshi", "kata kerja (jidoushi)": "jidoshi",
    "jidoshi (intransitif)": "jidoshi", "自動詞": "jidoshi",
    "tadoshi": "tadoshi", "tadoushi": "tadoshi", "transitif": "tadoshi",
    "transitive": "tadoshi", "verba transitif": "tadoshi",
    "kata kerja transitif": "tadoshi", "kata kerja (tadoushi)": "tadoshi",
    "tadoshi (transitif)": "tadoshi", "他動詞": "tadoshi",
}


def normalisasi(teks) -> str:
    """Huruf kecil, tanpa titik, tanda hubung rapat, spasi tunggal."""
    teks = (teks or "").strip().lower()
    teks = teks.replace("–", "-").replace("—", "-").replace(".", " ")
    teks = re.sub(r"\s*-\s*", "-", teks)
    teks = re.sub(r"\s+", " ", teks)
    return teks


# Peta alias -> kunci kanonik (semua kunci sudah dinormalkan) + kunci resmi itu sendiri
ALIAS: dict[str, str] = {}
for _alias, _kunci in _ALIAS_MENTAH.items():
    ALIAS[normalisasi(_alias)] = _kunci
for _kunci in JENIS:
    ALIAS[normalisasi(_kunci)] = _kunci
    ALIAS[normalisasi(JENIS[_kunci])] = _kunci


def ke_key(nilai) -> str | None:
    """Alias / label / kunci -> kunci kanonik (mis. 'kerja-1'), atau None bila tak dikenal."""
    if not nilai:
        return None
    rapi = normalisasi(nilai)
    if rapi in JENIS:
        return rapi
    return ALIAS.get(rapi)


def ke_label(nilai) -> str | None:
    """Alias / label / kunci -> label kanonik (mis. 'Kata Kerja (Gol 1)'), atau None."""
    kunci = ke_key(nilai)
    return JENIS[kunci] if kunci else None
