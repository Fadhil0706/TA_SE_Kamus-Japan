import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import Modal from "../components/Modal";
import FlashcardModal from "../components/FlashcardModal";
import QuizModal from "../components/QuizModal";
import {
  getFolders,
  createFolder,
  updateFolder,
  deleteFolder,
  importPersonalCsv,
  getPersonalWords,
  movePersonalWord,
  deletePersonalWord,
  savePersonalSession,
  getCsvTemplateUrl,
  batchMoveItems,
  batchDeleteItems,
  pickPersonalWords,
  downloadPersonalCsv,
} from "../api";

/** Ratakan pohon folder jadi daftar untuk <select> (dengan indentasi). */
function ratakan(nodes, kedalaman = 0, hasil = [], kecuali = new Set()) {
  for (const n of nodes) {
    if (kecuali.has(n.id)) continue;
    hasil.push({ id: n.id, label: `${"— ".repeat(kedalaman)}${n.name}` });
    ratakan(n.children, kedalaman + 1, hasil, kecuali);
  }
  return hasil;
}

/** Semua id di bawah sebuah simpul (untuk mengecualikan pilihan saat pindah folder). */
function idTurunan(node, hasil = new Set()) {
  hasil.add(node.id);
  for (const anak of node.children) idTurunan(anak, hasil);
  return hasil;
}

function cariSimpul(nodes, id) {
  for (const n of nodes) {
    if (n.id === id) return n;
    const ketemu = cariSimpul(n.children, id);
    if (ketemu) return ketemu;
  }
  return null;
}

function SimpulFolder({ node, aktifId, terbuka, onToggle, onPilih, onAksi, pilihFolder, onCentangFolder }) {
  const dibuka = terbuka.has(node.id);
  const punyaAnak = node.children.length > 0;

  return (
    <li className="tree-node">
      <div className={`tree-row${aktifId === node.id ? " is-active" : ""}`}>
        <input
          type="checkbox"
          className="tree-check"
          checked={pilihFolder.has(node.id)}
          onChange={(event) => onCentangFolder(node.id, event.target.checked)}
          aria-label={`Pilih folder ${node.name}`}
          title="Pilih folder"
        />
        <button
          type="button"
          className="tree-toggle"
          onClick={() => punyaAnak && onToggle(node.id)}
          aria-label={punyaAnak ? (dibuka ? "Tutup subfolder" : "Buka subfolder") : "Tanpa subfolder"}
          disabled={!punyaAnak}
        >
          {punyaAnak ? (dibuka ? "▾" : "▸") : "·"}
        </button>

        <button
          type="button"
          className="tree-name"
          onClick={() => onPilih(node.id)}
          title={node.name}
        >
          📁 <span>{node.name}</span>
          <span className="tree-count">{node.total_words}</span>
        </button>

        <span className="tree-actions">
          <button type="button" title="Tambah subfolder" onClick={() => onAksi("baru", node)}>
            ＋
          </button>
          <button type="button" title="Ganti nama" onClick={() => onAksi("ubah", node)}>
            ✎
          </button>
          <button type="button" title="Pindahkan folder" onClick={() => onAksi("pindah", node)}>
            ⇄
          </button>
          <button type="button" title="Hapus folder" onClick={() => onAksi("hapus", node)}>
            🗑
          </button>
        </span>
      </div>

      {punyaAnak && dibuka && (
        <ul className="tree-children">
          {node.children.map((anak) => (
            <SimpulFolder
              key={anak.id}
              node={anak}
              aktifId={aktifId}
              terbuka={terbuka}
              onToggle={onToggle}
              onPilih={onPilih}
              onAksi={onAksi}
              pilihFolder={pilihFolder}
              onCentangFolder={onCentangFolder}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

export default function CollectionPage({ embedded = false }) {
  const fileRef = useRef(null);
  const [pohon, setPohon] = useState([]);
  const [ringkas, setRingkas] = useState({ total_words: 0, words_without_folder: 0 });
  const [folderAktif, setFolderAktif] = useState(null); // null = semua kata
  const [terbuka, setTerbuka] = useState(new Set());
  const [kata, setKata] = useState([]);
  const [memuat, setMemuat] = useState(true);
  const [mengimpor, setMengimpor] = useState(false);
  const [cari, setCari] = useState("");

  const [modalFolder, setModalFolder] = useState(null); // {mode, node}
  const [namaFolder, setNamaFolder] = useState("");
  const [indukPilihan, setIndukPilihan] = useState("");
  const [menyimpanFolder, setMenyimpanFolder] = useState(false);

  // Latihan aktif: { jenis: "flashcard"|"kuis", words, label, folderId }
  const [deck, setDeck] = useState(null);

  // --- Pilihan banyak item (folder & kata) ---
  const [pilihFolder, setPilihFolder] = useState(new Set());
  const [pilihKata, setPilihKata] = useState(new Set());
  const [modalKelompok, setModalKelompok] = useState(false);
  const [tujuanKelompok, setTujuanKelompok] = useState("");
  const [namaKelompokBaru, setNamaKelompokBaru] = useState("");
  const [prosesMassal, setProsesMassal] = useState(false);
  const [mengekspor, setMengekspor] = useState(false);

  const muatPohon = useCallback(async () => {
    try {
      const data = await getFolders();
      setPohon(data.folders || []);
      setRingkas({ total_words: data.total_words, words_without_folder: data.words_without_folder });
      return data;
    } catch (err) {
      toast.error("Gagal memuat folder", { description: err.message });
      return null;
    }
  }, []);

  const muatKata = useCallback(async () => {
    setMemuat(true);
    try {
      const data = await getPersonalWords({
        folder_id: folderAktif,
        include_children: true,
        q: cari,
      });
      setKata(Array.isArray(data) ? data : []);
    } catch (err) {
      toast.error("Gagal memuat koleksi", { description: err.message });
    } finally {
      setMemuat(false);
    }
  }, [folderAktif, cari]);

  useEffect(() => {
    muatPohon().then((data) => {
      if (data?.folders?.length) setTerbuka(new Set([data.folders[0].id]));
    });
  }, [muatPohon]);

  useEffect(() => {
    muatKata();
  }, [muatKata]);

  const simpulAktif = useMemo(
    () => (folderAktif ? cariSimpul(pohon, folderAktif) : null),
    [pohon, folderAktif]
  );

  const opsiInduk = useMemo(() => {
    const kecuali = modalFolder?.node && modalFolder.mode !== "baru" ? idTurunan(modalFolder.node) : new Set();
    return ratakan(pohon, 0, [], kecuali);
  }, [pohon, modalFolder]);

  const opsiPindahKata = useMemo(() => ratakan(pohon), [pohon]);

  const toggleFolder = (id) =>
    setTerbuka((prev) => {
      const baru = new Set(prev);
      if (baru.has(id)) baru.delete(id);
      else baru.add(id);
      return baru;
    });

  const bukaModalBaru = (node = null) => {
    setModalFolder({ mode: "baru", node });
    setNamaFolder("");
    setIndukPilihan(node ? String(node.id) : folderAktif ? String(folderAktif) : "");
  };

  const bukaModalUbah = (node) => {
    setModalFolder({ mode: "ubah", node });
    setNamaFolder(node.name);
    setIndukPilihan("");
  };

  const bukaModalPindah = (node) => {
    setModalFolder({ mode: "pindah", node });
    setNamaFolder(node.name);
    setIndukPilihan(node.parent_id ? String(node.parent_id) : "");
  };

  const aksiFolder = async (aksi, node) => {
    if (aksi === "baru") return bukaModalBaru(node);
    if (aksi === "ubah") return bukaModalUbah(node);
    if (aksi === "pindah") return bukaModalPindah(node);
    if (aksi === "hapus") {
      const yakin = window.confirm(
        `Hapus folder "${node.name}"? Seluruh subfolder dan ${node.total_words} kata di dalamnya ikut terhapus.`
      );
      if (!yakin) return;
      try {
        const hasil = await deleteFolder(node.id);
        toast.success("Folder dihapus", {
          description: `${hasil.folders_deleted} folder, ${hasil.words_deleted} kata terhapus`,
        });
        if (folderAktif && (folderAktif === node.id || cariSimpul(node.children, folderAktif))) {
          setFolderAktif(null);
        }
        await muatPohon();
        await muatKata();
      } catch (err) {
        toast.error("Gagal menghapus folder", { description: err.message });
      }
    }
  };

  const simpanFolder = async (event) => {
    event.preventDefault();
    if (!namaFolder.trim()) {
      toast.error("Nama folder wajib diisi");
      return;
    }
    setMenyimpanFolder(true);
    try {
      if (modalFolder.mode === "baru") {
        const hasil = await createFolder({
          name: namaFolder.trim(),
          parent_id: indukPilihan ? Number(indukPilihan) : null,
        });
        toast.success(`Folder "${hasil.name}" dibuat`);
        if (indukPilihan) {
          setTerbuka((prev) => new Set(prev).add(Number(indukPilihan)));
        }
      } else {
        const payload = { name: namaFolder.trim() };
        if (modalFolder.mode === "pindah") {
          payload.parent_id = indukPilihan ? Number(indukPilihan) : null;
        }
        await updateFolder(modalFolder.node.id, payload);
        toast.success(modalFolder.mode === "pindah" ? "Folder dipindahkan" : "Nama folder diubah");
      }
      setModalFolder(null);
      await muatPohon();
    } catch (err) {
      toast.error("Gagal menyimpan folder", { description: err.message });
    } finally {
      setMenyimpanFolder(false);
    }
  };

  const pilihBerkas = async (event) => {
    const berkas = event.target.files?.[0];
    if (!berkas) return;
    setMengimpor(true);
    try {
      const hasil = await importPersonalCsv(berkas, folderAktif);
      toast.success(hasil.message, {
        description: `${hasil.added} kata baru, ${hasil.updated} diperbarui${
          hasil.skipped_rows?.length ? `, ${hasil.skipped_rows.length} baris dilewati` : ""
        }`,
      });
      await muatPohon();
      await muatKata();
    } catch (err) {
      toast.error("Gagal mengimpor", { description: err.message });
    } finally {
      setMengimpor(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const eksporKoleksi = async () => {
    setMengekspor(true);
    try {
      const hasil = await downloadPersonalCsv({ folder_id: folderAktif });
      toast.success("Koleksi pribadi diekspor", {
        description: `${hasil.filename} · ${Math.max(1, Math.round(hasil.size / 1024))} KB`,
      });
    } catch (err) {
      toast.error("Gagal mengekspor koleksi", { description: err.message });
    } finally {
      setMengekspor(false);
    }
  };

  const pindahKata = async (wordId, tujuan) => {
    try {
      await movePersonalWord(wordId, tujuan === "" ? null : Number(tujuan));
      toast.success("Kata dipindahkan");
      await muatPohon();
      await muatKata();
    } catch (err) {
      toast.error("Gagal memindahkan kata", { description: err.message });
    }
  };

  const hapusKata = async (word) => {
    if (!window.confirm(`Hapus "${word.kanji || word.kana}" dari koleksi pribadi?`)) return;
    try {
      await deletePersonalWord(word.id);
      toast.success("Kata dihapus");
      await muatPohon();
      await muatKata();
    } catch (err) {
      toast.error("Gagal menghapus kata", { description: err.message });
    }
  };

  const bukaLatihan = (jenis, words, label, folderId, namaLabel) => {
    if (!words.length) {
      toast.info("Koleksi kosong", { description: "Impor file CSV dulu ke folder ini." });
      return;
    }
    if (words.length < 3) {
      toast.info("Perlu minimal 3 kata untuk latihan", {
        description: `Baru ada ${words.length} kata.`,
      });
      return;
    }
    toast.info(`Latihan dari ${namaLabel}`, { description: `${words.length} kata siap dipelajari` });
    setDeck({ jenis, words, label, folderId });
  };

  /** Latihan dari isi folder yang sedang dibuka (atau semua kata). */
  const latih = (jenis) => {
    const nama = simpulAktif ? simpulAktif.name : "Semua kata";
    bukaLatihan(jenis, kata, simpulAktif ? simpulAktif.name : "Semua kata", folderAktif, nama);
  };

  /** Latihan dari item yang dicentang (beberapa folder sekaligus + kata terpilih). */
  const latihPilihan = async (jenis) => {
    setProsesMassal(true);
    try {
      const kataPilihan = await pickPersonalWords({
        folder_ids: [...pilihFolder],
        word_ids: [...pilihKata],
      });

      const bagian = [];
      if (pilihFolder.size) bagian.push(`${pilihFolder.size} folder`);
      if (pilihKata.size) bagian.push(`${pilihKata.size} kata`);
      const label = bagian.join(" + ") || "pilihan";

      // Satu folder dan tanpa kata terpisah → catat folder_id-nya
      const satuFolder =
        pilihFolder.size === 1 && pilihKata.size === 0 ? [...pilihFolder][0] : null;

      bukaLatihan(jenis, Array.isArray(kataPilihan) ? kataPilihan : [], label, satuFolder, label);
    } catch (err) {
      toast.error("Gagal menyiapkan latihan", { description: err.message });
    } finally {
      setProsesMassal(false);
    }
  };

  // ---- Pilihan banyak (checkbox) ----
  const centangFolder = (id, nilai) =>
    setPilihFolder((lama) => {
      const baru = new Set(lama);
      if (nilai) baru.add(id);
      else baru.delete(id);
      return baru;
    });

  const centangKata = (id, nilai) =>
    setPilihKata((lama) => {
      const baru = new Set(lama);
      if (nilai) baru.add(id);
      else baru.delete(id);
      return baru;
    });

  const semuaKataTercentang = kata.length > 0 && kata.every((w) => pilihKata.has(w.id));
  const sebagianKataTercentang = pilihKata.size > 0 && !semuaKataTercentang;

  const centangSemuaKata = (nilai) =>
    setPilihKata(() => (nilai ? new Set(kata.map((w) => w.id)) : new Set()));

  const bersihkanPilihan = () => {
    setPilihFolder(new Set());
    setPilihKata(new Set());
  };

  const totalDipilih = pilihFolder.size + pilihKata.size;

  const bukaModalKelompok = () => {
    setTujuanKelompok(folderAktif ? String(folderAktif) : "");
    setNamaKelompokBaru("");
    setModalKelompok(true);
  };

  const simpanKelompok = async (event) => {
    event.preventDefault();
    setProsesMassal(true);
    try {
      let tujuanId = tujuanKelompok ? Number(tujuanKelompok) : null;

      // Bila nama folder baru diisi → buat dulu, lalu jadikan tujuan
      if (namaKelompokBaru.trim()) {
        const folderBaru = await createFolder({
          name: namaKelompokBaru.trim(),
          parent_id: tujuanId,
        });
        tujuanId = folderBaru.id;
        if (tujuanId) setTerbuka((prev) => new Set(prev).add(tujuanId));
      }

      const hasil = await batchMoveItems({
        folder_ids: [...pilihFolder],
        word_ids: [...pilihKata],
        target_folder_id: tujuanId,
      });
      toast.success(hasil.message, {
        description: `${hasil.folders_moved} folder, ${hasil.words_moved} kata dipindahkan`,
      });
      setModalKelompok(false);
      bersihkanPilihan();
      await muatPohon();
      await muatKata();
    } catch (err) {
      toast.error("Gagal mengelompokkan", { description: err.message });
    } finally {
      setProsesMassal(false);
    }
  };

  const hapusTerpilih = async () => {
    const pesan = `Hapus ${totalDipilih} item terpilih?${
      pilihFolder.size ? `\nSemua isi di dalam ${pilihFolder.size} folder ikut terhapus.` : ""
    }`;
    if (!window.confirm(pesan)) return;
    setProsesMassal(true);
    try {
      const hasil = await batchDeleteItems({
        folder_ids: [...pilihFolder],
        word_ids: [...pilihKata],
      });
      toast.success(hasil.message, {
        description: `${hasil.folders_deleted} folder, ${hasil.words_deleted} kata dihapus`,
      });
      // Bila folder aktif termasuk yang dihapus → kembali ke "Semua kata"
      if (folderAktif && pilihFolder.has(folderAktif)) setFolderAktif(null);
      bersihkanPilihan();
      await muatPohon();
      await muatKata();
    } catch (err) {
      toast.error("Gagal menghapus", { description: err.message });
    } finally {
      setProsesMassal(false);
    }
  };

  const simpanSesiPribadi = async ({ answers }) => {
    const total = answers.length;
    const benar = answers.filter((a) => a.is_correct).length;
    try {
      await savePersonalSession({
        folder_id: deck?.folderId ?? null,
        label: deck?.label ?? null,
        total_questions: total,
        correct_answers: benar,
      });
    } catch (err) {
      toast.error("Gagal menyimpan hasil latihan", { description: err.message });
    }
  };

  return (
    <div className={embedded ? "collection-embedded" : "page"}>
      <div className="admin__head">
        <div>
          <h1 className="admin__title">Koleksi Pribadi</h1>
          <p className="admin__sub">
            Folder bersarang untuk menyimpan kosakata hasil impormu sendiri — terpisah dari kamus utama.
          </p>
        </div>
      </div>

      <div className="collection-grid">
        {/* Panel folder */}
        <aside className="panel folder-panel">
          <div className="panel__head">
            <div>
              <h2 className="panel__title">Folder</h2>
              <p className="panel__desc">{ringkas.total_words} kata tersimpan</p>
            </div>
            <button type="button" className="btn btn--sm btn--primary" onClick={() => bukaModalBaru(null)}>
              ＋ Folder
            </button>
          </div>

          <button
            type="button"
            className={`tree-root${folderAktif === null ? " is-active" : ""}`}
            onClick={() => setFolderAktif(null)}
          >
            🗂️ Semua kata <span className="tree-count">{ringkas.total_words}</span>
          </button>

          <ul className="tree">
            {pohon.map((node) => (
              <SimpulFolder
                key={node.id}
                node={node}
                aktifId={folderAktif}
                terbuka={terbuka}
                onToggle={toggleFolder}
                onPilih={setFolderAktif}
                onAksi={aksiFolder}
                pilihFolder={pilihFolder}
                onCentangFolder={centangFolder}
              />
            ))}
            {!pohon.length && (
              <li className="hint" style={{ padding: "8px 4px" }}>
                Belum ada folder. Tekan ＋ Folder untuk mulai.
              </li>
            )}
          </ul>

          {ringkas.words_without_folder > 0 && (
            <p className="hint" style={{ marginTop: "10px" }}>
              {ringkas.words_without_folder} kata belum masuk folder mana pun.
            </p>
          )}
        </aside>

        {/* Panel isi folder */}
        <section className="panel collection-main">
          <div className="panel__head">
            <div>
              <h2 className="panel__title">
                {simpulAktif ? simpulAktif.name : "Semua kata koleksi pribadi"}
              </h2>
              <p className="panel__desc">
                {simpulAktif
                  ? `Termasuk subfolder · ${simpulAktif.total_words} kata`
                  : `${kata.length} kata ditampilkan`}
              </p>
            </div>

            <div className="toolbar-inline">
              <button
                type="button"
                className="btn btn--sm"
                onClick={() => latih("flashcard")}
                title="Latihan kartu dari folder aktif"
              >
                🎴 Flashcard
              </button>
              <button
                type="button"
                className="btn btn--sm btn--primary"
                onClick={() => latih("kuis")}
                title="Kuis dari folder aktif"
              >
                🎯 Kuis
              </button>
            </div>
          </div>

          {/* Bilah aksi untuk item yang dicentang */}
          {totalDipilih > 0 && (
            <div className="pilih-bar" role="region" aria-label="Aksi untuk item terpilih">
              <span className="pilih-bar__info">
                ✅ <b>{totalDipilih}</b> item dipilih
                <span className="pilih-bar__rincian">
                  ({pilihFolder.size} folder · {pilihKata.size} kata)
                </span>
              </span>
              <div className="toolbar-inline">
                <button
                  type="button"
                  className="btn btn--sm btn--soft"
                  onClick={() => latihPilihan("flashcard")}
                  disabled={prosesMassal}
                  title="Flashcard dari folder/kata yang dicentang"
                >
                  🎴 Flashcard
                </button>
                <button
                  type="button"
                  className="btn btn--sm btn--primary"
                  onClick={() => latihPilihan("kuis")}
                  disabled={prosesMassal}
                  title="Kuis dari folder/kata yang dicentang"
                >
                  🎯 Kuis
                </button>
                <button
                  type="button"
                  className="btn btn--sm"
                  onClick={bukaModalKelompok}
                  disabled={prosesMassal}
                >
                  📁 Kelompokkan…
                </button>
                <button
                  type="button"
                  className="btn btn--sm btn--danger"
                  onClick={hapusTerpilih}
                  disabled={prosesMassal}
                >
                  🗑 Hapus
                </button>
                <button type="button" className="btn btn--sm" onClick={bersihkanPilihan} disabled={prosesMassal}>
                  Batal
                </button>
              </div>
            </div>
          )}

          {/* Impor CSV */}
          <div className="collection-import">
            <input
              ref={fileRef}
              type="file"
              accept=".csv"
              className="sr-only"
              id="impor-pribadi"
              onChange={pilihBerkas}
              disabled={mengimpor}
            />
            <label htmlFor="impor-pribadi" className={`btn btn--sm btn--soft${mengimpor ? " is-disabled" : ""}`}>
              {mengimpor ? "Mengimpor..." : "⬆ Impor CSV ke folder ini"}
            </label>
            <a href={getCsvTemplateUrl()} download="template_kamus_jepang.csv" className="btn btn--sm">
              ⬇ Template
            </a>
            <button
              type="button"
              className="btn btn--sm"
              onClick={eksporKoleksi}
              disabled={mengekspor}
              title="Unduh isi folder aktif (atau semua koleksi) sebagai CSV"
            >
              {mengekspor ? "Mengekspor..." : "⬇ Ekspor CSV"}
            </button>
            <span className="hint" style={{ marginLeft: "auto" }}>
              Kolom wajib: kana, romaji, meaning_id
            </span>
          </div>

          <input
            type="text"
            className="input"
            placeholder="Cari di koleksi pribadi..."
            value={cari}
            onChange={(e) => setCari(e.target.value)}
            style={{ marginBottom: "12px" }}
          />

          {memuat ? (
            <p className="hint">Memuat koleksi...</p>
          ) : kata.length === 0 ? (
            <p className="hint">
              Belum ada kata di {simpulAktif ? `folder "${simpulAktif.name}"` : "koleksi pribadimu"}. Impor
              file CSV untuk mulai.
            </p>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th className="col-check">
                      <input
                        type="checkbox"
                        checked={semuaKataTercentang}
                        ref={(el) => {
                          if (el) el.indeterminate = sebagianKataTercentang;
                        }}
                        onChange={(event) => centangSemuaKata(event.target.checked)}
                        aria-label="Pilih semua kata yang tampil"
                        title="Pilih semua"
                      />
                    </th>
                    <th>Kanji</th>
                    <th>Kana</th>
                    <th>Arti</th>
                    <th>Level</th>
                    <th>Folder</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {kata.map((w) => (
                    <tr key={w.id} className={pilihKata.has(w.id) ? "is-selected" : ""}>
                      <td className="col-check">
                        <input
                          type="checkbox"
                          checked={pilihKata.has(w.id)}
                          onChange={(event) => centangKata(w.id, event.target.checked)}
                          aria-label={`Pilih ${w.kanji || w.kana}`}
                        />
                      </td>
                      <td className="jp-font">{w.kanji || "-"}</td>
                      <td className="jp-font">{w.kana}</td>
                      <td>{w.meaning_id}</td>
                      <td>{w.jlpt_level}</td>
                      <td>
                        <select
                          className="input input--sm"
                          value={w.folder_id ?? ""}
                          onChange={(e) => pindahKata(w.id, e.target.value)}
                          aria-label="Pindahkan ke folder"
                        >
                          <option value="">(tanpa folder)</option>
                          {opsiPindahKata.map((o) => (
                            <option key={o.id} value={o.id}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <button type="button" className="btn btn--sm btn--danger" onClick={() => hapusKata(w)}>
                          Hapus
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Modal kelompokkan item terpilih */}
      {modalKelompok && (
        <Modal onClose={() => setModalKelompok(false)} title={`Kelompokkan ${totalDipilih} item`}>
          <p className="hint" style={{ marginTop: 0 }}>
            Pindahkan {pilihFolder.size} folder dan {pilihKata.size} kata ke satu folder tujuan.
          </p>
          <form onSubmit={simpanKelompok}>
            <div className="field">
              <label className="field__label" htmlFor="tujuan-kelompok">
                Folder tujuan yang sudah ada
              </label>
              <select
                id="tujuan-kelompok"
                className="input"
                value={tujuanKelompok}
                onChange={(e) => setTujuanKelompok(e.target.value)}
              >
                <option value="">(akar — keluar dari folder)</option>
                {opsiInduk.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label className="field__label" htmlFor="nama-kelompok-baru">
                …atau buat folder baru bernama
              </label>
              <input
                id="nama-kelompok-baru"
                className="input"
                value={namaKelompokBaru}
                onChange={(e) => setNamaKelompokBaru(e.target.value)}
                placeholder="contoh: Bab 1 — Kata Kerja"
                maxLength={60}
              />
              <p className="hint" style={{ marginTop: "6px" }}>
                Folder baru dibuat di dalam folder tujuan di atas, lalu semua item terpilih langsung dipindahkan ke
                sana.
              </p>
            </div>

            <div className="modal__controls">
              <button type="button" className="btn" onClick={() => setModalKelompok(false)}>
                Batal
              </button>
              <button type="submit" className="btn btn--primary" disabled={prosesMassal}>
                {prosesMassal ? "Memproses..." : "Kelompokkan"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Modal folder */}
      {modalFolder && (
        <Modal
          onClose={() => setModalFolder(null)}
          title={
            modalFolder.mode === "baru"
              ? modalFolder.node
                ? `Subfolder baru di "${modalFolder.node.name}"`
                : "Folder baru"
              : modalFolder.mode === "pindah"
              ? `Pindahkan "${modalFolder.node.name}"`
              : "Ganti nama folder"
          }
        >
          <form onSubmit={simpanFolder}>
            {modalFolder.mode !== "pindah" && (
              <div className="field">
                <label className="field__label" htmlFor="nama-folder">
                  Nama folder
                </label>
                <input
                  id="nama-folder"
                  className="input"
                  value={namaFolder}
                  onChange={(e) => setNamaFolder(e.target.value)}
                  maxLength={60}
                  autoFocus
                  required
                />
              </div>
            )}

            {(modalFolder.mode === "baru" || modalFolder.mode === "pindah") && (
              <div className="field">
                <label className="field__label" htmlFor="induk-folder">
                  {modalFolder.mode === "pindah" ? "Pindah ke dalam" : "Induk folder (opsional)"}
                </label>
                <select
                  id="induk-folder"
                  className="input"
                  value={indukPilihan}
                  onChange={(e) => setIndukPilihan(e.target.value)}
                >
                  <option value="">(Main Folder)</option>
                  {opsiInduk.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="modal__controls">
              <button type="button" className="btn" onClick={() => setModalFolder(null)}>
                Batal
              </button>
              <button type="submit" className="btn btn--primary" disabled={menyimpanFolder}>
                {menyimpanFolder ? "Menyimpan..." : "Simpan"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {deck?.jenis === "flashcard" && (
        <FlashcardModal
          words={deck.words}
          onClose={() => setDeck(null)}
          onSubmitSession={simpanSesiPribadi}
        />
      )}

      {deck?.jenis === "kuis" && (
        <QuizModal
          words={deck.words}
          onClose={() => setDeck(null)}
          onSubmitSession={simpanSesiPribadi}
        />
      )}
    </div>
  );
}
