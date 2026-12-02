"""Duplicate detection tests: cluster suggestions preserve every individual ticket ID."""

from __future__ import annotations

from fastapi.testclient import TestClient


def test_duplicate_complaints_are_grouped_without_silent_merging(
    client: TestClient,
    citizen_headers: dict[str, str],
    officer_headers: dict[str, str],
) -> None:
    payload_base = {
        "original_language": "en",
        "category_id": "C003",
        "broad_location_taluka": "Nanded",
        "broad_location_locality": "CIDCO",
        "geo_lat": 19.1602,
        "geo_lng": 77.3351,
        "confidence_score": 0.93,
        "confirmed_by_citizen": True,
    }

    r1 = client.post(
        "/api/grievances",
        headers=citizen_headers,
        json={
            **payload_base,
            "raw_complaint_text": "Drinking water pipeline leaking continuously near CIDCO sector 3 road.",
            "english_complaint_text": "Drinking water pipeline leaking continuously near CIDCO sector 3 road.",
        },
    )
    assert r1.status_code == 201
    t1 = r1.json()

    r2 = client.post(
        "/api/grievances",
        headers=citizen_headers,
        json={
            **payload_base,
            "raw_complaint_text": "Major drinking water pipeline leakage near CIDCO sector 3 road.",
            "english_complaint_text": "Major drinking water pipeline leakage near CIDCO sector 3 road.",
        },
    )
    assert r2.status_code == 201
    t2 = r2.json()

    assert t1["grievance_id"] != t2["grievance_id"]
    assert t2["duplicate_group_id"] is not None
    assert t2["status"] == "In Review"
    assert t2["ai_auto_closed"] is False

    # Both individual records remain intact inside the Admin duplicate cluster view
    groups = client.get("/api/admin/duplicates", headers=officer_headers).json()
    assert len(groups) == 1
    ticket_ids = {t["grievance_id"] for t in groups[0]["tickets"]}
    assert ticket_ids == {t1["grievance_id"], t2["grievance_id"]}

    # Officer confirming group preserves both individual records
    gid = groups[0]["group_id"]
    patch_res = client.patch(
        f"/api/admin/duplicates/{gid}",
        headers=officer_headers,
        json={"status": "CONFIRMED"},
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["status"] == "CONFIRMED"

    assert client.get(f"/api/grievances/{t1['grievance_id']}", headers=officer_headers).status_code == 200
    assert client.get(f"/api/grievances/{t2['grievance_id']}", headers=officer_headers).status_code == 200
