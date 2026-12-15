import { useState } from "react";
import { BrowserRouter, Routes, Route, Link, Navigate } from "react-router-dom";
import { getSavedUser, clearAuthSession } from "./api";
import HomePage from "./pages/HomePage";
import LoginPage from "./pages/LoginPage";
import AdminDashboard from "./pages/AdminDashboard";

function AdminRoute({ user, children }) {
  if (!user || user.role !== "admin") {
    return <Navigate to="/login" replace />;
  }
  return children;
}

export default function App() {
  const [user, setUser] = useState(() => getSavedUser());

  const handleLogout = () => {
    clearAuthSession();
    setUser(null);
  };

  return (
    <BrowserRouter>
      <div style={styles.appShell}>
        <nav style={styles.navbar}>
          <div style={styles.navInner}>
            <Link to="/" style={styles.brand}>
              <span style={styles.logoMark} className="jp-font">
                辞書
              </span>
              <span>
                Nihongo<span style={{ color: "#4f46e5" }}>Hub</span>
              </span>
            </Link>

            <div style={styles.navLinks}>
              <Link to="/" style={styles.link}>
                Dashboard Belajar
              </Link>

              {user?.role === "admin" && (
                <Link to="/admin" style={styles.adminLink}>
                  ⚙️ Panel Admin
                </Link>
              )}

              {user ? (
                <div style={styles.userBox}>
                  <span style={styles.userBadge}>
                    👤 {user.username}
                  </span>
                  <button onClick={handleLogout} style={styles.logoutBtn}>
                    Keluar
                  </button>
                </div>
              ) : (
                <Link to="/login" style={styles.loginBtn}>
                  Masuk / Daftar
                </Link>
              )}
            </div>
          </div>
        </nav>

        <main>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route
              path="/login"
              element={<LoginPage onAuthChange={(loggedInUser) => setUser(loggedInUser)} />}
            />
            <Route
              path="/admin"
              element={
                <AdminRoute user={user}>
                  <AdminDashboard />
                </AdminRoute>
              }
            />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}

const styles = {
  appShell: {
    minHeight: "100vh",
    backgroundColor: "#f8fafc",
  },
  navbar: {
    backgroundColor: "rgba(255, 255, 255, 0.9)",
    backdropFilter: "blur(8px)",
    borderBottom: "1px solid #e2e8f0",
    padding: "12px 16px",
    position: "sticky",
    top: 0,
    zIndex: 100,
  },
  navInner: {
    maxWidth: "960px",
    margin: "0 auto",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "12px",
  },
  brand: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    fontSize: "20px",
    fontWeight: "800",
    color: "#0f172a",
    textDecoration: "none",
  },
  logoMark: {
    backgroundColor: "#4f46e5",
    color: "#ffffff",
    padding: "4px 8px",
    borderRadius: "8px",
    fontSize: "14px",
    fontWeight: "700",
  },
  navLinks: {
    display: "flex",
    alignItems: "center",
    gap: "18px",
  },
  link: {
    textDecoration: "none",
    color: "#475569",
    fontSize: "14px",
    fontWeight: "600",
  },
  adminLink: {
    textDecoration: "none",
    color: "#4f46e5",
    backgroundColor: "#eef2ff",
    padding: "6px 12px",
    borderRadius: "8px",
    fontSize: "13px",
    fontWeight: "700",
  },
  userBox: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
  },
  userBadge: {
    fontSize: "13px",
    fontWeight: "600",
    color: "#334155",
    backgroundColor: "#f1f5f9",
    padding: "5px 12px",
    borderRadius: "999px",
  },
  logoutBtn: {
    padding: "6px 12px",
    backgroundColor: "#fee2e2",
    color: "#b91c1c",
    border: "none",
    borderRadius: "8px",
    fontSize: "13px",
    fontWeight: "600",
    cursor: "pointer",
  },
  loginBtn: {
    padding: "8px 16px",
    backgroundColor: "#4f46e5",
    color: "#ffffff",
    textDecoration: "none",
    borderRadius: "10px",
    fontSize: "13px",
    fontWeight: "700",
  },
};