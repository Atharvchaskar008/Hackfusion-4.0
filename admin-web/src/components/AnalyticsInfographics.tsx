import { useMemo, useState } from "react";
import type { CategoryAnalytics, CommandAnalytics, DepartmentAnalytics, TalukaAnalytics } from "../lib/api";

interface AnalyticsInfographicsProps {
  analytics: CommandAnalytics;
  scope: "combined" | "live" | "historical";
  onOpenDepartment: (deptId: string) => void;
  onOpenTaluka: (taluka: string) => void;
}

export function AnalyticsInfographics({
  analytics,
  scope,
  onOpenDepartment,
  onOpenTaluka,
}: AnalyticsInfographicsProps) {
  const [hoveredDept, setHoveredDept] = useState<DepartmentAnalytics | null>(null);
  const [hoveredTaluka, setHoveredTaluka] = useState<TalukaAnalytics | null>(null);

  const deptBars = useMemo(() => {
    const copy = [...analytics.departments];
    if (scope === "live") {
      copy.sort((a, b) => b.live_total - a.live_total || b.attention_score - a.attention_score);
    } else if (scope === "historical") {
      copy.sort((a, b) => b.historical_total - a.historical_total || b.historical_breached - a.historical_breached);
    } else {
      copy.sort((a, b) => b.combined_queries - a.combined_queries || b.attention_score - a.attention_score);
    }
    return copy.slice(0, 8);
  }, [analytics.departments, scope]);

  const talukaRows = useMemo(() => {
    const copy = [...analytics.talukas];
    if (scope === "live") {
      copy.sort((a, b) => b.live_total - a.live_total || b.attention_score - a.attention_score);
    } else if (scope === "historical") {
      copy.sort((a, b) => b.historical_total - a.historical_total || b.historical_breached - a.historical_breached);
    } else {
      copy.sort((a, b) => b.combined_queries - a.combined_queries || b.attention_score - a.attention_score);
    }
    return copy.slice(0, 10);
  }, [analytics.talukas, scope]);

  const topCategories: CategoryAnalytics[] = useMemo(() => {
    const copy = [...analytics.categories];
    if (scope === "live") {
      copy.sort((a, b) => b.live_total - a.live_total || b.breach_rate - a.breach_rate);
    } else {
      copy.sort((a, b) => b.combined_queries - a.combined_queries || b.breach_rate - a.breach_rate);
    }
    return copy.slice(0, 6);
  }, [analytics.categories, scope]);

  // Donut figures for selected scope
  const donutStats = useMemo(() => {
    const s = analytics.summary;
    const autoClosed =
      scope === "live"
        ? analytics.auto_closed_brief.live_count
        : scope === "historical"
          ? analytics.auto_closed_brief.historical_count
          : analytics.auto_closed_brief.live_count + analytics.auto_closed_brief.historical_count;
    const openBacklog =
      scope === "live"
        ? s.live_open
        : scope === "historical"
          ? s.historical_open
          : s.live_open + s.historical_open;
    const total =
      scope === "live"
        ? s.live_total
        : scope === "historical"
          ? s.historical_total
          : s.live_total + s.historical_total;
    const officerSettled = Math.max(0, total - autoClosed - openBacklog);
    return { total, autoClosed, officerSettled, openBacklog };
  }, [analytics, scope]);

  const maxDeptVal = Math.max(
    1,
    ...deptBars.map((d) =>
      scope === "live" ? d.live_total : scope === "historical" ? d.historical_total : d.combined_queries
    )
  );
  const yCeiling = Math.ceil(maxDeptVal / 10) * 10 || 10;

  const maxTalukaVal = Math.max(
    1,
    ...talukaRows.map((t) =>
      scope === "live" ? t.live_total : scope === "historical" ? t.historical_total : t.combined_queries
    )
  );

  // Donut SVG arc geometry
  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  const safeTotal = Math.max(1, donutStats.total);
  const segOfficer = (donutStats.officerSettled / safeTotal) * circumference;
  const segAuto = (donutStats.autoClosed / safeTotal) * circumference;
  const segOpen = (donutStats.openBacklog / safeTotal) * circumference;

  const shortDeptName = (name: string) =>
    name
      .replace(" Department", "")
      .replace(" District", "")
      .replace(" Distribution", "")
      .replace(" Management Cell", "")
      .slice(0, 15);

  return (
    <div className="space-y-5">
      {/* Row 1: Outcome Donut Infographic + Department Column Bar Chart SVG */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* SVG Donut Ring Infographic */}
        <div className="rounded-2xl border border-blue-200 bg-gradient-to-b from-white to-blue-50/40 p-5 flex flex-col justify-between space-y-4">
          <div>
            <div className="text-xs font-bold uppercase tracking-wide text-blue-700">
              Resolution Split Infographic
            </div>
            <h3 className="text-base font-bold text-slate-950 mt-0.5">
              How District Cases Are Handled
            </h3>
          </div>

          <div className="flex items-center justify-center py-2">
            <svg viewBox="0 0 160 160" className="w-44 h-44" role="img" aria-label="Case resolution split donut chart">
              <circle
                cx="80"
                cy="80"
                r={radius}
                fill="none"
                stroke="#E2E8F0"
                strokeWidth="18"
              />
              {/* Officer Resolved (Deep Royal Blue) */}
              <circle
                cx="80"
                cy="80"
                r={radius}
                fill="none"
                stroke="#1D4ED8"
                strokeWidth="18"
                strokeDasharray={`${segOfficer} ${circumference}`}
                strokeDashoffset={0}
                transform="rotate(-90 80 80)"
              />
              {/* Auto-Closed by Agent (Sky Cyan Blue) */}
              <circle
                cx="80"
                cy="80"
                r={radius}
                fill="none"
                stroke="#38BDF8"
                strokeWidth="18"
                strokeDasharray={`${segAuto} ${circumference}`}
                strokeDashoffset={-segOfficer}
                transform="rotate(-90 80 80)"
              />
              {/* Open / Pending Backlog (Amber-Coral) */}
              <circle
                cx="80"
                cy="80"
                r={radius}
                fill="none"
                stroke="#F59E0B"
                strokeWidth="18"
                strokeDasharray={`${segOpen} ${circumference}`}
                strokeDashoffset={-(segOfficer + segAuto)}
                transform="rotate(-90 80 80)"
              />
              <text
                x="80"
                y="75"
                textAnchor="middle"
                className="fill-slate-950 font-bold"
                style={{ fontSize: "22px" }}
              >
                {donutStats.total}
              </text>
              <text
                x="80"
                y="95"
                textAnchor="middle"
                className="fill-slate-600 font-semibold"
                style={{ fontSize: "10px" }}
              >
                TOTAL CASES
              </text>
            </svg>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between p-2 rounded-lg bg-white border border-blue-100">
              <span className="inline-flex items-center gap-2 font-semibold text-slate-800">
                <span className="w-3 h-3 rounded-full bg-blue-700" />
                Resolved by Duty Officers
              </span>
              <span className="font-bold text-slate-950 tabular-nums">
                {donutStats.officerSettled} ({Math.round((donutStats.officerSettled / safeTotal) * 100)}%)
              </span>
            </div>
            <div className="flex items-center justify-between p-2 rounded-lg bg-white border border-blue-100">
              <span className="inline-flex items-center gap-2 font-semibold text-slate-800">
                <span className="w-3 h-3 rounded-full bg-sky-400" />
                Auto-Handled by Agent
              </span>
              <span className="font-bold text-slate-950 tabular-nums">
                {donutStats.autoClosed} ({Math.round((donutStats.autoClosed / safeTotal) * 100)}%)
              </span>
            </div>
            <div className="flex items-center justify-between p-2 rounded-lg bg-white border border-blue-100">
              <span className="inline-flex items-center gap-2 font-semibold text-slate-800">
                <span className="w-3 h-3 rounded-full bg-amber-500" />
                Open / Pending Review
              </span>
              <span className="font-bold text-slate-950 tabular-nums">
                {donutStats.openBacklog} ({Math.round((donutStats.openBacklog / safeTotal) * 100)}%)
              </span>
            </div>
          </div>
        </div>

        {/* Interactive SVG Grouped Column Graph: Queries by Department */}
        <div className="lg:col-span-2 rounded-2xl border border-blue-200 bg-white p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold uppercase tracking-wide text-blue-700">
                Department Workload Bar Graph
              </div>
              <h3 className="text-base font-bold text-slate-950 mt-0.5">
                Query Volume vs. Backlog &amp; SLA Delays (Click any bar to inspect)
              </h3>
            </div>
            <div className="flex items-center gap-4 text-xs font-semibold text-slate-700">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-xs bg-sky-300 border border-sky-400" />
                Total Queries
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-xs bg-blue-700" />
                Delayed / Open Risk
              </span>
            </div>
          </div>

          <div className="w-full overflow-x-auto">
            <svg viewBox="0 0 700 265" className="w-full min-w-[540px] h-64" role="img" aria-label="Department queries and delay bar graph">
              {/* Grid lines */}
              {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                const y = 205 - frac * 170;
                const tickVal = Math.round(yCeiling * frac);
                return (
                  <g key={frac}>
                    <line
                      x1="48"
                      y1={y}
                      x2="682"
                      y2={y}
                      stroke="#E2E8F0"
                      strokeDasharray={frac === 0 ? undefined : "4 4"}
                    />
                    <text
                      x="40"
                      y={y + 4}
                      textAnchor="end"
                      className="fill-slate-600 font-semibold"
                      style={{ fontSize: "11px" }}
                    >
                      {tickVal}
                    </text>
                  </g>
                );
              })}

              {/* Columns */}
              {deptBars.map((d, idx) => {
                const slotW = (682 - 58) / Math.max(1, deptBars.length);
                const xCenter = 58 + idx * slotW + slotW / 2;
                const totalVal =
                  scope === "live"
                    ? d.live_total
                    : scope === "historical"
                      ? d.historical_total
                      : d.combined_queries;
                const pressureVal =
                  scope === "live"
                    ? d.live_open + d.live_sla_risk
                    : scope === "historical"
                      ? d.historical_breached
                      : d.live_open + d.historical_breached;
                const clampedPressure = Math.min(totalVal, pressureVal);

                const hTotal = Math.max(4, (totalVal / yCeiling) * 170);
                const hPressure = Math.max(pressureVal > 0 ? 4 : 0, (clampedPressure / yCeiling) * 170);
                const yTotal = 205 - hTotal;
                const yPressure = 205 - hPressure;

                return (
                  <g
                    key={d.department_id}
                    className="cursor-pointer group"
                    onMouseEnter={() => setHoveredDept(d)}
                    onMouseLeave={() => setHoveredDept(null)}
                    onClick={() => onOpenDepartment(d.department_id)}
                  >
                    {/* Total column */}
                    <rect
                      x={xCenter - 20}
                      y={yTotal}
                      width="20"
                      height={hTotal}
                      rx="4"
                      className="fill-sky-300 group-hover:fill-sky-400 transition-colors"
                    />
                    {/* Pressure / delayed column */}
                    <rect
                      x={xCenter + 3}
                      y={yPressure}
                      width="20"
                      height={hPressure}
                      rx="4"
                      className="fill-blue-700 group-hover:fill-blue-800 transition-colors"
                    />
                    {/* Total value label */}
                    <text
                      x={xCenter}
                      y={yTotal - 6}
                      textAnchor="middle"
                      className="fill-slate-900 font-bold"
                      style={{ fontSize: "11px" }}
                    >
                      {totalVal}
                    </text>
                    {/* X-axis label */}
                    <text
                      x={xCenter}
                      y="224"
                      textAnchor="middle"
                      className="fill-slate-800 font-semibold"
                      style={{ fontSize: "10px" }}
                    >
                      {shortDeptName(d.department_name)}
                    </text>
                    <text
                      x={xCenter}
                      y="238"
                      textAnchor="middle"
                      className="fill-blue-700 font-semibold"
                      style={{ fontSize: "10px" }}
                    >
                      {d.department_id} · {d.attention_level}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="min-h-[38px] p-2.5 rounded-xl bg-blue-50 border border-blue-200 text-xs text-slate-800 flex flex-wrap items-center justify-between gap-2">
            {hoveredDept ? (
              <>
                <span className="font-bold text-blue-950">
                  {hoveredDept.department_name}:{" "}
                  <span className="font-normal">{hoveredDept.focus_reason}</span>
                </span>
                <span className="font-semibold text-blue-800">
                  Avg {hoveredDept.avg_resolution_days}d · {Math.round(hoveredDept.satisfaction_rate * 100)}% satisfied (Click bar to inspect)
                </span>
              </>
            ) : (
              <>
                <span className="font-medium text-slate-700">
                  Hover or click any department column to inspect pressure breakdown and open its active cases.
                </span>
                <span className="font-semibold text-blue-800">
                  Top Priority: {analytics.focus_highlights.top_department_name}
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Row 2: 16-Taluka Geographic Lollipop Infographic + Issue Driver Pills */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 rounded-2xl border border-blue-200 bg-white p-5 space-y-3">
          <div>
            <div className="text-xs font-bold uppercase tracking-wide text-blue-700">
              Geographic Distribution Chart
            </div>
            <h3 className="text-base font-bold text-slate-950 mt-0.5">
              Complaint Concentration by Taluka (Click any region to open queue)
            </h3>
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox="0 0 700 295"
              className="w-full min-w-[540px] h-72"
              role="img"
              aria-label="Taluka complaint lollipop chart"
              onMouseLeave={() => setHoveredTaluka(null)}
            >
              {talukaRows.map((t, idx) => {
                const y = 22 + idx * 27;
                const val =
                  scope === "live"
                    ? t.live_total
                    : scope === "historical"
                      ? t.historical_total
                      : t.combined_queries;
                const barLen = Math.max(12, Math.round((val / maxTalukaVal) * 410));
                const xStart = 128;
                const xEnd = xStart + barLen;
                const isHigh = t.attention_level === "High Focus";
                const isHovered = hoveredTaluka?.taluka === t.taluka;

                return (
                  <g
                    key={t.taluka}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredTaluka(t)}
                    onClick={() => onOpenTaluka(t.taluka)}
                  >
                    <rect
                      x="0"
                      y={y - 13.5}
                      width="700"
                      height="27"
                      rx="6"
                      className={isHovered ? "fill-blue-50" : "fill-transparent"}
                    />
                    <text
                      x="118"
                      y={y + 4}
                      textAnchor="end"
                      className="fill-slate-900 font-semibold pointer-events-none"
                      style={{ fontSize: "12px" }}
                    >
                      {t.taluka}
                    </text>
                    {/* Stem background track */}
                    <line
                      x1={xStart}
                      y1={y}
                      x2={xStart + 410}
                      y2={y}
                      stroke="#E2E8F0"
                      strokeWidth="6"
                      strokeLinecap="round"
                      className="pointer-events-none"
                    />
                    {/* Active lollipop stem */}
                    <line
                      x1={xStart}
                      y1={y}
                      x2={xEnd}
                      y2={y}
                      stroke={isHigh ? "#1D4ED8" : "#38BDF8"}
                      strokeWidth="6"
                      strokeLinecap="round"
                      className="pointer-events-none"
                    />
                    {/* Lollipop head circle */}
                    <circle
                      cx={xEnd}
                      cy={y}
                      r={isHovered ? "8" : "7"}
                      className={`pointer-events-none ${
                        isHigh ? "fill-blue-700 stroke-white" : "fill-sky-500 stroke-white"
                      }`}
                      strokeWidth="2"
                    />
                    <text
                      x={xEnd + 14}
                      y={y + 4}
                      className="fill-slate-900 font-bold pointer-events-none"
                      style={{ fontSize: "11px" }}
                    >
                      {val} ({t.live_total} live)
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="min-h-[40px] p-2.5 rounded-xl bg-blue-50 border border-blue-200 text-xs text-slate-800 flex flex-wrap items-center justify-between gap-2">
            {hoveredTaluka ? (
              <>
                <span className="font-bold text-blue-950">
                  {hoveredTaluka.taluka} Taluka:{" "}
                  <span className="font-normal">Top issue is {hoveredTaluka.top_issue}</span>
                </span>
                <span className="font-semibold text-blue-800">
                  {hoveredTaluka.focus_reason} (Click row to filter cases)
                </span>
              </>
            ) : (
              <>
                <span className="font-medium text-slate-700">
                  Hover or click any taluka row to view local issue drivers and filter Active Cases.
                </span>
                <span className="font-semibold text-blue-800">
                  Highest Load: {analytics.focus_highlights.top_taluka_name} Taluka
                </span>
              </>
            )}
          </div>
        </div>

        {/* Top Recurring Category Drivers Card */}
        <div className="rounded-2xl border border-blue-200 bg-white p-5 space-y-3">
          <div>
            <div className="text-xs font-bold uppercase tracking-wide text-blue-700">
              Top Issue Drivers
            </div>
            <h3 className="text-base font-bold text-slate-950 mt-0.5">
              Most Frequent Civic Categories
            </h3>
          </div>

          <div className="space-y-2.5">
            {topCategories.map((c) => {
              const barPct = Math.min(
                100,
                Math.round((c.combined_queries / Math.max(1, topCategories[0]?.combined_queries || 1)) * 100)
              );
              return (
                <div
                  key={c.category_id}
                  className="p-3 rounded-xl border border-blue-100 bg-blue-50/40 space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold text-xs text-slate-950">{c.subcategory}</span>
                    <span className="text-xs font-bold text-blue-800 shrink-0 tabular-nums">
                      {c.combined_queries} cases
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-blue-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-blue-600"
                      style={{ width: `${barPct}%` }}
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between text-xs text-slate-700">
                    <span>SLA {c.sla_days}d vs Avg {c.avg_resolution_days}d</span>
                    <span className="font-semibold text-blue-900">
                      {Math.round(c.breach_rate * 100)}% late
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
