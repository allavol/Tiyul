import { describe, it, expect, beforeEach } from 'vitest';
import {
  REPORT_CATEGORIES,
  REPORT_TTL_MS,
  GEO_VERIFY_RADIUS_KM,
  RATE_LIMIT_MS,
  STORAGE_KEY,
  validateReportPayload,
  checkGeoProximity,
  getSiteReports,
  fetchSiteReports,
  submitSiteReport,
  getLatestSummaryByCategory,
  resetFieldReportsStore,
  formatReportFreshness,
} from '../src/services/FieldReportsService.js';
import workerHandler, { hashDailyIp, validateWorkerPayload } from '../workers/field-reports/src/index.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => {
      map.set(k, String(v));
    },
    removeItem: (k) => {
      map.delete(k);
    },
    dump: () => Object.fromEntries(map.entries()),
  };
}

/**
 * Lightweight in-memory D1 mock matching Cloudflare Worker D1 API
 * (prepare/bind/first/all/run/batch) so we can verify Worker logic directly.
 */
function createMockD1() {
  let nextId = 1;
  const reports = [];
  const rateLimits = new Map();

  function makeStatement(sql, params = []) {
    return {
      bind(...args) {
        return makeStatement(sql, args);
      },
      async first() {
        if (sql.includes('FROM rate_limits')) {
          const [ipHash, siteId, category] = params;
          const row = rateLimits.get(`${ipHash}:${siteId}:${category}`);
          return row ? { ...row } : null;
        }
        return null;
      },
      async all() {
        if (sql.includes('FROM field_reports')) {
          const [siteId, minCreatedAt] = params;
          const results = reports
            .filter((r) => String(r.site_id) === String(siteId) && r.created_at >= Number(minCreatedAt))
            .sort((a, b) => b.created_at - a.created_at)
            .slice(0, 200);
          return { results };
        }
        return { results: [] };
      },
      async run() {
        if (sql.includes('INSERT INTO field_reports')) {
          const [site_id, category, status, geo_verified, created_at] = params;
          const id = nextId++;
          reports.push({ id, site_id, category, status, geo_verified, created_at });
          return { success: true, meta: { last_row_id: id } };
        }
        if (sql.includes('INSERT INTO rate_limits')) {
          const [ip_day_hash, site_id, category, last_reported_at] = params;
          rateLimits.set(`${ip_day_hash}:${site_id}:${category}`, {
            ip_day_hash,
            site_id,
            category,
            last_reported_at,
          });
          return { success: true };
        }
        if (sql.includes('DELETE FROM field_reports')) {
          const [cutoff] = params;
          for (let i = reports.length - 1; i >= 0; i--) {
            if (reports[i].created_at < cutoff) reports.splice(i, 1);
          }
          return { success: true };
        }
        if (sql.includes('DELETE FROM rate_limits')) {
          const [cutoff] = params;
          for (const [key, val] of rateLimits.entries()) {
            if (val.last_reported_at < cutoff) rateLimits.delete(key);
          }
          return { success: true };
        }
        return { success: true };
      },
    };
  }

  return {
    prepare: (sql) => makeStatement(sql),
    batch: async (stmts) => Promise.all(stmts.map((s) => s.run())),
    _reports: reports,
    _rateLimits: rateLimits,
  };
}

const TEL_DAN = { id: 101, name: 'שמורת טבע תל דן', lat: 33.2486, lng: 35.6522 };
const MASADA = { id: 102, name: 'מצדה', lat: 31.3156, lng: 35.3535 };
const BASE_TIME = Date.parse('2026-12-23T10:00:00Z');
const HOUR_MS = 60 * 60 * 1000;

describe('F19 (#34): Community Field Reports Data Flywheel', () => {
  let storage;

  beforeEach(() => {
    storage = createMemoryStorage();
    resetFieldReportsStore(storage);
  });

  it('defines exact 4 categories, enums, Hebrew labels, and TTLs', () => {
    expect(GEO_VERIFY_RADIUS_KM).toBe(2.0);
    expect(REPORT_TTL_MS).toEqual({
      parking: 4 * HOUR_MS,
      water: 48 * HOUR_MS,
      trail: 48 * HOUR_MS,
      crowd: 4 * HOUR_MS,
    });

    expect(REPORT_CATEGORIES.parking.statuses.map((s) => [s.value, s.label_he])).toEqual([
      ['open', 'פנוי'],
      ['limited', 'מתמלא'],
      ['full', 'מלא'],
    ]);
    expect(REPORT_CATEGORIES.water.statuses.map((s) => [s.value, s.label_he])).toEqual([
      ['clear', 'צלול'],
      ['muddy', 'עכור'],
      ['dry', 'אין מים'],
    ]);
    expect(REPORT_CATEGORIES.trail.statuses.map((s) => [s.value, s.label_he])).toEqual([
      ['open', 'פתוח'],
      ['muddy', 'בוצי'],
      ['closed', 'סגור'],
    ]);
    expect(REPORT_CATEGORIES.crowd.statuses.map((s) => [s.value, s.label_he])).toEqual([
      ['calm', 'רגוע'],
      ['busy', 'עמוס'],
    ]);
  });

  it('strictly validates enums and rejects free-text or GPS fields', () => {
    const ok = validateReportPayload({
      site_id: 101,
      category: 'parking',
      status: 'limited',
      geo_verified: true,
    });
    expect(ok).toEqual({
      valid: true,
      sanitized: { site_id: 101, category: 'parking', status: 'limited', geo_verified: true },
    });

    // Rejects mismatched status for category
    expect(validateReportPayload({ site_id: 101, category: 'crowd', status: 'dry' }).valid).toBe(false);
    // Rejects unknown category & prototype keys
    expect(validateReportPayload({ site_id: 101, category: 'toString', status: 'open' }).valid).toBe(false);
    expect(validateReportPayload({ site_id: 101, category: 'weather', status: 'hot' }).valid).toBe(false);
    // Rejects non-boolean geo_verified
    expect(validateReportPayload({ site_id: 101, category: 'water', status: 'clear', geo_verified: 'yes' }).valid).toBe(false);

    // Rejects free-text fields
    for (const badField of ['note', 'comment', 'text', 'message', 'description']) {
      const res = validateReportPayload({
        site_id: 101,
        category: 'parking',
        status: 'open',
        [badField]: 'spam text',
      });
      expect(res.valid).toBe(false);
      expect(res.error).toBe('unexpected_field');
      expect(res.rejectedFields).toContain(badField);
    }

    // Rejects raw GPS fields
    for (const gpsField of ['lat', 'lng', 'latitude', 'longitude', 'coords']) {
      const res = validateReportPayload({
        site_id: 101,
        category: 'trail',
        status: 'open',
        [gpsField]: 33.2486,
      });
      expect(res.valid).toBe(false);
      expect(res.error).toBe('unexpected_field');
    }
  });

  it('rejects free-text extras passed directly to submitSiteReport', async () => {
    const res = await submitSiteReport(TEL_DAN, {
      category: 'parking',
      status: 'open',
      note: 'unexpected free text',
      nowMs: BASE_TIME,
      storage,
      apiUrl: null,
    });
    expect(res.ok).toBe(false);
    expect(res.error).toBe('unexpected_field');
    expect(getSiteReports(TEL_DAN.id, BASE_TIME, { storage })).toEqual([]);
  });

  it('computes Haversine <= 2.0 km geo_verified accurately without ever persisting GPS', async () => {
    // 0 km
    expect(checkGeoProximity(TEL_DAN, { lat: TEL_DAN.lat, lng: TEL_DAN.lng })).toBe(true);
    // ~1.1 km north (0.01 deg lat ~= 1.11 km)
    expect(checkGeoProximity(TEL_DAN, { latitude: TEL_DAN.lat + 0.01, longitude: TEL_DAN.lng })).toBe(true);
    // ~2.05 km north (0.0185 deg lat ~= 2.057 km) -> must be FALSE
    expect(checkGeoProximity(TEL_DAN, { lat: TEL_DAN.lat + 0.0185, lng: TEL_DAN.lng })).toBe(false);
    // ~10 km away -> FALSE
    expect(checkGeoProximity(TEL_DAN, { lat: TEL_DAN.lat + 0.09, lng: TEL_DAN.lng })).toBe(false);
    // Invalid / missing coords -> FALSE
    expect(checkGeoProximity(TEL_DAN, null)).toBe(false);
    expect(checkGeoProximity(TEL_DAN, { lat: NaN, lng: 35.65 })).toBe(false);
    expect(checkGeoProximity(TEL_DAN, { lat: 999, lng: 35.65 })).toBe(false);

    // Submit with real coords inside 2km
    const res = await submitSiteReport(TEL_DAN, {
      category: 'water',
      status: 'clear',
      coords: { latitude: TEL_DAN.lat + 0.005, longitude: TEL_DAN.lng + 0.002 },
      nowMs: BASE_TIME,
      storage,
      apiUrl: null,
    });
    expect(res.ok).toBe(true);
    expect(res.report.geo_verified).toBe(true);

    // Verify ZERO GPS coordinates exist anywhere in returned report or persisted storage
    const serializedReport = JSON.stringify(res.report);
    const serializedStorage = storage.getItem(STORAGE_KEY) || '';
    for (const forbidden of ['33.2536', '35.6542', 'lat', 'lng', 'latitude', 'longitude', 'coords']) {
      expect(serializedReport).not.toContain(forbidden);
      expect(serializedStorage).not.toContain(forbidden);
    }
  });

  it('enforces 4h TTL for parking/crowd and 48h TTL for water/trail', async () => {
    await submitSiteReport(TEL_DAN, { category: 'parking', status: 'full', nowMs: BASE_TIME, storage, apiUrl: null });
    await submitSiteReport(TEL_DAN, { category: 'crowd', status: 'busy', nowMs: BASE_TIME, storage, apiUrl: null });
    await submitSiteReport(TEL_DAN, { category: 'water', status: 'clear', nowMs: BASE_TIME, storage, apiUrl: null });
    await submitSiteReport(TEL_DAN, { category: 'trail', status: 'muddy', nowMs: BASE_TIME, storage, apiUrl: null });

    // At +3h59m all 4 are active
    expect(getSiteReports(TEL_DAN.id, BASE_TIME + 4 * HOUR_MS - 60000, { storage })).toHaveLength(4);

    // At +4h01m parking & crowd expire, water & trail stay active
    const after4h = getSiteReports(TEL_DAN.id, BASE_TIME + 4 * HOUR_MS + 60000, { storage });
    expect(after4h.map((r) => r.category).sort()).toEqual(['trail', 'water']);

    // At +48h01m water & trail also expire
    expect(getSiteReports(TEL_DAN.id, BASE_TIME + 48 * HOUR_MS + 60000, { storage })).toEqual([]);
  });

  it('enforces 1-hour per-site per-category rate limit', async () => {
    const first = await submitSiteReport(TEL_DAN, {
      category: 'parking',
      status: 'open',
      nowMs: BASE_TIME,
      storage,
      apiUrl: null,
    });
    expect(first.ok).toBe(true);

    // Duplicate same site + same category within 1h -> blocked
    const dup = await submitSiteReport(TEL_DAN, {
      category: 'parking',
      status: 'full',
      nowMs: BASE_TIME + 15 * 60000,
      storage,
      apiUrl: null,
    });
    expect(dup.ok).toBe(false);
    expect(dup.error).toBe('rate_limited');
    expect(dup.retryAfterMs).toBe(RATE_LIMIT_MS - 15 * 60000);

    // Different category on same site -> allowed
    const diffCat = await submitSiteReport(TEL_DAN, {
      category: 'crowd',
      status: 'calm',
      nowMs: BASE_TIME + 15 * 60000,
      storage,
      apiUrl: null,
    });
    expect(diffCat.ok).toBe(true);

    // Same category on different site -> allowed
    const diffSite = await submitSiteReport(MASADA, {
      category: 'parking',
      status: 'limited',
      nowMs: BASE_TIME + 15 * 60000,
      storage,
      apiUrl: null,
    });
    expect(diffSite.ok).toBe(true);

    // Same site + same category after 1h -> allowed again
    const afterHour = await submitSiteReport(TEL_DAN, {
      category: 'parking',
      status: 'limited',
      nowMs: BASE_TIME + RATE_LIMIT_MS,
      storage,
      apiUrl: null,
    });
    expect(afterHour.ok).toBe(true);
  });

  it('aggregates latest non-expired summary per category accurately', async () => {
    await submitSiteReport(TEL_DAN, {
      category: 'parking',
      status: 'open',
      coords: { lat: TEL_DAN.lat, lng: TEL_DAN.lng },
      nowMs: BASE_TIME,
      storage,
      apiUrl: null,
    });
    await submitSiteReport(TEL_DAN, {
      category: 'parking',
      status: 'full',
      nowMs: BASE_TIME + HOUR_MS + 1000,
      storage,
      apiUrl: null,
    });
    await submitSiteReport(TEL_DAN, {
      category: 'water',
      status: 'clear',
      nowMs: BASE_TIME + 2 * HOUR_MS,
      storage,
      apiUrl: null,
    });

    const summary = getLatestSummaryByCategory(TEL_DAN.id, BASE_TIME + 2 * HOUR_MS + 5000, { storage });
    expect(summary.parking.status).toBe('full');
    expect(summary.parking.report_count).toBe(2);
    expect(summary.parking.verified_count).toBe(1);
    expect(summary.parking.any_geo_verified).toBe(true);
    expect(summary.parking.geo_verified).toBe(false); // latest report wasn't geo-verified
    expect(summary.parking.counts_by_status).toEqual({ open: 1, full: 1 });
    expect(summary.water.status).toBe('clear');
    expect(summary.trail).toBeNull();
    expect(summary.crowd).toBeNull();

    // Freshness formatting
    expect(formatReportFreshness(BASE_TIME, 'he', BASE_TIME + 12 * 60000)).toBe('לפני 12 דק׳');
    expect(formatReportFreshness(BASE_TIME, 'en', BASE_TIME + 12 * 60000)).toBe('12m ago');
  });

  it('integrates with Worker API via mock fetch (strict payload, 429, and offline fallback)', async () => {
    let sentBody = null;
    const mockFetchOk = async (url, init) => {
      expect(url).toBe('https://reports.example.workers.dev/reports');
      sentBody = JSON.parse(init.body);
      return {
        ok: true,
        status: 201,
        json: async () => ({
          ok: true,
          report: { id: 42, ...sentBody, created_at: BASE_TIME },
        }),
      };
    };

    const res = await submitSiteReport(TEL_DAN, {
      category: 'trail',
      status: 'open',
      coords: { lat: TEL_DAN.lat, lng: TEL_DAN.lng },
      nowMs: BASE_TIME,
      storage,
      apiUrl: 'https://reports.example.workers.dev/',
      fetchImpl: mockFetchOk,
    });
    expect(res.ok).toBe(true);
    expect(res.source).toBe('remote');
    expect(res.report.id).toBe(42);
    expect(sentBody).toEqual({
      site_id: 101,
      category: 'trail',
      status: 'open',
      geo_verified: true,
    });

    // Remote 429 surfaces rate_limited
    const mockFetch429 = async () => ({
      ok: false,
      status: 429,
      json: async () => ({ ok: false, error: 'rate_limited', retry_after_ms: 120000 }),
    });
    const rateRes = await submitSiteReport(MASADA, {
      category: 'crowd',
      status: 'busy',
      nowMs: BASE_TIME,
      storage,
      apiUrl: 'https://reports.example.workers.dev',
      fetchImpl: mockFetch429,
    });
    expect(rateRes.ok).toBe(false);
    expect(rateRes.error).toBe('rate_limited');
    expect(rateRes.source).toBe('remote');
    expect(rateRes.retryAfterMs).toBe(120000);

    // Offline network failure falls back gracefully to local store
    const mockFetchOffline = async () => {
      throw new Error('network down');
    };
    const fallbackRes = await submitSiteReport(MASADA, {
      category: 'water',
      status: 'muddy',
      nowMs: BASE_TIME,
      storage,
      apiUrl: 'https://reports.example.workers.dev',
      fetchImpl: mockFetchOffline,
    });
    expect(fallbackRes.ok).toBe(true);
    expect(fallbackRes.source).toBe('local_fallback');

    // fetchSiteReports merges remote reports cleanly
    const merged = await fetchSiteReports(TEL_DAN.id, BASE_TIME + 60000, {
      storage,
      apiUrl: 'https://reports.example.workers.dev',
      fetchImpl: async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          reports: [
            { id: 99, site_id: 101, category: 'crowd', status: 'calm', geo_verified: true, created_at: BASE_TIME + 30000 },
          ],
        }),
      }),
    });
    expect(merged.map((r) => r.id).sort((a, b) => a - b)).toEqual([42, 99]);
  });

  it('validates Cloudflare Worker handler end-to-end with mocked D1', async () => {
    const db = createMockD1();
    const env = { DB: db, ALLOWED_ORIGIN: 'https://allavol.github.io', RATE_LIMIT_SALT: 'test-salt' };

    // Hash never contains raw IP
    const ipHash = await hashDailyIp('203.0.113.7', env.RATE_LIMIT_SALT, Date.now());
    expect(ipHash).toMatch(/^[a-f0-9]{64}$/);
    expect(ipHash).not.toContain('203.0.113.7');

    // OPTIONS preflight
    const preflight = await workerHandler.fetch(
      new Request('https://w.example/reports', {
        method: 'OPTIONS',
        headers: { Origin: 'https://allavol.github.io' },
      }),
      env
    );
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get('Access-Control-Allow-Origin')).toBe('https://allavol.github.io');

    // Health check
    const health = await workerHandler.fetch(new Request('https://w.example/health'), env);
    expect(health.status).toBe(200);

    // Reject free-text payload
    const badText = await workerHandler.fetch(
      new Request('https://w.example/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.7' },
        body: JSON.stringify({ site_id: 101, category: 'parking', status: 'open', note: 'spam' }),
      }),
      env
    );
    expect(badText.status).toBe(400);
    expect((await badText.json()).error).toBe('unexpected_field');

    // Reject raw GPS payload
    expect(validateWorkerPayload({ site_id: 101, category: 'water', status: 'clear', lat: 33.2 }).valid).toBe(false);

    // Valid POST -> 201
    const created = await workerHandler.fetch(
      new Request('https://w.example/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.7' },
        body: JSON.stringify({ site_id: 101, category: 'parking', status: 'limited', geo_verified: true }),
      }),
      env
    );
    expect(created.status).toBe(201);
    const createdJson = await created.json();
    expect(createdJson.ok).toBe(true);
    expect(createdJson.report.geo_verified).toBe(true);

    // Second POST same IP/site/category within 1h -> 429
    const limited = await workerHandler.fetch(
      new Request('https://w.example/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.7' },
        body: JSON.stringify({ site_id: 101, category: 'parking', status: 'full', geo_verified: false }),
      }),
      env
    );
    expect(limited.status).toBe(429);
    expect(limited.headers.get('Retry-After')).toBeTruthy();

    // Verify stored rate_limits key never holds raw IP
    for (const key of db._rateLimits.keys()) {
      expect(key).not.toContain('203.0.113.7');
    }

    // Seed an expired parking row (> 4h ago) directly and verify GET filters it out
    db._reports.push({
      id: 999,
      site_id: '101',
      category: 'crowd',
      status: 'busy',
      geo_verified: 0,
      created_at: Date.now() - 5 * HOUR_MS,
    });

    const fetched = await workerHandler.fetch(new Request('https://w.example/reports?site_id=101'), env);
    expect(fetched.status).toBe(200);
    const fetchedJson = await fetched.json();
    expect(fetchedJson.reports).toHaveLength(1);
    expect(fetchedJson.reports[0].category).toBe('parking');
    expect(fetchedJson.summary.parking.status).toBe('limited');
    expect(fetchedJson.summary.crowd).toBeNull();
  });
});
