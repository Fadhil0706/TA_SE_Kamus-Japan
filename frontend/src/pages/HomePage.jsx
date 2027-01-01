import { toast } from "sonner";
import { useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import * as wanakana from "wanakana";
import {
  searchWords,
  getUserBookmarks,
  toggleBookmark,
  getSavedUser,
  getKanjiIndex,
  getWordsByKanji,
  submitQuizSession,
} from "../api";
import WordCard from "../components/WordCard";
import QuizModal from "../components/QuizModal";
import StatsPanel from "./StatsPanel";

const JLPT_LEVELS = [
  { code: "", label: "Semua Level", desc: "Seluruh kamus" },
  { code: "N5", label: "JLPT N5", desc: "Pemula Dasar" },
  { code: "N4", label: "JLPT N4", desc: "Dasar Lanjutan" },
  { code: "N3", label: "JLPT N3", desc: "Menengah" },
  { code: "N2", label: "JLPT N2", desc: "Menengah Atas" },
  { code: "N1", label: "JLPT N1", desc: "Mahir" },
];

const POS_CATEGORIES = [
  { id: "", label: "Semua Jenis", icon: "✨" },
  { id: "noun", label: "Kata Benda", icon: "📦" },
  { id: "adj-i", label: "Kata Sifat - i", icon: "🎨" },
  { id: "adj-na", label: "Kata Sifat - na", icon: "🏷️" },
  { id: "verb-1", label: "Kata Kerja Gol. 1", icon: "1️⃣" },
  { id: "verb-2", label: "Kata Kerja Gol. 2", icon: "2️⃣" },
  { id: "verb-3", label: "Kata Kerja Gol. 3", icon: "3️⃣" },
  { id: "jidoshi", label: "Jidoshi (Intransitif)", icon: "🔄" },
  { id: "tadoshi", label: "Tadoshi (Transitif)", icon: "🎯" },
];

const SORT_OPTIONS = [
  { id: "newest", label: "Terbaru" },
  { id: "az", label: "A–Z (romaji)" },
  { id: "level", label: "Level JLPT" },
  { id: "strokes", label: "Jumlah goresan" },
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
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [autoKana, setAutoKana] = useState(false);
  const [jlpt, setJlpt] = useState("");
  const [posFilter, setPosFilter] = useState("");
  const [sortBy, setSortBy] = useState("newest");
  const [strokesMin, setStrokesMin] = useState("");
  const [strokesMax, setStrokesMax] = useState("");
  const [activeTab, setActiveTab] = useState("all");

  const [words, setWords] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);

  const [bookmarkedIds, setBookmarkedIds] = useState(new Set());
  const [bookmarkedWords, setBookmarkedWords] = useState([]);

  const [kanjiIndex, setKanjiIndex] = useState([]);
  const [kanjiLoading, setKanjiLoading] = useState(false);
  const [kanjiQuery, setKanjiQuery] = useState("");
  const [kanjiLevel, setKanjiLevel] = useState("");
  const [selectedKanji, setSelectedKanji] = useState(null);
  const [kanjiWords, setKanjiWords] = useState([]);
  const [kanjiWordsLoading, setKanjiWordsLoading] = useState(false);

  const [showQuiz, setShowQuiz] = useState(false);
  const [showSidebar, setShowSidebar] = useState(
    () => typeof window !== "undefined" && window.innerWidth >= 1024
  );

  const limit = 15;

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query);
    }, 350);
    return () => clearTimeout(timer);
  }, [query]);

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
          part_of_speech: "",
          examples: [],
        }))
      );
    } catch {
      // Token berakhir: biarkan daftar kosong
    }
  }, [user]);

  const loadWords = useCallback(async () => {
    setLoading(true);
    try {
      const data = await searchWords({
        q: debouncedQuery,
        jlpt,
        pos: posFilter,
        sort: sortBy,
        strokesMin: strokesMin ? Number(strokesMin) : null,
        strokesMax: strokesMax ? Number(strokesMax) : null,
        page,
        limit,
      });
      setWords(data.items);
      setTotal(data.total);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [debouncedQuery, jlpt, posFilter, sortBy, strokesMin, strokesMax, page]);

  useEffect(() => {
    if (activeTab === "all" || activeTab === "jlpt") {
      loadWords();
    }
  }, [loadWords, activeTab]);

  useEffect(() => {
    loadBookmarks();
  }, [loadBookmarks]);

  const openAll = () => {
    setActiveTab("all");
    setJlpt("");
    setPage(1);
  };

  const openJlpt = (level) => {
    if (!level) {
      openAll();
      return;
    }
    setActiveTab("jlpt");
    setJlpt(level);
    setPage(1);
  };

  const openBookmarks = () => {
    setActiveTab("bookmarks");
    setPage(1);
  };

  const openStats = () => setActiveTab("stats");

  const kanjiTersaring = useMemo(() => {
    const q = kanjiQuery.trim().toLowerCase();
    const urutanLevel = { N5: 0, N4: 1, N3: 2, N2: 3, N1: 4, Umum: 5 };

    return kanjiIndex
      .filter((item) => {
        const levelItem = item.jlpt_level || "Umum";
        if (kanjiLevel && levelItem !== kanjiLevel) return false;
        if (!q) return true;

        const bacaan = [...(item.onyomi || []), ...(item.kunyomi || [])];
        const romaji = bacaan.map((b) => wanakana.toRomaji(String(b).replace(/-/g, "")));
        const kolom = [item.kanji, item.arti || "", ...bacaan, ...romaji];
        return kolom.some((teks) => String(teks).toLowerCase().includes(q));
      })
      .sort(
        (a, b) =>
          (urutanLevel[a.jlpt_level || "Umum"] ?? 5) - (urutanLevel[b.jlpt_level || "Umum"] ?? 5) ||
          (a.stroke_count ?? 99) - (b.stroke_count ?? 99) ||
          (b.count ?? 0) - (a.count ?? 0) ||
          a.kanji.codePointAt(0) - b.kanji.codePointAt(0)
      );
  }, [kanjiIndex, kanjiQuery, kanjiLevel]);

  const openKanjiIndex = async () => {
    setActiveTab("kanji");
    setSelectedKanji(null);
    if (kanjiIndex.length > 0 || kanjiLoading) return;

    setKanjiLoading(true);
    try {
      const data = await getKanjiIndex();
      setKanjiIndex(data.items || []);
    } catch (err) {
      toast.error("Gagal memuat daftar kanji", { description: err.message });
    } finally {
      setKanjiLoading(false);
    }
  };

  const openKanjiDetail = async (kanjiChar) => {
    setActiveTab("kanji-detail");
    setSelectedKanji(kanjiChar);
    setKanjiWordsLoading(true);
    setKanjiWords([]);
    try {
      const data = await getWordsByKanji(kanjiChar);
      setKanjiWords(data.items || []);
    } catch (err) {
      toast.error("Gagal memuat kosakata kanji", { description: err.message });
    } finally {
      setKanjiWordsLoading(false);
    }
  };

  const openQuiz = () => {
    if (!user) {
      navigate("/login");
      return;
    }
    if (bookmarkedWords.length === 0) {
      toast.info("Belum ada kata tersimpan", {
        description: "Simpan dulu beberapa kata dengan tombol ☆ Simpan Kata, lalu kuis bisa dimulai.",
      });
      return;
    }
    setShowQuiz(true);
  };

  const handleToggleBookmark = async (wordId) => {
    if (!user) {
      navigate("/login");
      return;
    }
    try {
      await toggleBookmark(wordId);
      await loadBookmarks();
    } catch (err) {
      if (err.status === 401) {
        toast.error("Sesi kamu sudah berakhir", { description: "Silakan login lagi." });
        navigate("/login");
        return;
      }
      toast.error("Gagal menyimpan kata", { description: err.message });
    }
  };

  const handlePageChange = (newPage) => {
    setPage(newPage);
    window.scrollTo({ top: 280, behavior: "smooth" });
  };

  const resetFilters = () => {
    setPosFilter("");
    setSortBy("newest");
    setStrokesMin("");
    setStrokesMax("");
    if (activeTab === "jlpt") setActiveTab("all");
    setJlpt("");
    setPage(1);
  };

  const displayedList = activeTab === "bookmarks" ? bookmarkedWords : words;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const pageNumbers = getPageNumbers(page, totalPages);
  const wordOfTheDay = words.length > 0 ? words[0] : null;
  const activeJlptLabel = useMemo(
    () => JLPT_LEVELS.find((level) => level.code === jlpt)?.label || "JLPT",
    [jlpt]
  );
  const bookmarkedForLevel = bookmarkedWords.filter((word) => word.jlpt_level === jlpt).length;
  const hasActiveFilter = Boolean(posFilter || sortBy !== "newest" || strokesMin || strokesMax);

  const renderPager = () =>
    total > limit &&
    displayedList.length > 0 && (
      <div className="pager">
        <div className="pager__info">
          Halaman <strong>{page}</strong> dari <strong>{totalPages}</strong> · {total} kata
        </div>
        <div className="pager__controls">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => handlePageChange(page - 1)}
            className="pager__arrow"
          >
            ← Sebelumnya
          </button>
          {pageNumbers.map((num, idx) =>
            num === "..." ? (
              <span key={`dots-${idx}`} className="dots">
                •••
              </span>
            ) : (
              <button
                key={num}
                type="button"
                onClick={() => handlePageChange(num)}
                className={`page-btn${page === num ? " is-active" : ""}`}
              >
                {num}
              </button>
            )
          )}
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => handlePageChange(page + 1)}
            className="pager__arrow"
          >
            Berikutnya →
          </button>
        </div>
      </div>
    );

  const renderWordList = () => {
    if (loading) {
      return Array.from({ length: 3 }).map((_, i) => (
        <div className="skeleton" key={i}>
          <div className="sk-line sk-line--sm" />
          <div className="sk-line sk-line--lg" />
          <div className="sk-line" />
        </div>
      ));
    }

    if (displayedList.length === 0) {
      return (
        <div className="empty">
          <div className="empty__icon">🔎</div>
          {activeTab === "bookmarks"
            ? "Belum ada kosakata di daftar hafalan."
            : "Tidak ada kosakata yang cocok dengan filter ini. Coba longgarkan filter."}
        </div>
      );
    }

    return displayedList.map((word) => (
      <WordCard
        key={word.id}
        word={word}
        isBookmarked={bookmarkedIds.has(word.id)}
        onToggleBookmark={handleToggleBookmark}
        isLoggedIn={Boolean(user)}
        onLihatKelompok={openKanjiDetail}
      />
    ));
  };

  return (
    <div className="page">
      <div className="toolbar">
        <button
          type="button"
          onClick={() => setShowSidebar((prev) => !prev)}
          className={`btn btn--sm ${showSidebar ? "btn--secondary" : "btn--primary"}`}
        >
          {showSidebar ? "◀ Sembunyikan Filter" : "☰ Menu Filter"}
        </button>

        <div className="chip-row">
          {jlpt && (
            <span className="chip">
              JLPT {jlpt}
              <button type="button" onClick={openAll} title="Hapus filter level">
                ✕
              </button>
            </span>
          )}
          {posFilter && (
            <span className="chip">
              {POS_CATEGORIES.find((c) => c.id === posFilter)?.label}
              <button type="button" onClick={() => setPosFilter("")} title="Hapus filter jenis">
                ✕
              </button>
            </span>
          )}
          {strokesMin && (
            <span className="chip">
              ≥ {strokesMin} goresan
              <button type="button" onClick={() => setStrokesMin("")}>
                ✕
              </button>
            </span>
          )}
          {strokesMax && (
            <span className="chip">
              ≤ {strokesMax} goresan
              <button type="button" onClick={() => setStrokesMax("")}>
                ✕
              </button>
            </span>
          )}
        </div>
      </div>

      <section className="hero animate-rise">
        <span className="hero__eyebrow">🇯🇵 Platform Kamus Bahasa Jepang</span>
        <h1 className="hero__title">
          {user ? `Selamat belajar kembali, ${user.username}!` : "Kuasai kosakata Jepang lebih cepat"}
        </h1>
        <p className="hero__desc">
          Cari arti kata, pelajari urutan goresan kanji, dengarkan audio asli, dan ukur kemajuan
          hafalanmu lewat kuis.
        </p>

        <div className="search">
          <span className="search__icon">🔍</span>
          <input
            type="text"
            placeholder={
              autoKana
                ? "Mode Hiragana aktif (ketik: taberu → たべる)..."
                : "Cari kanji, hiragana, romaji, atau arti Indonesia..."
            }
            value={query}
            onChange={(event) => {
              const rawValue = event.target.value;
              const value = autoKana ? wanakana.toHiragana(rawValue, { IMEMode: true }) : rawValue;
              setActiveTab("all");
              setQuery(value);
              setPage(1);
            }}
            className="search__input"
            aria-label="Cari kosakata"
          />

          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="search__clear"
              title="Hapus pencarian"
            >
              ✕
            </button>
          )}

          <div className="segmented" role="group" aria-label="Mode Ketik">
            <button
              type="button"
              onClick={() => {
                if (autoKana) {
                  setAutoKana(false);
                  setQuery("");
                }
              }}
              className={`segmented__btn${!autoKana ? " is-active" : ""}`}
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
              className={`segmented__btn${autoKana ? " is-active" : ""}`}
            >
              あ Hiragana
            </button>
          </div>
        </div>
      </section>

      <div className="shell">
        {showSidebar && (
          <aside className="sidebar">
            <div className="sidebar__card">
              <div className="sidebar__top">
                <span className="sidebar__top-title">☰ Panel Filter</span>
                <button
                  type="button"
                  onClick={() => setShowSidebar(false)}
                  className="icon-btn"
                  title="Sembunyikan menu"
                >
                  ✕
                </button>
              </div>

              <div className="side-block">
                <div className="side-label">Menu Kamus</div>
                <button
                  type="button"
                  onClick={openAll}
                  className={`side-item${activeTab === "all" ? " is-active" : ""}`}
                >
                  <span>📚 Semua Kosakata</span>
                  <span className="side-count">{total}</span>
                </button>

                {user && (
                  <button
                    type="button"
                    onClick={openBookmarks}
                    className={`side-item${activeTab === "bookmarks" ? " is-star" : ""}`}
                  >
                    <span>★ Hafalan Saya</span>
                    <span className="side-count">{bookmarkedIds.size}</span>
                  </button>
                )}

                <button type="button" onClick={openQuiz} className="side-item">
                  <span>🎯 Mulai Kuis</span>
                  <span className="side-count">{bookmarkedWords.length}</span>
                </button>

                <button
                  type="button"
                  onClick={openStats}
                  className={`side-item${activeTab === "stats" ? " is-active" : ""}`}
                >
                  <span>📊 Statistik Hafalan</span>
                </button>

                <button
                  type="button"
                  onClick={openKanjiIndex}
                  className={`side-item${
                    activeTab === "kanji" || activeTab === "kanji-detail" ? " is-active" : ""
                  }`}
                >
                  <span>漢 Kelompok Kanji</span>
                  <span className="side-count">{kanjiIndex.length || "—"}</span>
                </button>
              </div>

              <div className="side-divider" />

              <div className="side-block">
                <div className="side-label">
                  <span>Jenis Kosakata</span>
                  {posFilter && (
                    <button type="button" onClick={() => setPosFilter("")} className="side-reset">
                      Reset
                    </button>
                  )}
                </div>
                {POS_CATEGORIES.map((category) => (
                  <button
                    key={category.id}
                    type="button"
                    onClick={() => {
                      setPosFilter(category.id);
                      setActiveTab((prev) => (prev === "stats" ? "all" : prev));
                      setPage(1);
                    }}
                    className={`side-item${posFilter === category.id ? " is-active" : ""}`}
                  >
                    <span>
                      <span aria-hidden="true">{category.icon}</span>
                      {category.label}
                    </span>
                  </button>
                ))}
              </div>

              <div className="side-divider" />

              <div className="side-block">
                <div className="side-label">Level JLPT</div>
                <div className="jlpt-grid">
                  {JLPT_LEVELS.map((level) => {
                    const active =
                      (level.code === "" && activeTab === "all") ||
                      (level.code !== "" && activeTab === "jlpt" && jlpt === level.code);
                    return (
                      <button
                        key={level.code}
                        type="button"
                        onClick={() => openJlpt(level.code)}
                        className={`jlpt-btn${active ? " is-active" : ""}`}
                        title={level.desc}
                      >
                        {level.code === "" ? "Semua" : level.code}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="side-divider" />

              <div className="side-block">
                <div className="side-label">
                  <span>Pencarian Lanjutan</span>
                  {hasActiveFilter && (
                    <button type="button" onClick={resetFilters} className="side-reset">
                      Reset
                    </button>
                  )}
                </div>

                <select
                  value={sortBy}
                  onChange={(event) => {
                    setSortBy(event.target.value);
                    setPage(1);
                  }}
                  className="select side-select"
                  aria-label="Urutan hasil"
                >
                  {SORT_OPTIONS.map((option) => (
                    <option key={option.id} value={option.id}>
                      Urut: {option.label}
                    </option>
                  ))}
                </select>

                <div className="range-row">
                  <select
                    value={strokesMin}
                    onChange={(event) => {
                      setStrokesMin(event.target.value);
                      setPage(1);
                    }}
                    className="select side-select"
                    aria-label="Goresan minimal"
                  >
                    <option value="">Goresan min</option>
                    {Array.from({ length: 20 }, (_, i) => i + 1).map((value) => (
                      <option key={value} value={value}>
                        ≥ {value}
                      </option>
                    ))}
                  </select>

                  <select
                    value={strokesMax}
                    onChange={(event) => {
                      setStrokesMax(event.target.value);
                      setPage(1);
                    }}
                    className="select side-select"
                    aria-label="Goresan maksimal"
                  >
                    <option value="">Goresan maks</option>
                    {Array.from({ length: 20 }, (_, i) => i + 1).map((value) => (
                      <option key={value} value={value}>
                        ≤ {value}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </aside>
        )}

        <section className="content">
          {activeTab === "stats" ? (
            <StatsPanel />
          ) : activeTab === "kanji" ? (
            <div className="kanji-panel animate-rise">
              <div className="kanji-head">
                <button
                  type="button"
                  className="kanji-head__back"
                  onClick={() => setActiveTab("all")}
                  aria-label="Kembali ke daftar kosakata"
                >
                  ←
                </button>
                <h2 className="kanji-head__title">Daftar Kanji (漢字一覧)</h2>
              </div>

              <div className="kanji-search">
                <span className="kanji-search__icon" aria-hidden="true">
                  🔍
                </span>
                <input
                  type="text"
                  className="input kanji-search__input"
                  placeholder="Cari kanji, cara baca, arti..."
                  value={kanjiQuery}
                  onChange={(e) => setKanjiQuery(e.target.value)}
                  aria-label="Cari kanji, cara baca, arti"
                />
              </div>

              <div className="kanji-levels" role="group" aria-label="Filter level JLPT kanji">
                {["", "N5", "N4", "N3", "N2", "N1"].map((lvl) => (
                  <button
                    key={lvl || "semua"}
                    type="button"
                    className={`kanji-level-chip${kanjiLevel === lvl ? " is-active" : ""}`}
                    onClick={() => setKanjiLevel(lvl)}
                    aria-pressed={kanjiLevel === lvl}
                  >
                    {lvl || "Semua"}
                  </button>
                ))}
              </div>

              <p className="kanji-count">{kanjiTersaring.length} Kanji ditemukan</p>

              {kanjiLoading ? (
                <div className="empty">Memuat daftar kanji...</div>
              ) : kanjiIndex.length === 0 ? (
                <div className="empty">
                  <div className="empty__icon">漢</div>
                  Belum ada kosakata berkanji di database.
                </div>
              ) : kanjiTersaring.length === 0 ? (
                <div className="empty">
                  <div className="empty__icon">🔎</div>
                  Tidak ada kanji yang cocok. Coba kata kunci atau level lain.
                </div>
              ) : (
                <div className="kanji-list">
                  {kanjiTersaring.map((item) => (
                    <button
                      key={item.kanji}
                      type="button"
                      className="kanji-card"
                      onClick={() => openKanjiDetail(item.kanji)}
                      title={`${item.count} kosakata memuat kanji ${item.kanji}`}
                    >
                      <span className="kanji-card__char">{item.kanji}</span>
                      <span className="kanji-card__body">
                        <span className="kanji-card__arti">{item.arti || "—"}</span>
                        <span className="kanji-card__read">
                          <b>Onyomi:</b> {item.onyomi?.length ? item.onyomi.join("、") : "—"}
                        </span>
                        <span className="kanji-card__read">
                          <b>Kunyomi:</b> {item.kunyomi?.length ? item.kunyomi.join("、") : "—"}
                        </span>
                      </span>
                      {item.jlpt_level && item.jlpt_level !== "Umum" && (
                        <span className="kanji-card__badge">{item.jlpt_level}</span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : activeTab === "kanji-detail" ? (
            <>
              <div className="kanji-detail__head">
                <div className="kanji-detail__title">
                  <span className="kanji-detail__char">{selectedKanji}</span>
                  <span>
                    {kanjiWords.length} kosakata memuat kanji ini
                    <span style={{ display: "block", fontWeight: 500, color: "var(--ink-400)" }}>
                      klik kanji pada kartu untuk melihat urutan goresan
                    </span>
                  </span>
                </div>
                <button type="button" onClick={openKanjiIndex} className="btn btn--sm">
                  ← Semua kanji
                </button>
              </div>

              {kanjiWordsLoading ? (
                Array.from({ length: 2 }).map((_, i) => (
                  <div className="skeleton" key={i}>
                    <div className="sk-line sk-line--sm" />
                    <div className="sk-line sk-line--lg" />
                    <div className="sk-line" />
                  </div>
                ))
              ) : kanjiWords.length === 0 ? (
                <div className="empty">
                  <div className="empty__icon">🔎</div>
                  Tidak ada kosakata untuk kanji ini.
                </div>
              ) : (
                kanjiWords.map((word) => (
                  <WordCard
                    key={word.id}
                    word={word}
                    isBookmarked={bookmarkedIds.has(word.id)}
                    onToggleBookmark={handleToggleBookmark}
                    isLoggedIn={Boolean(user)}
                    onLihatKelompok={openKanjiDetail}
                  />
                ))
              )}
            </>
          ) : (
            <>
              {wordOfTheDay && !query && !posFilter && activeTab === "all" && (
                <div className="wotd">
                  <div>
                    <span className="wotd__label">✨ Kata Sorotan Hari Ini</span>
                    <div className="wotd__word">
                      {wordOfTheDay.kanji || wordOfTheDay.kana}
                      <span className="wotd__kana">({wordOfTheDay.kana})</span>
                    </div>
                  </div>
                  <div className="wotd__meaning">{wordOfTheDay.meaning_id}</div>
                </div>
              )}

              {activeTab === "jlpt" && (
                <div className="level-head">
                  <div>
                    <div className="level-head__title">{activeJlptLabel}</div>
                    <div className="level-head__desc">
                      {bookmarkedForLevel} dari {total} kata tersimpan di hafalanmu
                    </div>
                    <div className="level-head__bar">
                      <div
                        style={{
                          width: `${total ? Math.round((bookmarkedForLevel / total) * 100) : 0}%`,
                        }}
                      />
                    </div>
                  </div>
                  <button type="button" onClick={openQuiz} className="btn btn--primary btn--sm">
                    🎯 Kuis kata tersimpan
                  </button>
                </div>
              )}

              <div className="list-head">
                <h2 className="list-title">
                  {activeTab === "bookmarks"
                    ? `Hafalan Saya (${displayedList.length})`
                    : activeTab === "jlpt"
                    ? `Kosakata ${activeJlptLabel} (${total})`
                    : `Daftar Kosakata (${total})`}
                </h2>
                {!loading && displayedList.length > 0 && (
                  <span className="list-sub">
                    {activeTab === "all"
                      ? `halaman ${page} · ${limit} kata per halaman`
                      : activeTab === "jlpt"
                      ? "urut sesuai pilihanmu"
                      : "kosakata yang kamu simpan"}
                  </span>
                )}
              </div>

              {renderWordList()}

              {(activeTab === "all" || activeTab === "jlpt") && renderPager()}
            </>
          )}
        </section>
      </div>

      {showQuiz && (
        <QuizModal
          words={bookmarkedWords}
          jlptLevel={jlpt || null}
          onClose={() => setShowQuiz(false)}
          onSubmitSession={submitQuizSession}
        />
      )}
    </div>
  );
}