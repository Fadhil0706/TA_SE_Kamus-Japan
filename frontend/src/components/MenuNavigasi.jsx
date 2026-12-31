import { Link, NavLink } from "react-router-dom";
import {
  IkonDasbor,
  IkonFolder,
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
        <span>Dashboard Belajar</span>
      </NavLink>

      {user && (
        <>
          <NavLink
            to="/koleksi"
            className={({ isActive }) => `nav__link${isActive ? " is-active" : ""}`}
          >
            <IkonFolder />
            <span>Koleksi Pribadi</span>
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
          title="Keluar dari akun"
        >
          <IkonKeluar />
          <span>Keluar</span>
        </button>
      )}
    </>
  );
}
