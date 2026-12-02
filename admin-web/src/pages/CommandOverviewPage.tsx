import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BookOpen,
  Building2,
  CheckCircle2,
  CopyCheck,
  Flame,
  MapPin,
  ShieldAlert,
  Users,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { AdminTab } from "../components/Layout";
import {
  api,
  type Category,
  type CommandAnalytics,
  type Department,
  type Grievance,
} from "../lib/api";
import {
  buildTeamDirectory,
  buildTicketStory,
  formatSlaPlain,
  formatStatusBadge,
  needsOfficerDecision,
} from "../lib/plainEnglish";

interface CommandOverviewPageProps {
  token: string;
  queue: Grievance[];
  categories: Category[];
  departments: Department[];
  onSelectTicket: (ticket: Grievance) => void;
  onNavigateTab: (tab: AdminTab) => void;
  onOpenFilteredQueue: (filter: { deptId?: string; search?: string }) => void;
}

type AnalyticsScope = "combined" | "live" | "historical";

const ATTENTION_BADGE: Record<string, string> = {
  "High Focus": "bg-rose-100 text-rose-800 border-rose-300",
  Watch: "bg-amber-100 text-amber-900 border-amber-300",
  Steady: "bg-emerald-50 text-emerald-800 border-emerald-300",
};

export function CommandOverviewPage({
  token,
  queue,
  categories,
  departments,
  onSelectTicket,
  onNavigateTab,
  onOpenFilteredQueue,
}: CommandOverviewPageProps) {
  const [analytics, setAnalytics] = useState<CommandAnalytics | null>(null);
  const [scope, setScope] = useState<AnalyticsScope>("combined");

  useEffect(() => {
    let active = true;
    const loadAnalytics = async () => {
      try {
        const data = await api.getAnalytics(token);
        if (active) setAnalytics(data);
      } catch {
        // Keep overview functional with live queue props if analytics call fails transiently
      }
    };
    void loadAnalytics();
    return () => {
      active = false;
    };
  }, [token, queue.length]);

  const catMap = useMemo(
    () => new Map(categories.map((c) => [c.category_id, c])),
    [categories]
  );
  const deptMap = useMemo(
    () => new Map(departments.map((d) => [d.department_id, d])),
    [departments]
  );

  const urgentTickets = useMemo(() => queue.filter(needsOfficerDecision), [queue]);
  const sensitiveTickets = queue.filter((g) => g.sensitive || g.identity_hiding);
  const disputedTickets = queue.filter((g) => g.status === "Disputed");
  const autoResolved = queue.filter((g) => g.status === "Auto-Resolved");
  const clusterCount = new Set(queue.map((g) => g.duplicate_group_id).filter(Boolean)).size;

  const teamLoad = useMemo(
    () =>
      buildTeamDirectory(departments, categories, queue)
        .filter((t) => t.openTickets.length > 0)
        .sort((a, b) => b.openTickets.length - a.openTickets.length)
        .slice(0, 6),
    [departments, categories, queue]
  );

  const topDepartments = useMemo(() => {
    if (!analytics) return [];
    const copy = [...analytics.departments];
    if (scope === "live") {
      copy.sort((a, b) => b.live_total - a.live_total || b.attention_score - a.attention_score);
    } else if (scope === "historical") {
      copy.sort((a, b) => b.historical_total - a.historical_total || b.historical_breached - a.historical_breached);
    } else {
      copy.sort((a, b) => b.attention_score - a.attention_score || b.combined_queries - a.combined_queries);
    }
    return copy.slice(0, 8);
  }, [analytics, scope]);

  const maxDeptVal = useMemo(() => {
    if (topDepartments.length === 0) return 1;
    return Math.max(
      1,
      ...topDepartments.map((d) =>
        scope === "live"
          ? d.live_total
          : scope === "historical"
            ? d.historical_total
            : d.combined_queries
      )
    );
  }, [topDepartments, scope]);

  const topTalukas = useMemo(() => {
    if (!analytics) return [];
    const copy = [...analytics.talukas];
    if (scope === "live") {
      copy.sort((a, b) => b.live_total - a.live_total || b.attention_score - a.attention_score);
    } else if (scope === "historical") {
      copy.sort((a, b) => b.historical_total - a.historical_total || b.historical_breached - a.historical_breached);
    } else {
      copy.sort((a, b) => b.attention_score - a.attention_score || b.combined_queries - a.combined_queries);
    }
    return copy.slice(0, 8);
  }, [analytics, scope]);

  const maxTalukaVal = useMemo(() => {
    if (topTalukas.length === 0) return 1;
    return Math.max(
      1,
      ...topTalukas.map((t) =>
        scope === "live"
          ? t.live_total
          : scope === "historical"
            ? t.historical_total
            : t.combined_queries
      )
    );
  }, [topTalukas, scope]);

  const topCategories = useMemo(() => {
    if (!analytics) return [];
    const copy = [...analytics.categories];
    if (scope === "live") {
      copy.sort((a, b) => b.live_total - a.live_total || b.breach_rate - a.breach_rate);
    } else {
      copy.sort((a, b) => b.combined_queries - a.combined_queries || b.breach_rate - a.breach_rate);
    }
    return copy.slice(0, 6);
  }, [analytics, scope]);

  return (
    <div className="space-y-6 text-sm text-slate-800">
      {/* Executive Situation Briefing & Top Counters */}
      <section className="bg-white border border-slate-300 rounded-xl p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
              Nanded District Operations &amp; Analysis Desk
            </div>
            <h1 className="text-2xl font-bold text-slate-900 mt-0.5">
              District Briefing &amp; Priority Action Centre
            </h1>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab("guide")}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-slate-50 text-slate-800 text-xs font-semibold hover:bg-slate-100"
          >
            <BookOpen className="w-4 h-4 text-emerald-700" />
            <span>How This Centre Works</span>
          </button>
        </div>

        <p className="text-sm text-slate-700 leading-relaxed">
          {queue.length === 0 ? (
            <>
              The active queue currently holds <span className="font-semibold text-slate-900">0 incoming complaints</span>.{" "}
              All {departments.length} district departments, {categories.length} issue rules, and{" "}
              {analytics?.summary.historical_total ?? 800} past Nanded records are loaded below so you can inspect
              where complaints normally originate. Click <span className="font-semibold">Run 3 Demo Scenarios</span>{" "}
              above or file a complaint in the citizen app to see live routing.
            </>
          ) : (
            <>
              Currently tracking <span className="font-semibold text-slate-900">{queue.length} active complaints</span>{" "}
              alongside <span className="font-semibold text-slate-900">{analytics?.summary.historical_total ?? 800} past district cases</span>.{" "}
              <span className="font-semibold text-amber-900">
                {urgentTickets.length} active case{urgentTickets.length === 1 ? " awaits" : "s await"} officer decision
              </span>
              {sensitiveTickets.length > 0
                ? ` (${sensitiveTickets.length} identity-protected report${
                    sensitiveTickets.length === 1 ? "" : "s"
                  } locked for officer review)`
                : ""}
              {disputedTickets.length > 0 ? `, ${disputedTickets.length} reopened on citizen dispute` : ""}.{" "}
              {autoResolved.length} routine issue{autoResolved.length === 1 ? " has" : "s have"} been routed automatically
              while keeping citizen confirmation open.
            </>
          )}
        </p>

        {/* Primary Metric Blocks */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 pt-1">
          <button
            type="button"
            onClick={() => onNavigateTab("queue")}
            className="text-left p-4 rounded-xl border border-amber-300 bg-amber-50/70 hover:bg-amber-50 transition-colors"
          >
            <div className="flex items-center justify-between text-amber-900 font-semibold text-sm">
              <span>Needs Your Decision</span>
              <ShieldAlert className="w-4 h-4" />
            </div>
            <div className="text-3xl font-bold text-slate-900 mt-1.5">{urgentTickets.length}</div>
            <div className="text-xs text-amber-900/80 mt-1">
              Sensitive, disputed, grouped, or delay-risk tickets
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab("teams")}
            className="text-left p-4 rounded-xl border border-sky-300 bg-sky-50/70 hover:bg-sky-50 transition-colors"
          >
            <div className="flex items-center justify-between text-sky-900 font-semibold text-sm">
              <span>District Departments</span>
              <Users className="w-4 h-4" />
            </div>
            <div className="text-3xl font-bold text-slate-900 mt-1.5">{departments.length}</div>
            <div className="text-xs text-sky-900/80 mt-1">
              Departments &amp; duty officers available for assignment
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab("duplicates")}
            className="text-left p-4 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 transition-colors"
          >
            <div className="flex items-center justify-between text-slate-800 font-semibold text-sm">
              <span>Grouped Incidents</span>
              <CopyCheck className="w-4 h-4" />
            </div>
            <div className="text-3xl font-bold text-slate-900 mt-1.5">{clusterCount}</div>
            <div className="text-xs text-slate-600 mt-1">
              Repeat reports linked together with every ticket kept
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab("sla")}
            className="text-left p-4 rounded-xl border border-emerald-300 bg-emerald-50/70 hover:bg-emerald-50 transition-colors"
          >
            <div className="flex items-center justify-between text-emerald-900 font-semibold text-sm">
              <span>Handled Automatically</span>
              <CheckCircle2 className="w-4 h-4" />
            </div>
            <div className="text-3xl font-bold text-slate-900 mt-1.5">{autoResolved.length}</div>
            <div className="text-xs text-emerald-900/80 mt-1">
              Routine dispatches sent; citizens can reopen anytime
            </div>
          </button>
        </div>
      </section>

      {/* District Analysis & Focus Centre */}
      {analytics && (
        <section className="bg-white border border-slate-300 rounded-xl p-5 shadow-xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-300 pb-3.5">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-emerald-700">
                <BarChart3 className="w-4 h-4" />
                <span>District Analysis Centre</span>
              </div>
              <h2 className="text-lg font-bold text-slate-900 mt-0.5">
                Where Complaints Originate &amp; Which Departments Need Attention
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Combines active submissions with all {analytics.summary.historical_total} past Nanded records (
                {analytics.summary.historical_open} still open backlog, {analytics.summary.historical_breached} past
                deadlines missed, {analytics.summary.historical_satisfied} satisfied citizens).
              </p>
            </div>

            <div className="flex rounded-lg border border-slate-300 bg-slate-50 p-0.5 text-xs">
              {(
                [
                  { id: "combined", label: "Combined (Live + 800 Past)" },
                  { id: "live", label: `Live Active (${analytics.summary.live_total})` },
                  { id: "historical", label: `Past Dataset (${analytics.summary.historical_total})` },
                ] as Array<{ id: AnalyticsScope; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setScope(opt.id)}
                  className={`px-3 py-1.5 rounded-md font-semibold transition-colors ${
                    scope === opt.id
                      ? "bg-slate-900 text-white"
                      : "text-slate-700 hover:text-slate-900"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* 3 Spotlight Focus Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl border border-rose-300 bg-rose-50/50 space-y-2 flex flex-col justify-between">
              <div className="space-y-1">
                <div className="text-xs font-semibold text-rose-800 flex items-center gap-1.5">
                  <Flame className="w-4 h-4" />
                  <span>Department Needing Most Attention</span>
                </div>
                <div className="text-base font-bold text-slate-900">
                  {analytics.focus_highlights.top_department_name}
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">
                  {analytics.focus_highlights.top_department_reason}
                </p>
              </div>
              {analytics.focus_highlights.top_department_id && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenFilteredQueue({ deptId: analytics.focus_highlights.top_department_id || "" })
                  }
                  className="self-start text-xs font-semibold text-rose-900 hover:underline inline-flex items-center gap-1 pt-1"
                >
                  <span>Inspect Department Cases</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="p-4 rounded-xl border border-amber-300 bg-amber-50/50 space-y-2 flex flex-col justify-between">
              <div className="space-y-1">
                <div className="text-xs font-semibold text-amber-900 flex items-center gap-1.5">
                  <MapPin className="w-4 h-4" />
                  <span>Area With Highest Complaint Load</span>
                </div>
                <div className="text-base font-bold text-slate-900">
                  {analytics.focus_highlights.top_taluka_name} Taluka
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">
                  {analytics.focus_highlights.top_taluka_reason}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  onOpenFilteredQueue({ search: analytics.focus_highlights.top_taluka_name })
                }
                className="self-start text-xs font-semibold text-amber-900 hover:underline inline-flex items-center gap-1 pt-1"
              >
                <span>View {analytics.focus_highlights.top_taluka_name} Cases</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="p-4 rounded-xl border border-sky-300 bg-sky-50/50 space-y-2 flex flex-col justify-between">
              <div className="space-y-1">
                <div className="text-xs font-semibold text-sky-900 flex items-center gap-1.5">
                  <Building2 className="w-4 h-4" />
                  <span>Most Recurring Issue Type</span>
                </div>
                <div className="text-base font-bold text-slate-900">
                  {analytics.focus_highlights.top_category_name}
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">
                  {analytics.focus_highlights.top_category_reason}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab("history")}
                className="self-start text-xs font-semibold text-sky-900 hover:underline inline-flex items-center gap-1 pt-1"
              >
                <span>Open Past Cases &amp; Rules</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* 2 Visual Breakdown Blocks: By Department & By Area (Taluka) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Block 1: Queries & Attention by Department */}
            <div className="border border-slate-300 rounded-xl p-4 bg-slate-50/50 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Volume &amp; Attention by Department
                  </h3>
                  <p className="text-xs text-slate-700">
                    Click any department to open its active cases directly.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab("teams")}
                  className="text-xs font-semibold text-emerald-700 hover:underline"
                >
                  All {analytics.summary.departments_count} Teams →
                </button>
              </div>

              <div className="space-y-2.5">
                {topDepartments.map((d) => {
                  const val =
                    scope === "live"
                      ? d.live_total
                      : scope === "historical"
                        ? d.historical_total
                        : d.combined_queries;
                  const pct = Math.max(6, Math.round((val / maxDeptVal) * 100));
                  return (
                    <button
                      key={d.department_id}
                      type="button"
                      onClick={() => onOpenFilteredQueue({ deptId: d.department_id })}
                      className="w-full text-left p-2.5 rounded-lg bg-white border border-slate-300 hover:border-slate-300 transition-colors space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900 text-xs truncate">
                          {d.department_name}
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${
                              ATTENTION_BADGE[d.attention_level] || ATTENTION_BADGE.Steady
                            }`}
                          >
                            {d.attention_level}
                          </span>
                          <span className="text-xs font-bold text-slate-900">
                            {val} {val === 1 ? "query" : "queries"}
                          </span>
                        </div>
                      </div>
                      <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            d.attention_level === "High Focus"
                              ? "bg-rose-500"
                              : d.attention_level === "Watch"
                                ? "bg-amber-500"
                                : "bg-emerald-600"
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                        <span>{d.focus_reason}</span>
                        <span>
                          Avg {d.avg_resolution_days}d · {Math.round(d.satisfaction_rate * 100)}% satisfied
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Block 2: Contributing Talukas & Localities */}
            <div className="border border-slate-300 rounded-xl p-4 bg-slate-50/50 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Areas Contributing Most Queries (16 Talukas)
                  </h3>
                  <p className="text-xs text-slate-700">
                    Click any taluka to inspect complaints from that region.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab("map")}
                  className="text-xs font-semibold text-emerald-700 hover:underline"
                >
                  Open Area Map →
                </button>
              </div>

              <div className="space-y-2.5">
                {topTalukas.map((t) => {
                  const val =
                    scope === "live"
                      ? t.live_total
                      : scope === "historical"
                        ? t.historical_total
                        : t.combined_queries;
                  const pct = Math.max(6, Math.round((val / maxTalukaVal) * 100));
                  return (
                    <button
                      key={t.taluka}
                      type="button"
                      onClick={() => onOpenFilteredQueue({ search: t.taluka })}
                      className="w-full text-left p-2.5 rounded-lg bg-white border border-slate-300 hover:border-slate-300 transition-colors space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-semibold text-slate-900 text-xs">
                            {t.taluka} Taluka
                          </span>
                          <span className="text-[11px] text-slate-700 ml-2">
                            Top issue: {t.top_issue}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${
                              ATTENTION_BADGE[t.attention_level] || ATTENTION_BADGE.Steady
                            }`}
                          >
                            {t.attention_level}
                          </span>
                          <span className="text-xs font-bold text-slate-900">
                            {val}
                          </span>
                        </div>
                      </div>
                      <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            t.attention_level === "High Focus"
                              ? "bg-amber-600"
                              : t.attention_level === "Watch"
                                ? "bg-sky-600"
                                : "bg-emerald-600"
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                        <span>{t.focus_reason}</span>
                        {t.top_localities.length > 0 && (
                          <span className="text-slate-700">
                            Areas:{" "}
                            {t.top_localities.map((l) => `${l.locality} (${l.count})`).join(", ")}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Block 3: Top Recurring Issue Categories */}
          <div className="border-t border-slate-300 pt-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Most Common Complaint Types Across Nanded
              </h3>
              <span className="text-xs text-slate-700">
                Top 6 of {analytics.summary.categories_count} official categories
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {topCategories.map((c) => (
                <div
                  key={c.category_id}
                  className="p-3 rounded-lg border border-slate-300 bg-slate-50/70 space-y-1"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-semibold text-xs text-slate-900">{c.subcategory}</div>
                    <span className="text-xs font-bold text-slate-800 shrink-0">
                      {c.combined_queries} cases
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600 truncate">{c.department_name}</div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] pt-0.5">
                    <span className="text-slate-700">Target: {c.sla_days}d</span>
                    <span className="text-slate-700">· Avg actual: {c.avg_resolution_days}d</span>
                    <span className="text-rose-700 font-medium">
                      · {Math.round(c.breach_rate * 100)}% late
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Main Split: Actionable Incidents + Team Workload */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <section className="lg:col-span-2 bg-white border border-slate-300 rounded-xl p-5 space-y-3.5">
          <div className="flex items-center justify-between border-b border-slate-300 pb-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Cases Requiring Human Attention Now ({urgentTickets.length})
              </h2>
              <p className="text-xs text-slate-700 mt-0.5">
                Clear summary of what happened and why automated closure paused for supervisor review.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab("queue")}
              className="text-xs text-emerald-700 font-semibold inline-flex items-center gap-1 hover:underline"
            >
              <span>View Full Queue</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {urgentTickets.length === 0 ? (
            <div className="p-6 rounded-lg border border-dashed border-slate-300 text-center text-sm text-slate-700">
              All active cases are currently resolved or within schedule. Click{" "}
              <span className="font-semibold text-slate-800">Run 3 Demo Scenarios</span> at the top to see
              live sensitive, dispute, and duplicate triage cases appear here.
            </div>
          ) : (
            <div className="space-y-3">
              {urgentTickets.slice(0, 6).map((g) => {
                const cat = catMap.get(g.category_id);
                const dept = deptMap.get(g.department_id);
                const statusBadge = formatStatusBadge(g.status);
                const sla = formatSlaPlain(g);
                return (
                  <div
                    key={g.grievance_id}
                    className="p-4 rounded-xl border border-slate-300 hover:border-slate-300 bg-slate-50/50 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-slate-900 text-sm">
                          {cat?.subcategory || g.category_id}
                        </span>
                        <span className="font-mono text-xs text-slate-700">{g.grievance_id}</span>
                        <span
                          className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${statusBadge.className}`}
                        >
                          {statusBadge.label}
                        </span>
                        {g.sensitive && (
                          <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-900 border border-rose-300 text-[11px] font-semibold">
                            Protected Identity
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => onSelectTicket(g)}
                        className="px-3.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
                      >
                        Open Case File
                      </button>
                    </div>

                    <p className="text-sm text-slate-800 leading-relaxed">
                      {buildTicketStory(g, cat, dept)}
                    </p>

                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 pt-0.5">
                      <span>
                        <span className="font-semibold text-slate-800">Assigned Desk:</span>{" "}
                        {g.assigned_officer}
                      </span>
                      <span className={`px-2 py-0.5 rounded ${sla.toneClass}`}>
                        {sla.headline} · {sla.detail}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right Column: Live Department Assignment Snapshot + Quick Navigation */}
        <aside className="space-y-4">
          <div className="bg-white border border-slate-300 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-300 pb-2">
              <h2 className="text-sm font-bold text-slate-900">Active Team Workload</h2>
              <button
                type="button"
                onClick={() => onNavigateTab("teams")}
                className="text-xs text-emerald-700 font-semibold hover:underline"
              >
                Allocate Tasks →
              </button>
            </div>
            {teamLoad.length === 0 ? (
              <div className="text-xs text-slate-700 py-2">
                No unassigned bottlenecks in the live queue right now. View all {departments.length} department
                teams in <span className="font-semibold">Officers &amp; Teams</span>.
              </div>
            ) : (
              <div className="space-y-2.5">
                {teamLoad.map((entry) => (
                  <div
                    key={entry.department.department_id}
                    className="p-2.5 rounded-lg border border-slate-300 bg-slate-50 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-xs text-slate-900 truncate">
                        {entry.department.department_name}
                      </div>
                      <div className="text-[11px] text-slate-700 truncate">{entry.primaryOfficer}</div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xs font-bold text-slate-900">
                        {entry.openTickets.length} open
                      </div>
                      {entry.urgentCount > 0 && (
                        <div className="text-[11px] text-rose-700 font-semibold">
                          {entry.urgentCount} urgent
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-slate-900 text-slate-100 rounded-xl p-4 space-y-2.5 text-xs">
            <div className="font-bold text-sm text-white">Operator Quick Navigation</div>
            <button
              type="button"
              onClick={() => onNavigateTab("map")}
              className="w-full px-3 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 flex items-center justify-between text-left"
            >
              <span className="inline-flex items-center gap-2">
                <MapPin className="w-4 h-4 text-emerald-400" />
                <span>Inspect 16-Taluka Nanded Map</span>
              </span>
              <span>→</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab("sla")}
              className="w-full px-3 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 flex items-center justify-between text-left"
            >
              <span className="inline-flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400" />
                <span>Delay Watchdog &amp; Outreach Log</span>
              </span>
              <span>→</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab("history")}
              className="w-full px-3 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 flex items-center justify-between text-left"
            >
              <span className="inline-flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-sky-400" />
                <span>Explore 800 Past Cases &amp; Rules</span>
              </span>
              <span>→</span>
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
