import { lazy, Suspense, useEffect, useState } from "react";
import { BrowserRouter, Routes, Route, Link, Navigate } from "react-router-dom";
import { Toaster } from "sonner";
import Modal from "./components/Modal";
import { getSavedUser, clearAuthSession } from "./api";
import PraKuis from "./components/PraKuis";
import LoginPage from "./pages/LoginPage";
import AdminDashboard from "./pages/AdminDashboard";
import ResetPasswordPage from "./pages/ResetPasswordPage";
import ProfilePage from "./pages/ProfilePage";
import CollectionPage from "./pages/CollectionPage";
import KanaPage from "./pages/KanaPage";
import { IkonMenu, IkonTutup } from "./components/Icons";
import MenuNavigasi from "./components/MenuNavigasi";

const HomePage = lazy(() => import("./pages/HomePage"));
const FrasaPage = lazy(() => import("./pages/FrasaPage"));
const HafalanPage = lazy(() => import("./pages/HafalanPage"));

function UserRoute({ user, children }) {
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

function AdminRoute({ user, children }) {
  if (!user || user.role !== "admin") {
    return <Navigate to="/login" replace />;
  }
  return children;
}

export default function App() {
  const [user, setUser] = useState(() => getSavedUser());
  const [menuTerbuka, setMenuTerbuka] = useState(false);
  const [konfirmasiKeluar, setKonfirmasiKeluar] = useState(false);

  const [theme, setTheme] = useState(() => {
    if (typeof window === "undefined") return "light";
    const stored = localStorage.getItem("kamus_theme");
    if (stored === "dark" || stored === "light") return stored;
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  });

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  // Drawer kanan hanya untuk ponsel: kalau layar melebar ke desktop, tutup menunya.
  useEffect(() => {
    const media = window.matchMedia("(min-width: 901px)");
    const tangani = (event) => {
      if (event.matches) setMenuTerbuka(false);
    };
    if (media.matches) setMenuTerbuka(false);
    media.addEventListener("change", tangani);
    return () => media.removeEventListener("change", tangani);
  }, []);

  // Avatar / nama di navbar ikut berubah begitu profil disimpan
  useEffect(() => {
    const dengar = (event) => setUser(event.detail);
    window.addEventListener("kamus:user-updated", dengar);
    return () => window.removeEventListener("kamus:user-updated", dengar);
  }, []);

  // Tutup menu bila pengguna mengeklik di luar panel / tombol hamburger
  useEffect(() => {
    if (!menuTerbuka) return undefined;
    const klikLuar = (event) => {
      const panel = document.getElementById("nav-menu");
      if (panel && panel.contains(event.target)) return;
      if (event.target.closest?.(".nav__burger")) return;
      setMenuTerbuka(false);
    };
    document.addEventListener("mousedown", klikLuar);
    document.addEventListener("touchstart", klikLuar);
    return () => {
      document.removeEventListener("mousedown", klikLuar);
      document.removeEventListener("touchstart", klikLuar);
    };
  }, [menuTerbuka]);

  // Tutup menu dengan tombol Escape
  useEffect(() => {
    if (!menuTerbuka) return undefined;
    const tekan = (event) => {
      if (event.key === "Escape") setMenuTerbuka(false);
    };
    window.addEventListener("keydown", tekan);
    return () => window.removeEventListener("keydown", tekan);
  }, [menuTerbuka]);

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    localStorage.setItem("kamus_theme", next);
    setTheme(next);
  };

  const handleLogout = () => {
    clearAuthSession();
    setUser(null);
  };

  const mintaKonfirmasiKeluar = () => {
    setMenuTerbuka(false);
    setKonfirmasiKeluar(true);
  };

  const keluarSekarang = () => {
    setKonfirmasiKeluar(false);
    handleLogout();
  };

  return (
    <BrowserRouter>
      <div className={`app-shell${menuTerbuka ? " app-shell--geser" : ""}`}>
        {/* Drawer navigasi: tinggi penuh di kiri, konten bergeser (tidak tertutup) */}
        <aside
          id="nav-menu"
          className={`drawer${menuTerbuka ? " is-open" : ""}`}
          aria-hidden={!menuTerbuka}
        >
          <div className="drawer__head">
            <Link to="/" className="brand" onClick={() => setMenuTerbuka(false)}>
              <span className="brand__mark brand__mark--kanji jp-font">辞</span>
              <span className="brand__name">
                Nihonggo<em>Hub</em>
              </span>
            </Link>
            <button
              type="button"
              className="drawer__close"
              onClick={() => setMenuTerbuka(false)}
              aria-label="Tutup menu navigasi"
              title="Tutup (Esc)"
            >
              <IkonTutup />
            </button>
          </div>

          <div className="drawer__body" onClick={() => setMenuTerbuka(false)}>
            {user && (
              <>
                <div className="nav__user nav__user--atas">
                  <Link to="/profil" className="nav__me">
                    {user.avatar ? (
                      <img
                        src={user.avatar}
                        alt={`Foto profil ${user.username}`}
                        className="avatar avatar--foto"
                      />
                    ) : (
                      <span className="avatar">{user.username?.[0] || "U"}</span>
                    )}
                    <span className="nav__me-text">
                      <span className="nav__me-name">{user.full_name || user.username}</span>
                      <span className="nav__me-sub">
                        @{user.username} · {user.role === "admin" ? "Admin" : "Pengguna"}
                      </span>
                    </span>
                  </Link>
                </div>
                <div className="nav__sep" />
              </>
            )}

            <MenuNavigasi
              user={user}
              theme={theme}
              onToggleTheme={toggleTheme}
              onMintaKeluar={mintaKonfirmasiKeluar}
            />
          </div>
        </aside>

        <div
          className={`drawer__backdrop${menuTerbuka ? " is-open" : ""}`}
          onClick={() => setMenuTerbuka(false)}
          aria-hidden="true"
        />

        <header className="topbar">
          <div className="topbar__inner">
            <Link to="/" className="brand">
              <span className="brand__mark brand__mark--kanji jp-font">辞</span>
              <span className="brand__name">
                Nihonggo<em>Hub</em>
              </span>
            </Link>

            <nav className="menu-atas" aria-label="Navigasi utama">
              <MenuNavigasi
                user={user}
                theme={theme}
                onToggleTheme={toggleTheme}
                onMintaKeluar={mintaKonfirmasiKeluar}
              />
            </nav>

            <nav className="nav">
              {user && (
                <Link to="/profil" className="nav__chip" title="Buka halaman profil">
                  {user.avatar ? (
                    <img
                      src={user.avatar}
                      alt={`Foto profil ${user.username}`}
                      className="avatar avatar--foto"
                    />
                  ) : (
                    <span className="avatar">{user.username?.[0] || "U"}</span>
                  )}
                  <span className="nav__chip-name">{user.full_name || user.username}</span>
                </Link>
              )}

              <button
                type="button"
                className="nav__burger"
                aria-label={menuTerbuka ? "Tutup menu navigasi" : "Buka menu navigasi"}
                aria-expanded={menuTerbuka}
                aria-controls="nav-menu"
                onClick={() => setMenuTerbuka((sebelumnya) => !sebelumnya)}
              >
                {menuTerbuka ? <IkonTutup /> : <IkonMenu />}
              </button>
            </nav>
          </div>
        </header>

        <main className="main">
          <Routes>
            <Route
              path="/"
              element={
                user ? (
                  <Suspense fallback={<div className="empty">Memuat kamus...</div>}>
                    <HomePage />
                  </Suspense>
                ) : (
                  <PraKuis />
                )
              }
            />
            <Route path="/kana" element={<KanaPage />} />
            <Route
              path="/frasa"
              element={
                <Suspense fallback={<div className="empty">Memuat frasa...</div>}>
                  <FrasaPage />
                </Suspense>
              }
            />
            <Route
              path="/login"
              element={<LoginPage onAuthChange={(loggedInUser) => setUser(loggedInUser)} />}
            />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route
              path="/koleksi"
              element={
                <UserRoute user={user}>
                  <CollectionPage />
                </UserRoute>
              }
            />
            <Route
              path="/hafalan"
              element={
                <UserRoute user={user}>
                  <Suspense fallback={<div className="empty">Memuat hafalan...</div>}>
                    <HafalanPage />
                  </Suspense>
                </UserRoute>
              }
            />
            <Route
              path="/profil"
              element={
                <UserRoute user={user}>
                  <ProfilePage />
                </UserRoute>
              }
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

        {/* Konfirmasi sebelum benar-benar keluar */}
        {konfirmasiKeluar && (
          <Modal
            onClose={() => setKonfirmasiKeluar(false)}
            title="Keluar dari akun?"
          >
            <p className="hint" style={{ marginTop: 0 }}>
              Kamu akan keluar dari akun <b>{user?.full_name || user?.username}</b>. Untuk
              mengakses koleksi pribadi dan statistik hafalan, kamu perlu masuk lagi.
            </p>
            <div className="modal__controls">
              <button type="button" className="btn" onClick={() => setKonfirmasiKeluar(false)}>
                Batal
              </button>
              <button type="button" className="btn btn--danger" onClick={keluarSekarang}>
                Ya, keluar
              </button>
            </div>
          </Modal>
        )}

        {/* Notifikasi ringan (toast) — tema mengikuti pilihan pengguna */}
        <Toaster position="top-center" theme={theme} richColors closeButton />
      </div>
    </BrowserRouter>
  );
}
