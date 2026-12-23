/**
 * FieldReportsService.js — Community Field Reports Data Flywheel (F19 #34, $0 Cost)
 *
 * Local-First + Deploy-Ready Cloudflare Workers + D1 client.
 *
 * Privacy & Safety Guarantees (Locked-In):
 * - ZERO free text: strictly structured 3-tap enum micro-reports across 4 categories.
 *   Any payload with unexpected keys (note, comment, text, message, lat, lng, etc.) is rejected.
 * - ZERO GPS storage/transmission: optional proximity verification computes Haversine
 *   distance locally (<= 2.0 km) and ONLY outputs the boolean `geo_verified`.
 * - Auto-expiring TTLs: parking/crowd = 4h, water/trail = 48h.
 * - No-login anti-spam: rate-limited to 1 report per site per category per hour.
 * - $0 Local-First: uses localStorage when VITE_FIELD_REPORTS_API_URL is unset,
 *   and degrades gracefully to local store when offline or if Worker is unreachable.
 */

export const GEO_VERIFY_RADIUS_KM = 2.0;
export const RATE_LIMIT_MS = 60 * 60 * 1000; // 1 hour per site + category

export const STORAGE_KEY = 'tiyuli_field_reports_v1';
export const RATE_LIMIT_STORAGE_KEY = 'tiyuli_field_reports_rate_v1';

const EARTH_RADIUS_KM = 6371;
const HOUR_MS = 60 * 60 * 1000;

export const REPORT_TTL_MS = Object.freeze({
  parking: 4 * HOUR_MS,
  water: 48 * HOUR_MS,
  trail: 48 * HOUR_MS,
  crowd: 4 * HOUR_MS,
});

export const REPORT_CATEGORIES = Object.freeze({
  parking: Object.freeze({
    id: 'parking',
    label_he: 'חניה',
    label_en: 'Parking',
    ttl_ms: REPORT_TTL_MS.parking,
    statuses: Object.freeze([
      Object.freeze({ value: 'open', label_he: 'פנוי', label_en: 'Open', tone: 'safe' }),
      Object.freeze({ value: 'limited', label_he: 'מתמלא', label_en: 'Filling up', tone: 'warn' }),
      Object.freeze({ value: 'full', label_he: 'מלא', label_en: 'Full', tone: 'danger' }),
    ]),
  }),
  water: Object.freeze({
    id: 'water',
    label_he: 'מים',
    label_en: 'Water',
    ttl_ms: REPORT_TTL_MS.water,
    statuses: Object.freeze([
      Object.freeze({ value: 'clear', label_he: 'צלול', label_en: 'Clear', tone: 'safe' }),
      Object.freeze({ value: 'muddy', label_he: 'עכור', label_en: 'Muddy', tone: 'warn' }),
      Object.freeze({ value: 'dry', label_he: 'אין מים', label_en: 'Dry', tone: 'danger' }),
    ]),
  }),
  trail: Object.freeze({
    id: 'trail',
    label_he: 'שביל',
    label_en: 'Trail',
    ttl_ms: REPORT_TTL_MS.trail,
    statuses: Object.freeze([
      Object.freeze({ value: 'open', label_he: 'פתוח', label_en: 'Open', tone: 'safe' }),
      Object.freeze({ value: 'muddy', label_he: 'בוצי', label_en: 'Muddy', tone: 'warn' }),
      Object.freeze({ value: 'closed', label_he: 'סגור', label_en: 'Closed', tone: 'danger' }),
    ]),
  }),
  crowd: Object.freeze({
    id: 'crowd',
    label_he: 'עומס',
    label_en: 'Crowd',
    ttl_ms: REPORT_TTL_MS.crowd,
    statuses: Object.freeze([
      Object.freeze({ value: 'calm', label_he: 'רגוע', label_en: 'Calm', tone: 'safe' }),
      Object.freeze({ value: 'busy', label_he: 'עמוס', label_en: 'Busy', tone: 'warn' }),
    ]),
  }),
});

export const CATEGORY_ORDER = Object.freeze(['parking', 'water', 'trail', 'crowd']);

const ALLOWED_PAYLOAD_KEYS = new Set(['site_id', 'category', 'status', 'geo_verified']);
const ALLOWED_STATUSES_BY_CATEGORY = Object.freeze(
  Object.fromEntries(
    CATEGORY_ORDER.map((cat) => [cat, new Set(REPORT_CATEGORIES[cat].statuses.map((s) => s.value))])
  )
);

const SAFE_SLUG_RE = /^[a-zA-Z0-9_-]{1,64}$/;

// In-memory fallback store (used when localStorage is unavailable, e.g., Node/SSR/private mode)
let memoryReports = [];
let memoryRateLimits = {};

function hasOwn(obj, key) {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

function getDefaultStorage() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function getConfiguredApiUrl(overrideUrl) {
  const raw =
    overrideUrl !== undefined
      ? overrideUrl
      : typeof import.meta !== 'undefined' && import.meta.env?.VITE_FIELD_REPORTS_API_URL
        ? import.meta.env.VITE_FIELD_REPORTS_API_URL
        : '';
  const trimmed = typeof raw === 'string' ? raw.trim().replace(/\/+$/, '') : '';
  return trimmed || null;
}

function normalizeSiteId(siteId) {
  if (typeof siteId === 'number' && Number.isInteger(siteId) && siteId > 0) {
    return siteId;
  }
  if (typeof siteId === 'string') {
    const trimmed = siteId.trim();
    if (/^\d+$/.test(trimmed)) {
      const asNum = Number(trimmed);
      if (Number.isSafeInteger(asNum) && asNum > 0) return asNum;
    }
    if (SAFE_SLUG_RE.test(trimmed)) return trimmed;
  }
  return null;
}

function isValidCoordPair(lat, lng) {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

/**
 * Full-precision Haversine distance in km (internal use for strict <= 2.0 km boundary).
 * Never caches, logs, or returns coordinates.
 */
function exactHaversineKm(lat1, lng1, lat2, lng2) {
  const toRad = Math.PI / 180;
  const dLat = (lat2 - lat1) * toRad;
  const dLng = (lng2 - lng1) * toRad;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * toRad) *
      Math.cos(lat2 * toRad) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

/**
 * Compute privacy-first proximity verification boolean (`<= 2.0 km`).
 * Accepts coords as `{ lat, lng }` or GeolocationCoordinates `{ latitude, longitude }`.
 * NEVER stores, mutates, or returns raw coordinates.
 */
export function checkGeoProximity(site, coords) {
  if (!site || !coords || typeof site !== 'object' || typeof coords !== 'object') {
    return false;
  }
  const siteLat = site.lat;
  const siteLng = site.lng;
  const userLat = hasOwn(coords, 'latitude') ? coords.latitude : coords.lat;
  const userLng = hasOwn(coords, 'longitude') ? coords.longitude : coords.lng;

  if (!isValidCoordPair(siteLat, siteLng) || !isValidCoordPair(userLat, userLng)) {
    return false;
  }

  return exactHaversineKm(siteLat, siteLng, userLat, userLng) <= GEO_VERIFY_RADIUS_KM;
}

/**
 * Strictly validate an outbound/inbound report payload.
 * Rejects ANY key not in `{ site_id, category, status, geo_verified }` —
 * blocking all free-text fields (note, comment, text, message...) and all GPS fields (lat, lng...).
 */
export function validateReportPayload(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { valid: false, error: 'invalid_payload' };
  }

  const keys = Object.keys(payload);
  const rejectedFields = keys.filter((k) => !ALLOWED_PAYLOAD_KEYS.has(k));
  if (rejectedFields.length > 0) {
    return { valid: false, error: 'unexpected_field', rejectedFields };
  }

  const siteId = normalizeSiteId(payload.site_id);
  if (siteId === null) {
    return { valid: false, error: 'invalid_site_id' };
  }

  const { category, status } = payload;
  if (typeof category !== 'string' || !hasOwn(ALLOWED_STATUSES_BY_CATEGORY, category)) {
    return { valid: false, error: 'invalid_category' };
  }

  if (typeof status !== 'string' || !ALLOWED_STATUSES_BY_CATEGORY[category].has(status)) {
    return { valid: false, error: 'invalid_status' };
  }

  let geoVerified = false;
  if (payload.geo_verified !== undefined) {
    if (typeof payload.geo_verified !== 'boolean') {
      return { valid: false, error: 'invalid_geo_verified' };
    }
    geoVerified = payload.geo_verified;
  }

  return {
    valid: true,
    sanitized: {
      site_id: siteId,
      category,
      status,
      geo_verified: geoVerified,
    },
  };
}

function isReportActive(report, nowMs) {
  if (!report || typeof report !== 'object') return false;
  const ttl = REPORT_TTL_MS[report.category];
  if (!ttl || typeof report.created_at !== 'number' || !Number.isFinite(report.created_at)) {
    return false;
  }
  const age = nowMs - report.created_at;
  return age >= 0 && age <= ttl;
}

function sanitizeStoredReport(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const validated = validateReportPayload({
    site_id: raw.site_id,
    category: raw.category,
    status: raw.status,
    geo_verified: Boolean(raw.geo_verified),
  });
  if (!validated.valid) return null;
  const createdAt = typeof raw.created_at === 'number' && Number.isFinite(raw.created_at)
    ? raw.created_at
    : null;
  if (createdAt === null) return null;

  return {
    id: typeof raw.id === 'string' || typeof raw.id === 'number' ? raw.id : `r_${createdAt}_${validated.sanitized.category}`,
    ...validated.sanitized,
    created_at: createdAt,
  };
}

function loadAllReports(storage) {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return [...memoryReports];
  try {
    const raw = store.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(sanitizeStoredReport).filter(Boolean);
  } catch {
    return [...memoryReports];
  }
}

function saveAllReports(reports, storage) {
  const sanitized = reports.map(sanitizeStoredReport).filter(Boolean);
  memoryReports = sanitized;
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return;
  try {
    store.setItem(STORAGE_KEY, JSON.stringify(sanitized));
  } catch {
    // Gracefully keep memory copy when quota exceeded or blocked
  }
}

function loadRateLimits(storage) {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return { ...memoryRateLimits };
  try {
    const raw = store.getItem(RATE_LIMIT_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return { ...memoryRateLimits };
  }
}

function saveRateLimits(map, storage) {
  memoryRateLimits = { ...map };
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return;
  try {
    store.setItem(RATE_LIMIT_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage write errors
  }
}

function generateReportId(nowMs) {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `fr_${nowMs}_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Clear all local & in-memory field reports and rate-limit timestamps (used by tests).
 */
export function resetFieldReportsStore(storage) {
  memoryReports = [];
  memoryRateLimits = {};
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return;
  try {
    store.removeItem(STORAGE_KEY);
    store.removeItem(RATE_LIMIT_STORAGE_KEY);
  } catch {
    // Ignore storage removal errors
  }
}

/**
 * Get active (non-expired) reports for a site from the local store, newest first.
 */
export function getSiteReports(siteId, nowMs = Date.now(), options = {}) {
  const normalizedId = normalizeSiteId(siteId);
  if (normalizedId === null) return [];
  const all = loadAllReports(options.storage);
  const active = all.filter((r) => isReportActive(r, nowMs));
  // Opportunistically prune expired items if any were removed
  if (active.length !== all.length) {
    saveAllReports(active, options.storage);
  }
  return active
    .filter((r) => String(r.site_id) === String(normalizedId))
    .sort((a, b) => b.created_at - a.created_at);
}

/**
 * Fetch active reports from the configured Cloudflare Worker (if set),
 * merge into local store, and gracefully fall back to local store offline.
 */
export async function fetchSiteReports(siteId, nowMs = Date.now(), options = {}) {
  const normalizedId = normalizeSiteId(siteId);
  if (normalizedId === null) return [];

  const apiUrl = getConfiguredApiUrl(options.apiUrl);
  const fetchImpl = options.fetchImpl !== undefined
    ? options.fetchImpl
    : typeof fetch !== 'undefined'
      ? fetch
      : null;

  if (!apiUrl || !fetchImpl) {
    return getSiteReports(normalizedId, nowMs, options);
  }

  try {
    const resp = await fetchImpl(
      `${apiUrl}/reports?site_id=${encodeURIComponent(String(normalizedId))}`,
      { method: 'GET', headers: { Accept: 'application/json' } }
    );
    if (!resp || !resp.ok) {
      return getSiteReports(normalizedId, nowMs, options);
    }
    const data = await resp.json();
    const remoteRaw = Array.isArray(data?.reports) ? data.reports : [];
    const remoteActive = remoteRaw
      .map(sanitizeStoredReport)
      .filter((r) => r && isReportActive(r, nowMs) && String(r.site_id) === String(normalizedId));

    const existing = loadAllReports(options.storage).filter((r) => isReportActive(r, nowMs));
    const otherSites = existing.filter((r) => String(r.site_id) !== String(normalizedId));
    const localSameSite = existing.filter((r) => String(r.site_id) === String(normalizedId));

    const byId = new Map();
    for (const r of [...remoteActive, ...localSameSite]) {
      byId.set(String(r.id), r);
    }
    const mergedSite = [...byId.values()].sort((a, b) => b.created_at - a.created_at);
    saveAllReports([...otherSites, ...mergedSite], options.storage);
    return mergedSite;
  } catch {
    return getSiteReports(normalizedId, nowMs, options);
  }
}

/**
 * Submit a structured 3-tap micro-report for a site.
 * - Rejects any unexpected/free-text fields.
 * - Enforces 1 report per site per category per hour (client-side + Worker-side).
 * - Computes `geo_verified` in memory from optional `coords`; NEVER stores or transmits `coords`.
 */
export async function submitSiteReport(site, input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, error: 'invalid_payload' };
  }

  const {
    category,
    status,
    coords = null,
    nowMs = Date.now(),
    apiUrl: apiUrlOverride,
    fetchImpl: fetchOverride,
    storage,
    ...extraFields
  } = input;

  const geoVerified = coords ? checkGeoProximity(site, coords) : false;

  const payloadToValidate = {
    site_id: site?.id,
    category,
    status,
    geo_verified: geoVerified,
    ...extraFields,
  };

  const validated = validateReportPayload(payloadToValidate);
  if (!validated.valid) {
    return {
      ok: false,
      error: validated.error,
      ...(validated.rejectedFields ? { rejectedFields: validated.rejectedFields } : {}),
    };
  }

  const { site_id: siteId, category: validCategory, status: validStatus, geo_verified } =
    validated.sanitized;

  // Client-side rate limit: 1 report per site per category per hour
  const rateKey = `${siteId}:${validCategory}`;
  const rateLimits = loadRateLimits(storage);
  const lastSubmittedAt = rateLimits[rateKey];
  if (typeof lastSubmittedAt === 'number' && nowMs - lastSubmittedAt < RATE_LIMIT_MS && nowMs >= lastSubmittedAt) {
    return {
      ok: false,
      error: 'rate_limited',
      retryAfterMs: RATE_LIMIT_MS - (nowMs - lastSubmittedAt),
    };
  }

  const persistLocal = (report) => {
    const existing = loadAllReports(storage).filter((r) => isReportActive(r, nowMs));
    const deduped = existing.filter((r) => String(r.id) !== String(report.id));
    saveAllReports([report, ...deduped], storage);
    rateLimits[rateKey] = nowMs;
    saveRateLimits(rateLimits, storage);
  };

  const apiUrl = getConfiguredApiUrl(apiUrlOverride);
  const fetchImpl = fetchOverride !== undefined
    ? fetchOverride
    : typeof fetch !== 'undefined'
      ? fetch
      : null;

  if (apiUrl && fetchImpl) {
    try {
      // Strictly send ONLY the 4 sanitized fields — ZERO GPS, ZERO free text
      const resp = await fetchImpl(`${apiUrl}/reports`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(validated.sanitized),
      });

      if (resp.status === 429) {
        let retryAfterMs = RATE_LIMIT_MS;
        try {
          const errBody = await resp.json();
          if (typeof errBody?.retry_after_ms === 'number') retryAfterMs = errBody.retry_after_ms;
        } catch {
          // keep default
        }
        return { ok: false, error: 'rate_limited', source: 'remote', retryAfterMs };
      }

      if (resp.status >= 400 && resp.status < 500) {
        let errorCode = 'invalid_payload';
        try {
          const errBody = await resp.json();
          if (typeof errBody?.error === 'string') errorCode = errBody.error;
        } catch {
          // keep default
        }
        return { ok: false, error: errorCode, source: 'remote' };
      }

      if (resp.ok) {
        let remoteReport = null;
        try {
          const body = await resp.json();
          remoteReport = sanitizeStoredReport(body?.report);
        } catch {
          // synthesize from sanitized payload below
        }
        const report = remoteReport || {
          id: generateReportId(nowMs),
          site_id: siteId,
          category: validCategory,
          status: validStatus,
          geo_verified,
          created_at: nowMs,
        };
        persistLocal(report);
        return { ok: true, report, source: 'remote' };
      }
      // 5xx falls through to graceful local fallback
    } catch {
      // Offline / network failure falls through to graceful local fallback
    }

    const fallbackReport = {
      id: generateReportId(nowMs),
      site_id: siteId,
      category: validCategory,
      status: validStatus,
      geo_verified,
      created_at: nowMs,
    };
    persistLocal(fallbackReport);
    return { ok: true, report: fallbackReport, source: 'local_fallback' };
  }

  const localReport = {
    id: generateReportId(nowMs),
    site_id: siteId,
    category: validCategory,
    status: validStatus,
    geo_verified,
    created_at: nowMs,
  };
  persistLocal(localReport);
  return { ok: true, report: localReport, source: 'local' };
}

/**
 * Aggregate the latest active summary for each of the 4 categories.
 * Expired reports are excluded automatically.
 */
export function getLatestSummaryByCategory(siteId, nowMs = Date.now(), options = {}) {
  const reports = getSiteReports(siteId, nowMs, options);
  const summary = {
    parking: null,
    water: null,
    trail: null,
    crowd: null,
  };

  for (const cat of CATEGORY_ORDER) {
    const catReports = reports.filter((r) => r.category === cat);
    if (catReports.length === 0) continue;

    // `reports` is already sorted newest-first
    const latest = catReports[0];
    const countsByStatus = {};
    let verifiedCount = 0;

    for (const r of catReports) {
      countsByStatus[r.status] = (countsByStatus[r.status] || 0) + 1;
      if (r.geo_verified) verifiedCount += 1;
    }

    summary[cat] = {
      category: cat,
      status: latest.status,
      geo_verified: Boolean(latest.geo_verified),
      any_geo_verified: verifiedCount > 0,
      created_at: latest.created_at,
      expires_at: latest.created_at + REPORT_TTL_MS[cat],
      report_count: catReports.length,
      verified_count: verifiedCount,
      counts_by_status: countsByStatus,
    };
  }

  return summary;
}

/**
 * Format elapsed freshness cleanly in Hebrew or English (e.g. "לפני 12 דק׳" / "12m ago").
 */
export function formatReportFreshness(createdAtMs, lang = 'he', nowMs = Date.now()) {
  if (typeof createdAtMs !== 'number' || !Number.isFinite(createdAtMs)) return '';
  const mins = Math.max(0, Math.round((nowMs - createdAtMs) / 60000));
  if (mins < 1) return lang === 'en' ? 'just now' : 'הרגע';
  if (mins < 60) return lang === 'en' ? `${mins}m ago` : `לפני ${mins} דק׳`;
  const hrs = Math.round(mins / 60);
  if (hrs < 48) return lang === 'en' ? `${hrs}h ago` : `לפני ${hrs} ש׳`;
  const days = Math.round(hrs / 24);
  return lang === 'en' ? `${days}d ago` : `לפני ${days} ימים`;
}

/**
 * Lookup helper for status metadata (label + semantic tone).
 */
export function getStatusMeta(category, status) {
  const cat = REPORT_CATEGORIES[category];
  if (!cat) return null;
  return cat.statuses.find((s) => s.value === status) || null;
}

export function isFieldReportsRemoteEnabled(overrideUrl) {
  return Boolean(getConfiguredApiUrl(overrideUrl));
}
