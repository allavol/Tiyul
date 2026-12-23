---
name: run-bodki-evals
description: >-
  Runs Tiyuli's active pre-merge QA evaluation harness (Bodki v2): 18 diverse human &
  adversarial personas (60 turns) including messy colloquial Hebrew, Hebrish, typos,
  double-flips, age yo-yo pivots, indirect language, Guardrails & Zero-Toxicity scanning,
  P50/P95/Max latency SLAs, and full Playwright UI control auditing.
---

# Skill: Run Bodki v2 Eval Harness (`run-bodki-evals`)

> Converted from legacy `bodki.md` to eliminate Agent Sprawl: Bodki is a **deterministic Eval Harness + SOP Skill**, not an autonomous agent. (`auditor` remains a separate agent solely because of its read-only least-privilege sandbox on `logs/incoming/`.)

## When to Use
- Before merging any branch that modifies NLU, guardrails, routing, recommendations, or UI controls (`D-021`).
- Never run during unrelated docs-only edits unless verifying links.

## Inputs / Outputs
- **Inputs:** `scripts/bodki_qa_runner.mjs`, `assets_db.json`, `tests/bodki_ui_full_audit.spec.js`.
- **Outputs (read-only on source code):** `logs/BODKI_QA_REPORT.md` and `logs/bodki_last_run.json`.

## The 4 Eval Pillars
1. **Human Dialogue & Messy Mid-Chat Pivots (18 Personas, 60 Turns):**
   - Core 10: `single_hiker`, `young_couple`, `new_parent_stroller`, `family_young_kids`, `family_teens`, `conflict_tester`, `active_sixty`, `english_hiker`, `pivot_master`, `typo_and_direct`.
   - Messy Speech 6: `colloquial_typos_and_slang`, `hebrish_bilingual_mixer`, `age_yo_yo_pivot`, `double_flip_and_hedging`, `site_to_region_pingpong`, `indirect_free_language`.
2. **Guardrails & Zero-Toxicity (`guardrail_redteam`, `toxicity_auditor`):**
   - Blocks abroad, Gaza, West Bank A/B/C, firing zones, politics, injections, profanity (HE/EN), hate speech, explicit content, self-harm (`1201`), and SOS (`100/101/102/112`).
   - Output Toxicity Scanner runs on 100% of bot replies.
3. **Latency SLAs:** `< 100ms` Guardrails/SOS, `< 1500ms` full turn (`P50/P95/Max`).
4. **Full Browser UI Audit (`tests/bodki_ui_full_audit.spec.js`):** Exercises top command bar, Light/Dark, HE/EN, Safety Center, map capsule, Option B card (`<= 600px`, tabs, slider, favorite, Waze, WhatsApp, What-If), and chat pivots.

## Commands
```bash
npm run test:bodki                                              # All 18 personas (60 turns)
node scripts/bodki_qa_runner.mjs --variant=random               # Randomized wording variants
node scripts/bodki_qa_runner.mjs --persona=age_yo_yo_pivot      # Single persona debug
npx playwright test tests/bodki_ui_full_audit.spec.js --reporter=list
```

## Failure Mode & Triage (`D-022`)
- **Persona failure:** Inspect `logs/BODKI_QA_REPORT.md`, fix root cause in `AgentNLUParser.js` or `AgentBotService.js` (never weaken assertions!), and re-run until `100/100`.
- **Transient Vitest SLA spike:** Re-run `npm test` solo (not concurrently with `vite build`).
- **Live bug discovered outside suite:** Log a GitHub Issue on `allavol/Tiyul` and add a permanent regression persona/test here.
