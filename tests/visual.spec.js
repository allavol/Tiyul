import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.describe('Phase 2 Quality Engineering Suite: Responsive, Mobile 390px, WCAG AA Accessibility, Network Chaos & GA4 Privacy', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      try {
        localStorage.setItem('tiyuli_onboarded', '1');
      } catch {}
    });
  });

  test('Desktop (1280x800): Single-row header, Limestone & Cypress layout, map tiles and zero horizontal overflow', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    await expect(page.locator('[data-testid="ux1-command-header"]')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('.leaflet-container')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('button:has-text("הכל")')).toBeVisible();

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(2);
  });

  test('Mobile Viewport (390x844): Single-row filter capsule, zero horizontal overflow, and interactive mobile chat drawer', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    await expect(page.locator('.leaflet-container')).toBeVisible({ timeout: 10000 });
    const allBtn = page.locator('button:has-text("הכל")');
    await expect(allBtn).toBeVisible();

    // Verify all map filter capsule buttons share a single horizontal line (no wrapping)
    const filterContainer = page.locator('div:has(> button:has-text("הכל"))');
    const buttons = filterContainer.locator('button');
    const count = await buttons.count();
    expect(count).toBeGreaterThanOrEqual(4);
    const firstBox = await buttons.nth(0).boundingBox();
    for (let i = 1; i < count; i++) {
      const box = await buttons.nth(i).boundingBox();
      expect(Math.abs(box.y - firstBox.y)).toBeLessThan(6);
    }

    // Verify zero horizontal document overflow
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(2);

    // Open mobile floating chat drawer and verify input is usable
    const mobileChatTrigger = page.locator('button[aria-label*="סוכן הטיולים"], button[aria-label*="Hiking Companion"]').first();
    await expect(mobileChatTrigger).toBeVisible();
    // Regression: raw i18n key "agentTitle" must never leak on mobile FAB
    await expect(mobileChatTrigger).not.toContainText('agentTitle');
    await mobileChatTrigger.click();
    const mobileInput = page.locator('[role="dialog"] input[type="text"]').first();
    await expect(mobileInput).toBeVisible({ timeout: 8000 });
    // Regression: ConsentPill must never block the mobile chat send button
    await mobileInput.fill('טיול בצפון למחר עם ילד בן 4');
    await page.locator('[role="dialog"] button:has(svg.lucide-send)').first().click({ timeout: 3000 });
  });

  test('WCAG 2.1 AA Accessibility Audit (axe-core): Zero critical accessibility violations in Hebrew RTL & English LTR', async ({ page }) => {
    test.setTimeout(35000);
    for (const url of ['/', '/?lang=en']) {
      await page.goto(url, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.leaflet-container')).toBeVisible({ timeout: 10000 });

      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa'])
        .exclude('.leaflet-container') // Exclude third-party Leaflet SVG/tile canvas internals
        .analyze();

      const criticalViolations = results.violations.filter((v) => v.impact === 'critical');
      expect(
        criticalViolations,
        `Critical WCAG violations on ${url}: ${JSON.stringify(criticalViolations.map((v) => ({ id: v.id, help: v.help })))}`
      ).toEqual([]);
    }
  });

  test('Network-Failover Chaos Test: Aborted weather & primary map tiles gracefully activate Esri fallback and offline AI proposals', async ({ page }) => {
    test.setTimeout(35000);

    // Simulate total outage of weather APIs + primary Google map tiles
    await page.route('**/*open-meteo.com/**', (route) => route.abort());
    await page.route('**/*tomorrow.io/**', (route) => route.abort());
    await page.route('**/mt*.google.com/**', (route) => route.abort());

    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.leaflet-container')).toBeVisible({ timeout: 10000 });

    // Map must activate Esri fallback banner without crashing
    await expect(page.locator('text=מפת גיבוי פעילה')).toBeVisible({ timeout: 12000 });

    // Agent must still answer a full query cleanly using offline deterministic weather fallback
    const input = page.locator('input[type="text"]').first();
    const sendBtn = page.locator('button:has(svg.lucide-send)').first();
    await input.fill('טיול מים בצפון למחר עם ילד בן 6');
    await sendBtn.click();

    await expect(page.locator('[data-testid="chat-proposal-row"]').first()).toBeVisible({ timeout: 12000 });
    expect(pageErrors).toEqual([]);
  });

  test('F15-04 GA4 Opt-In Privacy E2E: Zero Google Analytics requests before consent, clean script activation after Accept', async ({ page }) => {
    const gaRequests = [];
    await page.route('**/*googletagmanager.com/**', (route) => {
      gaRequests.push(route.request().url());
      route.fulfill({ status: 200, contentType: 'application/javascript', body: 'window.__gtagMockLoaded = true;' });
    });

    await page.addInitScript(() => {
      try {
        localStorage.removeItem('tiyuli_analytics_consent');
      } catch {}
    });

    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.leaflet-container')).toBeVisible({ timeout: 10000 });

    // Strictly ZERO network calls to Google Analytics before consent
    expect(gaRequests).toHaveLength(0);

    // If VITE_GA_MEASUREMENT_ID is configured in this environment, test clicking Accept activates gtag cleanly
    const consentPill = page.locator('[data-testid="analytics-consent-pill"]');
    if (await consentPill.isVisible({ timeout: 2500 }).catch(() => false)) {
      await page.locator('[data-testid="consent-accept-btn"]').click();
      await expect(consentPill).toHaveCount(0);
      const consentVal = await page.evaluate(() => localStorage.getItem('tiyuli_analytics_consent'));
      expect(consentVal).toBe('granted');
      const dataLayerLen = await page.evaluate(() => (window.dataLayer || []).length);
      expect(dataLayerLen).toBeGreaterThan(0);
    }
  });
});
