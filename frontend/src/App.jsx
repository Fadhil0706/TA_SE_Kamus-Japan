import { useState } from "react";
import { BrowserRouter, Routes, Route, Link, NavLink, Navigate } from "react-router-dom";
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
      <div className="app-shell">
        <header className="topbar">
          <div className="topbar__inner">
            <Link to="/" className="brand">
              <span className="brand__mark brand__mark--name jp-font">ファディル</span>
              <span className="brand__name">
                Fadhil<em>Hub</em>
              </span>
            </Link>

            <nav className="nav">
              <NavLink
                to="/"
                end
                className={({ isActive }) => `nav__link${isActive ? " is-active" : ""}`}
              >
                Dashboard Belajar
              </NavLink>

              {user?.role === "admin" && (
                <NavLink
                  to="/admin"
                  className={({ isActive }) =>
                    `nav__link nav__link--admin${isActive ? " is-active" : ""}`
                  }
                >
                  ⚙️ Panel Admin
                </NavLink>
              )}

              {user ? (
                <div className="nav__user">
                  <span className="avatar">{user.username?.[0] || "U"}</span>
                  <span className="nav__user-name">{user.username}</span>
                  <button type="button" onClick={handleLogout} className="btn btn--sm btn--danger">
                    Keluar
                  </button>
                </div>
              ) : (
                <Link to="/login" className="btn btn--primary btn--sm">
                  Masuk / Daftar
                </Link>
              )}
            </nav>
          </div>
        </header>

        <main className="main">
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
