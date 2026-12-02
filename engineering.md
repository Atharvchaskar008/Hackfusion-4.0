# Engineering Decisions & Architecture Record (`engineering.md`)

This document records all **major engineering decisions** made for the **HackFusion 4.0 — Agentic AI for Intelligent Grievance Redressal** build, the reasoning behind each choice, and the **remaining decisions required from you** before/during execution.

---

## Part 1: Major Engineering Decisions Already Made

### 1. Product & Frontend Stack
- **Citizen Mobile App — React Native (Expo):**
  - Chosen to stay within a unified **React / TypeScript** stack while producing a standalone **Android `.apk`** (for real-device citizen accessibility) and an **Expo Web fallback** (for guaranteed browser demo resilience).
- **Officer / Admin Web Dashboard — React + Vite + TypeScript + Tailwind CSS + React-Leaflet:**
  - Chosen for fast UI iteration, strict TypeScript API contracts, and a zero-API-key interactive **16-taluka Nanded GIS Hotspot Map** using OpenStreetMap + React-Leaflet.

### 2. Backend & Agent Orchestration
- **Backend Framework — Python FastAPI:**
  - Chosen over Node.js because the AI/ML ecosystem (**Google GenAI SDK, LangGraph, Langfuse, Pillow, Pydantic, CSV/pandas**) is Python-first, and FastAPI generates OpenAPI/Swagger documentation automatically for the hackathon README and judging.
- **Agent Architecture — LangGraph 5-Node State Machine (Not an Unbounded "Army of Agents"):**
  - Explicitly rejected spawning 10+ autonomous chatting agents (which causes high latency, unpredictable demo behavior, and noisy traces).
  - Adopted a crisp **5-node LangGraph pipeline**:
    1. `intake_and_vision_node` (Multilingual + Audio + Image understanding)
    2. `rag_and_duplicate_node` (Cross-modal `pgvector` retrieval & clustering)
    3. `policy_gate_node` (100% deterministic SQL rulebook check)
    4. `sla_predictor_node` (Historical breach risk & deadline computation)
    5. `action_and_explain_node` (Admin explanation + work-order/webhook + `AI_SYSTEM` audit log)

### 3. Database, Vector Search & Security Architecture
- **Database Shift — Supabase (PostgreSQL + `pgvector` + Storage + Auth) Instead of Firebase Firestore or Blockchain:**
  - **Rejected Firebase Firestore** because the dataset explicitly requires **relational SQL joins** across `mock_grievance_history`, `grievance_category_master`, and `department_directory`, plus ACID transactions and SLA analytics.
  - **Rejected Blockchain** because public ledgers do not provide citizen identity privacy and add unnecessary operational complexity (hurting the *Feasibility* rubric).
  - **Adopted Supabase PostgreSQL + `pgvector`:** Gives relational integrity, unified `VECTOR(768)` HNSW similarity search, JWT Auth, photo Storage, and Realtime updates in one cloud Postgres backend — with FastAPI sitting strictly in the middle so secrets and policy gates never run on client devices.
- **Privacy & `identity_hiding` Vault:**
  - Citizen PII (`full_name`, `phone`, `email`, `precise_address`) is isolated in a **Row-Level-Security-locked `citizen_vault` table** (`ANON-xxxx` alias exposed publicly).
  - **RAG Privacy Rule:** Complainant PII is **never** stored inside vector embeddings or `historical_grievances` / RAG payloads, and PII is scrubbed in Python **before** any Gemini API or Langfuse call.
- **Tamper-Evident Audit Trail Without Web3:**
  - Implemented SHA-256 **hash-chained `audit_logs`** (`prev_hash` → `entry_hash`) recording `AI_SYSTEM`, `HUMAN_OFFICER`, and `CITIZEN` actions.

### 4. GPS & Geo-Tagged Photo Handling (Privacy-Tiered)
- **Decision:** Support **GPS coordinates and photo EXIF geo-tags** to improve routing accuracy, duplicate clustering, and the GIS hotspot map — **with strict privacy enforcement**:
  - **Routine civic issues (`identity_hiding = False`):** Store `EXACT_CIVIC` coordinates for duplicate proximity clustering and internal Officer routing.
  - **Sensitive / Anonymous cases (`identity_hiding = True`):** Strip EXIF GPS metadata from uploaded images on the backend (`Pillow`), snap public/grievance coordinates to the **`TALUKA_CENTROID`**, and keep precise coordinates (if ever provided) out of public dashboards and traces.
  - Always provide a **manual Taluka/Locality selector** so all 16 Nanded talukas can be tested during live demos.

### 5. AI, Speech & Multimodal Embeddings Decisions
- **LLM, Vision & Native Speech-to-Text — `gemini-2.5-flash`:**
  - Handles **Marathi, Hindi, and English** text/audio intake, speech-to-text transcription, English normalization (required because all 800 `mock_grievance_history.csv` rows are English-only), complaint image assessment (strictly tagged *"AI recommendation, not verified fact"*), and plain-English **Admin Panel explanations**.
- **Multimodal Embeddings — `gemini-embedding-2` (`768` dimensions via MRL):**
  - Maps **text, audio, and images** into a **single unified `VECTOR(768)` space** in `pgvector` for cross-modal RAG and duplicate matching.
  - *Clarification locked in:* Embeddings compute vectors for search/clustering, while `gemini-2.5-flash` performs the generative Speech-to-Text conversion.
- **Voice Output (TTS) — ElevenLabs (`eleven_multilingual_v2`):**
  - Integrated on the FastAPI backend as an **on-demand audio endpoint** (`POST /api/tts`) so citizens can listen to confirmations and status updates without burning TTS quota unnecessarily.
- **Deterministic Guardrails Over Prompt-Only Rules:**
  - Category policy flags (`sensitive`, `identity_hiding`, `auto_resolution_allowed`), department routing (`MOCK-WEBHOOK-D001`–`D020`), SLA math, duplicate record preservation (no silent merges), and `AI_SYSTEM` logging are enforced in **Python + SQL**, never delegated solely to LLM prompts.

### 6. Observability, Notifications & Mandatory Product Loops
- **Observability — Langfuse:** Chosen for open-source flexibility and shareable **public trace links** (`langfuse_trace_url`) stored per grievance (showing agent hand-offs, retrieved `GRV-xxxxx` IDs, confidence scores, and policy-gate decisions without PII).
- **Citizen Progress Notifications (WhatsApp Cloud API + Privacy-Safe Outbox):**
  - Build a unified `NotificationProvider` that always logs to `notifications_outbox` (`NOTIFICATION_MODE=mock`) and optionally dispatches real **Meta WhatsApp Cloud API** status updates (`NOTIFICATION_MODE=live`) when `WHATSAPP_ACCESS_TOKEN` and `WHATSAPP_PHONE_NUMBER_ID` are present.
  - **SMS Decision:** Keep SMS simulated in `notifications_outbox` by default (India DLT registration + Twilio trial limits make real carrier SMS fragile in a hackathon; optional Twilio env vars are included if needed later).
  - **Privacy Rule for Lock-Screen Alerts:** When `identity_hiding = True`, WhatsApp/SMS payloads NEVER include complaint text or sensitive categories—only a generic ping (*"Update on Ticket GRV-xxxx. Open Nivaran safely to view."*)—and skip notifications completely when submitted anonymously without contact info.
- **Minimal Functional UI First:** Build clean, fast, functional Tailwind/React Native screens first so end-to-end backend/agent/database flows work reliably; defer custom animations, theming, and visual polish until core verification passes.
- **Mandatory Loops Included:** Citizen Confirmation Gate before submission, Citizen Dispute Mechanism (auto-reopening closed/resolved tickets), Proactive SLA Risk Watchdog (leveraging the ~65% historical breach signal in `mock_grievance_history.csv`), and mock webhook/work-order dispatch.

### 7. Recommended Ideation Enhancements (High Rubric Impact, Low Risk)
- **Before/After Repair Photo Verification (Bonus):** Allow officers to attach an "After Repair" photo when closing infrastructure tickets (`identity_hiding = False`); Gemini Vision produces an advisory comparison badge (*Recommendation Only — citizen dispute still overrides*).
- **Grounded Officer AI Playbook:** Show 3 suggested action steps in the Admin Drawer synthesized directly from `Satisfied` cases in `mock_grievance_history.csv`.
- **Demo Scenario Simulator Bar:** Include a clean dev/demo trigger panel to execute the 3 mandatory scenarios (Routine, Sensitive `identity_hiding`, Duplicate + SLA Risk) reliably in under 60 seconds during live judging.

### 8. Repository & Delivery Process Decisions
- **Git Commit Discipline:** Complete the entire project in **60 total commits** on `main` using concise **2-to-3 word natural-language commit messages** (starting from Commit `01`: `Initialize README`).
- **Pre-Hackathon Build Authorization:** Confirmed via organizer DM that building a proper, usable prototype ahead of the Stage 2 campus finale (`29th–31st Dec`) is allowed, while Round 1 requires a clear, in-depth 6-slide PPT (deadline target: `9th Dec` / check `hackfusion.in` portal for `5th Dec`).

---

## Part 2: Engineering & Ideation Decisions Still Required From You

Before or during execution of `harness.md`, please confirm or supply these items:

| # | Decision / Input Needed | Options / Default Recommendation | Status |
| :-: | :--- | :--- | :--- |
| 1 | **Project Brand Name** | **Nivaran** (*Agentic AI Grievance Command Centre & Citizen App*). | **Decided (`Nivaran`)** |
| 2 | **Live API Keys in `.env`** | Paste **Supabase**, **Gemini**, **ElevenLabs**, and **Langfuse** keys locally into `.env` (already created at repo root). | **Required before Phase 6** |
| 3 | **WhatsApp Cloud API Choice** | Start in `NOTIFICATION_MODE=mock` *(zero setup)*, or add Meta WhatsApp Cloud API sandbox token + allowlisted test phone for live WhatsApp pings in the demo. | **Pending (Optional Bonus)** |
| 4 | **Before/After Photo Verification** | Include Gemini Vision Before/After repair check on officer resolution (`yes` recommended — hits optional bonus cleanly). | **Pending** |
| 5 | **Demo Scenario Simulator** | Include a 1-click "Run Demo Case" helper in the minimal Admin/Citizen UI for fast live judging (`yes` recommended). | **Pending** |
| 6 | **Confidence Threshold & Auto-Resolve Policy** | Default `AUTO_RESOLVE_CONFIDENCE_THRESHOLD = 0.85`. Confirm or adjust. | **Default: `0.85`** |
| 7 | **Android Build Target** | **Expo Go + Web fallback** for fast iteration vs. **EAS Cloud `.apk` build** (needs Expo login). | **Confirm before Phase 5** |
| 8 | **Round 1 Portal Verification** | Confirm on your [hackfusion.in](https://hackfusion.in/) dashboard whether your team's Round 1 PPT deadline is `5th Dec` or `9th Dec`. | **User check needed** |
