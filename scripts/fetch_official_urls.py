"""
scripts/fetch_official_urls.py — Zero-Hallucination Official Site URL Fetcher ($0 Cost)

Resolves exact, verified official page URLs for every hiking site in assets_db.json using:
  1. Hebrew Wikipedia API extlinks (extracts exact parks.org.il/reserve-park/, kkl.org.il/,
     teva.org.il/, antiquities.org.il/ URLs — strictly title-verified!)
  2. SPNI (teva.org.il) WordPress REST API (for SPNI field schools)
  3. Exact Wikipedia article URL (secondary authoritative source when no authority page exists)

Never guesses slugs, never uses generic homepages (e.g. https://www.parks.org.il/).
Writes verified results to src/data/official_urls.json.
"""

import json
import re
import ssl
import time
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ASSETS_PATH = ROOT / "assets_db.json"
OUT_PATH = ROOT / "src" / "data" / "official_urls.json"

CTX = ssl.create_default_context()
HEADERS = {
    "User-Agent": "TiyuliHikingAdvisor/1.0 (https://github.com/allavol/Tiyul; open-source educational project)"
}

PREFIXES = [
    "גן לאומי ",
    "שמורת טבע ",
    "בית ספר שדה ",
    "פארק לאומי ",
    "אתר לאומי ",
    "יער קק\"ל ",
    "יער קק״ל ",
    "דרך נוף ",
    "שביל ",
    "מצפור ",
    "פארק ",
    "חוף ",
]

GENERIC_PATHS = {
    "", "/", "/he", "/en", "/home", "/index", "/index.php",
    "/reserve-park", "/reserve-park/", "/new", "/new/",
}

# Strict allowlist of official hiking/nature authority domains (NO cbs.gov.il, izkor, archives, etc.)
OFFICIAL_DOMAINS = [
    ("parks.org.il", "INPA"),
    ("kkl.org.il", "KKL"),
    ("teva.org.il", "SPNI"),
    ("antiquities.org.il", "IAA"),
    ("iaa.org.il", "IAA"),
    ("ramat-hanadiv.org.il", "INPA"),
]


def fetch_json(url, timeout=15):
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=timeout, context=CTX) as resp:
        raw = resp.read().decode("utf-8-sig", errors="replace")
        return json.loads(raw)


def normalize_he(text):
    if not text:
        return ""
    s = str(text)
    s = re.sub(r"\([^)]*\)", " ", s)
    s = re.sub(r"[\"״׳'`\-–—]", " ", s)
    s = re.sub(r"\s+", " ", s).strip().lower()
    return s


def strip_prefix(name):
    base = name.split(" - ")[0].split("(")[0].strip()
    for p in PREFIXES:
        if base.startswith(p):
            base = base[len(p):].strip()
    return base


def extract_core_tokens(text):
    stop = {
        "גן", "לאומי", "שמורת", "טבע", "שמורה", "בית", "ספר", "שדה",
        "פארק", "נחל", "עין", "הר", "תל", "חוף", "יער", "שביל", "דרך",
        "נוף", "בישראל", "ישראל", "אתר", "עתיקות", "מעיין", "בור", "בורות",
        "מערת", "מערות", "חורבת", "חורשת", "אגמון", "בריכת", "מצפור",
    }
    toks = [t for t in normalize_he(text).split() if len(t) >= 2]
    core = [t for t in toks if t not in stop]
    return set(core if core else toks)


def is_specific_url(url):
    try:
        parsed = urllib.parse.urlparse(url)
        if parsed.scheme not in ("http", "https"):
            return False
        path = (parsed.path or "").strip()
        if path.lower() in GENERIC_PATHS and not parsed.query:
            return False
        # Reject generic search pages, documents, spreadsheets, and images
        if re.search(r"\.(pdf|xlsx?|docx?|jpe?g|png|gif|zip)$", path.lower()):
            return False
        if "search=" in (parsed.query or "").lower():
            return False
        if "parks.org.il" in parsed.netloc.lower():
            # Require reserve-park, new, or article path (never bare homepage or category archive)
            decoded = urllib.parse.unquote(path).lower()
            if not any(seg in decoded for seg in ["/reserve-park/", "/new/", "/article/", "/trail/", "/campground/"]):
                return False
            # Reject listing pages like /reserve-park/page/2
            if "/page/" in decoded:
                return False
            # Reject text-fragment anchors pointing to news announcements
            if parsed.fragment and ":~:text=" in parsed.fragment:
                return False
        if "teva.org.il" in parsed.netloc.lower():
            if "categoryid=" in (parsed.query or "").lower() and len(path.strip("/")) == 0:
                return False
            # Reject courses/exhibitions/news pages that aren't the field school itself
            if any(bad in path.lower() for bad in ["courses", "exhibiotion", "exhibition"]):
                return False
        return True
    except Exception:
        return False


def upgrade_https(url):
    if url.startswith("http://www.parks.org.il"):
        return "https://" + url[len("http://"):]
    if url.startswith("http://www.teva.org.il"):
        return "https://" + url[len("http://"):]
    if url.startswith("http://www.kkl.org.il"):
        return "https://" + url[len("http://"):]
    return url


def score_official_link(url, asset_core, org_hint):
    if not is_specific_url(url):
        return -1, None
    parsed = urllib.parse.urlparse(url)
    host = parsed.netloc.lower()
    authority = None
    domain_score = 0
    for idx, (dom, code) in enumerate(OFFICIAL_DOMAINS):
        if host == dom or host.endswith("." + dom):
            authority = code
            domain_score = 50 - idx * 5
            break
    if not authority:
        return -1, None

    # Boost if domain matches asset's authority_id prefix
    if org_hint and org_hint == authority:
        domain_score += 25
    if org_hint == "IAA" and authority == "INPA":
        domain_score += 18

    decoded = urllib.parse.unquote(url).lower()
    # Check token overlap with slug/URL
    tok_hits = sum(1 for tok in asset_core if tok in decoded)
    if "parks.org.il/reserve-park/" in decoded:
        domain_score += 45
    if "parks.org.il/new/" in decoded:
        domain_score -= 10
    if "en.parks.org.il" in host:
        domain_score -= 5
    if authority == "INPA" and "parks.org.il" in host and tok_hits == 0 and "reserve-park/" in decoded:
        # Penalize mismatched sibling reserve links (e.g. /david/ when looking for another park)
        domain_score -= 5
    return domain_score + tok_hits * 12, authority


def title_matches_asset(wiki_title, asset_name, core_name):
    bad_titles = [
        "גנים לאומיים בישראל",
        "שמורות טבע בישראל",
        "רשימת",
        "קטגוריה:",
        "ויקיפדיה:",
        "תבנית:",
        "פורטל:",
    ]
    if any(b in wiki_title for b in bad_titles):
        return False
    nt = normalize_he(wiki_title)
    nc = normalize_he(core_name)
    if not nc:
        return False
    if nc in nt or nt in nc:
        return True
    c_toks = extract_core_tokens(core_name)
    t_toks = extract_core_tokens(wiki_title)
    if not c_toks:
        return False
    overlap = len(c_toks & t_toks) / len(c_toks)
    return overlap >= 0.6


def query_he_wiki(asset):
    name = asset["name"]
    core_name = strip_prefix(name)
    org_hint = str(asset.get("authority_id", "")).split("-")[0]
    asset_core = extract_core_tokens(core_name)

    queries = []
    if org_hint == "INPA":
        if "גן לאומי" in name:
            queries.append(f"גן לאומי {core_name}")
        elif "שמורת טבע" in name:
            queries.append(f"שמורת {core_name}")
    elif org_hint == "SPNI":
        queries.append(name.split(" - ")[0].strip())
    queries.append(core_name)
    if name.split(" - ")[0].strip() != core_name:
        queries.append(name.split(" - ")[0].strip())

    # Deduplicate queries
    seen_q = set()
    uniq_queries = [q for q in queries if q and not (q in seen_q or seen_q.add(q))]

    best_page = None
    for q in uniq_queries:
        try:
            url = (
                "https://he.wikipedia.org/w/api.php?action=query&list=search&srsearch="
                + urllib.parse.quote(q)
                + "&srlimit=5&format=json"
            )
            data = fetch_json(url)
            hits = data.get("query", {}).get("search", [])
            for h in hits:
                title = h.get("title", "")
                if title_matches_asset(title, name, core_name):
                    best_page = title
                    break
            if best_page:
                break
        except Exception:
            continue

    if not best_page:
        return None

    try:
        e_url = (
            "https://he.wikipedia.org/w/api.php?action=query&titles="
            + urllib.parse.quote(best_page)
            + "&prop=extlinks|info&inprop=url&ellimit=80&format=json"
        )
        edata = fetch_json(e_url)
        pages = edata.get("query", {}).get("pages", {})
        for _, p in pages.items():
            wiki_url = p.get("fullurl")
            extlinks = [l.get("*", "") for l in p.get("extlinks", [])]
            scored = []
            for link in extlinks:
                clean = upgrade_https(link.strip())
                sc, auth = score_official_link(clean, asset_core, org_hint)
                if sc >= 0:
                    scored.append((sc, auth, clean))
            scored.sort(key=lambda x: x[0], reverse=True)
            if scored:
                top_sc, top_auth, top_url = scored[0]
                return {
                    "url": top_url,
                    "source_type": "official",
                    "authority": top_auth,
                    "label_he": "מקור רשמי",
                    "label_en": "Official",
                    "via": f"he.wikipedia:{best_page}",
                    "wiki_url": wiki_url,
                }
            if wiki_url:
                return {
                    "url": wiki_url,
                    "source_type": "wikipedia",
                    "authority": "WIKI",
                    "label_he": "ויקיפדיה",
                    "label_en": "Wikipedia",
                    "via": f"he.wikipedia:{best_page}",
                    "wiki_url": wiki_url,
                }
    except Exception:
        return None
    return None


def query_teva_field_school(asset):
    name = asset["name"].split(" - ")[0].strip()
    try:
        url = (
            "https://www.teva.org.il/wp-json/wp/v2/pages?per_page=5&search="
            + urllib.parse.quote(name)
        )
        pages = fetch_json(url)
        if not isinstance(pages, list):
            return None
        core = extract_core_tokens(strip_prefix(name))
        for p in pages:
            title = re.sub(r"<[^>]+>", "", p.get("title", {}).get("rendered", ""))
            link = p.get("link", "")
            if link and is_specific_url(link):
                t_toks = extract_core_tokens(title)
                if not core or (core & t_toks):
                    return {
                        "url": link,
                        "source_type": "official",
                        "authority": "SPNI",
                        "label_he": "מקור רשמי (החלה״ט)",
                        "label_en": "SPNI Official",
                        "via": f"teva.org.il:{title}",
                    }
    except Exception:
        pass
    return None


def main():
    with open(ASSETS_PATH, encoding="utf-8") as f:
        assets = json.load(f)

    sites = {}
    counts = {"official": 0, "wikipedia": 0, "missing": 0}
    missing = []

    for i, asset in enumerate(assets, 1):
        sid = str(asset["id"])
        org = str(asset.get("authority_id", "")).split("-")[0]
        rec = None

        # Prefer teva.org.il WP API directly for SPNI field schools
        if org == "SPNI":
            rec = query_teva_field_school(asset)

        if not rec:
            rec = query_he_wiki(asset)

        if rec:
            sites[sid] = {
                "site_id": asset["id"],
                "name": asset["name"],
                "authority_id": asset.get("authority_id"),
                **rec,
            }
            counts[rec["source_type"]] += 1
        else:
            counts["missing"] += 1
            missing.append((asset["id"], asset["name"], asset.get("authority_id")))

        if i % 20 == 0 or i == len(assets):
            print(f"Progress {i}/{len(assets)} -> {counts}")
        time.sleep(0.08)

    payload = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "total_assets": len(assets),
        "counts": counts,
        "sites": sites,
    }
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    with open(OUT_PATH, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)

    print(f"\nSaved {OUT_PATH} -> {counts}")
    if missing:
        print(f"Missing ({len(missing)}):")
        for m in missing[:30]:
            print("  ", m)


if __name__ == "__main__":
    main()
