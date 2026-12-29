import fs from 'fs';
import path from 'path';
import { test, expect } from '@playwright/test';

const PROD_URL = process.env.PRELAUNCH_PROD_URL || 'https://allavol.github.io/Tiyul/';
const OUT_JSON = path.resolve(process.cwd(), 'logs/prelaunch_01_prod.json');

function saveResult(payload) {
  const dir = path.dirname(OUT_JSON);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(OUT_JSON, JSON.stringify(payload, null, 2), 'utf8');
}

test.describe('Pre-Launch 01: Live Production Smoke (allavol.github.io/Tiyul/)', () => {
  test('verifies live production site, real Open-Meteo weather, live_alerts.json, site card, chat & zero JS errors', async ({ page }) => {
    test.setTimeout(60000);
    const findings = [];
    const pageErrors = [];
    const failedAppAssets = [];
    const weatherApiStatuses = [];
    let liveAlertsStatus = null;
    let manifestStatus = null;

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('response', (res) => {
      const url = res.url();
      const status = res.status();
      if (url.includes('live_alerts.json')) liveAlertsStatus = status;
      if (url.includes('manifest.webmanifest')) manifestStatus = status;
      if (url.includes('open-meteo.com')) weatherApiStatuses.push({ url: url.slice(0, 80), status });
      if (url.startsWith(PROD_URL) && status >= 400 && !url.includes('favicon.ico')) {
        failedAppAssets.push({ url, status });
      }
    });

    const t0 = Date.now();
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(PROD_URL, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await expect(page.locator('.leaflet-container')).toBeVisible({ timeout: 15000 });
    const loadMs = Date.now() - t0;

    // Wait briefly for initial async network calls (live_alerts.json, manifest, tiles)
    await page.waitForTimeout(2000);

    // Check deep-link to Masada (?site=102) with REAL weather + real photo (no stubs!)
    await page.goto(`${PROD_URL}?site=102`, { waitUntil: 'domcontentloaded', timeout: 25000 });
    const card = page.locator('[data-testid="floating-map-card"]');
    await expect(card).toBeVisible({ timeout: 15000 });
    await page.waitForTimeout(2500);

    const cardText = await card.innerText();
    const hasLiveWeatherBadge = cardText.includes('Open-Meteo') || cardText.includes('Tomorrow.io') || /\d+°/.test(cardText);
    const imgLoaded = await card.locator('img').first().evaluate((img) => img.complete && img.naturalWidth > 0).catch(() => false);
    const cardBox = await card.boundingBox();
    const cardHeight = cardBox ? Math.round(cardBox.height) : null;

    // Real chat flow on live production
    const chatScope = page.locator('[role="complementary"][aria-label="סוכן הטיולים החכם"]');
    const input = chatScope.locator('input[type="text"]').first();
    await input.fill('טיול מים בצפון לשבת לגיל 4');
    await chatScope.locator('button[type="submit"]').first().click();
    const firstProposal = chatScope.locator('[data-testid="chat-proposal-row"]').first();
    const chatDelivered = await firstProposal
      .waitFor({ state: 'visible', timeout: 12000 })
      .then(() => true)
      .catch(() => false);

    // Live OG meta check on current production (note: new OG tags go live after merging this branch)
    const prodOgImage = await page.locator('meta[property="og:image"]').getAttribute('content').catch(() => null);

    // Classify findings
    if (pageErrors.length > 0) {
      findings.push({ severity: 'P0', area: 'JS Runtime', msg: `${pageErrors.length} שגיאות JS בפרודקשן: ${pageErrors.join(' | ')}` });
    }
    if (failedAppAssets.length > 0) {
      findings.push({ severity: 'P0', area: 'Assets 404', msg: `קבצי אפליקציה שבורים בפרודקשן: ${failedAppAssets.map((a) => `${a.status} ${a.url}`).join(', ')}` });
    }
    if (liveAlertsStatus !== 200) {
      findings.push({ severity: 'P1', area: 'Live Alerts', msg: `live_alerts.json החזיר סטטוס ${liveAlertsStatus} (צפוי 200)` });
    }
    if (!chatDelivered) {
      findings.push({ severity: 'P0', area: 'Live Chat', msg: 'הצ׳אט בפרודקשן לא החזיר הצעות עבור שאילתת צפון מים' });
    }
    if (!imgLoaded) {
      findings.push({ severity: 'P1', area: 'Live Photo', msg: 'תמונת מצדה (?site=102) לא נטענה בהצלחה בפרודקשן' });
    }
    if (!hasLiveWeatherBadge) {
      findings.push({ severity: 'P1', area: 'Live Weather', msg: 'לא זוהתה תחזית מזג אוויר חיה בכרטיס מצדה בפרודקשן' });
    }
    if (cardHeight && cardHeight > 605) {
      findings.push({ severity: 'P2', area: 'Card Height', msg: `גובה כרטיס מצדה בפרודקשן ${cardHeight}px (>605px)` });
    }
    if (!prodOgImage) {
      findings.push({ severity: 'P2', area: 'Live OG Tag', msg: 'תגיות Open Graph עדיין לא באוויר ב-main (ייכנסו מיד עם מיזוג הענף הנוכחי)' });
    }

    const summary = {
      suite: '01_prod_smoke',
      prodUrl: PROD_URL,
      loadMs,
      liveAlertsStatus,
      manifestStatus,
      weatherApiCalls: weatherApiStatuses.length,
      weatherApiOk: weatherApiStatuses.some((w) => w.status === 200),
      masadaImgLoaded: imgLoaded,
      masadaCardHeight: cardHeight,
      chatDelivered,
      prodOgImagePresent: Boolean(prodOgImage),
      pageErrors,
      failedAppAssets,
      findings,
      passed: findings.filter((f) => f.severity === 'P0').length === 0,
    };
    saveResult(summary);

    expect(pageErrors, `Production JS errors: ${pageErrors.join(' | ')}`).toEqual([]);
    expect(failedAppAssets, `Broken production assets: ${JSON.stringify(failedAppAssets)}`).toEqual([]);
    expect(chatDelivered, 'Live production chat should return proposals').toBe(true);
  });
});
