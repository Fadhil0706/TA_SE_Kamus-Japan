"""Test fitur kuis: penyimpanan sesi dan statistik hafalan."""

from tests.conftest import auth

ENDPOINT = "/api/quiz"


def submit(client, token, answers, jlpt_level=None):
    payload = {"answers": [{"word_id": wid, "is_correct": ok} for wid, ok in answers]}
    if jlpt_level:
        payload["jlpt_level"] = jlpt_level
    return client.post(f"{ENDPOINT}/sessions", headers=auth(token), json=payload)


def test_kuis_butuh_login(client, sample_word):
    response = submit(client, "", [(sample_word.id, True)])

    assert response.status_code == 401


def test_simpan_sesi_menghitung_skor(client, user_token, many_words):
    ids = [word.id for word in many_words[:4]]
    response = submit(
        client, user_token, [(ids[0], True), (ids[1], True), (ids[2], False), (ids[3], True)]
    )

    assert response.status_code == 201
    body = response.json()
    assert body["total_questions"] == 4
    assert body["correct_answers"] == 3
    assert body["accuracy"] == 75.0


def test_sesi_dengan_kata_tidak_ada_ditolak(client, user_token):
    response = submit(client, user_token, [(999999, True)])

    assert response.status_code == 400
    assert "tidak ditemukan" in response.json()["detail"]


def test_sesi_kosong_ditolak(client, user_token):
    response = client.post(
        f"{ENDPOINT}/sessions", headers=auth(user_token), json={"answers": []}
    )

    assert response.status_code == 422


def test_statistik_awal_kosong(client, user_token):
    body = client.get(f"{ENDPOINT}/stats", headers=auth(user_token)).json()

    assert body["total_sessions"] == 0
    assert body["total_answers"] == 0
    assert body["accuracy"] == 0.0
    assert body["per_jlpt"] == []
    assert body["hardest_words"] == []
    assert body["recent_sessions"] == []


def test_statistik_agregat(client, user_token, many_words):
    n5 = next(word for word in many_words if word.jlpt_level == "N5")
    n4 = next(word for word in many_words if word.jlpt_level == "N4")

    # Sesi 1: 1 benar, 1 salah (kata yang sama salah lagi di sesi 2)
    submit(client, user_token, [(n5.id, True), (n4.id, False)], jlpt_level="N4")
    submit(client, user_token, [(n4.id, False)])

    body = client.get(f"{ENDPOINT}/stats", headers=auth(user_token)).json()

    assert body["total_sessions"] == 2
    assert body["total_answers"] == 3
    assert body["correct_answers"] == 1
    assert body["accuracy"] == 33.3
    assert body["best_accuracy"] == 50.0
    assert body["unique_words_practiced"] == 2

    per_level = {item["level"]: item for item in body["per_jlpt"]}
    assert per_level["N5"]["answered"] == 1 and per_level["N5"]["correct"] == 1
    assert per_level["N4"]["answered"] == 2 and per_level["N4"]["correct"] == 0

    tersulit = body["hardest_words"]
    assert tersulit[0]["word_id"] == n4.id
    assert tersulit[0]["wrong"] == 2
    assert len(body["recent_sessions"]) == 2


def test_riwayat_sesi(client, user_token, many_words):
    ids = [word.id for word in many_words[:3]]
    submit(client, user_token, [(ids[0], True)])
    submit(client, user_token, [(ids[1], False), (ids[2], True)])

    sessions = client.get(f"{ENDPOINT}/sessions", headers=auth(user_token)).json()

    assert len(sessions) == 2
    assert sessions[0]["total_questions"] == 2  # terbaru lebih dulu


def test_reset_statistik(client, user_token, sample_word):
    submit(client, user_token, [(sample_word.id, True)])
    assert client.get(f"{ENDPOINT}/stats", headers=auth(user_token)).json()["total_sessions"] == 1

    response = client.delete(f"{ENDPOINT}/sessions", headers=auth(user_token))

    assert response.status_code == 200
    assert response.json()["deleted"] == 1
    assert client.get(f"{ENDPOINT}/stats", headers=auth(user_token)).json()["total_sessions"] == 0


def test_statistik_terpisah_antar_user(client, sample_word):
    from tests.conftest import login, register

    register(client, "budi")
    register(client, "sari")
    token_budi = login(client, "budi")
    token_sari = login(client, "sari")

    submit(client, token_budi, [(sample_word.id, True)])

    assert client.get(f"{ENDPOINT}/stats", headers=auth(token_sari)).json()["total_sessions"] == 0
