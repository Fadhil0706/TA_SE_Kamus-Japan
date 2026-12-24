"""Test autentikasi: registrasi, login, dan proteksi endpoint profil."""

from tests.conftest import PASSWORD, auth, login, register


def test_register_berhasil(client):
    response = register(client, "fadhil")

    assert response.status_code == 201
    body = response.json()
    assert body["username"] == "fadhil"
    assert body["role"] == "user"
    assert "password" not in body and "password_hash" not in body


def test_register_username_duplikat_ditolak(client):
    register(client, "fadhil")
    response = register(client, "fadhil")

    assert response.status_code == 400
    assert "sudah terdaftar" in response.json()["detail"]


def test_register_password_terlalu_pendek_ditolak(client):
    response = client.post(
        "/api/users/register",
        json={"username": "budi", "email": "budi@example.com", "password": "123"},
    )

    assert response.status_code == 422


def test_login_memakai_username(client):
    register(client, "budi")
    response = client.post(
        "/api/users/login", data={"username": "budi", "password": PASSWORD}
    )

    assert response.status_code == 200
    body = response.json()
    assert body["token_type"] == "bearer"
    assert body["access_token"]
    assert body["user"]["username"] == "budi"


def test_login_memakai_email(client):
    register(client, "budi")
    response = client.post(
        "/api/users/login", data={"username": "budi@example.com", "password": PASSWORD}
    )

    assert response.status_code == 200
    assert response.json()["user"]["username"] == "budi"


def test_login_password_salah(client):
    register(client, "budi")
    response = client.post(
        "/api/users/login", data={"username": "budi", "password": "password-salah"}
    )

    assert response.status_code == 401


def test_profil_butuh_token(client):
    assert client.get("/api/users/me").status_code == 401


def test_profil_dengan_token_valid(client, user_token):
    response = client.get("/api/users/me", headers=auth(user_token))

    assert response.status_code == 200
    assert response.json()["username"] == "budi"


def test_profil_dengan_token_palsu(client):
    response = client.get("/api/users/me", headers=auth("token-palsu"))

    assert response.status_code == 401


def test_token_dari_login_berbeda_tiap_sesi(client):
    register(client, "budi")
    token_a = login(client, "budi")
    token_b = login(client, "budi")

    assert token_a and token_b
    assert client.get("/api/users/me", headers=auth(token_b)).status_code == 200


# --- Lupa password ---
def test_reset_password_berhasil(client):
    register(client, "budi")
    response = client.post(
        "/api/users/reset-password",
        json={"username": "budi", "email": "budi@example.com", "new_password": "passwordbaru123"},
    )

    assert response.status_code == 200
    # password lama tidak berlaku, password baru bisa dipakai
    assert (
        client.post("/api/users/login", data={"username": "budi", "password": PASSWORD}).status_code
        == 401
    )
    assert (
        client.post(
            "/api/users/login", data={"username": "budi", "password": "passwordbaru123"}
        ).status_code
        == 200
    )


def test_reset_password_email_salah(client):
    register(client, "budi")
    response = client.post(
        "/api/users/reset-password",
        json={"username": "budi", "email": "salah@example.com", "new_password": "passwordbaru123"},
    )

    assert response.status_code == 400
    assert "tidak cocok" in response.json()["detail"]


def test_reset_password_user_tidak_ada(client):
    response = client.post(
        "/api/users/reset-password",
        json={"username": "tidakada", "email": "x@example.com", "new_password": "passwordbaru123"},
    )

    assert response.status_code == 400


def test_reset_password_baru_terlalu_pendek(client):
    register(client, "budi")
    response = client.post(
        "/api/users/reset-password",
        json={"username": "budi", "email": "budi@example.com", "new_password": "123"},
    )

    assert response.status_code == 422


def test_reset_password_email_tidak_case_sensitive(client):
    register(client, "budi")
    response = client.post(
        "/api/users/reset-password",
        json={"username": "budi", "email": "BUDI@Example.com", "new_password": "passwordbaru123"},
    )

    assert response.status_code == 200
