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


def test_full_dossier_custom_outreach_and_command_assistant(
    client: TestClient,
    citizen_headers: dict[str, str],
    officer_headers: dict[str, str],
) -> None:
    created = client.post(
        "/api/grievances",
        headers=citizen_headers,
        json={
            "raw_complaint_text": "Pipeline leaking near CIDCO road Nanded for 3 days.",
            "english_complaint_text": "Pipeline leaking near CIDCO road Nanded for 3 days.",
            "category_id": "C003",
            "broad_location_taluka": "Nanded",
            "broad_location_locality": "CIDCO",
            "confidence_score": 0.92,
            "confirmed_by_citizen": True,
        },
    ).json()
    gid = created["grievance_id"]

    # Custom WhatsApp + Twilio SMS + Autonomous Voice Call outreach
    outreach = client.post(
        f"/api/grievances/{gid}/notify",
        headers=officer_headers,
        json={
            "channels": ["whatsapp", "sms", "voice_call"],
            "custom_message": "Water Supply field crew scheduled for inspection at 10 AM.",
        },
    )
    assert outreach.status_code == 200
    assert len(outreach.json()["dispatched"]) == 3
    bodies = " | ".join(d["message_body"] for d in outreach.json()["dispatched"])
    assert "[SMS via Twilio]" in bodies and "[Twilio Voice Call]" in bodies
    assert "Water Supply Department" in bodies

    # Voice script preview + outreach readiness endpoints
    vp = client.get(f"/api/admin/grievances/{gid}/voice-preview", headers=officer_headers)
    assert vp.status_code == 200
    assert gid in vp.json()["call_script"]
    assert vp.json()["protected_mode"] is False
    os_res = client.get("/api/admin/outreach-status", headers=officer_headers)
    assert os_res.status_code == 200
    assert "notification_mode" in os_res.json()

    # Interactive Twilio voice gather (press 2 = reopen/dispute)
    vg = client.post(f"/api/grievances/{gid}/voice-gather", data={"Digits": "2"})
    assert vg.status_code == 200
    assert "reopened" in vg.text.lower()
    reopened = client.get(f"/api/grievances/{gid}", headers=officer_headers).json()
    assert reopened["status"] == "Disputed"

    # Full ticket dossier endpoint
    dossier = client.get(f"/api/admin/grievances/{gid}/full", headers=officer_headers)
    assert dossier.status_code == 200
    data = dossier.json()
    assert data["grievance"]["grievance_id"] == gid
    assert data["department"]["department_id"] == "D002"
    assert data["category"]["category_id"] == "C003"
    assert data["vault_summary"]["masked_phone"].endswith("3210")
    assert len(data["notifications"]) >= 3
    assert len(data["work_orders"]) >= 1
    assert len(data["audit_logs"]) >= 2

    # Sensitive case outreach must strip custom complaint text / details
    sens = client.post(
        "/api/grievances",
        headers=citizen_headers,
        json={
            "raw_complaint_text": "Confidential women harassment report in Bhokar.",
            "english_complaint_text": "Confidential women harassment report in Bhokar.",
            "category_id": "C017",
            "broad_location_taluka": "Bhokar",
            "broad_location_locality": "Bhokar Bus Stand",
            "confidence_score": 0.95,
            "confirmed_by_citizen": True,
        },
    ).json()
    sens_notify = client.post(
        f"/api/grievances/{sens['grievance_id']}/notify",
        headers=officer_headers,
        json={"channels": ["voice_call", "whatsapp"], "custom_message": "Sensitive harassment detail leak attempt"},
    )
    assert sens_notify.status_code == 200
    for item in sens_notify.json()["dispatched"]:
        assert item["status"] == "WITHHELD_SAFETY_LOCK"
        assert "harassment" not in item["message_body"].lower()
        assert "leak attempt" not in item["message_body"].lower()

    # Analytics & Focus Center endpoint
    analytics = client.get("/api/admin/analytics", headers=officer_headers)
    assert analytics.status_code == 200
    a_data = analytics.json()
    assert a_data["summary"]["historical_total"] == 800
    assert len(a_data["departments"]) == 20
    assert len(a_data["talukas"]) == 16
    assert a_data["focus_highlights"]["top_department_name"]
    assert a_data["auto_closed_brief"]["historical_count"] == 93

    # Command Centre conversational multi-turn assistant
    assist = client.post(
        "/api/admin/assistant",
        headers=officer_headers,
        json={
            "question": "What needs attention and how are sensitive cases protected?",
            "history": [{"role": "user", "content": "Give me a briefing."}],
        },
    )
    assert assist.status_code == 200
    assert "answer" in assist.json() and len(assist.json()["answer"]) > 10
