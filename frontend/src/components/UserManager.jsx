import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  listUsers,
  setUserRole,
  deleteUser,
  updateUserCredentials,
  getSavedUser,
} from "../api";
import Modal from "./Modal";
import PasswordInput from "./PasswordInput";

export default function UserManager() {
  const saya = getSavedUser();
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [sedangProses, setSedangProses] = useState(null);
  const [editAkun, setEditAkun] = useState(null);     // pengguna yang datanya diubah
  const [emailBaru, setEmailBaru] = useState("");
  const [sandiBaru, setSandiBaru] = useState("");
  const [menyimpan, setMenyimpan] = useState(false);

  const limit = 10;

  const muat = useCallback(async () => {
    setLoading(true);
    try {
      const data = await listUsers({ q, page, limit });
      setItems(data.items || []);
      setTotal(data.total || 0);
    } catch (err) {
      toast.error("Gagal memuat pengguna", { description: err.message });
    } finally {
      setLoading(false);
    }
  }, [q, page]);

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

  const bukaEdit = (user) => {
    setEditAkun(user);
    setEmailBaru(user.email || "");
    setSandiBaru("");
  };

  const simpanAkun = async (e) => {
    e.preventDefault();
    if (sandiBaru && sandiBaru.length < 8) {
      toast.error("Password baru minimal 8 karakter");
      return;
    }
    setMenyimpan(true);
    try {
      const hasil = await updateUserCredentials(editAkun.id, {
        email: emailBaru.trim(),
        newPassword: sandiBaru,
      });
      toast.success(hasil.message);
      setEditAkun(null);
      await muat();
      // kalau yang diedit akun sendiri, perbarui data sesi agar cocok
      if (editAkun.id === saya?.id) {
        const user = getSavedUser();
        if (user) {
          localStorage.setItem("kamus_user", JSON.stringify({ ...user, email: hasil.email }));
        }
      }
    } catch (err) {
      toast.error("Gagal memperbarui akun", { description: err.message });
    } finally {
      setMenyimpan(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return (
    <div className="panel">
      <div className="panel__head">
        <div>
          <h2 className="panel__title">Manajemen Pengguna</h2>
          <p className="panel__desc">
            {total} akun terdaftar · atur peran admin/pengguna, atau hapus akun yang tidak dipakai.
          </p>
        </div>

        <div className="toolbar-inline">
          <input
            type="text"
            className="input input--sm"
            placeholder="Cari username atau email..."
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            style={{ maxWidth: "240px" }}
          />
        </div>
      </div>

      {loading ? (
        <p className="hint">Memuat pengguna...</p>
      ) : items.length === 0 ? (
        <p className="hint">Tidak ada pengguna yang cocok.</p>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Pengguna</th>
                <th>Peran</th>
                <th>Tersimpan</th>
                <th>Koleksi</th>
                <th>Kuis</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {items.map((u) => {
                const diriSendiri = u.id === saya?.id;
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
                    <td>{u.bookmarks}</td>
                    <td>{u.personal_words}</td>
                    <td>
                      {u.quiz_sessions} <span className="hint">({u.accuracy}%)</span>
                    </td>
                    <td>
                      <div className="row-actions">
                        <button
                          type="button"
                          className="btn btn--sm"
                          disabled={sedangProses === u.id}
                          onClick={() => bukaEdit(u)}
                        >
                          Ubah akun
                        </button>
                        <button
                          type="button"
                          className="btn btn--sm"
                          disabled={sedangProses === u.id || diriSendiri}
                          onClick={() => ubahPeran(u, u.role === "admin" ? "user" : "admin")}
                        >
                          {u.role === "admin" ? "Jadikan pengguna" : "Jadikan admin"}
                        </button>
                        <button
                          type="button"
                          className="btn btn--sm btn--danger"
                          disabled={sedangProses === u.id || diriSendiri}
                          onClick={() => hapus(u)}
                        >
                          Hapus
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

      {editAkun && (
        <Modal onClose={() => setEditAkun(null)} title={`Ubah akun ${editAkun.username}`}>
          <form onSubmit={simpanAkun}>
            <div className="field">
              <label className="field__label" htmlFor="ubah-email">
                Email
              </label>
              <input
                id="ubah-email"
                type="email"
                className="input"
                value={emailBaru}
                onChange={(e) => setEmailBaru(e.target.value)}
                autoComplete="off"
                required
              />
            </div>

            <div className="field">
              <label className="field__label" htmlFor="ubah-sandi">
                Password baru
              </label>
              <PasswordInput
                id="ubah-sandi"
                value={sandiBaru}
                onChange={(e) => setSandiBaru(e.target.value)}
                placeholder="Kosongkan jika tidak ingin mengganti"
                minLength={8}
                autoComplete="new-password"
                required={false}
              />
              <p className="hint" style={{ margin: "6px 0 0" }}>
                Minimal 8 karakter. Kosongkan bila password tidak diganti.
              </p>
            </div>

            <div className="modal__controls">
              <button type="button" className="btn" onClick={() => setEditAkun(null)} disabled={menyimpan}>
                Batal
              </button>
              <button type="submit" className="btn btn--primary" disabled={menyimpan}>
                {menyimpan ? "Menyimpan..." : "Simpan perubahan"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
