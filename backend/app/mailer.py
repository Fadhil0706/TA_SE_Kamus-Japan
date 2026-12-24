"""Pengiriman email untuk tautan reset password.

Bila variabel SMTP_* belum diisi, tautan hanya ditulis ke log backend sehingga
fitur tetap bisa dipakai/didonstrasikan tanpa kredensial email.
"""

import logging
import os
import smtplib
import ssl
from email.message import EmailMessage

logger = logging.getLogger("fadhilhub.mail")


def smtp_settings() -> dict | None:
    host = os.getenv("SMTP_HOST", "").strip()
    if not host:
        return None
    return {
        "host": host,
        "port": int(os.getenv("SMTP_PORT", "587")),
        "user": os.getenv("SMTP_USER", "").strip(),
        "password": os.getenv("SMTP_PASSWORD", ""),
        "sender": os.getenv("SMTP_FROM", "").strip() or os.getenv("SMTP_USER", "").strip(),
        "use_ssl": os.getenv("SMTP_USE_SSL", "").lower() in {"1", "true", "yes"},
    }


def is_configured() -> bool:
    return smtp_settings() is not None


def send_reset_email(to_email: str, username: str, reset_url: str) -> bool:
    """Kirim tautan reset. Mengembalikan True bila benar-benar dikirim lewat SMTP."""
    settings = smtp_settings()

    if settings is None:
        logger.warning(
            "SMTP belum dikonfigurasi — tautan reset untuk %s: %s", username, reset_url
        )
        print(
            f"[LUPA PASSWORD] {username} <{to_email}> → {reset_url}",
            flush=True,
        )
        return False

    message = EmailMessage()
    message["Subject"] = "Atur ulang password FadhilHub"
    message["From"] = settings["sender"]
    message["To"] = to_email
    message.set_content(
        f"Halo {username},\n\n"
        "Kami menerima permintaan mengatur ulang password akun FadhilHub.\n"
        f"Buka tautan berikut (berlaku 30 menit, sekali pakai):\n\n{reset_url}\n\n"
        "Abaikan email ini jika kamu tidak merasa meminta reset password.\n"
    )
    message.add_alternative(
        f"""
        <div style="font-family:system-ui,sans-serif;max-width:520px;margin:0 auto">
          <h2 style="color:#4338ca;margin:0 0 8px">Atur ulang password</h2>
          <p style="color:#334155">Halo <strong>{username}</strong>, kami menerima permintaan
          mengatur ulang password akun FadhilHub.</p>
          <p style="margin:22px 0">
            <a href="{reset_url}"
               style="background:#4f46e5;color:#fff;padding:11px 20px;border-radius:10px;
                      text-decoration:none;font-weight:700;display:inline-block">
              Buat password baru
            </a>
          </p>
          <p style="color:#64748b;font-size:13px">Tautan berlaku 30 menit dan hanya bisa dipakai
          sekali. Abaikan email ini bila kamu tidak meminta reset password.</p>
        </div>
        """,
        subtype="html",
    )

    try:
        if settings["use_ssl"]:
            with smtplib.SMTP_SSL(
                settings["host"], settings["port"], context=ssl.create_default_context(), timeout=20
            ) as server:
                if settings["user"]:
                    server.login(settings["user"], settings["password"])
                server.send_message(message)
        else:
            with smtplib.SMTP(settings["host"], settings["port"], timeout=20) as server:
                server.starttls(context=ssl.create_default_context())
                if settings["user"]:
                    server.login(settings["user"], settings["password"])
                server.send_message(message)
    except Exception as exc:  # noqa: BLE001
        logger.error("Gagal mengirim email reset ke %s: %s", to_email, exc)
        print(f"[LUPA PASSWORD] gagal kirim email, tautan manual: {reset_url}", flush=True)
        return False

    logger.info("Email reset password terkirim ke %s", to_email)
    return True
