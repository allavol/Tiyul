import { describe, it, expect } from 'vitest';
import { runHuman60 } from '../scripts/human_60_runner.mjs';

describe('Human 60 Suite — 60 Realistic Human Personas (30 Desktop Web + 30 Mobile)', () => {
  it('passes all 60 human personas with zero loops, zero context amnesia, and zero routing errors', async () => {
    const summary = await runHuman60();
    expect(summary.failures).toEqual([]);
    expect(summary.passedPersonas).toBe(60);
    expect(summary.passedTurns).toBe(summary.totalTurns);
  }, 45000);
});
