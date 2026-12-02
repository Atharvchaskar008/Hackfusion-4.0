import { Database, Search } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api, type Category, type Department, type HistoricalGrievance } from "../lib/api";

interface HistoryDatasetPageProps {
  token: string;
  categories: Category[];
  departments: Department[];
}

export function HistoryDatasetPage({
  token,
  categories,
  departments,
}: HistoryDatasetPageProps) {
  const [subTab, setSubTab] = useState<"history" | "policies">("history");
  const [history, setHistory] = useState<HistoricalGrievance[]>([]);
  const [loading, setLoading] = useState(true);
  const [catFilter, setCatFilter] = useState("");
  const [talukaFilter, setTalukaFilter] = useState("");
  const [queryText, setQueryText] = useState("");

  const deptMap = useMemo(
    () => new Map(departments.map((d) => [d.department_id, d])),
    [departments]
  );

  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, string> = { limit: "100" };
      if (catFilter) params.category_id = catFilter;
      if (talukaFilter) params.taluka = talukaFilter;
      if (queryText.trim()) params.q = queryText.trim();
      setHistory(await api.getHistory(token, params));
    } finally {
      setLoading(false);
    }
  }, [token, catFilter, talukaFilter, queryText]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const talukas = [
    "Nanded",
    "Ardhapur",
    "Mudkhed",
    "Bhokar",
    "Biloli",
    "Degloor",
    "Kandhar",
    "Loha",
    "Naigaon",
    "Hadgaon",
    "Kinwat",
    "Mahur",
    "Dharmabad",
    "Umri",
    "Himayatnagar",
    "Mukhed",
  ];

  return (
    <div className="space-y-4 text-xs">
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Database className="w-4 h-4 text-emerald-700" />
            <span>Dataset Reference: Past Case Memory &amp; Policy Master</span>
          </h1>
          <p className="text-slate-600 mt-0.5">
            Direct connection between live Command Centre decisions and the synthetic HackFusion datasets
            stored in Supabase (`800` embedded historical cases + `30` policy rules + `20` departments).
          </p>
        </div>

        <div className="flex rounded border border-slate-300 overflow-hidden bg-slate-50">
          <button
            type="button"
            onClick={() => setSubTab("history")}
            className={`px-3 py-1.5 font-semibold ${
              subTab === "history" ? "bg-slate-900 text-white" : "text-slate-700 hover:bg-slate-100"
            }`}
          >
            800 Past Cases (RAG Memory)
          </button>
          <button
            type="button"
            onClick={() => setSubTab("policies")}
            className={`px-3 py-1.5 font-semibold ${
              subTab === "policies" ? "bg-slate-900 text-white" : "text-slate-700 hover:bg-slate-100"
            }`}
          >
            30 Category Policy Rules
          </button>
        </div>
      </div>

      {subTab === "history" ? (
        <div className="space-y-3">
          <div className="bg-white border border-slate-200 rounded p-3 flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
              <input
                type="text"
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                placeholder="Search past complaint text..."
                className="border border-slate-300 rounded pl-8 pr-2.5 py-1.5 w-60 bg-white"
              />
            </div>

            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              className="border border-slate-300 rounded px-2.5 py-1.5 bg-white"
            >
              <option value="">All 30 Issue Categories</option>
              {categories.map((c) => (
                <option key={c.category_id} value={c.category_id}>
                  {c.category_id} — {c.subcategory}
                </option>
              ))}
            </select>

            <select
              value={talukaFilter}
              onChange={(e) => setTalukaFilter(e.target.value)}
              className="border border-slate-300 rounded px-2.5 py-1.5 bg-white"
            >
              <option value="">All 16 Nanded Talukas</option>
              {talukas.map((t) => (
                <option key={t} value={t}>
                  {t} Taluka
                </option>
              ))}
            </select>

            <span className="ml-auto text-slate-500">
              Showing up to 100 matching records ({history.length} loaded)
            </span>
          </div>

          {loading ? (
            <div className="p-6 text-slate-500">Querying 800-case archive in Supabase...</div>
          ) : (
            <div className="bg-white border border-slate-200 rounded overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 uppercase text-[11px]">
                    <th className="p-3">Past Case &amp; Issue</th>
                    <th className="p-3">Complaint Summary</th>
                    <th className="p-3">How It Was Resolved</th>
                    <th className="p-3">Area &amp; SLA</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {history.map((h) => (
                    <tr key={h.grievance_id} className="align-top hover:bg-slate-50">
                      <td className="p-3 whitespace-nowrap">
                        <div className="font-mono font-semibold text-slate-900">{h.grievance_id}</div>
                        <div className="text-[11px] text-slate-700 mt-0.5">{h.subcategory}</div>
                        <div className="text-[10px] text-slate-500">
                          {deptMap.get(h.department_id)?.department_name || h.department_id}
                        </div>
                      </td>
                      <td className="p-3 max-w-xs text-slate-800">{h.complaint_text}</td>
                      <td className="p-3 max-w-xs">
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-800 font-medium text-[10px]">
                          {h.status} · {h.resolution_actor}
                        </span>
                        <div className="text-slate-700 mt-1">
                          {h.resolution_text || "No resolution text logged."}
                        </div>
                        {h.citizen_feedback && (
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            Citizen feedback: {h.citizen_feedback}
                          </div>
                        )}
                      </td>
                      <td className="p-3 whitespace-nowrap text-slate-600">
                        <div>
                          {h.broad_location_locality}, {h.broad_location_taluka}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {h.sla_days}-day SLA · {h.submission_date}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 uppercase text-[11px]">
                <th className="p-3">Category &amp; Issue</th>
                <th className="p-3">Department &amp; Default Officer</th>
                <th className="p-3">SLA &amp; Priority</th>
                <th className="p-3">Safety &amp; Auto-Close Rule</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {categories.map((c) => (
                <tr key={c.category_id} className="align-top hover:bg-slate-50">
                  <td className="p-3">
                    <div className="font-semibold text-slate-900">
                      {c.subcategory}{" "}
                      <span className="font-mono text-[11px] text-slate-500">({c.category_id})</span>
                    </div>
                    <div className="text-[11px] text-slate-500">{c.category}</div>
                  </td>
                  <td className="p-3">
                    <div className="font-medium text-slate-800">{c.responsible_department}</div>
                    <div className="text-[11px] text-slate-500">{c.default_assignee}</div>
                  </td>
                  <td className="p-3 whitespace-nowrap">
                    <div className="font-semibold text-slate-900">{c.sla_days} day(s)</div>
                    <div className="text-[11px] text-slate-500">Default: {c.default_priority}</div>
                  </td>
                  <td className="p-3 max-w-sm">
                    <div className="flex flex-wrap gap-1 mb-1">
                      {c.sensitive && (
                        <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-900 font-semibold text-[10px]">
                          Sensitive
                        </span>
                      )}
                      {c.identity_hiding && (
                        <span className="px-1.5 py-0.5 rounded bg-purple-100 text-purple-900 font-semibold text-[10px]">
                          Identity Hidden
                        </span>
                      )}
                      <span
                        className={`px-1.5 py-0.5 rounded font-semibold text-[10px] ${
                          c.auto_resolution_allowed
                            ? "bg-emerald-100 text-emerald-900"
                            : "bg-amber-100 text-amber-900"
                        }`}
                      >
                        {c.auto_resolution_allowed ? "Routine Auto-Eligible" : "Human Review Only"}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600">{c.policy_note}</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
