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
    <div style={styles.wrapper}>
      <div style={styles.card}>
        <h2 style={styles.title}>{isRegister ? "Daftar Akun User" : "Masuk ke Kamus"}</h2>
        <p style={styles.subtitle}>
          {isRegister
            ? "Buat akun untuk menyimpan kosakata favoritmu."
            : "Masuk sebagai User atau Admin pengelola kamus."}
        </p>

        {error && <div style={styles.errorBox}>{error}</div>}
        {info && <div style={styles.infoBox}>{info}</div>}

        <form onSubmit={handleSubmit} style={styles.form}>
          <label style={styles.label}>
            {isRegister ? "Username" : "Username atau Email"}
          </label>
          <input
            type="text"
            required
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder={isRegister ? "contoh: fadhil07" : "admin / username"}
            style={styles.input}
          />

          {isRegister && (
            <>
              <label style={styles.label}>Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@email.com"
                style={styles.input}
              />
            </>
          )}

          <label style={styles.label}>Password</label>
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            style={styles.input}
          />

          <button type="submit" disabled={loading} style={styles.submitBtn}>
            {loading ? "Memproses..." : isRegister ? "Daftar Sekarang" : "Masuk"}
          </button>
        </form>

        <div style={styles.switchRow}>
          {isRegister ? "Sudah punya akun? " : "Belum punya akun? "}
          <button
            type="button"
            onClick={() => {
              setIsRegister(!isRegister);
              setError("");
              setInfo("");
            }}
            style={styles.linkBtn}
          >
            {isRegister ? "Masuk di sini" : "Daftar User Baru"}
          </button>
        </div>
      </div>
    </div>
  );
}

const styles = {
  wrapper: {
    display: "flex",
    justifyContent: "center",
    padding: "48px 16px",
    fontFamily: "system-ui, -apple-system, sans-serif",
  },
  card: {
    width: "100%",
    maxWidth: "400px",
    backgroundColor: "#ffffff",
    border: "1px solid #e5e7eb",
    borderRadius: "12px",
    padding: "24px",
    boxShadow: "0 2px 6px rgba(0,0,0,0.05)",
  },
  title: { margin: "0 0 6px 0", fontSize: "22px", color: "#111827" },
  subtitle: { margin: "0 0 18px 0", fontSize: "13px", color: "#6b7280" },
  form: { display: "flex", flexDirection: "column" },
  label: { fontSize: "13px", fontWeight: "600", color: "#374151", marginBottom: "4px" },
  input: {
    padding: "10px 12px",
    border: "1px solid #d1d5db",
    borderRadius: "6px",
    fontSize: "14px",
    marginBottom: "14px",
  },
  submitBtn: {
    padding: "11px",
    backgroundColor: "#2563eb",
    color: "#ffffff",
    border: "none",
    borderRadius: "6px",
    fontWeight: "600",
    fontSize: "14px",
    cursor: "pointer",
    marginTop: "4px",
  },
  errorBox: {
    padding: "10px",
    backgroundColor: "#fef2f2",
    border: "1px solid #ef4444",
    color: "#991b1b",
    borderRadius: "6px",
    fontSize: "13px",
    marginBottom: "14px",
  },
  infoBox: {
    padding: "10px",
    backgroundColor: "#ecfdf5",
    border: "1px solid #10b981",
    color: "#065f46",
    borderRadius: "6px",
    fontSize: "13px",
    marginBottom: "14px",
  },
  switchRow: {
    marginTop: "16px",
    textAlign: "center",
    fontSize: "13px",
    color: "#4b5563",
  },
  linkBtn: {
    background: "none",
    border: "none",
    color: "#2563eb",
    fontWeight: "600",
    cursor: "pointer",
    padding: 0,
  },
};