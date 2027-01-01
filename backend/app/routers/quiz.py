"""Endpoint kuis: menyimpan hasil latihan dan menghitung statistik hafalan."""

import random
from datetime import datetime
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import Integer, case, cast, func
from sqlalchemy.orm import Session

from ..auth import get_current_user
from ..database import get_db
from ..models import QuizAnswer, QuizSession, User, Word

router = APIRouter()

VALID_JLPT = {"N5", "N4", "N3", "N2", "N1", "Umum"}


# --- Schemas ---
class PraKuisSoal(BaseModel):
    id: int
    kanji: Optional[str] = None
    kana: str
    romaji: str
    jlpt_level: str
    pilihan: List[str]
    jawaban: int


class PraKuisResponse(BaseModel):
    total: int
    items: List[PraKuisSoal]


class QuizAnswerIn(BaseModel):
    word_id: int
    is_correct: bool


class QuizSubmitRequest(BaseModel):
    jlpt_level: Optional[str] = None
    answers: List[QuizAnswerIn] = Field(default_factory=list, min_length=1, max_length=300)


class QuizSessionSummary(BaseModel):
    id: int
    jlpt_level: Optional[str] = None
    total_questions: int
    correct_answers: int
    accuracy: float
    created_at: Optional[datetime] = None


class JlptProgress(BaseModel):
    level: str
    answered: int
    correct: int
    accuracy: float


class HardestWord(BaseModel):
    word_id: int
    kanji: Optional[str]
    kana: str
    romaji: str
    meaning_id: str
    jlpt_level: str
    wrong: int
    total: int
    accuracy: float


class QuizStatsResponse(BaseModel):
    total_sessions: int
    total_answers: int
    correct_answers: int
    accuracy: float
    best_accuracy: float
    unique_words_practiced: int
    per_jlpt: List[JlptProgress]
    hardest_words: List[HardestWord]
    recent_sessions: List[QuizSessionSummary]


def _accuracy(correct: int, total: int) -> float:
    return round(correct / total * 100, 1) if total else 0.0


def _summary(session: QuizSession) -> dict:
    return {
        "id": session.id,
        "jlpt_level": session.jlpt_level,
        "total_questions": session.total_questions,
        "correct_answers": session.correct_answers,
        "accuracy": _accuracy(session.correct_answers, session.total_questions),
        "created_at": session.created_at,
    }


# --- Endpoints ---
@router.get("/pra-login", response_model=PraKuisResponse)
def pra_kuis(db: Session = Depends(get_db)):
    """Kuis pra-login: 5 soal pilihan ganda ringan untuk pengunjung yang belum mendaftar.

    Publik (tanpa token), tidak menyimpan sesi/skor. Soal diambil acak dari kosakata
    level N5 (fallback semua level bila kurang), tiap soal 4 opsi arti Indonesia.
    """
    kandidat = (
        db.query(Word)
        .filter(Word.meaning_id.isnot(None), Word.meaning_id != "")
        .all()
    )
    if not kandidat:
        return {"total": 0, "items": []}

    pilihan_kata = [w for w in kandidat if w.jlpt_level == "N5"]
    if len(pilihan_kata) < 5:
        pilihan_kata = kandidat

    makna_unik = list({w.meaning_id for w in kandidat})
    items = []
    for kata in random.sample(pilihan_kata, k=min(5, len(pilihan_kata))):
        pengecoh = [m for m in makna_unik if m != kata.meaning_id]
        random.shuffle(pengecoh)
        opsi = [kata.meaning_id] + pengecoh[:3]
        random.shuffle(opsi)
        items.append(
            {
                "id": kata.id,
                "kanji": kata.kanji,
                "kana": kata.kana,
                "romaji": kata.romaji,
                "jlpt_level": kata.jlpt_level,
                "pilihan": opsi,
                "jawaban": opsi.index(kata.meaning_id),
            }
        )
    return {"total": len(items), "items": items}


@router.post(
    "/sessions", response_model=QuizSessionSummary, status_code=status.HTTP_201_CREATED
)
def submit_session(
    payload: QuizSubmitRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Menyimpan satu sesi latihan beserta jawaban per kata."""
    word_ids = {answer.word_id for answer in payload.answers}
    found = {row[0] for row in db.query(Word.id).filter(Word.id.in_(word_ids)).all()}
    missing = sorted(word_ids - found)
    if missing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Kosakata tidak ditemukan: {missing}",
        )

    jlpt_level = payload.jlpt_level if payload.jlpt_level in VALID_JLPT else None

    session = QuizSession(
        user_id=current_user.id,
        jlpt_level=jlpt_level,
        total_questions=len(payload.answers),
        correct_answers=sum(1 for answer in payload.answers if answer.is_correct),
    )
    db.add(session)
    db.flush()

    for answer in payload.answers:
        db.add(
            QuizAnswer(
                session_id=session.id,
                word_id=answer.word_id,
                is_correct=answer.is_correct,
            )
        )

    db.commit()
    db.refresh(session)
    return _summary(session)


@router.get("/stats", response_model=QuizStatsResponse)
def quiz_stats(
    current_user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    """Ringkasan seluruh latihan: total, akurasi, progres per level, kata tersulit."""
    sessions_query = db.query(QuizSession).filter(QuizSession.user_id == current_user.id)
    total_sessions = sessions_query.count()

    answers_query = (
        db.query(QuizAnswer)
        .join(QuizSession, QuizAnswer.session_id == QuizSession.id)
        .filter(QuizSession.user_id == current_user.id)
    )
    total_answers = answers_query.count()
    correct_answers = answers_query.filter(QuizAnswer.is_correct.is_(True)).count()

    best = (
        db.query(func.max(QuizSession.correct_answers * 1.0 / QuizSession.total_questions))
        .filter(QuizSession.user_id == current_user.id, QuizSession.total_questions > 0)
        .scalar()
    )

    unique_words = (
        db.query(func.count(func.distinct(QuizAnswer.word_id)))
        .join(QuizSession, QuizAnswer.session_id == QuizSession.id)
        .filter(QuizSession.user_id == current_user.id)
        .scalar()
        or 0
    )

    # Progres per level JLPT
    rows = (
        db.query(
            Word.jlpt_level,
            func.count(QuizAnswer.id),
            func.sum(cast(QuizAnswer.is_correct, Integer)),
        )
        .join(Word, QuizAnswer.word_id == Word.id)
        .join(QuizSession, QuizAnswer.session_id == QuizSession.id)
        .filter(QuizSession.user_id == current_user.id)
        .group_by(Word.jlpt_level)
        .all()
    )

    per_jlpt = [
        {
            "level": level,
            "answered": int(answered or 0),
            "correct": int(correct or 0),
            "accuracy": _accuracy(int(correct or 0), int(answered or 0)),
        }
        for level, answered, correct in rows
    ]
    per_jlpt.sort(key=lambda item: ["N5", "N4", "N3", "N2", "N1", "Umum"].index(item["level"])
                  if item["level"] in ["N5", "N4", "N3", "N2", "N1", "Umum"] else 99)

    # Kata yang paling sering salah
    hardest_rows = (
        db.query(
            Word.id,
            Word.kanji,
            Word.kana,
            Word.romaji,
            Word.meaning_id,
            Word.jlpt_level,
            func.sum(
                case((QuizAnswer.is_correct.is_(False), 1), else_=0)
            ).label("wrong"),
            func.count(QuizAnswer.id).label("total"),
        )
        .join(QuizAnswer, QuizAnswer.word_id == Word.id)
        .join(QuizSession, QuizAnswer.session_id == QuizSession.id)
        .filter(QuizSession.user_id == current_user.id)
        .group_by(Word.id, Word.kanji, Word.kana, Word.romaji, Word.meaning_id, Word.jlpt_level)
        .having(func.sum(case((QuizAnswer.is_correct.is_(False), 1), else_=0)) > 0)
        .order_by(
            func.sum(case((QuizAnswer.is_correct.is_(False), 1), else_=0)).desc(),
            func.count(QuizAnswer.id).desc(),
        )
        .limit(5)
        .all()
    )

    hardest_words = [
        {
            "word_id": row[0],
            "kanji": row[1],
            "kana": row[2],
            "romaji": row[3],
            "meaning_id": row[4],
            "jlpt_level": row[5],
            "wrong": int(row[6] or 0),
            "total": int(row[7] or 0),
            "accuracy": _accuracy(int(row[7] or 0) - int(row[6] or 0), int(row[7] or 0)),
        }
        for row in hardest_rows
    ]

    recent = (
        sessions_query.order_by(QuizSession.created_at.desc(), QuizSession.id.desc())
        .limit(8)
        .all()
    )

    return {
        "total_sessions": total_sessions,
        "total_answers": total_answers,
        "correct_answers": correct_answers,
        "accuracy": _accuracy(correct_answers, total_answers),
        "best_accuracy": round((best or 0) * 100, 1),
        "unique_words_practiced": int(unique_words),
        "per_jlpt": per_jlpt,
        "hardest_words": hardest_words,
        "recent_sessions": [_summary(session) for session in recent],
    }


@router.get("/sessions", response_model=List[QuizSessionSummary])
def list_sessions(
    limit: int = 20,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Riwayat sesi latihan, terbaru lebih dulu."""
    limit = max(1, min(limit, 100))
    sessions = (
        db.query(QuizSession)
        .filter(QuizSession.user_id == current_user.id)
        .order_by(QuizSession.created_at.desc(), QuizSession.id.desc())
        .limit(limit)
        .all()
    )
    return [_summary(session) for session in sessions]


@router.delete("/sessions", status_code=status.HTTP_200_OK)
def reset_sessions(
    current_user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    """Menghapus seluruh riwayat latihan milik user (reset statistik)."""
    deleted = (
        db.query(QuizSession)
        .filter(QuizSession.user_id == current_user.id)
        .delete(synchronize_session=False)
    )
    db.commit()
    return {"deleted": deleted}