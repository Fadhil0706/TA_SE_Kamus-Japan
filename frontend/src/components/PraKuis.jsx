import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getPraKuis } from "../api";

const KUNCI_SELESAI = "nihonggohub_pra_kuis_selesai";

/**
 * Layar sambutan untuk pengunjung yang belum login:
 * kuis pilihan ganda 5 soal (pra-login) sebagai pemanasan, lalu mengarahkan
 * pengguna untuk mendaftar/masuk agar bisa memakai kamus lengkap.
 * Kuis diingat per browser (localStorage) supaya tidak diulang tiap kunjungan.
 */
export default function PraKuis() {
  const [soal, setSoal] = useState([]);
  const [memuat, setMemuat] = useState(true);
  const [galat, setGalat] = useState("");
  const [posisi, setPosisi] = useState(0);
  const [dipilih, setDipilih] = useState(null);
  const [hasil, setHasil] = useState([]);
  const [selesai, setSelesai] = useState(false);
  const [pernahSelesai, setPernahSelesai] = useState(() => {
    try {
      return localStorage.getItem(KUNCI_SELESAI) === "1";
    } catch {
      return false;
    }
  });
  const [mulaiUlang, setMulaiUlang] = useState(false);

  const muatSoal = async () => {
    setMemuat(true);
    setGalat("");
    setSelesai(false);
    setPosisi(0);
    setDipilih(null);
    setHasil([]);
    try {
      const data = await getPraKuis();
      setSoal(Array.isArray(data.items) ? data.items : []);
    } catch (err) {
      setGalat(err.message || "Gagal memuat kuis singkat");
    } finally {
      setMemuat(false);
    }
  };

  useEffect(() => {
    muatSoal();
  }, []);

  const total = soal.length;
  const soalAktif = soal[posisi];
  const jumlahBenar = hasil.filter(Boolean).length;

  const pilihJawaban = (indeks) => {
    if (dipilih !== null || !soalAktif) return;
    setDipilih(indeks);
    setHasil((lama) => [...lama, indeks === soalAktif.jawaban]);
  };

  const lanjut = () => {
    if (posisi + 1 >= total) {
      setSelesai(true);
      setPernahSelesai(true);
      try {
        localStorage.setItem(KUNCI_SELESAI, "1");
      } catch {
        /* localStorage tidak tersedia: abaikan */
      }
    } else {
      setPosisi((p) => p + 1);
      setDipilih(null);
    }
  };

  const ulangiKuis = () => {
    setMulaiUlang(true);
    muatSoal();
  };

  const kartuAjakan = (judul, teks) => (
    <div className="pra-kuis__ajakan">
      <h2 className="pra-kuis__ajakan-judul">{judul}</h2>
      <p className="pra-kuis__ajakan-teks">{teks}</p>
      <div className="pra-kuis__cta">
        <Link to="/login" className="btn btn--primary">
          📝 Daftar Gratis
        </Link>
        <Link to="/login" className="btn">
          🔑 Masuk
        </Link>
      </div>
      <button type="button" className="link-btn pra-kuis__ulang" onClick={ulangiKuis}>
        ↺ Coba kuisnya lagi
      </button>
    </div>
  );

  // Kunjungan berikutnya (sudah pernah selesai kuis di browser ini): langsung ajakan.
  if (pernahSelesai && !selesai && !mulaiUlang) {
    return (
      <div className="pra-kuis">
        <div className="pra-kuis__hero">
          <span className="pra-kuis__tag">KUIS PRA-LOGIN · NIHONGGOHUB</span>
          <h1 className="pra-kuis__judul">Selamat datang kembali! 👋</h1>
          <p className="pra-kuis__lead">
            Kamu sudah mencoba kuis singkatnya. Daftar atau masuk untuk membuka kamus lengkap,
            menyimpan hafalan, dan memantau statistik belajarmu.
          </p>
        </div>
        {kartuAjakan(
          "Siap mulai belajar?",
          "Daftar gratis hanya butuh email & password. Setelah masuk, kamu langsung bisa mencari 4.000+ kosakata, melihat urutan goresan kanji, dan mengikuti kuis hafalan."
        )}
      </div>
    );
  }

  return (
    <div className="pra-kuis">
      <div className="pra-kuis__hero">
        <span className="pra-kuis__tag">KUIS PRA-LOGIN · NIHONGGOHUB</span>
        <h1 className="pra-kuis__judul">Coba 5 soal Jepang dulu, yuk!</h1>
        <p className="pra-kuis__lead">
          Sebelum masuk ke kamus lengkap, uji sedikit kosakata bahasamu. Pilih arti yang benar —
          hasilnya langsung terlihat. Tidak perlu daftar untuk mencoba kuis ini.
        </p>
      </div>

      {memuat ? (
        <div className="panel pra-kuis__kartu">
          <p className="hint">Menyiapkan kuis singkat...</p>
        </div>
      ) : galat ? (
        <div className="panel pra-kuis__kartu">
          <div className="notice notice--err">Gagal memuat kuis: {galat}</div>
          <button type="button" className="btn btn--primary" onClick={muatSoal}>
            Coba lagi
          </button>
        </div>
      ) : total === 0 ? (
        kartuAjakan(
          "Kamus sedang disiapkan",
          "Belum ada kosakata untuk kuis. Daftar atau masuk dulu untuk mulai belajar."
        )
      ) : selesai ? (
        <>
          <div className="panel pra-kuis__kartu pra-kuis__hasil">
            <div className="pra-kuis__skor">
              {jumlahBenar}
              <span>/{total}</span>
            </div>
            <p className="pra-kuis__hasil-label">
              {jumlahBenar === total
                ? "Sempurna! Kosakatamu sudah kuat 🎉"
                : jumlahBenar >= Math.ceil(total / 2)
                  ? "Bagus! Tinggal sedikit lagi menuju lancar 💪"
                  : "Tidak masalah — justru ini alasan belajar bareng NihonggoHub 🌱"}
            </p>
          </div>
          {kartuAjakan(
            "Lanjut belajar di NihonggoHub",
            "Daftar gratis untuk membuka kamus lengkap (4.000+ kata), Daftar Kanji, urutan goresan, koleksi pribadi, kuis hafalan, dan statistik belajar."
          )}
        </>
      ) : (
        <div className="panel pra-kuis__kartu">
          <div className="pra-kuis__atas">
            <span className="pra-kuis__progress-teks">
              Soal <strong>{posisi + 1}</strong> dari {total}
            </span>
            <span className="pra-kuis__skor-kecil">✅ {jumlahBenar} benar</span>
          </div>
          <div className="quiz-progress">
            <div style={{ width: `${(hasil.length / total) * 100}%` }} />
          </div>

          <div className="pra-kuis__kata">
            <span className="badge badge--jlpt">{soalAktif.jlpt_level}</span>
            <div className="pra-kuis__kanji jp-font">{soalAktif.kanji || soalAktif.kana}</div>
            {soalAktif.kanji && <div className="pra-kuis__kana jp-font">{soalAktif.kana}</div>}
          </div>

          <p className="pra-kuis__tanya">Apa arti kata di atas?</p>

          <div className="pra-kuis__pilihan" role="group" aria-label="Pilihan jawaban">
            {soalAktif.pilihan.map((opsi, indeks) => {
              const sudahJawab = dipilih !== null;
              const iniBenar = indeks === soalAktif.jawaban;
              const iniDipilih = indeks === dipilih;
              let kelas = "pra-kuis__opsi";
              if (sudahJawab && iniBenar) kelas += " is-benar";
              else if (sudahJawab && iniDipilih) kelas += " is-salah";
              return (
                <button
                  key={`${posisi}-${indeks}`}
                  type="button"
                  className={kelas}
                  onClick={() => pilihJawaban(indeks)}
                  disabled={sudahJawab}
                >
                  <span className="pra-kuis__opsi-huruf">{"ABCD"[indeks] || indeks + 1}</span>
                  <span>{opsi}</span>
                  {sudahJawab && iniBenar && <span aria-hidden="true">✔</span>}
                  {sudahJawab && iniDipilih && !iniBenar && <span aria-hidden="true">✘</span>}
                </button>
              );
            })}
          </div>

          {dipilih !== null && (
            <div className="pra-kuis__umpan">
              <p className={dipilih === soalAktif.jawaban ? "is-benar" : "is-salah"}>
                {dipilih === soalAktif.jawaban
                  ? "Benar! 🎉"
                  : `Belum tepat — jawabannya: ${soalAktif.pilihan[soalAktif.jawaban]}`}
              </p>
              <button type="button" className="btn btn--primary" onClick={lanjut}>
                {posisi + 1 >= total ? "Lihat hasil →" : "Soal berikutnya →"}
              </button>
            </div>
          )}

          <p className="pra-kuis__catatan">
            Kuis singkat ini tidak disimpan. Sudah punya akun?{" "}
            <Link to="/login" className="link-btn">
              Masuk di sini
            </Link>
          </p>
        </div>
      )}
    </div>
  );
}
