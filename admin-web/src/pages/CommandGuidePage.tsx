import {
  BookOpen,
  CheckCircle2,
  Database,
  Eye,
  Lock,
  ShieldCheck,
  Users,
} from "lucide-react";
import type { AdminTab } from "../components/Layout";

interface CommandGuidePageProps {
  categoriesCount: number;
  departmentsCount: number;
  onNavigateTab: (tab: AdminTab) => void;
}

export function CommandGuidePage({
  categoriesCount,
  departmentsCount,
  onNavigateTab,
}: CommandGuidePageProps) {
  return (
    <div className="space-y-6 text-xs max-w-5xl">
      {/* Header Intro */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-3">
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-emerald-50 text-emerald-800 font-semibold text-[11px]">
          <BookOpen className="w-3.5 h-3.5" />
          <span>Command Centre Manual &amp; Governing Principles</span>
        </div>
        <h1 className="text-xl font-bold text-slate-900">
          What Is the Nivaran Command Centre &amp; How Do You Operate It?
        </h1>
        <p className="text-sm text-slate-700 leading-relaxed">
          Traditional grievance portals work like a slow "submit-and-wait" suggestion box: citizens fill rigid
          English forms, duplicate complaints clog queues silently, deadlines expire before officers notice, and
          sensitive safety complaints lack privacy protection.
        </p>
        <p className="text-sm text-slate-700 leading-relaxed">
          <span className="font-semibold text-slate-900">Nivaran Command Centre</span> turns that passive inbox
          into an active district operations room. Our AI assistant listens to Marathi, Hindi, and English
          complaints, consults 800 past Nanded cases for precedents, predicts SLA delays early, routes routine
          repairs, and stops immediately whenever human judgment or citizen safety is required.{" "}
          <span className="font-semibold text-slate-900">
            You — the Command Officer — always remain the final authority.
          </span>
        </p>
      </section>

      {/* How to Operate Step by Step */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <h2 className="text-base font-bold text-slate-900">
          How to Operate This Command Centre (5 Simple Steps)
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
          {[
            {
              step: "1. Check Brief",
              tab: "overview" as AdminTab,
              desc: "Start on Command Overview to read plain-English stories of new, disputed, and urgent cases.",
            },
            {
              step: "2. Review & Verify",
              tab: "queue" as AdminTab,
              desc: "Open Active Cases, inspect AI explanation & similar past cases, and check why the Policy Gate stopped.",
            },
            {
              step: "3. Allocate Team",
              tab: "teams" as AdminTab,
              desc: "Assign or reassign the case to any of the 20 Department Teams & designated duty officers and trigger a work-order.",
            },
            {
              step: "4. Group & Prevent",
              tab: "duplicates" as AdminTab,
              desc: "Confirm duplicate incident clusters (never deleting IDs) and act on SLA Watchdog early-warning alerts.",
            },
            {
              step: "5. Verify Proof",
              tab: "audit" as AdminTab,
              desc: "Upload after-repair photos on civic fixes, let citizens confirm/dispute, and inspect Langfuse + SHA-256 audit proof.",
            },
          ].map((item) => (
            <button
              key={item.step}
              type="button"
              onClick={() => onNavigateTab(item.tab)}
              className="text-left p-3.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-emerald-50/50 hover:border-emerald-300 transition-colors space-y-1.5"
            >
              <div className="font-bold text-slate-900">{item.step} →</div>
              <p className="text-[11px] text-slate-600 leading-relaxed">{item.desc}</p>
            </button>
          ))}
        </div>
      </section>

      {/* 6 Core Governing Principles */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <h2 className="text-base font-bold text-slate-900">
          Key Principles &amp; Hard Guardrails Nivaran Operates Upon
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 rounded-lg border border-rose-200 bg-rose-50/60 space-y-1.5">
            <div className="font-bold text-rose-900 flex items-center gap-2">
              <Lock className="w-4 h-4" />
              <span>1. Sensitive Cases Never Auto-Close</span>
            </div>
            <p className="text-slate-700 leading-relaxed">
              Categories like Women Safety (`C017`), Child Safety (`C018`), Live Wire Hazards (`C010`),
              Public Threats (`C026`), and Confidential Medical (`C030`) are locked in code from the Category
              Master sheet. AI can never auto-resolve them; they always route to human officers.
            </p>
          </div>

          <div className="p-4 rounded-lg border border-indigo-200 bg-indigo-50/60 space-y-1.5">
            <div className="font-bold text-indigo-900 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4" />
              <span>2. Strict Identity &amp; Location Non-Disclosure</span>
            </div>
            <p className="text-slate-700 leading-relaxed">
              For anonymous or `identity_hiding` reports: photo EXIF GPS is stripped before storage, coordinates
              snap to the Taluka center (not the citizen&apos;s home pin), real names/phones stay isolated in the
              RLS-protected `citizen_vault`, alerts hide complaint details, and Langfuse traces scrub PII.
            </p>
          </div>

          <div className="p-4 rounded-lg border border-amber-200 bg-amber-50/60 space-y-1.5">
            <div className="font-bold text-amber-900 flex items-center gap-2">
              <Users className="w-4 h-4" />
              <span>3. Zero Silent Drops on Duplicates</span>
            </div>
            <p className="text-slate-700 leading-relaxed">
              When multiple citizens report the same pipeline leak or pothole in the same taluka and 14-day
              window, Nivaran links them into a reviewable Duplicate Group while preserving every individual
              citizen&apos;s reference number and status notifications.
            </p>
          </div>

          <div className="p-4 rounded-lg border border-emerald-200 bg-emerald-50/60 space-y-1.5">
            <div className="font-bold text-emerald-900 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" />
              <span>4. Citizen Confirmation &amp; Dispute Final Say</span>
            </div>
            <p className="text-slate-700 leading-relaxed">
              No grievance is sent before the citizen reviews and confirms the AI-extracted draft. Even after
              an AI or Officer marks a routine fix resolved, if the citizen taps Dispute, the ticket reopens
              automatically and escalates to a human officer.
            </p>
          </div>

          <div className="p-4 rounded-lg border border-sky-200 bg-sky-50/60 space-y-1.5">
            <div className="font-bold text-sky-900 flex items-center gap-2">
              <Eye className="w-4 h-4" />
              <span>5. AI Is Advisory — Full Chain-of-Thought Proof</span>
            </div>
            <p className="text-slate-700 leading-relaxed">
              AI summaries, confidence scores, past case matches, and before/after repair photo checks are
              always labeled as recommendations (never legal verdicts). Every step logs under actor `AI_SYSTEM`
              in a SHA-256 hash chain plus a public Langfuse trace link.
            </p>
          </div>

          <div className="p-4 rounded-lg border border-slate-200 bg-slate-50 space-y-1.5">
            <div className="font-bold text-slate-900 flex items-center gap-2">
              <Database className="w-4 h-4" />
              <span>6. No Automated Rejections &amp; Proactive SLAs</span>
            </div>
            <p className="text-slate-700 leading-relaxed">
              Nivaran never auto-rejects any complaint and weights priority by severity, safety sensitivity,
              and recurrence—not blind vote count. Our SLA Watchdog forecasts delay risks from historical
              breach rates and alerts supervisors before deadlines pass.
            </p>
          </div>
        </div>
      </section>

      {/* Dataset Relationship */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-3">
        <h2 className="text-base font-bold text-slate-900">
          How the Official Datasets Power Every Screen Here
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-3.5 rounded border border-slate-200 space-y-1">
            <div className="font-bold text-slate-900">
              1. Category Policy Master ({categoriesCount} Rules)
            </div>
            <div className="font-mono text-[11px] text-slate-500">grievance_category_master.csv</div>
            <p className="text-slate-600 leading-relaxed pt-1">
              Ground truth for `C001–C030`. Dynamically supplies SLA days, default assignee, priority,
              `sensitive`, `identity_hiding`, and whether auto-resolution is permitted.
            </p>
          </div>

          <div className="p-3.5 rounded border border-slate-200 space-y-1">
            <div className="font-bold text-slate-900">
              2. Department Directory ({departmentsCount} Teams)
            </div>
            <div className="font-mono text-[11px] text-slate-500">department_directory.csv</div>
            <p className="text-slate-600 leading-relaxed pt-1">
              Ground truth for `D001–D020`. Controls jurisdiction mapping across all 16 Nanded talukas,
              service scope, mock email/channels, and work-order webhook IDs (`MOCK-WEBHOOK-Dxxx`).
            </p>
          </div>

          <div className="p-3.5 rounded border border-slate-200 space-y-1">
            <div className="font-bold text-slate-900">
              3. Historical Case Memory (800 Records)
            </div>
            <div className="font-mono text-[11px] text-slate-500">mock_grievance_history.csv</div>
            <p className="text-slate-600 leading-relaxed pt-1">
              Embedded into 768-dim `pgvector` vectors for top-5 similar precedent retrieval and used to
              calculate category SLA breach rates inside our Proactive Watchdog.
            </p>
          </div>
        </div>
        <div className="pt-1">
          <button
            type="button"
            onClick={() => onNavigateTab("history")}
            className="px-3.5 py-2 rounded bg-slate-900 text-white font-medium hover:bg-slate-800"
          >
            Inspect All 800 Historical Cases &amp; 30 Category Rules Live →
          </button>
        </div>
      </section>
    </div>
  );
}
