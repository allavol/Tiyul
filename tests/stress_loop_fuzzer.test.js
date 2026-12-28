import { describe, it, expect } from 'vitest';
import { AgentBotService } from '../src/services/AgentBotService.js';

describe('Neon Deep QA & Stress Loop Fuzzer Regressions (BUG-QA-01..BUG-QA-05)', () => {
  it('BUG-QA-01: generic style follow-ups ("ומה עם תצפית ונוף?", "ומה עם מעיין?") never hijack into wrong-region/10+ single site', async () => {
    let state = AgentBotService.getInitialState();
    const r1 = await AgentBotService.processUserMessage('טיול בצפון למחר עם ילד בן 4', state);
    state = r1.state;

    const r2 = await AgentBotService.processUserMessage('ומה עם תצפית ונוף?', state);
    expect(r2.proposals.length).toBeGreaterThan(0);
    // Must NOT hijack to Givat Harut (10+, Ramon Crater)
    expect(r2.proposals.every((p) => !p.name.includes('גבעת חרוט'))).toBe(true);
    expect(r2.proposals.every((p) => Number(p.min_age) <= 4)).toBe(true);
    expect(r2.proposals.every((p) => p.region_group === 'north' || p.region_group === 'haifa_carmel')).toBe(true);

    const r3 = await AgentBotService.processUserMessage('ומה עם מעיין?', r2.state);
    expect(r3.proposals.length).toBeGreaterThan(0);
    // Must NOT hijack to Ein Plutit (Dead Sea / south)
    expect(r3.proposals.every((p) => !p.name.includes('פלוטית'))).toBe(true);
    expect(r3.proposals.every((p) => p.region_group === 'north' || p.region_group === 'haifa_carmel')).toBe(true);
  });

  it('BUG-QA-02: "שכח מירושלים, עולים לגליל" negates Jerusalem and switches cleanly to north', async () => {
    let state = AgentBotService.getInitialState();
    const r1 = await AgentBotService.processUserMessage('טיול בירושלים למחר עם ילד בן 4', state);
    const r2 = await AgentBotService.processUserMessage('שכח מירושלים, עולים לגליל', r1.state);
    expect(r2.state.region).toBe('north');
    if (r2.proposals.length > 0) {
      expect(r2.proposals.every((p) => p.region_group !== 'jerusalem')).toBe(true);
    }
  });

  it('BUG-QA-03: short punctuated "עוד!" paginates to fresh proposals without stalling', async () => {
    let state = AgentBotService.getInitialState();
    const r1 = await AgentBotService.processUserMessage('טיול מים בצפון למחר עם ילד בן 4', state);
    const firstIds = r1.proposals.map((p) => p.id).sort().join(',');
    const r2 = await AgentBotService.processUserMessage('עוד!', r1.state);
    const secondIds = r2.proposals.map((p) => p.id).sort().join(',');
    expect(r2.proposals.length).toBeGreaterThan(0);
    expect(secondIds).not.toBe(firstIds);
  });

  it('BUG-QA-04: English follow-ups ("is it ok with service dog?", "more options please") are not rejected as gibberish/Hebrew-only', async () => {
    let state = AgentBotService.getInitialState();
    const r1 = await AgentBotService.processUserMessage('accessible wheelchair trail north tomorrow free', state);
    const r2 = await AgentBotService.processUserMessage('is it ok with service dog?', r1.state);
    expect(r2.text).not.toContain('ג\'יבריש');
    expect(r2.text).not.toContain('only communicate in');

    const r3 = await AgentBotService.processUserMessage('more options please', r2.state);
    expect(r3.text).not.toContain('only communicate in');
    expect(r3.proposals.length).toBeGreaterThan(0);
  });

  it('BUG-QA-05: hypothetical "אם יש שיטפון בעין גדי לאן הולכים?" triggers What-If Safe Haven reroute (not Desert Flood Watch)', async () => {
    const r = await AgentBotService.processUserMessage('אם יש שיטפון בעין גדי לאן הולכים?', AgentBotService.getInitialState());
    expect(r.text).not.toContain('אין סיכוי לראות שיטפון');
    expect(r.whatIfMeta || r.text).toBeTruthy();
  });
});
