import React, { useState } from "react";
import {
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { citizenApi, type CitizenGrievance, type IntakeDraftResponse } from "../api/client";
import { EvidencePicker } from "../components/EvidencePicker";
import { LanguageSelector } from "../components/LanguageSelector";
import { TtsPlayButton } from "../components/TtsPlayButton";
import { VoiceRecorder } from "../components/VoiceRecorder";
import { useCitizenAuth } from "../context/CitizenAuthContext";
import { TRANSLATIONS, type AppLanguage } from "../i18n/translations";

interface ChatIntakeScreenProps {
  language: AppLanguage;
  onChangeLanguage: (lang: AppLanguage) => void;
  onSubmitted: (ticket: CitizenGrievance) => void;
  renderTtsButton?: (text: string, lang: AppLanguage) => React.ReactNode;
}

export function ChatIntakeScreen({
  language,
  onChangeLanguage,
  onSubmitted,
  renderTtsButton,
}: ChatIntakeScreenProps) {
  const { baseUrl, token, citizenName, citizenPhone } = useCitizenAuth();
  const t = TRANSLATIONS[language];

  const [text, setText] = useState("");
  const [taluka, setTaluka] = useState("Nanded");
  const [locality, setLocality] = useState("Vazirabad");
  const [geoLat, setGeoLat] = useState<number | null>(null);
  const [geoLng, setGeoLng] = useState<number | null>(null);
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [photoMime, setPhotoMime] = useState<string | null>(null);
  const [audioBase64, setAudioBase64] = useState<string | null>(null);
  const [audioMime, setAudioMime] = useState<string | null>(null);
  const [anonymous, setAnonymous] = useState(false);

  const [draft, setDraft] = useState<IntakeDraftResponse | null>(null);
  const [uploadedImageUrl, setUploadedImageUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastCreated, setLastCreated] = useState<CitizenGrievance | null>(null);

  const handlePrepareDraft = async () => {
    if (!token) return;
    setBusy(true);
    setError(null);
    setLastCreated(null);
    try {
      let imgUrl: string | null = null;
      let effLat = geoLat;
      let effLng = geoLng;

      if (photoUri) {
        const uploaded = await citizenApi.uploadImage(
          baseUrl,
          token,
          photoUri,
          photoMime || "image/jpeg",
          anonymous
        );
        imgUrl = uploaded.image_url;
        if (!anonymous && effLat === null && uploaded.exif_lat !== null) {
          effLat = uploaded.exif_lat;
          effLng = uploaded.exif_lng;
        }
      }
      setUploadedImageUrl(imgUrl);

      const res = await citizenApi.createIntakeDraft(baseUrl, token, {
        complaint_text: text,
        language,
        taluka,
        locality,
        geo_lat: effLat,
        geo_lng: effLng,
        image_url: imgUrl,
        audio_base64: audioBase64,
        audio_mime_type: audioMime,
        anonymous,
      });
      setDraft(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to prepare draft");
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmSubmit = async () => {
    if (!token || !draft) return;
    setBusy(true);
    setError(null);
    try {
      const created = await citizenApi.submitConfirmedGrievance(baseUrl, token, {
        raw_complaint_text: draft.transcript_text || text,
        english_complaint_text: draft.english_complaint_text,
        original_language: draft.detected_language || language,
        category_id: draft.suggested_category_id,
        broad_location_taluka: draft.broad_location_taluka,
        broad_location_locality: draft.broad_location_locality,
        geo_lat: draft.geo_lat,
        geo_lng: draft.geo_lng,
        image_url: uploadedImageUrl,
        ai_image_assessment: draft.ai_image_assessment,
        audio_base64: audioBase64,
        audio_mime_type: audioMime,
        sentiment: draft.sentiment,
        confidence_score: draft.confidence_score,
        anonymous: anonymous || draft.identity_hiding_preview,
        citizen_name: anonymous ? undefined : citizenName,
        citizen_phone: anonymous ? undefined : citizenPhone,
        confirmed_by_citizen: true,
      });
      setLastCreated(created);
      setDraft(null);
      setText("");
      setPhotoUri(null);
      setAudioBase64(null);
      setUploadedImageUrl(null);
      onSubmitted(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Submission failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
      <View style={styles.heroBanner}>
        <Text style={styles.heroTitle}>Direct Link · District Command Centre</Text>
        <Text style={styles.heroSub}>
          Multilingual AI intake · Protected PII vault · Real-time ticket sync
        </Text>
      </View>
      <LanguageSelector value={language} onChange={onChangeLanguage} />

      {lastCreated ? (
        <View style={styles.successCard}>
          <Text style={styles.successTitle}>
            Submitted: {lastCreated.grievance_id}
          </Text>
          <Text style={styles.successText}>
            Status: {lastCreated.status} · Department: {lastCreated.department_id} · SLA:{" "}
            {lastCreated.sla_days}d
          </Text>
          {lastCreated.identity_hiding ? (
            <Text style={styles.privacyTag}>
              Identity Protected ({lastCreated.anonymized_alias}) · Human Review Enforced
            </Text>
          ) : null}
          {renderTtsButton
            ? renderTtsButton(
                `Ticket ${lastCreated.grievance_id} submitted. Current status is ${lastCreated.status}.`,
                language
              )
            : null}
        </View>
      ) : null}

      {!draft ? (
        <View style={styles.card}>
          <Text style={styles.title}>{t.promptTitle}</Text>
          <TextInput
            multiline
            numberOfLines={4}
            value={text}
            onChangeText={setText}
            placeholder={t.placeholder}
            style={styles.textarea}
          />

          <VoiceRecorder
            hasAudio={Boolean(audioBase64)}
            onAudioCaptured={(b64, mime) => {
              setAudioBase64(b64);
              setAudioMime(mime);
            }}
            onClearAudio={() => {
              setAudioBase64(null);
              setAudioMime(null);
            }}
          />

          <EvidencePicker
            taluka={taluka}
            onChangeTaluka={setTaluka}
            locality={locality}
            onChangeLocality={setLocality}
            geoLat={geoLat}
            geoLng={geoLng}
            onChangeGeo={(lat, lng) => {
              setGeoLat(lat);
              setGeoLng(lng);
            }}
            photoUri={photoUri}
            onChangePhoto={(uri, mime) => {
              setPhotoUri(uri);
              setPhotoMime(mime);
            }}
            hideIdentity={anonymous}
          />

          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>{t.anonymousToggle}</Text>
            <Switch
              value={anonymous}
              onValueChange={setAnonymous}
              trackColor={{ false: "#cbd5e1", true: "#93c5fd" }}
              thumbColor={anonymous ? "#2563eb" : "#f8fafc"}
            />
          </View>

          {error ? <Text style={styles.error}>{error}</Text> : null}

          <TouchableOpacity
            disabled={busy}
            onPress={() => void handlePrepareDraft()}
            style={[styles.primaryBtn, busy && styles.disabledBtn]}
          >
            <Text style={styles.primaryBtnText}>
              {busy ? t.analyzing : t.analyzeBtn}
            </Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.card}>
          <Text style={styles.title}>{t.confirmCardTitle}</Text>

          <View style={styles.draftBox}>
            <Text style={styles.draftRow}>
              <Text style={styles.bold}>Category: </Text>
              {draft.suggested_category_id} — {draft.suggested_category} ({draft.suggested_subcategory})
            </Text>
            <Text style={styles.draftRow}>
              <Text style={styles.bold}>Location: </Text>
              {draft.broad_location_locality}, {draft.broad_location_taluka}
            </Text>
            <Text style={styles.draftRow}>
              <Text style={styles.bold}>Urgency & Confidence: </Text>
              {draft.urgency} · {(draft.confidence_score * 100).toFixed(0)}%
            </Text>
            <Text style={styles.draftRow}>
              <Text style={styles.bold}>Summary: </Text>
              {draft.ai_summary}
            </Text>
            <Text style={styles.draftRow}>
              <Text style={styles.bold}>English Normalized: </Text>
              {draft.english_complaint_text}
            </Text>
            {draft.ai_image_assessment ? (
              <Text style={styles.draftRow}>{draft.ai_image_assessment}</Text>
            ) : null}
            {draft.missing_details.length > 0 ? (
              <Text style={styles.missingText}>
                Missing details suggested: {draft.missing_details.join("; ")}
              </Text>
            ) : null}
            {draft.requires_human_review_preview ? (
              <Text style={styles.privacyTag}>
                Policy Note: Sensitive / human-review category (auto-close disabled).
              </Text>
            ) : null}
            <Text style={styles.disclaimer}>{draft.advisory_disclaimer}</Text>
          </View>

          {renderTtsButton ? (
            renderTtsButton(
              `Draft ready. Category ${draft.suggested_subcategory}. Location ${draft.broad_location_locality}, ${draft.broad_location_taluka}.`,
              language
            )
          ) : (
            <TtsPlayButton
              text={`Draft ready. Category ${draft.suggested_subcategory}. Location ${draft.broad_location_locality}, ${draft.broad_location_taluka}.`}
              language={language}
            />
          )}

          {error ? <Text style={styles.error}>{error}</Text> : null}

          <View style={styles.actions}>
            <TouchableOpacity
              disabled={busy}
              onPress={() => setDraft(null)}
              style={styles.secondaryBtn}
            >
              <Text style={styles.secondaryBtnText}>{t.editBtn}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              disabled={busy}
              onPress={() => void handleConfirmSubmit()}
              style={[styles.confirmBtn, busy && styles.disabledBtn]}
            >
              <Text style={styles.primaryBtnText}>
                {busy ? "Submitting..." : t.confirmSubmitBtn}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { padding: 8, paddingBottom: 32 },
  heroBanner: {
    backgroundColor: "#eff6ff",
    borderColor: "#bfdbfe",
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 10,
  },
  heroTitle: { fontSize: 12, fontWeight: "700", color: "#1e40af" },
  heroSub: { fontSize: 11, color: "#3b82f6", marginTop: 2 },
  card: {
    backgroundColor: "#ffffff",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#dbeafe",
    padding: 14,
  },
  title: { fontSize: 15, fontWeight: "800", color: "#0f172a", marginBottom: 8 },
  textarea: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 10,
    padding: 10,
    fontSize: 14,
    minHeight: 92,
    textAlignVertical: "top",
    color: "#0f172a",
    backgroundColor: "#f8fafc",
  },
  switchRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 12,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: "#eff6ff",
    borderWidth: 1,
    borderColor: "#dbeafe",
  },
  switchLabel: { fontSize: 13, fontWeight: "600", color: "#1e3a8a" },
  primaryBtn: {
    marginTop: 14,
    backgroundColor: "#2563eb",
    paddingVertical: 13,
    borderRadius: 10,
    alignItems: "center",
  },
  confirmBtn: {
    flex: 1,
    backgroundColor: "#2563eb",
    paddingVertical: 13,
    borderRadius: 10,
    alignItems: "center",
  },
  secondaryBtn: {
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#bfdbfe",
    backgroundColor: "#eff6ff",
    alignItems: "center",
  },
  secondaryBtnText: { color: "#1d4ed8", fontWeight: "700", fontSize: 13 },
  primaryBtnText: { color: "#ffffff", fontWeight: "700", fontSize: 13 },
  disabledBtn: { opacity: 0.6 },
  error: { color: "#be123c", fontSize: 12, marginTop: 8 },
  draftBox: {
    backgroundColor: "#eff6ff",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#bfdbfe",
    padding: 12,
    gap: 6,
  },
  draftRow: { fontSize: 13, color: "#0f172a", lineHeight: 19 },
  bold: { fontWeight: "700", color: "#1e3a8a" },
  missingText: { fontSize: 12, color: "#b45309", marginTop: 4 },
  privacyTag: { fontSize: 12, fontWeight: "700", color: "#be123c", marginTop: 4 },
  disclaimer: { fontSize: 11, color: "#475569", fontStyle: "italic", marginTop: 4 },
  actions: { flexDirection: "row", gap: 10, marginTop: 14 },
  successCard: {
    backgroundColor: "#ecfdf5",
    borderColor: "#a7f3d0",
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  successTitle: { fontSize: 14, fontWeight: "800", color: "#065f46" },
  successText: { fontSize: 12, color: "#047857", marginTop: 4 },
});
