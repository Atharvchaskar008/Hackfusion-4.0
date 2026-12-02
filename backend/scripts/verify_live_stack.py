"""Verify live Supabase, Gemini, ElevenLabs, and Langfuse stack connectivity (never prints secrets)."""

from __future__ import annotations

import argparse
from pathlib import Path
import re
import sys

import httpx
import psycopg

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.config import get_settings  # noqa: E402
from app.services.gemini_service import GeminiService  # noqa: E402
from app.services.observability import TraceSession  # noqa: E402


def _sanitize_error(msg: str) -> str:
    msg = re.sub(r"postgresql://[^\s\"']+", "postgresql://***:***@***", msg)
    msg = re.sub(r"postgres://[^\s\"']+", "postgres://***:***@***", msg)
    msg = re.sub(r"https?://[^\s\"']+", "https://***", msg)
    msg = re.sub(r"(AIza|sk-|sk_|pk-lf-|sk-lf-|eyJ)[A-Za-z0-9._-]+", "***", msg)
    return msg.splitlines()[0][:180]


def _is_set(val: str) -> bool:
    v = (val or "").strip()
    if not v:
        return False
    lowered = v.lower()
    return not (
        "your-" in lowered
        or "[your" in lowered
        or lowered.endswith("...")
        or "replace-with" in lowered
    )


def main() -> int:
    parser = argparse.ArgumentParser(description="Verify Nivaran live external services")
    parser.add_argument(
        "--db-only",
        action="store_true",
        help="Only check .env presence, PostgreSQL schema/counts, and Supabase Storage bucket",
    )
    args = parser.parse_args()

    s = get_settings()

    env_flags = {
        "DATABASE_URL": _is_set(s.database_url),
        "DATABASE_URL_IS_POSTGRES": s.database_url.strip().startswith(("postgresql://", "postgres://")),
        "SUPABASE_URL": _is_set(s.supabase_url),
        "SUPABASE_URL_IS_HTTPS": s.supabase_url.strip().startswith("https://"),
        "SUPABASE_ANON_KEY": _is_set(s.supabase_anon_key),
        "SUPABASE_SERVICE_ROLE_KEY": _is_set(s.supabase_service_role_key),
        "GEMINI_API_KEY": _is_set(s.gemini_api_key),
        "ELEVENLABS_API_KEY": _is_set(s.elevenlabs_api_key),
        "LANGFUSE_PUBLIC_KEY": _is_set(s.langfuse_public_key),
        "LANGFUSE_SECRET_KEY": _is_set(s.langfuse_secret_key),
        "JWT_SECRET_CUSTOM": _is_set(s.jwt_secret) and "hackfusion-dev" not in s.jwt_secret,
        "WHATSAPP_ACCESS_TOKEN": _is_set(s.whatsapp_access_token),
    }

    print("=== ENV CHECK (values hidden) ===")
    for k, ok in env_flags.items():
        print(f"  {k}: {'SET' if ok else 'MISSING'}")

    all_ok = True

    print("\n=== POSTGRES / SUPABASE SCHEMA CHECK ===")
    if "[your" in s.database_url.lower() or "your-" in s.database_url.lower():
        print("  ERROR: DATABASE_URL still contains placeholder text (e.g. [YOUR-PASSWORD]). Replace with real DB password.")
        all_ok = False
    elif not env_flags["DATABASE_URL_IS_POSTGRES"]:
        print("  ERROR: DATABASE_URL must start with postgresql:// or postgres://")
        all_ok = False
    elif s.database_url.count("@") > 1:
        print(
            "  ERROR: DATABASE_URL contains multiple '@' characters (likely an unescaped '@' in your DB password — replace '@' in the password with '%40')."
        )
        all_ok = False
    elif "[" in s.database_url or "]" in s.database_url:
        print(
            "  ERROR: DATABASE_URL contains '[' or ']' brackets. Remove the square brackets around your DB password."
        )
        all_ok = False
    else:
        try:
            with psycopg.connect(s.database_url, connect_timeout=10) as conn:
                with conn.cursor() as cur:
                    cur.execute("SELECT extname FROM pg_extension WHERE extname = 'vector'")
                    has_vec = cur.fetchone() is not None
                    print(f"  pgvector extension: {'OK' if has_vec else 'MISSING'}")
                    tables = [
                        "departments",
                        "categories",
                        "historical_grievances",
                        "citizen_vault",
                        "duplicate_groups",
                        "grievances",
                        "work_orders",
                        "audit_logs",
                        "notifications_outbox",
                    ]
                    cur.execute(
                        "SELECT " + ", ".join([f"to_regclass('public.{t}')" for t in tables])
                    )
                    row = cur.fetchone()
                    missing_tables = [t for t, reg in zip(tables, row) if reg is None]
                    print(f"  tables present: {len(tables) - len(missing_tables)}/{len(tables)}")
                    if missing_tables:
                        print(f"  missing tables: {missing_tables}")
                        all_ok = False
                    else:
                        cur.execute("SELECT count(*) FROM departments")
                        dept_cnt = cur.fetchone()[0]
                        cur.execute("SELECT count(*) FROM categories")
                        cat_cnt = cur.fetchone()[0]
                        cur.execute(
                            "SELECT count(*), count(embedding) FROM historical_grievances"
                        )
                        hist_cnt, emb_cnt = cur.fetchone()
                        cur.execute("SELECT count(*) FROM grievances")
                        live_cnt = cur.fetchone()[0]
                        print(
                            f"  counts -> departments={dept_cnt}, categories={cat_cnt}, "
                            f"history={hist_cnt} (embedded={emb_cnt}), live_grievances={live_cnt}"
                        )
                        if not args.db_only and (
                            dept_cnt < 20 or cat_cnt < 30 or hist_cnt < 800 or emb_cnt < hist_cnt
                        ):
                            print(
                                "  ERROR: Supabase seed incomplete. Run scripts/seed_supabase.py first."
                            )
                            all_ok = False
        except Exception as exc:
            print(f"  POSTGRES ERROR ({type(exc).__name__}): {_sanitize_error(str(exc))}")
            all_ok = False

    print("\n=== SUPABASE STORAGE CHECK ===")
    if env_flags["SUPABASE_URL"] and env_flags["SUPABASE_SERVICE_ROLE_KEY"]:
        try:
            resp = httpx.get(
                f"{s.supabase_url.rstrip('/')}/storage/v1/bucket",
                headers={
                    "apikey": s.supabase_service_role_key,
                    "Authorization": f"Bearer {s.supabase_service_role_key}",
                },
                timeout=10,
            )
            if resp.status_code == 200:
                buckets = {b.get("name"): b for b in resp.json()}
                target = s.supabase_storage_bucket
                if target in buckets:
                    is_pub = buckets[target].get("public")
                    print(f"  bucket '{target}': PRESENT (public={is_pub})")
                else:
                    print(f"  bucket '{target}': MISSING (available={list(buckets.keys())})")
                    all_ok = False
            else:
                print(f"  storage HTTP {resp.status_code}")
                all_ok = False
        except Exception as exc:
            print(f"  STORAGE ERROR ({type(exc).__name__}): {_sanitize_error(str(exc))}")
            all_ok = False
    else:
        print("  SKIPPED: SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY missing")
        all_ok = False

    if args.db_only:
        return 0 if all_ok else 1

    print("\n=== GEMINI & MULTIMODAL EMBEDDING CHECK ===")
    if env_flags["GEMINI_API_KEY"]:
        try:
            from google import genai
            from google.genai import types

            client = genai.Client(api_key=s.gemini_api_key)
            emb_resp = client.models.embed_content(
                model=s.gemini_embedding_model,
                contents=["Water pipeline leaking near Vazirabad Nanded road"],
                config=types.EmbedContentConfig(
                    task_type="RETRIEVAL_QUERY",
                    output_dimensionality=s.embedding_dimensions,
                ),
            )
            dims = len(emb_resp.embeddings[0].values)
            print(f"  {s.gemini_embedding_model} live dimensions: {dims}")
            if dims != s.embedding_dimensions:
                all_ok = False

            gemini = GeminiService(s)
            draft = gemini.analyze_intake(
                complaint_text="सिडको रोडजवळ पाण्याची पाईपलाईन गळत आहे",
                language="mr",
                categories=[
                    {
                        "category_id": "C003",
                        "category": "Water Supply",
                        "subcategory": "Pipeline Leakage",
                        "sla_days": 3,
                        "sensitive": False,
                        "identity_hiding": False,
                    }
                ],
                taluka="Nanded",
                locality="CIDCO",
            )
            print(
                f"  {s.gemini_model} live intake -> lang={draft.get('detected_language')} "
                f"cat={draft.get('suggested_category_id')} conf={draft.get('confidence_score')} "
                f"en='{str(draft.get('english_complaint_text', ''))[:60]}'"
            )
        except Exception as exc:
            print(f"  GEMINI ERROR ({type(exc).__name__}): {_sanitize_error(str(exc))}")
            all_ok = False
    else:
        print("  SKIPPED: GEMINI_API_KEY missing")
        all_ok = False

    print("\n=== ELEVENLABS TTS CHECK ===")
    if env_flags["ELEVENLABS_API_KEY"]:
        try:
            from elevenlabs.client import ElevenLabs

            el_client = ElevenLabs(api_key=s.elevenlabs_api_key)
            chunks = el_client.text_to_speech.convert(
                voice_id=s.elevenlabs_voice_id,
                text="Nivaran grievance verification audio check.",
                model_id=s.elevenlabs_model_id,
                output_format="mp3_44100_128",
            )
            audio = b"".join(chunks)
            print(f"  ElevenLabs live TTS OK: {len(audio)} bytes (audio/mpeg)")
            if len(audio) == 0:
                all_ok = False
        except Exception as exc:
            status_code = getattr(exc, "status_code", None)
            body = getattr(exc, "body", None)
            detail = _sanitize_error(str(body or exc))
            print(f"  TTS ERROR ({type(exc).__name__} status={status_code}): {detail}")
            all_ok = False
    else:
        print("  SKIPPED: ELEVENLABS_API_KEY missing")
        all_ok = False

    print("\n=== LANGFUSE PUBLIC TRACE CHECK ===")
    if env_flags["LANGFUSE_PUBLIC_KEY"] and env_flags["LANGFUSE_SECRET_KEY"]:
        try:
            with TraceSession(s, grievance_id="GRV-VERIFY-LIVE") as tr:
                with tr.span(
                    name="verify_live_stack",
                    as_type="chain",
                    input_data={"check": "live_connectivity"},
                ) as out:
                    out["status"] = "ok"
                trace_url = tr.trace_url
                trace_id = tr.trace_id
            print(f"  Langfuse trace_id={trace_id} url_present={bool(trace_url)}")
            if trace_url:
                print(f"  Public trace URL: {trace_url}")
            else:
                all_ok = False
        except Exception as exc:
            print(f"  LANGFUSE ERROR ({type(exc).__name__}): {_sanitize_error(str(exc))}")
            all_ok = False
    else:
        print("  SKIPPED: LANGFUSE keys missing")
        all_ok = False

    return 0 if all_ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
