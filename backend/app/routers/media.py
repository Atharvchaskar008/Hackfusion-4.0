"""Media upload (with privacy EXIF stripping) and ElevenLabs TTS endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, File, Form, Response, UploadFile

from app.config import Settings, get_settings
from app.db import DatabaseRepository, get_repo
from app.schemas import TTSRequest
from app.security import AuthenticatedUser, get_current_user
from app.services.media_service import process_uploaded_image
from app.services.tts_service import TTSService

router = APIRouter(prefix="/api", tags=["media"])


@router.post("/media/upload")
async def upload_media(
    file: UploadFile = File(...),
    hide_identity: bool = Form(default=False),
    _user: AuthenticatedUser = Depends(get_current_user),
    repo: DatabaseRepository = Depends(get_repo),
) -> dict:
    """Validate uploaded photo, extract/strip EXIF GPS based on privacy, and store."""
    raw = await file.read()
    processed = process_uploaded_image(
        raw,
        file.content_type,
        strip_exif=hide_identity,
    )
    filename = file.filename or f"attachment.{processed.extension}"
    stored_url = repo.upload_attachment_bytes(filename, processed.data, processed.content_type)
    return {
        "image_url": stored_url,
        "content_type": processed.content_type,
        "exif_lat": processed.exif_lat,
        "exif_lng": processed.exif_lng,
        "exif_stripped": processed.exif_stripped,
    }


@router.post("/tts")
def text_to_speech(
    body: TTSRequest,
    _user: AuthenticatedUser = Depends(get_current_user),
    cfg: Settings = Depends(get_settings),
) -> Response:
    """Generate on-demand spoken audio via ElevenLabs for citizen accessibility."""
    svc = TTSService(cfg)
    audio_bytes, media_type, provider = svc.synthesize(text=body.text, language=body.language)
    return Response(
        content=audio_bytes,
        media_type=media_type,
        headers={"X-TTS-Provider": provider},
    )
