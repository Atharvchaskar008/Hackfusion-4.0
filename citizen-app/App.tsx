import { StatusBar } from "expo-status-bar";
import React, { useState } from "react";
import {
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import type { CitizenGrievance } from "./src/api/client";
import { CitizenAuthProvider, useCitizenAuth } from "./src/context/CitizenAuthContext";
import { TRANSLATIONS, type AppLanguage } from "./src/i18n/translations";
import { ChatIntakeScreen } from "./src/screens/ChatIntakeScreen";
import { MyTicketsScreen } from "./src/screens/MyTicketsScreen";

type Tab = "submit" | "tickets";

function CitizenShell() {
  const {
    baseUrl,
    setBaseUrl,
    token,
    citizenName,
    citizenPhone,
    loading,
    error,
    signInDemo,
    signOut,
  } = useCitizenAuth();

  const [tab, setTab] = useState<Tab>("submit");
  const [language, setLanguage] = useState<AppLanguage>("en");
  const [recentTicket, setRecentTicket] = useState<CitizenGrievance | null>(null);
  const [nameInput, setNameInput] = useState(citizenName);
  const [phoneInput, setPhoneInput] = useState(citizenPhone);
  const t = TRANSLATIONS[language];

  if (!token) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar style="dark" />
        <View style={styles.loginCard}>
          <Text style={styles.title}>Nivaran Citizen</Text>
          <Text style={styles.subtitle}>
            HackFusion 4.0 — Multilingual Grievance Assistant
          </Text>

          <Text style={styles.label}>Backend API URL</Text>
          <TextInput
            value={baseUrl}
            onChangeText={setBaseUrl}
            autoCapitalize="none"
            style={styles.input}
            placeholder="http://10.0.2.2:8000"
          />

          <Text style={styles.label}>Your Name (for protected PII vault)</Text>
          <TextInput
            value={nameInput}
            onChangeText={setNameInput}
            style={styles.input}
            placeholder="Asha Patil"
          />

          <Text style={styles.label}>Mobile (for WhatsApp status alerts)</Text>
          <TextInput
            value={phoneInput}
            onChangeText={setPhoneInput}
            keyboardType="phone-pad"
            style={styles.input}
            placeholder="+919876543210"
          />

          {error ? <Text style={styles.errorText}>{error}</Text> : null}

          <TouchableOpacity
            style={styles.primaryBtn}
            disabled={loading}
            onPress={() => void signInDemo(nameInput, phoneInput)}
          >
            <Text style={styles.primaryBtnText}>
              {loading ? "Connecting..." : "Continue as Citizen"}
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Nivaran Citizen</Text>
          <Text style={styles.headerMeta}>{citizenName}</Text>
        </View>
        <TouchableOpacity onPress={signOut} style={styles.logoutBtn}>
          <Text style={styles.logoutText}>Switch User</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.body}>
        {tab === "submit" ? (
          <ChatIntakeScreen
            language={language}
            onChangeLanguage={setLanguage}
            onSubmitted={(ticket) => {
              setRecentTicket(ticket);
              setTab("tickets");
            }}
          />
        ) : (
          <MyTicketsScreen
            language={language}
            initialSelectedTicket={recentTicket}
            onClearInitialSelected={() => setRecentTicket(null)}
          />
        )}
      </View>

      <View style={styles.tabBar}>
        <TouchableOpacity
          style={[styles.tabBtn, tab === "submit" && styles.tabBtnActive]}
          onPress={() => setTab("submit")}
        >
          <Text style={[styles.tabText, tab === "submit" && styles.tabTextActive]}>
            {t.fileTab}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabBtn, tab === "tickets" && styles.tabBtnActive]}
          onPress={() => setTab("tickets")}
        >
          <Text style={[styles.tabText, tab === "tickets" && styles.tabTextActive]}>
            {t.ticketsTab}
          </Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <CitizenAuthProvider>
      <CitizenShell />
    </CitizenAuthProvider>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f8fafc" },
  loginCard: {
    margin: 20,
    marginTop: 48,
    padding: 20,
    backgroundColor: "#ffffff",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  title: { fontSize: 22, fontWeight: "700", color: "#0f172a" },
  subtitle: { fontSize: 13, color: "#64748b", marginTop: 4, marginBottom: 16 },
  label: { fontSize: 12, fontWeight: "600", color: "#334155", marginTop: 10, marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
    backgroundColor: "#ffffff",
  },
  errorText: { color: "#be123c", fontSize: 12, marginTop: 10 },
  primaryBtn: {
    marginTop: 18,
    backgroundColor: "#0f172a",
    paddingVertical: 12,
    borderRadius: 6,
    alignItems: "center",
  },
  primaryBtnText: { color: "#ffffff", fontWeight: "600", fontSize: 14 },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: "#ffffff",
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  headerTitle: { fontSize: 16, fontWeight: "700", color: "#0f172a" },
  headerMeta: { fontSize: 12, color: "#64748b" },
  logoutBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#cbd5e1",
  },
  logoutText: { fontSize: 12, color: "#334155" },
  body: { flex: 1, padding: 16 },
  placeholder: { fontSize: 14, color: "#475569" },
  tabBar: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderTopColor: "#e2e8f0",
    backgroundColor: "#ffffff",
  },
  tabBtn: { flex: 1, paddingVertical: 14, alignItems: "center" },
  tabBtnActive: { borderTopWidth: 2, borderTopColor: "#059669" },
  tabText: { fontSize: 13, fontWeight: "600", color: "#64748b" },
  tabTextActive: { color: "#059669" },
});
