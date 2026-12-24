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

# --- Lupa password (tautan token lewat email) ---
import pytest  # noqa: E402


@pytest.fixture
def email_terkirim(monkeypatch):
    """Tangkap tautan reset tanpa benar-benar mengirim email."""

    kotak = {}

    def fake_send(to_email, username, reset_url):
        kotak["to"] = to_email
        kotak["username"] = username
        kotak["url"] = reset_url
        return True

    monkeypatch.setattr("app.routers.users.send_reset_email", fake_send)
    return kotak


def _token(url: str) -> str:
    return url.split("token=", 1)[1]


def test_forgot_password_mengirim_tautan(client, email_terkirim):
    register(client, "budi")

    response = client.post("/api/users/forgot-password", json={"email": "budi@example.com"})

    assert response.status_code == 200
    assert response.json()["email_sent"] is True
    assert email_terkirim["to"] == "budi@example.com"
    assert "/reset-password?token=" in email_terkirim["url"]


def test_forgot_password_email_tidak_terdaftar_tetap_200(client, email_terkirim):
    response = client.post("/api/users/forgot-password", json={"email": "tidakada@example.com"})

    assert response.status_code == 200
    assert "email_sent" not in response.json()  # tidak membocorkan status
    assert email_terkirim == {}  # tidak ada email dikirim


def test_reset_dengan_token_berhasil(client, db, email_terkirim):
    register(client, "budi")
    client.post("/api/users/forgot-password", json={"email": "budi@example.com"})
    token = _token(email_terkirim["url"])

    response = client.post(
        "/api/users/reset-password-token",
        json={"token": token, "new_password": "passwordbaru123"},
    )

    assert response.status_code == 200
    assert response.json()["username"] == "budi"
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


def test_token_tidak_bisa_dipakai_dua_kali(client, email_terkirim):
    register(client, "budi")
    client.post("/api/users/forgot-password", json={"email": "budi@example.com"})
    token = _token(email_terkirim["url"])

    pertama = client.post(
        "/api/users/reset-password-token",
        json={"token": token, "new_password": "passwordbaru123"},
    )
    kedua = client.post(
        "/api/users/reset-password-token",
        json={"token": token, "new_password": "passwordlain456"},
    )

    assert pertama.status_code == 200
    assert kedua.status_code == 400
    assert "kedaluwarsa" in kedua.json()["detail"]


def test_token_kedaluwarsa_ditolak(client, db, email_terkirim):
    from datetime import datetime, timedelta

    from app.models import PasswordReset

    register(client, "budi")
    client.post("/api/users/forgot-password", json={"email": "budi@example.com"})
    token = _token(email_terkirim["url"])

    record = db.query(PasswordReset).first()
    record.expires_at = datetime.utcnow() - timedelta(minutes=1)
    db.commit()

    response = client.post(
        "/api/users/reset-password-token",
        json={"token": token, "new_password": "passwordbaru123"},
    )

    assert response.status_code == 400


def test_token_palsu_ditolak(client):
    response = client.post(
        "/api/users/reset-password-token",
        json={"token": "token-palsu-sekali", "new_password": "passwordbaru123"},
    )

    assert response.status_code == 400


def test_reset_password_baru_terlalu_pendek(client, email_terkirim):
    register(client, "budi")
    client.post("/api/users/forgot-password", json={"email": "budi@example.com"})

    response = client.post(
        "/api/users/reset-password-token",
        json={"token": _token(email_terkirim["url"]), "new_password": "123"},
    )

    assert response.status_code == 422


def test_minta_tautan_baru_membatalkan_token_lama(client, db, email_terkirim):
    from app.models import PasswordReset

    register(client, "budi")
    client.post("/api/users/forgot-password", json={"email": "budi@example.com"})
    token_lama = _token(email_terkirim["url"])

    client.post("/api/users/forgot-password", json={"email": "budi@example.com"})
    token_baru = _token(email_terkirim["url"])

    assert db.query(PasswordReset).count() == 1  # token lama dihapus
    assert token_lama != token_baru

    lama = client.post(
        "/api/users/reset-password-token",
        json={"token": token_lama, "new_password": "passwordbaru123"},
    )
    baru = client.post(
        "/api/users/reset-password-token",
        json={"token": token_baru, "new_password": "passwordbaru123"},
    )

    assert lama.status_code == 400
    assert baru.status_code == 200
