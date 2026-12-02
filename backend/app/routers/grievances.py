"""Grievance intake-draft, confirmed LangGraph submission, tracking, and dispute routes."""

from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, status

from app.agents.graph import run_grievance_pipeline
from app.config import Settings, get_settings
from app.db import DatabaseRepository, get_repo
from app.schemas import (
    GrievanceOut,
    GrievanceSubmitRequest,
    IntakeDraftRequest,
    IntakeDraftResponse,
)
from app.security import (
    AuthenticatedUser,
    generate_anon_alias,
    get_current_user,
    scrub_pii,
)
from app.services.embedding_service import EmbeddingService
from app.services.gemini_service import GeminiService
from app.services.geo_service import resolve_location_with_privacy

router = APIRouter(prefix="/api/grievances", tags=["grievances"])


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
    img_bytes = _load_local_image_bytes(body.image_url)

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
        auth_user_id=None,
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
