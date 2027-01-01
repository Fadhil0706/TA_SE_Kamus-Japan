import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import Modal from "./Modal";
import {
  listUsers,
  setUserRole,
  deleteUser,
  getUserProgress,
  getSavedUser,
} from "../api";

const URUTAN_LEVEL = ["N5", "N4", "N3", "N2", "N1", "Umum"];

function keTanggal(iso) {
  if (!iso) return null;
  const t = new Date(iso);
  return Number.isNaN(t.getTime()) ? null : t;
}

function waktuRelatif(iso) {
  const t = keTanggal(iso);
  if (!t) return "-";
  const selisih = (Date.now() - t.getTime()) / 1000;
  if (selisih < 60) return "baru saja";
  if (selisih < 3600) return `${Math.floor(selisih / 60)} menit lalu`;
  if (selisih < 86400) return `${Math.floor(selisih / 3600)} jam lalu`;
  if (selisih < 86400 * 30) return `${Math.floor(selisih / 86400)} hari lalu`;
  return t.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });
}

function tanggal(iso) {
  const t = keTanggal(iso);
  if (!t) return "-";
  return t.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });
}

export default function UserManager() {
  const saya = getSavedUser();
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [ringkasan, setRingkasan] = useState({ total_users: 0, aktif_7_hari: 0, rata_akurasi: 0 });
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sortBy, setSortBy] = useState("");
  const [loading, setLoading] = useState(true);
  const [sedangProses, setSedangProses] = useState(null);
  const [detail, setDetail] = useState(null);

  const limit = 10;

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const data = await listUsers({
        q,
        page,
        limit,
        status: statusFilter,
        sort: sortBy,
      });
      setItems(data.items || []);
      setTotal(data.total || 0);
      if (data.ringkasan) setRingkasan(data.ringkasan);
    } catch (err) {
      toast.error("Gagal memuat pengguna", { description: err.message });
    } finally {
      setLoading(false);
    }
  }, [q, page, statusFilter, sortBy]);

  useEffect(() => {
    muat();
  }, [muat]);

  const ubahPeran = async (user, peran) => {
    setSedangProses(user.id);
    try {
      const hasil = await setUserRole(user.id, peran);
      toast.success(hasil.message);
      await muat();
    } catch (err) {
      toast.error("Gagal mengubah peran", { description: err.message });
    } finally {
      setSedangProses(null);
    }
  };

  const hapus = async (user) => {
    const yakin = window.confirm(
      `Hapus pengguna "${user.username}"? Bookmark, koleksi pribadi, dan riwayat kuisnya ikut terhapus.`
    );
    if (!yakin) return;
    setSedangProses(user.id);
    try {
      const hasil = await deleteUser(user.id);
      toast.success(hasil.message);
      await muat();
    } catch (err) {
      toast.error("Gagal menghapus pengguna", { description: err.message });
    } finally {
      setSedangProses(null);
    }
  };

  const bukaProgres = async (user) => {
    setDetail({ user, data: null, loading: true, error: "" });
    try {
      const data = await getUserProgress(user.id);
      setDetail({ user, data, loading: false, error: "" });
    } catch (err) {
      setDetail({ user, data: null, loading: false, error: err.message });
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / limit));
  const isiDetail = detail?.data;

  return (
    <div className="panel">
      <div className="panel__head">
        <div>
          <h2 className="panel__title">Manajemen Pengguna</h2>
          <p className="panel__desc">
            {total} akun terdaftar · pantau progres belajar, atur peran, atau hapus akun.
          </p>
        </div>

      </div>

      <div className="user-toolbar">
        <input
          type="text"
          className="input user-toolbar__cari"
          placeholder="Cari username atau email..."
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
          aria-label="Cari pengguna"
        />

        <select
          className="select"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          aria-label="Filter status pengguna"
        >
          <option value="">Semua Pengguna</option>
          <option value="pernah">Pernah aktif</option>
          <option value="belum">Belum mulai</option>
        </select>

        <select
          className="select"
          value={sortBy}
          onChange={(e) => {
            setSortBy(e.target.value);
            setPage(1);
          }}
          aria-label="Urutkan pengguna"
        >
          <option value="">Urut: terdaftar</option>
          <option value="aktif">Urut: paling aktif</option>
        </select>
      </div>

      <div className="stat-grid user-strip">
        <div className="stat-card">
          <span className="stat-card__label">Total pengguna</span>
          <span className="stat-card__value">{ringkasan.total_users}</span>
          <span className="stat-card__sub">akun terdaftar</span>
        </div>
        <div className="stat-card">
          <span className="stat-card__label">Aktif 7 hari terakhir</span>
          <span className="stat-card__value">{ringkasan.aktif_7_hari}</span>
          <span className="stat-card__sub">belajar / menyimpan kata</span>
        </div>
        <div className="stat-card">
          <span className="stat-card__label">Rata-rata akurasi</span>
          <span className="stat-card__value">{ringkasan.rata_akurasi}%</span>
          <span className="stat-card__sub">dari seluruh sesi kuis kamus</span>
        </div>
      </div>

      {loading ? (
        <p className="hint">Memuat pengguna...</p>
      ) : items.length === 0 ? (
        <p className="hint">Tidak ada pengguna yang cocok.</p>
      ) : (
        <div className="table-wrap">
          <table className="table table--pengguna">
            <thead>
              <tr>
                <th>Pengguna</th>
                <th>Peran</th>
                <th className="col-angka">Tersimpan</th>
                <th className="col-angka">Koleksi</th>
                <th className="col-angka">Kuis</th>
                <th>Progres</th>
                <th className="col-aksi">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {items.map((u) => {
                const diriSendiri = u.id === saya?.id;
                const belumMulai =
                  !u.bookmarks && !u.mastered && !u.quiz_sessions && !u.personal_sessions;
                return (
                  <tr key={u.id}>
                    <td>
                      <div className="user-cell">
                        <span className="avatar">{u.username.charAt(0).toUpperCase()}</span>
                        <div>
                          <b>{u.username}</b>
                          {diriSendiri && <span className="badge-soft">kamu</span>}
                          <div className="hint" style={{ margin: 0 }}>
                            {u.email}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className={`badge-role${u.role === "admin" ? " badge-role--admin" : ""}`}>
                        {u.role === "admin" ? "Admin" : "Pengguna"}
                      </span>
                    </td>
                    <td className="col-angka">{u.bookmarks}</td>
                    <td className="col-angka">{u.personal_words}</td>
                    <td className="col-angka">
                      {u.quiz_sessions} sesi · {u.accuracy}%
                    </td>
                    <td>
                      {belumMulai ? (
                        <span className="progress-kosong">Belum mulai</span>
                      ) : (
                        <div className="progress-mini">
                          <div
                            className="progress-mini__bar"
                            role="img"
                            aria-label={`Progres hafalan ${u.progress}%`}
                          >
                            <div style={{ width: `${Math.min(100, u.progress || 0)}%` }} />
                          </div>
                          <div className="progress-mini__teks">
                            <b>{u.progress}%</b> · {u.mastered}/{u.bookmarks} dikuasai
                          </div>
                          <div className="progress-mini__sub">
                            akurasi {u.accuracy}%
                            {u.last_active ? ` · aktif ${waktuRelatif(u.last_active)}` : ""}
                          </div>
                        </div>
                      )}
                    </td>
                    <td className="col-aksi">
                      <div className="aksi-ikon">
                        <button
                          type="button"
                          className="btn btn--sm btn--soft"
                          onClick={() => bukaProgres(u)}
                          title={`Lihat progres ${u.username}`}
                        >
                          Lihat progres
                        </button>
                        <button
                          type="button"
                          className="btn-ikon"
                          disabled={sedangProses === u.id || diriSendiri}
                          onClick={() => ubahPeran(u, u.role === "admin" ? "user" : "admin")}
                          title={u.role === "admin" ? "Jadikan pengguna" : "Jadikan admin"}
                          aria-label={
                            u.role === "admin"
                              ? `Jadikan ${u.username} pengguna`
                              : `Jadikan ${u.username} admin`
                          }
                        >
                          {u.role === "admin" ? "👤" : "👑"}
                        </button>
                        <button
                          type="button"
                          className="btn-ikon btn-ikon--hapus"
                          disabled={sedangProses === u.id || diriSendiri}
                          onClick={() => hapus(u)}
                          title="Hapus pengguna"
                          aria-label={`Hapus pengguna ${u.username}`}
                        >
                          🗑
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {totalPages > 1 && (
        <div className="pager" style={{ boxShadow: "none", background: "transparent", padding: "10px 0 0" }}>
          <span className="pager__info">
            Halaman <strong>{page}</strong> dari <strong>{totalPages}</strong>
          </span>
          <div className="pager__controls">
            <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="pager__arrow">
              ← Sebelumnya
            </button>
            <button disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="pager__arrow">
              Berikutnya →
            </button>
          </div>
        </div>
      )}

      {detail && (
        <Modal
          onClose={() => setDetail(null)}
          title={`Progres ${detail.user.username}`}
          subtitle={detail.user.full_name || detail.user.email}
          wide
        >
          {detail.loading ? (
            <p className="hint">Memuat progres pengguna...</p>
          ) : detail.error ? (
            <div className="notice notice--err">{detail.error}</div>
          ) : isiDetail ? (
            <div className="user-progress">
              <div className="stat-grid">
                <div className="stat-card">
                  <span className="stat-card__label">Kata dikuasai</span>
                  <span className="stat-card__value">{isiDetail.ringkasan.mastered}</span>
                  <span className="stat-card__sub">
                    dari {isiDetail.ringkasan.bookmarks} kata disimpan · {isiDetail.ringkasan.progress}%
                  </span>
                </div>
                <div className="stat-card">
                  <span className="stat-card__label">Koleksi pribadi</span>
                  <span className="stat-card__value">{isiDetail.ringkasan.personal_words}</span>
                  <span className="stat-card__sub">{isiDetail.ringkasan.folders} folder</span>
                </div>
                <div className="stat-card">
                  <span className="stat-card__label">Sesi kuis kamus</span>
                  <span className="stat-card__value">{isiDetail.ringkasan.quiz_sessions}</span>
                  <span className="stat-card__sub">akurasi {isiDetail.ringkasan.accuracy}%</span>
                </div>
                <div className="stat-card">
                  <span className="stat-card__label">Latihan koleksi</span>
                  <span className="stat-card__value">{isiDetail.ringkasan.personal_sessions}</span>
                  <span className="stat-card__sub">
                    akurasi {isiDetail.ringkasan.personal_accuracy}%
                  </span>
                </div>
              </div>

              <p className="hint" style={{ margin: 0 }}>
                Bergabung {tanggal(isiDetail.user.created_at)} · Terakhir aktif{" "}
                {isiDetail.ringkasan.last_active
                  ? waktuRelatif(isiDetail.ringkasan.last_active)
                  : "belum pernah"}
              </p>

              <h3 className="user-progress__judul">Progres per level JLPT</h3>
              {isiDetail.per_level.length === 0 ? (
                <p className="hint">Belum ada kata tersimpan atau jawaban kuis.</p>
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Level</th>
                        <th>Disimpan</th>
                        <th>Dikuasai</th>
                        <th>Akurasi kuis</th>
                      </tr>
                    </thead>
                    <tbody>
                      {URUTAN_LEVEL.filter((lvl) =>
                        isiDetail.per_level.some((baris) => baris.level === lvl)
                      ).map((lvl) => {
                        const baris = isiDetail.per_level.find((b) => b.level === lvl);
                        return (
                          <tr key={lvl}>
                            <td>
                              <span className="badge badge--jlpt">{lvl}</span>
                            </td>
                            <td>{baris.disimpan}</td>
                            <td>
                              <b>{baris.dikuasai}</b>
                              <span className="hint"> / {baris.disimpan || 0}</span>
                            </td>
                            <td>
                              {baris.dijawab ? `${baris.akurasi}%` : "—"}
                              <span className="hint">
                                {baris.dijawab ? ` (${baris.dijawab} jawaban)` : ""}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              <h3 className="user-progress__judul">Kata yang sering salah</h3>
              {isiDetail.sering_salah.length === 0 ? (
                <p className="hint">Belum ada jawaban salah — keren!</p>
              ) : (
                <div className="user-salah">
                  {isiDetail.sering_salah.map((w) => (
                    <div className="user-salah__row" key={w.word_id}>
                      <span>
                        <b className="jp-font">{w.kanji || w.kana}</b>{" "}
                        <span className="hint jp-font">{w.kanji ? w.kana : ""}</span> — {w.meaning_id}
                      </span>
                      <span className="user-salah__angka">
                        {w.salah}× salah <span className="hint">· {w.benar}× benar</span>
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <h3 className="user-progress__judul">Riwayat sesi terakhir</h3>
              {isiDetail.riwayat.length === 0 ? (
                <p className="hint">Belum ada sesi latihan.</p>
              ) : (
                <div className="user-riwayat">
                  {isiDetail.riwayat.map((r, i) => (
                    <div className="user-riwayat__row" key={`${r.jenis}-${r.created_at}-${i}`}>
                      <span>
                        <span className="badge-soft">{r.jenis === "kamus" ? "Kuis kamus" : "Latihan koleksi"}</span>{" "}
                        {r.label}
                        <div className="hint" style={{ margin: 0 }}>
                          {tanggal(r.created_at)}
                        </div>
                      </span>
                      <span>
                        <b>
                          {r.benar}/{r.total}
                        </b>{" "}
                        <span className="hint">({r.akurasi}%)</span>
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : null}
        </Modal>
      )}
    </div>
  );
}
