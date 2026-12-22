#!/usr/bin/env python3
"""
fetch_verified_site_photos.py — $0 Real Verified Site Photo Fetcher for Tiyuli

Replaces broken legacy Wikimedia URLs (e.g., stale /640px- upload.wikimedia.org links
returning HTTP 400) and populates missing photo_url entries in assets_db.json using
official free MediaWiki APIs (Hebrew Wikipedia, English Wikipedia, Wikimedia Commons
search & geosearch).

Every selected URL MUST pass a live HTTP HEAD check returning status 200 with an
image/* Content-Type and pass strict filename/URL filters (no maps, logos, SVGs, signs).
"""

import json
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
ASSETS_PATH = ROOT_DIR / "assets_db.json"

HEADERS = {
    "User-Agent": "Mozilla/5.0 (compatible; TiyuliApp/1.0; https://github.com/allavol/Tiyul)"
}

BAD_KEYWORDS = (
    "map", "מפה", "logo", "icon", "flag", "coat", "emblem", "sign", "שלט",
    "diagram", "chart", ".svg", ".pdf", ".png", "book", "newspaper", "plaque",
    "grave", "portrait", "stamp", "seal", "crest", "location", "locator",
    "hiking_map", "israel_hiking_map", "route_map", "locator_map",
    "blank", "placeholder", "stub", "disambig", "commons-logo",
    "symbol", "marker", "badge", "banner", "screenshot",
    "aerial_map", "topo", "topographic", "trail_map", "document",
    "poster", "flyer", "brochure", "ticket", "coin", "medal",
    "painting", "drawing", "engraving", "illustration", "sketch", "lithograph",
)

HE_PREFIXES = (
    "שמורת טבע", "שמורת", "גן לאומי", "פארק לאומי", "פארק",
    "שביל", "דרך נוף", "דרך", "בית ספר שדה", "מרכז שדה",
    "חניון לילה", "חניון", "טיילת", "תחנת", "התחנה לחקר",
    "חורבת", "אתר לאומי",
)

EN_PREFIXES = (
    "Nature Reserve", "National Park", "Field School", "Forest",
    "Trail", "Path", "Park", "Memorial", "Reserve",
)

ALLOWED_EXT_RE = re.compile(r"\.(jpe?g|webp)(?:$|\?)", re.IGNORECASE)


def is_bad_candidate(title_or_url: str) -> bool:
    if not title_or_url:
        return True
    raw = urllib.parse.unquote(title_or_url).split("?")[0]
    if not ALLOWED_EXT_RE.search(raw):
        return True
    # Check bad keywords against the filename/title segment only (never the domain!)
    filename = raw.rsplit("/", 1)[-1].lower()
    for bad in BAD_KEYWORDS:
        if bad in filename:
            return True
    return False


def http_get_json(url: str, timeout: int = 8, retries: int = 2):
    for attempt in range(retries + 1):
        try:
            time.sleep(0.18)
            req = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                if resp.status == 200:
                    return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            if e.code == 429 and attempt < retries:
                retry_after = e.headers.get("Retry-After")
                wait = float(retry_after) if (retry_after and retry_after.isdigit()) else 3.0 * (attempt + 1)
                time.sleep(min(wait, 15.0))
                continue
            return None
        except Exception:
            if attempt < retries:
                time.sleep(0.5)
                continue
            return None
    return None


def verify_image_url(url: str, timeout: int = 5) -> bool:
    if not url or not url.startswith("http"):
        return False
    if is_bad_candidate(url):
        return False
    try:
        req = urllib.request.Request(url, headers=HEADERS, method="HEAD")
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            ctype = (resp.headers.get("Content-Type") or "").lower()
            return resp.status == 200 and ctype.startswith("image/") and "svg" not in ctype and "png" not in ctype
    except urllib.error.HTTPError as e:
        if e.code == 405:
            # Fallback to tiny GET range if HEAD not allowed
            try:
                req = urllib.request.Request(url, headers={**HEADERS, "Range": "bytes=0-1024"})
                with urllib.request.urlopen(req, timeout=timeout) as resp:
                    ctype = (resp.headers.get("Content-Type") or "").lower()
                    return resp.status in (200, 206) and ctype.startswith("image/") and "svg" not in ctype
            except Exception:
                return False
        return False
    except Exception:
        return False


STOPWORDS = {
    "שמורת", "טבע", "גן", "לאומי", "פארק", "שביל", "דרך", "נוף", "בית", "ספר",
    "שדה", "חניון", "לילה", "עמק", "נחל", "עין", "הר", "ישראל", "מסלול", "מקטע",
    "סימון", "אדום", "כחול", "ירוק", "שחור", "מעיין", "מעיינות", "בריכות", "בריכת",
    "מצפור", "תצפית", "יער", "חורש", "קק״ל", "קקל", "אתר", "מרכז", "חורבת",
    "טיילת", "תחנת", "חקר", "מערת", "מערות", "מפלי", "מפל", "ואדי", "רמת", "גבעת",
    "nature", "reserve", "national", "park", "trail", "field", "school", "israel",
    "stream", "spring", "springs", "mount", "valley", "forest", "viewpoint", "the",
    "and", "for", "with", "from", "walk", "path", "pool", "pools", "cave", "caves",
    "waterfall", "waterfalls", "hill", "ruins", "fortress", "campground", "night",
    "scenic", "route", "road", "section", "jnf", "kkl", "inpa",
}

REJECT_EXACT_TITLES = {
    "שמורת טבע", "גן לאומי", "פארק לאומי", "שביל ישראל", "קרן קיימת לישראל",
    "רשות הטבע והגנים", "nature reserve", "national park", "israel",
}

REJECT_SUBSTRINGS = (
    "גנים לאומיים", "שמורות טבע", "גאוגרפיה של ישראל", "רשות הטבע והגנים",
    "פירושונים", "list of", "geography of", "nature reserves in",
    "national parks in", "tourism in", "israel nature and parks authority",
    "jewish national fund", "disambiguation", "protected areas",
)


def _normalize_text(text: str) -> str:
    if not text:
        return ""
    s = urllib.parse.unquote(text).lower()
    s = re.sub(r"\.(jpe?g|webp|png|svg)$", "", s, flags=re.IGNORECASE)
    s = re.sub(r"^file:", "", s, flags=re.IGNORECASE)
    s = re.sub(r"[\"'״׳\-–—:,()_/\.\[\]]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def _is_stopword(tok: str) -> bool:
    if tok in STOPWORDS:
        return True
    if len(tok) >= 4 and tok[0] in "הבלמו" and tok[1:] in STOPWORDS:
        return True
    return False


def _distinctive_tokens(core_name: str) -> list[str]:
    norm = _normalize_text(core_name)
    if not norm:
        return []
    tokens = [t for t in norm.split() if not _is_stopword(t)]
    long_tokens = [t for t in tokens if len(t) >= 3]
    if long_tokens:
        return long_tokens
    return [t for t in tokens if len(t) >= 2]


def _he_stem_match(token: str, candidate_tokens: set[str]) -> bool:
    if _is_stopword(token):
        return False
    if token in candidate_tokens:
        return True
    if len(token) >= 4:
        for ct in candidate_tokens:
            if _is_stopword(ct):
                continue
            if ct == token:
                return True
            # Match Hebrew definite/preposition prefix (ה/ב/ל/מ/ו)
            if len(ct) == len(token) + 1 and ct[0] in "הבלמו" and ct[1:] == token:
                return True
            if len(token) == len(ct) + 1 and token[0] in "הבלמו" and token[1:] == ct:
                return True
    return False


def title_matches_site(page_title: str, core_name: str) -> bool:
    t_norm = _normalize_text(page_title)
    c_norm = _normalize_text(core_name)
    if not t_norm or not c_norm:
        return False

    if t_norm in REJECT_EXACT_TITLES:
        return False
    for bad in REJECT_SUBSTRINGS:
        if bad in t_norm:
            return False

    # Direct full core phrase match (e.g., "תל דן" in "תל דן", "ein gedi" in "ein gedi nature reserve")
    if len(c_norm) >= 4 and c_norm in t_norm:
        return True

    t_tokens = set(t_norm.split())
    d_tokens = _distinctive_tokens(core_name)
    if not d_tokens:
        return False

    # Short names like "תל דן" (all distinctive tokens length 2) require ALL tokens to match
    if all(len(tok) < 3 for tok in d_tokens):
        return all(tok in t_tokens for tok in d_tokens)

    # For longer names, require at least one distinctive token (len >= 3) to match as a whole word
    matched = sum(1 for tok in d_tokens if _he_stem_match(tok, t_tokens))
    return matched >= 1


def strip_he_name(name: str) -> list[str]:
    """Return search queries with the stripped core site name FIRST."""
    full = (name or "").strip()
    if not full:
        return []

    core_queries: list[str] = []
    fallback_queries: list[str] = []

    no_paren = re.sub(r"\([^)]*\)", "", full).strip()
    head = re.split(r"\s[-–—:]\s", no_paren)[0].strip()

    for base in (head, no_paren):
        if not base:
            continue
        for pref in HE_PREFIXES:
            if base.startswith(pref + " "):
                stripped = base[len(pref):].strip()
                if len(stripped) >= 3 and stripped not in core_queries:
                    core_queries.append(stripped)
                break
        if base not in fallback_queries and base not in core_queries:
            fallback_queries.append(base)

    if full not in fallback_queries and full not in core_queries:
        fallback_queries.append(full)

    return core_queries + fallback_queries


def strip_en_name(name_en: str) -> list[str]:
    """Return English search queries with the stripped core site name FIRST."""
    full = (name_en or "").strip()
    if not full:
        return []

    core_queries: list[str] = []
    fallback_queries: list[str] = []

    no_paren = re.sub(r"\([^)]*\)", "", full).strip()
    head = re.split(r"\s[-–—:]\s", no_paren)[0].strip()

    for base in (head, no_paren):
        if not base:
            continue
        cleaned = base
        for pref in EN_PREFIXES:
            cleaned = re.sub(r"\b" + re.escape(pref) + r"\b", "", cleaned, flags=re.IGNORECASE).strip()
        cleaned = re.sub(r"\s+", " ", cleaned).strip(" ,.-")
        if len(cleaned) >= 4 and cleaned not in core_queries:
            core_queries.append(cleaned)
        if base not in fallback_queries and base not in core_queries:
            fallback_queries.append(base)

    if full not in fallback_queries and full not in core_queries:
        fallback_queries.append(full)

    return core_queries + fallback_queries


def score_candidate(width: int, height: int, title: str, url: str) -> int:
    score = 0
    if width and height:
        if width >= height:
            score += 30
        if width >= 800:
            score += 20
        elif width >= 500:
            score += 10
        elif width < 350:
            score -= 40
        ratio = width / max(height, 1)
        if 1.1 <= ratio <= 2.1:
            score += 15
    if "thumb.wikimedia.org" in url:
        score += 5
    return score


def query_wiki_pageimages(lang: str, query: str) -> list[tuple[int, str, str]]:
    params = {
        "action": "query",
        "generator": "search",
        "gsrsearch": query,
        "gsrlimit": "5",
        "prop": "pageimages",
        "pithumbsize": "960",
        "format": "json",
    }
    url = f"https://{lang}.wikipedia.org/w/api.php?{urllib.parse.urlencode(params)}"
    data = http_get_json(url)
    if not data:
        return []
    pages = (data.get("query") or {}).get("pages") or {}
    candidates = []
    for p in pages.values():
        thumb = p.get("thumbnail") or {}
        src = thumb.get("source")
        title = p.get("title") or ""
        if not src or is_bad_candidate(src) or is_bad_candidate(title + ".jpg" if not ALLOWED_EXT_RE.search(title) else title):
            continue
        w = int(thumb.get("width") or 0)
        h = int(thumb.get("height") or 0)
        # Skip tiny thumbnails
        if w and w < 300:
            continue
        candidates.append((score_candidate(w, h, title, src), title, src))
    candidates.sort(key=lambda x: x[0], reverse=True)
    return candidates


def query_commons_search(query: str) -> list[tuple[int, str, str]]:
    params = {
        "action": "query",
        "generator": "search",
        "gsrsearch": query,
        "gsrnamespace": "6",
        "gsrlimit": "6",
        "prop": "imageinfo",
        "iiprop": "url|mime|size",
        "iiurlwidth": "960",
        "format": "json",
    }
    url = f"https://commons.wikimedia.org/w/api.php?{urllib.parse.urlencode(params)}"
    data = http_get_json(url)
    if not data:
        return []
    return _extract_commons_candidates(data)


def query_commons_geosearch(lat: float, lng: float, radius: int = 2500) -> list[tuple[int, str, str]]:
    params = {
        "action": "query",
        "generator": "geosearch",
        "ggscoord": f"{lat}|{lng}",
        "ggsradius": str(radius),
        "ggsnamespace": "6",
        "ggslimit": "8",
        "prop": "imageinfo",
        "iiprop": "url|mime|size",
        "iiurlwidth": "960",
        "format": "json",
    }
    url = f"https://commons.wikimedia.org/w/api.php?{urllib.parse.urlencode(params)}"
    data = http_get_json(url)
    if not data:
        return []
    return _extract_commons_candidates(data)


def _extract_commons_candidates(data: dict) -> list[tuple[int, str, str]]:
    pages = (data.get("query") or {}).get("pages") or {}
    candidates = []
    for p in pages.values():
        title = p.get("title") or ""
        if is_bad_candidate(title):
            continue
        ii_list = p.get("imageinfo") or []
        if not ii_list:
            continue
        ii = ii_list[0]
        mime = (ii.get("mime") or "").lower()
        if mime not in ("image/jpeg", "image/webp"):
            continue
        src = ii.get("thumburl") or ii.get("url")
        if not src or is_bad_candidate(src):
            continue
        w = int(ii.get("width") or 0)
        h = int(ii.get("height") or 0)
        if w < 500 or h < 300:
            continue
        candidates.append((score_candidate(w, h, title, src), title, src))
    candidates.sort(key=lambda x: x[0], reverse=True)
    return candidates


def fetch_photo_for_site(site: dict) -> tuple[int, str | None, str]:
    sid = site.get("id")
    he_queries = strip_he_name(site.get("name") or "")
    en_queries = strip_en_name(site.get("name_en") or "")
    he_core = he_queries[0] if he_queries else (site.get("name") or "")
    en_core = en_queries[0] if en_queries else (site.get("name_en") or "")

    # Tier 1: Hebrew Wikipedia pageimages with strict Title Relevance Guard
    for q in he_queries[:2]:
        for _, title, src in query_wiki_pageimages("he", q):
            if title_matches_site(title, he_core) and verify_image_url(src):
                return sid, src, f"he_wiki:{q}->{title}"

    # Tier 2: English Wikipedia pageimages with strict Title Relevance Guard
    for q in en_queries[:2]:
        for _, title, src in query_wiki_pageimages("en", q):
            if title_matches_site(title, en_core) and verify_image_url(src):
                return sid, src, f"en_wiki:{q}->{title}"

    # Tier 3: Wikimedia Commons file search on stripped core name (requiring filename match)
    for lang_tag, q in (("he", he_core), ("en", en_core)):
        if not q:
            continue
        for _, title, src in query_commons_search(q):
            if title_matches_site(title, q) and verify_image_url(src):
                return sid, src, f"commons_search({lang_tag}):{q}->{title}"

    # Tier 4: Wikimedia Commons geosearch within 2500m (preferring matching filename)
    lat = site.get("lat")
    lng = site.get("lng")
    if isinstance(lat, (int, float)) and isinstance(lng, (int, float)):
        geo_candidates = query_commons_geosearch(lat, lng, radius=2500)
        # First pass: prefer geo candidates whose filename matches he_core or en_core
        for _, title, src in geo_candidates:
            if (title_matches_site(title, he_core) or title_matches_site(title, en_core)) and verify_image_url(src):
                return sid, src, f"commons_geo_match:2500m->{title}"
        # Second pass: best-scored valid geo photo within 2500m
        for _, title, src in geo_candidates:
            if verify_image_url(src):
                return sid, src, f"commons_geo:2500m->{title}"

    return sid, None, "no_verified_photo"


def main():
    assets = json.loads(ASSETS_PATH.read_text(encoding="utf-8"))
    total = len(assets)
    print(f"Processing {total} sites in {ASSETS_PATH.name}...")

    results: dict[int, tuple[str | None, str]] = {}
    with ThreadPoolExecutor(max_workers=2) as pool:
        futures = {pool.submit(fetch_photo_for_site, site): site for site in assets}
        done_count = 0
        for fut in as_completed(futures):
            site = futures[fut]
            done_count += 1
            try:
                sid, url, source = fut.result()
            except Exception as e:
                sid, url, source = site.get("id"), None, f"error:{e}"
            results[sid] = (url, source)
            status = "OK" if url else "MISS"
            print(f"[{done_count:>3}/{total}] {status:<4} id={sid:<4} {site.get('name', '')[:32]:<32} -> {source}", flush=True)

    verified_count = 0
    legacy_640_remaining = 0
    source_stats: dict[str, int] = {}

    for site in assets:
        sid = site.get("id")
        url, source = results.get(sid, (None, "missing"))
        site["photo_url"] = url
        bucket = source.split(":")[0]
        source_stats[bucket] = source_stats.get(bucket, 0) + 1
        if url:
            verified_count += 1
            if "/640px-" in url and "upload.wikimedia.org" in url:
                legacy_640_remaining += 1

    ASSETS_PATH.write_text(json.dumps(assets, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    print("\n" + "=" * 60)
    print(f"Total sites:           {total}")
    print(f"Verified HTTP 200:     {verified_count}/{total} ({verified_count / total * 100:.1f}%)")
    print(f"Fallback hero banner:  {total - verified_count}/{total}")
    print(f"Legacy 640px left:     {legacy_640_remaining}")
    print("Sources breakdown:", json.dumps(source_stats, ensure_ascii=False))
    print("=" * 60)

    key_ids = [101, 102, 103, 104, 105, 850]
    print("\nKey sites verification:")
    for kid in key_ids:
        match = next((a for a in assets if a.get("id") == kid), None)
        if match:
            print(f"  id={kid} {match['name']}: {'OK' if match.get('photo_url') else 'MISS'} {match.get('photo_url') or ''}")


if __name__ == "__main__":
    main()
