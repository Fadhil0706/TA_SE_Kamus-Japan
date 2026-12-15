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
    <div style={styles.overlay} onClick={onClose}>
      <div style={styles.modal} onClick={(e) => e.stopPropagation()}>
        <div style={styles.header}>
          <span style={styles.title}>🎴 Mode Latihan Flashcard</span>
          <button onClick={onClose} style={styles.closeBtn}>
            ✕
          </button>
        </div>

        <div style={styles.progressText}>
          Kartu {index + 1} dari {words.length} (Klik kartu untuk membalik)
        </div>

        {/* Kartu Interaktif */}
        <div
          onClick={() => setFlipped(!flipped)}
          style={{
            ...styles.flashcard,
            background: flipped
              ? "linear-gradient(135deg, #eef2ff 0%, #e0e7ff 100%)"
              : "linear-gradient(135deg, #ffffff 0%, #f8fafc 100%)",
          }}
        >
          {!flipped ? (
            <>
              <span style={styles.badge}>{current.jlpt_level}</span>
              <div className="jp-font" style={styles.frontWord}>
                {current.kanji || current.kana}
              </div>
              <button
                type="button"
                onClick={(e) => speak(e, current.kana)}
                style={styles.audioBtn}
              >
                🔊 Dengar Pelafalan
              </button>
              <div style={styles.tapHint}>Klik kartu untuk lihat arti &amp; cara baca</div>
            </>
          ) : (
            <>
              <div className="jp-font" style={styles.backKana}>
                {current.kana}
              </div>
              <div style={styles.backRomaji}>/{current.romaji}/</div>
              <div style={styles.divider} />
              <div style={styles.backMeaning}>{current.meaning_id}</div>
            </>
          )}
        </div>

        <div style={styles.controls}>
          <button onClick={prevCard} style={styles.navBtn}>
            ← Sebelumnya
          </button>
          <button onClick={() => setFlipped(!flipped)} style={styles.flipBtn}>
            Balik Kartu
          </button>
          <button onClick={nextCard} style={styles.navBtn}>
            Berikutnya →
          </button>
        </div>
      </div>
    </div>
  );
}

const styles = {
  overlay: {
    position: "fixed",
    inset: 0,
    backgroundColor: "rgba(15, 23, 42, 0.6)",
    backdropFilter: "blur(4px)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "16px",
    zIndex: 1000,
  },
  modal: {
    backgroundColor: "#ffffff",
    borderRadius: "20px",
    padding: "24px",
    width: "100%",
    maxWidth: "460px",
    boxShadow: "0 20px 40px rgba(0,0,0,0.2)",
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: "8px",
  },
  title: { fontSize: "17px", fontWeight: "800", color: "#0f172a" },
  closeBtn: {
    background: "#f1f5f9",
    border: "none",
    borderRadius: "50%",
    width: "30px",
    height: "30px",
    cursor: "pointer",
    fontWeight: "700",
  },
  progressText: {
    fontSize: "12px",
    color: "#64748b",
    textAlign: "center",
    marginBottom: "14px",
  },
  flashcard: {
    minHeight: "230px",
    borderRadius: "16px",
    border: "2px solid #c7d2fe",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    padding: "24px",
    cursor: "pointer",
    textAlign: "center",
    position: "relative",
    transition: "all 0.2s ease",
  },
  badge: {
    position: "absolute",
    top: "14px",
    right: "14px",
    backgroundColor: "#4f46e5",
    color: "#ffffff",
    padding: "3px 10px",
    borderRadius: "999px",
    fontSize: "11px",
    fontWeight: "700",
  },
  frontWord: {
    fontSize: "42px",
    fontWeight: "900",
    color: "#0f172a",
    marginBottom: "12px",
  },
  audioBtn: {
    backgroundColor: "#eef2ff",
    color: "#4f46e5",
    border: "1px solid #c7d2fe",
    borderRadius: "999px",
    padding: "6px 14px",
    fontSize: "12px",
    fontWeight: "600",
    cursor: "pointer",
  },
  tapHint: {
    position: "absolute",
    bottom: "12px",
    fontSize: "11px",
    color: "#94a3b8",
  },
  backKana: { fontSize: "24px", fontWeight: "700", color: "#4f46e5" },
  backRomaji: { fontSize: "14px", color: "#64748b", marginTop: "2px" },
  divider: {
    width: "60px",
    height: "2px",
    backgroundColor: "#c7d2fe",
    margin: "14px 0",
  },
  backMeaning: { fontSize: "20px", fontWeight: "800", color: "#0f172a" },
  controls: {
    display: "flex",
    justifyContent: "space-between",
    gap: "8px",
    marginTop: "18px",
  },
  navBtn: {
    flex: 1,
    padding: "10px",
    backgroundColor: "#f1f5f9",
    border: "1px solid #cbd5e1",
    borderRadius: "10px",
    fontWeight: "600",
    fontSize: "13px",
    cursor: "pointer",
  },
  flipBtn: {
    flex: 1,
    padding: "10px",
    backgroundColor: "#4f46e5",
    color: "#ffffff",
    border: "none",
    borderRadius: "10px",
    fontWeight: "700",
    fontSize: "13px",
    cursor: "pointer",
  },
};