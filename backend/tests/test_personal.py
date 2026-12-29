"""Test fitur koleksi pribadi: folder bersarang, impor CSV pribadi, latihan, profil, manajemen user."""

import csv
import io

from tests.conftest import PASSWORD, auth, login, register


def _csv(baris):
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["kanji", "kana", "romaji", "meaning_id", "jlpt_level", "example_jp", "example_id"])
    for b in baris:
        w.writerow(b)
    return buf.getvalue().encode("utf-8")


def buat_folder(client, token, nama, parent_id=None):
    return client.post(
        "/api/folders/", json={"name": nama, "parent_id": parent_id}, headers=auth(token)
    )


def impor(client, token, isi_csv, folder_id=None):
    params = {"folder_id": folder_id} if folder_id is not None else None
    return client.post(
        "/api/folders/import-csv",
        headers=auth(token),
        files={"file": ("pribadi.csv", isi_csv, "text/csv")},
        params=params,
    )


# ---------- Folder ----------
def test_buat_folder_bersarang_dan_pohon(client, user_token):
    akar = buat_folder(client, user_token, "Minggu 1").json()
    anak = buat_folder(client, user_token, "Kata Kerja", parent_id=akar["id"])
    cucu = buat_folder(client, user_token, "Golongan 1", parent_id=anak.json()["id"] if anak.json() else None)

    assert akar["id"] and anak.status_code == 201

    pohon = client.get("/api/folders/", headers=auth(user_token)).json()
    assert len(pohon["folders"]) == 1
    simpul = pohon["folders"][0]
    assert simpul["name"] == "Minggu 1"
    assert simpul["children"][0]["name"] == "Kata Kerja"


def test_nama_folder_kembar_ditolak(client, user_token):
    buat_folder(client, user_token, "N5")
    kembar = buat_folder(client, user_token, "N5")

    assert kembar.status_code == 400
    assert "sudah dipakai" in kembar.json()["detail"]


def test_folder_bisa_dipindah_dan_pindah_ke_turunan_ditolak(client, user_token):
    a = buat_folder(client, user_token, "A").json()
    b = buat_folder(client, user_token, "B").json()
    anak = buat_folder(client, user_token, "Anak", parent_id=a["id"]).json()

    # pindahkan "Anak" dari A ke B
    pindah = client.patch(
        f"/api/folders/{anak['id']}", json={"parent_id": b["id"]}, headers=auth(user_token)
    )
    assert pindah.status_code == 200
    assert pindah.json()["parent_id"] == b["id"]

    # B tidak boleh dipindah ke dalam Anak (turunannya sendiri)
    cycle = client.patch(
        f"/api/folders/{b['id']}", json={"parent_id": anak["id"]}, headers=auth(user_token)
    )
    assert cycle.status_code == 400
    assert "turunannya" in cycle.json()["detail"]


def test_folder_tidak_bisa_diubah_orang_lain(client, user_token, db):
    milik_budi = buat_folder(client, user_token, "Pribadi Budi").json()

    register(client, "siti")
    siti_token = client.post(
        "/api/users/login", data={"username": "siti", "password": "rahasia123"}
    ).json()["access_token"]

    respons = client.patch(
        f"/api/folders/{milik_budi['id']}", json={"name": "Dibajak"}, headers=auth(siti_token)
    )
    assert respons.status_code == 404


def test_hapus_folder_menghapus_subfolder_dan_kata(client, user_token):
    akar = buat_folder(client, user_token, "Root").json()
    anak = buat_folder(client, user_token, "Anak", parent_id=akar["id"]).json()
    impor(client, user_token, _csv([["猫", "ねこ", "neko", "kucing", "N5", "", ""]]), anak["id"])

    hapus = client.delete(f"/api/folders/{akar['id']}", headers=auth(user_token))
    assert hapus.status_code == 200
    assert hapus.json()["folders_deleted"] == 2
    assert hapus.json()["words_deleted"] == 1

    assert client.get("/api/folders/", headers=auth(user_token)).json()["total_words"] == 0


# ---------- Impor CSV pribadi ----------
def test_import_pribadi_tidak_mengubah_kamus_utama(client, user_token):
    folder = buat_folder(client, user_token, "Latihan").json()
    hasil = impor(client, user_token, _csv([["犬", "いぬ", "inu", "anjing", "N5", "", ""]]), folder["id"])

    assert hasil.status_code == 201
    assert hasil.json()["added"] == 1

    # kamus utama tetap kosong
    assert client.get("/api/words/").json()["total"] == 0
    # tapi koleksi pribadi berisi 1 kata
    pribadi = client.get("/api/folders/words", headers=auth(user_token), params={"folder_id": folder["id"]})
    assert len(pribadi.json()) == 1
    assert pribadi.json()[0]["meaning_id"] == "anjing"


def test_import_pribadi_upsert_dan_baris_dilewati(client, user_token):
    folder = buat_folder(client, user_token, "Latihan").json()
    isi = _csv(
        [
            ["犬", "いぬ", "inu", "anjing", "N5", "", ""],
            ["", "", "", "baris rusak", "", "", ""],
        ]
    )
    pertama = impor(client, user_token, isi, folder["id"]).json()
    assert pertama["added"] == 1 and pertama["skipped_rows"] == [3]

    isi_ubah = _csv([["犬", "いぬ", "inu", "anjing peliharaan", "N5", "", ""]])
    kedua = impor(client, user_token, isi_ubah, folder["id"]).json()
    assert kedua["updated"] == 1 and kedua["added"] == 0

    kata = client.get("/api/folders/words", headers=auth(user_token), params={"folder_id": folder["id"]}).json()
    assert len(kata) == 1 and kata[0]["meaning_id"] == "anjing peliharaan"


def test_import_pribadi_header_salah_ditolak(client, user_token):
    hasil = impor(client, user_token, b"kolom,aneh\n1,2\n")
    assert hasil.status_code == 400


def test_pindah_dan_hapus_kata_pribadi(client, user_token):
    f1 = buat_folder(client, user_token, "F1").json()
    f2 = buat_folder(client, user_token, "F2").json()
    impor(client, user_token, _csv([["鳥", "とり", "tori", "burung", "N5", "", ""]]), f1["id"])
    kata = client.get("/api/folders/words", headers=auth(user_token), params={"folder_id": f1["id"]}).json()[0]

    pindah = client.patch(
        f"/api/folders/words/{kata['id']}", json={"folder_id": f2["id"]}, headers=auth(user_token)
    )
    assert pindah.status_code == 200 and pindah.json()["folder_id"] == f2["id"]

    hapus = client.delete(f"/api/folders/words/{kata['id']}", headers=auth(user_token))
    assert hapus.status_code == 200
    assert client.get("/api/folders/words", headers=auth(user_token)).json() == []


def test_koleksi_pribadi_butuh_login(client):
    assert client.get("/api/folders/").status_code == 401
    assert client.get("/api/folders/words").status_code == 401


# ---------- Sesi latihan pribadi ----------
def test_simpan_dan_riwayat_sesi_pribadi(client, user_token):
    folder = buat_folder(client, user_token, "Latihan").json()
    simpan = client.post(
        "/api/folders/sessions",
        json={"folder_id": folder["id"], "total_questions": 4, "correct_answers": 3},
        headers=auth(user_token),
    )

    assert simpan.status_code == 201
    assert simpan.json()["accuracy"] == 75.0
    assert simpan.json()["folder_name"] == "Latihan"

    riwayat = client.get("/api/folders/sessions", headers=auth(user_token)).json()
    assert len(riwayat) == 1


# ---------- Profil ----------
def test_profil_ubah_nama_bio_dan_avatar(client, user_token):
    avatar = "data:image/png;base64,iVBORw0KGgo="
    respons = client.put(
        "/api/users/me/profile",
        json={"full_name": "Budi Santoso", "bio": "Belajar N5", "avatar": avatar},
        headers=auth(user_token),
    )

    assert respons.status_code == 200
    body = respons.json()
    assert body["full_name"] == "Budi Santoso"
    assert body["bio"] == "Belajar N5"
    assert body["avatar"] == avatar
    assert body["stats"]["bookmarks"] == 0


def test_profil_tolak_avatar_bukan_gambar(client, user_token):
    respons = client.put(
        "/api/users/me/profile", json={"avatar": "javascript:alert(1)"}, headers=auth(user_token)
    )
    assert respons.status_code == 400


def test_statistik_profil_menghitung_data_pengguna(client, user_token):
    folder = buat_folder(client, user_token, "Latihan").json()
    impor(client, user_token, _csv([["犬", "いぬ", "inu", "anjing", "N5", "", ""]]), folder["id"])
    client.post(
        "/api/folders/sessions",
        json={"folder_id": folder["id"], "total_questions": 2, "correct_answers": 2},
        headers=auth(user_token),
    )

    profil = client.get("/api/users/me/profile", headers=auth(user_token)).json()
    assert profil["stats"]["personal_words"] == 1
    assert profil["stats"]["folders"] == 1
    assert profil["stats"]["personal_sessions"] == 1
    assert profil["stats"]["personal_accuracy"] == 100.0


# ---------- Manajemen pengguna (admin) ----------
def test_admin_daftar_pengguna(client, admin_token, user_token):
    register(client, "siti")
    respons = client.get("/api/users/admin/users", headers=auth(admin_token))

    assert respons.status_code == 200
    nama = {u["username"] for u in respons.json()["items"]}
    assert {"admin", "budi", "siti"} <= nama


def test_manajemen_pengguna_butuh_admin(client, user_token):
    assert client.get("/api/users/admin/users", headers=auth(user_token)).status_code == 403
    assert client.get("/api/users/admin/users").status_code == 401


def test_admin_ubah_peran_pengguna(client, admin_token, user_token, db):
    from app.models import User

    siti = register(client, "siti").json()
    naik = client.patch(
        f"/api/users/admin/users/{siti['id']}", json={"role": "admin"}, headers=auth(admin_token)
    )
    assert naik.status_code == 200 and naik.json()["role"] == "admin"

    turun = client.patch(
        f"/api/users/admin/users/{siti['id']}", json={"role": "user"}, headers=auth(admin_token)
    )
    assert turun.status_code == 200 and turun.json()["role"] == "user"


def test_admin_tidak_bisa_turunkan_atau_hapus_diri_sendiri(client, admin_token):
    admin = client.get("/api/users/me", headers=auth(admin_token)).json()

    turun = client.patch(
        f"/api/users/admin/users/{admin['id']}", json={"role": "user"}, headers=auth(admin_token)
    )
    hapus = client.delete(f"/api/users/admin/users/{admin['id']}", headers=auth(admin_token))

    assert turun.status_code == 400
    assert hapus.status_code == 400


def test_admin_hapus_pengguna_beserta_datanya(client, admin_token, user_token, db):
    from app.models import User

    budi = client.get("/api/users/me", headers=auth(user_token)).json()
    hapus = client.delete(f"/api/users/admin/users/{budi['id']}", headers=auth(admin_token))

    assert hapus.status_code == 200
    assert db.query(User).filter(User.id == budi["id"]).first() is None

# ---------- Admin mengganti email & password pengguna ----------
def test_admin_ubah_email_dan_password_pengguna(client, admin_token):
    siti = register(client, "siti").json()
    respons = client.patch(
        f"/api/users/admin/users/{siti['id']}/credentials",
        json={"email": "siti.baru@example.com", "new_password": "sandiBaru123"},
        headers=auth(admin_token),
    )

    assert respons.status_code == 200
    assert respons.json()["email"] == "siti.baru@example.com"
    assert "email" in respons.json()["message"]
    assert "password" in respons.json()["message"]

    # password lama tidak berlaku lagi, password baru bisa dipakai
    lama = client.post(
        "/api/users/login", data={"username": "siti", "password": PASSWORD}
    )
    assert lama.status_code == 401
    login(client, "siti", "sandiBaru123")

    # email baru yang dipakai login (lupa password) dikenali
    daftar = client.get("/api/users/admin/users", headers=auth(admin_token)).json()["items"]
    assert [u["email"] for u in daftar if u["username"] == "siti"] == ["siti.baru@example.com"]


def test_admin_ubah_email_saja_password_tetap(client, admin_token):
    siti = register(client, "siti").json()
    respons = client.patch(
        f"/api/users/admin/users/{siti['id']}/credentials",
        json={"email": "siti2@example.com"},
        headers=auth(admin_token),
    )

    assert respons.status_code == 200
    assert "password" not in respons.json()["message"]
    login(client, "siti", PASSWORD)          # password lama masih jalan


def test_admin_ubah_kredensial_validasi(client, admin_token, user_token):
    siti = register(client, "siti").json()
    admin = client.get("/api/users/me", headers=auth(admin_token)).json()
    url = f"/api/users/admin/users/{siti['id']}/credentials"

    # email sudah dipakai akun lain
    bentrok = client.patch(url, json={"email": admin["email"]}, headers=auth(admin_token))
    assert bentrok.status_code == 400 and "sudah dipakai" in bentrok.json()["detail"]

    # password terlalu pendek
    pendek = client.patch(url, json={"new_password": "123"}, headers=auth(admin_token))
    assert pendek.status_code == 400 and "minimal 8" in pendek.json()["detail"]

    # tidak ada perubahan
    kosong = client.patch(url, json={}, headers=auth(admin_token))
    assert kosong.status_code == 400

    # pengguna biasa ditolak
    assert client.patch(url, json={"email": "x@example.com"}, headers=auth(user_token)).status_code == 403

    # pengguna tidak ditemukan
    hilang = client.patch(
        "/api/users/admin/users/999999/credentials",
        json={"email": "siapa@example.com"},
        headers=auth(admin_token),
    )
    assert hilang.status_code == 404


# ---------- Pengguna mengganti email & password sendiri (halaman profil) ----------
def test_pengguna_ubah_email_dan_password_sendiri(client, user_token):
    respons = client.patch(
        "/api/users/me/credentials",
        json={
            "email": "budi.baru@example.com",
            "current_password": PASSWORD,
            "new_password": "sandiBaru123",
        },
        headers=auth(user_token),
    )

    assert respons.status_code == 200
    assert respons.json()["email"] == "budi.baru@example.com"
    assert "email" in respons.json()["message"] and "password" in respons.json()["message"]

    # profil /me memakai email baru
    me = client.get("/api/users/me", headers=auth(user_token)).json()
    assert me["email"] == "budi.baru@example.com"

    # password lama ditolak, password baru bisa login
    lama = client.post("/api/users/login", data={"username": "budi", "password": PASSWORD})
    assert lama.status_code == 401
    login(client, "budi", "sandiBaru123")


def test_pengguna_ubah_email_saja_password_tetap(client, user_token):
    respons = client.patch(
        "/api/users/me/credentials",
        json={"email": "budi2@example.com", "current_password": PASSWORD},
        headers=auth(user_token),
    )

    assert respons.status_code == 200
    assert "password" not in respons.json()["message"]
    login(client, "budi", PASSWORD)


def test_ubah_kredensial_sendiri_validasi(client, user_token, admin_token):
    url = "/api/users/me/credentials"
    admin = client.get("/api/users/me", headers=auth(admin_token)).json()

    # password saat ini salah
    salah = client.patch(
        url, json={"email": "x@example.com", "current_password": "bukanSandiSaya"}, headers=auth(user_token)
    )
    assert salah.status_code == 400 and "Password saat ini salah" in salah.json()["detail"]

    # password baru terlalu pendek
    pendek = client.patch(
        url, json={"current_password": PASSWORD, "new_password": "123"}, headers=auth(user_token)
    )
    assert pendek.status_code == 400 and "minimal 8" in pendek.json()["detail"]

    # password baru sama dengan yang sekarang
    sama = client.patch(
        url, json={"current_password": PASSWORD, "new_password": PASSWORD}, headers=auth(user_token)
    )
    assert sama.status_code == 400 and "tidak boleh sama" in sama.json()["detail"]

    # tidak ada perubahan
    kosong = client.patch(url, json={"current_password": PASSWORD}, headers=auth(user_token))
    assert kosong.status_code == 400

    # email sudah dipakai akun lain
    bentrok = client.patch(
        url, json={"email": admin["email"], "current_password": PASSWORD}, headers=auth(user_token)
    )
    assert bentrok.status_code == 400 and "sudah dipakai" in bentrok.json()["detail"]

    # tanpa login
    assert client.patch(url, json={"current_password": PASSWORD}).status_code == 401


# ---------- Aksi massal: pilih banyak lalu kelompokkan / hapus ----------
def test_pindah_massal_kata_ke_satu_folder(client, user_token):
    asal = buat_folder(client, user_token, "Asal").json()
    tujuan = buat_folder(client, user_token, "Tujuan").json()
    impor(client, user_token, _csv([["犬", "いぬ", "inu", "anjing", "N5", "", ""], ["猫", "ねこ", "neko", "kucing", "N5", "", ""]]), asal["id"])
    kata = client.get("/api/folders/words", headers=auth(user_token), params={"folder_id": asal["id"]}).json()
    ids = [k["id"] for k in kata]

    hasil = client.post(
        "/api/folders/batch/move",
        json={"word_ids": ids, "target_folder_id": tujuan["id"]},
        headers=auth(user_token),
    )
    assert hasil.status_code == 200
    assert hasil.json()["words_moved"] == 2

    pindah = client.get("/api/folders/words", headers=auth(user_token), params={"folder_id": tujuan["id"]}).json()
    assert len(pindah) == 2
    assert client.get("/api/folders/words", headers=auth(user_token), params={"folder_id": asal["id"]}).json() == []


def test_pindah_massal_folder_menolak_tujuan_di_dalam_subfolder(client, user_token):
    akar = buat_folder(client, user_token, "Akar").json()
    anak = buat_folder(client, user_token, "Anak", parent_id=akar["id"]).json()

    hasil = client.post(
        "/api/folders/batch/move",
        json={"folder_ids": [akar["id"]], "target_folder_id": anak["id"]},
        headers=auth(user_token),
    )
    assert hasil.status_code == 400
    assert "subfoldernya" in hasil.json()["detail"]


def test_pindah_massal_folder_menolak_nama_kembar(client, user_token):
    a = buat_folder(client, user_token, "Sama").json()
    tujuan = buat_folder(client, user_token, "Tujuan").json()
    buat_folder(client, user_token, "Sama", parent_id=tujuan["id"])

    hasil = client.post(
        "/api/folders/batch/move",
        json={"folder_ids": [a["id"]], "target_folder_id": tujuan["id"]},
        headers=auth(user_token),
    )
    assert hasil.status_code == 400
    assert "sudah ada folder bernama" in hasil.json()["detail"]


def test_pindah_massal_folder_le_banyak_sekaligus(client, user_token):
    a = buat_folder(client, user_token, "Satu").json()
    b = buat_folder(client, user_token, "Dua").json()
    tujuan = buat_folder(client, user_token, "Kumpulan").json()

    hasil = client.post(
        "/api/folders/batch/move",
        json={"folder_ids": [a["id"], b["id"]], "target_folder_id": tujuan["id"]},
        headers=auth(user_token),
    )
    assert hasil.json()["folders_moved"] == 2

    pohon = client.get("/api/folders/", headers=auth(user_token)).json()["folders"]
    simpul = next(s for s in pohon if s["name"] == "Kumpulan")
    assert {anak["name"] for anak in simpul["children"]} == {"Satu", "Dua"}


def test_hapus_massal_folder_dan_kata(client, user_token):
    f1 = buat_folder(client, user_token, "Hapus 1").json()
    sub = buat_folder(client, user_token, "Sub", parent_id=f1["id"]).json()
    f2 = buat_folder(client, user_token, "Hapus 2").json()
    impor(client, user_token, _csv([["鳥", "とり", "tori", "burung", "N5", "", ""]]), sub["id"])
    impor(client, user_token, _csv([["魚", "さかな", "sakana", "ikan", "N5", "", ""]]), None)
    kata_lepas = client.get("/api/folders/words", headers=auth(user_token)).json()
    id_lepas = next(k["id"] for k in kata_lepas if k["kanji"] == "魚")

    hasil = client.post(
        "/api/folders/batch/delete",
        json={"folder_ids": [f1["id"], f2["id"]], "word_ids": [id_lepas]},
        headers=auth(user_token),
    )
    assert hasil.status_code == 200
    assert hasil.json()["folders_deleted"] == 3      # Hapus 1 + Sub + Hapus 2
    assert hasil.json()["words_deleted"] == 2       # burung (di sub) + ikan (tanpa folder)
    assert client.get("/api/folders/", headers=auth(user_token)).json()["total_words"] == 0


def test_aksi_massal_butuh_pilihan_dan_terisolasi_per_pengguna(client, user_token, db):
    hasil = client.post("/api/folders/batch/delete", json={}, headers=auth(user_token))
    assert hasil.status_code == 400

    milik_budi = buat_folder(client, user_token, "Milik Budi").json()
    register(client, "siti")
    token_siti = client.post(
        "/api/users/login", data={"username": "siti", "password": "rahasia123"}
    ).json()["access_token"]

    dihapus = client.post(
        "/api/folders/batch/delete", json={"folder_ids": [milik_budi["id"]]}, headers=auth(token_siti)
    )
    assert dihapus.json()["folders_deleted"] == 0
    assert client.get("/api/folders/", headers=auth(user_token)).json()["folders"]

# ---------- Latihan dari pilihan checkbox (beberapa folder + kata) ----------
def _isi_folder(client, token, folder_id, kata):
    return impor(client, token, _csv([kata]), folder_id)


def test_ambil_kata_dari_beberapa_folder_tercentang(client, user_token):
    f1 = buat_folder(client, user_token, "Bab 1").json()
    f2 = buat_folder(client, user_token, "Bab 2").json()
    f3 = buat_folder(client, user_token, "Tidak dipilih").json()
    sub = buat_folder(client, user_token, "Sub", parent_id=f1["id"]).json()

    _isi_folder(client, user_token, sub["id"], ["犬", "いぬ", "inu", "anjing", "N5", "", ""])
    _isi_folder(client, user_token, f2["id"], ["猫", "ねこ", "neko", "kucing", "N5", "", ""])
    _isi_folder(client, user_token, f3["id"], ["鳥", "とり", "tori", "burung", "N5", "", ""])

    # pilih 2 folder (f1 punya subfolder) + 1 kata lepas di f3
    kata_f3 = client.get("/api/folders/words", headers=auth(user_token), params={"folder_id": f3["id"]}).json()[0]

    hasil = client.post(
        "/api/folders/words/pick",
        json={"folder_ids": [f1["id"], f2["id"]], "word_ids": [kata_f3["id"]]},
        headers=auth(user_token),
    )

    assert hasil.status_code == 200
    kana = {w["kana"] for w in hasil.json()}
    assert kana == {"いぬ", "ねこ", "とり"}          # subfolder f1 ikut terambil
    assert len(hasil.json()) == 3


def test_ambil_kata_tanpa_pilihan_kosong(client, user_token):
    hasil = client.post("/api/folders/words/pick", json={}, headers=auth(user_token))
    assert hasil.status_code == 200 and hasil.json() == []


def test_ambil_kata_tidak_bisa_ambil_milik_pengguna_lain(client, user_token):
    f1 = buat_folder(client, user_token, "Rahasia").json()
    _isi_folder(client, user_token, f1["id"], ["魚", "さかな", "sakana", "ikan", "N5", "", ""])

    register(client, "siti")
    token_siti = client.post(
        "/api/users/login", data={"username": "siti", "password": "rahasia123"}
    ).json()["access_token"]

    hasil = client.post(
        "/api/folders/words/pick", json={"folder_ids": [f1["id"]]}, headers=auth(token_siti)
    )
    assert hasil.json() == []


def test_simpan_sesi_latihan_dengan_label_banyak_folder(client, user_token):
    f1 = buat_folder(client, user_token, "Bab 1").json()
    f2 = buat_folder(client, user_token, "Bab 2").json()

    simpan = client.post(
        "/api/folders/sessions",
        json={"label": "2 folder", "total_questions": 6, "correct_answers": 5},
        headers=auth(user_token),
    )

    assert simpan.status_code == 201
    assert simpan.json()["folder_name"] == "2 folder"
    assert simpan.json()["folder_id"] is None
    assert simpan.json()["accuracy"] == round(5 / 6 * 100, 1)

    riwayat = client.get("/api/folders/sessions", headers=auth(user_token)).json()
    assert riwayat[0]["folder_name"] == "2 folder"

    # ikut terhitung di statistik profil
    profil = client.get("/api/users/me/profile", headers=auth(user_token)).json()
    assert profil["stats"]["personal_sessions"] == 1

# ---------- Ekspor koleksi pribadi ----------
def test_ekspor_koleksi_pribadi_format_template(client, user_token):
    folder = buat_folder(client, user_token, "Latihan").json()
    impor(client, user_token, _csv([["犬", "いぬ", "inu", "anjing", "N5", "犬が好きです。", "Saya suka anjing."]]), folder["id"])

    hasil = client.get("/api/folders/export-csv", headers=auth(user_token))
    assert hasil.status_code == 200
    teks = hasil.content.decode("utf-8-sig")
    baris = teks.strip().splitlines()

    assert baris[0] == "kanji,kana,romaji,meaning_id,part_of_speech,jlpt_level,example_jp,example_romaji,example_id"
    assert baris[1].startswith("犬,いぬ,inu,anjing")
    assert hasil.headers["x-total-words"] == "1"


def test_ekspor_koleksi_pribadi_terpisah_per_pengguna(client, user_token):
    folder = buat_folder(client, user_token, "Pribadi").json()
    impor(client, user_token, _csv([["猫", "ねこ", "neko", "kucing", "N5", "", ""]]), folder["id"])

    register(client, "siti")
    token_siti = client.post(
        "/api/users/login", data={"username": "siti", "password": "rahasia123"}
    ).json()["access_token"]

    hasil = client.get("/api/folders/export-csv", headers=auth(token_siti))
    baris = hasil.content.decode("utf-8-sig").strip().splitlines()
    assert len(baris) == 1          # hanya header — koleksi siti kosong

def test_import_pribadi_juga_mengisi_golongan_kata_kerja(client, user_token):
    folder = buat_folder(client, user_token, "Verba").json()
    teks = "kanji,kana,romaji,meaning_id,part_of_speech,jlpt_level,example_jp,example_romaji,example_id\n"
    teks += "書く,かく,kaku,menulis,Kata Kerja,N5,,,\n"
    teks += "旅行,りょこう,ryokou,perjalanan,Kata Kerja,N5,,,\n"
    hasil = impor(client, user_token, teks.encode("utf-8"), folder["id"])
    assert hasil.status_code == 201
    assert hasil.json()["auto_grouped"] == 1          # hanya 書く yang dikenali

    kata = client.get("/api/folders/words", headers=auth(user_token), params={"folder_id": folder["id"]}).json()
    jenis = {k["kana"]: k["part_of_speech"] for k in kata}
    assert jenis["かく"] == "Kata Kerja (Gol 1)"
    assert jenis["りょこう"] == "Kata Kerja"         # tanpa okurigana → dibiarkan
