import { useState, useEffect, useCallback } from "react";
import { toast } from "sonner";
import {
  searchWords,
  deleteWord,
  getSavedUser,
  downloadWordsCsv,
  batchDeleteWords,
  ubahJenisKata,
} from "../api";
import CsvUploader, { JENIS_OPTIONS } from "../components/CsvUploader";

const LABEL_JENIS = JENIS_OPTIONS.map((j) => j.label);
import UserManager from "../components/UserManager";

export default function AdminDashboard() {
  const user = getSavedUser();
  const [words, setWords] = useState([]);
  const [total, setTotal] = useState(0);
  const [query, setQuery] = useState("");
  const [jlptFilter, setJlptFilter] = useState("");
  const [jenisFilter, setJenisFilter] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [tab, setTab] = useState("kamus");
  const [pilihKata, setPilihKata] = useState(new Set());
  const [hapusMassal, setHapusMassal] = useState(false);
  const [simpanJenis, setSimpanJenis] = useState(null);


  const limit = 20;

  const fetchWordsList = useCallback(async () => {
    setLoading(true);
    try {
      const data = await searchWords({
        q: query,
        jlpt: jlptFilter,
        jenis: jenisFilter,
        page,
        limit,
      });
      setWords(data.items);
      setTotal(data.total);
      setPilihKata(new Set());
    } catch (err) {
      toast.error("Gagal memuat data kamus", { description: err.message });
    } finally {
      setLoading(false);
    }
  }, [query, jlptFilter, jenisFilter, page]);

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

  const handleUbahJenis = async (word, jenisBaru) => {
    if (!jenisBaru || jenisBaru === (word.part_of_speech || "")) return;
    const label = word.kanji ? `${word.kanji} (${word.kana})` : word.kana;
    setSimpanJenis(word.id);
    try {
      const hasil = await ubahJenisKata(word.id, jenisBaru);
      setWords((prev) =>
        prev.map((w) =>
          w.id === word.id ? { ...w, part_of_speech: hasil.part_of_speech } : w
        )
      );
      toast.success("Jenis kosakata diperbarui", {
        description: `${label} → ${hasil.part_of_speech}`,
      });
    } catch (err) {
      toast.error("Gagal mengubah jenis kosakata", { description: err.message });
      fetchWordsList();
    } finally {
      setSimpanJenis(null);
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const hasil = await downloadWordsCsv({ q: query, jlpt: jlptFilter, jenis: jenisFilter });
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

            <select
              value={jenisFilter}
              onChange={(e) => {
                setJenisFilter(e.target.value);
                setPage(1);
              }}
              className="select"
              aria-label="Filter jenis kosakata"
            >
              <option value="">Semua Jenis Kata</option>
              {JENIS_OPTIONS.map((j) => (
                <option key={j.value} value={j.value}>
                  {j.label}
                </option>
              ))}
              <option value="lainnya">Lainnya (belum bergolongan)</option>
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
                <th className="col-aksi">Aksi</th>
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
                    <td>
                      <select
                        className="select select--jenis"
                        value={w.part_of_speech || ""}
                        onChange={(event) => handleUbahJenis(w, event.target.value)}
                        disabled={simpanJenis === w.id}
                        aria-label={`Jenis kata untuk ${w.kanji || w.kana}`}
                        title="Pilih jenis kosakata"
                      >
                        {!w.part_of_speech && <option value="">— belum diisi —</option>}
                        {w.part_of_speech && !LABEL_JENIS.includes(w.part_of_speech) && (
                          <option value={w.part_of_speech}>{w.part_of_speech}</option>
                        )}
                        {JENIS_OPTIONS.map((j) => (
                          <option key={j.value} value={j.label}>
                            {j.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <span className="badge badge--jlpt">{w.jlpt_level}</span>
                    </td>
                    <td>{w.jumlah_contoh ?? w.examples?.length ?? 0} kalimat</td>
                    <td className="col-aksi">
                      <button
                        type="button"
                        onClick={() => handleDelete(w)}
                        className="btn-ikon btn-ikon--hapus"
                        title="Hapus kosakata"
                        aria-label={`Hapus kosakata ${w.kanji || w.kana}`}
                      >
                        🗑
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
