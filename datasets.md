# Understanding the HackFusion 4.0 Datasets (In Plain Language)

When you open the HackFusion dataset pack, you get **3 CSV files** that together simulate a **district-level grievance redressal system for Nanded, Maharashtra** (covering **16 talukas** and **51 localities**).

> **Important Note:** None of this is real government data. Every complaint, department email (`@example.invalid`), and webhook (`MOCK-WEBHOOK-Dxxx`) is **synthetic demo data** created purely so you can build and test your prototype safely.

---

## The Big Picture: How the 3 Files Fit Together

Think of the 3 files like the three core tables of a real complaint management backend:

1. **`grievance_category_master.csv` (30 rows) — The "Rulebook"**
   - Defines all **30 types of complaints** the system knows about, which department owns each one, how many days (`sla_days`) they have to fix it, and **whether AI is allowed to auto-resolve it or MUST hand it to a human**.
2. **`department_directory.csv` (20 rows) — The "Phonebook & Routing Table"**
   - Lists the **20 government/civic departments**, what kind of issues they handle, which talukas they cover, and the **mock email & webhook ID** your AI agents trigger when assigning or escalating a ticket.
3. **`mock_grievance_history.csv` (800 rows) — The "Memory & Case Log"**
   - Contains **800 past citizen complaints** from `2024-01-06` to `2026-10-30`, showing what people complained about, where they were, whether it got resolved, how long it took, whether AI or a human handled it, and whether the citizen was actually happy with the outcome.

### How They Link Together (Keep IDs Unchanged!)
- A historical complaint (`mock_grievance_history.csv`) points to a rule in the **Rulebook** via `category_id` (e.g., `C001`–`C030`) and to a department in the **Phonebook** via `department_id` (`D001`–`D020`).
- Each rule in the **Rulebook** (`grievance_category_master.csv`) also points to its owning department via `responsible_department_id` → `department_directory.department_id`.

---

## File 1: `grievance_category_master.csv` (30 Rules — Your Source of Truth)

In plain words, this file answers: *"If a citizen complains about X, who is responsible, how urgent is it, and how careful must the AI be?"*

### What's Inside Each Row
- **What the complaint is:** `category_id` (`C001`–`C030`), `category` (19 broad themes like *Roads and Infrastructure*, *Water Supply*, *Sanitation and Waste*, *Women and Child Welfare*, *Public Safety*, *Agriculture*, *Transport*, etc.), and `subcategory` (the specific issue, e.g., *"Potholes / damaged roads"* or *"Pipeline leakage"*).
- **Who owns it:** `responsible_department_id` (`D001`–`D020`), `responsible_department`, and `default_assignee` (e.g., `Public Works Department - Duty Officer (Demo)`).
- **Deadline & Urgency:** `sla_days` (anywhere from **1 day** to **15 days**) and `default_priority` (`LOW` = 3 categories, `MEDIUM` = 14, `HIGH` = 8, `CRITICAL` = 5).
- **Safety Flags (THE MOST IMPORTANT COLUMNS):**
  - `sensitive` (`True`/`False`)
  - `identity_hiding` (`True`/`False`)
  - `auto_resolution_allowed` (`True`/`False`)
  - `policy_note`

### The 5 "Human-Only" Sensitive Categories
Out of the 30 categories, **25** allow AI-assisted routing/resolution (with confirmation), while **5 categories are strictly locked for human review only** (`sensitive=True`, `identity_hiding=True`, `auto_resolution_allowed=False`, policy note: *"Mandatory human review; never auto-close."*):

1. `C010` — **Exposed wire / electrical hazard** (`Electricity Distribution Department`, SLA: `1 day`, `CRITICAL`)
2. `C017` — **Women safety / harassment concern** (`District Women Support Cell`, SLA: `1 day`, `CRITICAL`)
3. `C018` — **Child safety / protection concern** (`District Child Protection Unit`, SLA: `1 day`, `CRITICAL`)
4. `C026` — **Threat / immediate public safety concern** (`Police / Public Safety Liaison`, SLA: `1 day`, `CRITICAL`)
5. `C030` — **Confidential medical-service access concern** (`Public Health Department`, SLA: `3 days`, `HIGH`)

### How to Build Around This File
- **Never hard-code category rules in `if/else` statements in your AI prompt or Python code.** Load this CSV into your database and make your Policy Agent look up the matched `category_id` dynamically at runtime.
- **If `sensitive == True` or `identity_hiding == True` or `auto_resolution_allowed == False`:**
  - Force the ticket into **Human Review** (`HUMAN_OFFICER`).
  - **Mask/hide** the citizen's identity and precise address from general/public views and external LLM/observability logs.
  - Block any auto-close action in code.

---

## File 2: `department_directory.csv` (20 Departments — Your Routing Targets)

In plain words, this file is the **address book** your Action/Routing Agent checks when it needs to actually send a ticket or escalation somewhere.

### What's Inside Each Row
- **Identity & Scope:** `department_id` (`D001`–`D020`), `department_name` (e.g., *Public Works Department*, *Water Supply Department*, *District Grievance Coordination Cell*), and `service_scope` (plain-English description of what they handle).
- **Geography:** `jurisdiction_type` (all 20 are `District-wide`) and `jurisdiction_mapping` (all **16 sample talukas** of Nanded: *Nanded, Ardhapur, Mudkhed, Bhokar, Biloli, Degloor, Kandhar, Loha, Naigaon, Hadgaon, Kinwat, Mahur, Dharmabad, Umri, Himayatnagar, Mukhed*).
- **Mock Notification Channels:**
  - `contact_email_demo` (e.g., `demo-pwd@example.invalid`)
  - `contact_channel` (`Mock email + mock webhook`)
  - `mock_webhook_id` (`MOCK-WEBHOOK-D001` through `MOCK-WEBHOOK-D020`)
  - `is_real_contact` (always `False` — never send real emails to these!)

### Good-to-Know Detail
- Notice `D009` (*Women and Child Development Department*) exists in this directory, even though the Category Master routes women's safety (`C017`) to `D017` (*District Women Support Cell*) and child safety (`C018`) to `D018` (*District Child Protection Unit*). Your routing logic should always follow `responsible_department_id` from the Category Master rather than guessing by department name.
- `D020` (*District Grievance Coordination Cell*) acts as the fallback/escalation office for misrouted complaints (`C028`) and repeated unresolved civic issues (`C029`).

### How to Build Around This File
- When your agent routes a ticket, creates a work-order, or fires an SLA escalation alert, look up the `mock_webhook_id` and `contact_email_demo` from this table and **simulate** dispatching a webhook/email/WhatsApp payload (e.g., posting to a local mock webhook receiver or an n8n/Zapier demo webhook) and record the result in your audit log.

---

## File 3: `mock_grievance_history.csv` (800 Past Complaints — Your RAG, Duplicate & SLA Brain)

In plain words, this file gives your system **nearly 3 years of realistic past complaints (`2024-01-06` to `2026-10-30`)** so your AI isn't starting completely blind.

### What's Inside Each Row
- **What happened & where:** `grievance_id` (`GRV-00001`–`GRV-00800`), `complaint_text`, `category_id` / `category` / `subcategory`, `department_id`, `broad_location_taluka` (16 talukas), `broad_location_locality` (51 localities like *Vazirabad*, *CIDCO*, *Bhokar Town*, *Bahadarpura*, *Kinwat Town*).
  - Example routine complaint: *"The bus shelter near Bhokar Town has a damaged roof and no seating."* (`C021`, Transport, Bhokar)
  - Example sensitive complaint: *"Please arrange a confidential child-protection review for a concern reported in Bahadarpura."* (`C018`, Women and Child Welfare, Kandhar)
- **Timeline & Status:** `submission_date`, `resolution_date` (blank for the **304 open cases**), and `status`:
  - `Closed` (`294`), `Resolved` (`202`), `In Progress` (`220`), `Submitted` (`84`).
- **Outcome, Feedback & Who Handled It:**
  - `resolution_text` (e.g., *"Cleaning and drainage inspection task recorded for the demo."*)
  - `citizen_feedback`: `Not yet provided` (`304`), `Partially satisfied` (`146`), `No feedback received` (`125`), `Not satisfied` (`124`), `Satisfied` (`101`).
  - `resolution_actor`: `HUMAN_OFFICER` (`403`), `NOT_RESOLVED` (`304`), `AI_SYSTEM_DEMO` (`93`).
  - `ai_auto_closed`: `True` (`93`) vs `False` (`707`).

### 4 Hidden Patterns Inside These 800 Rows (Use These to Your Advantage!)
When inspecting the actual rows, four very clear patterns jump out that directly inform how you should build your prototype:

1. **All 800 Complaints Are in English (Important for Marathi/Hindi Voice & Chat!):**
   - There are `0` non-English complaint texts in the CSV (and note: the CSV uses a UTF-8 BOM, so load it with `utf-8-sig` in Python).
   - **What this means for your build:** When a citizen speaks or types in **Marathi or Hindi**, your Intake Agent should **translate/normalize the complaint into English** (or use a multilingual embedding model) *before* running vector search (RAG) or duplicate detection against these 800 rows—otherwise Marathi queries won't match English history!

2. **Sensitive Cases Were NEVER Auto-Closed in History Either:**
   - Out of `127` sensitive historical rows (`C010`, `C017`, `C018`, `C026`, `C030`), `66` are still `NOT_RESOLVED` and `61` were handled by `HUMAN_OFFICER` — **zero (`0`)** have `ai_auto_closed = True`.
   - Meanwhile, the `93` rows with `resolution_actor = AI_SYSTEM_DEMO` and `ai_auto_closed = True` occur **only** across the `25` non-sensitive categories.

3. **SLA Breaches Are Very Common (`65%` of Resolved History Breached SLA!):**
   - Among the `496` resolved/closed rows, **`324` took longer than their `sla_days` target** and only `172` finished on time (on top of `304` still unresolved).
   - **What this means for your build:** Your **Predictive Intelligence (SLA Watchdog)** doesn't need to make up fake risk scores! You can compute **real historical delay statistics** directly from this CSV (e.g., average resolution days and breach rate per `category_id`, `department_id`, and `taluka`) to calculate whether a new ticket is at high risk of breaching its SLA.

4. **Repeated / Chronic Complaints Exist Right Inside the Dataset:**
   - **100 complaint texts appear multiple times** across different dates (for example, *"My application for a residence certificate has not been updated at the service office in Narsi."* appears 3 times across 2025–2026).
   - **And notice `citizen_feedback` on AI-closed cases:** Out of the `93` cases closed by `AI_SYSTEM_DEMO`, **`30` citizens answered `Not satisfied`** and **`28` answered `Partially satisfied`**. That is why your **Citizen Dispute / Reopen** feature and **Human Confirmation** step are so important—and it gives you realistic stats to display on your Officer Dashboard!

---

## Summary: How Each Dataset Powers Your Prototype

| Module You Are Building | Which Dataset(s) It Uses | How It Uses Them |
| :--- | :--- | :--- |
| **Intake & Structuring Agent** | `grievance_category_master` + `department_directory` (list of 16 talukas) | Suggests `category_id`, normalizes location to a valid taluka/locality, detects missing info, translates Marathi/Hindi → structured English draft. |
| **RAG Case Memory** | `mock_grievance_history` | Vector-embeds all 800 `complaint_text` rows; retrieves top-$k$ similar past cases (`GRV-xxxxx`) + their `resolution_text` & feedback as **supporting evidence** (never overrides policy!). |
| **Duplicate & Recurrence Detector** | `mock_grievance_history` + live incoming tickets | Compares embedding similarity + `broad_location_taluka` / `locality` + time window to group related complaints while preserving every individual ticket ID. |
| **Deterministic Policy Gate** | `grievance_category_master` | Reads `sensitive`, `identity_hiding`, and `auto_resolution_allowed` dynamically. Forces `HUMAN_OFFICER` + PII masking whenever sensitive/identity-hiding/low-confidence. |
| **Predictive SLA & Escalation** | `grievance_category_master` (`sla_days`) + `mock_grievance_history` (past delays) | Calculates deadline (`submission_date + sla_days`), estimates breach probability from historical delays per dept/category, and triggers early alerts. |
| **Routing, Webhooks & GIS Map** | `department_directory` + `mock_grievance_history` | Routes to `responsible_department_id`, fires `MOCK-WEBHOOK-Dxxx` / demo notifications, and powers an optional 16-taluka Nanded GIS hotspot dashboard. |
| **Analytics Infographics & Auto-Closed Brief** | `mock_grievance_history` + live `grievances` + `categories` + `departments` | Powers `GET /api/admin/analytics` SVG infographics (department workload bars, 16-taluka concentration hover bars, resolution donut), high-focus ranking, and the transparent **Auto-Closed by Agent Brief** explaining which non-sensitive tickets auto-closed and why. |
| **Grounded Command Assistant** | All 3 CSV datasets + live operational DB | `POST /api/admin/assistant` queries live tickets alongside historical delay/satisfaction aggregates so officers get factual, dataset-backed answers in natural language. |
