/**
 * Tiyuli (F19 #34): Community Field Reports — Cloudflare Worker + D1 ($0 Free Tier)
 *
 * Endpoints:
 *   GET  /health
 *   GET  /reports?site_id=<id>
 *   POST /reports   { site_id, category, status, geo_verified }
 *
 * Guarantees:
 * - Zero free text & zero GPS fields (strict allowlist + enum enforcement)
 * - Auto TTL filtering (parking/crowd: 4h, water/trail: 48h)
 * - No-login anti-spam: 1 report per (daily salted SHA-256 IP hash, site_id, category) per hour
 * - Zero raw IP storage or logging
 * - Zero npm runtime dependencies (pure Web Standards)
 */

const HOUR_MS = 60 * 60 * 1000;
const MAX_TTL_MS = 48 * HOUR_MS;
const RATE_LIMIT_MS = HOUR_MS;
const MAX_BODY_BYTES = 512;

export const REPORT_TTL_MS = Object.freeze({
  parking: 4 * HOUR_MS,
  water: 48 * HOUR_MS,
  trail: 48 * HOUR_MS,
  crowd: 4 * HOUR_MS,
});

const ALLOWED_ENUMS = Object.freeze({
  parking: new Set(['open', 'limited', 'full']),
  water: new Set(['clear', 'muddy', 'dry']),
  trail: new Set(['open', 'muddy', 'closed']),
  crowd: new Set(['calm', 'busy']),
});

const ALLOWED_KEYS = new Set(['site_id', 'category', 'status', 'geo_verified']);
const SAFE_SITE_ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;

function hasOwn(obj, key) {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

function normalizeSiteId(raw) {
  if (typeof raw === 'number' && Number.isInteger(raw) && raw > 0) {
    return String(raw);
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (SAFE_SITE_ID_RE.test(trimmed)) return trimmed;
  }
  return null;
}

function parseSiteIdOutput(siteIdStr) {
  return /^\d+$/.test(siteIdStr) ? Number(siteIdStr) : siteIdStr;
}

export function validateWorkerPayload(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { valid: false, error: 'invalid_payload' };
  }

  const rejectedFields = Object.keys(payload).filter((k) => !ALLOWED_KEYS.has(k));
  if (rejectedFields.length > 0) {
    return { valid: false, error: 'unexpected_field', rejected_fields: rejectedFields };
  }

  const siteId = normalizeSiteId(payload.site_id);
  if (!siteId) {
    return { valid: false, error: 'invalid_site_id' };
  }

  const { category, status } = payload;
  if (typeof category !== 'string' || !hasOwn(ALLOWED_ENUMS, category)) {
    return { valid: false, error: 'invalid_category' };
  }

  if (typeof status !== 'string' || !ALLOWED_ENUMS[category].has(status)) {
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

/**
 * Compute daily salted SHA-256 hash of client IP.
 * Raw IP is never persisted or returned.
 */
export async function hashDailyIp(ip, salt = '', nowMs = Date.now()) {
  const dayBucket = new Date(nowMs).toISOString().slice(0, 10);
  const input = `${dayBucket}:${ip || 'unknown'}:${salt}`;
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function computeSummary(reports) {
  const summary = { parking: null, water: null, trail: null, crowd: null };
  for (const cat of Object.keys(REPORT_TTL_MS)) {
    const items = reports.filter((r) => r.category === cat);
    if (items.length === 0) continue;
    const latest = items[0];
    const countsByStatus = {};
    let verifiedCount = 0;
    for (const item of items) {
      countsByStatus[item.status] = (countsByStatus[item.status] || 0) + 1;
      if (item.geo_verified) verifiedCount += 1;
    }
    summary[cat] = {
      category: cat,
      status: latest.status,
      geo_verified: Boolean(latest.geo_verified),
      any_geo_verified: verifiedCount > 0,
      created_at: latest.created_at,
      expires_at: latest.created_at + REPORT_TTL_MS[cat],
      report_count: items.length,
      verified_count: verifiedCount,
      counts_by_status: countsByStatus,
    };
  }
  return summary;
}

function buildCorsHeaders(request, env) {
  const configured = String(env?.ALLOWED_ORIGIN || '*').trim();
  const reqOrigin = request.headers.get('Origin') || '';
  let allowOrigin = configured;

  if (configured !== '*') {
    const allowedList = configured.split(',').map((s) => s.trim()).filter(Boolean);
    allowOrigin = allowedList.includes(reqOrigin) ? reqOrigin : allowedList[0] || '';
  }

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Accept',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function jsonResponse(body, status, corsHeaders, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
      ...corsHeaders,
      ...extraHeaders,
    },
  });
}

function isActiveReport(row, nowMs) {
  const ttl = REPORT_TTL_MS[row.category];
  if (!ttl) return false;
  const age = nowMs - Number(row.created_at);
  return age >= 0 && age <= ttl;
}

export default {
  async fetch(request, env, ctx) {
    const corsHeaders = buildCorsHeaders(request, env);
    const url = new URL(request.url);
    const nowMs = Date.now();

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    if (url.pathname === '/health' && request.method === 'GET') {
      return jsonResponse({ ok: true, service: 'tiyuli-field-reports' }, 200, corsHeaders);
    }

    if (url.pathname !== '/reports') {
      return jsonResponse({ ok: false, error: 'not_found' }, 404, corsHeaders);
    }

    if (!env?.DB) {
      return jsonResponse({ ok: false, error: 'db_not_configured' }, 500, corsHeaders);
    }

    if (request.method === 'GET') {
      const siteId = normalizeSiteId(url.searchParams.get('site_id'));
      if (!siteId) {
        return jsonResponse({ ok: false, error: 'invalid_site_id' }, 400, corsHeaders);
      }

      const minCreatedAt = nowMs - MAX_TTL_MS;
      const result = await env.DB.prepare(
        `SELECT id, site_id, category, status, geo_verified, created_at
         FROM field_reports
         WHERE site_id = ? AND created_at >= ?
         ORDER BY created_at DESC
         LIMIT 200`
      )
        .bind(siteId, minCreatedAt)
        .all();

      const rows = Array.isArray(result?.results) ? result.results : [];
      const activeReports = rows
        .filter((row) => isActiveReport(row, nowMs))
        .map((row) => ({
          id: row.id,
          site_id: parseSiteIdOutput(String(row.site_id)),
          category: row.category,
          status: row.status,
          geo_verified: Boolean(row.geo_verified),
          created_at: Number(row.created_at),
        }));

      return jsonResponse(
        {
          ok: true,
          site_id: parseSiteIdOutput(siteId),
          reports: activeReports,
          summary: computeSummary(activeReports),
          server_time: nowMs,
        },
        200,
        corsHeaders
      );
    }

    if (request.method === 'POST') {
      const contentType = request.headers.get('Content-Type') || '';
      if (!contentType.toLowerCase().includes('application/json')) {
        return jsonResponse({ ok: false, error: 'unsupported_media_type' }, 415, corsHeaders);
      }

      const rawText = await request.text();
      if (new TextEncoder().encode(rawText).byteLength > MAX_BODY_BYTES) {
        return jsonResponse({ ok: false, error: 'payload_too_large' }, 413, corsHeaders);
      }

      let parsed;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        return jsonResponse({ ok: false, error: 'invalid_json' }, 400, corsHeaders);
      }

      const validated = validateWorkerPayload(parsed);
      if (!validated.valid) {
        return jsonResponse(
          {
            ok: false,
            error: validated.error,
            ...(validated.rejected_fields ? { rejected_fields: validated.rejected_fields } : {}),
          },
          400,
          corsHeaders
        );
      }

      const { site_id: siteId, category, status, geo_verified: geoVerified } = validated.sanitized;

      // Daily salted SHA-256 IP hash rate limit (1 report per site + category per hour)
      const clientIp = request.headers.get('CF-Connecting-IP') || 'anonymous';
      const ipDayHash = await hashDailyIp(clientIp, env.RATE_LIMIT_SALT || '', nowMs);

      const existingLimit = await env.DB.prepare(
        `SELECT last_reported_at FROM rate_limits
         WHERE ip_day_hash = ? AND site_id = ? AND category = ?`
      )
        .bind(ipDayHash, siteId, category)
        .first();

      if (existingLimit && nowMs - Number(existingLimit.last_reported_at) < RATE_LIMIT_MS) {
        const retryAfterMs = RATE_LIMIT_MS - (nowMs - Number(existingLimit.last_reported_at));
        return jsonResponse(
          { ok: false, error: 'rate_limited', retry_after_ms: retryAfterMs },
          429,
          corsHeaders,
          { 'Retry-After': String(Math.ceil(retryAfterMs / 1000)) }
        );
      }

      // Insert strictly non-GPS enum record
      const insertRes = await env.DB.prepare(
        `INSERT INTO field_reports (site_id, category, status, geo_verified, created_at)
         VALUES (?, ?, ?, ?, ?)`
      )
        .bind(siteId, category, status, geoVerified ? 1 : 0, nowMs)
        .run();

      await env.DB.prepare(
        `INSERT INTO rate_limits (ip_day_hash, site_id, category, last_reported_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(ip_day_hash, site_id, category)
         DO UPDATE SET last_reported_at = excluded.last_reported_at`
      )
        .bind(ipDayHash, siteId, category, nowMs)
        .run();

      // Opportunistically prune expired records to keep D1 free tier lean
      const prunePromise = env.DB.batch([
        env.DB.prepare('DELETE FROM field_reports WHERE created_at < ?').bind(nowMs - MAX_TTL_MS),
        env.DB.prepare('DELETE FROM rate_limits WHERE last_reported_at < ?').bind(nowMs - MAX_TTL_MS),
      ]).catch(() => {});

      if (ctx?.waitUntil) {
        ctx.waitUntil(prunePromise);
      }

      const report = {
        id: insertRes?.meta?.last_row_id ?? `r_${nowMs}`,
        site_id: parseSiteIdOutput(siteId),
        category,
        status,
        geo_verified: geoVerified,
        created_at: nowMs,
      };

      return jsonResponse({ ok: true, report }, 201, corsHeaders);
    }

    return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405, corsHeaders);
  },
};
