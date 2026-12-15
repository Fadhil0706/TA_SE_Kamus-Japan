import { useState, useRef } from "react";
import { getCsvTemplateUrl, importWordsCsv } from "../api";

// Parser CSV sederhana untuk pratinjau di sisi client (menangani tanda kutip)
function parseCsvPreview(text, maxRows = 15) {
  const cleanText = text.replace(/^\uFEFF/, ""); // Hapus UTF-8 BOM jika ada
  const lines = cleanText.split(/\r?\n/).filter((line) => line.trim() !== "");
  if (lines.length === 0) return { headers: [], rows: [], totalRows: 0 };

  const parseLine = (line) => {
    const result = [];
    let current = "";
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === '"') {
        inQuotes = !inQuotes;
      } else if (char === "," && !inQuotes) {
        result.push(current.trim());
        current = "";
      } else {
        current += char;
      }
    }
    result.push(current.trim());
    return result;
  };

  const headers = parseLine(lines[0]);
  const dataLines = lines.slice(1);
  const rows = dataLines.slice(0, maxRows).map((line) => {
    const values = parseLine(line);
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = values[idx] || "";
    });
    return obj;
  });

  return { headers, rows, totalRows: dataLines.length };
}

export default function CsvUploader({ onUploadSuccess }) {
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewData, setPreviewData] = useState({ headers: [], rows: [], totalRows: 0 });
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState(null);
  const [errorMsg, setErrorMsg] = useState(null);
  const fileInputRef = useRef(null);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    setStatusMsg(null);
    setErrorMsg(null);

    if (!file) {
      setSelectedFile(null);
      setPreviewData({ headers: [], rows: [], totalRows: 0 });
      return;
    }

    if (!file.name.toLowerCase().endsWith(".csv")) {
      setErrorMsg("File wajib berformat .csv (UTF-8).");
      return;
    }

    setSelectedFile(file);

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result || "";
      const parsed = parseCsvPreview(text, 15);
      setPreviewData(parsed);
    };
    reader.readAsText(file, "UTF-8");
  };

  const handleUpload = async () => {
    if (!selectedFile) return;

    setLoading(true);
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      const result = await importWordsCsv(selectedFile);
      let msg = `✅ ${result.message}`;
      if (result.skipped_rows && result.skipped_rows.length > 0) {
        msg += ` (Baris dilewati karena tidak lengkap: ${result.skipped_rows.join(", ")})`;
      }
      setStatusMsg(msg);
      setSelectedFile(null);
      setPreviewData({ headers: [], rows: [], totalRows: 0 });
      if (fileInputRef.current) fileInputRef.current.value = "";
      if (onUploadSuccess) onUploadSuccess();
    } catch (err) {
      setErrorMsg(`❌ ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={styles.card}>
      <div style={styles.headerRow}>
        <div>
          <h3 style={styles.title}>Import Massal Kosakata (CSV UTF-8)</h3>
          <p style={styles.subtitle}>
            Unggah ribuan kosakata sekaligus. Kata dengan Kanji &amp; Kana yang sama akan otomatis diperbarui (anti-duplikat).
          </p>
        </div>
        <a href={getCsvTemplateUrl()} download="template_kamus_jepang.csv" style={styles.downloadBtn}>
          ⬇ Unduh Template CSV
        </a>
      </div>

      <div style={styles.uploadBox}>
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv"
          onChange={handleFileChange}
          style={styles.fileInput}
        />
        {selectedFile && (
          <button
            onClick={handleUpload}
            disabled={loading}
            style={{
              ...styles.submitBtn,
              opacity: loading ? 0.6 : 1,
            }}
          >
            {loading ? "Mengimpor ke Database..." : `Simpan ${previewData.totalRows} Kosakata ke Database`}
          </button>
        )}
      </div>

      {statusMsg && <div style={styles.successBanner}>{statusMsg}</div>}
      {errorMsg && <div style={styles.errorBanner}>{errorMsg}</div>}

      {/* Tabel Pratinjau Sebelum Upload */}
      {previewData.rows.length > 0 && (
        <div style={styles.previewWrapper}>
          <div style={styles.previewHeader}>
            <strong>Pratinjau Isi File ({selectedFile.name})</strong>
            <span>
              Menampilkan {previewData.rows.length} dari {previewData.totalRows} baris
            </span>
          </div>

          <div style={styles.tableScroll}>
            <table style={styles.table}>
              <thead>
                <tr>
                  <th style={styles.th}>#</th>
                  {previewData.headers.map((header) => (
                    <th key={header} style={styles.th}>
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {previewData.rows.map((row, index) => {
                  const isValid = row.kana && row.romaji && row.meaning_id;
                  return (
                    <tr
                      key={index}
                      style={{
                        backgroundColor: isValid ? "#ffffff" : "#fff1f2",
                      }}
                    >
                      <td style={styles.td}>{index + 2}</td>
                      {previewData.headers.map((header) => (
                        <td key={header} style={styles.td}>
                          {row[header] || <span style={{ color: "#9ca3af" }}>-</span>}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p style={styles.hint}>
            * Baris berwarna merah muda menandakan kolom wajib (<code>kana</code>, <code>romaji</code>, atau <code>meaning_id</code>) kosong dan akan otomatis dilewati saat import.
          </p>
        </div>
      )}
    </div>
  );
}

const styles = {
  card: {
    backgroundColor: "#ffffff",
    border: "1px solid #e5e7eb",
    borderRadius: "10px",
    padding: "20px",
    marginBottom: "24px",
    boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
  },
  headerRow: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    flexWrap: "wrap",
    gap: "12px",
    marginBottom: "16px",
  },
  title: { margin: "0 0 4px 0", fontSize: "18px", color: "#111827" },
  subtitle: { margin: 0, fontSize: "13px", color: "#6b7280" },
  downloadBtn: {
    display: "inline-block",
    padding: "8px 14px",
    backgroundColor: "#f3f4f6",
    color: "#1f2937",
    border: "1px solid #d1d5db",
    borderRadius: "6px",
    textDecoration: "none",
    fontSize: "13px",
    fontWeight: "600",
  },
  uploadBox: {
    display: "flex",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "12px",
    padding: "14px",
    backgroundColor: "#f9fafb",
    border: "1px dashed #9ca3af",
    borderRadius: "8px",
  },
  fileInput: { fontSize: "14px" },
  submitBtn: {
    padding: "9px 16px",
    backgroundColor: "#2563eb",
    color: "#ffffff",
    border: "none",
    borderRadius: "6px",
    fontWeight: "600",
    cursor: "pointer",
  },
  successBanner: {
    marginTop: "12px",
    padding: "10px 14px",
    backgroundColor: "#ecfdf5",
    border: "1px solid #10b981",
    color: "#065f46",
    borderRadius: "6px",
    fontSize: "14px",
  },
  errorBanner: {
    marginTop: "12px",
    padding: "10px 14px",
    backgroundColor: "#fef2f2",
    border: "1px solid #ef4444",
    color: "#991b1b",
    borderRadius: "6px",
    fontSize: "14px",
},
  previewWrapper: { marginTop: "18px" },
  previewHeader: {
    display: "flex",
    justifyContent: "space-between",
    fontSize: "13px",
    color: "#374151",
    marginBottom: "8px",
  },
  tableScroll: {
    overflowX: "auto",
    border: "1px solid #e5e7eb",
    borderRadius: "6px",
  },
  table: {
    width: "100%",
    borderCollapse: "collapse",
    fontSize: "13px",
    fontFamily: "'Noto Sans JP', sans-serif",
  },
  th: {
    backgroundColor: "#f3f4f6",
    textAlign: "left",
    padding: "8px 10px",
    borderBottom: "1px solid #e5e7eb",
    whiteSpace: "nowrap",
  },
  td: {
    padding: "8px 10px",
    borderBottom: "1px solid #f3f4f6",
    whiteSpace: "nowrap",
  },
  hint: { fontSize: "12px", color: "#6b7280", marginTop: "6px" },
};