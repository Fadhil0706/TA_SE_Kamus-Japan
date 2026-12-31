"""Tes kuis pra-login (5 soal pilihan ganda publik, tanpa menyimpan skor)."""


def isi_kata(db, jumlah=12):
    from app.models import Word

    for i in range(jumlah):
        db.add(
            Word(
                kanji=f"漢{i}" if i % 2 == 0 else "",
                kana=f"かな{i}",
                romaji=f"kana{i}",
                meaning_id=f"arti-{i}",
                part_of_speech="Kata Benda",
                jlpt_level="N5",
            )
        )
    db.commit()


def test_pra_kuis_publik_lima_soal_pilihan_ganda(client, db):
    from app.models import Word

    isi_kata(db)
    semua = {w.id: w for w in db.query(Word).all()}

    respons = client.get("/api/quiz/pra-login")  # tanpa token login

    assert respons.status_code == 200
    data = respons.json()
    assert data["total"] == 5
    assert len(data["items"]) == 5
    for soal in data["items"]:
        kata = semua[soal["id"]]
        assert soal["kana"] == kata.kana
        assert soal["kanji"] == kata.kanji
        assert soal["romaji"] == kata.romaji
        assert len(soal["pilihan"]) == 4
        assert len(set(soal["pilihan"])) == 4
        assert 0 <= soal["jawaban"] < 4
        assert soal["pilihan"][soal["jawaban"]] == kata.meaning_id


def test_pra_kuis_tidak_menyimpan_sesi(client, db):
    from app.models import QuizSession

    isi_kata(db)
    client.get("/api/quiz/pra-login")

    assert db.query(QuizSession).count() == 0


def test_pra_kuis_kata_sedikit_dan_kosong(client, db):
    from app.models import Word

    kosong = client.get("/api/quiz/pra-login").json()
    assert kosong == {"total": 0, "items": []}

    isi_kata(db, jumlah=3)
    data = client.get("/api/quiz/pra-login").json()
    assert data["total"] == 3
    for soal in data["items"]:
        assert len(soal["pilihan"]) >= 2
        assert soal["pilihan"][soal["jawaban"]] == db.get(Word, soal["id"]).meaning_id
