import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import type { AppLanguage } from "../i18n/translations";

const OPTIONS: Array<{ code: AppLanguage; label: string }> = [
  { code: "en", label: "English" },
  { code: "mr", label: "मराठी" },
  { code: "hi", label: "हिन्दी" },
];

export function LanguageSelector({
  value,
  onChange,
}: {
  value: AppLanguage;
  onChange: (lang: AppLanguage) => void;
}) {
  return (
    <View style={styles.row}>
      {OPTIONS.map((opt) => {
        const active = value === opt.code;
        return (
          <TouchableOpacity
            key={opt.code}
            onPress={() => onChange(opt.code)}
            style={[styles.chip, active && styles.chipActive]}
          >
            <Text style={[styles.text, active && styles.textActive]}>{opt.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 8, marginBottom: 12 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    backgroundColor: "#ffffff",
  },
  chipActive: {
    backgroundColor: "#0f172a",
    borderColor: "#0f172a",
  },
  text: { fontSize: 12, color: "#334155", fontWeight: "600" },
  textActive: { color: "#ffffff" },
});
