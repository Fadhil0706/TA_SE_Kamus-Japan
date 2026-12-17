import { useState } from "react";

export default function FlashcardModal({ words, onClose }) {
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  if (!words || words.length === 0) return null;

  const current = words[index];

  const speak = (e, text) => {
    e.stopPropagation();
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "ja-JP";
    u.rate = 0.9;
    window.speechSynthesis.speak(u);
  };

  const nextCard = () => {
    setFlipped(false);
    setIndex((prev) => (prev + 1) % words.length);
  };

  const prevCard = () => {
    setFlipped(false);
    setIndex((prev) => (prev - 1 + words.length) % words.length);
  };

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal__head">
          <span className="modal__title">🎴 Mode Latihan Flashcard</span>
          <button type="button" onClick={onClose} className="icon-btn">
            ✕
          </button>
        </div>

        <div className="modal__sub">
          Kartu {index + 1} dari {words.length} — klik kartu untuk membalik
        </div>

        <div
          onClick={() => setFlipped(!flipped)}
          className={`flashcard${flipped ? " is-flipped" : ""}`}
        >
          {!flipped ? (
            <>
              <span className="fc__badge">{current.jlpt_level}</span>
              <div className="fc__word">{current.kanji || current.kana}</div>
              <button type="button" onClick={(e) => speak(e, current.kana)} className="btn btn--sm btn--soft">
                🔊 Dengar Pelafalan
              </button>
              <div className="fc__hint">Klik kartu untuk lihat arti &amp; cara baca</div>
            </>
          ) : (
            <>
              <div className="fc__kana">{current.kana}</div>
              <div className="fc__romaji">/{current.romaji}/</div>
              <div className="fc__divider" />
              <div className="fc__meaning">{current.meaning_id}</div>
            </>
          )}
        </div>

        <div className="modal__controls">
          <button type="button" onClick={prevCard} className="btn">
            ← Sebelumnya
          </button>
          <button type="button" onClick={() => setFlipped(!flipped)} className="btn btn--primary">
            Balik Kartu
          </button>
          <button type="button" onClick={nextCard} className="btn">
            Berikutnya →
          </button>
        </div>
      </div>
    </div>
  );
}
