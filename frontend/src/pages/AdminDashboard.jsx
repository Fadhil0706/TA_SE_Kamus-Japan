import { useState, useEffect, useCallback } from "react";
import { searchWords, deleteWord, getSavedUser, downloadWordsCsv } from "../api";
import CsvUploader from "../components/CsvUploader";

export default function AdminDashboard() {
  const user = getSavedUser();
  const [words, setWords] = useState([]);
  const [total, setTotal] = useState(0);
  const [query, setQuery] = useState("");
  const [jlptFilter, setJlptFilter] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportNote, setExportNote] = useState("");

  const limit = 20;

  const fetchWordsList = useCallback(async () => {
    setLoading(true);
    try {
      const data = await searchWords({ q: query, jlpt: jlptFilter, page, limit });
      setWords(data.items);
      setTotal(data.total);
    } catch (err) {
      alert(`Gagal memuat data kamus: ${err.message}`);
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
      alert(`Gagal menghapus: ${err.message}`);
    }
  };

  const handleExport = async () => {
    setExporting(true);
    setExportNote("");
    try {
      const hasil = await downloadWordsCsv({ q: query, jlpt: jlptFilter });
      setExportNote(`✅ Berkas ${hasil.filename} diunduh (${Math.round(hasil.size / 1024)} KB)`);
    } catch (err) {
      setExportNote(`❌ ${err.message}`);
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

      {/* Komponen Bulk Import CSV + Preview */}
      <CsvUploader
        onUploadSuccess={() => {
          setPage(1);
          fetchWordsList();
        }}
      />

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

        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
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
                  <td colSpan="8" className="table__empty">
                    Memuat data kosakata...
                  </td>
                </tr>
              ) : words.length === 0 ? (
                <tr>
                  <td colSpan="8" className="table__empty">
                    Belum ada kosakata. Silakan unggah file CSV di atas.
                  </td>
                </tr>
              ) : (
                words.map((w) => (
                  <tr key={w.id}>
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

        {exportNote && (
          <p className="hint" style={{ marginTop: "10px" }}>
            {exportNote}
          </p>
        )}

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
    </div>
  );
}
