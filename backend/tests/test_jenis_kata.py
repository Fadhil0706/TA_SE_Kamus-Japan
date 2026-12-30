"""Tes pemetaan alias jenis kata ke label kanonik (modul app.jenis_kata)."""

import pytest

from app.jenis_kata import ALIAS, JENIS, ke_key, ke_label, normalisasi


@pytest.mark.parametrize(
    "masukan,label",
    [
        ("benda", "Kata Benda"),
        ("Kata Benda", "Kata Benda"),
        ("  noun ", "Kata Benda"),
        ("meishi", "Kata Benda"),
        ("sifat-i", "Kata Sifat-i"),
        ("Kata Sifat - i", "Kata Sifat-i"),
        ("keiyoushi", "Kata Sifat-i"),
        ("Kata Sifat-na", "Kata Sifat-na"),
        ("na-adj", "Kata Sifat-na"),
        ("Gol 1", "Kata Kerja (Gol 1)"),
        ("gol. 1", "Kata Kerja (Gol 1)"),
        ("godan", "Kata Kerja (Gol 1)"),
        ("Kelompok 1", "Kata Kerja (Gol 1)"),
        ("Kata Kerja (Gol 2)", "Kata Kerja (Gol 2)"),
        ("ichidan", "Kata Kerja (Gol 2)"),
        ("gol 3", "Kata Kerja (Gol 3)"),
        ("irregular", "Kata Kerja (Gol 3)"),
        ("Jidoushi", "Kata Kerja (Jidoushi)"),
        ("Intransitif", "Kata Kerja (Jidoushi)"),
        ("Kata Kerja (Jidoushi)", "Kata Kerja (Jidoushi)"),
        ("Tadoushi", "Kata Kerja (Tadoushi)"),
        ("transitif", "Kata Kerja (Tadoushi)"),
        ("Kata Kerja (Tadoushi)", "Kata Kerja (Tadoushi)"),
    ],
)
def test_ke_label_mengenali_alias(masukan, label):
    assert ke_label(masukan) == label


@pytest.mark.parametrize("kosong", ["", "   ", None])
def test_ke_label_kosong_menghasilkan_none(kosong):
    assert ke_label(kosong) is None


def test_ke_label_teks_tak_dikenal_menghasilkan_none():
    assert ke_label("Kata Kerja") is None            # tanpa golongan: bukan jenis kanonik
    assert ke_label("kata benda langka xyz") is None


def test_ke_key_dari_label_kanonik():
    assert ke_key("Kata Benda") == "benda"
    assert ke_key("Kata Kerja (Gol 1)") == "kerja-1"
    assert ke_key("kata kerja (jidoushi)") == "jidoshi"
    assert ke_key("Kata Kerja") is None


def test_normalisasi():
    assert normalisasi("  Gol.  1 ") == "gol 1"
    assert normalisasi("Kata Sifat - na") == "kata sifat-na"


def test_label_kanonik_cocok_dengan_pos_keywords_sidebar():
    """Penjaga: label kanonik harus mengandung kata kunci filter di words.py."""
    from app.routers.words import POS_KEYWORDS

    pasangan = {
        "benda": "noun", "sifat-i": "adj-i", "sifat-na": "adj-na",
        "kerja-1": "verb-1", "kerja-2": "verb-2", "kerja-3": "verb-3",
        "jidoshi": "jidoshi", "tadoshi": "tadoshi",
    }
    assert set(JENIS) == set(pasangan)
    for kunci, pos in pasangan.items():
        label = JENIS[kunci].lower()
        assert any(kw in label for kw in POS_KEYWORDS[pos]), (kunci, label)


def test_semua_kunci_kanonik_ada_di_alias():
    for kunci in JENIS:
        assert ALIAS[kunci] == kunci
