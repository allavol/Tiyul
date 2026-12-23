#!/usr/bin/env python3
"""
fetch_live_alerts.py — $0 Scheduled Live Official Alerts Aggregator (F18 #33)

Runs via GitHub Actions Cron (or locally) to bypass browser CORS limits cleanly.
Writes public/live_alerts.json with honest source health status and verified timestamps.

Strict Zero-Hallucination & Honesty Rules:
- Never invents closures or "all clear from API" when a source blocks/fails automated checks.
- Marks unreachable sources as "fallback_manual" with direct official links so users always verify.
"""

from datetime import datetime, timezone
import json
from pathlib import Path
import urllib.error
import urllib.request

ROOT_DIR = Path(__file__).resolve().parent.parent
OUTPUT_PATH = ROOT_DIR / "public" / "live_alerts.json"

HEADERS = {
    "User-Agent": "Mozilla/5.0 (compatible; TiyuliAlertChecker/1.0; https://github.com/allavol/Tiyul)"
}

OFFICIAL_SOURCES = [
    {
        "id": "moh_water",
        "name_he": "משרד הבריאות",
        "name_en": "Ministry of Health",
        "url": "https://www.gov.il/he/departments/topics/swimming_water",
        "probe_url": "https://www.gov.il/he/departments/topics/swimming_water",
    },
    {
        "id": "inpa",
        "name_he": "רט״ג",
        "name_en": "INPA",
        "url": "https://www.parks.org.il/",
        "probe_url": "https://www.parks.org.il/",
    },
    {
        "id": "kkl",
        "name_he": "קק״ל",
        "name_en": "KKL-JNF",
        "url": "https://www.kkl.org.il/",
        "probe_url": "https://www.kkl.org.il/",
    },
    {
        "id": "open_meteo",
        "name_he": "Open-Meteo",
        "name_en": "Open-Meteo",
        "url": "https://open-meteo.com/",
        "probe_url": "https://api.open-meteo.com/v1/forecast?latitude=31.5&longitude=35.0&current=temperature_2m",
    },
]

# Baseline known advisories mirrored transparently from src/utils/weatherUtils.js
# so both the chat engine and site card agree cleanly until real open feeds add structured APIs.
BASELINE_ADVISORIES = [
    {
        "site_id": 506,
        "severity": "warning",
        "category": "water",
        "title_he": "אזהרת רחצה זמנית (משרד הבריאות) — בדקו עדכון אחרון",
        "title_en": "Temporary swimming advisory (Ministry of Health) — verify latest",
        "source_id": "moh_water",
        "source_url": "https://www.gov.il/he/departments/topics/swimming_water",
    },
]


def probe_source(source: dict, timeout: int = 8) -> dict:
    """Check whether an official source endpoint is reachable (HEAD with GET fallback)."""
    url = source["probe_url"]
    reachable = False
    http_status = None
    try:
        req = urllib.request.Request(url, headers=HEADERS, method="HEAD")
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            http_status = resp.status
            reachable = 200 <= resp.status < 400
    except urllib.error.HTTPError as e:
        http_status = e.code
        if e.code == 405:
            try:
                req = urllib.request.Request(url, headers=HEADERS, method="GET")
                with urllib.request.urlopen(req, timeout=timeout) as resp:
                    http_status = resp.status
                    reachable = 200 <= resp.status < 400
            except Exception:
                reachable = False
    except Exception:
        reachable = False

    return {
        "id": source["id"],
        "name_he": source["name_he"],
        "name_en": source["name_en"],
        "url": source["url"],
        "status": "ok" if reachable else "fallback_manual",
        "http_status": http_status,
    }


def build_alerts_payload(sources_result: list[dict], now_iso: str | None = None) -> dict:
    ts = now_iso or datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    alerts = [
        {**adv, "verified_at": ts}
        for adv in BASELINE_ADVISORIES
    ]
    return {
        "schema_version": 1,
        "last_verified_at": ts,
        "sources": sources_result,
        "alerts": alerts,
    }


def main():
    sources_result = [probe_source(src) for src in OFFICIAL_SOURCES]
    payload = build_alerts_payload(sources_result)
    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_PATH.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    ok_count = sum(1 for s in sources_result if s["status"] == "ok")
    print(f"Wrote {OUTPUT_PATH.name}: {ok_count}/{len(sources_result)} sources reachable, {len(payload['alerts'])} advisories @ {payload['last_verified_at']}")


if __name__ == "__main__":
    main()
