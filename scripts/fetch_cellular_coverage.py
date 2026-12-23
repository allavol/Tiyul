#!/usr/bin/env python3
"""
fetch_cellular_coverage.py — $0 Official Israel Cellular Antenna Coverage Collector (F20)

Pulls real active cellular antenna records from Israel's open government portal
(data.gov.il — CKAN DataStore API, resource `8935c8e5-ec77-421f-af86-d970583195f8`,
published by the Ministry of Environmental Protection / Ministry of Communications).

Zero-Cost & Zero-Hallucination Guarantees:
- $0 cost, no API key, pure Python standard library.
- Converts official ITM (EPSG:2039) coordinates to WGS84 (lat, lng).
- Filters OUT indoor repeaters ("אתר זעיר פנימי") so mall/office antennas never
  falsely inflate outdoor trail reception estimates.
- Never fabricates dBm signal bars: assigns a conservative proximity tier
  ("good" / "partial" / "weak" / "unknown") strictly from distance to real
  registered outdoor macro antennas, always paired with a terrain disclaimer
  and official Ministry of Communications Ookla map link.
"""

from datetime import datetime, timezone
import json
import math
from pathlib import Path
import urllib.error
import urllib.request

ROOT_DIR = Path(__file__).resolve().parent.parent
ASSETS_PATH = ROOT_DIR / "assets_db.json"
OUTPUT_PATH = ROOT_DIR / "src" / "data" / "cellular_coverage.json"

RESOURCE_ID = "8935c8e5-ec77-421f-af86-d970583195f8"
CKAN_BASE_URL = "https://data.gov.il/api/3/action/datastore_search"
OFFICIAL_COVERAGE_MAP_URL = "https://israelmoc.cellmaps.com/?page=Map"
DATA_GOV_DATASET_URL = "https://data.gov.il/dataset/antennaactive"

HEADERS = {
    "User-Agent": "Mozilla/5.0 (compatible; TiyuliCellularCollector/1.0; https://github.com/allavol/Tiyul)"
}

# ITM (Israel TM Grid, EPSG:2039) on GRS80 ellipsoid
_GRS80_A = 6378137.0
_GRS80_F = 1.0 / 298.257222101
_GRS80_E2 = 2 * _GRS80_F - _GRS80_F * _GRS80_F
_GRS80_EP2 = _GRS80_E2 / (1.0 - _GRS80_E2)
_ITM_LAT0 = math.radians(31.73439361111111)
_ITM_LON0 = math.radians(35.20451694444444)
_ITM_K0 = 1.0000067
_ITM_FE = 219529.584
_ITM_FN = 626907.390

# Distance thresholds (km) for conservative outdoor trail proximity tier
GOOD_THRESHOLD_KM = 2.5
PARTIAL_THRESHOLD_KM = 5.5
CARRIER_SEARCH_RADIUS_KM = 5.0
ANTENNA_COUNT_RADIUS_KM = 3.0


def _meridional_arc(phi: float) -> float:
    e2 = _GRS80_E2
    e4 = e2 * e2
    e6 = e4 * e2
    return _GRS80_A * (
        (1.0 - e2 / 4.0 - 3.0 * e4 / 64.0 - 5.0 * e6 / 256.0) * phi
        - (3.0 * e2 / 8.0 + 3.0 * e4 / 32.0 + 45.0 * e6 / 1024.0) * math.sin(2.0 * phi)
        + (15.0 * e4 / 256.0 + 45.0 * e6 / 1024.0) * math.sin(4.0 * phi)
        - (35.0 * e6 / 3072.0) * math.sin(6.0 * phi)
    )


_ITM_M0 = _meridional_arc(_ITM_LAT0)


def itm_to_wgs84(x_itm: float, y_itm: float) -> tuple[float, float]:
    """Convert Israeli Transverse Mercator (EPSG:2039) coordinates to WGS84 (lat, lng)."""
    x = float(x_itm) - _ITM_FE
    y = float(y_itm) - _ITM_FN

    m = _ITM_M0 + y / _ITM_K0
    e1 = (1.0 - math.sqrt(1.0 - _GRS80_E2)) / (1.0 + math.sqrt(1.0 - _GRS80_E2))
    mu = m / (
        _GRS80_A
        * (
            1.0
            - _GRS80_E2 / 4.0
            - 3.0 * _GRS80_E2**2 / 64.0
            - 5.0 * _GRS80_E2**3 / 256.0
        )
    )

    phi1 = (
        mu
        + (3.0 * e1 / 2.0 - 27.0 * e1**3 / 32.0) * math.sin(2.0 * mu)
        + (21.0 * e1**2 / 16.0 - 55.0 * e1**4 / 32.0) * math.sin(4.0 * mu)
        + (151.0 * e1**3 / 96.0) * math.sin(6.0 * mu)
        + (1097.0 * e1**4 / 512.0) * math.sin(8.0 * mu)
    )

    sin_phi1 = math.sin(phi1)
    cos_phi1 = math.cos(phi1)
    tan_phi1 = math.tan(phi1)

    n1 = _GRS80_A / math.sqrt(1.0 - _GRS80_E2 * sin_phi1**2)
    t1 = tan_phi1**2
    c1 = _GRS80_EP2 * cos_phi1**2
    r1 = _GRS80_A * (1.0 - _GRS80_E2) / ((1.0 - _GRS80_E2 * sin_phi1**2) ** 1.5)
    d = x / (n1 * _ITM_K0)

    lat = phi1 - (n1 * tan_phi1 / r1) * (
        d**2 / 2.0
        - (5.0 + 3.0 * t1 + 10.0 * c1 - 4.0 * c1**2 - 9.0 * _GRS80_EP2) * d**4 / 24.0
        + (
            61.0
            + 90.0 * t1
            + 298.0 * c1
            + 45.0 * t1**2
            - 252.0 * _GRS80_EP2
            - 3.0 * c1**2
        )
        * d**6
        / 720.0
    )
    lon = _ITM_LON0 + (
        d
        - (1.0 + 2.0 * t1 + c1) * d**3 / 6.0
        + (5.0 - 2.0 * c1 + 28.0 * t1 - 3.0 * c1**2 + 8.0 * _GRS80_EP2 + 24.0 * t1**2)
        * d**5
        / 120.0
    ) / cos_phi1

    return round(math.degrees(lat), 5), round(math.degrees(lon), 5)


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Great-circle distance between two WGS84 points in kilometers."""
    r = 6371.0
    dlat = math.radians(lat2 - lat1)
    dlng = math.radians(lng2 - lng1)
    a = (
        math.sin(dlat / 2.0) ** 2
        + math.cos(math.radians(lat1))
        * math.cos(math.radians(lat2))
        * math.sin(dlng / 2.0) ** 2
    )
    return 2.0 * r * math.asin(math.sqrt(min(1.0, a)))


def is_valid_israel_coord(lat: float, lng: float) -> bool:
    return 29.0 <= lat <= 33.6 and 34.0 <= lng <= 36.2


def is_indoor_antenna(record: dict) -> bool:
    """Exclude indoor repeaters / micro-cells from outdoor trail coverage estimation."""
    site_type = str(record.get("סוג אתר") or "")
    return "פנימי" in site_type


def parse_techs(raw_tech: str) -> list[str]:
    """Extract normalized cellular generation labels (3G/4G/5G) from Hebrew text."""
    text = str(raw_tech or "")
    found = []
    if "5" in text:
        found.append("5G")
    if "4" in text or "LTE" in text.upper():
        found.append("4G")
    if "3" in text or "UMTS" in text.upper():
        found.append("3G")
    return found


def normalize_carrier(raw_carrier: str) -> str:
    """Keep clean official Israeli operator/infrastructure names."""
    name = str(raw_carrier or "").strip()
    if not name:
        return ""
    if "פלאפון" in name:
        return "פלאפון"
    if "סלקום" in name:
        return "סלקום"
    if "פרטנר" in name:
        return "פרטנר"
    if "PHI" in name.upper():
        return "PHI (פרטנר/הוט)"
    if "הוט" in name:
        return "הוט מובייל"
    if "גולן" in name:
        return "גולן טלקום"
    return name


def parse_outdoor_antennas(records: list[dict]) -> list[dict]:
    """Filter, normalize, and project government antenna records to WGS84."""
    outdoor = []
    for rec in records:
        if is_indoor_antenna(rec):
            continue
        x_val = rec.get("X_ITM")
        y_val = rec.get("Y_ITM")
        if x_val in (None, "") or y_val in (None, ""):
            continue
        try:
            lat, lng = itm_to_wgs84(float(x_val), float(y_val))
        except (ValueError, TypeError):
            continue
        if not is_valid_israel_coord(lat, lng):
            continue
        outdoor.append(
            {
                "lat": lat,
                "lng": lng,
                "carrier": normalize_carrier(rec.get("חברה")),
                "techs": parse_techs(rec.get("טכנולוגיית שידור")),
            }
        )
    return outdoor


def classify_tier(nearest_km: float | None) -> str:
    """Conservative proximity-based reception tier (never claims guaranteed dBm)."""
    if nearest_km is None or nearest_km > 50.0:
        return "unknown"
    if nearest_km <= GOOD_THRESHOLD_KM:
        return "good"
    if nearest_km <= PARTIAL_THRESHOLD_KM:
        return "partial"
    return "weak"


def compute_site_coverage(asset: dict, outdoor_antennas: list[dict]) -> dict:
    """Compute transparent proximity-based cellular coverage summary for one trail site."""
    lat = asset.get("lat")
    lng = asset.get("lng")
    if lat is None or lng is None or not outdoor_antennas:
        return {
            "level": "unknown",
            "nearest_km": None,
            "antennas_3km": 0,
            "carriers": [],
            "techs": [],
        }

    nearest_km = None
    antennas_3km = 0
    carriers = set()
    techs = set()

    for ant in outdoor_antennas:
        # Fast bounding box pre-filter (~0.1 deg ~ 11km)
        if abs(ant["lat"] - lat) > 0.25 or abs(ant["lng"] - lng) > 0.25:
            continue
        d = haversine_km(lat, lng, ant["lat"], ant["lng"])
        if nearest_km is None or d < nearest_km:
            nearest_km = d
        if d <= ANTENNA_COUNT_RADIUS_KM:
            antennas_3km += 1
        if d <= CARRIER_SEARCH_RADIUS_KM:
            if ant["carrier"]:
                carriers.add(ant["carrier"])
            techs.update(ant["techs"])

    # Fallback full scan only for very remote desert sites (>25km from nearest antenna)
    if nearest_km is None:
        for ant in outdoor_antennas:
            d = haversine_km(lat, lng, ant["lat"], ant["lng"])
            if nearest_km is None or d < nearest_km:
                nearest_km = d

    nearest_rounded = round(nearest_km, 2) if nearest_km is not None else None
    tech_order = [t for t in ("5G", "4G", "3G") if t in techs]

    return {
        "level": classify_tier(nearest_rounded),
        "nearest_km": nearest_rounded,
        "antennas_3km": antennas_3km,
        "carriers": sorted(carriers),
        "techs": tech_order,
    }


def fetch_all_antenna_records(limit: int = 1000, timeout: int = 20) -> list[dict]:
    """Fetch all active cellular antenna records from data.gov.il CKAN DataStore API."""
    records = []
    offset = 0
    total = None
    while total is None or offset < total:
        url = f"{CKAN_BASE_URL}?resource_id={RESOURCE_ID}&limit={limit}&offset={offset}"
        req = urllib.request.Request(url, headers=HEADERS)
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
        if not payload.get("success"):
            raise RuntimeError(f"data.gov.il API returned success=False at offset {offset}")
        result = payload["result"]
        batch = result.get("records", [])
        if total is None:
            total = int(result.get("total", 0))
        if not batch:
            break
        records.extend(batch)
        offset += len(batch)
    return records


def build_coverage_payload(
    assets: list[dict],
    raw_records: list[dict],
    now_iso: str | None = None,
) -> dict:
    outdoor = parse_outdoor_antennas(raw_records)
    sites_map = {}
    counts = {"good": 0, "partial": 0, "weak": 0, "unknown": 0}
    for asset in assets:
        site_id = str(asset["id"])
        summary = compute_site_coverage(asset, outdoor)
        sites_map[site_id] = summary
        counts[summary["level"]] += 1

    ts = now_iso or datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    return {
        "schema_version": 1,
        "fetched_at": ts,
        "source": {
            "name_he": "מאגר אנטנות סלולריות פעילות (data.gov.il)",
            "name_en": "Active Cellular Antennas Registry (data.gov.il)",
            "dataset_url": DATA_GOV_DATASET_URL,
            "official_map_url": OFFICIAL_COVERAGE_MAP_URL,
            "resource_id": RESOURCE_ID,
        },
        "stats": {
            "total_records_scanned": len(raw_records),
            "outdoor_antennas_used": len(outdoor),
            "sites_total": len(assets),
            "tiers": counts,
        },
        "methodology": {
            "good_max_km": GOOD_THRESHOLD_KM,
            "partial_max_km": PARTIAL_THRESHOLD_KM,
            "indoor_excluded": True,
        },
        "sites": sites_map,
    }


def main():
    assets = json.loads(ASSETS_PATH.read_text(encoding="utf-8"))
    print(f"Fetching active cellular antennas from data.gov.il ({RESOURCE_ID})...")
    raw_records = fetch_all_antenna_records()
    payload = build_coverage_payload(assets, raw_records)
    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_PATH.write_text(
        json.dumps(payload, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(
        f"Saved {OUTPUT_PATH} | scanned={payload['stats']['total_records_scanned']} "
        f"| outdoor={payload['stats']['outdoor_antennas_used']} "
        f"| tiers={payload['stats']['tiers']}"
    )


if __name__ == "__main__":
    main()
