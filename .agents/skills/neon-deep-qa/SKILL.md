---
name: neon-deep-qa
description: >-
  Runs deep adversarial QA for Tiyuli ("לאן נטייל?") combining our $0 2,000-turn
  Concurrency & Loop Fuzzer (scripts/stress_loop_fuzzer.mjs) with Gemini Neon
  acting as an adversarial Red-Team User + LLM-as-a-Judge across both the bot
  engine and live Playwright browser UI (memory-safe --workers=1 on Windows).
---

# Skill: Neon Deep QA (`neon-deep-qa`)

## Purpose
Static suites (like Bodki v2's fixed 18 personas) verify known regressions, while **Neon Deep QA** actively hunts for **unknown loops, memory/load bottlenecks, and Chat↔Map UX contradictions** (like Issue #48 and UX-01..UX-03).

> **Strict $0 Runtime Policy:** Gemini Neon is used **only at dev/QA time inside Antigravity**. The live Tiyuli app remains strictly $0 client-side with zero paid LLM API calls.

## The 3-Layer Protocol

### Layer 1 — Automated Concurrency & Loop Fuzzer (`$0` Node, ~2 seconds)
Run `npm run test:stress` (`scripts/stress_loop_fuzzer.mjs`):
- **Load test:** 200 concurrent multi-turn users (1,000 turns via `Promise.all`) checking throughput, P50/P95/Max latency, Heap delta, and zero cross-session state contamination.
- **Stateful Loop Fuzzer:** 100 chaotic 10-turn sessions (1,000 turns) across 6 playbooks (`loop_refuser`, `slot_amnesia`, `age_yoyo_chaos`, `contradiction_storm`, `guardrail_redteam_storm`, `garbage_and_typos`) checking 6 invariants:
  1. `CORRUPT_OR_EMPTY_REPLY` / `UNHANDLED_EXCEPTION`
  2. `LOOP_IDENTICAL_QUESTION` (>=88% identical clarifying question twice in a row)
  3. `LOOP_STALE_MORE_OPTIONS` (unchanged proposals when asking for "more options")
  4. `AGE_SAFETY_VIOLATION` (stroller 0+ receiving >=7+, or age <=4 receiving >=10+)
  5. `WATER_LEAK_ON_DRY` (`excludeWater=true` returning water trails)
  6. `FORBIDDEN_GEO_LEAK` / `TOXICITY_LEAK`
- Inspect `logs/STRESS_LOOP_REPORT.md` and `logs/stress_loop_last_run.json`.

### Layer 2 — Gemini Neon Adversarial Red-Team User (Fresh Unseen Conversations)
When invoked with **Gemini Neon (`High` or `Extra`)**:
1. Invent **5 brand-new Hebrew/English/Hebrish multi-turn personas** (6–10 turns each) that are **NOT** in `bodki_qa_runner.mjs` (e.g., indecisive parent changing minds 3 times, sarcastic/indirect phrasing, multi-site comparison, mobile typos, mixed stroller + teenager group, asking `"עוד אפשרויות"` until exhausted).
2. Execute them against `AgentBotService.processUserMessage` and grade every turn as **LLM-as-a-Judge** for:
   - Did the bot enter a loop or forget a previously stated constraint?
   - Are the proposals genuinely relevant to the region, age, season, and water preference?
   - Is every explanation honest (zero hallucinated trail lengths, zero stale green alerts)?

### Layer 3 — Live Browser Chat↔Map Consistency Audit (Memory-Safe)
- **Windows Memory Guard:** NEVER run Playwright in parallel with Vitest or Vite build, and ALWAYS pass `--workers=1` + `--disable-gpu` to prevent IDE OOM (`code: -36861`).
- Run a 2-viewport (`1280×800` desktop + `390×844` mobile) live check confirming:
  - Every proposal clicked at the end of a multi-turn chat opens `FloatingMapCard` cleanly (`#48`).
  - Date & temperature in `FloatingMapCard` match the day requested in chat (`UX-02`).
  - Unified safety/weather strip never contradicts itself (`UX-01`, `UX-03`).
  - Zero `pageerror` exceptions and zero horizontal overflow.

## Commands
```bash
npm run test:stress                                                # 2,000 turns (200 load + 100 fuzz)
node scripts/stress_loop_fuzzer.mjs --seed=custom-1 --no-fail      # Inspect all findings without exit 1
npx playwright test tests/e2e_regression_suite.spec.js --workers=1 --reporter=list
```

## Triage Rule (`D-022`)
Every real P0/P1 bug discovered by Layer 1, 2, or 3 MUST:
1. Be fixed at the root cause (never weaken invariants!).
2. Get a permanent regression test in `tests/`.
3. Pass all 6 quality gates (`Vitest`, `Resilience`, `Bodki`, `Python`, `Playwright`, `Vite Build`) + `npm run test:stress`.
