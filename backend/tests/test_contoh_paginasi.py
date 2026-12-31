"""Tes contoh kalimat berpaginasi + daftar kata ringan (1 contoh utama + jumlah_contoh)."""


def buat_kata_contoh(db, jumlah=12):
    from app.models import Example, Word

    kata = Word(kanji="試例", kana="しれい", romaji="shirei", meaning_id="contoh uji",
                part_of_speech="Kata Benda", jlpt_level="N5")
    db.add(kata)
    db.flush()
    for i in range(1, jumlah + 1):
        db.add(
            Example(
                word_id=kata.id,
                sentence_jp=f"これはテスト{i}です。",
                sentence_romaji=f"Kore wa tesuto {i} desu.",
                sentence_id=f"Ini tes {i}.",
                sentence_ruby=f'[["テスト{i}","てすと{i}"]]',
            )
        )
    db.commit()
    return kata


def test_daftar_examples_berpaginasi(client, db):
    kata = buat_kata_contoh(db, 12)

    halaman1 = client.get(f"/api/words/{kata.id}/examples?page=1&limit=10").json()
    assert halaman1["total"] == 12
    assert halaman1["total_pages"] == 2
    assert halaman1["page"] == 1
    assert len(halaman1["items"]) == 10
    assert halaman1["items"][0]["sentence_jp"] == "これはテスト1です。"
    assert halaman1["items"][0]["sentence_ruby"] == [["テスト1", "てすと1"]]

    halaman2 = client.get(f"/api/words/{kata.id}/examples?page=2&limit=10").json()
    assert len(halaman2["items"]) == 2
    assert halaman2["items"][0]["sentence_jp"] == "これはテスト11です。"


def test_examples_404_untuk_kata_tidak_ada(client):
    assert client.get("/api/words/999999/examples").status_code == 404


def test_daftar_kata_ringan_hanya_satu_contoh_dan_jumlah(client, db):
    buat_kata_contoh(db, 12)

    data = client.get("/api/words/?q=shirei").json()
    kata = data["items"][0]
    assert kata["jumlah_contoh"] == 12
    assert len(kata["examples"]) == 1
    assert kata["examples"][0]["sentence_jp"] == "これはテスト1です。"

    kanji = client.get("/api/words/kanji/試").json()
    assert kanji["items"][0]["jumlah_contoh"] == 12
    assert len(kanji["items"][0]["examples"]) == 1

    detail = client.get(f"/api/words/{kata['id']}").json()
    assert detail["jumlah_contoh"] == 12
    assert len(detail["examples"]) == 12
