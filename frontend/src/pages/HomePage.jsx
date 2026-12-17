import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import * as wanakana from "wanakana";
import {
  searchWords,
  getUserBookmarks,
  toggleBookmark,
  getSavedUser,
  getKanjiIndex,
  getWordsByKanji,
} from "../api";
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
  const [showFlashHint, setShowFlashHint] = useState(false);
  const [kanjiIndex, setKanjiIndex] = useState([]);
  const [kanjiLoading, setKanjiLoading] = useState(false);
  const [selectedKanji, setSelectedKanji] = useState(null);
  const [kanjiWords, setKanjiWords] = useState([]);
  const [kanjiWordsLoading, setKanjiWordsLoading] = useState(false);
  const [showSidebar, setShowSidebar] = useState(
    () => typeof window !== "undefined" && window.innerWidth >= 1024
  );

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
      if (err.status === 401) {
        alert("Sesi kamu sudah berakhir. Silakan login lagi.");
        navigate("/login");
        return;
      }
      alert(err.message);
    }
  };

  const handleOpenFlashcard = () => {
    if (!user) {
      navigate("/login");
      return;
    }
    if (bookmarkedWords.length === 0) {
      setShowFlashHint((prev) => !prev);
      return;
    }
    setShowFlashcard(true);
  };

  const openKanjiIndex = async () => {
    setActiveTab("kanji");
    setSelectedKanji(null);
    if (kanjiIndex.length > 0 || kanjiLoading) return;

    setKanjiLoading(true);
    try {
      const data = await getKanjiIndex();
      setKanjiIndex(data.items || []);
    } catch (err) {
      alert(err.message);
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
      alert(err.message);
    } finally {
      setKanjiWordsLoading(false);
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
    <div className="page">
      {/* Baris aksi atas: toggle filter + chip filter aktif */}
      <div className="toolbar">
        <button
          type="button"
          onClick={() => setShowSidebar((prev) => !prev)}
          className={`btn btn--sm ${showSidebar ? "btn--soft" : "btn--dark"}`}
        >
          {showSidebar ? "◀ Sembunyikan Filter" : "☰ Buka Menu Filter"}
        </button>

        {(jlpt || posFilter) && (
          <div className="chip-row">
            {jlpt && (
              <span className="chip">
                JLPT {jlpt}
                <button type="button" onClick={() => setJlpt("")} title="Hapus filter level">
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
          </div>
        )}
      </div>

      {/* Hero */}
      <section className="hero animate-rise">
        <span className="hero__eyebrow">🇯🇵 Platform Belajar Bahasa Jepang</span>
        <h1 className="hero__title">
          {user ? `Selamat belajar kembali, ${user.username}!` : "Kuasai kosakata Jepang lebih cepat"}
        </h1>
        <p className="hero__desc">
          Cari arti kata, pelajari urutan goresan kanji, dengarkan audio asli, dan latih hafalanmu.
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
            onChange={(e) => {
              const rawVal = e.target.value;
              const finalVal = autoKana
                ? wanakana.toHiragana(rawVal, { IMEMode: true })
                : rawVal;
              setActiveTab("all");
              setQuery(finalVal);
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
                  onClick={() => setActiveTab("all")}
                  className={`side-item${activeTab === "all" ? " is-active" : ""}`}
                >
                  <span>📚 Semua Kosakata</span>
                  <span className="side-count">{total}</span>
                </button>

                {user && (
                  <button
                    type="button"
                    onClick={() => setActiveTab("bookmarks")}
                    className={`side-item${activeTab === "bookmarks" ? " is-star" : ""}`}
                  >
                    <span>★ Hafalan Saya</span>
                    <span className="side-count">{bookmarkedIds.size}</span>
                  </button>
                )}

                <button type="button" onClick={handleOpenFlashcard} className="side-item">
                  <span>🎴 Mode Flashcard</span>
                  <span className="side-count">{bookmarkedWords.length}</span>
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

                {showFlashHint && bookmarkedWords.length === 0 && (
                  <p className="side-note">
                    {user
                      ? "Belum ada kartu. Simpan dulu beberapa kata dengan tombol ☆ Simpan Kata."
                      : "Login dulu, lalu simpan kata untuk membuat kartu latihan."}
                  </p>
                )}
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

                {POS_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setPosFilter(cat.id)}
                    className={`side-item${posFilter === cat.id ? " is-active" : ""}`}
                  >
                    <span>
                      <span aria-hidden="true">{cat.icon}</span>
                      {cat.label}
                    </span>
                  </button>
                ))}
              </div>

              <div className="side-divider" />

              <div className="side-block">
                <div className="side-label">Level JLPT</div>
                <div className="jlpt-grid">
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
                        className={`jlpt-btn${active ? " is-active" : ""}`}
                        title={lvl.desc}
                      >
                        {lvl.code === "" ? "Semua" : lvl.code}
                      </button>
                    );
                  })}
                </div>
              </div>

              {user && bookmarkedWords.length > 0 && (
                <>
                  <div className="side-divider" />
                  <button
                    type="button"
                    onClick={handleOpenFlashcard}
                    className="btn btn--primary side-cta"
                  >
                    🎴 Mulai Kuis ({bookmarkedWords.length})
                  </button>
                </>
              )}
            </div>
          </aside>
        )}

        <section className="content">
          {activeTab === "kanji" ? (
            <div className="kanji-panel animate-rise">
              <div className="kanji-panel__head">
                <div>
                  <h2 className="kanji-panel__title">漢 Kelompok Kanji</h2>
                  <p className="kanji-panel__desc">
                    Pilih kanji untuk melihat semua kosakata yang memuat karakter tersebut.
                  </p>
                </div>
                <span className="chip">
                  {kanjiIndex.length} kanji · {total} kata
                </span>
              </div>

              {kanjiLoading ? (
                <div className="empty">Memuat daftar kanji...</div>
              ) : kanjiIndex.length === 0 ? (
                <div className="empty">
                  <div className="empty__icon">漢</div>
                  Belum ada kosakata berkanji di database.
                </div>
              ) : (
                <div className="kanji-grid">
                  {kanjiIndex.map((item) => (
                    <button
                      key={item.kanji}
                      type="button"
                      onClick={() => openKanjiDetail(item.kanji)}
                      className={`kanji-chip${
                        selectedKanji === item.kanji ? " is-active" : ""
                      }`}
                      title={`${item.count} kosakata memuat kanji ${item.kanji}`}
                    >
                      <span className="kanji-chip__char">{item.kanji}</span>
                      <span className="kanji-chip__count">{item.count}</span>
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

            <div className="list-head">
              <h2 className="list-title">
                {activeTab === "bookmarks"
                  ? `Daftar Hafalan Saya (${displayedList.length})`
                  : `Daftar Kosakata (${posFilter ? displayedList.length : total})`}
              </h2>
              {!loading && displayedList.length > 0 && (
                <span className="list-sub">
                  {posFilter
                    ? "disaring dari halaman ini"
                    : activeTab === "all"
                    ? `halaman ${page} · ${limit} kata per halaman`
                    : "kosakata yang kamu simpan"}
                </span>
              )}
            </div>

            {loading && activeTab === "all" ? (
              Array.from({ length: 3 }).map((_, i) => (
                <div className="skeleton" key={i}>
                  <div className="sk-line sk-line--sm" />
                  <div className="sk-line sk-line--lg" />
                  <div className="sk-line" />
                </div>
              ))
            ) : displayedList.length === 0 ? (
              <div className="empty">
                <div className="empty__icon">🔎</div>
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

            {activeTab === "all" && total > limit && displayedList.length > 0 && (
              <div className="pager">
                <div className="pager__info">
                  Menampilkan halaman <strong>{page}</strong> dari <strong>{totalPages}</strong> ·{" "}
                  {total} kata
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
            )}
            </>
          )}
        </section>
      </div>

      {showFlashcard && (
        <FlashcardModal words={bookmarkedWords} onClose={() => setShowFlashcard(false)} />
      )}
    </div>
  );
}
