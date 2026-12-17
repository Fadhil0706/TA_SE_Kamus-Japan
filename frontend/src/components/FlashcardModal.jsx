import { useCallback, useEffect, useMemo, useState } from "react";

function shuffleArray(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export default function FlashcardModal({ words, onClose }) {
  const deck = words || [];
  const total = deck.length;

  const [order, setOrder] = useState(() => deck.map((_, i) => i));
  const [position, setPosition] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [isRandom, setIsRandom] = useState(false);

  const nextCard = useCallback(() => {
    setFlipped(false);
    setPosition((prev) => (total ? (prev + 1) % total : 0));
  }, [total]);

  const prevCard = useCallback(() => {
    setFlipped(false);
    setPosition((prev) => (total ? (prev - 1 + total) % total : 0));
  }, [total]);

  const toggleFlip = useCallback(() => setFlipped((prev) => !prev), []);

  const toggleRandom = () => {
    setIsRandom((prev) => {
      const next = !prev;
      setFlipped(false);
      setPosition(0);
      setOrder(next ? shuffleArray(deck.map((_, i) => i)) : deck.map((_, i) => i));
      return next;
    });
  };

  const restart = () => {
    setFlipped(false);
    setPosition(0);
    if (isRandom) setOrder(shuffleArray(deck.map((_, i) => i)));
  };

  // Navigasi keyboard: ← → pindah kartu, spasi/enter membalik, Esc menutup
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === "ArrowRight") {
        event.preventDefault();
        nextCard();
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        prevCard();
      } else if (event.key === " " || event.key === "Enter") {
        event.preventDefault();
        toggleFlip();
      } else if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [nextCard, prevCard, toggleFlip, onClose]);

  const current = useMemo(() => deck[order[position]] ?? deck[0], [deck, order, position]);

  if (!total || !current) return null;

  const speak = (e, text) => {
    e.stopPropagation();
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "ja-JP";
    u.rate = 0.9;
    window.speechSynthesis.speak(u);
  };

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal__head">
          <span className="modal__title">🎴 Mode Latihan Flashcard</span>
          <button type="button" onClick={onClose} className="icon-btn" title="Tutup (Esc)">
            ✕
          </button>
        </div>

        <div className="fc-toolbar">
          <span className="fc-progress">
            Kartu <strong>{position + 1}</strong> / {total}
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
            <button type="button" onClick={restart} className="btn btn--sm" title="Mulai dari kartu pertama">
              ↺ Ulang
            </button>
          </div>
        </div>

        {/* Kartu dengan animasi flip 3D */}
        <div className="fc-scene" onClick={toggleFlip}>
          <div className={`fc-card${flipped ? " is-flipped" : ""}`}>
            <div className="fc-face fc-face--front">
              <span className="fc__badge">{current.jlpt_level}</span>
              <div className="fc__word jp-font">{current.kanji || current.kana}</div>
              <button
                type="button"
                onClick={(e) => speak(e, current.kana)}
                className="btn btn--sm btn--soft"
              >
                🔊 Dengar Pelafalan
              </button>
              <div className="fc__hint">Klik kartu untuk lihat arti &amp; cara baca</div>
            </div>

            <div className="fc-face fc-face--back">
              <div className="fc__kana jp-font">{current.kana}</div>
              <div className="fc__romaji">/{current.romaji}/</div>
              <div className="fc__divider" />
              <div className="fc__meaning">{current.meaning_id}</div>
              <div className="fc__hint">Klik lagi untuk kembali</div>
            </div>
          </div>
        </div>

        <div className="modal__controls">
          <button type="button" onClick={prevCard} className="btn">
            ← Sebelumnya
          </button>
          <button type="button" onClick={toggleFlip} className="btn btn--primary">
            Balik Kartu
          </button>
          <button type="button" onClick={nextCard} className="btn">
            Berikutnya →
          </button>
        </div>

        <p className="fc-keys">Tip: ← → pindah kartu · Spasi balik kartu · Esc tutup</p>
      </div>
    </div>
  );
}
