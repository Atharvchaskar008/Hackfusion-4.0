"""Pydantic request and response schemas for Nivaran API."""

from __future__ import annotations

from datetime import date, datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, Field


class DemoTokenRequest(BaseModel):
    role: Literal["citizen", "officer"] = "citizen"
    user_id: str | None = None
    name: str | None = None
    phone: str | None = None
    department_id: str | None = None


class DemoTokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    role: Literal["citizen", "officer"]
    display_name: str


class CategoryOut(BaseModel):
    category_id: str
    category: str
    subcategory: str
    responsible_department_id: str
    responsible_department: str
    default_assignee: str
    sla_days: int
    sensitive: bool
    identity_hiding: bool
    default_priority: str
    auto_resolution_allowed: bool
    policy_note: str


class DepartmentOut(BaseModel):
    department_id: str
    department_name: str
    service_scope: str
    jurisdiction_type: str
    jurisdiction_mapping: str
    contact_email_demo: str
    contact_channel: str
    mock_webhook_id: str
    is_real_contact: bool
    notes: str | None = None


class HistoricalGrievanceOut(BaseModel):
    grievance_id: str
    complaint_text: str
    category_id: str
    category: str
    subcategory: str
    department_id: str
    broad_location_taluka: str
    broad_location_locality: str
    submission_date: date | str
    resolution_date: date | str | None = None
    status: str
    resolution_text: str | None = None
    citizen_feedback: str | None = None
    priority: str
    sla_days: int
    sensitive: bool
    identity_hiding: bool
    resolution_actor: str
    ai_auto_closed: bool


class IntakeDraftRequest(BaseModel):
    complaint_text: str = ""
    language: Literal["en", "mr", "hi", "auto"] = "auto"
    taluka: str | None = None
    locality: str | None = None
    geo_lat: float | None = None
    geo_lng: float | None = None
    image_url: str | None = None
    audio_base64: str | None = None
    audio_mime_type: str | None = None
    anonymous: bool = False


class IntakeDraftResponse(BaseModel):
    detected_language: str
    transcript_text: str
    english_complaint_text: str
    suggested_category_id: str
    suggested_category: str
    suggested_subcategory: str
    broad_location_taluka: str
    broad_location_locality: str
    geo_lat: float | None = None
    geo_lng: float | None = None
    urgency: Literal["LOW", "MEDIUM", "HIGH", "CRITICAL"]
    sentiment: str
    confidence_score: float = Field(ge=0.0, le=1.0)
    missing_details: list[str] = Field(default_factory=list)
    ai_summary: str
    ai_image_assessment: str | None = None
    requires_human_review_preview: bool
    identity_hiding_preview: bool
    advisory_disclaimer: str = (
        "AI extraction and image analysis are recommendations only, not verified facts."
    )


class GrievanceSubmitRequest(BaseModel):
    raw_complaint_text: str = Field(min_length=5)
    english_complaint_text: str = Field(min_length=5)
    original_language: str = "en"
    category_id: str
    broad_location_taluka: str = "Nanded"
    broad_location_locality: str = "Nanded City"
    geo_lat: float | None = None
    geo_lng: float | None = None
    image_url: str | None = None
    ai_image_assessment: str | None = None
    audio_base64: str | None = None
    audio_mime_type: str | None = None
    sentiment: str = "Neutral"
    confidence_score: float = Field(default=0.85, ge=0.0, le=1.0)
    anonymous: bool = False
    citizen_name: str | None = None
    citizen_phone: str | None = None
    citizen_email: str | None = None
    precise_address: str | None = None
    confirmed_by_citizen: bool = True


class GrievanceOut(BaseModel):
    grievance_id: str
    vault_id: str | UUID | None = None
    duplicate_group_id: str | UUID | None = None
    anonymized_alias: str | None = None
    original_language: str
    raw_complaint_text: str
    english_complaint_text: str
    image_url: str | None = None
    ai_image_assessment: str | None = None
    after_image_url: str | None = None
    ai_verification_assessment: str | None = None
    category_id: str
    department_id: str
    assigned_officer: str
    broad_location_taluka: str
    broad_location_locality: str
    geo_lat: float | None = None
    geo_lng: float | None = None
    location_precision: str
    priority: str
    status: str
    sensitive: bool
    identity_hiding: bool
    auto_resolution_allowed: bool
    ai_summary: str
    ai_explanation: str
    sentiment: str | None = None
    confidence_score: float
    policy_gate_reason: str
    retrieved_case_ids: list[dict[str, Any]] | list[str] = Field(default_factory=list)
    sla_days: int
    due_at: datetime
    sla_risk_score: float
    sla_alert_status: str
    langfuse_trace_id: str | None = None
    langfuse_trace_url: str | None = None
    resolution_actor: str
    resolution_text: str | None = None
    ai_auto_closed: bool
    dispute_reason: str | None = None
    dispute_count: int = 0
    created_at: datetime
    updated_at: datetime
    resolved_at: datetime | None = None


class AssignUpdateRequest(BaseModel):
    department_id: str | None = None
    assigned_officer: str = Field(min_length=2)
    reason: str = "Reassigned by officer"


class StatusUpdateRequest(BaseModel):
    status: Literal[
        "Submitted",
        "In Review",
        "In Progress",
        "Resolved",
        "Closed",
        "Escalated",
    ]
    resolution_text: str | None = None
    after_image_url: str | None = None


class DisputeRequest(BaseModel):
    action: Literal["confirm", "dispute"]
    reason: str | None = None


class WorkOrderCreateRequest(BaseModel):
    grievance_id: str
    department_id: str | None = None
    notes: str = "Dispatched from Admin Command Centre"


class DuplicateGroupUpdateRequest(BaseModel):
    status: Literal["CONFIRMED", "DISMISSED"]


class TTSRequest(BaseModel):
    text: str = Field(min_length=1, max_length=2000)
    language: Literal["en", "mr", "hi"] = "en"


class CitizenNotifyRequest(BaseModel):
    channels: list[Literal["whatsapp", "sms", "voice_call", "email"]] = Field(
        default_factory=lambda: ["whatsapp"]
    )
    custom_message: str | None = Field(default=None, max_length=600)


class AssistantTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=2000)


class CommandAssistantRequest(BaseModel):
    question: str = Field(min_length=2, max_length=1500)
    active_grievance_id: str | None = None
    history: list[AssistantTurn] = Field(default_factory=list, max_length=12)
