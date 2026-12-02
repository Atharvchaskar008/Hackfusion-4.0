"""Image upload validation, EXIF GPS extraction, and privacy EXIF stripping."""

from __future__ import annotations

from dataclasses import dataclass
from io import BytesIO

from fastapi import HTTPException, status
from PIL import ExifTags, Image

ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/jpg", "image/png", "image/webp"}
MAX_IMAGE_BYTES = 10 * 1024 * 1024  # 10 MB

_GPS_TAG_ID = next((k for k, v in ExifTags.TAGS.items() if v == "GPSInfo"), 34853)


@dataclass(frozen=True)
class ProcessedImage:
    """Result of validating and optionally sanitizing an uploaded complaint photo."""

    data: bytes
    content_type: str
    extension: str
    exif_lat: float | None
    exif_lng: float | None
    exif_stripped: bool


def _rational_to_float(val: object) -> float:
    try:
        return float(val)  # Pillow IFDRational supports float()
    except (TypeError, ValueError, ZeroDivisionError):
        if isinstance(val, tuple) and len(val) == 2 and val[1]:
            return float(val[0]) / float(val[1])
        return 0.0


def _dms_to_decimal(dms: tuple, ref: str) -> float | None:
    if not dms or len(dms) != 3:
        return None
    deg = _rational_to_float(dms[0])
    minutes = _rational_to_float(dms[1])
    seconds = _rational_to_float(dms[2])
    decimal = deg + minutes / 60.0 + seconds / 3600.0
    if ref in ("S", "W"):
        decimal = -decimal
    return round(decimal, 6)


def extract_exif_gps(image: Image.Image) -> tuple[float | None, float | None]:
    """Extract decimal GPS coordinates from PIL Image EXIF if present."""
    try:
        exif = image.getexif()
        if not exif:
            return None, None
        gps_ifd = exif.get_ifd(_GPS_TAG_ID) if hasattr(exif, "get_ifd") else exif.get(_GPS_TAG_ID)
        if not isinstance(gps_ifd, dict) or not gps_ifd:
            return None, None

        gps_named = {ExifTags.GPSTAGS.get(k, k): v for k, v in gps_ifd.items()}
        lat = _dms_to_decimal(gps_named.get("GPSLatitude"), str(gps_named.get("GPSLatitudeRef", "N")))
        lng = _dms_to_decimal(gps_named.get("GPSLongitude"), str(gps_named.get("GPSLongitudeRef", "E")))
        if lat is not None and lng is not None and -90.0 <= lat <= 90.0 and -180.0 <= lng <= 180.0:
            return lat, lng
    except Exception:
        return None, None
    return None, None


def process_uploaded_image(
    raw_bytes: bytes,
    content_type: str | None,
    *,
    strip_exif: bool = False,
) -> ProcessedImage:
    """Validate image bytes, optionally extract GPS EXIF, and strip EXIF when privacy requires."""
    ctype = (content_type or "").lower().strip()
    if ctype not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported image format. Allowed: JPEG, PNG, WebP.",
        )
    if len(raw_bytes) == 0 or len(raw_bytes) > MAX_IMAGE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Image must be between 1 byte and 10 MB.",
        )

    try:
        img = Image.open(BytesIO(raw_bytes))
        img.verify()
        img = Image.open(BytesIO(raw_bytes))
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or corrupted image file.",
        ) from exc

    exif_lat, exif_lng = extract_exif_gps(img)

    if strip_exif:
        # Re-encode pixel buffer cleanly with zero EXIF metadata retained
        clean = Image.new(img.mode if img.mode in ("RGB", "RGBA") else "RGB", img.size)
        clean.paste(img.convert(clean.mode))
        buf = BytesIO()
        fmt = "PNG" if ctype == "image/png" else ("WEBP" if ctype == "image/webp" else "JPEG")
        save_kwargs = {"format": fmt}
        if fmt == "JPEG":
            save_kwargs["quality"] = 90
        clean.save(buf, **save_kwargs)
        ext = {"JPEG": "jpg", "PNG": "png", "WEBP": "webp"}[fmt]
        return ProcessedImage(
            data=buf.getvalue(),
            content_type=ctype,
            extension=ext,
            exif_lat=None,
            exif_lng=None,
            exif_stripped=True,
        )

    ext = "png" if ctype == "image/png" else ("webp" if ctype == "image/webp" else "jpg")
    return ProcessedImage(
        data=raw_bytes,
        content_type=ctype,
        extension=ext,
        exif_lat=exif_lat,
        exif_lng=exif_lng,
        exif_stripped=False,
    )
