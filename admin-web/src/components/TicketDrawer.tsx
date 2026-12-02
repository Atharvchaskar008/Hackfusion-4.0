import { ExternalLink, ShieldAlert, X } from "lucide-react";
import type { Grievance } from "../lib/api";

interface TicketDrawerProps {
  ticket: Grievance;
  onClose: () => void;
}

export function TicketDrawer({ ticket, onClose }: TicketDrawerProps) {
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex justify-end">
      <div className="w-full max-w-2xl bg-white h-full overflow-y-auto shadow-xl p-6 space-y-5 text-xs">
        <div className="flex items-start justify-between border-b border-slate-200 pb-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-sm font-bold text-slate-900">
                {ticket.grievance_id}
              </span>
              <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                {ticket.status}
              </span>
              {ticket.sensitive && (
                <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-semibold">
                  SENSITIVE · HUMAN ONLY
                </span>
              )}
            </div>
            <div className="text-slate-500 mt-1">
              Reporter Alias: <span className="font-mono">{ticket.anonymized_alias || "ANON"}</span> ·{" "}
              {ticket.broad_location_locality}, {ticket.broad_location_taluka} ({ticket.location_precision})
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
            AI summaries, retrieved precedents, SLA risk scores, and photo checks are{" "}
            <span className="font-semibold">recommendations only — not verified facts</span>.
          </div>
        </div>

        <section className="space-y-2">
          <h3 className="font-semibold text-slate-900 uppercase text-[11px]">
            Complaint & AI Summary
          </h3>
          <div className="p-3 rounded border border-slate-200 bg-slate-50 space-y-2">
            <div>
              <span className="font-medium text-slate-600">AI Summary:</span>{" "}
              <span className="text-slate-900">{ticket.ai_summary}</span>
            </div>
            <div>
              <span className="font-medium text-slate-600">Normalized Complaint:</span>{" "}
              <span className="text-slate-800">{ticket.english_complaint_text}</span>
            </div>
            {ticket.dispute_reason && (
              <div className="p-2 rounded bg-purple-50 border border-purple-200 text-purple-900">
                <span className="font-semibold">Citizen Dispute #{ticket.dispute_count}:</span>{" "}
                {ticket.dispute_reason}
              </div>
            )}
          </div>
        </section>

        <section className="space-y-2">
          <h3 className="font-semibold text-slate-900 uppercase text-[11px]">
            Officer AI Explanation & Playbook
          </h3>
          <pre className="p-3 rounded border border-slate-200 bg-white whitespace-pre-wrap font-sans text-slate-800 leading-relaxed">
            {ticket.ai_explanation}
          </pre>
        </section>

        <section className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div className="p-2.5 rounded border border-slate-200">
            <div className="text-slate-500 text-[10px]">Confidence</div>
            <div className="font-bold text-slate-900 mt-0.5">
              {(ticket.confidence_score * 100).toFixed(0)}%
            </div>
          </div>
          <div className="p-2.5 rounded border border-slate-200">
            <div className="text-slate-500 text-[10px]">Sentiment</div>
            <div className="font-bold text-slate-900 mt-0.5">{ticket.sentiment || "—"}</div>
          </div>
          <div className="p-2.5 rounded border border-slate-200">
            <div className="text-slate-500 text-[10px]">SLA Risk</div>
            <div className="font-bold text-slate-900 mt-0.5">
              {ticket.sla_alert_status} ({(ticket.sla_risk_score * 100).toFixed(0)}%)
            </div>
          </div>
          <div className="p-2.5 rounded border border-slate-200">
            <div className="text-slate-500 text-[10px]">Auto-Closed?</div>
            <div className="font-bold text-slate-900 mt-0.5">
              {ticket.ai_auto_closed ? "Yes (AI)" : "No (Human)"}
            </div>
          </div>
        </section>

        <section className="space-y-2">
          <h3 className="font-semibold text-slate-900 uppercase text-[11px]">Policy Gate Decision</h3>
          <div className="p-3 rounded border border-slate-200 bg-slate-50 text-slate-800">
            {ticket.policy_gate_reason}
          </div>
        </section>

        <section className="space-y-2">
          <h3 className="font-semibold text-slate-900 uppercase text-[11px]">
            Retrieved Historical Precedents (RAG Evidence)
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
                      {ref.category_id} · {ref.taluka} · {ref.status} ({ref.resolution_actor}) · sim{" "}
                      {typeof ref.similarity === "number" ? ref.similarity.toFixed(2) : "—"}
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
            Langfuse Observability Trace
          </div>
          {ticket.langfuse_trace_url ? (
            <a
              href={ticket.langfuse_trace_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-emerald-700 hover:underline font-medium"
            >
              <span>Open Public Trace ({ticket.langfuse_trace_id})</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          ) : (
            <div className="text-slate-500 font-mono">
              Trace ID: {ticket.langfuse_trace_id || "local-dev"} (Add LANGFUSE keys in .env for public URL)
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
