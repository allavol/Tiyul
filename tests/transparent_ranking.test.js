import { describe, it, expect } from 'vitest';
import { rankCandidates, buildWhyPickedLine } from '../src/services/agent/AgentRulesEngine.js';
import { AgentBotService } from '../src/services/AgentBotService.js';

describe('Transparent Smart Ranking & Explainable "Why Picked?" Line', () => {
  it('penalizes seasonally closed trails in their closed_months below open peers', () => {
    const winterState = {
      region: 'shephelah',
      feature: 'any',
      minAge: 4,
      targetMonth: 1, // January: Twins Cave is closed (Nov-Mar)
    };
    const pool = [
      {
        id: 912,
        name: 'שביל נחל המערה ומערת התאומים',
        region: 'שפלת יהודה',
        region_group: 'shephelah',
        authority_id: 'INPA-912',
        photo_url: 'https://example.com/a.jpg',
        lat: 31.72,
        lng: 35.02,
        min_age: 4,
        type: ['מערות', 'חורש'],
        closed_months: [11, 12, 1, 2, 3],
      },
      {
        id: 857,
        name: 'עין מטע ועין תנור - נחל זנוח',
        region: 'שפלת יהודה',
        region_group: 'shephelah',
        authority_id: 'KKL-857',
        photo_url: 'https://example.com/b.jpg',
        lat: 31.71,
        lng: 35.04,
        min_age: 4,
        type: ['חורש', 'מעיין'],
      },
    ];

    rankCandidates(pool, winterState, 'טיול בשפלה');
    expect(pool[0].id).toBe(857);
  });

  it('breaks ties by drive distance from configured origin city instead of arbitrary JSON order', () => {
    const state = {
      region: 'all',
      originName: 'חיפה',
      originCoords: [32.794, 34.9896],
      feature: 'shade',
      minAge: 4,
    };
    const pool = [
      {
        id: 1,
        name: 'יער דרומי רחוק',
        region: 'דרום',
        region_group: 'south',
        authority_id: 'KKL-1',
        photo_url: 'https://example.com/1.jpg',
        lat: 31.3,
        lng: 34.8,
        min_age: 4,
        type: ['יער', 'מוצל'],
      },
      {
        id: 2,
        name: 'יער כרמל קרוב',
        region: 'כרמל',
        region_group: 'haifa_carmel',
        authority_id: 'KKL-2',
        photo_url: 'https://example.com/2.jpg',
        lat: 32.74,
        lng: 35.02,
        min_age: 4,
        type: ['יער', 'מוצל'],
      },
    ];

    rankCandidates(pool, state, 'יער מוצל');
    expect(pool[0].id).toBe(2);
    expect(pool[0]._originDriveMins).toBeLessThan(pool[1]._originDriveMins);
  });

  it('attaches concise HE and EN whyPicked lines to every generated proposal', async () => {
    const res = await AgentBotService.processWithStructuredRoute(
      'שבת בצפון עם ילד בן 6. מעדיפים מקומות קרובים למים זורמים',
      {
        intent: 'search_trails',
        region: 'north',
        dayOffset: 2,
        minAge: 6,
        feature: 'water',
        keepPreviousState: false,
      },
      AgentBotService.getInitialState()
    );

    expect(res.proposals.length).toBe(3);
    for (const p of res.proposals) {
      expect(typeof p.whyPicked).toBe('string');
      expect(p.whyPicked.length).toBeGreaterThan(8);
      expect(p.whyPicked).toContain('נחל זורם');
      expect(p.whyPicked).toContain('דק׳');
      expect(typeof p.whyPickedEn).toBe('string');
      expect(p.whyPickedEn).toContain('Flowing stream');
    }
  });

  it('buildWhyPickedLine highlights Matmon pass when active', () => {
    const line = buildWhyPickedLine(
      { name: 'גן לאומי אפולוניה', type: ['עתיקות', 'מבצר'], entry_fee: 'בתשלום (מנוי מטמון)', stroller_accessible: true },
      { concept: 'history', feature: 'view' },
      'עתיקות ומבצר',
      { driveMinutes: 25, originCityName: 'תל אביב', matmonIncluded: true, lang: 'he' }
    );
    expect(line).toContain('עתיקות ומורשת');
    expect(line).toContain('כלול במטמון');
    expect(line).toContain('~25 דק׳ מת״א');
  });
});
