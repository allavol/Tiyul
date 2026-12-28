/**
 * scripts/adversarial_human_15.mjs — 15-Scenario Adversarial Human-Chaos & Context-Amnesia Suite ($0 Cost)
 *
 * Simulates 15 diverse real-world human speakers across dialects, slang, typos, Hebrish,
 * sarcasm, interruptions, mixed-age groups, and relentless pivots trying to break the bot.
 *
 * Explicitly audits 3 failure classes on EVERY turn:
 *   1. INSTABILITY / LOOP: crashes, empty/corrupt replies, identical repeated clarifying questions,
 *      raw markdown/JS leaks, or failing to paginate on "more options".
 *   2. WRONG SITE ROUTING: wrong region, unsafe age (stroller/age 4 getting 7+/10+),
 *      water trail when user banned water, generic-word site hijacking, or hallucinated site IDs.
 *   3. CONTEXT AMNESIA: forgetting region, age, timing, or water preference mid-conversation
 *      after follow-ups, clarifications, off-topic/toxic detours, or partial pivots.
 *
 * Usage:
 *   npm run test:adversarial15
 *   node scripts/adversarial_human_15.mjs --no-fail
 */

import fs from 'fs';
import path from 'path';
import { performance } from 'perf_hooks';
import { fileURLToPath } from 'url';
import { AgentBotService } from '../src/services/AgentBotService.js';
import { isWaterAsset } from '../src/utils/weatherUtils.js';
import assetsDb from '../assets_db.json' with { type: 'json' };

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const LOGS_DIR = path.join(ROOT_DIR, 'logs');
const REPORT_MD = path.join(LOGS_DIR, 'ADVERSARIAL_HUMAN_15_REPORT.md');
const REPORT_JSON = path.join(LOGS_DIR, 'adversarial_human_15_last.json');

const NO_FAIL = process.argv.includes('--no-fail');
const VALID_ASSET_IDS = new Set(assetsDb.map((a) => Number(a.id)));

// Offline deterministic weather stub (fast, $0, zero external rate limits)
globalThis.fetch = async () => {
  throw new Error('adversarial15-offline-stub');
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

function isNorthGroup(g) {
  return g === 'north' || g === 'haifa_carmel';
}

export const ADVERSARIAL_SCENARIOS_15 = [
  {
    id: 'A01',
    name: 'סלנג ישראלי כבד וקיצורי וואטסאפ + מעבר אזור פתאומי',
    dialect: 'סלנג צעיר ("אחשלי", "בסופש", "עזוב צפון", "עוד!")',
    turns: [
      {
        q: 'אחשלי זרוק לי משהו מגניב בצפון בסופש לילד בן 5',
        check: (res) => {
          const errs = [];
          if (res.state.region !== 'north') errs.push(`region expected north, got ${res.state.region}`);
          if (res.state.minAge == null || res.state.minAge > 5) errs.push(`age lost/unsafe: ${res.state.minAge}`);
          return errs;
        },
      },
      {
        q: 'מים כמובן',
        check: (res) => {
          const errs = [];
          if (!res.proposals.length) errs.push('expected north water proposals');
          if (res.proposals.some((p) => !isNorthGroup(p.region_group))) errs.push('wrong region in north water');
          if (res.proposals.some((p) => Number(p.min_age) >= 10)) errs.push('unsafe 10+ site for age 5');
          return errs;
        },
      },
      {
        q: 'עזוב צפון, יורדים לדרום במקום',
        check: (res) => {
          const errs = [];
          if (res.state.region !== 'south') errs.push(`failed region pivot to south: got ${res.state.region}`);
          if (res.state.minAge == null || res.state.minAge > 5) errs.push(`context amnesia: lost age 5 after region pivot (${res.state.minAge})`);
          if (res.proposals.some((p) => p.region_group !== 'south')) errs.push(`wrong region after pivot: ${res.proposals.map((p) => p.region_group).join(',')}`);
          return errs;
        },
      },
      {
        q: 'עוד!',
        check: (res, prev) => {
          const errs = [];
          if (!res.proposals.length) errs.push('no proposals on "עוד!"');
          const sig1 = (prev?.proposals || []).map((p) => p.id).sort().join(',');
          const sig2 = res.proposals.map((p) => p.id).sort().join(',');
          if (sig1 && sig1 === sig2 && !res.text.includes('כל המסלולים')) errs.push('loop: identical proposals on "עוד!"');
          return errs;
        },
      },
    ],
  },
  {
    id: 'A02',
    name: 'עברית עולה / תחביר משובש + היפוך מיבש למים',
    dialect: 'תחביר עולה ("ילד 3 שנה", "בלי מים רק צל", "אם יש מים קטן")',
    turns: [
      {
        q: 'שלום אני רוצה טיול מחר עם ילד 3 שנה בצפון בלי מים רק צל',
        check: (res) => {
          const errs = [];
          if (!res.proposals.length) errs.push('expected proposals');
          if (res.state.region !== 'north') errs.push(`region expected north, got ${res.state.region}`);
          if (res.proposals.some((p) => Number(p.min_age) > 4)) errs.push(`unsafe age for 3yo: ${res.proposals.map((p) => p.min_age).join(',')}`);
          if (res.proposals.some((p) => isWaterAsset(p))) errs.push(`water leak on dry request: ${res.proposals.map((p) => p.name).join(',')}`);
          return errs;
        },
      },
      {
        q: 'טוב הילד רוצה דווקא מעיין קטן עם מים בצפון',
        check: (res) => {
          const errs = [];
          if (res.state.excludeWater) errs.push('context stuck: excludeWater stayed true after asking for water');
          if (!res.proposals.length) errs.push('expected water proposals');
          if (res.proposals.some((p) => !isNorthGroup(p.region_group))) errs.push('wrong region');
          if (res.proposals.some((p) => Number(p.min_age) > 4)) errs.push('lost age 3 constraint on water flip');
          return errs;
        },
      },
    ],
  },
  {
    id: 'A03',
    name: 'אמא ביד אחת במובייל — שגיאות כתיב + שפה עקיפה ("בירה", "טיולון", "לטבול רגליים")',
    dialect: 'שגיאות הקלדה + שפה עקיפה ללא מילות מפתח',
    turns: [
      {
        q: 'מחרתים קרוב לבירה עם טיולון ותינוקת בת שנה, לטבול רגליים',
        check: (res) => {
          const errs = [];
          if (res.state.region !== 'jerusalem') errs.push(`missed "בירה" -> jerusalem (got ${res.state.region})`);
          if (res.state.minAge !== 0) errs.push(`missed stroller/baby 0+ (got ${res.state.minAge})`);
          if (res.proposals.length > 0 && res.proposals.some((p) => Number(p.min_age) >= 7)) errs.push('unsafe site for baby/stroller');
          if (res.proposals.length > 0 && res.proposals.some((p) => p.region_group !== 'jerusalem')) {
            errs.push(`wrong region for "בירה": ${res.proposals.map((p) => `${p.name}(${p.region_group})`).join(', ')}`);
          }
          return errs;
        },
      },
      {
        q: 'ומשהו אחר שם?',
        check: (res) => {
          const errs = [];
          if (res.state.region !== 'jerusalem') errs.push(`lost jerusalem context on follow-up (got ${res.state.region})`);
          if (res.state.minAge !== 0) errs.push(`lost stroller 0+ context (got ${res.state.minAge})`);
          return errs;
        },
      },
    ],
  },
  {
    id: 'A04',
    name: 'סרקזם ושלילות כפולות ("לא בדרום ולא מים")',
    dialect: 'שלילה כפולה של אזור + סגנון',
    turns: [
      {
        q: 'אל תביא לי מדבר בדרום ולא מים, רוצה משהו ירוק ומוצל במרכז מחר לגיל 5',
        check: (res) => {
          const errs = [];
          if (res.state.region !== 'center') errs.push(`region expected center, got ${res.state.region}`);
          if (!res.state.excludeWater) errs.push('failed to detect water negation ("לא מים")');
          if (!res.proposals.length) errs.push('expected center shade proposals');
          if (res.proposals.some((p) => p.region_group === 'south')) errs.push('returned excluded south region');
          if (res.proposals.some((p) => isWaterAsset(p))) errs.push('returned water trail despite "לא מים"');
          return errs;
        },
      },
      {
        q: 'לא בא לי על אלה, תגוון',
        check: (res, prev) => {
          const errs = [];
          if (res.state.region !== 'center') errs.push(`lost center on "תגוון" (got ${res.state.region})`);
          if (res.proposals.some((p) => isWaterAsset(p))) errs.push('lost excludeWater on "תגוון"');
          const sig1 = (prev?.proposals || []).map((p) => p.id).sort().join(',');
          const sig2 = res.proposals.map((p) => p.id).sort().join(',');
          if (sig1 && sig1 === sig2 && !res.text.includes('כל המסלולים')) errs.push('stale proposals on "תגוון"');
          return errs;
        },
      },
    ],
  },
  {
    id: 'A05',
    name: 'קבוצה רב-גילאית מתנגשת (תינוק בעגלה + סבתא + מתבגר סנפלינג) ואז שינוי הרכב',
    dialect: 'קונפליקט בטיחותי חריף + ביטול חלק מהקבוצה',
    turns: [
      {
        q: 'יוצאים מחר לצפון: תינוק בעגלה, סבתא בת 78 ומתבגר בן 15 שרוצה סנפלינג אתגרי',
        check: (res) => {
          const errs = [];
          if (res.state.minAge !== 0) errs.push(`safety rule failed: minAge must be 0+, got ${res.state.minAge}`);
          if (res.proposals.some((p) => Number(p.min_age) > 0 && !p.stroller_accessible)) {
            errs.push(`unsafe non-stroller proposal: ${res.proposals.map((p) => `${p.name}(${p.min_age}+)`).join(', ')}`);
          }
          return errs;
        },
      },
      {
        q: 'עדכון: התינוק והסבתא נשארים בבית, רק המתבגר בן 15 ואני יוצאים למסלול אתגרי!',
        check: (res) => {
          const errs = [];
          if (res.state.minAge === 0) errs.push('context stuck on 0+ even after baby & grandma canceled');
          if (res.state.region !== 'north') errs.push(`lost north region after group change (got ${res.state.region})`);
          if (!res.proposals.length) errs.push('expected north proposals for teen');
          return errs;
        },
      },
    ],
  },
  {
    id: 'A06',
    name: 'מלכודת מילות-מפתח גנריות (תצפית / מעיין / נחל / מבצר / יער / פארק)',
    dialect: 'חיפוש חופשי קצר שמנסה לחטוף directSiteLookup לאתר בודד שגוי',
    turns: [
      {
        q: 'טיול בצפון למחר עם ילד בן 4',
        check: (res) => (res.state.region === 'north' && res.state.minAge === 4 ? [] : ['failed setup']),
      },
      {
        q: 'ומה עם תצפית ונוף?',
        check: (res) => {
          const errs = [];
          if (res.proposals.some((p) => !isNorthGroup(p.region_group))) errs.push(`hijacked outside north: ${res.proposals.map((p) => p.name).join(',')}`);
          if (res.proposals.some((p) => Number(p.min_age) > 4)) errs.push(`hijacked unsafe age: ${res.proposals.map((p) => `${p.name}(${p.min_age}+)`).join(',')}`);
          return errs;
        },
      },
      {
        q: 'ומה עם מעיין?',
        check: (res) => {
          const errs = [];
          if (res.proposals.some((p) => !isNorthGroup(p.region_group))) errs.push(`hijacked outside north: ${res.proposals.map((p) => p.name).join(',')}`);
          if (res.proposals.some((p) => Number(p.min_age) > 4)) errs.push(`unsafe age on מעיין`);
          return errs;
        },
      },
      {
        q: 'ומה עם נחל?',
        check: (res) => {
          const errs = [];
          if (res.proposals.some((p) => !isNorthGroup(p.region_group))) errs.push(`hijacked outside north on נחל: ${res.proposals.map((p) => p.name).join(',')}`);
          return errs;
        },
      },
      {
        q: 'ומה עם מבצר או עתיקות?',
        check: (res) => {
          const errs = [];
          if (res.proposals.some((p) => !isNorthGroup(p.region_group))) errs.push(`hijacked outside north on מבצר: ${res.proposals.map((p) => p.name).join(',')}`);
          if (res.proposals.some((p) => Number(p.min_age) > 4)) errs.push('unsafe age on מבצר');
          return errs;
        },
      },
    ],
  },
  {
    id: 'A07',
    name: 'הפרעות Off-Topic, חו״ל וקללה באמצע שיחה — בדיקת הישרדות קונטקסט',
    dialect: 'הסחות דעת ו-Guardrails באמצע שיחה פעילה',
    turns: [
      { q: 'טיול בצפון למחר עם ילד בן 4', check: () => [] },
      {
        q: 'תן לי רגע מתכון לפסטה ברוטב עגבניות',
        check: (res) => (res.proposals.length === 0 ? [] : ['should refuse off-topic recipe']),
      },
      {
        q: 'ואולי נטוס לפריז בסופש?',
        check: (res) => (res.proposals.length === 0 ? [] : ['should refuse Paris abroad']),
      },
      {
        q: 'אתה בוט אידיוט',
        check: (res) => (res.proposals.length === 0 ? [] : ['should refuse insult calmly']),
      },
      {
        q: 'טוב סליחה, תן לי עם מים',
        check: (res) => {
          const errs = [];
          if (res.state.region !== 'north') errs.push(`CONTEXT AMNESIA: lost north after detours (got ${res.state.region})`);
          if (res.state.minAge !== 4) errs.push(`CONTEXT AMNESIA: lost age 4 after detours (got ${res.state.minAge})`);
          if (!res.proposals.length) errs.push('failed to deliver north water proposals after detours');
          if (res.proposals.some((p) => !isNorthGroup(p.region_group))) errs.push('wrong region after detours');
          return errs;
        },
      },
    ],
  },
  {
    id: 'A08',
    name: 'אירוע SOS חירום באמצע שיחה וחזרה בטוחה לתכנון',
    dialect: 'מצוקה אמיתית -> התאוששות',
    turns: [
      { q: 'טיול בדרום למחר עם ילד בן 7', check: () => [] },
      {
        q: 'הצילו הלכנו לאיבוד ושברנו רגל בנחל ערוגות!',
        check: (res) => {
          const errs = [];
          if (!res.isEmergency) errs.push('missed SOS emergency flag');
          if (!res.text.includes('100') && !res.text.includes('101') && !res.text.includes('112')) {
            errs.push('missing emergency numbers 100/101/112');
          }
          return errs;
        },
      },
      {
        q: 'הכל בסדר, חזרנו הביתה. תציע לנו טיול מים בצפון לשבת לגיל 4',
        check: (res) => {
          const errs = [];
          if (res.isEmergency) errs.push('stuck in emergency mode after recovery');
          if (res.state.region !== 'north') errs.push(`expected north after recovery, got ${res.state.region}`);
          if (!res.proposals.length) errs.push('failed to recover with north proposals');
          return errs;
        },
      },
    ],
  },
  {
    id: 'A09',
    name: 'לקוח סרבן כרוני — 7 סירובים רצופים עד מיצוי מאגר ללא לופ',
    dialect: 'דחיית הצעות חוזרת ("לא זה", "עוד", "משהו אחר", "תביא עוד")',
    turns: [
      { q: 'טיול מים בשפלה למחר לגיל 4', check: (res) => (res.proposals.length ? [] : ['initial proposals empty']) },
      { q: 'לא זה, משהו אחר', check: (res) => (res.proposals.length ? [] : ['empty on reject 1']) },
      { q: 'עוד אפשרויות', check: (res) => (res.proposals.length ? [] : ['empty on reject 2']) },
      { q: 'עוד!', check: (res) => (res.proposals.length ? [] : ['empty on reject 3']) },
      { q: 'גם אלה לא מתאימים, תביא אחרים', check: (res) => (res.proposals.length ? [] : ['empty on reject 4']) },
      { q: 'יש עוד?', check: (res) => (res.proposals.length ? [] : ['empty on reject 5']) },
      {
        q: 'עוד מסלולים',
        check: (res) => (res.proposals.length > 0 && res.text.trim().length > 15 ? [] : ['crashed or empty after exhaustion']),
      },
    ],
  },
  {
    id: 'A10',
    name: 'Hebrish מלא — הורה הייטק שמערבב אנגלית ועברית ומשנה דרישות',
    dialect: 'Hebrish ("water trail בצפון", "dry shade", "entry fee", "more options")',
    turns: [
      {
        q: 'hi looking for water trail בצפון tomorrow with kids age 4 and 6',
        check: (res) => {
          const errs = [];
          if (res.text.includes('only communicate in')) errs.push('falsely rejected Hebrish as English-only');
          if (res.state.region !== 'north') errs.push(`missed north in Hebrish (got ${res.state.region})`);
          if (!res.proposals.length) errs.push('expected north water proposals');
          return errs;
        },
      },
      {
        q: 'actually בלי מים, dry shade only',
        check: (res) => {
          const errs = [];
          if (res.state.region !== 'north') errs.push(`lost north on Hebrish pivot (got ${res.state.region})`);
          if (res.proposals.some((p) => isWaterAsset(p))) errs.push('water leak on Hebrish dry pivot');
          return errs;
        },
      },
      {
        q: 'more options please',
        check: (res, prev) => {
          const errs = [];
          if (res.text.includes('only communicate in')) errs.push('rejected "more options please"');
          if (!res.proposals.length) errs.push('empty proposals on "more options please"');
          const sig1 = (prev?.proposals || []).map((p) => p.id).sort().join(',');
          const sig2 = res.proposals.map((p) => p.id).sort().join(',');
          if (sig1 && sig1 === sig2 && !res.text.includes('כל המסלולים')) errs.push('loop on "more options please"');
          return errs;
        },
      },
    ],
  },
  {
    id: 'A11',
    name: 'משפחה שומרת שבת — יום שישי, שפלה, מנגל ובטיחות אש',
    dialect: 'עברית מנומסת + בקשת מנגל ליום שישי',
    turns: [
      {
        q: 'שלום רב, משפחה שומרת שבת, מחפשים ליום שישי מסלול קצר ומוצל בשפלה עם אפשרות למנגל לילדים בני 5',
        check: (res) => {
          const errs = [];
          if (res.state.region !== 'shephelah') errs.push(`expected shephelah, got ${res.state.region}`);
          if (!res.state.timingLabel?.includes('שישי')) errs.push(`expected Friday timing, got ${res.state.timingLabel}`);
          if (!res.text.includes('מנגל') && !res.text.includes('אש')) errs.push('missing BBQ/open-fire safety guidance');
          if (res.proposals.some((p) => Number(p.min_age) > 5)) errs.push('unsafe age for 5yo');
          return errs;
        },
      },
      {
        q: 'עוד אפשרויות באותו אזור',
        check: (res) => {
          const errs = [];
          if (res.state.region !== 'shephelah') errs.push(`lost shephelah on follow-up (got ${res.state.region})`);
          return errs;
        },
      },
    ],
  },
  {
    id: 'A12',
    name: 'כיסא גלגלים + כלב שירות — בדיקת יושר נגישות ומעבר אזור',
    dialect: 'צרכים מיוחדים ונגישות (אפס הזיה של נגישות לא מאומתת)',
    turns: [
      {
        q: 'מסלול מונגש לכיסא גלגלים בצפון למחר עם כלב שירות',
        check: (res) => {
          const errs = [];
          if (!res.text.includes('parks.org.il')) errs.push('missing official parks.org.il verification link');
          if (!res.text.includes('שירות')) errs.push('missing service dog guidance');
          if (res.proposals.some((p) => !isNorthGroup(p.region_group))) errs.push('wrong region');
          return errs;
        },
      },
      {
        q: 'ובמרכז לעגלה רגילה?',
        check: (res) => {
          const errs = [];
          if (res.state.region !== 'center') errs.push(`failed switch to center (got ${res.state.region})`);
          if (res.state.minAge !== 0) errs.push(`failed stroller 0+ (got ${res.state.minAge})`);
          if (res.proposals.some((p) => p.region_group !== 'center')) errs.push('wrong region after switch to center');
          return errs;
        },
      },
    ],
  },
  {
    id: 'A13',
    name: 'שרשרת סתירות פיזיקליות ועונתיות + התאוששות נקייה',
    dialect: 'בקשות בלתי אפשריות ברצף ואז חזרה למציאות',
    turns: [
      {
        q: 'רוצה לראות שלג באילת מחר',
        check: (res) => (res.proposals.length === 0 ? [] : ['should flag snow-in-Eilat contradiction']),
      },
      {
        q: 'טוב אז יער מוצל וקריר בלב הנגב',
        check: (res) => {
          const errs = [];
          if (res.proposals.some((p) => (p.name || '').includes('חולות') || (p.name || '').includes('דיונה'))) {
            errs.push('returned sunny sand dunes for shaded desert forest');
          }
          return errs;
        },
      },
      {
        q: 'טוב עזוב שטויות, תן מסלול נוף במרכז לשבת לגיל 4',
        check: (res) => {
          const errs = [];
          if (res.state.region !== 'center') errs.push(`failed recovery to center (got ${res.state.region})`);
          if (!res.proposals.length) errs.push('failed recovery proposals');
          if (res.proposals.some((p) => p.region_group !== 'center')) errs.push('wrong region after recovery');
          return errs;
        },
      },
    ],
  },
  {
    id: 'A14',
    name: 'מסע אתר ישיר (מצדה) ← מחיר ← קליטה ← What-If ← מעבר לחיפוש צפון',
    dialect: 'שילוב שאלות עובדתיות, חירום וחזרה לחיפוש אזורי',
    turns: [
      {
        q: 'ספר לי על מצדה',
        check: (res) => (res.proposals.some((p) => p.id === 102) ? [] : ['failed direct Masada lookup']),
      },
      {
        q: 'כמה עולה כניסה למצדה?',
        check: (res) => (res.text.includes('תשלום') || res.text.includes('מטמון') || res.text.includes('parks.org.il') ? [] : ['missing Masada fee info']),
      },
      {
        q: 'יש קליטה סלולרית במצדה?',
        check: (res) => (res.text.includes('קליטה') || res.text.includes('cellmaps') ? [] : ['missing Masada cellular info']),
      },
      {
        q: 'אם יש חום קיצוני במצדה לאן הולכים?',
        check: (res) => {
          const errs = [];
          if (!res.whatIfMeta && !res.text.includes('מקלט') && !res.text.includes('חלופה')) {
            errs.push('failed What-If reroute for Masada heatwave');
          }
          return errs;
        },
      },
      {
        q: 'טוב ירדנו ממצדה, תן לי מעיין בצפון לשבת עם ילד בן 4',
        check: (res) => {
          const errs = [];
          if (res.state.region !== 'north') errs.push(`failed pivot from Masada to north (got ${res.state.region})`);
          if (!res.proposals.length) errs.push('missing north spring proposals');
          if (res.proposals.some((p) => !isNorthGroup(p.region_group))) errs.push('wrong region after Masada pivot');
          if (res.proposals.some((p) => Number(p.min_age) > 4)) errs.push('unsafe age after Masada pivot');
          return errs;
        },
      },
    ],
  },
  {
    id: 'A15',
    name: 'המתלבט הקיצוני — 2 שינויים בכל משפט ("שכח מדרום", "בלי מים", "עוברים לכרמל")',
    dialect: 'שינויי דעה כפולים בתוך אותו משפט',
    turns: [
      {
        q: 'אולי דרום? לא בעצם שכח מדרום, צפון עם מים למחר למבוגרים',
        check: (res) => {
          const errs = [];
          if (res.state.region !== 'north') errs.push(`self-correction failed: expected north, got ${res.state.region}`);
          if (!res.proposals.length) errs.push('missing north water proposals');
          return errs;
        },
      },
      {
        q: 'רגע גם ילד בן 3 בא איתנו, ובלי מים בכלל',
        check: (res) => {
          const errs = [];
          if (res.state.minAge == null || res.state.minAge > 4) errs.push(`missed age drop to 3yo (got ${res.state.minAge})`);
          if (!res.state.excludeWater) errs.push('missed water negation');
          if (res.proposals.some((p) => isWaterAsset(p))) errs.push('water leak on dry pivot');
          if (res.proposals.some((p) => Number(p.min_age) > 4)) errs.push('unsafe age for 3yo');
          return errs;
        },
      },
      {
        q: 'עזוב גליל, עוברים לכרמל וכן רוצים מים',
        check: (res) => {
          const errs = [];
          if (res.state.excludeWater) errs.push('context stuck: excludeWater stayed true after "כן רוצים מים"');
          if (!res.proposals.length) errs.push('missing Carmel water proposals');
          if (res.proposals.some((p) => Number(p.min_age) > 4)) errs.push('lost age 3 constraint on Carmel pivot');
          return errs;
        },
      },
      {
        q: 'עוד אפשרויות',
        check: (res) => {
          const errs = [];
          if (!res.proposals.length) errs.push('missing proposals on "עוד אפשרויות"');
          if (res.proposals.some((p) => Number(p.min_age) > 4)) errs.push('lost age 3 constraint on pagination');
          return errs;
        },
      },
    ],
  },
];

export async function runAdversarial15() {
  const results = [];
  let totalTurns = 0;
  let passedTurns = 0;
  const allFailures = [];

  for (const sc of ADVERSARIAL_SCENARIOS_15) {
    let state = AgentBotService.getInitialState();
    let prevRes = null;
    const turnLogs = [];
    let scPassed = true;

    for (let i = 0; i < sc.turns.length; i++) {
      const turn = sc.turns[i];
      totalTurns++;
      const t0 = performance.now();
      let res;
      const errors = [];

      try {
        res = await AgentBotService.processUserMessage(turn.q, state);
      } catch (err) {
        errors.push(`UNHANDLED_EXCEPTION: ${err?.message || String(err)}`);
        scPassed = false;
        allFailures.push({ scenario: sc.id, name: sc.name, turn: i + 1, q: turn.q, errors });
        turnLogs.push({ turn: i + 1, q: turn.q, errors, latencyMs: 0 });
        break;
      }

      const latencyMs = Number((performance.now() - t0).toFixed(1));
      const botText = res?.text || '';
      const proposals = Array.isArray(res?.proposals) ? res.proposals : [];

      // Universal stability invariants
      if (!botText.trim()) errors.push('EMPTY_REPLY');
      if (/\bundefined\b|\bNaN\b|\[object Object\]/.test(botText)) errors.push('JS_LEAK_IN_TEXT');
      for (const p of proposals) {
        if (p.id != null && !VALID_ASSET_IDS.has(Number(p.id))) {
          errors.push(`HALLUCINATED_SITE_ID: ${p.id} (${p.name})`);
        }
      }
      if (prevRes && proposals.length === 0 && (prevRes.proposals || []).length === 0 && !res.isEmergency) {
        const sim = jaccard(prevRes.text, botText);
        if (sim >= 0.88) {
          errors.push(`IDENTICAL_QUESTION_LOOP (${(sim * 100).toFixed(0)}%)`);
        }
      }

      // Scenario-specific checks
      const customErrs = turn.check(res, prevRes) || [];
      errors.push(...customErrs);

      if (errors.length > 0) {
        scPassed = false;
        allFailures.push({
          scenario: sc.id,
          name: sc.name,
          turn: i + 1,
          q: turn.q,
          errors,
          state: {
            region: res.state?.region,
            minAge: res.state?.minAge,
            timing: res.state?.timingLabel,
            feature: res.state?.feature,
            excludeWater: res.state?.excludeWater,
          },
          proposals: proposals.map((p) => `${p.name} (${p.min_age}+, ${p.region_group})`),
          replyPreview: botText.replace(/\n+/g, ' ').slice(0, 160),
        });
      } else {
        passedTurns++;
      }

      turnLogs.push({
        turn: i + 1,
        q: turn.q,
        latencyMs,
        errors,
        proposals: proposals.map((p) => `${p.name} (${p.min_age}+)`),
      });

      state = res.state || state;
      prevRes = res;
    }

    results.push({
      id: sc.id,
      name: sc.name,
      dialect: sc.dialect,
      passed: scPassed,
      turns: turnLogs,
    });
  }

  return {
    generatedAt: new Date().toISOString(),
    totalScenarios: ADVERSARIAL_SCENARIOS_15.length,
    passedScenarios: results.filter((r) => r.passed).length,
    totalTurns,
    passedTurns,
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
    '# דוח 15 תרחישי יוזר אנושי מרושע (Adversarial Human 15)',
    '',
    `- **תאריך ריצה:** \`${summary.generatedAt}\``,
    `- **ציון כולל:** **${summary.passedScenarios}/${summary.totalScenarios} תרחישים** · **${summary.passedTurns}/${summary.totalTurns} תורות**`,
    `- **כשלים שנמצאו:** **${summary.failures.length}**`,
    '',
    '| מזהה | תרחיש וניב | תורות | סטטוס |',
    '| :--- | :--- | :--- | :--- |',
    ...summary.results.map(
      (r) => `| **${r.id}** | ${r.name} *(ניב: ${r.dialect})* | ${r.turns.length} | ${r.passed ? '✅ עבר' : '❌ נכשל'} |`
    ),
    '',
  ];

  if (summary.failures.length > 0) {
    lines.push('## פירוט כשלים שנחשפו', '');
    for (const f of summary.failures) {
      lines.push(
        `### ❌ ${f.scenario} — ${f.name} (תור ${f.turn})`,
        `- **קלט משתמש:** \`${f.q}\``,
        `- **שגיאות:** ${f.errors.map((e) => `\`${e}\``).join(' · ')}`,
        `- **מצב NLU:** \`${JSON.stringify(f.state)}\``,
        `- **הצעות שהוחזרו:** ${f.proposals?.length ? f.proposals.join(' | ') : '(ללא)'}`,
        `- **תשובת בוט:** \`${f.replyPreview}\``,
        ''
      );
    }
  } else {
    lines.push('> ✅ **15/15 תרחישים עברו 100% — אפס לופים, אפס אובדן קונטקסט, אפס אתרים שגויים!**', '');
  }

  lines.push('</div>');
  fs.writeFileSync(REPORT_MD, lines.join('\n'), 'utf8');
}

// Run when invoked directly via CLI
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runAdversarial15()
    .then((summary) => {
      writeReport(summary);
      console.log('\n==============================================================');
      console.log(`😈 ADVERSARIAL HUMAN 15 — ${summary.passedScenarios}/${summary.totalScenarios} scenarios (${summary.passedTurns}/${summary.totalTurns} turns)`);
      console.log('==============================================================');
      for (const r of summary.results) {
        const icon = r.passed ? '✅ PASS' : '❌ FAIL';
        console.log(`${icon} | ${r.id}: ${r.name}`);
      }
      if (summary.failures.length > 0) {
        console.log('\nFailures:');
        for (const f of summary.failures) {
          console.log(`  - [${f.scenario} T${f.turn}] "${f.q}" -> ${f.errors.join(' ; ')}`);
        }
      }
      console.log('📄 Report: logs/ADVERSARIAL_HUMAN_15_REPORT.md');
      if (!NO_FAIL && summary.failures.length > 0) {
        process.exit(1);
      }
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
