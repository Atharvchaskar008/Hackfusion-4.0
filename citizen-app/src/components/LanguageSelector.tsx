import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import type { AppLanguage } from "../i18n/translations";
import { COMMAND_THEME } from "../theme";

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
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COMMAND_THEME.skyBorder,
    backgroundColor: COMMAND_THEME.surface,
  },
  chipActive: {
    backgroundColor: COMMAND_THEME.primary,
    borderColor: COMMAND_THEME.primary,
  },
  text: { fontSize: 12, color: COMMAND_THEME.primaryText, fontWeight: "600" },
  textActive: { color: "#ffffff" },
});
