"""Proactive SLA deadline calculation and historical breach risk scoring."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any

from app.db import DatabaseRepository


@dataclass(frozen=True)
class SlaAssessment:
    """Computed SLA deadline, risk probability, and escalation alert status."""

    sla_days: int
    due_at: datetime
    sla_risk_score: float
    sla_alert_status: str  # "NONE" | "AT_RISK" | "BREACHED" | "ESCALATED"
    historical_breach_rate: float
    historical_avg_days: float
    rationale: str


def evaluate_sla_risk(
    repo: DatabaseRepository,
    *,
    category_id: str,
    sla_days: int,
    priority: str,
    sensitive: bool,
    duplicate_count: int = 1,
    created_at: datetime | None = None,
    cached_stats: dict[str, dict[str, Any]] | None = None,
) -> SlaAssessment:
    """Compute due_at and proactive SLA risk from seeded historical breach baselines."""
    now = created_at or datetime.now(timezone.utc)
    due_at = now + timedelta(days=int(sla_days))

    stats_by_cat = cached_stats if cached_stats is not None else repo.get_historical_sla_stats()
    cat_stats = stats_by_cat.get(category_id, {})
    breach_rate = float(cat_stats.get("breach_rate", 0.50))
    avg_days = float(cat_stats.get("avg_resolution_days", float(sla_days)))

    risk = 0.55 * breach_rate
    if sla_days <= 2:
        risk += 0.20
    if priority in {"CRITICAL", "HIGH"}:
        risk += 0.12
    if sensitive:
        risk += 0.08
    if duplicate_count >= 2:
        risk += min(0.20, 0.08 * (duplicate_count - 1))

    # Compare remaining window if already open for some time
    elapsed_days = max(0.0, (datetime.now(timezone.utc) - now).total_seconds() / 86400.0)
    if elapsed_days > sla_days:
        risk = 1.0
        alert_status = "BREACHED"
    elif risk >= 0.80 or (sensitive and sla_days <= 1) or duplicate_count >= 3:
        alert_status = "ESCALATED"
    elif risk >= 0.58:
        alert_status = "AT_RISK"
    else:
        alert_status = "NONE"

    risk_clamped = round(min(1.0, max(0.0, risk)), 3)
    rationale = (
        f"Demo SLA={sla_days}d (due {due_at.date().isoformat()}); historical category breach rate "
        f"{breach_rate:.0%} (avg {avg_days:.1f}d); cluster size={duplicate_count}."
    )

    return SlaAssessment(
        sla_days=int(sla_days),
        due_at=due_at,
        sla_risk_score=risk_clamped,
        sla_alert_status=alert_status,
        historical_breach_rate=breach_rate,
        historical_avg_days=avg_days,
        rationale=rationale,
    )
