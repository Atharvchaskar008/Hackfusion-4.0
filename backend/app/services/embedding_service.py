"""Multimodal embedding service using Gemini Embedding 2 (768-dim unified vector space)."""

from __future__ import annotations

import base64
import hashlib
import math
from typing import Any

from google import genai
from google.genai import types

from app.config import Settings
from app.security import scrub_pii


def _deterministic_fallback_embedding(text: str, dims: int = 768) -> list[float]:
    """Generate a deterministic unit vector for offline tests without a Gemini key."""
    vec = [0.0] * dims
    tokens = [t for t in (text or "grievance").lower().split() if t]
    if not tokens:
        tokens = ["grievance"]
    for tok in tokens:
        digest = hashlib.sha256(tok.encode("utf-8")).digest()
        idx = int.from_bytes(digest[:4], "big") % dims
        sign = 1.0 if digest[4] % 2 == 0 else -1.0
        vec[idx] += sign
    norm = math.sqrt(sum(v * v for v in vec)) or 1.0
    return [round(v / norm, 6) for v in vec]


class EmbeddingService:
    """Embeds text, audio, and image complaints into the shared 768-dim vector space."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self._client = (
            genai.Client(api_key=settings.gemini_api_key) if settings.has_gemini else None
        )

    def embed_complaint(
        self,
        *,
        english_text: str,
        audio_base64: str | None = None,
        audio_mime_type: str | None = None,
        image_bytes: bytes | None = None,
        image_mime_type: str | None = None,
        task_type: str = "RETRIEVAL_QUERY",
    ) -> list[float]:
        """Produce a 768-dim multimodal embedding for RAG and duplicate clustering."""
        safe_text = scrub_pii(english_text or "")
        if self._client is None:
            return _deterministic_fallback_embedding(
                safe_text, dims=self.settings.embedding_dimensions
            )

        contents: list[Any] = []
        if safe_text:
            contents.append(safe_text)
        if audio_base64:
            raw_audio = base64.b64decode(audio_base64.split(",")[-1])
            contents.append(
                types.Part.from_bytes(data=raw_audio, mime_type=audio_mime_type or "audio/mp4")
            )
        if image_bytes:
            contents.append(
                types.Part.from_bytes(data=image_bytes, mime_type=image_mime_type or "image/jpeg")
            )

        if not contents:
            contents = ["civic grievance"]

        try:
            resp = self._client.models.embed_content(
                model=self.settings.gemini_embedding_model,
                contents=contents,
                config=types.EmbedContentConfig(
                    task_type=task_type,
                    output_dimensionality=self.settings.embedding_dimensions,
                ),
            )
            return list(resp.embeddings[0].values)
        except Exception:
            return _deterministic_fallback_embedding(
                safe_text, dims=self.settings.embedding_dimensions
            )
