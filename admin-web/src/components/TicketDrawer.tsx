import { Clock, ExternalLink, ShieldAlert, UserCheck, X } from "lucide-react";
import { useEffect, useMemo, useState, type ChangeEvent } from "react";
import {
  API_BASE_URL,
  api,
  type AuditLogEntry,
  type Category,
  type Department,
  type Grievance,
} from "../lib/api";
import {
  buildTeamDirectory,
  buildTicketStory,
  explainPolicyInPlainEnglish,
  formatActorPlain,
  formatLocationPlain,
  formatSlaPlain,
  formatStatusBadge,
} from "../lib/plainEnglish";

interface TicketDrawerProps {
  ticket: Grievance;
  categories: Category[];
  departments: Department[];
  token: string;
  onClose: () => void;
  onUpdated: (updated: Grievance) => void;
}

export function TicketDrawer({
  ticket,
  categories,
  departments,
  token,
  onClose,
  onUpdated,
}: TicketDrawerProps) {
  const [deptId, setDeptId] = useState(ticket.department_id);
  const [officerSelect, setOfficerSelect] = useState(ticket.assigned_officer);
  const [customOfficer, setCustomOfficer] = useState("");
  const [status, setStatus] = useState(ticket.status);
  const [resolutionText, setResolutionText] = useState(ticket.resolution_text || "");
  const [afterImageUrl, setAfterImageUrl] = useState(ticket.after_image_url || "");
  const [timeline, setTimeline] = useState<AuditLogEntry[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const category = useMemo(
    () => categories.find((c) => c.category_id === ticket.category_id),
    [categories, ticket.category_id]
  );
  const department = useMemo(
    () => departments.find((d) => d.department_id === ticket.department_id),
    [departments, ticket.department_id]
  );
  const teamDirectory = useMemo(
    () => buildTeamDirectory(departments, categories, []),
    [departments, categories]
  );
  const selectedTeamOfficers = useMemo(() => {
    const match = teamDirectory.find((t) => t.department.department_id === deptId);
    const list = match?.suggestedOfficers || [];
    return officerSelect && !list.includes(officerSelect) ? [officerSelect, ...list] : list;
  }, [teamDirectory, deptId, officerSelect]);

  useEffect(() => {
    setDeptId(ticket.department_id);
    setOfficerSelect(ticket.assigned_officer);
    setCustomOfficer("");
    setStatus(ticket.status);
    setResolutionText(ticket.resolution_text || "");
    setAfterImageUrl(ticket.after_image_url || "");
  }, [ticket]);

  useEffect(() => {
    let active = true;
    void api
      .getAuditLogs(token, ticket.grievance_id)
      .then((res) => {
        if (active) setTimeline(res.logs);
      })
      .catch(() => {
        // Timeline is supplemental inside the drawer.
      });
    return () => {
      active = false;
    };
  }, [token, ticket.grievance_id, ticket.updated_at]);

  const handleUploadAfterPhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setMsg(null);
    try {
      const uploaded = await api.uploadMedia(token, file, ticket.identity_hiding);
      setAfterImageUrl(uploaded.image_url);
      setMsg("After-repair photo uploaded; click Update Status below to run AI visual check.");
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  };

  const handleReassign = async () => {
    const targetOfficer = (customOfficer.trim() || officerSelect).trim();
    if (!targetOfficer) return;
    setBusy(true);
    setMsg(null);
    try {
      const updated = await api.assignGrievance(token, ticket.grievance_id, {
        department_id: deptId,
        assigned_officer: targetOfficer,
        reason: "Allocated by supervisor from Command Centre case drawer",
      });
      onUpdated({ ...updated, anonymized_alias: ticket.anonymized_alias });
      setCustomOfficer("");
      setMsg(`Task allocated to ${targetOfficer} and recorded under HUMAN_OFFICER.`);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Reassign failed");
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateStatus = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const updated = await api.updateStatus(token, ticket.grievance_id, {
        status,
        resolution_text: resolutionText || undefined,
        after_image_url: afterImageUrl || undefined,
      });
      onUpdated({ ...updated, anonymized_alias: ticket.anonymized_alias });
      setMsg("Status updated and privacy-safe citizen notification sent.");
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Status update failed");
    } finally {
      setBusy(false);
    }
  };

  const handleManualWorkOrder = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const wo = await api.createWorkOrder(token, {
        grievance_id: ticket.grievance_id,
        department_id: deptId,
        notes: "Manual field work-order dispatched by Command Officer",
      });
      setMsg(`Department work-order (${wo.mock_webhook_id}) dispatched.`);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Work-order failed");
    } finally {
      setBusy(false);
    }
  };

  const resolveMediaUrl = (url: string | null) => {
    if (!url) return null;
    return url.startsWith("/uploads/") ? `${API_BASE_URL}${url}` : url;
  };

  const statusBadge = formatStatusBadge(ticket.status);
  const loc = formatLocationPlain(ticket);
  const sla = formatSlaPlain(ticket);

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex justify-end">
      <div className="w-full max-w-2xl bg-white h-full overflow-y-auto shadow-xl p-6 space-y-5 text-xs">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-200 pb-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-base font-bold text-slate-900">
                {category?.subcategory || ticket.category_id}
              </span>
              <span className="font-mono text-xs text-slate-500">{ticket.grievance_id}</span>
              <span
                className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${statusBadge.className}`}
              >
                {statusBadge.label}
              </span>
              {ticket.sensitive && (
                <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-semibold text-[11px]">
                  Protected · Human Review Only
                </span>
              )}
            </div>
            <div className="text-slate-600">
              Reporter Alias:{" "}
              <span className="font-mono font-semibold text-slate-800">
                {ticket.anonymized_alias || "ANON"}
              </span>{" "}
              · {loc.headline} ({loc.privacyNote})
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded hover:bg-slate-100 text-slate-500"
            aria-label="Close drawer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 rounded border border-amber-200 bg-amber-50 text-amber-900 flex items-start gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            AI summaries, past case matches, SLA delay forecasts, and photo checks are{" "}
            <span className="font-semibold">advisory recommendations only — not verified facts</span>.
          </div>
        </div>

        {msg && (
          <div className="p-2.5 rounded border border-emerald-200 bg-emerald-50 text-emerald-900 font-medium">
            {msg}
          </div>
        )}

        {/* Plain-English Story So Far */}
        <section className="p-3.5 rounded-lg bg-slate-900 text-slate-100 space-y-1.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-emerald-400">
            Plain-English Case Briefing (What Has Happened)
          </div>
          <p className="text-sm text-white leading-relaxed">
            {buildTicketStory(ticket, category, department)}
          </p>
        </section>

        {/* Complaint Evidence */}
        <section className="space-y-2">
          <h3 className="font-semibold text-slate-900 uppercase text-[11px]">
            Citizen Complaint Details
          </h3>
          <div className="p-3 rounded border border-slate-200 bg-slate-50 space-y-2">
            <div>
              <span className="font-semibold text-slate-700">Summary:</span>{" "}
              <span className="text-slate-900">{ticket.ai_summary}</span>
            </div>
            <div>
              <span className="font-semibold text-slate-700">Translated Complaint:</span>{" "}
              <span className="text-slate-800">{ticket.english_complaint_text}</span>
            </div>
            {ticket.image_url && (
              <div className="pt-1 space-y-1">
                <div className="font-semibold text-slate-700">Uploaded Photo Evidence:</div>
                {ticket.image_url.startsWith("/uploads/") ? (
                  <img
                    src={resolveMediaUrl(ticket.image_url) || undefined}
                    alt="Complaint evidence"
                    className="max-h-40 rounded border border-slate-200"
                  />
                ) : (
                  <div className="text-slate-600">
                    Stored in private Supabase bucket ({ticket.image_url}; EXIF GPS stripped if sensitive)
                  </div>
                )}
                {ticket.ai_image_assessment && (
                  <div className="text-slate-700 italic">{ticket.ai_image_assessment}</div>
                )}
              </div>
            )}
            {ticket.dispute_reason && (
              <div className="p-2.5 rounded bg-purple-50 border border-purple-200 text-purple-900">
                <span className="font-bold">Citizen Dispute #{ticket.dispute_count}:</span>{" "}
                {ticket.dispute_reason}
              </div>
            )}
          </div>
        </section>

        {/* Plain-English Policy & Metrics */}
        <section className="space-y-2">
          <h3 className="font-semibold text-slate-900 uppercase text-[11px]">
            Why the Policy Gate Decided This
          </h3>
          <div className="p-3 rounded border border-slate-200 bg-slate-50 space-y-1.5 text-slate-800 leading-relaxed">
            <p>{explainPolicyInPlainEnglish(ticket, category)}</p>
            <div className="text-[11px] font-mono text-slate-500">
              Dataset Rule: {ticket.category_id} ({ticket.policy_gate_reason})
            </div>
          </div>
        </section>

        <section className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div className="p-2.5 rounded border border-slate-200">
            <div className="text-slate-500 text-[10px]">AI Certainty</div>
            <div className="font-bold text-slate-900 mt-0.5">
              {(ticket.confidence_score * 100).toFixed(0)}%
            </div>
          </div>
          <div className="p-2.5 rounded border border-slate-200">
            <div className="text-slate-500 text-[10px]">Citizen Tone</div>
            <div className="font-bold text-slate-900 mt-0.5">{ticket.sentiment || "Normal"}</div>
          </div>
          <div className="p-2.5 rounded border border-slate-200">
            <div className="text-slate-500 text-[10px]">Deadline Status</div>
            <div className="font-bold text-slate-900 mt-0.5">{sla.headline}</div>
          </div>
          <div className="p-2.5 rounded border border-slate-200">
            <div className="text-slate-500 text-[10px]">Resolution Handler</div>
            <div className="font-bold text-slate-900 mt-0.5">
              {formatActorPlain(ticket.resolution_actor)}
            </div>
          </div>
        </section>

        {/* Officer AI Playbook */}
        <section className="space-y-2">
          <h3 className="font-semibold text-slate-900 uppercase text-[11px]">
            Suggested Field Playbook (from AI &amp; Past Cases)
          </h3>
          <pre className="p-3 rounded border border-slate-200 bg-white whitespace-pre-wrap font-sans text-slate-800 leading-relaxed">
            {ticket.ai_explanation}
          </pre>
        </section>

        {/* Task Allocation & Status Actions */}
        <section className="border border-slate-200 rounded-lg p-4 space-y-3 bg-slate-50">
          <h3 className="font-bold text-slate-900 flex items-center gap-1.5 text-xs">
            <UserCheck className="w-4 h-4 text-emerald-700" />
            <span>Allocate Task to Team / Officer &amp; Update Status</span>
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Responsible Department
              </label>
              <select
                value={deptId}
                onChange={(e) => {
                  const newDept = e.target.value;
                  setDeptId(newDept);
                  const team = teamDirectory.find((t) => t.department.department_id === newDept);
                  if (team) setOfficerSelect(team.primaryOfficer);
                }}
                className="w-full border border-slate-300 rounded px-2 py-1.5 bg-white"
              >
                {departments.map((d) => (
                  <option key={d.department_id} value={d.department_id}>
                    {d.department_name} ({d.department_id})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Select Officer Role
              </label>
              <select
                value={officerSelect}
                onChange={(e) => setOfficerSelect(e.target.value)}
                className="w-full border border-slate-300 rounded px-2 py-1.5 bg-white"
              >
                {selectedTeamOfficers.map((roleName) => (
                  <option key={roleName} value={roleName}>
                    {roleName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <input
            type="text"
            value={customOfficer}
            onChange={(e) => setCustomOfficer(e.target.value)}
            placeholder="Optional: type a specific inspector name to override..."
            className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white"
          />

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleReassign()}
              className="px-3 py-1.5 rounded bg-slate-900 text-white font-medium hover:bg-slate-800 disabled:opacity-50"
            >
              Allocate Task to Officer
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleManualWorkOrder()}
              className="px-3 py-1.5 rounded border border-slate-300 bg-white text-slate-800 hover:bg-slate-100 disabled:opacity-50"
            >
              Send Department Work-Order
            </button>
          </div>

          <div className="border-t border-slate-200 pt-3 space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="border border-slate-300 rounded px-2 py-1.5 bg-white"
              >
                {["Submitted", "In Review", "In Progress", "Resolved", "Closed", "Escalated"].map(
                  (s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  )
                )}
              </select>
              {!ticket.identity_hiding && (
                <label className="border border-dashed border-slate-300 rounded px-2 py-1.5 bg-white cursor-pointer text-slate-600 text-center">
                  <span>{afterImageUrl ? "After-Repair Photo Attached" : "Upload After-Repair Photo"}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handleUploadAfterPhoto(e)}
                    className="hidden"
                  />
                </label>
              )}
            </div>

            <textarea
              rows={2}
              value={resolutionText}
              onChange={(e) => setResolutionText(e.target.value)}
              placeholder="Write plain-English resolution update for the citizen..."
              className="w-full border border-slate-300 rounded px-2 py-1.5 bg-white"
            />

            {ticket.ai_verification_assessment && (
              <div className="p-2 rounded bg-sky-50 border border-sky-200 text-sky-900">
                {ticket.ai_verification_assessment}
              </div>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleUpdateStatus()}
              className="px-3 py-1.5 rounded bg-emerald-600 text-white hover:bg-emerald-500 font-semibold disabled:opacity-50"
            >
              Update Status &amp; Notify Citizen
            </button>
          </div>
        </section>

        {/* Chronological Event Timeline */}
        <section className="space-y-2">
          <h3 className="font-semibold text-slate-900 uppercase text-[11px] flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-slate-500" />
            <span>Step-by-Step Case Timeline ({timeline.length} Events)</span>
          </h3>
          {timeline.length === 0 ? (
            <div className="text-slate-500">No events recorded yet.</div>
          ) : (
            <div className="border-l-2 border-slate-200 pl-3 space-y-2.5">
              {timeline.map((ev) => (
                <div key={ev.id} className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-900">{ev.agent_or_user_name}</span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px]">
                      {ev.actor}
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {new Date(ev.created_at).toLocaleString()}
                    </span>
                  </div>
                  <div className="text-slate-700">{ev.decision_summary}</div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Past Precedents */}
        <section className="space-y-2">
          <h3 className="font-semibold text-slate-900 uppercase text-[11px]">
            Similar Past Cases Retrieved from 800-Row History (Supporting Evidence Only)
          </h3>
          {ticket.retrieved_case_ids && ticket.retrieved_case_ids.length > 0 ? (
            <div className="space-y-1.5">
              {ticket.retrieved_case_ids.map((ref, i) => (
                <div
                  key={typeof ref === "string" ? ref : `${ref.grievance_id}-${i}`}
                  className="p-2 rounded border border-slate-200 flex items-center justify-between"
                >
                  <span className="font-mono font-semibold">
                    {typeof ref === "string" ? ref : ref.grievance_id}
                  </span>
                  {typeof ref !== "string" && (
                    <span className="text-slate-600">
                      {ref.category_id} · {ref.taluka} Taluka · {ref.status} ({ref.resolution_actor}) ·{" "}
                      {typeof ref.similarity === "number"
                        ? `${(ref.similarity * 100).toFixed(0)}% match`
                        : "—"}
                    </span>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="text-slate-500">No historical precedents attached.</div>
          )}
        </section>

        <section className="space-y-1 border-t border-slate-200 pt-3">
          <div className="font-semibold text-slate-900 uppercase text-[11px]">
            Public AI Decision Trace (Langfuse)
          </div>
          {ticket.langfuse_trace_url ? (
            <a
              href={ticket.langfuse_trace_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-emerald-700 hover:underline font-semibold"
            >
              <span>Inspect Step-by-Step AI Thought Trace ({ticket.langfuse_trace_id})</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          ) : (
            <div className="text-slate-500 font-mono">
              Trace ID: {ticket.langfuse_trace_id || "local-dev"}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
