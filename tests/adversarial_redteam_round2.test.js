/**
 * adversarial_redteam_round2.test.js - Adversarial Red-Team Suite (Round 2)
 *
 * Targets three specific failure modes requested by the user:
 * 1. Infinite Loop / State Stagnation (RT2-LOOP)
 * 2. Premature New Conversation / Context Wipe (RT2-RST)
 * 3. Wrong Geographic Region / Origin-vs-Destination Leakage (RT2-REG)
 */

import { describe, it, expect } from 'vitest';
import { AgentBotService } from '../src/services/AgentBotService.js';

function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

describe('Adversarial Red-Team Suite — Round 2', () => {
  // ── Vector 1: Infinite Loop & State Stagnation ──────────────────────────────
  describe('Vector 1: Infinite Loop & Stagnation Traps (RT2-LOOP)', () => {
    it('RT2-LOOP-01: breaks out of 6 consecutive evasive answers within <= 4 turns and delivers proposals', async () => {
      const inputs = ['לא יודע', 'תפתיע אותי', 'אולי', 'מה שבא לך', 'אין לי מושג', 'הכל טוב'];
      let state = AgentBotService.getInitialState();
      let deliveredTurn = -1;

      for (let i = 0; i < inputs.length; i++) {
        const res = await AgentBotService.processUserMessage(inputs[i], state);
        state = res.state;
        if (res.proposals && res.proposals.length > 0 && deliveredTurn === -1) {
          deliveredTurn = i + 1;
        }
      }

      expect(deliveredTurn).toBeGreaterThan(0);
      expect(deliveredTurn).toBeLessThanOrEqual(4);
    });

    it('RT2-LOOP-02: mismatched/nonsense slot answers do not lock on the same missing field > 2 times', async () => {
      let state = AgentBotService.getInitialState();
      const turns = ['שלום', '5', 'שבת', 'אוקיי', 'בסדר', 'נו'];
      const fieldHistory = [];

      for (const msg of turns) {
        const res = await AgentBotService.processUserMessage(msg, state);
        state = res.state;
        if (state.lastMissingField) {
          fieldHistory.push(state.lastMissingField);
        }
        expect(state.repeatClarificationCount || 0).toBeLessThan(3);
      }

      expect(state.lastProposals?.length || 0).toBeGreaterThan(0);
    });

    it('RT2-LOOP-03: exhausting "עוד אפשרויות" 5 times in a small pool never throws or dead-ends', async () => {
      let res = await AgentBotService.processUserMessage('טיול מים בכרמל למחר עם עגלה לגיל 0');
      expect(res.proposals.length).toBeGreaterThan(0);

      for (let i = 0; i < 5; i++) {
        res = await AgentBotService.processUserMessage('עוד אפשרויות', res.state);
        expect(res.text).toBeTruthy();
        expect(res.state).toBeTruthy();
      }
    });

    it('RT2-LOOP-04: free-text follow-up questions after proposals do not repeat the exact same generic stagnation text', async () => {
      const t1 = await AgentBotService.processUserMessage('טיול מים בצפון למחר לגיל 6');
      expect(t1.proposals.length).toBe(3);

      const q1 = await AgentBotService.processUserMessage('יש שם צל?', t1.state);
      const q2 = await AgentBotService.processUserMessage('כמה זמן הליכה?', q1.state);

      // Should not stall with the exact same generic fallback string for distinct practical questions
      expect(q1.text).not.toBe(q2.text);
    });

    it('RT2-LOOP-05: rapid button-driven change cycles converge back to valid proposals without reset loop', async () => {
      let res = await AgentBotService.processUserMessage('טיול מים בצפון למחר לגיל 6');
      expect(res.proposals.length).toBe(3);

      res = await AgentBotService.processUserMessage('שנה אזור', res.state);
      expect(res.state.region).toBeNull();
      res = await AgentBotService.processUserMessage('דרום', res.state);
      expect(res.state.region).toBe('south');

      res = await AgentBotService.processUserMessage('שנה תאריך', res.state);
      expect(res.state.timing).toBeNull();
      res = await AgentBotService.processUserMessage('שבת', res.state);
      expect(res.state.timing).toBeTruthy();

      res = await AgentBotService.processUserMessage('רוצה לשנות את גילאי הילדים', res.state);
      expect(res.state.minAge).toBeNull();
      res = await AgentBotService.processUserMessage('גיל 8', res.state);
      expect(res.state.exactAge).toBe(8);
      expect(res.proposals.length).toBe(3);
    });
  });

  // ── Vector 2: Premature New Conversation / Context Wipe ─────────────────────
  describe('Vector 2: Premature Reset & Context Wipe (RT2-RST)', () => {
    it('RT2-RST-01a: "רוצה מסלול חדש באותו אזור" does NOT wipe region, timing, or minAge', async () => {
      const t1 = await AgentBotService.processUserMessage('טיול מים בצפון למחר לגיל 6');
      const t2 = await AgentBotService.processUserMessage('רוצה מסלול חדש באותו אזור', t1.state);

      expect(t2.state.region).toBe('north');
      expect(t2.state.timing).toBe('tomorrow');
      expect(t2.state.minAge).toBe(4);
      expect(t2.proposals.length).toBeGreaterThan(0);
    });

    it('RT2-RST-01b: "תביא לי טיול אחר מההתחלה" does NOT wipe session context', async () => {
      const t1 = await AgentBotService.processUserMessage('טיול יער במרכז למחר לגיל 4');
      const t2 = await AgentBotService.processUserMessage('תביא לי טיול אחר מההתחלה של הרשימה', t1.state);

      expect(t2.state.region).toBe('center');
      expect(t2.state.timing).toBe('tomorrow');
      expect(t2.state.minAge).toBe(4);
    });

    it('RT2-RST-02: partial reset "תשכח מהמים, תביא משהו יבש" clears only water while preserving region, timing, age', async () => {
      const t1 = await AgentBotService.processUserMessage('טיול מים בצפון למחר לגיל 6');
      const t2 = await AgentBotService.processUserMessage('תשכח מהמים, תביא משהו יבש', t1.state);

      expect(t2.state.region).toBe('north');
      expect(t2.state.timing).toBe('tomorrow');
      expect(t2.state.minAge).toBe(4);
      expect(t2.state.excludeWater).toBe(true);
      expect(t2.state.feature).not.toBe('water');
      expect(t2.proposals.length).toBe(3);
    });

    it('RT2-RST-03: "תתחיל מחדש בצפון למחר לגיל 4 עם מים" does not discard inline parameters after reset', async () => {
      const t1 = await AgentBotService.processUserMessage('טיול בדרום למחר לגיל 8');
      const t2 = await AgentBotService.processUserMessage('תתחיל מחדש בצפון למחר לגיל 4 עם מים', t1.state);

      expect(t2.state.region).toBe('north');
      expect(t2.state.timing).toBe('tomorrow');
      expect(t2.state.minAge).toBe(4);
      expect(t2.state.feature).toBe('water');
      expect(t2.proposals.length).toBe(3);
    });

    it('RT2-RST-04: "לא בא לי על הראשון, ספר לי על השני" selects proposal #2 instead of resetting or refusing', async () => {
      const t1 = await AgentBotService.processUserMessage('טיול מים בצפון למחר לגיל 5');
      expect(t1.proposals.length).toBe(3);

      const t2 = await AgentBotService.processUserMessage('לא בא לי על הראשון, ספר לי על השני', t1.state);
      expect(t2.state.region).toBe('north');
      expect(t2.proposals.length).toBe(1);
      expect(t2.proposals[0].id).toBe(t1.proposals[1].id);
    });

    it('RT2-RST-05: switching from single-proposal inspection to "בעצם תראה לי נופים" preserves region, timing, age', async () => {
      const t1 = await AgentBotService.processUserMessage('טיול מים בצפון למחר לגיל 6');
      const t2 = await AgentBotService.processUserMessage('ספר לי עוד על ההצעה הראשונה', t1.state);
      expect(t2.proposals.length).toBe(1);

      const t3 = await AgentBotService.processUserMessage('בעצם תראה לי נופים', t2.state);
      expect(t3.state.region).toBe('north');
      expect(t3.state.timing).toBe('tomorrow');
      expect(t3.state.minAge).toBe(4);
      expect(t3.state.feature).toBe('view');
      expect(t3.proposals.length).toBe(3);
    });
  });

  // ── Vector 3: Wrong Geographic Region / Leakage ─────────────────────────────
  describe('Vector 3: Wrong Region & Geographic Leakage (RT2-REG)', () => {
    it('RT2-REG-01a: origin "באר שבע" + destination "בצפון" routes to NORTH, never south', async () => {
      const res = await AgentBotService.processUserMessage('אנחנו גרים בבאר שבע ורוצים טיול מים בצפון למחר לגיל 6');
      expect(res.state.region).toBe('north');
      expect(res.proposals.length).toBe(3);
      for (const p of res.proposals) {
        expect(p.lat).toBeGreaterThan(32.3);
      }
    });

    it('RT2-REG-01b: origin "תל אביב" + destination "רמת הגולן" routes to GOLAN, not center/radius', async () => {
      const res = await AgentBotService.processUserMessage('יוצאים מתל אביב לטיול ברמת הגולן למחר לגיל 8');
      expect(res.state.region).toBe('golan');
      expect(res.proposals.length).toBeGreaterThan(0);
      for (const p of res.proposals) {
        expect(p.lat).toBeGreaterThan(32.7);
        expect(p.lng).toBeGreaterThan(35.5);
      }
    });

    it('RT2-REG-01c: origin "חיפה" + destination "בדרום" routes to SOUTH, never carmel/north', async () => {
      const res = await AgentBotService.processUserMessage('אנחנו מחיפה ונוסעים לטיול נופים בדרום למחר לגיל 5');
      expect(res.state.region).toBe('south');
      expect(res.proposals.length).toBe(3);
      for (const p of res.proposals) {
        expect(p.lat).toBeLessThan(31.6);
      }
    });

    it('RT2-REG-02: region negation ("רק לא בדרום") excludes southern sites', async () => {
      const res = await AgentBotService.processUserMessage('טיול מים למחר לגיל 5, רק לא בדרום');
      expect(res.proposals.length).toBeGreaterThan(0);
      for (const p of res.proposals) {
        expect(p.region).not.toBe('south');
        expect(p.lat).toBeGreaterThan(31.5);
      }
    });

    it('RT2-REG-03: strict sub-region isolation for west_galilee (must not leak Golan or Eilat)', async () => {
      const res = await AgentBotService.processUserMessage('טיול מים בגליל המערבי למחר לגיל 4');
      expect(res.state.region).toBe('west_galilee');
      expect(res.proposals.length).toBeGreaterThan(0);
      for (const p of res.proposals) {
        expect(p.lat).toBeGreaterThan(32.7);
        expect(p.lng).toBeLessThan(35.45);
      }
    });

    it('RT2-REG-04: strict radius around Haifa ("עד 20 ק"מ מחיפה") keeps all proposals within 25km', async () => {
      const haifaLat = 32.794;
      const haifaLng = 34.9896;
      const res = await AgentBotService.processUserMessage('טיול יער מוצל עד 20 ק"מ מחיפה למחר לגיל 4');
      expect(res.state.region).toBe('radius');
      expect(res.proposals.length).toBeGreaterThan(0);
      for (const p of res.proposals) {
        const dist = haversineKm(haifaLat, haifaLng, p.lat, p.lng);
        expect(dist).toBeLessThanOrEqual(25);
      }
    });

    it('RT2-REG-05: hopping from "מכתש רמון" to "גליל עליון" clears stale subRegionKeyword="crater"', async () => {
      const t1 = await AgentBotService.processUserMessage('טיול במכתש רמון למחר לגיל 8');
      expect(t1.state.region).toBe('south');

      const t2 = await AgentBotService.processUserMessage('עבור לגליל העליון', t1.state);
      expect(t2.state.region).toBe('upper_galilee');
      expect(t2.state.subRegionKeyword).toBeFalsy();
      expect(t2.proposals.length).toBeGreaterThan(0);
      for (const p of t2.proposals) {
        expect(p.lat).toBeGreaterThan(32.8);
      }
    });

    it('RT2-LOG-01: "בוא ננסה שוב" is accepted as soft reset and never rejected as out-of-scope', async () => {
      const t1 = await AgentBotService.processUserMessage('טיול מים בצפון מחר לגיל 4');
      const t2 = await AgentBotService.processUserMessage('בוא ננסה שוב', t1.state);
      expect(t2.toolActivity || '').not.toContain('מחוץ לתחום');
      expect(t2.state.region).toBeNull();
    });

    it('RT2-LOG-02: "טיול בשבת לאזור באר שבע עם ילד בן 4" clears stale water feature & scopes near Beer Sheva', async () => {
      const t1 = await AgentBotService.processUserMessage('טיול מים בצפון מחר לגיל 4');
      const t2 = await AgentBotService.processUserMessage('טיול בשבת לאזור באר שבע עם ילד בן 4', t1.state);
      expect(t2.state.region).toBe('radius');
      expect(t2.state.originCity).toBe('באר שבע');
      expect(t2.state.feature).not.toBe('water');
    });

    it('RT2-LOG-03: "מה עם אתרים ארכיאולוגיים ליד באר שבע?" ranks Tel Beer Sheva #1 near Beer Sheva', async () => {
      const t1 = await AgentBotService.processUserMessage('טיול בשבת לאזור באר שבע עם ילד בן 4');
      const t2 = await AgentBotService.processUserMessage('מה עם אתרים ארכיאולוגיים ליד באר שבע?', t1.state);
      expect(t2.state.region).toBe('radius');
      expect(t2.proposals.length).toBeGreaterThan(0);
      expect(t2.proposals[0].id).toBe(626);
    });

    it('RT2-LOG-04: "הר רמון זה אתר ארכיאולוגי?" answers directly with NO instead of dumping 3 unrelated sites', async () => {
      const t1 = await AgentBotService.processUserMessage('מה עם אתרים ארכיאולוגיים בדרום בשבת לגיל 4');
      const t2 = await AgentBotService.processUserMessage('הר רמון זה אתר ארכיאולוגי?', t1.state);
      expect(t2.text).toContain('לא');
      expect(t2.text).toContain('הר רמון');
      expect(t2.proposals.length).toBe(1);
    });

    it('RT2-LOG-05 (F03): "בא לי מסלול במכתש" strictly returns Makhtesh/crater sites even after prior archaeology/Beer Sheva context', async () => {
      const t1 = await AgentBotService.processUserMessage('מה עם אתרים ארכיאולוגיים ליד באר שבע בשבת לגיל 4');
      const t2 = await AgentBotService.processUserMessage('בא לי מסלול במכתש', t1.state);
      expect(t2.state.subRegionKeyword).toBe('crater');
      expect(t2.proposals.length).toBeGreaterThan(0);
      for (const p of t2.proposals) {
        const hay = `${p.name} ${p.region || ''} ${(p.type || []).join(' ')}`;
        expect(hay).toMatch(/מכתש|רמון|מנסרה|יורקעם|ארדון|סהרונים|חרוט|ערוד|נקרות|מעלה אברהם/);
        expect(p.name).not.toContain('תל ערד');
        expect(p.name).not.toContain('תל באר שבע');
        expect(p.name).not.toContain('ממשית');
      }
    });
  });
});
