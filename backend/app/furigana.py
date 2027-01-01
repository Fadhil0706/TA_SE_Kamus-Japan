"""Furigana (ruby) otomatis untuk contoh kalimat berkanji.

Memakai fugashi + unidic-lite (analisis morfologi Jepang) untuk membaca bacaan tiap
token kanji. Kalimat murni hiragana/katakana (tanpa kanji) dilewati — tidak dikonversi.
Dipanggil saat tambah/ubah kata & import CSV admin, juga oleh scripts/buat_furigana_contoh.py.
"""

import json
import re

POLA_KANJI = re.compile(r"[\u4e00-\u9fff]")

_tagger = None
_gagal_dimuat = False


def dapatkan_tagger():
    """Muat Tagger fugashi sekali saja (lazy); None bila paket/kamus tidak tersedia."""
    global _tagger, _gagal_dimuat
    if _tagger is not None or _gagal_dimuat:
        return _tagger
    try:
        import unidic_lite  # noqa: F401  (memastikan kamus unidic-lite tersedia)
        from fugashi import Tagger

        _tagger = Tagger()
    except Exception as exc:  # pragma: no cover - tergantung paket terpasang
        _gagal_dimuat = True
        print("Peringatan: fugashi/unidic-lite tidak tersedia, furigana otomatis dilewati:", exc)
    return _tagger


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


def ruby_otomatis(kalimat: str):
    """Kalimat Jepang → JSON furigana ([[kanji, kana], ...]) atau None.

    None bila kalimat kosong, murni kana (tanpa kanji), atau analisis gagal/tidak cocok.
    """
    if not kalimat or not POLA_KANJI.search(kalimat):
        return None
    tagger = dapatkan_tagger()
    if tagger is None:
        return None
    token = buat_token(kalimat, tagger)
    if not token or not any(len(t) == 2 for t in token):
        return None
    return json.dumps(token, ensure_ascii=False, separators=(",", ":"))
