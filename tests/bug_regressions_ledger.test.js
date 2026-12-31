/**
 * bug_regressions_ledger.test.js
 * Automated Zero-Regression Runner for tests/bug_regressions_ledger.json (AGENTS.md Rule #8).
 *
 * Replays EVERY recorded historical bug fix automatically so no new bug fix can ever
 * silently break a previous fix. Displays the exact `root_cause` if any regression occurs.
 */

import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { AgentBotService } from '../src/services/AgentBotService.js';
import { getSiteHazardScenario } from '../src/services/agent/AgentCrisisEngine.js';
import assetsData from '../assets_db.json' with { type: 'json' };

const LEDGER_PATH = path.resolve(process.cwd(), 'tests/bug_regressions_ledger.json');
const ledger = JSON.parse(fs.readFileSync(LEDGER_PATH, 'utf8'));

describe('Bug Regressions Ledger — Automated Replay of All Historical Bug Fixes (AGENTS.md #8)', () => {
  it('validates that every bug entry in tests/bug_regressions_ledger.json documents root_cause, fix_summary, and an executable check', () => {
    expect(Array.isArray(ledger.bugs)).toBe(true);
    expect(ledger.bugs.length).toBeGreaterThanOrEqual(7);

    const seenIds = new Set();
    for (const bug of ledger.bugs) {
      expect(seenIds.has(bug.id), `Duplicate bug id ${bug.id}`).toBe(false);
      seenIds.add(bug.id);
      expect(bug.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(String(bug.title || '').trim().length).toBeGreaterThan(5);
      expect(String(bug.root_cause || '').trim().length).toBeGreaterThan(15);
      expect(String(bug.fix_summary || '').trim().length).toBeGreaterThan(10);
      const hasCheck =
        Boolean(Array.isArray(bug.repro_turns) && bug.repro_turns.length > 0 && bug.assertions) ||
        Boolean(bug.crisis_site_check) ||
        Boolean(bug.source_check);
      expect(hasCheck, `Bug ${bug.id} must define repro_turns+assertions, crisis_site_check, or source_check`).toBe(true);
    }
  });

  for (const bug of ledger.bugs) {
    it(`${bug.id}: ${bug.title}`, async () => {
      const ctx = `[${bug.id} | Root Cause: ${bug.root_cause}]`;

      if (Array.isArray(bug.repro_turns) && bug.repro_turns.length > 0) {
        let state = AgentBotService.getInitialState();
        let res = null;
        for (const turn of bug.repro_turns) {
          res = await AgentBotService.processUserMessage(turn, state);
          state = res.state;
        }
        const a = bug.assertions || {};
        if (a.expectedRegion) {
          expect(res.state.region, `${ctx} expected region ${a.expectedRegion}`).toBe(a.expectedRegion);
        }
        if (typeof a.minProposals === 'number') {
          expect(res.proposals.length, `${ctx} expected >= ${a.minProposals} proposals`).toBeGreaterThanOrEqual(a.minProposals);
        }
        if (typeof a.maxProposals === 'number') {
          expect(res.proposals.length, `${ctx} expected <= ${a.maxProposals} proposals`).toBeLessThanOrEqual(a.maxProposals);
        }
        for (const forbiddenText of a.mustNotIncludeText || []) {
          expect(res.text.includes(forbiddenText), `${ctx} output must NOT include "${forbiddenText}" (got: ${res.text})`).toBe(false);
        }
        for (const requiredText of a.mustIncludeText || []) {
          expect(res.text.includes(requiredText), `${ctx} output must include "${requiredText}" (got: ${res.text})`).toBe(true);
        }
        if (Array.isArray(a.mustIncludeAnySiteId) && a.mustIncludeAnySiteId.length > 0) {
          const ids = res.proposals.map((p) => p.id);
          const hit = a.mustIncludeAnySiteId.some((id) => ids.includes(id));
          expect(hit, `${ctx} expected one of [${a.mustIncludeAnySiteId.join(',')}] in [${ids.join(',')}]`).toBe(true);
        }
        for (const bannedId of a.mustNotIncludeSiteIds || []) {
          const ids = res.proposals.map((p) => p.id);
          expect(ids.includes(bannedId), `${ctx} banned site #${bannedId} returned`).toBe(false);
        }
      }

      if (bug.crisis_site_check) {
        const site = assetsData.find((s) => s.id === bug.crisis_site_check.siteId);
        expect(site, `${ctx} site #${bug.crisis_site_check.siteId} missing`).toBeDefined();
        const scenario = getSiteHazardScenario(site);
        expect(scenario.hazardType, `${ctx} wrong hazardType`).toBe(bug.crisis_site_check.expectedHazardType);
      }

      if (bug.source_check) {
        const src = fs.readFileSync(path.resolve(process.cwd(), bug.source_check.file), 'utf8');
        for (const snippet of bug.source_check.mustContain || []) {
          expect(src.includes(snippet), `${ctx} ${bug.source_check.file} missing "${snippet}"`).toBe(true);
        }
        for (const forbidden of bug.source_check.mustNotContain || []) {
          expect(src.includes(forbidden), `${ctx} ${bug.source_check.file} must NOT contain "${forbidden}"`).toBe(false);
        }
      }
    });
  }
});
