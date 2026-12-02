import { useEffect, useMemo, useState } from "react";
import {
  api,
  type Category,
  type Department,
  type Grievance,
  type NotificationOutboxItem,
  type WorkOrder,
} from "../lib/api";
import { formatSlaPlain } from "../lib/plainEnglish";

interface SlaAlertsPageProps {
  token: string;
  categories: Category[];
  departments: Department[];
  onSelectTicket: (ticket: Grievance) => void;
}

export function SlaAlertsPage({
  token,
  categories,
  departments,
  onSelectTicket,
}: SlaAlertsPageProps) {
  const [alerts, setAlerts] = useState<Grievance[]>([]);
  const [stats, setStats] = useState<
    Record<
      string,
      {
        total_cases: number;
        resolved_cases: number;
        breached_cases: number;
        breach_rate: number;
        avg_resolution_days: number;
      }
    >
  >({});
  const [workOrders, setWorkOrders] = useState<WorkOrder[]>([]);
  const [notifications, setNotifications] = useState<NotificationOutboxItem[]>([]);
  const [loading, setLoading] = useState(true);

  const catMap = useMemo(
    () => new Map(categories.map((c) => [c.category_id, c])),
    [categories]
  );
  const deptMap = useMemo(
    () => new Map(departments.map((d) => [d.department_id, d])),
    [departments]
  );

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const [slaData, woData, notifData] = await Promise.all([
          api.getSlaAlerts(token),
          api.getWorkOrders(token),
          api.getNotifications(token),
        ]);
        if (!active) return;
        setAlerts(slaData.alerts);
        setStats(slaData.historical_category_stats);
        setWorkOrders(woData);
        setNotifications(notifData);
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [token]);

  if (loading) {
    return <div className="text-xs text-slate-500">Loading Proactive SLA Watchdog &amp; Dispatches...</div>;
  }

  const topRiskCategories = Object.entries(stats)
    .sort((a, b) => b[1].breach_rate - a[1].breach_rate)
    .slice(0, 8);

  return (
    <div className="space-y-6 text-xs">
      <div className="p-4 bg-white border border-slate-200 rounded-lg space-y-1 text-slate-700">
        <div className="font-bold text-sm text-slate-900">
          Proactive Delay Watchdog, Department Work-Orders &amp; Citizen Updates
        </div>
        <p className="leading-relaxed">
          Instead of waiting until a deadline breaks, Nivaran studies how often each category delayed in
          the 800 seeded historical cases and raises early alerts here while automatically dispatching mock
          department work-orders and privacy-safe citizen notifications.
        </p>
      </div>

      {/* Active Alerts */}
      <section className="space-y-2">
        <h2 className="text-sm font-bold text-slate-900">
          Cases Likely to Miss Deadline or Escalated ({alerts.length})
        </h2>
        {alerts.length === 0 ? (
          <div className="p-4 bg-white border border-slate-200 rounded-lg text-slate-500">
            No active delay warnings right now.
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-100">
            {alerts.map((g) => {
              const cat = catMap.get(g.category_id);
              const dept = deptMap.get(g.department_id);
              const sla = formatSlaPlain(g);
              return (
                <div
                  key={g.grievance_id}
                  className="p-3.5 flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="space-y-0.5 max-w-2xl">
                    <div className="font-bold text-slate-900">
                      {cat?.subcategory || g.category_id}{" "}
                      <span className="font-mono text-[11px] font-normal text-slate-500">
                        ({g.grievance_id} · {g.broad_location_taluka} Taluka)
                      </span>
                    </div>
                    <div className="text-slate-700">{g.ai_summary}</div>
                    <div className="text-[11px] text-slate-500">
                      Assigned: {dept?.department_name || g.department_id} · {g.assigned_officer}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`px-2.5 py-1 rounded font-semibold ${sla.toneClass}`}>
                      {sla.headline} · {sla.detail}
                    </span>
                    <button
                      type="button"
                      onClick={() => onSelectTicket(g)}
                      className="px-3 py-1.5 rounded bg-slate-900 text-white font-medium"
                    >
                      Open Case →
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Historical Delay Baseline */}
      <section className="space-y-2">
        <h2 className="text-sm font-bold text-slate-900">
          Categories Most Prone to Delay (from 800-Case Historical Dataset)
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {topRiskCategories.map(([catId, s]) => {
            const cat = catMap.get(catId);
            return (
              <div key={catId} className="bg-white border border-slate-200 rounded-lg p-3 space-y-1">
                <div className="font-bold text-slate-900">
                  {cat?.subcategory || catId}
                </div>
                <div className="text-[11px] text-slate-500 font-mono">
                  {catId} · {cat?.responsible_department || "Department"}
                </div>
                <div className="text-slate-700 pt-1">
                  Historical Delay Rate:{" "}
                  <span className="font-bold text-rose-700">
                    {(s.breach_rate * 100).toFixed(0)}%
                  </span>{" "}
                  ({s.breached_cases} of {s.resolved_cases} resolved late)
                </div>
                <div className="text-slate-500">Avg Resolution: {s.avg_resolution_days} days</div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Mock Work-Orders & Notifications Outbox */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="space-y-2">
          <h2 className="text-sm font-bold text-slate-900">
            Department Work-Order Webhook Dispatches ({workOrders.length})
          </h2>
          <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-100 max-h-64 overflow-y-auto">
            {workOrders.length === 0 ? (
              <div className="p-4 text-slate-500">No work-orders dispatched yet.</div>
            ) : (
              workOrders.map((w) => {
                const dept = deptMap.get(w.department_id);
                return (
                  <div key={w.work_order_id} className="p-2.5 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-slate-900">
                        {dept?.department_name || w.department_id}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono">
                        {w.grievance_id} → {w.mock_webhook_id} · Created by {w.created_by}
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-medium">
                      {w.dispatch_status}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </section>

        <section className="space-y-2">
          <h2 className="text-sm font-bold text-slate-900">
            Citizen WhatsApp / Outbox Updates ({notifications.length})
          </h2>
          <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-100 max-h-64 overflow-y-auto">
            {notifications.length === 0 ? (
              <div className="p-4 text-slate-500">No notifications sent yet.</div>
            ) : (
              notifications.map((n) => (
                <div key={n.id} className="p-2.5 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold text-slate-900">
                      {n.grievance_id} · {n.channel} ({n.recipient_masked})
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px]">
                      {n.status}
                    </span>
                  </div>
                  <div className="text-slate-700">{n.message_body}</div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
