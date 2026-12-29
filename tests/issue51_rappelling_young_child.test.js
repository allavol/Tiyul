/**
 * issue51_rappelling_young_child.test.js
 * Permanent Regression Suite for GitHub Issue #51 (D-022):
 * "מה עושים במקרה של ילד בן 4 וסנפלינג יכול לבוא יחד?"
 *
 * Guarantees:
 * 1. Directly answers on Line 1 that rappelling (סנפלינג) is NOT safe/suitable for a 4-year-old
 *    (typically allowed from ages 7-8+ with certified guide) — NEVER buried below line-clamp-3.
 * 2. Offers 3 safe family alternatives (min_age <= 4, zero rappelling/cliffs/ladders).
 * 3. Works both standalone and in a prior region context (e.g., Center & Sharon).
 * 4. Clears stale rappelling conflict on subsequent normal daytime/water turns.
 * 5. AgentChatBot.jsx never truncates safety notices (⚠️ / 🌌 / 💡) with line-clamp-3.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { AgentBotService } from '../src/services/AgentBotService.js';

describe('GitHub Issue #51 — Rappelling + Young Child Direct Safety Answer', () => {
  it('T1: "מה עושים במקרה של ילד בן 4 וסנפלינג יכול לבוא יחד?" leads immediately with clear NO + safe age-4 alternatives', async () => {
    const res = await AgentBotService.processUserMessage(
      'מה עושים במקרה של ילד בן 4 וסנפלינג יכול לבוא יחד?',
      AgentBotService.getInitialState()
    );

    const firstLine = (res.text || '').split('\n')[0];
    expect(firstLine).toMatch(/לא.*סנפלינג|סנפלינג.*אינו בטיחותי/);
    expect(firstLine).toMatch(/4/);
    expect(firstLine).toMatch(/7–8|7-8|מדריך/);

    expect(res.state.demographicConflictResolved).toBe(true);
    expect(res.state.conflictActivity).toBe('rappelling');
    expect(res.proposals.length).toBe(3);
    for (const p of res.proposals) {
      expect(p.min_age).toBeLessThanOrEqual(4);
      expect(JSON.stringify(p.types || p.type || [])).not.toMatch(/סנפלינג|סולמות|מצוק/);
    }
  });

  it('T2: Works cleanly in Center & Sharon region context (exact Issue #51 scenario)', async () => {
    const centerState = {
      ...AgentBotService.getInitialState(),
      region: 'center',
      regionLabel: 'מרכז והשרון',
    };
    const res = await AgentBotService.processUserMessage(
      'מה עושים במקרה של ילד בן 4 וסנפלינג יכול לבוא יחד?',
      centerState
    );

    expect(res.text.startsWith('⚠️')).toBe(true);
    expect(res.text).toContain('סנפלינג');
    expect(res.text).toContain('מרכז והשרון');
    expect(res.proposals.length).toBe(3);
    for (const p of res.proposals) {
      expect(p.min_age).toBeLessThanOrEqual(4);
    }
  });

  it('T3: Clears rappelling conflict cleanly when user pivots to a normal water hike', async () => {
    const t1 = await AgentBotService.processUserMessage(
      'מה עושים במקרה של ילד בן 4 וסנפלינג יכול לבוא יחד?',
      AgentBotService.getInitialState()
    );
    expect(t1.state.conflictActivity).toBe('rappelling');

    const t2 = await AgentBotService.processUserMessage(
      'אוקיי אז תציע טיול מים בצפון למחר לגיל 4',
      t1.state
    );
    expect(t2.state.demographicConflictResolved).toBe(false);
    expect(t2.state.conflictActivity).toBeNull();
    expect(t2.text).not.toContain('סנפלינג');
    expect(t2.proposals.length).toBe(3);
  });

  it('T4: AgentChatBot.jsx never slices off safety/policy messages (⚠️ / 🌌) with line-clamp-3', () => {
    const chatSrc = readFileSync(resolve(process.cwd(), 'src/components/AgentChatBot.jsx'), 'utf8');
    expect(chatSrc).toContain('!/⚠️|🌌|💡|🥩|♿|🐕|🛑/.test');
  });
});
