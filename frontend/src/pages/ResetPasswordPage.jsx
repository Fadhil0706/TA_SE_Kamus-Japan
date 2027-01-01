import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { resetPasswordWithToken } from "../api";
import PasswordInput from "../components/PasswordInput";

/**
 * Halaman untuk mengisi password baru dari tautan email:
 * /reset-password?token=xxxxxxxx
 */
export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get("token") || "";

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setInfo("");

    if (password !== confirm) {
      setError("Password dan konfirmasi tidak sama.");
      return;
    }

    setLoading(true);
    try {
      const result = await resetPasswordWithToken({ token, newPassword: password });
      setInfo(result.message || "Password berhasil diganti.");
      setTimeout(() => navigate("/login"), 1800);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth">
      <div className="auth__card">
        <div className="auth__mark jp-font" style={{ fontSize: "24px" }}>
          辞
        </div>
        <h1 className="auth__title">Buat password baru</h1>
        <p className="auth__desc">
          Masukkan password baru untuk akunmu. Tautan ini berlaku 30 menit dan hanya bisa dipakai
          sekali.
        </p>

        {!token && (
          <div className="alert alert--error">
            ⚠️ Tautan tidak lengkap. Buka halaman <strong>Lupa password</strong> untuk meminta
            tautan baru.
          </div>
        )}
        {error && <div className="alert alert--error">⚠️ {error}</div>}
        {info && <div className="alert alert--ok">✅ {info}</div>}

        <form onSubmit={handleSubmit}>
          <div className="field">
            <label className="field__label" htmlFor="reset-password">
              Password baru
            </label>
            <PasswordInput
              id="reset-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="minimal 8 karakter"
              minLength={8}
              autoComplete="new-password"
              disabled={!token}
            />
          </div>

          <div className="field">
            <label className="field__label" htmlFor="reset-password-confirm">
              Ulangi password baru
            </label>
            <PasswordInput
              id="reset-password-confirm"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              placeholder="ketik ulang password"
              minLength={8}
              autoComplete="new-password"
              disabled={!token}
            />
          </div>

          <button
            type="submit"
            disabled={loading || !token}
            className="btn btn--primary btn--block"
            style={{ padding: "12px", marginTop: "6px" }}
          >
            {loading ? "Menyimpan..." : "Simpan password baru"}
          </button>
        </form>

        <div className="auth__switch">
          <Link to="/login" className="link-btn" style={{ fontSize: "13px" }}>
            ← Kembali ke halaman masuk
          </Link>
        </div>
      </div>
    </div>
  );
}
