import { Link, NavLink } from "react-router-dom";
import {
  IkonDasbor,
  IkonProfil,
  IkonAdmin,
  IkonMatahari,
  IkonBulan,
  IkonKeluar,
} from "./Icons";

/**
 * Daftar menu navigasi NihonggoHub — satu sumber untuk dua tempat:
 *  - di topbar (desktop >= 901px), dibungkus <nav className="menu-atas">
 *  - di dalam .drawer__body (ponsel <= 900px)
 * Tata letak diatur CSS (index.css bagian 33).
 */
export default function MenuNavigasi({ user, theme, onToggleTheme, onMintaKeluar }) {
  return (
    <>
      <NavLink
        to="/"
        end
        className={({ isActive }) => `nav__link${isActive ? " is-active" : ""}`}
      >
        <IkonDasbor />
        <span> Kamus</span>
      </NavLink>

      <NavLink
        to="/kana"
        className={({ isActive }) => `nav__link${isActive ? " is-active" : ""}`}
      >
        <span className="nav__kana-icon" aria-hidden="true">あ</span>
        <span>Tabel Kana &amp; Kanji</span>
      </NavLink>

      <NavLink
        to="/frasa"
        className={({ isActive }) => `nav__link${isActive ? " is-active" : ""}`}
      >
        <span aria-hidden="true">💬</span>
        <span>Frasa Pemula</span>
      </NavLink>

      {user && (
        <>
          <NavLink
            to="/hafalan"
            className={({ isActive }) => `nav__link${isActive ? " is-active" : ""}`}
          >
            <span aria-hidden="true">★</span>
            <span>Hafalan Saya</span>
          </NavLink>
          <NavLink
            to="/profil"
            className={({ isActive }) => `nav__link${isActive ? " is-active" : ""}`}
          >
            <IkonProfil />
            <span>Profil</span>
          </NavLink>
        </>
      )}

      {user?.role === "admin" && (
        <NavLink
          to="/admin"
          className={({ isActive }) =>
            `nav__link nav__link--admin${isActive ? " is-active" : ""}`
          }
        >
          <IkonAdmin />
          <span>Panel Admin</span>
        </NavLink>
      )}

      <div className="nav__sep" />

      <button
        type="button"
        className="nav__theme"
        onClick={(event) => {
          event.stopPropagation();
          onToggleTheme();
        }}
        aria-pressed={theme === "dark"}
        aria-label={theme === "dark" ? "Ganti ke mode terang" : "Ganti ke mode gelap"}
        title={theme === "dark" ? "Ganti ke mode terang" : "Ganti ke mode gelap"}
      >
        {theme === "dark" ? <IkonMatahari /> : <IkonBulan />}
        <span>Mode gelap</span>
        <span className={`switch${theme === "dark" ? " is-on" : ""}`} aria-hidden="true">
          <i />
        </span>
      </button>

      {!user && (
        <Link to="/login" className="btn btn--primary btn--sm">
          Masuk / Daftar
        </Link>
      )}

      {user && (
        <button
          type="button"
          onClick={onMintaKeluar}
          className="nav__logout nav__logout--lebar"
          aria-label="Keluar dari akun"
          title="Keluar dari akun"
        >
          <IkonKeluar />
          <span>Keluar</span>
        </button>
      )}
    </>
  );
}
