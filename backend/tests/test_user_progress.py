"""Tes progres belajar pengguna di panel admin (daftar + detail)."""

from datetime import datetime

from tests.conftest import auth, register


def siapkan_data(client, db):
    """Budi punya 3 bookmark, 2 kata dikuasai, 1 sesi kuis kamus, 1 folder + 1 latihan koleksi."""
    from app.models import (
        Bookmark,
        Folder,
        PersonalQuizSession,
        QuizAnswer,
        QuizSession,
        User,
        Word,
    )

    register(client, "budi")
    register(client, "siti")

    budi = db.query(User).filter(User.username == "budi").first()
    siti = db.query(User).filter(User.username == "siti").first()

    w1 = Word(kanji="一", kana="いち", romaji="ichi", meaning_id="satu",
              part_of_speech="Kata Benda", jlpt_level="N5")
    w2 = Word(kanji="二", kana="に", romaji="ni", meaning_id="dua",
              part_of_speech="Kata Benda", jlpt_level="N5")
    w3 = Word(kanji="先", kana="せん", romaji="sen", meaning_id="sebelumnya",
              part_of_speech="Kata Benda", jlpt_level="N4")
    db.add_all([w1, w2, w3])
    db.flush()

    db.add_all([
        Bookmark(user_id=budi.id, word_id=w1.id, created_at=datetime(2026, 12, 20, 9, 0, 0)),
        Bookmark(user_id=budi.id, word_id=w2.id, created_at=datetime(2026, 12, 20, 9, 1, 0)),
        Bookmark(user_id=budi.id, word_id=w3.id, created_at=datetime(2026, 12, 20, 9, 2, 0)),
    ])
    sesi = QuizSession(user_id=budi.id, jlpt_level="N5", total_questions=3,
                       correct_answers=2, created_at=datetime(2026, 12, 21, 10, 0, 0))
    db.add(sesi)
    db.flush()
    db.add_all([
        QuizAnswer(session_id=sesi.id, word_id=w1.id, is_correct=True),
        QuizAnswer(session_id=sesi.id, word_id=w2.id, is_correct=False),
        QuizAnswer(session_id=sesi.id, word_id=w3.id, is_correct=True),
    ])

    folder = Folder(user_id=budi.id, name="N5 saya")
    db.add(folder)
    db.flush()
    db.add(PersonalQuizSession(user_id=budi.id, folder_id=folder.id, folder_name="N5 saya",
                               total_questions=4, correct_answers=3,
                               created_at=datetime(2026, 12, 22, 11, 0, 0)))
    # Siti hanya menyimpan 1 kata (aktivitas lebih baru dari budi)
    db.add(Bookmark(user_id=siti.id, word_id=w1.id, created_at=datetime(2026, 12, 30, 8, 0, 0)))
    db.commit()
    return {"budi": budi, "siti": siti, "w1": w1, "w2": w2, "w3": w3}


def test_daftar_pengguna_memuat_progres_dan_ringkasan(client, db, admin_token):
    siapkan_data(client, db)

    data = client.get("/api/users/admin/users", headers=auth(admin_token)).json()
    peta = {u["username"]: u for u in data["items"]}

    budi = peta["budi"]
    assert budi["bookmarks"] == 3
    assert budi["mastered"] == 2
    assert budi["progress"] == 66.7
    assert budi["folders"] == 1
    assert budi["quiz_sessions"] == 1
    assert budi["personal_sessions"] == 1
    assert budi["accuracy"] == 66.7
    assert budi["last_active"].startswith("2026-12-22")

    siti = peta["siti"]
    assert siti["bookmarks"] == 1
    assert siti["mastered"] == 0
    assert siti["progress"] == 0.0
    assert siti["last_active"].startswith("2026-12-30")

    ringkasan = data["ringkasan"]
    assert ringkasan["total_users"] == 3  # admin, budi, siti
    assert "aktif_7_hari" in ringkasan
    assert ringkasan["rata_akurasi"] == 66.7


def test_filter_status_dan_urut_paling_aktif(client, db, admin_token):
    siapkan_data(client, db)

    pernah = client.get(
        "/api/users/admin/users?status=pernah", headers=auth(admin_token)
    ).json()
    nama_pernah = {u["username"] for u in pernah["items"]}
    assert {"budi", "siti"} <= nama_pernah
    assert "admin" not in nama_pernah

    belum = client.get(
        "/api/users/admin/users?status=belum", headers=auth(admin_token)
    ).json()
    nama_belum = {u["username"] for u in belum["items"]}
    assert "admin" in nama_belum
    assert "budi" not in nama_belum and "siti" not in nama_belum

    aktif = client.get(
        "/api/users/admin/users?sort=aktif", headers=auth(admin_token)
    ).json()
    urutan = [u["username"] for u in aktif["items"]]
    assert urutan.index("siti") < urutan.index("budi")
    assert urutan[-1] == "admin"  # belum pernah aktif → paling bawah


def test_detail_progres_pengguna(client, db, admin_token):
    data = siapkan_data(client, db)

    respons = client.get(
        f"/api/users/admin/users/{data['budi'].id}/progress", headers=auth(admin_token)
    )

    assert respons.status_code == 200
    rinci = respons.json()
    assert rinci["user"]["username"] == "budi"
    assert rinci["ringkasan"]["bookmarks"] == 3
    assert rinci["ringkasan"]["mastered"] == 2
    assert rinci["ringkasan"]["progress"] == 66.7
    assert rinci["ringkasan"]["accuracy"] == 66.7
    assert rinci["ringkasan"]["personal_accuracy"] == 75.0

    level = {baris["level"]: baris for baris in rinci["per_level"]}
    assert level["N5"]["disimpan"] == 2
    assert level["N5"]["dikuasai"] == 1
    assert level["N4"]["disimpan"] == 1
    assert level["N4"]["dikuasai"] == 1

    assert rinci["sering_salah"][0]["kana"] == "に"
    assert rinci["sering_salah"][0]["salah"] == 1

    riwayat = rinci["riwayat"]
    assert len(riwayat) == 2
    assert riwayat[0]["jenis"] == "koleksi"
    assert riwayat[0]["label"] == "N5 saya"
    assert riwayat[0]["akurasi"] == 75.0
    assert riwayat[1]["jenis"] == "kamus"
    assert riwayat[1]["akurasi"] == 66.7


def test_detail_progres_butuh_admin_dan_404(client, db, admin_token, user_token):
    data = siapkan_data(client, db)
    url = f"/api/users/admin/users/{data['budi'].id}/progress"

    assert client.get(url).status_code == 401
    assert client.get(url, headers=auth(user_token)).status_code == 403
    assert client.get(
        "/api/users/admin/users/999999/progress", headers=auth(admin_token)
    ).status_code == 404
