"""Tes ubah jenis kata (part_of_speech) satu kosakata dari panel admin."""

from tests.conftest import auth


def buat_kata(client, token, **ubah):
    data = {
        "kanji": "私",
        "kana": "わたし",
        "romaji": "watashi",
        "meaning_id": "saya",
        "part_of_speech": "Kata Benda",
        "jlpt_level": "N5",
    }
    data.update(ubah)
    respons = client.post("/api/words/", json=data, headers=auth(token))
    assert respons.status_code == 201
    return respons.json()


def test_ubah_jenis_kata_berhasil(client, admin_token):
    kata = buat_kata(client, admin_token)

    respons = client.patch(
        f"/api/words/{kata['id']}/jenis",
        json={"jenis": "kerja-1"},
        headers=auth(admin_token),
    )

    assert respons.status_code == 200
    assert respons.json()["part_of_speech"] == "Kata Kerja (Gol 1)"

    detail = client.get(f"/api/words/{kata['id']}", headers=auth(admin_token)).json()
    assert detail["part_of_speech"] == "Kata Kerja (Gol 1)"


def test_ubah_jenis_kata_terima_alias_dan_label(client, admin_token):
    kata = buat_kata(client, admin_token)
    pasangan = [
        ("godan", "Kata Kerja (Gol 1)"),
        ("Kata Sifat - na", "Kata Sifat-na"),
        ("noun", "Kata Benda"),
        ("Jidoushi", "Kata Kerja (Jidoushi)"),
        ("tadoshi (transitif)", "Kata Kerja (Tadoushi)"),
        ("kata kerja gol 2", "Kata Kerja (Gol 2)"),
    ]
    for nilai, label in pasangan:
        respons = client.patch(
            f"/api/words/{kata['id']}/jenis",
            json={"jenis": nilai},
            headers=auth(admin_token),
        )
        assert respons.status_code == 200, nilai
        assert respons.json()["part_of_speech"] == label


def test_ubah_jenis_kata_tidak_dikenal_ditolak(client, admin_token):
    kata = buat_kata(client, admin_token)

    respons = client.patch(
        f"/api/words/{kata['id']}/jenis",
        json={"jenis": "bukan jenis"},
        headers=auth(admin_token),
    )

    assert respons.status_code == 400
    assert "tidak dikenal" in respons.json()["detail"].lower()


def test_ubah_jenis_kata_butuh_admin_dan_kata_harus_ada(client, admin_token, user_token):
    kata = buat_kata(client, admin_token)

    tanpa_login = client.patch(f"/api/words/{kata['id']}/jenis", json={"jenis": "benda"})
    assert tanpa_login.status_code == 401

    user_biasa = client.patch(
        f"/api/words/{kata['id']}/jenis",
        json={"jenis": "benda"},
        headers=auth(user_token),
    )
    assert user_biasa.status_code == 403

    tidak_ada = client.patch(
        "/api/words/999999/jenis",
        json={"jenis": "benda"},
        headers=auth(admin_token),
    )
    assert tidak_ada.status_code == 404
