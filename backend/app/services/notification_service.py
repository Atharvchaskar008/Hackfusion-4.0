"""Privacy-safe citizen notification dispatcher (WhatsApp Cloud API, Twilio SMS/Call, & outbox)."""

from __future__ import annotations

from html import escape
import httpx

from app.config import Settings
from app.db import DatabaseRepository
from app.security import mask_contact, scrub_pii


def build_safe_notification_body(
    *,
    grievance_id: str,
    status: str,
    identity_hiding: bool,
    department_name: str,
) -> str:
    """Never expose complaint text or sensitive categories on lock-screen alerts or calls."""
    if identity_hiding:
        return (
            f"Nivaran Update: Ticket {grievance_id} status is now '{status}'. "
            "Open the Nivaran app securely to view details."
        )
    return (
        f"Nivaran Update: Ticket {grievance_id} ({department_name}) status is now '{status}'. "
        "Track or dispute resolution in the Nivaran app."
    )


def _format_e164(phone: str) -> str:
    digits = "".join(ch for ch in phone if ch.isdigit())
    if len(digits) == 10:
        digits = "91" + digits
    return f"+{digits}" if not phone.strip().startswith("+") else f"+{digits}"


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


def dispatch_custom_outreach(
    repo: DatabaseRepository,
    settings: Settings,
    *,
    grievance_id: str,
    status: str,
    identity_hiding: bool,
    department_name: str,
    channels: list[str],
    custom_message: str | None,
    phone: str | None = None,
    email: str | None = None,
) -> list[dict]:
    """Dispatch officer-triggered WhatsApp, Twilio SMS, Twilio Voice Call, or Email updates."""
    safe_default = build_safe_notification_body(
        grievance_id=grievance_id,
        status=status,
        identity_hiding=identity_hiding,
        department_name=department_name,
    )
    # Privacy lock: never allow custom details to leak sensitive category or complaint content
    effective_body = (
        safe_default
        if identity_hiding
        else (scrub_pii(custom_message.strip()) if custom_message and custom_message.strip() else safe_default)
    )

    live_mode = settings.notification_mode.lower() == "live"
    twilio_ready = bool(
        live_mode
        and settings.twilio_account_sid
        and settings.twilio_auth_token
        and settings.twilio_from_number
    )
    wa_ready = bool(
        live_mode and settings.whatsapp_access_token and settings.whatsapp_phone_number_id
    )

    created: list[dict] = []
    for ch in dict.fromkeys(channels):
        if ch == "whatsapp":
            if not phone:
                created.append(
                    repo.create_notification(
                        grievance_id=grievance_id,
                        channel="WHATSAPP_DEMO",
                        recipient_masked="anonymous",
                        message_body=effective_body,
                        status="SKIPPED_NO_PHONE",
                    )
                )
                continue
            delivery = (
                _send_whatsapp_cloud(settings=settings, to_phone=phone, body=effective_body)
                if wa_ready
                else "SIMULATED_SENT"
            )
            created.append(
                repo.create_notification(
                    grievance_id=grievance_id,
                    channel="WHATSAPP_DEMO",
                    recipient_masked=mask_contact(phone),
                    message_body=effective_body,
                    status=delivery,
                )
            )
        elif ch == "sms":
            sms_body = f"[SMS via Twilio] {effective_body}"
            if not phone:
                created.append(
                    repo.create_notification(
                        grievance_id=grievance_id,
                        channel="PUSH",
                        recipient_masked="anonymous",
                        message_body=sms_body,
                        status="SKIPPED_NO_PHONE",
                    )
                )
                continue
            delivery = (
                _send_twilio_sms(settings=settings, to_phone=phone, body=effective_body)
                if twilio_ready
                else "SIMULATED_SENT"
            )
            created.append(
                repo.create_notification(
                    grievance_id=grievance_id,
                    channel="PUSH",
                    recipient_masked=mask_contact(phone),
                    message_body=sms_body,
                    status=delivery,
                )
            )
        elif ch == "voice_call":
            call_body = f"[Twilio Voice Call] {effective_body}"
            if not phone:
                created.append(
                    repo.create_notification(
                        grievance_id=grievance_id,
                        channel="PUSH",
                        recipient_masked="anonymous",
                        message_body=call_body,
                        status="SKIPPED_NO_PHONE",
                    )
                )
                continue
            delivery = (
                _send_twilio_call(settings=settings, to_phone=phone, spoken_text=effective_body)
                if twilio_ready
                else "SIMULATED_SENT"
            )
            created.append(
                repo.create_notification(
                    grievance_id=grievance_id,
                    channel="PUSH",
                    recipient_masked=mask_contact(phone),
                    message_body=call_body,
                    status=delivery,
                )
            )
        elif ch == "email":
            recipient = mask_contact(email) if email else "anonymous"
            created.append(
                repo.create_notification(
                    grievance_id=grievance_id,
                    channel="EMAIL_DEMO",
                    recipient_masked=recipient,
                    message_body=effective_body,
                    status="SIMULATED_SENT" if email else "SKIPPED_NO_EMAIL",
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


def _send_twilio_sms(*, settings: Settings, to_phone: str, body: str) -> str:
    """Dispatch a real SMS via Twilio REST API when NOTIFICATION_MODE=live."""
    url = f"https://api.twilio.com/2010-04-01/Accounts/{settings.twilio_account_sid}/Messages.json"
    data = {
        "From": settings.twilio_from_number,
        "To": _format_e164(to_phone),
        "Body": body,
    }
    try:
        resp = httpx.post(
            url,
            data=data,
            auth=(settings.twilio_account_sid, settings.twilio_auth_token),
            timeout=10.0,
        )
        return "LIVE_SENT" if resp.is_success else f"LIVE_FALLBACK_{resp.status_code}"
    except Exception:
        return "LIVE_FALLBACK_ERR"


def _send_twilio_call(*, settings: Settings, to_phone: str, spoken_text: str) -> str:
    """Initiate an automated status voice call via Twilio Calls REST API."""
    url = f"https://api.twilio.com/2010-04-01/Accounts/{settings.twilio_account_sid}/Calls.json"
    twiml = f"<Response><Say language=\"en-IN\">{escape(spoken_text)}</Say></Response>"
    data = {
        "From": settings.twilio_from_number,
        "To": _format_e164(to_phone),
        "Twiml": twiml,
    }
    try:
        resp = httpx.post(
            url,
            data=data,
            auth=(settings.twilio_account_sid, settings.twilio_auth_token),
            timeout=10.0,
        )
        return "LIVE_SENT" if resp.is_success else f"LIVE_FALLBACK_{resp.status_code}"
    except Exception:
        return "LIVE_FALLBACK_ERR"
