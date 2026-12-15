import { useState, useEffect, useCallback } from "react";
import { searchWords, deleteWord, getSavedUser } from "../api";
import CsvUploader from "../components/CsvUploader";

export default function AdminDashboard() {
  const user = getSavedUser();
  const [words, setWords] = useState([]);
  const [total, setTotal] = useState(0);
  const [query, setQuery] = useState("");
  const [jlptFilter, setJlptFilter] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);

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

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return (
    <div style={styles.container}>
      <div style={styles.topHeader}>
        <div>
          <h1 style={styles.pageTitle}>Dashboard Admin Kamus</h1>
          <p style={styles.welcome}>
            Login sebagai: <strong>{user?.username || "Admin"}</strong> | Total Kosakata:{" "}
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
      <div style={styles.card}>
        <div style={styles.filterBar}>
          <h3 style={{ margin: 0, fontSize: "17px" }}>Daftar Kosakata Tersimpan</h3>

          <div style={styles.controls}>
            <input
              type="text"
              placeholder="Cari Kanji, Kana, Romaji, atau Arti..."
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              style={styles.searchInput}
            />

            <select
              value={jlptFilter}
              onChange={(e) => {
                setJlptFilter(e.target.value);
                setPage(1);
              }}
              style={styles.select}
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

        <div style={styles.tableScroll}>
          <table style={styles.table}>
            <thead>
              <tr>
                <th style={styles.th}>Kanji</th>
                <th style={styles.th}>Kana</th>
                <th style={styles.th}>Romaji</th>
                <th style={styles.th}>Arti (ID)</th>
                <th style={styles.th}>Jenis Kata</th>
                <th style={styles.th}>JLPT</th>
                <th style={styles.th}>Contoh</th>
                <th style={styles.th}>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="8" style={styles.emptyCell}>
                    Memuat data kosakata...
                  </td>
                </tr>
              ) : words.length === 0 ? (
                <tr>
                  <td colSpan="8" style={styles.emptyCell}>
                    Belum ada kosakata. Silakan unggah file CSV di atas.
                  </td>
                </tr>
              ) : (
                words.map((w) => (
                  <tr key={w.id}>
                    <td style={{ ...styles.td, fontWeight: "700", fontSize: "16px" }}>
                      {w.kanji || "-"}
                    </td>
                    <td style={styles.td}>{w.kana}</td>
                    <td style={styles.td}>{w.romaji}</td>
                    <td style={styles.td}>{w.meaning_id}</td>
                    <td style={styles.td}>{w.part_of_speech || "-"}</td>
                    <td style={styles.td}>
                      <span style={styles.badge}>{w.jlpt_level}</span>
                    </td>
                    <td style={styles.td}>{w.examples?.length || 0} kalimat</td>
                    <td style={styles.td}>
                      <button
                        onClick={() => handleDelete(w)}
                        style={styles.deleteBtn}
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

        {/* Navigasi Halaman (Pagination) */}
        <div style={styles.pagination}>
          <button
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            style={styles.pageBtn}
          >
            ← Sebelumnya
          </button>
          <span style={{ fontSize: "13px", color: "#4b5563" }}>
            Halaman {page} dari {totalPages}
          </span>
          <button
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
            style={styles.pageBtn}
          >
            Berikutnya →
          </button>
        </div>
      </div>
    </div>
  );
}

const styles = {
  container: {
    maxWidth: "1100px",
    margin: "0 auto",
    padding: "24px 16px",
    fontFamily: "system-ui, -apple-system, sans-serif",
  },
  topHeader: { marginBottom: "20px" },
  pageTitle: { margin: "0 0 4px 0", fontSize: "24px", color: "#111827" },
  welcome: { margin: 0, fontSize: "14px", color: "#4b5563" },
  card: {
    backgroundColor: "#ffffff",
    border: "1px solid #e5e7eb",
    borderRadius: "10px",
    padding: "20px",
    boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
  },
  filterBar: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "12px",
    marginBottom: "16px",
  },
  controls: { display: "flex", gap: "10px", flexWrap: "wrap" },
  searchInput: {
    padding: "8px 12px",
    border: "1px solid #d1d5db",
    borderRadius: "6px",
    fontSize: "14px",
    minWidth: "240px",
  },
  select: {
    padding: "8px 12px",
    border: "1px solid #d1d5db",
    borderRadius: "6px",
    fontSize: "14px",
  },
  tableScroll: { overflowX: "auto" },
  table: {
    width: "100%",
    borderCollapse: "collapse",
    fontSize: "14px",
    fontFamily: "'Noto Sans JP', sans-serif",
  },
  th: {
    backgroundColor: "#f9fafb",
    textAlign: "left",
    padding: "10px 12px",
    borderBottom: "2px solid #e5e7eb",
    color: "#374151",
  },
  td: {
    padding: "10px 12px",
    borderBottom: "1px solid #f3f4f6",
    verticalAlign: "middle",
  },
  emptyCell: {
    padding: "24px",
    textAlign: "center",
    color: "#6b7280",
  },
  badge: {
    display: "inline-block",
    padding: "2px 8px",
    backgroundColor: "#eff6ff",
    color: "#1d4ed8",
    borderRadius: "999px",
    fontSize: "12px",
    fontWeight: "600",
  },
  deleteBtn: {
    padding: "5px 10px",
    backgroundColor: "#fee2e2",
    color: "#b91c1c",
    border: "1px solid #fecaca",
    borderRadius: "5px",
    cursor: "pointer",
    fontSize: "12px",
    fontWeight: "600",
  },
  pagination: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: "16px",
  },
  pageBtn: {
    padding: "6px 12px",
    backgroundColor: "#f3f4f6",
    border: "1px solid #d1d5db",
    borderRadius: "6px",
    cursor: "pointer",
    fontSize: "13px",
  },
};