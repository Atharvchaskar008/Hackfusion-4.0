"""Nanded 16-taluka geospatial resolver and privacy-tiered coordinate coarsener."""

from __future__ import annotations

from dataclasses import dataclass
import math

NANDED_TALUKA_CENTROIDS: dict[str, tuple[float, float]] = {
    "Nanded": (19.1383, 77.3210),
    "Ardhapur": (19.2886, 77.3819),
    "Mudkhed": (19.1674, 77.5150),
    "Bhokar": (19.2175, 77.6744),
    "Biloli": (18.7717, 77.7279),
    "Degloor": (18.5484, 77.5734),
    "Kandhar": (18.8806, 77.1945),
    "Loha": (18.9531, 77.1101),
    "Naigaon": (18.8592, 77.5030),
    "Hadgaon": (19.4937, 77.6650),
    "Kinwat": (19.6317, 78.2036),
    "Mahur": (19.8325, 77.9163),
    "Dharmabad": (18.8981, 77.8481),
    "Umri": (19.0487, 77.6908),
    "Himayatnagar": (19.3738, 77.9598),
    "Mukhed": (18.7042, 77.3672),
}

_CANONICAL_BY_LOWER = {k.lower(): k for k in NANDED_TALUKA_CENTROIDS}


@dataclass(frozen=True)
class ResolvedGeo:
    """Resolved location metadata respecting identity_hiding precision rules."""

    taluka: str
    locality: str
    geo_lat: float | None
    geo_lng: float | None
    location_precision: str  # "EXACT_CIVIC" or "TALUKA_CENTROID"


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Compute great-circle distance in kilometers between two GPS points."""
    r = 6371.0
    p1 = math.radians(lat1)
    p2 = math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def normalize_taluka(taluka: str | None) -> str | None:
    """Match a taluka name case-insensitively against the 16 Nanded talukas."""
    if not taluka:
        return None
    cleaned = taluka.strip().lower()
    if cleaned in _CANONICAL_BY_LOWER:
        return _CANONICAL_BY_LOWER[cleaned]
    for lower_name, canonical in _CANONICAL_BY_LOWER.items():
        if lower_name in cleaned:
            return canonical
    return None


def nearest_taluka(lat: float, lng: float) -> str:
    """Return the closest Nanded taluka centroid for a GPS coordinate pair."""
    best_name = "Nanded"
    best_dist = float("inf")
    for name, (clat, clng) in NANDED_TALUKA_CENTROIDS.items():
        d = haversine_km(lat, lng, clat, clng)
        if d < best_dist:
            best_dist = d
            best_name = name
    return best_name


def resolve_location_with_privacy(
    *,
    taluka: str | None,
    locality: str | None,
    geo_lat: float | None,
    geo_lng: float | None,
    hide_identity: bool,
) -> ResolvedGeo:
    """Resolve taluka/locality and coarsen exact GPS when identity_hiding is enabled."""
    canonical_taluka = normalize_taluka(taluka)
    if not canonical_taluka and geo_lat is not None and geo_lng is not None:
        canonical_taluka = nearest_taluka(geo_lat, geo_lng)
    if not canonical_taluka:
        canonical_taluka = "Nanded"

    clean_locality = (locality or "").strip() or f"{canonical_taluka} Town"
    centroid_lat, centroid_lng = NANDED_TALUKA_CENTROIDS[canonical_taluka]

    if hide_identity:
        # Privacy invariant: never publish precise complainant GPS for sensitive/anonymous reports
        return ResolvedGeo(
            taluka=canonical_taluka,
            locality=clean_locality,
            geo_lat=centroid_lat,
            geo_lng=centroid_lng,
            location_precision="TALUKA_CENTROID",
        )

    if geo_lat is not None and geo_lng is not None:
        return ResolvedGeo(
            taluka=canonical_taluka,
            locality=clean_locality,
            geo_lat=round(float(geo_lat), 6),
            geo_lng=round(float(geo_lng), 6),
            location_precision="EXACT_CIVIC",
        )

    return ResolvedGeo(
        taluka=canonical_taluka,
        locality=clean_locality,
        geo_lat=centroid_lat,
        geo_lng=centroid_lng,
        location_precision="TALUKA_CENTROID",
    )
