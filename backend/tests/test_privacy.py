"""Privacy guards: PII scrubbing, EXIF GPS stripping, taluka centroid coarsening, safe alerts."""

from __future__ import annotations

from io import BytesIO

from PIL import Image
from PIL.TiffImagePlugin import IFDRational

from app.security import scrub_dict_for_trace, scrub_pii
from app.services.geo_service import NANDED_TALUKA_CENTROIDS, resolve_location_with_privacy
from app.services.media_service import extract_exif_gps, process_uploaded_image
from app.services.notification_service import build_safe_notification_body


def _make_jpeg_with_gps() -> bytes:
    img = Image.new("RGB", (32, 32), color=(120, 180, 90))
    exif = img.getexif()
    # GPS IFD tag 34853 with Nanded-like coordinates (19 deg 9 min 0 sec N, 77 deg 19 min 0 sec E)
    exif[34853] = {
        1: "N",
        2: (IFDRational(19, 1), IFDRational(9, 1), IFDRational(0, 1)),
        3: "E",
        4: (IFDRational(77, 1), IFDRational(19, 1), IFDRational(0, 1)),
    }
    buf = BytesIO()
    img.save(buf, format="JPEG", exif=exif.tobytes())
    return buf.getvalue()


def test_pii_scrubbing_removes_contacts_and_names() -> None:
    raw = "My name is Asha Patil, call 9876543210 or email asha@example.com, Aadhaar 1234 5678 9012."
    cleaned = scrub_pii(
        raw,
        known_names=["Asha Patil"],
        known_phones=["9876543210"],
        known_emails=["asha@example.com"],
    )
    assert "Asha Patil" not in cleaned
    assert "9876543210" not in cleaned
    assert "asha@example.com" not in cleaned
    assert "1234 5678 9012" not in cleaned


def test_trace_payload_redacts_pii_fields() -> None:
    safe = scrub_dict_for_trace(
        {
            "full_name": "Asha Patil",
            "phone": "9876543210",
            "complaint": "Call 9876543210 near CIDCO",
        }
    )
    assert safe["full_name"] == "[REDACTED]"
    assert safe["phone"] == "[REDACTED]"
    assert "9876543210" not in safe["complaint"]


def test_exif_gps_stripped_when_hide_identity_enabled() -> None:
    jpeg_bytes = _make_jpeg_with_gps()
    routine = process_uploaded_image(jpeg_bytes, "image/jpeg", strip_exif=False)
    assert routine.exif_stripped is False
    assert routine.exif_lat is not None and round(routine.exif_lat, 2) == 19.15

    sensitive = process_uploaded_image(jpeg_bytes, "image/jpeg", strip_exif=True)
    assert sensitive.exif_stripped is True
    assert sensitive.exif_lat is None
    assert sensitive.exif_lng is None
    # Verify output image bytes contain zero GPS EXIF
    reopened = Image.open(BytesIO(sensitive.data))
    lat, lng = extract_exif_gps(reopened)
    assert lat is None and lng is None


def test_gps_coarsened_to_taluka_centroid_when_identity_hiding() -> None:
    geo = resolve_location_with_privacy(
        taluka="Bhokar",
        locality="Bhokar Town",
        geo_lat=19.218999,
        geo_lng=77.676111,
        hide_identity=True,
    )
    assert geo.location_precision == "TALUKA_CENTROID"
    assert (geo.geo_lat, geo.geo_lng) == NANDED_TALUKA_CENTROIDS["Bhokar"]


def test_sensitive_notification_never_leaks_category_or_complaint() -> None:
    msg = build_safe_notification_body(
        grievance_id="GRV-2026-0009",
        status="In Review",
        identity_hiding=True,
        department_name="District Women Support Cell",
    )
    assert "Women" not in msg
    assert "harassment" not in msg.lower()
    assert "GRV-2026-0009" in msg
