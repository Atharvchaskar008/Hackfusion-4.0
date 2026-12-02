import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BookOpen,
  Bot,
  Building2,
  CheckCircle2,
  CopyCheck,
  Flame,
  MapPin,
  ShieldAlert,
  Users,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { AnalyticsInfographics } from "../components/AnalyticsInfographics";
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
  const autoResolved = queue.filter((g) => g.ai_auto_closed || g.status === "Auto-Resolved");
  const clusterCount = new Set(queue.map((g) => g.duplicate_group_id).filter(Boolean)).size;

  const teamLoad = useMemo(
    () =>
      buildTeamDirectory(departments, categories, queue)
        .filter((t) => t.openTickets.length > 0)
        .sort((a, b) => b.openTickets.length - a.openTickets.length)
        .slice(0, 6),
    [departments, categories, queue]
  );

  return (
    <div className="space-y-6 text-sm text-slate-800">
      {/* Executive Situation Briefing & Top Counters */}
      <section className="bg-white border border-blue-200 rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-xs font-bold uppercase tracking-wide text-blue-700">
              Nanded District Operations &amp; Analysis Desk
            </div>
            <h1 className="text-2xl font-bold text-slate-950 mt-0.5">
              District Briefing &amp; Priority Action Centre
            </h1>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab("guide")}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-blue-300 bg-blue-50 text-blue-900 text-xs font-semibold hover:bg-blue-100"
          >
            <BookOpen className="w-4 h-4 text-blue-700" />
            <span>How This Centre Works</span>
          </button>
        </div>

        <p className="text-sm text-slate-700 leading-relaxed">
          {queue.length === 0 ? (
            <>
              The active queue currently holds{" "}
              <span className="font-semibold text-slate-950">0 incoming complaints</span>. All{" "}
              {departments.length} district departments, {categories.length} issue rules, and{" "}
              {analytics?.summary.historical_total ?? 800} past Nanded records are loaded below. Click{" "}
              <span className="font-semibold text-blue-800">Run 3 Demo Scenarios</span> above or file
              a complaint in the citizen app to populate live routing.
            </>
          ) : (
            <>
              Currently tracking{" "}
              <span className="font-semibold text-slate-950">{queue.length} active complaints</span>{" "}
              alongside{" "}
              <span className="font-semibold text-slate-950">
                {analytics?.summary.historical_total ?? 800} past district cases
              </span>
              .{" "}
              <span className="font-semibold text-amber-900">
                {urgentTickets.length} active case{urgentTickets.length === 1 ? " awaits" : "s await"}{" "}
                officer decision
              </span>
              {sensitiveTickets.length > 0
                ? ` (${sensitiveTickets.length} identity-protected report${
                    sensitiveTickets.length === 1 ? "" : "s"
                  } locked for officer review)`
                : ""}
              {disputedTickets.length > 0 ? `, ${disputedTickets.length} reopened on citizen dispute` : ""}.{" "}
              {autoResolved.length} routine issue{autoResolved.length === 1 ? " has" : "s have"} been
              auto-resolved by agent workflow while keeping citizen confirmation open.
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
            <div className="flex items-center justify-between text-amber-950 font-semibold text-sm">
              <span>Needs Your Decision</span>
              <ShieldAlert className="w-4 h-4 text-amber-700" />
            </div>
            <div className="text-3xl font-bold text-slate-950 mt-1.5 tabular-nums">
              {urgentTickets.length}
            </div>
            <div className="text-xs text-amber-900 mt-1">
              Sensitive, disputed, grouped, or delay-risk tickets
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab("teams")}
            className="text-left p-4 rounded-xl border border-blue-200 bg-blue-50/70 hover:bg-blue-100/70 transition-colors"
          >
            <div className="flex items-center justify-between text-blue-950 font-semibold text-sm">
              <span>District Departments</span>
              <Users className="w-4 h-4 text-blue-700" />
            </div>
            <div className="text-3xl font-bold text-slate-950 mt-1.5 tabular-nums">
              {departments.length}
            </div>
            <div className="text-xs text-blue-900 mt-1">
              Departments &amp; duty officers ready for assignment
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab("duplicates")}
            className="text-left p-4 rounded-xl border border-indigo-200 bg-indigo-50/60 hover:bg-indigo-100/60 transition-colors"
          >
            <div className="flex items-center justify-between text-indigo-950 font-semibold text-sm">
              <span>Grouped Incidents</span>
              <CopyCheck className="w-4 h-4 text-indigo-700" />
            </div>
            <div className="text-3xl font-bold text-slate-950 mt-1.5 tabular-nums">
              {clusterCount}
            </div>
            <div className="text-xs text-indigo-900 mt-1">
              Repeat reports linked with all citizen IDs kept
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab("queue")}
            className="text-left p-4 rounded-xl border border-sky-300 bg-sky-50/80 hover:bg-sky-100/70 transition-colors"
          >
            <div className="flex items-center justify-between text-sky-950 font-semibold text-sm">
              <span>Auto-Closed by Agent</span>
              <CheckCircle2 className="w-4 h-4 text-blue-700" />
            </div>
            <div className="text-3xl font-bold text-slate-950 mt-1.5 tabular-nums">
              {autoResolved.length}
            </div>
            <div className="text-xs text-sky-900 mt-1">
              Routine solo fixes; citizens can reopen anytime
            </div>
          </button>
        </div>
      </section>

      {/* District Analysis Infographics & Focus Centre */}
      {analytics && (
        <section className="bg-white border border-blue-200 rounded-2xl p-5 shadow-xs space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-blue-100 pb-3.5">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-blue-700">
                <BarChart3 className="w-4 h-4" />
                <span>Visual Analytics &amp; Infographics</span>
              </div>
              <h2 className="text-lg font-bold text-slate-950 mt-0.5">
                Where Complaints Originate &amp; Which Departments Need Attention
              </h2>
              <p className="text-xs text-slate-700 mt-0.5">
                Live queue + {analytics.summary.historical_total} historical Nanded records (
                {analytics.summary.historical_open} open backlog, {analytics.summary.historical_breached}{" "}
                missed past deadlines, {analytics.summary.historical_satisfied} satisfied citizens).
              </p>
            </div>

            <div className="flex rounded-xl border border-blue-200 bg-blue-50/60 p-1 text-xs">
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
                  className={`px-3 py-1.5 rounded-lg font-semibold transition-colors ${
                    scope === opt.id
                      ? "bg-blue-600 text-white shadow-2xs"
                      : "text-blue-900 hover:bg-blue-100"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* 3 Executive Focus Callout Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl border border-rose-300 bg-rose-50/60 space-y-2 flex flex-col justify-between">
              <div className="space-y-1">
                <div className="text-xs font-bold text-rose-900 flex items-center gap-1.5">
                  <Flame className="w-4 h-4" />
                  <span>Department Needing Most Attention</span>
                </div>
                <div className="text-base font-bold text-slate-950">
                  {analytics.focus_highlights.top_department_name}
                </div>
                <p className="text-xs text-slate-800 leading-relaxed">
                  {analytics.focus_highlights.top_department_reason}
                </p>
              </div>
              {analytics.focus_highlights.top_department_id && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenFilteredQueue({ deptId: analytics.focus_highlights.top_department_id || "" })
                  }
                  className="self-start text-xs font-bold text-rose-900 hover:underline inline-flex items-center gap-1 pt-1"
                >
                  <span>Inspect Department Cases</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="p-4 rounded-xl border border-amber-300 bg-amber-50/60 space-y-2 flex flex-col justify-between">
              <div className="space-y-1">
                <div className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
                  <MapPin className="w-4 h-4" />
                  <span>Area With Highest Complaint Load</span>
                </div>
                <div className="text-base font-bold text-slate-950">
                  {analytics.focus_highlights.top_taluka_name} Taluka
                </div>
                <p className="text-xs text-slate-800 leading-relaxed">
                  {analytics.focus_highlights.top_taluka_reason}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  onOpenFilteredQueue({ search: analytics.focus_highlights.top_taluka_name })
                }
                className="self-start text-xs font-bold text-amber-950 hover:underline inline-flex items-center gap-1 pt-1"
              >
                <span>View {analytics.focus_highlights.top_taluka_name} Cases</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="p-4 rounded-xl border border-blue-200 bg-blue-50/70 space-y-2 flex flex-col justify-between">
              <div className="space-y-1">
                <div className="text-xs font-bold text-blue-900 flex items-center gap-1.5">
                  <Building2 className="w-4 h-4" />
                  <span>Most Recurring Issue Type</span>
                </div>
                <div className="text-base font-bold text-slate-950">
                  {analytics.focus_highlights.top_category_name}
                </div>
                <p className="text-xs text-slate-800 leading-relaxed">
                  {analytics.focus_highlights.top_category_reason}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab("history")}
                className="self-start text-xs font-bold text-blue-900 hover:underline inline-flex items-center gap-1 pt-1"
              >
                <span>Open Past Cases &amp; Rules</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Interactive SVG Infographics */}
          <AnalyticsInfographics
            analytics={analytics}
            scope={scope}
            onOpenDepartment={(deptId) => onOpenFilteredQueue({ deptId })}
            onOpenTaluka={(taluka) => onOpenFilteredQueue({ search: taluka })}
          />
        </section>
      )}

      {/* Brief of Tickets Auto-Closed by Agent & Why */}
      {analytics?.auto_closed_brief && (
        <section className="bg-white border border-blue-200 rounded-2xl p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-blue-100 pb-3">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-blue-700">
                <Bot className="w-4 h-4" />
                <span>Automated Closure Brief &amp; Reasoning</span>
              </div>
              <h2 className="text-lg font-bold text-slate-950 mt-0.5">
                Tickets Auto-Closed by Agent &amp; Why They Qualified
              </h2>
              <p className="text-xs text-slate-700 mt-0.5">
                {analytics.auto_closed_brief.guardrails_summary}
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="px-3 py-1.5 rounded-lg bg-sky-50 border border-sky-300 text-sky-950 font-bold">
                Live Auto-Closed: {analytics.auto_closed_brief.live_count}
              </span>
              <span className="px-3 py-1.5 rounded-lg bg-blue-50 border border-blue-200 text-blue-950 font-bold">
                Dataset Auto-Closed: {analytics.auto_closed_brief.historical_count} / 800
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Live Auto-Resolved Cases */}
            <div className="space-y-2.5">
              <div className="text-xs font-bold uppercase tracking-wide text-blue-800">
                Live Queue Tickets Handled Automatically ({analytics.auto_closed_brief.live_count})
              </div>
              {analytics.auto_closed_brief.live_cases.length === 0 ? (
                <div className="p-4 rounded-xl border border-dashed border-blue-200 text-xs text-slate-700">
                  No live tickets are currently Auto-Resolved (either sensitive holds, duplicate
                  clusters, or reopened disputes apply).
                </div>
              ) : (
                analytics.auto_closed_brief.live_cases.map((c) => {
                  const ticketObj = queue.find((q) => q.grievance_id === c.grievance_id);
                  return (
                    <div
                      key={c.grievance_id}
                      className="p-4 rounded-xl border border-blue-200 bg-blue-50/40 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-mono text-xs font-bold text-blue-900">
                            {c.grievance_id}
                          </span>
                          <span className="mx-1.5 text-slate-400">·</span>
                          <span className="text-sm font-bold text-slate-950">{c.subcategory}</span>
                        </div>
                        {ticketObj && (
                          <button
                            type="button"
                            onClick={() => onSelectTicket(ticketObj)}
                            className="px-3 py-1 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700"
                          >
                            Open Case File
                          </button>
                        )}
                      </div>
                      <p className="text-xs text-slate-800">
                        {c.ai_summary} ({c.locality}, {c.taluka}) · Routed to{" "}
                        <span className="font-semibold">{c.department_name}</span>
                      </p>
                      <div className="p-2.5 rounded-lg bg-white border border-blue-200 text-xs text-slate-800 space-y-1">
                        <div className="font-bold text-blue-900">Why the agent auto-resolved this:</div>
                        <div className="text-slate-700">{c.policy_gate_reason}</div>
                        <ul className="list-disc pl-4 text-slate-700 space-y-0.5 pt-0.5">
                          {c.reasons.map((r) => (
                            <li key={r}>{r}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Historical 93 Auto-Closed Breakdown */}
            <div className="space-y-2.5">
              <div className="text-xs font-bold uppercase tracking-wide text-blue-800">
                Historical Pattern ({analytics.auto_closed_brief.historical_count} Routine Cases, 0 Sensitive)
              </div>
              <div className="p-4 rounded-xl border border-blue-200 bg-slate-50/70 space-y-3">
                <div className="flex flex-wrap gap-1.5">
                  {analytics.auto_closed_brief.historical_top_categories.map((hc) => (
                    <span
                      key={hc.category_id}
                      className="px-2.5 py-1 rounded-lg bg-white border border-blue-200 text-xs font-semibold text-slate-800"
                    >
                      {hc.subcategory}: <span className="text-blue-700 font-bold">{hc.count}</span>
                    </span>
                  ))}
                </div>
                <div className="space-y-2">
                  {analytics.auto_closed_brief.historical_samples.slice(0, 3).map((s) => (
                    <div
                      key={s.grievance_id}
                      className="p-2.5 rounded-lg bg-white border border-slate-200 text-xs space-y-0.5"
                    >
                      <div className="font-semibold text-slate-950">
                        <span className="font-mono text-blue-800">{s.grievance_id}</span> ·{" "}
                        {s.subcategory} ({s.taluka})
                      </div>
                      <div className="text-slate-700">{s.resolution_text}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Main Split: Actionable Incidents + Team Workload */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <section className="lg:col-span-2 bg-white border border-blue-200 rounded-2xl p-5 shadow-xs space-y-3.5">
          <div className="flex items-center justify-between border-b border-blue-100 pb-3">
            <div>
              <h2 className="text-base font-bold text-slate-950">
                Cases Requiring Human Attention Now ({urgentTickets.length})
              </h2>
              <p className="text-xs text-slate-700 mt-0.5">
                Clear summary of what happened and why automated closure paused for supervisor review.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab("queue")}
              className="text-xs text-blue-700 font-bold inline-flex items-center gap-1 hover:underline"
            >
              <span>View Full Queue</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {urgentTickets.length === 0 ? (
            <div className="p-6 rounded-xl border border-dashed border-blue-200 text-center text-sm text-slate-700">
              All active cases are currently resolved or within schedule. Click{" "}
              <span className="font-semibold text-blue-800">Run 3 Demo Scenarios</span> at the top to see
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
                    className="p-4 rounded-xl border border-blue-200 hover:border-blue-400 bg-blue-50/25 space-y-2.5 transition-colors"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-slate-950 text-sm">
                          {cat?.subcategory || g.category_id}
                        </span>
                        <span className="font-mono text-xs font-semibold text-blue-900">
                          {g.grievance_id}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md border text-xs font-semibold ${statusBadge.className}`}
                        >
                          {statusBadge.label}
                        </span>
                        {g.sensitive && (
                          <span className="px-2 py-0.5 rounded-md bg-rose-100 text-rose-950 border border-rose-300 text-xs font-semibold">
                            Protected Identity
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => onSelectTicket(g)}
                        className="px-3.5 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700"
                      >
                        Open Case File
                      </button>
                    </div>

                    <p className="text-sm text-slate-800 leading-relaxed">
                      {buildTicketStory(g, cat, dept)}
                    </p>

                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-700 pt-0.5">
                      <span>
                        <span className="font-semibold text-slate-900">Assigned Desk:</span>{" "}
                        {g.assigned_officer}
                      </span>
                      <span className={`px-2 py-0.5 rounded-md ${sla.toneClass}`}>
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
          <div className="bg-white border border-blue-200 rounded-2xl p-4 shadow-xs space-y-3">
            <div className="flex items-center justify-between border-b border-blue-100 pb-2">
              <h2 className="text-sm font-bold text-slate-950">Active Team Workload</h2>
              <button
                type="button"
                onClick={() => onNavigateTab("teams")}
                className="text-xs text-blue-700 font-bold hover:underline"
              >
                Allocate Tasks →
              </button>
            </div>
            {teamLoad.length === 0 ? (
              <div className="text-xs text-slate-700 py-2">
                No unassigned bottlenecks in the live queue right now. View all {departments.length}{" "}
                department teams in <span className="font-semibold">Officers &amp; Teams</span>.
              </div>
            ) : (
              <div className="space-y-2.5">
                {teamLoad.map((entry) => (
                  <div
                    key={entry.department.department_id}
                    className="p-2.5 rounded-xl border border-blue-100 bg-blue-50/40 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-xs text-slate-950 truncate">
                        {entry.department.department_name}
                      </div>
                      <div className="text-xs text-slate-600 truncate">{entry.primaryOfficer}</div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xs font-bold text-blue-900">
                        {entry.openTickets.length} open
                      </div>
                      {entry.urgentCount > 0 && (
                        <div className="text-xs text-rose-700 font-semibold">
                          {entry.urgentCount} urgent
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-gradient-to-br from-blue-700 to-blue-900 text-white rounded-2xl p-4 shadow-xs space-y-2.5 text-xs">
            <div className="font-bold text-sm">Operator Quick Navigation</div>
            <button
              type="button"
              onClick={() => onNavigateTab("assistant")}
              className="w-full px-3 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-between text-left border border-white/15"
            >
              <span className="inline-flex items-center gap-2 font-semibold">
                <Bot className="w-4 h-4 text-sky-200" />
                <span>Open Command Assistant + Active Cases</span>
              </span>
              <span>→</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab("map")}
              className="w-full px-3 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-between text-left border border-white/15"
            >
              <span className="inline-flex items-center gap-2 font-semibold">
                <MapPin className="w-4 h-4 text-sky-200" />
                <span>Inspect 16-Taluka Nanded Map</span>
              </span>
              <span>→</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab("sla")}
              className="w-full px-3 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-between text-left border border-white/15"
            >
              <span className="inline-flex items-center gap-2 font-semibold">
                <AlertTriangle className="w-4 h-4 text-amber-300" />
                <span>Delay Watchdog &amp; Outreach Log</span>
              </span>
              <span>→</span>
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
