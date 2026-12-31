import { useState, useRef } from "react";
import { getCsvTemplateUrl, importWordsCsv } from "../api";

// Nilai & label harus sama dengan JENIS di backend/app/jenis_kata.py
export const JENIS_OPTIONS = [
  { value: "benda", label: "Kata Benda" },
  { value: "sifat-i", label: "Kata Sifat - i" },
  { value: "sifat-na", label: "Kata Sifat - na" },
  { value: "kerja-1", label: "Kata Kerja Gol. 1" },
  { value: "kerja-2", label: "Kata Kerja Gol. 2" },
  { value: "kerja-3", label: "Kata Kerja Gol. 3" },
  { value: "jidoshi", label: "Jidoshi (Intransitif)" },
  { value: "tadoshi", label: "Tadoshi (Transitif)" },
];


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
  const [jenisDefault, setJenisDefault] = useState("");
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
      const result = await importWordsCsv(selectedFile, jenisDefault);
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
    <div className="panel">
      <div className="panel__head">
        <div>
          <h2 className="panel__title">Import Massal Kosakata (CSV UTF-8)</h2>
          <p className="panel__desc">
            Unggah ribuan kosakata sekaligus. Kata dengan kanji &amp; kana yang sama akan otomatis
            diperbarui (anti-duplikat).
          </p>
        </div>
        <a
          href={getCsvTemplateUrl()}
          download="template_kamus_jepang.csv"
          className="btn btn--sm"
        >
          ⬇ Unduh Template CSV
        </a>
      </div>

      <div className="csv-import-row">
        <div className="dropzone">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv"
            onChange={handleFileChange}
            className="file-input"
            aria-label="Pilih berkas CSV untuk diimpor"
          />
          {selectedFile && (
            <button type="button" onClick={handleUpload} disabled={loading} className="btn btn--primary">
              {loading
                ? "Mengimpor ke Database..."
                : `Simpan ${previewData.totalRows} Kosakata ke Database`}
            </button>
          )}
        </div>

        <div className="field csv-import-jenis">
          <label className="field__label" htmlFor="csv-jenis-default">
            Jika kolom <code>jenis</code> kosong, anggap:
          </label>
          <select
            id="csv-jenis-default"
            className="input"
            value={jenisDefault}
            onChange={(e) => setJenisDefault(e.target.value)}
          >
            <option value="">— ikuti kolom part_of_speech di file (perilaku lama) —</option>
            {JENIS_OPTIONS.map((j) => (
              <option key={j.value} value={j.value}>
                {j.label}
              </option>
            ))}
          </select>
          <p className="hint" style={{ margin: "6px 0 0" }}>
            File tanpa kolom jenis → semua baris masuk jenis ini. Kolom <code>jenis</code> di CSV
            tetap dipakai bila terisi.
          </p>
        </div>
      </div>

      {statusMsg && <div className="notice notice--ok">{statusMsg}</div>}
      {errorMsg && <div className="notice notice--err">{errorMsg}</div>}

      {/* Tabel Pratinjau Sebelum Upload */}
      {previewData.rows.length > 0 && (
        <div style={{ marginTop: "18px" }}>
          <div className="preview-head">
            <span>
              Pratinjau isi file <strong>{selectedFile.name}</strong>
            </span>
            <span>
              Menampilkan {previewData.rows.length} dari {previewData.totalRows} baris
            </span>
          </div>

          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>#</th>
                  {previewData.headers.map((header) => (
                    <th key={header}>{header}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {previewData.rows.map((row, index) => {
                  const isValid = row.kana && row.romaji && row.meaning_id;
                  return (
                    <tr
                      key={index}
                      style={{ backgroundColor: isValid ? undefined : "#fff1f2" }}
                    >
                      <td>{index + 2}</td>
                      {previewData.headers.map((header) => (
                        <td key={header}>
                          {row[header] || <span style={{ color: "#9ca3af" }}>-</span>}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="hint">
            * Baris berwarna merah muda menandakan kolom wajib (<code>kana</code>,{" "}
            <code>romaji</code>, atau <code>meaning_id</code>) kosong dan akan otomatis dilewati
            saat import.
          </p>
        </div>
      )}
    </div>
  );
}
