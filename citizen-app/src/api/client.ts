import { Platform } from "react-native";

export const PRODUCTION_COMMAND_CENTRE_URL = "https://nivaran.3.27.224.177.sslip.io";

export function getDefaultApiBaseUrl(): string {
  const envUrl = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (envUrl) return envUrl;
  return PRODUCTION_COMMAND_CENTRE_URL;
}

export interface IntakeDraftResponse {
  detected_language: string;
  transcript_text: string;
  english_complaint_text: string;
  suggested_category_id: string;
  suggested_category: string;
  suggested_subcategory: string;
  broad_location_taluka: string;
  broad_location_locality: string;
  geo_lat: number | null;
  geo_lng: number | null;
  urgency: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  sentiment: string;
  confidence_score: number;
  missing_details: string[];
  ai_summary: string;
  ai_image_assessment: string | null;
  requires_human_review_preview: boolean;
  identity_hiding_preview: boolean;
  advisory_disclaimer: string;
}

export interface CitizenGrievance {
  grievance_id: string;
  anonymized_alias: string | null;
  category_id: string;
  department_id: string;
  broad_location_taluka: string;
  broad_location_locality: string;
  location_precision: string;
  priority: string;
  status: string;
  sensitive: boolean;
  identity_hiding: boolean;
  ai_summary: string;
  policy_gate_reason: string;
  sla_days: number;
  due_at: string;
  sla_alert_status: string;
  resolution_actor: string;
  resolution_text: string | null;
  dispute_reason: string | null;
  dispute_count: number;
  langfuse_trace_url: string | null;
  created_at: string;
}

async function apiRequest<T>(
  baseUrl: string,
  path: string,
  token: string | null,
  init: RequestInit = {}
): Promise<T> {
  const isFormData = typeof FormData !== "undefined" && init.body instanceof FormData;
  const headers: Record<string, string> = {
    ...(isFormData ? {} : { "Content-Type": "application/json" }),
    ...(init.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(`${baseUrl.replace(/\/$/, "")}${path}`, { ...init, headers });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(errText || `HTTP ${res.status}`);
  }
  return (await res.json()) as T;
}

export const citizenApi = {
  checkHealth: (baseUrl: string) =>
    apiRequest<{ status: string; mode?: string }>(baseUrl, "/api/health", null),

  getCitizenToken: (
    baseUrl: string,
    payload: { user_id?: string; name: string; phone?: string }
  ) =>
    apiRequest<{ access_token: string; display_name: string }>(
      baseUrl,
      "/api/auth/demo-token",
      null,
      {
        method: "POST",
        body: JSON.stringify({ role: "citizen", ...payload }),
      }
    ),

  uploadImage: async (
    baseUrl: string,
    token: string,
    uri: string,
    mimeType: string,
    hideIdentity: boolean
  ): Promise<{ image_url: string; exif_lat: number | null; exif_lng: number | null; exif_stripped: boolean }> => {
    const form = new FormData();
    if (Platform.OS === "web") {
      const resp = await fetch(uri);
      const blob = await resp.blob();
      form.append("file", blob, "complaint.jpg");
    } else {
      form.append("file", {
        uri,
        name: "complaint.jpg",
        type: mimeType || "image/jpeg",
      } as unknown as Blob);
    }
    form.append("hide_identity", String(hideIdentity));
    return apiRequest(baseUrl, "/api/media/upload", token, {
      method: "POST",
      body: form,
    });
  },

  createIntakeDraft: (
    baseUrl: string,
    token: string,
    payload: {
      complaint_text: string;
      language: "en" | "mr" | "hi" | "auto";
      taluka?: string;
      locality?: string;
      geo_lat?: number | null;
      geo_lng?: number | null;
      image_url?: string | null;
      audio_base64?: string | null;
      audio_mime_type?: string | null;
      anonymous: boolean;
    }
  ) =>
    apiRequest<IntakeDraftResponse>(baseUrl, "/api/grievances/intake-draft", token, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  submitConfirmedGrievance: (
    baseUrl: string,
    token: string,
    payload: {
      raw_complaint_text: string;
      english_complaint_text: string;
      original_language: string;
      category_id: string;
      broad_location_taluka: string;
      broad_location_locality: string;
      geo_lat: number | null;
      geo_lng: number | null;
      image_url: string | null;
      ai_image_assessment: string | null;
      audio_base64?: string | null;
      audio_mime_type?: string | null;
      sentiment: string;
      confidence_score: number;
      anonymous: boolean;
      citizen_name?: string;
      citizen_phone?: string;
      confirmed_by_citizen: boolean;
    }
  ) =>
    apiRequest<CitizenGrievance>(baseUrl, "/api/grievances", token, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getMyGrievances: (baseUrl: string, token: string) =>
    apiRequest<CitizenGrievance[]>(baseUrl, "/api/grievances/my", token),

  disputeOrConfirm: (
    baseUrl: string,
    token: string,
    grievanceId: string,
    payload: { action: "confirm" | "dispute"; reason?: string }
  ) =>
    apiRequest<CitizenGrievance>(baseUrl, `/api/grievances/${grievanceId}/dispute`, token, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  synthesizeTts: async (
    baseUrl: string,
    token: string,
    payload: { text: string; language: "en" | "mr" | "hi" }
  ): Promise<{ bytes: ArrayBuffer; contentType: string }> => {
    const res = await fetch(`${baseUrl.replace(/\/$/, "")}/api/tts`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new Error(`TTS failed: HTTP ${res.status}`);
    }
    const bytes = await res.arrayBuffer();
    const contentType = res.headers.get("content-type") || "audio/mpeg";
    return { bytes, contentType };
  },
};
