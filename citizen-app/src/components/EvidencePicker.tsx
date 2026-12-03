import * as ImagePicker from "expo-image-picker";
import * as Location from "expo-location";
import React, { useState } from "react";
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

export const NANDED_TALUKAS = [
  "Nanded",
  "Ardhapur",
  "Mudkhed",
  "Bhokar",
  "Biloli",
  "Degloor",
  "Kandhar",
  "Loha",
  "Naigaon",
  "Hadgaon",
  "Kinwat",
  "Mahur",
  "Dharmabad",
  "Umri",
  "Himayatnagar",
  "Mukhed",
];

interface EvidencePickerProps {
  taluka: string;
  onChangeTaluka: (t: string) => void;
  locality: string;
  onChangeLocality: (l: string) => void;
  geoLat: number | null;
  geoLng: number | null;
  onChangeGeo: (lat: number | null, lng: number | null) => void;
  photoUri: string | null;
  onChangePhoto: (uri: string | null, mimeType: string | null) => void;
  hideIdentity: boolean;
}

export function EvidencePicker({
  taluka,
  onChangeTaluka,
  locality,
  onChangeLocality,
  geoLat,
  geoLng,
  onChangeGeo,
  photoUri,
  onChangePhoto,
  hideIdentity,
}: EvidencePickerProps) {
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const pickPhoto = async () => {
    setStatusMsg(null);
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setStatusMsg("Gallery permission needed to attach a complaint photo.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.8,
      exif: true,
    });
    if (!result.canceled && result.assets.length > 0) {
      const asset = result.assets[0];
      onChangePhoto(asset.uri, asset.mimeType || "image/jpeg");
      setStatusMsg(
        hideIdentity
          ? "Photo attached (EXIF GPS will be stripped on upload for privacy)."
          : "Photo attached."
      );
    }
  };

  const captureGps = async () => {
    setStatusMsg(null);
    const perm = await Location.requestForegroundPermissionsAsync();
    if (perm.status !== "granted") {
      setStatusMsg("Location permission denied; select Taluka manually below.");
      return;
    }
    try {
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      onChangeGeo(pos.coords.latitude, pos.coords.longitude);
      setStatusMsg(
        hideIdentity
          ? "GPS captured (will be coarsened to taluka centroid for privacy)."
          : `GPS tagged: ${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)}`
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Could not acquire GPS");
    }
  };

  return (
    <View style={styles.card}>
      <Text style={styles.sectionTitle}>Location & Photo Evidence</Text>

      <Text style={styles.label}>Select Nanded Taluka (or use GPS)</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.talukaScroll}>
        {NANDED_TALUKAS.map((item) => {
          const active = taluka === item;
          return (
            <TouchableOpacity
              key={item}
              onPress={() => onChangeTaluka(item)}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{item}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <Text style={styles.label}>Locality / Area</Text>
      <TextInput
        value={locality}
        onChangeText={onChangeLocality}
        placeholder="e.g. Vazirabad, CIDCO, Bhokar Town"
        style={styles.input}
      />

      <View style={styles.btnRow}>
        <TouchableOpacity onPress={() => void captureGps()} style={styles.actionBtn}>
          <Text style={styles.actionText}>
            {geoLat !== null ? "Refresh GPS" : "Tag Current GPS"}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => void pickPhoto()} style={styles.actionBtn}>
          <Text style={styles.actionText}>
            {photoUri ? "Replace Photo" : "Attach Photo"}
          </Text>
        </TouchableOpacity>
        {photoUri ? (
          <TouchableOpacity
            onPress={() => onChangePhoto(null, null)}
            style={styles.clearBtn}
          >
            <Text style={styles.clearText}>Remove</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {geoLat !== null && geoLng !== null ? (
        <Text style={styles.meta}>
          GPS: {geoLat.toFixed(4)}, {geoLng.toFixed(4)} (
          {hideIdentity ? "Will coarsen to Taluka Centroid" : "Exact Civic Tag"})
        </Text>
      ) : null}

      {photoUri ? <Image source={{ uri: photoUri }} style={styles.preview} /> : null}
      {statusMsg ? <Text style={styles.statusMsg}>{statusMsg}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderColor: "#dbeafe",
    borderRadius: 12,
    padding: 12,
    backgroundColor: "#f8fafc",
    marginTop: 8,
  },
  sectionTitle: { fontSize: 13, fontWeight: "700", color: "#0f172a", marginBottom: 6 },
  label: { fontSize: 11, fontWeight: "600", color: "#475569", marginTop: 6, marginBottom: 4 },
  talukaScroll: { marginBottom: 6 },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    backgroundColor: "#ffffff",
    marginRight: 6,
  },
  chipActive: { backgroundColor: "#2563eb", borderColor: "#2563eb" },
  chipText: { fontSize: 11, color: "#334155", fontWeight: "600" },
  chipTextActive: { color: "#ffffff", fontWeight: "700" },
  input: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    backgroundColor: "#ffffff",
  },
  btnRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
  actionBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: "#eff6ff",
    borderWidth: 1,
    borderColor: "#bfdbfe",
  },
  actionText: { fontSize: 12, color: "#1d4ed8", fontWeight: "700" },
  clearBtn: { paddingHorizontal: 10, paddingVertical: 8 },
  clearText: { fontSize: 12, color: "#be123c", fontWeight: "600" },
  meta: { fontSize: 11, color: "#1e40af", marginTop: 6, fontWeight: "600" },
  preview: { width: "100%", height: 140, borderRadius: 8, marginTop: 8 },
  statusMsg: { fontSize: 11, color: "#2563eb", marginTop: 6, fontWeight: "600" },
});
