import { ArrowUpRight, Bot, RotateCcw, Send, Sparkles } from "lucide-react";
import { useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import type { AdminTab } from "../components/Layout";
import { api, type Category, type Department, type Grievance } from "../lib/api";
import { formatStatusBadge, needsOfficerDecision } from "../lib/plainEnglish";

interface CommandAssistantPageProps {
  token: string;
  queue: Grievance[];
  categories: Category[];
  departments: Department[];
  onOpenTicketId: (grievanceId: string) => void;
  onNavigateTab: (tab: AdminTab) => void;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  referencedIds?: string[];
  suggestedTab?: string | null;
}

const STARTER_PROMPTS = [
  "Which tickets were auto-closed by the agent and why?",
  "Which department and taluka need attention right now?",
  "Show cases awaiting my officer decision today",
  "How are sensitive Women Safety cases protected?",
];

const TAB_LABELS: Record<string, string> = {
  overview: "Command Overview",
  assistant: "Command Assistant",
  outreach: "WhatsApp & Calling Agent",
  queue: "Active Cases",
  teams: "Officers & Teams",
  duplicates: "Duplicate Incidents",
  sla: "Delay & SLA Watchdog",
  map: "Nanded Area Map",
  history: "Past Cases & Policies",
  audit: "Decision Action Log",
  guide: "How This Centre Works",
};

type BelowFilter = "all" | "needs_decision" | "auto_closed" | "sensitive";

export function CommandAssistantPage({
  token,
  queue,
  categories,
  departments,
  onOpenTicketId,
  onNavigateTab,
}: CommandAssistantPageProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [belowFilter, setBelowFilter] = useState<BelowFilter>("all");
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const catMap = useMemo(
    () => new Map(categories.map((c) => [c.category_id, c])),
    [categories]
  );
  const deptMap = useMemo(
    () => new Map(departments.map((d) => [d.department_id, d])),
    [departments]
  );

  const visibleCases = useMemo(() => {
    return queue.filter((g) => {
      if (belowFilter === "needs_decision") return needsOfficerDecision(g);
      if (belowFilter === "auto_closed") return g.ai_auto_closed || g.status === "Auto-Resolved";
      if (belowFilter === "sensitive") return g.sensitive || g.identity_hiding;
      return true;
    });
  }, [queue, belowFilter]);

  const sendMessage = async (text: string) => {
    const clean = text.trim();
    if (!clean || busy) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: clean,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setError(null);
    setBusy(true);

    try {
      const res = await api.askAssistant(token, {
        question: clean,
        history: messages.slice(-8).map((m) => ({ role: m.role, content: m.content })),
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: res.answer,
          referencedIds: res.referenced_grievance_ids,
          suggestedTab: res.suggested_tab,
        },
      ]);
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 60);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to reach assistant");
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void sendMessage(input);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Clean Minimal ChatGPT-Style Interface */}
      <section className="bg-white border border-blue-200 rounded-2xl shadow-xs flex flex-col min-h-[460px] max-h-[600px] overflow-hidden">
        {/* Minimal Top Header */}
        <div className="px-5 py-3 border-b border-blue-100 bg-blue-50/40 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0">
              <Bot className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-sm font-bold text-slate-950">Command Assistant</h1>
              <p className="text-xs text-slate-600">
                Nanded District live queue &amp; 800-case archive
              </p>
            </div>
          </div>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setMessages([]);
                setError(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-200 bg-white text-xs font-semibold text-blue-900 hover:bg-blue-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>New Chat</span>
            </button>
          )}
        </div>

        {/* Spacious Chat Thread */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-4">
          {messages.length === 0 ? (
            <div className="max-w-2xl mx-auto pt-4 space-y-5 text-center">
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-800 text-xs font-semibold">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Ask Anything</span>
                </div>
                <h2 className="text-xl font-bold text-slate-950">
                  How can I help operate Nanded District today?
                </h2>
              </div>

              <div className="flex flex-wrap justify-center gap-2">
                {STARTER_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void sendMessage(q)}
                    className="px-3.5 py-2 rounded-full border border-blue-200 bg-blue-50/50 hover:bg-blue-100/70 text-xs font-semibold text-slate-800 transition-colors"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="max-w-3xl mx-auto space-y-3.5">
              {messages.map((m) =>
                m.role === "user" ? (
                  <div key={m.id} className="flex justify-end">
                    <div className="max-w-[78%] px-4 py-2.5 rounded-2xl rounded-br-xs bg-blue-600 text-white text-sm leading-relaxed">
                      {m.content}
                    </div>
                  </div>
                ) : (
                  <div key={m.id} className="flex justify-start">
                    <div className="max-w-[88%] rounded-2xl rounded-bl-xs border border-blue-200 bg-blue-50/40 px-4 py-3 space-y-2.5">
                      <div className="text-sm text-slate-900 whitespace-pre-wrap leading-relaxed">
                        {m.content}
                      </div>

                      {((m.referencedIds && m.referencedIds.length > 0) || m.suggestedTab) && (
                        <div className="pt-2 border-t border-blue-200/80 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {(m.referencedIds || []).map((id) => (
                              <button
                                key={id}
                                type="button"
                                onClick={() => onOpenTicketId(id)}
                                className="px-2.5 py-0.5 rounded-md border border-blue-300 bg-white hover:bg-blue-600 hover:text-white font-mono text-xs font-semibold text-blue-900 transition-colors"
                              >
                                {id}
                              </button>
                            ))}
                          </div>
                          {m.suggestedTab && TAB_LABELS[m.suggestedTab] && (
                            <button
                              type="button"
                              onClick={() => onNavigateTab(m.suggestedTab as AdminTab)}
                              className="inline-flex items-center gap-1 text-xs font-bold text-blue-700 hover:underline"
                            >
                              <span>{TAB_LABELS[m.suggestedTab]}</span>
                              <ArrowUpRight className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )
              )}

              {busy && (
                <div className="flex justify-start">
                  <div className="px-4 py-2.5 rounded-2xl border border-blue-200 bg-blue-50/40 text-xs font-medium text-blue-900">
                    Checking district records...
                  </div>
                </div>
              )}

              {error && (
                <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 text-xs font-medium text-rose-900">
                  {error}
                </div>
              )}
              <div ref={bottomRef} />
            </div>
          )}
        </div>

        {/* Clean Bottom Pill Composer */}
        <form onSubmit={handleSubmit} className="px-5 py-3 border-t border-blue-100 bg-white shrink-0">
          <div className="max-w-3xl mx-auto flex items-center gap-2 border border-blue-300 rounded-full px-4 py-1.5 bg-white focus-within:ring-2 focus-within:ring-blue-600/20 focus-within:border-blue-600">
            <textarea
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Message Command Assistant..."
              className="flex-1 resize-none bg-transparent py-1.5 text-sm text-slate-900 focus:outline-none"
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              className="w-9 h-9 rounded-full bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center disabled:opacity-40 shrink-0"
              aria-label="Send message"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </form>
      </section>

      {/* Active Cases Directly Below Command Interface */}
      <section className="bg-white border border-blue-200 rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-blue-100 pb-3">
          <div>
            <h2 className="text-base font-bold text-slate-950">
              Active Cases ({visibleCases.length})
            </h2>
            <p className="text-xs text-slate-600">
              Review active tickets directly below the assistant or click Ask AI on any row.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5 text-xs">
            {(
              [
                { id: "all", label: `All (${queue.length})` },
                {
                  id: "needs_decision",
                  label: `Needs Decision (${queue.filter(needsOfficerDecision).length})`,
                },
                {
                  id: "auto_closed",
                  label: `Auto-Closed by Agent (${
                    queue.filter((g) => g.ai_auto_closed || g.status === "Auto-Resolved").length
                  })`,
                },
                {
                  id: "sensitive",
                  label: `Sensitive / Protected (${
                    queue.filter((g) => g.sensitive || g.identity_hiding).length
                  })`,
                },
              ] as const
            ).map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setBelowFilter(pill.id)}
                className={`px-3 py-1.5 rounded-full border font-semibold transition-colors ${
                  belowFilter === pill.id
                    ? "bg-blue-600 text-white border-blue-600"
                    : "bg-blue-50/60 text-slate-800 border-blue-200 hover:bg-blue-100"
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>
        </div>

        {visibleCases.length === 0 ? (
          <div className="p-6 text-center text-sm text-slate-600 border border-dashed border-blue-200 rounded-xl">
            No cases match this view right now.
          </div>
        ) : (
          <div className="divide-y divide-blue-100">
            {visibleCases.map((g) => {
              const cat = catMap.get(g.category_id);
              const dept = deptMap.get(g.department_id);
              const badge = formatStatusBadge(g.status);
              return (
                <div
                  key={g.grievance_id}
                  className="py-3.5 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="space-y-1 max-w-2xl">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-blue-900">
                        {g.grievance_id}
                      </span>
                      <span className="text-sm font-bold text-slate-950">
                        {cat?.subcategory || g.category_id}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md border text-xs font-semibold ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed">{g.ai_summary}</p>
                    <div className="text-xs text-slate-600">
                      {g.broad_location_locality}, {g.broad_location_taluka} ·{" "}
                      {dept?.department_name || g.department_id} · Officer: {g.assigned_officer}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        void sendMessage(
                          `Explain ticket ${g.grievance_id} — why is its status ${g.status} and what should I do next?`
                        )
                      }
                      className="px-3 py-1.5 rounded-lg border border-blue-300 bg-blue-50 text-blue-900 text-xs font-semibold hover:bg-blue-100"
                    >
                      Ask AI
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenTicketId(g.grievance_id)}
                      className="px-3.5 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700"
                    >
                      Open Case
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
