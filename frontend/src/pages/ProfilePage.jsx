import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  getProfile,
  updateProfile,
  getPersonalSessions,
  getQuizStats,
  updateSavedUser,
  updateMyCredentials,
} from "../api";
import PasswordInput from "../components/PasswordInput";

/** Perkecil gambar di browser sebelum disimpan (maks 256 px, JPEG). */
function perkecilGambar(file, sisi = 256) {
  return new Promise((resolve, reject) => {
    const pembaca = new FileReader();
    pembaca.onerror = () => reject(new Error("Gagal membaca berkas gambar"));
    pembaca.onload = () => {
      const gambar = new Image();
      gambar.onerror = () => reject(new Error("Berkas bukan gambar yang valid"));
      gambar.onload = () => {
        const kanvas = document.createElement("canvas");
        const rasio = Math.min(sisi / gambar.width, sisi / gambar.height, 1);
        kanvas.width = Math.round(gambar.width * rasio);
        kanvas.height = Math.round(gambar.height * rasio);
        const ctx = kanvas.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, kanvas.width, kanvas.height);
        ctx.drawImage(gambar, 0, 0, kanvas.width, kanvas.height);
        resolve(kanvas.toDataURL("image/jpeg", 0.85));
      };
      gambar.src = pembaca.result;
    };
    pembaca.readAsDataURL(file);
  });
}

function tanggal(iso) {
  if (!iso) return "-";
  const d = new Date(iso);
  return d.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });
}

export default function ProfilePage() {
  const fileRef = useRef(null);
  const [profil, setProfil] = useState(null);
  const [kuis, setKuis] = useState(null);
  const [sesiPribadi, setSesiPribadi] = useState([]);
  const [fullName, setFullName] = useState("");
  const [bio, setBio] = useState("");
  const [avatar, setAvatar] = useState(null);
  const [loading, setLoading] = useState(true);
  const [menyimpan, setMenyimpan] = useState(false);
  const [memuatGambar, setMemuatGambar] = useState(false);
  // formulir email & password (pengaturan akun)
  const [email, setEmail] = useState("");
  const [sandiSekarang, setSandiSekarang] = useState("");
  const [sandiBaru, setSandiBaru] = useState("");
  const [menyimpanAkun, setMenyimpanAkun] = useState(false);

  useEffect(() => {
    let batal = false;
    (async () => {
      try {
        const [p, k, s] = await Promise.all([
          getProfile(),
          getQuizStats().catch(() => null),
          getPersonalSessions(5).catch(() => []),
        ]);
        if (batal) return;
        setProfil(p);
        setKuis(k);
        setSesiPribadi(Array.isArray(s) ? s : []);
        setFullName(p.full_name || "");
        setBio(p.bio || "");
        setAvatar(p.avatar || null);
        setEmail(p.email || "");
      } catch (err) {
        toast.error("Gagal memuat profil", { description: err.message });
      } finally {
        if (!batal) setLoading(false);
      }
    })();
    return () => {
      batal = true;
    };
  }, []);

  const pilihGambar = async (event) => {
    const berkas = event.target.files?.[0];
    if (!berkas) return;
    if (!berkas.type.startsWith("image/")) {
      toast.error("Berkas harus berupa gambar (JPG/PNG)");
      return;
    }
    setMemuatGambar(true);
    try {
      const dataUrl = await perkecilGambar(berkas);
      setAvatar(dataUrl);
      toast.info("Foto siap disimpan", { description: "Tekan Simpan Perubahan." });
    } catch (err) {
      toast.error("Gagal memproses gambar", { description: err.message });
    } finally {
      setMemuatGambar(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const simpan = async (event) => {
    event.preventDefault();
    setMenyimpan(true);
    try {
      const hasil = await updateProfile({ full_name: fullName, bio, avatar });
      setProfil(hasil);
      updateSavedUser({ full_name: hasil.full_name, avatar: hasil.avatar });
      toast.success("Profil disimpan");
    } catch (err) {
      toast.error("Gagal menyimpan profil", { description: err.message });
    } finally {
      setMenyimpan(false);
    }
  };

  const simpanAkun = async (event) => {
    event.preventDefault();
    if (sandiBaru && sandiBaru.length < 8) {
      toast.error("Password baru minimal 8 karakter");
      return;
    }
    if (!email.trim()) {
      toast.error("Email tidak boleh kosong");
      return;
    }
    setMenyimpanAkun(true);
    try {
      const hasil = await updateMyCredentials({
        email: email.trim(),
        currentPassword: sandiSekarang,
        newPassword: sandiBaru,
      });
      setProfil((lama) => (lama ? { ...lama, email: hasil.email } : lama));
      updateSavedUser({ email: hasil.email });
      setSandiSekarang("");
      setSandiBaru("");
      toast.success(hasil.message);
    } catch (err) {
      toast.error("Gagal memperbarui akun", { description: err.message });
    } finally {
      setMenyimpanAkun(false);
    }
  };

  const hapusFoto = async () => {
    setAvatar(null);
    setMenyimpan(true);
    try {
      const hasil = await updateProfile({ avatar: "" });
      setProfil(hasil);
      updateSavedUser({ avatar: null });
      toast.success("Foto profil dihapus");
    } catch (err) {
      toast.error("Gagal menghapus foto", { description: err.message });
    } finally {
      setMenyimpan(false);
    }
  };

  if (loading) {
    return (
      <div className="page">
        <div className="panel">
          <p className="hint">Memuat profil...</p>
        </div>
      </div>
    );
  }

  if (!profil) {
    return (
      <div className="page">
        <div className="panel">
          <p className="hint">Profil tidak bisa dimuat. Coba muat ulang halaman.</p>
        </div>
      </div>
    );
  }

  const stat = profil.stats || {};
  const inisial = (profil.full_name || profil.username || "?").trim().charAt(0).toUpperCase();

  return (
    <div className="page">
      <div className="admin__head">
        <div>
          <h1 className="admin__title">Profil &amp; Laporan Hafalan</h1>
          <p className="admin__sub">
            Kelola identitas akun, foto profil, dan lihat perkembangan hafalanmu.
          </p>
        </div>
      </div>

      <div className="profile-grid">
        {/* Kartu identitas */}
        <form className="panel profile-card" onSubmit={simpan}>
          <div className="profile-card__photo">
            {avatar ? (
              <img src={avatar} alt="Foto profil" className="avatar-lg" />
            ) : (
              <span className="avatar-lg avatar-lg--kosong">{inisial}</span>
            )}

            <div className="profile-card__photo-actions">
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                onChange={pilihGambar}
                className="sr-only"
                id="berkas-foto"
              />
              <label htmlFor="berkas-foto" className="btn btn--sm btn--soft">
                {memuatGambar ? "Memproses..." : "📷 Pilih foto"}
              </label>
              {avatar && (
                <button type="button" className="btn btn--sm" onClick={hapusFoto} disabled={menyimpan}>
                  Hapus foto
                </button>
              )}
            </div>
            <p className="hint" style={{ textAlign: "center" }}>
              JPG/PNG, diperkecil otomatis ke 256 px.
            </p>
          </div>

          <div className="field">
            <label className="field__label" htmlFor="profil-nama">
              Nama lengkap
            </label>
            <input
              id="profil-nama"
              type="text"
              className="input"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="contoh: Muhammad Fadhil"
              maxLength={100}
            />
          </div>

          <div className="field">
            <label className="field__label" htmlFor="profil-bio">
              Bio singkat
            </label>
            <textarea
              id="profil-bio"
              className="input"
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="contoh: Sedang belajar JLPT N5, fokus kata kerja."
              maxLength={255}
            />
          </div>

          <div className="profile-meta">
            <span>
              <b>{profil.username}</b> · {profil.email}
            </span>
            <span className="badge-role">{profil.role === "admin" ? "Admin" : "Pengguna"}</span>
          </div>
          <p className="hint" style={{ marginTop: "-6px" }}>
            Bergabung sejak {tanggal(profil.created_at)}
          </p>

          <button type="submit" className="btn btn--primary btn--block" disabled={menyimpan}>
            {menyimpan ? "Menyimpan..." : "Simpan Perubahan"}
          </button>
        </form>

        {/* Ringkasan angka */}
        <div className="profile-stats">
          {/* Pengaturan email & password milik sendiri */}
          <form className="panel" onSubmit={simpanAkun}>
            <div className="panel__head">
              <div>
                <h2 className="panel__title">Email &amp; Password</h2>
                <p className="panel__desc">
                  Ubah email atau password akunmu sendiri. Perlu password saat ini untuk
                  mengonfirmasi.
                </p>
              </div>
            </div>

            <div className="field">
              <label className="field__label" htmlFor="akun-email">
                Email
              </label>
              <input
                id="akun-email"
                type="email"
                className="input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                required
              />
            </div>

            <div className="field">
              <label className="field__label" htmlFor="akun-sandi-sekarang">
                Password saat ini
              </label>
              <PasswordInput
                id="akun-sandi-sekarang"
                value={sandiSekarang}
                onChange={(e) => setSandiSekarang(e.target.value)}
                placeholder="Masukkan password yang dipakai sekarang"
                autoComplete="current-password"
                required
              />
            </div>

            <div className="field">
              <label className="field__label" htmlFor="akun-sandi-baru">
                Password baru <span className="hint">(opsional)</span>
              </label>
              <PasswordInput
                id="akun-sandi-baru"
                value={sandiBaru}
                onChange={(e) => setSandiBaru(e.target.value)}
                placeholder="Kosongkan bila tidak mengganti password"
                minLength={8}
                autoComplete="new-password"
                required={false}
              />
              <p className="hint" style={{ margin: "6px 0 0" }}>
                Minimal 8 karakter. Kosongkan bila hanya ingin mengganti email.
              </p>
            </div>

            <button
              type="submit"
              className="btn btn--primary btn--block"
              disabled={menyimpanAkun}
            >
              {menyimpanAkun ? "Menyimpan..." : "Simpan Perubahan Akun"}
            </button>
          </form>

          <div className="stat-grid">
            <div className="stat-card">
              <span className="stat-card__label">Kata tersimpan</span>
              <span className="stat-card__value">{stat.bookmarks ?? 0}</span>
              <span className="stat-card__sub">bookmark kamus</span>
            </div>
            <div className="stat-card">
              <span className="stat-card__label">Koleksi pribadi</span>
              <span className="stat-card__value">{stat.personal_words ?? 0}</span>
              <span className="stat-card__sub">{stat.folders ?? 0} folder</span>
            </div>
            <div className="stat-card">
              <span className="stat-card__label">Sesi kuis kamus</span>
              <span className="stat-card__value">{stat.quiz_sessions ?? 0}</span>
              <span className="stat-card__sub">akurasi {stat.quiz_accuracy ?? 0}%</span>
            </div>
            <div className="stat-card">
              <span className="stat-card__label">Latihan koleksi</span>
              <span className="stat-card__value">{stat.personal_sessions ?? 0}</span>
              <span className="stat-card__sub">akurasi {stat.personal_accuracy ?? 0}%</span>
            </div>
          </div>

          {/* Progres per level dari kuis kamus */}
          <div className="panel">
            <div className="panel__head">
              <div>
                <h2 className="panel__title">Progres per Level JLPT</h2>
                <p className="panel__desc">Dari kuis kamus (kata tersimpan).</p>
              </div>
            </div>

            {kuis && kuis.per_jlpt?.length ? (
              <div className="progress-list">
                {kuis.per_jlpt.map((baris) => (
                  <div className="progress-row" key={baris.level}>
                    <span className="progress-row__label">{baris.level}</span>
                    <div className="progress-row__bar">
                      <div style={{ width: `${Math.min(100, baris.accuracy)}%` }} />
                    </div>
                    <span className="progress-row__value">
                      {baris.accuracy}% · {baris.correct}/{baris.answered} benar
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="hint">
                Belum ada data kuis. Simpan beberapa kata, lalu mulai kuis dari halaman utama.
              </p>
            )}
          </div>

          {/* Riwayat latihan folder pribadi */}
          <div className="panel">
            <div className="panel__head">
              <div>
                <h2 className="panel__title">Riwayat Latihan Koleksi Pribadi</h2>
                <p className="panel__desc">
                  Lima latihan terakhir (flashcard/kuis dari folder atau pilihan yang kamu centang).
                </p>
              </div>
            </div>

            {sesiPribadi.length ? (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Tanggal</th>
                      <th>Folder</th>
                      <th>Skor</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sesiPribadi.map((s) => (
                      <tr key={s.id}>
                        <td>{tanggal(s.created_at)}</td>
                        <td>{s.folder_name || "(semua kata)"}</td>
                        <td>
                          <b>{s.accuracy}%</b> · {s.correct_answers}/{s.total_questions}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="hint">
                Belum ada latihan. Buka menu <b>Koleksi Pribadi</b>, lalu tekan Latih.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
