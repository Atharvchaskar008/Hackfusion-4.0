"""LangGraph Node 4: Proactive SLA deadline calculation and pre-breach escalation."""

from __future__ import annotations

from typing import Any

from app.agents.state import GrievanceAgentState
from app.db import DatabaseRepository
from app.services.observability import TraceSession
from app.services.sla_service import evaluate_sla_risk


def make_sla_watchdog_node(repo: DatabaseRepository, tracer: TraceSession):
    """Build Node 4 estimating SLA breach probability from historical delays."""

    def sla_watchdog_node(state: GrievanceAgentState) -> dict[str, Any]:
        cat = state["category_row"]
        with tracer.span(
            name="node_4_proactive_sla_watchdog",
            as_type="chain",
            input_data={
                "grievance_id": state["grievance_id"],
                "category_id": cat["category_id"],
                "sla_days": cat["sla_days"],
                "priority": state["priority"],
                "duplicate_cluster_size": state.get("duplicate_cluster_size", 1),
            },
        ) as span_out:
            sla = evaluate_sla_risk(
                repo,
                category_id=cat["category_id"],
                sla_days=int(cat["sla_days"]),
                priority=state["priority"],
                sensitive=bool(state["sensitive"]),
                duplicate_count=int(state.get("duplicate_cluster_size", 1)),
            )

            out = {
                "sla_days": sla.sla_days,
                "due_at": sla.due_at,
                "sla_risk_score": sla.sla_risk_score,
                "sla_alert_status": sla.sla_alert_status,
                "sla_rationale": sla.rationale,
            }
            span_out.update(
                {
                    "sla_days": sla.sla_days,
                    "due_at": sla.due_at.isoformat(),
                    "sla_risk_score": sla.sla_risk_score,
                    "sla_alert_status": sla.sla_alert_status,
                }
            )
            return out

    return sla_watchdog_node
