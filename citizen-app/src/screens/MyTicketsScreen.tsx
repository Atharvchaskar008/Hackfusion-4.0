import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { citizenApi, type CitizenGrievance } from "../api/client";
import { useCitizenAuth } from "../context/CitizenAuthContext";
import { TRANSLATIONS, type AppLanguage } from "../i18n/translations";
import { TicketDetailScreen } from "./TicketDetailScreen";

interface MyTicketsScreenProps {
  language: AppLanguage;
  initialSelectedTicket?: CitizenGrievance | null;
  onClearInitialSelected?: () => void;
  renderTtsButton?: (text: string, lang: AppLanguage) => React.ReactNode;
}

export function MyTicketsScreen({
  language,
  initialSelectedTicket,
  onClearInitialSelected,
  renderTtsButton,
}: MyTicketsScreenProps) {
  const { baseUrl, token } = useCitizenAuth();
  const t = TRANSLATIONS[language];

  const [tickets, setTickets] = useState<CitizenGrievance[]>([]);
  const [selected, setSelected] = useState<CitizenGrievance | null>(
    initialSelectedTicket ?? null
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadTickets = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const items = await citizenApi.getMyGrievances(baseUrl, token);
      setTickets(items);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load tickets");
    } finally {
      setLoading(false);
    }
  }, [baseUrl, token]);

  useEffect(() => {
    void loadTickets();
  }, [loadTickets]);

  useEffect(() => {
    if (initialSelectedTicket) {
      setSelected(initialSelectedTicket);
    }
  }, [initialSelectedTicket]);

  const handleUpdated = (updated: CitizenGrievance) => {
    setSelected(updated);
    setTickets((prev) =>
      prev.map((item) =>
        item.grievance_id === updated.grievance_id ? updated : item
      )
    );
  };

  if (selected) {
    return (
      <TicketDetailScreen
        ticket={selected}
        language={language}
        onBack={() => {
          setSelected(null);
          onClearInitialSelected?.();
        }}
        onTicketUpdated={handleUpdated}
        renderTtsButton={renderTtsButton}
      />
    );
  }

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl refreshing={loading} onRefresh={() => void loadTickets()} />
      }
    >
      <View style={styles.header}>
        <Text style={styles.title}>{t.myTicketsTitle}</Text>
        <TouchableOpacity onPress={() => void loadTickets()} style={styles.refreshBtn}>
          <Text style={styles.refreshText}>Refresh</Text>
        </TouchableOpacity>
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {loading && tickets.length === 0 ? (
        <ActivityIndicator size="small" color="#0f172a" style={{ marginTop: 20 }} />
      ) : null}

      {!loading && tickets.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>
            No grievances filed yet under this session.
          </Text>
        </View>
      ) : null}

      {tickets.map((item) => (
        <TouchableOpacity
          key={item.grievance_id}
          onPress={() => setSelected(item)}
          style={styles.card}
        >
          <View style={styles.cardTop}>
            <Text style={styles.idText}>
              {item.grievance_id}
              {item.anonymized_alias ? ` (${item.anonymized_alias})` : ""}
            </Text>
            <Text style={styles.statusChip}>{item.status}</Text>
          </View>
          <Text style={styles.summaryText} numberOfLines={2}>
            {item.ai_summary}
          </Text>
          <Text style={styles.metaText}>
            {item.category_id} · {item.broad_location_taluka} · {item.priority} · SLA:{" "}
            {item.sla_alert_status}
          </Text>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 14, paddingBottom: 32 },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  title: { fontSize: 16, fontWeight: "800", color: "#0f172a" },
  refreshBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    backgroundColor: "#ffffff",
  },
  refreshText: { fontSize: 12, fontWeight: "700", color: "#1d4ed8" },
  error: { color: "#dc2626", fontSize: 12, marginBottom: 10 },
  emptyCard: {
    backgroundColor: "#ffffff",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    padding: 16,
  },
  emptyText: { fontSize: 13, color: "#64748b" },
  card: {
    backgroundColor: "#ffffff",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    padding: 12,
    marginBottom: 10,
  },
  cardTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 6,
  },
  idText: { fontSize: 13, fontWeight: "800", color: "#0f172a" },
  statusChip: {
    fontSize: 11,
    fontWeight: "700",
    color: "#1e293b",
    backgroundColor: "#e2e8f0",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  summaryText: { fontSize: 13, color: "#334155", marginBottom: 6 },
  metaText: { fontSize: 11, color: "#64748b" },
});
