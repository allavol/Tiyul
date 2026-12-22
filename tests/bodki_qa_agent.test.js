import { describe, it, expect } from 'vitest';
import { runBodkiSuite, BODKI_PERSONAS } from '../scripts/bodki_qa_runner.mjs';

describe('Agent Bodki (בודקי) — Human-Persona QA Simulation Suite', { timeout: 15000 }, () => {
  it('defines at least 8 diverse human personas spanning single hiker, families, teens, age 60, and English', () => {
    expect(BODKI_PERSONAS.length).toBeGreaterThanOrEqual(8);
    const ids = BODKI_PERSONAS.map((p) => p.id);
    expect(ids).toContain('single_hiker');
    expect(ids).toContain('family_young_kids');
    expect(ids).toContain('family_teens');
    expect(ids).toContain('active_sixty');
    expect(ids).toContain('english_hiker');
  });

  it('passes 100% across all 8 personas in Speech Variant 0 (including multi-turn switches & conflicts)', async () => {
    const report = await runBodkiSuite({ variant: 0, writeReport: false });
    expect(report.score).toBe(100);
    expect(report.allPassed).toBe(true);
    expect(report.passedPersonas).toBe(BODKI_PERSONAS.length);
  });

  it('passes 100% across all 8 personas in Speech Variant 1 (alternate phrasing & registers)', async () => {
    const report = await runBodkiSuite({ variant: 1, writeReport: false });
    expect(report.score).toBe(100);
    expect(report.allPassed).toBe(true);
    expect(report.passedPersonas).toBe(BODKI_PERSONAS.length);
  });
});
