"""Tamper-evident SHA-256 hash-chained audit logging service."""

from __future__ import annotations

import hashlib
import json
from typing import Any

from app.db import DatabaseRepository


def compute_entry_hash(
    *,
    prev_hash: str,
    grievance_id: str,
    actor: str,
    agent_or_user_name: str,
    action: str,
    policy_rule_applied: str,
    decision_summary: str,
    metadata: dict[str, Any] | None = None,
) -> str:
    """Compute a canonical SHA-256 digest linking each audit entry to the prior entry."""
    canonical = json.dumps(
        {
            "prev_hash": prev_hash,
            "grievance_id": grievance_id,
            "actor": actor,
            "agent_or_user_name": agent_or_user_name,
            "action": action,
            "policy_rule_applied": policy_rule_applied,
            "decision_summary": decision_summary,
            "metadata": metadata or {},
        },
        sort_keys=True,
        default=str,
    )
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def record_audit_event(
    repo: DatabaseRepository,
    *,
    grievance_id: str,
    actor: str,
    agent_or_user_name: str,
    action: str,
    policy_rule_applied: str,
    decision_summary: str,
    model_name: str | None = None,
    confidence_score: float | None = None,
    metadata: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Append a hash-chained audit event under AI_SYSTEM, HUMAN_OFFICER, or CITIZEN."""
    prev_hash = repo.get_latest_audit_hash()
    meta = metadata or {}
    entry_hash = compute_entry_hash(
        prev_hash=prev_hash,
        grievance_id=grievance_id,
        actor=actor,
        agent_or_user_name=agent_or_user_name,
        action=action,
        policy_rule_applied=policy_rule_applied,
        decision_summary=decision_summary,
        metadata=meta,
    )
    return repo.append_audit_log(
        {
            "grievance_id": grievance_id,
            "actor": actor,
            "agent_or_user_name": agent_or_user_name,
            "model_name": model_name,
            "confidence_score": confidence_score,
            "action": action,
            "policy_rule_applied": policy_rule_applied,
            "decision_summary": decision_summary,
            "metadata": meta,
            "prev_hash": prev_hash,
            "entry_hash": entry_hash,
        }
    )


def verify_audit_chain(entries_asc: list[dict[str, Any]]) -> bool:
    """Verify hash-chain continuity across chronological audit entries."""
    expected_prev = "GENESIS"
    for row in entries_asc:
        if row.get("prev_hash") != expected_prev:
            return False
        recomputed = compute_entry_hash(
            prev_hash=row["prev_hash"],
            grievance_id=row["grievance_id"],
            actor=row["actor"],
            agent_or_user_name=row["agent_or_user_name"],
            action=row["action"],
            policy_rule_applied=row["policy_rule_applied"],
            decision_summary=row["decision_summary"],
            metadata=row.get("metadata") or {},
        )
        if row.get("entry_hash") != recomputed:
            return False
        expected_prev = row["entry_hash"]
    return True
