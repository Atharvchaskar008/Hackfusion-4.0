"""Privacy-safe citizen notification dispatcher (WhatsApp Cloud API + outbox log)."""

from __future__ import annotations

import httpx

from app.config import Settings
from app.db import DatabaseRepository
from app.security import mask_contact


def build_safe_notification_body(
    *,
    grievance_id: str,
    status: str,
    identity_hiding: bool,
    department_name: str,
) -> str:
    """Never expose complaint text or sensitive categories on lock-screen alerts."""
    if identity_hiding:
        return (
            f"Nivaran Update: Ticket {grievance_id} status is now '{status}'. "
            "Open the Nivaran app securely to view details."
        )
    return (
        f"Nivaran Update: Ticket {grievance_id} ({department_name}) status is now '{status}'. "
        "Track or dispute resolution in the Nivaran app."
    )


def dispatch_citizen_notification(
    repo: DatabaseRepository,
    settings: Settings,
    *,
    grievance_id: str,
    status: str,
    identity_hiding: bool,
    department_name: str,
    phone: str | None = None,
    email: str | None = None,
) -> list[dict]:
    """Send status notification via WhatsApp Cloud API (if live) and record outbox entries."""
    body = build_safe_notification_body(
        grievance_id=grievance_id,
        status=status,
        identity_hiding=identity_hiding,
        department_name=department_name,
    )
    created: list[dict] = []

    if not phone and not email:
        created.append(
            repo.create_notification(
                grievance_id=grievance_id,
                channel="PUSH",
                recipient_masked="anonymous",
                message_body=body,
                status="SKIPPED_ANONYMOUS",
            )
        )
        return created

    if phone:
        wa_status = "SIMULATED_SENT"
        if (
            settings.notification_mode.lower() == "live"
            and settings.whatsapp_access_token
            and settings.whatsapp_phone_number_id
        ):
            wa_status = _send_whatsapp_cloud(
                settings=settings,
                to_phone=phone,
                body=body,
            )
        created.append(
            repo.create_notification(
                grievance_id=grievance_id,
                channel="WHATSAPP_DEMO",
                recipient_masked=mask_contact(phone),
                message_body=body,
                status=wa_status,
            )
        )

    if email:
        created.append(
            repo.create_notification(
                grievance_id=grievance_id,
                channel="EMAIL_DEMO",
                recipient_masked=mask_contact(email),
                message_body=body,
                status="SIMULATED_SENT",
            )
        )

    return created


def _send_whatsapp_cloud(*, settings: Settings, to_phone: str, body: str) -> str:
    """Send a WhatsApp Cloud API message with safe fallback status on sandbox errors."""
    digits = "".join(ch for ch in to_phone if ch.isdigit())
    if len(digits) == 10:
        digits = "91" + digits
    url = f"https://graph.facebook.com/v21.0/{settings.whatsapp_phone_number_id}/messages"
    headers = {
        "Authorization": f"Bearer {settings.whatsapp_access_token}",
        "Content-Type": "application/json",
    }
    payload = {
        "messaging_product": "whatsapp",
        "to": digits,
        "type": "text",
        "text": {"preview_url": False, "body": body},
    }
    try:
        resp = httpx.post(url, json=payload, headers=headers, timeout=10.0)
        return "LIVE_SENT" if resp.is_success else f"LIVE_FALLBACK_{resp.status_code}"
    except Exception:
        return "LIVE_FALLBACK_ERR"
