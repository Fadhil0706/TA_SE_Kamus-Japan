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


def test_pencarian_cocokkan_substring_romaji_dan_arti(client, db):
    from app.models import Word

    db.add(Word(
        kanji="近く", kana="ちかく", romaji="chikaku", meaning_id="dekat",
        part_of_speech="Kata Benda", jlpt_level="N5",
    ))
    db.commit()

    romaji = client.get("/api/words/", params={"q": "kaku"}).json()
    arti = client.get("/api/words/", params={"q": "EKA"}).json()

    assert romaji["total"] == 1
    assert romaji["items"][0]["romaji"] == "chikaku"
    assert arti["total"] == 1
    assert arti["items"][0]["meaning_id"] == "dekat"


def test_pencarian_kana_menerima_katakana(client, sample_word):
    response = client.get("/api/words/", params={"q": "カイワ"})

    assert response.json()["total"] == 1
    assert response.json()["items"][0]["kanji"] == "会話"


def test_pencarian_tidak_ketemu(client, sample_word):
    response = client.get("/api/words/", params={"q": "zzz-tidak-ada"})
    wildcard = client.get("/api/words/", params={"q": "%"})

    assert response.json()["total"] == 0
    assert wildcard.json()["total"] == 0


def test_pencarian_arti_menerima_kata_pendek_di_tengah(client, many_words):
    response = client.get("/api/words/", params={"q": "reta"})
    beberapa_kata = client.get("/api/words/", params={"q": "listrik kereta"})

    assert response.json()["total"] == 1
    assert response.json()["items"][0]["kanji"] == "電車"
    assert beberapa_kata.json()["total"] == 1
    assert beberapa_kata.json()["items"][0]["kanji"] == "電車"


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


# ---------- Kanji index dengan info bacaan & arti ----------
def test_kanji_index_memuat_arti_bacaan_dan_level(client, db):
    from app.models import KanjiInfo, Word

    db.add_all([
        Word(kanji="会社", kana="かいしゃ", romaji="kaisha", meaning_id="perusahaan", jlpt_level="N5"),
        Word(kanji="会議", kana="かいぎ", romaji="kaigi", meaning_id="rapat", jlpt_level="N3"),
        Word(kanji="先", kana="せん", romaji="sen", meaning_id="sebelumnya", jlpt_level="N4"),
    ])
    db.add(KanjiInfo(
        kanji="会", arti_id="bertemu", arti_en="meet, meeting",
        onyomi="カイ, エ", kunyomi="あ-う, あ-わせる",
        jlpt_level="N5", stroke_count=6,
    ))
    db.commit()

    body = client.get("/api/words/kanji-index").json()
    peta = {item["kanji"]: item for item in body["items"]}

    info = peta["会"]
    assert info["count"] == 2
    assert info["arti"] == "bertemu"                 # arti_id menang
    assert info["onyomi"] == ["カイ", "エ"]
    assert info["kunyomi"] == ["あ-う", "あ-わせる"]
    assert info["jlpt_level"] == "N5"
    assert info["stroke_count"] == 6

    # Level kanji diperkirakan dari level kosakata termudah yang memuatnya.
    assert peta["先"]["arti"] is None
    assert peta["先"]["onyomi"] == []
    assert peta["先"]["kunyomi"] == []
    assert peta["先"]["jlpt_level"] == "N4"
    assert peta["先"]["stroke_count"] is None


def test_kanji_index_menghitung_level_n2_n1_dari_kosakata(client, db):
    from app.models import KanjiInfo, Word
    from app.routers.words import invalidate_words_cache

    db.add_all([
        Word(kanji="酸素", kana="さんそ", romaji="sanso", meaning_id="oksigen", jlpt_level="N2"),
        Word(kanji="酸性", kana="さんせい", romaji="sansei", meaning_id="keasaman", jlpt_level="N1"),
        Word(kanji="鬱病", kana="うつびょう", romaji="utsubyou", meaning_id="depresi", jlpt_level="N1"),
    ])
    db.add(KanjiInfo(kanji="鬱", jlpt_level="N3"))
    db.commit()
    invalidate_words_cache()

    items = client.get("/api/words/kanji-index").json()["items"]
    peta = {item["kanji"]: item for item in items}

    assert peta["酸"]["jlpt_level"] == "N2"
    assert peta["鬱"]["jlpt_level"] == "N1"


def test_kanji_index_arti_fallback_ke_arti_en(client, db):
    from app.models import KanjiInfo, Word

    db.add(Word(kanji="先", kana="せん", romaji="sen", meaning_id="sebelumnya", jlpt_level="N4"))
    db.add(KanjiInfo(kanji="先", arti_en="before, ahead", onyomi="セン", kunyomi="さき",
                     jlpt_level="N4", stroke_count=6))
    db.commit()

    item = client.get("/api/words/kanji-index").json()["items"][0]
    assert item["arti"] == "before, ahead"

# ---------- Urutan relevansi pencarian: persis -> awalan -> mengandung ----------
def test_pencarian_menaruh_kata_persis_dan_awalan_di_atas(client, db):
    from app.models import Word

    db.add_all([
        Word(kanji="近く", kana="ちかく", romaji="chikaku", meaning_id="dekat",
             part_of_speech="Kata Benda", jlpt_level="N5"),
        Word(kanji="確認", kana="かくにん", romaji="kakunin", meaning_id="konfirmasi",
             part_of_speech="Kata Benda", jlpt_level="N3"),
        Word(kanji="書く", kana="かく", romaji="kaku", meaning_id="menulis",
             part_of_speech="Kata Kerja (Gol 1)", jlpt_level="N5"),
    ])
    db.commit()

    data = client.get("/api/words/?q=kaku").json()

    assert [w["romaji"] for w in data["items"]] == ["kaku", "kakunin", "chikaku"]


def test_pencarian_awalan_ka_menaruh_awalan_di_atas(client, db):
    from app.models import Word

    db.add_all([
        Word(kanji="", kana="ちかく", romaji="chikaku", meaning_id="dekat",
             part_of_speech="Kata Benda", jlpt_level="N5"),
        Word(kanji="", kana="かお", romaji="kao", meaning_id="wajah",
             part_of_speech="Kata Benda", jlpt_level="N5"),
        Word(kanji="", kana="かく", romaji="kaku", meaning_id="menulis",
             part_of_speech="Kata Kerja (Gol 1)", jlpt_level="N5"),
    ])
    db.commit()

    data = client.get("/api/words/?q=ka").json()

    romaji = [w["romaji"] for w in data["items"]]
    assert romaji[-1] == "chikaku"
    assert set(romaji[:2]) == {"kao", "kaku"}

def test_pencarian_awalan_romaji_di_atas_awalan_arti(client, db):
    from app.models import Word

    db.add_all([
        Word(kanji="", kana="かいしゃめい", romaji="kaishamei", meaning_id="nama perusahaan",
             part_of_speech="Kata Benda", jlpt_level="N5"),
        Word(kanji="", kana="もうしわけ", romaji="moushiwake", meaning_id="kami minta maaf",
             part_of_speech="Kata Benda", jlpt_level="N5"),
        Word(kanji="", kana="ちかく", romaji="chikaku", meaning_id="dekat",
             part_of_speech="Kata Benda", jlpt_level="N5"),
    ])
    db.commit()

    data = client.get("/api/words/?q=ka").json()

    assert [w["romaji"] for w in data["items"]] == ["kaishamei", "moushiwake", "chikaku"]
