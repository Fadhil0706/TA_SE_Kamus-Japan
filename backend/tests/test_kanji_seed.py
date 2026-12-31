"""Tes pengisian otomatis tabel kanji_info dari berkas data bawaan (CSV)."""


def test_isi_kanji_info_dari_data_bawaan_bila_kosong(db):
    from app.main import _isi_kanji_info_bawaan
    from app.models import KanjiInfo

    assert db.query(KanjiInfo).count() == 0
    _isi_kanji_info_bawaan()
    db.expire_all()

    assert db.query(KanjiInfo).count() == 1325
    satu = db.query(KanjiInfo).filter(KanjiInfo.kanji == "一").first()
    assert satu.arti_id == "satu"
    assert "イチ" in (satu.onyomi or "")
    assert satu.jlpt_level == "N5"
    assert satu.stroke_count == 1


def test_isi_kanji_info_tidak_menimpa_yang_sudah_ada(db):
    from app.main import _isi_kanji_info_bawaan
    from app.models import KanjiInfo

    db.add(KanjiInfo(kanji="一", arti_id="kustom"))
    db.commit()

    _isi_kanji_info_bawaan()
    db.expire_all()

    assert db.query(KanjiInfo).count() == 1
    assert db.query(KanjiInfo).filter(KanjiInfo.kanji == "一").first().arti_id == "kustom"
