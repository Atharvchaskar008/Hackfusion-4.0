"""JWT authentication and role-based access control (RBAC)."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
import re
from typing import Any, Literal
import uuid

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt

from app.config import Settings, get_settings

ALGORITHM = "HS256"
bearer_scheme = HTTPBearer(auto_error=False)


@dataclass(frozen=True)
class AuthenticatedUser:
    """Represents the verified caller extracted from a JWT token."""

    user_id: str
    role: Literal["citizen", "officer"]
    display_name: str
    phone: str | None = None
    department_id: str | None = None


def create_access_token(
    *,
    user_id: str,
    role: Literal["citizen", "officer"],
    display_name: str,
    phone: str | None = None,
    department_id: str | None = None,
    settings: Settings | None = None,
    expires_hours: int = 24,
) -> str:
    """Create a signed HS256 JWT token."""
    cfg = settings or get_settings()
    now = datetime.now(timezone.utc)
    payload = {
        "sub": user_id,
        "role": role,
        "name": display_name,
        "phone": phone,
        "department_id": department_id,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(hours=expires_hours)).timestamp()),
    }
    return jwt.encode(payload, cfg.jwt_secret, algorithm=ALGORITHM)


def decode_access_token(token: str, settings: Settings | None = None) -> AuthenticatedUser:
    """Verify and decode a JWT token into AuthenticatedUser."""
    cfg = settings or get_settings()
    try:
        payload = jwt.decode(token, cfg.jwt_secret, algorithms=[ALGORITHM])
    except JWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired authentication token",
        ) from exc

    role = payload.get("role")
    sub = payload.get("sub")
    if role not in {"citizen", "officer"} or not sub:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Malformed authentication claims",
        )
    return AuthenticatedUser(
        user_id=str(sub),
        role=role,
        display_name=str(payload.get("name") or sub),
        phone=payload.get("phone"),
        department_id=payload.get("department_id"),
    )


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    settings: Settings = Depends(get_settings),
) -> AuthenticatedUser:
    """FastAPI dependency returning the authenticated user."""
    if credentials is None or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing Bearer authentication token",
        )
    return decode_access_token(credentials.credentials, settings=settings)


def get_optional_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    settings: Settings = Depends(get_settings),
) -> AuthenticatedUser | None:
    """FastAPI dependency returning AuthenticatedUser if provided, else None."""
    if credentials is None or not credentials.credentials:
        return None
    return decode_access_token(credentials.credentials, settings=settings)


def require_officer(user: AuthenticatedUser = Depends(get_current_user)) -> AuthenticatedUser:
    """Enforce officer/admin role for Command Centre endpoints."""
    if user.role != "officer":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Officer or administrator role required",
        )
    return user


_PHONE_RE = re.compile(r"(?:\+?91[\s-]?)?[6-9]\d{9}\b")
_EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
_AADHAAR_RE = re.compile(r"\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b")


def generate_anon_alias() -> str:
    """Generate a non-identifying complainant alias for masked displays."""
    return f"ANON-{uuid.uuid4().hex[:6].upper()}"


def scrub_pii(
    text: str,
    *,
    known_names: list[str] | None = None,
    known_phones: list[str] | None = None,
    known_emails: list[str] | None = None,
) -> str:
    """Redact personal identifiers from text before external LLM or Langfuse calls."""
    if not text:
        return ""
    cleaned = _EMAIL_RE.sub("[REDACTED_EMAIL]", text)
    cleaned = _PHONE_RE.sub("[REDACTED_PHONE]", cleaned)
    cleaned = _AADHAAR_RE.sub("[REDACTED_ID]", cleaned)

    for value, tag in (
        [(e, "[REDACTED_EMAIL]") for e in (known_emails or [])]
        + [(p, "[REDACTED_PHONE]") for p in (known_phones or [])]
        + [(n, "[REDACTED_NAME]") for n in (known_names or [])]
    ):
        if value and len(value.strip()) >= 3:
            cleaned = re.sub(re.escape(value.strip()), tag, cleaned, flags=re.IGNORECASE)
    return cleaned


def mask_contact(contact: str | None) -> str:
    """Mask phone or email for audit logs and notification outbox."""
    if not contact:
        return "anonymous"
    val = contact.strip()
    if "@" in val:
        local, domain = val.split("@", 1)
        return f"{local[:2]}***@{domain}"
    if len(val) >= 4:
        return f"{'*' * (len(val) - 4)}{val[-4:]}"
    return "***"


def scrub_dict_for_trace(payload: dict[str, Any]) -> dict[str, Any]:
    """Recursively scrub string values inside a trace payload dictionary."""
    safe: dict[str, Any] = {}
    pii_keys = {"full_name", "citizen_name", "phone", "citizen_phone", "email", "citizen_email", "precise_address", "precise_lat", "precise_lng"}
    for key, val in payload.items():
        if key in pii_keys:
            safe[key] = "[REDACTED]"
        elif isinstance(val, str):
            safe[key] = scrub_pii(val)
        elif isinstance(val, dict):
            safe[key] = scrub_dict_for_trace(val)
        elif isinstance(val, list):
            safe[key] = [
                scrub_dict_for_trace(item)
                if isinstance(item, dict)
                else (scrub_pii(item) if isinstance(item, str) else item)
                for item in val
            ]
        else:
            safe[key] = val
    return safe

