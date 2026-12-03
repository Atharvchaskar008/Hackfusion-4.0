import { useCallback, useEffect, useMemo, useState } from "react";
import { Layout, type AdminTab } from "./components/Layout";
import { api, type Category, type Department, type Grievance } from "./lib/api";
import { AuthProvider, useAuth } from "./lib/auth";
import { exportQueueBriefCsv, needsOfficerDecision } from "./lib/plainEnglish";
import { AuditLogsPage } from "./pages/AuditLogsPage";
import { CaseDetailPage } from "./pages/CaseDetailPage";
import { CommandAssistantPage } from "./pages/CommandAssistantPage";
import { CommandGuidePage } from "./pages/CommandGuidePage";
import { CommandOverviewPage } from "./pages/CommandOverviewPage";
import { DuplicatesPage } from "./pages/DuplicatesPage";
import { HistoryDatasetPage } from "./pages/HistoryDatasetPage";
import { HotspotMapPage } from "./pages/HotspotMapPage";
import { OfficersTeamsPage } from "./pages/OfficersTeamsPage";
import { OutreachHubPage } from "./pages/OutreachHubPage";
import { QueuePage } from "./pages/QueuePage";
import { SlaAlertsPage } from "./pages/SlaAlertsPage";

function DashboardShell() {
  const { token, officerName, loading: authLoading, error: authError, reauth } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminTab>("overview");
  const [activeTicketId, setActiveTicketId] = useState<string | null>(null);
  const [queueDeptFilter, setQueueDeptFilter] = useState("");
  const [queueSearchFilter, setQueueSearchFilter] = useState("");
  const [queue, setQueue] = useState<Grievance[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [runningDemo, setRunningDemo] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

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

  const handleSelectTab = (tab: AdminTab) => {
    setActiveTicketId(null);
    if (tab !== "queue") {
      setQueueDeptFilter("");
      setQueueSearchFilter("");
    }
    setActiveTab(tab);
  };

  const handleOpenFilteredQueue = (filter: { deptId?: string; search?: string }) => {
    setActiveTicketId(null);
    setQueueDeptFilter(filter.deptId || "");
    setQueueSearchFilter(filter.search || "");
    setActiveTab("queue");
  };

  const handleRunDemo = async () => {
    if (!token) return;
    setRunningDemo(true);
    setBanner(null);
    try {
      const res = await api.runDemoScenarios(token);
      if (res.scenarios && res.scenarios.length > 0) {
        const created = res.scenarios.map((item) => item.grievance).reverse();
        setQueue((prev) => {
          const seen = new Set(created.map((g) => g.grievance_id));
          return [...created, ...prev.filter((g) => !seen.has(g.grievance_id))];
        });
      }
      setBanner(`Created ${res.created_count} live demonstration cases.`);
      void loadCore();
    } catch (err) {
      setBanner(err instanceof Error ? err.message : "Demo run failed");
    } finally {
      setRunningDemo(false);
    }
  };

  const handleTicketUpdated = (updated: Grievance) => {
    setQueue((prev) =>
      prev.map((item) => (item.grievance_id === updated.grievance_id ? updated : item))
    );
  };

  if (authLoading) {
    return (
      <div className="p-8 text-sm text-slate-600">
        Connecting to Nivaran Command Centre...
      </div>
    );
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
      onSelectTab={handleSelectTab}
      officerName={officerName}
      stats={stats}
      refreshing={refreshing}
      runningDemo={runningDemo}
      onRefresh={() => void loadCore()}
      onRunDemo={() => void handleRunDemo()}
      onExportCsv={() => exportQueueBriefCsv(queue, catMap, deptMap)}
    >
      {banner && (
        <div className="mb-4 px-4 py-3 rounded-xl border border-emerald-300 bg-white text-sm font-medium text-slate-900 shadow-xs flex items-center justify-between">
          <span>{banner}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-xs font-semibold text-slate-600 hover:text-slate-950"
          >
            Dismiss
          </button>
        </div>
      )}

      {activeTicketId ? (
        <CaseDetailPage
          grievanceId={activeTicketId}
          token={token}
          categories={categories}
          departments={departments}
          onBack={() => setActiveTicketId(null)}
          onTicketUpdated={handleTicketUpdated}
          onSelectTicketId={(id) => setActiveTicketId(id)}
        />
      ) : (
        <>
          {activeTab === "overview" && (
            <CommandOverviewPage
              token={token}
              queue={queue}
              categories={categories}
              departments={departments}
              onSelectTicket={(g) => setActiveTicketId(g.grievance_id)}
              onNavigateTab={handleSelectTab}
              onOpenFilteredQueue={handleOpenFilteredQueue}
            />
          )}
          {activeTab === "assistant" && (
            <CommandAssistantPage
              token={token}
              queue={queue}
              categories={categories}
              departments={departments}
              onOpenTicketId={(id) => setActiveTicketId(id)}
              onNavigateTab={handleSelectTab}
            />
          )}
          {activeTab === "outreach" && (
            <OutreachHubPage
              token={token}
              queue={queue}
              categories={categories}
              departments={departments}
              onOpenTicketId={(id) => setActiveTicketId(id)}
            />
          )}
          {activeTab === "queue" && (
            <QueuePage
              queue={queue}
              categories={categories}
              departments={departments}
              initialDeptFilter={queueDeptFilter}
              initialSearch={queueSearchFilter}
              onSelectTicket={(g) => setActiveTicketId(g.grievance_id)}
            />
          )}
          {activeTab === "teams" && (
            <OfficersTeamsPage
              token={token}
              queue={queue}
              categories={categories}
              departments={departments}
              onSelectTicket={(g) => setActiveTicketId(g.grievance_id)}
              onTicketUpdated={handleTicketUpdated}
            />
          )}
          {activeTab === "duplicates" && (
            <DuplicatesPage
              token={token}
              categories={categories}
              onRefreshParent={() => void loadCore()}
              onSelectTicketId={(id) => setActiveTicketId(id)}
            />
          )}
          {activeTab === "sla" && (
            <SlaAlertsPage
              token={token}
              categories={categories}
              departments={departments}
              onSelectTicket={(g) => setActiveTicketId(g.grievance_id)}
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
              onNavigateTab={handleSelectTab}
            />
          )}
        </>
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
