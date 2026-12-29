import { useCallback, useEffect, useMemo, useState } from "react";
import Modal from "./Modal";

function shuffleArray(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export default function FlashcardModal({ words, onClose, onSubmitSession }) {
  const deck = words || [];
  const total = deck.length;

  const [order, setOrder] = useState(() => deck.map((_, i) => i));
  const [position, setPosition] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [isRandom, setIsRandom] = useState(false);

  // Penilaian diri: { [wordId]: true (sudah ingat) | false (belum) }
  const [jawaban, setJawaban] = useState({});
  const [selesai, setSelesai] = useState(false);
  const [menyimpan, setMenyimpan] = useState(false);
  const [gagalSimpan, setGagalSimpan] = useState(null);

  const terjawab = Object.keys(jawaban).length;

  const nextCard = useCallback(() => {
    setFlipped(false);
    setPosition((prev) => (total ? (prev + 1) % total : 0));
  }, [total]);

  const prevCard = useCallback(() => {
    setFlipped(false);
    setPosition((prev) => (total ? (prev - 1 + total) % total : 0));
  }, [total]);

  const toggleFlip = useCallback(() => setFlipped((prev) => !prev), []);

  const toggleRandom = () => {
    setIsRandom((prev) => {
      const next = !prev;
      setFlipped(false);
      setPosition(0);
      setOrder(next ? shuffleArray(deck.map((_, i) => i)) : deck.map((_, i) => i));
      return next;
    });
  };

  const restart = () => {
    setFlipped(false);
    setPosition(0);
    setJawaban({});
    setSelesai(false);
    setGagalSimpan(null);
    if (isRandom) setOrder(shuffleArray(deck.map((_, i) => i)));
  };

  const current = useMemo(() => deck[order[position]] ?? deck[0], [deck, order, position]);

  /** Tandai "sudah ingat" (true) / "belum ingat" (false) lalu lanjut ke kartu berikutnya. */
  const nilai = (ingat) => {
    if (!current) return;
    const baru = { ...jawaban, [current.id]: ingat };
    setJawaban(baru);
    setFlipped(false);

    if (Object.keys(baru).length >= total) {
      setSelesai(true);
      if (onSubmitSession) {
        const daftar = Object.entries(baru).map(([id, benar]) => ({
          word_id: Number(id),
          is_correct: benar,
        }));
        setMenyimpan(true);
        Promise.resolve(onSubmitSession({ answers: daftar }))
          .catch((err) => setGagalSimpan(err?.message || "Kesalahan tidak diketahui"))
          .finally(() => setMenyimpan(false));
      }
      return;
    }

    // lompat ke kartu berikutnya yang belum dinilai
    for (let langkah = 1; langkah <= total; langkah++) {
      const posisi = (position + langkah) % total;
      const kata = deck[order[posisi]];
      if (kata && baru[kata.id] === undefined) {
        setPosition(posisi);
        return;
      }
    }
  };

  // Navigasi keyboard: ← → pindah kartu, spasi/enter membalik, Esc ditangani Modal
  useEffect(() => {
    const onKeyDown = (event) => {
      if (selesai) return;
      if (event.key === "ArrowRight") {
        event.preventDefault();
        nextCard();
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        prevCard();
      } else if (event.key === " " || event.key === "Enter") {
        event.preventDefault();
        toggleFlip();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [nextCard, prevCard, toggleFlip, selesai]);

  if (!total || !current) return null;

  const speak = (e, text) => {
    e.stopPropagation();
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "ja-JP";
    u.rate = 0.9;
    window.speechSynthesis.speak(u);
  };

  const jumlahBenar = Object.values(jawaban).filter(Boolean).length;
  const akurasi = total ? Math.round((jumlahBenar / total) * 100) : 0;
  const belumIngat = deck.filter((w) => jawaban[w.id] === false);
  const sudahDijawab = jawaban[current.id] !== undefined;

  return (
    <Modal onClose={onClose} title="🎴 Mode Latihan Flashcard">
      {selesai ? (
        <>
          <div className="quiz-result">
            <div className="quiz-result__score">
              {jumlahBenar}
              <span>/{total}</span>
            </div>
            <div className="quiz-result__label">Sudah ingat {akurasi}%</div>
            <div className="quiz-result__bar">
              <div style={{ width: `${akurasi}%` }} />
            </div>
            {menyimpan && <p className="quiz-result__note">Menyimpan hasil ke statistik...</p>}
            {gagalSimpan && (
              <p className="quiz-result__note is-error">Gagal menyimpan: {gagalSimpan}</p>
            )}
            {!menyimpan && !gagalSimpan && onSubmitSession && (
              <p className="quiz-result__note">Hasil tersimpan di halaman Statistik.</p>
            )}
          </div>

          {belumIngat.length > 0 && (
            <div className="quiz-wrong">
              <div className="quiz-wrong__title">Perlu diulang ({belumIngat.length})</div>
              {belumIngat.map((word) => (
                <div className="quiz-wrong__row" key={word.id}>
                  <span className="jp-font">
                    {word.kanji || word.kana} <em>({word.kana})</em>
                  </span>
                  <span>{word.meaning_id}</span>
                </div>
              ))}
            </div>
          )}

          <div className="modal__controls">
            <button type="button" onClick={restart} className="btn btn--primary">
              ↺ Ulangi
            </button>
            <button type="button" onClick={onClose} className="btn">
              Selesai
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="fc-toolbar">
            <span className="fc-progress">
              Kartu <strong>{position + 1}</strong> / {total}
              {terjawab > 0 && <em className="fc-progress__sub"> · {terjawab} dinilai</em>}
            </span>

            <div className="fc-actions">
              <button
                type="button"
                onClick={toggleRandom}
                className={`btn btn--sm${isRandom ? " btn--primary" : ""}`}
                title="Acak urutan kartu"
              >
                🔀 {isRandom ? "Acak Aktif" : "Acak"}
              </button>
              <button type="button" onClick={restart} className="btn btn--sm" title="Mulai dari kartu pertama">
                ↺ Ulang
              </button>
            </div>
          </div>

          {/* Kartu dengan animasi flip 3D */}
          <div className="fc-scene" onClick={toggleFlip}>
            <div className={`fc-card${flipped ? " is-flipped" : ""}`}>
              <div className="fc-face fc-face--front">
                <span className="fc__badge">{current.jlpt_level}</span>
                <div className="fc__word jp-font">{current.kanji || current.kana}</div>
                <button
                  type="button"
                  onClick={(e) => speak(e, current.kana)}
                  className="btn btn--sm btn--soft"
                >
                  🔊 Dengar Pelafalan
                </button>
                <div className="fc__hint">
                  {sudahDijawab ? "Sudah dinilai — klik untuk lihat lagi" : "Klik kartu untuk lihat arti & cara baca"}
                </div>
              </div>

              <div className="fc-face fc-face--back">
                <div className="fc__kana jp-font">{current.kana}</div>
                <div className="fc__romaji">/{current.romaji}/</div>
                <div className="fc__divider" />
                <div className="fc__meaning">{current.meaning_id}</div>
                <div className="fc__hint">
                  {flipped ? "Sudah ingat? Tekan salah satu tombol di bawah" : "Klik lagi untuk kembali"}
                </div>
              </div>
            </div>
          </div>

          {flipped ? (
            <div className="modal__controls">
              <button
                type="button"
                onClick={() => nilai(false)}
                className="btn btn--danger"
                title="Belum ingat (tekan ←)"
              >
                ← Belum ingat
              </button>
              <button type="button" onClick={toggleFlip} className="btn">
                Kembalikan
              </button>
              <button
                type="button"
                onClick={() => nilai(true)}
                className="btn btn--primary"
                title="Sudah ingat (tekan →)"
              >
                Sudah ingat →
              </button>
            </div>
          ) : (
            <div className="modal__controls">
              <button type="button" onClick={prevCard} className="btn">
                ← Sebelumnya
              </button>
              <button type="button" onClick={toggleFlip} className="btn btn--primary">
                Balik Kartu
              </button>
              <button type="button" onClick={nextCard} className="btn">
                Berikutnya →
              </button>
            </div>
          )}

          <p className="fc-keys">
            Tip: ← → pindah kartu · Spasi balik kartu · Esc tutup
            {onSubmitSession ? " · setelah kartu dibalik: ← belum ingat · → sudah ingat" : ""}
          </p>
        </>
      )}
    </Modal>
  );
}
