import { useCallback, useEffect, useMemo, useState } from "react";
import { Layout, type AdminTab } from "./components/Layout";
import { TicketDrawer } from "./components/TicketDrawer";
import { api, type Category, type Department, type Grievance } from "./lib/api";
import { AuthProvider, useAuth } from "./lib/auth";
import { exportQueueBriefCsv, needsOfficerDecision } from "./lib/plainEnglish";
import { AuditLogsPage } from "./pages/AuditLogsPage";
import { CommandGuidePage } from "./pages/CommandGuidePage";
import { CommandOverviewPage } from "./pages/CommandOverviewPage";
import { DuplicatesPage } from "./pages/DuplicatesPage";
import { HistoryDatasetPage } from "./pages/HistoryDatasetPage";
import { HotspotMapPage } from "./pages/HotspotMapPage";
import { OfficersTeamsPage } from "./pages/OfficersTeamsPage";
import { QueuePage } from "./pages/QueuePage";
import { SlaAlertsPage } from "./pages/SlaAlertsPage";

function DashboardShell() {
  const { token, officerName, loading: authLoading, error: authError, reauth } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminTab>("overview");
  const [queue, setQueue] = useState<Grievance[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [runningDemo, setRunningDemo] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [selectedTicket, setSelectedTicket] = useState<Grievance | null>(null);

  const catMap = useMemo(
    () => new Map(categories.map((c) => [c.category_id, c])),
    [categories]
  );
  const deptMap = useMemo(
    () => new Map(departments.map((d) => [d.department_id, d])),
    [departments]
  );

  const loadCore = useCallback(async () => {
    if (!token) return;
    setRefreshing(true);
    try {
      const [qData, catData, deptData] = await Promise.all([
        api.getQueue(token),
        categories.length ? Promise.resolve(categories) : api.getCategories(token),
        departments.length ? Promise.resolve(departments) : api.getDepartments(token),
      ]);
      setQueue(qData);
      if (!categories.length) setCategories(catData);
      if (!departments.length) setDepartments(deptData);
    } catch (err) {
      setBanner(err instanceof Error ? err.message : "Failed to fetch queue");
    } finally {
      setRefreshing(false);
    }
  }, [token, categories, departments]);

  useEffect(() => {
    if (token) {
      void loadCore();
    }
  }, [token, loadCore]);

  const handleRunDemo = async () => {
    if (!token) return;
    setRunningDemo(true);
    setBanner(null);
    try {
      const res = await api.runDemoScenarios(token);
      setBanner(`Executed ${res.created_count} mandatory demo scenario tickets.`);
      await loadCore();
    } catch (err) {
      setBanner(err instanceof Error ? err.message : "Demo run failed");
    } finally {
      setRunningDemo(false);
    }
  };

  const handleTicketUpdated = (updated: Grievance) => {
    setSelectedTicket((prev) =>
      prev?.grievance_id === updated.grievance_id ? updated : prev
    );
    setQueue((prev) =>
      prev.map((item) => (item.grievance_id === updated.grievance_id ? updated : item))
    );
  };

  if (authLoading) {
    return <div className="p-8 text-sm text-slate-600">Connecting to Nivaran Command Centre API...</div>;
  }

  if (authError || !token) {
    return (
      <div className="p-8 max-w-md mx-auto">
        <div className="p-4 border border-rose-300 bg-rose-50 rounded text-sm text-rose-800 space-y-3">
          <div>Backend unavailable: {authError || "No token"}</div>
          <button
            type="button"
            onClick={() => void reauth()}
            className="px-3 py-1.5 bg-slate-900 text-white rounded text-xs"
          >
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  const stats = {
    total: queue.length,
    needsDecision: queue.filter(needsOfficerDecision).length,
    sensitive: queue.filter((g) => g.sensitive || g.identity_hiding).length,
    slaAtRisk: queue.filter((g) => g.sla_alert_status !== "NONE").length,
    disputed: queue.filter((g) => g.status === "Disputed").length,
    clusters: new Set(queue.map((g) => g.duplicate_group_id).filter(Boolean)).size,
    teams: departments.length,
  };

  return (
    <Layout
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      officerName={officerName}
      stats={stats}
      refreshing={refreshing}
      runningDemo={runningDemo}
      onRefresh={() => void loadCore()}
      onRunDemo={() => void handleRunDemo()}
      onExportCsv={() => exportQueueBriefCsv(queue, catMap, deptMap)}
    >
      {banner && (
        <div className="mb-4 px-3 py-2 rounded border border-slate-300 bg-white text-xs text-slate-700 flex items-center justify-between">
          <span>{banner}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-slate-400 hover:text-slate-700"
          >
            Dismiss
          </button>
        </div>
      )}

      {activeTab === "overview" && (
        <CommandOverviewPage
          queue={queue}
          categories={categories}
          departments={departments}
          onSelectTicket={setSelectedTicket}
          onNavigateTab={setActiveTab}
        />
      )}
      {activeTab === "queue" && (
        <QueuePage
          queue={queue}
          categories={categories}
          departments={departments}
          onSelectTicket={setSelectedTicket}
        />
      )}
      {activeTab === "teams" && (
        <OfficersTeamsPage
          token={token}
          queue={queue}
          categories={categories}
          departments={departments}
          onSelectTicket={setSelectedTicket}
          onTicketUpdated={handleTicketUpdated}
        />
      )}
      {activeTab === "duplicates" && (
        <DuplicatesPage
          token={token}
          categories={categories}
          onRefreshParent={() => void loadCore()}
        />
      )}
      {activeTab === "sla" && (
        <SlaAlertsPage
          token={token}
          categories={categories}
          departments={departments}
          onSelectTicket={setSelectedTicket}
        />
      )}
      {activeTab === "map" && <HotspotMapPage token={token} />}
      {activeTab === "history" && (
        <HistoryDatasetPage
          token={token}
          categories={categories}
          departments={departments}
        />
      )}
      {activeTab === "audit" && <AuditLogsPage token={token} />}
      {activeTab === "guide" && (
        <CommandGuidePage
          categoriesCount={categories.length}
          departmentsCount={departments.length}
          onNavigateTab={setActiveTab}
        />
      )}

      {selectedTicket && (
        <TicketDrawer
          ticket={selectedTicket}
          categories={categories}
          departments={departments}
          token={token}
          onClose={() => setSelectedTicket(null)}
          onUpdated={handleTicketUpdated}
        />
      )}
    </Layout>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <DashboardShell />
    </AuthProvider>
  );
}
