import { describe, it, expect } from 'vitest';
import { runAdversarial15 } from '../scripts/adversarial_human_15.mjs';

describe('Adversarial Human 15 — Dialects, Context Survival, Routing & Loop Resistance', () => {
  it('passes all 15 adversarial human scenarios (51 turns) with zero loops, zero context amnesia, and zero wrong-site routing', async () => {
    const summary = await runAdversarial15();
    expect(summary.failures).toEqual([]);
    expect(summary.passedScenarios).toBe(15);
    expect(summary.passedTurns).toBe(summary.totalTurns);
  }, 30000);
});
