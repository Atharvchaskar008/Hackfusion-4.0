"""LangGraph Node 5: Admin explanation generation, work-order dispatch, & AI_SYSTEM audit log."""

from __future__ import annotations

from typing import Any

from app.agents.state import GrievanceAgentState
from app.config import Settings
from app.db import DatabaseRepository
from app.services.audit_service import record_audit_event
from app.services.gemini_service import GeminiService
from app.services.notification_service import dispatch_citizen_notification
from app.services.observability import TraceSession
from app.services.webhook_service import dispatch_department_work_order


def make_action_explain_node(
    repo: DatabaseRepository,
    settings: Settings,
    gemini: GeminiService,
    tracer: TraceSession,
):
    """Build Node 5 persisting ticket, executing tools, and logging AI_SYSTEM audit trail."""

    def action_explain_node(state: GrievanceAgentState) -> dict[str, Any]:
        cat = state["category_row"]
        dept = state["department_row"]
        with tracer.span(
            name="node_5_action_and_admin_explanation",
            as_type="tool",
            input_data={
                "grievance_id": state["grievance_id"],
                "department_id": dept["department_id"],
                "status": state["status"],
                "sla_alert_status": state["sla_alert_status"],
            },
        ) as span_out:
            explanation = gemini.generate_admin_explanation(
                english_text=state["english_complaint_text"],
                category=cat,
                department=dept,
                taluka=state["broad_location_taluka"],
                locality=state["broad_location_locality"],
                retrieved_cases=state.get("retrieved_cases", []),
                policy_gate_reason=state["policy_gate_reason"],
                sla_risk_score=float(state["sla_risk_score"]),
            )
            full_explanation = f"{explanation}\nSLA Watchdog: {state['sla_rationale']}"

            persisted = repo.create_grievance(
                {
                    "grievance_id": state["grievance_id"],
                    "vault_id": state.get("vault_id"),
                    "duplicate_group_id": state.get("duplicate_group_id"),
                    "original_language": state.get("original_language", "en"),
                    "raw_complaint_text": state["raw_complaint_text"],
                    "english_complaint_text": state["english_complaint_text"],
                    "image_url": state.get("image_url"),
                    "ai_image_assessment": state.get("ai_image_assessment"),
                    "category_id": cat["category_id"],
                    "department_id": dept["department_id"],
                    "assigned_officer": state["assigned_officer"],
                    "broad_location_taluka": state["broad_location_taluka"],
                    "broad_location_locality": state["broad_location_locality"],
                    "geo_lat": state.get("geo_lat"),
                    "geo_lng": state.get("geo_lng"),
                    "location_precision": state["location_precision"],
                    "priority": state["priority"],
                    "status": state["status"],
                    "sensitive": bool(state["sensitive"]),
                    "identity_hiding": bool(state["identity_hiding"]),
                    "auto_resolution_allowed": bool(state["auto_resolution_allowed"]),
                    "ai_summary": state["ai_summary"],
                    "ai_explanation": full_explanation,
                    "sentiment": state.get("sentiment", "Concerned"),
                    "confidence_score": float(state.get("confidence_score", 0.85)),
                    "policy_gate_reason": state["policy_gate_reason"],
                    "retrieved_case_ids": state.get("retrieved_case_ids", []),
                    "sla_days": int(state["sla_days"]),
                    "due_at": state["due_at"],
                    "sla_risk_score": float(state["sla_risk_score"]),
                    "sla_alert_status": state["sla_alert_status"],
                    "langfuse_trace_id": tracer.trace_id,
                    "langfuse_trace_url": tracer.trace_url,
                    "resolution_actor": state["resolution_actor"],
                    "resolution_text": state.get("resolution_text"),
                    "ai_auto_closed": bool(state["ai_auto_closed"]),
                    "embedding": state.get("embedding"),
                }
            )
            persisted["anonymized_alias"] = state.get("anonymized_alias")

            work_order = dispatch_department_work_order(
                repo,
                grievance_id=state["grievance_id"],
                department=dept,
                category_id=cat["category_id"],
                priority=state["priority"],
                taluka=state["broad_location_taluka"],
                locality=state["broad_location_locality"],
                policy_gate_reason=state["policy_gate_reason"],
                sla_alert_status=state["sla_alert_status"],
                created_by="AI_SYSTEM",
            )

            dispatch_citizen_notification(
                repo,
                settings,
                grievance_id=state["grievance_id"],
                status=state["status"],
                identity_hiding=bool(state["identity_hiding"]),
                department_name=dept["department_name"],
                phone=None if state.get("anonymous") else state.get("citizen_phone"),
                email=None if state.get("anonymous") else state.get("citizen_email"),
            )

            record_audit_event(
                repo,
                grievance_id=state["grievance_id"],
                actor="AI_SYSTEM",
                agent_or_user_name="Nivaran-PolicyGate-Router",
                model_name=settings.gemini_model,
                confidence_score=float(state.get("confidence_score", 0.85)),
                action="TRIAGE_AND_ROUTE",
                policy_rule_applied=state["policy_gate_reason"],
                decision_summary=(
                    f"Assigned to {dept['department_name']} ({dept['department_id']}); "
                    f"status={state['status']}; ai_auto_closed={state['ai_auto_closed']}."
                ),
                metadata={
                    "work_order_id": str(work_order["work_order_id"]),
                    "mock_webhook_id": dept["mock_webhook_id"],
                    "retrieved_cases": [c["grievance_id"] for c in state.get("retrieved_case_ids", [])],
                    "duplicate_group_id": state.get("duplicate_group_id"),
                },
            )

            if state["sla_alert_status"] in {"AT_RISK", "BREACHED", "ESCALATED"}:
                record_audit_event(
                    repo,
                    grievance_id=state["grievance_id"],
                    actor="AI_SYSTEM",
                    agent_or_user_name="Nivaran-SLA-Watchdog",
                    model_name="deterministic-sla-v1",
                    confidence_score=float(state["sla_risk_score"]),
                    action=f"SLA_{state['sla_alert_status']}_ALERT",
                    policy_rule_applied=f"SLA_DAYS={state['sla_days']}",
                    decision_summary=state["sla_rationale"],
                )

            final_summary = {
                "grievance_id": state["grievance_id"],
                "status": state["status"],
                "department_id": dept["department_id"],
                "policy_gate_reason": state["policy_gate_reason"],
                "sla_alert_status": state["sla_alert_status"],
                "work_order_id": str(work_order["work_order_id"]),
            }
            span_out.update(final_summary)
            tracer.finalize_output(final_summary)

            return {
                "ai_explanation": full_explanation,
                "work_order_id": str(work_order["work_order_id"]),
                "langfuse_trace_id": tracer.trace_id,
                "langfuse_trace_url": tracer.trace_url,
                "persisted_grievance": persisted,
            }

    return action_explain_node
