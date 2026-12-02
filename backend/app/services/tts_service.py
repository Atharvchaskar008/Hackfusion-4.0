"""On-demand Text-to-Speech service backed by ElevenLabs Multilingual v2."""

from __future__ import annotations

from io import BytesIO
import struct
import wave

from elevenlabs.client import ElevenLabs

from app.config import Settings
from app.security import scrub_pii


def _silent_wav_bytes(duration_ms: int = 250, sample_rate: int = 16000) -> bytes:
    """Return a tiny valid WAV buffer for offline dev/test when ElevenLabs key is absent."""
    n_frames = int(sample_rate * duration_ms / 1000)
    buf = BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(struct.pack("<" + "h" * n_frames, *([0] * n_frames)))
    return buf.getvalue()


class TTSService:
    """Converts citizen summaries/confirmations into audio on demand."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self._client = (
            ElevenLabs(api_key=settings.elevenlabs_api_key) if settings.has_elevenlabs else None
        )

    def synthesize(self, *, text: str, language: str = "en") -> tuple[bytes, str, str]:
        """Return (audio_bytes, media_type, provider_name)."""
        clean_text = scrub_pii(text).strip()
        if not clean_text:
            clean_text = "No summary text provided."

        if self._client is None:
            return _silent_wav_bytes(), "audio/wav", "fallback_silent"

        try:
            chunks = self._client.text_to_speech.convert(
                voice_id=self.settings.elevenlabs_voice_id,
                text=clean_text,
                model_id=self.settings.elevenlabs_model_id,
                output_format="mp3_44100_128",
            )
            audio_bytes = b"".join(chunks)
            return audio_bytes, "audio/mpeg", "elevenlabs"
        except Exception:
            return _silent_wav_bytes(), "audio/wav", "fallback_silent"
