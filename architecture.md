# How Nivaran Works — Simple System Architecture Guide

Welcome! This document explains **what Nivaran is built out of** and **step-by-step what happens under the hood** whenever a citizen files a complaint or an officer resolves one — written in plain, everyday language so you can both understand the codebase and explain it clearly during live judging.

---

## 1. The Big Picture (Four Main Parts)

Think of **Nivaran** like a well-organized district grievance control room with **two front windows**, **one central brain**, and **one secure filing vault**:

1. **Citizen App (`citizen-app/` — Android Mobile + Web):**
   Where everyday citizens speak (Marathi, Hindi, or English voice) or type a problem, optionally snap a photo with GPS location, review an AI-prepared draft before submitting, listen to updates via spoken audio, and track or dispute resolutions.
2. **Officer Command Centre (`admin-web/` — React Web Dashboard):**
   Where district officers monitor incoming tickets, see plain-English AI explanations and historical precedents, review grouped duplicates, inspect pre-breach SLA alerts, view the 16-taluka Nanded GIS hotspot map, and verify audit logs and Langfuse AI traces.
3. **Backend Brain (`backend/` — Python FastAPI + LangGraph):**
   The single API server sitting in the middle. Every request passes through it so security rules, PII scrubbing, photo GPS removal, AI triage, SLA math, work-order dispatch, and audit hashing happen consistently in one place.
4. **Database & Cloud Services:**
   - **Supabase PostgreSQL + `pgvector`:** Stores the 30 policy categories, 20 departments, 800 embedded historical cases (`historical_grievances`), live tickets (`grievances`), privacy-locked citizen identities (`citizen_vault`), work orders, notifications, and tamper-evident audit logs.
   - **Supabase Storage (`grievance-attachments`):** Private bucket storing citizen complaint photos.
   - **Google Gemini:** `gemini-2.5-flash` understands messy Marathi/Hindi/English text, audio, and photos + writes plain-English admin explanations; `gemini-embedding-2` turns complaints into 768-number vectors for similarity search.
   - **ElevenLabs (`eleven_multilingual_v2`):** Converts confirmation summaries and ticket status updates into spoken MP3 audio only when a citizen taps Listen.
   - **Langfuse:** Records a live, PII-free observability trace URL for every ticket so judges can inspect how the AI pipeline made each decision.

---

## 2. How Everything Connects

```mermaid
flowchart LR
    Citizen["Citizen App\n(Expo Android / Web)"] <-->|JWT + HTTPS| API
    Officer["Officer Command Centre\n(React + Vite + Leaflet Map)"] <-->|JWT + HTTPS| API

    subgraph API["FastAPI Backend (backend/app)"]
        Auth["Auth, RBAC, PII Scrubber & Pillow EXIF Stripper"]
        Graph["5-Node LangGraph Pipeline\n(Intake -> RAG/Dedup -> Policy Gate -> SLA -> Actions)"]
        TTS["On-Demand ElevenLabs TTS"]
        Auth --> Graph
    end

    Graph <-->|768-dim Vector Search + SQL| DB[("Supabase PostgreSQL + pgvector")]
    Auth <-->|RLS-Locked PII| Vault[("citizen_vault Table")]
    Auth <-->|Sanitized Photos| Bucket["Supabase Storage\n(grievance-attachments)"]
    Graph <-->|Intake, Vision, Explain, Embed| Gemini["Google Gemini 2.5 Flash\n+ Gemini Embedding 2"]
    TTS <-->|MP3 Audio| EL["ElevenLabs API"]
    Graph -->|PII-Free Public Trace| LF["Langfuse Observability"]
```

---

## 3. Step-by-Step: What Happens Under the Hood When a Citizen Files a Complaint

### Stage A — Login & Protecting Who the Citizen Is
- When a user signs in (`POST /api/auth/demo-token`), the backend issues a signed **JWT token** tagging them as either `"citizen"` or `"officer"`.
- Role-based access (`require_officer` in `backend/app/security.py`) strictly blocks citizens from calling officer endpoints (such as `/api/admin/queue` or `/api/audit-logs`), returning `403 Forbidden`.

### Stage B — Speaking/Typing + Photo Upload + Draft Preview (Before Any Ticket Is Saved)
Nothing is permanently filed yet — first, Nivaran prepares a **Confirmation Draft**:

1. **Optional Photo Upload (`POST /api/media/upload`):**
   - `process_uploaded_image` (using `Pillow`) checks image format/size (up to 10 MB) and reads any embedded GPS EXIF tags.
   - If the citizen turns on **Hide My Identity** (or later selects an `identity_hiding` category), **EXIF GPS metadata is stripped off the image** by re-encoding clean pixel bytes before saving to the private Supabase Storage bucket (`grievance-attachments`).
2. **Draft Analysis (`POST /api/grievances/intake-draft`):**
   - The backend scrubs personal contact details (`scrub_pii`) and sends text + optional recorded voice clip + optional sanitized photo to **`gemini-2.5-flash`** along with all 30 official categories from `categories`.
   - Gemini detects the language (`mr`, `hi`, or `en`), transcribes spoken audio, translates/normalizes it into clean English (critical because all 800 seeded historical records are in English), suggests a category (`C001`–`C030`), urgency, sentiment, confidence score, missing details, and an image visual check.
   - Coordinates pass through `resolve_location_with_privacy`: routine civic reports keep `EXACT_CIVIC` coordinates, while anonymous/`identity_hiding` reports snap to the **`TALUKA_CENTROID`** of one of the 16 Nanded talukas.
3. **Mandatory Citizen Confirmation Gate:**
   - The citizen sees a structured **Draft Card** with a clear disclaimer (*AI-extracted draft — advisory recommendation only*).
   - They can **Edit**, tap **Listen (TTS)** (`POST /api/tts`), or tap **Confirm & Submit**.
   - Attempting `POST /api/grievances` with `confirmed_by_citizen: false` is blocked (`HTTP 400`).

---

### Stage C — Inside the 5-Node AI Brain (`LangGraph` + `Langfuse`)

Once the citizen confirms (`POST /api/grievances`), two things happen immediately:
1. Any name, phone number, email, exact address, and precise GPS are locked inside **`citizen_vault`** (which has PostgreSQL Row Level Security enabled) and replaced in the main ticket with an anonymous code like **`ANON-4F92C1`**.
2. The ticket enters `run_grievance_pipeline` (`backend/app/agents/graph.py`), wrapped inside a public PII-free Langfuse `TraceSession`. Five nodes execute one after another:

```mermaid
flowchart LR
    S(["Confirmed Intake"]) --> N1["Node 1: Intake &\nNormalization"]
    N1 --> N2["Node 2: RAG Memory &\nDuplicate Clustering"]
    N2 --> N3["Node 3: Deterministic\nPolicy Gate"]
    N3 --> N4["Node 4: Proactive SLA\nWatchdog"]
    N4 --> N5["Node 5: Work-Order,\nNotify, Explain & Audit"]
    N5 --> E(["Ticket Saved + Public Trace URL"])
```

#### Node 1 — Intake & Normalization (`node_1_intake_and_normalization`)
- Scrubs any lingering names, phone numbers, emails, or 12-digit ID numbers from both the raw complaint and the English complaint (`scrub_pii`).
- Looks up the authoritative **Category** row (`categories`) and **Responsible Department** row (`departments`) from PostgreSQL so downstream decisions rely on ground-truth database records.

#### Node 2 — Cross-Modal RAG & Duplicate Clustering (`node_2_rag_and_duplicate_clustering`)
- Sends the scrubbed English text (plus optional voice audio) to **`gemini-embedding-2`** to compute one **768-dimension vector** (`EmbeddingService.embed_complaint`).
- **Case Memory (RAG):** Runs `match_historical_grievances` in Supabase `pgvector` (HNSW cosine similarity) against the **800 seeded `mock_grievance_history.csv` records** and returns the top-5 similar historical precedents (`GRV-xxxxx`) for evidence context.
- **Duplicate Clustering (Zero Silent Drops):** Runs `match_live_grievances` in the **same taluka** within the **14-day window**. If existing active tickets match semantically (`similarity >= 0.82`) or share the same category + locality (`similarity >= 0.45`), both tickets are linked to a `duplicate_groups` cluster (`SUGGESTED`), **keeping every citizen's individual `grievance_id` and status timeline intact**.

#### Node 3 — Deterministic Policy Gate (`node_3_deterministic_policy_gate`)
**This is our safety gatekeeper.** Instead of letting an LLM guess policy rules from a prompt, `evaluate_policy_gate` in Python enforces exact rules from `categories`:
1. **Sensitive / Identity-Hiding / Non-Auto Categories** (`sensitive = True`, `identity_hiding = True`, or `auto_resolution_allowed = False`, e.g., `C010` Live Wire, `C017` Women Safety, `C018` Child Safety, `C026` Threats, `C030` Medical Privacy):
   - Always routed to **`In Review`**, `ai_auto_closed = False`, `human_review_required = True`, `resolution_actor = "NOT_RESOLVED"`, reason = `MANDATORY_HUMAN_REVIEW`.
   - Priority is bumped to at least `HIGH` for sensitive tickets, and location is snapped to `TALUKA_CENTROID` whenever `identity_hiding` or `anonymous` is active.
2. **Low Confidence Hold:** If `confidence_score < 0.85` (configurable in `.env`), routes to **`In Review`** (`LOW_CONFIDENCE_HOLD`).
3. **Duplicate Cluster Hold:** If `duplicate_cluster_size > 1`, routes to **`In Review`** (`DUPLICATE_CLUSTER_ALERT`) so a human officer reviews the cluster (and bumps `MEDIUM` priority to `HIGH` when 3+ citizens report the same incident).
4. **Routine High-Confidence Match:** Only if non-sensitive, `auto_resolution_allowed = True`, `confidence >= 0.85`, and not a duplicate conflict → sets `status = "Auto-Resolved"`, `ai_auto_closed = True`, `resolution_actor = "AI_SYSTEM"`, reason = `AUTO_WORKFLOW_APPROVED`.

*(Note: AI never auto-rejects any complaint and never determines legal liability.)*

#### Node 4 — Proactive SLA Watchdog (`node_4_proactive_sla_watchdog`)
- Computes `due_at = now + sla_days`.
- Pulls historical resolution durations and breach rates per category from the 800 seeded records (`get_historical_sla_stats`) and calculates a **risk probability (`sla_risk_score`)** combining historical breach rate, tight SLA window (`sla_days <= 2`), high/critical priority, sensitivity, and duplicate count.
- Flags `ESCALATED` (`risk >= 0.80`, sensitive `<= 1` day SLA, or 3+ duplicates) or `AT_RISK` (`risk >= 0.58`) **immediately at intake — before the deadline is actually missed**.

#### Node 5 — Tool Execution, Plain-English Explanation & Audit Trail (`node_5_action_and_admin_explanation`)
- **Admin Explanation:** Calls `gemini-2.5-flash` to summarize why the complaint was routed, what the historical `GRV-xxxxx` cases did, and what SLA risk exists (strictly labeled as an **advisory AI recommendation**).
- **Persist Ticket:** Saves the ticket to `grievances` (stripping the raw 768-dim vector field when returning API JSON responses).
- **Department Work-Order Webhook:** Creates a row in `work_orders` using the department's `mock_webhook_id` (`MOCK-WEBHOOK-D001..D020`).
- **Privacy-Safe Notifications:** `dispatch_citizen_notification` writes to `notifications_outbox` (and sends via Meta WhatsApp Cloud API if `NOTIFICATION_MODE=live`). When `identity_hiding = True`, notifications contain **only the ticket ID and status — zero complaint text or category names** — and anonymous submissions without contact info skip external pings cleanly (`SKIPPED_ANONYMOUS`).
- **Tamper-Evident Audit Logs:** Writes an `AI_SYSTEM` audit log under `Nivaran-PolicyGate-Router` (plus `Nivaran-SLA-Watchdog` if `AT_RISK`/`ESCALATED`/`BREACHED`), chained to the previous entry's SHA-256 hash (`prev_hash` → `entry_hash`).
- **Langfuse Trace Finalization:** Redacts any PII (`scrub_dict_for_trace`), marks the trace public (`set_current_trace_as_public`), stores `langfuse_trace_id` + `langfuse_trace_url` on the ticket, and flushes to Langfuse Cloud.

---

## 4. What Happens After Submission (Tracking, Officers & Disputes)

### On-Demand Voice Output (`ElevenLabs`)
- Instead of burning TTS credits on every API call, the Citizen App renders a **Listen (`🔊`)** button (`TtsPlayButton.tsx`). Tapping it sends the summary/status text to `POST /api/tts`, which streams back MP3 audio (`eleven_multilingual_v2`) in English, Marathi, or Hindi.

### Officer Command Centre (`admin-web/`)
Officers log in with `"officer"` role JWT tokens and access six views:
1. **Queue (`QueuePage.tsx`):** Filter tickets by department, status, priority, sensitive flag, or SLA risk; view `ANON-xxxx` aliases without ever exposing complainant phone numbers.
2. **Ticket Drawer (`TicketDrawer.tsx`):** Shows AI summary, plain-English admin explanation, confidence/sentiment, policy-gate reason, retrieved `GRV-xxxxx` RAG precedents, AI disclaimer, public Langfuse trace link, and actions to **Reassign** department/officer, **Update Status** (with optional **After-Repair Photo**, compared against the Before photo by Gemini Vision as an advisory check), or **Dispatch Work Order**.
3. **Duplicates (`DuplicatesPage.tsx`):** Review suggested incident clusters with every preserved ticket ID and confirm or dismiss grouping.
4. **SLA Console (`SlaAlertsPage.tsx`):** Inspect `AT_RISK` / `ESCALATED` tickets alongside historical department/category breach statistics and `notifications_outbox` logs.
5. **16-Taluka Nanded GIS Map (`HotspotMapPage.tsx`):** Interactive React-Leaflet map rendering individual pins **only** for non-sensitive civic tickets while keeping sensitive reports aggregated safely at the **taluka count level**.
6. **Audit Viewer (`AuditLogsPage.tsx`):** Live SHA-256 chain integrity badge (`GET /api/audit-logs` verifying `prev_hash` → `entry_hash`) across `AI_SYSTEM`, `HUMAN_OFFICER`, and `CITIZEN` actors.

### Citizen Confirmation & Dispute Auto-Reopen (`POST /api/grievances/{id}/dispute`)
- Even if a routine case was **`Auto-Resolved`** or marked **`Resolved`** by an officer, the citizen always has the final word in `TicketDetailScreen.tsx`:
  - **Confirm Resolved:** Marks `status = "Closed"` and records a `CITIZEN` audit event.
  - **Dispute & Reopen:** Immediately switches `status = "Disputed"`, forces `ai_auto_closed = False` (auto-resolution permanently turned off for that ticket), increments `dispute_count`, sets `sla_alert_status = "ESCALATED"`, notifies the citizen, and logs a `CITIZEN` audit entry routing it back to a human officer.

---

## 5. Why "Policy Gate Agent" Uses Deterministic Rules Instead of Free-Form LLM Chat

In LangGraph, nodes communicate by passing typed state (`GrievanceAgentState`) from Intake → RAG/Dedup → Policy Gate → SLA Watchdog → Actions, and each step logs structured inputs/outputs as connected spans in Langfuse (`node_1_intake_and_normalization` → `node_2_rag_and_duplicate_clustering` → `node_3_deterministic_policy_gate` → `node_4_proactive_sla_watchdog` → `node_5_action_and_admin_explanation`).

Using **Gemini (`gemini-2.5-flash` + `gemini-embedding-2`)** for understanding messy voice/text/images and explaining decisions, while keeping **Node 3 (`policy_gate.py`) deterministic against SQL**, ensures:
1. A cleverly phrased complaint can **never** trick the AI into auto-closing a `C017` women-safety or `C010` live-wire ticket.
2. Changing a flag in `categories` immediately updates system behavior without retraining or changing prompts.
3. Judges can inspect the exact policy rule and `GRV-xxxxx` cases in Langfuse with zero leaked PII.

---

## 6. Exact Roster of Agents in Nivaran

Instead of one giant prompt doing everything unpredictably, Nivaran splits the brain into **one pre-submission Intake Assistant** plus **five specialized LangGraph agents** running inside each Langfuse trace:

| Agent / Stage | Module | Role & What It Actually Does |
| :--- | :--- | :--- |
| **Multimodal Draft Intake Assistant** *(Pre-submission)* | `gemini_service.py` (`GeminiService.analyze_intake`) | Listens to Marathi/Hindi/English audio or reads text + photo, translates/normalizes to English, suggests `C001`–`C030`, and flags missing details for citizen confirmation before saving anything. |
| **Agent 1 — Intake & PII Normalization Agent** | `agents/nodes/intake.py` (`node_1_intake_and_normalization`) | Scrubs personal details (`scrub_pii`), loads authoritative category & department rows from Postgres, and passes sanitized complaint state onward. |
| **Agent 2 — RAG Memory & Duplicate Clustering Agent** | `agents/nodes/rag_duplicate.py` (`node_2_rag_and_duplicate_clustering`) | Embeds complaint text/audio via `gemini-embedding-2` (768d), searches top-5 similar cases in 800 `historical_grievances` (`pgvector`), and groups matching live tickets in the same taluka/14-day window into `duplicate_groups` without dropping any ticket ID. |
| **Agent 3 — Deterministic Policy Gate Agent** | `agents/nodes/policy_gate.py` (`node_3_deterministic_policy_gate`) | Reads `sensitive`, `identity_hiding`, and `auto_resolution_allowed` from `categories`. Forces sensitive/uncertain/duplicate tickets to `In Review` (human-only) and snaps coordinates to `TALUKA_CENTROID` when identity protection applies. |
| **Agent 4 — Proactive SLA Watchdog Agent** | `agents/nodes/sla_watchdog.py` (`node_4_proactive_sla_watchdog`) | Computes `due_at` and scores delay probability using historical breach rates per category, raising `AT_RISK` or `ESCALATED` alerts before deadlines miss. |
| **Agent 5 — Action, Work-Order & Admin Explainer Agent** | `agents/nodes/action_explain.py` (`node_5_action_and_admin_explanation`) | Writes ticket to Postgres, creates `work_orders` webhook (`MOCK-WEBHOOK-D001..D020`), sends privacy-safe notifications, generates plain-English `ai_explanation` via `gemini-2.5-flash`, logs SHA-256 `AI_SYSTEM` audit records, and publishes the PII-free Langfuse trace URL. |

*(Plus `TTSService` / ElevenLabs works on-demand when a citizen taps Listen, and `GeminiService.assess_before_after_repair` helps officers verify repair photos visually.)*

---

## 7. How Identity Non-Disclosure Works in Sensitive / Unwanted Cases

When a citizen either flips **"Hide my identity (Anonymous)"** in the Citizen App OR selects/matches a category marked `identity_hiding = true` / `sensitive = true` (such as `C017` Women Safety, `C018` Child Safety, `C010` Live Wire, `C026` Public Safety Threat, or `C030` Confidential Medical), **seven independent privacy walls protect their identity** across the entire stack:

1. **Photo EXIF GPS Stripping (`backend/app/services/media_service.py`):**
   Before saving an uploaded image to Supabase Storage, `process_uploaded_image(..., strip_exif=hide_identity)` copies raw pixels onto a clean image buffer and re-encodes it (`clean.save(...)`) **with zero EXIF camera/GPS metadata retained** (`exif_stripped = True`). Photos sit inside a **private** Storage bucket (`grievance-attachments`, Public OFF).
2. **PII Text Scrubbing Before External AI (`backend/app/security.py`):**
   `scrub_pii(...)` uses regex patterns and known caller strings (`known_names`, `known_phones`, `known_emails`) to replace emails, Indian 10-digit mobile numbers, 12-digit Aadhaar-style numbers, and known names with `[REDACTED_EMAIL]`, `[REDACTED_PHONE]`, `[REDACTED_ID]`, `[REDACTED_NAME]` **before** sending text to Gemini or embeddings.
3. **RLS-Locked Identity Vault (`citizen_vault` in `database/schema.sql`):**
   Actual complainant name, phone, email, address, and precise GPS stay isolated inside `citizen_vault` (protected with PostgreSQL Row Level Security). The live `grievances` table and Officer Queue only receive a random alias like **`ANON-4F92C1`**, never complainant names/numbers.
4. **GPS Coarsening to Taluka Centroid (`backend/app/services/geo_service.py`):**
   `resolve_location_with_privacy(..., hide_identity=True)` discards exact street GPS coordinates and snaps `geo_lat`/`geo_lng` to the district taluka center (`NANDED_TALUKA_CENTROIDS`), tagging `location_precision = "TALUKA_CENTROID"` instead of `"EXACT_CIVIC"`.
5. **GIS Map Aggregation (`GET /api/admin/hotspots` in `backend/app/routers/admin.py`):**
   When officers open the Nanded GIS map, routine civic issues (`identity_hiding = False` and `sensitive = False`) appear in `civic_pins`, whereas sensitive/identity-hiding cases are **never added to `civic_pins`** — they only increment the taluka's `sensitive_count` summary.
6. **Lock-Screen Safe WhatsApp / Outbox Notifications (`backend/app/services/notification_service.py`):**
   If submitted without contact info (`anonymous=True` and empty phone/email), external notifications are skipped (`SKIPPED_ANONYMOUS`). Even if contact info is present on an `identity_hiding = True` case, `build_safe_notification_body(...)` omits both department name and complaint summary — sending only: *"Nivaran Update: Ticket GRV-xxxx status is now 'In Review'. Open the Nivaran app securely to view details."* And `mask_contact(...)` masks recipients in the outbox table (`******3210`).
7. **PII-Free Public Langfuse Traces (`backend/app/services/observability.py`):**
   Every Langfuse child span and trace output passes through `scrub_dict_for_trace(...)`, which force-redacts keys like `full_name`, `citizen_name`, `phone`, `email`, `precise_address`, `precise_lat`, and `precise_lng` and scrubs strings before sending traces to Langfuse Cloud.

*(On top of privacy, Role-Based Access Control via `require_officer` returns `403 Forbidden` if any citizen token tries to read officer endpoints, and Node 3 hard-blocks `Auto-Resolved` on sensitive/identity-hiding categories.)*

---

## 8. How Nivaran Finds the Right Department for Each Complaint

Routing a messy real-world complaint (spoken in Marathi, Hindi, or broken English) to the exact responsible department uses a **two-step AI-assisted + deterministic lookup design** so the AI can't invent non-existent departments:

1. **Step 1 — Structured Classification Against the 30 Official Categories (`GeminiService.analyze_intake`):**
   - At intake, the backend loads all 30 official rows from `categories` (`grievance_category_master.csv`) and puts the exact catalog (`C001`–`C030`, category + subcategory) in the prompt to `gemini-2.5-flash` (`temperature=0.1`, strict JSON schema output).
   - If Gemini is offline, `_heuristic_intake` falls back cleanly to keyword matching across Marathi/Hindi/English civic terms (`_KEYWORD_CATEGORY_HINTS`).
   - Gemini returns `suggested_category_id` (e.g., `C003` for pipeline leak, `C017` for women safety), normalized English complaint text, and `confidence_score` (`0.0`–`1.0`).
   - **Human Check Before Finalizing:** The Citizen Confirmation Card shows the suggested category (`C003 — Water Supply (Pipeline Leakage)`), letting the citizen review or edit before confirming.
2. **Step 2 — Deterministic Department & Assignee Join (`Node 1` + `Node 3` + `Node 5`):**
   - **Never trusting an LLM for department IDs/webhooks:** Once `category_id` is confirmed, `node_1_intake_and_normalization` queries PostgreSQL:
     - `categories.category_id` → reads `responsible_department_id` (`D001`–`D020`), `default_assignee`, `sla_days`, `sensitive`, `identity_hiding`, and `auto_resolution_allowed`.
     - `departments.department_id` → reads `department_name`, jurisdiction scope, and `mock_webhook_id` (`MOCK-WEBHOOK-D001`–`MOCK-WEBHOOK-D020`).
   - **Uncertainty Safety Net:** If Gemini wasn't confident (`confidence_score < 0.85`), **Node 3 (`policy_gate.py`)** sets `status = "In Review"` (`LOW_CONFIDENCE_HOLD`), holding auto-closure so an officer verifies routing first.
   - **Manual Officer Override:** In the Officer Command Centre (`PATCH /api/grievances/{id}/assign`), officers can also reassign a ticket to another `department_id` or `assigned_officer` with a mandatory `HUMAN_OFFICER` audit log entry.

---

## 9. Key Files Quick Map

| Component | Where to Look |
| :--- | :--- |
| **Database Schema & `pgvector` RPCs** | [database/schema.sql](database/schema.sql) |
| **FastAPI Entry & Health** | [backend/app/main.py](backend/app/main.py) |
| **Database Repository (Postgres + CSV Fallback)** | [backend/app/db.py](backend/app/db.py) |
| **LangGraph 5-Node Pipeline** | [backend/app/agents/graph.py](backend/app/agents/graph.py) & [backend/app/agents/nodes/](backend/app/agents/nodes) |
| **JWT RBAC, PII Scrubber & Masking** | [backend/app/security.py](backend/app/security.py) |
| **EXIF Stripper, Geo Privacy, SLA, Audit, Webhooks, TTS** | [backend/app/services/](backend/app/services) |
| **Officer Command Centre (React + Leaflet)** | [admin-web/src/](admin-web/src) |
| **Citizen App (Expo Android & Web)** | [citizen-app/src/](citizen-app/src) & [citizen-app/App.tsx](citizen-app/App.tsx) |
| **Seeding & Live Verification Scripts** | [backend/scripts/seed_supabase.py](backend/scripts/seed_supabase.py), [backend/scripts/verify_live_stack.py](backend/scripts/verify_live_stack.py), [backend/scripts/verify_demo_scenarios.py](backend/scripts/verify_demo_scenarios.py) |
