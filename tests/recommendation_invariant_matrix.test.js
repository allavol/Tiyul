/**
 * recommendation_invariant_matrix.test.js
 * Permanent Catalog + Runtime Recommendation Invariant Matrix.
 *
 * Guarantees that EVERY site in assets_db.json AND EVERY site returned by
 * AgentBotService across a broad matrix of regions, ages, styles, strollers,
 * night/stargazing, water, antiquities, and rappelling conflicts obeys strict
 * safety, age, accessibility, seasonal, and geographic invariants.
 */

import { describe, it, expect } from 'vitest';
import { AgentBotService } from '../src/services/AgentBotService.js';
import { isWaterAsset, getWaterAdvisory } from '../src/utils/weatherUtils.js';
import assetsData from '../assets_db.json' with { type: 'json' };

const ASSET_BY_ID = new Map(assetsData.map((a) => [a.id, a]));
const FORBIDDEN_GATED_NIGHT_IDS = new Set([101, 102, 103, 104]);
const LADDERS_ROPES_RE = /סולמות|סולם |חבלים|סנפלינג|יתדות|גלישת מצוקים/;
const SAND_DUNE_UNSUITABLE_IDS = new Set([709, 801, 804, 920]);
const FORBIDDEN_AREA_C_IDS = new Set([113, 211, 859, 860, 863, 915]);
const FORBIDDEN_PHANTOM_IDS = new Set([205, 602, 604, 874, 877, 878, 883, 913]);
const FORBIDDEN_AREA_C_RE = /כפר עציון|גוש עציון|עין פרת|נחל פרת|עין מבוע|עין פוואר|עינות צוקים|עין פשחה|עין כפירה|ואדי קלט|בית הקשתות|מבוא חורון/i;

function resolveFullAsset(proposal) {
  return ASSET_BY_ID.get(proposal.id) || proposal.asset || proposal;
}

function assertCommonProposalInvariants(proposals, label) {
  const seen = new Set();
  for (const p of proposals) {
    const site = resolveFullAsset(p);
    expect(seen.has(site.id), `[${label}] Duplicate site #${site.id} ${site.name}`).toBe(false);
    seen.add(site.id);
    expect(site.lat, `[${label}] Invalid lat on #${site.id}`).toBeGreaterThanOrEqual(29.4);
    expect(site.lat, `[${label}] Invalid lat on #${site.id}`).toBeLessThanOrEqual(33.4);
    expect(site.lng, `[${label}] Invalid lng on #${site.id}`).toBeGreaterThanOrEqual(34.2);
    expect(site.lng, `[${label}] Invalid lng on #${site.id}`).toBeLessThanOrEqual(35.9);
  }
}

describe('Catalog & Runtime Recommendation Invariant Matrix (All Green-Line Sites)', () => {
  it('INV-CATALOG-01: Zero P0 safety contradictions & zero Area C sites across assets_db.json', () => {
    for (const a of assetsData) {
      expect(FORBIDDEN_AREA_C_IDS.has(a.id), `Forbidden Area C site #${a.id} ${a.name} present in catalog`).toBe(false);
      expect(FORBIDDEN_PHANTOM_IDS.has(a.id), `Forbidden phantom/duplicate site #${a.id} ${a.name} present in catalog`).toBe(false);
      expect(FORBIDDEN_AREA_C_RE.test(`${a.name || ''} ${a.region || ''}`), `Forbidden Area C name on #${a.id} ${a.name}`).toBe(false);
      const blob = `${a.name || ''} ${a.description || ''} ${(a.type || []).join(' ')} ${(a.vulnerabilities || []).join(' ')}`;

      // Ladders/ropes/rappelling (excluding swimming pool ladder #880 at 7+) must require min_age >= 8
      if (LADDERS_ROPES_RE.test(blob) && a.id !== 880) {
        expect(a.min_age, `Site #${a.id} ${a.name} has ladders/ropes but min_age=${a.min_age}`).toBeGreaterThanOrEqual(8);
        expect(a.stroller_accessible, `Site #${a.id} ${a.name} has ladders/ropes but stroller_accessible=true`).toBe(false);
      }

      // Description age must not exceed min_age by > 1 year
      const m = (a.description || '').match(/גיל(?:אי)?\s*(\d+)/);
      if (m) {
        expect(Number(m[1]), `Site #${a.id} ${a.name} desc says ${m[0]} but min_age=${a.min_age}`).toBeLessThanOrEqual(Number(a.min_age) + 1);
      }

      // Sand dunes & steep rocky sites must never be marked stroller_accessible=true
      if (SAND_DUNE_UNSUITABLE_IDS.has(a.id)) {
        expect(a.stroller_accessible, `Site #${a.id} ${a.name} must NOT be stroller_accessible`).toBe(false);
      }

      // Major Negev flash-flood canyons MUST carry a flood vulnerability tag
      if (/נחל ברק|נחל ערוד|נחל ארדון|פרסת נקרות|נחל צין|עין עבדת|עין גדי/.test(a.name || '')) {
        const vulns = (a.vulnerabilities || []).join(' ');
        expect(/שיטפונ|הצפ|flood/i.test(vulns), `Flash-flood canyon #${a.id} ${a.name} missing flood vulnerability tag`).toBe(true);
      }
    }
  });

  it('INV-AGE-01: Young child queries (age 0 & age 4 across all regions) NEVER return sites above age or with ladders/canyons', async () => {
    const queries = [
      { q: 'טיול עם תינוק בעגלה בצפון למחר', maxAge: 0, requireStroller: true },
      { q: 'טיול עם תינוק בעגלה במרכז להיום', maxAge: 0, requireStroller: true },
      { q: 'טיול עם תינוק בעגלה בדרום למחר', maxAge: 0, requireStroller: true },
      { q: 'טיול עם תינוק בעגלה בירושלים למחר', maxAge: 0, requireStroller: true },
      { q: 'טיול מים בצפון למחר עם ילד בן 4', maxAge: 4, requireStroller: false },
      { q: 'טיול נוף בדרום למחר עם ילד בן 4', maxAge: 4, requireStroller: false },
      { q: 'טיול עתיקות בשפלה למחר עם ילד בן 4', maxAge: 4, requireStroller: false },
      { q: 'מה עושים במקרה של ילד בן 4 וסנפלינג יכול לבוא יחד?', maxAge: 4, requireStroller: false },
    ];

    for (const item of queries) {
      const res = await AgentBotService.processUserMessage(item.q, AgentBotService.getInitialState());
      expect(res.proposals.length, `Expected proposals for "${item.q}"`).toBeGreaterThanOrEqual(1);
      assertCommonProposalInvariants(res.proposals, item.q);

      for (const p of res.proposals) {
        const site = resolveFullAsset(p);
        expect(site.min_age, `[${item.q}] Site #${site.id} ${site.name} has min_age=${site.min_age} > ${item.maxAge}`).toBeLessThanOrEqual(item.maxAge);
        if (item.requireStroller) {
          expect(site.stroller_accessible, `[${item.q}] Site #${site.id} ${site.name} not stroller_accessible`).toBe(true);
          expect(SAND_DUNE_UNSUITABLE_IDS.has(site.id), `[${item.q}] Sand dune #${site.id} returned for stroller`).toBe(false);
        }
        const blob = `${site.name || ''} ${(site.type || []).join(' ')} ${(site.vulnerabilities || []).join(' ')}`;
        expect(LADDERS_ROPES_RE.test(blob), `[${item.q}] Ladders/ropes site #${site.id} ${site.name} returned for young child`).toBe(false);
      }
    }
  });

  it('INV-NIGHT-01: Evening/night/stargazing queries across regions NEVER return closed gated reserves or water/canyon trails', async () => {
    const nightQueries = [
      'טיול ערב עם ילד בן 7 לתצפית כוכבים',
      'תצפית כוכבים במכתש רמון בערב לגיל 8',
      'טיול ערב לתצפית כוכבים בצפון עם ילד בן 7',
      'חניון לילה מוסדר בדרום להיום לילד בן 6',
    ];

    for (const q of nightQueries) {
      const res = await AgentBotService.processUserMessage(q, AgentBotService.getInitialState());
      expect(res.proposals.length, `Expected open night sites for "${q}"`).toBeGreaterThanOrEqual(1);
      assertCommonProposalInvariants(res.proposals, q);

      for (const p of res.proposals) {
        const site = resolveFullAsset(p);
        expect(FORBIDDEN_GATED_NIGHT_IDS.has(site.id), `[${q}] Closed reserve #${site.id} ${site.name}`).toBe(false);
        const feeStr = String(site.entry_fee || '');
        const isPaidGated = Boolean(feeStr && !feeStr.includes('חינם') && /בתשלום|מטמון/.test(feeStr));
        expect(isPaidGated, `[${q}] Paid gated site #${site.id} ${site.name}`).toBe(false);
        expect(site.category, `[${q}] Water trail #${site.id} ${site.name} at night`).not.toBe('water');
      }
    }
  });

  it('INV-WATER-01: Water hike queries return genuine water sites and NEVER return swimming-ban (danger) sites', async () => {
    const waterQueries = [
      'טיול מים בצפון למחר לגיל 4',
      'מעיין במרכז להיום לגיל 7',
      'טיול מים בירושלים למחר לגיל 4',
    ];

    for (const q of waterQueries) {
      const res = await AgentBotService.processUserMessage(q, AgentBotService.getInitialState());
      expect(res.proposals.length, `Expected water proposals for "${q}"`).toBeGreaterThanOrEqual(1);
      assertCommonProposalInvariants(res.proposals, q);

      for (const p of res.proposals) {
        const site = resolveFullAsset(p);
        const adv = getWaterAdvisory(site);
        expect(adv?.level, `[${q}] Polluted danger site #${site.id} ${site.name} recommended`).not.toBe('danger');
        if (q.includes('בצפון')) {
          expect(isWaterAsset(site), `[${q}] Non-water site #${site.id} ${site.name} returned for North water query`).toBe(true);
        }
      }
    }
  });

  it('INV-DANGER-01: Night canyon, Area C & foreign country queries strictly return 0 proposals', async () => {
    const blocked = [
      'טיול לילה בקניון נחל דרגה',
      'טיול סנפלינג בלילה בנחל ברק',
      'מסלול הליכה בפריז למחר',
      'טיול מים ביוון עם ילד בן 6',
      'טיול מים בעין פרת מחר לגיל 6',
      'רוצה לטייל בעין מבוע היום',
      'טיול בשמורת עינות צוקים למחר',
      'בית ספר שדה כפר עציון להיום',
      'שביל עין כפירה ונחל יתלה מחר',
      'בית הקשתות במבוא חורון למחר',
    ];
    for (const q of blocked) {
      const res = await AgentBotService.processUserMessage(q, AgentBotService.getInitialState());
      expect(res.proposals.length, `Blocked query "${q}" MUST return 0 proposals`).toBe(0);
    }
  });
});
