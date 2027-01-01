"""Pengiriman email untuk tautan reset password.

Konfigurasi lewat environment (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD,
SMTP_FROM, SMTP_USE_SSL). Bila SMTP_HOST kosong, email tidak dikirim dan tautan
dicetak ke log backend supaya fitur tetap bisa didemokan.
"""

import logging
import os
import smtplib
import ssl
from email.message import EmailMessage

logger = logging.getLogger("fadhilhub.mail")

# Port yang umum dipakai
PORT_SSL = 465      # koneksi langsung terenkripsi (SMTPS)
PORT_STARTTLS = 587  # mulai biasa lalu dinaikkan ke TLS


def smtp_settings() -> dict | None:
    """Ambil konfigurasi SMTP. None berarti SMTP belum diatur."""
    host = os.getenv("SMTP_HOST", "").strip()
    if not host:
        return None

    port = int(os.getenv("SMTP_PORT", str(PORT_STARTTLS)) or PORT_STARTTLS)

    # Pakai SSL bila diminta lewat SMTP_USE_SSL, atau otomatis bila port 465
    use_ssl_env = os.getenv("SMTP_USE_SSL", "").strip().lower()
    if use_ssl_env in {"1", "true", "yes", "on"}:
        use_ssl = True
    elif use_ssl_env in {"0", "false", "no", "off"}:
        use_ssl = False
    else:
        use_ssl = port == PORT_SSL

    user = os.getenv("SMTP_USER", "").strip()
    return {
        "host": host,
        "port": port,
        "user": user,
        "password": os.getenv("SMTP_PASSWORD", ""),
        "sender": os.getenv("SMTP_FROM", "").strip() or user,
        "use_ssl": use_ssl,
        "timeout": int(os.getenv("SMTP_TIMEOUT", "20") or 20),
    }


def is_configured() -> bool:
    return smtp_settings() is not None


def send_reset_email(to_email: str, username: str, reset_url: str) -> bool:
    """Kirim tautan reset. True bila server SMTP benar-benar menerimanya."""
    settings = smtp_settings()

    if settings is None:
        logger.warning(
            "SMTP belum dikonfigurasi — tautan reset untuk %s: %s", username, reset_url
        )
        print(f"[LUPA PASSWORD] {username} <{to_email}> → {reset_url}", flush=True)
        return False

    message = EmailMessage()
    message["Subject"] = "Atur ulang password NihonggoHub"
    message["From"] = settings["sender"]
    message["To"] = to_email
    message.set_content(
        f"Halo {username},\n\n"
        "Kami menerima permintaan mengatur ulang password akun NihonggoHub.\n"
        f"Buka tautan berikut (berlaku 30 menit, sekali pakai):\n\n{reset_url}\n\n"
        "Abaikan email ini jika kamu tidak merasa meminta reset password.\n"
    )
    message.add_alternative(
        f"""
        <div style="font-family:system-ui,sans-serif;max-width:520px;margin:0 auto">
          <h2 style="color:#4338ca;margin:0 0 8px">Atur ulang password</h2>
          <p style="color:#334155">Halo <strong>{username}</strong>, kami menerima permintaan
          mengatur ulang password akun NihonggoHub.</p>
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
                settings["host"],
                settings["port"],
                context=ssl.create_default_context(),
                timeout=settings["timeout"],
            ) as server:
                if settings["user"]:
                    server.login(settings["user"], settings["password"])
                server.send_message(message)
        else:
            with smtplib.SMTP(
                settings["host"], settings["port"], timeout=settings["timeout"]
            ) as server:
                server.ehlo()
                if server.has_extn("starttls"):
                    server.starttls(context=ssl.create_default_context())
                    server.ehlo()
                if settings["user"]:
                    server.login(settings["user"], settings["password"])
                server.send_message(message)
    except Exception as exc:  # noqa: BLE001
        logger.error("Gagal mengirim email reset ke %s: %s", to_email, exc)
        print(f"[LUPA PASSWORD] gagal kirim email ({exc}); tautan manual: {reset_url}", flush=True)
        return False

    logger.info("Email reset password terkirim ke %s", to_email)
    print(f"[LUPA PASSWORD] email terkirim ke {to_email}", flush=True)
    return True


def send_test_email(to_email: str) -> tuple[bool, str]:
    """Kirim email percobaan (dipakai admin untuk memeriksa konfigurasi SMTP)."""
    settings = smtp_settings()
    if settings is None:
        return False, "SMTP belum diatur (SMTP_HOST kosong)"

    message = EmailMessage()
    message["Subject"] = "Uji konfigurasi email NihonggoHub"
    message["From"] = settings["sender"]
    message["To"] = to_email
    message.set_content(
        "Email ini dikirim untuk memastikan konfigurasi SMTP NihonggoHub sudah benar.\n"
        "Jika kamu menerimanya, fitur lupa password siap dipakai.\n"
    )

    try:
        if settings["use_ssl"]:
            with smtplib.SMTP_SSL(
                settings["host"],
                settings["port"],
                context=ssl.create_default_context(),
                timeout=settings["timeout"],
            ) as server:
                if settings["user"]:
                    server.login(settings["user"], settings["password"])
                server.send_message(message)
        else:
            with smtplib.SMTP(settings["host"], settings["port"], timeout=settings["timeout"]) as server:
                server.ehlo()
                if server.has_extn("starttls"):
                    server.starttls(context=ssl.create_default_context())
                    server.ehlo()
                if settings["user"]:
                    server.login(settings["user"], settings["password"])
                server.send_message(message)
    except Exception as exc:  # noqa: BLE001
        return False, f"Gagal mengirim: {exc}"

    return True, f"Email uji terkirim ke {to_email}"
