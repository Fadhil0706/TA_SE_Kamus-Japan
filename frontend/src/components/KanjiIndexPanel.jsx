import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import * as wanakana from "wanakana";
import {
  getKanjiIndex,
  getSavedUser,
  getUserBookmarks,
  getWordsByKanji,
  toggleBookmark,
} from "../api";
import WordCard from "./WordCard";

export default function KanjiIndexPanel({ initialKanji = "" }) {
  const navigate = useNavigate();
  const [user] = useState(() => getSavedUser());
  const [kanjiIndex, setKanjiIndex] = useState([]);
  const [kanjiLoading, setKanjiLoading] = useState(true);
  const [kanjiQuery, setKanjiQuery] = useState("");
  const [kanjiLevel, setKanjiLevel] = useState("");
  const [selectedKanji, setSelectedKanji] = useState(initialKanji || null);
  const [kanjiWords, setKanjiWords] = useState([]);
  const [kanjiWordsLoading, setKanjiWordsLoading] = useState(Boolean(initialKanji));
  const [bookmarkedIds, setBookmarkedIds] = useState(new Set());

  useEffect(() => {
    let aktif = true;
    getKanjiIndex()
      .then((data) => {
        if (aktif) setKanjiIndex(data.items || []);
      })
      .catch((err) => {
        if (aktif) toast.error("Gagal memuat daftar kanji", { description: err.message });
      })
      .finally(() => {
        if (aktif) setKanjiLoading(false);
      });

    return () => {
      aktif = false;
    };
  }, []);

  useEffect(() => {
    if (!user) return undefined;

    let aktif = true;
    getUserBookmarks()
      .then((list) => {
        if (aktif) setBookmarkedIds(new Set(list.map((item) => item.word_id)));
      })
      .catch((err) => {
        if (aktif) toast.error("Gagal memuat daftar hafalan", { description: err.message });
      });

    return () => {
      aktif = false;
    };
  }, [user]);

  const openKanjiDetail = useCallback(async (kanjiChar) => {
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
  }, []);

  useEffect(() => {
    if (initialKanji) openKanjiDetail(initialKanji);
  }, [initialKanji, openKanjiDetail]);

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
        return [item.kanji, item.arti || "", ...bacaan, ...romaji].some((teks) =>
          String(teks).toLowerCase().includes(q)
        );
      })
      .sort(
        (a, b) =>
          (urutanLevel[a.jlpt_level || "Umum"] ?? 5) -
            (urutanLevel[b.jlpt_level || "Umum"] ?? 5) ||
          (a.stroke_count ?? 99) - (b.stroke_count ?? 99) ||
          (b.count ?? 0) - (a.count ?? 0) ||
          a.kanji.codePointAt(0) - b.kanji.codePointAt(0)
      );
  }, [kanjiIndex, kanjiQuery, kanjiLevel]);

  const handleToggleBookmark = async (wordId) => {
    if (!user) {
      navigate("/login");
      return;
    }
    try {
      await toggleBookmark(wordId);
      const list = await getUserBookmarks();
      setBookmarkedIds(new Set(list.map((item) => item.word_id)));
    } catch (err) {
      if (err.status === 401) {
        toast.error("Sesi kamu sudah berakhir", { description: "Silakan login lagi." });
        navigate("/login");
        return;
      }
      toast.error("Gagal memperbarui hafalan", { description: err.message });
    }
  };

  if (selectedKanji) {
    return (
      <section className="kanji-panel animate-rise">
        <div className="kanji-detail__head">
          <div className="kanji-detail__title">
            <span className="kanji-detail__char">{selectedKanji}</span>
            <span>
              {kanjiWords.length} kosakata memuat kanji ini
              <span className="kanji-detail__hint">
                Klik kanji pada kartu untuk melihat urutan goresan.
              </span>
            </span>
          </div>
          <button type="button" onClick={() => setSelectedKanji(null)} className="btn btn--sm">
            ← Semua kanji
          </button>
        </div>

        {kanjiWordsLoading ? (
          Array.from({ length: 2 }).map((_, index) => (
            <div className="skeleton" key={index}>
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
      </section>
    );
  }

  return (
    <section className="kanji-panel animate-rise">
      <div className="kanji-head">
        <div>
          <h2 className="kanji-head__title">Pengelompokan Kanji (漢字一覧)</h2>
          <p className="kanji-level-note">
            Level diperkirakan dari level kosakata termudah yang memuat kanji tersebut.
          </p>
        </div>
      </div>

      <div className="kanji-search">
        <span className="kanji-search__icon" aria-hidden="true">🔍</span>
        <input
          type="text"
          className="input kanji-search__input"
          placeholder="Cari kanji, cara baca, atau arti..."
          value={kanjiQuery}
          onChange={(event) => setKanjiQuery(event.target.value)}
          aria-label="Cari kanji, cara baca, arti"
        />
      </div>

      <div className="kanji-levels" role="group" aria-label="Filter perkiraan level JLPT kanji">
        {["", "N5", "N4", "N3", "N2", "N1"].map((level) => (
          <button
            key={level || "semua"}
            type="button"
            className={`kanji-level-chip${kanjiLevel === level ? " is-active" : ""}`}
            onClick={() => setKanjiLevel(level)}
            aria-pressed={kanjiLevel === level}
          >
            {level || "Semua"}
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
    </section>
  );
}
