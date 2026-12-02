import {
  CheckCircle2,
  Lock,
  Mail,
  MessageSquare,
  PhoneCall,
  Search,
  Send,
  ShieldCheck,
  Volume2,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  api,
  type Category,
  type Department,
  type Grievance,
  type OutreachStatusResponse,
  type VoicePreviewResponse,
} from "../lib/api";
import { formatStatusBadge } from "../lib/plainEnglish";

interface OutreachHubPageProps {
  token: string;
  queue: Grievance[];
  categories: Category[];
  departments: Department[];
  onOpenTicketId: (grievanceId: string) => void;
}

type Channel = "voice_call" | "whatsapp" | "sms" | "email";
type QueueFilter = "all" | "resolved" | "at_risk" | "sensitive";

export function OutreachHubPage({
  token,
  queue,
  categories,
  departments,
  onOpenTicketId,
}: OutreachHubPageProps) {
  const [statusData, setStatusData] = useState<OutreachStatusResponse | null>(null);
  const [filter, setFilter] = useState<QueueFilter>("all");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string>("");
  const [voicePreview, setVoicePreview] = useState<VoicePreviewResponse | null>(null);
  const [customNote, setCustomNote] = useState("");
  const [channels, setChannels] = useState<Channel[]>(["voice_call", "whatsapp"]);
  const [language, setLanguage] = useState<"en" | "hi" | "mr">("en");
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioBusy, setAudioBusy] = useState(false);
  const [dispatchBusy, setDispatchBusy] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  const catMap = useMemo(
    () => new Map(categories.map((c) => [c.category_id, c])),
    [categories]
  );
  const deptMap = useMemo(
    () => new Map(departments.map((d) => [d.department_id, d])),
    [departments]
  );

  const loadOutreachStatus = useCallback(async () => {
    try {
      setStatusData(await api.getOutreachStatus(token));
    } catch {
      // Ignore transient status fetch failure
    }
  }, [token]);

  useEffect(() => {
    void loadOutreachStatus();
  }, [loadOutreachStatus]);

  const filteredQueue = useMemo(() => {
    const q = search.trim().toLowerCase();
    return queue.filter((g) => {
      if (filter === "resolved" && !["Resolved", "Auto-Resolved"].includes(g.status)) return false;
      if (filter === "at_risk" && g.sla_alert_status === "NONE") return false;
      if (filter === "sensitive" && !g.sensitive && !g.identity_hiding) return false;
      if (!q) return true;
      return (
        g.grievance_id.toLowerCase().includes(q) ||
        g.ai_summary.toLowerCase().includes(q) ||
        g.broad_location_taluka.toLowerCase().includes(q)
      );
    });
  }, [queue, filter, search]);

  useEffect(() => {
    if (!selectedId && filteredQueue.length > 0) {
      setSelectedId(filteredQueue[0].grievance_id);
    }
  }, [filteredQueue, selectedId]);

  useEffect(() => {
    let active = true;
    const loadPreview = async () => {
      if (!selectedId) {
        setVoicePreview(null);
        return;
      }
      try {
        const res = await api.getVoicePreview(token, selectedId, customNote);
        if (active) setVoicePreview(res);
      } catch {
        if (active) setVoicePreview(null);
      }
    };
    void loadPreview();
    return () => {
      active = false;
    };
  }, [token, selectedId, customNote]);

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  const toggleChannel = (ch: Channel) => {
    setChannels((prev) =>
      prev.includes(ch) ? prev.filter((item) => item !== ch) : [...prev, ch]
    );
  };

  const handlePlayVoiceAgent = async () => {
    if (!voicePreview) return;
    setAudioBusy(true);
    setBanner(null);
    try {
      const blob = await api.synthesizeVoiceAudio(token, {
        text: voicePreview.call_script,
        language,
      });
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      setAudioUrl(URL.createObjectURL(blob));
    } catch (err) {
      setBanner(err instanceof Error ? err.message : "Could not generate audio preview");
    } finally {
      setAudioBusy(false);
    }
  };

  const handleDispatchSelected = async () => {
    if (!selectedId || channels.length === 0) return;
    setDispatchBusy(true);
    setBanner(null);
    try {
      const res = await api.sendCitizenOutreach(token, selectedId, {
        channels,
        custom_message: customNote.trim() || undefined,
      });
      const summary = res.dispatched.map((d) => `${d.channel}: ${d.status}`).join(" · ");
      setBanner(`Outreach processed for ${selectedId} (${summary}).`);
      await loadOutreachStatus();
    } catch (err) {
      setBanner(err instanceof Error ? err.message : "Outreach failed");
    } finally {
      setDispatchBusy(false);
    }
  };

  const handleBulkOverdueReminder = async () => {
    const targets = queue
      .filter(
        (g) =>
          g.sla_alert_status !== "NONE" &&
          g.status !== "Closed" &&
          !g.sensitive &&
          !g.identity_hiding
      )
      .slice(0, 8);
    if (targets.length === 0) {
      setBanner("No non-sensitive overdue open cases need external reminders right now.");
      return;
    }
    setBulkBusy(true);
    setBanner(null);
    try {
      let sent = 0;
      for (const t of targets) {
        await api.sendCitizenOutreach(token, t.grievance_id, {
          channels: ["whatsapp", "sms"],
        });
        sent += 1;
      }
      setBanner(
        `Dispatched WhatsApp & Twilio SMS updates to ${sent} routine SLA-risk cases (sensitive/Women Safety cases skipped safely).`
      );
      await loadOutreachStatus();
    } catch (err) {
      setBanner(err instanceof Error ? err.message : "Bulk reminder encountered an error");
    } finally {
      setBulkBusy(false);
    }
  };

  const selectedTicket = queue.find((g) => g.grievance_id === selectedId) || null;
  const isProtected = Boolean(voicePreview?.protected_mode);

  return (
    <div className="space-y-5 text-sm text-slate-900">
      {/* Header & Channel Readiness Strip */}
      <section className="bg-white border border-blue-200 rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1 max-w-3xl">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-blue-700">
              <PhoneCall className="w-4 h-4" />
              <span>Citizen Outreach &amp; Autonomous Calling Desk</span>
            </div>
            <h1 className="text-2xl font-bold text-slate-950">
              WhatsApp, Twilio SMS &amp; Interactive Calling Agent
            </h1>
            <p className="text-sm text-slate-700 leading-relaxed">
              Automatically call citizens with spoken ticket updates and keypad confirmation (Press 1
              to confirm, Press 2 to reopen), or send WhatsApp/SMS notices.{" "}
              <span className="font-semibold text-blue-950">
                Women Safety &amp; identity-protected cases block external phone calls and WhatsApp
                automatically to prevent shared-phone exposure.
              </span>
            </p>
          </div>

          <button
            type="button"
            disabled={bulkBusy}
            onClick={() => void handleBulkOverdueReminder()}
            className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-50 shrink-0"
          >
            {bulkBusy ? "Sending Reminders..." : "Remind Routine Overdue Cases"}
          </button>
        </div>

        {/* Live Readiness Pills */}
        {statusData && (
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold ${
                statusData.whatsapp_configured
                  ? "bg-blue-50 border-blue-300 text-blue-950"
                  : "bg-slate-50 border-slate-300 text-slate-800"
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5 text-blue-700" />
              WhatsApp Cloud API:{" "}
              {statusData.whatsapp_configured ? "Live Keys Connected" : "Outbox Simulation Mode"}
            </span>

            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold ${
                statusData.twilio_configured
                  ? "bg-blue-50 border-blue-300 text-blue-950"
                  : "bg-slate-50 border-slate-300 text-slate-800"
              }`}
            >
              <PhoneCall className="w-3.5 h-3.5 text-blue-700" />
              Twilio Voice &amp; SMS:{" "}
              {statusData.twilio_configured ? "Live Keys Connected" : "Outbox Simulation Mode"}
            </span>

            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold ${
                statusData.elevenlabs_configured
                  ? "bg-blue-50 border-blue-300 text-blue-950"
                  : "bg-slate-50 border-slate-300 text-slate-800"
              }`}
            >
              <Volume2 className="w-3.5 h-3.5 text-blue-700" />
              Voice Audio Synthesis:{" "}
              {statusData.elevenlabs_configured ? "ElevenLabs Active" : "Local Spoken Fallback"}
            </span>
          </div>
        )}

        {banner && (
          <div className="p-3.5 rounded-xl border border-blue-300 bg-blue-50 text-sm font-medium text-blue-950 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-blue-700 shrink-0" />
            <span>{banner}</span>
          </div>
        )}
      </section>

      {/* Main Split: Select Case + Calling Agent Studio */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Left: Case Selector List */}
        <section className="bg-white border border-blue-200 rounded-2xl p-4 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-950">Select Case ({filteredQueue.length})</h2>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-600 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ticket ID, summary, taluka..."
              className="w-full rounded-lg border border-blue-200 bg-white pl-9 pr-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: "all", label: "All" },
                { id: "resolved", label: "Confirm Fix" },
                { id: "at_risk", label: "Delay Risk" },
                { id: "sensitive", label: "Protected" },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`px-2.5 py-1 rounded-md border text-xs font-semibold ${
                  filter === f.id
                    ? "bg-blue-600 text-white border-blue-600"
                    : "bg-blue-50/60 text-slate-800 border-blue-200 hover:bg-blue-100"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="space-y-2 max-h-[500px] overflow-y-auto pr-1">
            {filteredQueue.length === 0 ? (
              <div className="p-4 text-xs text-slate-700 border border-dashed border-blue-200 rounded-xl text-center">
                No tickets match this filter.
              </div>
            ) : (
              filteredQueue.map((g) => {
                const active = g.grievance_id === selectedId;
                const cat = catMap.get(g.category_id);
                const badge = formatStatusBadge(g.status);
                return (
                  <button
                    key={g.grievance_id}
                    type="button"
                    onClick={() => {
                      setSelectedId(g.grievance_id);
                      setAudioUrl(null);
                    }}
                    className={`w-full text-left p-3 rounded-xl border transition-colors space-y-1.5 ${
                      active
                        ? "border-blue-600 bg-blue-50 ring-1 ring-blue-600"
                        : "border-blue-200 bg-white hover:bg-blue-50/40"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-blue-950">
                        {g.grievance_id}
                      </span>
                      <span className={`px-2 py-0.5 rounded border text-xs font-semibold ${badge.className}`}>
                        {g.status}
                      </span>
                    </div>
                    <div className="text-xs font-semibold text-slate-950 truncate">
                      {cat?.subcategory || g.category_id}
                    </div>
                    <div className="text-xs text-slate-700 truncate">
                      {g.broad_location_taluka} · {g.ai_summary}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* Right: Autonomous Calling Agent & Dispatch Controls */}
        <section className="lg:col-span-2 bg-white border border-blue-200 rounded-2xl p-5 shadow-xs space-y-5">
          {!selectedTicket || !voicePreview ? (
            <div className="p-8 text-center text-sm text-slate-700">
              Select a complaint on the left to preview its spoken calling script and safety rules.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-blue-100 pb-3.5">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-bold text-slate-950">
                      {catMap.get(selectedTicket.category_id)?.subcategory || selectedTicket.category_id}
                    </h2>
                    <span className="font-mono text-xs font-semibold text-blue-900 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded">
                      {selectedTicket.grievance_id}
                    </span>
                  </div>
                  <div className="text-xs text-slate-700 mt-1">
                    Department:{" "}
                    {deptMap.get(selectedTicket.department_id)?.department_name ||
                      selectedTicket.department_id}{" "}
                    · Contact:{" "}
                    <span className="font-semibold text-slate-950">
                      {isProtected
                        ? "Protected (In-App Only)"
                        : `${voicePreview.masked_phone || "No phone"} · ${
                            voicePreview.masked_email || "No email"
                          }`}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenTicketId(selectedTicket.grievance_id)}
                  className="px-3 py-1.5 rounded-lg border border-blue-300 bg-blue-50 text-xs font-semibold text-blue-900 hover:bg-blue-100"
                >
                  Open Full Case File →
                </button>
              </div>

              {isProtected ? (
                <div className="p-4 rounded-xl bg-rose-50 border border-rose-300 text-xs text-rose-950 space-y-2">
                  <div className="font-bold text-sm flex items-center gap-2">
                    <Lock className="w-4 h-4 text-rose-700 shrink-0" />
                    <span>External Calls &amp; WhatsApp Disabled for Survivor Privacy</span>
                  </div>
                  <p className="leading-relaxed">
                    Because Women Safety / Child Safety / Identity-Protected complainants often share
                    household phones or lock screens, automated outbound calls, WhatsApp alerts, and SMS
                    are strictly withheld here. Status updates remain visible privately inside the
                    PIN/alias-protected Citizen App only.
                  </p>
                </div>
              ) : (
                <>
                  {/* Spoken Script Box + Play Audio */}
                  <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-bold uppercase tracking-wide text-blue-900">
                        Exact Autonomous Voice Call Script
                      </div>
                      <div className="flex items-center gap-2">
                        <select
                          aria-label="Voice preview language"
                          value={language}
                          onChange={(e) => setLanguage(e.target.value as "en" | "hi" | "mr")}
                          className="rounded-lg border border-blue-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900"
                        >
                          <option value="en">English (en-IN)</option>
                          <option value="hi">Hindi Voice</option>
                          <option value="mr">Marathi Voice</option>
                        </select>
                        <button
                          type="button"
                          disabled={audioBusy}
                          onClick={() => void handlePlayVoiceAgent()}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-50"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>{audioBusy ? "Synthesizing..." : "Listen to Calling Agent"}</span>
                        </button>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-lg bg-white border border-blue-200 text-sm text-slate-900 leading-relaxed">
                      &ldquo;{voicePreview.call_script}&rdquo;
                    </div>

                    {audioUrl && (
                      <div className="pt-1">
                        <audio controls autoPlay src={audioUrl} className="w-full h-10" />
                      </div>
                    )}

                    <div className="flex items-center gap-2 text-xs text-slate-700">
                      <ShieldCheck className="w-4 h-4 text-blue-700 shrink-0" />
                      <span>
                        Interactive Twilio Webhook: Pressing <strong>1</strong> confirms closure;
                        pressing <strong>2</strong> reopens the ticket as Disputed automatically.
                      </span>
                    </div>
                  </div>

                  {/* Channel Picker + Custom Note + Send */}
                  <div className="space-y-3">
                    <div className="text-xs font-bold uppercase tracking-wide text-blue-800">
                      Choose Outreach Channels
                    </div>
                    <div className="flex flex-wrap gap-2.5">
                      {(
                        [
                          { id: "voice_call", label: "Autonomous Voice Call", icon: PhoneCall },
                          { id: "whatsapp", label: "WhatsApp Message", icon: MessageSquare },
                          { id: "sms", label: "Twilio SMS", icon: Send },
                          { id: "email", label: "Email Update", icon: Mail },
                        ] as const
                      ).map(({ id, label, icon: Icon }) => {
                        const active = channels.includes(id);
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => toggleChannel(id)}
                            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                              active
                                ? "bg-blue-600 text-white border-blue-600"
                                : "bg-white text-slate-800 border-blue-200 hover:bg-blue-50"
                            }`}
                          >
                            <Icon className="w-4 h-4" />
                            <span>{label}</span>
                          </button>
                        );
                      })}
                    </div>

                    <input
                      type="text"
                      value={customNote}
                      onChange={(e) => setCustomNote(e.target.value)}
                      placeholder="Optional officer note to include in call script, WhatsApp & SMS..."
                      className="w-full rounded-xl border border-blue-300 bg-white px-4 py-2.5 text-sm text-slate-900"
                    />

                    <button
                      type="button"
                      disabled={dispatchBusy || channels.length === 0}
                      onClick={() => void handleDispatchSelected()}
                      className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-50"
                    >
                      {dispatchBusy
                        ? "Dispatching..."
                        : `Dispatch Now (${channels.length} channel${channels.length === 1 ? "" : "s"})`}
                    </button>
                  </div>
                </>
              )}
            </>
          )}
        </section>
      </div>

      {/* District Call & Message Receipts Ledger */}
      <section className="bg-white border border-blue-200 rounded-2xl p-5 shadow-xs space-y-3">
        <h2 className="text-base font-bold text-slate-950">
          Recent Calls, WhatsApp &amp; SMS Receipts
        </h2>
        {!statusData || statusData.recent_notifications.length === 0 ? (
          <div className="p-6 text-center text-sm text-slate-700 border border-dashed border-blue-200 rounded-xl">
            No outreach receipts logged yet. Launch a voice call or WhatsApp update above.
          </div>
        ) : (
          <div className="overflow-x-auto border border-blue-200 rounded-xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-blue-50 border-b border-blue-200 text-blue-950 font-bold uppercase">
                  <th className="p-3">Ticket</th>
                  <th className="p-3">Channel</th>
                  <th className="p-3">Masked Contact</th>
                  <th className="p-3">Message / Call Content</th>
                  <th className="p-3">Delivery</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-blue-100">
                {statusData.recent_notifications.slice(0, 20).map((n) => (
                  <tr key={n.id} className="hover:bg-blue-50/40 align-top">
                    <td className="p-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onOpenTicketId(n.grievance_id)}
                        className="font-mono font-bold text-blue-700 hover:underline"
                      >
                        {n.grievance_id}
                      </button>
                    </td>
                    <td className="p-3 whitespace-nowrap font-semibold text-slate-950">{n.channel}</td>
                    <td className="p-3 whitespace-nowrap font-mono text-slate-700">
                      {n.recipient_masked}
                    </td>
                    <td className="p-3 text-slate-800 max-w-lg leading-relaxed">{n.message_body}</td>
                    <td className="p-3 whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded border border-blue-200 bg-blue-50 font-semibold text-blue-900">
                        {n.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
