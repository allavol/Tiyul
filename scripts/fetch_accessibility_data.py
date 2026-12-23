#!/usr/bin/env python3
"""
fetch_accessibility_data.py — $0 Open-Data Accessibility Collector (F21 / #39)

Probes official open data and queries OpenStreetMap Overpass API to collect
REAL, explicitly tagged accessibility metadata for Tiyuli's hiking sites.

Strict Zero-Hallucination & Epistemic Honesty Rules:
- NEVER infers `wheelchair` status from `stroller_accessible`!
- Standalone toilet/parking/cafe/shop `wheelchair=yes` tags NEVER mark a hiking
  trail as `wheelchair='yes'`; they populate `accessible_toilets` /
  `disabled_parking` separately.
- Missing explicit tags are stored honestly as `"unverified"`.
- Zero-cost ($0): pure Python stdlib, no API keys, no paid cloud services.

Data-source finding (verified 2026-12-23 against data.gov.il CKAN API):
- No official national structured dataset of INPA nature-reserve / national-park
  or hiking-trail wheelchair accessibility exists on data.gov.il (queries for
  `נגישות`, `שמורות טבע`, `גנים לאומיים`, `רשות הטבע`, `נגיש`, `נכים` return
  only enforcement orders, polling stations, Be'er Sheva / national sports
  facilities, and municipal CSVs outside scope).
- Primary structured source is OpenStreetMap Overpass API.

Output: src/data/accessibility_data.json
"""

from __future__ import annotations

from datetime import datetime, timezone
import json
import math
from pathlib import Path
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

ROOT = Path(__file__).resolve().parent.parent
ASSETS_PATH = ROOT / "assets_db.json"
OUTPUT_PATH = ROOT / "src" / "data" / "accessibility_data.json"

OVERPASS_ENDPOINTS = (
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://overpass.openstreetmap.fr/api/interpreter",
)

PROXIMITY_RADIUS_M = 600.0
BATCH_SIZE = 10
REQUEST_TIMEOUT_S = 25
USER_AGENT = "Tiyuli-Accessibility-Verifier/1.0 (+https://github.com/allavol/Tiyul; $0 open-data)"

# Tags indicating a site-level or trail-level element whose `wheelchair` tag
# genuinely describes the hiking site/trail rather than an isolated booth/shop.
SITE_LEVEL_TOURISM = frozenset(
    {"attraction", "viewpoint", "museum", "picnic_site", "theme_park", "zoo", "artwork"}
)
SITE_LEVEL_LEISURE = frozenset({"nature_reserve", "park", "garden", "picnic_site", "beach_resort"})
SITE_LEVEL_HIGHWAY = frozenset({"path", "footway", "pedestrian", "track", "steps", "bridleway"})
SITE_LEVEL_NATURAL = frozenset({"spring", "water", "beach", "waterfall", "cave_entrance"})
SITE_LEVEL_BOUNDARY = frozenset({"national_park", "protected_area"})

# Non-trail amenities whose `wheelchair` tag must NOT be promoted to trail access.
NON_TRAIL_AMENITIES = frozenset(
    {
        "toilets",
        "parking",
        "parking_space",
        "restaurant",
        "cafe",
        "fast_food",
        "bar",
        "pub",
        "atm",
        "bank",
        "fuel",
        "vending_machine",
        "shelter",
        "drinking_water",
        "bench",
        "waste_basket",
        "recycling",
        "pharmacy",
        "place_of_worship",
        "charging_station",
    }
)

VALID_SURFACES = frozenset(
    {
        "paved",
        "asphalt",
        "concrete",
        "paving_stones",
        "wood",
        "boardwalk",
        "gravel",
        "fine_gravel",
        "compacted",
        "dirt",
        "ground",
        "rock",
        "sand",
        "unpaved",
        "pebblestone",
        "grass",
        "mud",
        "cobblestone",
        "sett",
        "earth",
        "stone",
    }
)

VALID_WHEELCHAIR_VALUES = ("yes", "limited", "no", "unverified")


def haversine_m(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Return great-circle distance in meters between two WGS84 points."""
    r = 6371000.0
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlng = math.radians(lng2 - lng1)
    a = math.sin(dphi / 2.0) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlng / 2.0) ** 2
    return 2.0 * r * math.asin(min(1.0, math.sqrt(a)))


def normalize_wheelchair_tag(raw: str | None) -> str | None:
    """Normalize an explicit OSM `wheelchair=*` tag value, or None if unusable."""
    if raw is None:
        return None
    val = str(raw).strip().lower()
    if val in ("yes", "designated"):
        return "yes"
    if val == "limited":
        return "limited"
    if val == "no":
        return "no"
    return None


def element_coords(elem: dict) -> tuple[float, float] | None:
    """Extract representative (lat, lon) from an Overpass element."""
    if "lat" in elem and "lon" in elem:
        return float(elem["lat"]), float(elem["lon"])
    center = elem.get("center")
    if isinstance(center, dict) and "lat" in center and "lon" in center:
        return float(center["lat"]), float(center["lon"])
    return None


def is_site_or_trail_element(tags: dict) -> tuple[bool, int, str | None]:
    """
    Classify whether an OSM element represents the site/trail itself
    (eligible to supply `wheelchair`), rather than an isolated toilet/cafe/shop.

    Returns: (is_eligible, priority, descriptor)
    Higher priority means stronger match to the overall site (boundary/park >
    attraction/historic/natural > trail way).
    """
    amenity = (tags.get("amenity") or "").strip().lower()
    if amenity in NON_TRAIL_AMENITIES or tags.get("shop") or tags.get("public_transport"):
        return False, 0, None

    if tags.get("boundary") in SITE_LEVEL_BOUNDARY:
        return True, 3, f"boundary={tags['boundary']}"
    if tags.get("leisure") in SITE_LEVEL_LEISURE:
        return True, 3, f"leisure={tags['leisure']}"
    if tags.get("tourism") in SITE_LEVEL_TOURISM:
        return True, 2, f"tourism={tags['tourism']}"
    if tags.get("historic"):
        return True, 2, f"historic={tags['historic']}"
    if tags.get("natural") in SITE_LEVEL_NATURAL:
        return True, 2, f"natural={tags['natural']}"
    if tags.get("highway") in SITE_LEVEL_HIGHWAY:
        return True, 1, f"highway={tags['highway']}"

    return False, 0, None


def is_positive_capacity_disabled(raw: str | None) -> bool | None:
    """Parse `capacity:disabled` tag -> True if >0/yes, False if 0/no, else None."""
    if raw is None:
        return None
    val = str(raw).strip().lower()
    if val in ("yes", "true"):
        return True
    if val in ("no", "false", "0"):
        return False
    try:
        return int(val) > 0
    except ValueError:
        return None


def build_empty_site_entry() -> dict:
    """Honest default entry when no explicit OSM/gov tags are verified."""
    return {
        "wheelchair": "unverified",
        "disabled_parking": None,
        "accessible_toilets": None,
        "surface": [],
        "physical_hazards_for_dogs": [],
        "source": "none",
        "wheelchair_evidence": None,
    }


def evaluate_site_from_elements(
    site: dict,
    elements: list[dict],
    radius_m: float = PROXIMITY_RADIUS_M,
) -> dict:
    """
    Aggregate REAL OSM elements within `radius_m` of `site` into a strictly
    honest accessibility record. NEVER reads `site['stroller_accessible']`.
    """
    site_lat = float(site["lat"])
    site_lng = float(site["lng"])

    site_level_wc_votes: list[tuple[int, str, str, float]] = []  # (priority, value, descriptor, dist)
    disabled_parking: bool | None = None
    accessible_toilets: bool | None = None
    surfaces: set[str] = set()
    hazards: set[str] = set()
    matched_any_osm = False

    for elem in elements:
        tags = elem.get("tags") or {}
        if not tags:
            continue
        coords = element_coords(elem)
        if coords is None:
            continue
        dist = haversine_m(site_lat, site_lng, coords[0], coords[1])
        if dist > radius_m:
            continue

        # 1. Explicit wheelchair tag on eligible site/trail elements ONLY
        wc_norm = normalize_wheelchair_tag(tags.get("wheelchair"))
        if wc_norm is not None:
            eligible, priority, desc = is_site_or_trail_element(tags)
            if eligible and desc:
                elem_name = tags.get("name:he") or tags.get("name") or ""
                descriptor = f"{desc} ({elem_name})" if elem_name else desc
                site_level_wc_votes.append((priority, wc_norm, descriptor, dist))
                matched_any_osm = True

        # 2. Disabled parking (tracked separately from trail wheelchair access)
        amenity = (tags.get("amenity") or "").strip().lower()
        parking_tag = (tags.get("parking") or "").strip().lower()
        cap_disabled = is_positive_capacity_disabled(tags.get("capacity:disabled"))
        if cap_disabled is True or parking_tag == "disabled":
            disabled_parking = True
            matched_any_osm = True
        elif amenity == "parking" and normalize_wheelchair_tag(tags.get("wheelchair")) == "yes":
            disabled_parking = True
            matched_any_osm = True
        elif cap_disabled is False and disabled_parking is None:
            disabled_parking = False
            matched_any_osm = True

        # 3. Accessible toilets (tracked separately from trail wheelchair access)
        t_wc = normalize_wheelchair_tag(tags.get("toilets:wheelchair"))
        if t_wc == "yes" or (amenity == "toilets" and normalize_wheelchair_tag(tags.get("wheelchair")) == "yes"):
            accessible_toilets = True
            matched_any_osm = True
        elif (
            t_wc == "no"
            or (amenity == "toilets" and normalize_wheelchair_tag(tags.get("wheelchair")) == "no")
        ) and accessible_toilets is None:
            accessible_toilets = False
            matched_any_osm = True

        # 4. Observed path/trail surface tags
        hw = (tags.get("highway") or "").strip().lower()
        raw_surface = (tags.get("surface") or "").strip().lower()
        if hw in SITE_LEVEL_HIGHWAY and raw_surface:
            for part in raw_surface.replace(",", ";").split(";"):
                surf = part.strip()
                if surf in VALID_SURFACES:
                    surfaces.add(surf)
                    matched_any_osm = True

        # 5. Observed physical hazards relevant to service dogs
        if hw == "steps":
            hazards.add("steps")
            matched_any_osm = True
        if hw == "ladder" or (tags.get("ladder") or "").strip().lower() == "yes":
            hazards.add("ladder")
            matched_any_osm = True
        if tags.get("via_ferrata_scale") or (tags.get("sport") or "").strip().lower() == "via_ferrata":
            hazards.add("via_ferrata")
            matched_any_osm = True
        ford_val = (tags.get("ford") or "").strip().lower()
        if ford_val and ford_val != "no":
            hazards.add("ford")
            matched_any_osm = True
        if (tags.get("natural") or "").strip().lower() == "cliff":
            hazards.add("cliff")
            matched_any_osm = True

    # Resolve site-level `wheelchair` conservatively from highest-priority tier
    wheelchair = "unverified"
    wheelchair_evidence = None
    if site_level_wc_votes:
        max_prio = max(v[0] for v in site_level_wc_votes)
        top_votes = [v for v in site_level_wc_votes if v[0] == max_prio]
        unique_vals = {v[1] for v in top_votes}
        if "limited" in unique_vals or ("yes" in unique_vals and "no" in unique_vals):
            wheelchair = "limited"
        elif "yes" in unique_vals:
            wheelchair = "yes"
        elif "no" in unique_vals:
            wheelchair = "no"
        best = min(top_votes, key=lambda v: v[3])
        wheelchair_evidence = f"OSM {best[2]} @ {int(round(best[3]))}m"

    return {
        "wheelchair": wheelchair,
        "disabled_parking": disabled_parking,
        "accessible_toilets": accessible_toilets,
        "surface": sorted(surfaces),
        "physical_hazards_for_dogs": sorted(hazards),
        "source": "osm" if matched_any_osm else "none",
        "wheelchair_evidence": wheelchair_evidence,
    }


def build_overpass_query(batch: list[dict], radius_m: float = PROXIMITY_RADIUS_M) -> str:
    """Build a compact Overpass QL union query around a batch of sites."""
    r = int(radius_m)
    lines = [f"[out:json][timeout:35];", "("]
    for site in batch:
        lat = f"{float(site['lat']):.6f}"
        lng = f"{float(site['lng']):.6f}"
        lines.append(f'  nwr(around:{r},{lat},{lng})["wheelchair"];')
        lines.append(f'  nwr(around:{r},{lat},{lng})["capacity:disabled"];')
        lines.append(f'  nwr(around:{r},{lat},{lng})["parking"="disabled"];')
        lines.append(f'  nwr(around:{r},{lat},{lng})["toilets:wheelchair"];')
        lines.append(f'  way(around:{r},{lat},{lng})["highway"~"^(path|footway|pedestrian|track|steps)$"]["surface"];')
        lines.append(f'  way(around:{r},{lat},{lng})["highway"="steps"];')
        lines.append(f'  nwr(around:{r},{lat},{lng})["ladder"="yes"];')
        lines.append(f'  nwr(around:{r},{lat},{lng})["highway"="ladder"];')
        lines.append(f'  way(around:{r},{lat},{lng})["via_ferrata_scale"];')
        lines.append(f'  nwr(around:{r},{lat},{lng})["sport"="via_ferrata"];')
        lines.append(f'  nw(around:{r},{lat},{lng})["ford"];')
        lines.append(f'  nw(around:{r},{lat},{lng})["natural"="cliff"];')
    lines.append(");")
    lines.append("out center tags;")
    return "\n".join(lines)


def fetch_overpass_batch(query: str, batch_idx: int, total_batches: int) -> list[dict] | None:
    """POST an Overpass QL query with polite retries across fallback mirrors."""
    data = urllib.parse.urlencode({"data": query}).encode("utf-8")
    for attempt in range(len(OVERPASS_ENDPOINTS)):
        endpoint = OVERPASS_ENDPOINTS[(batch_idx + attempt) % len(OVERPASS_ENDPOINTS)]
        req = urllib.request.Request(
            endpoint,
            data=data,
            headers={
                "User-Agent": USER_AGENT,
                "Accept": "application/json",
                "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=REQUEST_TIMEOUT_S) as resp:
                payload = json.loads(resp.read().decode("utf-8"))
                elements = payload.get("elements", [])
                print(
                    f"[Batch {batch_idx + 1}/{total_batches}] OK via {urllib.parse.urlparse(endpoint).netloc}: "
                    f"{len(elements)} elements",
                    flush=True,
                )
                return elements
        except (urllib.error.HTTPError, urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
            wait_s = 3 * (attempt + 1)
            print(
                f"[Batch {batch_idx + 1}/{total_batches}] WARN {urllib.parse.urlparse(endpoint).netloc}: {exc} "
                f"(retry in {wait_s}s)",
                flush=True,
            )
            time.sleep(wait_s)
    print(f"[Batch {batch_idx + 1}/{total_batches}] FAILED across all mirrors — marking batch unverified", flush=True)
    return None


def build_accessibility_payload(
    assets: list[dict],
    site_elements_map: dict[str, list[dict]],
    *,
    now_iso: str | None = None,
    batches_succeeded: int = 0,
    batches_failed: int = 0,
) -> dict:
    """Build schema_version=1 payload for `src/data/accessibility_data.json`."""
    sites: dict[str, dict] = {}
    counts = {"yes": 0, "limited": 0, "no": 0, "unverified": 0}
    disabled_parking_count = 0
    accessible_toilets_count = 0
    with_surface_count = 0
    with_dog_hazards_count = 0
    with_any_osm_count = 0

    for asset in assets:
        sid = str(asset["id"])
        elements = site_elements_map.get(sid, [])
        entry = evaluate_site_from_elements(asset, elements) if elements else build_empty_site_entry()
        sites[sid] = entry
        counts[entry["wheelchair"]] += 1
        if entry["disabled_parking"] is True:
            disabled_parking_count += 1
        if entry["accessible_toilets"] is True:
            accessible_toilets_count += 1
        if entry["surface"]:
            with_surface_count += 1
        if entry["physical_hazards_for_dogs"]:
            with_dog_hazards_count += 1
        if entry["source"] != "none":
            with_any_osm_count += 1

    return {
        "schema_version": 1,
        "fetched_at": now_iso or datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "proximity_radius_m": int(PROXIMITY_RADIUS_M),
        "sources": {
            "osm": {
                "name": "OpenStreetMap Overpass API",
                "endpoints": list(OVERPASS_ENDPOINTS),
                "license": "ODbL 1.0",
            },
            "data_gov_il": {
                "checked": True,
                "nature_accessibility_layer_found": False,
                "note": (
                    "CKAN package_search probed for נגישות, שמורות טבע, גנים לאומיים, רשות הטבע — "
                    "no national structured trail/reserve wheelchair dataset exists; only enforcement "
                    "orders, polling stations, sports facilities, and municipal CSVs."
                ),
            },
            "official_verification_url": "https://www.parks.org.il/",
        },
        "stats": {
            "total_sites": len(assets),
            "wheelchair_yes": counts["yes"],
            "wheelchair_limited": counts["limited"],
            "wheelchair_no": counts["no"],
            "wheelchair_unverified": counts["unverified"],
            "disabled_parking_true": disabled_parking_count,
            "accessible_toilets_true": accessible_toilets_count,
            "sites_with_surface_tags": with_surface_count,
            "sites_with_dog_hazard_tags": with_dog_hazards_count,
            "sites_with_any_osm_tag": with_any_osm_count,
            "batches_succeeded": batches_succeeded,
            "batches_failed": batches_failed,
        },
        "sites": sites,
    }


def main(argv: list[str] | None = None) -> int:
    args = argv if argv is not None else sys.argv[1:]
    offline_mode = "--offline" in args

    if not ASSETS_PATH.exists():
        print(f"ERROR: {ASSETS_PATH} not found", file=sys.stderr)
        return 1

    assets = json.loads(ASSETS_PATH.read_text(encoding="utf-8"))
    print(f"Loaded {len(assets)} sites from {ASSETS_PATH.name}", flush=True)

    site_elements_map: dict[str, list[dict]] = {str(a["id"]): [] for a in assets}
    batches_succeeded = 0
    batches_failed = 0

    if offline_mode:
        print("Offline mode: emitting strictly honest 'unverified' baseline for all sites.", flush=True)
    else:
        batches = [assets[i : i + BATCH_SIZE] for i in range(0, len(assets), BATCH_SIZE)]
        for idx, batch in enumerate(batches):
            query = build_overpass_query(batch)
            elements = fetch_overpass_batch(query, idx, len(batches))
            if elements is None:
                batches_failed += 1
            else:
                batches_succeeded += 1
                for site in batch:
                    sid = str(site["id"])
                    site_elements_map[sid].extend(elements)
            if idx + 1 < len(batches):
                time.sleep(1.5)

    payload = build_accessibility_payload(
        assets,
        site_elements_map,
        batches_succeeded=batches_succeeded,
        batches_failed=batches_failed,
    )

    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_PATH.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"\nWrote {OUTPUT_PATH.relative_to(ROOT)}")
    print("Stats:", json.dumps(payload["stats"], ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
