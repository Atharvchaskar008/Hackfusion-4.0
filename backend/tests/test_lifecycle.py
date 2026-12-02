"""End-to-end ticket lifecycle: confirmation gate, dispute reopen, RBAC, TTS, & audit chain."""

from __future__ import annotations

from fastapi.testclient import TestClient


def test_confirmation_gate_required_before_ticket_creation(
    client: TestClient,
    citizen_headers: dict[str, str],
) -> None:
    draft = client.post(
        "/api/grievances/intake-draft",
        headers=citizen_headers,
        json={
            "complaint_text": "There is a pothole near Vazirabad road.",
            "taluka": "Nanded",
            "locality": "Vazirabad",
        },
    )
    assert draft.status_code == 200
    assert draft.json()["suggested_category_id"] == "C001"

    unconfirmed = client.post(
        "/api/grievances",
        headers=citizen_headers,
        json={
            "raw_complaint_text": "There is a pothole near Vazirabad road.",
            "english_complaint_text": "There is a pothole near Vazirabad road.",
            "category_id": "C001",
            "confirmed_by_citizen": False,
        },
    )
    assert unconfirmed.status_code == 400


def test_dispute_automatically_reopens_ticket_and_preserves_audit_chain(
    client: TestClient,
    citizen_headers: dict[str, str],
    officer_headers: dict[str, str],
) -> None:
    created = client.post(
        "/api/grievances",
        headers=citizen_headers,
        json={
            "raw_complaint_text": "Streetlight is broken outside school in Ardhapur.",
            "english_complaint_text": "Streetlight is broken outside school in Ardhapur.",
            "category_id": "C009",
            "broad_location_taluka": "Ardhapur",
            "broad_location_locality": "Ardhapur Town",
            "confidence_score": 0.94,
            "confirmed_by_citizen": True,
        },
    )
    assert created.status_code == 201
    ticket = created.json()
    gid = ticket["grievance_id"]
    assert ticket["status"] == "Auto-Resolved"
    assert ticket["ai_auto_closed"] is True

    # Citizen disputes auto-resolution -> must reopen for human review & escalate
    dispute = client.post(
        f"/api/grievances/{gid}/dispute",
        headers=citizen_headers,
        json={"action": "dispute", "reason": "Light is still completely dark at night."},
    )
    assert dispute.status_code == 200
    reopened = dispute.json()
    assert reopened["status"] == "Disputed"
    assert reopened["ai_auto_closed"] is False
    assert reopened["resolution_actor"] == "NOT_RESOLVED"
    assert reopened["dispute_count"] == 1
    assert reopened["sla_alert_status"] == "ESCALATED"

    # Officer resolves after actual repair
    resolved = client.patch(
        f"/api/grievances/{gid}/status",
        headers=officer_headers,
        json={"status": "Resolved", "resolution_text": "Replaced faulty LED fixture."},
    )
    assert resolved.status_code == 200
    assert resolved.json()["resolution_actor"] == "HUMAN_OFFICER"

    # Citizen confirms final fix
    confirmed = client.post(
        f"/api/grievances/{gid}/dispute",
        headers=citizen_headers,
        json={"action": "confirm"},
    )
    assert confirmed.status_code == 200
    assert confirmed.json()["status"] == "Closed"

    # Audit log chain remains valid
    audit_res = client.get(f"/api/audit-logs?grievance_id={gid}", headers=officer_headers)
    assert audit_res.status_code == 200
    assert audit_res.json()["chain_valid"] is True
    actions = {a["action"] for a in audit_res.json()["logs"]}
    assert "TRIAGE_AND_ROUTE" in actions
    assert "CITIZEN_DISPUTED_REOPENED" in actions
    assert "CITIZEN_CONFIRMED_RESOLUTION" in actions


def test_rbac_blocks_citizen_from_admin_queue_and_hotspot_masks_sensitive(
    client: TestClient,
    citizen_headers: dict[str, str],
    officer_headers: dict[str, str],
) -> None:
    forbidden = client.get("/api/admin/queue", headers=citizen_headers)
    assert forbidden.status_code == 403

    # Submit a sensitive C018 ticket with precise GPS; GIS hotspot must NOT expose it as a civic pin
    sensitive = client.post(
        "/api/grievances",
        headers=citizen_headers,
        json={
            "raw_complaint_text": "Urgent child protection concern in Kandhar.",
            "english_complaint_text": "Urgent child protection concern in Kandhar.",
            "category_id": "C018",
            "broad_location_taluka": "Kandhar",
            "broad_location_locality": "Bahadarpura",
            "geo_lat": 18.889999,
            "geo_lng": 77.199999,
            "confidence_score": 0.96,
            "confirmed_by_citizen": True,
        },
    )
    assert sensitive.status_code == 201
    assert sensitive.json()["location_precision"] == "TALUKA_CENTROID"

    hotspots = client.get("/api/admin/hotspots", headers=officer_headers).json()
    kandhar = next(h for h in hotspots if h["taluka"] == "Kandhar")
    assert kandhar["sensitive_count"] == 1
    assert kandhar["civic_pins"] == []


def test_tts_endpoint_returns_playable_audio(
    client: TestClient,
    citizen_headers: dict[str, str],
) -> None:
    res = client.post(
        "/api/tts",
        headers=citizen_headers,
        json={"text": "Your grievance has been routed to Public Works Department.", "language": "en"},
    )
    assert res.status_code == 200
    assert res.headers["content-type"] in ("audio/wav", "audio/mpeg")
    assert len(res.content) > 44
