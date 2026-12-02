import { useCallback, useEffect, useState } from "react";
import { api, type DuplicateGroup } from "../lib/api";

interface DuplicatesPageProps {
  token: string;
  onRefreshParent: () => void;
}

export function DuplicatesPage({ token, onRefreshParent }: DuplicatesPageProps) {
  const [groups, setGroups] = useState<DuplicateGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setGroups(await api.getDuplicates(token));
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleDecision = async (groupId: string, status: "CONFIRMED" | "DISMISSED") => {
    setBusyId(groupId);
    try {
      await api.updateDuplicateGroup(token, groupId, status);
      await load();
      onRefreshParent();
    } finally {
      setBusyId(null);
    }
  };

  if (loading) {
    return <div className="text-xs text-slate-500">Loading duplicate incident clusters...</div>;
  }

  return (
    <div className="space-y-4">
      <div className="p-3 bg-white border border-slate-200 rounded text-xs text-slate-600">
        <span className="font-semibold text-slate-900">No-Silent-Merge Policy:</span> Every linked
        complaint preserves its own <span className="font-mono">grievance_id</span> and status
        updates. Confirm or dismiss suggested incident clusters below.
      </div>

      {groups.length === 0 ? (
        <div className="p-8 bg-white border border-slate-200 rounded text-center text-xs text-slate-500">
          No duplicate clusters suggested yet. Run the 3 Demo Scenarios or submit two similar complaints
          in the same taluka.
        </div>
      ) : (
        <div className="space-y-3">
          {groups.map((grp) => (
            <div key={grp.group_id} className="bg-white border border-slate-200 rounded p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold text-slate-900">{grp.title}</div>
                  <div className="text-xs text-slate-500">
                    Category: {grp.category_id} · {grp.broad_location_locality || "Area"},{" "}
                    {grp.broad_location_taluka} · Tickets Preserved: {grp.tickets.length}
                  </div>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="px-2 py-0.5 rounded bg-slate-100 font-medium text-slate-700">
                    {grp.status}
                  </span>
                  <button
                    type="button"
                    disabled={busyId === grp.group_id}
                    onClick={() => void handleDecision(grp.group_id, "CONFIRMED")}
                    className="px-2.5 py-1 rounded bg-emerald-600 text-white hover:bg-emerald-500 disabled:opacity-50"
                  >
                    Confirm Cluster
                  </button>
                  <button
                    type="button"
                    disabled={busyId === grp.group_id}
                    onClick={() => void handleDecision(grp.group_id, "DISMISSED")}
                    className="px-2.5 py-1 rounded border border-slate-300 text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                  >
                    Dismiss
                  </button>
                </div>
              </div>

              <div className="divide-y divide-slate-100 border border-slate-200 rounded">
                {grp.tickets.map((t) => (
                  <div
                    key={t.grievance_id}
                    className="p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <span className="font-mono font-semibold text-slate-900">
                        {t.grievance_id}
                      </span>{" "}
                      <span className="text-slate-600">— {t.ai_summary}</span>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                      {t.status} · {t.broad_location_locality}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
