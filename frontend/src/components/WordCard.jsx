const JLPT_COLORS = {
  N5: { bg: "#dcfce7", text: "#15803d", border: "#bbf7d0" },
  N4: { bg: "#dbeafe", text: "#1d4ed8", border: "#bfdbfe" },
  N3: { bg: "#fef9c3", text: "#a16207", border: "#fef08a" },
  N2: { bg: "#ffedd5", text: "#c2410c", border: "#fed7aa" },
  N1: { bg: "#ffe4e6", text: "#be123c", border: "#fecdd3" },
  Umum: { bg: "#f1f5f9", text: "#475569", border: "#e2e8f0" },
};

export default function WordCard({ word, isBookmarked, onToggleBookmark, isLoggedIn }) {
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

  return (
    <div className="hover-card" style={styles.card}>
      <div style={styles.topRow}>
        <div>
          <div className="jp-font" style={styles.kana}>
            {word.kana}
          </div>
          <div style={styles.wordTitleRow}>
            <span className="jp-font" style={styles.mainWord}>
              {word.kanji || word.kana}
            </span>
            <button
              type="button"
              onClick={() => speakJapanese(word.kana)}
              className="btn-press"
              style={styles.audioBtn}
              title="Dengarkan pelafalan"
            >
              🔊 Dengarkan
            </button>
          </div>
          <div style={styles.romaji}>{word.romaji}</div>
        </div>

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
            title={isLoggedIn ? "Simpan ke Daftar Belajar" : "Login untuk menyimpan kata"}
            style={{
              ...styles.bookmarkBtn,
              backgroundColor: isBookmarked ? "#fef3c7" : "#f8fafc",
              borderColor: isBookmarked ? "#f59e0b" : "#cbd5e1",
              color: isBookmarked ? "#b45309" : "#475569",
            }}
          >
            {isBookmarked ? "★ Tersimpan" : "☆ Simpan Kata"}
          </button>
        </div>
      </div>

      <div style={styles.meaningBox}>
        <span style={styles.meaningLabel}>ARTI INDONESIA</span>
        <div style={styles.meaningText}>{word.meaning_id}</div>
      </div>

      {word.examples && word.examples.length > 0 && (
        <div style={styles.exampleSection}>
          <div style={styles.exampleTitle}>💬 Contoh Penggunaan Kalimat</div>
          {word.examples.map((ex, idx) => (
            <div key={ex.id || idx} style={styles.exampleItem}>
              <div style={styles.exampleJpRow}>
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
        </div>
      )}
    </div>
  );
}

const styles = {
  card: {
    backgroundColor: "#ffffff",
    border: "1px solid #e2e8f0",
    borderRadius: "16px",
    padding: "22px",
    marginBottom: "16px",
    boxShadow: "0 2px 6px rgba(15, 23, 42, 0.03)",
  },
  topRow: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    flexWrap: "wrap",
    gap: "14px",
  },
  kana: {
    fontSize: "14px",
    fontWeight: "600",
    color: "#4f46e5",
    marginBottom: "2px",
  },
  wordTitleRow: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
  },
  mainWord: {
    fontSize: "30px",
    fontWeight: "800",
    color: "#0f172a",
    lineHeight: 1.2,
  },
  audioBtn: {
    backgroundColor: "#eef2ff",
    color: "#4f46e5",
    border: "1px solid #c7d2fe",
    borderRadius: "999px",
    padding: "5px 12px",
    cursor: "pointer",
    fontSize: "12px",
    fontWeight: "600",
  },
  romaji: {
    fontSize: "13px",
    color: "#64748b",
    fontWeight: "500",
    marginTop: "4px",
  },
  rightMeta: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    flexWrap: "wrap",
  },
  jlptBadge: {
    padding: "4px 12px",
    borderRadius: "999px",
    fontSize: "12px",
    fontWeight: "700",
  },
  posBadge: {
    padding: "4px 12px",
    backgroundColor: "#f1f5f9",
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
  },
  meaningBox: {
    marginTop: "16px",
    paddingTop: "14px",
    borderTop: "1px solid #f1f5f9",
  },
  meaningLabel: {
    fontSize: "11px",
    fontWeight: "700",
    letterSpacing: "0.06em",
    color: "#94a3b8",
  },
  meaningText: {
    fontSize: "17px",
    fontWeight: "600",
    color: "#1e293b",
    marginTop: "2px",
  },
  exampleSection: {
    marginTop: "16px",
    padding: "14px 16px",
    backgroundColor: "#f8fafc",
    border: "1px solid #e2e8f0",
    borderRadius: "12px",
  },
  exampleTitle: {
    fontSize: "12px",
    fontWeight: "700",
    color: "#475569",
    marginBottom: "10px",
  },
  exampleItem: {
    paddingBottom: "8px",
    marginBottom: "8px",
    borderBottom: "1px dashed #e2e8f0",
  },
  exampleJpRow: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
  },
  sentenceJp: {
    fontSize: "16px",
    color: "#0f172a",
    fontWeight: "600",
  },
  audioBtnSmall: {
    background: "#ffffff",
    border: "1px solid #e2e8f0",
    borderRadius: "50%",
    width: "26px",
    height: "26px",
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
    marginTop: "2px",
  },
  sentenceId: {
    fontSize: "14px",
    color: "#334155",
    marginTop: "2px",
  },
};