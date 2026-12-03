# HackFusion 4.0 — Autonomous 60-Commit Execution Harness (`harness.md`)

This harness orchestrates the complete end-to-end implementation of **Nivaran (HackFusion 4.0 — Agentic AI for Intelligent Grievance Redressal)** across **exactly 60 natural-language git commits (2–3 words each)** on branch `main`.

---

## 1. Execution Rules for the Coding Agent

1. **Autonomy First:** Execute all file creation, schema edits, backend/frontend/mobile coding, dependency installation, local automated testing, build verification, and git commits **without stopping to ask the user**, *except* at the explicit **Human Gates** defined in Section 2.
2. **Non-Blocking Build Strategy:** Do **not** wait for `.env` API keys to start building. Implement Commits `02` through `56` autonomously using clean dependency injection and comprehensive `pytest` test suites (with mocked DB/LLM/TTS/Langfuse fakes for unit tests), plus `npm run build` / TypeScript verification. Only pause at **Human Gate 1** before live Supabase seeding and live end-to-end scenario testing (`Commits 57–60`).
3. **Commit Discipline (STRICT):**
   - Total commits on `main` upon completion MUST equal **60** (`git rev-list --count HEAD` == `60`).
   - Commit `01` (`73b83c0 Initialize README`) is already on `main`. Execute Commits `02` through `60` in order.
   - Every commit message MUST be **2 to 3 natural-language words** (no conventional prefixes like `feat:` or `fix:`).
   - **Never commit `.env`**, raw secret keys, `node_modules/`, `.venv/`, or generated temp files.
   - Verify `git status` before each commit and push cleanly to `origin main` at phase boundaries (or after each phase).
4. **Non-Negotiable HackFusion 4.0 Engineering Invariants:**
   - Read `sensitive`, `identity_hiding`, `auto_resolution_allowed`, `sla_days`, and `default_priority` dynamically from the `categories` table (`grievance_category_master.csv`). Never hard-code category lists.
   - Never auto-close a sensitive or identity-hiding grievance, never auto-reject any grievance, and never silently merge/delete duplicate tickets.
   - Isolate citizen PII in `citizen_vault` (RLS-locked). Never store PII in RAG embeddings, `historical_grievances`, or Langfuse traces.
   - Strip EXIF GPS from uploaded photos (`Pillow`) and coarsen coordinates to `TALUKA_CENTROID` whenever `identity_hiding == True` or anonymous mode is enabled.
   - Label AI summaries, RAG precedents, SLA risk scores, and image assessments strictly as **recommendations, not verified facts**.
   - Log every AI step in hash-chained `audit_logs` under actor `AI_SYSTEM` and link a PII-free public `langfuse_trace_url`.
5. **Minimal Functional UI First:** Keep `admin-web/` and `citizen-app/` clean, fast, and minimal-UI-first (clean layout, readable typography, zero heavy animations/styling bloat) so core features work end-to-end quickly and can be visually restyled later.
6. **Privacy-Safe Notifications:** Dispatch status updates via `NotificationProvider` (`notifications_outbox` mock by default, plus optional Meta WhatsApp Cloud API when `NOTIFICATION_MODE=live`). For `identity_hiding=True` tickets, never include complaint text or category details in WhatsApp/SMS message bodies.

---

## 2. Human Gates (When & Only When to Ask the User)

Only pause and ask the user when one of these external requirements blocks progress:

### Human Gate 1 — Before Phase 6 Live Integration (`Commit 57`)
Check if `.env` exists and has real non-placeholder values for `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `ELEVENLABS_API_KEY`, `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY`.
- If missing or still placeholders, **stop and ask the user**:
  1. Confirm any remaining open choices in `engineering.md` Part 2 (webhook mode, confidence threshold `0.85`, APK build timing).
  2. Create the Supabase project, enable `pgvector`, run `database/schema.sql` in Supabase SQL Editor (or provide `DATABASE_URL` in `.env`), and create the private storage bucket `grievance-attachments`.
  3. Copy `.env.example` to `.env` locally and fill in Supabase, Gemini, ElevenLabs, and Langfuse keys (do not paste raw secrets in chat).

### Human Gate 2 — Optional Physical Android / EAS APK Build (After `Commit 60`)
Ask the user only if they want a cloud **EAS `.apk` build** (requires interactive `npx eas login` / Expo account) or want to scan the Expo Go QR code on their physical Android phone.

### Human Gate 3 — Round 1 PPT & Demo Video (External Portal)
Remind the user to submit their 6-slide PPT PDF Google Drive link + Abstract on `hackfusion.in` and record the 2–5 min demo walkthrough video covering the 3 verified scenarios.

---

## 3. Complete 60-Commit Build Schedule

> **Current Status:** Commit `01` (`Initialize README`) is complete on `origin/main`. Execute `02` → `60`.

### Phase 0 — Repository Foundation & Docs (Commits 02–06)
| # | Commit Message (2–3 words) | Exact Scope |
| :-: | :--- | :--- |
| 01 | `Initialize README` | *(Already committed: `73b83c0`)* |
| 02 | `Add project config` | Stage & commit `.gitignore`, `.env.example` |
| 03 | `Add official datasets` | Stage & commit `data/` (3 CSVs, `dataset_Guide.pdf`, `README_dataset_notes.txt`) |
| 04 | `Create database schema` | Stage & commit initial `database/schema.sql` |
| 05 | `Add GPS columns` | Update `database/schema.sql` with `geo_lat`, `geo_lng`, `location_precision` on `grievances` and `precise_lat`/`precise_lng` inside `citizen_vault` |
| 06 | `Add project documentation` | Stage & commit `README.md`, `engineering.md`, `datasets.md`, `HACKFUSION_REQUIREMENTS.md`, `IMPLEMENTATION_PLAN.md`, `harness.md` |

### Phase 1 — Backend Core, Security & Seeding (`backend/`, Commits 07–18)
| # | Commit Message (2–3 words) | Exact Scope |
| :-: | :--- | :--- |
| 07 | `Initialize FastAPI project` | Create `backend/pyproject.toml` (FastAPI, uvicorn, langgraph, google-genai, langfuse, psycopg[binary], pgvector, pillow, elevenlabs, python-jose, pytest, httpx) + `backend/app/__init__.py` |
| 08 | `Add settings module` | Create `backend/app/config.py` using `pydantic-settings` loading `.env` |
| 09 | `Add database client` | Create `backend/app/db.py` (PostgreSQL connection pool with `pgvector` registration + Supabase Storage upload helper) |
| 10 | `Add Pydantic schemas` | Create `backend/app/schemas.py` (Draft intake, Confirm submit, Ticket response, Admin queue, Dispute, Work-order, Audit log, Hotspot models) |
| 11 | `Add JWT security` | Create `backend/app/security.py` (JWT token create/verify, `citizen` & `officer` RBAC dependencies, dev demo login helper) |
| 12 | `Add PII scrubber` | Extend `backend/app/security.py` with regex/field PII scrubbing (`phone`, `email`, names) + `ANON-xxxx` alias generator for `citizen_vault` |
| 13 | `Strip photo EXIF` | Create `backend/app/services/media_service.py` (Pillow MIME/size check, EXIF GPS extraction for routine cases, full EXIF stripping for `identity_hiding`) |
| 14 | `Add taluka lookup` | Create `backend/app/services/geo_service.py` (16 Nanded taluka centroids & bounds + GPS-to-taluka/locality resolver + coarsening helper) |
| 15 | `Add audit hashing` | Create `backend/app/services/audit_service.py` (SHA-256 hash-chained `AI_SYSTEM` / `HUMAN_OFFICER` / `CITIZEN` writer + chain verifier) |
| 16 | `Write seed script` | Create `backend/scripts/seed_supabase.py` (loads 20 depts, 30 categories, 800 `utf-8-sig` history rows, generates batched `gemini-embedding-2` 768-d vectors with checkpoint resume) |
| 17 | `Add reference endpoints` | Create `backend/app/routers/reference.py` (`GET /api/categories`, `GET /api/departments`, `GET /api/grievances/history`) |
| 18 | `Add health endpoint` | Create `backend/app/main.py` (FastAPI lifespan, CORS, router registration, `GET /api/health`, `POST /api/auth/demo-token`) |

### Phase 2 — AI Services, LangGraph Pipeline & Lifecycle APIs (Commits 19–32)
| # | Commit Message (2–3 words) | Exact Scope |
| :-: | :--- | :--- |
| 19 | `Add Gemini service` | Create `backend/app/services/gemini_service.py` (`gemini-2.5-flash` multilingual text/audio/image intake, English normalization, structured JSON draft, Admin explanation) |
| 20 | `Add multimodal embeddings` | Create `backend/app/services/embedding_service.py` (`gemini-embedding-2` 768-dim unified embedding helper for text, audio, and images) |
| 21 | `Add SLA service` | Create `backend/app/services/sla_service.py` (computes `due_at` from `sla_days`, historical category/dept/taluka breach rates from seeded history, and proactive `sla_risk_score`) |
| 22 | `Add webhook dispatcher` | Create `backend/app/services/webhook_service.py` & `notification_service.py` (`work_orders` for `MOCK-WEBHOOK-D001..D020`, `notifications_outbox` + optional WhatsApp Cloud API with `identity_hiding` safe message masking) |
| 23 | `Add ElevenLabs TTS` | Create `backend/app/services/tts_service.py` + `backend/app/routers/media.py` (`POST /api/tts` streaming MP3 audio & `POST /api/media/upload`) |
| 24 | `Add Langfuse tracer` | Create `backend/app/services/observability.py` (Langfuse trace wrapper enforcing PII scrubbing and returning `langfuse_trace_id` & public `langfuse_trace_url`) |
| 25 | `Build intake node` | Create `backend/app/agents/nodes/intake.py` (LangGraph Node 1: processes confirmed/scrubbed intake + vision recommendation) |
| 26 | `Build RAG node` | Create `backend/app/agents/nodes/rag_duplicate.py` (LangGraph Node 2: calls `match_historical_grievances` & `match_live_grievances`, suggests `duplicate_groups` without dropping tickets) |
| 27 | `Build policy gate` | Create `backend/app/agents/nodes/policy_gate.py` (LangGraph Node 3: deterministic lookup in `categories`; locks `sensitive`/`identity_hiding`/`!auto_resolution_allowed` or low confidence to human review) |
| 28 | `Build SLA node` | Create `backend/app/agents/nodes/sla_watchdog.py` (LangGraph Node 4: calculates SLA due date, breach risk, and early escalation flags) |
| 29 | `Build action node` | Create `backend/app/agents/nodes/action_explain.py` (LangGraph Node 5: generates plain-English `ai_explanation`, triggers work-order/webhook, writes `AI_SYSTEM` audit log) |
| 30 | `Wire LangGraph workflow` | Create `backend/app/agents/graph.py` + intake/confirm endpoints (`POST /api/grievances/intake-draft`, `POST /api/grievances`) |
| 31 | `Add ticket lifecycle` | Create `backend/app/routers/grievances.py` (`GET /api/grievances/my`, `GET /api/grievances/{id}`, `PATCH /assign`, `PATCH /status`, `POST /dispute` auto-reopen) |
| 32 | `Add admin endpoints` | Create `backend/app/routers/admin.py` (`GET /api/admin/queue`, `/duplicates`, `PATCH /duplicates/{group_id}`, `GET /api/admin/hotspots`, `POST /api/work-orders`, `GET /api/audit-logs`) |

### Phase 3 — Backend Automated Tests (Commits 33–36)
| # | Commit Message (2–3 words) | Exact Scope |
| :-: | :--- | :--- |
| 33 | `Test policy rules` | Create `backend/tests/test_policy_gate.py` verifying all 5 sensitive categories (`C010`, `C017`, `C018`, `C026`, `C030`) & low-confidence cases are never auto-closed and dynamically follow CSV flags |
| 34 | `Test privacy guards` | Create `backend/tests/test_privacy.py` verifying PII scrubbing, `ANON-xxxx` masking, EXIF GPS removal, and `TALUKA_CENTROID` coarsening |
| 35 | `Test duplicate preservation` | Create `backend/tests/test_duplicates.py` verifying clustered tickets keep separate `grievance_id`s and statuses |
| 36 | `Test dispute reopening` | Create `backend/tests/test_lifecycle.py` verifying citizen dispute reopens tickets to human review + audit hash chain integrity (`pytest` passes 100%) |

### Phase 4 — Officer / Admin Web Dashboard (`admin-web/`, Commits 37–46)
| # | Commit Message (2–3 words) | Exact Scope |
| :-: | :--- | :--- |
| 37 | `Initialize admin dashboard` | Scaffold `admin-web/` with Vite + React + TypeScript + Tailwind CSS + `lucide-react` + `leaflet` / `react-leaflet` |
| 38 | `Add API client` | Create `admin-web/src/lib/api.ts` & `auth.tsx` (officer JWT session + typed endpoints) |
| 39 | `Add dashboard layout` | Create `admin-web/src/components/Layout.tsx` (sidebar navigation, live KPI header, auto-refresh) |
| 40 | `Build ticket queue` | Create `admin-web/src/pages/QueuePage.tsx` (filterable by dept, status, priority, sensitive, SLA risk; masked PII indicators) |
| 41 | `Build detail drawer` | Create `admin-web/src/components/TicketDrawer.tsx` (AI summary, plain-English admin explanation, confidence/sentiment, policy-gate reason, RAG precedents, advisory disclaimer, Langfuse link) |
| 42 | `Add officer actions` | Extend `TicketDrawer.tsx` with department/officer reassign, status update, work-order trigger, and AI photo assessment card |
| 43 | `Build duplicate reviewer` | Create `admin-web/src/pages/DuplicatesPage.tsx` (review suggested incident clusters, view all preserved tickets, confirm/dismiss group) |
| 44 | `Build SLA console` | Create `admin-web/src/pages/SlaAlertsPage.tsx` (proactive pre-breach alerts, historical delay comparison, webhook/outbox viewer) |
| 45 | `Add hotspot map` | Create `admin-web/src/pages/HotspotMapPage.tsx` (React-Leaflet 16-taluka Nanded GIS map; sensitive cases strictly taluka-aggregated) |
| 46 | `Build audit viewer` | Create `admin-web/src/pages/AuditLogsPage.tsx` (`AI_SYSTEM` & human audit log table + hash chain status + `npm run build` verification) |

### Phase 5 — Citizen App in Expo React Native (`citizen-app/`, Commits 47–55)
| # | Commit Message (2–3 words) | Exact Scope |
| :-: | :--- | :--- |
| 47 | `Initialize Expo app` | Scaffold `citizen-app/` with Expo TypeScript + Web support (`react-native-web`) |
| 48 | `Add mobile navigation` | Create `citizen-app/src/api/client.ts`, citizen demo auth context, and bottom tab navigation (`Submit`, `My Tickets`) |
| 49 | `Add language selector` | Create `citizen-app/src/i18n/translations.ts` + selector for **English**, **मराठी (Marathi)**, and **हिन्दी (Hindi)** UI labels |
| 50 | `Build voice recorder` | Create `citizen-app/src/components/VoiceRecorder.tsx` using `expo-av` (records audio clip for Gemini multilingual audio intake) |
| 51 | `Add photo picker` | Create `citizen-app/src/components/EvidencePicker.tsx` (`expo-image-picker` + `expo-location` GPS + manual 16-taluka/locality override) |
| 52 | `Build chat intake` | Create `citizen-app/src/screens/ChatIntakeScreen.tsx` (conversational intake, "Submit Anonymously" toggle, structured **Draft Confirmation Card** before submit) |
| 53 | `Build ticket tracker` | Create `citizen-app/src/screens/MyTicketsScreen.tsx` & `TicketDetailScreen.tsx` (live status timeline & `grievance_id` display) |
| 54 | `Add TTS playback` | Integrate `POST /api/tts` (`expo-av` audio playback) so citizens can tap "Listen" on confirmations and ticket statuses via ElevenLabs |
| 55 | `Add dispute flow` | Add **Confirm Resolution** and **Dispute & Reopen** actions to `TicketDetailScreen.tsx` + verify TypeScript & Expo web export |

### Phase 6 — Reproducibility, Live Verification & Final Polish (Commits 56–60)
| # | Commit Message (2–3 words) | Exact Scope |
| :-: | :--- | :--- |
| 56 | `Add Docker setup` | Create `docker-compose.yml` & `backend/Dockerfile` + `admin-web/Dockerfile` for reproducible judge execution |
| 57 | `Add verification script` | *(After Human Gate 1 `.env` + schema check)* Run `seed_supabase.py` on live Supabase & create `backend/scripts/verify_live_stack.py` |
| 58 | `Verify demo scenarios` | Create & run `backend/scripts/verify_demo_scenarios.py` testing all 3 mandatory scenarios against live DB + Langfuse + ElevenLabs |
| 59 | `Update final readme` | Update `README.md` with verified setup commands, live test summary, and trace inspection guide |
| 60 | `Prepare final submission` | Run final full test/build suite (`pytest`, `admin-web` build, `citizen-app` check), verify `git rev-list --count HEAD == 60`, push `main` |

---

## 4. Master Starter Prompt (Copy & Paste to Execute This Harness)

> **Tip:** Invoke with `/goal` in Antigravity so the agent executes autonomously without stopping early until a Human Gate or Commit 60 is reached.

```text
/goal Execute `harness.md` end-to-end for HackFusion 4.0 inside `c:\Users\athar\OneDrive\Desktop\Hackfusion`.

Strict instructions:
1. Read `harness.md`, `engineering.md`, `IMPLEMENTATION_PLAN.md`, `datasets.md`, and `database/schema.sql` first.
2. Follow the 60-commit schedule in `harness.md` strictly in order (Commits 02 through 60, since Commit 01 is already on main). Every single git commit message MUST be 2 to 3 natural-language words matching the schedule, and total commits on `main` at the end MUST equal 60 (`git rev-list --count HEAD`).
3. Never commit `.env`, secrets, `node_modules`, or `.venv`.
4. Work autonomously without asking me during Phases 0 through 5 (Commits 02–56). Verify each phase with tests (`pytest` with mocked external clients where keys are absent, `npm run build` for `admin-web`, and TypeScript/Expo export checks for `citizen-app`). Push progress to `origin main` at the end of each phase.
5. Only pause at Human Gate 1 before Commit 57 if `.env` is missing/incomplete or Supabase schema/bucket is not ready yet—tell me clearly what exact keys or Supabase steps you need from me. Once I supply them, finish Commits 57–60 including seeding all 800 rows into Supabase `pgvector` and verifying all 3 mandatory demo scenarios with live PII-free Langfuse traces.
```
