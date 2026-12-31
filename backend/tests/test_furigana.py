"""Tes furigana contoh kalimat (kolom examples.sentence_ruby + pengisian data bawaan)."""

import csv
from pathlib import Path

CONTOH_RUBY = '[["毎日","まいにち"],["水","みず"],["を"],["飲み","のみ"],["ます。"]]'


def test_contoh_kalimat_mengirim_sentence_ruby_terurai(client, db):
    from app.models import Example, Word

    kata = Word(kanji="飲む", kana="のむ", romaji="nomu", meaning_id="minum",
                part_of_speech="Kata Kerja (Gol 1)", jlpt_level="N5")
    db.add(kata)
    db.flush()
    db.add_all([
        Example(word_id=kata.id, sentence_jp="毎日水を飲みます。", sentence_romaji="Mainichi mizu o nomimasu.",
                sentence_id="Setiap hari minum air.", sentence_ruby=CONTOH_RUBY),
        Example(word_id=kata.id, sentence_jp="のみます。", sentence_romaji="nomimasu.",
                sentence_id="minum.", sentence_ruby=None),
    ])
    db.commit()

    # daftar kata hanya membawa 1 contoh utama + jumlah_contoh; semua contoh lewat detail
    data = client.get("/api/words/?q=nomu").json()
    assert data["items"][0]["jumlah_contoh"] == 2
    assert len(data["items"][0]["examples"]) == 1

    detail = client.get(f"/api/words/{kata.id}").json()
    contoh = detail["examples"]

    ber_furigana = [c for c in contoh if c["sentence_jp"] == "毎日水を飲みます。"][0]
    assert ber_furigana["sentence_ruby"] == [
        ["毎日", "まいにち"],
        ["水", "みず"],
        ["を"],
        ["飲み", "のみ"],
        ["ます。"],
    ]
    tanpa_ruby = [c for c in contoh if c["sentence_jp"] == "のみます。"][0]
    assert tanpa_ruby["sentence_ruby"] is None


def test_isi_furigana_bawaan_mengisi_contoh_yang_kosong(db):
    from app.main import _isi_furigana_bawaan
    from app.models import Example, Word

    berkas = Path(__file__).resolve().parent.parent / "app" / "data" / "furigana_contoh.csv"
    assert berkas.exists(), "berkas data bawaan furigana belum ada"
    with berkas.open(newline="", encoding="utf-8") as f:
        baris = next(csv.DictReader(f))
    kalimat = baris["sentence_jp"]

    kata = Word(kanji="水", kana="みず", romaji="mizu", meaning_id="air",
                part_of_speech="Kata Benda", jlpt_level="N5")
    db.add(kata)
    db.flush()
    contoh = Example(word_id=kata.id, sentence_jp=kalimat, sentence_id="contoh")
    db.add(contoh)
    db.commit()

    _isi_furigana_bawaan()
    db.expire_all()

    segar = db.query(Example).filter(Example.id == contoh.id).first()
    assert segar.sentence_ruby == baris["ruby"]


def test_ruby_otomatis_helper():
    import json

    from app.furigana import ruby_otomatis

    ruby = ruby_otomatis("毎日水を飲みます。")
    assert ruby is not None
    token = json.loads(ruby)
    assert ["水", "みず"] in token
    assert ["飲み", "のみ"] in token
    assert ruby_otomatis("のみます。") is None      # murni kana → tidak dikonversi
    assert ruby_otomatis("") is None


def test_tambah_kata_admin_otomatis_memberi_furigana(client, admin_token):
    from tests.conftest import auth

    respons = client.post(
        "/api/words/",
        headers=auth(admin_token),
        json={
            "kanji": "飲む", "kana": "のむ", "romaji": "nomu", "meaning_id": "minum",
            "part_of_speech": "Kata Kerja (Gol 1)", "jlpt_level": "N5",
            "examples": [
                {"sentence_jp": "毎日水を飲みます。", "sentence_romaji": "Mainichi mizu o nomimasu.",
                 "sentence_id": "Setiap hari minum air."},
                {"sentence_jp": "のみます。", "sentence_romaji": "nomimasu.", "sentence_id": "minum."},
            ],
        },
    )
    assert respons.status_code == 201
    contoh = {c["sentence_jp"]: c for c in respons.json()["examples"]}
    berkanji = contoh["毎日水を飲みます。"]["sentence_ruby"]
    assert ["水", "みず"] in berkanji
    assert contoh["のみます。"]["sentence_ruby"] is None


def test_import_csv_admin_otomatis_memberi_furigana(client, admin_token):
    from tests.conftest import auth

    isi = (
        "kanji,kana,romaji,meaning_id,part_of_speech,jlpt_level,example_jp,example_romaji,example_id\n"
        "食べる,たべる,taberu,makan,Kata Kerja (Gol 2),N5,朝ごはんを食べます。,Asagohan o tabemasu.,Saya makan sarapan.\n"
        "のむ,のむ,nomu,minum,Kata Kerja (Gol 1),N5,のみます。,nomimasu.,minum.\n"
    )
    respons = client.post(
        "/api/words/admin/import-csv",
        headers=auth(admin_token),
        files={"file": ("data.csv", isi.encode("utf-8"), "text/csv")},
    )
    assert respons.status_code == 200

    data = client.get("/api/words/?q=taberu").json()["items"][0]
    assert ["食べ", "たべ"] in data["examples"][0]["sentence_ruby"]
    data2 = client.get("/api/words/?q=nomu").json()["items"][0]
    assert data2["examples"][0]["sentence_ruby"] is None
