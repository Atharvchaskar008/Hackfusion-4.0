import { Mail, Search, Send, UserCheck, Users } from "lucide-react";
import { useMemo, useState } from "react";
import { api, type Category, type Department, type Grievance } from "../lib/api";
import { buildTeamDirectory, formatStatusBadge } from "../lib/plainEnglish";

interface OfficersTeamsPageProps {
  token: string;
  queue: Grievance[];
  categories: Category[];
  departments: Department[];
  onSelectTicket: (ticket: Grievance) => void;
  onTicketUpdated: (updated: Grievance) => void;
}

export function OfficersTeamsPage({
  token,
  queue,
  categories,
  departments,
  onSelectTicket,
  onTicketUpdated,
}: OfficersTeamsPageProps) {
  const [search, setSearch] = useState("");
  const [allocatingDeptId, setAllocatingDeptId] = useState<string | null>(null);
  const [selectedTicketId, setSelectedTicketId] = useState<string>("");
  const [selectedOfficerName, setSelectedOfficerName] = useState<string>("");
  const [customOfficerName, setCustomOfficerName] = useState<string>("");
  const [reason, setReason] = useState<string>("Allocated by Command Centre Supervisor");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const directory = useMemo(
    () => buildTeamDirectory(departments, categories, queue),
    [departments, categories, queue]
  );

  const activeAssignableTickets = useMemo(
    () => queue.filter((g) => g.status !== "Closed"),
    [queue]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return directory;
    return directory.filter(
      (entry) =>
        entry.department.department_name.toLowerCase().includes(q) ||
        entry.department.service_scope.toLowerCase().includes(q) ||
        entry.primaryOfficer.toLowerCase().includes(q) ||
        entry.handledCategories.some((c) => c.subcategory.toLowerCase().includes(q))
    );
  }, [directory, search]);

  const openAllocationForm = (deptId: string, suggested: string[]) => {
    const matchingTicket =
      activeAssignableTickets.find((g) => g.department_id === deptId) ||
      activeAssignableTickets[0];
    setAllocatingDeptId(deptId);
    setSelectedTicketId(matchingTicket?.grievance_id || "");
    setSelectedOfficerName(suggested[0] || "");
    setCustomOfficerName("");
    setReason("Task allocated from Command Centre Officers & Teams desk");
    setFeedback(null);
  };

  const submitAllocation = async (deptId: string) => {
    const targetOfficer = (customOfficerName.trim() || selectedOfficerName).trim();
    if (!selectedTicketId || !targetOfficer) {
      setFeedback("Pick a ticket and officer role before allocating.");
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const updated = await api.assignGrievance(token, selectedTicketId, {
        department_id: deptId,
        assigned_officer: targetOfficer,
        reason: reason.trim() || "Allocated by Command Centre Supervisor",
      });
      onTicketUpdated(updated);
      setFeedback(`Assigned ${selectedTicketId} to ${targetOfficer} (logged in Audit Trail).`);
      setAllocatingDeptId(null);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Failed to allocate task");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Users className="w-4 h-4 text-emerald-700" />
            <span>Department Personnel &amp; Task Allocation Directory ({departments.length} Teams)</span>
          </h1>
          <p className="text-slate-600 mt-0.5">
            Every official department (`department_directory.csv`) and designated duty officer role
            (`grievance_category_master.csv`) across all 16 Nanded talukas. Allocate or transfer any case
            directly to a team below.
          </p>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search department, officer, or issue..."
            className="border border-slate-300 rounded pl-8 pr-3 py-1.5 w-72 bg-white"
          />
        </div>
      </div>

      {feedback && (
        <div className="p-3 rounded border border-emerald-200 bg-emerald-50 text-emerald-900 font-medium">
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((entry) => {
          const { department: d, primaryOfficer, suggestedOfficers, handledCategories, openTickets, urgentCount } =
            entry;
          const isAllocating = allocatingDeptId === d.department_id;

          return (
            <div
              key={d.department_id}
              className="bg-white border border-slate-200 rounded-lg p-4 space-y-3 flex flex-col justify-between"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm text-slate-900">{d.department_name}</div>
                    <div className="text-[11px] text-slate-500">
                      Dataset Ref: <span className="font-mono">{d.department_id}</span> ·{" "}
                      {d.jurisdiction_type} (16 Nanded Talukas)
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span
                      className={`inline-block px-2 py-0.5 rounded font-semibold ${
                        openTickets.length > 0
                          ? "bg-amber-100 text-amber-900"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {openTickets.length} Open Case{openTickets.length === 1 ? "" : "s"}
                    </span>
                    {urgentCount > 0 && (
                      <div className="text-[10px] font-bold text-rose-700 mt-0.5">
                        {urgentCount} urgent
                      </div>
                    )}
                  </div>
                </div>

                <p className="text-slate-700 leading-relaxed">{d.service_scope}</p>

                <div className="p-2.5 rounded bg-slate-50 border border-slate-200 space-y-1">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                    <UserCheck className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Primary Duty Desk: {primaryOfficer}</span>
                  </div>
                  <div className="text-[11px] text-slate-600 flex flex-wrap items-center gap-3">
                    <span className="inline-flex items-center gap-1">
                      <Mail className="w-3 h-3" />
                      {d.contact_email_demo}
                    </span>
                    <span>Channel: {d.mock_webhook_id}</span>
                  </div>
                </div>

                {handledCategories.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {handledCategories.map((c) => (
                      <span
                        key={c.category_id}
                        className={`px-2 py-0.5 rounded text-[10px] border ${
                          c.sensitive
                            ? "bg-rose-50 text-rose-800 border-rose-200"
                            : "bg-slate-50 text-slate-700 border-slate-200"
                        }`}
                      >
                        {c.subcategory} ({c.sla_days}d SLA)
                      </span>
                    ))}
                  </div>
                )}

                {openTickets.length > 0 && (
                  <div className="border-t border-slate-100 pt-2 space-y-1">
                    <div className="text-[10px] font-semibold uppercase text-slate-500">
                      Currently Assigned Open Cases
                    </div>
                    {openTickets.slice(0, 3).map((t) => (
                      <button
                        key={t.grievance_id}
                        type="button"
                        onClick={() => onSelectTicket(t)}
                        className="w-full text-left px-2 py-1.5 rounded bg-slate-50 hover:bg-slate-100 flex items-center justify-between gap-2"
                      >
                        <span className="truncate text-slate-800">
                          <span className="font-mono font-semibold">{t.grievance_id}</span> —{" "}
                          {t.ai_summary}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded border text-[10px] shrink-0 ${
                            formatStatusBadge(t.status).className
                          }`}
                        >
                          {t.status}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Quick Allocate Action */}
              <div className="pt-2 border-t border-slate-100">
                {!isAllocating ? (
                  <button
                    type="button"
                    disabled={activeAssignableTickets.length === 0}
                    onClick={() => openAllocationForm(d.department_id, suggestedOfficers)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-slate-900 text-white font-medium hover:bg-slate-800 disabled:opacity-40"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>
                      {activeAssignableTickets.length === 0
                        ? "No Active Cases to Allocate"
                        : "Allocate a Case to This Team"}
                    </span>
                  </button>
                ) : (
                  <div className="p-3 rounded bg-emerald-50/70 border border-emerald-200 space-y-2">
                    <div className="font-semibold text-slate-900">
                      Assign Case to {d.department_name}
                    </div>
                    <select
                      value={selectedTicketId}
                      onChange={(e) => setSelectedTicketId(e.target.value)}
                      className="w-full border border-slate-300 rounded px-2 py-1.5 bg-white"
                    >
                      {activeAssignableTickets.map((t) => (
                        <option key={t.grievance_id} value={t.grievance_id}>
                          {t.grievance_id} · {t.broad_location_taluka} — {t.ai_summary.slice(0, 55)}
                        </option>
                      ))}
                    </select>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <select
                        value={selectedOfficerName}
                        onChange={(e) => setSelectedOfficerName(e.target.value)}
                        className="border border-slate-300 rounded px-2 py-1.5 bg-white"
                      >
                        {suggestedOfficers.map((roleName) => (
                          <option key={roleName} value={roleName}>
                            {roleName}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={customOfficerName}
                        onChange={(e) => setCustomOfficerName(e.target.value)}
                        placeholder="Or type specific officer name..."
                        className="border border-slate-300 rounded px-2 py-1.5 bg-white"
                      />
                    </div>

                    <input
                      type="text"
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="Instruction or reason for officer..."
                      className="w-full border border-slate-300 rounded px-2 py-1.5 bg-white"
                    />

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void submitAllocation(d.department_id)}
                        className="px-3 py-1.5 rounded bg-emerald-600 text-white font-semibold hover:bg-emerald-500 disabled:opacity-50"
                      >
                        {busy ? "Allocating..." : "Confirm & Log Assignment"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setAllocatingDeptId(null)}
                        className="px-3 py-1.5 rounded border border-slate-300 bg-white text-slate-700"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
