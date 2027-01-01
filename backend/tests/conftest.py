"""Konfigurasi bersama untuk seluruh test.

Semua test memakai database SQLite sementara (bukan MySQL produksi), sehingga
aman dijalankan tanpa menyentuh data asli. DATABASE_URL di-set *sebelum* modul
aplikasi diimpor, karena `app.database` membuat engine saat import.
"""

import os
import tempfile
from pathlib import Path

TEST_DB = Path(tempfile.gettempdir()) / "kamus_test.db"
if TEST_DB.exists():
    TEST_DB.unlink(missing_ok=True)

os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DB.as_posix()}"
os.environ["SECRET_KEY"] = "test-secret-key"
os.environ["ALGORITHM"] = "HS256"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.database import Base, SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.models import Example, User, Word  # noqa: E402

PASSWORD = "rahasia123"


@pytest.fixture(autouse=True)
def reset_database():
    """Setiap test mulai dari database kosong & hitungan percobaan login direset."""
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    from app.routers.words import invalidate_words_cache
    from app.routers.users import reset_login_limiter

    invalidate_words_cache()
    reset_login_limiter()
    yield


@pytest.fixture
def client():
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture
def db():
    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()


def auth(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def register(client, username: str, password: str = PASSWORD):
    return client.post(
        "/api/users/register",
        json={
            "username": username,
            "email": f"{username}@example.com",
            "password": password,
        },
    )


def login(client, username: str, password: str = PASSWORD) -> str:
    response = client.post(
        "/api/users/login", data={"username": username, "password": password}
    )
    assert response.status_code == 200, response.text
    return response.json()["access_token"]


@pytest.fixture
def user_token(client) -> str:
    register(client, "budi")
    return login(client, "budi")


@pytest.fixture
def admin_token(client, db) -> str:
    register(client, "admin")
    admin = db.query(User).filter(User.username == "admin").first()
    admin.role = "admin"
    db.commit()
    return login(client, "admin")


@pytest.fixture
def sample_word(db) -> Word:
    """Satu kosakata lengkap dengan satu contoh kalimat."""
    word = Word(
        kanji="会話",
        kana="かいわ",
        romaji="kaiwa",
        meaning_id="percakapan",
        part_of_speech="Kata Benda",
        jlpt_level="N5",
    )
    db.add(word)
    db.flush()
    db.add(
        Example(
            word_id=word.id,
            sentence_jp="会話の練習をします。",
            sentence_romaji="Kaiwa no renshuu o shimasu.",
            sentence_id="Saya berlatih percakapan.",
        )
    )
    db.commit()
    db.refresh(word)
    return word


@pytest.fixture
def many_words(db) -> list[Word]:
    """Lima kata berbeda level, untuk menguji filter & pagination."""
    data = [
        ("先生", "せんせい", "sensei", "guru", "N5"),
        ("学生", "がくせい", "gakusei", "siswa", "N5"),
        ("会社", "かいしゃ", "kaisha", "perusahaan", "N4"),
        ("電車", "でんしゃ", "densha", "kereta listrik", "N4"),
        ("会議", "かいぎ", "kaigi", "rapat", "N3"),
    ]
    words = []
    for kanji, kana, romaji, meaning, level in data:
        word = Word(
            kanji=kanji,
            kana=kana,
            romaji=romaji,
            meaning_id=meaning,
            part_of_speech="Kata Benda",
            jlpt_level=level,
        )
        db.add(word)
        words.append(word)
    db.commit()
    for word in words:
        db.refresh(word)
    return words
