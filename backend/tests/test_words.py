"""Test endpoint kamus publik: pencarian, filter, detail, dan pengelompokan kanji."""


def test_daftar_kosong(client):
    response = client.get("/api/words/")

    assert response.status_code == 200
    body = response.json()
    assert body["total"] == 0
    assert body["items"] == []
    assert body["page"] == 1


def test_pencarian_berdasarkan_arti(client, many_words):
    response = client.get("/api/words/", params={"q": "kereta"})

    assert response.status_code == 200
    body = response.json()
    assert body["total"] == 1
    assert body["items"][0]["kanji"] == "電車"


def test_pencarian_berdasarkan_kanji(client, many_words):
    response = client.get("/api/words/", params={"q": "会"})

    assert response.status_code == 200
    kanji_hasil = {item["kanji"] for item in response.json()["items"]}
    assert kanji_hasil == {"会社", "会議"}


def test_pencarian_berdasarkan_romaji(client, sample_word):
    response = client.get("/api/words/", params={"q": "kaiwa"})

    assert response.json()["total"] == 1


def test_pencarian_tidak_ketemu(client, sample_word):
    response = client.get("/api/words/", params={"q": "zzz-tidak-ada"})

    assert response.json()["total"] == 0


def test_filter_level_jlpt(client, many_words):
    response = client.get("/api/words/", params={"jlpt": "N4"})

    body = response.json()
    assert body["total"] == 2
    assert {item["jlpt_level"] for item in body["items"]} == {"N4"}


def test_pagination(client, many_words):
    halaman_1 = client.get("/api/words/", params={"page": 1, "limit": 2}).json()
    halaman_2 = client.get("/api/words/", params={"page": 2, "limit": 2}).json()

    assert halaman_1["total"] == 5
    assert len(halaman_1["items"]) == 2
    assert len(halaman_2["items"]) == 2
    id_halaman_1 = {item["id"] for item in halaman_1["items"]}
    id_halaman_2 = {item["id"] for item in halaman_2["items"]}
    assert id_halaman_1.isdisjoint(id_halaman_2)


def test_detail_kosakata(client, sample_word):
    response = client.get(f"/api/words/{sample_word.id}")

    assert response.status_code == 200
    body = response.json()
    assert body["kanji"] == "会話"
    assert body["examples"][0]["sentence_id"] == "Saya berlatih percakapan."


def test_detail_kosakata_tidak_ada(client):
    assert client.get("/api/words/999999").status_code == 404


def test_indeks_kanji(client, many_words):
    response = client.get("/api/words/kanji-index")

    assert response.status_code == 200
    body = response.json()
    peta = {item["kanji"]: item["count"] for item in body["items"]}
    # 会 muncul di 会社 dan 会議
    assert peta["会"] == 2
    # 先 hanya di 先生
    assert peta["先"] == 1
    assert body["total_kanji"] == len(body["items"])
    assert body["total_words_with_kanji"] == 5


def test_daftar_kata_per_kanji(client, many_words):
    response = client.get("/api/words/kanji/%E4%BC%9A")  # 会

    assert response.status_code == 200
    body = response.json()
    assert body["kanji"] == "会"
    assert body["total"] == 2
    assert {item["kanji"] for item in body["items"]} == {"会社", "会議"}


def test_kanji_tidak_valid_ditolak(client):
    # lebih dari satu karakter
    assert client.get("/api/words/kanji/abc").status_code == 400
    # karakter kana, bukan kanji
    assert client.get("/api/words/kanji/%E3%81%82").status_code == 400


def test_kosakata_tanpa_kanji_tidak_masuk_indeks(client, db):
    from app.models import Word

    db.add(Word(kanji="", kana="ありがとう", romaji="arigatou", meaning_id="terima kasih"))
    db.commit()

    body = client.get("/api/words/kanji-index").json()
    assert body["total_kanji"] == 0
    assert body["total_words_with_kanji"] == 0


def test_filter_jenis_kata_di_server(client, many_words):
    """Filter jenis kata harus menyaring seluruh dataset, bukan hanya satu halaman."""
    body = client.get("/api/words/", params={"pos": "noun", "limit": 2}).json()

    assert body["total"] == 5  # semua kata di fixture bertipe "Kata Benda"
    assert len(body["items"]) == 2  # tapi hanya 2 yang dikirim (pagination tetap jalan)


def test_filter_jenis_kata_tidak_ketemu(client, many_words):
    body = client.get("/api/words/", params={"pos": "verb-1"}).json()

    assert body["total"] == 0


def test_urutan_az(client, many_words):
    body = client.get("/api/words/", params={"sort": "az", "limit": 5}).json()

    romaji = [item["romaji"] for item in body["items"]]
    assert romaji == sorted(romaji)


def test_filter_dan_urutan_goresan(client, db, many_words):
    from app.models import WordStroke

    # 先生 + 学生 = total 12 goresan (先 6 + 生 5), beri nilai berbeda untuk uji filter
    db.add(WordStroke(word_id=many_words[0].id, strokes=11))
    db.add(WordStroke(word_id=many_words[1].id, strokes=12))
    db.add(WordStroke(word_id=many_words[2].id, strokes=12))
    db.commit()

    body = client.get("/api/words/", params={"strokes_min": 12, "strokes_max": 12}).json()
    assert body["total"] == 2

    urut = client.get("/api/words/", params={"sort": "strokes", "limit": 3}).json()
    assert urut["items"][0]["id"] == many_words[0].id  # paling sedikit goresan
