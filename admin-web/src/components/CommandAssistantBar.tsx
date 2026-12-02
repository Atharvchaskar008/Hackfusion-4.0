import { ArrowUpRight, Sparkles, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { api, type CommandAssistantResponse } from "../lib/api";
import type { AdminTab } from "./Layout";

interface CommandAssistantBarProps {
  token: string;
  activeGrievanceId: string | null;
  onOpenTicketId: (grievanceId: string) => void;
  onNavigateTab: (tab: AdminTab) => void;
}

const QUICK_PROMPTS = [
  "What needs my attention right now?",
  "Which departments have open tasks right now?",
  "Which categories breach SLAs most often?",
  "Explain how sensitive cases are protected here",
];

const TAB_LABELS: Record<string, string> = {
  overview: "Command Overview",
  queue: "Active Cases",
  teams: "Officers & Teams",
  duplicates: "Duplicate Incidents",
  sla: "Delay & SLA Watchdog",
  map: "16-Taluka GIS Map",
  history: "Dataset & Past Cases",
  audit: "Decision Audit Trail",
  guide: "How It Works & Principles",
};

export function CommandAssistantBar({
  token,
  activeGrievanceId,
  onOpenTicketId,
  onNavigateTab,
}: CommandAssistantBarProps) {
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<CommandAssistantResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const runQuery = async (text: string) => {
    const clean = text.trim();
    if (!clean) return;
    setQuery(clean);
    setBusy(true);
    setError(null);
    try {
      const res = await api.askAssistant(token, {
        question: clean,
        active_grievance_id: activeGrievanceId,
      });
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to query Command Arena");
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runQuery(query);
  };

  return (
    <div className="mb-5 bg-white border border-slate-200 rounded-lg p-3.5 shadow-xs space-y-2.5">
      <form onSubmit={handleSubmit} className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-2 flex-1 min-w-[260px] border border-slate-300 rounded-md px-3 py-2 bg-slate-50 focus-within:bg-white focus-within:border-slate-500">
          <Sparkles className="w-4 h-4 text-emerald-700 shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              activeGrievanceId
                ? `Ask anything about ${activeGrievanceId}, past precedents, teams, or SLA rules...`
                : "Ask the Command Arena in plain English (active cases, officers, delays, 800 past records, rules)..."
            }
            className="flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
          {activeGrievanceId && (
            <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-700 text-[11px] font-mono shrink-0">
              Focused: {activeGrievanceId}
            </span>
          )}
        </div>

        <button
          type="submit"
          disabled={busy || !query.trim()}
          className="px-4 py-2 rounded-md bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 disabled:opacity-50"
        >
          {busy ? "Checking..." : "Ask"}
        </button>
      </form>

      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <span className="text-slate-400 mr-1">Quick queries:</span>
        {QUICK_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            disabled={busy}
            onClick={() => void runQuery(prompt)}
            className="px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
          >
            {prompt}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-2.5 rounded border border-rose-200 bg-rose-50 text-rose-800 text-xs">
          {error}
        </div>
      )}

      {result && (
        <div className="p-4 rounded-md border border-slate-200 bg-slate-50 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="text-sm text-slate-900 leading-relaxed whitespace-pre-wrap">
              {result.answer}
            </div>
            <button
              type="button"
              onClick={() => setResult(null)}
              className="p-1 text-slate-400 hover:text-slate-700 shrink-0"
              aria-label="Close answer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              {result.referenced_grievance_ids.length > 0 && (
                <span className="text-slate-500 mr-1">Open referenced case:</span>
              )}
              {result.referenced_grievance_ids.map((gid) => (
                <button
                  key={gid}
                  type="button"
                  onClick={() => onOpenTicketId(gid)}
                  className="px-2 py-1 rounded bg-white border border-slate-300 font-mono font-semibold text-slate-800 hover:bg-slate-100"
                >
                  {gid}
                </button>
              ))}
            </div>

            {result.suggested_tab && (
              <button
                type="button"
                onClick={() => onNavigateTab(result.suggested_tab as AdminTab)}
                className="inline-flex items-center gap-1 text-emerald-700 font-semibold hover:underline"
              >
                <span>Open {TAB_LABELS[result.suggested_tab] || result.suggested_tab}</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
