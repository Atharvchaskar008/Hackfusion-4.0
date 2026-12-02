import { Audio } from "expo-av";
import React, { useEffect, useRef, useState } from "react";
import { Platform, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { citizenApi } from "../api/client";
import { useCitizenAuth } from "../context/CitizenAuthContext";
import { TRANSLATIONS, type AppLanguage } from "../i18n/translations";

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let result = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const b1 = bytes[i];
    const hasB2 = i + 1 < bytes.length;
    const hasB3 = i + 2 < bytes.length;
    const b2 = hasB2 ? bytes[i + 1] : 0;
    const b3 = hasB3 ? bytes[i + 2] : 0;

    result += chars[b1 >> 2];
    result += chars[((b1 & 3) << 4) | (b2 >> 4)];
    result += hasB2 ? chars[((b2 & 15) << 2) | (b3 >> 6)] : "=";
    result += hasB3 ? chars[b3 & 63] : "=";
  }
  return result;
}

export function TtsPlayButton({
  text,
  language,
}: {
  text: string;
  language: AppLanguage;
}) {
  const { baseUrl, token } = useCitizenAuth();
  const t = TRANSLATIONS[language];
  const [loading, setLoading] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const webAudioRef = useRef<HTMLAudioElement | null>(null);
  const webUrlRef = useRef<string | null>(null);
  const nativeSoundRef = useRef<Audio.Sound | null>(null);

  const stopPlayback = async () => {
    if (webAudioRef.current) {
      webAudioRef.current.pause();
      webAudioRef.current = null;
    }
    if (webUrlRef.current) {
      URL.revokeObjectURL(webUrlRef.current);
      webUrlRef.current = null;
    }
    if (nativeSoundRef.current) {
      try {
        await nativeSoundRef.current.stopAsync();
        await nativeSoundRef.current.unloadAsync();
      } catch {
        // Ignore cleanup errors if already unloaded.
      }
      nativeSoundRef.current = null;
    }
    setPlaying(false);
  };

  useEffect(() => {
    return () => {
      void stopPlayback();
    };
  }, []);

  const handlePress = async () => {
    if (playing) {
      await stopPlayback();
      return;
    }
    if (!token || !text.trim()) return;

    setLoading(true);
    setError(null);
    try {
      const { bytes, contentType } = await citizenApi.synthesizeTts(
        baseUrl,
        token,
        { text, language }
      );
      if (bytes.byteLength === 0) {
        setError("TTS returned empty audio (check ELEVENLABS_API_KEY).");
        return;
      }

      if (Platform.OS === "web") {
        const blob = new Blob([bytes], { type: contentType || "audio/mpeg" });
        const url = URL.createObjectURL(blob);
        const audioEl = new window.Audio(url);
        webUrlRef.current = url;
        webAudioRef.current = audioEl;
        audioEl.onended = () => {
          void stopPlayback();
        };
        audioEl.onerror = () => {
          setError("Unable to play synthesized audio in browser.");
          void stopPlayback();
        };
        await audioEl.play();
        setPlaying(true);
      } else {
        await Audio.setAudioModeAsync({
          allowsRecordingIOS: false,
          playsInSilentModeIOS: true,
        });
        const dataUri = `data:${contentType || "audio/mpeg"};base64,${arrayBufferToBase64(bytes)}`;
        const { sound } = await Audio.Sound.createAsync(
          { uri: dataUri },
          { shouldPlay: true }
        );
        nativeSoundRef.current = sound;
        sound.setOnPlaybackStatusUpdate((status) => {
          if (status.isLoaded && status.didJustFinish) {
            void stopPlayback();
          }
        });
        setPlaying(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "TTS unavailable");
    } finally {
      setLoading(false);
    }
  };

  return (
    <View>
      <TouchableOpacity
        disabled={loading}
        onPress={() => void handlePress()}
        style={[styles.btn, playing && styles.btnPlaying]}
      >
        <Text style={[styles.btnText, playing && styles.btnTextPlaying]}>
          {loading ? "Generating audio..." : playing ? "Stop Audio" : `🔊 ${t.listenBtn}`}
        </Text>
      </TouchableOpacity>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  btn: {
    alignSelf: "flex-start",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    backgroundColor: "#f8fafc",
    marginVertical: 4,
  },
  btnPlaying: {
    backgroundColor: "#0f172a",
    borderColor: "#0f172a",
  },
  btnText: { fontSize: 12, fontWeight: "700", color: "#0f172a" },
  btnTextPlaying: { color: "#ffffff" },
  error: { fontSize: 11, color: "#b45309", marginTop: 2 },
});
