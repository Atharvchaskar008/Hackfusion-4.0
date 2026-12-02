import {
  AlertTriangle,
  BookOpen,
  Bot,
  Compass,
  CopyCheck,
  Database,
  Download,
  LayoutList,
  MapPin,
  PhoneCall,
  Play,
  RefreshCw,
  ShieldCheck,
  Users,
} from "lucide-react";
import type { ReactNode } from "react";

export type AdminTab =
  | "overview"
  | "assistant"
  | "outreach"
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
          id: "assistant",
          label: "Command Assistant",
          subtitle: "ChatGPT-style AI query desk",
          icon: Bot,
        },
        {
          id: "outreach",
          label: "WhatsApp & Calling Agent",
          subtitle: "Autonomous voice calls & SMS",
          icon: PhoneCall,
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
    <div className="min-h-screen bg-[#eef2f6] flex flex-col md:flex-row">
      {/* Executive Left Command Navigation */}
      <aside className="w-full md:w-72 bg-slate-950 text-slate-100 shrink-0 flex flex-col border-b md:border-b-0 md:border-r border-slate-800">
        <div className="p-4 border-b border-slate-800">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-base font-bold tracking-tight text-white">
                Nivaran Command Centre
              </div>
              <div className="text-xs text-emerald-400 font-semibold mt-0.5">
                Nanded District Operations
              </div>
            </div>
          </div>
          <p className="text-xs text-slate-300 mt-2 leading-relaxed hidden md:block">
            District grievance analysis, department allocation, autonomous citizen calls &amp; privacy locks.
          </p>
        </div>

        <nav className="flex md:flex-col gap-3.5 p-3 overflow-x-auto md:overflow-visible">
          {groups.map((grp) => (
            <div key={grp.heading} className="flex md:flex-col gap-1 shrink-0">
              <div className="hidden md:block px-2.5 pt-1 text-[11px] font-bold uppercase tracking-wider text-slate-300">
                {grp.heading}
              </div>
              {grp.items.map(({ id, label, subtitle, icon: Icon, badge, badgeTone }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectTab(id)}
                    className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-left whitespace-nowrap border transition-colors ${
                      active
                        ? "bg-emerald-700 text-white border-emerald-500 shadow-sm"
                        : "text-slate-100 border-transparent hover:bg-slate-900 hover:border-slate-700"
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="min-w-0">
                        <span className="block text-[13px] font-semibold truncate">{label}</span>
                        <span
                          className={`hidden md:block text-[11px] truncate ${
                            active ? "text-emerald-100" : "text-slate-300"
                          }`}
                        >
                          {subtitle}
                        </span>
                      </span>
                    </span>
                    {typeof badge === "number" && badge > 0 && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${
                          active ? "bg-white text-emerald-900" : badgeTone || "bg-slate-700 text-white"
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
        <div className="mt-auto hidden md:block p-3.5 border-t border-slate-800 space-y-3 text-xs">
          <button
            type="button"
            onClick={onExportCsv}
            className="w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 hover:bg-slate-800 text-slate-100 flex items-center justify-center gap-2 font-semibold"
          >
            <Download className="w-4 h-4 text-emerald-400" />
            <span>Export Daily Case Brief (.csv)</span>
          </button>

          <div className="pt-1.5 border-t border-slate-800 text-slate-300">
            <div className="text-white font-semibold text-sm">{officerName}</div>
            <div className="text-xs text-slate-300">Duty Supervisor · Nanded District</div>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-slate-300 px-5 py-3 flex flex-wrap items-center justify-between gap-3 shadow-xs">
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <div className="px-3 py-1.5 rounded-lg bg-slate-100 border border-slate-300 text-slate-900 font-semibold tabular-nums">
              Total Active: <span className="font-bold">{stats.total}</span>
            </div>
            <div className="px-3 py-1.5 rounded-lg bg-amber-50 text-amber-950 border border-amber-300 font-semibold tabular-nums">
              Needs Decision: <span className="font-bold">{stats.needsDecision}</span>
            </div>
            <div className="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-950 border border-rose-300 font-semibold tabular-nums">
              Protected Sensitive: <span className="font-bold">{stats.sensitive}</span>
            </div>
            <div className="px-3 py-1.5 rounded-lg bg-purple-50 text-purple-950 border border-purple-300 font-semibold tabular-nums">
              Citizen Disputed: <span className="font-bold">{stats.disputed}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onExportCsv}
              className="md:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-300 bg-white text-slate-900"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={onRunDemo}
              disabled={runningDemo}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{runningDemo ? "Running 3 Scenarios..." : "Run 3 Demo Scenarios"}</span>
            </button>
            <button
              type="button"
              onClick={onRefresh}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-slate-300 bg-white text-slate-900 hover:bg-slate-100 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-5 md:p-6 overflow-auto">{children}</main>
      </div>
    </div>
  );
}
