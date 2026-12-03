import {
  AudioModule,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  type AudioRecorder,
} from "expo-audio";
import React, { useRef, useState } from "react";
import { Platform, StyleSheet, Text, TouchableOpacity, View } from "react-native";

interface VoiceRecorderProps {
  onAudioCaptured: (base64: string, mimeType: string) => void;
  hasAudio: boolean;
  onClearAudio: () => void;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || "");
      resolve(result.includes(",") ? result.split(",")[1] : result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export function VoiceRecorder({
  onAudioCaptured,
  hasAudio,
  onClearAudio,
}: VoiceRecorderProps) {
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nativeRecRef = useRef<AudioRecorder | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const webChunksRef = useRef<Blob[]>([]);

  const startRecording = async () => {
    setError(null);
    if (Platform.OS === "web") {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const mr = new MediaRecorder(stream);
        webChunksRef.current = [];
        mr.ondataavailable = (evt) => {
          if (evt.data.size > 0) webChunksRef.current.push(evt.data);
        };
        mr.onstop = async () => {
          const mime = mr.mimeType || "audio/webm";
          const blob = new Blob(webChunksRef.current, { type: mime });
          const b64 = await blobToBase64(blob);
          stream.getTracks().forEach((t) => t.stop());
          onAudioCaptured(b64, mime);
        };
        mr.start();
        mediaRecorderRef.current = mr;
        setRecording(true);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Microphone permission denied");
      }
      return;
    }

    try {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        setError("Microphone permission required for voice complaint intake.");
        return;
      }
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });
      const rec = new AudioModule.AudioRecorder(RecordingPresets.HIGH_QUALITY);
      await rec.prepareToRecordAsync();
      rec.record();
      nativeRecRef.current = rec;
      setRecording(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start recording");
    }
  };

  const stopRecording = async () => {
    setRecording(false);
    if (Platform.OS === "web") {
      mediaRecorderRef.current?.stop();
      mediaRecorderRef.current = null;
      return;
    }

    try {
      const rec = nativeRecRef.current;
      nativeRecRef.current = null;
      if (!rec) return;
      await rec.stop();
      const uri = rec.uri;
      if (uri) {
        const resp = await fetch(uri);
        const blob = await resp.blob();
        const b64 = await blobToBase64(blob);
        onAudioCaptured(b64, "audio/mp4");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save recording");
    }
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <TouchableOpacity
          onPress={() => void (recording ? stopRecording() : startRecording())}
          style={[styles.btn, recording && styles.btnRecording]}
        >
          <Text style={styles.btnText}>
            {recording ? "Stop Voice Note" : "Record Voice (Marathi / Hindi / English)"}
          </Text>
        </TouchableOpacity>
        {hasAudio ? (
          <TouchableOpacity onPress={onClearAudio} style={styles.clearBtn}>
            <Text style={styles.clearText}>Clear Audio</Text>
          </TouchableOpacity>
        ) : null}
      </View>
      {hasAudio ? (
        <Text style={styles.hint}>Voice clip attached (will be transcribed via Gemini 2.5 Flash).</Text>
      ) : null}
      {error ? <Text style={styles.err}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginVertical: 6 },
  row: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  btn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: "#2563eb",
  },
  btnRecording: { backgroundColor: "#be123c" },
  btnText: { color: "#ffffff", fontSize: 12, fontWeight: "700" },
  clearBtn: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#cbd5e1",
  },
  clearText: { fontSize: 12, color: "#475569" },
  hint: { fontSize: 11, color: "#059669", marginTop: 4 },
  err: { fontSize: 11, color: "#be123c", marginTop: 4 },
});
