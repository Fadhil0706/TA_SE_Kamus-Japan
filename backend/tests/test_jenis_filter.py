"""Tes filter jenis kosakata (?jenis=) pada daftar kata & ekspor CSV."""

from tests.conftest import auth


def isi_kata(db):
    from app.models import Word

    db.add_all([
        Word(kanji="私", kana="わたし", romaji="watashi", meaning_id="saya",
             part_of_speech="Kata Benda", jlpt_level="N5"),
        Word(kanji="", kana="びょういん", romaji="byouin", meaning_id="rumah sakit",
             part_of_speech="Kata Benda", jlpt_level="N5"),
        Word(kanji="行く", kana="いく", romaji="iku", meaning_id="pergi",
             part_of_speech="Kata Kerja (Gol 1)", jlpt_level="N5"),
        Word(kanji="食べる", kana="たべる", romaji="taberu", meaning_id="makan",
             part_of_speech="Kata Kerja (Gol 2)", jlpt_level="N5"),
        Word(kanji="走る", kana="はしる", romaji="hashiru", meaning_id="lari",
             part_of_speech="Kata Kerja", jlpt_level="N4"),
        Word(kanji="一", kana="いち", romaji="ichi", meaning_id="satu",
             part_of_speech="Kata Bilangan", jlpt_level="N5"),
    ])
    db.commit()


def test_filter_jenis_kata_kanonik(client, db):
    isi_kata(db)

    data = client.get("/api/words/?jenis=benda").json()

    assert data["total"] == 2
    assert {w["part_of_speech"] for w in data["items"]} == {"Kata Benda"}


def test_filter_jenis_kata_menerima_alias(client, db):
    isi_kata(db)

    data = client.get("/api/words/?jenis=godan").json()

    assert data["total"] == 1
    assert data["items"][0]["kana"] == "いく"


def test_filter_jenis_lainnya_dan_pagination(client, db):
    isi_kata(db)

    lain = client.get("/api/words/?jenis=lainnya").json()
    assert lain["total"] == 2
    assert {w["part_of_speech"] for w in lain["items"]} == {"Kata Kerja", "Kata Bilangan"}

    halaman = client.get("/api/words/?jenis=benda&limit=1&page=1").json()
    assert halaman["total"] == 2
    assert len(halaman["items"]) == 1


def test_filter_jenis_gabungan_jlpt_dan_ekspor(client, db, admin_token):
    isi_kata(db)

    gabung = client.get("/api/words/?jenis=benda&jlpt=N5").json()
    assert gabung["total"] == 2

    ekspor = client.get(
        "/api/words/admin/export-csv?jenis=kerja-1", headers=auth(admin_token)
    )
    assert ekspor.status_code == 200
    teks = ekspor.text
    assert "いく" in teks
    assert "わたし" not in teks
