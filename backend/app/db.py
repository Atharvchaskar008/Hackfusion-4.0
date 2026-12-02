"""Database repository supporting Supabase PostgreSQL+pgvector and local CSV-backed dev store."""

from __future__ import annotations

import csv
import json
import math
import uuid
from datetime import datetime, timedelta, timezone
from functools import lru_cache
from pathlib import Path
from threading import RLock
from typing import Any

import httpx
from pgvector.psycopg import register_vector
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb
from psycopg_pool import ConnectionPool

from app.config import Settings, get_settings


def _parse_bool(val: Any) -> bool:
    if isinstance(val, bool):
        return val
    return str(val).strip().lower() in {"true", "1", "yes"}


def _strip_embedding(row: dict[str, Any] | None) -> dict[str, Any] | None:
    if row is None:
        return None
    if "embedding" in row:
        return {k: v for k, v in row.items() if k != "embedding"}
    return row


def _cosine_similarity(a: list[float], b: list[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    dot = sum(x * y for x, y in zip(a, b))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(y * y for y in b))
    if na == 0.0 or nb == 0.0:
        return 0.0
    return dot / (na * nb)


class DatabaseRepository:
    """Unified repository over PostgreSQL+pgvector or an in-memory CSV-seeded fallback."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self._lock = RLock()
        self._pool: ConnectionPool | None = None

        # Local fallback state (used in unit tests or when DATABASE_URL is unset)
        self._departments: dict[str, dict[str, Any]] = {}
        self._categories: dict[str, dict[str, Any]] = {}
        self._historical: list[dict[str, Any]] = []
        self._vault: dict[str, dict[str, Any]] = {}
        self._duplicate_groups: dict[str, dict[str, Any]] = {}
        self._grievances: dict[str, dict[str, Any]] = {}
        self._work_orders: list[dict[str, Any]] = []
        self._audit_logs: list[dict[str, Any]] = []
        self._notifications: list[dict[str, Any]] = []
        self._grievance_counter = 0

        if settings.has_postgres:
            self._init_pool()
        else:
            self._load_csv_fallback()

    def _init_pool(self) -> None:
        def _configure(conn: Any) -> None:
            register_vector(conn)

        self._pool = ConnectionPool(
            conninfo=self.settings.database_url,
            min_size=1,
            max_size=8,
            kwargs={"row_factory": dict_row},
            configure=_configure,
        )

    def _load_csv_fallback(self) -> None:
        data_dir = self.settings.data_dir
        dept_path = data_dir / "department_directory.csv"
        cat_path = data_dir / "grievance_category_master.csv"
        hist_path = data_dir / "mock_grievance_history.csv"

        if dept_path.exists():
            with dept_path.open("r", encoding="utf-8-sig", newline="") as f:
                for row in csv.DictReader(f):
                    row["is_real_contact"] = _parse_bool(row.get("is_real_contact", False))
                    self._departments[row["department_id"]] = row

        if cat_path.exists():
            with cat_path.open("r", encoding="utf-8-sig", newline="") as f:
                for row in csv.DictReader(f):
                    row["sla_days"] = int(row["sla_days"])
                    row["sensitive"] = _parse_bool(row["sensitive"])
                    row["identity_hiding"] = _parse_bool(row["identity_hiding"])
                    row["auto_resolution_allowed"] = _parse_bool(row["auto_resolution_allowed"])
                    self._categories[row["category_id"]] = row

        if hist_path.exists():
            with hist_path.open("r", encoding="utf-8-sig", newline="") as f:
                for row in csv.DictReader(f):
                    row["sla_days"] = int(row["sla_days"])
                    row["sensitive"] = _parse_bool(row["sensitive"])
                    row["identity_hiding"] = _parse_bool(row["identity_hiding"])
                    row["ai_auto_closed"] = _parse_bool(row["ai_auto_closed"])
                    row["resolution_date"] = row["resolution_date"] or None
                    row["embedding"] = None
                    self._historical.append(row)

    @property
    def mode(self) -> str:
        return "postgres" if self._pool is not None else "memory_csv"

    def close(self) -> None:
        if self._pool is not None:
            self._pool.close()

    def health_check(self) -> dict[str, Any]:
        if self._pool is not None:
            with self._pool.connection() as conn:
                row = conn.execute("SELECT COUNT(*) AS count FROM categories").fetchone()
                hist_row = conn.execute(
                    "SELECT COUNT(*) AS total, COUNT(embedding) AS embedded FROM historical_grievances"
                ).fetchone()
            return {
                "backend": "postgres",
                "categories_count": row["count"] if row else 0,
                "historical_total": hist_row["total"] if hist_row else 0,
                "historical_embedded": hist_row["embedded"] if hist_row else 0,
            }
        return {
            "backend": "memory_csv",
            "categories_count": len(self._categories),
            "historical_total": len(self._historical),
            "historical_embedded": sum(1 for h in self._historical if h.get("embedding")),
        }

    # ------------------------------------------------------------------
    # Categories & Departments
    # ------------------------------------------------------------------
    def get_categories(self) -> list[dict[str, Any]]:
        if self._pool is not None:
            with self._pool.connection() as conn:
                return conn.execute("SELECT * FROM categories ORDER BY category_id").fetchall()
        return sorted(self._categories.values(), key=lambda x: x["category_id"])

    def get_category(self, category_id: str) -> dict[str, Any] | None:
        if self._pool is not None:
            with self._pool.connection() as conn:
                return conn.execute(
                    "SELECT * FROM categories WHERE category_id = %s", (category_id,)
                ).fetchone()
        return self._categories.get(category_id)

    def get_departments(self) -> list[dict[str, Any]]:
        if self._pool is not None:
            with self._pool.connection() as conn:
                return conn.execute("SELECT * FROM departments ORDER BY department_id").fetchall()
        return sorted(self._departments.values(), key=lambda x: x["department_id"])

    def get_department(self, department_id: str) -> dict[str, Any] | None:
        if self._pool is not None:
            with self._pool.connection() as conn:
                return conn.execute(
                    "SELECT * FROM departments WHERE department_id = %s", (department_id,)
                ).fetchone()
        return self._departments.get(department_id)

    # ------------------------------------------------------------------
    # Historical Grievances (RAG & SLA Baselines)
    # ------------------------------------------------------------------
    def list_historical_grievances(
        self,
        category_id: str | None = None,
        taluka: str | None = None,
        status: str | None = None,
        q: str | None = None,
        limit: int = 50,
    ) -> list[dict[str, Any]]:
        if self._pool is not None:
            clauses: list[str] = []
            params: list[Any] = []
            if category_id:
                clauses.append("category_id = %s")
                params.append(category_id)
            if taluka:
                clauses.append("LOWER(broad_location_taluka) = LOWER(%s)")
                params.append(taluka)
            if status:
                clauses.append("LOWER(status) = LOWER(%s)")
                params.append(status)
            if q:
                clauses.append("complaint_text ILIKE %s")
                params.append(f"%{q}%")
            where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
            params.append(limit)
            sql = (
                "SELECT grievance_id, complaint_text, category_id, category, subcategory, "
                "department_id, broad_location_taluka, broad_location_locality, "
                "submission_date, resolution_date, status, resolution_text, citizen_feedback, "
                "priority, sla_days, sensitive, identity_hiding, resolution_actor, ai_auto_closed "
                f"FROM historical_grievances {where} ORDER BY grievance_id LIMIT %s"
            )
            with self._pool.connection() as conn:
                return conn.execute(sql, params).fetchall()

        results = self._historical
        if category_id:
            results = [r for r in results if r["category_id"] == category_id]
        if taluka:
            results = [r for r in results if r["broad_location_taluka"].lower() == taluka.lower()]
        if status:
            results = [r for r in results if r["status"].lower() == status.lower()]
        if q:
            ql = q.lower()
            results = [r for r in results if ql in r["complaint_text"].lower()]
        return [
            {k: v for k, v in r.items() if k != "embedding"}
            for r in results[:limit]
        ]

    def match_historical_grievances(
        self,
        query_embedding: list[float] | None,
        query_text: str = "",
        top_k: int = 5,
    ) -> list[dict[str, Any]]:
        if self._pool is not None and query_embedding:
            with self._pool.connection() as conn:
                return conn.execute(
                    "SELECT * FROM match_historical_grievances(%s::vector, %s)",
                    (query_embedding, top_k),
                ).fetchall()

        # Fallback: vector similarity if available, otherwise lexical overlap against CSV history
        scored: list[tuple[float, dict[str, Any]]] = []
        tokens = {t for t in query_text.lower().split() if len(t) > 2}
        for row in self._historical:
            if query_embedding and row.get("embedding"):
                sim = _cosine_similarity(query_embedding, row["embedding"])
            elif tokens:
                row_tokens = set(row["complaint_text"].lower().split()) | set(row["subcategory"].lower().split())
                overlap = len(tokens & row_tokens)
                sim = overlap / max(len(tokens), 1)
            else:
                sim = 0.0
            if sim > 0.0:
                copy = {k: v for k, v in row.items() if k != "embedding"}
                copy["similarity"] = round(float(sim), 4)
                scored.append((sim, copy))
        scored.sort(key=lambda item: item[0], reverse=True)
        return [item[1] for item in scored[:top_k]]

    def get_historical_grievances_by_ids(self, grievance_ids: list[str]) -> list[dict[str, Any]]:
        """Fetch full historical precedent rows by grievance_id (excluding vector)."""
        clean_ids = [str(gid).strip() for gid in grievance_ids if gid]
        if not clean_ids:
            return []
        if self._pool is not None:
            sql = (
                "SELECT grievance_id, complaint_text, category_id, category, subcategory, "
                "department_id, broad_location_taluka, broad_location_locality, "
                "submission_date, resolution_date, status, resolution_text, citizen_feedback, "
                "priority, sla_days, sensitive, identity_hiding, resolution_actor, ai_auto_closed "
                "FROM historical_grievances WHERE grievance_id = ANY(%s)"
            )
            with self._pool.connection() as conn:
                rows = conn.execute(sql, (clean_ids,)).fetchall()
            by_id = {r["grievance_id"]: r for r in rows}
            return [by_id[gid] for gid in clean_ids if gid in by_id]

        by_id = {r["grievance_id"]: r for r in self._historical}
        return [
            {k: v for k, v in by_id[gid].items() if k != "embedding"}
            for gid in clean_ids
            if gid in by_id
        ]

    def get_historical_sla_stats(self) -> dict[str, dict[str, Any]]:
        """Return breach rate, satisfaction metrics & avg resolution days by category_id."""
        if self._pool is not None:
            sql = """
                SELECT
                    category_id,
                    COUNT(*) AS total_cases,
                    COUNT(resolution_date) AS resolved_cases,
                    SUM(
                        CASE WHEN resolution_date IS NOT NULL
                             AND (resolution_date - submission_date) > sla_days THEN 1 ELSE 0 END
                    ) AS breached_cases,
                    SUM(
                        CASE WHEN LOWER(COALESCE(citizen_feedback, '')) = 'satisfied' THEN 1 ELSE 0 END
                    ) AS satisfied_cases,
                    SUM(
                        CASE WHEN LOWER(COALESCE(citizen_feedback, '')) = 'not satisfied' THEN 1 ELSE 0 END
                    ) AS not_satisfied_cases,
                    AVG(
                        CASE WHEN resolution_date IS NOT NULL
                             THEN (resolution_date - submission_date)::float ELSE NULL END
                    ) AS avg_resolution_days
                FROM historical_grievances
                GROUP BY category_id
            """
            with self._pool.connection() as conn:
                rows = conn.execute(sql).fetchall()
            out: dict[str, dict[str, Any]] = {}
            for r in rows:
                resolved = r["resolved_cases"] or 0
                breached = r["breached_cases"] or 0
                satisfied = r["satisfied_cases"] or 0
                not_sat = r["not_satisfied_cases"] or 0
                out[r["category_id"]] = {
                    "total_cases": r["total_cases"],
                    "resolved_cases": resolved,
                    "breached_cases": breached,
                    "breach_rate": round(breached / resolved, 3) if resolved else 0.0,
                    "satisfied_cases": satisfied,
                    "not_satisfied_cases": not_sat,
                    "satisfaction_rate": round(satisfied / resolved, 3) if resolved else 0.0,
                    "avg_resolution_days": round(float(r["avg_resolution_days"] or 0.0), 2),
                }
            return out

        grouped: dict[str, list[dict[str, Any]]] = {}
        for row in self._historical:
            grouped.setdefault(row["category_id"], []).append(row)
        out = {}
        for cat_id, rows in grouped.items():
            resolved_durations: list[int] = []
            breached = 0
            satisfied = 0
            not_sat = 0
            for r in rows:
                fb = str(r.get("citizen_feedback") or "").strip().lower()
                if fb == "satisfied":
                    satisfied += 1
                elif fb == "not satisfied":
                    not_sat += 1
                if r.get("resolution_date"):
                    d1 = datetime.strptime(str(r["submission_date"]), "%Y-%m-%d").date()
                    d2 = datetime.strptime(str(r["resolution_date"]), "%Y-%m-%d").date()
                    days = (d2 - d1).days
                    resolved_durations.append(days)
                    if days > int(r["sla_days"]):
                        breached += 1
            resolved_count = len(resolved_durations)
            out[cat_id] = {
                "total_cases": len(rows),
                "resolved_cases": resolved_count,
                "breached_cases": breached,
                "breach_rate": round(breached / resolved_count, 3) if resolved_count else 0.0,
                "satisfied_cases": satisfied,
                "not_satisfied_cases": not_sat,
                "satisfaction_rate": round(satisfied / resolved_count, 3) if resolved_count else 0.0,
                "avg_resolution_days": round(sum(resolved_durations) / resolved_count, 2)
                if resolved_count
                else 0.0,
            }
        return out

    def get_command_analytics(self) -> dict[str, Any]:
        """Aggregate live + 800-record dataset workload across departments, talukas, and categories."""
        from collections import Counter

        def _parse_day(val: Any) -> Any:
            if not val:
                return None
            if isinstance(val, datetime):
                return val.date()
            if hasattr(val, "year") and hasattr(val, "month"):
                return val
            try:
                return datetime.strptime(str(val)[:10], "%Y-%m-%d").date()
            except ValueError:
                return None

        if self._pool is not None:
            with self._pool.connection() as conn:
                hist_rows = conn.execute(
                    """
                    SELECT grievance_id, category_id, category, subcategory, department_id,
                           broad_location_taluka, broad_location_locality, submission_date,
                           resolution_date, status, resolution_text, citizen_feedback, sla_days,
                           sensitive, identity_hiding, resolution_actor, ai_auto_closed
                    FROM historical_grievances
                    """
                ).fetchall()
        else:
            hist_rows = list(self._historical)

        live_rows = self.list_grievances(limit=500)
        depts = self.get_departments()
        cats = self.get_categories()
        cat_map = {c["category_id"]: c for c in cats}
        dept_map = {d["department_id"]: d for d in depts}

        urgent_statuses = {"In Review", "Disputed", "Escalated", "Submitted"}
        closed_live_statuses = {"Closed", "Resolved", "Auto-Resolved"}
        open_hist_statuses = {"Submitted", "In Progress"}

        # Department accumulators
        dept_buckets: dict[str, dict[str, Any]] = {
            d["department_id"]: {
                "department_id": d["department_id"],
                "department_name": d["department_name"],
                "service_scope": d["service_scope"],
                "live_total": 0,
                "live_open": 0,
                "live_urgent": 0,
                "live_sla_risk": 0,
                "historical_total": 0,
                "historical_open": 0,
                "historical_resolved": 0,
                "historical_breached": 0,
                "historical_satisfied": 0,
                "historical_not_satisfied": 0,
                "_res_days": [],
            }
            for d in depts
        }

        # Taluka accumulators
        taluka_buckets: dict[str, dict[str, Any]] = {}
        taluka_localities: dict[str, Counter[str]] = {}
        taluka_issues: dict[str, Counter[str]] = {}

        def _ensure_taluka(name: str) -> dict[str, Any]:
            if name not in taluka_buckets:
                taluka_buckets[name] = {
                    "taluka": name,
                    "live_total": 0,
                    "live_open": 0,
                    "live_sensitive": 0,
                    "live_sla_risk": 0,
                    "historical_total": 0,
                    "historical_open": 0,
                    "historical_breached": 0,
                }
                taluka_localities[name] = Counter()
                taluka_issues[name] = Counter()
            return taluka_buckets[name]

        # Category accumulators
        cat_buckets: dict[str, dict[str, Any]] = {
            c["category_id"]: {
                "category_id": c["category_id"],
                "category": c["category"],
                "subcategory": c["subcategory"],
                "department_id": c["department_id"] if "department_id" in c else c["responsible_department_id"],
                "department_name": c["responsible_department"],
                "sla_days": c["sla_days"],
                "sensitive": bool(c["sensitive"]),
                "live_total": 0,
                "live_open": 0,
                "historical_total": 0,
                "historical_open": 0,
                "historical_resolved": 0,
                "historical_breached": 0,
                "historical_satisfied": 0,
                "historical_not_satisfied": 0,
                "_res_days": [],
            }
            for c in cats
        }

        hist_open_total = 0
        hist_resolved_total = 0
        hist_breached_total = 0
        hist_sat_total = 0
        hist_unsat_total = 0

        for h in hist_rows:
            did = h.get("department_id") or ""
            cid = h.get("category_id") or ""
            taluka = (h.get("broad_location_taluka") or "Nanded").strip()
            locality = (h.get("broad_location_locality") or "").strip()
            fb = str(h.get("citizen_feedback") or "").strip().lower()
            is_open = h.get("status") in open_hist_statuses
            is_sensitive = bool(h.get("sensitive") or h.get("identity_hiding"))

            d1 = _parse_day(h.get("submission_date"))
            d2 = _parse_day(h.get("resolution_date"))
            days = (d2 - d1).days if d1 and d2 else None
            breached = days is not None and days > int(h.get("sla_days") or 7)

            if is_open:
                hist_open_total += 1
            if days is not None:
                hist_resolved_total += 1
            if breached:
                hist_breached_total += 1
            if fb == "satisfied":
                hist_sat_total += 1
            elif fb == "not satisfied":
                hist_unsat_total += 1

            if did in dept_buckets:
                db = dept_buckets[did]
                db["historical_total"] += 1
                if is_open:
                    db["historical_open"] += 1
                if days is not None:
                    db["historical_resolved"] += 1
                    db["_res_days"].append(days)
                if breached:
                    db["historical_breached"] += 1
                if fb == "satisfied":
                    db["historical_satisfied"] += 1
                elif fb == "not satisfied":
                    db["historical_not_satisfied"] += 1

            tb = _ensure_taluka(taluka)
            tb["historical_total"] += 1
            if is_open:
                tb["historical_open"] += 1
            if breached:
                tb["historical_breached"] += 1
            if locality and not is_sensitive:
                taluka_localities[taluka][locality] += 1
            sub_label = h.get("subcategory") or cat_map.get(cid, {}).get("subcategory") or cid
            if sub_label:
                taluka_issues[taluka][sub_label] += 1

            if cid in cat_buckets:
                cb = cat_buckets[cid]
                cb["historical_total"] += 1
                if is_open:
                    cb["historical_open"] += 1
                if days is not None:
                    cb["historical_resolved"] += 1
                    cb["_res_days"].append(days)
                if breached:
                    cb["historical_breached"] += 1
                if fb == "satisfied":
                    cb["historical_satisfied"] += 1
                elif fb == "not satisfied":
                    cb["historical_not_satisfied"] += 1

        live_open_total = 0
        live_urgent_total = 0
        live_sensitive_total = 0
        live_disputed_total = 0
        live_risk_total = 0

        for g in live_rows:
            did = g.get("department_id") or ""
            cid = g.get("category_id") or ""
            taluka = (g.get("broad_location_taluka") or "Nanded").strip()
            locality = (g.get("broad_location_locality") or "").strip()
            is_open = g.get("status") not in closed_live_statuses
            is_risk = g.get("sla_alert_status") in {"AT_RISK", "BREACHED", "ESCALATED"}
            is_urgent = g.get("status") in urgent_statuses or is_risk
            is_sensitive = bool(g.get("sensitive") or g.get("identity_hiding"))

            if is_open:
                live_open_total += 1
            if is_urgent:
                live_urgent_total += 1
            if is_sensitive:
                live_sensitive_total += 1
            if g.get("status") == "Disputed":
                live_disputed_total += 1
            if is_risk:
                live_risk_total += 1

            if did in dept_buckets:
                db = dept_buckets[did]
                db["live_total"] += 1
                if is_open:
                    db["live_open"] += 1
                if is_urgent:
                    db["live_urgent"] += 1
                if is_risk:
                    db["live_sla_risk"] += 1

            tb = _ensure_taluka(taluka)
            tb["live_total"] += 1
            if is_open:
                tb["live_open"] += 1
            if is_sensitive:
                tb["live_sensitive"] += 1
            if is_risk:
                tb["live_sla_risk"] += 1
            if locality and not is_sensitive:
                taluka_localities[taluka][locality] += 1
            sub_label = cat_map.get(cid, {}).get("subcategory") or cid
            if sub_label:
                taluka_issues[taluka][sub_label] += 1

            if cid in cat_buckets:
                cb = cat_buckets[cid]
                cb["live_total"] += 1
                if is_open:
                    cb["live_open"] += 1

        dept_list: list[dict[str, Any]] = []
        for db in dept_buckets.values():
            res_days = db.pop("_res_days")
            resolved = db["historical_resolved"]
            breach_rate = round(db["historical_breached"] / resolved, 3) if resolved else 0.0
            sat_rate = round(db["historical_satisfied"] / resolved, 3) if resolved else 0.0
            avg_days = round(sum(res_days) / len(res_days), 1) if res_days else 0.0
            combined = db["live_total"] + db["historical_total"]
            score = round(
                db["live_urgent"] * 24
                + db["live_sla_risk"] * 15
                + db["live_open"] * 8
                + breach_rate * 40
                + db["historical_open"] * 0.5
                + db["historical_not_satisfied"] * 1.4,
                1,
            )
            level = (
                "High Focus"
                if (db["live_urgent"] > 0 or score >= 45.0)
                else ("Watch" if (score >= 25.0 or db["live_open"] > 0) else "Steady")
            )
            reasons: list[str] = []
            if db["live_urgent"] > 0:
                reasons.append(f"{db['live_urgent']} active needing decision")
            elif db["live_open"] > 0:
                reasons.append(f"{db['live_open']} active open")
            if db["historical_breached"] > 0:
                reasons.append(f"{db['historical_breached']} delayed in past records")
            if db["historical_open"] > 0:
                reasons.append(f"{db['historical_open']} unresolved in dataset")
            if db["historical_not_satisfied"] > 0:
                reasons.append(f"{db['historical_not_satisfied']} dissatisfied ratings")
            db.update(
                {
                    "combined_queries": combined,
                    "breach_rate": breach_rate,
                    "satisfaction_rate": sat_rate,
                    "avg_resolution_days": avg_days,
                    "attention_score": score,
                    "attention_level": level,
                    "focus_reason": " · ".join(reasons[:3]) if reasons else "Operating within target limits",
                }
            )
            dept_list.append(db)
        dept_list.sort(key=lambda x: (x["attention_score"], x["combined_queries"]), reverse=True)

        taluka_list: list[dict[str, Any]] = []
        for tname, tb in taluka_buckets.items():
            combined = tb["live_total"] + tb["historical_total"]
            locs = [
                {"locality": loc, "count": cnt}
                for loc, cnt in taluka_localities[tname].most_common(3)
            ]
            top_issue_pair = taluka_issues[tname].most_common(1)
            top_issue = top_issue_pair[0][0] if top_issue_pair else "General Civic"
            score = round(
                tb["live_open"] * 12
                + tb["live_sla_risk"] * 15
                + tb["live_sensitive"] * 10
                + tb["historical_open"] * 0.8
                + tb["historical_breached"] * 0.6
                + combined * 0.25,
                1,
            )
            level = (
                "High Focus"
                if (tb["live_sla_risk"] > 0 or tb["live_sensitive"] > 0 or score >= 45.0)
                else ("Watch" if (score >= 35.0 or tb["live_open"] > 0) else "Steady")
            )
            reasons = []
            if tb["live_total"] > 0:
                reasons.append(f"{tb['live_total']} active")
            if tb["historical_open"] > 0:
                reasons.append(f"{tb['historical_open']} open backlog")
            if tb["historical_breached"] > 0:
                reasons.append(f"{tb['historical_breached']} delayed past cases")
            tb.update(
                {
                    "combined_queries": combined,
                    "top_issue": top_issue,
                    "top_localities": locs,
                    "attention_score": score,
                    "attention_level": level,
                    "focus_reason": " · ".join(reasons[:3]) if reasons else "Balanced load",
                }
            )
            taluka_list.append(tb)
        taluka_list.sort(key=lambda x: (x["attention_score"], x["combined_queries"]), reverse=True)

        cat_list: list[dict[str, Any]] = []
        for cb in cat_buckets.values():
            res_days = cb.pop("_res_days")
            resolved = cb["historical_resolved"]
            cb["combined_queries"] = cb["live_total"] + cb["historical_total"]
            cb["breach_rate"] = round(cb["historical_breached"] / resolved, 3) if resolved else 0.0
            cb["satisfaction_rate"] = round(cb["historical_satisfied"] / resolved, 3) if resolved else 0.0
            cb["avg_resolution_days"] = round(sum(res_days) / len(res_days), 1) if res_days else 0.0
            cat_list.append(cb)
        cat_list.sort(key=lambda x: (x["combined_queries"], x["historical_breached"]), reverse=True)

        top_dept = dept_list[0] if dept_list else None
        top_taluka = taluka_list[0] if taluka_list else None
        top_cat = cat_list[0] if cat_list else None

        hist_auto_rows = [h for h in hist_rows if h.get("ai_auto_closed")]
        hist_auto_cat_counts = Counter(
            (h.get("category_id") or "", h.get("subcategory") or cat_map.get(h.get("category_id") or "", {}).get("subcategory", ""))
            for h in hist_auto_rows
        )
        live_auto_rows = [
            g for g in live_rows if g.get("ai_auto_closed") or g.get("status") == "Auto-Resolved"
        ]
        live_auto_list = []
        for g in live_auto_rows:
            c = cat_map.get(g.get("category_id") or "", {})
            d = dept_map.get(g.get("department_id") or "", {})
            conf = float(g.get("confidence_score") or 0.0)
            live_auto_list.append(
                {
                    "grievance_id": g["grievance_id"],
                    "category_id": g["category_id"],
                    "subcategory": c.get("subcategory") or g["category_id"],
                    "department_name": d.get("department_name") or g["department_id"],
                    "taluka": g["broad_location_taluka"],
                    "locality": g["broad_location_locality"],
                    "status": g["status"],
                    "confidence_score": round(conf, 2),
                    "sla_days": g["sla_days"],
                    "policy_gate_reason": g["policy_gate_reason"],
                    "ai_summary": g["ai_summary"],
                    "resolution_text": g.get("resolution_text") or "",
                    "reasons": [
                        f"Category {g['category_id']} allows routine automated workflow",
                        "Non-sensitive & non-identity-hiding report",
                        f"AI classification confidence {int(conf * 100)}% (>= 85% threshold)",
                        "Single standalone report with work-order auto-dispatched",
                    ],
                }
            )

        auto_closed_brief = {
            "live_count": len(live_auto_list),
            "live_cases": live_auto_list,
            "historical_count": len(hist_auto_rows),
            "historical_top_categories": [
                {"category_id": cid, "subcategory": sub, "count": cnt}
                for (cid, sub), cnt in hist_auto_cat_counts.most_common(6)
            ],
            "historical_samples": [
                {
                    "grievance_id": h["grievance_id"],
                    "category_id": h.get("category_id"),
                    "subcategory": h.get("subcategory") or "",
                    "taluka": h.get("broad_location_taluka") or "",
                    "resolution_text": h.get("resolution_text") or "",
                    "citizen_feedback": h.get("citizen_feedback") or "No feedback received",
                }
                for h in hist_auto_rows[:6]
            ],
            "guardrails_summary": (
                "An automated agent may only auto-resolve routine civic requests where sensitive=False, "
                "identity_hiding=False, category policy permits automation, confidence is at least 85%, "
                "and no duplicate hold triggers. Citizens can dispute & reopen anytime."
            ),
        }

        return {
            "summary": {
                "live_total": len(live_rows),
                "live_open": live_open_total,
                "live_needs_review": live_urgent_total,
                "live_sensitive": live_sensitive_total,
                "live_disputed": live_disputed_total,
                "live_at_risk": live_risk_total,
                "historical_total": len(hist_rows),
                "historical_open": hist_open_total,
                "historical_resolved": hist_resolved_total,
                "historical_breached": hist_breached_total,
                "historical_satisfied": hist_sat_total,
                "historical_not_satisfied": hist_unsat_total,
                "departments_count": len(depts),
                "categories_count": len(cats),
                "talukas_count": len(taluka_list),
            },
            "focus_highlights": {
                "top_department_id": top_dept["department_id"] if top_dept else None,
                "top_department_name": top_dept["department_name"] if top_dept else "No department",
                "top_department_reason": top_dept["focus_reason"] if top_dept else "",
                "top_taluka_name": top_taluka["taluka"] if top_taluka else "Nanded",
                "top_taluka_reason": (
                    f"{top_taluka['combined_queries']} combined complaints · Top issue: {top_taluka['top_issue']}"
                    if top_taluka
                    else ""
                ),
                "top_category_name": top_cat["subcategory"] if top_cat else "Civic Infrastructure",
                "top_category_reason": (
                    f"{top_cat['combined_queries']} cases ({int(top_cat['breach_rate'] * 100)}% past delayed)"
                    if top_cat
                    else ""
                ),
            },
            "departments": dept_list,
            "talukas": taluka_list,
            "categories": cat_list,
            "auto_closed_brief": auto_closed_brief,
        }

    # ------------------------------------------------------------------
    # Citizen Vault (Isolated PII)
    # ------------------------------------------------------------------
    def create_citizen_vault(
        self,
        *,
        auth_user_id: str | None,
        anonymized_alias: str,
        full_name: str | None,
        phone: str | None,
        email: str | None,
        precise_address: str | None,
        precise_lat: float | None,
        precise_lng: float | None,
    ) -> str:
        vault_id = str(uuid.uuid4())
        if self._pool is not None:
            with self._pool.connection() as conn:
                conn.execute(
                    """
                    INSERT INTO citizen_vault (
                        vault_id, auth_user_id, anonymized_alias, full_name, phone, email,
                        precise_address, precise_lat, precise_lng
                    ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
                    """,
                    (
                        vault_id,
                        auth_user_id,
                        anonymized_alias,
                        full_name,
                        phone,
                        email,
                        precise_address,
                        precise_lat,
                        precise_lng,
                    ),
                )
            return vault_id

        with self._lock:
            self._vault[vault_id] = {
                "vault_id": vault_id,
                "auth_user_id": auth_user_id,
                "anonymized_alias": anonymized_alias,
                "full_name": full_name,
                "phone": phone,
                "email": email,
                "precise_address": precise_address,
                "precise_lat": precise_lat,
                "precise_lng": precise_lng,
                "created_at": datetime.now(timezone.utc),
            }
        return vault_id

    def get_citizen_vault(self, vault_id: str | None) -> dict[str, Any] | None:
        if not vault_id:
            return None
        if self._pool is not None:
            with self._pool.connection() as conn:
                return conn.execute(
                    "SELECT * FROM citizen_vault WHERE vault_id = %s", (vault_id,)
                ).fetchone()
        return self._vault.get(vault_id)

    def list_grievances_by_auth_user(self, auth_user_id: str) -> list[dict[str, Any]]:
        """Return tickets owned by a specific authenticated citizen auth_user_id."""
        if self._pool is not None:
            with self._pool.connection() as conn:
                rows = conn.execute(
                    """
                    SELECT g.*, cv.anonymized_alias
                    FROM grievances g
                    JOIN citizen_vault cv ON cv.vault_id = g.vault_id
                    WHERE cv.auth_user_id = %s::uuid
                    ORDER BY g.created_at DESC
                    """,
                    (auth_user_id,),
                ).fetchall()
                return [_strip_embedding(r) for r in rows if r is not None]

        matching_vaults = {
            vid: v["anonymized_alias"]
            for vid, v in self._vault.items()
            if str(v.get("auth_user_id")) == str(auth_user_id)
        }
        rows = []
        for g in sorted(self._grievances.values(), key=lambda r: r["created_at"], reverse=True):
            if g.get("vault_id") in matching_vaults:
                copy = {k: v for k, v in g.items() if k != "embedding"}
                copy["anonymized_alias"] = matching_vaults[g["vault_id"]]
                rows.append(copy)
        return rows

    # ------------------------------------------------------------------
    # Live Grievances & Duplicate Groups
    # ------------------------------------------------------------------
    def next_grievance_id(self) -> str:
        if self._pool is not None:
            with self._pool.connection() as conn:
                row = conn.execute("SELECT COUNT(*) AS cnt FROM grievances").fetchone()
                seq = (row["cnt"] if row else 0) + 1
            return f"GRV-2026-{seq:04d}-{uuid.uuid4().hex[:4].upper()}"
        with self._lock:
            self._grievance_counter += 1
            return f"GRV-2026-{self._grievance_counter:04d}"

    def match_live_grievances(
        self,
        query_embedding: list[float] | None,
        taluka: str,
        window_days: int = 14,
        query_text: str = "",
        top_k: int = 5,
    ) -> list[dict[str, Any]]:
        if self._pool is not None and query_embedding:
            with self._pool.connection() as conn:
                return conn.execute(
                    "SELECT * FROM match_live_grievances(%s::vector, %s, %s, %s)",
                    (query_embedding, taluka, window_days, top_k),
                ).fetchall()

        cutoff = datetime.now(timezone.utc) - timedelta(days=window_days)
        tokens = {t for t in query_text.lower().split() if len(t) > 2}
        matches: list[tuple[float, dict[str, Any]]] = []
        for g in self._grievances.values():
            if g["broad_location_taluka"].lower() != taluka.lower():
                continue
            if g["created_at"] < cutoff:
                continue
            if query_embedding and g.get("embedding"):
                sim = _cosine_similarity(query_embedding, g["embedding"])
            elif tokens:
                g_tokens = set(g["english_complaint_text"].lower().split())
                sim = len(tokens & g_tokens) / max(len(tokens | g_tokens), 1)
            else:
                sim = 0.0
            if sim > 0.0:
                matches.append(
                    (
                        sim,
                        {
                            "grievance_id": g["grievance_id"],
                            "english_complaint_text": g["english_complaint_text"],
                            "category_id": g["category_id"],
                            "broad_location_taluka": g["broad_location_taluka"],
                            "broad_location_locality": g["broad_location_locality"],
                            "duplicate_group_id": g["duplicate_group_id"],
                            "status": g["status"],
                            "created_at": g["created_at"],
                            "similarity": round(float(sim), 4),
                        },
                    )
                )
        matches.sort(key=lambda item: item[0], reverse=True)
        return [m[1] for m in matches[:top_k]]

    def create_duplicate_group(
        self,
        *,
        title: str,
        category_id: str,
        taluka: str,
        locality: str | None,
    ) -> str:
        group_id = str(uuid.uuid4())
        if self._pool is not None:
            with self._pool.connection() as conn:
                conn.execute(
                    """
                    INSERT INTO duplicate_groups (
                        group_id, title, category_id, broad_location_taluka, broad_location_locality, status
                    ) VALUES (%s, %s, %s, %s, %s, 'SUGGESTED')
                    """,
                    (group_id, title, category_id, taluka, locality),
                )
            return group_id

        with self._lock:
            self._duplicate_groups[group_id] = {
                "group_id": group_id,
                "title": title,
                "category_id": category_id,
                "broad_location_taluka": taluka,
                "broad_location_locality": locality,
                "status": "SUGGESTED",
                "created_at": datetime.now(timezone.utc),
            }
        return group_id

    def list_duplicate_groups(self) -> list[dict[str, Any]]:
        if self._pool is not None:
            with self._pool.connection() as conn:
                groups = conn.execute(
                    "SELECT * FROM duplicate_groups ORDER BY created_at DESC"
                ).fetchall()
                for grp in groups:
                    grp["tickets"] = conn.execute(
                        """
                        SELECT grievance_id, status, broad_location_locality, ai_summary, created_at
                        FROM grievances WHERE duplicate_group_id = %s ORDER BY created_at ASC
                        """,
                        (grp["group_id"],),
                    ).fetchall()
            return groups

        out = []
        for grp in sorted(self._duplicate_groups.values(), key=lambda x: x["created_at"], reverse=True):
            copy = dict(grp)
            copy["tickets"] = [
                {
                    "grievance_id": g["grievance_id"],
                    "status": g["status"],
                    "broad_location_locality": g["broad_location_locality"],
                    "ai_summary": g["ai_summary"],
                    "created_at": g["created_at"],
                }
                for g in self._grievances.values()
                if g.get("duplicate_group_id") == grp["group_id"]
            ]
            out.append(copy)
        return out

    def update_duplicate_group_status(self, group_id: str, status: str) -> dict[str, Any] | None:
        if self._pool is not None:
            with self._pool.connection() as conn:
                return conn.execute(
                    "UPDATE duplicate_groups SET status = %s WHERE group_id = %s RETURNING *",
                    (status, group_id),
                ).fetchone()
        with self._lock:
            grp = self._duplicate_groups.get(group_id)
            if grp:
                grp["status"] = status
            return grp

    def create_grievance(self, record: dict[str, Any]) -> dict[str, Any]:
        if self._pool is not None:
            with self._pool.connection() as conn:
                row = conn.execute(
                    """
                    INSERT INTO grievances (
                        grievance_id, vault_id, duplicate_group_id,
                        original_language, raw_complaint_text, english_complaint_text,
                        image_url, ai_image_assessment,
                        category_id, department_id, assigned_officer,
                        broad_location_taluka, broad_location_locality,
                        geo_lat, geo_lng, location_precision,
                        priority, status, sensitive, identity_hiding, auto_resolution_allowed,
                        ai_summary, ai_explanation, sentiment, confidence_score,
                        policy_gate_reason, retrieved_case_ids,
                        sla_days, due_at, sla_risk_score, sla_alert_status,
                        langfuse_trace_id, langfuse_trace_url,
                        resolution_actor, resolution_text, ai_auto_closed,
                        embedding
                    ) VALUES (
                        %(grievance_id)s, %(vault_id)s, %(duplicate_group_id)s,
                        %(original_language)s, %(raw_complaint_text)s, %(english_complaint_text)s,
                        %(image_url)s, %(ai_image_assessment)s,
                        %(category_id)s, %(department_id)s, %(assigned_officer)s,
                        %(broad_location_taluka)s, %(broad_location_locality)s,
                        %(geo_lat)s, %(geo_lng)s, %(location_precision)s,
                        %(priority)s, %(status)s, %(sensitive)s, %(identity_hiding)s, %(auto_resolution_allowed)s,
                        %(ai_summary)s, %(ai_explanation)s, %(sentiment)s, %(confidence_score)s,
                        %(policy_gate_reason)s, %(retrieved_case_ids_json)s,
                        %(sla_days)s, %(due_at)s, %(sla_risk_score)s, %(sla_alert_status)s,
                        %(langfuse_trace_id)s, %(langfuse_trace_url)s,
                        %(resolution_actor)s, %(resolution_text)s, %(ai_auto_closed)s,
                        %(embedding)s
                    )
                    RETURNING *
                    """,
                    {
                        **record,
                        "retrieved_case_ids_json": Jsonb(record.get("retrieved_case_ids", [])),
                    },
                ).fetchone()
            return _strip_embedding(row)  # type: ignore[return-value]

        with self._lock:
            now = datetime.now(timezone.utc)
            stored = {
                **record,
                "after_image_url": None,
                "ai_verification_assessment": None,
                "dispute_reason": None,
                "dispute_count": 0,
                "created_at": now,
                "updated_at": now,
                "resolved_at": now if record.get("ai_auto_closed") else None,
            }
            self._grievances[record["grievance_id"]] = stored
            return {k: v for k, v in stored.items() if k != "embedding"}

    def get_grievance(self, grievance_id: str) -> dict[str, Any] | None:
        if self._pool is not None:
            with self._pool.connection() as conn:
                row = conn.execute(
                    "SELECT * FROM grievances WHERE grievance_id = %s", (grievance_id,)
                ).fetchone()
                return _strip_embedding(row)
        g = self._grievances.get(grievance_id)
        if not g:
            return None
        return {k: v for k, v in g.items() if k != "embedding"}

    def list_grievances(
        self,
        *,
        department_id: str | None = None,
        status: str | None = None,
        priority: str | None = None,
        sensitive: bool | None = None,
        sla_alert_status: str | None = None,
        vault_id: str | None = None,
        limit: int = 100,
    ) -> list[dict[str, Any]]:
        if self._pool is not None:
            clauses: list[str] = []
            params: list[Any] = []
            if department_id:
                clauses.append("department_id = %s")
                params.append(department_id)
            if status:
                clauses.append("status = %s")
                params.append(status)
            if priority:
                clauses.append("priority = %s")
                params.append(priority)
            if sensitive is not None:
                clauses.append("sensitive = %s")
                params.append(sensitive)
            if sla_alert_status:
                clauses.append("sla_alert_status = %s")
                params.append(sla_alert_status)
            if vault_id:
                clauses.append("vault_id = %s")
                params.append(vault_id)
            where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
            params.append(limit)
            sql = f"SELECT * FROM grievances {where} ORDER BY created_at DESC LIMIT %s"
            with self._pool.connection() as conn:
                rows = conn.execute(sql, params).fetchall()
                return [_strip_embedding(r) for r in rows if r is not None]

        rows = list(self._grievances.values())
        if department_id:
            rows = [r for r in rows if r["department_id"] == department_id]
        if status:
            rows = [r for r in rows if r["status"] == status]
        if priority:
            rows = [r for r in rows if r["priority"] == priority]
        if sensitive is not None:
            rows = [r for r in rows if r["sensitive"] is sensitive]
        if sla_alert_status:
            rows = [r for r in rows if r["sla_alert_status"] == sla_alert_status]
        if vault_id:
            rows = [r for r in rows if r.get("vault_id") == vault_id]
        rows.sort(key=lambda r: r["created_at"], reverse=True)
        return [{k: v for k, v in r.items() if k != "embedding"} for r in rows[:limit]]

    def update_grievance(self, grievance_id: str, updates: dict[str, Any]) -> dict[str, Any] | None:
        if not updates:
            return self.get_grievance(grievance_id)
        if self._pool is not None:
            set_parts = [f"{k} = %s" for k in updates]
            set_parts.append("updated_at = NOW()")
            params = list(updates.values()) + [grievance_id]
            sql = f"UPDATE grievances SET {', '.join(set_parts)} WHERE grievance_id = %s RETURNING *"
            with self._pool.connection() as conn:
                row = conn.execute(sql, params).fetchone()
                return _strip_embedding(row)

        with self._lock:
            g = self._grievances.get(grievance_id)
            if not g:
                return None
            g.update(updates)
            g["updated_at"] = datetime.now(timezone.utc)
            return {k: v for k, v in g.items() if k != "embedding"}

    # ------------------------------------------------------------------
    # Work-Orders, Audit Logs & Notifications Outbox
    # ------------------------------------------------------------------
    def create_work_order(
        self,
        *,
        grievance_id: str,
        department_id: str,
        mock_webhook_id: str,
        webhook_payload: dict[str, Any],
        created_by: str,
        dispatch_status: str = "SIMULATED_SENT",
    ) -> dict[str, Any]:
        wo_id = str(uuid.uuid4())
        if self._pool is not None:
            with self._pool.connection() as conn:
                return conn.execute(
                    """
                    INSERT INTO work_orders (
                        work_order_id, grievance_id, department_id, mock_webhook_id,
                        webhook_payload, dispatch_status, created_by
                    ) VALUES (%s, %s, %s, %s, %s, %s, %s)
                    RETURNING *
                    """,
                    (
                        wo_id,
                        grievance_id,
                        department_id,
                        mock_webhook_id,
                        Jsonb(webhook_payload),
                        dispatch_status,
                        created_by,
                    ),
                ).fetchone()

        with self._lock:
            row = {
                "work_order_id": wo_id,
                "grievance_id": grievance_id,
                "department_id": department_id,
                "mock_webhook_id": mock_webhook_id,
                "webhook_payload": webhook_payload,
                "dispatch_status": dispatch_status,
                "created_by": created_by,
                "created_at": datetime.now(timezone.utc),
            }
            self._work_orders.append(row)
            return row

    def list_work_orders(self, grievance_id: str | None = None) -> list[dict[str, Any]]:
        if self._pool is not None:
            with self._pool.connection() as conn:
                if grievance_id:
                    return conn.execute(
                        "SELECT * FROM work_orders WHERE grievance_id = %s ORDER BY created_at DESC",
                        (grievance_id,),
                    ).fetchall()
                return conn.execute("SELECT * FROM work_orders ORDER BY created_at DESC LIMIT 100").fetchall()
        rows = self._work_orders
        if grievance_id:
            rows = [w for w in rows if w["grievance_id"] == grievance_id]
        return list(reversed(rows))

    def get_latest_audit_hash(self) -> str:
        if self._pool is not None:
            with self._pool.connection() as conn:
                row = conn.execute(
                    "SELECT entry_hash FROM audit_logs ORDER BY id DESC LIMIT 1"
                ).fetchone()
                return row["entry_hash"] if row else "GENESIS"
        return self._audit_logs[-1]["entry_hash"] if self._audit_logs else "GENESIS"

    def append_audit_log(self, entry: dict[str, Any]) -> dict[str, Any]:
        if self._pool is not None:
            with self._pool.connection() as conn:
                return conn.execute(
                    """
                    INSERT INTO audit_logs (
                        grievance_id, actor, agent_or_user_name, model_name, confidence_score,
                        action, policy_rule_applied, decision_summary, metadata, prev_hash, entry_hash
                    ) VALUES (
                        %(grievance_id)s, %(actor)s, %(agent_or_user_name)s, %(model_name)s,
                        %(confidence_score)s, %(action)s, %(policy_rule_applied)s,
                        %(decision_summary)s, %(metadata_json)s, %(prev_hash)s, %(entry_hash)s
                    )
                    RETURNING *
                    """,
                    {**entry, "metadata_json": Jsonb(entry.get("metadata", {}))},
                ).fetchone()

        with self._lock:
            row = {
                "id": len(self._audit_logs) + 1,
                **entry,
                "created_at": datetime.now(timezone.utc),
            }
            self._audit_logs.append(row)
            return row

    def list_audit_logs(
        self, grievance_id: str | None = None, limit: int = 200
    ) -> list[dict[str, Any]]:
        if self._pool is not None:
            with self._pool.connection() as conn:
                if grievance_id:
                    return conn.execute(
                        "SELECT * FROM audit_logs WHERE grievance_id = %s ORDER BY id ASC LIMIT %s",
                        (grievance_id, limit),
                    ).fetchall()
                return conn.execute(
                    "SELECT * FROM audit_logs ORDER BY id DESC LIMIT %s", (limit,)
                ).fetchall()

        rows = self._audit_logs
        if grievance_id:
            return [r for r in rows if r["grievance_id"] == grievance_id][:limit]
        return list(reversed(rows))[:limit]

    def create_notification(
        self,
        *,
        grievance_id: str,
        channel: str,
        recipient_masked: str,
        message_body: str,
        status: str = "SIMULATED_SENT",
    ) -> dict[str, Any]:
        notif_id = str(uuid.uuid4())
        if self._pool is not None:
            with self._pool.connection() as conn:
                return conn.execute(
                    """
                    INSERT INTO notifications_outbox (
                        id, grievance_id, channel, recipient_masked, message_body, status
                    ) VALUES (%s, %s, %s, %s, %s, %s)
                    RETURNING *
                    """,
                    (notif_id, grievance_id, channel, recipient_masked, message_body, status),
                ).fetchone()

        with self._lock:
            row = {
                "id": notif_id,
                "grievance_id": grievance_id,
                "channel": channel,
                "recipient_masked": recipient_masked,
                "message_body": message_body,
                "status": status,
                "created_at": datetime.now(timezone.utc),
            }
            self._notifications.append(row)
            return row

    def list_notifications(self, grievance_id: str | None = None) -> list[dict[str, Any]]:
        if self._pool is not None:
            with self._pool.connection() as conn:
                if grievance_id:
                    return conn.execute(
                        "SELECT * FROM notifications_outbox WHERE grievance_id = %s ORDER BY created_at DESC",
                        (grievance_id,),
                    ).fetchall()
                return conn.execute(
                    "SELECT * FROM notifications_outbox ORDER BY created_at DESC LIMIT 100"
                ).fetchall()
        rows = self._notifications
        if grievance_id:
            rows = [n for n in rows if n["grievance_id"] == grievance_id]
        return list(reversed(rows))

    # ------------------------------------------------------------------
    # Media Storage Upload (Supabase Storage REST or Local Dev Fallback)
    # ------------------------------------------------------------------
    def upload_attachment_bytes(self, filename: str, data: bytes, content_type: str) -> str:
        safe_name = f"{uuid.uuid4().hex}_{Path(filename).name}"
        if self.settings.supabase_url and self.settings.supabase_service_role_key:
            bucket = self.settings.supabase_storage_bucket
            url = f"{self.settings.supabase_url.rstrip('/')}/storage/v1/object/{bucket}/{safe_name}"
            headers = {
                "Authorization": f"Bearer {self.settings.supabase_service_role_key}",
                "apikey": self.settings.supabase_service_role_key,
                "Content-Type": content_type,
                "x-upsert": "true",
            }
            resp = httpx.post(url, content=data, headers=headers, timeout=15.0)
            resp.raise_for_status()
            return f"supabase://{bucket}/{safe_name}"

        upload_dir = Path("uploads")
        upload_dir.mkdir(parents=True, exist_ok=True)
        out_path = upload_dir / safe_name
        out_path.write_bytes(data)
        return f"/uploads/{safe_name}"

    def download_attachment_bytes(self, image_url: str | None) -> bytes | None:
        if not image_url:
            return None
        if image_url.startswith("/uploads/"):
            candidate = Path(image_url.lstrip("/"))
            if candidate.exists() and candidate.is_file():
                return candidate.read_bytes()
            return None
        if (
            image_url.startswith("supabase://")
            and self.settings.supabase_url
            and self.settings.supabase_service_role_key
        ):
            rest_path = image_url.removeprefix("supabase://")
            if "/" not in rest_path:
                return None
            bucket, obj_path = rest_path.split("/", 1)
            url = f"{self.settings.supabase_url.rstrip('/')}/storage/v1/object/{bucket}/{obj_path}"
            headers = {
                "Authorization": f"Bearer {self.settings.supabase_service_role_key}",
                "apikey": self.settings.supabase_service_role_key,
            }
            resp = httpx.get(url, headers=headers, timeout=15.0)
            if resp.status_code == 200:
                return resp.content
        return None


@lru_cache(maxsize=1)
def get_repo() -> DatabaseRepository:
    """Return cached repository singleton."""
    return DatabaseRepository(get_settings())
