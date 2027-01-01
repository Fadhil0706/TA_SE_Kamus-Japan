"""Test ekspor CSV: format harus sama dengan template import, dan hasil ekspor
dapat di-import kembali tanpa kehilangan data (round-trip)."""

import csv
import io

from tests.conftest import auth

HEADER = [
    "kanji",
    "kana",
    "romaji",
    "meaning_id",
    "part_of_speech",
    "jenis",
    "jlpt_level",
    "example_jp",
    "example_romaji",
    "example_id",
]


def ekspor(client, token, **params):
    return client.get("/api/words/admin/export-csv", headers=auth(token), params=params)


def baca_csv(response):
    teks = response.content.decode("utf-8-sig")
    return list(csv.DictReader(io.StringIO(teks)))


def test_export_butuh_admin(client, user_token):
    assert ekspor(client, user_token).status_code == 403
    assert client.get("/api/words/admin/export-csv").status_code == 401


def test_header_export_sama_dengan_template(client, admin_token, sample_word):
    response = ekspor(client, admin_token)

    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/csv")
    assert "attachment" in response.headers["content-disposition"]

    teks = response.content.decode("utf-8-sig")
    header = next(csv.reader(io.StringIO(teks)))
    assert header == HEADER


def test_satu_baris_per_contoh_kalimat(client, admin_token, db, sample_word):
    from app.models import Example

    db.add(
        Example(
            word_id=sample_word.id,
            sentence_jp="会話は楽しいです。",
            sentence_romaji="Kaiwa wa tanoshii desu.",
            sentence_id="Percakapan itu menyenangkan.",
        )
    )
    db.commit()

    baris = baca_csv(ekspor(client, admin_token))

    assert len(baris) == 2  # satu kata, dua contoh → dua baris
    assert {b["example_jp"] for b in baris} == {
        "会話の練習をします。",
        "会話は楽しいです。",
    }
    # kolom kata tetap sama di kedua baris (importer akan upsert, bukan menduplikasi)
    assert {b["kana"] for b in baris} == {"かいわ"}
    assert baris[0]["jlpt_level"] == "N5"


def test_kata_tanpa_contoh_tetap_diekspor(client, admin_token, db):
    from app.models import Word

    db.add(Word(kanji="猫", kana="ねこ", romaji="neko", meaning_id="kucing", jlpt_level="N5"))
    db.commit()

    baris = baca_csv(ekspor(client, admin_token))

    assert len(baris) == 1
    assert baris[0]["kanji"] == "猫"
    assert baris[0]["example_jp"] == ""


def test_export_dengan_filter(client, admin_token, many_words):
    hanya_n4 = baca_csv(ekspor(client, admin_token, jlpt="N4"))

    assert len(hanya_n4) == 2
    assert {b["jlpt_level"] for b in hanya_n4} == {"N4"}


def test_round_trip_export_lalu_import(client, admin_token, db, sample_word):
    """Ekspor → hapus data → import hasil ekspor → isi kembali sama."""
    from app.models import Example, Word

    berkas = ekspor(client, admin_token).content

    db.query(Example).delete()
    db.query(Word).delete()
    db.commit()
    assert client.get("/api/words/").json()["total"] == 0

    impor = client.post(
        "/api/words/admin/import-csv",
        headers=auth(admin_token),
        files={"file": ("backup.csv", berkas, "text/csv")},
    )

    assert impor.status_code == 200
    assert impor.json()["processed"] == 1

    daftar = client.get("/api/words/").json()
    assert daftar["total"] == 1
    kata = daftar["items"][0]
    assert kata["kanji"] == "会話"
    assert kata["meaning_id"] == "percakapan"
    assert len(kata["examples"]) == 1
    assert kata["examples"][0]["sentence_id"] == "Saya berlatih percakapan."


def test_round_trip_tidak_menduplikasi_bila_diimpor_dua_kali(client, admin_token, sample_word):
    berkas = ekspor(client, admin_token).content

    for _ in range(2):
        client.post(
            "/api/words/admin/import-csv",
            headers=auth(admin_token),
            files={"file": ("backup.csv", berkas, "text/csv")},
        )

    daftar = client.get("/api/words/").json()
    assert daftar["total"] == 1
    assert len(daftar["items"][0]["examples"]) == 1
