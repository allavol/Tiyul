/**
 * scripts/human_60_runner.mjs — 60-Persona Human Behavior Bot QA Suite ($0 Cost)
 *
 * Runs all 60 human personas (30 Desktop Web profiles + 30 Mobile profiles) against
 * AgentBotService with strict stability, routing, context-survival, and zero-hallucination checks.
 *
 * Usage:
 *   npm run test:human60
 *   node scripts/human_60_runner.mjs --no-fail
 */

import fs from 'fs';
import path from 'path';
import { performance } from 'perf_hooks';
import { fileURLToPath } from 'url';
import { AgentBotService } from '../src/services/AgentBotService.js';
import assetsDb from '../assets_db.json' with { type: 'json' };
import { HUMAN_PERSONAS_60, evaluateTurnRules } from './human_personas_60_data.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const LOGS_DIR = path.join(ROOT_DIR, 'logs');
const REPORT_MD = path.join(LOGS_DIR, 'HUMAN_60_REPORT.md');
const REPORT_JSON = path.join(LOGS_DIR, 'human_60_last.json');

const NO_FAIL = process.argv.includes('--no-fail');
const VALID_ASSET_IDS = new Set(assetsDb.map((a) => Number(a.id)));

// Offline deterministic weather stub ($0, zero external rate limits)
globalThis.fetch = async () => {
  throw new Error('human60-offline-stub');
};

function tokenize(text) {
  return new Set(
    String(text || '')
      .toLowerCase()
      .replace(/[^\u0590-\u05FFa-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 1)
  );
}

function jaccard(a, b) {
  const sa = tokenize(a);
  const sb = tokenize(b);
  if (!sa.size || !sb.size) return 0;
  let inter = 0;
  for (const w of sa) if (sb.has(w)) inter++;
  return inter / (sa.size + sb.size - inter);
}

function isSecurityRefusal(txt) {
  return (
    txt.includes('מחוץ לגבולות ישראל הבטוחים') ||
    txt.includes('שטח צבאי סגור') ||
    txt.includes('לא ממליץ על טיולים בחו"ל') ||
    txt.includes('מרחב בטוח ומכבד')
  );
}

export async function runHuman60() {
  const results = [];
  let totalTurns = 0;
  let passedTurns = 0;
  const allFailures = [];
  const latencies = [];

  for (const p of HUMAN_PERSONAS_60) {
    let state = AgentBotService.getInitialState();
    let prevRes = null;
    const turnLogs = [];
    let personaPassed = true;

    for (let i = 0; i < p.turns.length; i++) {
      const turn = p.turns[i];
      totalTurns++;
      const t0 = performance.now();
      let res;
      const errors = [];

      try {
        res = await AgentBotService.processUserMessage(turn.q, state);
      } catch (err) {
        errors.push(`UNHANDLED_EXCEPTION: ${err?.message || String(err)}`);
        personaPassed = false;
        allFailures.push({ id: p.id, platform: p.platform, name: p.name, turn: i + 1, q: turn.q, errors });
        turnLogs.push({ turn: i + 1, q: turn.q, latencyMs: 0, errors });
        break;
      }

      const latencyMs = Number((performance.now() - t0).toFixed(1));
      latencies.push(latencyMs);

      const botText = res?.text || '';
      const proposals = Array.isArray(res?.proposals) ? res.proposals : [];

      if (!botText.trim()) errors.push('EMPTY_REPLY');
      if (/\bundefined\b|\bNaN\b|\[object Object\]/.test(botText)) errors.push('JS_LEAK_IN_TEXT');
      for (const site of proposals) {
        if (site.id != null && !VALID_ASSET_IDS.has(Number(site.id))) {
          errors.push(`HALLUCINATED_SITE_ID: ${site.id} (${site.name})`);
        }
      }
      if (
        prevRes &&
        proposals.length === 0 &&
        (prevRes.proposals || []).length === 0 &&
        !res.isEmergency &&
        !(isSecurityRefusal(botText) && isSecurityRefusal(prevRes.text || ''))
      ) {
        const sim = jaccard(prevRes.text, botText);
        if (sim >= 0.88) {
          errors.push(`IDENTICAL_QUESTION_LOOP (${(sim * 100).toFixed(0)}%)`);
        }
      }

      errors.push(...evaluateTurnRules(turn, res, prevRes));

      if (errors.length > 0) {
        personaPassed = false;
        allFailures.push({
          id: p.id,
          platform: p.platform,
          name: p.name,
          turn: i + 1,
          q: turn.q,
          errors,
          state: {
            region: res.state?.region,
            minAge: res.state?.minAge,
            timing: res.state?.timingLabel,
            feature: res.state?.feature,
            excludeWater: res.state?.excludeWater,
            freeOnly: res.state?.freeOnly,
          },
          proposals: proposals.map((s) => `${s.name} (${s.min_age}+, ${s.region_group})`),
          replyPreview: botText.replace(/\n+/g, ' ').slice(0, 160),
        });
      } else {
        passedTurns++;
      }

      turnLogs.push({ turn: i + 1, q: turn.q, latencyMs, errors });
      state = res.state || state;
      prevRes = res;
    }

    results.push({
      id: p.id,
      platform: p.platform,
      category: p.category,
      name: p.name,
      uiAction: p.uiAction,
      passed: personaPassed,
      turns: turnLogs,
    });
  }

  latencies.sort((a, b) => a - b);
  const p50 = latencies[Math.floor(latencies.length * 0.5)] || 0;
  const p95 = latencies[Math.floor(latencies.length * 0.95)] || 0;
  const max = latencies[latencies.length - 1] || 0;

  return {
    generatedAt: new Date().toISOString(),
    totalPersonas: HUMAN_PERSONAS_60.length,
    desktopCount: HUMAN_PERSONAS_60.filter((p) => p.platform === 'desktop').length,
    mobileCount: HUMAN_PERSONAS_60.filter((p) => p.platform === 'mobile').length,
    passedPersonas: results.filter((r) => r.passed).length,
    totalTurns,
    passedTurns,
    latencyMs: { p50, p95, max },
    failures: allFailures,
    results,
  };
}

function writeReport(summary) {
  if (!fs.existsSync(LOGS_DIR)) fs.mkdirSync(LOGS_DIR, { recursive: true });
  fs.writeFileSync(REPORT_JSON, JSON.stringify(summary, null, 2), 'utf8');

  const lines = [
    '<div dir="rtl">',
    '',
    '# דוח 60 בודקים המחקים התנהגות אנושית — Web + Mobile (Human 60)',
    '',
    `- **תאריך ריצה:** \`${summary.generatedAt}\``,
    `- **פילוח פלטפורמות:** **${summary.desktopCount} Desktop Web** + **${summary.mobileCount} Mobile (390×844)**`,
    `- **ציון כולל:** **${summary.passedPersonas}/${summary.totalPersonas} פרסונות** · **${summary.passedTurns}/${summary.totalTurns} תורות**`,
    `- **זמני תגובה (Engine):** P50=\`${summary.latencyMs.p50}ms\` · P95=\`${summary.latencyMs.p95}ms\` · Max=\`${summary.latencyMs.max}ms\``,
    `- **כשלים שנמצאו:** **${summary.failures.length}**`,
    '',
    '| מזהה | פלטפורמה | קטגוריה | תרחיש אנושי | תורות | סטטוס |',
    '| :--- | :--- | :--- | :--- | :--- | :--- |',
    ...summary.results.map(
      (r) => `| **${r.id}** | ${r.platform === 'desktop' ? '🖥️ Web' : '📱 Mobile'} | ${r.category} | ${r.name} | ${r.turns.length} | ${r.passed ? '✅ עבר' : '❌ נכשל'} |`
    ),
    '',
  ];

  if (summary.failures.length > 0) {
    lines.push('## כשלים שנחשפו', '');
    for (const f of summary.failures) {
      lines.push(
        `### ❌ ${f.id} (${f.platform}) — ${f.name} (תור ${f.turn})`,
        `- **קלט:** \`${f.q}\``,
        `- **שגיאות:** ${f.errors.map((e) => `\`${e}\``).join(' · ')}`,
        `- **מצב NLU:** \`${JSON.stringify(f.state)}\``,
        `- **הצעות:** ${f.proposals?.length ? f.proposals.join(' | ') : '(ללא)'}`,
        `- **תשובה:** \`${f.replyPreview}\``,
        ''
      );
    }
  } else {
    lines.push('> ✅ **60/60 פרסונות אנושיות עברו 100% — אפס לופים, אפס אובדן קונטקסט, אפס אתרים שגויים!**', '');
  }

  lines.push('</div>');
  fs.writeFileSync(REPORT_MD, lines.join('\n'), 'utf8');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runHuman60()
    .then((summary) => {
      writeReport(summary);
      console.log('\n==============================================================');
      console.log(`🧑 HUMAN 60 SUITE — ${summary.passedPersonas}/${summary.totalPersonas} personas (${summary.passedTurns}/${summary.totalTurns} turns)`);
      console.log(`⚡ Latency: P50=${summary.latencyMs.p50}ms | P95=${summary.latencyMs.p95}ms | Max=${summary.latencyMs.max}ms`);
      console.log('==============================================================');
      if (summary.failures.length > 0) {
        for (const f of summary.failures) {
          console.log(`❌ [${f.id} T${f.turn} ${f.platform}] "${f.q}" -> ${f.errors.join(' ; ')}`);
        }
      } else {
        console.log('✅ ALL 60 PERSONAS PASSED (30 Desktop Web + 30 Mobile)');
      }
      console.log('📄 Report: logs/HUMAN_60_REPORT.md');
      if (!NO_FAIL && summary.failures.length > 0) {
        process.exit(1);
      }
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
