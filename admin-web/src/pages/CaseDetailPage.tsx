import {
  ArrowLeft,
  Clock,
  ExternalLink,
  Mail,
  MessageSquare,
  PhoneCall,
  Send,
  ShieldAlert,
  UserCheck,
  Volume2,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type ChangeEvent } from "react";
import {
  API_BASE_URL,
  api,
  type Category,
  type Department,
  type FullTicketDossier,
  type Grievance,
} from "../lib/api";
import {
  buildTeamDirectory,
  buildTicketStory,
  explainPolicyInPlainEnglish,
  formatActorPlain,
  formatLanguagePlain,
  formatLocationPlain,
  formatSlaPlain,
  formatStatusBadge,
} from "../lib/plainEnglish";

interface CaseDetailPageProps {
  grievanceId: string;
  token: string;
  categories: Category[];
  departments: Department[];
  onBack: () => void;
  onTicketUpdated: (updated: Grievance) => void;
  onSelectTicketId: (id: string) => void;
}

type OutreachChannel = "whatsapp" | "sms" | "voice_call" | "email";

export function CaseDetailPage({
  grievanceId,
  token,
  categories,
  departments,
  onBack,
  onTicketUpdated,
  onSelectTicketId,
}: CaseDetailPageProps) {
  const [dossier, setDossier] = useState<FullTicketDossier | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [deptId, setDeptId] = useState("");
  const [officerSelect, setOfficerSelect] = useState("");
  const [customOfficer, setCustomOfficer] = useState("");
  const [status, setStatus] = useState("In Review");
  const [resolutionText, setResolutionText] = useState("");
  const [afterImageUrl, setAfterImageUrl] = useState("");

  const [selectedChannels, setSelectedChannels] = useState<OutreachChannel[]>(["whatsapp", "voice_call"]);
  const [customOutreachMsg, setCustomOutreachMsg] = useState("");
  const [callPreviewUrl, setCallPreviewUrl] = useState<string | null>(null);
  const [callPreviewText, setCallPreviewText] = useState<string | null>(null);

  const [busy, setBusy] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const loadDossier = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await api.getFullDossier(token, grievanceId);
      setDossier(data);
      setDeptId(data.grievance.department_id);
      setOfficerSelect(data.grievance.assigned_officer);
      setStatus(data.grievance.status);
      setResolutionText(data.grievance.resolution_text || "");
      setAfterImageUrl(data.grievance.after_image_url || "");
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Failed to load complete case file");
    } finally {
      setLoading(false);
    }
  }, [token, grievanceId]);

  useEffect(() => {
    void loadDossier();
  }, [loadDossier]);

  const teamDirectory = useMemo(
    () => buildTeamDirectory(departments, categories, []),
    [departments, categories]
  );

  const selectedTeamOfficers = useMemo(() => {
    const match = teamDirectory.find((t) => t.department.department_id === deptId);
    const list = match?.suggestedOfficers || [];
    return officerSelect && !list.includes(officerSelect) ? [officerSelect, ...list] : list;
  }, [teamDirectory, deptId, officerSelect]);

  const toggleChannel = (ch: OutreachChannel) => {
    setSelectedChannels((prev) =>
      prev.includes(ch) ? prev.filter((item) => item !== ch) : [...prev, ch]
    );
  };

  const handleUploadAfterPhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !dossier) return;
    setBusy(true);
    setActionMsg(null);
    try {
      const uploaded = await api.uploadMedia(token, file, dossier.grievance.identity_hiding);
      setAfterImageUrl(uploaded.image_url);
      setActionMsg("Repair photo uploaded. Save your status update to run visual check.");
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : "Photo upload failed");
    } finally {
      setBusy(false);
    }
  };

  const handleReassign = async () => {
    if (!dossier) return;
    const targetOfficer = (customOfficer.trim() || officerSelect).trim();
    if (!targetOfficer) return;
    setBusy(true);
    setActionMsg(null);
    try {
      const updated = await api.assignGrievance(token, dossier.grievance.grievance_id, {
        department_id: deptId,
        assigned_officer: targetOfficer,
        reason: "Assigned from full Case File workspace",
      });
      onTicketUpdated({ ...updated, anonymized_alias: dossier.grievance.anonymized_alias });
      setCustomOfficer("");
      setActionMsg(`Allocated case to ${targetOfficer}.`);
      await loadDossier();
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : "Assignment failed");
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateStatus = async () => {
    if (!dossier) return;
    setBusy(true);
    setActionMsg(null);
    try {
      const updated = await api.updateStatus(token, dossier.grievance.grievance_id, {
        status,
        resolution_text: resolutionText || undefined,
        after_image_url: afterImageUrl || undefined,
      });
      onTicketUpdated({ ...updated, anonymized_alias: dossier.grievance.anonymized_alias });
      setActionMsg("Case answer & status saved; citizen status alert queued.");
      await loadDossier();
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : "Update failed");
    } finally {
      setBusy(false);
    }
  };

  const handleManualWorkOrder = async () => {
    if (!dossier) return;
    setBusy(true);
    setActionMsg(null);
    try {
      const wo = await api.createWorkOrder(token, {
        grievance_id: dossier.grievance.grievance_id,
        department_id: deptId,
        notes: "Work-order dispatched from Case File workspace",
      });
      setActionMsg(`Department work-order (${wo.mock_webhook_id}) dispatched.`);
      await loadDossier();
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : "Work-order failed");
    } finally {
      setBusy(false);
    }
  };

  const handleSendOutreach = async () => {
    if (!dossier || selectedChannels.length === 0) return;
    setBusy(true);
    setActionMsg(null);
    try {
      const res = await api.sendCitizenOutreach(token, dossier.grievance.grievance_id, {
        channels: selectedChannels,
        custom_message: customOutreachMsg.trim() || undefined,
      });
      setCustomOutreachMsg("");
      const labels = res.dispatched.map((d) => `${d.channel} (${d.status})`).join(", ");
      setActionMsg(`Citizen outreach processed: ${labels}`);
      await loadDossier();
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : "Outreach dispatch failed");
    } finally {
      setBusy(false);
    }
  };

  const handlePreviewVoiceCall = async () => {
    if (!dossier) return;
    setBusy(true);
    setActionMsg(null);
    try {
      const vp = await api.getVoicePreview(token, dossier.grievance.grievance_id, customOutreachMsg);
      setCallPreviewText(vp.call_script);
      const blob = await api.synthesizeVoiceAudio(token, { text: vp.call_script, language: "en" });
      if (callPreviewUrl) URL.revokeObjectURL(callPreviewUrl);
      setCallPreviewUrl(URL.createObjectURL(blob));
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : "Could not preview voice script");
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white border border-blue-200 rounded-2xl p-8 text-sm text-slate-600">
        Loading complete case file for {grievanceId}...
      </div>
    );
  }

  if (loadError || !dossier) {
    return (
      <div className="space-y-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-700 hover:text-slate-900"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Cases</span>
        </button>
        <div className="p-4 rounded border border-rose-300 bg-rose-50 text-sm text-rose-800">
          {loadError || "Ticket not found"}
        </div>
      </div>
    );
  }

  const {
    grievance: g,
    category: cat,
    department: dept,
    vault_summary: vault,
    historical_precedents: precedents,
    duplicate_cluster: cluster,
    work_orders: workOrders,
    notifications,
    audit_logs: auditLogs,
    category_historical_stats: catStats,
  } = dossier;

  const badge = formatStatusBadge(g.status);
  const loc = formatLocationPlain(g);
  const sla = formatSlaPlain(g);
  const mediaSrc = g.image_url?.startsWith("/uploads/") ? `${API_BASE_URL}${g.image_url}` : g.image_url;

  return (
    <div className="space-y-5 text-slate-900">
      {/* Top Navigation & Prominent Case Title */}
      <div className="bg-white border border-slate-300 rounded-2xl p-5 shadow-sm space-y-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 hover:text-blue-800"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Active Cases</span>
        </button>

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold text-slate-950">
                {cat?.subcategory || g.category_id}
              </h1>
              <span className={`px-2.5 py-0.5 rounded-md border text-xs font-semibold ${badge.className}`}>
                {badge.label}
              </span>
              {g.sensitive && (
                <span className="px-2.5 py-0.5 rounded-md bg-rose-100 text-rose-950 border border-rose-300 text-xs font-semibold">
                  Sensitive · Human Review Mandatory
                </span>
              )}
            </div>
            <div className="text-sm text-slate-800">
              <span className="font-semibold">{loc.headline}</span> ·{" "}
              <span className="text-slate-700">{loc.privacyNote}</span>
            </div>
            <div className="text-xs text-slate-700">
              Ticket <span className="font-mono font-bold text-slate-950">{g.grievance_id}</span> ·
              Filed in {formatLanguagePlain(g.original_language)} ·{" "}
              {new Date(g.created_at).toLocaleString()} · Handler:{" "}
              <span className="font-semibold text-slate-900">{formatActorPlain(g.resolution_actor)}</span>
            </div>
          </div>

          <div className="text-right space-y-1.5">
            <div className={`inline-block px-3 py-1.5 rounded-lg text-xs font-bold ${sla.toneClass}`}>
              {sla.headline}
            </div>
            <div className="text-xs font-medium text-slate-700">{sla.detail}</div>
          </div>
        </div>

        <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs font-medium text-amber-950 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0 text-amber-800" />
          <span>
            Automated summaries, precedent matches, delay forecasts, and photo checks are advisory only, not
            verified facts.
          </span>
        </div>

        {actionMsg && (
          <div className="p-3 rounded-xl bg-blue-50 border border-blue-300 text-sm text-blue-950 font-semibold">
            {actionMsg}
          </div>
        )}
      </div>

      {/* Main Two-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* LEFT 2/3: Complaint Record, Resolution Form, Outreach, Precedents, Audit */}
        <div className="lg:col-span-2 space-y-5">
          {/* 1. Complaint & Case Summary */}
          <section className="bg-white border border-blue-200 rounded-2xl p-5 space-y-3">
            <h2 className="text-base font-bold text-slate-900">What Happened</h2>
            <p className="text-sm text-slate-800 leading-relaxed">
              {buildTicketStory(g, cat || undefined, dept || undefined)}
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
              <div className="p-3 rounded bg-slate-50 border border-slate-300 space-y-1">
                <div className="text-xs font-semibold text-slate-700">Citizen Complaint Text</div>
                <div className="text-sm text-slate-900">{g.english_complaint_text}</div>
                {g.raw_complaint_text !== g.english_complaint_text && (
                  <div className="text-xs text-slate-700 pt-1">
                    Original ({formatLanguagePlain(g.original_language)}): {g.raw_complaint_text}
                  </div>
                )}
              </div>

              <div className="p-3 rounded bg-slate-50 border border-slate-300 space-y-1">
                <div className="text-xs font-semibold text-slate-700">Officer Briefing Note</div>
                <div className="text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">
                  {g.ai_explanation}
                </div>
              </div>
            </div>

            {g.dispute_reason && (
              <div className="p-3.5 rounded bg-purple-50 border border-purple-300 text-sm text-purple-900">
                <span className="font-bold">Citizen Dispute #{g.dispute_count}:</span>{" "}
                {g.dispute_reason}
              </div>
            )}

            {mediaSrc && (
              <div className="p-3 rounded border border-slate-300 space-y-1.5">
                <div className="text-xs font-semibold text-slate-600">Attached Photo Evidence</div>
                {g.image_url?.startsWith("/uploads/") ? (
                  <img
                    src={mediaSrc}
                    alt="Uploaded complaint evidence"
                    className="max-h-56 rounded border border-slate-300"
                  />
                ) : (
                  <div className="text-xs font-mono text-slate-600">{g.image_url}</div>
                )}
                {g.ai_image_assessment && (
                  <div className="text-xs text-slate-700">{g.ai_image_assessment}</div>
                )}
              </div>
            )}
          </section>

          {/* 2. Answer & Resolve Case */}
          <section className="bg-white border border-blue-200 rounded-2xl p-5 space-y-3">
            <h2 className="text-base font-bold text-slate-900">
              Official Answer &amp; Case Status Update
            </h2>
            <p className="text-xs text-slate-600">
              Write the action taken or answer for the citizen. Updating status records a permanent audit
              log and sends a status alert automatically.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Case Status
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="w-full border border-blue-200 rounded-xl px-3 py-2 text-sm bg-white"
                >
                  {["Submitted", "In Review", "In Progress", "Resolved", "Closed", "Escalated"].map(
                    (s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    )
                  )}
                </select>
              </div>

              {!g.identity_hiding && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Before/After Proof Photo (Optional)
                  </label>
                  <label className="block border border-dashed border-blue-200 rounded-xl px-3 py-2 text-sm text-center cursor-pointer text-slate-700 hover:bg-slate-50">
                    <span>{afterImageUrl ? "After Photo Ready (Replace)" : "Upload After-Repair Photo"}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => void handleUploadAfterPhoto(e)}
                      className="hidden"
                    />
                  </label>
                </div>
              )}
            </div>

            <textarea
              rows={3}
              value={resolutionText}
              onChange={(e) => setResolutionText(e.target.value)}
              placeholder="Write the official department response / inspection result..."
              className="w-full border border-blue-200 rounded-xl px-3 py-2 text-sm bg-white"
            />

            {g.ai_verification_assessment && (
              <div className="p-2.5 rounded bg-sky-50 border border-sky-300 text-xs text-sky-900">
                {g.ai_verification_assessment}
              </div>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleUpdateStatus()}
              className="px-4 py-2 rounded bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 disabled:opacity-50"
            >
              Save Answer &amp; Update Case Status
            </button>
          </section>

          {/* 3. Direct Multi-Channel Citizen Outreach (WhatsApp, Twilio SMS, Autonomous Voice Call, Email) */}
          <section className="bg-white border border-slate-300 rounded-2xl p-5 shadow-sm space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-950">
                WhatsApp, Twilio SMS &amp; Autonomous Voice Call
              </h2>
              <span className="text-xs font-semibold text-slate-700">
                Contact: {vault.masked_phone || "No phone"} · {vault.masked_email || "No email"}
              </span>
            </div>

            {g.identity_hiding || g.sensitive ? (
              <div className="p-4 rounded-xl bg-rose-50 border border-rose-300 text-xs text-rose-950 space-y-1.5">
                <div className="font-bold">
                  Survivor &amp; Privacy Safeguard Active: External Calls &amp; WhatsApp Disabled
                </div>
                <p className="leading-relaxed">
                  For Women Safety, Child Safety, and Identity-Protected complaints, automated outbound
                  calls, WhatsApp pushes, and SMS alerts are disabled because household members or third
                  parties may see lock-screen previews or answer shared phones. Updates remain accessible
                  exclusively inside the PIN/alias-protected Citizen App.
                </p>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { id: "whatsapp", label: "WhatsApp Update", icon: MessageSquare },
                      { id: "sms", label: "Twilio SMS", icon: Send },
                      { id: "voice_call", label: "Autonomous Voice Call", icon: PhoneCall },
                      { id: "email", label: "Email Update", icon: Mail },
                    ] as const
                  ).map(({ id, label, icon: Icon }) => {
                    const active = selectedChannels.includes(id);
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => toggleChannel(id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold ${
                          active
                            ? "bg-blue-600 text-white border-blue-600"
                            : "bg-white text-slate-800 border-blue-200 hover:bg-blue-50"
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>

                <input
                  type="text"
                  value={customOutreachMsg}
                  onChange={(e) => setCustomOutreachMsg(e.target.value)}
                  placeholder="Optional custom update note (e.g. Repair team arriving tomorrow at 10 AM)..."
                  className="w-full border border-blue-300 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 bg-white"
                />

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={busy || selectedChannels.length === 0}
                    onClick={() => void handleSendOutreach()}
                    className="px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 disabled:opacity-50"
                  >
                    Send Status Update ({selectedChannels.length} channel{selectedChannels.length === 1 ? "" : "s"})
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handlePreviewVoiceCall()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-blue-300 bg-blue-50 text-blue-950 text-xs font-bold hover:bg-blue-100 disabled:opacity-50"
                  >
                    <Volume2 className="w-4 h-4" />
                    <span>Hear Autonomous Call Script</span>
                  </button>
                </div>

                {callPreviewText && (
                  <div className="p-3.5 rounded-xl bg-blue-50/40 border border-blue-200 space-y-2">
                    <div className="text-xs font-bold text-slate-800">Spoken Call Script Preview:</div>
                    <div className="text-xs text-slate-900 leading-relaxed">&ldquo;{callPreviewText}&rdquo;</div>
                    {callPreviewUrl && <audio controls autoPlay src={callPreviewUrl} className="w-full h-9" />}
                  </div>
                )}
              </>
            )}
          </section>

          {/* 4. Matched Past Cases from 800-Row History */}
          <section className="bg-white border border-blue-200 rounded-2xl p-5 space-y-3">
            <h2 className="text-base font-bold text-slate-900">
              Similar Past Cases from the 800-Record Dataset ({precedents.length})
            </h2>
            {precedents.length === 0 ? (
              <div className="text-sm text-slate-700">No historical precedents linked to this case.</div>
            ) : (
              <div className="space-y-3">
                {precedents.map((p) => (
                  <div
                    key={p.grievance_id}
                    className="p-3.5 rounded border border-slate-300 bg-slate-50 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-semibold text-slate-900">
                        <span className="font-mono">{p.grievance_id}</span> · {p.subcategory} (
                        {p.broad_location_taluka})
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        {typeof p.similarity === "number" && (
                          <span className="px-2 py-0.5 rounded bg-sky-100 text-sky-900 font-semibold">
                            {(p.similarity * 100).toFixed(0)}% match
                          </span>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded font-semibold ${
                            p.citizen_feedback === "Satisfied"
                              ? "bg-sky-100 text-blue-900"
                              : p.citizen_feedback === "Not satisfied"
                                ? "bg-rose-100 text-rose-900"
                                : "bg-slate-200 text-slate-800"
                          }`}
                        >
                          {p.status} · Feedback: {p.citizen_feedback || "None"}
                        </span>
                      </div>
                    </div>
                    <div className="text-xs text-slate-700">
                      <span className="font-semibold">Past complaint:</span> {p.complaint_text}
                    </div>
                    {p.resolution_text && (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-800 bg-white p-2 rounded border border-slate-300">
                        <span>
                          <span className="font-semibold">Past resolution ({p.resolution_actor}):</span>{" "}
                          {p.resolution_text}
                        </span>
                        <button
                          type="button"
                          onClick={() => setResolutionText(p.resolution_text || "")}
                          className="px-2 py-1 rounded bg-blue-600 text-white text-[11px] shrink-0"
                        >
                          Use as Draft
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 5. Work Orders, Outreach Log & Case Timeline */}
          <section className="bg-white border border-blue-200 rounded-2xl p-5 space-y-4">
            <h2 className="text-base font-bold text-slate-900">
              Complete Activity, Work-Orders &amp; Communication Log
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded border border-slate-300 space-y-2">
                <div className="font-semibold text-slate-800">
                  Department Work-Orders ({workOrders.length})
                </div>
                {workOrders.length === 0 ? (
                  <div className="text-slate-700">None logged yet.</div>
                ) : (
                  workOrders.map((w) => (
                    <div key={w.work_order_id} className="p-2 rounded bg-slate-50 border border-slate-300">
                      <div className="font-mono font-semibold text-slate-900">
                        {w.mock_webhook_id} · {w.dispatch_status}
                      </div>
                      <div className="text-slate-700">
                        {w.created_by} · {new Date(w.created_at).toLocaleString()}
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="p-3 rounded border border-slate-300 space-y-2">
                <div className="font-semibold text-slate-800">
                  Citizen Notifications Sent ({notifications.length})
                </div>
                {notifications.length === 0 ? (
                  <div className="text-slate-700">None sent yet.</div>
                ) : (
                  notifications.map((n) => (
                    <div key={n.id} className="p-2 rounded bg-slate-50 border border-slate-300 space-y-0.5">
                      <div className="font-mono font-semibold text-slate-900">
                        {n.channel} · {n.recipient_masked} · {n.status}
                      </div>
                      <div className="text-slate-700">{n.message_body}</div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                <span>Chronological Audit Trail ({auditLogs.length} Events)</span>
              </div>
              <div className="border-l-2 border-slate-300 pl-3 space-y-2.5 text-xs">
                {auditLogs.map((ev) => (
                  <div key={ev.id} className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-900">{ev.agent_or_user_name}</span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-xs">
                        {ev.actor}
                      </span>
                      <span className="text-xs text-slate-600">
                        {new Date(ev.created_at).toLocaleString()}
                      </span>
                    </div>
                    <div className="text-slate-700">{ev.decision_summary}</div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>

        {/* RIGHT 1/3: Team Allocation, Policy Gate, Privacy Vault, Category Benchmarks, Cluster, Trace */}
        <div className="space-y-4 text-xs">
          {/* Team Allocation */}
          <section className="bg-white border border-blue-200 rounded-2xl p-4 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <UserCheck className="w-4 h-4 text-blue-700" />
              <span>Team &amp; Officer Assignment</span>
            </h3>
            {dept && (
              <div className="p-2.5 rounded bg-slate-50 border border-slate-300 space-y-1">
                <div className="font-semibold text-slate-900">{dept.department_name}</div>
                <div className="text-slate-600">{dept.service_scope}</div>
                <div className="text-[11px] text-slate-700 font-mono">
                  {dept.mock_webhook_id} · {dept.contact_email_demo}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <select
                value={deptId}
                onChange={(e) => {
                  const newDept = e.target.value;
                  setDeptId(newDept);
                  const team = teamDirectory.find((t) => t.department.department_id === newDept);
                  if (team) setOfficerSelect(team.primaryOfficer);
                }}
                className="w-full border border-blue-200 rounded-xl px-2.5 py-1.5 bg-white"
              >
                {departments.map((d) => (
                  <option key={d.department_id} value={d.department_id}>
                    {d.department_name} ({d.department_id})
                  </option>
                ))}
              </select>

              <select
                value={officerSelect}
                onChange={(e) => setOfficerSelect(e.target.value)}
                className="w-full border border-blue-200 rounded-xl px-2.5 py-1.5 bg-white"
              >
                {selectedTeamOfficers.map((roleName) => (
                  <option key={roleName} value={roleName}>
                    {roleName}
                  </option>
                ))}
              </select>

              <input
                type="text"
                value={customOfficer}
                onChange={(e) => setCustomOfficer(e.target.value)}
                placeholder="Or enter specific officer name..."
                className="w-full border border-blue-200 rounded-xl px-2.5 py-1.5 bg-white"
              />
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleReassign()}
                className="w-full px-3 py-2 rounded bg-blue-600 text-white font-semibold hover:bg-blue-700 disabled:opacity-50"
              >
                Save Officer Assignment
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleManualWorkOrder()}
                className="w-full px-3 py-2 rounded border border-slate-300 bg-white text-slate-800 font-medium hover:bg-slate-50 disabled:opacity-50"
              >
                Dispatch Department Work-Order
              </button>
            </div>
          </section>

          {/* Policy Rule */}
          <section className="bg-white border border-blue-200 rounded-2xl p-4 space-y-2">
            <h3 className="text-sm font-bold text-slate-900">Policy Rule Applied</h3>
            <p className="text-slate-800 leading-relaxed">
              {explainPolicyInPlainEnglish(g, cat || undefined)}
            </p>
            {cat && (
              <div className="p-2.5 rounded bg-slate-50 border border-slate-300 text-[11px] space-y-1 text-slate-600">
                <div>
                  <span className="font-semibold text-slate-800">Dataset Rule:</span> {cat.category_id} ·
                  SLA {cat.sla_days}d · Default {cat.default_priority}
                </div>
                <div>
                  Sensitive: {String(cat.sensitive)} · Identity Protected: {String(cat.identity_hiding)} ·
                  Auto-Close Allowed: {String(cat.auto_resolution_allowed)}
                </div>
              </div>
            )}
          </section>

          {/* Category Historical Benchmark */}
          {catStats && (
            <section className="bg-white border border-blue-200 rounded-2xl p-4 space-y-2">
              <h3 className="text-sm font-bold text-slate-900">
                800-Row Benchmark ({g.category_id})
              </h3>
              <div className="grid grid-cols-2 gap-2">
                <div className="p-2 rounded bg-slate-50 border border-slate-300">
                  <div className="text-slate-700 text-xs">Delay Rate</div>
                  <div className="font-bold text-base text-rose-700">
                    {(catStats.breach_rate * 100).toFixed(0)}%
                  </div>
                </div>
                <div className="p-2 rounded bg-slate-50 border border-slate-300">
                  <div className="text-slate-700 text-xs">Avg Days</div>
                  <div className="font-bold text-base text-slate-900">
                    {catStats.avg_resolution_days}d
                  </div>
                </div>
                <div className="p-2 rounded bg-blue-50 border border-blue-100">
                  <div className="text-blue-800 text-xs">Past Satisfied</div>
                  <div className="font-bold text-sm text-blue-900">
                    {catStats.satisfied_cases ?? "—"}
                  </div>
                </div>
                <div className="p-2 rounded bg-amber-50 border border-amber-100">
                  <div className="text-amber-800 text-xs">Past Dissatisfied</div>
                  <div className="font-bold text-sm text-amber-900">
                    {catStats.not_satisfied_cases ?? "—"}
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Duplicate Siblings */}
          {cluster && (
            <section className="bg-white border border-blue-200 rounded-2xl p-4 space-y-2">
              <h3 className="text-sm font-bold text-slate-900">
                Linked Duplicate Reports ({cluster.tickets.length})
              </h3>
              <div className="text-[11px] text-slate-600">{cluster.title}</div>
              <div className="space-y-1.5">
                {cluster.tickets.map((t) => (
                  <button
                    key={t.grievance_id}
                    type="button"
                    onClick={() => onSelectTicketId(t.grievance_id)}
                    className={`w-full text-left p-2 rounded border ${
                      t.grievance_id === g.grievance_id
                        ? "border-blue-400 bg-blue-50"
                        : "border-slate-300 bg-slate-50 hover:bg-slate-100"
                    }`}
                  >
                    <div className="font-mono font-semibold text-slate-900">{t.grievance_id}</div>
                    <div className="text-[11px] text-slate-600 truncate">{t.ai_summary}</div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Privacy & Langfuse Proof */}
          <section className="bg-white border border-blue-200 rounded-2xl p-4 space-y-2">
            <h3 className="text-sm font-bold text-slate-900">Observability Trace &amp; Vault</h3>
            <div className="text-slate-600">
              Vault Alias: <span className="font-mono font-semibold">{vault.anonymized_alias}</span>
            </div>
            {g.langfuse_trace_url ? (
              <a
                href={g.langfuse_trace_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-blue-700 font-semibold hover:underline"
              >
                <span>Open Public Langfuse Trace</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            ) : (
              <div className="text-slate-600 font-mono">Trace ID: {g.langfuse_trace_id || "—"}</div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
