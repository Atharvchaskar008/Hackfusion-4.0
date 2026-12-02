import { useEffect, useState } from "react";
import { api, type Grievance, type NotificationOutboxItem, type WorkOrder } from "../lib/api";

interface SlaAlertsPageProps {
  token: string;
  onSelectTicket: (ticket: Grievance) => void;
}

export function SlaAlertsPage({ token, onSelectTicket }: SlaAlertsPageProps) {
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
    return <div className="text-xs text-slate-500">Loading SLA Watchdog & Webhook logs...</div>;
  }

  const topRiskCategories = Object.entries(stats)
    .sort((a, b) => b[1].breach_rate - a[1].breach_rate)
    .slice(0, 8);

  return (
    <div className="space-y-6 text-xs">
      <div className="p-3 bg-white border border-slate-200 rounded text-slate-600">
        <span className="font-semibold text-slate-900">Proactive SLA Watchdog:</span> Uses demo SLA
        deadlines and historical category breach rates from the 800 seeded Nanded cases to escalate
        at-risk tickets before expiration.
      </div>

      {/* Active Alerts */}
      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-slate-900">
          Pre-Breach & Escalated Tickets ({alerts.length})
        </h2>
        {alerts.length === 0 ? (
          <div className="p-4 bg-white border border-slate-200 rounded text-slate-500">
            No active SLA alerts.
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded divide-y divide-slate-100">
            {alerts.map((g) => (
              <div
                key={g.grievance_id}
                className="p-3 flex flex-wrap items-center justify-between gap-2"
              >
                <div>
                  <span className="font-mono font-semibold text-slate-900">{g.grievance_id}</span>{" "}
                  <span className="text-slate-700">
                    · {g.category_id} · {g.broad_location_taluka}
                  </span>
                  <div className="text-slate-500 mt-0.5">{g.ai_summary}</div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-medium">
                    {g.sla_alert_status} · {(g.sla_risk_score * 100).toFixed(0)}% risk
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelectTicket(g)}
                    className="px-2.5 py-1 rounded bg-slate-900 text-white"
                  >
                    Inspect
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Historical Delay Baseline */}
      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-slate-900">
          Historical SLA Breach Baselines (Top Categories in 800-Row CSV)
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {topRiskCategories.map(([catId, s]) => (
            <div key={catId} className="bg-white border border-slate-200 rounded p-3 space-y-1">
              <div className="font-mono font-bold text-slate-900">{catId}</div>
              <div className="text-slate-600">
                Breach Rate:{" "}
                <span className="font-semibold text-rose-700">
                  {(s.breach_rate * 100).toFixed(0)}%
                </span>{" "}
                ({s.breached_cases}/{s.resolved_cases})
              </div>
              <div className="text-slate-500">Avg Resolution: {s.avg_resolution_days} days</div>
            </div>
          ))}
        </div>
      </section>

      {/* Mock Work-Orders & Notifications Outbox */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="space-y-2">
          <h2 className="text-sm font-semibold text-slate-900">
            Mock Department Work-Orders ({workOrders.length})
          </h2>
          <div className="bg-white border border-slate-200 rounded divide-y divide-slate-100 max-h-64 overflow-y-auto">
            {workOrders.length === 0 ? (
              <div className="p-4 text-slate-500">No work-orders dispatched yet.</div>
            ) : (
              workOrders.map((w) => (
                <div key={w.work_order_id} className="p-2.5 flex items-center justify-between">
                  <div>
                    <div className="font-mono font-semibold text-slate-900">
                      {w.grievance_id} → {w.mock_webhook_id}
                    </div>
                    <div className="text-[11px] text-slate-500">Actor: {w.created_by}</div>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700">
                    {w.dispatch_status}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="space-y-2">
          <h2 className="text-sm font-semibold text-slate-900">
            Citizen Notifications Outbox ({notifications.length})
          </h2>
          <div className="bg-white border border-slate-200 rounded divide-y divide-slate-100 max-h-64 overflow-y-auto">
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
                  <div className="text-slate-600">{n.message_body}</div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
