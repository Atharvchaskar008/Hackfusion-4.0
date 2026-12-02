import {
  AlertTriangle,
  CopyCheck,
  LayoutList,
  MapPin,
  Play,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import type { ReactNode } from "react";

export type AdminTab = "queue" | "duplicates" | "sla" | "map" | "audit";

interface LayoutProps {
  activeTab: AdminTab;
  onSelectTab: (tab: AdminTab) => void;
  officerName: string;
  stats: {
    total: number;
    sensitive: number;
    slaAtRisk: number;
    disputed: number;
  };
  refreshing: boolean;
  runningDemo: boolean;
  onRefresh: () => void;
  onRunDemo: () => void;
  children: ReactNode;
}

const NAV_ITEMS: Array<{ id: AdminTab; label: string; icon: typeof LayoutList }> = [
  { id: "queue", label: "Grievance Queue", icon: LayoutList },
  { id: "duplicates", label: "Duplicate Clusters", icon: CopyCheck },
  { id: "sla", label: "SLA & Webhooks", icon: AlertTriangle },
  { id: "map", label: "16-Taluka GIS Map", icon: MapPin },
  { id: "audit", label: "AI_SYSTEM Audit", icon: ShieldCheck },
];

export function Layout({
  activeTab,
  onSelectTab,
  officerName,
  stats,
  refreshing,
  runningDemo,
  onRefresh,
  onRunDemo,
  children,
}: LayoutProps) {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row">
      {/* Minimal Sidebar */}
      <aside className="w-full md:w-60 bg-slate-900 text-slate-100 shrink-0 flex flex-col border-b md:border-b-0 md:border-r border-slate-800">
        <div className="p-4 border-b border-slate-800">
          <div className="text-base font-bold tracking-tight text-white">Nivaran</div>
          <div className="text-xs text-slate-400">Officer Command Centre</div>
        </div>

        <nav className="flex md:flex-col gap-1 p-2 overflow-x-auto">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectTab(id)}
                className={`flex items-center gap-2.5 px-3 py-2 rounded text-left text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? "bg-emerald-600 text-white"
                    : "text-slate-300 hover:bg-slate-800 hover:text-white"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="mt-auto hidden md:block p-4 border-t border-slate-800 text-xs text-slate-400">
          <div className="text-slate-200 font-medium">{officerName}</div>
          <div>Nanded District Admin (Demo)</div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <div className="px-2.5 py-1 rounded bg-slate-100 text-slate-700 font-medium">
              Active Queue: <span className="font-bold text-slate-900">{stats.total}</span>
            </div>
            <div className="px-2.5 py-1 rounded bg-rose-50 text-rose-700 font-medium">
              Human-Only Sensitive:{" "}
              <span className="font-bold">{stats.sensitive}</span>
            </div>
            <div className="px-2.5 py-1 rounded bg-amber-50 text-amber-800 font-medium">
              SLA Alerts: <span className="font-bold">{stats.slaAtRisk}</span>
            </div>
            <div className="px-2.5 py-1 rounded bg-purple-50 text-purple-800 font-medium">
              Disputed: <span className="font-bold">{stats.disputed}</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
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
