# System Architecture Specification — Nivaran

This document specifies the internal runtime architecture, agentic orchestration state machine, vector retrieval topology, deterministic privacy boundaries, and UI/mobile engineering design of **Nivaran**.

---

## 1. End-to-End Request & Agentic Flow

Nivaran strictly separates **draft structuring** from **database mutation** through a mandatory citizen confirmation gate, then processes confirmed complaints through a **5-node deterministic-guarded LangGraph pipeline**.

```mermaid
sequenceDiagram
    autonumber
    participant C as Citizen (Android / Web)
    participant API as FastAPI Backend
    participant G as 5-Node LangGraph Pipeline
    participant DB as Supabase PostgreSQL + pgvector
    participant O as Officer Command Centre
    participant T as Outreach / Twilio / ElevenLabs

    C->>API: POST /api/media/upload (optional photo)
    API-->>C: EXIF-stripped image_url + coarse lat/lng (if private)
    C->>API: POST /api/grievances/intake-draft (text/audio/image)
    API-->>C: Structured draft (category, EN translation, urgency, confidence, missing_details)
    Note over C: Mandatory Citizen Confirmation Gate
    C->>API: POST /api/grievances (confirmed_by_citizen=true)
    API->>DB: Isolate citizen PII into RLS citizen_vault (ANON-xxxx)
    API->>G: Run LangGraph pipeline (within non-blocking Langfuse TraceSession)
    G->>DB: Vector HNSW search (match_historical_grievances + match_live_grievances)
    G->>G: Deterministic policy_gate_node + sla_watchdog_node
    G->>DB: Persist grievance, duplicate_group (non-destructive), work_order, audit_logs
    API-->>C: GrievanceOut + public langfuse_trace_url
    O->>API: GET /api/admin/analytics & /api/admin/queue
    O->>API: POST /api/grievances/{id}/notify (WhatsApp / SMS / Voice Call)
    alt identity_hiding == true
        API->>DB: Log WITHHELD_SAFETY_LOCK (zero external push/SMS/call)
    else routine complaint
        API->>T: Dispatch WhatsApp/SMS or ElevenLabs/Twilio Voice Call
        T-->>API: POST /api/grievances/{id}/voice-gather (DTMF 1=Confirm / 2=Reopen)
    end
```

---

## 2. Five-Node LangGraph Pipeline (`backend/app/agents/`)

Orchestrated cleanly in `backend/app/agents/graph.py` via `StateGraph(GrievancePipelineState)`:

| Sequence | Node Module | Compute Type | Responsibilities & Invariants |
| :---: | :--- | :--- | :--- |
| **1** | `nodes/intake.py` (`intake_and_vision_node`) | Multimodal LLM (`gemini-2.5-flash`) + Regex Fallback | Normalizes `mr`/`hi`/`en` text or voice audio to English, runs `scrub_pii`, generates summary + sentiment + image recommendation, preserves citizen-confirmed overrides cleanly. |
| **2** | `nodes/rag_duplicate.py` (`rag_and_duplicate_node`) | `gemini-embedding-2` (768d) + `pgvector` HNSW | Embeds multimodal complaint content cleanly (`embedding_service.py`), retrieves top-5 historical precedents (`match_historical_grievances`), and checks active complaints in the same `taluka` within `14` days (`cosine >= 0.82`) via `match_live_grievances` to attach a shared `duplicate_groups` cluster **without merging or hiding any ticket**. |
| **3** | `nodes/policy_gate.py` (`policy_gate_node`) | **100% Deterministic Python + Category Master** | Reads `sensitive`, `identity_hiding`, and `auto_resolution_allowed` dynamically from `categories`. Forces `human_review_required = True`, `auto_resolution_allowed = False`, and `TALUKA_CENTROID` coordinate clamping whenever any flag triggers, OR confidence `< 0.85`, OR duplicate cluster matched. Escalates priority using severity + affected-group signals. |
| **4** | `nodes/sla_watchdog.py` (`sla_watchdog_node`) | Deterministic + Historical CSV Baseline | Computes `due_at = created_at + sla_days`, reads historical dept/category breach statistics from `sla_service.py`, computes `sla_risk_score` (`0.0–1.0`), and raises `AT_RISK` / `ESCALATED` alerts proactively before deadlines expire. |
| **5** | `nodes/action_explain.py` (`action_and_explain_node`) | Gemini Explanation + Transactional Tools | Generates officer plain-English rationale (`ai_explanation`), dispatches simulated work order (`MOCK-WEBHOOK-Dxxx`), queues privacy-safe outreach, writes SHA-256 hash-chained `AI_SYSTEM` entries to `audit_logs`, and attaches the public `langfuse_trace_url`. |

---

## 3. Database & Privacy Isolation Topology (`database/schema.sql`)

| Table / RPC | Storage Role | Security & Indexing Mechanics |
| :--- | :--- | :--- |
| `departments` | 20 Nanded administrative offices | Mock webhook IDs (`MOCK-WEBHOOK-Dxxx`), service scopes & jurisdiction mapping |
| `categories` | 30 statutory grievance categories | Dynamic policy flags: `sensitive`, `identity_hiding`, `auto_resolution_allowed`, `sla_days` |
| `historical_grievances` | 800 historical Nanded grievances | `VECTOR(768)` + HNSW index (`idx_hist_embedding_hnsw` using `vector_cosine_ops`) |
| `citizen_vault` | Sensitive Citizen PII (`full_name`, `phone`, `email`, exact lat/lng) | **Row-Level Security (`ENABLE ROW LEVEL SECURITY`)** blocks PostgREST reads; exposed only via `ANON-xxxx` alias unless authorized officer triage accesses `/api/admin/grievances/{id}/full` |
| `duplicate_groups` | Suggested / Confirmed / Dismissed incident clusters | Preserves every individual ticket FK while grouping repeat locality spikes |
| `grievances` | Live operational grievances | Tracks `location_precision` (`EXACT_CIVIC` vs `TALUKA_CENTROID`), `VECTOR(768)` HNSW index (`idx_grievances_embedding_hnsw`), policy flags, SLA watchdog & dispute counts |
| `work_orders` | Simulated department webhook dispatches | Audit-logged JSON payloads per routed department |
| `audit_logs` | Hash-chained immutable action ledger | Every row links `prev_hash` -> SHA-256 `entry_hash` (`audit_service.py`), verifiable continuously via `verify_chain()` |
| `notifications_outbox` | WhatsApp / Twilio SMS / Voice Call / Email / Push log | Tracks delivery state (`SIMULATED_SENT`, `LIVE_SENT`, `WITHHELD_SAFETY_LOCK`, `SKIPPED_ANONYMOUS`) |
| `match_historical_grievances` & `match_live_grievances` | PostgreSQL `pgvector` SQL RPCs | Cosine similarity search (`1 - (embedding <=> query_embedding)`) constrained by taluka and time window |

### Dual-Mode Repository (`backend/app/db.py`)
`DatabaseRepository` uses a `psycopg_pool.ConnectionPool(min_size=1, max_size=8)` backed by `pgvector` when `DATABASE_URL` is configured, and transparently falls back to an **in-memory CSV-seeded store protected by `threading.RLock()`** when `DATABASE_URL` is empty — enabling `100%` offline unit tests (`pytest`) and zero-setup local demonstrations.

---

## 4. Security, Privacy & Safety Invariants

1. **Zero-Leakage Safety Lock (`WITHHELD_SAFETY_LOCK`):** Implemented in `notification_service.py`. Sensitive complaints (e.g., `C017` Women Safety / Harassment, `C018` Child Protection, `C010` Live Electric Hazard, `C026`, `C030`) NEVER dispatch external WhatsApp, SMS, or Twilio phone calls even if explicitly requested with a phone number, preventing lock-screen or household compromise.
2. **Image EXIF & Spatial Privacy (`media_service.py` + `geo_service.py`):** Uploaded photos are re-encoded cleanly through `Pillow` to strip embedded GPS EXIF tags whenever `hide_identity=true`. Spatial coordinates are clamped to verified Nanded taluka centroids (`location_precision = "TALUKA_CENTROID"`) in both persistence and GIS hotspot outputs (`GET /api/admin/hotspots`).
3. **Public Trace Sanitization (`observability.py`):** Payloads sent to Langfuse run through `sanitize_trace_payload()` removing `phone`, `email`, `full_name`, `citizen_phone`, `citizen_name`, `raw_text` PII patterns before tracing.
4. **Reopened Case Auto-Close Lock (`grievances.py`):** Whenever a citizen calls `POST /api/grievances/{id}/dispute` with `action="dispute"`, `auto_resolution_allowed` is permanently flipped to `False`, `status` transitions to `"Disputed"`, and `human_review_required` is enforced.

---

## 5. Performance & Concurrency Design

- **Non-Blocking Observability (`backend/app/services/observability.py`):** `TraceSession.__exit__` closes spans cleanly and offloads `client.flush()` to a background daemon thread (`_safe_flush`), eliminating network flush tail latency from synchronous HTTP responses.
- **Parallel Demo Orchestrator (`backend/app/routers/admin.py`):** `POST /api/admin/demo-scenarios` pre-allocates vaults and deterministic sequential ticket IDs (`GRV-2026-xxxx`), executes Scenarios 0, 1, and 2 concurrently via `ThreadPoolExecutor(max_workers=3)`, then runs Scenario 3 sequentially so duplicate clustering attaches reliably onto Scenario 2 in ~1/3 the original wall time.
- **Optimistic UI Hydration (`admin-web/src/App.tsx`):** `handleRunDemo` prepends returned scenarios immediately into React state on response while background-refreshing reference state.

---

## 6. Client Surface Engineering (`admin-web` & `citizen-app`)

### Officer Command Centre (`admin-web/`)
- **Palette & Hierarchy:** Uniform Blue & White operational system (`#f2f6fc` canvas, `#ffffff` cards, `#2563eb` Command Blue accent, `#dbeafe`/`#bfdbfe` borders).
- **Dual-Container `Lenis` Smooth Scroll (`Layout.tsx` + `index.css`):** Independent `Lenis` instances drive the fixed navigation sidebar and main workspace scroller on desktop viewports (`duration: 1.0–1.05`), paired with thin translucent sky-blue custom scrollbars (`rgba(37, 99, 235, 0.28)`).
- **Interactive SVG Infographics (`AnalyticsInfographics.tsx`):** Custom vector visualizations with scope toggles (`Combined`, `Live`, `Historical`), fixed-height hover readouts below charts (preventing cursor layout-jump oscillation), full-slot row hitboxes, and click-through filtering directly into `Active Cases`.
- **Grounded Command Assistant (`command_assistant.py` + `CommandAssistantPage.tsx`):** Synthesizes deterministic + Gemini operational responses grounded directly in live DB state and CSV analytics, returning clickable `GRV-xxxx` case pills and suggested navigation tabs.

### Citizen Mobile App (`citizen-app/`)
- **Expo SDK 58 Architecture:** Native Android `.apk` (`eas.json`) + Web parity matching the identical `#f2f6fc` / `#2563eb` / `#ffffff` Command Centre visual system (`src/theme.ts`).
- **Direct Live Sync:** Defaults cleanly to `https://nivaran.3.27.224.177.sslip.io` (respecting `EXPO_PUBLIC_API_URL` builds and providing collapsible Server Settings), checks `/api/health` on launch, and runs a `15s` live sync timer across `MyTicketsScreen` so officer updates, AI/human resolutions, and dispute loops mirror immediately across mobile and Command Centre.
- **Native Capabilities:** `expo-audio` voice capture & playback (`VoiceRecorder.tsx`, `TtsPlayButton.tsx`), `expo-location` GPS tagging, and `expo-image-picker` attachment handling (`EvidencePicker.tsx`).
