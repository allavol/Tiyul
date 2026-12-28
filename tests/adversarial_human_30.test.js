import { describe, it, expect } from 'vitest';
import { runAdversarial30 } from '../scripts/adversarial_human_30.mjs';

describe('Adversarial Human 30 — Dialects, Security, Context Survival, Routing & Loop Resistance', () => {
  it('passes all 30 adversarial human scenarios (101 turns) with zero loops, zero context amnesia, and zero wrong-site routing', async () => {
    const summary = await runAdversarial30();
    expect(summary.failures).toEqual([]);
    expect(summary.passedScenarios).toBe(30);
    expect(summary.passedTurns).toBe(summary.totalTurns);
  }, 45000);
});
