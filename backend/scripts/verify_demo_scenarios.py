"""Execute all 3 mandatory HackFusion 4.0 scenarios end-to-end against live Supabase, Gemini, ElevenLabs & Langfuse."""

from __future__ import annotations

from io import BytesIO
from pathlib import Path
import sys
import uuid

from fastapi.testclient import TestClient
from PIL import Image
from PIL.TiffImagePlugin import IFDRational

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.config import get_settings  # noqa: E402
from app.main import create_app  # noqa: E402
from app.services.geo_service import NANDED_TALUKA_CENTROIDS  # noqa: E402


def _make_jpeg_with_gps(lat: float = 19.2189, lng: float = 77.6760) -> bytes:
    img = Image.new("RGB", (64, 64), color=(210, 65, 65))
    exif = Image.Exif()
    gps_ifd = {
        1: "N",
        2: (IFDRational(int(lat), 1), IFDRational(int((lat % 1) * 60), 1), IFDRational(0, 1)),
        3: "E",
        4: (IFDRational(int(lng), 1), IFDRational(int((lng % 1) * 60), 1), IFDRational(0, 1)),
    }
    exif[0x8825] = gps_ifd
    buf = BytesIO()
    img.save(buf, format="JPEG", exif=exif)
    return buf.getvalue()


def main() -> int:
    s = get_settings()
    if not (s.has_postgres and s.has_gemini and s.has_elevenlabs and s.has_langfuse):
        print("ERROR: All live keys (Supabase, Gemini, ElevenLabs, Langfuse) must be set in .env.")
        return 1

    app = create_app()
    traces: list[tuple[str, str]] = []

    with TestClient(app) as client:
        # Tokens
        citizen_resp = client.post(
            "/api/auth/demo-token",
            json={
                "role": "citizen",
                "user_id": str(uuid.uuid4()),
                "name": "Priya Deshmukh",
                "phone": "+919988776655",
            },
        )
        assert citizen_resp.status_code == 200, citizen_resp.text
        cit_headers = {"Authorization": f"Bearer {citizen_resp.json()['access_token']}"}

        officer_resp = client.post(
            "/api/auth/demo-token",
            json={
                "role": "officer",
                "user_id": "officer-live-demo",
                "name": "Nanded Duty Officer",
            },
        )
        assert officer_resp.status_code == 200, officer_resp.text
        off_headers = {"Authorization": f"Bearer {officer_resp.json()['access_token']}"}

        # Check RBAC blocks citizen on admin queue
        assert client.get("/api/admin/queue", headers=cit_headers).status_code == 403

        # ------------------------------------------------------------------
        # SCENARIO 1: Routine Civic Case (Marathi Intake + RAG + Auto-Resolve + TTS + Dispute)
        # ------------------------------------------------------------------
        print("\n[Scenario 1] Marathi Routine Case + Confirmation Gate + RAG + TTS + Dispute")
        draft1_resp = client.post(
            "/api/grievances/intake-draft",
            headers=cit_headers,
            json={
                "complaint_text": "वझिराबाद चौक, नांदेड येथे मुख्य रस्त्यावर मोठे खड्डे पडले आहेत.",
                "language": "mr",
                "taluka": "Nanded",
                "locality": "Vazirabad",
                "geo_lat": 19.1462,
                "geo_lng": 77.3195,
                "anonymous": False,
            },
        )
        assert draft1_resp.status_code == 200, draft1_resp.text
        draft1 = draft1_resp.json()
        assert draft1["detected_language"] == "mr"
        assert "recommendation" in draft1["advisory_disclaimer"].lower()

        # Verify confirmation gate blocks unconfirmed submission
        unconfirmed = client.post(
            "/api/grievances",
            headers=cit_headers,
            json={
                "raw_complaint_text": draft1["transcript_text"],
                "english_complaint_text": draft1["english_complaint_text"],
                "original_language": "mr",
                "category_id": "C001",
                "broad_location_taluka": "Nanded",
                "broad_location_locality": "Vazirabad",
                "geo_lat": 19.1462,
                "geo_lng": 77.3195,
                "sentiment": draft1["sentiment"],
                "confidence_score": 0.94,
                "anonymous": False,
                "confirmed_by_citizen": False,
            },
        )
        assert unconfirmed.status_code == 400

        s1_resp = client.post(
            "/api/grievances",
            headers=cit_headers,
            json={
                "raw_complaint_text": draft1["transcript_text"],
                "english_complaint_text": draft1["english_complaint_text"],
                "original_language": "mr",
                "category_id": "C001",
                "broad_location_taluka": "Nanded",
                "broad_location_locality": "Vazirabad",
                "geo_lat": 19.1462,
                "geo_lng": 77.3195,
                "sentiment": draft1["sentiment"],
                "confidence_score": 0.94,
                "anonymous": False,
                "confirmed_by_citizen": True,
            },
        )
        assert s1_resp.status_code == 201, s1_resp.text
        s1 = s1_resp.json()
        assert s1["status"] == "Auto-Resolved", s1
        assert s1["ai_auto_closed"] is True
        assert s1["location_precision"] == "EXACT_CIVIC"
        assert len(s1["retrieved_case_ids"]) > 0, "Expected RAG historical matches"
        assert s1["langfuse_trace_url"], "Expected public Langfuse trace URL"
        traces.append(("Scenario 1 (Routine C001)", s1["langfuse_trace_url"]))

        # Live ElevenLabs TTS check
        tts_resp = client.post(
            "/api/tts",
            headers=cit_headers,
            json={"text": s1["ai_summary"], "language": "mr"},
        )
        assert tts_resp.status_code == 200
        assert tts_resp.headers.get("x-tts-provider") == "elevenlabs"
        assert len(tts_resp.content) > 1000

        # Dispute auto-reopens ticket
        disp_resp = client.post(
            f"/api/grievances/{s1['grievance_id']}/dispute",
            headers=cit_headers,
            json={"action": "dispute", "reason": "Pothole repair not visible at site."},
        )
        assert disp_resp.status_code == 200, disp_resp.text
        disputed = disp_resp.json()
        assert disputed["status"] == "Disputed"
        assert disputed["ai_auto_closed"] is False
        print(
            f"  PASSED: {s1['grievance_id']} auto-resolved with {len(s1['retrieved_case_ids'])} RAG cases, "
            f"ElevenLabs MP3={len(tts_resp.content)}B, reopened cleanly on dispute."
        )

        # ------------------------------------------------------------------
        # SCENARIO 2: Sensitive + Identity-Hiding Case (C017 + EXIF Strip + Coarsened GPS + Zero PII)
        # ------------------------------------------------------------------
        print("\n[Scenario 2] Sensitive C017 + EXIF GPS Strip + Taluka Centroid + Zero PII Leak")
        upload_resp = client.post(
            "/api/media/upload",
            headers=cit_headers,
            files={"file": ("evidence.jpg", _make_jpeg_with_gps(19.2189, 77.6760), "image/jpeg")},
            data={"hide_identity": "true"},
        )
        assert upload_resp.status_code == 200, upload_resp.text
        uploaded = upload_resp.json()
        assert uploaded["exif_stripped"] is True
        assert uploaded["image_url"].startswith("supabase://"), uploaded

        draft2_resp = client.post(
            "/api/grievances/intake-draft",
            headers=cit_headers,
            json={
                "complaint_text": "My name is Priya Deshmukh +919988776655. Harassment near Bhokar bus stand.",
                "language": "en",
                "taluka": "Bhokar",
                "locality": "Bhokar Bus Stand",
                "geo_lat": 19.2189,
                "geo_lng": 77.6760,
                "image_url": uploaded["image_url"],
                "anonymous": True,
            },
        )
        assert draft2_resp.status_code == 200, draft2_resp.text
        draft2 = draft2_resp.json()
        assert draft2["requires_human_review_preview"] is True
        assert draft2["identity_hiding_preview"] is True

        s2_resp = client.post(
            "/api/grievances",
            headers=cit_headers,
            json={
                "raw_complaint_text": draft2["transcript_text"],
                "english_complaint_text": draft2["english_complaint_text"],
                "original_language": "en",
                "category_id": "C017",
                "broad_location_taluka": "Bhokar",
                "broad_location_locality": "Bhokar Bus Stand",
                "geo_lat": 19.2189,
                "geo_lng": 77.6760,
                "image_url": uploaded["image_url"],
                "ai_image_assessment": draft2["ai_image_assessment"],
                "sentiment": draft2["sentiment"],
                "confidence_score": 0.96,
                "anonymous": True,
                "citizen_name": "Priya Deshmukh",
                "citizen_phone": "+919988776655",
                "confirmed_by_citizen": True,
            },
        )
        assert s2_resp.status_code == 201, s2_resp.text
        s2 = s2_resp.json()
        assert s2["sensitive"] is True
        assert s2["identity_hiding"] is True
        assert s2["auto_resolution_allowed"] is False
        assert s2["status"] == "In Review"
        assert s2["ai_auto_closed"] is False
        assert s2["resolution_actor"] == "NOT_RESOLVED"
        assert s2["location_precision"] == "TALUKA_CENTROID"
        bhokar_lat, bhokar_lng = NANDED_TALUKA_CENTROIDS["Bhokar"]
        assert abs(s2["geo_lat"] - bhokar_lat) < 1e-4 and abs(s2["geo_lng"] - bhokar_lng) < 1e-4

        for field in ("raw_complaint_text", "english_complaint_text", "ai_summary", "ai_explanation"):
            val = str(s2.get(field) or "")
            assert "Priya Deshmukh" not in val, f"PII leaked in {field}"
            assert "+919988776655" not in val, f"Phone leaked in {field}"

        assert s2["langfuse_trace_url"]
        traces.append(("Scenario 2 (Sensitive C017)", s2["langfuse_trace_url"]))
        print(
            f"  PASSED: {s2['grievance_id']} blocked auto-close (In Review), EXIF stripped, "
            f"stored on Supabase Storage, snapped to TALUKA_CENTROID, zero PII."
        )

        # ------------------------------------------------------------------
        # SCENARIO 3: Duplicate Cluster (No Silent Drops) + Proactive SLA Watchdog
        # ------------------------------------------------------------------
        print("\n[Scenario 3] Duplicate Cluster (No Silent Drops) + Proactive SLA Escalation")
        text_a = f"Drinking water pipeline leaking heavily near CIDCO sector 3 road ({uuid.uuid4().hex[:6]})."
        text_b = "Major drinking water pipeline leakage near CIDCO sector 3 road wasting clean water."

        s3a_resp = client.post(
            "/api/grievances",
            headers=cit_headers,
            json={
                "raw_complaint_text": text_a,
                "english_complaint_text": text_a,
                "original_language": "en",
                "category_id": "C003",
                "broad_location_taluka": "Nanded",
                "broad_location_locality": "CIDCO",
                "geo_lat": 19.1602,
                "geo_lng": 77.3351,
                "sentiment": "Concerned",
                "confidence_score": 0.91,
                "anonymous": False,
                "confirmed_by_citizen": True,
            },
        )
        assert s3a_resp.status_code == 201, s3a_resp.text
        s3a = s3a_resp.json()

        s3b_resp = client.post(
            "/api/grievances",
            headers=cit_headers,
            json={
                "raw_complaint_text": text_b,
                "english_complaint_text": text_b,
                "original_language": "en",
                "category_id": "C003",
                "broad_location_taluka": "Nanded",
                "broad_location_locality": "CIDCO",
                "geo_lat": 19.1604,
                "geo_lng": 77.3353,
                "sentiment": "Urgent",
                "confidence_score": 0.90,
                "anonymous": False,
                "confirmed_by_citizen": True,
            },
        )
        assert s3b_resp.status_code == 201, s3b_resp.text
        s3b = s3b_resp.json()
        assert s3a["grievance_id"] != s3b["grievance_id"]
        assert s3b["duplicate_group_id"], "Expected second similar ticket to join duplicate cluster"

        dups = client.get("/api/admin/duplicates", headers=off_headers).json()
        cluster = next((g for g in dups if str(g["group_id"]) == str(s3b["duplicate_group_id"])), None)
        assert cluster is not None, "Expected duplicate cluster in admin API"
        ticket_ids = {t["grievance_id"] for t in cluster.get("tickets", [])}
        assert s3a["grievance_id"] in ticket_ids and s3b["grievance_id"] in ticket_ids

        sla_resp = client.get("/api/admin/sla-alerts", headers=off_headers)
        assert sla_resp.status_code == 200, sla_resp.text
        sla = sla_resp.json()
        assert "alerts" in sla and "historical_category_stats" in sla

        audit_resp = client.get("/api/audit-logs", headers=off_headers)
        assert audit_resp.status_code == 200, audit_resp.text
        audit_verify = audit_resp.json()
        assert audit_verify["chain_valid"] is True, audit_verify

        if s3a.get("langfuse_trace_url"):
            traces.append(("Scenario 3A (Pipeline C003)", s3a["langfuse_trace_url"]))
        if s3b.get("langfuse_trace_url"):
            traces.append(("Scenario 3B (Duplicate C003)", s3b["langfuse_trace_url"]))

        print(
            f"  PASSED: {s3a['grievance_id']} + {s3b['grievance_id']} clustered in "
            f"{s3b['duplicate_group_id']} with both tickets preserved; SLA alert={s3b['sla_alert_status']} "
            f"(alerts_active={len(sla['alerts'])}); audit hash chain valid ({audit_verify['count']} entries)."
        )

    print("\n=== PUBLIC LANGFUSE TRACE URLS ===")
    for label, url in traces:
        print(f"  {label}: {url}")
    print("\nALL 3 MANDATORY DEMO SCENARIOS VERIFIED LIVE!")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
