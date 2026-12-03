# HackFusion 4.0 — Implementation Plan & Official Submission Checklist

> **Chosen Stack:**
> - **Citizen Mobile App:** React Native (Expo) — Android `.apk` + Web fallback
> - **Officer / Admin Web Dashboard:** React + Vite + TypeScript + Tailwind CSS + React-Leaflet
> - **Backend & Agents:** Python FastAPI + LangGraph
> - **Database, Vector Search & Storage:** Supabase (PostgreSQL + `pgvector` + Storage + Auth)
> - **AI, Vision, Audio & Voice:** Gemini API (`gemini-2.5-flash` for multimodal audio/vision/text intake & admin explanation + `gemini-embedding-2` 768-dim multimodal embeddings across text/audio/image) + ElevenLabs TTS (on-demand voice readout)
> - **Observability:** Langfuse (public trace URL per ticket)

---

## Part 1: Must-Have Checklist Given by the HackFusion 4.0 Team

Everything below comes directly from **`/problem-statement`** (Section H) and **`data/dataset_Guide.pdf`** (Sections 5, 7, 8). **Every single box must be checked before final submission.**

### A. Official Submission Deliverables (Section H + `dataset_Guide.pdf` §8)
- [x] **GitHub Repository** with clean, modular code and a comprehensive **`README.md`** documenting your mock APIs and architecture.
- [x] **Working Chat-Based Citizen Submission & Tracking Interface** (text + voice + Marathi/Hindi/English + confirmation gate + dispute/reopen).
- [x] **Working Officer / Admin Dashboard** showing:
  - Ticket queue with **AI summary**, **sentiment**, **confidence score**, and **policy-gate reason**
  - **Duplicate incident groups** (reviewable clusters without deleting individual tickets)
  - **SLA breach & proactive escalation alerts**
  - **`AI_SYSTEM` audit logs** & mock work-order/webhook dispatches
- [x] **Public Observability Trace Link** (Langfuse / LangSmith) showing live, PII-free Chain-of-Thought traces.
- [ ] **2–5 Minute Demo Walkthrough Video** covering the **3 mandatory demo scenarios** (below).

### B. The 3 Mandatory Demo Scenarios (`dataset_Guide.pdf` §7)
- [x] **Scenario 1 — Routine Case (Automated Workflow):** e.g., pothole / broken streetlight / missed garbage pickup (`auto_resolution_allowed = True`, high confidence) → auto-routed, work-order/webhook fired, `AI_SYSTEM` logged, citizen can confirm or dispute (dispute automatically reopens ticket).
- [x] **Scenario 2 — Sensitive Case (Human Review Only):** e.g., `C017` women safety, `C018` child safety, `C010` live electrical wire, `C026` threat, or `C030` confidential medical (`sensitive = True`, `identity_hiding = True`, `auto_resolution_allowed = False`) → policy gate blocks auto-close, identity masked (`ANON-xxxx`), EXIF/precise GPS stripped, routed exclusively to `HUMAN_OFFICER`.
- [x] **Scenario 3 — Duplicate or Likely-SLA-Breach Scenario:** Multiple citizens submit similar complaints in the same locality/window OR a ticket shows high predicted SLA breach risk → system creates a reviewable duplicate group / escalation alert **while preserving every individual `grievance_id`**.

### C. Mandatory Safety, Policy & Observability Rules (`dataset_Guide.pdf` §5 & §7)
- [x] **Never auto-close a sensitive grievance.**
- [x] **Read `sensitive` & `identity_hiding` dynamically from `grievance_category_master.csv`** (do not hard-code category IDs).
- [x] **Never automatically reject a grievance or determine legal liability.**
- [x] **Keep human review** for sensitive, uncertain, or low-confidence cases.
- [x] **Never silently merge duplicates** — every grievance keeps its own reference ID and status history.
- [x] **Treat AI summaries, risk scores, retrieved RAG cases, and image checks as recommendations, not verified facts** (display disclaimers in UI).
- [x] **Do not expose personal identifiers or precise complainant locations** in public dashboards or Langfuse traces (scrub PII & strip photo EXIF GPS when `identity_hiding = True`).
- [x] **Mandatory `AI_SYSTEM` actor logging:** Every automated action logs actor (`AI_SYSTEM`), timestamp, model/agent name, confidence, tool/action, affected record, and policy rule.
- [x] **Observability trace contents:** Agent hand-offs, tool calls, retrieved case IDs (`GRV-xxxxx`), structured outputs, confidence values, policy-gate outcomes, timestamps, and concise policy reasons (no private raw model reasoning or PII).

### D. Round 1 (Elimination) Checklist (Before Submission Deadline)
- [ ] Team registered on [hackfusion.in](https://hackfusion.in/) (`3–4` members; check portal cutoff vs. Dec 9 target).
- [ ] **Project Abstract** (`150–3,000` characters) submitted.
- [ ] **6-Slide PPT** (using the [official template](https://docs.google.com/presentation/d/1B4rz5M5U-V7qcySXisUqlYIv3D__50-gkGkBehU4xgg/edit?usp=sharing), max 6 slides, diagrams/bullets instead of paragraphs) exported as **PDF**, uploaded to Google Drive with **"Anyone with the link can view"**, link submitted.
- [ ] *(Optional)* Short demo/concept video Drive link attached if MVP preview is ready.

---

## Part 2: Target Architecture & Folder Layout

```text
Hackfusion/
├── data/                         # Official 3 CSVs + dataset_Guide.pdf (already added)
├── database/
│   └── schema.sql                # Supabase PostgreSQL + pgvector schema (needs GPS columns added in Phase 1)
├── backend/                      # Python FastAPI + LangGraph + Langfuse + ElevenLabs
│   ├── app/
│   │   ├── main.py               # FastAPI app, CORS, health, WebSocket/SSE
│   │   ├── config.py             # Env settings (Supabase, Gemini, ElevenLabs, Langfuse)
│   │   ├── db.py                 # Postgres pool + Supabase Storage client + hash-chain audit helper
│   │   ├── security.py           # JWT auth, RBAC, PII scrubber, EXIF GPS stripper (Pillow)
│   │   ├── schemas.py            # Pydantic request/response & draft confirmation schemas
│   │   ├── services/
│   │   │   ├── gemini_service.py # Multilingual intake (text/audio/image) + embeddings + admin explanation
│   │   │   ├── tts_service.py    # ElevenLabs on-demand TTS endpoint
│   │   │   ├── sla_service.py    # Historical breach stats + due date + proactive risk scorer
│   │   │   └── webhook_service.py# Mock work-order dispatcher (MOCK-WEBHOOK-D001..D020) + outbox
│   │   ├── agents/
│   │   │   └── graph.py          # LangGraph 5-node pipeline + Langfuse callbacks
│   │   └── routers/
│   │       ├── categories.py     # GET /api/categories, GET /api/departments
│   │       ├── grievances.py     # Draft intake, confirm POST, track GET, assign/status PATCH, dispute POST
│   │       ├── admin.py          # Queue, duplicate groups, SLA alerts, GIS hotspot stats, audit logs
│   │       └── media.py          # Photo upload (EXIF sanitized) + TTS audio endpoint
│   └── scripts/
│       └── seed_supabase.py      # Loads 30 categories, 20 depts, 800 historical rows + 768-d embeddings
├── admin-web/                    # React + Vite + TypeScript + Tailwind + React-Leaflet
│   └── src/
│       ├── pages/QueuePage.tsx   # Main queue with AI explanation, confidence, policy-gate badge
│       ├── pages/DuplicatesPage.tsx # Review & confirm/dismiss duplicate clusters
│       ├── pages/SlaAlertsPage.tsx  # Pre-breach escalation warnings & work-orders
│       ├── pages/HotspotMapPage.tsx # 16-taluka Nanded React-Leaflet GIS map (bonus)
│       └── pages/AuditLogsPage.tsx  # Hash-chained AI_SYSTEM log + Langfuse trace links
└── citizen-app/                  # React Native (Expo) — Android APK + Web fallback
    └── src/
        ├── screens/ChatIntakeScreen.tsx   # Marathi/Hindi/English chat + mic + photo/GPS + draft confirm
        ├── screens/MyTicketsScreen.tsx    # Live status tracking + ElevenLabs TTS readout
        └── screens/TicketDetailScreen.tsx # Resolution feedback + Confirm / Dispute (auto-reopen)
```

---

## Part 3: Step-by-Step Implementation Plan

### Phase 1: Database, Seeding & Security Foundation (Day 1)
1. **Update `database/schema.sql` for GPS Privacy Support:**
   - Add `geo_lat DOUBLE PRECISION`, `geo_lng DOUBLE PRECISION`, and `location_precision TEXT` (`EXACT_CIVIC` vs `TALUKA_CENTROID`) to `grievances`, plus `precise_lat`/`precise_lng` inside `citizen_vault` only.
2. **Run Schema in Supabase & Configure Storage:**
   - Execute `database/schema.sql` in Supabase SQL Editor and create the private `grievance-attachments` bucket.
3. **Build `backend/scripts/seed_supabase.py`:**
   - Load `department_directory.csv` (20 rows) → `categories` (`grievance_category_master.csv`, 30 rows) → `mock_grievance_history.csv` (800 rows using `utf-8-sig`, mapping empty `resolution_date` to `NULL`).
   - Generate 768-dim **`gemini-embedding-2`** multimodal embeddings for all 800 `complaint_text` rows (batched, resumable) and populate `historical_grievances.embedding`.
   - Pre-compute historical SLA breach rates per `(category_id, department_id, taluka)` for fast runtime SLA risk scoring.

### Phase 2: FastAPI Core APIs, Security & TTS (Day 2)
1. **Auth, RBAC & PII Protection (`security.py`):**
   - JWT verification (Citizen vs. Officer/Admin roles).
   - Regex/pattern PII scrubber (`phone`, `email`, names) before sending text to Gemini or Langfuse.
   - Image upload handler (`Pillow`): strips EXIF GPS tags when `identity_hiding = True` or Anonymous Mode is enabled; resolves exact GPS to the nearest Nanded `broad_location_taluka` + `locality` (using a static lookup of the 16 Nanded taluka centroids/bounds).
2. **Core REST Endpoints (`dataset_Guide.pdf` §6 + Extensions):**
   - `GET /api/categories` & `GET /api/departments`
   - `GET /api/grievances/history`
   - `POST /api/grievances/intake-draft` (accepts text, optional audio clip, optional photo + GPS/taluka; returns structured draft + missing details for citizen confirmation — **does not create ticket yet**)
   - `POST /api/grievances` (citizen confirms draft → runs full LangGraph pipeline, persists `citizen_vault` + `grievances` + `work_orders` + `audit_logs`)
   - `GET /api/grievances/{id}` & `GET /api/grievances/my`
   - `PATCH /api/grievances/{id}/assign` & `PATCH /api/grievances/{id}/status`
   - `POST /api/grievances/{id}/dispute` (automatically sets status to `Disputed` / `In Review`, increments `dispute_count`, forces `HUMAN_OFFICER`, logs audit entry)
   - `POST /api/work-orders` & `GET /api/audit-logs`
   - `POST /api/tts` (ElevenLabs on-demand MP3 audio for ticket confirmations & status summaries)

### Phase 3: LangGraph Multi-Agent Pipeline & Langfuse Observability (Day 3)
Build a **5-node LangGraph state machine** traced end-to-end with **Langfuse** (producing a shareable public `langfuse_trace_url` stored right on each grievance row):
1. **Node 1 — `intake_and_vision_node` (Gemini API):**
   - Detects language (`mr` / `hi` / `en`), transcribes audio if present, translates complaint into English, evaluates attached image (*labeled as AI recommendation only*), extracts structured category guess, sentiment, urgency, and `confidence_score`.
2. **Node 2 — `rag_and_duplicate_node` (`pgvector` + `gemini-embedding-2`):**
   - Embeds the incoming citizen complaint **multimodally (text + audio + image)** into the unified 768-dim vector space alongside the English-translated text.
   - Calls `match_historical_grievances` (top-5 past cases from the 800 rows as supporting evidence).
   - Calls `match_live_grievances` (checks active tickets in same `taluka` within `14` days with cosine similarity `>= 0.82`) → creates/attaches `duplicate_groups` suggestion **without merging or dropping any ticket**.
3. **Node 3 — `policy_gate_node` (100% Deterministic Python + SQL):**
   - Queries `categories` table dynamically (`sensitive`, `identity_hiding`, `auto_resolution_allowed`).
   - Hard-enforces: if `sensitive` OR `identity_hiding` OR `not auto_resolution_allowed` OR `confidence < 0.85` OR `duplicate_candidate`, sets `human_review_required = True`, `ai_auto_closed = False`, masks PII (`ANON-xxxx`), and forces taluka-level coordinates.
   - Generates holistic priority (`LOW`/`MEDIUM`/`HIGH`/`CRITICAL`) factoring severity, sensitivity, and affected-group size.
4. **Node 4 — `sla_predictor_node` (Deterministic + Historical Stats):**
   - Computes `due_at = created_at + sla_days`, calculates `sla_risk_score` using historical breach rates for that category/department/taluka from the 800 CSV rows, and sets `sla_alert_status` (`AT_RISK` / `ESCALATED` when high risk).
5. **Node 5 — `action_and_explain_node` (Gemini Explanation + Tools):**
   - Generates plain-English **`ai_explanation`** for the Officer Admin Panel (issue summary, why department was selected, retrieved precedent IDs, policy-gate decision, recommended next steps).
   - Dispatches mock work-order (`MOCK-WEBHOOK-Dxxx`), queues simulated email/WhatsApp outbox notification, and writes hash-chained **`AI_SYSTEM` audit log** entries.

### Phase 4: Officer / Admin Web Dashboard (Days 4–5)
Build `admin-web/` in **React + Vite + TypeScript + Tailwind + React-Leaflet**:
- **Live Queue View:** Filter by department, priority, status, `sensitive` flag, or `sla_alert_status`; live updates via polling/Supabase Realtime.
- **Grievance Detail Drawer:** Shows anonymized alias (or officer-authorized PII for approved human queue), **AI Summary & Plain-English Explanation**, **Sentiment & Confidence meter**, **Policy-Gate Reason badge**, **Retrieved RAG Precedents (`GRV-xxxxx`)**, **AI Photo Assessment (with verification disclaimer)**, and **1-click Public Langfuse Trace Link**.
- **Duplicate Cluster Review Tab:** View suggested incident groups, inspect all linked individual tickets, Confirm/Dismiss cluster (individual IDs always remain intact).
- **SLA & Escalation Watchdog Tab:** Highlights `AT_RISK` / `BREACHED` tickets, historical dept delay benchmarks, and simulated webhook/work-order payloads.
- **16-Taluka Nanded GIS Hotspot Map (`React-Leaflet`):** Plots civic hotspots across Nanded district; sensitive/identity-hiding cases are aggregated strictly at taluka centroid level (never pinpoint home addresses).
- **Tamper-Evident `AI_SYSTEM` Audit Log Tab:** Full chronological table with hash verification badge.

### Phase 5: Citizen App in Expo React Native (Days 5–6)
Build `citizen-app/` in **React Native (Expo)** (runs on Android via Expo Go / EAS `.apk` AND runs in browser via Expo Web as a backup):
- **Multilingual Conversational Intake:** Language toggle (`English`, `मराठी`, `हिन्दी`), chat input, mic audio capture (`expo-av` → Gemini native audio intake), photo picker + optional GPS auto-tag (`expo-location`) + manual Nanded Taluka/Locality selector (for testing any taluka during demo), and **"Submit Anonymously"** toggle.
- **Draft Confirmation Card:** Displays AI-extracted category, location, urgency, and missing details before final submission — citizen taps **Confirm & Submit** or edits details.
- **Ticket Tracker + ElevenLabs TTS:** Live status timeline, **"Listen" button** playing ElevenLabs TTS audio summary, and **Confirm Resolution / Dispute & Reopen** actions when marked resolved.

### Phase 6: End-to-End Verification, Round 1 PPT & Demo Video (Day 7)
1. **Verify All 3 Mandatory Demo Scenarios** against live Supabase + Langfuse:
   - Routine pothole/water case → auto-routed + work-order + dispute reopen test.
   - Sensitive women/child/wire safety case (`C017`/`C018`/`C010`) with photo + GPS → EXIF/GPS scrubbed, identity masked (`ANON-xxxx`), auto-close hard-blocked, human review required.
   - Duplicate/SLA-risk case → grouped into cluster while keeping separate ticket IDs + SLA escalation alert triggered.
2. **Audit Langfuse Traces:** Verify every public trace link loads cleanly and contains **zero PII**.
3. **Update GitHub `README.md`:** Document full architecture diagram, Supabase setup, environment variables, and all REST API endpoints.
4. **Finalize Round 1 PPT (6 slides max, PDF on Google Drive) + Record 2–5 min Demo Video.**

---

## Part 4: Build Progress Tracker & Delivered Capabilities
- [x] Official datasets & `dataset_Guide.pdf` integrated (`data/` — 30 categories, 20 depts, 800 historical rows)
- [x] `.gitignore`, `.env.example`, and `database/schema.sql` deployed with `pgvector` HNSW indexes, RLS `citizen_vault`, and SQL similarity RPCs
- [x] `backend/` complete: FastAPI, 5-node LangGraph StateGraph, Gemini 2.5 Flash intake + `gemini-embedding-2` (768d) RAG, deterministic Policy Gate, SLA Watchdog, SHA-256 Audit Ledger, async non-blocking Langfuse tracing, ElevenLabs TTS, Twilio/WhatsApp Outreach & Voice Calling DTMF webhook, Analytics Engine & grounded Command Assistant (`19/19 pytest` passing)
- [x] `admin-web/` complete: Blue & White (`#f2f6fc` / `#2563eb`) Officer Command Centre with dual-Lenis smooth scrolling, custom sky-blue scrollbars, hover-stable SVG Analytics Infographics, ChatGPT-style Command Assistant, WhatsApp & Autonomous Calling Hub, Full Ticket Dossiers, Duplicate Cluster review, 16-Taluka GIS Map, Teams/Officers & Plain-English Guide (`tsc -b && vite build` passing)
- [x] `citizen-app/` complete: Matching Blue & White Expo SDK 58 Android & Web app (`expo-audio`, `expo-location`, `expo-image-picker`, Marathi/Hindi/English UI, ElevenLabs TTS playback, 15s live Command Centre sync, EAS Android `.apk` pipeline passing)
- [x] Live production deployment active at `https://nivaran.3.27.224.177.sslip.io` via Docker Compose + Caddy HTTPS (`README.md`, `architecture.md`, `engineering.md`, `datasets.md` finalized)
