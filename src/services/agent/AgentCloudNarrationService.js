/**
 * AgentCloudNarrationService.js — Grounded Hybrid Cloud Narration Client ($0 Free Tier via /api/chat)
 *
 * Architecture (Hybrid Neuro-Symbolic):
 * 1. Deterministic engine ALWAYS chooses verified sites, weather, geofence & safety rules (<100ms).
 * 2. Hard Safety Bypass: SOS emergencies, flood/heat reroutes, What-If simulations, Area-C/border/abroad
 *    refusals, and prompt injections NEVER call /api/chat.
 * 3. Progressive UX: Map cards and deterministic text appear immediately; `/api/chat` upgrades the intro
 *    silently or answers grounded follow-up questions about the currently shown trails.
 * 4. Strict Zero-Hallucination Gate: Every cloud response is verified locally before display; any mismatch,
 *    timeout, 404 (e.g. GitHub Pages static host), or quota cap falls back seamlessly to deterministic text.
 */

import { shouldBypassWebLLM, verifyGroundedNarration } from './AgentWebLLMService.js';

const FORBIDDEN_CLOUD_TERMS = [
  'פריז', 'רומא', 'יוון', 'איטליה', 'שוויץ', 'תאילנד',
  'עזה', 'ג׳נין', 'שכם', 'רמאללה', 'כפר עציון', 'עין פרת', 'עין מבוע', 'עינות צוקים', 'בית הקשתות',
  'paris', 'rome', 'greece', 'italy', 'gaza', 'ramallah', 'nablus', 'area c',
];

const FOLLOWUP_QUESTION_RE =
  /(?:מי\s+מהם|איזה\s+מהם|איזה\s+מהשלושה|מה\s+ההבדל\s+ביניהם|בין\s+השלושה|בין\s+השניים|הכי\s+(?:קצר|מוצל|קל|פחות\s+הליכה|שווה|מתאים|נוח)|מה\s+(?:להביא|לקחת|לארוז)|מה\s+צריך\s+(?:להביא|לקחת|לארוז)|ציוד\s+מומלץ|כמה\s+מים\s+(?:להביא|לקחת)|מתי\s+(?:כדאי|עדיף|מומלץ)\s+(?:להגיע|לצאת)|כמה\s+זמן\s+(?:לוקח|הליכה|המסלול)|שווה\s+להגיע|עמוס\s+שם|טיפ\s+ל|what\s+to\s+(?:bring|pack)|which\s+one\s+is\s+(?:shorter|easier|better|shaded)|best\s+time\s+to\s+(?:arrive|go)|compare\s+them)/i;

const NON_FOLLOWUP_DISQUALIFIERS_RE =
  /(?:מה\s+אם|what\s*if|שיטפונ|שרב\s+קיצוני|עוד\s+אפשרויות|אפשרויות\s+אחרות|משהו\s+אחר|שנה\s+(?:אזור|גיל|תאריך|סגנון)|עבור\s+ל|בצפון|בדרום|במרכז|בירושלים|בכרמל|בשפלה|כמה\s+עולה|מחיר|מטמון|קליטה|סלולר|ירד\s+גשם|יש\s+גשם|תחזית|100|101|102|חילוץ|איפוס|התחל\s+מחדש)/i;

/**
 * Determine whether a user message is a grounded follow-up question about the currently shown proposals
 * (e.g. "מי מהם הכי קצר בשמש?" or "מה להביא בתיק?").
 */
export function isGroundedFollowupQuestion(message, currentState) {
  if (!message || typeof message !== 'string') return false;
  const proposals = currentState?.lastProposals;
  if (!Array.isArray(proposals) || proposals.length === 0) return false;
  const trimmed = message.trim();
  if (trimmed.length < 4 || trimmed.length > 260) return false;
  if (NON_FOLLOWUP_DISQUALIFIERS_RE.test(trimmed)) return false;
  return FOLLOWUP_QUESTION_RE.test(trimmed);
}

/**
 * Strict Safety Bypass: never send safety-critical, crisis, refusal, or direct-lookup turns to cloud LLM.
 */
export function shouldBypassCloudLLM({ proposals = [], toolActivity = '', text = '', mode = 'intro' } = {}) {
  if (shouldBypassWebLLM({ proposals, toolActivity, text })) return true;
  if (mode === 'intro' && proposals.length < 2) return true;
  const combined = `${toolActivity || ''} ${text || ''}`.toLowerCase();
  if (
    combined.includes('סירוב') ||
    combined.includes('מחוץ לגבולות') ||
    combined.includes('שטח אש') ||
    combined.includes('אושרה בחירת יעד') ||
    combined.includes('מדיניות בטיחות לילה') ||
    combined.includes('השוואה מהירה')
  ) {
    return true;
  }
  return false;
}

/**
 * Local Zero-Hallucination Gate for cloud-generated responses.
 */
export function verifyCloudNarration(candidateText, { proposals = [], lang = 'he', mode = 'intro' } = {}) {
  if (mode === 'intro') {
    return verifyGroundedNarration(candidateText, { proposals, lang });
  }

  // Follow-up mode: slightly more room (up to 560 chars) for practical packing/comparison answers,
  // while keeping strict script purity, forbidden-destination bans, and paid-entry honesty.
  if (!candidateText || typeof candidateText !== 'string') {
    return { valid: false, reason: 'empty' };
  }
  const trimmed = candidateText.trim();
  if (trimmed.length < 20 || trimmed.length > 560) {
    return { valid: false, reason: 'length_out_of_bounds' };
  }
  if (trimmed.includes('```') || trimmed.startsWith('{') || trimmed.startsWith('[')) {
    return { valid: false, reason: 'raw_code_or_json' };
  }

  const lower = trimmed.toLowerCase();
  for (const term of FORBIDDEN_CLOUD_TERMS) {
    if (lower.includes(term)) {
      return { valid: false, reason: `forbidden_term:${term}` };
    }
  }

  const hasHebrew = /[\u0590-\u05FF]/.test(trimmed);
  if (lang === 'en' && hasHebrew) return { valid: false, reason: 'hebrew_bleed_in_en' };
  if (lang === 'he' && !hasHebrew) return { valid: false, reason: 'missing_hebrew_in_he' };

  const allPaid =
    proposals.length > 0 &&
    proposals.every((p) => {
      const fee = (p.entry_fee || '').toLowerCase();
      return Boolean(fee && !fee.includes('חינם') && !fee.includes('free'));
    });
  if (
    allPaid &&
    (lower.includes('כניסה חינם') ||
      lower.includes('ללא תשלום') ||
      lower.includes('free entry') ||
      lower.includes('all free'))
  ) {
    return { valid: false, reason: 'paid_fee_contradiction' };
  }

  return { valid: true };
}

class AgentCloudNarrationServiceClass {
  constructor() {
    this.disabledUntil = 0; // Cooldown timestamp when static host (404) or unconfigured
  }

  resetCooldown() {
    this.disabledUntil = 0;
  }

  isTemporarilyDisabled(now = Date.now()) {
    return now < this.disabledUntil;
  }

  async requestCloudNarration({
    mode = 'intro',
    query = '',
    proposals = [],
    state = {},
    history = [],
    missingSiteName = null,
    lang = 'he',
    toolActivity = '',
    fallbackText = '',
    endpoint = '/api/chat',
    timeoutMs = mode === 'followup' ? 6000 : 5500,
    fetchFn = typeof fetch === 'function' ? fetch : null,
  } = {}) {
    // Never run in offline Node/Vitest unless caller explicitly supplies a mock fetchFn
    if (typeof window === 'undefined' && fetchFn === (typeof fetch === 'function' ? fetch : null)) {
      return { text: fallbackText, usedCloudLLM: false, reason: 'non_browser_env' };
    }
    if (!fetchFn) {
      return { text: fallbackText, usedCloudLLM: false, reason: 'no_fetch' };
    }
    if (this.isTemporarilyDisabled()) {
      return { text: fallbackText, usedCloudLLM: false, reason: 'cooldown' };
    }
    if (shouldBypassCloudLLM({ proposals, toolActivity, text: fallbackText, mode })) {
      return { text: fallbackText, usedCloudLLM: false, reason: 'safety_bypass' };
    }

    const compactProposals = proposals.slice(0, 3).map((p) => ({
      id: p.id,
      name: p.name,
      name_en: p.name_en,
      region: p.region,
      min_age: p.min_age,
      stroller_accessible: Boolean(p.stroller_accessible),
      entry_fee: p.entry_fee || '',
      description: p.description || '',
      description_en: p.description_en || '',
      vulnerabilities: Array.isArray(p.vulnerabilities) ? p.vulnerabilities.slice(0, 4) : [],
      weather: p.weather ? { temp: p.weather.temp, condition: p.weather.condition } : undefined,
    }));

    const compactHistory = Array.isArray(history)
      ? history.slice(-4).map((m) => ({
          role: m.sender === 'bot' || m.role === 'bot' ? 'bot' : 'user',
          text: String(m.text || '').slice(0, 180),
        }))
      : [];

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

    try {
      const res = await fetchFn(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          query: String(query || '').slice(0, 300),
          lang: lang === 'en' ? 'en' : 'he',
          proposals: compactProposals,
          history: compactHistory,
          ...(missingSiteName ? { missingSiteName: String(missingSiteName).slice(0, 60) } : {}),
          state: {
            timingLabel: state?.timingLabel || '',
            regionLabel: state?.regionLabel || '',
            minAgeLabel: state?.minAgeLabel || '',
            featureLabel: state?.featureLabel || '',
          },
        }),
        ...(controller ? { signal: controller.signal } : {}),
      });

      if (res.status === 404 || res.status === 405) {
        // Static host (e.g. GitHub Pages) without /api/chat -> back off for 10 min
        this.disabledUntil = Date.now() + 10 * 60 * 1000;
        return { text: fallbackText, usedCloudLLM: false, reason: `http_${res.status}` };
      }

      if (!res.ok) {
        return { text: fallbackText, usedCloudLLM: false, reason: `http_${res.status}` };
      }

      const data = await res.json();
      if (!data?.ok || !data?.text) {
        if (data?.reason === 'unconfigured') {
          this.disabledUntil = Date.now() + 5 * 60 * 1000;
        }
        return { text: fallbackText, usedCloudLLM: false, reason: data?.reason || 'fallback' };
      }

      const verdict = verifyCloudNarration(data.text, { proposals, lang, mode });
      if (!verdict.valid) {
        return { text: fallbackText, usedCloudLLM: false, reason: `gate_rejected:${verdict.reason}` };
      }

      return {
        text: data.text.trim(),
        usedCloudLLM: true,
        provider: data.provider || 'cloud',
      };
    } catch (err) {
      return {
        text: fallbackText,
        usedCloudLLM: false,
        reason: err?.name === 'AbortError' ? 'timeout' : 'network_error',
      };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
}

export const AgentCloudNarrationService = new AgentCloudNarrationServiceClass();
