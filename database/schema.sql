-- ==============================================================================
-- HackFusion 4.0 — Agentic AI for Intelligent Grievance Redressal
-- Supabase PostgreSQL + pgvector Schema
-- Run this in Supabase SQL Editor (Project -> SQL Editor -> New Query)
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ------------------------------------------------------------------------------
-- 1. Department Directory (seeded from data/department_directory.csv)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS departments (
    department_id TEXT PRIMARY KEY,
    department_name TEXT NOT NULL,
    service_scope TEXT NOT NULL,
    jurisdiction_type TEXT NOT NULL,
    jurisdiction_mapping TEXT NOT NULL,
    contact_email_demo TEXT NOT NULL,
    contact_channel TEXT NOT NULL,
    mock_webhook_id TEXT NOT NULL,
    is_real_contact BOOLEAN NOT NULL DEFAULT FALSE,
    notes TEXT
);

-- ------------------------------------------------------------------------------
-- 2. Grievance Category Master — Policy Source of Truth
--    (seeded from data/grievance_category_master.csv)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS categories (
    category_id TEXT PRIMARY KEY,
    category TEXT NOT NULL,
    subcategory TEXT NOT NULL,
    responsible_department_id TEXT NOT NULL REFERENCES departments(department_id),
    responsible_department TEXT NOT NULL,
    default_assignee TEXT NOT NULL,
    sla_days INTEGER NOT NULL CHECK (sla_days > 0),
    sensitive BOOLEAN NOT NULL,
    identity_hiding BOOLEAN NOT NULL,
    default_priority TEXT NOT NULL CHECK (default_priority IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
    auto_resolution_allowed BOOLEAN NOT NULL,
    policy_note TEXT NOT NULL
);

-- ------------------------------------------------------------------------------
-- 3. Historical Grievances — RAG Case Memory & SLA Baseline
--    (seeded from data/mock_grievance_history.csv — 800 rows)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS historical_grievances (
    grievance_id TEXT PRIMARY KEY,
    complaint_text TEXT NOT NULL,
    category_id TEXT NOT NULL REFERENCES categories(category_id),
    category TEXT NOT NULL,
    subcategory TEXT NOT NULL,
    department_id TEXT NOT NULL REFERENCES departments(department_id),
    broad_location_taluka TEXT NOT NULL,
    broad_location_locality TEXT NOT NULL,
    submission_date DATE NOT NULL,
    resolution_date DATE,
    status TEXT NOT NULL,
    resolution_text TEXT,
    citizen_feedback TEXT,
    priority TEXT NOT NULL,
    sla_days INTEGER NOT NULL,
    sensitive BOOLEAN NOT NULL,
    identity_hiding BOOLEAN NOT NULL,
    resolution_actor TEXT NOT NULL,
    ai_auto_closed BOOLEAN NOT NULL DEFAULT FALSE,
    data_origin TEXT NOT NULL DEFAULT 'SYNTHETIC_DEMO',
    embedding VECTOR(768)
);

CREATE INDEX IF NOT EXISTS idx_hist_category ON historical_grievances(category_id);
CREATE INDEX IF NOT EXISTS idx_hist_taluka ON historical_grievances(broad_location_taluka);
CREATE INDEX IF NOT EXISTS idx_hist_embedding_hnsw
    ON historical_grievances USING hnsw (embedding vector_cosine_ops);

-- ------------------------------------------------------------------------------
-- 4. Isolated Citizen PII Vault (Never exposed to RAG, Langfuse, or Public UI)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS citizen_vault (
    vault_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    auth_user_id UUID,
    anonymized_alias TEXT NOT NULL UNIQUE,
    full_name TEXT,
    phone TEXT,
    email TEXT,
    precise_address TEXT,
    precise_lat DOUBLE PRECISION,
    precise_lng DOUBLE PRECISION,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Lock down direct client access via Supabase PostgREST; backend uses service role
ALTER TABLE citizen_vault ENABLE ROW LEVEL SECURITY;

-- ------------------------------------------------------------------------------
-- 5. Duplicate Incident Groups (Preserves every individual grievance ID)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS duplicate_groups (
    group_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL,
    category_id TEXT NOT NULL REFERENCES categories(category_id),
    broad_location_taluka TEXT NOT NULL,
    broad_location_locality TEXT,
    status TEXT NOT NULL DEFAULT 'SUGGESTED'
        CHECK (status IN ('SUGGESTED', 'CONFIRMED', 'DISMISSED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------------------------
-- 6. Live Grievances (Submitted via Citizen App after Confirmation Gate)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS grievances (
    grievance_id TEXT PRIMARY KEY,
    vault_id UUID REFERENCES citizen_vault(vault_id),
    duplicate_group_id UUID REFERENCES duplicate_groups(group_id),

    -- Intake & Content (PII-scrubbed before AI/RAG/Observability)
    original_language TEXT NOT NULL DEFAULT 'en',
    raw_complaint_text TEXT NOT NULL,
    english_complaint_text TEXT NOT NULL,
    image_url TEXT,
    ai_image_assessment TEXT, -- Strictly marked as AI recommendation, not verified fact
    after_image_url TEXT,
    ai_verification_assessment TEXT, -- Before/after repair check (recommendation only)

    -- Classification & Routing (Joined from categories & departments)
    category_id TEXT NOT NULL REFERENCES categories(category_id),
    department_id TEXT NOT NULL REFERENCES departments(department_id),
    assigned_officer TEXT NOT NULL,
    broad_location_taluka TEXT NOT NULL,
    broad_location_locality TEXT NOT NULL,
    geo_lat DOUBLE PRECISION,
    geo_lng DOUBLE PRECISION,
    location_precision TEXT NOT NULL DEFAULT 'TALUKA_CENTROID'
        CHECK (location_precision IN ('EXACT_CIVIC', 'TALUKA_CENTROID')),

    -- Policy & Status Flags (Enforced deterministically from Category Master)
    priority TEXT NOT NULL CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
    status TEXT NOT NULL DEFAULT 'Submitted'
        CHECK (status IN ('Submitted', 'In Review', 'In Progress', 'Auto-Resolved', 'Resolved', 'Closed', 'Disputed', 'Escalated')),
    sensitive BOOLEAN NOT NULL,
    identity_hiding BOOLEAN NOT NULL,
    auto_resolution_allowed BOOLEAN NOT NULL,

    -- AI Analysis & Admin Explanation
    ai_summary TEXT NOT NULL,
    ai_explanation TEXT NOT NULL,
    sentiment TEXT,
    confidence_score DOUBLE PRECISION NOT NULL CHECK (confidence_score >= 0.0 AND confidence_score <= 1.0),
    policy_gate_reason TEXT NOT NULL,
    retrieved_case_ids JSONB NOT NULL DEFAULT '[]'::jsonb,

    -- SLA & Proactive Watchdog
    sla_days INTEGER NOT NULL,
    due_at TIMESTAMPTZ NOT NULL,
    sla_risk_score DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    sla_alert_status TEXT NOT NULL DEFAULT 'NONE'
        CHECK (sla_alert_status IN ('NONE', 'AT_RISK', 'BREACHED', 'ESCALATED')),

    -- Observability (Mandatory Langfuse Public Trace Link)
    langfuse_trace_id TEXT,
    langfuse_trace_url TEXT,

    -- Resolution & Citizen Dispute Loop
    resolution_actor TEXT NOT NULL DEFAULT 'NOT_RESOLVED'
        CHECK (resolution_actor IN ('NOT_RESOLVED', 'AI_SYSTEM', 'HUMAN_OFFICER')),
    resolution_text TEXT,
    ai_auto_closed BOOLEAN NOT NULL DEFAULT FALSE,
    dispute_reason TEXT,
    dispute_count INTEGER NOT NULL DEFAULT 0,

    -- Embedding for live duplicate clustering
    embedding VECTOR(768),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    resolved_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_grievances_status ON grievances(status);
CREATE INDEX IF NOT EXISTS idx_grievances_dept ON grievances(department_id);
CREATE INDEX IF NOT EXISTS idx_grievances_taluka ON grievances(broad_location_taluka);
CREATE INDEX IF NOT EXISTS idx_grievances_embedding_hnsw
    ON grievances USING hnsw (embedding vector_cosine_ops);

-- ------------------------------------------------------------------------------
-- 7. Mock Department Work-Orders & Webhook Dispatches
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS work_orders (
    work_order_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    grievance_id TEXT NOT NULL REFERENCES grievances(grievance_id),
    department_id TEXT NOT NULL REFERENCES departments(department_id),
    mock_webhook_id TEXT NOT NULL,
    webhook_payload JSONB NOT NULL,
    dispatch_status TEXT NOT NULL DEFAULT 'SIMULATED_SENT',
    created_by TEXT NOT NULL CHECK (created_by IN ('AI_SYSTEM', 'HUMAN_OFFICER')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------------------------
-- 8. Tamper-Evident Audit Logs (Hash-Chained AI_SYSTEM + Human + Citizen Actions)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS audit_logs (
    id BIGSERIAL PRIMARY KEY,
    grievance_id TEXT NOT NULL REFERENCES grievances(grievance_id),
    actor TEXT NOT NULL CHECK (actor IN ('AI_SYSTEM', 'HUMAN_OFFICER', 'CITIZEN')),
    agent_or_user_name TEXT NOT NULL,
    model_name TEXT,
    confidence_score DOUBLE PRECISION,
    action TEXT NOT NULL,
    policy_rule_applied TEXT NOT NULL,
    decision_summary TEXT NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    prev_hash TEXT NOT NULL,
    entry_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_grievance ON audit_logs(grievance_id);

-- ------------------------------------------------------------------------------
-- 9. Simulated Notifications Outbox (Email / WhatsApp / Push Log)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS notifications_outbox (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    grievance_id TEXT NOT NULL REFERENCES grievances(grievance_id),
    channel TEXT NOT NULL CHECK (channel IN ('EMAIL_DEMO', 'WHATSAPP_DEMO', 'PUSH')),
    recipient_masked TEXT NOT NULL,
    message_body TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'SIMULATED_SENT',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------------------------
-- 10. Vector Similarity Search RPC Functions (pgvector)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION match_historical_grievances(
    query_embedding VECTOR(768),
    match_count INT DEFAULT 5
)
RETURNS TABLE (
    grievance_id TEXT,
    complaint_text TEXT,
    category_id TEXT,
    category TEXT,
    subcategory TEXT,
    department_id TEXT,
    broad_location_taluka TEXT,
    broad_location_locality TEXT,
    status TEXT,
    resolution_text TEXT,
    citizen_feedback TEXT,
    resolution_actor TEXT,
    similarity DOUBLE PRECISION
)
LANGUAGE sql STABLE
AS $$
    SELECT
        h.grievance_id,
        h.complaint_text,
        h.category_id,
        h.category,
        h.subcategory,
        h.department_id,
        h.broad_location_taluka,
        h.broad_location_locality,
        h.status,
        h.resolution_text,
        h.citizen_feedback,
        h.resolution_actor,
        1 - (h.embedding <=> query_embedding) AS similarity
    FROM historical_grievances h
    WHERE h.embedding IS NOT NULL
    ORDER BY h.embedding <=> query_embedding
    LIMIT match_count;
$$;

CREATE OR REPLACE FUNCTION match_live_grievances(
    query_embedding VECTOR(768),
    taluka_filter TEXT DEFAULT NULL,
    window_days INT DEFAULT 14,
    match_count INT DEFAULT 5
)
RETURNS TABLE (
    grievance_id TEXT,
    english_complaint_text TEXT,
    category_id TEXT,
    broad_location_taluka TEXT,
    broad_location_locality TEXT,
    duplicate_group_id UUID,
    status TEXT,
    created_at TIMESTAMPTZ,
    similarity DOUBLE PRECISION
)
LANGUAGE sql STABLE
AS $$
    SELECT
        g.grievance_id,
        g.english_complaint_text,
        g.category_id,
        g.broad_location_taluka,
        g.broad_location_locality,
        g.duplicate_group_id,
        g.status,
        g.created_at,
        1 - (g.embedding <=> query_embedding) AS similarity
    FROM grievances g
    WHERE g.embedding IS NOT NULL
      AND g.created_at >= NOW() - (window_days || ' days')::INTERVAL
      AND (taluka_filter IS NULL OR LOWER(g.broad_location_taluka) = LOWER(taluka_filter))
    ORDER BY g.embedding <=> query_embedding
    LIMIT match_count;
$$;
