const BUILD_API_BASE_URL = import.meta.env.VITE_API_BASE_URL?.toString().trim() || "";
export const API_BASE_URL =
  typeof window !== "undefined" &&
  window.location.hostname !== "localhost" &&
  window.location.hostname !== "127.0.0.1" &&
  (!BUILD_API_BASE_URL || BUILD_API_BASE_URL.includes("localhost"))
    ? window.location.origin
    : BUILD_API_BASE_URL || "http://localhost:8000";

export interface Category {
  category_id: string;
  category: string;
  subcategory: string;
  responsible_department_id: string;
  responsible_department: string;
  default_assignee: string;
  sla_days: number;
  sensitive: boolean;
  identity_hiding: boolean;
  default_priority: string;
  auto_resolution_allowed: boolean;
  policy_note: string;
}

export interface Department {
  department_id: string;
  department_name: string;
  service_scope: string;
  jurisdiction_type: string;
  jurisdiction_mapping: string;
  contact_email_demo: string;
  contact_channel: string;
  mock_webhook_id: string;
  is_real_contact: boolean;
  notes?: string | null;
}

export interface HistoricalGrievance {
  grievance_id: string;
  complaint_text: string;
  category_id: string;
  category: string;
  subcategory: string;
  department_id: string;
  broad_location_taluka: string;
  broad_location_locality: string;
  submission_date: string;
  resolution_date: string | null;
  status: string;
  resolution_text: string | null;
  citizen_feedback: string | null;
  priority: string;
  sla_days: number;
  sensitive: boolean;
  identity_hiding: boolean;
  resolution_actor: string;
  ai_auto_closed: boolean;
}

export interface RetrievedCaseRef {
  grievance_id: string;
  category_id?: string;
  taluka?: string;
  status?: string;
  resolution_actor?: string;
  similarity?: number;
}

export interface Grievance {
  grievance_id: string;
  vault_id: string | null;
  duplicate_group_id: string | null;
  anonymized_alias: string | null;
  original_language: string;
  raw_complaint_text: string;
  english_complaint_text: string;
  image_url: string | null;
  ai_image_assessment: string | null;
  after_image_url: string | null;
  ai_verification_assessment: string | null;
  category_id: string;
  department_id: string;
  assigned_officer: string;
  broad_location_taluka: string;
  broad_location_locality: string;
  geo_lat: number | null;
  geo_lng: number | null;
  location_precision: string;
  priority: string;
  status: string;
  sensitive: boolean;
  identity_hiding: boolean;
  auto_resolution_allowed: boolean;
  ai_summary: string;
  ai_explanation: string;
  sentiment: string | null;
  confidence_score: number;
  policy_gate_reason: string;
  retrieved_case_ids: RetrievedCaseRef[];
  sla_days: number;
  due_at: string;
  sla_risk_score: number;
  sla_alert_status: string;
  langfuse_trace_id: string | null;
  langfuse_trace_url: string | null;
  resolution_actor: string;
  resolution_text: string | null;
  ai_auto_closed: boolean;
  dispute_reason: string | null;
  dispute_count: number;
  created_at: string;
  updated_at: string;
}

export interface FullPrecedentCase extends HistoricalGrievance {
  similarity?: number | null;
}

export interface FullTicketDossier {
  grievance: Grievance;
  category: Category | null;
  department: Department | null;
  vault_summary: {
    anonymized_alias: string;
    has_phone: boolean;
    has_email: boolean;
    masked_phone: string | null;
    masked_email: string | null;
    identity_protected: boolean;
  };
  historical_precedents: FullPrecedentCase[];
  duplicate_cluster: DuplicateGroup | null;
  work_orders: WorkOrder[];
  notifications: NotificationOutboxItem[];
  audit_logs: AuditLogEntry[];
  category_historical_stats: {
    total_cases: number;
    resolved_cases: number;
    breached_cases: number;
    breach_rate: number;
    satisfied_cases?: number;
    not_satisfied_cases?: number;
    satisfaction_rate?: number;
    avg_resolution_days: number;
  } | null;
}

export interface OutreachStatusResponse {
  notification_mode: string;
  whatsapp_configured: boolean;
  twilio_configured: boolean;
  elevenlabs_configured: boolean;
  recent_notifications: NotificationOutboxItem[];
}

export interface VoicePreviewResponse {
  grievance_id: string;
  protected_mode: boolean;
  department_name: string;
  call_script: string;
  whatsapp_preview: string;
  masked_phone: string | null;
  masked_email: string | null;
}

export interface CommandAssistantResponse {
  answer: string;
  referenced_grievance_ids: string[];
  suggested_tab: string | null;
  mode: "gemini" | "deterministic";
}

export interface DepartmentAnalytics {
  department_id: string;
  department_name: string;
  service_scope: string;
  live_total: number;
  live_open: number;
  live_urgent: number;
  live_sla_risk: number;
  historical_total: number;
  historical_open: number;
  historical_resolved: number;
  historical_breached: number;
  historical_satisfied: number;
  historical_not_satisfied: number;
  combined_queries: number;
  breach_rate: number;
  satisfaction_rate: number;
  avg_resolution_days: number;
  attention_score: number;
  attention_level: "High Focus" | "Watch" | "Steady";
  focus_reason: string;
}

export interface TalukaAnalytics {
  taluka: string;
  live_total: number;
  live_open: number;
  live_sensitive: number;
  live_sla_risk: number;
  historical_total: number;
  historical_open: number;
  historical_breached: number;
  combined_queries: number;
  top_issue: string;
  top_localities: Array<{ locality: string; count: number }>;
  attention_score: number;
  attention_level: "High Focus" | "Watch" | "Steady";
  focus_reason: string;
}

export interface CategoryAnalytics {
  category_id: string;
  category: string;
  subcategory: string;
  department_id: string;
  department_name: string;
  sla_days: number;
  sensitive: boolean;
  live_total: number;
  live_open: number;
  historical_total: number;
  historical_open: number;
  historical_resolved: number;
  historical_breached: number;
  historical_satisfied: number;
  historical_not_satisfied: number;
  combined_queries: number;
  breach_rate: number;
  satisfaction_rate: number;
  avg_resolution_days: number;
}

export interface AutoClosedBrief {
  live_count: number;
  live_cases: Array<{
    grievance_id: string;
    category_id: string;
    subcategory: string;
    department_name: string;
    taluka: string;
    locality: string;
    status: string;
    confidence_score: number;
    sla_days: number;
    policy_gate_reason: string;
    ai_summary: string;
    resolution_text: string;
    reasons: string[];
  }>;
  historical_count: number;
  historical_top_categories: Array<{
    category_id: string;
    subcategory: string;
    count: number;
  }>;
  historical_samples: Array<{
    grievance_id: string;
    category_id: string;
    subcategory: string;
    taluka: string;
    resolution_text: string;
    citizen_feedback: string;
  }>;
  guardrails_summary: string;
}

export interface CommandAnalytics {
  summary: {
    live_total: number;
    live_open: number;
    live_needs_review: number;
    live_sensitive: number;
    live_disputed: number;
    live_at_risk: number;
    historical_total: number;
    historical_open: number;
    historical_resolved: number;
    historical_breached: number;
    historical_satisfied: number;
    historical_not_satisfied: number;
    departments_count: number;
    categories_count: number;
    talukas_count: number;
  };
  focus_highlights: {
    top_department_id: string | null;
    top_department_name: string;
    top_department_reason: string;
    top_taluka_name: string;
    top_taluka_reason: string;
    top_category_name: string;
    top_category_reason: string;
  };
  departments: DepartmentAnalytics[];
  talukas: TalukaAnalytics[];
  categories: CategoryAnalytics[];
  auto_closed_brief: AutoClosedBrief;
}

export interface DuplicateGroup {
  group_id: string;
  title: string;
  category_id: string;
  broad_location_taluka: string;
  broad_location_locality: string | null;
  status: "SUGGESTED" | "CONFIRMED" | "DISMISSED";
  created_at: string;
  tickets: Array<{
    grievance_id: string;
    status: string;
    broad_location_locality: string;
    ai_summary: string;
    created_at: string;
  }>;
}

export interface HotspotTaluka {
  taluka: string;
  lat: number;
  lng: number;
  historical_count: number;
  live_count: number;
  sensitive_count: number;
  escalated_count: number;
  civic_pins: Array<{
    grievance_id: string;
    category_id: string;
    locality: string;
    status: string;
    lat: number;
    lng: number;
  }>;
}

export interface AuditLogEntry {
  id: number;
  grievance_id: string;
  actor: string;
  agent_or_user_name: string;
  model_name: string | null;
  confidence_score: number | null;
  action: string;
  policy_rule_applied: string;
  decision_summary: string;
  prev_hash: string;
  entry_hash: string;
  created_at: string;
}

export interface WorkOrder {
  work_order_id: string;
  grievance_id: string;
  department_id: string;
  mock_webhook_id: string;
  dispatch_status: string;
  created_by: string;
  created_at: string;
}

export interface NotificationOutboxItem {
  id: string;
  grievance_id: string;
  channel: string;
  recipient_masked: string;
  message_body: string;
  status: string;
  created_at: string;
}

async function request<T>(
  path: string,
  token: string | null,
  init: RequestInit = {}
): Promise<T> {
  const headers: Record<string, string> = {
    ...(init.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
    ...(init.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(`${API_BASE_URL}${path}`, { ...init, headers });
  if (!res.ok) {
    const msg = await res.text();
    throw new Error(msg || `HTTP ${res.status}`);
  }
  return (await res.json()) as T;
}

export const api = {
  getOfficerToken: (name = "District Duty Officer") =>
    request<{ access_token: string; display_name: string }>(
      "/api/auth/demo-token",
      null,
      { method: "POST", body: JSON.stringify({ role: "officer", name }) }
    ),

  getCategories: (token: string) => request<Category[]>("/api/categories", token),
  getDepartments: (token: string) => request<Department[]>("/api/departments", token),
  getHistory: (token: string, params: Record<string, string> = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request<HistoricalGrievance[]>(`/api/grievances/history${qs ? `?${qs}` : ""}`, token);
  },

  getQueue: (token: string, params: Record<string, string> = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request<Grievance[]>(`/api/admin/queue${qs ? `?${qs}` : ""}`, token);
  },

  assignGrievance: (
    token: string,
    id: string,
    payload: { department_id?: string; assigned_officer: string; reason: string }
  ) =>
    request<Grievance>(`/api/grievances/${id}/assign`, token, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  updateStatus: (
    token: string,
    id: string,
    payload: { status: string; resolution_text?: string; after_image_url?: string }
  ) =>
    request<Grievance>(`/api/grievances/${id}/status`, token, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  uploadMedia: (token: string, file: File, hideIdentity: boolean) => {
    const form = new FormData();
    form.append("file", file);
    form.append("hide_identity", String(hideIdentity));
    return request<{ image_url: string; exif_stripped: boolean }>(
      "/api/media/upload",
      token,
      { method: "POST", body: form }
    );
  },

  createWorkOrder: (
    token: string,
    payload: { grievance_id: string; department_id?: string; notes: string }
  ) =>
    request<WorkOrder>("/api/work-orders", token, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getDuplicates: (token: string) =>
    request<DuplicateGroup[]>("/api/admin/duplicates", token),

  updateDuplicateGroup: (token: string, groupId: string, status: "CONFIRMED" | "DISMISSED") =>
    request<DuplicateGroup>(`/api/admin/duplicates/${groupId}`, token, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }),

  getSlaAlerts: (token: string) =>
    request<{
      alerts: Grievance[];
      historical_category_stats: Record<
        string,
        { total_cases: number; resolved_cases: number; breached_cases: number; breach_rate: number; avg_resolution_days: number }
      >;
    }>("/api/admin/sla-alerts", token),

  getWorkOrders: (token: string) =>
    request<WorkOrder[]>("/api/admin/work-orders", token),

  getNotifications: (token: string) =>
    request<NotificationOutboxItem[]>("/api/admin/notifications", token),

  getHotspots: (token: string) =>
    request<HotspotTaluka[]>("/api/admin/hotspots", token),

  getAuditLogs: (token: string, grievanceId?: string) =>
    request<{ chain_valid: boolean; count: number; logs: AuditLogEntry[] }>(
      `/api/audit-logs${grievanceId ? `?grievance_id=${encodeURIComponent(grievanceId)}` : ""}`,
      token
    ),

  runDemoScenarios: (token: string) =>
    request<{
      created_count: number;
      scenarios?: Array<{ scenario: string; grievance: Grievance }>;
    }>("/api/admin/demo-scenarios", token, {
      method: "POST",
    }),

  getFullDossier: (token: string, grievanceId: string) =>
    request<FullTicketDossier>(`/api/admin/grievances/${grievanceId}/full`, token),

  getAnalytics: (token: string) =>
    request<CommandAnalytics>("/api/admin/analytics", token),

  sendCitizenOutreach: (
    token: string,
    grievanceId: string,
    payload: {
      channels: Array<"whatsapp" | "sms" | "voice_call" | "email">;
      custom_message?: string;
    }
  ) =>
    request<{ grievance_id: string; dispatched: NotificationOutboxItem[] }>(
      `/api/grievances/${grievanceId}/notify`,
      token,
      { method: "POST", body: JSON.stringify(payload) }
    ),

  getOutreachStatus: (token: string) =>
    request<OutreachStatusResponse>("/api/admin/outreach-status", token),

  getVoicePreview: (token: string, grievanceId: string, customMessage?: string) => {
    const qs = customMessage?.trim()
      ? `?custom_message=${encodeURIComponent(customMessage.trim())}`
      : "";
    return request<VoicePreviewResponse>(
      `/api/admin/grievances/${grievanceId}/voice-preview${qs}`,
      token
    );
  },

  synthesizeVoiceAudio: async (
    token: string,
    payload: { text: string; language?: "en" | "mr" | "hi" }
  ): Promise<Blob> => {
    const res = await fetch(`${API_BASE_URL}/api/tts`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ text: payload.text, language: payload.language || "en" }),
    });
    if (!res.ok) {
      throw new Error((await res.text()) || `TTS HTTP ${res.status}`);
    }
    return await res.blob();
  },

  askAssistant: (
    token: string,
    payload: {
      question: string;
      active_grievance_id?: string | null;
      history?: Array<{ role: "user" | "assistant"; content: string }>;
    }
  ) =>
    request<CommandAssistantResponse>("/api/admin/assistant", token, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
};
