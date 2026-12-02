"""Grievance intake-draft, confirmed LangGraph submission, tracking, and dispute routes."""

from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path
import uuid

from fastapi import APIRouter, Depends, Form, HTTPException, Query, Request, Response, status

from app.agents.graph import run_grievance_pipeline
from app.config import Settings, get_settings
from app.db import DatabaseRepository, get_repo
from app.schemas import (
    AssignUpdateRequest,
    CitizenNotifyRequest,
    DisputeRequest,
    GrievanceOut,
    GrievanceSubmitRequest,
    IntakeDraftRequest,
    IntakeDraftResponse,
    StatusUpdateRequest,
)
from app.security import (
    AuthenticatedUser,
    generate_anon_alias,
    get_current_user,
    require_officer,
    scrub_pii,
)
from app.services.audit_service import record_audit_event
from app.services.embedding_service import EmbeddingService
from app.services.gemini_service import GeminiService
from app.services.geo_service import resolve_location_with_privacy
from app.services.notification_service import (
    dispatch_citizen_notification,
    dispatch_custom_outreach,
)

router = APIRouter(prefix="/api/grievances", tags=["grievances"])


def _to_auth_uuid(user_id: str) -> str:
    try:
        return str(uuid.UUID(user_id))
    except ValueError:
        return str(uuid.uuid5(uuid.NAMESPACE_DNS, f"nivaran:{user_id}"))


def _load_local_image_bytes(image_url: str | None) -> bytes | None:
    if not image_url or not image_url.startswith("/uploads/"):
        return None
    candidate = Path(image_url.lstrip("/"))
    if candidate.exists() and candidate.is_file():
        return candidate.read_bytes()
    return None


@router.post("/intake-draft", response_model=IntakeDraftResponse)
def create_intake_draft(
    body: IntakeDraftRequest,
    _user: AuthenticatedUser = Depends(get_current_user),
    cfg: Settings = Depends(get_settings),
    repo: DatabaseRepository = Depends(get_repo),
) -> IntakeDraftResponse:
    """Parse text/audio/image into a structured draft requiring citizen confirmation."""
    if not body.complaint_text.strip() and not body.audio_base64 and not body.image_url:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Provide complaint text, spoken audio, or a complaint photo.",
        )

    categories = repo.get_categories()
    gemini = GeminiService(cfg)
    img_bytes = repo.download_attachment_bytes(body.image_url) or _load_local_image_bytes(
        body.image_url
    )

    analysis = gemini.analyze_intake(
        complaint_text=body.complaint_text,
        categories=categories,
        taluka=body.taluka,
        locality=body.locality,
        language=body.language,
        audio_base64=body.audio_base64,
        audio_mime_type=body.audio_mime_type,
        image_bytes=img_bytes,
    )

    cat = repo.get_category(str(analysis.get("suggested_category_id", "C001"))) or categories[0]
    hide_identity = bool(cat["identity_hiding"] or body.anonymous)
    geo = resolve_location_with_privacy(
        taluka=body.taluka,
        locality=body.locality,
        geo_lat=body.geo_lat,
        geo_lng=body.geo_lng,
        hide_identity=hide_identity,
    )

    return IntakeDraftResponse(
        detected_language=str(analysis.get("detected_language", "en")),
        transcript_text=str(analysis.get("transcript_text") or body.complaint_text),
        english_complaint_text=str(
            analysis.get("english_complaint_text") or body.complaint_text
        ),
        suggested_category_id=cat["category_id"],
        suggested_category=cat["category"],
        suggested_subcategory=cat["subcategory"],
        broad_location_taluka=geo.taluka,
        broad_location_locality=geo.locality,
        geo_lat=geo.geo_lat,
        geo_lng=geo.geo_lng,
        urgency=str(analysis.get("urgency") or cat["default_priority"]),  # type: ignore[arg-type]
        sentiment=str(analysis.get("sentiment") or "Concerned"),
        confidence_score=float(analysis.get("confidence_score", 0.85)),
        missing_details=list(analysis.get("missing_details") or []),
        ai_summary=str(analysis.get("ai_summary") or cat["subcategory"]),
        ai_image_assessment=analysis.get("ai_image_assessment"),
        requires_human_review_preview=bool(
            cat["sensitive"] or cat["identity_hiding"] or not cat["auto_resolution_allowed"]
        ),
        identity_hiding_preview=hide_identity,
    )


@router.post("", response_model=GrievanceOut, status_code=status.HTTP_201_CREATED)
def submit_confirmed_grievance(
    body: GrievanceSubmitRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    cfg: Settings = Depends(get_settings),
    repo: DatabaseRepository = Depends(get_repo),
) -> dict:
    """Confirm citizen draft, isolate PII in citizen_vault, and run LangGraph pipeline."""
    if not body.confirmed_by_citizen:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Citizen confirmation gate required before creating a ticket.",
        )

    cat = repo.get_category(body.category_id)
    if not cat:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unknown category_id: {body.category_id}",
        )

    alias = generate_anon_alias()
    effective_hide = bool(cat["identity_hiding"] or body.anonymous)
    vault_id = repo.create_citizen_vault(
        auth_user_id=_to_auth_uuid(user.user_id),
        anonymized_alias=alias,
        full_name=None if body.anonymous else (body.citizen_name or user.display_name),
        phone=None if body.anonymous else (body.citizen_phone or user.phone),
        email=None if body.anonymous else body.citizen_email,
        precise_address=None if body.anonymous else body.precise_address,
        precise_lat=body.geo_lat,
        precise_lng=body.geo_lng,
    )

    known_names = [n for n in [body.citizen_name, user.display_name] if n]
    known_phones = [p for p in [body.citizen_phone, user.phone] if p]
    known_emails = [e for e in [body.citizen_email] if e]

    scrubbed_raw = scrub_pii(
        body.raw_complaint_text,
        known_names=known_names,
        known_phones=known_phones,
        known_emails=known_emails,
    )
    scrubbed_en = scrub_pii(
        body.english_complaint_text,
        known_names=known_names,
        known_phones=known_phones,
        known_emails=known_emails,
    )

    grievance_id = repo.next_grievance_id()
    gemini = GeminiService(cfg)
    embedder = EmbeddingService(cfg)

    final_state = run_grievance_pipeline(
        repo=repo,
        settings=cfg,
        gemini=gemini,
        embedder=embedder,
        initial_state={
            "grievance_id": grievance_id,
            "vault_id": vault_id,
            "anonymized_alias": alias,
            "citizen_phone": None if body.anonymous else (body.citizen_phone or user.phone),
            "citizen_email": None if body.anonymous else body.citizen_email,
            "anonymous": effective_hide,
            "original_language": body.original_language,
            "raw_complaint_text": scrubbed_raw,
            "english_complaint_text": scrubbed_en,
            "category_id": body.category_id,
            "broad_location_taluka": body.broad_location_taluka,
            "broad_location_locality": body.broad_location_locality,
            "geo_lat": body.geo_lat,
            "geo_lng": body.geo_lng,
            "image_url": body.image_url,
            "ai_image_assessment": body.ai_image_assessment,
            "audio_base64": body.audio_base64,
            "audio_mime_type": body.audio_mime_type,
            "sentiment": body.sentiment,
            "confidence_score": body.confidence_score,
        },
    )
    return final_state["persisted_grievance"]


@router.get("/my", response_model=list[GrievanceOut])
def list_my_grievances(
    user: AuthenticatedUser = Depends(get_current_user),
    repo: DatabaseRepository = Depends(get_repo),
) -> list[dict]:
    """Return tickets submitted by the authenticated citizen."""
    return repo.list_grievances_by_auth_user(_to_auth_uuid(user.user_id))


@router.get("/{grievance_id}", response_model=GrievanceOut)
def get_grievance_detail(
    grievance_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    repo: DatabaseRepository = Depends(get_repo),
) -> dict:
    """Return a single ticket for the owning citizen or an officer."""
    row = repo.get_grievance(grievance_id)
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Grievance not found")
    vault = repo.get_citizen_vault(str(row["vault_id"])) if row.get("vault_id") else None
    if user.role == "citizen":
        if not vault or str(vault.get("auth_user_id")) != _to_auth_uuid(user.user_id):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")
    row["anonymized_alias"] = vault.get("anonymized_alias") if vault else None
    return row


@router.patch("/{grievance_id}/assign", response_model=GrievanceOut)
def assign_grievance(
    grievance_id: str,
    body: AssignUpdateRequest,
    officer: AuthenticatedUser = Depends(require_officer),
    repo: DatabaseRepository = Depends(get_repo),
) -> dict:
    """Reassign department or duty officer and record HUMAN_OFFICER audit trail."""
    existing = repo.get_grievance(grievance_id)
    if not existing:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Grievance not found")

    target_dept_id = body.department_id or existing["department_id"]
    dept = repo.get_department(target_dept_id)
    if not dept:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid department_id")

    updated = repo.update_grievance(
        grievance_id,
        {
            "department_id": target_dept_id,
            "assigned_officer": body.assigned_officer,
            "status": "In Progress" if existing["status"] == "Submitted" else existing["status"],
        },
    )
    record_audit_event(
        repo,
        grievance_id=grievance_id,
        actor="HUMAN_OFFICER",
        agent_or_user_name=officer.display_name,
        action="OFFICER_REASSIGN",
        policy_rule_applied="HUMAN_SUPERVISION",
        decision_summary=f"Assigned to {dept['department_name']} / {body.assigned_officer}. {body.reason}",
    )
    return updated  # type: ignore[return-value]


@router.patch("/{grievance_id}/status", response_model=GrievanceOut)
def update_grievance_status(
    grievance_id: str,
    body: StatusUpdateRequest,
    officer: AuthenticatedUser = Depends(require_officer),
    cfg: Settings = Depends(get_settings),
    repo: DatabaseRepository = Depends(get_repo),
) -> dict:
    """Update ticket status (with optional Before/After Gemini photo check) & notify citizen."""
    existing = repo.get_grievance(grievance_id)
    if not existing:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Grievance not found")

    updates: dict = {"status": body.status}
    if body.resolution_text is not None:
        updates["resolution_text"] = body.resolution_text
    if body.status in {"Resolved", "Closed"}:
        updates["resolution_actor"] = "HUMAN_OFFICER"
        updates["ai_auto_closed"] = False
        updates["resolved_at"] = datetime.now(timezone.utc)

    if body.after_image_url:
        updates["after_image_url"] = body.after_image_url
        after_bytes = repo.download_attachment_bytes(body.after_image_url) or _load_local_image_bytes(
            body.after_image_url
        )
        before_bytes = repo.download_attachment_bytes(
            existing.get("image_url")
        ) or _load_local_image_bytes(existing.get("image_url"))
        if after_bytes:
            gemini = GeminiService(cfg)
            updates["ai_verification_assessment"] = gemini.assess_before_after_repair(
                before_bytes=before_bytes,
                after_bytes=after_bytes,
                complaint_summary=existing["ai_summary"],
            )

    updated = repo.update_grievance(grievance_id, updates)
    dept = repo.get_department(existing["department_id"])
    vault = repo.get_citizen_vault(str(existing["vault_id"])) if existing.get("vault_id") else None

    if vault:
        dispatch_citizen_notification(
            repo,
            cfg,
            grievance_id=grievance_id,
            status=body.status,
            identity_hiding=bool(existing["identity_hiding"]),
            department_name=dept["department_name"] if dept else existing["department_id"],
            phone=vault.get("phone"),
            email=vault.get("email"),
        )

    record_audit_event(
        repo,
        grievance_id=grievance_id,
        actor="HUMAN_OFFICER",
        agent_or_user_name=officer.display_name,
        action=f"STATUS_UPDATED_{body.status.upper()}",
        policy_rule_applied="OFFICER_WORKFLOW",
        decision_summary=body.resolution_text or f"Status updated to {body.status}.",
    )
    return updated  # type: ignore[return-value]


@router.post("/{grievance_id}/dispute", response_model=GrievanceOut)
def confirm_or_dispute_resolution(
    grievance_id: str,
    body: DisputeRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    cfg: Settings = Depends(get_settings),
    repo: DatabaseRepository = Depends(get_repo),
) -> dict:
    """Citizen confirms resolution or disputes it (disputes automatically reopen for human review)."""
    existing = repo.get_grievance(grievance_id)
    if not existing:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Grievance not found")

    vault = repo.get_citizen_vault(str(existing["vault_id"])) if existing.get("vault_id") else None
    if user.role == "citizen":
        if not vault or str(vault.get("auth_user_id")) != _to_auth_uuid(user.user_id):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")

    if body.action == "confirm":
        updated = repo.update_grievance(
            grievance_id,
            {"status": "Closed", "resolved_at": datetime.now(timezone.utc)},
        )
        record_audit_event(
            repo,
            grievance_id=grievance_id,
            actor="CITIZEN",
            agent_or_user_name=vault.get("anonymized_alias", "citizen") if vault else "citizen",
            action="CITIZEN_CONFIRMED_RESOLUTION",
            policy_rule_applied="CUSTOMER_CONFIRMATION_GATE",
            decision_summary="Citizen confirmed issue is resolved.",
        )
        return updated  # type: ignore[return-value]

    # Dispute action automatically reopens the ticket for mandatory human review
    dispute_reason = scrub_pii(body.reason or "Issue remains unresolved per citizen feedback.")
    new_count = int(existing.get("dispute_count", 0)) + 1
    updated = repo.update_grievance(
        grievance_id,
        {
            "status": "Disputed",
            "ai_auto_closed": False,
            "resolution_actor": "NOT_RESOLVED",
            "dispute_reason": dispute_reason,
            "dispute_count": new_count,
            "sla_alert_status": "ESCALATED",
        },
    )
    dept = repo.get_department(existing["department_id"])
    if vault:
        dispatch_citizen_notification(
            repo,
            cfg,
            grievance_id=grievance_id,
            status="Disputed (Reopened)",
            identity_hiding=bool(existing["identity_hiding"]),
            department_name=dept["department_name"] if dept else existing["department_id"],
            phone=vault.get("phone"),
            email=vault.get("email"),
        )
    record_audit_event(
        repo,
        grievance_id=grievance_id,
        actor="CITIZEN",
        agent_or_user_name=vault.get("anonymized_alias", "citizen") if vault else "citizen",
        action="CITIZEN_DISPUTED_REOPENED",
        policy_rule_applied="DISPUTE_AUTO_REOPEN",
        decision_summary=f"Ticket reopened automatically after citizen dispute #{new_count}: {dispute_reason}",
    )
    return updated  # type: ignore[return-value]


@router.post("/{grievance_id}/notify")
def notify_citizen_custom(
    grievance_id: str,
    body: CitizenNotifyRequest,
    request: Request,
    officer: AuthenticatedUser = Depends(require_officer),
    cfg: Settings = Depends(get_settings),
    repo: DatabaseRepository = Depends(get_repo),
) -> dict:
    """Trigger WhatsApp, Twilio SMS, Autonomous Voice Call, or Email outreach."""
    existing = repo.get_grievance(grievance_id)
    if not existing:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Grievance not found")

    dept = repo.get_department(existing["department_id"])
    vault = repo.get_citizen_vault(str(existing["vault_id"])) if existing.get("vault_id") else None
    gather_url = f"{str(request.base_url).rstrip('/')}/api/grievances/{grievance_id}/voice-gather"
    sent = dispatch_custom_outreach(
        repo,
        cfg,
        grievance=existing,
        department_name=dept["department_name"] if dept else existing["department_id"],
        channels=list(body.channels),
        custom_message=body.custom_message,
        phone=vault.get("phone") if vault else None,
        email=vault.get("email") if vault else None,
        gather_action_url=gather_url,
    )
    record_audit_event(
        repo,
        grievance_id=grievance_id,
        actor="HUMAN_OFFICER",
        agent_or_user_name=officer.display_name,
        action="CITIZEN_OUTREACH_SENT",
        policy_rule_applied="PRIVACY_SAFE_OUTREACH" if existing["identity_hiding"] else "OFFICER_OUTREACH",
        decision_summary=f"Dispatched citizen update via {', '.join(body.channels)}.",
    )
    return {"grievance_id": grievance_id, "dispatched": sent}


@router.post("/{grievance_id}/voice-gather")
def handle_twilio_voice_gather(
    grievance_id: str,
    Digits: str = Form(default=""),
    repo: DatabaseRepository = Depends(get_repo),
) -> Response:
    """Interactive Twilio voice-call DTMF webhook (1 = confirm resolved, 2 = reopen/dispute)."""
    existing = repo.get_grievance(grievance_id)
    if not existing:
        xml = "<Response><Say language=\"en-IN\">Ticket reference not found. Goodbye.</Say></Response>"
        return Response(content=xml, media_type="application/xml")

    digit = Digits.strip()
    if digit == "1":
        if existing["status"] in {"Resolved", "Auto-Resolved"}:
            repo.update_grievance(
                grievance_id,
                {"status": "Closed", "resolved_at": datetime.now(timezone.utc)},
            )
            record_audit_event(
                repo,
                grievance_id=grievance_id,
                actor="CITIZEN",
                agent_or_user_name="voice-ivr-caller",
                action="CITIZEN_VOICE_CONFIRMED",
                policy_rule_applied="CUSTOMER_CONFIRMATION_GATE",
                decision_summary="Citizen confirmed resolution via autonomous Twilio voice call (pressed 1).",
            )
            msg = "Thank you. Your grievance has been confirmed closed. Goodbye."
        else:
            msg = "Thank you for confirming. Your ticket remains active with the department team. Goodbye."
        return Response(
            content=f"<Response><Say language=\"en-IN\">{msg}</Say></Response>",
            media_type="application/xml",
        )

    if digit == "2":
        new_count = int(existing.get("dispute_count", 0)) + 1
        repo.update_grievance(
            grievance_id,
            {
                "status": "Disputed",
                "ai_auto_closed": False,
                "resolution_actor": "NOT_RESOLVED",
                "dispute_reason": "Citizen reported unresolved or urgent via automated voice call (pressed 2).",
                "dispute_count": new_count,
                "sla_alert_status": "ESCALATED",
            },
        )
        record_audit_event(
            repo,
            grievance_id=grievance_id,
            actor="CITIZEN",
            agent_or_user_name="voice-ivr-caller",
            action="CITIZEN_VOICE_DISPUTED",
            policy_rule_applied="DISPUTE_AUTO_REOPEN",
            decision_summary="Citizen pressed 2 on automated voice call; ticket reopened and escalated.",
        )
        return Response(
            content=(
                "<Response><Say language=\"en-IN\">We have reopened and escalated your grievance "
                "for supervising officer review. Thank you.</Say></Response>"
            ),
            media_type="application/xml",
        )

    return Response(
        content="<Response><Say language=\"en-IN\">Thank you for your response. Goodbye.</Say></Response>",
        media_type="application/xml",
    )
