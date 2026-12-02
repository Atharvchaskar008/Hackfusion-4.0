"""Gemini 2.5 Flash service for multilingual text/audio/vision intake and admin explanations."""

from __future__ import annotations

import base64
import json
from typing import Any

from google import genai
from google.genai import types

from app.config import Settings
from app.security import scrub_pii

_KEYWORD_CATEGORY_HINTS: list[tuple[tuple[str, ...], str]] = [
    (("exposed wire", "live wire", "electric shock", "short circuit", "sparking wire", "तार", "करंट", "बिजली"), "C010"),
    (("harassment", "stalking", "women safety", "molest", "eve teasing", "महिला", "छेड़छाड़", "छेडछाड"), "C017"),
    (("child", "minor", "child labour", "child abuse", "बाल", "मुलगा", "मुलगी"), "C018"),
    (("threat", "attack", "violence", "weapon", "assault", "public safety", "धमकी", "हल्ला"), "C026"),
    (("medical", "hiv", "confidential", "abortion", "mental health", "clinic privacy", "गोपनीय", "आरोग्य"), "C030"),
    (("pothole", "road", "highway", "tar", "खड्डा", "रस्ता", "सड़क"), "C001"),
    (("footpath", "sidewalk", "pavement", "पदपथ"), "C002"),
    (("leak", "pipeline", "pipe", "water leaking", "पाइप", "गळती", "लीकेज"), "C003"),
    (("irregular water", "no water", "water supply", "पाणी", "पानी"), "C004"),
    (("dirty water", "contaminated", "water quality", "अस्वच्छ पाणी", "गंदा पानी"), "C005"),
    (("garbage", "waste", "trash", "collection", "कचरा"), "C006"),
    (("dump", "litter", "garbage pile", "कचरा ढीग"), "C007"),
    (("drain", "drainage", "flood", "waterlogging", "sewer", "नाला", "गटार", "नाली"), "C008"),
    (("streetlight", "street light", "lamp", "dark road", "दिवा", "बत्ती"), "C009"),
    (("ration", "pds", "grain", "wheat", "rice", "राशन", "रेशन"), "C025"),
    (("bus", "shelter", "bus stop", "transport", "बस"), "C021"),
    (("school", "classroom", "washroom", "शाळा", "स्कूल"), "C020"),
    (("welfare", "pension", "scheme", "योजना"), "C019"),
    (("certificate", "residence", "revenue", "record", "प्रमाणपत्र", "सातबारा"), "C013"),
    (("land record", "mutation", "ferfar", "फेरफार"), "C014"),
    (("veterinary", "livestock", "cattle", "पशु"), "C024"),
    (("canal", "irrigation", "कालवा", "सिंचन"), "C023"),
    (("crop", "fertilizer", "agriculture", "शेती", "किसान"), "C022"),
    (("storm", "flooding", "cyclone", "पूर", "वादळ"), "C027"),
    (("gram panchayat", "village", "panchayat", "ग्रामपंचायत"), "C015"),
    (("park", "garden", "playground", "उद्यान"), "C016"),
    (("toilet", "sanitation", "स्वच्छता", "शौचालय"), "C012"),
    (("hospital", "phc", "health centre", "दवाखाना", "अस्पताल"), "C011"),
    (("repeated", "unresolved", "still not fixed", "पुन्हा", "बार बार"), "C029"),
    (("wrong department", "misrouted"), "C028"),
]


class GeminiService:
    """Handles multimodal complaint understanding, translation, vision checks, and explanations."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self._client = (
            genai.Client(api_key=settings.gemini_api_key) if settings.has_gemini else None
        )

    def _heuristic_intake(
        self,
        *,
        complaint_text: str,
        categories: list[dict[str, Any]],
        taluka: str | None,
        locality: str | None,
        has_audio: bool,
        has_image: bool,
        language: str,
    ) -> dict[str, Any]:
        safe_text = scrub_pii(complaint_text or "")
        if not safe_text and has_audio:
            safe_text = "Spoken grievance audio submitted for multimodal transcription."
        lower = safe_text.lower()

        matched_id = "C001"
        matched_conf = 0.78
        for keywords, cid in _KEYWORD_CATEGORY_HINTS:
            if any(kw in lower for kw in keywords):
                matched_id = cid
                matched_conf = 0.90
                break

        cat_map = {c["category_id"]: c for c in categories}
        cat = cat_map.get(matched_id) or (categories[0] if categories else {})

        detected_lang = language if language != "auto" else (
            "mr" if any("\u0900" <= ch <= "\u097f" for ch in safe_text) else "en"
        )
        missing: list[str] = []
        if not taluka:
            missing.append("Broad taluka (defaulted to Nanded if unspecified)")
        if not locality:
            missing.append("Nearby locality or landmark")
        if len(safe_text.strip()) < 20:
            missing.append("More detail about when the issue started or severity")

        img_note = (
            "AI Visual Assessment (Recommendation Only, not verified fact): Complaint attachment received for officer review."
            if has_image
            else None
        )

        return {
            "detected_language": detected_lang,
            "transcript_text": safe_text,
            "english_complaint_text": safe_text,
            "suggested_category_id": cat.get("category_id", "C001"),
            "urgency": cat.get("default_priority", "MEDIUM"),
            "sentiment": "Urgent" if cat.get("sensitive") else "Concerned",
            "confidence_score": matched_conf,
            "missing_details": missing,
            "ai_summary": f"{cat.get('subcategory', 'Civic issue')} reported in {locality or taluka or 'Nanded'}.",
            "ai_image_assessment": img_note,
        }

    def analyze_intake(
        self,
        *,
        complaint_text: str,
        categories: list[dict[str, Any]],
        taluka: str | None = None,
        locality: str | None = None,
        language: str = "auto",
        audio_base64: str | None = None,
        audio_mime_type: str | None = None,
        image_bytes: bytes | None = None,
        image_mime_type: str | None = None,
    ) -> dict[str, Any]:
        """Convert text/audio/image complaint into a structured English draft (PII scrubbed)."""
        scrubbed_input = scrub_pii(complaint_text or "")
        if self._client is None:
            return self._heuristic_intake(
                complaint_text=scrubbed_input,
                categories=categories,
                taluka=taluka,
                locality=locality,
                has_audio=bool(audio_base64),
                has_image=bool(image_bytes),
                language=language,
            )

        category_catalog = "\n".join(
            f"- {c['category_id']}: {c['category']} -> {c['subcategory']}"
            for c in categories
        )
        prompt = f"""
You are Nivaran's Civic Grievance Intake Agent for Nanded district, Maharashtra.
Analyze the citizen's complaint (text, optional spoken audio in Marathi/Hindi/English, and/or optional photo).
NEVER include personal names, phone numbers, emails, or house numbers in any output field.

Allowed Categories (choose the single best category_id):
{category_catalog}

User hints:
- Language hint: {language}
- Taluka hint: {taluka or 'unknown'}
- Locality hint: {locality or 'unknown'}
- Text input: {scrubbed_input or '[Voice/Image only]'}

Return strict JSON matching this schema:
{{
  "detected_language": "en" | "mr" | "hi",
  "transcript_text": "exact clean transcript in original language (PII redacted)",
  "english_complaint_text": "accurate English translation/normalization for RAG search (PII redacted)",
  "suggested_category_id": "C001..C030",
  "urgency": "LOW" | "MEDIUM" | "HIGH" | "CRITICAL",
  "sentiment": "Calm" | "Concerned" | "Frustrated" | "Urgent" | "Distressed",
  "confidence_score": 0.0 to 1.0,
  "missing_details": ["list any missing location/timeframe/severity details"],
  "ai_summary": "concise 1-2 sentence neutral summary",
  "ai_image_assessment": "null if no image, else 'AI Visual Assessment (Recommendation Only): ...'"
}}
"""
        parts: list[Any] = [prompt]
        if audio_base64:
            raw_audio = base64.b64decode(audio_base64.split(",")[-1])
            parts.append(
                types.Part.from_bytes(
                    data=raw_audio,
                    mime_type=audio_mime_type or "audio/mp4",
                )
            )
        if image_bytes:
            parts.append(
                types.Part.from_bytes(
                    data=image_bytes,
                    mime_type=image_mime_type or "image/jpeg",
                )
            )

        try:
            resp = self._client.models.generate_content(
                model=self.settings.gemini_model,
                contents=parts,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    temperature=0.1,
                ),
            )
            data = json.loads(resp.text)
            data["transcript_text"] = scrub_pii(str(data.get("transcript_text") or scrubbed_input))
            data["english_complaint_text"] = scrub_pii(
                str(data.get("english_complaint_text") or data["transcript_text"])
            )
            return data
        except Exception:
            return self._heuristic_intake(
                complaint_text=scrubbed_input,
                categories=categories,
                taluka=taluka,
                locality=locality,
                has_audio=bool(audio_base64),
                has_image=bool(image_bytes),
                language=language,
            )

    def generate_admin_explanation(
        self,
        *,
        english_text: str,
        category: dict[str, Any],
        department: dict[str, Any],
        taluka: str,
        locality: str,
        retrieved_cases: list[dict[str, Any]],
        policy_gate_reason: str,
        sla_risk_score: float,
    ) -> str:
        """Produce a grounded officer-facing explanation with playbook steps."""
        case_refs = ", ".join(c["grievance_id"] for c in retrieved_cases[:3]) or "None"
        satisfied_notes = [
            f"{c['grievance_id']}: {c['resolution_text']}"
            for c in retrieved_cases
            if c.get("resolution_text")
        ][:3]

        fallback = (
            f"Issue: {scrub_pii(english_text)}\n"
            f"Routing: {category['category']} ({category['subcategory']}) -> {department['department_name']} "
            f"for {locality}, {taluka} (SLA: {category['sla_days']} days, Risk Score: {sla_risk_score:.2f}).\n"
            f"Policy Gate: {policy_gate_reason}\n"
            f"Supporting RAG Precedents ({case_refs}): "
            + ("; ".join(satisfied_notes) if satisfied_notes else "No prior resolutions retrieved.")
        )

        if self._client is None:
            return fallback

        prompt = f"""
You are assisting a District Grievance Officer on the Nivaran Admin Command Centre.
Write a clear, concise, factual briefing (max 140 words) with:
1. Plain-English issue summary and why {department['department_name']} ({category['category_id']}) fits.
2. What the retrieved historical precedents ({case_refs}) suggest as a 2-step action playbook.
3. Policy & SLA note: {policy_gate_reason} (SLA {category['sla_days']}d, predicted breach risk {sla_risk_score:.0%}).
Remember: treat all AI findings and retrieved precedents as recommendations, not verified facts. Do not invent facts or include PII.

Complaint (PII-scrubbed): {scrub_pii(english_text)}
Location: {locality}, {taluka}
Historical precedents: {json.dumps(retrieved_cases[:3], default=str)}
"""
        try:
            resp = self._client.models.generate_content(
                model=self.settings.gemini_model,
                contents=prompt,
                config=types.GenerateContentConfig(temperature=0.2),
            )
            return scrub_pii(resp.text.strip()) or fallback
        except Exception:
            return fallback

    def assess_before_after_repair(
        self,
        *,
        before_bytes: bytes | None,
        after_bytes: bytes,
        complaint_summary: str,
    ) -> str:
        """Advisory before/after visual verification check (recommendation only)."""
        disclaimer = "AI Visual Verification (Recommendation Only, not verified fact): "
        if self._client is None:
            return (
                disclaimer
                + "After-repair photo uploaded; officer and citizen confirmation remains authoritative."
            )

        parts: list[Any] = [
            (
                "Compare the grievance context and repair photo(s). State concisely whether the civic "
                "issue appears addressed. Begin strictly with 'AI Visual Verification (Recommendation Only): '. "
                f"Context: {scrub_pii(complaint_summary)}"
            )
        ]
        if before_bytes:
            parts.append(types.Part.from_bytes(data=before_bytes, mime_type="image/jpeg"))
        parts.append(types.Part.from_bytes(data=after_bytes, mime_type="image/jpeg"))

        try:
            resp = self._client.models.generate_content(
                model=self.settings.gemini_model,
                contents=parts,
                config=types.GenerateContentConfig(temperature=0.1),
            )
            text = resp.text.strip()
            if not text.startswith("AI Visual Verification"):
                text = disclaimer + text
            return text
        except Exception:
            return disclaimer + "Repair photo attached for human and citizen review."
