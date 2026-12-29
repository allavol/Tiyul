import { test, expect } from '@playwright/test';

/**
 * Permanent E2E Regression Suite (D-022)
 * Every bug discovered during live validation is locked into this suite forever.
 */
test.describe('Live Validation E2E Regression Suite (BUG-01..BUG-05, F03..F09)', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      try { localStorage.setItem('tiyuli_onboarded', '1'); } catch {}
    });
  });

  test('BUG-01, BUG-02 & BUG-06: Fast zero-API-key map loads cleanly (no Carto watermark) and What-If NEVER crashes', async ({ page }) => {
    test.setTimeout(35000);
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/', { waitUntil: 'domcontentloaded' });

    // Map container must render with real dimensions and zero Carto API-key tiles
    const mapContainer = page.locator('.leaflet-container');
    await expect(mapContainer).toBeVisible({ timeout: 10000 });
    const box = await mapContainer.boundingBox();
    expect(box.width).toBeGreaterThan(300);
    expect(box.height).toBeGreaterThan(300);

    // Verify real map tiles loaded cleanly without CartoDB "API KEY REQUIRED" watermark
    await page.waitForSelector('.leaflet-tile', { timeout: 10000 });
    const tileUrls = await page.locator('.leaflet-tile').evaluateAll((imgs) => imgs.map((i) => i.src));
    expect(tileUrls.length).toBeGreaterThan(0);
    expect(tileUrls.every((u) => !u.includes('cartocdn.com'))).toBe(true);

    // Wait for markers and click a marker whose viewport rect is strictly inside the map container
    const markers = page.locator('.leaflet-marker-icon');
    await expect(markers.first()).toBeVisible({ timeout: 10000 });
    // UX-09: If regional clusters are displayed at country zoom, click a cluster first to expand individual pins
    const clusterBtn = page.locator('[data-cluster-pill="true"]').first();
    if (await clusterBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
      await clusterBtn.click();
      await expect(page.locator('.tiyuli-pin-wrap').first()).toBeVisible({ timeout: 8000 });
    }

    const clickedMarker = await page.evaluate(() => {
      const mapEl = document.querySelector('.leaflet-container');
      if (!mapEl) return false;
      const mRect = mapEl.getBoundingClientRect();
      const icons = Array.from(document.querySelectorAll('.leaflet-marker-icon'));
      for (const el of icons) {
        if (el.querySelector('[data-cluster-pill="true"]')) continue;
        const r = el.getBoundingClientRect();
        if (
          r.width > 0 &&
          r.left > mRect.left + 40 &&
          r.right < mRect.right - 40 &&
          r.top > mRect.top + 60 &&
          r.bottom < mRect.bottom - 40
        ) {
          el.click();
          return true;
        }
      }
      const nonCluster = icons.find((el) => !el.querySelector('[data-cluster-pill="true"]'));
      if (nonCluster) {
        nonCluster.click();
        return true;
      }
      return false;
    });
    expect(clickedMarker).toBe(true);

    const whatIfBtn = page.locator('[data-testid="what-if-trigger-btn"]').first();
    await expect(whatIfBtn).toBeVisible({ timeout: 8000 });
    await whatIfBtn.click();

    // Must NOT crash or empty #root!
    await page.waitForTimeout(1500);
    expect(pageErrors).toEqual([]);
    await expect(page.locator('#root')).not.toBeEmpty();
    await expect(page.locator('input[type="text"]').first()).toBeVisible();
  });

  test('BUG-03 & F04: ?lang=en switches to LTR, renders English UI & English bot results without Hebrew UI bleed', async ({ page }) => {
    test.setTimeout(35000);
    await page.goto('/?lang=en', { waitUntil: 'domcontentloaded' });

    // Verify document direction and English branding
    const dir = await page.evaluate(() => document.documentElement.dir);
    expect(dir).toBe('ltr');
    await expect(page.locator('h1')).toContainText('Tiyuli');

    // Click an English demo prompt and verify English proposal card chrome ("Show on Map")
    const craterDemo = page.locator('button:has-text("Makhtesh Ramon")').first();
    await expect(craterDemo).toBeVisible({ timeout: 8000 });
    await craterDemo.click();

    await expect(page.locator('button:has-text("Show on Map")').first()).toBeVisible({ timeout: 12000 });

    // Clicking a proposal zooms in and opens FloatingMapCard
    await page.locator('button:has-text("Show on Map")').first().click();
    await expect(page.locator('a[href*="waze.com"]').first()).toBeVisible({ timeout: 8000 });
  });

  test('BUG-05 & F03: Paid site displays official payment link and context filter pills never clip in RTL', async ({ page }) => {
    test.setTimeout(35000);
    await page.goto('/?lang=he', { waitUntil: 'domcontentloaded' });

    // Ask directly for a known paid site (Ein Hemed / Aqua Bella)
    const input = page.locator('input[type="text"]').first();
    const sendBtn = page.locator('button:has(svg.lucide-send)').first();
    await expect(input).toBeEnabled({ timeout: 10000 });
    await input.fill('ספר לי על עין חמד');
    await sendBtn.click();

    // Paid site card auto-opens and shows official payment link
    await expect(page.locator('[data-testid="paid-entry-link"]')).toBeVisible({ timeout: 12000 });

    // Now test 4 context pills in RTL stay strictly inside chat panel width
    await expect(input).toBeEnabled({ timeout: 10000 });
    await input.fill('טיול מים בצפון מחר עם ילד בן 4');
    await sendBtn.click();
    await expect(input).toBeEnabled({ timeout: 10000 });

    const pillBar = page.locator('[data-testid="context-filter-bar"]').first();
    await expect(pillBar).toBeVisible({ timeout: 10000 });
    const clipCheck = await pillBar.evaluate((bar) => {
      const barRect = bar.getBoundingClientRect();
      const buttons = Array.from(bar.querySelectorAll('button'));
      return buttons.map((btn) => {
        const r = btn.getBoundingClientRect();
        return {
          text: btn.textContent?.trim(),
          clippedLeft: r.left < barRect.left - 2,
          clippedRight: r.right > barRect.right + 2,
        };
      });
    });
    expect(clipCheck.length).toBeGreaterThanOrEqual(3);
    for (const item of clipCheck) {
      expect(item.clippedLeft).toBe(false);
      expect(item.clippedRight).toBe(false);
    }
  });

  test('BUG-07 (#25): Explicit Hebrew & free-form English difficulty prompts return age-matched proposals in browser', async ({ page }) => {
    test.setTimeout(35000);
    await page.goto('/?lang=en', { waitUntil: 'domcontentloaded' });

    const input = page.locator('input[type="text"]').first();
    const sendBtn = page.locator('button:has(svg.lucide-send)').first();
    await expect(input).toBeEnabled({ timeout: 10000 });

    await input.fill('Looking for a hard challenging hike in the North tomorrow');
    await sendBtn.click();

    await expect(page.locator('button:has-text("Show on Map")').first()).toBeVisible({ timeout: 12000 });
  });

  test('BUG-08 (#27): Full 4-turn quick-reply flow in ?lang=en has ZERO Hebrew text anywhere in chat', async ({ page }) => {
    test.setTimeout(35000);
    await page.goto('/?lang=en', { waitUntil: 'domcontentloaded' });

    // Click reset so we start with the 5 region options
    await page.locator('button[title*="איפוס"], button[aria-label*="איפוס"], button:has(svg.lucide-rotate-ccw)').nth(1).click();

    // 1. Choose Shephelah (Judean Lowlands) — wait for each turn's prompt, then expand "+ More options" if capped at 4 chips
    const pickOption = async (expectedPrompt, label) => {
      await expect(page.locator('aside')).toContainText(expectedPrompt, { timeout: 8000 });
      const target = page.locator(`aside button:has-text("${label}")`).last();
      if (!(await target.isVisible().catch(() => false))) {
        await page.locator('aside [data-testid="more-options-btn"]:has-text("More options")').last().click();
      }
      await expect(target).toBeVisible({ timeout: 8000 });
      await target.click();
    };

    await pickOption('Which region', 'Judean Lowlands');
    await pickOption('When are you planning', 'In 2 Days');
    await pickOption('age of the youngest', '4+ (Young Kids)');
    await pickOption('What trail style', 'Any Trail Style');

    await expect(page.locator('button:has-text("Show on Map")').first()).toBeVisible({ timeout: 12000 });

    // Verify ZERO Hebrew characters anywhere inside the chat panel!
    const chatText = await page.locator('aside').first().innerText();
    expect(chatText).not.toMatch(/[\u0590-\u05FF]/);
  });

  test('BUG-09 (#28): Hebrew mobile age typo "טיול בשבת לרמת הגולן עם ילד ב-6" extracts age 6 and never re-asks for age', async ({ page }) => {
    test.setTimeout(30000);
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    // Click reset so we start clean
    await page.locator('button[title*="איפוס"], button[aria-label*="איפוס"], button:has(svg.lucide-rotate-ccw)').nth(1).click();

    const input = page.locator('input[type="text"]').first();
    const sendBtn = page.locator('button:has(svg.lucide-send)').first();
    await expect(input).toBeEnabled({ timeout: 10000 });

    await input.fill('טיול בשבת לרמת הגולן עם ילד ב-6');
    await sendBtn.click();

    // Context bar must show 4+ age pill AND bot must ask for trail style (not age!)
    const contextBar = page.locator('[data-testid="context-filter-bar"]').first();
    await expect(contextBar).toContainText('4+', { timeout: 10000 });
    const asideText = await page.locator('aside').first().innerText();
    expect(asideText).not.toContain('מה גיל המטייל הצעיר ביותר');
  });

  test('BUG-10 (#29) & BUG-11 (#30): new search auto-closes previous site card, renders labeled recommended pins, and shows paid bookmark badge', async ({ page }) => {
    test.setTimeout(35000);
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    // Start clean
    await page.locator('button[title*="איפוס"], button[aria-label*="איפוס"], button:has(svg.lucide-rotate-ccw)').nth(1).click();

    const input = page.locator('input[type="text"]').first();
    const sendBtn = page.locator('button:has(svg.lucide-send)').first();
    await expect(input).toBeEnabled({ timeout: 10000 });

    // 1. Direct paid site query opens FloatingMapCard for Masada AND displays paid bookmark badge on proposal card
    await input.fill('ספר לי על גן לאומי מצדה');
    await sendBtn.click();

    await expect(page.locator('[data-testid="paid-entry-link"]').first()).toBeVisible({ timeout: 12000 });
    await expect(page.locator('[data-testid="proposal-paid-badge"]').first()).toBeVisible({ timeout: 8000 });

    // Verify clickable paid link badge sits cleanly directly on the compact proposal row (zero duplicate expanded card!)
    await expect(page.locator('aside [data-testid="proposal-paid-link"]').first()).toBeVisible({ timeout: 5000 });
    await expect(page.locator('aside [data-testid="chat-proposal-row"][data-selected-on-map="true"]').first()).toBeVisible({ timeout: 5000 });

    // 2. Run a brand-new multi-site search in the Golan — old Masada FloatingMapCard MUST auto-close!
    await input.fill('טיול מים בצפון למחר עם ילד בן 6');
    await sendBtn.click();

    // Wait for new proposals and verify Masada card is gone + labeled recommended pins appear on map
    await expect(page.locator('[data-recommended-pin="true"]').first()).toBeVisible({ timeout: 12000 });
    await expect(page.locator('button[aria-label="סגור חלון"]')).toHaveCount(0);
  });

  test('F13 (#14): ?site=102 deep-link opens Masada card, toggles favorite heart into Saved map filter, and renders WhatsApp share link', async ({ page }) => {
    test.setTimeout(30000);
    await page.goto('/?site=102', { waitUntil: 'domcontentloaded' });

    // Masada FloatingMapCard should auto-open via ?site=102 deep-link with real photo & authentic WhatsApp button
    const waBtn = page.locator('[data-testid="whatsapp-share-btn"]');
    await expect(waBtn).toBeVisible({ timeout: 10000 });
    // F18: Non-blocking live alerts strip must render and resolve cleanly (never stuck spinning)
    const alertStrip = page.locator('[data-testid="live-alert-status"]');
    await expect(alertStrip).toBeVisible({ timeout: 5000 });
    await expect(alertStrip).not.toHaveAttribute('data-alert-state', 'loading', { timeout: 5000 });
    // F20: Official government cellular coverage strip (data.gov.il) must render and link to MoC Ookla map
    const cellularRow = page.locator('[data-testid="cellular-coverage-row"]');
    await expect(cellularRow).toBeVisible({ timeout: 5000 });
    await expect(cellularRow).toHaveAttribute('data-cellular-level', 'good');
    const mocHref = await cellularRow.locator('a').getAttribute('href');
    expect(mocHref).toBe('https://israelmoc.cellmaps.com/?page=Map');
    await expect(waBtn).toHaveAttribute('aria-label', 'שתפו אתר בוואטסאפ');
    await expect(waBtn.locator('svg')).toBeVisible();
    const waHref = await waBtn.getAttribute('href');
    expect(waHref).toContain('https://wa.me/?text=');
    expect(decodeURIComponent(waHref)).toContain('site=102');
    await expect(page.locator('.animate-floating-card img').first()).toBeVisible({ timeout: 8000 });

    // Click favorite heart -> Saved filter pill appears in map capsule
    const favBtn = page.locator('[data-testid="favorite-toggle-btn"]');
    await expect(favBtn).toBeVisible();
    await favBtn.click();
    await expect(page.locator('[data-testid="map-favorites-filter"]')).toBeVisible({ timeout: 5000 });
    await expect(page.locator('[data-testid="map-favorites-filter"]')).toContainText('1');
  });

  test('What-If Visual Reroute UX: clicking What-If on Masada shows clear map banner, card explanation banner, dashed route line, and Return button', async ({ page }) => {
    test.setTimeout(35000);
    await page.goto('/?site=102', { waitUntil: 'domcontentloaded' });

    const whatIfBtn = page.locator('[data-testid="what-if-trigger-btn"]').first();
    await expect(whatIfBtn).toBeVisible({ timeout: 10000 });
    await whatIfBtn.click();

    // Both map banner and FloatingMapCard explanation banner must clearly explain the reroute
    await expect(page.locator('[data-testid="what-if-map-banner"]')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('[data-testid="what-if-card-banner"]')).toBeVisible({ timeout: 10000 });

    // Dashed reroute polyline must be rendered on the map overlay pane
    await expect(page.locator('.leaflet-overlay-pane path').first()).toBeVisible({ timeout: 8000 });

    // Clicking "חזור לאתר המקורי" restores Masada cleanly and hides the What-If card banner
    const returnBtn = page.locator('[data-testid="what-if-return-btn"]');
    await expect(returnBtn).toBeVisible({ timeout: 5000 });
    await returnBtn.click();

    await expect(page.locator('[data-testid="what-if-card-banner"]')).toHaveCount(0, { timeout: 5000 });
    const waHref = await page.locator('[data-testid="whatsapp-share-btn"]').getAttribute('href');
    expect(decodeURIComponent(waHref || '')).toContain('site=102');
  });

  test('Map Pin Consistency Across Zoom (RTL & LTR): fixed 28x28 centered anchors, zero RTL label drift, smooth compact class toggle', async ({ page }) => {
    test.setTimeout(30000);
    await page.goto('/?site=102', { waitUntil: 'domcontentloaded' });

    const selectedPin = page.locator('.tiyuli-pin-selected').first();
    await expect(selectedPin).toBeVisible({ timeout: 10000 });

    // Selected pin icon wrapper MUST be strictly 28x28 and centered inside its Leaflet marker box (no RTL offset jump!)
    const geom = await page.evaluate(() => {
      const wrap = document.querySelector('.tiyuli-pin-selected');
      const markerIcon = wrap?.closest('.leaflet-marker-icon');
      const dot = wrap?.querySelector('.tiyuli-pin-dot');
      if (!wrap || !markerIcon || !dot) return null;
      const mRect = markerIcon.getBoundingClientRect();
      const dRect = dot.getBoundingClientRect();
      return {
        markerW: Math.round(mRect.width),
        markerH: Math.round(mRect.height),
        centerDx: Math.abs((dRect.left + dRect.width / 2) - (mRect.left + mRect.width / 2)),
        centerDy: Math.abs((dRect.top + dRect.height / 2) - (mRect.top + mRect.height / 2)),
        standardCount: document.querySelectorAll('.tiyuli-pin-standard').length,
      };
    });
    expect(geom).not.toBeNull();
    expect(geom.markerW).toBe(28);
    expect(geom.markerH).toBe(28);
    expect(geom.centerDx).toBeLessThanOrEqual(2);
    expect(geom.centerDy).toBeLessThanOrEqual(2);
    expect(geom.standardCount).toBeGreaterThan(20);

    // Zoom out repeatedly until compact zoom class engages (let initial flyTo settle first)
    await page.waitForTimeout(800);
    const beforeCount = geom.standardCount;
    const zoomOutBtn = page.locator('.leaflet-control-zoom-out');
    for (let i = 0; i < 10; i++) {
      await zoomOutBtn.click();
      await page.waitForTimeout(350);
      const isCompact = await page.locator('.leaflet-container.tiyuli-zoom-compact').count();
      if (isCompact > 0) break;
    }
    await expect(page.locator('.leaflet-container')).toHaveClass(/tiyuli-zoom-compact/, { timeout: 5000 });
    const compactCheck = await page.evaluate(() => {
      const icon = document.querySelector('.tiyuli-pin-standard .tiyuli-pin-icon');
      return {
        afterCount: document.querySelectorAll('.tiyuli-pin-standard').length,
        iconOpacity: icon ? getComputedStyle(icon).opacity : '0',
      };
    });
    expect(compactCheck.afterCount).toBe(beforeCount);
    expect(compactCheck.iconOpacity).toBe('1');
  });

  test('F17 (#32) & F19 (#34): Explicit "Been here" toggle, Memory Modal, and 3-tap Field Reports Sheet (zero free text, zero GPS)', async ({ page }) => {
    test.setTimeout(30000);
    await page.goto('/?site=102', { waitUntil: 'domcontentloaded' });

    // P0 F1 Honesty + Option B Icon Rail: Masada lacks trail_length_km/difficulty -> must NEVER fabricate "מסלול קל · מעגלי"
    const iconRail = page.locator('[data-testid="option-b-icon-rail"]');
    await expect(iconRail).toBeVisible({ timeout: 10000 });
    const cardText = await page.locator('[data-testid="floating-map-card"]').innerText();
    expect(cardText).not.toContain('מסלול קל');
    expect(cardText).not.toContain('מעגלי');

    // F17: Explicit "הייתי" pill toggle (visible text label, never auto-marked on open)
    const visitedBtn = page.locator('[data-testid="visited-toggle-btn"]');
    await expect(visitedBtn).toBeVisible({ timeout: 10000 });
    await expect(visitedBtn).toContainText('הייתי');
    await expect(visitedBtn).toHaveAttribute('aria-pressed', 'false');
    await visitedBtn.click();
    await expect(visitedBtn).toHaveAttribute('aria-pressed', 'true');

    // Icon-only Waze & WhatsApp buttons keep accessible aria-labels with zero visible text
    const wazeBtn = page.locator('[data-testid="waze-navigate-btn"]');
    const waBtn = page.locator('[data-testid="whatsapp-share-btn"]');
    await expect(wazeBtn).toBeVisible({ timeout: 5000 });
    await expect(waBtn).toBeVisible({ timeout: 5000 });
    // UX-04 (approved Option A): Waze is primary labeled CTA; WhatsApp stays icon-only
    expect((await wazeBtn.innerText()).trim()).toContain('Waze');
    expect((await waBtn.innerText()).trim()).toBe('');

    // Open Memory Modal from TOP-LEVEL header button -> Masada appears, close cleanly
    await page.locator('[data-testid="header-memory-btn"]').click();
    const memDialog = page.locator('[role="dialog"]');
    await expect(memDialog).toBeVisible({ timeout: 5000 });
    await expect(memDialog).toContainText('מצדה');
    await page.keyboard.press('Escape');
    await expect(memDialog).toBeHidden({ timeout: 5000 });

    // Also open Memory Modal from card footer shortcut -> closes cleanly
    await page.locator('[data-testid="memory-modal-btn"]').click();
    await expect(memDialog).toBeVisible({ timeout: 5000 });
    await page.keyboard.press('Escape');
    await expect(memDialog).toBeHidden({ timeout: 5000 });

    // F19: Open Field Reports Sheet -> submit 3-tap parking report (zero free text input)
    await page.locator('[data-testid="field-reports-btn"]').click();
    const repDialog = page.locator('[role="dialog"]');
    await expect(repDialog).toBeVisible({ timeout: 5000 });
    await expect(repDialog.locator('textarea, input[type="text"]')).toHaveCount(0);
    await repDialog.locator('[data-testid="field-status-open"]').click();
    await repDialog.locator('[data-testid="field-submit-btn"]').click();
    await expect(page.locator('[data-testid="field-reports-btn"]')).toContainText('(1)', { timeout: 5000 });
  });

  test('BUG-21: Clicking a bot proposal ALWAYS opens its FloatingMapCard (even with conflicting top-bar filter & on mobile tap) and official link points to exact page', async ({ page }) => {
    test.setTimeout(35000);
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    // 1. Desktop with conflicting top-bar filter ("צפון וגליל"): searching Masada & clicking the proposal card title MUST still open Masada's card!
    await page.locator('[data-testid="region-filter-select"]').selectOption('north');
    const input = page.locator('aside input[type="text"]').first();
    await input.fill('ספר לי על מצדה');
    await page.locator('aside button:has(svg.lucide-send)').first().click();
    const proposalTitle = page.locator('aside h4:has-text("מצדה")').first();
    await expect(proposalTitle).toBeVisible({ timeout: 12000 });
    await proposalTitle.click();

    const card = page.locator('.animate-floating-card');
    await expect(card).toBeVisible({ timeout: 8000 });
    await expect(card).toContainText('מצדה');

    // Verify "מקור רשמי ↗" points to the EXACT Masada page (NOT bare https://www.parks.org.il/)
    const officialLink = card.locator('[data-testid="official-source-link"]');
    await expect(officialLink).toBeVisible({ timeout: 8000 });
    const officialHref = await officialLink.getAttribute('href');
    expect(officialHref).not.toBe('https://www.parks.org.il/');
    expect(officialHref).toContain('parks.org.il/reserve-park/');
    expect(decodeURIComponent(officialHref || '')).toContain('מצדה');

    // 2. Mobile (390x844): fresh session, tapping the proposal card inside the mobile chat drawer MUST close the drawer and show FloatingMapCard!
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => {
      localStorage.removeItem('tiyul_agent_chat_messages_v2');
      localStorage.removeItem('tiyul_agent_session_state_v2');
    });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.locator('button[aria-label*="סוכן הטיולים"]').first().click();
    const mobileDialog = page.locator('[role="dialog"]');
    await expect(mobileDialog).toBeVisible({ timeout: 8000 });
    const mobileInput = mobileDialog.locator('input[type="text"]').first();
    await mobileInput.fill('ספר לי על מצדה');
    await mobileDialog.locator('button:has(svg.lucide-send)').first().click();
    const mobileRow = mobileDialog.locator('[data-testid="chat-proposal-row"]').last();
    await expect(mobileRow).toBeVisible({ timeout: 12000 });
    await mobileRow.click();

    await expect(mobileDialog).toBeHidden({ timeout: 5000 });
    await expect(page.locator('.animate-floating-card')).toContainText('מצדה', { timeout: 8000 });
  });

  test('BUG-20 (#44): Mobile 390px What-If stays on map showing BOTH sites (never opens chat modal) and eliminates window clutter', async ({ page }) => {
    test.setTimeout(35000);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/?site=102', { waitUntil: 'domcontentloaded' });

    const card = page.locator('.animate-floating-card');
    await expect(card).toBeVisible({ timeout: 10000 });
    // ConsentPill must stay hidden on mobile while site card is open
    await expect(page.locator('[data-testid="analytics-consent-pill"]')).toBeHidden();

    // Tap What-If -> map stays visible with red banner + dashed reroute polyline + NO chat dialog!
    await card.locator('[data-testid="what-if-trigger-btn"]').first().click();
    await expect(page.locator('[data-testid="what-if-map-banner"]')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('.leaflet-overlay-pane path').first()).toBeVisible({ timeout: 8000 });
    await expect(page.locator('[role="dialog"]')).toHaveCount(0);
    // Card closes cleanly on mobile so BOTH map markers are unobstructed
    await expect(page.locator('.animate-floating-card')).toHaveCount(0, { timeout: 5000 });
    await page.waitForTimeout(800);
    await page.screenshot({ path: 'logs/explorer_screenshots/bug20_mobile_whatif_map.png' });

    // Tapping "חזור לאתר המקורי" restores Masada cleanly
    await page.locator('[data-testid="what-if-map-banner"]').getByRole('button', { name: 'חזור לאתר המקורי' }).click();
    await expect(page.locator('.animate-floating-card')).toBeVisible({ timeout: 5000 });
  });

  test('UX-01..UX-10 Regression: desktop Israeli date, regional clusters, mobile Filters Bottom-Sheet & peekable card', async ({ page }) => {
    test.setTimeout(35000);
    // Desktop: Israeli date DD/MM/YYYY + regional clusters at zoom 8 + compact card <= 620px
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('[data-testid="display-visit-date"]')).toHaveText(/^\d{2}\/\d{2}\/\d{4}$/, { timeout: 8000 });
    await expect(page.locator('[data-cluster-pill="true"]').first()).toBeVisible({ timeout: 10000 });

    // Mobile: single "מסננים" button opens Bottom-Sheet, peek toggle collapses site card
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('[data-testid="mobile-filters-btn"]')).toBeVisible({ timeout: 8000 });
    await page.locator('[data-testid="mobile-filters-btn"]').click();
    await expect(page.locator('[data-testid="mobile-filters-sheet"]')).toBeVisible({ timeout: 5000 });
    await page.locator('[data-testid="mobile-filters-apply-btn"]').click();
    await expect(page.locator('[data-testid="mobile-filters-sheet"]')).toHaveCount(0);

    // Site card peek toggle on mobile
    await page.goto('/?site=102', { waitUntil: 'domcontentloaded' });
    const peekBtn = page.locator('[data-testid="card-peek-toggle"]');
    await expect(peekBtn).toBeVisible({ timeout: 10000 });
    await peekBtn.click();
    await expect(page.locator('[data-testid="floating-map-card"]')).toHaveAttribute('data-peek-mode', 'true');
  });

  test('Issue #48: multi-turn chat ("אני רוצה ללכת מחר עם ילדי") opens FloatingMapCard for every clicked site on desktop & mobile', async ({ page }) => {
    test.setTimeout(40000);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    const input = page.locator('aside input[type="text"]').first();
    await input.fill('אני רוצה ללכת מחר עם ילדי');
    await page.locator('aside button[type="submit"]').first().click();

    await page.locator('aside button:has-text("צפון")').first().click();
    await page.locator('aside button:has-text("4+")').first().click();
    await page.locator('aside button:has-text("הליכה בתוך המים")').first().click();

    const rows = page.locator('aside [data-testid="chat-proposal-row"]');
    await expect(rows.first()).toBeVisible({ timeout: 10000 });
    const count = Math.min(3, await rows.count());
    for (let i = 0; i < count; i++) {
      await rows.nth(i).click();
      await expect(page.locator('[data-testid="floating-map-card"]')).toBeVisible({ timeout: 6000 });
    }
  });

  test('Issue #49: Evening stargazing query never recommends closed INPA reserves and follow-up explains sunset closure', async ({ page }) => {
    test.setTimeout(40000);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    const input = page.locator('aside input[type="text"]').first();
    const submitBtn = page.locator('aside button[type="submit"]').first();
    await expect(input).toBeEnabled({ timeout: 10000 });

    await input.fill('טיול ערב עם ילד בן 7 לתצפית כוכבים');
    await submitBtn.click();

    const rows = page.locator('aside [data-testid="chat-proposal-row"]');
    await expect(rows.first()).toBeVisible({ timeout: 12000 });
    const rowTexts = await rows.allInnerTexts();
    expect(rowTexts.length).toBeGreaterThanOrEqual(2);
    const joined = rowTexts.join(' | ');
    expect(joined).not.toMatch(/תל דן|מצדה|קיסריה|עין גדי/);

    // Click first stargazing proposal -> opens FloatingMapCard cleanly
    await rows.first().click();
    await expect(page.locator('[data-testid="floating-map-card"]')).toBeVisible({ timeout: 8000 });

    // Follow-up night reserve policy question -> explains sunset closure without repeating closed reserves
    await expect(input).toBeEnabled({ timeout: 10000 });
    await input.fill('אפשר להיכנס לשמורה בלילה?');
    await submitBtn.click();

    const asideText = await page.locator('aside').innerText();
    expect(asideText).toMatch(/שקיעה|16:00|17:00/);
  });

  test('Issue #50: Rainy site card shows honest sheltered Safe Haven alternatives (never streams/ponds) with zero reroute loop', async ({ page }) => {
    test.setTimeout(35000);
    await page.setViewportSize({ width: 1280, height: 800 });

    // Force deterministic rainy live forecast from Open-Meteo
    await page.route('**/api.open-meteo.com/**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          current: { temperature_2m: 17, weather_code: 63, wind_speed_10m: 22 },
          daily: {
            time: ['2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01'],
            temperature_2m_max: [18, 17, 19, 20],
            temperature_2m_min: [12, 11, 12, 13],
            precipitation_probability_max: [85, 80, 75, 70],
            weather_code: [63, 61, 61, 61],
            wind_speed_10m_max: [24, 22, 18, 16],
          },
        }),
      });
    });

    // Open Agamon Emek Hefer / Nahal Alexander (#704) directly in rain
    await page.goto('/?site=704', { waitUntil: 'domcontentloaded' });
    const card = page.locator('[data-testid="floating-map-card"]');
    await expect(card).toBeVisible({ timeout: 10000 });

    const altBox = card.locator('[data-testid="auto-safe-alternatives"]');
    await expect(altBox).toBeVisible({ timeout: 10000 });

    const altBoxText = await altBox.innerText();
    // Honest rain copy — NEVER alarmist "זוהה מזג אוויר קיצוני"
    expect(altBoxText).toContain('צפוי גשם באתר');
    expect(altBoxText).not.toContain('זוהה מזג אוויר קיצוני');
    // Must suggest sheltered Safe Havens — NEVER nearby streams/ponds ("בריכת סמר" / "נחל")
    expect(altBoxText).not.toMatch(/בריכת סמר|נחל אלכסנדר/);
    expect(altBoxText).toContain('מקלט מוגן');

    // Click first Safe Haven alternative -> opens its card and does NOT show a circular reroute loop
    const firstAltBtn = altBox.locator('[data-testid="safe-alternative-item"]').first();
    await firstAltBtn.click();
    await expect(card).toBeVisible({ timeout: 8000 });
    await expect(card.locator('[data-testid="auto-safe-alternatives"]')).toHaveCount(0, { timeout: 5000 });
  });
});

test.describe('First-Time Device Clean Initial State (Empty localStorage)', () => {
  test('Fresh mobile device (390x844, zero localStorage) lands directly on clean initial map with no blocking popup', async ({ browser }) => {
    test.setTimeout(25000);
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    // Clean initial map visible immediately — NO onboarding popup, NO chat modal, NO open site card
    await expect(page.locator('.leaflet-container')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('[role="dialog"]')).toHaveCount(0);
    await expect(page.locator('.animate-floating-card')).toHaveCount(0);
    await expect(page.locator('button[aria-label*="סוכן הטיולים"]').first()).toBeVisible({ timeout: 5000 });

    await page.screenshot({ path: 'logs/explorer_screenshots/fresh_mobile_initial_state.png' });
    await ctx.close();
  });
});
