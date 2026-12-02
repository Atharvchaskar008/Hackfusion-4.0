"""Shared typed state passed across the 5-node LangGraph grievance pipeline."""

from __future__ import annotations

from typing import Any, TypedDict


class GrievanceAgentState(TypedDict, total=False):
    # Identifiers & Privacy Metadata
    grievance_id: str
    vault_id: str | None
    anonymized_alias: str
    citizen_phone: str | None
    citizen_email: str | None
    anonymous: bool

    # Confirmed Intake Inputs (PII-scrubbed)
    original_language: str
    raw_complaint_text: str
    english_complaint_text: str
    category_id: str
    broad_location_taluka: str
    broad_location_locality: str
    geo_lat: float | None
    geo_lng: float | None
    location_precision: str
    image_url: str | None
    ai_image_assessment: str | None
    audio_base64: str | None
    audio_mime_type: str | None
    sentiment: str
    confidence_score: float

    # Intake Node Output
    ai_summary: str
    category_row: dict[str, Any]
    department_row: dict[str, Any]

    # RAG & Duplicate Node Output
    embedding: list[float]
    retrieved_cases: list[dict[str, Any]]
    retrieved_case_ids: list[dict[str, Any]]
    duplicate_group_id: str | None
    duplicate_cluster_size: int
    duplicate_candidate_ids: list[str]

    # Policy Gate Node Output (Deterministic)
    sensitive: bool
    identity_hiding: bool
    auto_resolution_allowed: bool
    human_review_required: bool
    ai_auto_closed: bool
    status: str
    priority: str
    assigned_officer: str
    policy_gate_reason: str
    resolution_actor: str
    resolution_text: str | None

    # SLA Watchdog Node Output
    sla_days: int
    due_at: Any
    sla_risk_score: float
    sla_alert_status: str
    sla_rationale: str

    # Action & Explanation Node Output
    ai_explanation: str
    work_order_id: str | None
    langfuse_trace_id: str | None
    langfuse_trace_url: str | None
    persisted_grievance: dict[str, Any]
