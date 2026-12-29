import fs from 'fs';
import path from 'path';
import { test, expect } from '@playwright/test';
import { HUMAN_PERSONAS_60 } from '../scripts/human_personas_60_data.mjs';

const LOGS_DIR = path.resolve(process.cwd(), 'logs');
const REPORT_MD = path.join(LOGS_DIR, 'HUMAN_60_WEB_MOBILE_REPORT.md');
const REPORT_JSON = path.join(LOGS_DIR, 'human_60_web_mobile_last.json');

const DESKTOP_PERSONAS = HUMAN_PERSONAS_60.filter((p) => p.platform === 'desktop');
const MOBILE_PERSONAS = HUMAN_PERSONAS_60.filter((p) => p.platform === 'mobile');

const runResults = [];

function writeBrowserReport() {
  if (!fs.existsSync(LOGS_DIR)) fs.mkdirSync(LOGS_DIR, { recursive: true });
  const desktopPassed = runResults.filter((r) => r.platform === 'desktop' && r.passed).length;
  const mobilePassed = runResults.filter((r) => r.platform === 'mobile' && r.passed).length;
  const totalTurns = runResults.reduce((sum, r) => sum + r.turnsCount, 0);

  const payload = {
    generatedAt: new Date().toISOString(),
    totalPersonas: runResults.length,
    desktopPassed,
    desktopTotal: DESKTOP_PERSONAS.length,
    mobilePassed,
    mobileTotal: MOBILE_PERSONAS.length,
    totalTurns,
    results: runResults,
  };
  fs.writeFileSync(REPORT_JSON, JSON.stringify(payload, null, 2), 'utf8');

  const lines = [
    '<div dir="rtl">',
    '',
    '# דוח 60 בודקים אנושיים בדפדפן חי — Web Desktop + Mobile (Playwright E2E)',
    '',
    `- **תאריך ריצה:** \`${payload.generatedAt}\``,
    `- **Web Desktop (\`1280×800\`):** **${desktopPassed}/${DESKTOP_PERSONAS.length}** ✅`,
    `- **Mobile (\`390×844\`):** **${mobilePassed}/${MOBILE_PERSONAS.length}** ✅`,
    `- **סה״כ תורות דפדפן חיים:** **${totalTurns}**`,
    '',
    '| מזהה | פלטפורמה | פרסונה אנושית | תורות | פעולת UI | זמן | סטטוס |',
    '| :--- | :--- | :--- | :--- | :--- | :--- | :--- |',
    ...runResults.map(
      (r) => `| **${r.id}** | ${r.platform === 'desktop' ? '🖥️ Web' : '📱 Mobile'} | ${r.name} | ${r.turnsCount} | \`${r.uiAction}\` | ${r.durationMs}ms | ${r.passed ? '✅ עבר' : '❌ נכשל'} |`
    ),
    '',
    '</div>',
  ];
  fs.writeFileSync(REPORT_MD, lines.join('\n'), 'utf8');
}

async function setupFastOfflineRoutes(page) {
  // Abort slow external weather/geocoding network calls so 60 live browser personas run fast, deterministically & at $0 cost
  await page.route(/open-meteo\.com|tomorrow\.io|nominatim\.openstreetmap\.org|overpass-api\.de/i, (route) => route.abort());
}

async function closeCardIfOpen(page) {
  const closeBtn = page.locator('[data-testid="floating-map-card"] button[aria-label="סגור חלון"], [data-testid="floating-map-card"] button[aria-label="Close card"]').first();
  if (await closeBtn.isVisible().catch(() => false)) {
    await closeBtn.click({ force: true }).catch(() => {});
  }
}

async function closeWhatIfBannerIfOpen(page) {
  const backBtn = page.locator('[data-testid="what-if-map-banner"] button').first();
  if (await backBtn.isVisible().catch(() => false)) {
    await backBtn.click({ force: true }).catch(() => {});
    await closeCardIfOpen(page);
  }
}

async function assertNoHorizontalOverflow(page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, 'horizontal overflow must be <= 2px').toBeLessThanOrEqual(2);
}

async function sendChatTurn(chatScope, messageText) {
  const botMsgs = chatScope.locator('[data-testid="chat-msg-bot"]');
  const beforeCount = await botMsgs.count();

  const input = chatScope.locator('input[type="text"]').first();
  await expect(input).toBeVisible({ timeout: 8000 });
  await input.fill(messageText);
  const submitBtn = chatScope.locator('button[type="submit"]').first();
  await submitBtn.click();

  await expect(botMsgs).toHaveCount(beforeCount + 1, { timeout: 12000 });
  const latestBot = botMsgs.nth(beforeCount);
  const botText = (await latestBot.innerText()).trim();
  expect(botText.length, `empty bot reply for "${messageText}"`).toBeGreaterThan(5);
  expect(botText, `JS leak in reply for "${messageText}"`).not.toMatch(/\bundefined\b|\bNaN\b|\[object Object\]/);
  return latestBot;
}

async function resetDesktopChat(page, chatScope) {
  await closeWhatIfBannerIfOpen(page);
  await closeCardIfOpen(page);
  const resetBtn = chatScope.locator('button:has(svg.lucide-rotate-ccw)').first();
  if (await resetBtn.isVisible().catch(() => false)) {
    await resetBtn.click();
    await expect(chatScope.locator('[data-testid="chat-msg-bot"]')).toHaveCount(1, { timeout: 5000 });
  }
}

async function ensureMobileChatOpen(page) {
  const dialog = page.locator('[role="dialog"][aria-label="סוכן הטיולים החכם"]');
  if (await dialog.isVisible().catch(() => false)) return dialog;
  await closeWhatIfBannerIfOpen(page);
  await closeCardIfOpen(page);
  const fab = page.locator('button[aria-label*="סוכן הטיולים"]').first();
  await expect(fab).toBeVisible({ timeout: 8000 });
  await fab.click();
  await expect(dialog).toBeVisible({ timeout: 6000 });
  return dialog;
}

async function resetMobileChat(page) {
  const dialog = await ensureMobileChatOpen(page);
  const resetBtn = dialog.locator('button:has(svg.lucide-rotate-ccw)').first();
  if (await resetBtn.isVisible().catch(() => false)) {
    await resetBtn.click();
    await expect(dialog.locator('[data-testid="chat-msg-bot"]')).toHaveCount(1, { timeout: 5000 });
  }
  return dialog;
}

test.describe.serial('Human 60 Live Browser E2E — 30 Web Desktop + 30 Mobile Personas', () => {
  test.afterAll(() => {
    writeBrowserReport();
  });

  test('WEB-30 (Desktop 1280x800): H01–H30 realistic human journeys, chat↔map cards, weather tab, filters, theme, EN & What-If', async ({ page }) => {
    test.setTimeout(240000);
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.addInitScript(() => {
      try { localStorage.setItem('tiyuli_onboarded', '1'); } catch {}
    });
    await setupFastOfflineRoutes(page);
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.leaflet-container')).toBeVisible({ timeout: 10000 });

    const chatScope = page.locator('[role="complementary"][aria-label="סוכן הטיולים החכם"]');
    await expect(chatScope).toBeVisible({ timeout: 10000 });

    for (let idx = 0; idx < DESKTOP_PERSONAS.length; idx++) {
      const persona = DESKTOP_PERSONAS[idx];
      const t0 = Date.now();

      // Fresh page every 10 personas to keep Chromium memory flat on Windows
      if (idx > 0 && idx % 10 === 0) {
        await page.goto('/', { waitUntil: 'domcontentloaded' });
        await expect(chatScope).toBeVisible({ timeout: 10000 });
      } else if (idx > 0) {
        await resetDesktopChat(page, chatScope);
      }

      let lastBotWithProposals = null;
      for (const turn of persona.turns) {
        const latestBot = await sendChatTurn(chatScope, turn.q);
        const propCount = await latestBot.locator('[data-testid="chat-proposal-row"]').count();
        if (turn.expect?.proposals) {
          expect(propCount, `${persona.id} expected proposals for "${turn.q}"`).toBeGreaterThan(0);
        }
        if (turn.expect?.noProposals) {
          expect(propCount, `${persona.id} expected 0 proposals for "${turn.q}"`).toBe(0);
        }
        if (propCount > 0) lastBotWithProposals = latestBot;
      }

      // Execute persona's live Web UI interaction
      if (lastBotWithProposals) {
        const firstProposal = lastBotWithProposals.locator('[data-testid="chat-proposal-row"]').first();
        if (['click_proposal', 'open_weather_tab', 'toggle_favorite', 'what_if'].includes(persona.uiAction)) {
          await firstProposal.click();
          const card = page.locator('[data-testid="floating-map-card"]');
          await expect(card, `${persona.id} card did not open on proposal click`).toBeVisible({ timeout: 6000 });
          const box = await card.boundingBox();
          expect(box.height, `${persona.id} desktop card height <= 605px`).toBeLessThanOrEqual(605);

          if (persona.uiAction === 'open_weather_tab') {
            await card.locator('[data-testid="tab-weather"]').click();
            await expect(card.locator('input[type="range"]').first()).toBeVisible({ timeout: 4000 });
          } else if (persona.uiAction === 'toggle_favorite') {
            await card.locator('[data-testid="favorite-toggle-btn"]').click();
            await expect(page.locator('[data-testid="map-favorites-filter"]')).toBeVisible({ timeout: 4000 });
            await card.locator('[data-testid="favorite-toggle-btn"]').click();
          } else if (persona.uiAction === 'what_if') {
            await card.locator('[data-testid="what-if-trigger-btn"]').first().click();
            await expect(page.locator('[data-testid="what-if-map-banner"]')).toBeVisible({ timeout: 8000 });
            await closeWhatIfBannerIfOpen(page);
          }
          await closeCardIfOpen(page);
        }
      }

      if (persona.uiAction === 'top_bar_filter') {
        const regionSel = page.locator('[data-testid="ux1-command-header"] select').nth(1);
        await regionSel.selectOption('north');
        await page.locator('[data-testid="ux1-command-header"] button:has-text("איפוס"):visible').first().click();
        await expect(regionSel).toHaveValue('all');
      } else if (persona.uiAction === 'dark_mode') {
        const themeBtn = page.locator('[data-testid="header-theme-toggle"]');
        await themeBtn.click();
        await expect(page.locator('.fixed.inset-0.light')).toHaveCount(0);
        await themeBtn.click();
        await expect(page.locator('.fixed.inset-0.light')).toHaveCount(1);
      } else if (persona.uiAction === 'lang_en') {
        const langBtn = page.locator('[data-testid="lang-toggle-btn"]');
        await langBtn.click();
        await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
        await langBtn.click();
        await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
      }

      await assertNoHorizontalOverflow(page);

      runResults.push({
        id: persona.id,
        platform: 'desktop',
        name: persona.name,
        turnsCount: persona.turns.length,
        uiAction: persona.uiAction,
        durationMs: Date.now() - t0,
        passed: true,
      });
    }

    expect(pageErrors, `Unexpected JS pageerrors in Desktop 30: ${pageErrors.join(' | ')}`).toEqual([]);
  });

  test('MOBILE-30 (390x844): H31–H60 one-hand mobile journeys, drawer↔map card, Bottom-Sheet filters, peek mode & mobile What-If', async ({ page }) => {
    test.setTimeout(240000);
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));

    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(() => {
      try { localStorage.setItem('tiyuli_onboarded', '1'); } catch {}
    });
    await setupFastOfflineRoutes(page);
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.leaflet-container')).toBeVisible({ timeout: 10000 });

    for (let idx = 0; idx < MOBILE_PERSONAS.length; idx++) {
      const persona = MOBILE_PERSONAS[idx];
      const t0 = Date.now();

      // Fresh reload every 10 mobile personas to keep Chromium memory lean on Windows
      if (idx > 0 && idx % 10 === 0) {
        await page.goto('/', { waitUntil: 'domcontentloaded' });
        await expect(page.locator('.leaflet-container')).toBeVisible({ timeout: 10000 });
      }

      // Exercise Mobile Filters Bottom-Sheet when requested before chat
      if (persona.uiAction === 'mobile_filters_sheet') {
        await closeCardIfOpen(page);
        const filterBtn = page.locator('[data-testid="mobile-filters-btn"]');
        await expect(filterBtn).toBeVisible({ timeout: 6000 });
        await filterBtn.click();
        await expect(page.locator('[data-testid="mobile-filters-sheet"]')).toBeVisible({ timeout: 5000 });
        await page.locator('[data-testid="mobile-filters-apply-btn"]').click();
        await expect(page.locator('[data-testid="mobile-filters-sheet"]')).toHaveCount(0);
      }

      const dialog = idx === 0 || idx % 10 === 0
        ? await ensureMobileChatOpen(page)
        : await resetMobileChat(page);

      let lastBotWithProposals = null;
      for (const turn of persona.turns) {
        const latestBot = await sendChatTurn(dialog, turn.q);
        const propCount = await latestBot.locator('[data-testid="chat-proposal-row"]').count();
        if (turn.expect?.proposals) {
          expect(propCount, `${persona.id} expected proposals for "${turn.q}"`).toBeGreaterThan(0);
        }
        if (turn.expect?.noProposals) {
          expect(propCount, `${persona.id} expected 0 proposals for "${turn.q}"`).toBe(0);
        }
        if (propCount > 0) lastBotWithProposals = latestBot;
      }

      // Tap proposal inside mobile chat -> chat drawer closes -> FloatingMapCard opens on map!
      if (lastBotWithProposals && ['click_proposal', 'card_peek', 'mobile_what_if', 'mobile_filters_sheet'].includes(persona.uiAction)) {
        const firstProposal = lastBotWithProposals.locator('[data-testid="chat-proposal-row"]').first();
        await firstProposal.click();
        const card = page.locator('[data-testid="floating-map-card"]');
        await expect(card, `${persona.id} mobile card did not open on proposal tap`).toBeVisible({ timeout: 6000 });

        if (persona.uiAction === 'card_peek') {
          const peekBtn = page.locator('[data-testid="card-peek-toggle"]');
          await expect(peekBtn).toBeVisible({ timeout: 4000 });
          await peekBtn.click();
          await expect(card).toHaveAttribute('data-peek-mode', 'true');
        } else if (persona.uiAction === 'mobile_what_if') {
          await card.locator('[data-testid="what-if-trigger-btn"]').first().click();
          const rerouteOrSafe = page.locator('[data-testid="what-if-map-banner"], p:has-text("מקלט בטוח מאומת")').first();
          await expect(rerouteOrSafe).toBeVisible({ timeout: 8000 });
          await expect(page.locator('[role="dialog"]')).toHaveCount(0);
          await closeWhatIfBannerIfOpen(page);
        }
        await closeCardIfOpen(page);
      }

      await assertNoHorizontalOverflow(page);

      runResults.push({
        id: persona.id,
        platform: 'mobile',
        name: persona.name,
        turnsCount: persona.turns.length,
        uiAction: persona.uiAction,
        durationMs: Date.now() - t0,
        passed: true,
      });
    }

    expect(pageErrors, `Unexpected JS pageerrors in Mobile 30: ${pageErrors.join(' | ')}`).toEqual([]);
  });
});
