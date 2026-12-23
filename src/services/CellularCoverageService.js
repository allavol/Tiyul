/**
 * CellularCoverageService.js — Official data.gov.il Antenna Proximity Loader (F20, $0 Cost)
 *
 * Reads the CORS-free static feed `public/cellular_coverage.json` (generated from
 * Israel's open government active cellular antennas dataset — 8,614+ records, ITM->WGS84,
 * outdoor macro antennas only) and caches it in memory.
 *
 * Zero-Hallucination Rules:
 * - Presents conservative proximity tiers (good / partial / weak / unknown).
 * - Never invents dBm signal strength; always links to the official Ministry of
 *   Communications Ookla coverage map for exact carrier speed checks.
 */

import cellularCoverageData from '../data/cellular_coverage.json' with { type: 'json' };

export const OFFICIAL_CELLULAR_MAP_URL = 'https://israelmoc.cellmaps.com/?page=Map';

const CACHE_TTL_MS = 30 * 60 * 1000;
let cachedFeed = null;
let cachedAtMs = 0;

export function resetCellularCoverageCache() {
  cachedFeed = null;
  cachedAtMs = 0;
}

export function getCellularTierMeta(level, lang = 'he') {
  const isEn = lang === 'en';
  switch (level) {
    case 'good':
      return {
        level: 'good',
        label: isEn ? 'Good signal (est.)' : 'קליטה טובה (הערכה)',
        shortLabel: isEn ? 'Good' : 'טובה',
        bars: 3,
        badgeClass: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
      };
    case 'partial':
      return {
        level: 'partial',
        label: isEn ? 'Partial signal (est.)' : 'קליטה חלקית (הערכה)',
        shortLabel: isEn ? 'Partial' : 'חלקית',
        bars: 2,
        badgeClass: 'bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/30',
      };
    case 'weak':
      return {
        level: 'weak',
        label: isEn ? 'Weak / dead zone risk' : 'קליטה חלשה / סיכון לניתוק',
        shortLabel: isEn ? 'Weak' : 'חלשה',
        bars: 1,
        badgeClass: 'bg-red-500/10 text-red-700 dark:text-red-300 border-red-500/30',
      };
    default:
      return {
        level: 'unknown',
        label: isEn ? 'Check official map' : 'בדקו במפת משרד התקשורת',
        shortLabel: isEn ? 'Unknown' : 'לא ידוע',
        bars: 0,
        badgeClass: 'bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-400/30',
      };
  }
}

export function evaluateSiteCellularCoverage(asset, feed, { lang = 'he' } = {}) {
  const officialMapUrl = feed?.source?.official_map_url || OFFICIAL_CELLULAR_MAP_URL;
  const entry = asset?.id != null ? feed?.sites?.[String(asset.id)] : null;
  if (!entry) {
    return {
      ...getCellularTierMeta('unknown', lang),
      nearestKm: null,
      antennas3km: 0,
      carriers: [],
      techs: [],
      officialMapUrl,
    };
  }

  return {
    ...getCellularTierMeta(entry.level, lang),
    nearestKm: typeof entry.nearest_km === 'number' ? entry.nearest_km : null,
    antennas3km: entry.antennas_3km || 0,
    carriers: Array.isArray(entry.carriers) ? entry.carriers : [],
    techs: Array.isArray(entry.techs) ? entry.techs : [],
    officialMapUrl,
  };
}

export async function fetchCellularCoverageFeed(fetchImpl = null) {
  if (!fetchImpl) {
    return cellularCoverageData;
  }
  const now = Date.now();
  if (cachedFeed && now - cachedAtMs < CACHE_TTL_MS) {
    return cachedFeed;
  }

  const base = (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL)
    ? import.meta.env.BASE_URL
    : './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const url = `${normalizedBase}cellular_coverage.json`;

  try {
    const resp = await fetchImpl(url, { cache: 'default' });
    if (!resp || !resp.ok) return null;
    const data = await resp.json();
    cachedFeed = data;
    cachedAtMs = now;
    return data;
  } catch {
    return null;
  }
}

export async function getSiteCellularCoverage(asset, { lang = 'he', fetchImpl } = {}) {
  const feed = await fetchCellularCoverageFeed(fetchImpl);
  return evaluateSiteCellularCoverage(asset, feed, { lang });
}
