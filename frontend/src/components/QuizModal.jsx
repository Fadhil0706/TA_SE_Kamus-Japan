import { useCallback, useEffect, useMemo, useState } from "react";

function shuffleArray(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Kuis kartu dua sisi dengan penilaian sendiri (Benar/Salah).
 * Hasil akhir dikirim ke backend lewat prop onSubmitSession.
 */
import Modal from "./Modal";

export default function QuizModal({ words, jlptLevel = null, onClose, onSubmitSession }) {
  const deck = useMemo(() => words || [], [words]);
  const total = deck.length;

  const [order, setOrder] = useState(() => deck.map((_, i) => i));
  const [position, setPosition] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [isRandom, setIsRandom] = useState(false);
  const [answers, setAnswers] = useState([]);
  const [finished, setFinished] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [mulai, setMulai] = useState(false);

  const current = total ? deck[order[position]] ?? deck[0] : null;
  const correctCount = answers.filter((a) => a.is_correct).length;

  const save = useCallback(
    async (finalAnswers) => {
      if (!onSubmitSession || finalAnswers.length === 0) return;
      setSaving(true);
      setSaveError("");
      try {
        await onSubmitSession({ answers: finalAnswers, jlptLevel });
      } catch (err) {
        setSaveError(err.message);
      } finally {
        setSaving(false);
      }
    },
    [onSubmitSession, jlptLevel]
  );

  const answer = useCallback(
    (isCorrect) => {
      if (!current || finished) return;
      const next = [...answers, { word_id: current.id, is_correct: isCorrect }];
      setAnswers(next);
      setFlipped(false);

      if (next.length >= total) {
        setFinished(true);
        save(next);
      } else {
        setPosition((prev) => (prev + 1) % total);
      }
    },
    [answers, current, finished, save, total]
  );

  const toggleFlip = useCallback(() => setFlipped((prev) => !prev), []);

  const restart = () => {
    setAnswers([]);
    setPosition(0);
    setFlipped(false);
    setFinished(false);
    setSaveError("");
    setOrder(isRandom ? shuffleArray(deck.map((_, i) => i)) : deck.map((_, i) => i));
  };

  const toggleRandom = () => {
    setIsRandom((prev) => {
      const next = !prev;
      setOrder(next ? shuffleArray(deck.map((_, i) => i)) : deck.map((_, i) => i));
      return next;
    });
    setPosition(0);
    setFlipped(false);
  };

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        onClose();
      } else if (!mulai) {
        if (event.key === " " || event.key === "Enter") {
          event.preventDefault();
          setMulai(true);
        }
      } else if (event.key === " " || event.key === "Enter") {
        event.preventDefault();
        toggleFlip();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        answer(true);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        answer(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [answer, onClose, toggleFlip, mulai]);

  if (!total || !current) return null;

  const speak = (event, text) => {
    event.stopPropagation();
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "ja-JP";
    utterance.rate = 0.9;
    window.speechSynthesis.speak(utterance);
  };

  const accuracy = answers.length ? Math.round((correctCount / answers.length) * 100) : 0;
  const wrongWords = answers
    .filter((item) => !item.is_correct)
    .map((item) => deck.find((word) => word.id === item.word_id))
    .filter(Boolean);

  return (
    <Modal onClose={onClose} title="🎯 Kuis Hafalan">
      {finished ? (
          <>
            <div className="quiz-result">
              <div className="quiz-result__score">
                {correctCount}
                <span>/{total}</span>
              </div>
              <div className="quiz-result__label">Akurasi {accuracy}%</div>
              <div className="quiz-result__bar">
                <div style={{ width: `${accuracy}%` }} />
              </div>
              {saving && <p className="quiz-result__note">Menyimpan hasil ke statistik...</p>}
              {saveError && <p className="quiz-result__note is-error">Gagal menyimpan: {saveError}</p>}
              {!saving && !saveError && (
                <p className="quiz-result__note">Hasil tersimpan di halaman Statistik.</p>
              )}
            </div>

            {wrongWords.length > 0 && (
              <div className="quiz-wrong">
                <div className="quiz-wrong__title">Perlu diulang ({wrongWords.length})</div>
                {wrongWords.map((word) => (
                  <div className="quiz-wrong__row" key={word.id}>
                    <span className="jp-font">
                      {word.kanji || word.kana} <em>({word.kana})</em>
                    </span>
                    <span>{word.meaning_id}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="modal__controls">
              <button type="button" onClick={restart} className="btn btn--primary">
                ↺ Ulangi
              </button>
              <button type="button" onClick={onClose} className="btn">
                Selesai
              </button>
            </div>
          </>
        ) : !mulai ? (
          <div className="quiz-intro">
            <p className="quiz-intro__lead">
              <b>Muqaddimah — pengantar kuis.</b> Kuis ini melatih kamu mengingat arti kosakata dengan
              kartu dua sisi, memakai kata-kata yang sudah kamu simpan (☆ Simpan Kata). Tidak ada nilai
              yang menghukum: setiap kartu yang kamu tandai <b>Salah</b> akan masuk daftar{" "}
              <i>Perlu diulang</i> di akhir sesi, dan hasil akhirnya tersimpan ke halaman Statistik.
            </p>

            <div className="quiz-intro__info">
              <span className="chip">{total} kartu</span>
              <span className="chip">Level: {jlptLevel || "Semua level"}</span>
            </div>

            <h3 className="quiz-intro__title">Cara bermain</h3>
            <ol className="quiz-intro__steps">
              <li>
                Kartu depan menampilkan <b>kanji/kana</b> kata beserta level JLPT-nya. Tekan{" "}
                <b>🔊 Dengar Pelafalan</b> bila ingin mendengar bunyinya.
              </li>
              <li>
                Klik kartu (atau tekan <kbd>Spasi</kbd> / <kbd>Enter</kbd>) untuk <b>membalik kartu</b>:
                tampil kana, romaji, dan arti Indonesianya.
              </li>
              <li>
                Nilai dirimu dengan jujur: tekan <b>Benar →</b> kalau kamu ingat, atau <b>← Salah</b>{" "}
                kalau belum. Kedua tombol baru aktif setelah kartu dibalik.
              </li>
              <li>
                Lanjut sampai semua {total} kartu habis. Di akhir tampil skor, akurasi, dan daftar kata
                yang <i>Perlu diulang</i>; pilih <b>↺ Ulangi</b> atau <b>Selesai</b>.
              </li>
            </ol>

            <p className="quiz-intro__keys">
              Pintasan papan tombol: <kbd>Spasi</kbd> balik kartu · <kbd>←</kbd> salah · <kbd>→</kbd>{" "}
              benar · <kbd>Esc</kbd> tutup. Tombol <b>🔀 Acak</b> mengacak urutan kartu.
            </p>

            <div className="modal__controls">
              <button type="button" className="btn btn--primary" onClick={() => setMulai(true)}>
                Saya paham, mulai kuis →
              </button>
              <button type="button" className="btn" onClick={onClose}>
                Nanti saja
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="fc-toolbar">
              <span className="fc-progress">
                Kartu <strong>{position + 1}</strong> / {total} · skor{" "}
                <strong>
                  {correctCount}/{answers.length}
                </strong>
              </span>
              <div className="fc-actions">
                <button
                  type="button"
                  onClick={toggleRandom}
                  className={`btn btn--sm${isRandom ? " btn--primary" : ""}`}
                  title="Acak urutan kartu"
                >
                  🔀 {isRandom ? "Acak Aktif" : "Acak"}
                </button>
              </div>
            </div>

            <div className="quiz-progress">
              <div style={{ width: `${(answers.length / total) * 100}%` }} />
            </div>

            <div className="fc-scene" onClick={toggleFlip}>
              <div className={`fc-card${flipped ? " is-flipped" : ""}`}>
                <div className="fc-face fc-face--front">
                  <span className="fc__badge">{current.jlpt_level}</span>
                  <div className="fc__word jp-font">{current.kanji || current.kana}</div>
                  <button
                    type="button"
                    onClick={(event) => speak(event, current.kana)}
                    className="btn btn--sm btn--soft"
                  >
                    🔊 Dengar Pelafalan
                  </button>
                  <div className="fc__hint">Klik kartu untuk melihat jawabannya</div>
                </div>
                <div className="fc-face fc-face--back">
                  <div className="fc__kana jp-font">{current.kana}</div>
                  <div className="fc__romaji">/{current.romaji}/</div>
                  <div className="fc__divider" />
                  <div className="fc__meaning">{current.meaning_id}</div>
                  <div className="fc__hint">Sudah ingat? Tekan Benar →</div>
                </div>
              </div>
            </div>

            <div className="modal__controls">
              <button
                type="button"
                onClick={() => answer(false)}
                disabled={!flipped}
                className="btn btn--danger"
                title="Belum ingat (tekan ←)"
              >
                ← Salah
              </button>
              <button type="button" onClick={toggleFlip} className="btn">
                Balik Kartu
              </button>
              <button
                type="button"
                onClick={() => answer(true)}
                disabled={!flipped}
                className="btn btn--primary"
                title="Sudah ingat (tekan →)"
              >
                Benar →
              </button>
            </div>

            <p className="fc-keys">
              Tip: Spasi balik kartu · ← salah · → benar · Esc tutup
            </p>
          </>
        )}
    </Modal>
  );
}
