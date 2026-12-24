/**
 * AccessibilityService.js — Verified Accessibility & Honesty Loader (F21 / #39, $0 Cost)
 *
 * Reads the static build-bundled feed `src/data/accessibility_data.json`
 * (generated from OpenStreetMap Overpass API explicit tags — zero paid APIs,
 * zero CORS issues, zero warnings in Vite/PWA/Vitest).
 *
 * Epistemic Honesty & Zero-Hallucination Rules:
 * - NEVER upgrades `stroller_accessible === true` to wheelchair-accessible!
 * - `wheelchair === 'yes'` is returned ONLY when backed by an explicit OSM
 *   or official government tag in `accessibility_data.json`.
 * - Missing official evidence is always reported honestly as `'unverified'`
 *   (`לא מאומת`).
 * - Legal right of entry for certified service/guide dogs is ALWAYS separated
 *   from unverified physical trail hazards (steps, ladders, cliffs, hot stone).
 */

import accessibilityData from '../data/accessibility_data.json' with { type: 'json' };

export const OFFICIAL_ACCESSIBILITY_URL = 'https://www.parks.org.il/';

export const STROLLER_FALLBACK_TOOLTIP_HE =
  'נגישות לעגלות בלבד — נגישות לכיסא גלגלים ובטיחות פיזית לכלב שירות לא אומתו במאגר. כלבי שירות מותרים חוקית בכניסה לאתרים מוסדרים.';

export const STROLLER_FALLBACK_TOOLTIP_EN =
  'Stroller-friendly only — wheelchair accessibility and physical trail safety for service dogs are unverified in our database. Certified service dogs are legally permitted at regulated sites.';

const HAZARD_LABELS_HE = {
  steps: 'מדרגות',
  ladder: 'סולמות',
  via_ferrata: 'יתדות / ויה פראטה',
  ford: 'חציית מים',
  cliff: 'מצוקים',
};

const HAZARD_LABELS_EN = {
  steps: 'steps',
  ladder: 'ladders',
  via_ferrata: 'via ferrata / rungs',
  ford: 'water crossing / ford',
  cliff: 'cliffs',
};

const CACHE_TTL_MS = 30 * 60 * 1000;
let cachedFeed = null;
let cachedAtMs = 0;

export function resetAccessibilityCache() {
  cachedFeed = null;
  cachedAtMs = 0;
}

export function formatDogHazards(hazards = [], lang = 'he') {
  if (!Array.isArray(hazards) || hazards.length === 0) return [];
  const dict = lang === 'en' ? HAZARD_LABELS_EN : HAZARD_LABELS_HE;
  return hazards.map((h) => dict[h] || h);
}

export function formatSourceLabel(entry, lang = 'he') {
  const isEn = lang === 'en';
  if (entry?.wheelchair_evidence) return entry.wheelchair_evidence;
  if (entry?.source === 'gov+osm') return isEn ? 'data.gov.il + OpenStreetMap' : 'data.gov.il + OpenStreetMap';
  if (entry?.source === 'osm') return 'OpenStreetMap';
  return isEn ? 'No verified source' : 'ללא אימות רשמי';
}

/**
 * Evaluate a site's honest accessibility badge, status, and tooltip.
 *
 * Strictly preserves the distinction between:
 *  - Verified `wheelchair` (`yes` | `limited` | `no`) from explicit OSM/gov tags
 *  - Unverified fallback using `asset.stroller_accessible` ("נגיש לעגלות" / "Stroller OK")
 */
export function evaluateSiteAccessibility(asset, feed = accessibilityData, { lang = 'he' } = {}) {
  const isEn = lang === 'en';
  const entry = asset?.id != null ? feed?.sites?.[String(asset.id)] : null;
  const rawWheelchair = entry?.wheelchair;
  const wheelchair =
    rawWheelchair === 'yes' || rawWheelchair === 'limited' || rawWheelchair === 'no'
      ? rawWheelchair
      : 'unverified';

  const disabledParking = typeof entry?.disabled_parking === 'boolean' ? entry.disabled_parking : null;
  const accessibleToilets = typeof entry?.accessible_toilets === 'boolean' ? entry.accessible_toilets : null;
  const surface = Array.isArray(entry?.surface) ? entry.surface : [];
  const physicalHazardsForDogs = Array.isArray(entry?.physical_hazards_for_dogs)
    ? entry.physical_hazards_for_dogs
    : [];
  const source = entry?.source || 'none';
  const wheelchairEvidence = entry?.wheelchair_evidence || null;
  const officialUrl = feed?.sources?.official_verification_url || OFFICIAL_ACCESSIBILITY_URL;
  const sourceLabel = formatSourceLabel(entry, lang);

  const extraParts = [];
  if (disabledParking === true) extraParts.push(isEn ? 'disabled parking' : 'חניית נכים');
  if (accessibleToilets === true) extraParts.push(isEn ? 'accessible toilets' : 'שירותים מונגשים');
  if (physicalHazardsForDogs.length > 0) {
    const hz = formatDogHazards(physicalHazardsForDogs, lang).join(', ');
    extraParts.push(isEn ? `dog hazards: ${hz}` : `מכשולים אפשריים לכלב שירות: ${hz}`);
  }
  const extraSuffix = extraParts.length > 0 ? ` · ${extraParts.join(' · ')}` : '';

  if (wheelchair === 'yes') {
    return {
      wheelchair: 'yes',
      verified: true,
      badgeIcon: '♿',
      badgeLabel: isEn ? 'Wheelchair OK' : 'נגיש לנכים',
      badgeClass: 'bg-emerald-500/[0.12] text-emerald-700 dark:text-emerald-300 border-emerald-500/35',
      tooltip: isEn
        ? `Explicitly tagged wheelchair=yes (${sourceLabel})${extraSuffix}. Confirm current trail conditions at ${officialUrl}.`
        : `מסומן כנגיש לכיסא גלגלים (${sourceLabel})${extraSuffix}. מומלץ לאמת תנאים עדכניים באתר רט״ג.`,
      disabledParking,
      accessibleToilets,
      surface,
      physicalHazardsForDogs,
      source,
      wheelchairEvidence,
      officialUrl,
    };
  }

  if (wheelchair === 'limited') {
    return {
      wheelchair: 'limited',
      verified: true,
      badgeIcon: '♿',
      badgeLabel: isEn ? 'Partial access' : 'נגישות חלקית',
      badgeClass: 'bg-amber-500/[0.12] text-amber-800 dark:text-amber-300 border-amber-500/35',
      tooltip: isEn
        ? `Tagged wheelchair=limited (${sourceLabel}) — only part of the site is accessible${extraSuffix}. Verify before departure.`
        : `מסומן כנגישות חלקית לכיסא גלגלים (${sourceLabel}) — לא כל המקטעים נגישים${extraSuffix}. יש לאמת לפני היציאה.`,
      disabledParking,
      accessibleToilets,
      surface,
      physicalHazardsForDogs,
      source,
      wheelchairEvidence,
      officialUrl,
    };
  }

  if (wheelchair === 'no') {
    return {
      wheelchair: 'no',
      verified: true,
      badgeIcon: '♿',
      badgeLabel: isEn ? 'Not wheelchair OK' : 'לא נגיש לכיסא גלגלים',
      badgeClass: 'bg-red-500/10 text-red-700 dark:text-red-300 border-red-500/30',
      tooltip: isEn
        ? `Tagged wheelchair=no (${sourceLabel})${extraSuffix}.`
        : `מסומן כלא נגיש לכיסא גלגלים (${sourceLabel})${extraSuffix}.`,
      disabledParking,
      accessibleToilets,
      surface,
      physicalHazardsForDogs,
      source,
      wheelchairEvidence,
      officialUrl,
    };
  }

  // Honest fallback: `wheelchair === 'unverified'` — NEVER claim wheelchair access!
  if (asset?.stroller_accessible) {
    return {
      wheelchair: 'unverified',
      verified: false,
      badgeIcon: '✓',
      badgeLabel: isEn ? 'Stroller OK' : 'נגיש לעגלות',
      badgeClass: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
      tooltip: (isEn ? STROLLER_FALLBACK_TOOLTIP_EN : STROLLER_FALLBACK_TOOLTIP_HE) + extraSuffix,
      disabledParking,
      accessibleToilets,
      surface,
      physicalHazardsForDogs,
      source,
      wheelchairEvidence,
      officialUrl,
    };
  }

  return {
    wheelchair: 'unverified',
    verified: false,
    badgeIcon: '—',
    badgeLabel: isEn ? 'No Strollers' : 'לא לעגלות',
    badgeClass: null, // Caller applies neutral boxBg theme class
    tooltip: (isEn
      ? 'Not stroller-friendly. Wheelchair accessibility and physical service-dog trail safety are unverified.'
      : 'לא מיועד לעגלות. נגישות לכיסא גלגלים ובטיחות פיזית לכלב שירות לא אומתו במאגר.') + extraSuffix,
    disabledParking,
    accessibleToilets,
    surface,
    physicalHazardsForDogs,
    source,
    wheelchairEvidence,
    officialUrl,
  };
}

/**
 * Summarize verified vs unverified wheelchair counts across a list of proposals.
 * Used by AgentBotService for transparent, non-hallucinated disclaimers.
 */
export function summarizeProposalsAccessibility(proposals = [], feed = accessibilityData) {
  const summary = {
    total: 0,
    yes: [],
    limited: [],
    no: [],
    unverified: [],
    dogHazardSites: [],
  };
  for (const p of proposals) {
    summary.total += 1;
    const info = evaluateSiteAccessibility(p, feed);
    const label = p?.name || String(p?.id);
    summary[info.wheelchair].push(label);
    if (info.physicalHazardsForDogs.length > 0) {
      summary.dogHazardSites.push({
        name: label,
        hazards: info.physicalHazardsForDogs,
      });
    }
  }
  return summary;
}

export async function fetchAccessibilityFeed(fetchImpl = null) {
  if (!fetchImpl) {
    return accessibilityData;
  }
  const now = Date.now();
  if (cachedFeed && now - cachedAtMs < CACHE_TTL_MS) {
    return cachedFeed;
  }

  try {
    const resp = await fetchImpl('./accessibility_data.json', { cache: 'default' });
    if (!resp || !resp.ok) return null;
    const data = await resp.json();
    cachedFeed = data;
    cachedAtMs = now;
    return data;
  } catch {
    return null;
  }
}

export async function getSiteAccessibility(asset, { lang = 'he', fetchImpl } = {}) {
  const feed = await fetchAccessibilityFeed(fetchImpl);
  return evaluateSiteAccessibility(asset, feed, { lang });
}
