"""Policy gate invariants: sensitive categories & low confidence never auto-close."""

from __future__ import annotations

import pytest

from app.agents.nodes.policy_gate import evaluate_policy_gate
from app.db import DatabaseRepository


SENSITIVE_CATEGORY_IDS = ("C010", "C017", "C018", "C026", "C030")


@pytest.mark.parametrize("cat_id", SENSITIVE_CATEGORY_IDS)
def test_sensitive_categories_never_auto_close(repo: DatabaseRepository, cat_id: str) -> None:
    cat = repo.get_category(cat_id)
    assert cat is not None
    assert cat["sensitive"] is True
    assert cat["identity_hiding"] is True
    assert cat["auto_resolution_allowed"] is False

    decision = evaluate_policy_gate(
        category_row=cat,
        confidence_score=0.99,
        confidence_threshold=0.85,
        duplicate_cluster_size=1,
        citizen_anonymous=False,
    )
    assert decision["human_review_required"] is True
    assert decision["ai_auto_closed"] is False
    assert decision["status"] == "In Review"
    assert decision["resolution_actor"] == "NOT_RESOLVED"


def test_low_confidence_routine_category_held_for_human_review(repo: DatabaseRepository) -> None:
    cat = repo.get_category("C001")
    assert cat is not None
    decision = evaluate_policy_gate(
        category_row=cat,
        confidence_score=0.62,
        confidence_threshold=0.85,
        duplicate_cluster_size=1,
        citizen_anonymous=False,
    )
    assert decision["human_review_required"] is True
    assert decision["ai_auto_closed"] is False
    assert "LOW_CONFIDENCE_HOLD" in decision["policy_gate_reason"]


def test_high_confidence_routine_category_allows_auto_workflow(repo: DatabaseRepository) -> None:
    cat = repo.get_category("C001")
    assert cat is not None
    decision = evaluate_policy_gate(
        category_row=cat,
        confidence_score=0.94,
        confidence_threshold=0.85,
        duplicate_cluster_size=1,
        citizen_anonymous=False,
    )
    assert decision["human_review_required"] is False
    assert decision["ai_auto_closed"] is True
    assert decision["status"] == "Auto-Resolved"
    assert decision["resolution_actor"] == "AI_SYSTEM"


def test_dynamic_category_flag_change_overrides_behavior(repo: DatabaseRepository) -> None:
    cat = dict(repo.get_category("C001") or {})
    cat["auto_resolution_allowed"] = False
    decision = evaluate_policy_gate(
        category_row=cat,
        confidence_score=0.99,
        confidence_threshold=0.85,
        duplicate_cluster_size=1,
        citizen_anonymous=False,
    )
    assert decision["human_review_required"] is True
    assert decision["ai_auto_closed"] is False
