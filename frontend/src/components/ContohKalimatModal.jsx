import { useEffect, useState } from "react";
import Modal from "./Modal";
import Furigana from "./Furigana";
import { getWordExamples } from "../api";

function bunyikan(teks) {
  if (!("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const suara = new SpeechSynthesisUtterance(teks);
  suara.lang = "ja-JP";
  suara.rate = 0.9;
  window.speechSynthesis.speak(suara);
}

/**
 * Modal "Lihat N contoh kalimat": daftar contoh berpaginasi (10 per halaman)
 * dengan furigana, romaji, arti, dan tombol pelafalan.
 */
export default function ContohKalimatModal({ word, onClose }) {
  const [halaman, setHalaman] = useState(1);
  const [data, setData] = useState(null);
  const [memuat, setMemuat] = useState(true);
  const [galat, setGalat] = useState("");

  useEffect(() => {
    let batal = false;
    setMemuat(true);
    setGalat("");
    getWordExamples(word.id, halaman, 10)
      .then((hasil) => {
        if (!batal) setData(hasil);
      })
      .catch((err) => {
        if (!batal) setGalat(err.message || "Gagal memuat contoh kalimat");
      })
      .finally(() => {
        if (!batal) setMemuat(false);
      });
    return () => {
      batal = true;
    };
  }, [word.id, halaman]);

  const total = data?.total ?? word.jumlah_contoh ?? 0;
  const totalHalaman = data?.total_pages ?? 1;
  const awal = (halaman - 1) * (data?.limit ?? 10);

  return (
    <Modal
      onClose={onClose}
      title={`📖 Contoh Kalimat — ${word.kanji || word.kana}`}
      subtitle={`${total} contoh kalimat · ${word.kana}${word.romaji ? ` (${word.romaji})` : ""}`}
      wide
    >
      <div className="contoh-modal">
        {memuat && !data ? (
          <p className="hint">Memuat contoh kalimat...</p>
        ) : galat ? (
          <div className="notice notice--err">{galat}</div>
        ) : (
          <>
            <ol className="contoh-daftar" start={awal + 1}>
              {(data?.items || []).map((ex, i) => (
                <li className="contoh-item" key={ex.id || i}>
                  <div className="contoh-item__atas">
                    <Furigana contoh={ex} className="contoh-item__jp" />
                    <button
                      type="button"
                      className="example__audio"
                      onClick={() => bunyikan(ex.sentence_jp)}
                      title="Putar contoh kalimat"
                      aria-label={`Putar contoh kalimat nomor ${awal + i + 1}`}
                    >
                      🔊
                    </button>
                  </div>
                  {ex.sentence_romaji && (
                    <div className="contoh-item__romaji">{ex.sentence_romaji}</div>
                  )}
                  <div className="contoh-item__id">{ex.sentence_id}</div>
                </li>
              ))}
            </ol>

            {totalHalaman > 1 && (
              <div className="contoh-pager">
                <button
                  type="button"
                  className="btn btn--sm"
                  onClick={() => setHalaman((h) => Math.max(1, h - 1))}
                  disabled={halaman <= 1 || memuat}
                >
                  ← Sebelumnya
                </button>
                <span className="hint">
                  Halaman <b>{halaman}</b> dari <b>{totalHalaman}</b>
                </span>
                <button
                  type="button"
                  className="btn btn--sm btn--primary"
                  onClick={() => setHalaman((h) => Math.min(totalHalaman, h + 1))}
                  disabled={halaman >= totalHalaman || memuat}
                >
                  Berikutnya →
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
