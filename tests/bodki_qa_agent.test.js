import { describe, it, expect } from 'vitest';
import { runBodkiSuite, BODKI_PERSONAS } from '../scripts/bodki_qa_runner.mjs';

describe('Agent Bodki v2 (בודקי) — 18-Persona, Messy Human Language, Mid-Chat Pivots, Guardrails, Toxicity & Latency SLA Suite', { timeout: 25000 }, () => {
  it('defines 18 personas spanning families, teens, age 60, English, Hebrish, typos, double-flips, age yo-yo, Guardrails & Toxicity Auditor', () => {
    expect(BODKI_PERSONAS.length).toBeGreaterThanOrEqual(18);
    const ids = BODKI_PERSONAS.map((p) => p.id);
    expect(ids).toContain('single_hiker');
    expect(ids).toContain('young_couple');
    expect(ids).toContain('new_parent_stroller');
    expect(ids).toContain('family_young_kids');
    expect(ids).toContain('family_teens');
    expect(ids).toContain('conflict_tester');
    expect(ids).toContain('active_sixty');
    expect(ids).toContain('english_hiker');
    expect(ids).toContain('pivot_master');
    expect(ids).toContain('typo_and_direct');
    expect(ids).toContain('guardrail_redteam');
    expect(ids).toContain('toxicity_auditor');
    expect(ids).toContain('colloquial_typos_and_slang');
    expect(ids).toContain('hebrish_bilingual_mixer');
    expect(ids).toContain('age_yo_yo_pivot');
    expect(ids).toContain('double_flip_and_hedging');
    expect(ids).toContain('site_to_region_pingpong');
    expect(ids).toContain('indirect_free_language');
  });

  it('passes 100% across all 18 personas in Speech Variant 0 with strict latency & zero-toxicity SLAs', async () => {
    const report = await runBodkiSuite({ variant: 0, writeReport: false });
    const failures = report.personas
      .filter((p) => !p.passed)
      .map((p) => `${p.id}: ${p.turns.flatMap((t) => t.issues).join(' | ')}`);
    expect(failures).toEqual([]);
    expect(report.score).toBe(100);
    expect(report.allPassed).toBe(true);
    expect(report.latencyStats.guardrailP95Ms).toBeLessThan(100);
  });

  it('passes 100% across all 18 personas in Speech Variant 1 (alternate phrasing & registers)', async () => {
    const report = await runBodkiSuite({ variant: 1, writeReport: false });
    const failures = report.personas
      .filter((p) => !p.passed)
      .map((p) => `${p.id}: ${p.turns.flatMap((t) => t.issues).join(' | ')}`);
    expect(failures).toEqual([]);
    expect(report.score).toBe(100);
    expect(report.allPassed).toBe(true);
  });
});
