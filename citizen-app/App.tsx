import { StatusBar } from "expo-status-bar";
import React, { useEffect, useState } from "react";
import {
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { citizenApi, type CitizenGrievance } from "./src/api/client";
import { CitizenAuthProvider, useCitizenAuth } from "./src/context/CitizenAuthContext";
import { TRANSLATIONS, type AppLanguage } from "./src/i18n/translations";
import { ChatIntakeScreen } from "./src/screens/ChatIntakeScreen";
import { MyTicketsScreen } from "./src/screens/MyTicketsScreen";
import { COMMAND_THEME } from "./src/theme";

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
  const [showServerUrl, setShowServerUrl] = useState(false);
  const [serverLive, setServerLive] = useState<"checking" | "online" | "offline">("checking");
  const t = TRANSLATIONS[language];

  useEffect(() => {
    let active = true;
    setServerLive("checking");
    citizenApi
      .checkHealth(baseUrl)
      .then((res) => {
        if (active) setServerLive(res.status === "ok" ? "online" : "offline");
      })
      .catch(() => {
        if (active) setServerLive("offline");
      });
    return () => {
      active = false;
    };
  }, [baseUrl]);

  if (!token) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar style="dark" />
        <ScrollView contentContainerStyle={styles.loginWrap}>
          <View style={styles.loginCard}>
            <View style={styles.brandRow}>
              <View style={styles.crestBox}>
                <Text style={styles.crestText}>NC</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>Nivaran Citizen</Text>
                <Text style={styles.subtitle}>
                  Nanded District Grievance & Command Portal
                </Text>
              </View>
            </View>

            <View
              style={[
                styles.livePill,
                serverLive === "offline" && styles.livePillOffline,
              ]}
            >
              <View
                style={[
                  styles.liveDot,
                  serverLive === "online"
                    ? styles.dotOnline
                    : serverLive === "offline"
                    ? styles.dotOffline
                    : styles.dotChecking,
                ]}
              />
              <Text style={styles.liveText}>
                {serverLive === "online"
                  ? "Connected to Nivaran Command Centre · Live"
                  : serverLive === "checking"
                  ? "Connecting to Nivaran Command Centre..."
                  : "Command Centre unreachable — check server URL"}
              </Text>
            </View>

            <Text style={styles.label}>Your Name (stored in protected PII vault)</Text>
            <TextInput
              value={nameInput}
              onChangeText={setNameInput}
              style={styles.input}
              placeholder="Asha Patil"
              placeholderTextColor={COMMAND_THEME.inkSubtle}
            />

            <Text style={styles.label}>Mobile Number (WhatsApp, SMS & Call Updates)</Text>
            <TextInput
              value={phoneInput}
              onChangeText={setPhoneInput}
              keyboardType="phone-pad"
              style={styles.input}
              placeholder="+919876543210"
              placeholderTextColor={COMMAND_THEME.inkSubtle}
            />

            <TouchableOpacity
              onPress={() => setShowServerUrl((v) => !v)}
              style={styles.serverToggleBtn}
            >
              <Text style={styles.serverToggleText}>
                {showServerUrl ? "Hide Server Settings ▴" : "Server Settings ▾"}
              </Text>
            </TouchableOpacity>

            {showServerUrl ? (
              <View style={styles.serverBox}>
                <Text style={styles.label}>Command Centre API URL</Text>
                <TextInput
                  value={baseUrl}
                  onChangeText={setBaseUrl}
                  autoCapitalize="none"
                  style={styles.input}
                  placeholder="https://nivaran.3.27.224.177.sslip.io"
                  placeholderTextColor={COMMAND_THEME.inkSubtle}
                />
              </View>
            ) : null}

            {error ? <Text style={styles.errorText}>{error}</Text> : null}

            <TouchableOpacity
              style={styles.primaryBtn}
              disabled={loading}
              onPress={() => void signInDemo(nameInput, phoneInput)}
            >
              <Text style={styles.primaryBtnText}>
                {loading ? "Connecting to Command Centre..." : "Enter Citizen Portal"}
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <View style={styles.headerBrand}>
          <View style={styles.headerCrest}>
            <Text style={styles.headerCrestText}>NC</Text>
          </View>
          <View>
            <Text style={styles.headerTitle}>Nivaran Citizen</Text>
            <Text style={styles.headerMeta}>
              {citizenName} · Command Synced
            </Text>
          </View>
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
  container: { flex: 1, backgroundColor: COMMAND_THEME.canvasBg },
  loginWrap: { flexGrow: 1, justifyContent: "center", padding: 18 },
  loginCard: {
    padding: 20,
    backgroundColor: COMMAND_THEME.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COMMAND_THEME.skyBorder,
    shadowColor: "#1e3a8a",
    shadowOpacity: 0.06,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 12,
    elevation: 2,
  },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 14 },
  crestBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: COMMAND_THEME.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  crestText: { color: "#ffffff", fontWeight: "800", fontSize: 16 },
  title: { fontSize: 20, fontWeight: "800", color: COMMAND_THEME.ink },
  subtitle: { fontSize: 12, color: COMMAND_THEME.inkMuted, marginTop: 2 },
  livePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: COMMAND_THEME.skyTint,
    borderWidth: 1,
    borderColor: COMMAND_THEME.skyBorder,
    marginBottom: 10,
  },
  livePillOffline: {
    backgroundColor: COMMAND_THEME.warnBg,
    borderColor: COMMAND_THEME.warnBorder,
  },
  liveDot: { width: 8, height: 8, borderRadius: 4 },
  dotOnline: { backgroundColor: "#10b981" },
  dotOffline: { backgroundColor: "#f59e0b" },
  dotChecking: { backgroundColor: COMMAND_THEME.primary },
  liveText: { fontSize: 11, fontWeight: "700", color: COMMAND_THEME.primaryDeep, flex: 1 },
  label: {
    fontSize: 12,
    fontWeight: "600",
    color: COMMAND_THEME.inkSecondary,
    marginTop: 10,
    marginBottom: 4,
  },
  input: {
    borderWidth: 1,
    borderColor: COMMAND_THEME.borderStrong,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: COMMAND_THEME.ink,
    backgroundColor: COMMAND_THEME.surfaceMuted,
  },
  serverToggleBtn: { alignSelf: "flex-start", marginTop: 10, paddingVertical: 4 },
  serverToggleText: { fontSize: 12, fontWeight: "600", color: COMMAND_THEME.primary },
  serverBox: {
    marginTop: 6,
    padding: 10,
    borderRadius: 10,
    backgroundColor: COMMAND_THEME.skyTint,
    borderWidth: 1,
    borderColor: COMMAND_THEME.skyBorder,
  },
  errorText: { color: COMMAND_THEME.dangerText, fontSize: 12, marginTop: 10 },
  primaryBtn: {
    marginTop: 18,
    backgroundColor: COMMAND_THEME.primary,
    paddingVertical: 13,
    borderRadius: 10,
    alignItems: "center",
  },
  primaryBtnText: { color: "#ffffff", fontWeight: "700", fontSize: 14 },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: COMMAND_THEME.surface,
    borderBottomWidth: 1,
    borderBottomColor: COMMAND_THEME.border,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  headerBrand: { flexDirection: "row", alignItems: "center", gap: 10 },
  headerCrest: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: COMMAND_THEME.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  headerCrestText: { color: "#ffffff", fontWeight: "800", fontSize: 13 },
  headerTitle: { fontSize: 15, fontWeight: "800", color: COMMAND_THEME.ink },
  headerMeta: { fontSize: 11, color: COMMAND_THEME.primary, fontWeight: "600" },
  logoutBtn: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COMMAND_THEME.skyBorder,
    backgroundColor: COMMAND_THEME.skyTint,
  },
  logoutText: { fontSize: 12, color: COMMAND_THEME.primaryText, fontWeight: "600" },
  body: { flex: 1, padding: 12 },
  placeholder: { fontSize: 14, color: COMMAND_THEME.inkMuted },
  tabBar: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderTopColor: COMMAND_THEME.border,
    backgroundColor: COMMAND_THEME.surface,
  },
  tabBtn: { flex: 1, paddingVertical: 13, alignItems: "center" },
  tabBtnActive: {
    borderTopWidth: 3,
    borderTopColor: COMMAND_THEME.primary,
    backgroundColor: COMMAND_THEME.skyTint,
  },
  tabText: { fontSize: 13, fontWeight: "600", color: COMMAND_THEME.inkSubtle },
  tabTextActive: { color: COMMAND_THEME.primary, fontWeight: "700" },
});
