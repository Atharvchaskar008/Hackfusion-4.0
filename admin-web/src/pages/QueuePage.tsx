import { useMemo, useState } from "react";
import type { Category, Department, Grievance } from "../lib/api";

interface QueuePageProps {
  queue: Grievance[];
  categories: Category[];
  departments: Department[];
  onSelectTicket: (ticket: Grievance) => void;
}

const PRIORITY_STYLE: Record<string, string> = {
  CRITICAL: "bg-rose-100 text-rose-800 border-rose-200",
  HIGH: "bg-amber-100 text-amber-800 border-amber-200",
  MEDIUM: "bg-sky-100 text-sky-800 border-sky-200",
  LOW: "bg-slate-100 text-slate-700 border-slate-200",
};

const SLA_STYLE: Record<string, string> = {
  ESCALATED: "bg-rose-600 text-white",
  BREACHED: "bg-rose-800 text-white",
  AT_RISK: "bg-amber-500 text-white",
  NONE: "bg-emerald-50 text-emerald-700",
};

export function QueuePage({
  queue,
  categories,
  departments,
  onSelectTicket,
}: QueuePageProps) {
  const [deptFilter, setDeptFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [onlySensitive, setOnlySensitive] = useState(false);
  const [onlySlaRisk, setOnlySlaRisk] = useState(false);

  const catMap = useMemo(
    () => new Map(categories.map((c) => [c.category_id, c])),
    [categories]
  );
  const deptMap = useMemo(
    () => new Map(departments.map((d) => [d.department_id, d])),
    [departments]
  );

  const filtered = useMemo(() => {
    return queue.filter((g) => {
      if (deptFilter && g.department_id !== deptFilter) return false;
      if (statusFilter && g.status !== statusFilter) return false;
      if (onlySensitive && !g.sensitive && !g.identity_hiding) return false;
      if (onlySlaRisk && g.sla_alert_status === "NONE") return false;
      return true;
    });
  }, [queue, deptFilter, statusFilter, onlySensitive, onlySlaRisk]);

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded p-3 flex flex-wrap items-center gap-3 text-xs">
        <select
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          className="border border-slate-300 rounded px-2.5 py-1.5 bg-white"
        >
          <option value="">All Departments</option>
          {departments.map((d) => (
            <option key={d.department_id} value={d.department_id}>
              {d.department_id} — {d.department_name}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="border border-slate-300 rounded px-2.5 py-1.5 bg-white"
        >
          <option value="">All Statuses</option>
          {["Submitted", "In Review", "In Progress", "Auto-Resolved", "Resolved", "Closed", "Disputed", "Escalated"].map(
            (s) => (
              <option key={s} value={s}>
                {s}
              </option>
            )
          )}
        </select>

        <label className="inline-flex items-center gap-1.5 cursor-pointer">
          <input
            type="checkbox"
            checked={onlySensitive}
            onChange={(e) => setOnlySensitive(e.target.checked)}
          />
          <span>Sensitive / Masked Only</span>
        </label>

        <label className="inline-flex items-center gap-1.5 cursor-pointer">
          <input
            type="checkbox"
            checked={onlySlaRisk}
            onChange={(e) => setOnlySlaRisk(e.target.checked)}
          />
          <span>SLA Alerts Only</span>
        </label>

        <span className="ml-auto text-slate-500">
          Showing {filtered.length} of {queue.length} tickets
        </span>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded p-8 text-center text-xs text-slate-500">
          No grievances match the selected filters. Submit one from the Citizen App or click{" "}
          <span className="font-semibold text-slate-800">Run 3 Demo Scenarios</span> above.
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 uppercase text-[11px]">
                <th className="p-3">Ticket / Reporter</th>
                <th className="p-3">Category & Department</th>
                <th className="p-3">AI Summary & Policy Gate</th>
                <th className="p-3">Location</th>
                <th className="p-3">Status & SLA</th>
                <th className="p-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((g) => {
                const cat = catMap.get(g.category_id);
                const dept = deptMap.get(g.department_id);
                return (
                  <tr key={g.grievance_id} className="hover:bg-slate-50 align-top">
                    <td className="p-3 whitespace-nowrap">
                      <div className="font-mono font-semibold text-slate-900">
                        {g.grievance_id}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {g.anonymized_alias || "ANON"}
                        {g.identity_hiding && (
                          <span className="ml-1.5 px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-medium">
                            ID MASKED
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="p-3 max-w-[210px]">
                      <div className="font-medium text-slate-800">
                        {g.category_id} · {cat?.subcategory || g.category_id}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {dept?.department_name || g.department_id}
                      </div>
                      <span
                        className={`inline-block mt-1 px-1.5 py-0.5 rounded border text-[10px] font-medium ${
                          PRIORITY_STYLE[g.priority] || PRIORITY_STYLE.MEDIUM
                        }`}
                      >
                        {g.priority}
                      </span>
                    </td>

                    <td className="p-3 max-w-[300px]">
                      <div className="text-slate-800 line-clamp-2">{g.ai_summary}</div>
                      <div className="mt-1 flex flex-wrap gap-1.5 text-[10px]">
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                          Conf: {(g.confidence_score * 100).toFixed(0)}%
                        </span>
                        {g.sentiment && (
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                            {g.sentiment}
                          </span>
                        )}
                        {g.duplicate_group_id && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-medium">
                            Cluster Linked
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-500 mt-1 line-clamp-1">
                        {g.policy_gate_reason}
                      </div>
                    </td>

                    <td className="p-3 whitespace-nowrap">
                      <div className="text-slate-800">{g.broad_location_locality}</div>
                      <div className="text-[11px] text-slate-500">
                        {g.broad_location_taluka} Taluka
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        {g.location_precision}
                      </div>
                    </td>

                    <td className="p-3 whitespace-nowrap">
                      <div className="font-medium text-slate-900">{g.status}</div>
                      <div className="text-[10px] text-slate-500 mt-0.5">
                        Actor: {g.resolution_actor}
                      </div>
                      <span
                        className={`inline-block mt-1 px-1.5 py-0.5 rounded text-[10px] font-medium ${
                          SLA_STYLE[g.sla_alert_status] || SLA_STYLE.NONE
                        }`}
                      >
                        SLA: {g.sla_alert_status} ({(g.sla_risk_score * 100).toFixed(0)}%)
                      </span>
                    </td>

                    <td className="p-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onSelectTicket(g)}
                        className="px-2.5 py-1 rounded bg-slate-900 text-white hover:bg-slate-800 text-xs"
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
