import { describe, it, expect } from 'vitest';
import { runReleaseHuman30 } from '../scripts/release_human_30.mjs';

describe('Release-Gate Human Diversity 30 (Ages 20-30, 30-40, 40-50, 50-60 & Varied Hebrew)', () => {
  it('passes all 30 diverse age-cohort personas with 0 hallucinations and 100% safety/explainability compliance', async () => {
    const out = await runReleaseHuman30();
    const failed = out.personas.filter((p) => !p.passed);
    expect(out.summary.hallucinations).toBe(0);
    expect(failed.map((f) => `${f.id}: ${f.turns.filter((t) => !t.ok).map((t) => t.msg).join(' | ')}`)).toEqual([]);
    expect(out.summary.passedPersonas).toBe(30);
  });
});
