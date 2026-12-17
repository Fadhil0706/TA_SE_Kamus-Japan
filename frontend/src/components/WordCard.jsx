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

export default function WordCard({ word, isBookmarked, onToggleBookmark, isLoggedIn }) {
  const [selectedKanji, setSelectedKanji] = useState(null);
  const [showAllExamples, setShowAllExamples] = useState(false);
  const [hoveredKanjiIdx, setHoveredKanjiIdx] = useState(null);

  const speakJapanese = (text) => {
    if (!("speechSynthesis" in window)) {
      alert("Browser kamu belum mendukung fitur suara otomatis.");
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
  // Jika showAllExamples false, tampilkan 1 saja. Jika true, tampilkan semua (misal 25).
  const visibleExamples = showAllExamples ? allExamples : allExamples.slice(0, 1);

  return (
    <>
      <div className="hover-card" style={styles.card}>
        {/* Bagian Atas: Kanji + Furigana + Badge */}
        <div style={styles.topRow}>
          <div style={styles.leftWordBlock}>
            {word.kanji && (
              <div className="jp-font" style={styles.kana}>
                {word.kana}
              </div>
            )}

            <div style={styles.wordTitleRow}>
              <div className="jp-font" style={styles.mainWord}>
                {Array.from(displayWord).map((char, idx) =>
                  isKanjiChar(char) ? (
                    <span
                      key={idx}
                      onClick={() => setSelectedKanji(char)}
                      onMouseEnter={() => setHoveredKanjiIdx(idx)}
                      onMouseLeave={() => setHoveredKanjiIdx(null)}
                      style={{
                        ...styles.clickableKanji,
                        backgroundColor: hoveredKanjiIdx === idx ? "#eef2ff" : "transparent",
                        color: hoveredKanjiIdx === idx ? "#4f46e5" : "#0f172a",
                      }}
                      title={`Klik untuk melihat urutan goresan Kanji "${char}"`}
                    >
                      {char}
                    </span>
                  ) : (
                    <span key={idx}>{char}</span>
                  )
                )}
              </div>

              <button
                type="button"
                onClick={() => speakJapanese(word.kana)}
                className="btn-press"
                style={styles.audioBtn}
                title="Dengarkan pelafalan"
              >
                <span style={{ fontSize: "14px" }}>🔊</span> Dengarkan
              </button>
            </div>

            <div style={styles.romajiRow}>
              <span style={styles.romajiPill}>{word.romaji}</span>
              {hasAnyKanji && (
                <span style={styles.strokeHint}>
                  ✍️ Klik Kanji untuk animasi menulis
                </span>
              )}
            </div>
          </div>

          {/* Kanan: Badge JLPT, Jenis Kata, & Tombol Simpan */}
          <div style={styles.rightMeta}>
            <span
              style={{
                ...styles.jlptBadge,
                backgroundColor: levelStyle.bg,
                color: levelStyle.text,
                border: `1px solid ${levelStyle.border}`,
              }}
            >
              JLPT {word.jlpt_level}
            </span>

            {word.part_of_speech && (
              <span style={styles.posBadge}>{word.part_of_speech}</span>
            )}

            <button
              type="button"
              onClick={() => onToggleBookmark(word.id)}
              className="btn-press"
              title={isLoggedIn ? "Simpan ke Daftar Hafalan" : "Login untuk menyimpan kata"}
              style={{
                ...styles.bookmarkBtn,
                backgroundColor: isBookmarked ? "#fef3c7" : "#ffffff",
                borderColor: isBookmarked ? "#f59e0b" : "#cbd5e1",
                color: isBookmarked ? "#b45309" : "#334155",
              }}
            >
              {isBookmarked ? "★ Tersimpan" : "☆ Simpan Kata"}
            </button>
          </div>
        </div>

        {/* Bagian Tengah: Arti Bahasa Indonesia */}
        <div style={styles.meaningBox}>
          <div style={styles.meaningHeader}>
            <span style={styles.meaningLabel}>ARTI BAHASA INDONESIA</span>

            {hasMoreExamples && (
              <button
                type="button"
                onClick={() => setShowAllExamples(!showAllExamples)}
                style={styles.toggleExampleBtn}
              >
                {showAllExamples
                  ? "▲ Sembunyikan Contoh Lainnya"
                  : `▼ Lihat ${remainingCount} Contoh Lainnya (Total ${allExamples.length})`}
              </button>
            )}
          </div>
          <div style={styles.meaningText}>{word.meaning_id}</div>
        </div>

        {/* Bagian Bawah: Contoh Kalimat (Default 1, sisanya expand saat toggle diklik) */}
        {visibleExamples.length > 0 && (
          <div style={styles.exampleSection}>
            {visibleExamples.map((ex, idx) => (
              <div
                key={ex.id || idx}
                style={{
                  ...styles.exampleItem,
                  borderBottom:
                    idx === visibleExamples.length - 1 ? "none" : "1px dashed #cbd5e1",
                  paddingBottom: idx === visibleExamples.length - 1 ? 0 : "12px",
                  marginBottom: idx === visibleExamples.length - 1 ? 0 : "12px",
                }}
              >
                <div style={styles.exampleJpRow}>
                  <span style={styles.exampleNumber}>{idx + 1}.</span>
                  <span className="jp-font" style={styles.sentenceJp}>
                    {ex.sentence_jp}
                  </span>
                  <button
                    type="button"
                    onClick={() => speakJapanese(ex.sentence_jp)}
                    style={styles.audioBtnSmall}
                    title="Putar contoh kalimat"
                  >
                    🔊
                  </button>
                </div>
                {ex.sentence_romaji && (
                  <div style={styles.sentenceRomaji}>{ex.sentence_romaji}</div>
                )}
                <div style={styles.sentenceId}>{ex.sentence_id}</div>
              </div>
            ))}

            {/* Tombol tambahan di bagian bawah kotak contoh jika terbuka banyak */}
            {hasMoreExamples && (
              <div style={styles.bottomToggleWrapper}>
                <button
                  type="button"
                  onClick={() => setShowAllExamples(!showAllExamples)}
                  style={styles.bottomToggleBtn}
                >
                  {showAllExamples
                    ? "▲ Tutup & Tampilkan 1 Contoh Saja"
                    : `▼ Tampilkan Semua ${allExamples.length} Contoh Kalimat`}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {selectedKanji && (
        <KanjiStrokeModal
          kanjiChar={selectedKanji}
          onClose={() => setSelectedKanji(null)}
        />
      )}
    </>
  );
}

const styles = {
  card: {
    backgroundColor: "#ffffff",
    border: "1px solid #e2e8f0",
    borderRadius: "18px",
    padding: "22px 24px",
    marginBottom: "16px",
    boxShadow: "0 4px 14px rgba(15, 23, 42, 0.03)",
    textAlign: "left",
  },
  topRow: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    flexWrap: "wrap",
    gap: "16px",
  },
  leftWordBlock: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
  },
  kana: {
    fontSize: "14px",
    fontWeight: "700",
    color: "#4f46e5",
    letterSpacing: "0.04em",
    marginBottom: "2px",
  },
  wordTitleRow: {
    display: "flex",
    alignItems: "center",
    gap: "14px",
    flexWrap: "wrap",
  },
  mainWord: {
    fontSize: "36px",
    fontWeight: "900",
    color: "#0f172a",
    lineHeight: 1.15,
    display: "flex",
    gap: "2px",
  },
  clickableKanji: {
    cursor: "pointer",
    borderBottom: "2px dashed #6366f1",
    borderRadius: "6px",
    padding: "0 4px",
    transition: "all 0.15s ease",
  },
  audioBtn: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    backgroundColor: "#eef2ff",
    color: "#4338ca",
    border: "1px solid #c7d2fe",
    borderRadius: "999px",
    padding: "6px 14px",
    cursor: "pointer",
    fontSize: "12px",
    fontWeight: "700",
  },
  romajiRow: {
    display: "flex",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "10px",
    marginTop: "8px",
  },
  romajiPill: {
    fontSize: "13px",
    fontWeight: "600",
    color: "#475569",
    backgroundColor: "#f1f5f9",
    padding: "2px 10px",
    borderRadius: "6px",
  },
  strokeHint: {
    fontSize: "12px",
    color: "#6366f1",
    fontWeight: "600",
  },
  rightMeta: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    flexWrap: "wrap",
  },
  jlptBadge: {
    padding: "5px 12px",
    borderRadius: "999px",
    fontSize: "12px",
    fontWeight: "700",
  },
  posBadge: {
    padding: "5px 12px",
    backgroundColor: "#f8fafc",
    border: "1px solid #e2e8f0",
    color: "#475569",
    borderRadius: "999px",
    fontSize: "12px",
    fontWeight: "600",
  },
  bookmarkBtn: {
    padding: "6px 14px",
    border: "1px solid",
    borderRadius: "999px",
    fontSize: "12px",
    fontWeight: "700",
    cursor: "pointer",
    boxShadow: "0 1px 2px rgba(0,0,0,0.04)",
  },
  meaningBox: {
    marginTop: "18px",
    paddingTop: "14px",
    borderTop: "1px solid #f1f5f9",
  },
  meaningHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "8px",
    marginBottom: "4px",
  },
  meaningLabel: {
    fontSize: "11px",
    fontWeight: "800",
    letterSpacing: "0.06em",
    color: "#94a3b8",
  },
  toggleExampleBtn: {
    backgroundColor: "#eef2ff",
    border: "1px solid #c7d2fe",
    borderRadius: "999px",
    color: "#4f46e5",
    fontSize: "12px",
    fontWeight: "700",
    cursor: "pointer",
    padding: "4px 12px",
  },
  meaningText: {
    fontSize: "18px",
    fontWeight: "700",
    color: "#1e293b",
  },
  exampleSection: {
    marginTop: "14px",
    padding: "16px",
    backgroundColor: "#f8fafc",
    border: "1px solid #e2e8f0",
    borderRadius: "12px",
  },
  exampleItem: {
    textAlign: "left",
  },
  exampleJpRow: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    flexWrap: "wrap",
  },
  exampleNumber: {
    fontSize: "12px",
    fontWeight: "700",
    color: "#6366f1",
    backgroundColor: "#eef2ff",
    padding: "2px 7px",
    borderRadius: "6px",
  },
  sentenceJp: {
    fontSize: "16px",
    color: "#0f172a",
    fontWeight: "600",
  },
  audioBtnSmall: {
    backgroundColor: "#ffffff",
    border: "1px solid #cbd5e1",
    borderRadius: "50%",
    width: "28px",
    height: "28px",
    cursor: "pointer",
    fontSize: "12px",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
  },
  sentenceRomaji: {
    fontSize: "12px",
    color: "#64748b",
    fontStyle: "italic",
    marginTop: "4px",
    paddingLeft: "28px",
  },
  sentenceId: {
    fontSize: "14px",
    color: "#334155",
    marginTop: "2px",
    paddingLeft: "28px",
  },
  bottomToggleWrapper: {
    marginTop: "12px",
    paddingTop: "10px",
    borderTop: "1px solid #e2e8f0",
    textAlign: "center",
  },
  bottomToggleBtn: {
    background: "none",
    border: "none",
    color: "#4f46e5",
    fontSize: "12px",
    fontWeight: "700",
    cursor: "pointer",
  },
};