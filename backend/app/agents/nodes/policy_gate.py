"""LangGraph Node 3: Deterministic Policy Gate (reads Category Master dynamically)."""

from __future__ import annotations

from typing import Any

from app.agents.state import GrievanceAgentState
from app.config import Settings
from app.services.geo_service import resolve_location_with_privacy
from app.services.observability import TraceSession


def evaluate_policy_gate(
    *,
    category_row: dict[str, Any],
    confidence_score: float,
    confidence_threshold: float,
    duplicate_cluster_size: int,
    citizen_anonymous: bool,
) -> dict[str, Any]:
    """Deterministic policy enforcement — never delegates safety gates to an LLM."""
    sensitive = bool(category_row["sensitive"])
    cat_identity_hiding = bool(category_row["identity_hiding"])
    auto_allowed = bool(category_row["auto_resolution_allowed"])
    effective_identity_hiding = cat_identity_hiding or citizen_anonymous

    base_priority = str(category_row["default_priority"])
    if sensitive and base_priority not in {"HIGH", "CRITICAL"}:
        priority = "HIGH"
    elif duplicate_cluster_size >= 3 and base_priority == "MEDIUM":
        priority = "HIGH"
    else:
        priority = base_priority

    if sensitive or cat_identity_hiding or not auto_allowed:
        return {
            "sensitive": sensitive,
            "identity_hiding": effective_identity_hiding,
            "auto_resolution_allowed": auto_allowed,
            "human_review_required": True,
            "ai_auto_closed": False,
            "status": "In Review",
            "priority": priority,
            "resolution_actor": "NOT_RESOLVED",
            "resolution_text": None,
            "policy_gate_reason": (
                f"MANDATORY_HUMAN_REVIEW ({category_row['category_id']}): "
                "Sensitive or identity-hiding category; auto-resolution strictly disabled."
            ),
        }

    if confidence_score < confidence_threshold:
        return {
            "sensitive": False,
            "identity_hiding": effective_identity_hiding,
            "auto_resolution_allowed": auto_allowed,
            "human_review_required": True,
            "ai_auto_closed": False,
            "status": "In Review",
            "priority": priority,
            "resolution_actor": "NOT_RESOLVED",
            "resolution_text": None,
            "policy_gate_reason": (
                f"LOW_CONFIDENCE_HOLD: Model confidence {confidence_score:.2f} is below "
                f"threshold {confidence_threshold:.2f}; routed for human verification."
            ),
        }

    if duplicate_cluster_size > 1:
        return {
            "sensitive": False,
            "identity_hiding": effective_identity_hiding,
            "auto_resolution_allowed": auto_allowed,
            "human_review_required": True,
            "ai_auto_closed": False,
            "status": "In Review",
            "priority": priority,
            "resolution_actor": "NOT_RESOLVED",
            "resolution_text": None,
            "policy_gate_reason": (
                f"DUPLICATE_CLUSTER_ALERT: Linked to {duplicate_cluster_size - 1} active "
                "similar report(s); all individual IDs preserved for human confirmation."
            ),
        }

    return {
        "sensitive": False,
        "identity_hiding": effective_identity_hiding,
        "auto_resolution_allowed": True,
        "human_review_required": False,
        "ai_auto_closed": True,
        "status": "Auto-Resolved",
        "priority": priority,
        "resolution_actor": "AI_SYSTEM",
        "resolution_text": (
            f"Routine {category_row['subcategory']} work-order dispatched automatically "
            f"to {category_row['responsible_department']}; pending citizen confirmation or dispute."
        ),
        "policy_gate_reason": (
            f"AUTO_WORKFLOW_APPROVED ({category_row['category_id']}): Non-sensitive category, "
            f"confidence {confidence_score:.2f} >= {confidence_threshold:.2f}, no duplicate conflict."
        ),
    }


def make_policy_gate_node(settings: Settings, tracer: TraceSession):
    """Build LangGraph Node 3 enforcing Category Master safety flags and privacy coarsening."""

    def policy_gate_node(state: GrievanceAgentState) -> dict[str, Any]:
        cat = state["category_row"]
        with tracer.span(
            name="node_3_deterministic_policy_gate",
            as_type="guardrail",
            input_data={
                "grievance_id": state["grievance_id"],
                "category_id": cat["category_id"],
                "category_sensitive": cat["sensitive"],
                "category_identity_hiding": cat["identity_hiding"],
                "auto_resolution_allowed": cat["auto_resolution_allowed"],
                "confidence_score": state.get("confidence_score", 0.0),
                "duplicate_cluster_size": state.get("duplicate_cluster_size", 1),
            },
        ) as span_out:
            decision = evaluate_policy_gate(
                category_row=cat,
                confidence_score=float(state.get("confidence_score", 0.0)),
                confidence_threshold=settings.auto_resolve_confidence_threshold,
                duplicate_cluster_size=int(state.get("duplicate_cluster_size", 1)),
                citizen_anonymous=bool(state.get("anonymous", False)),
            )

            geo = resolve_location_with_privacy(
                taluka=state.get("broad_location_taluka"),
                locality=state.get("broad_location_locality"),
                geo_lat=state.get("geo_lat"),
                geo_lng=state.get("geo_lng"),
                hide_identity=decision["identity_hiding"],
            )

            out = {
                **decision,
                "assigned_officer": cat["default_assignee"],
                "broad_location_taluka": geo.taluka,
                "broad_location_locality": geo.locality,
                "geo_lat": geo.geo_lat,
                "geo_lng": geo.geo_lng,
                "location_precision": geo.location_precision,
            }
            span_out.update(
                {
                    "human_review_required": out["human_review_required"],
                    "ai_auto_closed": out["ai_auto_closed"],
                    "status": out["status"],
                    "location_precision": out["location_precision"],
                    "policy_gate_reason": out["policy_gate_reason"],
                }
            )
            return out

    return policy_gate_node
