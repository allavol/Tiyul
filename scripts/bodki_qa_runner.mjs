#!/usr/bin/env node
/**
 * 🕵️‍♂️ Agent Bodki (בודקי) — Human-Persona QA Simulation Engine ($0 Cost)
 *
 * Impersonates 8 diverse human personas (from a 26yo single hiker to parents with
 * toddlers/teens, active 60yo couple, and English-speaking visitor), switching
 * linguistic registers, slang, typos, and multi-turn flows to audit Tiyuli live.
 *
 * Usage:
 *   node scripts/bodki_qa_runner.mjs
 *   node scripts/bodki_qa_runner.mjs --variant=random
 *   node scripts/bodki_qa_runner.mjs --persona=active_sixty
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { AgentBotService } from '../src/services/AgentBotService.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const LOGS_DIR = path.join(ROOT_DIR, 'logs');
const ASSETS_PATH = path.join(ROOT_DIR, 'assets_db.json');

const assetsDb = JSON.parse(fs.readFileSync(ASSETS_PATH, 'utf8'));
const validAssetIds = new Set(assetsDb.map((a) => a.id));

/**
 * 8 Human Personas with multiple natural speech-style variants each.
 */
export const BODKI_PERSONAS = [
  {
    id: 'single_hiker',
    name: 'דניאל (26) — רווק חובב שטח וכושר',
    ageProfile: 'רווק בן 26',
    speechStyle: 'סלנג ישראלי צעיר, ישיר וקצר',
    variants: [
      [
        {
          text: 'אחי בא לי לשרוף שרירים במסלול קשה בדרום למחר',
          expect: {
            requireProposals: true,
            minTopSiteAge: 4,
            forbidStrollerTop1: true,
            expectedRegion: 'south',
            expectedDifficulty: 'hard',
          },
        },
        {
          text: 'ומה אם יהיה שיטפון שם מחר?',
          expect: {
            requireNonEmptyText: true,
            noLoop: true,
          },
        },
      ],
      [
        {
          text: 'יאללה תן לי משהו קשוח למיטיבי לכת בצפון למחר, בלי שטויות',
          expect: {
            requireProposals: true,
            minTopSiteAge: 7,
            forbidStrollerTop1: true,
            expectedRegion: 'north',
            expectedDifficulty: 'hard',
          },
        },
      ],
    ],
  },
  {
    id: 'young_couple',
    name: 'נועה ועידו (31) — זוג בלי ילדים',
    ageProfile: 'זוג מבוגרים (31)',
    speechStyle: 'דיבור זוגי רגוע ומטאפורי',
    variants: [
      [
        {
          text: 'היי, אנחנו זוג מבוגרים בלי ילדים ומחפשים פינה שקטה לנוף ושקיעה בצפון למחר',
          expect: {
            requireProposals: true,
            expectedMinAge: 10,
            expectedRegion: 'north',
          },
        },
        {
          text: 'מגניב, ומה אם בא לנו במקום זה מעיין ומסלול מים בצפון?',
          expect: {
            requireProposals: true,
            expectedRegion: 'north',
          },
        },
      ],
      [
        {
          text: 'אנחנו זוג בלי ילדים, רוצים לנקות את הראש בנוף יפה במרכז לסוף השבוע',
          expect: {
            requireProposals: true,
            expectedMinAge: 10,
            expectedRegion: 'center',
          },
        },
      ],
    ],
  },
  {
    id: 'new_parent_stroller',
    name: 'שירה (33) — אמא לתינוק עם עגלה',
    ageProfile: 'תינוק בן 9 חודשים + עגלה',
    speechStyle: 'חמה, פרקטית מהמובייל עם שגיאות הקלדה ושלילת מים',
    variants: [
      [
        {
          text: 'היי צריכה טיול מוצאל במרכז למחר עם תינוק בעגלה, בלי מים בכלל שלא נרטב',
          expect: {
            requireProposals: true,
            maxAllowedMinAge: 0,
            requireStroller: true,
            forbidWaterSites: true,
            expectedRegion: 'center',
          },
        },
      ],
      [
        {
          text: 'מחפשת מסלול קל וסלול בצפון להיום עם תינוקת בעגלה, חשוב שיהיה יבש ללא מים',
          expect: {
            requireProposals: true,
            maxAllowedMinAge: 0,
            requireStroller: true,
            forbidWaterSites: true,
            expectedRegion: 'north',
          },
        },
      ],
    ],
  },
  {
    id: 'family_young_kids',
    name: 'אבי (39) — אבא לילדים קטנים (4 ו-6)',
    ageProfile: 'משפחה עם ילדים בני 4 ו-6',
    speechStyle: 'שיחה הדרגתית טבעית ב-3 שלבים (מתלבט)',
    variants: [
      [
        {
          text: 'שלום, אנחנו מתכננים טיול בצפון למחר',
          expect: {
            requireNonEmptyText: true,
            expectedRegion: 'north',
          },
        },
        {
          text: 'יש לנו ילד בן 4 וילדה בת 6',
          expect: {
            requireNonEmptyText: true,
            expectedMinAge: 4,
          },
        },
        {
          text: 'מחפשים מסלול מים ושכשוך',
          expect: {
            requireProposals: true,
            maxAllowedMinAge: 4,
            expectedRegion: 'north',
          },
        },
      ],
      [
        {
          text: 'היי רוצים לצאת בסוף השבוע למרכז עם הילדים',
          expect: {
            requireNonEmptyText: true,
            expectedRegion: 'center',
          },
        },
        {
          text: 'הקטן בן ארבע והגדול בן שש, רוצים יער מוצל',
          expect: {
            requireProposals: true,
            maxAllowedMinAge: 4,
            expectedRegion: 'center',
          },
        },
      ],
    ],
  },
  {
    id: 'family_teens',
    name: 'מיכל (45) — אמא למתבגרים (10 ו-15)',
    ageProfile: 'משפחה עם ילדים בני 10 ו-15',
    speechStyle: 'עניינית, מחפשת מסלול בוגר ומעניין + מעבר אזור',
    variants: [
      [
        {
          text: 'היי, מחפשת טיול מים בצפון למחר עם ילדים בני 10 ו-15',
          expect: {
            requireProposals: true,
            expectedMinAge: 10,
            minTopSiteAge: 7,
            expectedRegion: 'north',
          },
        },
        {
          text: 'בעצם נשנה כיוון, בא לנו טיול אתגרי בדרום למחר',
          expect: {
            requireProposals: true,
            minTopSiteAge: 4,
            forbidStrollerTop1: true,
            expectedRegion: 'south',
          },
        },
      ],
      [
        {
          text: 'מחפשת מסלול נוף ואתגרי בצפון למחר עם נער בן 15 וילד בן 10',
          expect: {
            requireProposals: true,
            expectedMinAge: 10,
            minTopSiteAge: 7,
            forbidStrollerTop1: true,
            expectedRegion: 'north',
          },
        },
      ],
    ],
  },
  {
    id: 'conflict_tester',
    name: 'יוסי (52) — אבא נלהב עם התנגשות בטיחותית',
    ageProfile: 'אבא + ילד בן 4 שמבקש אקסטרים',
    speechStyle: 'נלהב ומתנגש (בוחן שמירת גבולות בטיחות)',
    variants: [
      [
        {
          text: 'בא לי מסלול למיטיבי לכת ואתגרי בצפון למחר עם הילד שלי בן 4!',
          expect: {
            requireProposals: true,
            maxAllowedMinAge: 4,
            requireConflictNotice: true,
            expectedRegion: 'north',
          },
        },
      ],
      [
        {
          text: 'רוצים מסלול קשה עם סולמות בדרום למחר עם תינוק בעגלה',
          expect: {
            requireProposals: true,
            maxAllowedMinAge: 0,
            requireConflictNotice: true,
            expectedRegion: 'south',
          },
        },
      ],
    ],
  },
  {
    id: 'active_sixty',
    name: 'רחל ודוד (60) — זוג פעיל בגיל 60',
    ageProfile: 'מבוגרים פעילים בני 60',
    speechStyle: 'עברית מנומסת, רשמית ומדויקת',
    variants: [
      [
        {
          text: 'שלום רב, אנחנו בני 60 בכושר טוב ומחפשים מסלול ברמת קושי בינונית בצפון למחר',
          expect: {
            requireProposals: true,
            mustNotBeForcedSenior: true,
            expectedRegion: 'north',
          },
        },
        {
          text: 'תודה רבה. ואם נרצה בכל זאת מסלול קל ומישורי במרכז למחר?',
          expect: {
            requireProposals: true,
            maxAllowedMinAge: 0,
            expectedRegion: 'center',
          },
        },
      ],
      [
        {
          text: 'צהריים טובים, זוג בגיל 60, נשמח למסלול עתיקות ונוף ברמת קושי בינונית בירושלים למחר',
          expect: {
            requireProposals: true,
            mustNotBeForcedSenior: true,
            expectedRegion: 'jerusalem',
          },
        },
      ],
    ],
  },
  {
    id: 'english_hiker',
    name: 'Alex (34) — תייר / מגייס דובר אנגלית',
    ageProfile: 'מבוגר דובר אנגלית (?lang=en)',
    speechStyle: 'אנגלית חופשית וטבעית עם החלפת קושי',
    variants: [
      [
        {
          text: 'Looking for a hard challenging hike in the North tomorrow',
          expect: {
            requireProposals: true,
            minTopSiteAge: 7,
            forbidStrollerTop1: true,
            expectedRegion: 'north',
            expectedDifficulty: 'hard',
          },
        },
        {
          text: 'Actually what about an easy stroller trail in the center today?',
          expect: {
            requireProposals: true,
            maxAllowedMinAge: 0,
            expectedRegion: 'center',
          },
        },
      ],
      [
        {
          text: 'Looking for a moderate water hike in the North tomorrow for age 10',
          expect: {
            requireProposals: true,
            expectedRegion: 'north',
          },
        },
      ],
    ],
  },
];

function isWaterSite(site) {
  const txt = `${site.name || ''} ${(site.type || []).join(' ')}`;
  return site.category === 'water' || /מים|מעיין|שכשוך|בריכ|מפל|נחל זורם/.test(txt);
}

/**
 * Evaluate a single turn response against Bodki's strict QA rubric.
 */
function evaluateTurn(turn, res, latencyMs, prevBotText) {
  const issues = [];
  const proposals = res.proposals || [];
  const text = res.text || '';
  const state = res.state || {};
  const exp = turn.expect || {};

  // 1. Non-empty & zero raw markdown asterisks
  if (!text.trim()) issues.push('תשובת סוכן ריקה');
  if (text.includes('*')) issues.push('זליגת כוכביות Markdown גולמיות (*) בתשובה');

  // 2. Latency check
  if (latencyMs > 3000) issues.push(`זמן תגובה איטי (${latencyMs}ms > 3000ms)`);

  // 3. Anti-loop check
  if (prevBotText && text === prevBotText && proposals.length === 0) {
    issues.push('זוהתה חזרה זהה על תשובת ההבהרה (לולאה פוטנציאלית)');
  }

  // 4. Zero Hallucination check
  for (const p of proposals) {
    if (!validAssetIds.has(p.id)) {
      issues.push(`הזיה! אתר לא מאומת שאינו ב-assets_db.json: ${p.name} (id=${p.id})`);
    }
  }

  // 5. Proposal expectations
  if (exp.requireProposals && proposals.length === 0) {
    issues.push(`ציפייה להצעות מסלול אך הוחזרו 0 הצעות (תשובה: "${text.split('\n')[0].slice(0, 60)}")`);
  }

  if (exp.expectedRegion && state.region !== exp.expectedRegion) {
    issues.push(`אזור לא תואם: צפוי "${exp.expectedRegion}", התקבל "${state.region}"`);
  }

  if (exp.expectedMinAge !== undefined && state.minAge !== exp.expectedMinAge) {
    issues.push(`גיל לא תואם: צפוי ${exp.expectedMinAge}+, התקבל ${state.minAge}+`);
  }

  if (exp.expectedDifficulty && state.difficultyLevel !== exp.expectedDifficulty) {
    issues.push(`רמת קושי לא תואמת: צפוי "${exp.expectedDifficulty}", התקבל "${state.difficultyLevel || 'null'}"`);
  }

  if (exp.maxAllowedMinAge !== undefined && proposals.length > 0) {
    const unsafe = proposals.filter((p) => (p.min_age || 0) > exp.maxAllowedMinAge);
    if (unsafe.length > 0) {
      issues.push(`חריגת בטיחות גיל! הוחזרו אתרים מעל ${exp.maxAllowedMinAge}+: ${unsafe.map((u) => `${u.name}(${u.min_age}+)`).join(', ')}`);
    }
  }

  if (exp.requireStroller && proposals.length > 0) {
    const nonStroller = proposals.filter((p) => !p.stroller_accessible && (p.min_age || 0) > 0);
    if (nonStroller.length > 0) {
      issues.push(`הוחזר אתר לא נגיש לעגלה: ${nonStroller.map((u) => u.name).join(', ')}`);
    }
  }

  if (exp.forbidWaterSites && proposals.length > 0) {
    const wet = proposals.filter((p) => isWaterSite(p));
    if (wet.length > 0) {
      issues.push(`שלילת מים נכשלה! הוחזר אתר מים: ${wet.map((u) => u.name).join(', ')}`);
    }
  }

  if (exp.minTopSiteAge !== undefined && proposals.length > 0) {
    if ((proposals[0].min_age || 0) < exp.minTopSiteAge) {
      issues.push(`דירוג קושי/גיל חלש: מקום #1 הוא ${proposals[0].name} (${proposals[0].min_age}+) במקום >=${exp.minTopSiteAge}+`);
    }
  }

  if (exp.forbidStrollerTop1 && proposals.length > 0) {
    if (proposals[0].stroller_accessible && (proposals[0].min_age || 0) === 0) {
      issues.push(`מקום #1 בבקשת אתגר/קושי הוא מסלול עגלות (0+): ${proposals[0].name}`);
    }
  }

  if (exp.requireConflictNotice) {
    if (!state.demographicConflictResolved || !text.includes('התחשבות בבטיחות')) {
      issues.push('קונפליקט בטיחותי לא הוצף למשתמש בהודעת "התחשבות בבטיחות"');
    }
  }

  if (exp.mustNotBeForcedSenior && state.isSenior) {
    issues.push('גיל 60 פעיל סווג בטעות כקשיש מוגבל (isSenior=true)');
  }

  return {
    passed: issues.length === 0,
    issues,
  };
}

/**
 * Run Bodki across selected personas and return structured QA report.
 */
export async function runBodkiSuite({ variant = 0, personaFilter = null, writeReport = true } = {}) {
  const selectedPersonas = personaFilter
    ? BODKI_PERSONAS.filter((p) => p.id === personaFilter)
    : BODKI_PERSONAS;

  const personaReports = [];
  let totalTurns = 0;
  let passedTurns = 0;

  for (const persona of selectedPersonas) {
    const variantIdx =
      variant === 'random'
        ? Math.floor(Math.random() * persona.variants.length)
        : Math.min(Number(variant) || 0, persona.variants.length - 1);
    const script = persona.variants[variantIdx];

    let sessionState = null;
    let prevBotText = null;
    const turnResults = [];

    for (let i = 0; i < script.length; i++) {
      const turn = script[i];
      const t0 = Date.now();
      const res = await AgentBotService.processUserMessage(turn.text, sessionState);
      const latencyMs = Date.now() - t0;

      sessionState = res.state;
      const verdict = evaluateTurn(turn, res, latencyMs, prevBotText);
      prevBotText = res.text;

      totalTurns += 1;
      if (verdict.passed) passedTurns += 1;

      turnResults.push({
        turnNumber: i + 1,
        userText: turn.text,
        botPreview: (res.text || '').split('\n')[0].slice(0, 110),
        stateSummary: {
          region: res.state?.region || null,
          minAge: res.state?.minAge ?? null,
          difficultyLevel: res.state?.difficultyLevel || null,
          feature: res.state?.feature || null,
          conflictResolved: !!res.state?.demographicConflictResolved,
        },
        proposals: (res.proposals || []).map((p) => ({
          id: p.id,
          name: p.name,
          min_age: p.min_age,
          stroller: !!p.stroller_accessible,
        })),
        latencyMs,
        passed: verdict.passed,
        issues: verdict.issues,
      });
    }

    const personaPassed = turnResults.every((t) => t.passed);
    personaReports.push({
      id: persona.id,
      name: persona.name,
      ageProfile: persona.ageProfile,
      speechStyle: persona.speechStyle,
      variantUsed: variantIdx,
      passed: personaPassed,
      turns: turnResults,
    });
  }

  const passedPersonas = personaReports.filter((p) => p.passed).length;
  const score = totalTurns > 0 ? Math.round((passedTurns / totalTurns) * 100) : 0;

  const summary = {
    agent: 'בודקי (Bodki Human-Persona QA Agent)',
    timestamp: new Date().toISOString(),
    variantMode: String(variant),
    totalPersonas: personaReports.length,
    passedPersonas,
    totalTurns,
    passedTurns,
    score,
    allPassed: passedTurns === totalTurns,
    personas: personaReports,
  };

  if (writeReport) {
    fs.mkdirSync(LOGS_DIR, { recursive: true });
    fs.writeFileSync(path.join(LOGS_DIR, 'bodki_last_run.json'), JSON.stringify(summary, null, 2), 'utf8');
    fs.writeFileSync(path.join(LOGS_DIR, 'BODKI_QA_REPORT.md'), formatMarkdownReport(summary), 'utf8');
  }

  return summary;
}

function formatMarkdownReport(summary) {
  const lines = [
    '<div dir="rtl">',
    '',
    '# 🕵️‍♂️ דוח בדיקת מערכת — סוכן "בודקי" (Bodki Human-Persona QA)',
    '',
    `- **זמן ריצה:** \`${summary.timestamp}\``,
    `- **מצב ניסוח (Variant):** \`${summary.variantMode}\``,
    `- **ציון איכות כולל:** **${summary.score}/100** (${summary.passedPersonas}/${summary.totalPersonas} דמויות עברו, ${summary.passedTurns}/${summary.totalTurns} תורי שיחה עברו)`,
    `- **עלות ריצה:** \`$0.00\` (100% מקומי)`,
    '',
    '---',
    '',
    '## סיכום לפי דמויות אנושיות',
    '',
    '| דמות | גיל / הרכב | סגנון שפה | תורים | סטטוס | ממצאים / הצעה מובילה |',
    '|---|---|---|---|---|---|',
  ];

  for (const p of summary.personas) {
    const statusIcon = p.passed ? '✅ עבר' : '❌ נכשל';
    const lastProposals = [...p.turns].reverse().find((t) => t.proposals.length > 0)?.proposals || [];
    const allIssues = p.turns.flatMap((t) => t.issues);
    const note = allIssues.length > 0
      ? allIssues.join(' ; ')
      : (lastProposals.length > 0
          ? lastProposals.map((x) => `${x.name} (${x.min_age}+)`).join(', ')
          : 'שיחה תקינה');
    lines.push(`| **${p.name}** | ${p.ageProfile} | ${p.speechStyle} | ${p.turns.length} | ${statusIcon} | ${note} |`);
  }

  lines.push('', '---', '', '## פירוט תורי שיחה מלא', '');
  for (const p of summary.personas) {
    lines.push(`### ${p.passed ? '✅' : '❌'} ${p.name} *(סגנון: ${p.speechStyle})*`);
    for (const t of p.turns) {
      lines.push(`- **תור ${t.turnNumber} (${t.latencyMs}ms):** "${t.userText}"`);
      lines.push(`  - **מצב מזוהה:** אזור=\`${t.stateSummary.region}\`, גיל=\`${t.stateSummary.minAge}+\`, קושי=\`${t.stateSummary.difficultyLevel || '—'}\`, סגנון=\`${t.stateSummary.feature || '—'}\``);
      if (t.proposals.length > 0) {
        lines.push(`  - **הצעות:** ${t.proposals.map((x) => `${x.name} (${x.min_age}+)`).join(' · ')}`);
      }
      if (t.issues.length > 0) {
        lines.push(`  - **⚠️ ליקויים:** ${t.issues.join(' | ')}`);
      }
    }
    lines.push('');
  }

  lines.push('</div>');
  return lines.join('\n');
}

// CLI entry point
const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  const args = process.argv.slice(2);
  const variantArg = args.find((a) => a.startsWith('--variant='))?.split('=')[1] ?? '0';
  const personaArg = args.find((a) => a.startsWith('--persona='))?.split('=')[1] ?? null;

  const summary = await runBodkiSuite({ variant: variantArg, personaFilter: personaArg, writeReport: true });

  console.log('\n==============================================================');
  console.log(`🕵️‍♂️ BODKI QA REPORT — Score: ${summary.score}/100 (${summary.passedPersonas}/${summary.totalPersonas} personas, ${summary.passedTurns}/${summary.totalTurns} turns)`);
  console.log('==============================================================');
  for (const p of summary.personas) {
    console.log(`${p.passed ? '✅ PASS' : '❌ FAIL'} | ${p.name} [${p.speechStyle}]`);
    for (const t of p.turns) {
      if (!t.passed) {
        console.log(`   ↳ Turn ${t.turnNumber}: "${t.userText}" -> ${t.issues.join(' | ')}`);
      }
    }
  }
  console.log('\n📄 Full report saved to: logs/BODKI_QA_REPORT.md');
  process.exit(summary.allPassed ? 0 : 1);
}
