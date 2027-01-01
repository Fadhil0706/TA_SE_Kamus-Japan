import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  getSavedUser,
  getUserBookmarks,
  submitQuizSession,
  toggleBookmark,
} from "../api";
import QuizModal from "../components/QuizModal";
import WordCard from "../components/WordCard";
import CollectionPage from "./CollectionPage";
import StatsPanel from "./StatsPanel";

const SECTIONS = [
  { id: "words", label: "Daftar Hafalan" },
  { id: "quiz", label: "Mulai Kuis" },
  { id: "stats", label: "Statistik Hafalan" },
  { id: "collection", label: "Koleksi Pribadi" },
];

export default function HafalanPage() {
  const navigate = useNavigate();
  const [user] = useState(() => getSavedUser());
  const [activeSection, setActiveSection] = useState("words");
  const [bookmarkedWords, setBookmarkedWords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showQuiz, setShowQuiz] = useState(false);

  const loadBookmarks = useCallback(async () => {
    const list = await getUserBookmarks();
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
  }, []);

  useEffect(() => {
    let aktif = true;
    loadBookmarks()
      .catch((err) => {
        if (aktif) toast.error("Gagal memuat daftar hafalan", { description: err.message });
      })
      .finally(() => {
        if (aktif) setLoading(false);
      });
    return () => {
      aktif = false;
    };
  }, [loadBookmarks]);

  const handleToggleBookmark = async (wordId) => {
    try {
      await toggleBookmark(wordId);
      await loadBookmarks();
    } catch (err) {
      if (err.status === 401) {
        toast.error("Sesi kamu sudah berakhir", { description: "Silakan login lagi." });
        navigate("/login");
        return;
      }
      toast.error("Gagal memperbarui hafalan", { description: err.message });
    }
  };

  const startQuiz = () => {
    if (bookmarkedWords.length === 0) {
      toast.info("Belum ada kata untuk kuis", {
        description: "Simpan beberapa kosakata dari Dashboard terlebih dahulu.",
      });
      setActiveSection("words");
      return;
    }
    setShowQuiz(true);
  };

  const openKanjiTable = (kanjiChar) => {
    navigate("/kana", { state: { kanjiChar } });
  };

  return (
    <div className="page hafalan-page">
      <section className="hafalan-panel">
        <header className="hafalan-header">
          <span className="hafalan-header__icon" aria-hidden="true">★</span>
          <div>
            <h1>Hafalan Saya</h1>
            <p>Kelola hafalan dan koleksi pribadi, latihan kuis, serta pantau kemajuan belajar.</p>
          </div>
        </header>

        <section className="hafalan-guide" aria-labelledby="hafalan-guide-title">
          <h2 id="hafalan-guide-title">Langkah penggunaan</h2>
          <ol>
            <li>Buka Dashboard, lalu cari kosakata yang ingin dipelajari.</li>
            <li>Tekan <strong>☆ Simpan Kata</strong> pada kartu kosakata agar masuk ke daftar ini.</li>
            <li>Ulangi kata di Daftar Hafalan, lalu buka Mulai Kuis untuk menguji ingatan.</li>
            <li>Lihat Statistik Hafalan untuk memantau hasil sesi kuis yang sudah dikerjakan.</li>
            <li>Gunakan tab Koleksi Pribadi untuk mengatur folder dan mengimpor kosakata sendiri.</li>
          </ol>
        </section>

        <div className="hafalan-tabs" role="tablist" aria-label="Menu Hafalan Saya">
          {SECTIONS.map((section) => (
            <button
              key={section.id}
              id={`hafalan-tab-${section.id}`}
              type="button"
              role="tab"
              aria-selected={activeSection === section.id}
              aria-controls="hafalan-content"
              className={`hafalan-tab${activeSection === section.id ? " is-active" : ""}`}
              onClick={() => {
                if (section.id === "quiz") {
                  setActiveSection("quiz");
                  startQuiz();
                } else {
                  setActiveSection(section.id);
                }
              }}
            >
              {section.label}
              {section.id === "words" && <span>{bookmarkedWords.length}</span>}
            </button>
          ))}
        </div>

        <div
          className="hafalan-content"
          id="hafalan-content"
          role="tabpanel"
          aria-labelledby={`hafalan-tab-${activeSection}`}
        >
          {activeSection === "words" ? (
            loading ? (
              Array.from({ length: 2 }).map((_, index) => (
                <div className="skeleton" key={index}>
                  <div className="sk-line sk-line--sm" />
                  <div className="sk-line sk-line--lg" />
                  <div className="sk-line" />
                </div>
              ))
            ) : bookmarkedWords.length === 0 ? (
              <div className="empty">
                <div className="empty__icon">☆</div>
                Belum ada kosakata tersimpan. Ikuti langkah di atas untuk mulai menghafal.
              </div>
            ) : (
              bookmarkedWords.map((word) => (
                <WordCard
                  key={word.id}
                  word={word}
                  isBookmarked
                  onToggleBookmark={handleToggleBookmark}
                  isLoggedIn={Boolean(user)}
                  onLihatKelompok={openKanjiTable}
                />
              ))
            )
          ) : activeSection === "quiz" ? (
            <div className="hafalan-action">
              <p>
                Kuis memakai kata yang tersimpan di Daftar Hafalan ({bookmarkedWords.length} kata).
              </p>
              <button
                type="button"
                className="btn btn--primary"
                onClick={startQuiz}
                disabled={bookmarkedWords.length === 0}
              >
                🎯 Mulai Kuis
              </button>
            </div>
          ) : activeSection === "stats" ? (
            <StatsPanel />
          ) : (
            <CollectionPage embedded />
          )}
        </div>
      </section>

      {showQuiz && (
        <QuizModal
          words={bookmarkedWords}
          onClose={() => setShowQuiz(false)}
          onSubmitSession={submitQuizSession}
        />
      )}
    </div>
  );
}
