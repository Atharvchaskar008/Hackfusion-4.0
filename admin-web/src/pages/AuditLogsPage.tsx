import { CheckCircle2, ShieldAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { api, type AuditLogEntry } from "../lib/api";

interface AuditLogsPageProps {
  token: string;
}

export function AuditLogsPage({ token }: AuditLogsPageProps) {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [chainValid, setChainValid] = useState(true);
  const [filterId, setFilterId] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const res = await api.getAuditLogs(token, filterId.trim() || undefined);
        if (!active) return;
        setLogs(res.logs);
        setChainValid(res.chain_valid);
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [token, filterId]);

  return (
    <div className="space-y-4 text-xs">
      <div className="bg-white border border-slate-200 rounded p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {chainValid ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-emerald-50 text-emerald-800 font-medium">
              <CheckCircle2 className="w-4 h-4" />
              SHA-256 Audit Hash Chain Verified
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-rose-100 text-rose-800 font-medium">
              <ShieldAlert className="w-4 h-4" />
              Audit Chain Mismatch Detected
            </span>
          )}
          <span className="text-slate-500">Entries: {logs.length}</span>
        </div>

        <input
          type="text"
          value={filterId}
          onChange={(e) => setFilterId(e.target.value)}
          placeholder="Filter by grievance ID (e.g. GRV-2026-0001)"
          className="border border-slate-300 rounded px-2.5 py-1.5 w-64 bg-white"
        />
      </div>

      {loading ? (
        <div className="text-slate-500">Loading AI_SYSTEM & Officer audit log...</div>
      ) : logs.length === 0 ? (
        <div className="p-8 bg-white border border-slate-200 rounded text-center text-slate-500">
          No audit entries logged yet.
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 uppercase text-[11px]">
                <th className="p-3"># / Ticket</th>
                <th className="p-3">Actor & Agent</th>
                <th className="p-3">Action & Policy Rule</th>
                <th className="p-3">Decision Summary</th>
                <th className="p-3">Entry SHA-256</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map((entry) => (
                <tr key={entry.id} className="align-top hover:bg-slate-50">
                  <td className="p-3 whitespace-nowrap">
                    <div className="font-mono font-semibold text-slate-900">
                      {entry.grievance_id}
                    </div>
                    <div className="text-[10px] text-slate-400">#{entry.id}</div>
                  </td>
                  <td className="p-3 whitespace-nowrap">
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                        entry.actor === "AI_SYSTEM"
                          ? "bg-indigo-100 text-indigo-800"
                          : entry.actor === "HUMAN_OFFICER"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-purple-100 text-purple-800"
                      }`}
                    >
                      {entry.actor}
                    </span>
                    <div className="text-slate-700 mt-1">{entry.agent_or_user_name}</div>
                    {entry.model_name && (
                      <div className="text-[10px] text-slate-400">
                        {entry.model_name}
                        {typeof entry.confidence_score === "number"
                          ? ` (${(entry.confidence_score * 100).toFixed(0)}%)`
                          : ""}
                      </div>
                    )}
                  </td>
                  <td className="p-3 max-w-[240px]">
                    <div className="font-mono font-medium text-slate-900">{entry.action}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5 break-words">
                      {entry.policy_rule_applied}
                    </div>
                  </td>
                  <td className="p-3 max-w-[300px] text-slate-800">{entry.decision_summary}</td>
                  <td className="p-3 font-mono text-[10px] text-slate-500 whitespace-nowrap">
                    {entry.entry_hash.slice(0, 14)}...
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
