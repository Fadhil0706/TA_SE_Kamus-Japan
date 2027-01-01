"""Test fitur admin: import CSV, template, dan CRUD kosakata."""

import csv
import io

from tests.conftest import auth

CSV_HEADER = "kanji,kana,romaji,meaning_id,part_of_speech,jlpt_level,example_jp,example_romaji,example_id\n"

CSV_VALID = CSV_HEADER + (
    "食べる,たべる,taberu,makan,Kata Kerja (Gol 2),N5,"
    "朝ごはんを食べます。,Asagohan o tabemasu.,Saya makan sarapan.\n"
    "飲む,のむ,nomu,minum,Kata Kerja (Gol 1),N5,"
    "水を飲みます。,Mizu o nomimasu.,Saya minum air.\n"
)


def upload(client, token, content, filename="data.csv"):
    return client.post(
        "/api/words/admin/import-csv",
        headers=auth(token),
        files={"file": (filename, content.encode("utf-8"), "text/csv")},
    )


def test_import_butuh_login(client):
    response = upload(client, "", CSV_VALID)

    assert response.status_code == 401


def test_import_ditolak_untuk_user_biasa(client, user_token):
    response = upload(client, user_token, CSV_VALID)

    assert response.status_code == 403
    assert "Admin" in response.json()["detail"]


def test_import_berhasil(client, admin_token):
    response = upload(client, admin_token, CSV_VALID)

    assert response.status_code == 200
    body = response.json()
    assert body["processed"] == 2
    assert body["skipped_rows"] == []

    daftar = client.get("/api/words/").json()
    assert daftar["total"] == 2

    kata = next(item for item in daftar["items"] if item["kanji"] == "食べる")
    assert kata["jlpt_level"] == "N5"
    assert kata["examples"][0]["sentence_jp"] == "朝ごはんを食べます。"


def test_import_ulang_memperbarui_tanpa_duplikat(client, admin_token):
    upload(client, admin_token, CSV_VALID)

    csv_revisi = CSV_HEADER + (
        "食べる,たべる,taberu,\"makan, menyantap\",Kata Kerja (Gol 2),N4,"
        "朝ごはんを食べます。,Asagohan o tabemasu.,Saya makan sarapan.\n"
    )
    assert upload(client, admin_token, csv_revisi).json()["processed"] == 1

    daftar = client.get("/api/words/").json()
    assert daftar["total"] == 2  # tetap 2, tidak bertambah

    kata = next(item for item in daftar["items"] if item["kanji"] == "食べる")
    assert kata["meaning_id"] == "makan, menyantap"
    assert kata["jlpt_level"] == "N4"
    # contoh kalimat tidak terduplikasi
    assert len(kata["examples"]) == 1


def test_import_melewati_baris_tidak_lengkap(client, admin_token):
    csv_rusak = CSV_HEADER + (
        "食べる,たべる,taberu,makan,Kata Kerja,N5,contoh,,terjemahan\n"
        ",,,kosong total,,,\n"
    )
    body = upload(client, admin_token, csv_rusak).json()

    assert body["processed"] == 1
    assert body["skipped_rows"] == [3]


def test_import_header_kurang_ditolak(client, admin_token):
    response = upload(client, admin_token, "kanji,kana\n食べる,たべる\n")

    assert response.status_code == 400
    assert "kolom minimal" in response.json()["detail"]


def test_import_bukan_csv_ditolak(client, admin_token):
    response = upload(client, admin_token, "bukan csv", filename="data.txt")

    assert response.status_code == 400


def test_import_level_jlpt_tidak_dikenal_jadi_umum(client, admin_token):
    csv_aneh = CSV_HEADER + "猫,ねこ,neko,kucing,Kata Benda,N9,contoh,,terjemahan\n"
    upload(client, admin_token, csv_aneh)

    kata = client.get("/api/words/").json()["items"][0]
    assert kata["jlpt_level"] == "Umum"


def test_template_csv_tersedia(client):
    response = client.get("/api/words/admin/template-csv")

    assert response.status_code == 200
    assert "kana" in response.text
    assert "meaning_id" in response.text


def test_admin_tambah_update_hapus_kosakata(client, admin_token):
    payload = {
        "kanji": "学校",
        "kana": "がっこう",
        "romaji": "gakkou",
        "meaning_id": "sekolah",
        "part_of_speech": "Kata Benda",
        "jlpt_level": "N5",
        "examples": [],
    }

    dibuat = client.post("/api/words/", headers=auth(admin_token), json=payload)
    assert dibuat.status_code == 201
    word_id = dibuat.json()["id"]

    payload["meaning_id"] = "sekolah (gedung)"
    diubah = client.put(f"/api/words/{word_id}", headers=auth(admin_token), json=payload)
    assert diubah.status_code == 200
    assert diubah.json()["meaning_id"] == "sekolah (gedung)"

    dihapus = client.delete(f"/api/words/{word_id}", headers=auth(admin_token))
    assert dihapus.status_code == 200
    assert client.get(f"/api/words/{word_id}").status_code == 404


def test_user_biasa_tidak_bisa_menulis(client, user_token):
    payload = {"kana": "ねこ", "romaji": "neko", "meaning_id": "kucing"}

    assert client.post("/api/words/", headers=auth(user_token), json=payload).status_code == 403

# ---------- Hapus banyak kosakata (checkbox di panel admin) ----------
def test_admin_hapus_banyak_kosakata(client, admin_token, db):
    from app.models import Example, Word

    kata = [
        Word(kanji="犬", kana="いぬ", romaji="inu", meaning_id="anjing", jlpt_level="N5"),
        Word(kanji="猫", kana="ねこ", romaji="neko", meaning_id="kucing", jlpt_level="N5"),
        Word(kanji="鳥", kana="とり", romaji="tori", meaning_id="burung", jlpt_level="N5"),
    ]
    for k in kata:
        db.add(k)
    db.commit()
    for k in kata:
        db.refresh(k)
    db.add(Example(word_id=kata[0].id, sentence_jp="犬が好きです。", sentence_id="Saya suka anjing."))
    db.commit()

    ids = [kata[0].id, kata[1].id]
    hasil = client.post(
        "/api/words/admin/batch-delete", json={"word_ids": ids}, headers=auth(admin_token)
    )

    assert hasil.status_code == 200
    assert hasil.json()["deleted"] == 2
    assert db.query(Word).count() == 1
    assert db.query(Word).first().kanji == "鳥"
    assert db.query(Example).count() == 0  # contoh kalimat ikut terhapus


def test_hapus_banyak_kosakata_butuh_admin(client, user_token):
    hasil = client.post(
        "/api/words/admin/batch-delete", json={"word_ids": [1]}, headers=auth(user_token)
    )
    assert hasil.status_code == 403
    assert client.post("/api/words/admin/batch-delete", json={"word_ids": [1]}).status_code == 401


def test_hapus_banyak_kosakata_kosong_ditolak(client, admin_token):
    hasil = client.post(
        "/api/words/admin/batch-delete", json={"word_ids": []}, headers=auth(admin_token)
    )
    assert hasil.status_code == 422


def test_hapus_banyak_kosakata_tidak_ketemu(client, admin_token):
    hasil = client.post(
        "/api/words/admin/batch-delete", json={"word_ids": [999999]}, headers=auth(admin_token)
    )
    assert hasil.status_code == 404

# ---------- Klasifikasi golongan kata kerja otomatis saat impor ----------
CSV_KATA_KERJA_POLOS = CSV_HEADER + (
    "話す,はなす,hanasu,berbicara,Kata Kerja,N5,,,\n"
    "食べる,たべる,taberu,makan,Kata Kerja,N5,,,\n"
    "来る,くる,kuru,datang,Kata Kerja,N5,,,\n"
    "旅行,りょこう,ryokou,perjalanan,Kata Kerja,N5,,,\n"
    "先生,せんせい,sensei,guru,Kata Benda,N5,,,\n"
)


def test_import_mengisi_golongan_kata_kerja_otomatis(client, admin_token, db):
    from app.models import Word

    response = upload(client, admin_token, CSV_KATA_KERJA_POLOS)

    assert response.status_code == 200
    assert response.json()["auto_grouped"] == 3          # 話す, 食べる, 来る

    jenis = {w.kana: w.part_of_speech for w in db.query(Word).all()}
    assert jenis["はなす"] == "Kata Kerja (Gol 1)"
    assert jenis["たべる"] == "Kata Kerja (Gol 2)"
    assert jenis["くる"] == "Kata Kerja (Gol 3)"
    # tanpa okurigana → bukan verba, dibiarkan apa adanya
    assert jenis["りょこう"] == "Kata Kerja"
    # jenis lain tidak disentuh
    assert jenis["せんせい"] == "Kata Benda"

    # hasil klasifikasi langsung bisa difilter di sidebar
    assert client.get("/api/words/", params={"pos": "verb-1"}).json()["total"] == 1
    assert client.get("/api/words/", params={"pos": "verb-2"}).json()["total"] == 1
    assert client.get("/api/words/", params={"pos": "verb-3"}).json()["total"] == 1


def test_import_tidak_menimpa_golongan_yang_sudah_ada(client, admin_token, db):
    from app.models import Word

    upload(client, admin_token, CSV_VALID)               # sudah "(Gol 1)" / "(Gol 2)"
    response = upload(client, admin_token, CSV_VALID)

    assert response.json()["auto_grouped"] == 0
    jenis = {w.kana: w.part_of_speech for w in db.query(Word).all()}
    assert jenis["のむ"] == "Kata Kerja (Gol 1)"
    assert jenis["たべる"] == "Kata Kerja (Gol 2)"


# ---------- Kolom `jenis` & jenis bawaan saat impor ----------
CSV_HEADER_JENIS = (
    "kanji,kana,romaji,meaning_id,part_of_speech,jenis,jlpt_level,example_jp,example_romaji,example_id\n"
)


def upload_jenis(client, token, content, default_jenis=None):
    data = {"default_jenis": default_jenis} if default_jenis is not None else {}
    return client.post(
        "/api/words/admin/import-csv",
        headers=auth(token),
        files={"file": ("data.csv", content.encode("utf-8"), "text/csv")},
        data=data,
    )


def test_import_kolom_jenis_alias_dikenali(client, admin_token, db):
    from app.models import Word

    csv_teks = CSV_HEADER_JENIS + (
        "猫,ねこ,neko,kucing,,noun,N5,,,\n"
        "赤い,あかい,akai,merah,,Kata Sifat - i,N5,,,\n"
        "静か,しずか,shizuka,tenang,,na-adj,N5,,,\n"
        "書く,かく,kaku,menulis,,Gol 1,N5,,,\n"
        "食べる,たべる,taberu,makan,,Kelompok 2,N5,,,\n"
        "する,する,suru,melakukan,,irregular,N5,,,\n"
        "開く,あく,aku,terbuka,,Intransitif,N5,,,\n"
        "開ける,あける,akeru,membuka,,transitif,N5,,,\n"
    )
    response = upload_jenis(client, admin_token, csv_teks)

    assert response.status_code == 200
    body = response.json()
    assert body["processed"] == 8
    assert body["per_jenis"] == {
        "benda": 1, "sifat-i": 1, "sifat-na": 1, "kerja-1": 1,
        "kerja-2": 1, "kerja-3": 1, "jidoshi": 1, "tadoshi": 1, "lainnya": 0,
    }
    hasil = {w.kana: w.part_of_speech for w in db.query(Word).all()}
    assert hasil["ねこ"] == "Kata Benda"
    assert hasil["あかい"] == "Kata Sifat-i"
    assert hasil["しずか"] == "Kata Sifat-na"
    assert hasil["かく"] == "Kata Kerja (Gol 1)"
    assert hasil["たべる"] == "Kata Kerja (Gol 2)"
    assert hasil["する"] == "Kata Kerja (Gol 3)"
    assert hasil["あく"] == "Kata Kerja (Jidoushi)"
    assert hasil["あける"] == "Kata Kerja (Tadoushi)"
    # langsung muncul di filter sidebar
    for pos in ("noun", "adj-i", "adj-na", "verb-1", "verb-2", "verb-3", "jidoshi", "tadoshi"):
        assert client.get("/api/words/", params={"pos": pos}).json()["total"] == 1, pos


def test_import_jenis_bawaan_dipakai_bila_kolom_jenis_kosong(client, admin_token, db):
    from app.models import Word

    csv_teks = CSV_HEADER_JENIS + (
        "猫,ねこ,neko,kucing,,,N5,,,\n"                 # jenis kosong, part_of_speech kosong
        "犬,いぬ,inu,anjing,Kata Sifat-i,,N5,,,\n"     # jenis kosong -> bawaan menang
    )
    response = upload_jenis(client, admin_token, csv_teks, default_jenis="benda")

    assert response.status_code == 200
    body = response.json()
    assert body["jenis_default"] == "Kata Benda"
    assert body["per_jenis"]["benda"] == 2
    assert body["per_jenis"]["lainnya"] == 0
    assert body["message"].startswith("Berhasil memproses 2 kosakata.")
    assert "Kata Benda 2" in body["message"]
    assert {w.part_of_speech for w in db.query(Word).all()} == {"Kata Benda"}


def test_import_jenis_bawaan_tidak_menimpa_kolom_jenis(client, admin_token, db):
    from app.models import Word

    csv_teks = CSV_HEADER_JENIS + (
        "赤い,あかい,akai,merah,,sifat-i,N5,,,\n"       # jenis terisi -> menang
        "猫,ねこ,neko,kucing,,,N5,,,\n"                 # kosong -> bawaan
    )
    upload_jenis(client, admin_token, csv_teks, default_jenis="benda")

    hasil = {w.kana: w.part_of_speech for w in db.query(Word).all()}
    assert hasil["あかい"] == "Kata Sifat-i"
    assert hasil["ねこ"] == "Kata Benda"


def test_import_tanpa_default_jenis_tetap_kompatibel_dengan_csv_lama(client, admin_token):
    response = upload(client, admin_token, CSV_VALID)          # CSV lama, tanpa kolom jenis

    assert response.status_code == 200
    body = response.json()
    assert body["processed"] == 2
    assert body["jenis_default"] is None
    assert body["per_jenis"]["kerja-1"] == 1
    assert body["per_jenis"]["kerja-2"] == 1
    assert body["per_jenis"]["lainnya"] == 0


def test_import_jenis_bawaan_tidak_dikenal_ditolak(client, admin_token):
    response = upload_jenis(client, admin_token, CSV_VALID, default_jenis="ngawur")

    assert response.status_code == 400
    assert "tidak dikenal" in response.json()["detail"].lower()


def test_import_jenis_tak_dikenal_dihitung_lainnya(client, admin_token, db):
    from app.models import Word

    csv_teks = CSV_HEADER_JENIS + (
        "猫,ねこ,neko,kucing,,bahasa gaul,N5,,,\n"
    )
    response = upload_jenis(client, admin_token, csv_teks)

    assert response.status_code == 200
    body = response.json()
    assert body["per_jenis"]["lainnya"] == 1
    assert "lainnya 1" in body["message"]
    assert db.query(Word).first().part_of_speech is None


def test_template_csv_memuat_kolom_jenis(client):
    response = client.get("/api/words/admin/template-csv")

    assert response.status_code == 200
    header = next(csv.reader(io.StringIO(response.content.decode("utf-8-sig"))))
    assert header == [
        "kanji", "kana", "romaji", "meaning_id", "part_of_speech",
        "jenis", "jlpt_level", "example_jp", "example_romaji", "example_id",
    ]
