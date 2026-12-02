import type { Category, Department, Grievance } from "./api";

const LANG_NAMES: Record<string, string> = {
  mr: "Marathi",
  hi: "Hindi",
  en: "English",
};

export function formatLanguagePlain(code: string | null | undefined): string {
  if (!code) return "English";
  return LANG_NAMES[code.toLowerCase()] || code.toUpperCase();
}

export function formatActorPlain(actor: string | null | undefined): string {
  switch (actor) {
    case "AI_SYSTEM":
      return "Handled automatically by AI Assistant";
    case "HUMAN_OFFICER":
      return "Handled by Duty Officer";
    case "CITIZEN":
      return "Updated by Citizen";
    case "NOT_RESOLVED":
    case "PENDING":
    default:
      return "Awaiting Officer Review";
  }
}

export function formatStatusBadge(status: string): {
  label: string;
  className: string;
} {
  switch (status) {
    case "In Review":
      return {
        label: "Needs Human Review",
        className: "bg-amber-100 text-amber-900 border-amber-300",
      };
    case "In Progress":
      return {
        label: "Officer Working On It",
        className: "bg-sky-100 text-sky-900 border-sky-300",
      };
    case "Auto-Resolved":
      return {
        label: "Auto-Resolved (Routine)",
        className: "bg-emerald-100 text-emerald-900 border-emerald-300",
      };
    case "Resolved":
      return {
        label: "Marked Fixed by Officer",
        className: "bg-emerald-100 text-emerald-900 border-emerald-300",
      };
    case "Closed":
      return {
        label: "Confirmed & Closed",
        className: "bg-slate-200 text-slate-800 border-slate-300",
      };
    case "Disputed":
      return {
        label: "Reopened by Citizen Dispute",
        className: "bg-purple-100 text-purple-900 border-purple-300",
      };
    case "Escalated":
      return {
        label: "Escalated for Urgent Attention",
        className: "bg-rose-100 text-rose-900 border-rose-300",
      };
    default:
      return {
        label: status || "Submitted",
        className: "bg-slate-100 text-slate-800 border-slate-200",
      };
  }
}

export function formatLocationPlain(g: Grievance): {
  headline: string;
  privacyNote: string;
} {
  const area = `${g.broad_location_locality}, ${g.broad_location_taluka} Taluka`;
  if (g.identity_hiding || g.sensitive || g.location_precision === "TALUKA_CENTROID") {
    return {
      headline: area,
      privacyNote: "Identity Protected · Exact street pin hidden (Taluka center only)",
    };
  }
  return {
    headline: area,
    privacyNote: "Verified Civic Street Location",
  };
}

export function formatSlaPlain(g: Grievance): {
  headline: string;
  detail: string;
  toneClass: string;
} {
  const due = new Date(g.due_at);
  const diffHours = Math.round((due.getTime() - Date.now()) / (1000 * 60 * 60));
  const diffDays = Math.ceil(diffHours / 24);
  const dueStr = due.toLocaleDateString(undefined, { month: "short", day: "numeric" });

  let timeText = `Due ${dueStr} (${g.sla_days}-day rule)`;
  if (diffHours < 0) {
    timeText = `Overdue since ${dueStr}`;
  } else if (diffHours <= 24) {
    timeText = `Due within 24 hrs (${dueStr})`;
  } else {
    timeText = `Due in ${diffDays} days (${dueStr})`;
  }

  const riskPct = `${Math.round(g.sla_risk_score * 100)}%`;

  if (g.sla_alert_status === "BREACHED") {
    return {
      headline: "Deadline Missed — Immediate Action",
      detail: `${timeText} · Breach recorded`,
      toneClass: "bg-rose-700 text-white",
    };
  }
  if (g.sla_alert_status === "ESCALATED") {
    return {
      headline: "Urgent Escalation Active",
      detail: `${timeText} · ${riskPct} delay risk based on history`,
      toneClass: "bg-rose-100 text-rose-900 border border-rose-300",
    };
  }
  if (g.sla_alert_status === "AT_RISK") {
    return {
      headline: "Likely to Miss Deadline Soon",
      detail: `${timeText} · ${riskPct} historical delay risk`,
      toneClass: "bg-amber-100 text-amber-900 border border-amber-300",
    };
  }
  return {
    headline: "On Track",
    detail: `${timeText} · Low delay risk (${riskPct})`,
    toneClass: "bg-emerald-50 text-emerald-800 border border-emerald-200",
  };
}

export function explainPolicyInPlainEnglish(g: Grievance, category?: Category): string {
  const reason = g.policy_gate_reason || "";
  const catName = category ? `${category.subcategory} (${category.category})` : g.category_id;

  if (reason.includes("CITIZEN_DISPUTE_REOPEN") || g.status === "Disputed") {
    return (
      `The citizen was not satisfied with the initial resolution and disputed this case ` +
      `(${g.dispute_count} time${g.dispute_count === 1 ? "" : "s"}). Automatic closure is now ` +
      `permanently turned off, and a human officer must inspect and fix the issue.`
    );
  }
  if (reason.includes("MANDATORY_HUMAN_REVIEW") || g.sensitive || g.identity_hiding) {
    return (
      `Because "${catName}" is marked as a sensitive or identity-protected issue in the official policy sheet, ` +
      `AI is strictly prohibited from auto-closing it. Complainant identity is locked behind alias ${
        g.anonymized_alias || "ANON"
      }, GPS is coarsened to taluka level, and a human officer must review it.`
    );
  }
  if (reason.includes("DUPLICATE_CLUSTER_ALERT") || g.duplicate_group_id) {
    return (
      `Multiple similar complaints were detected in ${g.broad_location_taluka} within the 14-day window. ` +
      `We kept every citizen's individual reference number active (no silent merging) and held auto-closure ` +
      `so an officer can coordinate one combined field response.`
    );
  }
  if (reason.includes("LOW_CONFIDENCE_HOLD")) {
    return (
      `Our AI was only ${(g.confidence_score * 100).toFixed(0)}% sure about the category (below the 85% ` +
      `safety bar), so it held this case for a human officer to verify routing.`
    );
  }
  if (reason.includes("AUTO_WORKFLOW_APPROVED") || g.ai_auto_closed) {
    return (
      `This routine civic issue ("${catName}") scored ${(g.confidence_score * 100).toFixed(0)}% confidence ` +
      `with no sensitivity flags or duplicates, so the AI assistant automatically created a department work-order ` +
      `and notified the citizen (who can still dispute if not fixed).`
    );
  }
  return reason || "Routed using the official Category Master policy rules.";
}

export function buildTicketStory(
  g: Grievance,
  category?: Category,
  department?: Department
): string {
  const lang = formatLanguagePlain(g.original_language);
  const sub = category?.subcategory || g.category_id;
  const deptName = department?.department_name || g.department_id;
  const loc = `${g.broad_location_locality}, ${g.broad_location_taluka}`;
  const conf = `${(g.confidence_score * 100).toFixed(0)}%`;
  const ragCount = Array.isArray(g.retrieved_case_ids) ? g.retrieved_case_ids.length : 0;
  const ragText = ragCount > 0 ? ` and consulted ${ragCount} similar past case${ragCount === 1 ? "" : "s"}` : "";

  const who = g.identity_hiding
    ? `An identity-protected citizen (${g.anonymized_alias || "Anonymous"})`
    : `A citizen (${g.anonymized_alias || "Verified"})`;

  let outcome = `It was assigned to ${g.assigned_officer} (${deptName}).`;
  if (g.status === "Disputed") {
    outcome =
      `Although initially closed, the citizen disputed the resolution` +
      `${g.dispute_reason ? ` ("${g.dispute_reason}")` : ""}, so it automatically reopened for ${deptName} review.`;
  } else if (g.sensitive || g.identity_hiding) {
    outcome =
      `Safety rules masked exact street location, locked personal info, blocked AI auto-close, ` +
      `and escalated it exclusively to ${deptName} for human action.`;
  } else if (g.duplicate_group_id) {
    outcome =
      `It matched another nearby complaint and was linked into an incident cluster without dropping ` +
      `any ticket ID, awaiting ${deptName} field action.`;
  } else if (g.status === "Auto-Resolved") {
    outcome =
      `A work-order was sent to ${deptName} automatically and the citizen was notified with a confirm/dispute option.`;
  }

  return (
    `${who} submitted a ${lang}-language complaint about ${sub} in ${loc}. ` +
    `Nivaran understood it with ${conf} confidence${ragText}. ${outcome}`
  );
}

export interface TeamMemberDirectoryEntry {
  department: Department;
  primaryOfficer: string;
  suggestedOfficers: string[];
  handledCategories: Category[];
  openTickets: Grievance[];
  urgentCount: number;
}

export function buildTeamDirectory(
  departments: Department[],
  categories: Category[],
  queue: Grievance[]
): TeamMemberDirectoryEntry[] {
  const CLOSED = new Set(["Closed", "Resolved", "Auto-Resolved"]);
  return departments.map((dept) => {
    const handled = categories.filter((c) => c.responsible_department_id === dept.department_id);
    const assignees = Array.from(new Set(handled.map((c) => c.default_assignee).filter(Boolean)));
    const primary = assignees[0] || `${dept.department_name} - Duty Officer`;
    const shortDept = dept.department_name.replace(" Department", "");
    const extraRoles = [
      primary,
      `${shortDept} — Field Inspector`,
      `${shortDept} — Nodal Officer`,
      `${shortDept} — Escalation Lead`,
    ];
    const suggestedOfficers = Array.from(new Set([...assignees, ...extraRoles]));
    const openTickets = queue.filter(
      (g) => g.department_id === dept.department_id && !CLOSED.has(g.status)
    );
    const urgentCount = openTickets.filter(
      (g) =>
        g.priority === "CRITICAL" ||
        g.priority === "HIGH" ||
        g.sla_alert_status === "AT_RISK" ||
        g.sla_alert_status === "ESCALATED" ||
        g.status === "Disputed"
    ).length;

    return {
      department: dept,
      primaryOfficer: primary,
      suggestedOfficers,
      handledCategories: handled,
      openTickets,
      urgentCount,
    };
  });
}

export function needsOfficerDecision(g: Grievance): boolean {
  return (
    g.status === "In Review" ||
    g.status === "Disputed" ||
    g.status === "Escalated" ||
    g.status === "Submitted" ||
    g.sla_alert_status === "AT_RISK" ||
    g.sla_alert_status === "ESCALATED" ||
    g.sla_alert_status === "BREACHED"
  );
}

export function exportQueueBriefCsv(
  queue: Grievance[],
  catMap: Map<string, Category>,
  deptMap: Map<string, Department>
): void {
  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const headers = [
    "Ticket ID",
    "Reporter Alias",
    "Category ID",
    "Issue Type",
    "Department",
    "Assigned Officer",
    "Taluka",
    "Locality",
    "Status",
    "Priority",
    "Sensitive",
    "SLA Status",
    "Due Date",
    "What Happened",
  ];
  const rows = queue.map((g) => {
    const c = catMap.get(g.category_id);
    const d = deptMap.get(g.department_id);
    return [
      g.grievance_id,
      g.anonymized_alias || "ANON",
      g.category_id,
      c?.subcategory || g.category_id,
      d?.department_name || g.department_id,
      g.assigned_officer,
      g.broad_location_taluka,
      g.broad_location_locality,
      g.status,
      g.priority,
      g.sensitive ? "Yes" : "No",
      g.sla_alert_status,
      g.due_at,
      buildTicketStory(g, c, d),
    ]
      .map(esc)
      .join(",");
  });
  const csv = [headers.join(","), ...rows].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `nivaran-command-brief-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
