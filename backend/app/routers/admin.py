"""Officer / Admin Command Centre endpoints (queue, duplicates, SLA alerts, GIS hotspots, audit)."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.agents.graph import run_grievance_pipeline
from app.config import Settings, get_settings
from app.db import DatabaseRepository, get_repo
from app.schemas import (
    CommandAssistantRequest,
    DuplicateGroupUpdateRequest,
    GrievanceOut,
    WorkOrderCreateRequest,
)
from app.security import AuthenticatedUser, generate_anon_alias, mask_contact, require_officer
from app.services.audit_service import record_audit_event, verify_audit_chain
from app.services.command_assistant import answer_command_query
from app.services.embedding_service import EmbeddingService
from app.services.gemini_service import GeminiService
from app.services.geo_service import NANDED_TALUKA_CENTROIDS
from app.services.notification_service import (
    build_autonomous_call_script,
    build_safe_notification_body,
)
from app.services.webhook_service import dispatch_department_work_order

router = APIRouter(prefix="/api", tags=["admin"])


def _attach_aliases(repo: DatabaseRepository, rows: list[dict]) -> list[dict]:
    for row in rows:
        if not row.get("anonymized_alias") and row.get("vault_id"):
            vault = repo.get_citizen_vault(str(row["vault_id"]))
            row["anonymized_alias"] = vault.get("anonymized_alias") if vault else "ANON"
    return rows


@router.get("/admin/queue", response_model=list[GrievanceOut])
def get_admin_queue(
    department_id: str | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    priority: str | None = Query(default=None),
    sensitive: bool | None = Query(default=None),
    sla_alert_status: str | None = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    _officer: AuthenticatedUser = Depends(require_officer),
    repo: DatabaseRepository = Depends(get_repo),
) -> list[dict]:
    """Return masked officer queue with AI explanation, confidence, and policy-gate reason."""
    rows = repo.list_grievances(
        department_id=department_id,
        status=status_filter,
        priority=priority,
        sensitive=sensitive,
        sla_alert_status=sla_alert_status,
        limit=limit,
    )
    return _attach_aliases(repo, rows)


@router.get("/admin/analytics")
def get_admin_analytics(
    _officer: AuthenticatedUser = Depends(require_officer),
    repo: DatabaseRepository = Depends(get_repo),
) -> dict:
    """Department, taluka-area, and issue-category volume & attention breakdown."""
    return repo.get_command_analytics()


@router.get("/admin/grievances/{grievance_id}/full")
def get_full_ticket_dossier(
    grievance_id: str,
    _officer: AuthenticatedUser = Depends(require_officer),
    repo: DatabaseRepository = Depends(get_repo),
) -> dict:
    """Return every related record for a grievance: policy rule, department, precedents, cluster, logs."""
    g = repo.get_grievance(grievance_id)
    if not g:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Grievance not found")

    vault = repo.get_citizen_vault(str(g["vault_id"])) if g.get("vault_id") else None
    g["anonymized_alias"] = vault.get("anonymized_alias") if vault else "ANON"

    cat = repo.get_category(g["category_id"])
    dept = repo.get_department(g["department_id"])

    ref_ids = [
        r["grievance_id"] if isinstance(r, dict) else str(r)
        for r in (g.get("retrieved_case_ids") or [])
    ]
    precedents = repo.get_historical_grievances_by_ids(ref_ids)
    sim_by_id = {
        (r["grievance_id"] if isinstance(r, dict) else str(r)): (
            r.get("similarity") if isinstance(r, dict) else None
        )
        for r in (g.get("retrieved_case_ids") or [])
    }
    for p in precedents:
        p["similarity"] = sim_by_id.get(p["grievance_id"])

    duplicate_cluster = None
    if g.get("duplicate_group_id"):
        groups = repo.list_duplicate_groups()
        duplicate_cluster = next(
            (grp for grp in groups if str(grp["group_id"]) == str(g["duplicate_group_id"])),
            None,
        )

    sla_stats = repo.get_historical_sla_stats().get(g["category_id"])

    vault_summary = {
        "anonymized_alias": vault.get("anonymized_alias") if vault else "ANON",
        "has_phone": bool(vault and vault.get("phone")),
        "has_email": bool(vault and vault.get("email")),
        "masked_phone": mask_contact(vault.get("phone")) if vault and vault.get("phone") else None,
        "masked_email": mask_contact(vault.get("email")) if vault and vault.get("email") else None,
        "identity_protected": bool(g.get("identity_hiding") or g.get("sensitive")),
    }

    return {
        "grievance": g,
        "category": cat,
        "department": dept,
        "vault_summary": vault_summary,
        "historical_precedents": precedents,
        "duplicate_cluster": duplicate_cluster,
        "work_orders": repo.list_work_orders(grievance_id=grievance_id),
        "notifications": repo.list_notifications(grievance_id=grievance_id),
        "audit_logs": repo.list_audit_logs(grievance_id=grievance_id, limit=100),
        "category_historical_stats": sla_stats,
    }


@router.get("/admin/outreach-status")
def get_outreach_status(
    _officer: AuthenticatedUser = Depends(require_officer),
    cfg: Settings = Depends(get_settings),
    repo: DatabaseRepository = Depends(get_repo),
) -> dict:
    """Return channel configuration status & recent outreach logs without exposing secrets."""
    live_mode = cfg.notification_mode.lower() == "live"
    return {
        "notification_mode": cfg.notification_mode,
        "whatsapp_configured": bool(
            live_mode and cfg.whatsapp_access_token and cfg.whatsapp_phone_number_id
        ),
        "twilio_configured": bool(
            live_mode
            and cfg.twilio_account_sid
            and cfg.twilio_auth_token
            and cfg.twilio_from_number
        ),
        "elevenlabs_configured": cfg.has_elevenlabs,
        "recent_notifications": repo.list_notifications()[:50],
    }


@router.get("/admin/grievances/{grievance_id}/voice-preview")
def preview_autonomous_voice_call(
    grievance_id: str,
    custom_message: str | None = Query(default=None),
    _officer: AuthenticatedUser = Depends(require_officer),
    repo: DatabaseRepository = Depends(get_repo),
) -> dict:
    """Return the spoken call script and text preview for the Autonomous Calling Agent."""
    g = repo.get_grievance(grievance_id)
    if not g:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Grievance not found")
    dept = repo.get_department(g["department_id"])
    dept_name = dept["department_name"] if dept else g["department_id"]
    vault = repo.get_citizen_vault(str(g["vault_id"])) if g.get("vault_id") else None
    protected = bool(g.get("identity_hiding") or g.get("sensitive"))
    call_script = build_autonomous_call_script(
        grievance=g,
        department_name=dept_name,
        custom_message=custom_message,
    )
    short_msg = build_safe_notification_body(
        grievance_id=grievance_id,
        status=g["status"],
        identity_hiding=protected,
        department_name=dept_name,
    )
    return {
        "grievance_id": grievance_id,
        "protected_mode": protected,
        "department_name": dept_name,
        "call_script": call_script,
        "whatsapp_preview": short_msg,
        "masked_phone": mask_contact(vault.get("phone")) if vault and vault.get("phone") else None,
        "masked_email": mask_contact(vault.get("email")) if vault and vault.get("email") else None,
    }


@router.post("/admin/assistant")
def query_command_assistant(
    body: CommandAssistantRequest,
    _officer: AuthenticatedUser = Depends(require_officer),
    cfg: Settings = Depends(get_settings),
    repo: DatabaseRepository = Depends(get_repo),
) -> dict:
    """Conversational Command Assistant querying live queue, teams, precedents & rules."""
    return answer_command_query(
        repo,
        cfg,
        question=body.question,
        active_grievance_id=body.active_grievance_id,
        history=[t.model_dump() for t in body.history],
    )


@router.get("/admin/duplicates")
def list_duplicate_clusters(
    _officer: AuthenticatedUser = Depends(require_officer),
    repo: DatabaseRepository = Depends(get_repo),
) -> list[dict]:
    """Return all duplicate incident clusters with preserved individual ticket IDs."""
    return repo.list_duplicate_groups()


@router.patch("/admin/duplicates/{group_id}")
def update_duplicate_cluster(
    group_id: str,
    body: DuplicateGroupUpdateRequest,
    officer: AuthenticatedUser = Depends(require_officer),
    repo: DatabaseRepository = Depends(get_repo),
) -> dict:
    """Confirm or dismiss a suggested duplicate group without merging tickets."""
    updated = repo.update_duplicate_group_status(group_id, body.status)
    if not updated:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Duplicate group not found"
        )
    groups = repo.list_duplicate_groups()
    match = next((g for g in groups if str(g["group_id"]) == str(group_id)), updated)
    for t in match.get("tickets", []):
        record_audit_event(
            repo,
            grievance_id=t["grievance_id"],
            actor="HUMAN_OFFICER",
            agent_or_user_name=officer.display_name,
            action=f"DUPLICATE_GROUP_{body.status}",
            policy_rule_applied="NO_SILENT_MERGE",
            decision_summary=(
                f"Officer marked duplicate cluster {group_id} as {body.status}; "
                "individual ticket ID preserved."
            ),
        )
    return updated


@router.get("/admin/sla-alerts")
def get_sla_alerts(
    _officer: AuthenticatedUser = Depends(require_officer),
    repo: DatabaseRepository = Depends(get_repo),
) -> dict:
    """Return proactive SLA breach/escalation alerts and historical dept/category baselines."""
    all_live = _attach_aliases(repo, repo.list_grievances(limit=500))
    alerts = [
        g for g in all_live if g.get("sla_alert_status") in {"AT_RISK", "BREACHED", "ESCALATED"}
    ]
    stats = repo.get_historical_sla_stats()
    return {
        "alerts": alerts,
        "historical_category_stats": stats,
    }


@router.get("/admin/hotspots")
def get_gis_hotspots(
    _officer: AuthenticatedUser = Depends(require_officer),
    repo: DatabaseRepository = Depends(get_repo),
) -> list[dict]:
    """Return 16-taluka Nanded GIS aggregation (sensitive cases strictly taluka-level)."""
    historical = repo.list_historical_grievances(limit=1000)
    live = repo.list_grievances(limit=500)

    buckets: dict[str, dict] = {
        taluka: {
            "taluka": taluka,
            "lat": lat,
            "lng": lng,
            "historical_count": 0,
            "live_count": 0,
            "sensitive_count": 0,
            "escalated_count": 0,
            "civic_pins": [],
        }
        for taluka, (lat, lng) in NANDED_TALUKA_CENTROIDS.items()
    }

    for row in historical:
        t = row["broad_location_taluka"]
        if t in buckets:
            buckets[t]["historical_count"] += 1

    for row in live:
        t = row["broad_location_taluka"]
        if t not in buckets:
            continue
        buckets[t]["live_count"] += 1
        if row.get("sensitive"):
            buckets[t]["sensitive_count"] += 1
        if row.get("sla_alert_status") in {"AT_RISK", "BREACHED", "ESCALATED"}:
            buckets[t]["escalated_count"] += 1
        # Privacy rule: never emit pinpoint coordinates for identity_hiding/sensitive reports
        if (
            not row.get("identity_hiding")
            and not row.get("sensitive")
            and row.get("geo_lat") is not None
            and row.get("geo_lng") is not None
        ):
            buckets[t]["civic_pins"].append(
                {
                    "grievance_id": row["grievance_id"],
                    "category_id": row["category_id"],
                    "locality": row["broad_location_locality"],
                    "status": row["status"],
                    "lat": row["geo_lat"],
                    "lng": row["geo_lng"],
                }
            )

    return list(buckets.values())


@router.post("/work-orders", status_code=status.HTTP_201_CREATED)
def create_manual_work_order(
    body: WorkOrderCreateRequest,
    officer: AuthenticatedUser = Depends(require_officer),
    repo: DatabaseRepository = Depends(get_repo),
) -> dict:
    """Create a mock department work-order manually from the Officer Command Centre."""
    g = repo.get_grievance(body.grievance_id)
    if not g:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Grievance not found")
    dept_id = body.department_id or g["department_id"]
    dept = repo.get_department(dept_id)
    if not dept:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid department_id")

    wo = dispatch_department_work_order(
        repo,
        grievance_id=g["grievance_id"],
        department=dept,
        category_id=g["category_id"],
        priority=g["priority"],
        taluka=g["broad_location_taluka"],
        locality=g["broad_location_locality"],
        policy_gate_reason=g["policy_gate_reason"],
        sla_alert_status=g["sla_alert_status"],
        created_by="HUMAN_OFFICER",
        notes=body.notes,
    )
    record_audit_event(
        repo,
        grievance_id=g["grievance_id"],
        actor="HUMAN_OFFICER",
        agent_or_user_name=officer.display_name,
        action="MANUAL_WORK_ORDER_DISPATCHED",
        policy_rule_applied="OFFICER_ACTION",
        decision_summary=f"Dispatched work-order to {dept['mock_webhook_id']}: {body.notes}",
    )
    return wo


@router.get("/admin/work-orders")
def list_work_orders(
    grievance_id: str | None = Query(default=None),
    _officer: AuthenticatedUser = Depends(require_officer),
    repo: DatabaseRepository = Depends(get_repo),
) -> list[dict]:
    return repo.list_work_orders(grievance_id=grievance_id)


@router.get("/admin/notifications")
def list_notifications(
    grievance_id: str | None = Query(default=None),
    _officer: AuthenticatedUser = Depends(require_officer),
    repo: DatabaseRepository = Depends(get_repo),
) -> list[dict]:
    return repo.list_notifications(grievance_id=grievance_id)


@router.get("/audit-logs")
def get_audit_logs(
    grievance_id: str | None = Query(default=None),
    limit: int = Query(default=200, ge=1, le=500),
    _officer: AuthenticatedUser = Depends(require_officer),
    repo: DatabaseRepository = Depends(get_repo),
) -> dict:
    """Return tamper-evident audit logs and verify SHA-256 chain integrity."""
    logs = repo.list_audit_logs(grievance_id=grievance_id, limit=limit)
    chronological = repo.list_audit_logs(grievance_id=None, limit=500)
    chronological_asc = sorted(chronological, key=lambda r: r["id"])
    return {
        "chain_valid": verify_audit_chain(chronological_asc),
        "count": len(logs),
        "logs": logs,
    }


@router.post("/admin/demo-scenarios", status_code=status.HTTP_201_CREATED)
def run_mandatory_demo_scenarios(
    _officer: AuthenticatedUser = Depends(require_officer),
    cfg: Settings = Depends(get_settings),
    repo: DatabaseRepository = Depends(get_repo),
) -> dict:
    """1-click simulator running all 3 mandatory HackFusion 4.0 scenarios through LangGraph."""
    gemini = GeminiService(cfg)
    embedder = EmbeddingService(cfg)

    scenarios = [
        {
            "label": "Routine Automated Case (C001 Pothole)",
            "category_id": "C001",
            "raw_complaint_text": "Large potholes on main road near Vazirabad Chowk causing traffic delays.",
            "english_complaint_text": "Large potholes on main road near Vazirabad Chowk causing traffic delays.",
            "original_language": "en",
            "taluka": "Nanded",
            "locality": "Vazirabad",
            "geo_lat": 19.1462,
            "geo_lng": 77.3195,
            "anonymous": False,
            "confidence": 0.94,
        },
        {
            "label": "Sensitive Human-Only Case (C017 Women Safety)",
            "category_id": "C017",
            "raw_complaint_text": "Urgent women safety and harassment concern near bus stand in Bhokar Town.",
            "english_complaint_text": "Urgent women safety and harassment concern near bus stand in Bhokar Town.",
            "original_language": "en",
            "taluka": "Bhokar",
            "locality": "Bhokar Town",
            "geo_lat": 19.2189,
            "geo_lng": 77.6760,
            "anonymous": True,
            "confidence": 0.95,
        },
        {
            "label": "Duplicate + SLA Escalation Ticket A (C003 Pipeline Leakage)",
            "category_id": "C003",
            "raw_complaint_text": "Drinking water pipeline leaking heavily near CIDCO sector 3 road.",
            "english_complaint_text": "Drinking water pipeline leaking heavily near CIDCO sector 3 road.",
            "original_language": "en",
            "taluka": "Nanded",
            "locality": "CIDCO",
            "geo_lat": 19.1602,
            "geo_lng": 77.3351,
            "anonymous": False,
            "confidence": 0.92,
        },
        {
            "label": "Duplicate + SLA Escalation Ticket B (C003 Pipeline Leakage)",
            "category_id": "C003",
            "raw_complaint_text": "Major water pipeline leakage near CIDCO sector 3 road wasting water.",
            "english_complaint_text": "Major water pipeline leakage near CIDCO sector 3 road wasting water.",
            "original_language": "en",
            "taluka": "Nanded",
            "locality": "CIDCO",
            "geo_lat": 19.1604,
            "geo_lng": 77.3353,
            "anonymous": False,
            "confidence": 0.91,
        },
    ]

    # Pre-allocate vaults and sequential ticket IDs cleanly before running concurrent pipelines
    prepared = []
    for item in scenarios:
        alias = generate_anon_alias()
        vault_id = repo.create_citizen_vault(
            auth_user_id=None,
            anonymized_alias=alias,
            full_name=None if item["anonymous"] else "Demo Citizen",
            phone=None if item["anonymous"] else "+919876543210",
            email=None,
            precise_address=None,
            precise_lat=item["geo_lat"],
            precise_lng=item["geo_lng"],
        )
        gid = repo.next_grievance_id()
        prepared.append((item, alias, vault_id, gid))

    def _run_one(entry: tuple[dict, str, str, str]) -> dict:
        item, alias, vault_id, gid = entry
        state = run_grievance_pipeline(
            repo=repo,
            settings=cfg,
            gemini=gemini,
            embedder=embedder,
            initial_state={
                "grievance_id": gid,
                "vault_id": vault_id,
                "anonymized_alias": alias,
                "citizen_phone": None if item["anonymous"] else "+919876543210",
                "citizen_email": None,
                "anonymous": item["anonymous"],
                "original_language": item["original_language"],
                "raw_complaint_text": item["raw_complaint_text"],
                "english_complaint_text": item["english_complaint_text"],
                "category_id": item["category_id"],
                "broad_location_taluka": item["taluka"],
                "broad_location_locality": item["locality"],
                "geo_lat": item["geo_lat"],
                "geo_lng": item["geo_lng"],
                "sentiment": "Urgent" if item["anonymous"] else "Concerned",
                "confidence_score": item["confidence"],
            },
        )
        return {"scenario": item["label"], "grievance": state["persisted_grievance"]}

    # Run scenarios 0 (Routine), 1 (Sensitive), and 2 (Duplicate A) concurrently, then 3 (Duplicate B)
    # so Scenario 3 consistently finds and clusters onto Scenario 2 in ~1/3 the wall time.
    with ThreadPoolExecutor(max_workers=3) as pool:
        first_three = list(pool.map(_run_one, prepared[:3]))
    fourth = _run_one(prepared[3])
    results = first_three + [fourth]

    return {"created_count": len(results), "scenarios": results}
