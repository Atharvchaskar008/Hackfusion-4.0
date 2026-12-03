import React, { useState } from "react";
import {
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { citizenApi, type CitizenGrievance } from "../api/client";
import { TtsPlayButton } from "../components/TtsPlayButton";
import { useCitizenAuth } from "../context/CitizenAuthContext";
import { TRANSLATIONS, type AppLanguage } from "../i18n/translations";

interface TicketDetailScreenProps {
  ticket: CitizenGrievance;
  language: AppLanguage;
  onBack: () => void;
  onTicketUpdated?: (updated: CitizenGrievance) => void;
  renderTtsButton?: (text: string, lang: AppLanguage) => React.ReactNode;
}

export function TicketDetailScreen({
  ticket,
  language,
  onBack,
  onTicketUpdated,
  renderTtsButton,
}: TicketDetailScreenProps) {
  const { baseUrl, token } = useCitizenAuth();
  const t = TRANSLATIONS[language];
  const [disputeReason, setDisputeReason] = useState("");
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNote, setActionNote] = useState<string | null>(null);

  const submitResolutionAction = async (action: "confirm" | "dispute") => {
    if (!token) return;
    if (action === "dispute" && !disputeReason.trim()) {
      setActionError("Please enter a short reason before disputing.");
      return;
    }
    setActionBusy(true);
    setActionError(null);
    setActionNote(null);
    try {
      const updated = await citizenApi.disputeOrConfirm(
        baseUrl,
        token,
        ticket.grievance_id,
        {
          action,
          reason: action === "dispute" ? disputeReason.trim() : undefined,
        }
      );
      setDisputeReason("");
      setActionNote(
        action === "confirm"
          ? "Resolution confirmed. Thank you!"
          : `Ticket reopened (${updated.status}). Auto-close disabled.`
      );
      onTicketUpdated?.(updated);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Action failed");
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <TouchableOpacity onPress={onBack} style={styles.backBtn}>
        <Text style={styles.backText}>← {t.myTicketsTitle}</Text>
      </TouchableOpacity>

      <View style={styles.card}>
        <View style={styles.headerRow}>
          <Text style={styles.ticketId}>{ticket.grievance_id}</Text>
          <View style={styles.statusBadge}>
            <Text style={styles.statusText}>{ticket.status}</Text>
          </View>
        </View>

        <View style={styles.chipRow}>
          <Text style={styles.chip}>Priority: {ticket.priority}</Text>
          <Text style={styles.chip}>Category: {ticket.category_id}</Text>
          <Text style={styles.chip}>Dept: {ticket.department_id}</Text>
          {ticket.anonymized_alias ? (
            <Text style={[styles.chip, styles.anonChip]}>
              {ticket.anonymized_alias}
            </Text>
          ) : null}
          {ticket.sensitive ? (
            <Text style={[styles.chip, styles.sensitiveChip]}>
              Sensitive (Human Review)
            </Text>
          ) : null}
        </View>

        <Text style={styles.sectionLabel}>AI Summary</Text>
        <Text style={styles.bodyText}>{ticket.ai_summary}</Text>
        <View style={styles.ttsWrap}>
          {renderTtsButton ? (
            renderTtsButton(ticket.ai_summary, language)
          ) : (
            <TtsPlayButton text={ticket.ai_summary} language={language} />
          )}
        </View>

        <Text style={styles.sectionLabel}>Location & Privacy Precision</Text>
        <Text style={styles.metaText}>
          {ticket.broad_location_taluka} · {ticket.broad_location_locality} (
          {ticket.location_precision})
        </Text>

        <Text style={styles.sectionLabel}>Policy Gate</Text>
        <Text style={styles.metaText}>{ticket.policy_gate_reason}</Text>

        <Text style={styles.sectionLabel}>SLA & Escalation</Text>
        <Text style={styles.metaText}>
          SLA: {ticket.sla_days}d · Alert: {ticket.sla_alert_status} · Due:{" "}
          {new Date(ticket.due_at).toLocaleString()}
        </Text>

        {ticket.resolution_text ? (
          <View style={styles.resolutionBox}>
            <Text style={styles.sectionLabel}>
              Resolution ({ticket.resolution_actor})
            </Text>
            <Text style={styles.bodyText}>{ticket.resolution_text}</Text>
            <View style={styles.ttsWrap}>
              {renderTtsButton ? (
                renderTtsButton(ticket.resolution_text, language)
              ) : (
                <TtsPlayButton text={ticket.resolution_text} language={language} />
              )}
            </View>
          </View>
        ) : null}

        {ticket.dispute_count > 0 ? (
          <Text style={styles.disputeInfo}>
            Disputes raised: {ticket.dispute_count}
            {ticket.dispute_reason ? ` · Last reason: ${ticket.dispute_reason}` : ""}
          </Text>
        ) : null}

        <View style={styles.actionCard}>
          <Text style={styles.sectionLabel}>Citizen Verification & Dispute</Text>
          {ticket.status === "Auto-Resolved" || ticket.status === "Resolved" ? (
            <TouchableOpacity
              disabled={actionBusy}
              onPress={() => void submitResolutionAction("confirm")}
              style={styles.confirmBtn}
            >
              <Text style={styles.confirmBtnText}>{t.confirmFixBtn}</Text>
            </TouchableOpacity>
          ) : null}

          <TextInput
            value={disputeReason}
            onChangeText={setDisputeReason}
            placeholder={t.disputePlaceholder}
            multiline
            style={styles.disputeInput}
          />
          <TouchableOpacity
            disabled={actionBusy}
            onPress={() => void submitResolutionAction("dispute")}
            style={styles.disputeBtn}
          >
            <Text style={styles.disputeBtnText}>
              {actionBusy ? "Updating..." : t.disputeBtn}
            </Text>
          </TouchableOpacity>
          {actionError ? <Text style={styles.errorText}>{actionError}</Text> : null}
          {actionNote ? <Text style={styles.successText}>{actionNote}</Text> : null}
        </View>

        {ticket.langfuse_trace_url ? (
          <TouchableOpacity
            onPress={() => Linking.openURL(ticket.langfuse_trace_url!)}
            style={styles.traceBtn}
          >
            <Text style={styles.traceText}>Open Public Langfuse Trace ↗</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 8, paddingBottom: 32 },
  backBtn: {
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: "#eff6ff",
    borderWidth: 1,
    borderColor: "#bfdbfe",
    marginBottom: 10,
  },
  backText: { color: "#1d4ed8", fontSize: 12, fontWeight: "700" },
  card: {
    backgroundColor: "#ffffff",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#dbeafe",
    padding: 14,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  ticketId: { fontSize: 16, fontWeight: "800", color: "#0f172a" },
  statusBadge: {
    backgroundColor: "#eff6ff",
    borderWidth: 1,
    borderColor: "#bfdbfe",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusText: { fontSize: 12, fontWeight: "700", color: "#1d4ed8" },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 10 },
  chip: {
    fontSize: 11,
    color: "#334155",
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  anonChip: { backgroundColor: "#eff6ff", color: "#1e40af", borderColor: "#bfdbfe", fontWeight: "700" },
  sensitiveChip: {
    backgroundColor: "#fff1f2",
    color: "#be123c",
    borderColor: "#fecdd3",
    fontWeight: "700",
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: "#1e40af",
    marginTop: 10,
    marginBottom: 3,
  },
  bodyText: { fontSize: 13, color: "#0f172a", lineHeight: 19 },
  metaText: { fontSize: 12, color: "#334155" },
  ttsWrap: { marginTop: 6, marginBottom: 2 },
  resolutionBox: {
    marginTop: 12,
    padding: 12,
    borderRadius: 10,
    backgroundColor: "#ecfdf5",
    borderWidth: 1,
    borderColor: "#a7f3d0",
  },
  disputeInfo: {
    marginTop: 10,
    fontSize: 12,
    color: "#b45309",
    fontWeight: "600",
  },
  traceBtn: {
    marginTop: 12,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#bfdbfe",
    backgroundColor: "#eff6ff",
    alignSelf: "flex-start",
  },
  traceText: { fontSize: 12, fontWeight: "700", color: "#1d4ed8" },
  actionCard: {
    marginTop: 14,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#e2e8f0",
  },
  confirmBtn: {
    backgroundColor: "#2563eb",
    paddingVertical: 11,
    borderRadius: 8,
    alignItems: "center",
    marginTop: 6,
    marginBottom: 8,
  },
  confirmBtnText: { color: "#ffffff", fontSize: 13, fontWeight: "700" },
  disputeInput: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 8,
    padding: 10,
    fontSize: 13,
    minHeight: 58,
    textAlignVertical: "top",
    marginTop: 4,
    marginBottom: 8,
    backgroundColor: "#f8fafc",
  },
  disputeBtn: {
    backgroundColor: "#d97706",
    paddingVertical: 11,
    borderRadius: 8,
    alignItems: "center",
  },
  disputeBtnText: { color: "#ffffff", fontSize: 13, fontWeight: "700" },
  errorText: { color: "#be123c", fontSize: 12, marginTop: 6 },
  successText: { color: "#047857", fontSize: 12, marginTop: 6, fontWeight: "600" },
});
