import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { loginUser, registerUser } from "../api";

export default function LoginPage({ onAuthChange }) {
  const navigate = useNavigate();
  const [isRegister, setIsRegister] = useState(false);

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
      if (isRegister) {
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
        <h1 className="auth__title">{isRegister ? "Daftar akun user" : "Masuk ke NihonggoHub"}</h1>
        <p className="auth__desc">
          {isRegister
            ? "Buat akun untuk menyimpan kosakata favoritmu."
            : "Masuk sebagai user atau admin pengelola kamus."}
        </p>

        {error && <div className="alert alert--error">⚠️ {error}</div>}
        {info && <div className="alert alert--ok">✅ {info}</div>}

        <form onSubmit={handleSubmit}>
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

          {isRegister && (
            <label className="field">
              <span className="field__label">Email</span>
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

          <label className="field">
            <span className="field__label">Password</span>
            <input
              type="password"
              required
              minLength={isRegister ? 8 : undefined}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={isRegister ? "minimal 8 karakter" : "••••••••"}
              className="input"
            />
          </label>

          <button
            type="submit"
            disabled={loading}
            className="btn btn--primary btn--block"
            style={{ padding: "12px", marginTop: "6px" }}
          >
            {loading ? "Memproses..." : isRegister ? "Daftar Sekarang" : "Masuk"}
          </button>
        </form>

        <div className="auth__switch">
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
        </div>
      </div>
    </div>
  );
}
