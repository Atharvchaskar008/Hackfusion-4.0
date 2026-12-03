# HackFusion 4.0 — Complete Problem, Requirements & Ideation Guide

> **Source Basis:** Compiled directly from [hackfusion.in](https://hackfusion.in/) (Problem Statement, Rule Book, Schedule, Registration Portal, FAQ), `dataset_Guide.pdf`, `README_dataset_notes.txt`, the 3 official CSV datasets, the official Google Slides PPT template, and organizer clarifications.

---

## 1. The Problem We Are Solving (In Plain Language)

When citizens face an everyday civic issue — like a pothole, pipeline leakage, blocked drain, missed garbage pickup, broken streetlight, ration/welfare delay, or urgent/sensitive issues like women's harassment, child safety, an exposed live electrical wire, or a public safety threat — **the traditional "submit a form and wait" portal fails on both sides:**

### Citizen Pain Points
- Citizens must guess the right department and fill out rigid English forms.
- People who prefer speaking or typing informally in **Marathi or Hindi** struggle to submit clear complaints.
- Once submitted, the ticket disappears into a black hole with little feedback. If an issue is prematurely marked "resolved" without actually being fixed, the citizen has to start over.
- For **sensitive or identity-hiding complaints**, citizens fear their identity will leak or that an automated bot will silently reject/close their report without a human officer ever reading it.

### Administration / Officer Pain Points
- Staff receive large volumes of unstructured complaints and waste hours reading, classifying, and manually routing them.
- Multiple citizens in the same locality complain about the same problem, flooding the inbox with duplicates.
- Tickets slip past SLA deadlines before supervisors notice bottlenecks.
- Blindly trusting AI is dangerous: an AI system that auto-closes sensitive cases, drops duplicates, fabricates facts, or hides its reasoning creates severe safety and accountability risks.

### What Our Solution Must Do
Replace the static complaint form with an **Agentic AI Grievance Redressal Ecosystem** that:
1. Listens naturally to citizens via **text and voice** in **Marathi, Hindi, or English** and confirms structured ticket details with them before submission.
2. Uses the official category rulebook as the **single source of truth** so routine cases can flow quickly while **sensitive / identity-hiding cases always stay protected under human review**.
3. Searches historical grievances for supporting context and spots duplicate complaints in the same area/time window **without silently deleting anyone's ticket**.
4. Predicts SLA breaches and recurring bottlenecks **before** deadlines expire and alerts supervisors early.
5. Actually executes backend actions (creating tickets, assigning departments, triggering mock work-orders/webhooks, logging every AI step under `AI_SYSTEM`, and supporting citizen disputes that automatically reopen tickets).
6. Exposes full **Chain-of-Thought observability** (via Langfuse / LangSmith) so judges and officers can audit *why* every AI decision was made.

---

## 2. What the Organizers Really Want From Us

### Organizer Mindset (Key Takeaways)
1. **A Real, Usable End-to-End System (Not a Toy Chatbot):**
   - Per organizer DM: *"We want a proper project which can be used, so that's why we have released the PS early"* — and **pre-building before the 36-hour campus finale is explicitly allowed**.
2. **Depth & Clarity Over Buzzwords in Round 1:**
   - For the Round 1 PPT elimination round, a coded prototype is **not compulsory** *as long as* your PPT explains your approach **clearly and in deep technical detail**.
   - Avoid unnecessary bloat (e.g., blockchain or bloated agent swarms that don't fit real district governance). Remember **15% of the score is "Appropriate AI Use"** and **15% is "Feasibility & Integration Potential"**.
3. **Strict Policy & Safety Discipline:**
   - They explicitly designed traps in the dataset (5 sensitive categories + 800 historical rows showing `AI_SYSTEM_DEMO` vs `HUMAN_OFFICER`). They want proof that your AI **obeys deterministic policy flags** rather than hallucinating or auto-closing dangerous cases.
4. **Full Traceability ("NON-NEGOTIABLE"):**
   - Judges want to inspect a **live public observability trace link** (Langfuse / LangSmith) showing exact agent hand-offs, retrieved case IDs, confidence scores, and policy-gate decisions.

---

## 3. Timeline, Stages & Submission Rules

| Milestone | Details |
| :--- | :--- |
| **Team Format** | **3–4 members** per team (inter-college teams allowed; all years/branches eligible). |
| **Registration Fee** | **₹749 per team** (includes food & 36-hr campus accommodation; **100% refundable** if not shortlisted for Stage 2; team-initiated cancellations are non-refundable). |
| **Round 1 Submission** | **Your current target deadline: December 9** *(Note: `hackfusion.in` Schedule currently shows `5th Dec, 11:59 PM`, FAQ says `yet to be declared` — verify your team dashboard/announcements so you don't miss an earlier portal cutoff).* |
| **Stage 1 (Elimination)** | Online **Project Abstract + 6-Slide PPT** (optional video link). Evaluated on **impact, feasibility, and originality**. |
| **Stage 2 (Grand Finale)** | **36-hour offline sprint** at **SGGSIE&T, Nanded, Maharashtra** (`29th Dec, 10:00 AM` – `31st Dec, 5:00 PM` per site schedule). Total Prize Pool: **₹2,30,000** (+ special prizes for all-girls teams and teams with PwD participants). |
| **Finale Pitch** | **5-minute live demo/pitch + 3-minute Q&A** in front of judges. |

### Round 1 (Stage 1) Deliverables
1. **Project Abstract** (on registration/dashboard form): **150 to 3,000 characters** explaining your approach to solving the problem statement. *(Editable later from your Team Dashboard.)*
2. **Official Presentation (PPT) Google Drive Link (Compulsory):**
   - Must follow the [official HackFusion Google Slides template](https://docs.google.com/presentation/d/1B4rz5M5U-V7qcySXisUqlYIv3D__50-gkGkBehU4xgg/edit?usp=sharing) without altering the required pointer headings:
     - **Slide 1:** Title Page (Problem Statement, Title, Theme, Team ID, Registered Team Name)
     - **Slide 2:** Proposed Solution (Detailed explanation, how it addresses the problem, innovation & uniqueness)
     - **Slide 3:** Technical Approach (Tech stack + methodology/flowcharts/architecture/wireframes or prototype previews)
     - **Slide 4:** Feasibility & Viability (Feasibility analysis, potential challenges/risks, mitigation strategies)
     - **Slide 5:** Impact & Benefits (Target audience impact + social/economic/governance benefits)
     - **Slide 6:** Research & References (Links & references)
     - *(Delete Slide 7 "Important Instructions" before submitting.)*
   - **Maximum 6 slides** (including Title slide).
   - **No paragraphs** — use bullet points, flowcharts, diagrams, infographics, and visuals.
   - **Format:** Export as **PDF**, upload to Google Drive, set sharing to **"Anyone with the link can view"**, and paste the Google Drive link into the portal.
3. **Video Google Drive Link (Optional):** Optional walkthrough/concept/demo video link.

---

## 4. Official Challenge & Dataset Specifications

**Challenge Title:** `Agentic AI for Intelligent Grievance Redressal` (`Agentic AI Track`)

### Provided Synthetic Data Assets (`hackfusion.in`)
> **Data Notice:** All records are synthetic demo data (Nanded district geography across 16 talukas). Do **not** contact placeholder emails (`@example.invalid`) or webhook IDs. Keep all IDs unchanged and load all 3 CSVs as separate database tables.

1. **`grievance_category_master.csv` (30 rows, `C001`–`C030`) — Policy Source of Truth**
   - **Columns:** `category_id`, `category`, `subcategory`, `responsible_department_id`, `responsible_department`, `default_assignee`, `sla_days` (`1` to `15`), `sensitive` (`True`/`False`), `identity_hiding` (`True`/`False`), `default_priority` (`LOW`/`MEDIUM`/`HIGH`/`CRITICAL`), `auto_resolution_allowed` (`True`/`False`), `policy_note`.
   - **5 Mandatory Human-Only / Sensitive Categories (`sensitive=True`, `identity_hiding=True`, `auto_resolution_allowed=False`):**
     - `C010`: Exposed wire / electrical hazard (`D005`, SLA 1 day, `CRITICAL`)
     - `C017`: Women safety / harassment concern (`D017`, SLA 1 day, `CRITICAL`)
     - `C018`: Child safety / protection concern (`D018`, SLA 1 day, `CRITICAL`)
     - `C026`: Threat / immediate public safety concern (`D016`, SLA 1 day, `CRITICAL`)
     - `C030`: Confidential medical-service access concern (`D004`, SLA 3 days, `HIGH`)
   - **Rule:** Never hard-code category logic — always query this table dynamically.

2. **`mock_grievance_history.csv` (800 rows, `GRV-00001`–`GRV-00800`) — RAG & SLA Baseline**
   - **Columns:** `grievance_id`, `complaint_text`, `category_id`, `category`, `subcategory`, `department_id`, `broad_location_taluka`, `broad_location_locality`, `submission_date`, `resolution_date`, `status` (`Closed`, `In Progress`, `Resolved`, `Submitted`), `resolution_text`, `citizen_feedback`, `priority`, `sla_days`, `sensitive`, `identity_hiding`, `resolution_actor` (`HUMAN_OFFICER`: 403, `NOT_RESOLVED`: 304, `AI_SYSTEM_DEMO`: 93), `ai_auto_closed`, `data_origin`.
   - **Important Technical Catch:** All 800 `complaint_text` entries are in **English** (and the file uses UTF-8 with BOM). Your intake pipeline should translate/normalize **Marathi and Hindi** complaints into English (or use strong multilingual embeddings) before running vector search or duplicate clustering!

3. **`department_directory.csv` (20 rows, `D001`–`D020`) — Routing & Mock Webhooks**
   - **Columns:** `department_id`, `department_name`, `service_scope`, `jurisdiction_type`, `jurisdiction_mapping` (16 Nanded talukas), `contact_email_demo`, `contact_channel`, `mock_webhook_id` (`MOCK-WEBHOOK-D001`–`D020`), `is_real_contact`, `notes`.

### Required Table Join Keys
- `mock_grievance_history.category_id` → `grievance_category_master.category_id`
- `mock_grievance_history.department_id` → `department_directory.department_id`
- `grievance_category_master.responsible_department_id` → `department_directory.department_id`

---

## 5. Core Functional & Technical Requirements

### A. The 6 Core Agentic Capabilities
1. **Conversational Intake (Voice + Text, Multilingual):**
   - Accept informal, colloquial complaints in **Marathi, Hindi, and English** (text + STT voice; TTS readout is a strong accessibility plus).
   - Extract structured draft fields: `category` suggestion, `description`, `location` (taluka/locality), `urgency`, and `missing details`.
   - Enforce a **Citizen Confirmation Gate** before creating the official grievance ticket.
2. **Safety & Policy Enforcement (Source of Truth):**
   - Look up the matched category in `grievance_category_master`.
   - Treat `sensitive`, `identity_hiding`, `auto_resolution_allowed`, and confidence thresholds as hard policy gates.
   - **Critical rule:** Sensitive / identity-hiding cases must **always** go to human review and **never** be auto-closed.
3. **Case Memory (RAG):**
   - Embed `complaint_text` from the 800 historical rows into a vector store and retrieve top-$k$ similar past cases.
   - Use retrieved cases as **supporting evidence only** (past resolutions, duration benchmarks) — never let retrieved history override the Category Master policy.
4. **Duplicate Detection & Grouping (No Silent Drops):**
   - Combine **semantic similarity + broad location + time window** to cluster related complaints into incident groups for human confirmation.
   - **Critical rule:** Never silently merge or discard complaints. Every citizen's grievance keeps its own `grievance_id` and receives individual status updates.
5. **Predictive Intelligence (Proactive SLA & Escalation):**
   - Compute SLA due dates from `submission_date` + `sla_days` and compare against historical resolution times.
   - Proactively flag cases **at risk of breaching SLA** or **chronically recurring** in an area and dispatch pre-emptive escalation alerts to supervisors **before** delays happen.
6. **Real-World Action (Tool Use) & Custom Backend:**
   - **No CMS/backend is provided** — you must build your own backend/API serving the CSV tables and persisting live tickets, work orders, and audit logs.
   - Suggested REST API (from `dataset_Guide.pdf`):
     - `GET /api/categories`
     - `GET /api/departments`
     - `GET /api/grievances/history`
     - `POST /api/grievances`
     - `PATCH /api/grievances/{id}/assign`
     - `PATCH /api/grievances/{id}/status`
     - `POST /api/work-orders`
     - `GET /api/audit-logs`
   - Agents must actively invoke backend tools: mutate ticket state, assign responsible department/officer, create mock work-orders, trigger webhooks (`MOCK-WEBHOOK-Dxxx` / n8n / Zapier), and send simulated email/WhatsApp updates.
   - **Mandatory `AI_SYSTEM` Logging:** Every AI action must record `actor` (`AI_SYSTEM` vs `HUMAN_OFFICER`), timestamp, model/agent name, confidence, tool/action, affected record ID, policy rule applied, and concise reasoning summary.

### B. Required Interfaces & Integrations
1. **Citizen Chat Interface:**
   - Conversational complaint intake (Marathi / Hindi / English, voice + text), draft confirmation, and live ticket status tracking.
   - **Citizen Dispute Mechanism:** Citizens can confirm or **dispute** a resolution; disputing must **automatically reopen** the case.
2. **Officer / Admin View:**
   - Ticket queue showing **AI summary**, **sentiment**, **confidence score**, **policy-gate reason**, **duplicate incident groups**, and **"SLA Breach / Escalation" alerts**.
   - **Privacy rule:** Do **not** expose personal identifiers (PII) or precise complainant locations in public dashboards. For `identity_hiding` cases, isolate/mask identity cleanly using RBAC/anonymized IDs.
3. **Optional Bonus Features (Extra Credit):**
   - Automated confirmation **Email / WhatsApp** messages
   - **GIS Hotspot Map** across the 16 Nanded talukas
   - **Image-based Before/After Verification** (AI assessment treated as recommendation, not verified fact)

### C. Mandatory Observability & Chain of Thought
- **Non-Negotiable:** Integrate an observability platform (**Langfuse**, **LangSmith**, or equivalent) and provide a **publicly accessible live Trace Log link**.
- Judges must be able to inspect:
  - Agent hand-offs (e.g., Intake Agent → RAG/Dedup → Policy Gate → Action Agent)
  - Retrieved historical case IDs (`GRV-xxxxx`)
  - Structured outputs, confidence scores, tool calls, timestamps, and action results
  - Exact policy-gate outcome (why auto-resolution was approved or rejected)
- **Privacy in Traces:** Show concise decision explanations and policy reasons — do **not** expose raw personal data (PII) or private model reasoning.

### D. 7 Non-Negotiable Responsible AI & Safety Rules
1. Never auto-close a sensitive or identity-hiding grievance.
2. Never hard-code category lists; always read `sensitive` and `identity_hiding` dynamically from `grievance_category_master`.
3. Never automatically reject a grievance or determine legal liability.
4. Keep human review for sensitive, uncertain, or low-confidence cases.
5. Never silently merge duplicate complaints; preserve every individual reference ID.
6. Score priority holistically (severity, urgency, affected population — not raw duplicate count alone).
7. Never present AI summaries, risk scores, retrieved cases, or image checks as verified facts; provide full explainability.

---

## 6. Judging Rubric & Final Submission Checklist

### Judging Weightage (Stage 2)
| Criterion | Weight |
| :--- | :---: |
| Real-world problem understanding | **20%** |
| Technical quality & working agentic implementation | **20%** |
| Innovation and appropriate AI use | **15%** |
| Feasibility and integration potential | **15%** |
| Security, privacy and responsible AI | **10%** |
| Accessibility and inclusion (language, voice) | **10%** |
| Observability, traceability and demo quality | **10%** |
| **Total** | **100%** |

### Final Deliverables Checklist (Stage 2)
- [ ] **GitHub Repository** with clean, well-documented code and a comprehensive `README.md` covering mock APIs and architecture.
- [ ] **Working Citizen Chat UI** (multilingual voice/text + draft confirmation + ticket tracking + dispute reopening).
- [ ] **Working Officer / Admin Dashboard** (AI summary, sentiment, confidence, policy-gate reason, duplicate groups, SLA/escalation alerts, `AI_SYSTEM` audit log).
- [ ] **Public Observability Trace Link** (Langfuse / LangSmith) with live traces free of PII.
- [ ] **2–5 Minute Demo Walkthrough Video** (and live finale demo) explicitly demonstrating all **3 mandatory scenarios**:
  1. **Routine Case:** Follows the allowed automated workflow end-to-end (`auto_resolution_allowed=True`).
  2. **Sensitive Case:** Blocked by policy gate (`sensitive=True` / `identity_hiding=True`), identity masked, retained for human review, **not** auto-closed.
  3. **Duplicate / Likely-SLA-Breach Scenario:** Raises a reviewable cluster or pre-breach escalation alert while preserving every individual grievance ID.

---

## 7. Quick Ideation Prompts Before We Start Coding

When you're ready to give build instructions, let's lock in these choices:
1. **Tech Stack:** (e.g., **Next.js / React** frontend + **FastAPI (Python)** backend + **SQLite/PostgreSQL** + **Qdrant/Chroma/pgvector** for RAG + **LangGraph** for the multi-agent workflow).
2. **LLM, STT/TTS & Embeddings:** Which APIs/keys do you want to use (e.g., Gemini / OpenAI / Groq + Whisper or Sarvam/Web Speech API for Marathi/Hindi/English STT & TTS)?
3. **Observability Platform:** **Langfuse** (great open-source cloud free tier + public trace links) or **LangSmith**?
4. **Which Optional Bonus(es) to Include:** Interactive **Nanded 16-Taluka GIS Hotspot Map**, **WhatsApp/Email webhook notifications**, and/or **Before/After Photo Verification**?
5. **Round 1 PPT (for Dec 9):** Should we also generate the exact slide-by-slide content, architecture diagram, and 150–3,000 char Abstract alongside building the MVP?
