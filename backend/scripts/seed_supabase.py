"""Seed Supabase PostgreSQL + pgvector with the official HackFusion 4.0 CSVs."""

from __future__ import annotations

import argparse
import csv
from pathlib import Path
import re
import sys
import time

from google import genai
from google.genai import types
from pgvector.psycopg import register_vector
import psycopg

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.config import REPO_ROOT, get_settings  # noqa: E402


def _parse_bool(val: str) -> bool:
    return str(val).strip().lower() in {"true", "1", "yes"}


def apply_schema(conn: psycopg.Connection) -> None:
    schema_path = REPO_ROOT / "database" / "schema.sql"
    sql = schema_path.read_text(encoding="utf-8")
    with conn.cursor() as cur:
        cur.execute(sql)
    conn.commit()
    print(f"Applied schema from {schema_path}")


def seed_departments(conn: psycopg.Connection, data_dir: Path) -> int:
    path = data_dir / "department_directory.csv"
    with path.open("r", encoding="utf-8-sig", newline="") as f:
        rows = list(csv.DictReader(f))
    params = [
        (
            r["department_id"],
            r["department_name"],
            r["service_scope"],
            r["jurisdiction_type"],
            r["jurisdiction_mapping"],
            r["contact_email_demo"],
            r["contact_channel"],
            r["mock_webhook_id"],
            _parse_bool(r["is_real_contact"]),
            r.get("notes"),
        )
        for r in rows
    ]
    with conn.cursor() as cur:
        cur.executemany(
            """
            INSERT INTO departments (
                department_id, department_name, service_scope, jurisdiction_type,
                jurisdiction_mapping, contact_email_demo, contact_channel,
                mock_webhook_id, is_real_contact, notes
            ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            ON CONFLICT (department_id) DO UPDATE SET
                department_name = EXCLUDED.department_name,
                service_scope = EXCLUDED.service_scope,
                jurisdiction_type = EXCLUDED.jurisdiction_type,
                jurisdiction_mapping = EXCLUDED.jurisdiction_mapping,
                contact_email_demo = EXCLUDED.contact_email_demo,
                contact_channel = EXCLUDED.contact_channel,
                mock_webhook_id = EXCLUDED.mock_webhook_id,
                is_real_contact = EXCLUDED.is_real_contact,
                notes = EXCLUDED.notes
            """,
            params,
        )
    conn.commit()
    print(f"Seeded {len(rows)} departments")
    return len(rows)


def seed_categories(conn: psycopg.Connection, data_dir: Path) -> int:
    path = data_dir / "grievance_category_master.csv"
    with path.open("r", encoding="utf-8-sig", newline="") as f:
        rows = list(csv.DictReader(f))
    params = [
        (
            r["category_id"],
            r["category"],
            r["subcategory"],
            r["responsible_department_id"],
            r["responsible_department"],
            r["default_assignee"],
            int(r["sla_days"]),
            _parse_bool(r["sensitive"]),
            _parse_bool(r["identity_hiding"]),
            r["default_priority"],
            _parse_bool(r["auto_resolution_allowed"]),
            r["policy_note"],
        )
        for r in rows
    ]
    with conn.cursor() as cur:
        cur.executemany(
            """
            INSERT INTO categories (
                category_id, category, subcategory, responsible_department_id,
                responsible_department, default_assignee, sla_days,
                sensitive, identity_hiding, default_priority,
                auto_resolution_allowed, policy_note
            ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            ON CONFLICT (category_id) DO UPDATE SET
                category = EXCLUDED.category,
                subcategory = EXCLUDED.subcategory,
                responsible_department_id = EXCLUDED.responsible_department_id,
                responsible_department = EXCLUDED.responsible_department,
                default_assignee = EXCLUDED.default_assignee,
                sla_days = EXCLUDED.sla_days,
                sensitive = EXCLUDED.sensitive,
                identity_hiding = EXCLUDED.identity_hiding,
                default_priority = EXCLUDED.default_priority,
                auto_resolution_allowed = EXCLUDED.auto_resolution_allowed,
                policy_note = EXCLUDED.policy_note
            """,
            params,
        )
    conn.commit()
    print(f"Seeded {len(rows)} categories")
    return len(rows)


def seed_historical_grievances(conn: psycopg.Connection, data_dir: Path) -> int:
    path = data_dir / "mock_grievance_history.csv"
    with path.open("r", encoding="utf-8-sig", newline="") as f:
        rows = list(csv.DictReader(f))
    with conn.cursor() as cur:
        cur.execute("SELECT COUNT(*) FROM historical_grievances")
        existing = cur.fetchone()[0]
    if existing >= len(rows):
        print(f"Historical grievances already present ({existing}/{len(rows)})")
        return existing

    params = [
        (
            r["grievance_id"],
            r["complaint_text"],
            r["category_id"],
            r["category"],
            r["subcategory"],
            r["department_id"],
            r["broad_location_taluka"],
            r["broad_location_locality"],
            r["submission_date"],
            r["resolution_date"] or None,
            r["status"],
            r["resolution_text"] or None,
            r["citizen_feedback"] or None,
            r["priority"],
            int(r["sla_days"]),
            _parse_bool(r["sensitive"]),
            _parse_bool(r["identity_hiding"]),
            r["resolution_actor"],
            _parse_bool(r["ai_auto_closed"]),
            r.get("data_origin") or "SYNTHETIC_DEMO",
        )
        for r in rows
    ]
    with conn.cursor() as cur:
        cur.executemany(
            """
            INSERT INTO historical_grievances (
                grievance_id, complaint_text, category_id, category, subcategory,
                department_id, broad_location_taluka, broad_location_locality,
                submission_date, resolution_date, status, resolution_text,
                citizen_feedback, priority, sla_days, sensitive, identity_hiding,
                resolution_actor, ai_auto_closed, data_origin
            ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            ON CONFLICT (grievance_id) DO NOTHING
            """,
            params,
        )
    conn.commit()
    print(f"Seeded {len(rows)} historical grievances")
    return len(rows)


def embed_missing_history(
    conn: psycopg.Connection,
    *,
    api_key: str,
    model_name: str,
    dimensions: int,
    batch_size: int = 50,
) -> int:
    client = genai.Client(api_key=api_key)
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT grievance_id, complaint_text, category, subcategory, broad_location_taluka
            FROM historical_grievances
            WHERE embedding IS NULL
            ORDER BY grievance_id
            """
        )
        pending = cur.fetchall()

    if not pending:
        print("All historical grievances already have embeddings.")
        return 0

    print(f"Generating {dimensions}-dim {model_name} embeddings for {len(pending)} rows...")
    embedded_count = 0
    for idx in range(0, len(pending), batch_size):
        chunk = pending[idx : idx + batch_size]
        # Wrap each text in its own Content so gemini-embedding-2 returns 1 vector per item.
        contents = [
            types.Content(
                parts=[
                    types.Part.from_text(
                        text=f"[{row[2]} / {row[3]} | Taluka: {row[4]}] {row[1]}"
                    )
                ]
            )
            for row in chunk
        ]

        for attempt in range(8):
            try:
                response = client.models.embed_content(
                    model=model_name,
                    contents=contents,
                    config=types.EmbedContentConfig(
                        task_type="RETRIEVAL_DOCUMENT",
                        output_dimensionality=dimensions,
                    ),
                )
                break
            except Exception as exc:
                if attempt == 7:
                    raise
                msg = str(exc)
                m = re.search(r"retry in (\d+(?:\.\d+)?)s", msg, re.IGNORECASE)
                wait_s = (float(m.group(1)) + 3.0) if m else float(15 * (attempt + 1))
                print(
                    f"Rate limit (free tier 100/min); sleeping {wait_s:.1f}s before retry {attempt + 1}/7...",
                    flush=True,
                )
                time.sleep(wait_s)

        if len(response.embeddings) != len(chunk):
            raise RuntimeError(
                f"Expected {len(chunk)} embeddings from {model_name}, got {len(response.embeddings)}"
            )

        with conn.cursor() as cur:
            cur.executemany(
                "UPDATE historical_grievances SET embedding = %s WHERE grievance_id = %s",
                [(list(emb.values), row[0]) for row, emb in zip(chunk, response.embeddings)],
            )
        conn.commit()
        embedded_count += len(chunk)
        print(f"Embedded {embedded_count}/{len(pending)}", flush=True)
        time.sleep(0.2)

    return embedded_count


def main() -> None:
    parser = argparse.ArgumentParser(description="Seed Supabase PostgreSQL + pgvector for Nivaran")
    parser.add_argument("--apply-schema", action="store_true", help="Run database/schema.sql first")
    parser.add_argument("--skip-embeddings", action="store_true", help="Skip Gemini vector generation")
    parser.add_argument("--batch-size", type=int, default=50)
    args = parser.parse_args()

    settings = get_settings()
    if not settings.has_postgres:
        raise SystemExit("DATABASE_URL is not configured in .env")

    with psycopg.connect(settings.database_url) as conn:
        if args.apply_schema:
            apply_schema(conn)
        register_vector(conn)
        seed_departments(conn, settings.data_dir)
        seed_categories(conn, settings.data_dir)
        seed_historical_grievances(conn, settings.data_dir)

        if not args.skip_embeddings:
            if not settings.has_gemini:
                raise SystemExit("GEMINI_API_KEY is required unless --skip-embeddings is passed")
            embed_missing_history(
                conn,
                api_key=settings.gemini_api_key,
                model_name=settings.gemini_embedding_model,
                dimensions=settings.embedding_dimensions,
                batch_size=args.batch_size,
            )


if __name__ == "__main__":
    main()
