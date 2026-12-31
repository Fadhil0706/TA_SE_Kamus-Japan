import { toast } from "sonner";
import { useState } from "react";
import KanjiStrokeModal from "./KanjiStrokeModal";

const JLPT_COLORS = {
  N5: { bg: "#ecfdf5", text: "#059669", border: "#a7f3d0" },
  N4: { bg: "#eff6ff", text: "#2563eb", border: "#bfdbfe" },
  N3: { bg: "#fefce8", text: "#ca8a04", border: "#fef08a" },
  N2: { bg: "#fff7ed", text: "#ea580c", border: "#fed7aa" },
  N1: { bg: "#fff1f2", text: "#e11d48", border: "#fecdd3" },
  Umum: { bg: "#f1f5f9", text: "#475569", border: "#e2e8f0" },
};

function isKanjiChar(char) {
  return /[\u4e00-\u9faf\u3400-\u4dbf]/.test(char);
}

export default function WordCard({ word, isBookmarked, onToggleBookmark, isLoggedIn,
  onLihatKelompok,
}) {
  const [selectedKanji, setSelectedKanji] = useState(null);
  const [showAllExamples, setShowAllExamples] = useState(false);
  const [hoveredKanjiIdx, setHoveredKanjiIdx] = useState(null);

  const speakJapanese = (text) => {
    if (!("speechSynthesis" in window)) {
      toast.info("Browser belum mendukung suara otomatis", {
        description: "Coba buka dengan Chrome atau Edge terbaru.",
      });
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "ja-JP";
    utterance.rate = 0.9;
    window.speechSynthesis.speak(utterance);
  };

  const levelStyle = JLPT_COLORS[word.jlpt_level] || JLPT_COLORS.Umum;
  const displayWord = word.kanji || word.kana;
  const hasAnyKanji = Array.from(displayWord).some(isKanjiChar);

  const allExamples = word.examples || [];
  const hasMoreExamples = allExamples.length > 1;
  const remainingCount = allExamples.length - 1;
  // Jika showAllExamples false, tampilkan 1 saja. Jika true, tampilkan semua.
  const visibleExamples = showAllExamples ? allExamples : allExamples.slice(0, 1);

  return (
    <>
      <article className="word-card">
        <div className="word-card__top">
          <div className="word-card__left">
            {word.kanji && <div className="word-card__read">{word.kana}</div>}

            <div className="word-card__title-row">
              <div className="word-card__word">
                {Array.from(displayWord).map((char, idx) =>
                  isKanjiChar(char) ? (
                    <button
                      type="button"
                      key={idx}
                      onClick={() => setSelectedKanji(char)}
                      onMouseEnter={() => setHoveredKanjiIdx(idx)}
                      onMouseLeave={() => setHoveredKanjiIdx(null)}
                      className="kanji-hit"
                      style={hoveredKanjiIdx === idx ? { background: "var(--brand-50)" } : undefined}
                      title={`Klik untuk melihat urutan goresan Kanji "${char}"`}
                      aria-label={`Lihat urutan goresan kanji ${char}`}
                    >
                      {char}
                    </button>
                  ) : (
                    <span key={idx}>{char}</span>
                  )
                )}
              </div>

              <button
                type="button"
                onClick={() => speakJapanese(word.kana)}
                className="btn btn--sm btn--soft"
                title="Dengarkan pelafalan"
              >
                🔊 Dengarkan
              </button>
            </div>

            <div className="word-card__romaji-row">
              <span className="romaji">{word.romaji}</span>
              {hasAnyKanji && <span className="stroke-hint">✍️ Klik kanji untuk animasi menulis</span>}
            </div>
          </div>

          <div className="word-card__meta">
            <span
              className="badge"
              style={{
                backgroundColor: levelStyle.bg,
                color: levelStyle.text,
                borderColor: levelStyle.border,
              }}
            >
              JLPT {word.jlpt_level}
            </span>

            {word.part_of_speech && <span className="badge">{word.part_of_speech}</span>}

            <button
              type="button"
              onClick={() => onToggleBookmark(word.id)}
              className={`save-btn${isBookmarked ? " is-saved" : ""}`}
              title={isLoggedIn ? "Simpan ke Daftar Hafalan" : "Login untuk menyimpan kata"}
            >
              {isBookmarked ? "★ Tersimpan" : "☆ Simpan Kata"}
            </button>
          </div>
        </div>

        <div className="meaning">
          <div className="meaning__head">
            <span className="meaning__label">Arti Bahasa Indonesia</span>

            {hasMoreExamples && (
              <button
                type="button"
                onClick={() => setShowAllExamples(!showAllExamples)}
                className="link-btn"
              >
                {showAllExamples
                  ? "▲ Sembunyikan contoh lain"
                  : `▼ Lihat ${remainingCount} contoh lain (total ${allExamples.length})`}
              </button>
            )}
          </div>
          <div className="meaning__text">{word.meaning_id}</div>
        </div>

        {visibleExamples.length > 0 && (
          <div className="examples">
            {visibleExamples.map((ex, idx) => (
              <div className="example" key={ex.id || idx}>
                <div className="example__row">
                  <span className="example__num">{idx + 1}</span>
                  <span className="example__jp">
                    {Array.isArray(ex.sentence_ruby) && ex.sentence_ruby.length > 0
                      ? ex.sentence_ruby.map((token, i) =>
                          Array.isArray(token) && token.length > 1 ? (
                            <ruby key={i}>
                              {token[0]}
                              <rt>{token[1]}</rt>
                            </ruby>
                          ) : (
                            <span key={i}>{token[0]}</span>
                          )
                        )
                      : ex.sentence_jp}
                  </span>
                  <button
                    type="button"
                    onClick={() => speakJapanese(ex.sentence_jp)}
                    className="example__audio"
                    title="Putar contoh kalimat"
                  >
                    🔊
                  </button>
                </div>
                {ex.sentence_romaji && <div className="example__romaji">{ex.sentence_romaji}</div>}
                <div className="example__id">{ex.sentence_id}</div>
              </div>
            ))}

            {hasMoreExamples && (
              <div className="examples__footer">
                <button
                  type="button"
                  onClick={() => setShowAllExamples(!showAllExamples)}
                  className="link-btn"
                >
                  {showAllExamples
                    ? "▲ Tutup & tampilkan 1 contoh saja"
                    : `▼ Tampilkan semua ${allExamples.length} contoh kalimat`}
                </button>
              </div>
            )}
          </div>
        )}
      </article>

      {selectedKanji && (
        <KanjiStrokeModal
          kanjiChar={selectedKanji}
          onClose={() => setSelectedKanji(null)}
          onLihatKelompok={(karakter) => {
            setSelectedKanji(null);
            onLihatKelompok?.(karakter);
          }}
        />
      )}
    </>
  );
}
