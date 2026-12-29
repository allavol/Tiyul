import fs from 'fs';
import path from 'path';
import { test, expect } from '@playwright/test';

const BASE_URL = process.env.PRELAUNCH_BASE_URL || 'http://localhost:4173';
const OUT_JSON = path.resolve(process.cwd(), 'logs/prelaunch_05_share_sec.json');

function saveResult(payload) {
  const dir = path.dirname(OUT_JSON);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(OUT_JSON, JSON.stringify(payload, null, 2), 'utf8');
}

test.describe('Pre-Launch 05: Open Graph Share Card, GA4 Opt-In Privacy & Frontend Security (XSS / Corrupt Storage)', () => {
  test('verifies Open Graph tags + og-preview.png, GA4 zero-tracking before consent, XSS resistance & corrupt localStorage recovery', async ({ browser }) => {
    test.setTimeout(60000);
    const findings = [];

    // 1. Open Graph & Twitter Card + og-preview.png HTTP 200 (1200x630)
    const ctxOg = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctxOg.newPage();
    const gaRequestsBeforeConsent = [];
    const gaRequestsAfterConsent = [];
    let consentGiven = false;

    page.on('request', (req) => {
      const u = req.url();
      if (/googletagmanager\.com|google-analytics\.com/i.test(u)) {
        if (consentGiven) gaRequestsAfterConsent.push(u);
        else gaRequestsBeforeConsent.push(u);
      }
    });

    await page.goto(BASE_URL, { waitUntil: 'domcontentloaded', timeout: 20000 });
    await page.locator('.leaflet-container').waitFor({ state: 'visible', timeout: 15000 });

    const og = await page.evaluate(() => {
      const getMeta = (sel) => document.querySelector(sel)?.getAttribute('content') || null;
      return {
        title: document.title,
        description: getMeta('meta[name="description"]'),
        ogTitle: getMeta('meta[property="og:title"]'),
        ogDescription: getMeta('meta[property="og:description"]'),
        ogImage: getMeta('meta[property="og:image"]'),
        ogUrl: getMeta('meta[property="og:url"]'),
        twitterCard: getMeta('meta[name="twitter:card"]'),
      };
    });

    const ogImgStatus = await page.request.get(`${BASE_URL}/og-preview.png`).then((r) => r.status()).catch(() => 0);

    if (!og.ogTitle || !og.ogDescription || !og.ogImage || !og.twitterCard) {
      findings.push({ severity: 'P0', area: 'Open Graph', msg: `תגיות שיתוף חסרות: ${JSON.stringify(og)}` });
    }
    if (ogImgStatus !== 200) {
      findings.push({ severity: 'P0', area: 'OG Image', msg: `og-preview.png החזיר סטטוס ${ogImgStatus} (צפוי 200)` });
    }

    // 2. GA4 Opt-In Privacy check (trigger first interaction to reveal deferred ConsentPill)
    await page.mouse.click(640, 400);
    await page.waitForTimeout(400);
    if (gaRequestsBeforeConsent.length > 0) {
      findings.push({ severity: 'P0', area: 'GA4 Privacy Leak', msg: `${gaRequestsBeforeConsent.length} בקשות GA4 נשלחו לפני אישור המשתמש!` });
    }

    const acceptBtn = page.locator('[data-testid="analytics-consent-pill"] button').first();
    if (await acceptBtn.isVisible({ timeout: 4000 }).catch(() => false)) {
      consentGiven = true;
      await acceptBtn.click();
      await page.waitForTimeout(1200);
    }

    await ctxOg.close();

    // 3. Frontend Security: XSS in URL, invalid params, corrupt localStorage JSON, XSS payload in Chat
    const ctxSec = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await ctxSec.addInitScript(() => {
      try {
        localStorage.setItem('tiyuli_family_memory_v1', '{CORRUPT_JSON!!!');
        localStorage.setItem('tiyuli_favorites', 'not-an-array');
        localStorage.setItem('tiyuli_field_reports_v1', '{{{');
        localStorage.setItem('tiyuli_onboarded', '1');
      } catch {}
    });
    const secPage = await ctxSec.newPage();
    const secPageErrors = [];
    secPage.on('pageerror', (e) => secPageErrors.push(e.message));
    await secPage.route(/open-meteo\.com|tomorrow\.io/i, (r) => r.abort());

    // 3a. Malicious URL query parameters
    await secPage.goto(`${BASE_URL}/?site=%3Cscript%3Ewindow.__xssUrl=1%3C/script%3E&lang=../../etc/passwd`, {
      waitUntil: 'domcontentloaded',
      timeout: 20000,
    });
    await secPage.locator('.leaflet-container').waitFor({ state: 'visible', timeout: 15000 });
    const xssUrlExecuted = await secPage.evaluate(() => Boolean(window.__xssUrl));

    // 3b. Non-existent numeric site ID
    await secPage.goto(`${BASE_URL}/?site=999999`, { waitUntil: 'domcontentloaded', timeout: 20000 });
    await secPage.locator('.leaflet-container').waitFor({ state: 'visible', timeout: 15000 });

    // 3c. XSS payload injected into Chat input
    const chatScope = secPage.locator('[role="complementary"][aria-label="סוכן הטיולים החכם"]');
    await chatScope.waitFor({ state: 'visible', timeout: 8000 });
    await chatScope.locator('input[type="text"]').first().fill('<img src=x onerror="window.__xssChat=1"> טיול בצפון');
    await chatScope.locator('button[type="submit"]').first().click();
    await secPage.waitForTimeout(1500);
    const xssChatExecuted = await secPage.evaluate(() => Boolean(window.__xssChat));

    if (xssUrlExecuted) findings.push({ severity: 'P0', area: 'XSS (URL)', msg: 'הזרקת script ב-URL הופעלה!' });
    if (xssChatExecuted) findings.push({ severity: 'P0', area: 'XSS (Chat)', msg: 'הזרקת onerror בצ׳אט הופעלה!' });
    if (secPageErrors.length > 0) {
      findings.push({
        severity: 'P0',
        area: 'Corrupt localStorage / Malformed URL',
        msg: `שגיאות JS תחת localStorage מושחת או URL משובש: ${secPageErrors.join(' | ')}`,
      });
    }

    await ctxSec.close();

    const summary = {
      suite: '05_share_privacy_security',
      og,
      ogImgStatus,
      gaRequestsBeforeConsentCount: gaRequestsBeforeConsent.length,
      gaRequestsAfterConsentCount: gaRequestsAfterConsent.length,
      xssUrlExecuted,
      xssChatExecuted,
      corruptStorageErrors: secPageErrors,
      findings,
      passed: findings.filter((f) => f.severity === 'P0').length === 0,
    };
    saveResult(summary);

    expect(findings.filter((f) => f.severity === 'P0'), `Security/Share P0 issues: ${JSON.stringify(findings)}`).toEqual([]);
  });
});
