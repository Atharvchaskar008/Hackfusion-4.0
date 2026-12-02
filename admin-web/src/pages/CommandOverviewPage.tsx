import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  CopyCheck,
  MapPin,
  ShieldAlert,
  Users,
} from "lucide-react";
import { useMemo } from "react";
import type { AdminTab } from "../components/Layout";
import type { Category, Department, Grievance } from "../lib/api";
import {
  buildTeamDirectory,
  buildTicketStory,
  formatSlaPlain,
  formatStatusBadge,
  needsOfficerDecision,
} from "../lib/plainEnglish";

interface CommandOverviewPageProps {
  queue: Grievance[];
  categories: Category[];
  departments: Department[];
  onSelectTicket: (ticket: Grievance) => void;
  onNavigateTab: (tab: AdminTab) => void;
}

export function CommandOverviewPage({
  queue,
  categories,
  departments,
  onSelectTicket,
  onNavigateTab,
}: CommandOverviewPageProps) {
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

  return (
    <div className="space-y-6 text-xs">
      {/* Executive Natural-Language Situation Briefing */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">
              District Live Situation Briefing
            </div>
            <h1 className="text-lg font-bold text-slate-900 mt-0.5">
              What Has Happened &amp; What Needs Your Decision
            </h1>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab("guide")}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-slate-300 bg-slate-50 text-slate-800 font-medium hover:bg-slate-100"
          >
            <BookOpen className="w-3.5 h-3.5 text-emerald-700" />
            <span>How This Command Centre Works</span>
          </button>
        </div>

        <p className="text-sm text-slate-700 leading-relaxed">
          {queue.length === 0 ? (
            <>
              There are currently <span className="font-semibold text-slate-900">0 active complaints</span> in
              the live district inbox. You have{" "}
              <span className="font-semibold">{departments.length} departments</span> and{" "}
              <span className="font-semibold">{categories.length} policy rules</span> armed alongside{" "}
              <span className="font-semibold">800 past Nanded cases</span>. Use{" "}
              <span className="font-semibold">Run 3 Demo Scenarios</span> in the header or submit a live
              grievance from the Citizen Mobile App to see triage in action.
            </>
          ) : (
            <>
              Nivaran has triaged <span className="font-semibold text-slate-900">{queue.length} live citizen complaints</span>{" "}
              across Nanded.{" "}
              <span className="font-semibold text-amber-900">
                {urgentTickets.length} case{urgentTickets.length === 1 ? " requires" : "s require"} your
                human decision right now
              </span>
              {sensitiveTickets.length > 0
                ? ` (${sensitiveTickets.length} protected/sensitive report${
                    sensitiveTickets.length === 1 ? "" : "s"
                  } locked from auto-close)`
                : ""}
              {disputedTickets.length > 0
                ? `, and ${disputedTickets.length} reopened by citizen dispute`
                : ""}
              . Meanwhile,{" "}
              <span className="font-semibold text-emerald-800">
                {autoResolved.length} routine case{autoResolved.length === 1 ? " was" : "s were"} handled
                automatically
              </span>{" "}
              while keeping the citizen confirm/dispute safeguard active.
            </>
          )}
        </p>

        {/* Plain-Language Operational Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          <button
            type="button"
            onClick={() => onNavigateTab("queue")}
            className="text-left p-3.5 rounded-lg border border-amber-200 bg-amber-50/70 hover:bg-amber-50 transition-colors"
          >
            <div className="flex items-center justify-between text-amber-900 font-semibold">
              <span>Needs Your Review</span>
              <ShieldAlert className="w-4 h-4" />
            </div>
            <div className="text-2xl font-bold text-slate-900 mt-1">{urgentTickets.length}</div>
            <div className="text-[11px] text-amber-900/80 mt-0.5">
              Sensitive, disputed, duplicate-linked, or SLA-risk cases
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab("teams")}
            className="text-left p-3.5 rounded-lg border border-sky-200 bg-sky-50/70 hover:bg-sky-50 transition-colors"
          >
            <div className="flex items-center justify-between text-sky-900 font-semibold">
              <span>Officers &amp; Teams</span>
              <Users className="w-4 h-4" />
            </div>
            <div className="text-2xl font-bold text-slate-900 mt-1">{departments.length}</div>
            <div className="text-[11px] text-sky-900/80 mt-0.5">
              Departments &amp; duty officers ready for task allocation
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab("duplicates")}
            className="text-left p-3.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 transition-colors"
          >
            <div className="flex items-center justify-between text-slate-800 font-semibold">
              <span>Grouped Incidents</span>
              <CopyCheck className="w-4 h-4" />
            </div>
            <div className="text-2xl font-bold text-slate-900 mt-1">{clusterCount}</div>
            <div className="text-[11px] text-slate-600 mt-0.5">
              Duplicate clusters linked with zero tickets deleted
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab("sla")}
            className="text-left p-3.5 rounded-lg border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-50 transition-colors"
          >
            <div className="flex items-center justify-between text-emerald-900 font-semibold">
              <span>Routine Auto-Handled</span>
              <CheckCircle2 className="w-4 h-4" />
            </div>
            <div className="text-2xl font-bold text-slate-900 mt-1">{autoResolved.length}</div>
            <div className="text-[11px] text-emerald-900/80 mt-0.5">
              Work-orders sent; citizens can confirm or dispute anytime
            </div>
          </button>
        </div>
      </section>

      {/* Main Split: Actionable Incidents + Team Workload */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Needs Your Decision Now */}
        <section className="lg:col-span-2 bg-white border border-slate-200 rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Cases Requiring Human Attention Now ({urgentTickets.length})
              </h2>
              <p className="text-[11px] text-slate-500">
                Each summary explains in plain English what happened and why AI stopped for your review.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab("queue")}
              className="text-emerald-700 font-semibold inline-flex items-center gap-1 hover:underline"
            >
              <span>View Full Queue</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {urgentTickets.length === 0 ? (
            <div className="p-6 rounded border border-dashed border-slate-200 text-center text-slate-500">
              All active cases are currently resolved or waiting cleanly within SLA. Click{" "}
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
                    className="p-3.5 rounded-lg border border-slate-200 hover:border-slate-300 bg-slate-50/50 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-slate-900 text-sm">
                          {cat?.subcategory || g.category_id}
                        </span>
                        <span className="font-mono text-[11px] text-slate-500">
                          {g.grievance_id}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${statusBadge.className}`}
                        >
                          {statusBadge.label}
                        </span>
                        {g.sensitive && (
                          <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-900 border border-rose-200 text-[10px] font-semibold">
                            Protected Identity
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => onSelectTicket(g)}
                        className="px-3 py-1.5 rounded bg-slate-900 text-white font-medium hover:bg-slate-800"
                      >
                        Review &amp; Allocate
                      </button>
                    </div>

                    <p className="text-slate-800 leading-relaxed">
                      {buildTicketStory(g, cat, dept)}
                    </p>

                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 pt-1">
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

        {/* Right Column: Who Can Take Action + Quick Map/Data Links */}
        <aside className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h2 className="text-sm font-bold text-slate-900">Department Workload</h2>
              <button
                type="button"
                onClick={() => onNavigateTab("teams")}
                className="text-emerald-700 font-semibold hover:underline"
              >
                Allocate Tasks →
              </button>
            </div>
            {teamLoad.length === 0 ? (
              <div className="text-slate-500 py-2">
                No open unassigned bottlenecks right now. View all {departments.length} department teams
                in <span className="font-semibold">Officers &amp; Teams</span>.
              </div>
            ) : (
              <div className="space-y-2.5">
                {teamLoad.map((entry) => (
                  <div
                    key={entry.department.department_id}
                    className="p-2.5 rounded border border-slate-100 bg-slate-50 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 truncate">
                        {entry.department.department_name}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {entry.primaryOfficer}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-bold text-slate-900">
                        {entry.openTickets.length} open
                      </div>
                      {entry.urgentCount > 0 && (
                        <div className="text-[10px] text-rose-700 font-semibold">
                          {entry.urgentCount} urgent
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-slate-900 text-slate-100 rounded-lg p-4 space-y-3">
            <div className="font-bold text-sm text-white">Operator Quick Navigation</div>
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => onNavigateTab("map")}
                className="w-full px-3 py-2 rounded bg-slate-800 hover:bg-slate-700 flex items-center justify-between text-left"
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
                className="w-full px-3 py-2 rounded bg-slate-800 hover:bg-slate-700 flex items-center justify-between text-left"
              >
                <span className="inline-flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-400" />
                  <span>Prevent Deadline Breaches (SLA)</span>
                </span>
                <span>→</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab("history")}
                className="w-full px-3 py-2 rounded bg-slate-800 hover:bg-slate-700 flex items-center justify-between text-left"
              >
                <span className="inline-flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-sky-400" />
                  <span>Explore 800-Row History &amp; Rules</span>
                </span>
                <span>→</span>
              </button>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
