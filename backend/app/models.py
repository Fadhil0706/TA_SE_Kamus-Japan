from sqlalchemy import (
    Boolean,
    Column,
    Enum,
    ForeignKey,
    Integer,
    String,
    Text,
    TIMESTAMP,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from .database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(50), unique=True, nullable=False)
    email = Column(String(100), unique=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    role = Column(Enum("admin", "user", name="user_roles"), nullable=False, default="user")
    # Profil (diisi pengguna sendiri lewat halaman Profil)
    full_name = Column(String(100), nullable=True)
    bio = Column(String(255), nullable=True)
    avatar = Column(Text, nullable=True)  # data URL gambar kecil (<= ±300 KB)
    created_at = Column(TIMESTAMP, server_default=func.now())

    bookmarks = relationship("Bookmark", back_populates="user", cascade="all, delete-orphan")
    folders = relationship("Folder", back_populates="user", cascade="all, delete-orphan")
    user_words = relationship("UserWord", back_populates="user", cascade="all, delete-orphan")


class Word(Base):
    __tablename__ = "words"
    __table_args__ = (UniqueConstraint("kanji", "kana", name="unique_word"),)

    id = Column(Integer, primary_key=True, index=True)
    kanji = Column(String(100), nullable=True)
    kana = Column(String(100), nullable=False, index=True)
    romaji = Column(String(100), nullable=False, index=True)
    meaning_id = Column(Text, nullable=False)
    part_of_speech = Column(String(50), nullable=True)
    jlpt_level = Column(
        Enum("N5", "N4", "N3", "N2", "N1", "Umum", name="jlpt_levels"),
        default="Umum",
    )
    created_at = Column(TIMESTAMP, server_default=func.now())
    updated_at = Column(TIMESTAMP, server_default=func.now(), onupdate=func.now())

    examples = relationship("Example", back_populates="word", cascade="all, delete-orphan")
    bookmarks = relationship("Bookmark", back_populates="word", cascade="all, delete-orphan")


class Example(Base):
    __tablename__ = "examples"

    id = Column(Integer, primary_key=True, index=True)
    word_id = Column(Integer, ForeignKey("words.id", ondelete="CASCADE"), nullable=False)
    sentence_jp = Column(Text, nullable=False)
    sentence_romaji = Column(Text, nullable=True)
    sentence_id = Column(Text, nullable=False)
    # Furigana: JSON token [["漢字","かんじ"],["kana"]] untuk kalimat berkanji (diisi skrip/auto-seed)
    sentence_ruby = Column(Text, nullable=True)

    word = relationship("Word", back_populates="examples")


class Bookmark(Base):
    __tablename__ = "bookmarks"
    __table_args__ = (UniqueConstraint("user_id", "word_id", name="unique_bookmark"),)

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    word_id = Column(Integer, ForeignKey("words.id", ondelete="CASCADE"), nullable=False)
    created_at = Column(TIMESTAMP, server_default=func.now())

    user = relationship("User", back_populates="bookmarks")
    word = relationship("Word", back_populates="bookmarks")


class QuizSession(Base):
    """Satu sesi latihan flashcard/kuis milik seorang user."""

    __tablename__ = "quiz_sessions"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    jlpt_level = Column(String(10), nullable=True)
    total_questions = Column(Integer, nullable=False, default=0)
    correct_answers = Column(Integer, nullable=False, default=0)
    created_at = Column(TIMESTAMP, server_default=func.now())

    answers = relationship(
        "QuizAnswer", back_populates="session", cascade="all, delete-orphan"
    )


class QuizAnswer(Base):
    """Jawaban per kata dalam satu sesi (dipakai untuk statistik 'sering salah')."""

    __tablename__ = "quiz_answers"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(
        Integer,
        ForeignKey("quiz_sessions.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    word_id = Column(
        Integer, ForeignKey("words.id", ondelete="CASCADE"), nullable=False, index=True
    )
    is_correct = Column(Boolean, nullable=False)

    session = relationship("QuizSession", back_populates="answers")


class WordStroke(Base):
    """Jumlah goresan kanji per kosakata (dihitung dari data KanjiVG)."""

    __tablename__ = "word_strokes"

    word_id = Column(
        Integer, ForeignKey("words.id", ondelete="CASCADE"), primary_key=True
    )
    strokes = Column(Integer, nullable=False)


class KanjiInfo(Base):
    """Info per karakter kanji untuk halaman Daftar Kanji (arti, bacaan, level)."""

    __tablename__ = "kanji_info"

    kanji = Column(String(1), primary_key=True)
    arti_id = Column(String(255), nullable=True)   # arti Indonesia (dari kata ber-kanji tunggal)
    arti_en = Column(String(500), nullable=True)   # fallback arti Inggris (KANJIDIC2)
    onyomi = Column(String(255), nullable=True)    # dipisah ", "
    kunyomi = Column(String(255), nullable=True)   # dipisah ", " (okurigana pakai "-")
    jlpt_level = Column(String(10), nullable=True)
    stroke_count = Column(Integer, nullable=True)
    updated_at = Column(TIMESTAMP, server_default=func.now(), onupdate=func.now())


class PasswordReset(Base):
    """Token sekali pakai untuk mengganti password lewat tautan email."""

    __tablename__ = "password_resets"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    token_hash = Column(String(64), unique=True, nullable=False, index=True)
    expires_at = Column(TIMESTAMP, nullable=False)
    used_at = Column(TIMESTAMP, nullable=True)
    created_at = Column(TIMESTAMP, server_default=func.now())

class Folder(Base):
    """Folder pribadi milik satu pengguna. Boleh bersarang (parent_id) tanpa batas."""

    __tablename__ = "folders"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    parent_id = Column(Integer, ForeignKey("folders.id", ondelete="CASCADE"), nullable=True, index=True)
    name = Column(String(60), nullable=False)
    created_at = Column(TIMESTAMP, server_default=func.now())
    updated_at = Column(TIMESTAMP, server_default=func.now(), onupdate=func.now())

    user = relationship("User", back_populates="folders")
    words = relationship("UserWord", back_populates="folder", cascade="all, delete-orphan")


class UserWord(Base):
    """Kosakata milik pengguna (hasil impor CSV pribadi). Tidak mengubah kamus utama."""

    __tablename__ = "user_words"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    folder_id = Column(Integer, ForeignKey("folders.id", ondelete="SET NULL"), nullable=True, index=True)
    kanji = Column(String(100), nullable=True)
    kana = Column(String(100), nullable=False)
    romaji = Column(String(100), nullable=False)
    meaning_id = Column(Text, nullable=False)
    part_of_speech = Column(String(50), nullable=True)
    jlpt_level = Column(String(10), nullable=False, default="Umum")
    example_jp = Column(Text, nullable=True)
    example_romaji = Column(Text, nullable=True)
    example_id = Column(Text, nullable=True)
    created_at = Column(TIMESTAMP, server_default=func.now())

    user = relationship("User", back_populates="user_words")
    folder = relationship("Folder", back_populates="words")


class PersonalQuizSession(Base):
    """Catatan latihan (kuis) yang dijalankan dari folder pribadi pengguna."""

    __tablename__ = "personal_quiz_sessions"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    folder_id = Column(Integer, ForeignKey("folders.id", ondelete="SET NULL"), nullable=True)
    folder_name = Column(String(60), nullable=True)
    total_questions = Column(Integer, nullable=False, default=0)
    correct_answers = Column(Integer, nullable=False, default=0)
    created_at = Column(TIMESTAMP, server_default=func.now())
