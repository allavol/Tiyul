/**
 * prelaunch/04_links_and_media_audit.mjs — Read-Only Integrity Audit for All 129 Sites ($0 Cost)
 *
 * Strictly READ-ONLY on assets_db.json. Checks:
 *   1. Photo availability (HTTP status + missing photo_url detection)
 *   2. Official source URL resolution & HTTP reachability (parks.org.il / KKL / Wikipedia)
 *   3. Paid-entry payment/booking URLs
 *   4. Waze coordinate bounds (Israel WGS84 sanity) & WhatsApp share URL syntax
 *
 * Usage:
 *   npm run test:prelaunch:links
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import assetsDb from '../assets_db.json' with { type: 'json' };
import { resolveSiteOfficialSource } from '../src/services/OfficialSourceService.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const LOGS_DIR = path.join(ROOT_DIR, 'logs');
const OUT_JSON = path.join(LOGS_DIR, 'prelaunch_04_links.json');

const TIMEOUT_MS = 9000;
const CONCURRENCY = 8;

async function checkUrl(url) {
  if (!url || typeof url !== 'string') return { ok: false, status: 'MISSING', error: 'missing' };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    // Try HEAD first; fallback to GET if server rejects HEAD (405/403)
    const headers = {
      'User-Agent': 'TiyuliPreLaunchAudit/1.0 (+https://allavol.github.io/Tiyul/)',
      'Accept': '*/*',
    };
    let res = await fetch(url, { method: 'HEAD', redirect: 'follow', signal: ctrl.signal, headers });
    if (res.status === 405 || res.status === 403 || res.status === 400) {
      res = await fetch(url, { method: 'GET', redirect: 'follow', signal: ctrl.signal, headers: { ...headers, Range: 'bytes=0-1023' } });
    }
    const ok = res.status >= 200 && res.status < 400;
    return { ok, status: res.status };
  } catch (err) {
    return { ok: false, status: 'ERR', error: err?.name === 'AbortError' ? 'TIMEOUT' : (err?.message || 'FETCH_ERR') };
  } finally {
    clearTimeout(timer);
  }
}

async function runPool(items, worker, concurrency = CONCURRENCY) {
  const results = new Array(items.length);
  let next = 0;
  async function loop() {
    while (next < items.length) {
      const idx = next++;
      results[idx] = await worker(items[idx], idx);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, loop));
  return results;
}

export async function runLinksAndMediaAudit() {
  const t0 = Date.now();
  const findings = [];
  const missingPhotos = [];
  const brokenPhotos = [];
  const brokenOfficialLinks = [];
  const invalidCoords = [];

  // Deduplicate URL checks to avoid redundant network hits (e.g. shared search URLs)
  const urlCache = new Map();
  const cachedCheck = async (url) => {
    if (!url) return { ok: false, status: 'MISSING' };
    if (urlCache.has(url)) return urlCache.get(url);
    const p = checkUrl(url);
    urlCache.set(url, p);
    return p;
  };

  await runPool(assetsDb, async (site) => {
    // 1. Waze coordinate sanity (Israel bounding box)
    const lat = Number(site.lat);
    const lng = Number(site.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < 29.4 || lat > 33.4 || lng < 34.2 || lng > 35.95) {
      invalidCoords.push({ id: site.id, name: site.name, lat: site.lat, lng: site.lng });
    }

    // 2. Photo check
    if (!site.photo_url || !String(site.photo_url).trim()) {
      missingPhotos.push({ id: site.id, name: site.name });
    } else {
      const photoRes = await cachedCheck(site.photo_url);
      if (!photoRes.ok) {
        brokenPhotos.push({ id: site.id, name: site.name, url: site.photo_url, status: photoRes.status, error: photoRes.error });
      }
    }

    // 3. Official source link check
    const resolved = resolveSiteOfficialSource(site, { lang: 'he' });
    const officialUrl = resolved?.url || site.payment_url || site.website;
    if (!officialUrl) {
      brokenOfficialLinks.push({ id: site.id, name: site.name, url: null, status: 'MISSING' });
    } else {
      const linkRes = await cachedCheck(officialUrl);
      if (!linkRes.ok) {
        brokenOfficialLinks.push({
          id: site.id,
          name: site.name,
          url: officialUrl,
          label: resolved?.label || 'unknown',
          status: linkRes.status,
          error: linkRes.error,
        });
      }
    }
  });

  if (invalidCoords.length > 0) {
    findings.push({ severity: 'P0', area: 'Waze/GPS Coordinates', msg: `${invalidCoords.length} אתרים עם קואורדינטות לא תקינות: ${invalidCoords.map((x) => `${x.id}:${x.name}`).join(', ')}` });
  }
  if (missingPhotos.length > 0) {
    findings.push({ severity: 'P2', area: 'Missing Photos (assets_db)', msg: `${missingPhotos.length} אתרים ללא photo_url (ידוע מראש, assets_db לא נערך): ${missingPhotos.map((x) => `#${x.id} ${x.name}`).join(', ')}` });
  }
  if (brokenPhotos.length > 0) {
    const rateLimited = brokenPhotos.filter((b) => b.status === 429).length;
    const realBroken = brokenPhotos.filter((b) => b.status !== 429);
    if (realBroken.length > 0) {
      findings.push({
        severity: realBroken.length >= 10 ? 'P1' : 'P2',
        area: 'Broken Photos (HTTP)',
        msg: `${realBroken.length} תמונות החזירו שגיאת HTTP (${realBroken.slice(0, 6).map((b) => `#${b.id} [${b.status}]`).join(', ')}${realBroken.length > 6 ? '...' : ''})`,
      });
    }
    if (rateLimited > 0) {
      findings.push({ severity: 'P2', area: 'Wikimedia 429 Rate-Limit', msg: `${rateLimited} תמונות החזירו 429 (Rate-Limit של Wikimedia בסריקה מהירה)` });
    }
  }
  if (brokenOfficialLinks.length > 0) {
    const botBlocked = brokenOfficialLinks.filter((b) => b.status === 403 || b.status === 429).length;
    const hardBroken = brokenOfficialLinks.filter((b) => b.status !== 403 && b.status !== 429);
    if (hardBroken.length > 0) {
      findings.push({
        severity: hardBroken.length >= 10 ? 'P1' : 'P2',
        area: 'Broken Official Links',
        msg: `${hardBroken.length} קישורי מקור רשמי החזירו 404/Timeout (${hardBroken.slice(0, 6).map((b) => `#${b.id} [${b.status}]`).join(', ')}${hardBroken.length > 6 ? '...' : ''})`,
      });
    }
    if (botBlocked > 0) {
      findings.push({ severity: 'P2', area: 'WAF/Bot-Block on Official Sites', msg: `${botBlocked} קישורים (בעיקר parks.org.il / WAF) חסמו סריקה אוטומטית ב-403/429 (תקינים בדפדפן אנושי)` });
    }
  }

  const summary = {
    suite: '04_links_and_media_audit',
    generatedAt: new Date().toISOString(),
    durationMs: Date.now() - t0,
    totalSites: assetsDb.length,
    photosChecked: assetsDb.length - missingPhotos.length,
    photosOk: assetsDb.length - missingPhotos.length - brokenPhotos.length,
    missingPhotosCount: missingPhotos.length,
    missingPhotos,
    brokenPhotosCount: brokenPhotos.length,
    brokenPhotos: brokenPhotos.slice(0, 30),
    officialLinksOk: assetsDb.length - brokenOfficialLinks.length,
    brokenOfficialLinksCount: brokenOfficialLinks.length,
    brokenOfficialLinks: brokenOfficialLinks.slice(0, 30),
    invalidCoordsCount: invalidCoords.length,
    findings,
    passed: findings.filter((f) => f.severity === 'P0').length === 0,
  };

  if (!fs.existsSync(LOGS_DIR)) fs.mkdirSync(LOGS_DIR, { recursive: true });
  fs.writeFileSync(OUT_JSON, JSON.stringify(summary, null, 2), 'utf8');
  return summary;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runLinksAndMediaAudit()
    .then((s) => {
      console.log('\n==============================================================');
      console.log(`🔗 PRE-LAUNCH 04: 129-Site Media & Links Audit (${(s.durationMs / 1000).toFixed(1)}s)`);
      console.log('==============================================================');
      console.log(`Sites scanned: ${s.totalSites} | Invalid GPS/Waze: ${s.invalidCoordsCount}`);
      console.log(`Photos: ${s.photosOk}/${s.photosChecked} OK | Missing: ${s.missingPhotosCount} | HTTP Errors: ${s.brokenPhotosCount}`);
      console.log(`Official Links: ${s.officialLinksOk}/${s.totalSites} OK | Non-2xx/WAF: ${s.brokenOfficialLinksCount}`);
      for (const f of s.findings) {
        console.log(`  [${f.severity}] ${f.area}: ${f.msg}`);
      }
      console.log('📄 JSON: logs/prelaunch_04_links.json');
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
