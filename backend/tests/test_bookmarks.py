"""Test fitur bookmark (simpan/hapus kata untuk dihafal)."""

from tests.conftest import auth


def test_bookmark_butuh_login(client, sample_word):
    response = client.post(f"/api/users/bookmarks/{sample_word.id}")

    assert response.status_code == 401


def test_daftar_bookmark_awal_kosong(client, user_token):
    response = client.get("/api/users/bookmarks", headers=auth(user_token))

    assert response.status_code == 200
    assert response.json() == []


def test_toggle_bookmark_menambah_lalu_menghapus(client, user_token, sample_word):
    tambah = client.post(
        f"/api/users/bookmarks/{sample_word.id}", headers=auth(user_token)
    )
    assert tambah.status_code == 200
    assert tambah.json()["status"] == "added"

    daftar = client.get("/api/users/bookmarks", headers=auth(user_token)).json()
    assert len(daftar) == 1
    assert daftar[0]["word_id"] == sample_word.id
    assert daftar[0]["kanji"] == "会話"

    hapus = client.post(
        f"/api/users/bookmarks/{sample_word.id}", headers=auth(user_token)
    )
    assert hapus.json()["status"] == "removed"
    assert client.get("/api/users/bookmarks", headers=auth(user_token)).json() == []


def test_bookmark_kata_tidak_ada(client, user_token):
    response = client.post("/api/users/bookmarks/999999", headers=auth(user_token))

    assert response.status_code == 404


def test_bookmark_terpisah_antar_user(client, sample_word):
    from tests.conftest import login, register

    register(client, "budi")
    register(client, "sari")
    token_budi = login(client, "budi")
    token_sari = login(client, "sari")

    client.post(f"/api/users/bookmarks/{sample_word.id}", headers=auth(token_budi))

    assert len(client.get("/api/users/bookmarks", headers=auth(token_budi)).json()) == 1
    assert client.get("/api/users/bookmarks", headers=auth(token_sari)).json() == []


def test_hapus_kosakata_ikut_menghapus_bookmark(client, admin_token, user_token, sample_word, db):
    """Bookmark harus hilang saat kata dihapus admin (cascade)."""
    from app.models import Bookmark

    client.post(f"/api/users/bookmarks/{sample_word.id}", headers=auth(user_token))
    assert db.query(Bookmark).count() == 1

    client.delete(f"/api/words/{sample_word.id}", headers=auth(admin_token))

    db.expire_all()
    assert db.query(Bookmark).count() == 0
