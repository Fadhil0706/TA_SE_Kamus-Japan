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

const POS_CATEGORIES = [
  { id: "", label: "Semua Jenis", icon: "✨", keywords: [] },
  { id: "noun", label: "Kata Benda", icon: "📦", keywords: ["benda", "noun", "meishi"] },
  { id: "adj-i", label: "Kata Sifat - i", icon: "🎨", keywords: ["sifat-i", "sifat - i", "i-adj", "keiyoushi"] },
  { id: "adj-na", label: "Kata Sifat - na", icon: "🏷️", keywords: ["sifat-na", "sifat - na", "na-adj"] },
  {
    id: "verb-1",
    label: "Kata Kerja Gol. 1",
    icon: "1️⃣",
    keywords: ["gol 1", "gol. 1", "golongan 1", "kel 1", "kelompok 1", "godan", "grup 1"],
  },
  {
    id: "verb-2",
    label: "Kata Kerja Gol. 2",
    icon: "2️⃣",
    keywords: ["gol 2", "gol. 2", "golongan 2", "kel 2", "kelompok 2", "ichidan", "grup 2"],
  },
  {
    id: "verb-3",
    label: "Kata Kerja Gol. 3",
    icon: "3️⃣",
    keywords: ["gol 3", "gol. 3", "golongan 3", "kel 3", "kelompok 3", "irregular", "grup 3"],
  },
  {
    id: "jidoshi",
    label: "Jidoshi (Intransitif)",
    icon: "🔄",
    keywords: ["jidoshi", "intransitif", "intransitive", "自動詞"],
  },
  {
    id: "tadoshi",
    label: "Tadoshi (Transitif)",
    icon: "🎯",
    keywords: ["tadoshi", "transitif", "transitive", "他動詞"],
  },
];

function getPageNumbers(current, total) {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  if (current <= 4) {
    return [1, 2, 3, 4, 5, "...", total];
  }
  if (current >= total - 3) {
    return [1, "...", total - 4, total - 3, total - 2, total - 1, total];
  }
  return [1, "...", current - 1, current, current + 1, "...", total];
}

export default function HomePage() {
  const navigate = useNavigate();
  const user = getSavedUser();

  const [query, setQuery] = useState("");
  const [autoKana, setAutoKana] = useState(false);
  const [jlpt, setJlpt] = useState("");
  const [posFilter, setPosFilter] = useState("");
  const [activeTab, setActiveTab] = useState("all");
  const [words, setWords] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [bookmarkedIds, setBookmarkedIds] = useState(new Set());
  const [bookmarkedWords, setBookmarkedWords] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showFlashcard, setShowFlashcard] = useState(false);
  const [showSidebar, setShowSidebar] = useState(false);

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
          part_of_speech: item.part_of_speech || "",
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

  const handlePageChange = (newPage) => {
    setPage(newPage);
    window.scrollTo({ top: 280, behavior: "smooth" });
  };

  const filterByPos = (list) => {
    if (!posFilter) return list;
    const category = POS_CATEGORIES.find((c) => c.id === posFilter);
    if (!category || category.keywords.length === 0) return list;

    return list.filter((item) => {
      const posText = (item.part_of_speech || "").toLowerCase();
      return category.keywords.some((kw) => posText.includes(kw));
    });
  };

  const wordOfTheDay = words.length > 0 ? words[0] : null;
  const rawList = activeTab === "bookmarks" ? bookmarkedWords : words;
  const displayedList = filterByPos(rawList);
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const pageNumbers = getPageNumbers(page, totalPages);

  return (
    <div style={styles.container}>
      {/* Baris Tombol Menu Filter di Paling Atas */}
      <div style={styles.topActionBar}>
        <button
          type="button"
          onClick={() => setShowSidebar((prev) => !prev)}
          className="btn-press"
          style={{
            ...styles.toggleSidebarBtn,
            backgroundColor: showSidebar ? "#eef2ff" : "#0f172a",
            color: showSidebar ? "#4f46e5" : "#ffffff",
            borderColor: showSidebar ? "#c7d2fe" : "#0f172a",
          }}
        >
          {showSidebar ? "◀ Tutup Menu Filter" : "☰ Buka Menu Filter"}
        </button>

        {(jlpt || posFilter) && (
          <div style={styles.activeFiltersRow}>
            {jlpt && <span style={styles.activeTag}>JLPT {jlpt}</span>}
            {posFilter && (
              <span style={styles.activeTag}>
                {POS_CATEGORIES.find((c) => c.id === posFilter)?.label}
              </span>
            )}
          </div>
        )}
      </div>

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
              Cari arti kata, pelajari urutan goresan Kanji, dengarkan audio asli, dan latih hafalanmu.
            </p>
          </div>
        </div>

        {/* Search Bar + Segmented Toggle Modern */}
        <div style={styles.searchBox}>
          <span style={styles.searchIcon}>🔍</span>
          <input
            type="text"
            placeholder={
              autoKana
                ? "Mode Hiragana aktif (ketik: taberu → たべる)..."
                : "Cari Kanji, Hiragana, Romaji, atau arti Indonesia..."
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

          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              style={styles.clearBtn}
              title="Hapus pencarian"
            >
              ✕
            </button>
          )}

          {/* Segmented Toggle Switch */}
          <div style={styles.segmentedControl} role="group" aria-label="Mode Ketik">
            <button
              type="button"
              onClick={() => {
                if (autoKana) {
                  setAutoKana(false);
                  setQuery("");
                }
              }}
              style={{
                ...styles.segmentBtn,
                backgroundColor: !autoKana ? "#ffffff" : "transparent",
                color: !autoKana ? "#4f46e5" : "#64748b",
                boxShadow: !autoKana ? "0 1px 3px rgba(0,0,0,0.12)" : "none",
              }}
            >
              ABC Normal
            </button>
            <button
              type="button"
              onClick={() => {
                if (!autoKana) {
                  setAutoKana(true);
                  setQuery("");
                }
              }}
              style={{
                ...styles.segmentBtn,
                backgroundColor: autoKana ? "#4f46e5" : "transparent",
                color: autoKana ? "#ffffff" : "#64748b",
                boxShadow: autoKana ? "0 1px 3px rgba(79,70,229,0.3)" : "none",
              }}
            >
              あ Hiragana
            </button>
          </div>
        </div>
      </div>

      {/* Layout 2 Kolom: Sidebar Menu Kiri (Collapsible) + Konten Kanan */}
      <div style={styles.mainLayout}>
        {showSidebar && (
          <aside style={styles.sidebar}>
            <div style={styles.sidebarCard}>
              <div style={styles.sidebarTopBar}>
                <span style={styles.sidebarTopTitle}>☰ Panel Filter</span>
                <button
                  type="button"
                  onClick={() => setShowSidebar(false)}
                  style={styles.closeSidebarBtn}
                  title="Sembunyikan menu"
                >
                  ✕
                </button>
              </div>

              {/* Bagian 1: Navigasi Utama */}
              <div style={styles.sidebarSection}>
                <div style={styles.sidebarHeading}>📌 MENU KAMUS</div>
                <button
                  type="button"
                  onClick={() => setActiveTab("all")}
                  style={{
                    ...styles.sidebarItem,
                    backgroundColor: activeTab === "all" ? "#eef2ff" : "transparent",
                    color: activeTab === "all" ? "#4f46e5" : "#334155",
                    fontWeight: activeTab === "all" ? "700" : "600",
                  }}
                >
                  <span>📚 Semua Kosakata</span>
                  <span style={styles.countBadge}>{total}</span>
                </button>

                {user && (
                  <button
                    type="button"
                    onClick={() => setActiveTab("bookmarks")}
                    style={{
                      ...styles.sidebarItem,
                      backgroundColor: activeTab === "bookmarks" ? "#fef3c7" : "transparent",
                      color: activeTab === "bookmarks" ? "#b45309" : "#334155",
                      fontWeight: activeTab === "bookmarks" ? "700" : "600",
                    }}
                  >
                    <span>★ Hafalan Saya</span>
                    <span
                      style={{
                        ...styles.countBadge,
                        backgroundColor: "#fde68a",
                        color: "#92400e",
                      }}
                    >
                      {bookmarkedIds.size}
                    </span>
                  </button>
                )}
              </div>

              <div style={styles.sidebarDivider} />

              {/* Bagian 2: Klasifikasi Jenis Kosakata */}
              <div style={styles.sidebarSection}>
                <div style={styles.sidebarHeaderRow}>
                  <span style={styles.sidebarHeading}>🗂️ JENIS KOSAKATA</span>
                  {posFilter && (
                    <button
                      type="button"
                      onClick={() => setPosFilter("")}
                      style={styles.resetLink}
                    >
                      Reset
                    </button>
                  )}
                </div>

                <div style={styles.sidebarList}>
                  {POS_CATEGORIES.map((cat) => {
                    const active = posFilter === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setPosFilter(cat.id)}
                        style={{
                          ...styles.sidebarItem,
                          backgroundColor: active ? "#0f172a" : "transparent",
                          color: active ? "#ffffff" : "#334155",
                          fontWeight: active ? "700" : "500",
                        }}
                      >
                        <span>
                          <span style={{ marginRight: "8px" }}>{cat.icon}</span>
                          {cat.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div style={styles.sidebarDivider} />

              {/* Bagian 3: Level JLPT */}
              <div style={styles.sidebarSection}>
                <div style={styles.sidebarHeading}>🎓 LEVEL JLPT</div>
                <div style={styles.jlptGrid}>
                  {JLPT_LEVELS.map((lvl) => {
                    const active = jlpt === lvl.code && activeTab === "all";
                    return (
                      <button
                        key={lvl.code}
                        type="button"
                        onClick={() => {
                          setActiveTab("all");
                          setJlpt(lvl.code);
                          setPage(1);
                        }}
                        style={{
                          ...styles.jlptMiniBtn,
                          backgroundColor: active ? "#4f46e5" : "#f8fafc",
                          color: active ? "#ffffff" : "#334155",
                          borderColor: active ? "#4f46e5" : "#e2e8f0",
                        }}
                      >
                        {lvl.code === "" ? "Semua" : lvl.code}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Tombol Cepat Kuis Flashcard di Sidebar */}
              {user && bookmarkedWords.length > 0 && (
                <>
                  <div style={styles.sidebarDivider} />
                  <button
                    type="button"
                    onClick={() => setShowFlashcard(true)}
                    className="btn-press"
                    style={styles.sidebarFlashcardBtn}
                  >
                    🎴 Mulai Kuis Flashcard ({bookmarkedWords.length})
                  </button>
                </>
              )}
            </div>
          </aside>
        )}

        {/* AREA KONTEN UTAMA KANAN */}
        <section style={styles.contentArea}>
          {/* Kata Sorotan (Compact) */}
          {wordOfTheDay && !query && !posFilter && activeTab === "all" && (
            <div style={styles.wotdBanner}>
              <div>
                <span style={styles.wotdBadge}>✨ KATA SOROTAN HARI INI</span>
                <div className="jp-font" style={styles.wotdWord}>
                  {wordOfTheDay.kanji || wordOfTheDay.kana}
                  <span style={styles.wotdKana}> ({wordOfTheDay.kana})</span>
                </div>
              </div>
              <div style={styles.wotdMeaning}>{wordOfTheDay.meaning_id}</div>
            </div>
          )}

          {/* Header Daftar Kosakata */}
          <div style={styles.resultHeader}>
            <div style={styles.resultTitle}>
              {activeTab === "bookmarks"
                ? `Daftar Hafalan Saya (${displayedList.length})`
                : `Daftar Kosakata (${posFilter ? displayedList.length : total})`}
            </div>
          </div>

          {/* Daftar Kartu Kosakata */}
          {loading && activeTab === "all" ? (
            <div style={styles.emptyBox}>Memuat kosakata...</div>
          ) : displayedList.length === 0 ? (
            <div style={styles.emptyBox}>
              {activeTab === "bookmarks"
                ? "Belum ada kosakata di daftar hafalan yang sesuai filter ini."
                : posFilter
                ? "Belum ada kosakata dengan golongan tersebut di halaman ini. Coba reset filter atau pindah halaman."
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

          {/* Pagination Bar Modern */}
          {activeTab === "all" && total > limit && (
            <div style={styles.paginationCard}>
              <div style={styles.pageInfo}>
                Menampilkan halaman <strong>{page}</strong> dari <strong>{totalPages}</strong> (Total{" "}
                {total} kata)
              </div>

              <div style={styles.paginationControls}>
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => handlePageChange(page - 1)}
                  className="btn-press"
                  style={{
                    ...styles.navArrowBtn,
                    opacity: page <= 1 ? 0.45 : 1,
                    cursor: page <= 1 ? "not-allowed" : "pointer",
                  }}
                >
                  ← Sebelumnya
                </button>

                <div style={styles.pageNumbersGroup}>
                  {pageNumbers.map((num, idx) =>
                    num === "..." ? (
                      <span key={`dots-${idx}`} style={styles.ellipsis}>
                        •••
                      </span>
                    ) : (
                      <button
                        key={num}
                        type="button"
                        onClick={() => handlePageChange(num)}
                        className="btn-press"
                        style={{
                          ...styles.pageNumberBtn,
                          backgroundColor: page === num ? "#4f46e5" : "#f8fafc",
                          color: page === num ? "#ffffff" : "#334155",
                          borderColor: page === num ? "#4f46e5" : "#e2e8f0",
                          boxShadow:
                            page === num ? "0 4px 10px rgba(79, 70, 229, 0.3)" : "none",
                        }}
                      >
                        {num}
                      </button>
                    )
                  )}
                </div>

                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => handlePageChange(page + 1)}
                  className="btn-press"
                  style={{
                    ...styles.navArrowBtn,
                    backgroundColor: page >= totalPages ? "#f1f5f9" : "#eef2ff",
                    color: page >= totalPages ? "#94a3b8" : "#4338ca",
                    borderColor: page >= totalPages ? "#e2e8f0" : "#c7d2fe",
                    cursor: page >= totalPages ? "not-allowed" : "pointer",
                  }}
                >
                  Berikutnya →
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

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
    maxWidth: "1200px",
    margin: "0 auto",
    padding: "24px 16px 48px",
  },
  topActionBar: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: "10px",
    marginBottom: "16px",
  },
  heroBanner: {
    background: "linear-gradient(135deg, #312e81 0%, #4f46e5 60%, #6366f1 100%)",
    borderRadius: "20px",
    padding: "28px 28px",
    color: "#ffffff",
    marginBottom: "24px",
    boxShadow: "0 12px 28px -8px rgba(79, 70, 229, 0.35)",
  },
  heroTop: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: "18px",
  },
  pillTag: {
    display: "inline-block",
    backgroundColor: "rgba(255,255,255,0.16)",
    padding: "4px 12px",
    borderRadius: "999px",
    fontSize: "11px",
    fontWeight: "700",
    letterSpacing: "0.05em",
    marginBottom: "8px",
  },
  heroTitle: {
    margin: "0 0 6px 0",
    fontSize: "26px",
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
    alignItems: "center",
    gap: "8px",
    flexWrap: "wrap",
    backgroundColor: "#ffffff",
    padding: "8px 10px",
    borderRadius: "16px",
    boxShadow: "0 8px 20px rgba(0,0,0,0.12)",
  },
  searchIcon: { fontSize: "16px", paddingLeft: "6px" },
  searchInput: {
    flex: 1,
    minWidth: "220px",
    border: "none",
    outline: "none",
    padding: "10px 8px",
    fontSize: "15px",
    color: "#0f172a",
    backgroundColor: "transparent",
  },
  clearBtn: {
    background: "#f1f5f9",
    border: "none",
    borderRadius: "50%",
    width: "26px",
    height: "26px",
    color: "#64748b",
    cursor: "pointer",
    fontSize: "12px",
    fontWeight: "700",
  },
  segmentedControl: {
    display: "inline-flex",
    backgroundColor: "#f1f5f9",
    padding: "4px",
    borderRadius: "12px",
    gap: "4px",
  },
  segmentBtn: {
    border: "none",
    borderRadius: "9px",
    padding: "8px 14px",
    fontSize: "12px",
    fontWeight: "700",
    cursor: "pointer",
    transition: "all 0.18s ease",
    whiteSpace: "nowrap",
  },
  mainLayout: {
    display: "flex",
    alignItems: "flex-start",
    gap: "24px",
    flexWrap: "wrap",
  },
  sidebar: {
    width: "270px",
    flexShrink: 0,
    position: "sticky",
    top: "76px",
  },
  sidebarCard: {
    backgroundColor: "#ffffff",
    border: "1px solid #e2e8f0",
    borderRadius: "18px",
    padding: "18px",
    boxShadow: "0 4px 14px rgba(15, 23, 42, 0.03)",
  },
  sidebarTopBar: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    paddingBottom: "12px",
    marginBottom: "12px",
    borderBottom: "1px solid #f1f5f9",
  },
  sidebarTopTitle: {
    fontSize: "14px",
    fontWeight: "800",
    color: "#0f172a",
  },
  closeSidebarBtn: {
    backgroundColor: "#f1f5f9",
    border: "none",
    borderRadius: "8px",
    width: "28px",
    height: "28px",
    fontSize: "13px",
    fontWeight: "700",
    color: "#475569",
    cursor: "pointer",
  },
  sidebarSection: {
    display: "flex",
    flexDirection: "column",
    gap: "6px",
  },
  sidebarHeaderRow: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: "4px",
  },
  sidebarHeading: {
    fontSize: "11px",
    fontWeight: "800",
    letterSpacing: "0.06em",
    color: "#94a3b8",
    marginBottom: "4px",
  },
  resetLink: {
    background: "none",
    border: "none",
    color: "#e11d48",
    fontSize: "11px",
    fontWeight: "700",
    cursor: "pointer",
    padding: 0,
  },
  sidebarList: {
    display: "flex",
    flexDirection: "column",
    gap: "4px",
  },
  sidebarItem: {
    width: "100%",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    border: "none",
    borderRadius: "10px",
    padding: "9px 12px",
    fontSize: "13px",
    textAlign: "left",
    cursor: "pointer",
    transition: "all 0.15s ease",
  },
  countBadge: {
    fontSize: "11px",
    fontWeight: "700",
    backgroundColor: "#f1f5f9",
    color: "#475569",
    padding: "2px 8px",
    borderRadius: "999px",
  },
  sidebarDivider: {
    height: "1px",
    backgroundColor: "#f1f5f9",
    margin: "14px 0",
  },
  jlptGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(3, 1fr)",
    gap: "6px",
  },
  jlptMiniBtn: {
    padding: "7px 4px",
    border: "1px solid",
    borderRadius: "8px",
    fontSize: "12px",
    fontWeight: "700",
    cursor: "pointer",
    transition: "all 0.15s ease",
  },
  sidebarFlashcardBtn: {
    width: "100%",
    padding: "10px 12px",
    backgroundColor: "#4f46e5",
    color: "#ffffff",
    border: "none",
    borderRadius: "10px",
    fontSize: "13px",
    fontWeight: "700",
    cursor: "pointer",
  },
  contentArea: {
    flex: 1,
    minWidth: "300px",
  },
  wotdBanner: {
    background: "linear-gradient(135deg, #fff1f2 0%, #ffe4e6 100%)",
    border: "1px solid #fecdd3",
    borderRadius: "16px",
    padding: "14px 20px",
    marginBottom: "18px",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "12px",
  },
  wotdBadge: {
    fontSize: "10px",
    fontWeight: "800",
    color: "#be123c",
    letterSpacing: "0.05em",
  },
  wotdWord: {
    fontSize: "20px",
    fontWeight: "800",
    color: "#881337",
    marginTop: "2px",
  },
  wotdKana: {
    fontSize: "13px",
    fontWeight: "600",
    color: "#9f1239",
  },
  wotdMeaning: {
    fontSize: "14px",
    fontWeight: "700",
    color: "#881337",
    backgroundColor: "rgba(255,255,255,0.65)",
    padding: "6px 14px",
    borderRadius: "999px",
  },
  resultHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "10px",
    marginBottom: "14px",
  },
  toggleSidebarBtn: {
    padding: "8px 14px",
    border: "1px solid",
    borderRadius: "10px",
    fontSize: "12px",
    fontWeight: "700",
    cursor: "pointer",
    transition: "all 0.15s ease",
  },
  resultTitle: {
    fontSize: "16px",
    fontWeight: "800",
    color: "#0f172a",
  },
  activeFiltersRow: {
    display: "flex",
    gap: "6px",
    flexWrap: "wrap",
  },
  activeTag: {
    fontSize: "11px",
    fontWeight: "700",
    backgroundColor: "#eef2ff",
    color: "#4338ca",
    padding: "4px 12px",
    borderRadius: "999px",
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
  paginationCard: {
    marginTop: "24px",
    backgroundColor: "#ffffff",
    border: "1px solid #e2e8f0",
    borderRadius: "16px",
    padding: "16px 20px",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "12px",
    boxShadow: "0 2px 8px rgba(15, 23, 42, 0.03)",
  },
  pageInfo: { fontSize: "13px", color: "#64748b" },
  paginationControls: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    flexWrap: "wrap",
    gap: "8px",
  },
  navArrowBtn: {
    padding: "9px 16px",
    backgroundColor: "#f8fafc",
    color: "#334155",
    border: "1px solid #cbd5e1",
    borderRadius: "10px",
    fontWeight: "700",
    fontSize: "13px",
    transition: "all 0.15s ease",
  },
  pageNumbersGroup: { display: "flex", alignItems: "center", gap: "6px" },
  pageNumberBtn: {
    minWidth: "36px",
    height: "36px",
    padding: "0 10px",
    border: "1px solid",
    borderRadius: "10px",
    fontWeight: "700",
    fontSize: "13px",
    cursor: "pointer",
    transition: "all 0.15s ease",
  },
  ellipsis: {
    color: "#94a3b8",
    fontSize: "12px",
    padding: "0 4px",
    letterSpacing: "1px",
  },
};