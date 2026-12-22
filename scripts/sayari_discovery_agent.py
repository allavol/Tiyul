"""
sayari_discovery_agent.py — Agent Sayari (סיירי) Autonomous $0-Cost Site Discovery & Enrichment Engine

Discovers verified Israeli hiking sites, springs, nature reserves, viewpoints, and antiquities from:
  1. OpenStreetMap Overpass API (Authoritative OSM-NODE / OSM-WAY / OSM-REL IDs & coordinates)
  2. Wikidata SPARQL + Wikimedia Commons API (HE/EN labels, coordinates & free CC/PD photos)
  3. Public Israeli hiking directories (iNature / Tiuli) — strictly robots.txt-checked, factual
     metadata ONLY (name, region, length, difficulty, credit link), with MANDATORY coordinate &
     Authority ID cross-verification against OSM / Wikidata.

Enforces:
  - Strict $0 cost (Python stdlib only — zero paid APIs or LLMs)
  - Hard Sovereign-Israel Safe Geo-Fence (rejects Gaza, ALL West Bank Areas A/B/C, Jordan, Sinai,
    Lebanon, Syria, and military firing zones)
  - Persistent PR rejection memory (logs/discovery_blocklist.json)
  - Target cap of 300 sites total & configurable batch cap (default 15 new sites per PR)
  - Optional existing-site enrichment (--enrich-existing: Wikimedia photo_url + explicit difficulty)
  - Full Hebrew RTL Staging Report written to logs/discovery_staging_report.md
"""

import argparse
import datetime
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import urllib.robotparser
from typing import Any, Dict, List, Optional, Tuple

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if ROOT_DIR not in sys.path:
    sys.path.insert(0, ROOT_DIR)

from skills.evaluate_min_age import evaluate_min_age
from skills.ingest_verified_sites import (
    CANONICAL_REGION_GROUPS,
    clean_hebrew_name,
    name_similarity,
    verify_site_guardrails,
)

USER_AGENT = "TiyuliSayariBot/1.0 (+https://github.com/allavol/Tiyul; zero-cost open-data scout)"
DEFAULT_DB_PATH = os.path.join(ROOT_DIR, "assets_db.json")
DEFAULT_BLOCKLIST_PATH = os.path.join(ROOT_DIR, "logs", "discovery_blocklist.json")
DEFAULT_REPORT_PATH = os.path.join(ROOT_DIR, "logs", "discovery_staging_report.md")
TARGET_MAX_SITES = 300
POLITE_DELAY_SEC = 2.5

DIFFICULTY_BY_AGE = {
    0: "קל",
    4: "קל עד בינוני",
    7: "בינוני",
    10: "מאתגר",
}

REGION_LABELS_HE = {
    "north": "הגליל, הגולן והצפון",
    "haifa_carmel": "חיפה, הכרמל וחוף הכרמל",
    "center": "המרכז והשרון",
    "jerusalem": "הרי ירושלים ויהודה",
    "shephelah": "השפלה ושפלת יהודה",
    "south": "הנגב, הערבה והדרום",
}


def http_get_json(url: str, timeout: int = 25, headers: Optional[Dict[str, str]] = None) -> Optional[Any]:
    """Polite stdlib HTTP GET returning parsed JSON or None on network/HTTP error."""
    req_headers = {"User-Agent": USER_AGENT, "Accept": "application/json"}
    if headers:
        req_headers.update(headers)
    req = urllib.request.Request(url, headers=req_headers)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            if resp.status != 200:
                return None
            return json.loads(resp.read().decode("utf-8", errors="replace"))
    except Exception:
        return None


def http_post_json(url: str, data: bytes, timeout: int = 25) -> Optional[Any]:
    """Polite stdlib HTTP POST returning parsed JSON or None on error."""
    req = urllib.request.Request(
        url,
        data=data,
        headers={
            "User-Agent": USER_AGENT,
            "Accept": "application/json",
            "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            if resp.status != 200:
                return None
            return json.loads(resp.read().decode("utf-8", errors="replace"))
    except Exception:
        return None


def is_url_allowed_by_robots(url: str, user_agent: str = "TiyuliSayariBot") -> bool:
    """Strictly respects robots.txt before touching any public hiking directory."""
    parsed = urllib.parse.urlparse(url)
    robots_url = f"{parsed.scheme}://{parsed.netloc}/robots.txt"
    rp = urllib.robotparser.RobotFileParser()
    rp.set_url(robots_url)
    try:
        req = urllib.request.Request(robots_url, headers={"User-Agent": USER_AGENT})
        with urllib.request.urlopen(req, timeout=8) as resp:
            content = resp.read().decode("utf-8", errors="replace").splitlines()
            rp.parse(content)
        return rp.can_fetch(user_agent, url) and rp.can_fetch("*", url)
    except Exception:
        # Fail-closed on unreachable robots.txt for third-party sites
        return False


def verify_photo_url_live(url: str) -> bool:
    """Verifies a Wikimedia Commons photo URL responds HTTP 200 (HEAD request)."""
    if not url or not url.startswith("https://upload.wikimedia.org/"):
        return False
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT}, method="HEAD")
    try:
        with urllib.request.urlopen(req, timeout=8) as resp:
            return 200 <= resp.status < 300
    except Exception:
        return False


def classify_region_group(lat: float, lng: float, hint_text: str = "") -> str:
    """Maps Israeli sovereign coordinates + region hint to one of the 6 canonical region_group keys."""
    hint = (hint_text or "").lower()
    if any(k in hint for k in ("כרמל", "חיפה", "זכרון", "אלונה", "תנינים", "carmel", "haifa")):
        return "haifa_carmel"
    if any(k in hint for k in ("שפלה", "גוברין", "עמק האלה", "בריטניה", "בן שמן", "shephelah")):
        return "shephelah"
    if any(k in hint for k in ("ירושלים", "סטף", "שורק", "כסלון", "עין גדי", "מצדה", "jerusalem")):
        return "jerusalem"
    if any(k in hint for k in ("נגב", "מכתש", "ערבה", "אילת", "דרום", "negev", "arava", "eilat")):
        return "south"

    if lat < 31.30:
        return "south"
    if lat >= 32.56 and lng <= 35.12:
        return "haifa_carmel"
    if lat >= 32.42:
        return "north"
    if 31.66 <= lat <= 31.86 and lng >= 35.02:
        return "jerusalem"
    if 31.48 <= lat <= 31.95 and 34.72 <= lng < 35.04:
        return "shephelah"
    if lat < 31.50 and lng >= 35.25:
        return "jerusalem"
    return "center"


def infer_vulnerabilities(category: str, region_group: str, types_he: List[str]) -> List[str]:
    """Deterministic climate & terrain safety vulnerability tags."""
    joined = " ".join(types_he or [])
    vulns: List[str] = []
    if region_group == "south" or any(k in joined for k in ("מדבר", "מכתש", "קניון", "ערבה")):
        vulns.append("שיטפונות בזק")
        vulns.append("עומס חום")
    elif category == "water" or any(k in joined for k in ("מעיין", "נחל", "מפל", "בריכ")):
        vulns.append("החלקה בסלעים רטובים")
        vulns.append("עומס חום בקיץ")
    elif any(k in joined for k in ("יער", "חורש", "אורנים")):
        vulns.append("סכנת שריפות יער בקיץ")
    else:
        vulns.append("עומס חום בקיץ")
    return vulns


def infer_category_and_types(raw_tags: Dict[str, Any], name_he: str = "") -> Tuple[str, List[str], List[str]]:
    """Infers canonical Tiyuli category, Hebrew type tags, and English type tags."""
    blob = (name_he + " " + " ".join(f"{k}={v}" for k, v in (raw_tags or {}).items())).lower()
    if any(k in blob for k in ("spring", "waterfall", "stream", "מעיין", "עין ", "מפל", "נחל")):
        return "water", ["מים", "מעיין", "טבע"], ["Water", "Spring", "Nature"]
    if any(k in blob for k in ("castle", "archaeological", "ruins", "מבצר", "מצודה", "חורבת", "תל ", "עתיקות")):
        return "spni", ["עתיקות", "ארכיאולוגיה", "נוף"], ["Archaeology", "Heritage", "Scenic"]
    if any(k in blob for k in ("viewpoint", "מצפור", "תצפית", "פסגה")):
        return "spni", ["תצפית", "נוף פנורמי"], ["Viewpoint", "Scenic"]
    if any(k in blob for k in ("beach", "coast", "חוף", "ים")):
        return "coast", ["חוף וים", "טבע"], ["Coast", "Nature"]
    if any(k in blob for k in ("desert", "crater", "מכתש", "מדבר", "נגב")):
        return "desert", ["מדבר", "נוף"], ["Desert", "Scenic"]
    return "spni", ["שמורת טבע", "הליכה"], ["Nature Reserve", "Hiking"]


def normalize_candidate(raw: Dict[str, Any]) -> Dict[str, Any]:
    """Enriches a raw verified candidate into the full canonical assets_db.json schema."""
    lat = round(float(raw["lat"]), 5)
    lng = round(float(raw["lng"]), 5)
    name_he = str(raw.get("name") or "").strip()
    name_en = str(raw.get("name_en") or "").strip()
    region_group = raw.get("region_group")
    if region_group not in CANONICAL_REGION_GROUPS:
        region_group = classify_region_group(lat, lng, str(raw.get("region") or name_he))

    category, default_types_he, default_types_en = infer_category_and_types(raw.get("osm_tags") or {}, name_he)
    if raw.get("category") in ("water", "spni", "nature", "desert", "coast", "safe_haven"):
        category = raw["category"]
    types_he = raw.get("type") or default_types_he
    types_en = raw.get("type_en") or default_types_en
    vulnerabilities = raw.get("vulnerabilities") or infer_vulnerabilities(category, region_group, types_he)

    prelim = {
        "name": name_he,
        "type": types_he,
        "type_en": types_en,
        "stroller_accessible": bool(raw.get("stroller_accessible", False)),
        "vulnerabilities": vulnerabilities,
    }
    age_eval = evaluate_min_age(prelim)
    min_age = raw.get("min_age") if raw.get("min_age") in (0, 4, 7, 10) else age_eval["min_age"]
    stroller_accessible = bool(raw.get("stroller_accessible", min_age == 0))
    difficulty = raw.get("difficulty") or DIFFICULTY_BY_AGE.get(min_age, "קל עד בינוני")

    normalized = {
        "authority_id": raw.get("authority_id"),
        "name": name_he,
        "name_en": name_en,
        "org": raw.get("org") or "OpenStreetMap / Wikidata Open GIS",
        "region": raw.get("region") or REGION_LABELS_HE.get(region_group, "ישראל"),
        "region_group": region_group,
        "lat": lat,
        "lng": lng,
        "category": category,
        "type": types_he,
        "type_en": types_en,
        "min_age": min_age,
        "stroller_accessible": stroller_accessible,
        "difficulty": difficulty,
        "vulnerabilities": vulnerabilities,
        "source_url": raw.get("source_url") or f"https://www.openstreetmap.org/?mlat={lat}&mlon={lng}#map=15/{lat}/{lng}",
    }

    if raw.get("photo_url"):
        normalized["photo_url"] = raw["photo_url"]
    if raw.get("trail_length_km") is not None:
        normalized["trail_length_km"] = raw["trail_length_km"]
    if raw.get("entry_fee"):
        normalized["entry_fee"] = raw["entry_fee"]
    if raw.get("osm_tags"):
        normalized["osm_tags"] = raw["osm_tags"]
    if raw.get("discovery_source"):
        normalized["discovery_source"] = raw["discovery_source"]

    return normalized


# ── Collector A: OpenStreetMap Overpass API ($0) ─────────────────────────────────
def fetch_osm_candidates(limit: int = 40) -> List[Dict[str, Any]]:
    """Queries OpenStreetMap Overpass API for named Israeli springs, viewpoints, parks & castles."""
    query = """
    [out:json][timeout:25];
    (
      node["natural"="spring"]["name:he"]["name:en"](29.50,34.45,33.30,35.85);
      node["tourism"="viewpoint"]["name:he"]["name:en"](29.50,34.45,33.30,35.85);
      node["historic"="castle"]["name:he"]["name:en"](29.50,34.45,33.30,35.85);
      way["leisure"="nature_reserve"]["name:he"]["name:en"](29.50,34.45,33.30,35.85);
      node["waterway"="waterfall"]["name:he"]["name:en"](29.50,34.45,33.30,35.85);
    );
    out center 60;
    """
    payload = urllib.parse.urlencode({"data": query}).encode("utf-8")
    data = http_post_json("https://overpass-api.de/api/interpreter", payload, timeout=30)
    if not data or "elements" not in data:
        return []

    results: List[Dict[str, Any]] = []
    for el in data["elements"][:limit]:
        tags = el.get("tags") or {}
        name_he = (tags.get("name:he") or tags.get("name") or "").strip()
        name_en = (tags.get("name:en") or "").strip()
        lat = el.get("lat") or (el.get("center") or {}).get("lat")
        lng = el.get("lon") or (el.get("center") or {}).get("lon")
        if not (name_he and name_en and lat is not None and lng is not None):
            continue
        el_type = el.get("type", "node").upper()
        prefix = "OSM-NODE-" if el_type == "NODE" else "OSM-WAY-" if el_type == "WAY" else "OSM-REL-"
        el_id = el.get("id")
        osm_kind = el.get("type", "node")
        results.append({
            "authority_id": f"{prefix}{el_id}",
            "name": name_he,
            "name_en": name_en,
            "lat": float(lat),
            "lng": float(lng),
            "org": "OpenStreetMap Israel Community",
            "osm_tags": tags,
            "source_url": f"https://www.openstreetmap.org/{osm_kind}/{el_id}",
            "discovery_source": "OSM Overpass",
        })
    return results


# ── Collector B: Wikidata SPARQL + Wikimedia Commons ($0) ────────────────────────
def fetch_wikidata_candidates(limit: int = 40) -> List[Dict[str, Any]]:
    """Queries Wikidata SPARQL for Israeli nature reserves, national parks, springs & fortresses with P18 photos."""
    sparql = f"""
    SELECT ?item ?itemLabelHe ?itemLabelEn ?coord ?image WHERE {{
      ?item wdt:P17 wd:Q801 ;
            wdt:P625 ?coord .
      {{ ?item wdt:P31/wdt:P279* wd:Q179049 . }}
      UNION {{ ?item wdt:P31/wdt:P279* wd:Q46169 . }}
      UNION {{ ?item wdt:P31/wdt:P279* wd:Q124714 . }}
      UNION {{ ?item wdt:P31/wdt:P279* wd:Q23413 . }}
      ?item rdfs:label ?itemLabelHe . FILTER(LANG(?itemLabelHe) = "he")
      ?item rdfs:label ?itemLabelEn . FILTER(LANG(?itemLabelEn) = "en")
      OPTIONAL {{ ?item wdt:P18 ?image . }}
    }}
    LIMIT {int(limit)}
    """
    url = "https://query.wikidata.org/sparql?" + urllib.parse.urlencode({"query": sparql, "format": "json"})
    data = http_get_json(url, timeout=30)
    if not data:
        return []

    results: List[Dict[str, Any]] = []
    seen_qids = set()
    for row in (data.get("results") or {}).get("bindings", []):
        uri = (row.get("item") or {}).get("value", "")
        qid = uri.rsplit("/", 1)[-1]
        if not qid.startswith("Q") or qid in seen_qids:
            continue
        seen_qids.add(qid)

        coord_str = (row.get("coord") or {}).get("value", "")
        m = re.search(r"Point\(([-\d.]+)\s+([-\d.]+)\)", coord_str)
        if not m:
            continue
        lng, lat = float(m.group(1)), float(m.group(2))
        name_he = (row.get("itemLabelHe") or {}).get("value", "").strip()
        name_en = (row.get("itemLabelEn") or {}).get("value", "").strip()
        image_url = (row.get("image") or {}).get("value", "")
        photo_url = None
        if image_url:
            # Convert Special:FilePath to https Wikimedia URL
            photo_url = image_url.replace("http://", "https://")

        results.append({
            "authority_id": f"WIKIDATA-{qid}",
            "name": name_he,
            "name_en": name_en,
            "lat": lat,
            "lng": lng,
            "org": "Wikidata / Wikimedia Commons Open GIS",
            "photo_url": photo_url,
            "source_url": f"https://www.wikidata.org/wiki/{qid}",
            "discovery_source": "Wikidata SPARQL",
        })
    return results


# ── Collector C: Public Israeli Hiking Metadata + Mandatory OSM/Wikidata Cross-Check ─
def cross_verify_public_candidate(
    public_item: Dict[str, Any],
    authoritative_pool: List[Dict[str, Any]],
) -> Optional[Dict[str, Any]]:
    """
    Mandatory Cross-Verification Gate:
    A candidate from a public Israeli hiking directory (iNature / Tiuli) can NEVER enter
    assets_db.json on its own. It MUST match an authoritative OSM or Wikidata record to obtain
    verified coordinates and an Authority ID; factual metadata (difficulty, trail_length_km,
    credit source_url) is then merged cleanly without copying prose or copyrighted images.
    """
    pub_name = str(public_item.get("name") or "").strip()
    if not pub_name:
        return None

    pub_clean = clean_hebrew_name(pub_name)
    pub_tokens = set(pub_clean.split())
    for auth in authoritative_pool:
        auth_name = auth.get("name", "")
        sim = name_similarity(pub_name, auth_name)
        auth_tokens = set(clean_hebrew_name(auth_name).split())
        is_exact_subset = bool(pub_tokens and len(pub_clean) >= 4 and (pub_tokens.issubset(auth_tokens) or auth_tokens.issubset(pub_tokens)))
        if sim >= 0.75 or is_exact_subset:
            merged = dict(auth)
            if public_item.get("difficulty"):
                merged["difficulty"] = public_item["difficulty"]
            if public_item.get("trail_length_km") is not None:
                merged["trail_length_km"] = public_item["trail_length_km"]
            merged["discovery_source"] = f"{public_item.get('directory_name', 'Public Directory')} + {auth.get('discovery_source', 'OSM/Wikidata')}"
            return merged
    return None


def fetch_public_hiking_metadata(directory_urls: Optional[List[Tuple[str, str]]] = None) -> List[Dict[str, Any]]:
    """
    Fetches factual index metadata (site titles & links ONLY) from public Israeli hiking
    directories strictly when robots.txt explicitly allows crawling. Always polite (>=2.5s delay).
    Never copies article prose or third-party photos.
    """
    targets = directory_urls or [
        ("iNature", "https://inature.info/wiki/Category:%D7%A9%D7%9E%D7%95%D7%A8%D7%95%D7%AA_%D7%98%D7%91%D7%A2"),
    ]
    collected: List[Dict[str, Any]] = []
    for dir_name, url in targets:
        if not is_url_allowed_by_robots(url):
            continue
        time.sleep(POLITE_DELAY_SEC)
        try:
            req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(req, timeout=15) as resp:
                if resp.status != 200:
                    continue
                html = resp.read().decode("utf-8", errors="replace")
            # Extract factual MediaWiki category page titles only (no prose scraping)
            titles = re.findall(r'title="((?:שמורת טבע|גן לאומי|נחל|עין)[^"<>]{2,45})"', html)
            for title in list(dict.fromkeys(titles))[:25]:
                collected.append({
                    "name": title.strip(),
                    "directory_name": dir_name,
                    "credit_url": url,
                })
        except Exception:
            continue
    return collected


def enrich_existing_assets(
    existing_assets: List[Dict[str, Any]],
    wikidata_pool: List[Dict[str, Any]],
    verify_live_photos: bool = False,
) -> List[Dict[str, Any]]:
    """
    Safely enriches existing assets_db.json records with missing explicit `difficulty`
    and missing Wikimedia Commons `photo_url` without modifying verified coordinates or IDs.
    """
    enriched_log: List[Dict[str, Any]] = []
    for asset in existing_assets:
        changes: List[str] = []

        # 1. Fill missing explicit difficulty deterministically from min_age
        if not asset.get("difficulty"):
            min_age = asset.get("min_age", 4)
            asset["difficulty"] = DIFFICULTY_BY_AGE.get(min_age, "קל עד בינוני")
            changes.append(f"difficulty={asset['difficulty']}")

        # 2. Fill missing photo_url from Wikidata/Wikimedia Commons match
        if not asset.get("photo_url") and wikidata_pool:
            for wd in wikidata_pool:
                if wd.get("photo_url") and name_similarity(asset.get("name", ""), wd.get("name", "")) >= 0.80:
                    photo_ok = True if not verify_live_photos else verify_photo_url_live(wd["photo_url"])
                    if photo_ok:
                        asset["photo_url"] = wd["photo_url"]
                        changes.append("photo_url (Wikimedia)")
                        break

        if changes:
            enriched_log.append({
                "id": asset.get("id"),
                "name": asset.get("name"),
                "changes": changes,
            })
    return enriched_log


def load_blocklist(blocklist_path: str = DEFAULT_BLOCKLIST_PATH) -> Dict[str, Any]:
    if os.path.exists(blocklist_path):
        with open(blocklist_path, "r", encoding="utf-8") as f:
            return json.load(f)
    return {"blocked_authority_ids": [], "blocked_names": [], "blocked_keywords": []}


def run_sayari_pipeline(
    db_path: str = DEFAULT_DB_PATH,
    blocklist_path: str = DEFAULT_BLOCKLIST_PATH,
    report_path: str = DEFAULT_REPORT_PATH,
    max_batch: int = 15,
    target_cap: int = TARGET_MAX_SITES,
    enrich_existing: bool = True,
    dry_run: bool = False,
    candidate_pool: Optional[List[Dict[str, Any]]] = None,
    public_candidates: Optional[List[Dict[str, Any]]] = None,
    wikidata_pool_override: Optional[List[Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    """
    Executes Agent Sayari end-to-end:
      1. Loads assets_db.json & discovery_blocklist.json
      2. Enforces target cap (300) and per-PR batch limit (max_batch)
      3. Collects & cross-verifies candidates (or uses injected fixtures for offline tests)
      4. Runs strict Safe-Israel Geo-Fence (rejecting Areas A/B/C, Gaza, cross-border) & Deduplication
      5. Optionally enriches existing sites (difficulty + Wikimedia photo_url)
      6. Writes updated assets_db.json (unless dry_run) and Hebrew RTL staging report
    """
    with open(db_path, "r", encoding="utf-8") as f:
        existing_assets: List[Dict[str, Any]] = json.load(f)

    blocklist = load_blocklist(blocklist_path)
    initial_count = len(existing_assets)
    remaining_capacity = max(0, target_cap - initial_count)
    allowed_new = min(max_batch, remaining_capacity)

    accepted: List[Dict[str, Any]] = []
    rejected: List[Dict[str, Any]] = []

    # 1. Gather candidate pools (live or fixture-injected)
    if candidate_pool is not None:
        auth_candidates = list(candidate_pool)
        wd_pool = wikidata_pool_override if wikidata_pool_override is not None else [
            c for c in auth_candidates if str(c.get("authority_id", "")).startswith("WIKIDATA-")
        ]
        pub_items = list(public_candidates or [])
    else:
        osm_items = fetch_osm_candidates(limit=50)
        wd_pool = fetch_wikidata_candidates(limit=50)
        auth_candidates = wd_pool + osm_items
        pub_items = fetch_public_hiking_metadata()

    # 2. Cross-verify any public hiking directory items against authoritative pool
    cross_verified: List[Dict[str, Any]] = []
    for pub in pub_items:
        matched = cross_verify_public_candidate(pub, auth_candidates)
        if matched:
            cross_verified.append(matched)
        else:
            rejected.append({
                "name": pub.get("name", "לא ידוע"),
                "authority_id": "NONE",
                "source": pub.get("directory_name", "Public Directory"),
                "reasons": ["UNVERIFIED_COORDINATE: לא נמצאה התאמה מאומתת ב-OSM או ב-Wikidata"],
            })

    combined_candidates = cross_verified + auth_candidates
    seen_auth_ids = set()

    # 3. Validate and stage up to `allowed_new` new sites
    working_db = list(existing_assets)
    max_id = max((int(a.get("id", 0)) for a in working_db), default=900)

    if allowed_new > 0:
        for raw in combined_candidates:
            if len(accepted) >= allowed_new:
                break
            auth_id = str(raw.get("authority_id") or "")
            if auth_id and auth_id in seen_auth_ids:
                continue
            if auth_id:
                seen_auth_ids.add(auth_id)

            if raw.get("lat") is None or raw.get("lng") is None:
                rejected.append({
                    "name": raw.get("name", "לא ידוע"),
                    "authority_id": auth_id or "NONE",
                    "source": raw.get("discovery_source", "Unknown"),
                    "reasons": ["Missing geospatial latitude/longitude coordinates"],
                })
                continue

            normalized = normalize_candidate(raw)
            is_valid, reasons, _ = verify_site_guardrails(
                normalized,
                working_db,
                blocklist=blocklist,
                require_enriched_schema=True,
            )

            if not is_valid:
                rejected.append({
                    "name": normalized.get("name") or raw.get("name", "לא ידוע"),
                    "authority_id": normalized.get("authority_id") or "NONE",
                    "source": normalized.get("discovery_source", "Unknown"),
                    "reasons": reasons,
                })
                continue

            max_id += 1
            clean_record = {k: v for k, v in normalized.items() if k not in ("osm_tags", "discovery_source")}
            clean_record["id"] = max_id
            working_db.append(clean_record)
            accepted.append({
                **clean_record,
                "discovery_source": normalized.get("discovery_source", "Open GIS"),
            })

    # 4. Optional enrichment of existing sites
    enriched_existing: List[Dict[str, Any]] = []
    if enrich_existing:
        enriched_existing = enrich_existing_assets(working_db[:initial_count], wd_pool, verify_live_photos=False)

    # 5. Persist updated assets_db.json (unless dry_run)
    db_modified = (len(accepted) > 0 or len(enriched_existing) > 0)
    if not dry_run and db_modified:
        with open(db_path, "w", encoding="utf-8") as f:
            json.dump(working_db, f, ensure_ascii=False, indent=2)

    summary = {
        "timestamp": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "dry_run": dry_run,
        "initial_count": initial_count,
        "final_count": len(working_db),
        "target_cap": target_cap,
        "cap_reached": len(working_db) >= target_cap,
        "accepted_count": len(accepted),
        "rejected_count": len(rejected),
        "enriched_existing_count": len(enriched_existing),
        "accepted": accepted,
        "rejected": rejected,
        "enriched_existing": enriched_existing,
    }

    # 6. Write Hebrew RTL Staging Report
    if report_path:
        os.makedirs(os.path.dirname(report_path), exist_ok=True)
        with open(report_path, "w", encoding="utf-8") as f:
            f.write(format_staging_report(summary))

    return summary


def format_staging_report(summary: Dict[str, Any]) -> str:
    """Formats a clear Hebrew RTL Markdown Staging Report suitable for PR body review."""
    lines = [
        '<div dir="rtl">',
        "",
        "# 🧭 דוח גילוי והעשרת אתרים — סוכן סיירי (`sayari`)",
        "",
        f"- **זמן ריצה (UTC):** `{summary['timestamp']}`",
        f"- **מצב ריצה:** `{'Dry-Run (ללא כתיבה)' if summary['dry_run'] else 'Staging Update'}`",
        f"- **מאגר אתרים:** `{summary['initial_count']}` ⬅️ **`{summary['final_count']}`** (יעד מקסימלי: `{summary['target_cap']}`)",
        f"- **אתרים חדשים שאומתו:** `{summary['accepted_count']}` | **אתרים קיימים שהועשרו:** `{summary['enriched_existing_count']}` | **מועמדים שנדחו בשערי אבטחה:** `{summary['rejected_count']}`",
        "- **גיאו-פנס פעיל:** שטח ישראל הריבוני בלבד — **דחייה מוחלטת של עזה, כל שטחי A/B/C (יו\"ש), שטחי אש ויעדי חו\"ל**.",
        "",
        "---",
        "",
        "## ✅ אתרים חדשים שאומתו ונוספו ל-Staging",
        "",
    ]

    if summary["accepted"]:
        lines.extend([
            "| ID | שם בעברית | English Name | אזור | גיל / קושי | תמונה | מקור ומפה |",
            "|---|---|---|---|---|---|---|",
        ])
        for s in summary["accepted"]:
            osm_link = f"https://www.openstreetmap.org/?mlat={s['lat']}&mlon={s['lng']}#map=15/{s['lat']}/{s['lng']}"
            photo_badge = "🖼️ Wikimedia" if s.get("photo_url") else "🎨 Hero אזורי"
            lines.append(
                f"| `{s['id']}` | **{s['name']}** | {s['name_en']} | `{s['region_group']}` | {s['min_age']}+ ({s['difficulty']}) | {photo_badge} | [{s['authority_id']}]({osm_link}) |"
            )
    else:
        lines.append("_לא נוספו אתרים חדשים בריצה זו (המאגר הגיע לתקרה או שלא נמצאו מועמדים חדשים מעבר לקיים)._")

    lines.extend(["", "## 🖼️ אתרים קיימים שהועשרו (קושי / תמונת Wikimedia)", ""])
    if summary["enriched_existing"]:
        lines.append(f"הועשרו **{len(summary['enriched_existing'])}** אתרים קיימים (ללא שינוי קואורדינטות או מזהים):")
        lines.append("")
        for item in summary["enriched_existing"][:25]:
            lines.append(f"- `{item['id']}` **{item['name']}** — {', '.join(item['changes'])}")
        if len(summary["enriched_existing"]) > 25:
            lines.append(f"- _...ועוד {len(summary['enriched_existing']) - 25} אתרים נוספים._")
    else:
        lines.append("_אין העשרות חדשות לאתרים קיימים בריצה זו._")

    lines.extend(["", "## 🚫 מועמדים שנדחו בשערי האבטחה והדה-דופליקציה", ""])
    if summary["rejected"]:
        lines.extend([
            "| מועמד | מזהה | מקור | סיבת דחייה |",
            "|---|---|---|---|",
        ])
        for r in summary["rejected"][:30]:
            reason_str = "; ".join(r.get("reasons", []))
            lines.append(f"| {r.get('name')} | `{r.get('authority_id')}` | {r.get('source')} | {reason_str} |")
    else:
        lines.append("_לא נדחו מועמדים בריצה זו._")

    lines.extend([
        "",
        "---",
        "💡 **פסלת אתר מסוים ב-PR?** הוסיפי את ה-`authority_id` או השם שלו לקובץ `logs/discovery_blocklist.json` כדי שסיירי לא יציע אותו שוב לעולם.",
        "",
        "</div>",
    ])
    return "\n".join(lines)


def main():
    if sys.platform == "win32":
        try:
            sys.stdout.reconfigure(encoding="utf-8")
        except AttributeError:
            pass

    parser = argparse.ArgumentParser(description="Agent Sayari (סיירי) — $0 Israeli Hiking Site Discovery & Enrichment")
    parser.add_argument("--max-batch", type=int, default=15, help="Max new verified sites to add per run (default: 15)")
    parser.add_argument("--target-cap", type=int, default=TARGET_MAX_SITES, help="Total database site cap (default: 300)")
    parser.add_argument("--enrich-existing", action="store_true", help="Also enrich existing sites with difficulty/Wikimedia photos")
    parser.add_argument("--dry-run", action="store_true", help="Run full verification without writing to assets_db.json")
    args = parser.parse_args()

    summary = run_sayari_pipeline(
        max_batch=args.max_batch,
        target_cap=args.target_cap,
        enrich_existing=args.enrich_existing,
        dry_run=args.dry_run,
    )

    print("==============================================================")
    print(f"🧭 AGENT SAYARI SUMMARY: {summary['initial_count']} -> {summary['final_count']} / {summary['target_cap']} sites")
    print(f"   Accepted: {summary['accepted_count']} | Enriched Existing: {summary['enriched_existing_count']} | Rejected: {summary['rejected_count']}")
    print(f"   Report: {DEFAULT_REPORT_PATH}")
    print("==============================================================")


if __name__ == "__main__":
    main()
