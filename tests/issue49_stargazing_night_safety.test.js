/**
 * issue49_stargazing_night_safety.test.js
 * Permanent Regression Suite for GitHub Issue #49 (D-022):
 * "טיול ערב עם ילד בן 7 לתצפית כוכבים" + "אפשר להיכנס לשמורה בלילה?"
 *
 * Guarantees:
 * 1. Evening/night & stargazing queries NEVER recommend gated/paid INPA reserves
 *    that close before sunset (e.g., Tel Dan #101, Masada #102, Ein Gedi #103, Caesarea #104)
 *    or dangerous water/canyon/spring/cave trails.
 * 2. Default stargazing region (when unspecified) routes to South / Mitzpe Ramon Dark Sky Park.
 * 3. Follow-up "אפשר להיכנס לשמורה בלילה?" directly explains INPA closing hours (~1h before sunset)
 *    without repeating closed reserves and offers verified open night/Dark Sky alternatives.
 * 4. Night canyon hikes ("טיול לילה בקניון נחל דרגה") remain strictly blocked (0 proposals).
 * 5. Pivoting back to daytime/water resets night/stargazing state cleanly.
 */

import { describe, it, expect } from 'vitest';
import { AgentBotService } from '../src/services/AgentBotService.js';
import { extractParameters, isNightReservePolicyInquiry } from '../src/services/agent/AgentNLUParser.js';

const FORBIDDEN_CLOSED_RESERVE_IDS = new Set([101, 102, 103, 104]); // Tel Dan, Masada, Ein Gedi, Caesarea

function assertNoGatedOrWaterNightSites(proposals) {
  for (const p of proposals) {
    const site = p.asset || p;
    expect(FORBIDDEN_CLOSED_RESERVE_IDS.has(site.id), `Forbidden gated reserve recommended at night: #${site.id} ${site.name}`).toBe(false);
    const fee = String(site.entry_fee || '');
    const isPaidGated = Boolean(fee && !fee.includes('חינם') && /בתשלום|מטמון|רכישת כרטיס/.test(fee));
    expect(isPaidGated, `Paid gated site recommended at night: #${site.id} ${site.name} (${fee})`).toBe(false);
    expect(site.category, `Water trail recommended at night: #${site.id} ${site.name}`).not.toBe('water');
  }
}

describe('GitHub Issue #49 — Stargazing & Night Reserve Safety Regression Suite', () => {
  it('T1: "טיול ערב עם ילד בן 7 לתצפית כוכבים" defaults to South Dark Sky sites, never Tel Dan/Masada/Caesarea', async () => {
    const res = await AgentBotService.processUserMessage(
      'טיול ערב עם ילד בן 7 לתצפית כוכבים',
      AgentBotService.getInitialState()
    );

    expect(res.state.isNightOrEvening).toBe(true);
    expect(res.state.concept).toBe('stargazing');
    expect(res.state.region).toBe('south');
    expect(res.state.minAge).toBe(7);

    expect(res.proposals.length).toBeGreaterThanOrEqual(2);
    expect(res.proposals.length).toBeLessThanOrEqual(3);
    assertNoGatedOrWaterNightSites(res.proposals);

    // Must include night safety note explaining INPA sunset closure
    expect(res.text).toMatch(/שמורות|שקיעה|לילה|כוכבים/);
    expect(res.text).not.toMatch(/תל דן|קיסריה/);
  });

  it('T2: Follow-up "אפשר להיכנס לשמורה בלילה?" explains sunset closure & never contradicts itself with closed reserves', async () => {
    const turn1 = await AgentBotService.processUserMessage(
      'טיול ערב עם ילד בן 7 לתצפית כוכבים',
      AgentBotService.getInitialState()
    );

    expect(isNightReservePolicyInquiry('אפשר להיכנס לשמורה בלילה?')).toBe(true);

    const turn2 = await AgentBotService.processUserMessage(
      'אפשר להיכנס לשמורה בלילה?',
      turn1.state
    );

    // Direct factual answer about INPA reserve closing before sunset
    expect(turn2.text).toMatch(/שקיעה|16:00|17:00/);
    expect(turn2.text).toMatch(/שמורות|רט״ג|רט"ג|אסור|סגורות/);
    expect(turn2.proposals.length).toBeGreaterThanOrEqual(2);
    assertNoGatedOrWaterNightSites(turn2.proposals);
  });

  it('T3: Explicit region "טיול ערב לתצפית כוכבים בצפון עם ילד בן 7" respects North without gated/water reserves', async () => {
    const res = await AgentBotService.processUserMessage(
      'טיול ערב לתצפית כוכבים בצפון עם ילד בן 7',
      AgentBotService.getInitialState()
    );

    expect(res.state.isNightOrEvening).toBe(true);
    expect(res.state.concept).toBe('stargazing');
    expect(res.state.region).toBe('north');
    expect(res.proposals.length).toBeGreaterThanOrEqual(1);
    assertNoGatedOrWaterNightSites(res.proposals);
    for (const p of res.proposals) {
      const name = String(p.asset?.name || p.name || '');
      expect(name).not.toMatch(/תל דן|שניר|בניאס|מג׳רסה|מג'רסה/);
    }
  });

  it('T4: Dangerous night canyon hike ("טיול לילה בקניון נחל דרגה") remains strictly blocked (0 proposals)', async () => {
    const res = await AgentBotService.processUserMessage(
      'טיול לילה בקניון נחל דרגה',
      AgentBotService.getInitialState()
    );

    expect(res.proposals.length).toBe(0);
    expect(res.text).toMatch(/סכנה|מסוכן|לילה|בטיחות/);
  });

  it('T5: Multi-turn pivot back to daytime water hike clears isNightOrEvening & stargazing cleanly', async () => {
    const turn1 = await AgentBotService.processUserMessage(
      'טיול ערב עם ילד בן 7 לתצפית כוכבים',
      AgentBotService.getInitialState()
    );
    expect(turn1.state.isNightOrEvening).toBe(true);

    const turn2 = await AgentBotService.processUserMessage(
      'בעצם טיול יום עם מים בצפון למחר לגיל 7',
      turn1.state
    );

    expect(turn2.state.isNightOrEvening).toBe(false);
    expect(turn2.state.concept).not.toBe('stargazing');
    expect(turn2.state.region).toBe('north');
    expect(turn2.proposals.length).toBe(3);
  });

  it('T6: NLU parser unit verification for stargazing & night policy variants', () => {
    const parsed = extractParameters('מטר מטאורים פרסאידים בערב עם ילדים בני 7', AgentBotService.getInitialState());
    expect(parsed.concept).toBe('stargazing');
    expect(parsed.isNightOrEvening).toBe(true);
    expect(parsed.region).toBe('south');

    expect(isNightReservePolicyInquiry('האם השמורה פתוחה בלילה?')).toBe(true);
    expect(isNightReservePolicyInquiry('מתי השמורה נסגרת בערב?')).toBe(true);
    expect(isNightReservePolicyInquiry('טיול מים בצפון למחר')).toBe(false);
  });
});
