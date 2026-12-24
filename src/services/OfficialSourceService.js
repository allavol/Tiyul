/**
 * OfficialSourceService.js — Zero-Hallucination Exact Official Page Resolver ($0)
 *
 * Resolves the MOST SPECIFIC verified source URL for any hiking asset in Tiyuli.
 * NEVER sends users to the generic https://www.parks.org.il/ homepage pretending it's
 * the site's official page!
 *
 * Priority order:
 *   1. Explicit site URL on the asset itself (asset.website / asset.official_url / asset.payment_url)
 *   2. Verified exact official page from src/data/official_urls.json (INPA / KKL / SPNI / IAA)
 *      -> labeled "מקור רשמי ↗" / "Official ↗"
 *   3. Verified exact Hebrew Wikipedia article from src/data/official_urls.json
 *      -> labeled "ויקיפדיה ↗" / "Wikipedia ↗"
 *   4. Exact OpenStreetMap coordinates pin for the site
 *      -> labeled "מפת שטח ↗" / "Map (OSM) ↗"
 */

import officialUrlsData from '../data/official_urls.json' with { type: 'json' };

const SITES_MAP = officialUrlsData?.sites || {};

/**
 * Resolve exact source link metadata for a site.
 * @param {object} asset
 * @param {{ lang?: 'he' | 'en' }} options
 */
export function resolveSiteOfficialSource(asset, { lang = 'he' } = {}) {
  const isEn = lang === 'en';
  const idKey = asset?.id != null ? String(asset.id) : null;

  // 1. Explicit site-level URL (if ever added directly in assets_db.json)
  const explicitUrl = asset?.website || asset?.official_url || asset?.payment_url || asset?.booking_url;
  if (explicitUrl && typeof explicitUrl === 'string' && /^https?:\/\//i.test(explicitUrl)) {
    return {
      url: explicitUrl,
      sourceType: 'official',
      authority: 'OFFICIAL',
      isOfficial: true,
      label: isEn ? 'Official ↗' : 'מקור רשמי ↗',
      title: isEn ? 'Open official site page' : 'פתח את העמוד הרשמי של האתר',
    };
  }

  // 2. Verified exact URL from src/data/official_urls.json
  const entry = idKey ? SITES_MAP[idKey] : null;
  if (entry?.url) {
    if (entry.source_type === 'official') {
      return {
        url: entry.url,
        sourceType: 'official',
        authority: entry.authority || 'OFFICIAL',
        isOfficial: true,
        label: isEn ? 'Official ↗' : 'מקור רשמי ↗',
        title: isEn
          ? `Open exact official page (${entry.authority || 'Authority'})`
          : `פתח את הדף הרשמי המדויק של ${asset?.name || 'האתר'}`,
      };
    }

    if (entry.source_type === 'wikipedia') {
      return {
        url: entry.url,
        sourceType: 'wikipedia',
        authority: 'WIKI',
        isOfficial: false,
        label: isEn ? 'Wikipedia ↗' : 'ויקיפדיה ↗',
        title: isEn
          ? `Open Wikipedia page for ${asset?.name_en || asset?.name || 'site'}`
          : `פתח את ערך הוויקיפדיה המדויק של ${asset?.name || 'האתר'}`,
      };
    }
  }

  // 3. Honest fallback: exact site coordinates on OpenStreetMap (NEVER a generic homepage!)
  const lat = Number(asset?.lat);
  const lng = Number(asset?.lng);
  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    return {
      url: `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=15/${lat}/${lng}`,
      sourceType: 'osm',
      authority: 'OSM',
      isOfficial: false,
      label: isEn ? 'Site Map ↗' : 'מפת שטח ↗',
      title: isEn
        ? 'No dedicated official page verified — open exact site location on OpenStreetMap'
        : 'לא נמצא דף רשמי מאומת — פתח את המיקום המדויק של האתר במפת OpenStreetMap',
    };
  }

  // 4. Last-resort safe fallback: exact INPA site-name search (never bare homepage)
  const query = encodeURIComponent(asset?.name || '');
  return {
    url: `https://www.parks.org.il/?s=${query}`,
    sourceType: 'search',
    authority: 'INPA_SEARCH',
    isOfficial: false,
    label: isEn ? 'Search INPA ↗' : 'חיפוש ברט״ג ↗',
    title: isEn ? 'Search this site on INPA website' : 'חפש את האתר באתר רט״ג',
  };
}
