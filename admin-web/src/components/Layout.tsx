import {
  AlertTriangle,
  BookOpen,
  Compass,
  CopyCheck,
  Database,
  Download,
  LayoutList,
  MapPin,
  Play,
  RefreshCw,
  ShieldCheck,
  Users,
} from "lucide-react";
import type { ReactNode } from "react";

export type AdminTab =
  | "overview"
  | "queue"
  | "teams"
  | "duplicates"
  | "sla"
  | "map"
  | "history"
  | "audit"
  | "guide";

interface LayoutProps {
  activeTab: AdminTab;
  onSelectTab: (tab: AdminTab) => void;
  officerName: string;
  stats: {
    total: number;
    needsDecision: number;
    sensitive: number;
    slaAtRisk: number;
    disputed: number;
    clusters: number;
    teams: number;
  };
  refreshing: boolean;
  runningDemo: boolean;
  onRefresh: () => void;
  onRunDemo: () => void;
  onExportCsv: () => void;
  children: ReactNode;
}

interface NavGroup {
  heading: string;
  items: Array<{
    id: AdminTab;
    label: string;
    subtitle: string;
    icon: typeof LayoutList;
    badge?: number;
    badgeTone?: string;
  }>;
}

export function Layout({
  activeTab,
  onSelectTab,
  officerName,
  stats,
  refreshing,
  runningDemo,
  onRefresh,
  onRunDemo,
  onExportCsv,
  children,
}: LayoutProps) {
  const groups: NavGroup[] = [
    {
      heading: "Command Operations",
      items: [
        {
          id: "overview",
          label: "Command Overview",
          subtitle: "Focus areas, trends & priorities",
          icon: Compass,
          badge: stats.needsDecision || undefined,
          badgeTone: "bg-amber-400 text-slate-950",
        },
        {
          id: "queue",
          label: "Active Cases",
          subtitle: "Live complaints & status",
          icon: LayoutList,
          badge: stats.total || undefined,
          badgeTone: "bg-slate-700 text-slate-100",
        },
        {
          id: "duplicates",
          label: "Duplicate Incidents",
          subtitle: "Linked repeat reports",
          icon: CopyCheck,
          badge: stats.clusters || undefined,
          badgeTone: "bg-sky-500 text-white",
        },
        {
          id: "sla",
          label: "Delay & SLA Watchdog",
          subtitle: "Deadline risks & citizen alerts",
          icon: AlertTriangle,
          badge: stats.slaAtRisk || undefined,
          badgeTone: "bg-rose-500 text-white",
        },
      ],
    },
    {
      heading: "Field Teams & Geography",
      items: [
        {
          id: "teams",
          label: "Officers & Teams",
          subtitle: "Assign cases to departments",
          icon: Users,
          badge: stats.teams || undefined,
          badgeTone: "bg-slate-700 text-slate-100",
        },
        {
          id: "map",
          label: "Nanded Area Map",
          subtitle: "Complaints across 16 talukas",
          icon: MapPin,
        },
      ],
    },
    {
      heading: "Records, Proof & Handbook",
      items: [
        {
          id: "history",
          label: "Past Cases & Policies",
          subtitle: "800 district records & 30 rules",
          icon: Database,
        },
        {
          id: "audit",
          label: "Decision Action Log",
          subtitle: "Verified officer & system ledger",
          icon: ShieldCheck,
        },
        {
          id: "guide",
          label: "How This Centre Works",
          subtitle: "Operating guide & principles",
          icon: BookOpen,
        },
      ],
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row">
      {/* Executive Left Command Navigation */}
      <aside className="w-full md:w-72 bg-slate-900 text-slate-100 shrink-0 flex flex-col border-b md:border-b-0 md:border-r border-slate-800">
        <div className="p-4 border-b border-slate-800">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-base font-bold tracking-tight text-white">
                Nivaran Command Centre
              </div>
              <div className="text-[11px] text-emerald-400 font-medium">
                Nanded District Grievance Operations
              </div>
            </div>
          </div>
          <p className="text-xs text-slate-400 mt-2 leading-snug hidden md:block">
            District grievance analysis, department allocation, privacy safeguards, and citizen follow-up.
          </p>
        </div>

        <nav className="flex md:flex-col gap-3 p-2.5 overflow-x-auto md:overflow-visible">
          {groups.map((grp) => (
            <div key={grp.heading} className="flex md:flex-col gap-1 shrink-0">
              <div className="hidden md:block px-2.5 pt-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                {grp.heading}
              </div>
              {grp.items.map(({ id, label, subtitle, icon: Icon, badge, badgeTone }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectTab(id)}
                    className={`flex items-center justify-between gap-2 px-3 py-2 rounded-md text-left whitespace-nowrap transition-colors ${
                      active
                        ? "bg-emerald-600 text-white"
                        : "text-slate-300 hover:bg-slate-800 hover:text-white"
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="min-w-0">
                        <span className="block text-xs font-semibold truncate">{label}</span>
                        <span
                          className={`hidden md:block text-[10px] truncate ${
                            active ? "text-emerald-100" : "text-slate-400"
                          }`}
                        >
                          {subtitle}
                        </span>
                      </span>
                    </span>
                    {typeof badge === "number" && badge > 0 && (
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                          active ? "bg-white text-emerald-800" : badgeTone || "bg-slate-700 text-white"
                        }`}
                      >
                        {badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Bottom Sidebar Quick Tools & Officer Session */}
        <div className="mt-auto hidden md:block p-3 border-t border-slate-800 space-y-2.5 text-xs">
          <button
            type="button"
            onClick={onExportCsv}
            className="w-full px-3 py-2 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center gap-2 font-medium"
          >
            <Download className="w-3.5 h-3.5 text-emerald-400" />
            <span>Export Daily Case Brief (.csv)</span>
          </button>

          <div className="pt-1 border-t border-slate-800/80 text-slate-400">
            <div className="text-slate-200 font-semibold">{officerName}</div>
            <div className="text-[11px]">Duty Supervisor · Nanded District</div>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <div className="px-2.5 py-1 rounded bg-slate-100 text-slate-800 font-medium">
              Total Active: <span className="font-bold text-slate-900">{stats.total}</span>
            </div>
            <div className="px-2.5 py-1 rounded bg-amber-50 text-amber-900 border border-amber-200 font-medium">
              Needs Decision: <span className="font-bold">{stats.needsDecision}</span>
            </div>
            <div className="px-2.5 py-1 rounded bg-rose-50 text-rose-800 border border-rose-200 font-medium">
              Protected Sensitive: <span className="font-bold">{stats.sensitive}</span>
            </div>
            <div className="px-2.5 py-1 rounded bg-purple-50 text-purple-800 border border-purple-200 font-medium">
              Citizen Disputed: <span className="font-bold">{stats.disputed}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onExportCsv}
              className="md:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium border border-slate-300 bg-white text-slate-700"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={onRunDemo}
              disabled={runningDemo}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{runningDemo ? "Running 3 Scenarios..." : "Run 3 Demo Scenarios"}</span>
            </button>
            <button
              type="button"
              onClick={onRefresh}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 md:p-6 overflow-auto">{children}</main>
      </div>
    </div>
  );
}
