import { useState } from "react";

/**
 * Kolom password dengan tombol "lihat password" (ikon mata).
 * Klik ikon → teks password terlihat; klik lagi → kembali tersembunyi.
 */
export default function PasswordInput({
  id,
  value,
  onChange,
  placeholder,
  minLength,
  autoComplete,
  required = true,
  disabled = false,
}) {
  const [terlihat, setTerlihat] = useState(false);

  return (
    <div className="password-field">
      <input
        id={id}
        type={terlihat ? "text" : "password"}
        required={required}
        minLength={minLength}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        autoComplete={autoComplete}
        disabled={disabled}
        className="input"
      />
      <button
        type="button"
        className="password-field__toggle"
        onClick={() => setTerlihat((sebelumnya) => !sebelumnya)}
        disabled={disabled}
        aria-label={terlihat ? "Sembunyikan password" : "Tampilkan password"}
        aria-pressed={terlihat}
        title={terlihat ? "Sembunyikan password" : "Tampilkan password"}
      >
        {terlihat ? (
          // ikon mata dicoret = password sedang terlihat, klik untuk menutup
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M17.94 17.94A10.94 10.94 0 0 1 12 19c-7 0-11-7-11-7a21.77 21.77 0 0 1 5.06-6.06" />
            <path d="M9.9 4.24A10.94 10.94 0 0 1 12 5c7 0 11 7 11 7a21.77 21.77 0 0 1-3.17 3.9" />
            <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
            <line x1="1" y1="1" x2="23" y2="23" />
          </svg>
        ) : (
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
        )}
      </button>
    </div>
  );
}
