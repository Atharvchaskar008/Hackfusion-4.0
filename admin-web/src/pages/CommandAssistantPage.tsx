import { ArrowUpRight, Bot, RotateCcw, Send, Sparkles } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import type { AdminTab } from "../components/Layout";
import { api, type Grievance } from "../lib/api";

interface CommandAssistantPageProps {
  token: string;
  queue: Grievance[];
  onOpenTicketId: (grievanceId: string) => void;
  onNavigateTab: (tab: AdminTab) => void;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  referencedIds?: string[];
  suggestedTab?: string | null;
  mode?: "gemini" | "deterministic";
}

const STARTER_CARDS = [
  {
    title: "District Focus & Backlogs",
    prompt: "Which department and taluka need the most attention right now?",
  },
  {
    title: "Priority Action Queue",
    prompt: "Which open complaints are awaiting my supervisor decision today?",
  },
  {
    title: "Deadline Delay Patterns",
    prompt: "Which complaint categories miss SLA deadlines most often across the 800 past cases?",
  },
  {
    title: "Department Workload",
    prompt: "Compare open tasks and overdue risks across all active departments.",
  },
  {
    title: "Privacy & Sensitive Lock",
    prompt: "How are sensitive and identity-protected cases handled in this Command Centre?",
  },
  {
    title: "Duplicate Clusters",
    prompt: "Are there grouped duplicate incidents right now and how are ticket IDs preserved?",
  },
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

export function CommandAssistantPage({
  token,
  queue,
  onOpenTicketId,
  onNavigateTab,
}: CommandAssistantPageProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [focusedTicketId, setFocusedTicketId] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, busy]);

  const sendMessage = async (text: string) => {
    const clean = text.trim();
    if (!clean || busy) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: clean,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput("");
    setError(null);
    setBusy(true);

    try {
      const res = await api.askAssistant(token, {
        question: clean,
        active_grievance_id: focusedTicketId || null,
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
          mode: res.mode,
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to reach Command Assistant");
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
    <div className="max-w-5xl mx-auto flex flex-col h-[calc(100vh-7.5rem)] bg-white border border-slate-300 rounded-2xl shadow-sm overflow-hidden">
      {/* Assistant Header */}
      <div className="px-5 py-3.5 border-b border-slate-300 bg-slate-50 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-slate-900 text-emerald-400 flex items-center justify-center shrink-0">
            <Bot className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-bold text-slate-950">Nivaran Command Assistant</h1>
            <p className="text-xs text-slate-600">
              Ask in plain language across active tickets, teams, 30 rules, and 800 past Nanded cases
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Focus conversation on ticket"
            value={focusedTicketId}
            onChange={(e) => setFocusedTicketId(e.target.value)}
            className="text-xs font-medium text-slate-900 bg-white border border-slate-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-700"
          >
            <option value="">Context: Whole Nanded District ({queue.length} active)</option>
            {queue.map((g) => (
              <option key={g.grievance_id} value={g.grievance_id}>
                Focus: {g.grievance_id} — {g.ai_summary.slice(0, 42)}
              </option>
            ))}
          </select>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setMessages([]);
                setError(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-100"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>New Chat</span>
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Chat Thread */}
      <div className="flex-1 overflow-y-auto px-5 py-6 space-y-5 bg-white">
        {messages.length === 0 ? (
          <div className="max-w-3xl mx-auto pt-4 space-y-6">
            <div className="text-center space-y-2">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-semibold">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Live District Intelligence</span>
              </div>
              <h2 className="text-2xl font-bold text-slate-950">
                What would you like to check across Nanded District?
              </h2>
              <p className="text-sm text-slate-600 max-w-xl mx-auto">
                Query workload bottlenecks, ask why a ticket was held for review, look up historical
                resolution outcomes, or jump straight to any case file.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {STARTER_CARDS.map((card) => (
                <button
                  key={card.title}
                  type="button"
                  onClick={() => void sendMessage(card.prompt)}
                  className="text-left p-4 rounded-xl border border-slate-300 bg-slate-50/70 hover:bg-emerald-50/50 hover:border-emerald-600 transition-colors space-y-1"
                >
                  <div className="text-sm font-bold text-slate-900">{card.title}</div>
                  <div className="text-xs text-slate-700 leading-relaxed">{card.prompt}</div>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="max-w-3xl mx-auto space-y-4">
            {messages.map((m) =>
              m.role === "user" ? (
                <div key={m.id} className="flex justify-end">
                  <div className="max-w-[80%] px-4 py-3 rounded-2xl rounded-br-sm bg-slate-900 text-white text-sm leading-relaxed shadow-xs">
                    {m.content}
                  </div>
                </div>
              ) : (
                <div key={m.id} className="flex justify-start">
                  <div className="max-w-[90%] w-full rounded-2xl rounded-bl-sm border border-slate-300 bg-slate-50 p-4 space-y-3 shadow-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                        <Bot className="w-4 h-4" />
                        <span>Command Assistant</span>
                      </span>
                      {m.mode && (
                        <span className="text-xs text-slate-600 font-medium">
                          {m.mode === "gemini" ? "Live AI + Dataset" : "District Rule Engine"}
                        </span>
                      )}
                    </div>

                    <div className="text-sm text-slate-900 whitespace-pre-wrap leading-relaxed">
                      {m.content}
                    </div>

                    {((m.referencedIds && m.referencedIds.length > 0) || m.suggestedTab) && (
                      <div className="pt-2.5 border-t border-slate-300/80 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {m.referencedIds && m.referencedIds.length > 0 && (
                            <span className="text-xs font-semibold text-slate-700 mr-1">
                              Cases:
                            </span>
                          )}
                          {(m.referencedIds || []).map((id) => (
                            <button
                              key={id}
                              type="button"
                              onClick={() => onOpenTicketId(id)}
                              className="px-2.5 py-1 rounded-md border border-slate-300 bg-white hover:bg-slate-900 hover:text-white hover:border-slate-900 font-mono text-xs font-semibold text-slate-900 transition-colors"
                            >
                              {id}
                            </button>
                          ))}
                        </div>

                        {m.suggestedTab && TAB_LABELS[m.suggestedTab] && (
                          <button
                            type="button"
                            onClick={() => onNavigateTab(m.suggestedTab as AdminTab)}
                            className="inline-flex items-center gap-1 text-xs font-bold text-emerald-800 hover:underline"
                          >
                            <span>Open {TAB_LABELS[m.suggestedTab]}</span>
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
                <div className="px-4 py-3 rounded-2xl border border-slate-300 bg-slate-50 text-xs font-medium text-slate-700">
                  Reviewing active tickets, department teams &amp; 800 historical records...
                </div>
              </div>
            )}

            {error && (
              <div className="p-3 rounded-xl border border-rose-300 bg-rose-50 text-xs font-medium text-rose-900">
                {error}
              </div>
            )}
            <div ref={endRef} />
          </div>
        )}
      </div>

      {/* Pinned Composer */}
      <form
        onSubmit={handleSubmit}
        className="px-5 py-3.5 border-t border-slate-300 bg-slate-50 shrink-0"
      >
        <div className="max-w-3xl mx-auto flex items-end gap-2.5">
          <textarea
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask a follow-up question (Enter to send, Shift+Enter for new line)..."
            className="flex-1 resize-none rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-700"
          />
          <button
            type="submit"
            disabled={busy || !input.trim()}
            className="px-4 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-45 shrink-0"
          >
            <Send className="w-4 h-4" />
            <span>{busy ? "Sending..." : "Send"}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
