import { useCallback, useEffect, useMemo, useState } from "react";
import { api, type Category, type DuplicateGroup } from "../lib/api";

interface DuplicatesPageProps {
  token: string;
  categories: Category[];
  onRefreshParent: () => void;
  onSelectTicketId: (id: string) => void;
}

export function DuplicatesPage({
  token,
  categories,
  onRefreshParent,
  onSelectTicketId,
}: DuplicatesPageProps) {
  const [groups, setGroups] = useState<DuplicateGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const catMap = useMemo(
    () => new Map(categories.map((c) => [c.category_id, c])),
    [categories]
  );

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
    return <div className="text-xs text-slate-700">Loading grouped incident clusters...</div>;
  }

  return (
    <div className="space-y-4 text-xs">
      <div className="p-4 bg-white border border-slate-300 rounded-lg space-y-1 text-slate-700">
        <div className="font-bold text-sm text-slate-900">
          Grouped Duplicate Incidents (Zero Silent Drops)
        </div>
        <p className="leading-relaxed">
          When two or more citizens report the same issue in the same taluka within 14 days, Nivaran
          links them under one coordinated incident so field teams don&apos;t inspect the same spot twice.{" "}
          <span className="font-semibold text-slate-900">
            Every citizen keeps their own unique ticket ID and individual status alerts.
          </span>
        </p>
      </div>

      {groups.length === 0 ? (
        <div className="p-8 bg-white border border-slate-300 rounded-lg text-center text-slate-700">
          No duplicate clusters suggested yet. Click{" "}
          <span className="font-semibold text-slate-800">Run 3 Demo Scenarios</span> or submit two
          similar complaints in the same area.
        </div>
      ) : (
        <div className="space-y-3">
          {groups.map((grp) => {
            const cat = catMap.get(grp.category_id);
            return (
              <div key={grp.group_id} className="bg-white border border-slate-300 rounded-lg p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-slate-900">{grp.title}</div>
                    <div className="text-slate-600 mt-0.5">
                      Issue: <span className="font-semibold">{cat?.subcategory || grp.category_id}</span>{" "}
                      ({grp.category_id}) · {grp.broad_location_locality || "Area"},{" "}
                      {grp.broad_location_taluka} Taluka ·{" "}
                      <span className="font-semibold text-emerald-800">
                        {grp.tickets.length} individual citizen tickets preserved
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded bg-slate-100 font-semibold text-slate-700">
                      {grp.status === "CONFIRMED"
                        ? "Confirmed Cluster"
                        : grp.status === "DISMISSED"
                          ? "Separated (Not Duplicate)"
                          : "Awaiting Officer Confirmation"}
                    </span>
                    <button
                      type="button"
                      disabled={busyId === grp.group_id}
                      onClick={() => void handleDecision(grp.group_id, "CONFIRMED")}
                      className="px-2.5 py-1 rounded bg-emerald-600 text-white font-medium hover:bg-emerald-500 disabled:opacity-50"
                    >
                      Confirm Same Incident
                    </button>
                    <button
                      type="button"
                      disabled={busyId === grp.group_id}
                      onClick={() => void handleDecision(grp.group_id, "DISMISSED")}
                      className="px-2.5 py-1 rounded border border-slate-300 text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                    >
                      Treat Separately
                    </button>
                  </div>
                </div>

                <div className="divide-y divide-slate-200 border border-slate-300 rounded">
                  {grp.tickets.map((t) => (
                    <button
                      key={t.grievance_id}
                      type="button"
                      onClick={() => onSelectTicketId(t.grievance_id)}
                      className="w-full text-left p-3 flex flex-wrap items-center justify-between gap-2 hover:bg-slate-50"
                    >
                      <div>
                        <span className="font-mono font-semibold text-slate-900">
                          {t.grievance_id}
                        </span>{" "}
                        <span className="text-slate-700">— {t.ai_summary}</span>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                        {t.status} · {t.broad_location_locality} →
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
