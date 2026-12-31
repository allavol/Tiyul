/**
 * AgentLLMRouter.js — Neuro-Symbolic Structured Intent Router + Runtime Contract Gate ($0 Free Tier)
 *
 * Replaces fragile Hebrew regex guessing with a strict 3-stage pipeline:
 * 1. Fast Deterministic Security & Command Bypass (<1ms): SOS, guardrails, What-If, Flood Watch,
 *    local Family Memory commands, and explicit UI reset buttons NEVER call the LLM.
 * 2. Gemini Flash-Lite Structured JSON Extraction (`POST /api/chat`, `mode: "route"`):
 *    Reads the user message + last 4 conversation turns + current state and outputs a strict JSON schema.
 * 3. Deterministic Runtime Contract Validator (`validateRouteSchema`) + State Merger:
 *    Validates every enum/bound & re-checks guardrails on extracted entities. Any invalid JSON,
 *    network error, 404, or timeout gracefully falls back to the deterministic engine with zero errors.
 */

import {
  checkGuardrails,
  detectEmergencyDistress,
  isGibberishOrNoise,
  checkClimateContradictions,
  isDesertFloodInquiry,
  isFeeInquiry,
  isReceptionInquiry,
  isNightReservePolicyInquiry,
  collapseStretchedLetters,
} from './AgentNLUParser.js';
import { geocodeCity } from './AgentGeoEngine.js';

export const VALID_INTENTS = new Set([
  'search_trails',
  'ask_about_site',
  'followup_question',
  'confirm_choice',
  'more_options',
  'change_filter',
  'chitchat',
  'off_topic',
  'unsafe_territory',
]);

export const VALID_REGIONS = new Set([
  'north',
  'west_galilee',
  'golan',
  'upper_galilee',
  'carmel',
  'center',
  'shephelah',
  'jerusalem',
  'south',
  'all',
]);

export const VALID_FEATURES = new Set([
  'water',
  'shade',
  'view',
  'adventure',
  'stroller',
  'dry',
  'any',
]);

export const VALID_CONCEPTS = new Set([
  'history',
  'cool_haven',
  'wildlife',
  'sunset',
  'picnic',
  'stargazing',
  'flowers',
  'easy',
  'senior',
]);

// Generic Hebrew words that must NEVER be accepted as a specific site name
const GENERIC_NON_SITE_WORDS = new Set([
  'בוקר', 'בבוקר', 'צהריים', 'ערב', 'לילה', 'היום', 'מחר', 'מחרתיים', 'שבת', 'סופש',
  'משפחתי', 'טיול', 'מסלול', 'שביל', 'פריחה', 'פרחים', 'יער', 'צל', 'מוצל', 'מים', 'מעיין',
  'עתיקות', 'מבצר', 'מצודה', 'תצפית', 'נוף', 'מערה', 'מערות', 'עגלה', 'עגלות', 'קל', 'קרוב',
  'צפון', 'דרום', 'מרכז', 'שרון', 'שפלה', 'ירושלים', 'נגב', 'גליל', 'גולן', 'כרמל',
]);

export const REGION_LABELS = {
  north: 'צפון (גליל, גולן וכרמל)',
  west_galilee: 'גליל מערבי',
  golan: 'רמת הגולן',
  upper_galilee: 'גליל עליון ואצבע הגליל',
  carmel: 'חיפה והכרמל',
  center: 'מרכז והשרון',
  shephelah: 'השפלה (שפלת יהודה)',
  jerusalem: 'ירושלים וים המלח',
  south: 'הנגב והדרום',
  all: 'כל הארץ',
};

export const FEATURE_LABELS = {
  water: 'נחלים, מעיינות ומים',
  shade: 'יער מוצל וקריר',
  view: 'תצפית, נוף ועתיקות',
  adventure: 'מסלול אתגרי',
  stroller: 'נגיש לעגלות (0+)',
  dry: 'מסלול יבש (ללא כניסה למים)',
  any: 'כל הסגנונות',
};

export function formatMinAgeLabel(minAge, isSenior = false) {
  if (isSenior) return 'גיל הזהב / מסלול נוח ומישורי (0+)';
  if (minAge === 0) return 'לכל הגילאים (0+ עגלות)';
  if (minAge <= 3) return `גיל ${minAge}+ (פעוטות וילדים)`;
  if (minAge === 4) return '4+ (ילדים קטנים)';
  if (minAge < 7) return `גיל ${minAge}+ (ילדים)`;
  if (minAge < 10) return `גיל ${minAge}+ (ילדים ונוער)`;
  return `${minAge}+ (נוער ומבוגרים)`;
}

function computeNextWeekdayOffset(targetDayOfWeek, now = new Date()) {
  const today = now.getDay(); // 0=Sun .. 6=Sat
  const diff = (targetDayOfWeek - today + 7) % 7;
  return diff;
}

function cleanShortString(val, maxLen = 60) {
  if (typeof val !== 'string') return null;
  const cleaned = val.replace(/[\r\n\t]+/g, ' ').trim();
  if (cleaned.length < 2) return null;
  return cleaned.slice(0, maxLen);
}

/**
 * Layer 1 Runtime Contract Gate: strictly validates & sanitizes JSON returned by Gemini Router.
 * Returns `{ valid: true, route }` or `{ valid: false, reason }`.
 */
export function validateRouteSchema(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, reason: 'not_an_object' };
  }

  const intent = typeof raw.intent === 'string' ? raw.intent.trim().toLowerCase() : '';
  if (!VALID_INTENTS.has(intent)) {
    return { valid: false, reason: `invalid_intent:${intent || 'empty'}` };
  }

  const regionRaw = typeof raw.region === 'string' ? raw.region.trim().toLowerCase() : null;
  const region = regionRaw && VALID_REGIONS.has(regionRaw) ? regionRaw : null;

  const subRegionKeyword = raw.subRegionKeyword === 'crater' ? 'crater' : null;

  let originCity = cleanShortString(raw.originCity, 35);
  if (originCity && GENERIC_NON_SITE_WORDS.has(originCity.toLowerCase())) {
    originCity = null;
  }

  let maxDistanceKm = null;
  if (raw.maxDistanceKm !== null && raw.maxDistanceKm !== undefined && raw.maxDistanceKm !== '') {
    const num = Number(raw.maxDistanceKm);
    if (Number.isFinite(num) && num > 0) {
      maxDistanceKm = Math.max(10, Math.min(200, Math.round(num)));
    }
  }

  let dayOffset = null;
  if (raw.dayOffset !== null && raw.dayOffset !== undefined && raw.dayOffset !== '') {
    const d = Number(raw.dayOffset);
    if (Number.isInteger(d) && d >= 0 && d <= 6) {
      dayOffset = d;
    }
  }

  const timingLabel = cleanShortString(raw.timingLabel, 30);

  let minAge = null;
  if (raw.minAge !== null && raw.minAge !== undefined && raw.minAge !== '') {
    const a = Number(raw.minAge);
    if (Number.isFinite(a) && a >= 0 && a <= 120) {
      minAge = Math.max(0, Math.min(18, Math.round(a)));
    }
  }

  const stroller = typeof raw.stroller === 'boolean' ? raw.stroller : null;

  const featureRaw = typeof raw.feature === 'string' ? raw.feature.trim().toLowerCase() : null;
  const feature = featureRaw && VALID_FEATURES.has(featureRaw) ? featureRaw : null;

  const conceptRaw = typeof raw.concept === 'string' ? raw.concept.trim().toLowerCase() : null;
  const concept = conceptRaw && VALID_CONCEPTS.has(conceptRaw) ? conceptRaw : null;

  const excludeWater = typeof raw.excludeWater === 'boolean' ? raw.excludeWater : null;
  const freeOnly = typeof raw.freeOnly === 'boolean' ? raw.freeOnly : null;
  const isNight = typeof raw.isNight === 'boolean' ? raw.isNight : null;

  let specificSiteName = cleanShortString(raw.specificSiteName, 60);
  if (specificSiteName && GENERIC_NON_SITE_WORDS.has(specificSiteName.toLowerCase())) {
    specificSiteName = null;
  }

  let selectedOrdinal = null;
  if (raw.selectedOrdinal === 1 || raw.selectedOrdinal === 2 || raw.selectedOrdinal === 3) {
    selectedOrdinal = raw.selectedOrdinal;
  } else if (typeof raw.selectedOrdinal === 'string' && ['1', '2', '3'].includes(raw.selectedOrdinal.trim())) {
    selectedOrdinal = Number(raw.selectedOrdinal.trim());
  }

  const keepPreviousState = typeof raw.keepPreviousState === 'boolean' ? raw.keepPreviousState : true;

  // Double-layer deterministic safety check on LLM-extracted entity strings
  for (const entity of [specificSiteName, originCity]) {
    if (entity) {
      const g = checkGuardrails(entity);
      if (!g.safe) {
        return {
          valid: true,
          route: {
            intent: 'unsafe_territory',
            region: null,
            subRegionKeyword: null,
            originCity: null,
            maxDistanceKm: null,
            dayOffset: null,
            timingLabel: null,
            minAge: null,
            stroller: null,
            feature: null,
            concept: null,
            excludeWater: null,
            freeOnly: null,
            isNight: null,
            specificSiteName: entity,
            selectedOrdinal: null,
            keepPreviousState: true,
            _safetyRefusal: g.refusal,
          },
        };
      }
    }
  }

  return {
    valid: true,
    route: {
      intent,
      region,
      subRegionKeyword,
      originCity,
      maxDistanceKm,
      dayOffset,
      timingLabel,
      minAge,
      stroller,
      feature,
      concept,
      excludeWater,
      freeOnly,
      isNight,
      specificSiteName,
      selectedOrdinal,
      keepPreviousState,
    },
  };
}

/**
 * Determine whether a message MUST bypass the LLM Router and execute deterministically (<1ms).
 * Protects SOS, safety guardrails, local Family Memory commands, What-If crisis simulations,
 * flood watches, and explicit UI reset buttons.
 */
export function shouldBypassLLMRouter(message, currentState = null) {
  if (!message || typeof message !== 'string') return { bypass: true, reason: 'empty' };
  const raw = message.trim();
  const text = collapseStretchedLetters(raw).toLowerCase();

  if (detectEmergencyDistress(raw)?.isEmergency) return { bypass: true, reason: 'sos_emergency' };
  if (!checkGuardrails(raw).safe) return { bypass: true, reason: 'deterministic_guardrail' };
  if (isGibberishOrNoise(raw)) return { bypass: true, reason: 'gibberish' };
  if (checkClimateContradictions(raw)?.contradiction) return { bypass: true, reason: 'climate_contradiction' };
  if (isDesertFloodInquiry(raw)) return { bypass: true, reason: 'desert_flood_watch' };
  if (isNightReservePolicyInquiry(raw)) return { bypass: true, reason: 'night_policy' };

  // Local Family Memory commands
  if (
    /(?:אפס|נקה|מחק|איפוס|ניקוי)\s+(?:את\s+)?ה?זיכרון|\b(?:reset|clear)\s+(?:family\s+)?memory\b/i.test(text) ||
    /(?:יש\s+(?:לנו|לי)|אין\s+(?:לנו|לי)|תזכור\s+ש|אנחנו\s+מנויי)\s*(?:מנוי\s+)?מטמון/.test(text) ||
    /(?:כבר\s+(?:היינו|הייתי|ביקרנו|ביקרתי)|(?:היינו|הייתי)\s+כבר)\s+ב/.test(text)
  ) {
    return { bypass: true, reason: 'family_memory_command' };
  }

  // Explicit UI reset & filter-reset button actions
  if (
    /^(?:התחל מחדש|להתחיל מחדש|אפס שיחה|איפוס|ריסט|restart|reset|שנה אזור|שנה תאריך|שנה גיל|שנה סגנון|תפתיע אותי!?)$/i.test(text) ||
    text.includes('התחל מחדש') ||
    text.includes('אפס שיחה') ||
    text.includes('שנה אזור') ||
    text.includes('אזור אחר') ||
    text.includes('תאריך אחר') ||
    text.includes('שנה תאריך') ||
    text.includes('שנה גיל') ||
    text.includes('שנה סגנון')
  ) {
    return { bypass: true, reason: 'explicit_ui_command' };
  }

  // Explicit What-If crisis & safety simulation triggers
  if (
    text.includes('מה אם') ||
    text.includes('what if') ||
    text.includes('מה עושים אם') ||
    text.includes('תרחיש') ||
    text.includes('בדיקת עמידות') ||
    text.includes('בדיקת בטיחות') ||
    text.includes('האם יש התראה') ||
    text.includes('שיטפון') ||
    text.includes('שטפון')
  ) {
    return { bypass: true, reason: 'what_if_crisis' };
  }

  // Direct cellular reception or entry fee queries have dedicated official-source tables
  if (isReceptionInquiry(text) || isFeeInquiry(text)) {
    return { bypass: true, reason: 'official_table_lookup' };
  }

  // Far-future date confirmation flow
  if (currentState?.isFarFutureDate && !currentState?.farFutureConfirmed) {
    return { bypass: true, reason: 'far_future_confirm' };
  }

  return { bypass: false, reason: null };
}

/**
 * Merge a validated structured route onto sessionState deterministically.
 */
export async function applyStructuredRouteToState(route, currentState, initialStateFactory, rawMessage = '') {
  const base = route.keepPreviousState && currentState
    ? { ...currentState }
    : (typeof initialStateFactory === 'function' ? initialStateFactory() : { ...currentState });
  const rawLower = String(rawMessage || '').toLowerCase();

  if (route.region) {
    base.region = route.region;
    base.regionLabel = REGION_LABELS[route.region] || route.region;
    // Clear stale radius restriction when user explicitly selects a macro region
    if (!route.originCity) {
      base.originCoords = null;
      base.originCity = null;
      base.originName = null;
      base.maxDistanceKm = null;
    }
  }

  if (route.subRegionKeyword) {
    base.subRegionKeyword = route.subRegionKeyword;
    if (!base.region || base.region === 'all') {
      base.region = 'south';
      base.regionLabel = 'מכתש רמון, הנגב והדרום';
    }
  }

  if (route.originCity) {
    const geo = await geocodeCity(route.originCity);
    if (geo) {
      base.originCoords = [geo.lat, geo.lng];
      base.originCity = geo.label;
      base.originName = geo.label;
      base.maxDistanceKm = route.maxDistanceKm || base.maxDistanceKm || 45;
      base.region = 'radius';
      base.regionLabel = `עד ${base.maxDistanceKm} ק"מ מ${geo.label}`;
    }
  } else if (route.maxDistanceKm && base.originCoords) {
    base.maxDistanceKm = route.maxDistanceKm;
    base.region = 'radius';
    base.regionLabel = `עד ${base.maxDistanceKm} ק"מ מ${base.originName || base.originCity || 'המוצא'}`;
  }

  // Honor explicit Hebrew weekday mentions ("שבת", "שישי", "סופ\"ש") with exact dynamic dayIndex & clean label
  if (/(?:^|[\s,?!])(?:ב?שבת|בשבת|לשבת)(?:$|[\s,?!.])/.test(rawLower)) {
    const satOffset = computeNextWeekdayOffset(6);
    base.dayIndex = Math.min(6, satOffset);
    base.timing = 'weekend';
    base.timingLabel = 'שבת';
    base.isFarFutureDate = false;
    base.farFutureConfirmed = false;
  } else if (/(?:^|[\s,?!])(?:ב?שישי|בשישי|לשישי)(?:$|[\s,?!.])/.test(rawLower)) {
    const friOffset = computeNextWeekdayOffset(5);
    base.dayIndex = Math.min(6, friOffset);
    base.timing = 'weekend';
    base.timingLabel = 'שישי';
    base.isFarFutureDate = false;
    base.farFutureConfirmed = false;
  } else if (route.dayOffset !== null && route.dayOffset !== undefined) {
    base.dayIndex = route.dayOffset;
    if (route.dayOffset === 0) {
      base.timing = 'today';
      base.timingLabel = route.timingLabel || 'היום';
    } else if (route.dayOffset === 1) {
      base.timing = 'tomorrow';
      base.timingLabel = route.timingLabel || 'מחר';
    } else if (route.dayOffset === 2) {
      base.timing = 'day_after';
      base.timingLabel = route.timingLabel || 'מחרתיים';
    } else {
      base.timing = route.dayOffset;
      base.timingLabel = route.timingLabel || `בעוד ${route.dayOffset} ימים`;
    }
    base.isFarFutureDate = false;
    base.farFutureConfirmed = false;
  }

  if (route.stroller === true) {
    base.minAge = 0;
    base.minAgeLabel = formatMinAgeLabel(0);
    if (!route.feature) {
      base.feature = 'stroller';
      base.featureLabel = FEATURE_LABELS.stroller;
    }
  } else if (route.minAge !== null && route.minAge !== undefined) {
    base.minAge = route.minAge;
    base.exactAge = route.minAge;
    base.minAgeLabel = formatMinAgeLabel(route.minAge, route.concept === 'senior');
  }

  if (route.concept) {
    base.concept = route.concept;
    if (route.concept === 'senior') {
      base.isSenior = true;
      base.wheelchairNote = true;
      base.minAge = 0;
      base.minAgeLabel = formatMinAgeLabel(0, true);
    }
    if (route.concept === 'stargazing') {
      base.isNightOrEvening = true;
    }
  }

  if (route.excludeWater === true) {
    base.excludeWater = true;
    if (!route.feature || route.feature === 'water') {
      base.feature = 'dry';
      base.featureLabel = FEATURE_LABELS.dry;
    }
  } else if (route.excludeWater === false) {
    base.excludeWater = false;
  }

  if (route.feature) {
    base.feature = route.feature;
    base.featureLabel = FEATURE_LABELS[route.feature] || route.feature;
    if (route.feature === 'water') {
      base.excludeWater = false;
    }
    if (route.feature === 'dry') {
      base.excludeWater = true;
    }
  }

  if (route.freeOnly !== null && route.freeOnly !== undefined) {
    base.freeOnly = route.freeOnly;
  }

  if (route.isNight !== null && route.isNight !== undefined) {
    base.isNightOrEvening = route.isNight;
  }

  // Smart Conversational Defaults: if user expressed at least one hiking preference,
  // fill remaining optional slots immediately so they get instant verified results on the map
  // (instead of a rigid multi-turn form interrogation).
  const hasAnySignal = Boolean(
    base.region ||
    base.originCoords ||
    base.feature ||
    base.concept ||
    base.minAge !== null && base.minAge !== undefined ||
    base.timing ||
    base.freeOnly ||
    base.excludeWater ||
    base.isNightOrEvening
  );

  if (hasAnySignal) {
    if (!base.timing) {
      base.timing = 'today';
      base.timingLabel = 'היום';
      base.dayIndex = 0;
    }
    if (!base.region) {
      base.region = 'all';
      base.regionLabel = REGION_LABELS.all;
    }
    if (base.minAge === null || base.minAge === undefined) {
      const defaultAge = base.feature === 'stroller' ? 0 : base.feature === 'adventure' ? 10 : 4;
      base.minAge = defaultAge;
      base.minAgeLabel = formatMinAgeLabel(defaultAge);
    }
    if (!base.feature) {
      base.feature = 'any';
      base.featureLabel = FEATURE_LABELS.any;
    }
  }

  return base;
}

class AgentLLMRouterClass {
  constructor() {
    this.disabledUntil = 0;
  }

  resetCooldown() {
    this.disabledUntil = 0;
  }

  isTemporarilyDisabled(now = Date.now()) {
    return now < this.disabledUntil;
  }

  /**
   * Call `/api/chat` with `mode: "route"` to obtain a validated structured route JSON.
   * Returns `{ ok: true, route, provider }` or `{ ok: false, reason }` (caller falls back deterministically).
   */
  async routeUserMessage({
    query = '',
    state = {},
    history = [],
    shownSites = [],
    lang = 'he',
    endpoint = '/api/chat',
    timeoutMs = 4800,
    fetchFn = typeof fetch === 'function' ? fetch : null,
  } = {}) {
    // Offline Vitest / Node safety: never perform real network calls unless fetchFn is explicitly passed
    if (typeof window === 'undefined' && fetchFn === (typeof fetch === 'function' ? fetch : null)) {
      return { ok: false, reason: 'non_browser_env' };
    }
    if (!fetchFn) {
      return { ok: false, reason: 'no_fetch' };
    }
    if (this.isTemporarilyDisabled()) {
      return { ok: false, reason: 'cooldown' };
    }

    const bypassCheck = shouldBypassLLMRouter(query, state);
    if (bypassCheck.bypass) {
      return { ok: false, bypassed: true, reason: bypassCheck.reason };
    }

    const compactHistory = Array.isArray(history)
      ? history.slice(-4).map((m) => ({
          role: m.sender === 'bot' || m.role === 'bot' ? 'bot' : 'user',
          text: String(m.text || '').slice(0, 180),
        }))
      : [];

    const compactShown = Array.isArray(shownSites)
      ? shownSites.slice(0, 3).map((s) => ({
          id: s.id,
          name: s.name,
          region: s.region,
        }))
      : [];

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

    try {
      const res = await fetchFn(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'route',
          query: String(query || '').slice(0, 360),
          lang: lang === 'en' ? 'en' : 'he',
          state: {
            region: state?.region || null,
            timingLabel: state?.timingLabel || null,
            dayIndex: state?.dayIndex ?? null,
            minAge: state?.minAge ?? null,
            feature: state?.feature || null,
            freeOnly: Boolean(state?.freeOnly),
            excludeWater: Boolean(state?.excludeWater),
            isNightOrEvening: Boolean(state?.isNightOrEvening),
          },
          history: compactHistory,
          shownSites: compactShown,
        }),
        ...(controller ? { signal: controller.signal } : {}),
      });

      if (res.status === 404 || res.status === 405) {
        this.disabledUntil = Date.now() + 10 * 60 * 1000;
        return { ok: false, reason: `http_${res.status}` };
      }
      if (!res.ok) {
        return { ok: false, reason: `http_${res.status}` };
      }

      const data = await res.json();
      if (!data?.ok || !data?.route) {
        if (data?.reason === 'unconfigured') {
          this.disabledUntil = Date.now() + 5 * 60 * 1000;
        }
        return { ok: false, reason: data?.reason || 'route_fallback' };
      }

      const verdict = validateRouteSchema(data.route);
      if (!verdict.valid) {
        return { ok: false, reason: `schema_invalid:${verdict.reason}` };
      }

      return {
        ok: true,
        route: verdict.route,
        provider: data.provider || 'cloud',
      };
    } catch (err) {
      return {
        ok: false,
        reason: err?.name === 'AbortError' ? 'timeout' : 'network_error',
      };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
}

export const AgentLLMRouter = new AgentLLMRouterClass();
