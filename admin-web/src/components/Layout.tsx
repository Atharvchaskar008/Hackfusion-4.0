import Lenis from "lenis";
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
import { useEffect, useRef, type ReactNode } from "react";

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
  const sidebarWrapRef = useRef<HTMLElement | null>(null);
  const sidebarContentRef = useRef<HTMLDivElement | null>(null);
  const mainWrapRef = useRef<HTMLDivElement | null>(null);
  const mainContentRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const isDesktop = window.matchMedia("(min-width: 768px)").matches;
    const instances: Lenis[] = [];

    if (isDesktop && sidebarWrapRef.current && sidebarContentRef.current && mainWrapRef.current && mainContentRef.current) {
      const sideLenis = new Lenis({
        wrapper: sidebarWrapRef.current,
        content: sidebarContentRef.current,
        eventsTarget: sidebarWrapRef.current,
        duration: 1.0,
        smoothWheel: true,
        overscroll: false,
      });
      const mainLenis = new Lenis({
        wrapper: mainWrapRef.current,
        content: mainContentRef.current,
        eventsTarget: mainWrapRef.current,
        allowNestedScroll: "smooth",
        duration: 1.05,
        smoothWheel: true,
        overscroll: false,
      });
      instances.push(sideLenis, mainLenis);
    } else {
      instances.push(
        new Lenis({
          allowNestedScroll: "smooth",
          duration: 1.05,
          smoothWheel: true,
        })
      );
    }

    let rafId = 0;
    const raf = (time: number) => {
      for (const inst of instances) {
        inst.raf(time);
      }
      rafId = requestAnimationFrame(raf);
    };
    rafId = requestAnimationFrame(raf);

    return () => {
      cancelAnimationFrame(rafId);
      for (const inst of instances) {
        inst.destroy();
      }
    };
  }, []);

  // Scroll main view smoothly back to top when switching sections
  useEffect(() => {
    if (mainWrapRef.current) {
      mainWrapRef.current.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [activeTab]);

  const groups: NavGroup[] = [
    {
      heading: "Command Operations",
      items: [
        {
          id: "overview",
          label: "Command Overview",
          subtitle: "Visual insights, auto-closed brief",
          icon: Compass,
          badge: stats.needsDecision || undefined,
          badgeTone: "bg-amber-100 text-amber-900 border border-amber-300",
        },
        {
          id: "queue",
          label: "Active Cases",
          subtitle: "Live complaints & status",
          icon: LayoutList,
          badge: stats.total || undefined,
          badgeTone: "bg-blue-100 text-blue-900 border border-blue-200",
        },
        {
          id: "duplicates",
          label: "Duplicate Incidents",
          subtitle: "Linked repeat reports",
          icon: CopyCheck,
          badge: stats.clusters || undefined,
          badgeTone: "bg-sky-100 text-sky-900 border border-sky-200",
        },
        {
          id: "sla",
          label: "Delay & SLA Watchdog",
          subtitle: "Deadline risks & citizen alerts",
          icon: AlertTriangle,
          badge: stats.slaAtRisk || undefined,
          badgeTone: "bg-rose-100 text-rose-900 border border-rose-200",
        },
        {
          id: "assistant",
          label: "Command Assistant",
          subtitle: "Clean AI chat & active cases",
          icon: Bot,
        },
        {
          id: "outreach",
          label: "WhatsApp & Calling Agent",
          subtitle: "Voice calls, SMS & privacy locks",
          icon: PhoneCall,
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
          badgeTone: "bg-blue-100 text-blue-900 border border-blue-200",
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
          subtitle: "Verified officer & agent ledger",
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
    <div className="min-h-screen md:h-screen md:overflow-hidden bg-[#f2f6fc] flex flex-col md:flex-row">
      {/* Crisp Blue & White Left Command Navigation with Dedicated Lenis Scroll */}
      <aside
        ref={sidebarWrapRef}
        className="w-full md:w-72 md:h-full md:overflow-y-auto sidebar-scroll bg-white text-slate-900 shrink-0 border-b md:border-b-0 md:border-r border-blue-200 shadow-xs"
      >
        <div ref={sidebarContentRef} className="min-h-full flex flex-col">
          <div className="p-4 border-b border-blue-200 bg-gradient-to-br from-blue-50 to-white">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-blue-600 text-white font-bold flex items-center justify-center shadow-xs shrink-0">
                N
              </div>
              <div>
                <div className="text-base font-bold tracking-tight text-slate-950">
                  Nivaran Command
                </div>
                <div className="text-xs text-blue-700 font-semibold">
                  Nanded District Operations
                </div>
              </div>
            </div>
            <p className="text-xs text-slate-600 mt-2 leading-relaxed hidden md:block">
              Civic analytics, department allocation, privacy safeguards &amp; citizen outreach.
            </p>
          </div>

          <nav className="flex md:flex-col gap-3.5 p-3 overflow-x-auto md:overflow-visible">
            {groups.map((grp) => (
              <div key={grp.heading} className="flex md:flex-col gap-1 shrink-0">
                <div className="hidden md:block px-2.5 pt-0.5 text-[11px] font-bold uppercase tracking-wider text-blue-800">
                  {grp.heading}
                </div>
                {grp.items.map(({ id, label, subtitle, icon: Icon, badge, badgeTone }) => {
                  const active = activeTab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onSelectTab(id)}
                      className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left whitespace-nowrap border transition-all ${
                        active
                          ? "bg-blue-600 text-white border-blue-700 shadow-xs"
                          : "text-slate-800 border-transparent hover:bg-blue-50 hover:border-blue-200"
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon
                          className={`w-4 h-4 shrink-0 ${active ? "text-white" : "text-blue-700"}`}
                        />
                        <span className="min-w-0">
                          <span className="block text-[13px] font-semibold truncate">{label}</span>
                          <span
                            className={`hidden md:block text-[11px] truncate ${
                              active ? "text-blue-100" : "text-slate-600"
                            }`}
                          >
                            {subtitle}
                          </span>
                        </span>
                      </span>
                      {typeof badge === "number" && badge > 0 && (
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${
                            active ? "bg-white text-blue-800" : badgeTone || "bg-blue-100 text-blue-900"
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
          <div className="mt-auto hidden md:block p-3.5 border-t border-blue-200 bg-blue-50/40 space-y-2.5 text-xs">
            <button
              type="button"
              onClick={onExportCsv}
              className="w-full px-3 py-2 rounded-xl bg-white border border-blue-300 hover:bg-blue-50 text-blue-900 flex items-center justify-center gap-2 font-semibold shadow-2xs"
            >
              <Download className="w-4 h-4 text-blue-700" />
              <span>Export Daily Case Brief (.csv)</span>
            </button>

            <div className="pt-1.5 border-t border-blue-200 text-slate-700">
              <div className="text-slate-950 font-semibold text-sm">{officerName}</div>
              <div className="text-xs text-blue-700 font-medium">Duty Supervisor · Nanded District</div>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0 md:h-full md:overflow-hidden">
        <header className="bg-white border-b border-blue-200 px-5 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="px-3 py-1.5 rounded-lg bg-blue-50 border border-blue-200 text-blue-950 font-semibold tabular-nums">
              Total Active: <span className="font-bold">{stats.total}</span>
            </div>
            <div className="px-3 py-1.5 rounded-lg bg-amber-50 text-amber-950 border border-amber-300 font-semibold tabular-nums">
              Needs Decision: <span className="font-bold">{stats.needsDecision}</span>
            </div>
            <div className="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-950 border border-rose-300 font-semibold tabular-nums">
              Protected Sensitive: <span className="font-bold">{stats.sensitive}</span>
            </div>
            <div className="px-3 py-1.5 rounded-lg bg-indigo-50 text-indigo-950 border border-indigo-200 font-semibold tabular-nums">
              Citizen Disputed: <span className="font-bold">{stats.disputed}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onExportCsv}
              className="md:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-blue-300 bg-white text-blue-900"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={onRunDemo}
              disabled={runningDemo}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 shadow-2xs"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{runningDemo ? "Running 3 Scenarios..." : "Run 3 Demo Scenarios"}</span>
            </button>
            <button
              type="button"
              onClick={onRefresh}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-blue-300 bg-white text-blue-900 hover:bg-blue-50 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </button>
          </div>
        </header>

        {/* Dedicated Lenis Smooth-Scroll Viewport for Main Content */}
        <div ref={mainWrapRef} className="flex-1 md:overflow-y-auto min-w-0">
          <main ref={mainContentRef} className="p-5 md:p-6">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
