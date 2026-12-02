# Nivaran — Agentic AI for Intelligent Grievance Redressal

[![HackFusion 4.0](https://img.shields.io/badge/HackFusion%204.0-Agentic%20AI%20Track-55FF55?style=flat-square&logo=github)](https://hackfusion.in/)
[![Backend](https://img.shields.io/badge/Backend-FastAPI%20%2B%20LangGraph-009688?style=flat-square&logo=fastapi)](https://fastapi.tiangolo.com/)
[![Database](https://img.shields.io/badge/Database-Supabase%20PostgreSQL%20%2B%20pgvector-3ECF8E?style=flat-square&logo=supabase)](https://supabase.com/)
[![AI](https://img.shields.io/badge/AI-Gemini%202.5%20Flash%20%2B%20Embedding%202-4285F4?style=flat-square&logo=google)](https://ai.google.dev/)
[![Frontend](https://img.shields.io/badge/Frontend-React%20%2B%20Expo%20React%20Native-61DAFB?style=flat-square&logo=react)](https://react.dev/)
[![Observability](https://img.shields.io/badge/Observability-Langfuse%20Traces-FFAA00?style=flat-square)](https://langfuse.com/)

> **HackFusion 4.0 Official Problem Statement:** Transform a traditional submit-and-wait civic grievance portal into an autonomous, policy-safe, proactive, multi-agent redressal ecosystem — featuring multilingual voice/text intake, RAG case memory, privacy-preserving identity isolation, duplicate clustering without silent drops, proactive SLA escalation, and end-to-end Chain-of-Thought observability.

---

## Table of Contents
1. [Executive Overview](#executive-overview)
2. [System Architecture](#system-architecture)
3. [Safety, Privacy & Policy Guardrails](#safety-privacy--policy-guardrails)
4. [Dataset Schema & Relational Model](#dataset-schema--relational-model)
5. [Mock Backend REST API Reference](#mock-backend-rest-api-reference)
6. [Repository Structure](#repository-structure)
7. [Quickstart & Local Development](#quickstart--local-development)
8. [The 3 Mandatory Demo Scenarios](#the-3-mandatory-demo-scenarios)
9. [Observability & Auditability](#observability--auditability)

---

## Executive Overview

Traditional grievance portals force citizens to navigate rigid English forms and wait with zero visibility, while human officers struggle with unstructured complaints, duplicate reports, missed SLA deadlines, and high-risk sensitive cases.

**This platform replaces the static complaint box with two connected apps powered by one policy-enforced Agentic AI backend:**

- **Citizen Mobile App (`citizen-app/`, React Native Expo — Android APK + Web):**
  - Conversational complaint intake in **Marathi, Hindi, and English** via text, native voice recording (`gemini-2.5-flash` speech-to-text + translation), and optional geo-tagged photo upload.
  - Mandatory **Citizen Confirmation Gate** showing extracted category, urgency, location, and missing details before submission.
  - On-demand **ElevenLabs TTS** audio readout for accessibility, real-time status tracking, and a **Confirm / Dispute Resolution** loop (disputes automatically reopen tickets for human review).
- **Officer / Admin Dashboard (`admin-web/`, React + Vite + TypeScript + Tailwind + React-Leaflet):**
  - Prioritized queue displaying AI summary, plain-English **AI Admin Explanation**, sentiment, confidence score, policy-gate reasoning, and top-$k$ retrieved historical precedents (`GRV-xxxxx`).
  - **Duplicate Incident Cluster Manager** and **Proactive SLA Breach / Escalation Console**.
  - **16-Taluka Nanded GIS Hotspot Map** (with taluka-level aggregation for `identity_hiding` cases).
  - Tamper-evident **`AI_SYSTEM` Audit Log** with one-click links to live public **Langfuse** traces.

---

## System Architecture

```mermaid
flowchart LR
    subgraph Clients
        C["Citizen App (Expo Android / Web)"]
        A["Officer / Admin Web (React + Leaflet)"]
    end

    subgraph Backend["FastAPI Backend (Python)"]
        API["REST API + Auth/RBAC + PII Scrubber + EXIF Stripper"]
        subgraph LG["LangGraph 5-Node Agent Pipeline"]
            N1["1. Intake & Vision (Gemini 2.5 Flash)"]
            N2["2. Cross-Modal RAG & Dedup (Gemini Embedding 2 + pgvector)"]
            N3["3. Deterministic Policy Gate (Category Master SQL)"]
            N4["4. Proactive SLA Watchdog (Due Date + Breach Risk)"]
            N5["5. Action, Work-Order & Admin Explanation"]
            N1 --> N2 --> N3 --> N4 --> N5
        end
        TTS["ElevenLabs TTS Service"]
        WH["Mock Webhook Dispatcher (MOCK-WEBHOOK-D001..D020)"]
    end

    subgraph Data["Supabase Platform"]
        PG[("PostgreSQL + pgvector (768d HNSW)")]
        V[("RLS-Locked PII Vault (citizen_vault)")]
        ST["Supabase Storage (Sanitized Photos)"]
    end

    LF["Langfuse Public Trace Observability"]

    C <-->|HTTPS + JWT| API
    A <-->|HTTPS + JWT| API
    API --> LG
    API --> TTS
    N5 --> WH
    LG <--> PG
    API <--> V
    API <--> ST
    LG -->|PII-Free Traces| LF
```

---

## Safety, Privacy & Policy Guardrails

Every rule from `data/dataset_Guide.pdf` is enforced deterministically in backend code and PostgreSQL — **never** left to LLM prompt compliance alone:

1. **Dynamic Category Master Source of Truth:** Policy flags (`sensitive`, `identity_hiding`, `auto_resolution_allowed`, `sla_days`, `default_priority`) are read at runtime from the seeded `categories` table (`grievance_category_master.csv`). No category IDs are hard-coded.
2. **Hard Human-Review Lock for Sensitive Cases:** Any grievance matched to a category with `sensitive = true`, `identity_hiding = true`, or `auto_resolution_allowed = false` (such as `C010`, `C017`, `C018`, `C026`, `C030`), or below the confidence threshold (`0.85`), is **hard-blocked from auto-closure** and routed to `HUMAN_OFFICER`.
3. **Zero Silent Rejections or Merges:** AI never rejects a complaint or determines legal liability. Duplicate detection groups related tickets into `duplicate_groups` for officer review while **preserving every individual `grievance_id` and status timeline**.
4. **PII Isolation (`citizen_vault`) & EXIF Stripping:** Complainant identifiers (`full_name`, `phone`, `email`, `precise_address`) live exclusively in an RLS-protected `citizen_vault` table. RAG vectors contain anonymized text only. When `identity_hiding = true` or anonymous mode is selected, image EXIF GPS metadata is stripped via Pillow, coordinates are coarsened to `TALUKA_CENTROID`, and PII is scrubbed before Gemini or Langfuse calls.
5. **Advisory AI Disclaimers:** AI summaries, retrieved RAG precedents, SLA risk scores, and uploaded photo assessments are explicitly surfaced in the UI as **recommendations, not verified facts**.

---

## Dataset Schema & Relational Model

The database (`database/schema.sql`) preserves all official synthetic dataset IDs and join keys across the 3 supplied CSVs in `data/`:

| Table / Source CSV | Rows | Role in System | Join Keys |
| :--- | :---: | :--- | :--- |
| `categories` (`grievance_category_master.csv`) | `30` | Policy source of truth (`sla_days`, `sensitive`, `identity_hiding`, `auto_resolution_allowed`) | `responsible_department_id` → `departments.department_id` |
| `departments` (`department_directory.csv`) | `20` | Nanded 16-taluka jurisdiction routing & `MOCK-WEBHOOK-D001..D020` | PK `department_id` |
| `historical_grievances` (`mock_grievance_history.csv`) | `800` | `VECTOR(768)` `pgvector` RAG case memory & historical SLA delay baselines | `category_id` → `categories`, `department_id` → `departments` |
| `citizen_vault` | Dynamic | RLS-locked complainant PII & `ANON-xxxx` aliases | Referenced by `grievances.vault_id` |
| `grievances` | Dynamic | Live tickets with AI explanation, confidence, SLA risk, Langfuse trace URL, & vector | `category_id`, `department_id`, `duplicate_group_id` |
| `duplicate_groups` | Dynamic | Suggested/confirmed incident clusters linking multiple `grievance_id`s | `category_id` |
| `work_orders` | Dynamic | Simulated department work-orders & `MOCK-WEBHOOK-Dxxx` payloads | `grievance_id`, `department_id` |
| `audit_logs` | Dynamic | Hash-chained (`prev_hash` → `entry_hash`) `AI_SYSTEM`, `HUMAN_OFFICER`, & `CITIZEN` trail | `grievance_id` |
| `notifications_outbox` | Dynamic | Simulated Email / WhatsApp / Push dispatches | `grievance_id` |

---

## Mock Backend REST API Reference

No external CMS is provided by HackFusion; `backend/` implements the full custom REST API & database layer:

| Method & Endpoint | Role / Access | Description |
| :--- | :--- | :--- |
| `GET /api/health` | Public | Health check for backend, Postgres, and vector index |
| `GET /api/categories` | Citizen / Officer | List all 30 policy categories and SLA/safety flags |
| `GET /api/departments` | Citizen / Officer | List all 20 departments and mock webhook mappings |
| `GET /api/grievances/history` | Officer | Search/filter the 800 seeded historical grievances |
| `POST /api/grievances/intake-draft` | Citizen | Multimodal intake (text + optional voice audio + optional photo/GPS); returns structured draft for confirmation |
| `POST /api/grievances` | Citizen | Confirms draft, runs full LangGraph pipeline, persists ticket + work-order + `AI_SYSTEM` audit log |
| `GET /api/grievances/my` | Citizen | Retrieve the authenticated citizen's own tickets & statuses |
| `GET /api/grievances/{id}` | Citizen (owner) / Officer | Ticket details, status timeline, AI advisory card, and public trace link |
| `PATCH /api/grievances/{id}/assign` | Officer | Reassign department or duty officer with audit record |
| `PATCH /api/grievances/{id}/status` | Officer | Update ticket status/resolution with mandatory audit record |
| `POST /api/grievances/{id}/dispute` | Citizen | Confirm or dispute a resolution; disputes auto-reopen the ticket (`Disputed` → human review) |
| `POST /api/work-orders` | Officer / `AI_SYSTEM` | Create a mock department work-order and log simulated webhook dispatch |
| `GET /api/admin/queue` | Officer | Prioritized officer queue with AI summary, sentiment, confidence, policy-gate reason & SLA alerts |
| `GET /api/admin/duplicates` | Officer | View & confirm/dismiss duplicate incident clusters |
| `PATCH /api/admin/duplicates/{group_id}` | Officer | Confirm or dismiss a suggested duplicate group |
| `GET /api/admin/hotspots` | Officer | 16-taluka Nanded GIS aggregation (privacy-masked for sensitive cases) |
| `GET /api/audit-logs` | Officer | Inspect hash-chained `AI_SYSTEM` and human action logs |
| `POST /api/tts` | Citizen | On-demand ElevenLabs TTS MP3 generation for accessibility playback |

---

## Repository Structure

```text
Hackfusion/
├── data/                         # Official synthetic CSV datasets & dataset_Guide.pdf
├── database/
│   └── schema.sql                # Supabase PostgreSQL + pgvector schema & RPCs
├── backend/                      # Python FastAPI + LangGraph + Langfuse + ElevenLabs
│   ├── app/                      # API routers, LangGraph 5-node pipeline, security & services
│   ├── scripts/                  # Live seeding & end-to-end verification scripts
│   ├── tests/                    # Automated policy-gate, privacy, dedup & lifecycle pytest suite
│   └── Dockerfile                # Production uv + FastAPI container
├── admin-web/                    # React + Vite + TypeScript + Tailwind + React-Leaflet
│   └── Dockerfile                # Multi-stage Vite + Nginx container
├── citizen-app/                  # React Native (Expo) Android APK & Web fallback
├── docker-compose.yml            # Reproducible local / AWS EC2 container orchestration
├── .env.example                  # Required environment configuration template
├── engineering.md                # Architecture & engineering decision record
├── IMPLEMENTATION_PLAN.md        # Step-by-step build roadmap & submission checklist
├── datasets.md                   # Plain-language dataset analysis & schema guide
└── harness.md                    # Autonomous 60-commit execution harness
```

---

## Quickstart & Local Development

### Prerequisites
- **Python 3.11+** (with `uv` or `pip`)
- **Node.js 20+** and `npm`
- **Supabase** project (with `pgvector` enabled and private `grievance-attachments` Storage bucket)
- API Keys: **Google Gemini**, **ElevenLabs**, and **Langfuse**

### 1. Environment & Database Setup
```bash
cp .env.example .env
# Fill in DATABASE_URL, SUPABASE_*, GEMINI_API_KEY, ELEVENLABS_API_KEY, LANGFUSE_*
```
Run [`database/schema.sql`](database/schema.sql) inside the **Supabase SQL Editor**.

### 2. Seed Official CSVs & 800 `pgvector` Embeddings
```bash
cd backend
uv sync
uv run python scripts/seed_supabase.py
```

### 3. Run the FastAPI Backend
```bash
cd backend
uv run uvicorn app.main:app --reload --port 8000
# Swagger API docs available at http://localhost:8000/docs
```

### 4. Run the Officer / Admin Web Dashboard
```bash
cd admin-web
npm install
npm run dev
```

### 5. Run the Citizen Mobile App (Expo Android / Web)
```bash
cd citizen-app
npm install
npx expo start
# Web export check: npx expo export --platform web
```

### 6. Container / AWS EC2 Deployment & Android `.apk` Build
```bash
# Run FastAPI backend (:8000) + Officer Command Centre (:5173) via Docker
docker compose up -d --build
```
- **AWS EC2 Deployment:** Configure a reverse proxy with HTTPS (Caddy or Nginx + Let's Encrypt) in front of ports `8000` / `5173`, rebuild `admin-web` with `VITE_API_BASE_URL=https://<your-domain>`, and include your frontend origin(s) in `ALLOWED_ORIGINS` inside `.env`.
- **Android `.apk` Build:** With `EXPO_PUBLIC_API_URL=https://<your-domain>` configured, run `npx eas build -p android --profile preview` inside `citizen-app/` to produce a standalone installable Android `.apk` (HTTPS is required on modern Android unless cleartext traffic is explicitly enabled).

### 7. Live Verification & Automated Tests
```bash
# Unit test suite (policy gates, privacy scrubbing, EXIF removal, duplicate clustering, dispute reopening)
cd backend && uv run pytest -v

# Live Supabase + pgvector + Storage + Gemini + ElevenLabs + Langfuse connectivity check
cd backend && uv run python scripts/verify_live_stack.py

# Live end-to-end verification of all 3 mandatory demo scenarios
cd backend && uv run python scripts/verify_demo_scenarios.py

# Frontend build & Citizen App TypeScript verification
cd admin-web && npm run build
cd citizen-app && npx tsc --noEmit
```

**Verified Live Stack Status:**
- **Supabase Database & Vector Index:** Seeded all `20` departments, `30` categories, and `800` historical grievances with 768-dim `gemini-embedding-2` vectors (`pgvector` HNSW), plus private Storage bucket `grievance-attachments`.
- **Live Scenario Smoke Results:**
  - *Scenario 1 (Marathi Routine `C001`):* Gemini Marathi intake, citizen confirmation gate, top-5 historical RAG retrieval, automated resolution (`Auto-Resolved`), live ElevenLabs MP3 playback, and `Disputed` reopening verified.
  - *Scenario 2 (Sensitive `C017`):* JPEG EXIF GPS stripped prior to private Supabase Storage upload, coordinates snapped to `TALUKA_CENTROID`, auto-close hard-blocked (`In Review`), and citizen PII redacted from AI/trace payloads.
  - *Scenario 3 (Duplicate Cluster + SLA):* Two `C003` reports linked in `duplicate_groups` with both `grievance_id`s preserved (`no silent drops`), `AT_RISK` SLA alert surfaced, and SHA-256 `audit_logs` chain verified.

---

## The 3 Mandatory Demo Scenarios

1. **Routine Civic Case (`auto_resolution_allowed = true`):**
   - Submit a pothole / street light / waste complaint via Marathi/Hindi/English voice or text + photo → confirm structured draft → system classifies via Category Master, attaches RAG precedents, creates mock work-order (`MOCK-WEBHOOK-Dxxx`), logs `AI_SYSTEM`, and demonstrates **Citizen Dispute** automatically reopening the ticket.
2. **Sensitive / Identity-Hiding Case (`sensitive = true`, `identity_hiding = true`):**
   - Submit a `C017` (women's safety), `C018` (child safety), `C010` (live wire hazard), `C026` (threat), or `C030` (confidential medical) grievance → system strips photo EXIF GPS, snaps location to taluka centroid, masks identity (`ANON-xxxx`), **hard-blocks auto-closure**, routes to `HUMAN_OFFICER`, and verifies zero PII in the Langfuse trace.
3. **Duplicate Cluster & Proactive SLA Breach Alert:**
   - Submit repeated similar complaints in the same taluka/time window (and inspect a high-breach-risk category) → system suggests a reviewable duplicate group **without deleting individual `grievance_id`s** and triggers a pre-breach `AT_RISK` / `ESCALATED` alert on the Officer Dashboard.

---

## Observability & Auditability

- **Langfuse Traces:** Every submission records `langfuse_trace_id` and a public `langfuse_trace_url` showing exact LangGraph node hand-offs (`node_1_intake_and_normalization` → `node_2_rag_and_duplicate_clustering` → `node_3_deterministic_policy_gate` → `node_4_proactive_sla_watchdog` → `node_5_action_and_admin_explanation`), top-$k$ `GRV-xxxxx` case IDs retrieved, confidence scores, policy-gate outcomes, and mock webhook results — with all personal data redacted prior to logging.
- **How to Inspect Traces Live:** Open the **Ticket Drawer** in `admin-web` (or **Ticket Detail** in `citizen-app`) and click **Open Public Langfuse Trace**, or inspect traces generated by `verify_demo_scenarios.py` directly on Langfuse Cloud without requiring login (`set_current_trace_as_public()`).
- **Hash-Chained Audit Log:** Every state transition in PostgreSQL verifies `prev_hash` → `entry_hash` (`GET /api/audit-logs`) across `AI_SYSTEM`, `HUMAN_OFFICER`, and `CITIZEN` actors.
