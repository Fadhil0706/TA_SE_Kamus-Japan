import { useState, useEffect, useCallback } from "react";
import { toast } from "sonner";
import {
  searchWords,
  deleteWord,
  getSavedUser,
  downloadWordsCsv,
  sendTestEmail,
  batchDeleteWords,
} from "../api";
import CsvUploader from "../components/CsvUploader";
import UserManager from "../components/UserManager";

export default function AdminDashboard() {
  const user = getSavedUser();
  const [words, setWords] = useState([]);
  const [total, setTotal] = useState(0);
  const [query, setQuery] = useState("");
  const [jlptFilter, setJlptFilter] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [emailTes, setEmailTes] = useState("");
  const [mengirimEmail, setMengirimEmail] = useState(false);
  const [tab, setTab] = useState("kamus");
  const [pilihKata, setPilihKata] = useState(new Set());
  const [hapusMassal, setHapusMassal] = useState(false);

  const handleKirimEmailUji = async () => {
    setMengirimEmail(true);
    try {
      const hasil = await sendTestEmail(emailTes);
      toast.success("Email uji terkirim", { description: hasil.message });
    } catch (err) {
      toast.error("Email uji gagal", { description: err.message });
    } finally {
      setMengirimEmail(false);
    }
  };

  const limit = 20;

  const fetchWordsList = useCallback(async () => {
    setLoading(true);
    try {
      const data = await searchWords({ q: query, jlpt: jlptFilter, page, limit });
      setWords(data.items);
      setTotal(data.total);
      setPilihKata(new Set());
    } catch (err) {
      toast.error("Gagal memuat data kamus", { description: err.message });
    } finally {
      setLoading(false);
    }
  }, [query, jlptFilter, page]);

  useEffect(() => {
    fetchWordsList();
  }, [fetchWordsList]);

  const handleDelete = async (word) => {
    const label = word.kanji ? `${word.kanji} (${word.kana})` : word.kana;
    if (!window.confirm(`Hapus kosakata "${label}" dari database?`)) return;

    try {
      await deleteWord(word.id);
      fetchWordsList();
    } catch (err) {
      toast.error("Gagal menghapus kosakata", { description: err.message });
    }
  };

  const centangKata = (id, nilai) =>
    setPilihKata((lama) => {
      const baru = new Set(lama);
      if (nilai) baru.add(id);
      else baru.delete(id);
      return baru;
    });

  const semuaTercentang = words.length > 0 && words.every((w) => pilihKata.has(w.id));
  const sebagianTercentang = pilihKata.size > 0 && !semuaTercentang;

  const centangSemua = (nilai) =>
    setPilihKata(() => (nilai ? new Set(words.map((w) => w.id)) : new Set()));

  const handleHapusTerpilih = async () => {
    const jumlah = pilihKata.size;
    if (!jumlah) return;
    const yakin = window.confirm(
      `Hapus ${jumlah} kosakata terpilih dari database? Contoh kalimat dan bookmark terkait ikut terhapus.`
    );
    if (!yakin) return;

    setHapusMassal(true);
    try {
      const hasil = await batchDeleteWords([...pilihKata]);
      toast.success(hasil.message, {
        description: hasil.missing ? `${hasil.missing} id tidak ditemukan` : undefined,
      });
      setPilihKata(new Set());
      fetchWordsList();
    } catch (err) {
      toast.error("Gagal menghapus kosakata", { description: err.message });
    } finally {
      setHapusMassal(false);
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const hasil = await downloadWordsCsv({ q: query, jlpt: jlptFilter });
      toast.success("Berhasil mengekspor CSV", {
        description: `${hasil.filename} · ${Math.round(hasil.size / 1024)} KB`,
      });
    } catch (err) {
      toast.error("Gagal mengekspor CSV", { description: err.message });
    } finally {
      setExporting(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return (
    <div className="page">
      <div className="admin__head">
        <div>
          <h1 className="admin__title">Dashboard Admin</h1>
          <p className="admin__sub">
            Login sebagai <strong>{user?.username || "Admin"}</strong> · Total kosakata{" "}
            <strong>{total}</strong>
          </p>
        </div>
      </div>

      <div className="tabs" role="tablist" aria-label="Bagian dashboard admin">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "kamus"}
          className={`tab${tab === "kamus" ? " is-active" : ""}`}
          onClick={() => setTab("kamus")}
        >
          📚 Kamus
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "pengguna"}
          className={`tab${tab === "pengguna" ? " is-active" : ""}`}
          onClick={() => setTab("pengguna")}
        >
          👥 Pengguna
        </button>
      </div>

      {tab === "pengguna" ? (
        <UserManager />
      ) : (
        <>
      {/* Komponen Bulk Import CSV + Preview */}
      <CsvUploader
        onUploadSuccess={() => {
          setPage(1);
          fetchWordsList();
        }}
      />

      {/* Uji pengiriman email (fitur lupa password) */}
      <div className="panel">
        <div className="panel__head">
          <div>
            <h2 className="panel__title">Email (Lupa Password)</h2>
            <p className="panel__desc">
              Kirim email percobaan untuk memastikan konfigurasi SMTP di <code>.env</code> sudah benar.
              Pengguna yang lupa password akan menerima tautan lewat alamat email yang sama.
            </p>
          </div>
        </div>

        <div className="toolbar-inline" style={{ marginTop: "12px" }}>
          <input
            type="email"
            placeholder="contoh: emailkamu@gmail.com"
            value={emailTes}
            onChange={(event) => setEmailTes(event.target.value)}
            className="input"
            style={{ maxWidth: "320px" }}
          />
          <button
            type="button"
            className="btn btn--sm btn--primary"
            disabled={mengirimEmail || !emailTes}
            onClick={handleKirimEmailUji}
          >
            {mengirimEmail ? "Mengirim..." : "Kirim email uji"}
          </button>
        </div>

      </div>

      {/* Daftar Kelola Kosakata */}
      <div className="panel">
        <div className="panel__head">
          <div>
            <h2 className="panel__title">Daftar Kosakata Tersimpan</h2>
            <p className="panel__desc">Kelola isi kamus: cari, filter level, atau hapus entri.</p>
          </div>

          <div className="toolbar-inline">
            <button
              type="button"
              onClick={handleExport}
              disabled={exporting}
              className="btn btn--sm btn--soft"
              title="Unduh CSV dengan format yang sama seperti template import"
            >
              {exporting ? "Mengekspor..." : "⬇ Export CSV"}
            </button>

            <input
              type="text"
              placeholder="Cari kanji, kana, romaji, atau arti..."
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              className="input"
              style={{ width: "260px" }}
            />

            <select
              value={jlptFilter}
              onChange={(e) => {
                setJlptFilter(e.target.value);
                setPage(1);
              }}
              className="select"
              aria-label="Filter level JLPT"
            >
              <option value="">Semua Level JLPT</option>
              <option value="N5">N5</option>
              <option value="N4">N4</option>
              <option value="N3">N3</option>
              <option value="N2">N2</option>
              <option value="N1">N1</option>
              <option value="Umum">Umum</option>
            </select>
          </div>
        </div>

        {pilihKata.size > 0 && (
          <div className="pilih-bar" role="region" aria-label="Aksi untuk kosakata terpilih">
            <span className="pilih-bar__info">
              ✅ <b>{pilihKata.size}</b> kosakata dipilih
            </span>
            <div className="toolbar-inline">
              <button
                type="button"
                className="btn btn--sm btn--danger"
                onClick={handleHapusTerpilih}
                disabled={hapusMassal}
              >
                {hapusMassal ? "Menghapus..." : "🗑 Hapus terpilih"}
              </button>
              <button
                type="button"
                className="btn btn--sm"
                onClick={() => setPilihKata(new Set())}
                disabled={hapusMassal}
              >
                Batal
              </button>
            </div>
          </div>
        )}

        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th className="col-check">
                  <input
                    type="checkbox"
                    checked={semuaTercentang}
                    ref={(el) => {
                      if (el) el.indeterminate = sebagianTercentang;
                    }}
                    onChange={(event) => centangSemua(event.target.checked)}
                    aria-label="Pilih semua kosakata di halaman ini"
                    title="Pilih semua di halaman ini"
                  />
                </th>
                <th>Kanji</th>
                <th>Kana</th>
                <th>Romaji</th>
                <th>Arti (ID)</th>
                <th>Jenis Kata</th>
                <th>JLPT</th>
                <th>Contoh</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="9" className="table__empty">
                    Memuat data kosakata...
                  </td>
                </tr>
              ) : words.length === 0 ? (
                <tr>
                  <td colSpan="9" className="table__empty">
                    Belum ada kosakata. Silakan unggah file CSV di atas.
                  </td>
                </tr>
              ) : (
                words.map((w) => (
                  <tr key={w.id} className={pilihKata.has(w.id) ? "is-selected" : ""}>
                    <td className="col-check">
                      <input
                        type="checkbox"
                        checked={pilihKata.has(w.id)}
                        onChange={(event) => centangKata(w.id, event.target.checked)}
                        aria-label={`Pilih ${w.kanji || w.kana}`}
                      />
                    </td>
                    <td className="jp">{w.kanji || "-"}</td>
                    <td className="jp">{w.kana}</td>
                    <td>{w.romaji}</td>
                    <td>{w.meaning_id}</td>
                    <td>{w.part_of_speech || "-"}</td>
                    <td>
                      <span className="badge badge--jlpt">{w.jlpt_level}</span>
                    </td>
                    <td>{w.examples?.length || 0} kalimat</td>
                    <td>
                      <button
                        type="button"
                        onClick={() => handleDelete(w)}
                        className="btn btn--sm btn--danger"
                      >
                        Hapus
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="pager" style={{ marginTop: "16px", boxShadow: "none", background: "transparent", padding: "0" }}>
          <span className="pager__info">
            Halaman <strong>{page}</strong> dari <strong>{totalPages}</strong>
          </span>
          <div className="pager__controls">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="pager__arrow"
            >
              ← Sebelumnya
            </button>
            <button
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="pager__arrow"
            >
              Berikutnya →
            </button>
          </div>
        </div>
      </div>
        </>
      )}
    </div>
  );
}
