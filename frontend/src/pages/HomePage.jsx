import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import * as wanakana from "wanakana";
import { searchWords, getUserBookmarks, toggleBookmark, getSavedUser } from "../api";
import WordCard from "../components/WordCard";
import FlashcardModal from "../components/FlashcardModal";

const JLPT_LEVELS = [
  { code: "", label: "Semua Level", desc: "Seluruh kamus" },
  { code: "N5", label: "JLPT N5", desc: "Pemula Dasar" },
  { code: "N4", label: "JLPT N4", desc: "Dasar Lanjutan" },
  { code: "N3", label: "JLPT N3", desc: "Menengah" },
  { code: "N2", label: "JLPT N2", desc: "Menengah Atas" },
  { code: "N1", label: "JLPT N1", desc: "Mahir" },
];

export default function HomePage() {
  const navigate = useNavigate();
  const user = getSavedUser();

  const [query, setQuery] = useState("");
  const [autoKana, setAutoKana] = useState(false);
  const [jlpt, setJlpt] = useState("");
  const [activeTab, setActiveTab] = useState("all");
  const [words, setWords] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [bookmarkedIds, setBookmarkedIds] = useState(new Set());
  const [bookmarkedWords, setBookmarkedWords] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showFlashcard, setShowFlashcard] = useState(false);

  const limit = 15;

  const loadBookmarks = useCallback(async () => {
    if (!user) {
      setBookmarkedIds(new Set());
      setBookmarkedWords([]);
      return;
    }
    try {
      const list = await getUserBookmarks();
      setBookmarkedIds(new Set(list.map((item) => item.word_id)));
      setBookmarkedWords(
        list.map((item) => ({
          id: item.word_id,
          kanji: item.kanji,
          kana: item.kana,
          romaji: item.romaji,
          meaning_id: item.meaning_id,
          jlpt_level: item.jlpt_level,
          examples: [],
        }))
      );
    } catch {
      // Abaikan jika token berakhir
    }
  }, [user]);

  const loadWords = useCallback(async () => {
    setLoading(true);
    try {
      const data = await searchWords({ q: query, jlpt, page, limit });
      setWords(data.items);
      setTotal(data.total);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [query, jlpt, page]);

  useEffect(() => {
    loadWords();
  }, [loadWords]);

  useEffect(() => {
    loadBookmarks();
  }, [loadBookmarks]);

  const handleToggleBookmark = async (wordId) => {
    if (!user) {
      navigate("/login");
      return;
    }
    try {
      await toggleBookmark(wordId);
      await loadBookmarks();
    } catch (err) {
      alert(err.message);
    }
  };

  const wordOfTheDay = words.length > 0 ? words[0] : null;
  const displayedList = activeTab === "bookmarks" ? bookmarkedWords : words;
  const totalPages = Math.max(1, Math.ceil(total / limit));

  return (
    <div style={styles.container}>
      {/* Hero Banner EdTech */}
      <div style={styles.heroBanner}>
        <div style={styles.heroTop}>
          <div>
            <span style={styles.pillTag}>🇯🇵 PLATFORM BELAJAR BAHASA JEPANG</span>
            <h1 style={styles.heroTitle}>
              {user
                ? `Selamat belajar kembali, ${user.username}!`
                : "Kuasai Kosakata Jepang Lebih Cepat"}
            </h1>
            <p style={styles.heroSubtitle}>
              Cari arti kata, dengarkan pelafalan asli, dan simpan daftar hafalanmu sendiri.
            </p>
          </div>
        </div>

        {/* Search Bar Utama */}
        <div style={styles.searchBox}>
          <input
            type="text"
            placeholder={
              autoKana
                ? "Mode Hiragana aktif (ketik: taberu → たべる)..."
                : "Cari Kanji, Hiragana, Katakana, Romaji, atau arti Indonesia..."
            }
            value={query}
            onChange={(e) => {
              const rawVal = e.target.value;
              const finalVal = autoKana
                ? wanakana.toHiragana(rawVal, { IMEMode: true })
                : rawVal;
              setActiveTab("all");
              setQuery(finalVal);
              setPage(1);
            }}
            className="jp-font"
            style={styles.searchInput}
          />

          <button
            type="button"
            onClick={() => {
              setAutoKana(!autoKana);
              setQuery("");
            }}
            style={{
              ...styles.kanaBtn,
              backgroundColor: autoKana ? "#4f46e5" : "#f1f5f9",
              color: autoKana ? "#ffffff" : "#334155",
            }}
          >
            あ / A: {autoKana ? "Hiragana ON" : "Normal"}
          </button>
        </div>
      </div>

      {/* Dashboard Statistik & Ringkasan Belajar */}
      <div style={styles.dashboardGrid}>
        <div style={styles.statCard}>
          <div style={styles.statIcon}>📚</div>
          <div>
            <div style={styles.statLabel}>Total Kosakata Kamus</div>
            <div style={styles.statValue}>{total} Kata</div>
          </div>
        </div>

        <div style={styles.statCard}>
          <div style={styles.statIcon}>⭐</div>
          <div>
            <div style={styles.statLabel}>Hafalan Tersimpan</div>
            <div style={styles.statValue}>
              {user ? `${bookmarkedIds.size} Kata` : "Login untuk simpan"}
            </div>
          </div>
        </div>

        <div style={styles.statCard}>
          <div style={styles.statIcon}>🎴</div>
          <div style={{ flex: 1 }}>
            <div style={styles.statLabel}>Latihan Flashcard</div>
            {user && bookmarkedWords.length > 0 ? (
              <button
                onClick={() => setShowFlashcard(true)}
                className="btn-press"
                style={styles.flashcardBtn}
              >
                Mulai Kuis ({bookmarkedWords.length}) →
              </button>
            ) : (
              <div style={{ fontSize: "13px", color: "#64748b", marginTop: "2px" }}>
                {user ? "Simpan minimal 1 kata dulu" : "Login & simpan kata"}
              </div>
            )}
          </div>
        </div>

        {wordOfTheDay && (
          <div style={styles.wotdCard}>
            <div style={styles.wotdBadge}>✨ KATA SOROTAN</div>
            <div className="jp-font" style={styles.wotdWord}>
              {wordOfTheDay.kanji || wordOfTheDay.kana}
            </div>
            <div style={styles.wotdMeaning}>
              {wordOfTheDay.kana} — <strong>{wordOfTheDay.meaning_id}</strong>
            </div>
          </div>
        )}
      </div>

      {/* Filter Level JLPT Visual */}
      <div style={styles.levelStrip}>
        {JLPT_LEVELS.map((lvl) => {
          const active = jlpt === lvl.code && activeTab === "all";
          return (
            <button
              key={lvl.code}
              onClick={() => {
                setActiveTab("all");
                setJlpt(lvl.code);
                setPage(1);
              }}
              style={{
                ...styles.levelPill,
                backgroundColor: active ? "#4f46e5" : "#ffffff",
                color: active ? "#ffffff" : "#1e293b",
                borderColor: active ? "#4f46e5" : "#e2e8f0",
              }}
            >
              <div style={{ fontWeight: "700", fontSize: "13px" }}>{lvl.label}</div>
              <div style={{ fontSize: "11px", opacity: active ? 0.85 : 0.6 }}>{lvl.desc}</div>
            </button>
          );
        })}
      </div>

      {/* Tab Navigasi Daftar Kata */}
      <div style={styles.tabRow}>
        <button
          onClick={() => setActiveTab("all")}
          style={{
            ...styles.tabBtn,
            borderBottom: activeTab === "all" ? "3px solid #4f46e5" : "3px solid transparent",
            color: activeTab === "all" ? "#4f46e5" : "#64748b",
          }}
        >
          Daftar Kosakata ({total})
        </button>

        {user && (
          <button
            onClick={() => setActiveTab("bookmarks")}
            style={{
              ...styles.tabBtn,
              borderBottom:
                activeTab === "bookmarks" ? "3px solid #4f46e5" : "3px solid transparent",
              color: activeTab === "bookmarks" ? "#4f46e5" : "#64748b",
            }}
          >
            ★ Daftar Hafalan Saya ({bookmarkedIds.size})
          </button>
        )}
      </div>

      {/* Hasil Kosakata */}
      {loading && activeTab === "all" ? (
        <div style={styles.emptyBox}>Memuat kosakata...</div>
      ) : displayedList.length === 0 ? (
        <div style={styles.emptyBox}>
          {activeTab === "bookmarks"
            ? "Belum ada kosakata di daftar hafalan. Klik '☆ Simpan Kata' pada kartu kosakata untuk mulai mengumpulkan!"
            : "Kosakata tidak ditemukan. Coba ubah kata kunci atau filter level JLPT."}
        </div>
      ) : (
        displayedList.map((word) => (
          <WordCard
            key={word.id}
            word={word}
            isBookmarked={bookmarkedIds.has(word.id)}
            onToggleBookmark={handleToggleBookmark}
            isLoggedIn={Boolean(user)}
          />
        ))
      )}

      {/* Pagination */}
      {activeTab === "all" && total > limit && (
        <div style={styles.pagination}>
          <button
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            style={styles.pageBtn}
          >
            ← Sebelumnya
          </button>
          <span style={{ fontSize: "13px", color: "#475569", fontWeight: "600" }}>
            Halaman {page} dari {totalPages}
          </span>
          <button
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
            style={styles.pageBtn}
          >
            Berikutnya →
          </button>
        </div>
      )}

      {/* Modal Latihan Flashcard */}
      {showFlashcard && (
        <FlashcardModal
          words={bookmarkedWords}
          onClose={() => setShowFlashcard(false)}
        />
      )}
    </div>
  );
}

const styles = {
  container: {
    maxWidth: "960px",
    margin: "0 auto",
    padding: "24px 16px 48px",
  },
  heroBanner: {
    background: "linear-gradient(135deg, #312e81 0%, #4f46e5 60%, #6366f1 100%)",
    borderRadius: "20px",
    padding: "32px 28px",
    color: "#ffffff",
    marginBottom: "20px",
    boxShadow: "0 12px 28px -8px rgba(79, 70, 229, 0.35)",
  },
  heroTop: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: "20px",
  },
  pillTag: {
    display: "inline-block",
    backgroundColor: "rgba(255,255,255,0.16)",
    padding: "4px 12px",
    borderRadius: "999px",
    fontSize: "11px",
    fontWeight: "700",
    letterSpacing: "0.05em",
    marginBottom: "10px",
  },
  heroTitle: {
    margin: "0 0 6px 0",
    fontSize: "28px",
    fontWeight: "800",
    letterSpacing: "-0.02em",
  },
  heroSubtitle: {
    margin: 0,
    fontSize: "14px",
    color: "#e0e7ff",
  },
  searchBox: {
    display: "flex",
    gap: "10px",
    flexWrap: "wrap",
    backgroundColor: "#ffffff",
    padding: "8px",
    borderRadius: "14px",
    boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
  },
  searchInput: {
    flex: 1,
    minWidth: "240px",
    border: "none",
    outline: "none",
    padding: "10px 14px",
    fontSize: "15px",
    color: "#0f172a",
    backgroundColor: "transparent",
  },
  kanaBtn: {
    border: "none",
    borderRadius: "10px",
    padding: "10px 14px",
    fontSize: "13px",
    fontWeight: "700",
    cursor: "pointer",
  },
  dashboardGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
    gap: "14px",
    marginBottom: "20px",
  },
  statCard: {
    backgroundColor: "#ffffff",
    border: "1px solid #e2e8f0",
    borderRadius: "14px",
    padding: "16px",
    display: "flex",
    alignItems: "center",
    gap: "14px",
  },
  statIcon: {
    width: "44px",
    height: "44px",
    borderRadius: "12px",
    backgroundColor: "#eef2ff",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: "20px",
  },
  statLabel: { fontSize: "12px", color: "#64748b", fontWeight: "600" },
  statValue: { fontSize: "18px", fontWeight: "800", color: "#0f172a", marginTop: "2px" },
  flashcardBtn: {
    marginTop: "4px",
    backgroundColor: "#4f46e5",
    color: "#ffffff",
    border: "none",
    borderRadius: "8px",
    padding: "6px 12px",
    fontSize: "12px",
    fontWeight: "700",
    cursor: "pointer",
  },
  wotdCard: {
    background: "linear-gradient(135deg, #fff1f2 0%, #ffe4e6 100%)",
    border: "1px solid #fecdd3",
    borderRadius: "14px",
    padding: "14px 16px",
  },
  wotdBadge: {
    fontSize: "10px",
    fontWeight: "800",
    color: "#be123c",
    letterSpacing: "0.05em",
  },
  wotdWord: {
    fontSize: "22px",
    fontWeight: "800",
    color: "#881337",
    marginTop: "2px",
  },
  wotdMeaning: { fontSize: "12px", color: "#9f1239", marginTop: "2px" },
  levelStrip: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(125px, 1fr))",
    gap: "10px",
    marginBottom: "20px",
  },
  levelPill: {
    border: "1px solid",
    borderRadius: "12px",
    padding: "10px 12px",
    textAlign: "left",
    cursor: "pointer",
    transition: "all 0.15s ease",
  },
  tabRow: {
    display: "flex",
    gap: "20px",
    borderBottom: "1px solid #e2e8f0",
    marginBottom: "18px",
  },
  tabBtn: {
    background: "none",
    border: "none",
    padding: "10px 4px",
    fontSize: "14px",
    fontWeight: "700",
    cursor: "pointer",
  },
  emptyBox: {
    backgroundColor: "#ffffff",
    border: "1px dashed #cbd5e1",
    borderRadius: "14px",
    padding: "36px 20px",
    textAlign: "center",
    color: "#64748b",
    fontSize: "14px",
  },
  pagination: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: "20px",
  },
  pageBtn: {
    padding: "8px 16px",
    backgroundColor: "#ffffff",
    border: "1px solid #cbd5e1",
    borderRadius: "10px",
    fontWeight: "600",
    fontSize: "13px",
    cursor: "pointer",
  },
};