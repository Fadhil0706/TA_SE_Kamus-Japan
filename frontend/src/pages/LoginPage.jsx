import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { loginUser, registerUser, forgotPassword } from "../api";
import PasswordInput from "../components/PasswordInput";

export default function LoginPage({ onAuthChange }) {
  const navigate = useNavigate();
  const [isRegister, setIsRegister] = useState(false);
  const [isReset, setIsReset] = useState(false);

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setInfo("");
    setLoading(true);

    try {
      if (isReset) {
        const result = await forgotPassword(email);
        let catatan = "";
        if (result.email_sent === false) {
          catatan = result.smtp_configured
            ? " Email gagal dikirim (periksa pengaturan SMTP), tautannya dicetak di log backend."
            : " SMTP belum diatur, jadi tautannya dicetak di log backend (docker compose logs api).";
        }
        setInfo(`${result.message}${catatan}`);
      } else if (isRegister) {
        await registerUser({ username, email, password });
        setIsRegister(false);
        setInfo("Registrasi berhasil! Silakan masuk dengan akun baru kamu.");
        setPassword("");
      } else {
        const data = await loginUser(username, password);
        if (onAuthChange) onAuthChange(data.user);

        if (data.user.role === "admin") {
          navigate("/admin");
        } else {
          navigate("/");
        }
      }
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
        <h1 className="auth__title">
          {isReset ? "Lupa password" : isRegister ? "Daftar akun user" : "Masuk ke NihonggoHub"}
        </h1>
        <p className="auth__desc">
          {isReset
            ? "Masukkan email akunmu. Kami akan mengirim tautan untuk membuat password baru."
            : isRegister
            ? "Buat akun untuk menyimpan kosakata favoritmu."
            : "Masuk sebagai user atau admin pengelola kamus."}
        </p>

        {error && <div className="alert alert--error">⚠️ {error}</div>}
        {info && <div className="alert alert--ok">✅ {info}</div>}

        <form onSubmit={handleSubmit}>
          {!isReset && (
          <label className="field">
            <span className="field__label">{isRegister ? "Username" : "Username atau Email"}</span>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder={isRegister ? "contoh: fadhil07" : "admin / username"}
              className="input"
            />
          </label>
          )}

          {(isRegister || isReset) && (
            <label className="field">
              <span className="field__label">Email terdaftar</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@email.com"
                className="input"
              />
            </label>
          )}

          {!isReset && (
            <div className="field">
              <label className="field__label" htmlFor="login-password">
                Password
              </label>
              <PasswordInput
                id="login-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isRegister ? "minimal 8 karakter" : "••••••••"}
                minLength={isRegister ? 8 : undefined}
                autoComplete={isRegister ? "new-password" : "current-password"}
              />
            </div>
          )}

          {!isRegister && !isReset && (
            <button
              type="button"
              onClick={() => {
                setIsReset(true);
                setError("");
                setInfo("");
                setPassword("");
              }}
              className="link-btn auth__forgot"
            >
              Lupa password?
            </button>
          )}

          <button
            type="submit"
            disabled={loading}
            className="btn btn--primary btn--block"
            style={{ padding: "12px", marginTop: "6px" }}
          >
            {loading ? "Memproses..." : isReset ? "Kirim Tautan Reset" : isRegister ? "Daftar Sekarang" : "Masuk"}
          </button>
        </form>

        <div className="auth__switch">
          {isReset ? (
            <button
              type="button"
              onClick={() => {
                setIsReset(false);
                setError("");
              }}
              className="link-btn"
              style={{ fontSize: "13px" }}
            >
              ← Kembali ke halaman masuk
            </button>
          ) : (
            <>
              {isRegister ? "Sudah punya akun? " : "Belum punya akun? "}
              <button
                type="button"
                onClick={() => {
                  setIsRegister(!isRegister);
                  setError("");
                  setInfo("");
                }}
                className="link-btn"
                style={{ fontSize: "13px" }}
              >
                {isRegister ? "Masuk di sini" : "Daftar User Baru"}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
