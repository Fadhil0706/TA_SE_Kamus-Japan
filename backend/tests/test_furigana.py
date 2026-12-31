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

    data = client.get("/api/words/?q=nomu").json()
    contoh = data["items"][0]["examples"]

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
