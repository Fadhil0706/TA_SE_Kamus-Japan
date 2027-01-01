import { toast } from "sonner";
import { useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import * as wanakana from "wanakana";
import {
  searchWords,
  getUserBookmarks,
  toggleBookmark,
  getSavedUser,
} from "../api";
import WordCard from "../components/WordCard";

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
  const [activeTab, setActiveTab] = useState("all");

  const [words, setWords] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);

  const [bookmarkedIds, setBookmarkedIds] = useState(new Set());
  const [bookmarkedWords, setBookmarkedWords] = useState([]);

  const limit = 15;

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query);
    }, 150);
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

  const loadWords = useCallback(async (signal) => {
    setLoading(true);
    try {
      const data = await searchWords({
        q: debouncedQuery,
        jlpt,
        pos: posFilter,
        page,
        limit,
        signal,
      });
      if (!signal.aborted) {
        setWords(data.items);
        setTotal(data.total);
      }
    } catch (err) {
      if (err.name !== "AbortError") {
        console.error(err);
        setWords([]);
        setTotal(0);
        toast.error("Pencarian gagal dimuat", { description: err.message });
      }
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, [debouncedQuery, jlpt, posFilter, page]);

  useEffect(() => {
    if (activeTab !== "all" && activeTab !== "jlpt") return undefined;

    const controller = new AbortController();
    queueMicrotask(() => {
      if (!controller.signal.aborted) loadWords(controller.signal);
    });
    return () => controller.abort();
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

  const openKanjiTable = (kanjiChar) => {
    navigate("/kana", { state: kanjiChar ? { kanjiChar } : null });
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
    if (activeTab === "jlpt") setActiveTab("all");
    setJlpt("");
    setPage(1);
  };

  const totalPages = Math.max(1, Math.ceil(total / limit));
  const pageNumbers = getPageNumbers(page, totalPages);
  const wordOfTheDay = words.length > 0 ? words[0] : null;
  const activeJlptLabel = useMemo(
    () => JLPT_LEVELS.find((level) => level.code === jlpt)?.label || "JLPT",
    [jlpt]
  );
  const bookmarkedForLevel = bookmarkedWords.filter((word) => word.jlpt_level === jlpt).length;
  const hasActiveFilter = Boolean((activeTab === "jlpt" && jlpt) || posFilter);

  const renderPager = () =>
    total > limit &&
    words.length > 0 && (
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

    if (words.length === 0) {
      return (
        <div className="empty">
          <div className="empty__icon">🔎</div>
          Tidak ada kosakata yang cocok dengan filter ini. Coba kata kunci atau filter lain.
        </div>
      );
    }

    return words.map((word) => (
      <WordCard
        key={word.id}
        word={word}
        isBookmarked={bookmarkedIds.has(word.id)}
        onToggleBookmark={handleToggleBookmark}
        isLoggedIn={Boolean(user)}
        onLihatKelompok={openKanjiTable}
      />
    ));
  };

  return (
    <div className="page">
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

        <section className="search-filters" aria-label="Filter pencarian">
          <div className="search-filter">
            <label className="search-filter__label" htmlFor="filter-word-type">
              Jenis Kosakata
            </label>
            <select
              id="filter-word-type"
              value={posFilter}
              onChange={(event) => {
                setPosFilter(event.target.value);
                setPage(1);
              }}
              className="select search-filter__select"
              aria-label="Filter jenis kosakata"
            >
              {POS_CATEGORIES.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.icon} {category.label}
                </option>
              ))}
            </select>
          </div>

          <div className="search-filter">
            <label className="search-filter__label" htmlFor="filter-jlpt-level">
              Level JLPT
            </label>
            <select
              id="filter-jlpt-level"
              value={activeTab === "jlpt" ? jlpt : ""}
              onChange={(event) => openJlpt(event.target.value)}
              className="select search-filter__select"
              aria-label="Filter level JLPT"
            >
              {JLPT_LEVELS.map((level) => (
                <option key={level.code} value={level.code}>
                  {level.label}
                </option>
              ))}
            </select>
          </div>

          {hasActiveFilter && (
            <button type="button" onClick={resetFilters} className="filter-reset">
              Reset filter
            </button>
          )}
        </section>
      </section>

      <div className="shell">
        <section className="content">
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
            </div>
          )}

          <div className="list-head">
            <h2 className="list-title">
              {activeTab === "jlpt"
                ? `Kosakata ${activeJlptLabel} (${total})`
                : `Daftar Kosakata (${total})`}
            </h2>
            {!loading && words.length > 0 && (
              <span className="list-sub">
                {activeTab === "all"
                  ? `halaman ${page} · ${limit} kata per halaman`
                  : "urut sesuai level JLPT"}
              </span>
            )}
          </div>

          {renderWordList()}
          {renderPager()}
        </section>
      </div>
    </div>
  );
}