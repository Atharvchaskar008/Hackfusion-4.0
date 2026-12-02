import React from "react";
import {
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import type { CitizenGrievance } from "../api/client";
import { TtsPlayButton } from "../components/TtsPlayButton";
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
  renderTtsButton,
}: TicketDetailScreenProps) {
  const t = TRANSLATIONS[language];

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
  container: { padding: 14, paddingBottom: 32 },
  backBtn: { marginBottom: 10 },
  backText: { color: "#1d4ed8", fontSize: 13, fontWeight: "700" },
  card: {
    backgroundColor: "#ffffff",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#cbd5e1",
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
    backgroundColor: "#e2e8f0",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusText: { fontSize: 12, fontWeight: "700", color: "#0f172a" },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 10 },
  chip: {
    fontSize: 11,
    color: "#334155",
    backgroundColor: "#f1f5f9",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  anonChip: { backgroundColor: "#ede9fe", color: "#5b21b6", fontWeight: "700" },
  sensitiveChip: {
    backgroundColor: "#fee2e2",
    color: "#991b1b",
    fontWeight: "700",
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: "#475569",
    marginTop: 10,
    marginBottom: 3,
  },
  bodyText: { fontSize: 13, color: "#0f172a", lineHeight: 19 },
  metaText: { fontSize: 12, color: "#334155" },
  ttsWrap: { marginTop: 6, marginBottom: 2 },
  resolutionBox: {
    marginTop: 12,
    padding: 10,
    borderRadius: 8,
    backgroundColor: "#f0fdf4",
    borderWidth: 1,
    borderColor: "#bbf7d0",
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
    borderColor: "#cbd5e1",
    alignSelf: "flex-start",
  },
  traceText: { fontSize: 12, fontWeight: "700", color: "#1d4ed8" },
});
