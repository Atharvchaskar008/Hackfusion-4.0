"""Mock department work-order and webhook dispatch service (MOCK-WEBHOOK-D001..D020)."""

from __future__ import annotations

from typing import Any

from app.db import DatabaseRepository


def dispatch_department_work_order(
    repo: DatabaseRepository,
    *,
    grievance_id: str,
    department: dict[str, Any],
    category_id: str,
    priority: str,
    taluka: str,
    locality: str,
    policy_gate_reason: str,
    sla_alert_status: str,
    created_by: str = "AI_SYSTEM",
    notes: str | None = None,
) -> dict[str, Any]:
    """Create a mock department work-order using department_directory.mock_webhook_id."""
    payload = {
        "grievance_id": grievance_id,
        "department_id": department["department_id"],
        "department_name": department["department_name"],
        "mock_webhook_id": department["mock_webhook_id"],
        "category_id": category_id,
        "priority": priority,
        "broad_location_taluka": taluka,
        "broad_location_locality": locality,
        "policy_gate_reason": policy_gate_reason,
        "sla_alert_status": sla_alert_status,
        "notes": notes or "Synthetic demo work-order; non-operational placeholder channel.",
        "is_real_contact": False,
    }
    return repo.create_work_order(
        grievance_id=grievance_id,
        department_id=department["department_id"],
        mock_webhook_id=department["mock_webhook_id"],
        webhook_payload=payload,
        created_by=created_by,
        dispatch_status="SIMULATED_SENT",
    )
