/**
 * LiveAlertsService.js — Non-Blocking Official Alerts Checker (F18 #33, $0 Cost)
 *
 * Reads the CORS-free static feed `live_alerts.json` (refreshed every 4h by GitHub Actions Cron)
 * and caches it in memory for 5 minutes.
 *
 * Honest Degradation Rules:
 * - Never blocks card rendering (UI opens immediately with a compact non-blocking spinner).
 * - Never crashes offline; cleanly returns `unverified` with the direct official INPA link.
 */

import { resolveSiteOfficialSource } from './OfficialSourceService.js';

const CACHE_TTL_MS = 5 * 60 * 1000;
let cachedFeed = null;
let cachedAtMs = 0;

export const DEFAULT_INPA_URL = 'https://www.parks.org.il/';

/** Clear internal cache (used by unit tests). */
export function resetLiveAlertsCache() {
  cachedFeed = null;
  cachedAtMs = 0;
}

/**
 * Format elapsed freshness cleanly in Hebrew or English.
 */
export function formatFreshnessLabel(isoTimestamp, lang = 'he', nowMs = Date.now()) {
  if (!isoTimestamp) return lang === 'en' ? 'Manual check recommended' : 'מומלץ לאמת ידנית';
  const ts = Date.parse(isoTimestamp);
  if (Number.isNaN(ts)) return lang === 'en' ? 'Manual check recommended' : 'מומלץ לאמת ידנית';

  const mins = Math.max(0, Math.round((nowMs - ts) / 60000));
  if (mins < 2) return lang === 'en' ? 'checked just now' : 'אומת הרגע';
  if (mins < 60) return lang === 'en' ? `checked ${mins}m ago` : `אומת לפני ${mins} דק׳`;
  const hrs = Math.round(mins / 60);
  if (hrs < 48) return lang === 'en' ? `checked ${hrs}h ago` : `אומת לפני ${hrs} ש׳`;
  const days = Math.round(hrs / 24);
  return lang === 'en' ? `checked ${days}d ago` : `אומת לפני ${days} ימים`;
}

/**
 * Resolve alert summary for a specific asset against a parsed live_alerts.json payload.
 */
export function evaluateSiteAlerts(asset, feed, { lang = 'he', nowMs = Date.now() } = {}) {
  const source = resolveSiteOfficialSource(asset, { lang });
  const officialUrl = source.url;
  const officialLabel = source.label;
  if (!feed || typeof feed !== 'object' || !Array.isArray(feed.alerts)) {
    return {
      status: 'unverified',
      alerts: [],
      lastVerifiedAt: null,
      freshnessLabel: lang === 'en' ? 'Verify directly' : 'אימות ידני באתר הרשמי',
      officialUrl,
      officialLabel,
      officialSourceType: source.sourceType,
      reachableSources: 0,
      totalSources: 0,
    };
  }

  const sources = Array.isArray(feed.sources) ? feed.sources : [];
  const reachableSources = sources.filter((s) => s.status === 'ok').length;
  const siteAlerts = feed.alerts.filter((a) => Number(a.site_id) === Number(asset?.id));

  const verifiedTs = feed.last_verified_at ? Date.parse(feed.last_verified_at) : NaN;
  const ageHours = Number.isNaN(verifiedTs) ? null : Math.max(0, (nowMs - verifiedTs) / 3600000);
  const isStale = ageHours === null || ageHours > 24;
  const staleDays = ageHours !== null ? Math.max(1, Math.round(ageHours / 24)) : null;

  let status = reachableSources > 0 ? 'clear' : 'unverified';
  if (siteAlerts.some((a) => a.severity === 'danger')) status = 'danger';
  else if (siteAlerts.some((a) => a.severity === 'warning')) status = 'warning';

  const alertUrl = siteAlerts[0]?.source_url;
  const primaryUrl = alertUrl || officialUrl;
  const primaryLabel = alertUrl ? (lang === 'en' ? 'Official Alert ↗' : 'מקור רשמי ↗') : officialLabel;

  const freshnessLabel = formatFreshnessLabel(feed.last_verified_at, lang, nowMs);
  const staleLabel = isStale
    ? (staleDays
        ? (lang === 'en' ? `Checked ${staleDays}d ago — verify on official site` : `נבדק לפני ${staleDays} ימים — מומלץ לאמת באתר הרשמי`)
        : (lang === 'en' ? 'Alert check outdated — verify on official site' : 'בדיקה לא מעודכנת — מומלץ לאמת באתר הרשמי'))
    : freshnessLabel;

  return {
    status,
    alerts: siteAlerts,
    lastVerifiedAt: feed.last_verified_at || null,
    ageHours,
    isStale,
    freshnessLabel,
    staleLabel,
    officialUrl: primaryUrl,
    officialLabel: primaryLabel,
    officialSourceType: alertUrl ? 'official' : source.sourceType,
    reachableSources,
    totalSources: sources.length,
  };
}

/**
 * Fetch `live_alerts.json` (CORS-free, same-origin) with 5-minute memory cache.
 */
export async function fetchLiveAlertsFeed(fetchImpl = (typeof fetch !== 'undefined' ? fetch : null)) {
  const now = Date.now();
  if (cachedFeed && now - cachedAtMs < CACHE_TTL_MS) {
    return cachedFeed;
  }
  if (!fetchImpl) return null;

  const base = (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) ? import.meta.env.BASE_URL : './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const url = `${normalizedBase}live_alerts.json`;

  try {
    const resp = await fetchImpl(url, { cache: 'no-cache' });
    if (!resp || !resp.ok) return null;
    const data = await resp.json();
    cachedFeed = data;
    cachedAtMs = now;
    return data;
  } catch {
    return null;
  }
}

/**
 * Non-blocking helper called by FloatingMapCard when a site is selected.
 */
export async function checkSiteLiveAlerts(asset, { lang = 'he', fetchImpl } = {}) {
  const feed = await fetchLiveAlertsFeed(fetchImpl);
  return evaluateSiteAlerts(asset, feed, { lang });
}
