"""
scripts/verify_real_sites.py — Bodki Full Real-Site Authenticity Auditor ($0 Cost)

Verifies that EVERY site in assets_db.json is a genuinely real, existing Israeli hiking site:
  1. Schema & Authority ID integrity (unique ID, valid authority_id, valid lat/lng, no dupes <150m)
  2. Strict Sovereign-Israel Geo-Fence (reuses check_safe_israel_geofence: NO Gaza,
     NO West Bank Areas A/B/C, NO firing zones, NO cross-border sites)
  3. External Existence Proof ($0 Open Sources):
       - src/data/official_urls.json (exact INPA / KKL / SPNI / IAA / Ramat HaNadiv page OR Wikipedia)
       - Live OpenStreetMap Nominatim search & reverse check for sites missing official_urls.json
       - Live Hebrew Wikipedia geosearch (<= 2.5km radius) fallback
  4. Photo URL check (present & valid HTTPS URL)

Usage:
  python scripts/verify_real_sites.py             # Full live audit of all 129 sites
  python scripts/verify_real_sites.py --quick     # Fast offline geo-fence/schema + 10 live samples
"""

import argparse
import json
import math
import os
import re
import ssl
import sys
import time
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from skills.ingest_verified_sites import check_safe_israel_geofence

ASSETS_PATH = ROOT / "assets_db.json"
OFFICIAL_URLS_PATH = ROOT / "src" / "data" / "official_urls.json"
BLOCKLIST_PATH = ROOT / "logs" / "discovery_blocklist.json"
OUT_MD = ROOT / "logs" / "SITE_AUTHENTICITY_REPORT.md"
OUT_JSON = ROOT / "logs" / "site_authenticity_report.json"

CTX = ssl.create_default_context()
HEADERS = {
    "User-Agent": "TiyuliBodkiSiteAuditor/1.0 (+https://github.com/allavol/Tiyul; open-source QA)"
}


def haversine_km(lat1, lng1, lat2, lng2):
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return r * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def fetch_json(url, timeout=15):
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=timeout, context=CTX) as resp:
        return json.loads(resp.read().decode("utf-8-sig", errors="replace"))


def clean_query(name):
    q = re.sub(r"\([^)]*\)", " ", str(name or ""))
    q = q.split(" - ")[0].strip()
    for p in ["שמורת טבע ", "גן לאומי ", "שביל ", "דרך נוף ", "חניון לילה ", "פארק ", "טיילת "]:
        if q.startswith(p):
            q = q[len(p):].strip()
    return q


def verify_via_nominatim(asset):
    lat, lng = float(asset["lat"]), float(asset["lng"])
    q = clean_query(asset["name"])
    # Search bounded loosely around the site (±0.15 deg ~15km)
    left, right = lng - 0.18, lng + 0.18
    top, bottom = lat + 0.18, lat - 0.18
    url = (
        "https://nominatim.openstreetmap.org/search?format=json&limit=3"
        f"&accept-language=he,en&viewbox={left},{top},{right},{bottom}&bounded=1&q="
        + urllib.parse.quote(q)
    )
    try:
        hits = fetch_json(url, timeout=12)
        if isinstance(hits, list) and hits:
            h = hits[0]
            hlat, hlng = float(h["lat"]), float(h["lon"])
            dist = haversine_km(lat, lng, hlat, hlng)
            if dist <= 6.0:
                return {
                    "ok": True,
                    "source": "osm_nominatim",
                    "matched_name": h.get("display_name", "")[:80],
                    "distance_km": round(dist, 2),
                }
    except Exception:
        pass
    return None


def verify_via_wiki_geosearch(asset):
    lat, lng = float(asset["lat"]), float(asset["lng"])
    url = (
        "https://he.wikipedia.org/w/api.php?action=query&list=geosearch"
        f"&gscoord={lat}|{lng}&gsradius=2500&gslimit=5&format=json"
    )
    try:
        data = fetch_json(url, timeout=12)
        hits = data.get("query", {}).get("geosearch", [])
        if hits:
            q_toks = {t for t in clean_query(asset["name"]).split() if len(t) >= 2}
            for h in hits:
                title = h.get("title", "")
                if any(tok in title for tok in q_toks):
                    return {
                        "ok": True,
                        "source": "he_wiki_geosearch",
                        "matched_name": title,
                        "distance_km": round(float(h.get("dist", 0)) / 1000.0, 2),
                    }
            # Fallback: return nearest named place even if token differs (marked as nearby context)
            h0 = hits[0]
            return {
                "ok": False,
                "source": "he_wiki_nearby_only",
                "matched_name": h0.get("title", ""),
                "distance_km": round(float(h0.get("dist", 0)) / 1000.0, 2),
            }
    except Exception:
        pass
    return None


def verify_reverse_osm(asset):
    lat, lng = float(asset["lat"]), float(asset["lng"])
    url = f"https://nominatim.openstreetmap.org/reverse?format=json&lat={lat}&lon={lng}&zoom=16&accept-language=he,en"
    try:
        data = fetch_json(url, timeout=12)
        if data and not data.get("error"):
            addr = data.get("address", {})
            cc = str(addr.get("country_code", "")).lower()
            name = data.get("name") or data.get("display_name", "")[:80]
            return {"country_code": cc, "name": name, "osm_type": data.get("osm_type"), "osm_id": data.get("osm_id")}
    except Exception:
        pass
    return None


def main():
    parser = argparse.ArgumentParser(description="Bodki Real-Site Authenticity Auditor")
    parser.add_argument("--quick", action="store_true", help="Fast audit: all geo-fences + schema + up to 5 live checks")
    args = parser.parse_args()

    assets = json.loads(ASSETS_PATH.read_text(encoding="utf-8"))
    official_data = json.loads(OFFICIAL_URLS_PATH.read_text(encoding="utf-8")) if OFFICIAL_URLS_PATH.exists() else {}
    official_sites = official_data.get("sites", {})
    blocklist = json.loads(BLOCKLIST_PATH.read_text(encoding="utf-8")) if BLOCKLIST_PATH.exists() else {}

    seen_ids = set()
    dup_ids = []
    near_dupes = []
    results = []
    counts = {
        "VERIFIED_OFFICIAL": 0,
        "VERIFIED_WIKI": 0,
        "VERIFIED_OSM_GEO": 0,
        "FLAGGED_GEOFENCE": 0,
        "FLAGGED_INVALID": 0,
        "UNVERIFIED_NEEDS_REVIEW": 0,
    }
    missing_photos = []
    live_checks_done = 0

    # Near-duplicate pairwise check (<150m)
    for i in range(len(assets)):
        for j in range(i + 1, len(assets)):
            a, b = assets[i], assets[j]
            try:
                d = haversine_km(float(a["lat"]), float(a["lng"]), float(b["lat"]), float(b["lng"]))
                if d < 0.15:
                    near_dupes.append((a["id"], a["name"], b["id"], b["name"], round(d * 1000)))
            except Exception:
                pass

    for asset in assets:
        aid = asset.get("id")
        name = asset.get("name", "")
        lat = asset.get("lat")
        lng = asset.get("lng")
        auth_id = asset.get("authority_id")
        photo = asset.get("photo_url")

        issues = []
        if aid in seen_ids:
            dup_ids.append(aid)
            issues.append("Duplicate ID")
        seen_ids.add(aid)

        if not isinstance(lat, (int, float)) or not isinstance(lng, (int, float)):
            counts["FLAGGED_INVALID"] += 1
            results.append({"id": aid, "name": name, "status": "FLAGGED_INVALID", "reason": "Missing/invalid coordinates"})
            continue

        if not auth_id:
            issues.append("Missing authority_id")

        if not photo or not str(photo).startswith("https://"):
            missing_photos.append((aid, name))

        # 1. Sovereign Geo-Fence Check (NO Gaza, NO West Bank A/B/C, NO firing zones, NO cross-border)
        geo_ok, geo_reasons = check_safe_israel_geofence(float(lat), float(lng), asset, blocklist)
        if not geo_ok:
            counts["FLAGGED_GEOFENCE"] += 1
            results.append({
                "id": aid,
                "name": name,
                "authority_id": auth_id,
                "lat": lat,
                "lng": lng,
                "status": "FLAGGED_GEOFENCE",
                "reasons": geo_reasons,
            })
            continue

        # 2. Official Authority URL / Wikipedia match from verified src/data/official_urls.json
        off = official_sites.get(str(aid))
        if off and off.get("source_type") == "official":
            counts["VERIFIED_OFFICIAL"] += 1
            results.append({
                "id": aid,
                "name": name,
                "authority_id": auth_id,
                "status": "VERIFIED_OFFICIAL",
                "proof": off.get("url"),
                "authority": off.get("authority"),
                "issues": issues,
            })
            continue

        if off and off.get("source_type") == "wikipedia":
            counts["VERIFIED_WIKI"] += 1
            results.append({
                "id": aid,
                "name": name,
                "authority_id": auth_id,
                "status": "VERIFIED_WIKI",
                "proof": off.get("url"),
                "issues": issues,
            })
            continue

        # 3. Live OSM Nominatim + Hebrew Wikipedia Geosearch verification
        if args.quick and live_checks_done >= 5:
            counts["UNVERIFIED_NEEDS_REVIEW"] += 1
            results.append({
                "id": aid,
                "name": name,
                "authority_id": auth_id,
                "lat": lat,
                "lng": lng,
                "status": "UNVERIFIED_NEEDS_REVIEW",
                "reason": "Skipped in --quick mode (no official_urls.json entry)",
            })
            continue

        live_checks_done += 1
        nom = verify_via_nominatim(asset)
        time.sleep(1.05)  # Respect Nominatim 1 req/sec policy
        if nom and nom["ok"]:
            counts["VERIFIED_OSM_GEO"] += 1
            results.append({
                "id": aid,
                "name": name,
                "authority_id": auth_id,
                "status": "VERIFIED_OSM_GEO",
                "proof": f"OSM ({nom['distance_km']} km): {nom['matched_name']}",
                "issues": issues,
            })
            continue

        wg = verify_via_wiki_geosearch(asset)
        time.sleep(0.15)
        if wg and wg["ok"]:
            counts["VERIFIED_WIKI"] += 1
            results.append({
                "id": aid,
                "name": name,
                "authority_id": auth_id,
                "status": "VERIFIED_WIKI",
                "proof": f"Wiki geosearch ({wg['distance_km']} km): {wg['matched_name']}",
                "issues": issues,
            })
            continue

        rev = verify_reverse_osm(asset)
        time.sleep(1.05)
        # If reverse OSM confirms valid Israel land + named feature exists near site
        reason = "No exact name match in Wikipedia/Nominatim"
        if rev:
            cc = rev.get("country_code")
            if cc and cc not in ("il", ""):
                counts["FLAGGED_GEOFENCE"] += 1
                results.append({
                    "id": aid,
                    "name": name,
                    "authority_id": auth_id,
                    "lat": lat,
                    "lng": lng,
                    "status": "FLAGGED_GEOFENCE",
                    "reasons": [f"OSM reverse geocoding country_code='{cc}' ({rev.get('name')})"],
                })
                continue
            reason = f"Reverse OSM (cc={cc}): {rev.get('name')}"
        if wg and wg.get("matched_name"):
            reason += f" | Nearby Wiki ({wg['distance_km']} km): {wg['matched_name']}"

        counts["UNVERIFIED_NEEDS_REVIEW"] += 1
        results.append({
            "id": aid,
            "name": name,
            "authority_id": auth_id,
            "lat": lat,
            "lng": lng,
            "status": "UNVERIFIED_NEEDS_REVIEW",
            "reason": reason,
            "issues": issues,
        })

    verified_total = counts["VERIFIED_OFFICIAL"] + counts["VERIFIED_WIKI"] + counts["VERIFIED_OSM_GEO"]
    flagged_geo = [r for r in results if r["status"] == "FLAGGED_GEOFENCE"]
    unverified = [r for r in results if r["status"] == "UNVERIFIED_NEEDS_REVIEW"]

    payload = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "mode": "quick" if args.quick else "full",
        "total_assets": len(assets),
        "verified_total": verified_total,
        "counts": counts,
        "duplicate_ids": dup_ids,
        "near_duplicates_under_150m": near_dupes,
        "missing_photos": missing_photos,
        "results": results,
    }
    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUT_JSON.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")

    lines = [
        '<div dir="rtl">',
        "",
        "# דוח אימות אמיתיות כל אתרי Tiyuli (בודקי / סיירי)",
        "",
        f"- **תאריך ריצה:** `{payload['generated_at']}`",
        f"- **מצב ריצה:** `{payload['mode']}`",
        f"- **סה\"כ אתרים במאגר:** `{len(assets)}`",
        f"- **מאומתים חיצונית:** **`{verified_total}/{len(assets)}` ({round(100 * verified_total / max(1, len(assets)))}%)**",
        f"  - דף רשות רשמי מדויק (`VERIFIED_OFFICIAL`): `{counts['VERIFIED_OFFICIAL']}`",
        f"  - ויקיפדיה העברית (`VERIFIED_WIKI`): `{counts['VERIFIED_WIKI']}`",
        f"  - OpenStreetMap מאומת ליד הקואורדינטות (`VERIFIED_OSM_GEO`): `{counts['VERIFIED_OSM_GEO']}`",
        f"- **חריגות גיאו-פנס / חו\"ל / שטחי A/B/C (`FLAGGED_GEOFENCE`):** `{counts['FLAGGED_GEOFENCE']}`",
        f"- **חסרי נתוני קואורדינטות (`FLAGGED_INVALID`):** `{counts['FLAGGED_INVALID']}`",
        f"- **דורשים בדיקה ידנית (`UNVERIFIED_NEEDS_REVIEW`):** `{counts['UNVERIFIED_NEEDS_REVIEW']}`",
        f"- **כפילויות מרחק < 150 מ׳:** `{len(near_dupes)}`",
        f"- **אתרים ללא `photo_url` תקין:** `{len(missing_photos)}`",
        "",
    ]

    if flagged_geo:
        lines += ["## 🚨 חריגות גיאו-פנס (נדרש טיפול מיידי!)", ""]
        for r in flagged_geo:
            lines.append(f"- **`[{r['id']}] {r['name']}`** (`{r.get('authority_id')}`, `{r['lat']}, {r['lng']}`): {', '.join(r.get('reasons', []))}")
        lines.append("")

    if near_dupes:
        lines += ["## ⚠️ זוגות קרובים מ-150 מ׳ (חשד לכפילות)", ""]
        for a_id, a_name, b_id, b_name, dist_m in near_dupes:
            lines.append(f"- **`[{a_id}] {a_name}`** ↔ **`[{b_id}] {b_name}`** (`{dist_m}m`)")
        lines.append("")

    if unverified:
        lines += ["## 🔍 אתרים ללא אימות שם אוטומטי (לבדיקה ידנית)", ""]
        for r in unverified:
            lines.append(f"- **`[{r['id']}] {r['name']}`** (`{r.get('authority_id')}`, `{r['lat']}, {r['lng']}`) — {r.get('reason', '')}")
        lines.append("")

    if missing_photos:
        lines += ["## 📷 אתרים ללא תמונה (`photo_url`)", ""]
        for aid, nm in missing_photos:
            lines.append(f"- **`[{aid}] {nm}`**")
        lines.append("")

    lines += ["</div>", ""]
    OUT_MD.write_text("\n".join(lines), encoding="utf-8")

    print(json.dumps({
        "total": len(assets),
        "verified_total": verified_total,
        "counts": counts,
        "near_dupes": len(near_dupes),
        "missing_photos": len(missing_photos),
        "flagged_geo": len(flagged_geo),
    }, ensure_ascii=False, indent=2))

    # Exit non-zero if a REAL geo-fence or invalid coordinate violation exists
    if counts["FLAGGED_GEOFENCE"] > 0 or counts["FLAGGED_INVALID"] > 0:
        sys.exit(2)


if __name__ == "__main__":
    main()
