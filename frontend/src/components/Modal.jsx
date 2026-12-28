import * as Dialog from "@radix-ui/react-dialog";
import { useEffect, useRef } from "react";

/**
 * Pembungkus modal berbasis Radix Dialog.
 *
 * Dengan komponen ini semua modal otomatis mendapat:
 *  - focus trap (Tab tidak keluar dari modal)
 *  - tombol Esc menutup dan fokus kembali ke tombol pemicu
 *  - klik area gelap di luar modal menutup
 *  - atribut ARIA (role="dialog", aria-modal, aria-labelledby) untuk pembaca layar
 */
export default function Modal({
  open = true,
  onClose,
  title,
  subtitle,
  wide = false,
  customHeader = false,
  className = "",
  children,
}) {
  const kelas = ["modal", wide ? "modal--wide" : "", className].filter(Boolean).join(" ");

  // Ingat elemen yang sedang fokus saat modal dibuka, agar fokus bisa dikembalikan
  // ke tombol pemicu ketika modal ditutup (syarat aksesibilitas WCAG 2.2).
  // Ditangkap pada fase render karena Radix memindahkan fokus segera setelah mount.
  const pemicuRef = useRef(null);
  const sebelumnyaBuka = useRef(false);
  if (typeof document !== "undefined" && open && !sebelumnyaBuka.current) {
    const aktif = document.activeElement;
    if (aktif && !aktif.closest?.("[role='dialog']")) pemicuRef.current = aktif;
  }
  sebelumnyaBuka.current = open;

  // Sebagian modal dipasang-bongkar sesuai state (mis. modal kanji), jadi
  // pengembalian fokus juga dilakukan saat komponen dilepas.
  useEffect(
    () => () => {
      const pemicu = pemicuRef.current;
      if (pemicu && document.contains(pemicu)) pemicu.focus?.();
    },
    []
  );

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(berikut) => {
        if (!berikut) onClose?.();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content
          className={kelas}
          aria-modal="true"
          {...(subtitle ? {} : { "aria-describedby": undefined })}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            pemicuRef.current?.focus?.();
          }}
        >
          {!customHeader && (
            <div className="modal__head">
              <Dialog.Title className="modal__title">{title}</Dialog.Title>
              <Dialog.Close asChild>
                <button type="button" className="icon-btn" title="Tutup (Esc)" aria-label="Tutup">
                  ✕
                </button>
              </Dialog.Close>
            </div>
          )}

          {subtitle && <Dialog.Description className="modal__sub">{subtitle}</Dialog.Description>}

          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

// Bagian Radix yang dipakai bila modal membutuhkan kepala (header) sendiri
export const ModalTitle = Dialog.Title;
export const ModalClose = Dialog.Close;
export const ModalDescription = Dialog.Description;
