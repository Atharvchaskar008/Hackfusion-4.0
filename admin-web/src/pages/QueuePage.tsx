import { Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { Category, Department, Grievance } from "../lib/api";
import {
  buildTicketStory,
  formatLocationPlain,
  formatSlaPlain,
  formatStatusBadge,
  needsOfficerDecision,
} from "../lib/plainEnglish";

interface QueuePageProps {
  queue: Grievance[];
  categories: Category[];
  departments: Department[];
  initialDeptFilter?: string;
  initialSearch?: string;
  onSelectTicket: (ticket: Grievance) => void;
}

const PRIORITY_STYLE: Record<string, string> = {
  CRITICAL: "bg-rose-100 text-rose-800 border-rose-300",
  HIGH: "bg-amber-100 text-amber-800 border-amber-300",
  MEDIUM: "bg-sky-100 text-sky-800 border-sky-300",
  LOW: "bg-slate-100 text-slate-700 border-slate-300",
};

type QuickPreset = "all" | "needs_decision" | "auto_closed" | "sensitive" | "disputed" | "sla_risk";

export function QueuePage({
  queue,
  categories,
  departments,
  initialDeptFilter = "",
  initialSearch = "",
  onSelectTicket,
}: QueuePageProps) {
  const [search, setSearch] = useState(initialSearch);
  const [deptFilter, setDeptFilter] = useState(initialDeptFilter);
  const [statusFilter, setStatusFilter] = useState("");
  const [preset, setPreset] = useState<QuickPreset>("all");

  useEffect(() => {
    setDeptFilter(initialDeptFilter);
  }, [initialDeptFilter]);

  useEffect(() => {
    setSearch(initialSearch);
  }, [initialSearch]);

  const catMap = useMemo(
    () => new Map(categories.map((c) => [c.category_id, c])),
    [categories]
  );
  const deptMap = useMemo(
    () => new Map(departments.map((d) => [d.department_id, d])),
    [departments]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return queue.filter((g) => {
      if (deptFilter && g.department_id !== deptFilter) return false;
      if (statusFilter && g.status !== statusFilter) return false;
      if (preset === "needs_decision" && !needsOfficerDecision(g)) return false;
      if (preset === "auto_closed" && !g.ai_auto_closed && g.status !== "Auto-Resolved") return false;
      if (preset === "sensitive" && !g.sensitive && !g.identity_hiding) return false;
      if (preset === "disputed" && g.status !== "Disputed") return false;
      if (preset === "sla_risk" && g.sla_alert_status === "NONE") return false;
      if (q) {
        const cat = catMap.get(g.category_id);
        const dept = deptMap.get(g.department_id);
        const hay = [
          g.grievance_id,
          g.ai_summary,
          g.english_complaint_text,
          g.broad_location_taluka,
          g.broad_location_locality,
          g.assigned_officer,
          cat?.subcategory,
          dept?.department_name,
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [queue, deptFilter, statusFilter, preset, search, catMap, deptMap]);

  return (
    <div className="space-y-4 text-xs">
      {/* Quick Triage Pills + Search */}
      <div className="bg-white border border-blue-200 rounded-2xl p-3.5 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: "all", label: `All Active Cases (${queue.length})` },
              {
                id: "needs_decision",
                label: `Needs Human Decision (${queue.filter(needsOfficerDecision).length})`,
              },
              {
                id: "auto_closed",
                label: `Auto-Closed by Agent (${
                  queue.filter((g) => g.ai_auto_closed || g.status === "Auto-Resolved").length
                })`,
              },
              {
                id: "sensitive",
                label: `Protected Sensitive (${queue.filter((g) => g.sensitive || g.identity_hiding).length})`,
              },
              {
                id: "disputed",
                label: `Citizen Disputes (${queue.filter((g) => g.status === "Disputed").length})`,
              },
              {
                id: "sla_risk",
                label: `Delay Alerts (${queue.filter((g) => g.sla_alert_status !== "NONE").length})`,
              },
            ] as Array<{ id: QuickPreset; label: string }>
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setPreset(item.id)}
              className={`px-3 py-1.5 rounded-full font-semibold transition-colors ${
                preset === item.id
                  ? "bg-blue-600 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-600 absolute left-2.5 top-2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search complaint, area, officer, or ticket ID..."
              className="border border-blue-200 rounded-xl pl-8 pr-2.5 py-1.5 w-64 bg-white"
            />
          </div>

          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="border border-blue-200 rounded-xl px-2.5 py-1.5 bg-white"
          >
            <option value="">All 20 Departments</option>
            {departments.map((d) => (
              <option key={d.department_id} value={d.department_id}>
                {d.department_name} ({d.department_id})
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="border border-blue-200 rounded-xl px-2.5 py-1.5 bg-white"
          >
            <option value="">All Statuses</option>
            {[
              "Submitted",
              "In Review",
              "In Progress",
              "Auto-Resolved",
              "Resolved",
              "Closed",
              "Disputed",
              "Escalated",
            ].map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          {(search || deptFilter || statusFilter || preset !== "all") && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setDeptFilter("");
                setStatusFilter("");
                setPreset("all");
              }}
              className="px-2.5 py-1.5 rounded border border-slate-300 text-slate-700 hover:bg-slate-100 font-medium"
            >
              Clear Filters
            </button>
          )}

          <span className="ml-auto text-slate-700">
            Showing {filtered.length} of {queue.length} cases
          </span>
        </div>
      </div>

      {/* Natural-Language Case Cards */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-blue-200 rounded-2xl p-8 text-center text-slate-700">
          No cases match these filters. Clear your search or click{" "}
          <span className="font-semibold text-slate-800">Run 3 Demo Scenarios</span> above.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((g) => {
            const cat = catMap.get(g.category_id);
            const dept = deptMap.get(g.department_id);
            const statusBadge = formatStatusBadge(g.status);
            const loc = formatLocationPlain(g);
            const sla = formatSlaPlain(g);

            return (
              <div
                key={g.grievance_id}
                className="bg-white border border-slate-300 hover:border-blue-200 rounded-2xl p-4 space-y-2.5 transition-colors"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-bold text-slate-900">
                        {cat?.subcategory || g.category_id}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${statusBadge.className}`}
                      >
                        {statusBadge.label}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded border text-[11px] font-medium ${
                          PRIORITY_STYLE[g.priority] || PRIORITY_STYLE.MEDIUM
                        }`}
                      >
                        {g.priority} Priority
                      </span>
                      {g.identity_hiding && (
                        <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-900 border border-rose-300 text-[11px] font-semibold">
                          Identity Protected ({g.anonymized_alias || "ANON"})
                        </span>
                      )}
                      {g.duplicate_group_id && (
                        <span className="px-2 py-0.5 rounded bg-sky-100 text-sky-900 border border-sky-300 text-[11px] font-semibold">
                          Linked Duplicate Cluster
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-700">
                      Ticket <span className="font-mono font-semibold text-slate-700">{g.grievance_id}</span> ·{" "}
                      Rule <span className="font-mono">{g.category_id}</span> · Assigned Team:{" "}
                      <span className="font-semibold text-slate-800">
                        {dept?.department_name || g.department_id}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectTicket(g)}
                    className="px-4 py-2 rounded bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 shrink-0"
                  >
                    Open Full Case →
                  </button>
                </div>

                {/* Natural-Language Record */}
                <p className="text-sm text-slate-800 leading-relaxed bg-slate-50 border border-blue-200 rounded-xl p-3">
                  {buildTicketStory(g, cat, dept)}
                </p>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 pt-0.5">
                  <div className="flex flex-wrap items-center gap-3">
                    <span>
                      <span className="font-semibold text-slate-800">Assigned Officer:</span>{" "}
                      {g.assigned_officer}
                    </span>
                    <span>
                      <span className="font-semibold text-slate-800">Location:</span> {loc.headline} (
                      {loc.privacyNote})
                    </span>
                  </div>
                  <span className={`px-2 py-0.5 rounded text-[11px] font-medium ${sla.toneClass}`}>
                    {sla.headline} · {sla.detail}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
