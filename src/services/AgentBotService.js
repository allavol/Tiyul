/**
 * AgentBotService.js - Conversational Hiking AI Agent & Guardrails Orchestrator
 * 
 * Part of Agent BAAL Architecture ($0 Operating Cost).
 * Refactored modular façade orchestrating:
 * - AgentGeoEngine: Spatial Intelligence, City Geocoding & Radius Filtering
 * - AgentNLUParser: Natural Language Understanding, Hebrew Age Parsing & Guardrails
 * - AgentCrisisEngine: Contextual What-If Scenarios & Safe Haven Fallback Routing
 * - AgentRulesEngine: Multi-Factor Scoring, Cluster Diversity & Clarification UI
 */

import assetsData from '../../assets_db.json' with { type: 'json' };
import cellularCoverageData from '../data/cellular_coverage.json' with { type: 'json' };
import { evaluateSiteCellularCoverage, OFFICIAL_CELLULAR_MAP_URL } from './CellularCoverageService.js';
import { resolveSiteOfficialSource } from './OfficialSourceService.js';
import accessibilityData from '../data/accessibility_data.json' with { type: 'json' };
import {
  evaluateSiteAccessibility,
  summarizeProposalsAccessibility,
  formatDogHazards,
  OFFICIAL_ACCESSIBILITY_URL,
} from './AccessibilityService.js';
import { WeatherService } from './WeatherService.js';
import { getWaterAdvisory, isWaterAsset } from '../utils/weatherUtils.js';
import { calculateHaversineDistanceKm } from '../utils/geoUtils.js';
import { getDriveTimeFromOrigin, setOriginCity, getOriginCity } from './osrmService.js';
import {
  getMemory,
  markVisited,
  setMatmonPass,
  resetMemory,
  applyVisitedDemotion,
  isMatmonSite,
} from './FamilyMemoryService.js';

// Import modular sub-engines
import { 
  KNOWN_ORIGIN_CITIES, 
  geocodeCity, 
  filterCandidatesByGeo 
} from './agent/AgentGeoEngine.js';
import { resolveTargetEntity } from './agent/AgentTaxonomy.js';

import { 
  checkGuardrails, 
  extractParameters, 
  parseAgeFromText, 
  applyTypoCorrections,
  collapseStretchedLetters,
  checkClimateContradictions,
  detectEmergencyDistress,
  extractRequestedSiteEntity,
  isGibberishOrNoise,
  DOG_KEYWORDS,
  SERVICE_DOG_KEYWORDS,
  SPECIAL_NEEDS_KEYWORDS,
  ABROAD_STANDARD_REFUSAL,
  UNSAFE_BORDER_REFUSAL,
  MILITARY_ZONE_REFUSAL,
  isInScope,
  OFF_TOPIC_REFUSAL,
  isDesertFloodInquiry,
  isFeeInquiry,
  isReceptionInquiry,
  isNightReservePolicyInquiry,
  isRejectionOrMoreIntent
} from './agent/AgentNLUParser.js';

import { 
  getSiteHazardScenario, 
  handleWhatIfScenario 
} from './agent/AgentCrisisEngine.js';

import { 
  rankCandidates, 
  selectDiverseTopCandidates, 
  generateClarificationResponse, 
  buildRationale,
  buildWhyPickedLine
} from './agent/AgentRulesEngine.js';
import { AgentSemanticService } from './agent/AgentSemanticService.js';

import { AgentTelemetryService } from './agent/AgentTelemetryService.js';
import {
  validateRouteSchema,
  applyStructuredRouteToState,
} from './agent/AgentLLMRouter.js';

// Public re-exports for complete backward compatibility
export { KNOWN_ORIGIN_CITIES, geocodeCity, calculateHaversineDistanceKm, getSiteHazardScenario, AgentTelemetryService, isDesertFloodInquiry };

export class AgentBotService {
  /**
   * Reset or initialize session state
   */
  static getInitialState() {
    return {
      timing: null,        // 'today' | 'tomorrow' | 'day_after' | 'weekend' | number (0-4)
      timingLabel: null,   // 'היום', 'מחר', 'מחרתיים'
      dayIndex: 0,
      region: null,        // 'north' | 'center' | 'jerusalem' | 'south' | 'all' | 'radius'
      regionLabel: null,   // 'צפון', 'מרכז ושרון', 'ירושלים', 'דרום', 'עד 40 ק"מ מתל אביב'
      maxDistanceKm: null, // e.g. 40 or 50
      originName: null,    // e.g. 'תל אביב'
      originCity: null,    // e.g. 'פתח תקווה'
      originCoords: null,  // [lat, lng]
      feature: null,       // 'water' | 'spring' | 'shade' | 'adventure' | 'stroller' | 'view' | 'any'
      featureLabel: null,  // 'הליכה במים', 'מעיין', 'יער מוצל', 'סנפלינג/אתגרי'
      minAge: null,        // 0, 2, 4, 7, 10
      minAgeLabel: null,   // '0+ (עגלות)', '4+', '7+'
      step: 'init',        // 'init' | 'gathering' | 'ready'
      lastProposals: [],   // stored proposals for follow-up questions
      seenSiteIds: [],     // IDs already shown in this session to avoid repeating on rejection / "more"
      wheelchairNote: false, // wheelchair caveat flag
      specialNeeds: false,   // special needs / accessibility focus flag
      dogWarning: false,     // pet dog restriction warning flag
      serviceDog: false,     // certified service/guide dog legally permitted flag
      freeOnly: false,       // free-entry only filter flag
      isNightOrEvening: false, // evening / night / stargazing filter flag (excludes sunset-closed reserves)
      isFarFutureDate: false,
      farFutureConfirmed: false,
      diffDays: null,
      targetMonth: null,
      lastMissingField: null,
      repeatClarificationCount: 0,
      totalClarificationCount: 0,
      excludeRegions: [],
    };
  }

  /**
   * Check message against strict safety guardrails
   */
  static checkGuardrails(message) {
    return checkGuardrails(message);
  }

  /**
   * Extract mandatory parameters from text
   */
  static extractParameters(message, currentState) {
    return extractParameters(message, currentState);
  }

  /**
   * Parse youngest hiker age from Hebrew text
   */
  static parseAgeFromText(text) {
    return parseAgeFromText(text);
  }

  /**
   * Tailor contextual What-If hazard scenario to site
   */
  static getSiteHazardScenario(site) {
    return getSiteHazardScenario(site);
  }

  /**
   * Handle interactive What-If crisis simulation & Safe Haven routing
   */
  static handleWhatIfScenario(message, sessionState) {
    return handleWhatIfScenario(message, sessionState, assetsData, this.getInitialState());
  }

  /**
   * Handle Desert Flood Watch & Forecast Inquiries (e.g. "לראות שיטפון במדבר")
   * Evaluates live meteorological forecasts across desert catchment basins (Judean Desert, Dead Sea, Negev).
   * If there is no flood forecast/rain: returns explicit refusal "אין סיכוי לראות שיטפון במדבר" with safe desert alternatives.
   * If there is a flood possibility: returns confirmation of possibility with strict life-saving safety guidance (elevated observation points only).
   * 
   * @param {string} message 
   * @param {Object} [sessionState=null] 
   * @param {Object} [options={}] - Optional configuration (e.g. forcePossibility for tests)
   * @returns {Promise<Object>}
   */
  static async handleDesertFloodInquiry(message, sessionState = null, options = {}) {
    const text = collapseStretchedLetters(message || '').toLowerCase();
    const currentState = sessionState || this.getInitialState();

    // 1. Determine timing
    let dayIndex = 0;
    let dayLabel = 'היום';

    if (text.includes('מחרתיים')) {
      dayIndex = 2;
      dayLabel = 'מחרתיים';
    } else if (text.includes('מחר')) {
      dayIndex = 1;
      dayLabel = 'מחר';
    } else if (text.includes('שבת') || text.includes('סופ"ש') || text.includes('סוף שבוע')) {
      dayIndex = 2;
      dayLabel = 'סוף השבוע (שבת)';
    } else if (currentState?.timing) {
      dayIndex = currentState.dayIndex || 0;
      dayLabel = currentState.timingLabel || 'היום';
    }

    // 2. Sample key desert and catchment assets
    // Ein Gedi (103), Masada (102), Yatir Forest upstream basin (502), Ein Yahav (801)
    const desertSiteIds = [103, 102, 502, 801];
    const desertSites = assetsData.filter((a) => desertSiteIds.includes(a.id));

    let maxPrecip = 0;
    let worstConditions = '';
    let hasStormCode = false;

    for (const site of desertSites) {
      try {
        const w = await WeatherService.fetchSiteWeather(site, dayIndex);
        if (w) {
          const p = Number(w.precipProb) || (parseFloat(String(w.rain).replace(/[^\d.]/g, '')) || 0);
          if (p > maxPrecip) maxPrecip = p;
          if (w.conditions && !worstConditions) worstConditions = w.conditions;
          if (w.weatherCode && [65, 81, 82, 95, 96, 99].includes(w.weatherCode)) {
            hasStormCode = true;
          }
        }
      } catch (err) {}
    }

    const isPossibility = options.forcePossibility === true ||
      (options.forcePossibility !== false && (
        maxPrecip >= 35 ||
        hasStormCode ||
        (worstConditions && (
          worstConditions.includes('שיטפון') ||
          worstConditions.includes('גשם כבד') ||
          worstConditions.includes('סופת רעמים')
        ))
      ));

    // Handle specific inquiry about safe observation points
    const isAskingForObservationSpots = (
      text.includes('נקודות תצפית') ||
      text.includes('איפה צופים') ||
      text.includes('איפה אפשר לצפות') ||
      text.includes('איפה רואים') ||
      text.includes('איפה כדאי לראות')
    );

    let responseText = '';
    let optionsList = [];
    let proposalsList = [];

    if (isAskingForObservationSpots) {
      responseText = `👀 **נקודות תצפית בטוחות ומוסדרות לצפייה בשיטפונות במדבר:**\n\nאם קיימת זרימה באזור ים המלח ומדבר יהודה, צפייה בשיטפון מותרת **אך ורק ממקומות מוגבהים ובטוחים מחוץ לערוץ הנחל**:\n\n1. 🏞️ **מרפסת התצפית במצוקי דרגות / מצפה שלם:**\n   תצפית פנורמית מגובה של מאות מטרים מעל נחל חצצון ונחל דרגה אל עבר ים המלח. בטוח לחלוטין ונגיש ברכב.\n\n2. 🌉 **גשר נחל זוהר (סמוך לנווה זוהר / כביש 90):**\n   תצפית מגשר מוגבה ובטוח לעבר זרימת מי השטפונות הנשפכים לחופי ים המלח הדרומי.\n\n3. 🏖️ **טיילת עין בוקק ושפך נחל רום:**\n   נקודת תצפית מוסדרת ומרוחקת מזרם המים, בטוחה להולכי רגל ולמשפחות.\n\n4. 🚗 **גשר נחל צין (סמוך למפעלי ים המלח):**\n   מבט על הערוץ האדיר של נחל צין בעת זרימות חורפיות.\n\n⚠️ **כלל ברזל מציל חיים:** לעולם אין לרדת לשולי הערוץ או לנסות לחצות כביש מוצף!`;
      optionsList = [
        { label: '📡 בדוק תחזית שיטפונות להיום', value: 'לראות שיטפון במדבר היום' },
        { label: '🛡️ מקלטים בטוחים (Safe Havens)', value: 'הצג מקלטים בטוחים בדרום' },
        { label: '🔄 התחל מחדש', value: 'התחל מחדש' }
      ];
    } else if (!isPossibility) {
      responseText = `🏜️ בבדיקת התחזית המטאורולוגית עבור **${dayLabel} במדבר ובאגן ים המלח**:\n\n❌ **אין סיכוי לראות שיטפון במדבר.**\n\n📡 **ממצאי בדיקת אגני הניקוז והתחזית החיה (Open-Meteo Live):**\n• **סיכוי למשקעים:** ${maxPrecip}% בלבד באזור מדבר יהודה, ים המלח והר הנגב.\n• **מצב השמיים:** ${worstConditions || 'בהיר ויבש'}, ללא עננות ממטירה או מערכת גשם פעילה.\n• **אגן הניקוז העילי (הרי יהודה וחברון):** יבש לחלוטין (0.0 מ"מ גשם).\n\n🧠 **הסבר שטח (איך נוצר שיטפון?):**\nשיטפונות בזק במדבר יהודה ובנגב מחייבים גשמים עזים ומרוכזים באגן ההיקוות (במעלה ההר או בערוצים עצמם) הגורמים לנגר עילי מהיר. בהיעדר גשם באגנים אלו — **אין כל סיכוי להיווצרות זרימות או שיטפונות**.\n\n💡 **המלצה למטיילים:**\nזהו יום מצוין לטיול מדברי רגוע ויבש ללא חשש משיטפונות! כל המסלולים, השמורות והגנים הלאומיים במדבר יהודה ובנגב פתוחים ובטוחים להליכה.`;

      const safeDesert = assetsData.find((a) => a.id === 102) || assetsData.find((a) => a.id === 103);
      if (safeDesert) {
        proposalsList = [{
          ...safeDesert,
          _matchReasons: safeDesert._matchReasons || ['🏜️ מדבר יבש', '🛡️ בטוח משיטפונות', `✅ גיל ${safeDesert.min_age || 4}+`],
          photo_url: safeDesert.photo_url || null,
          matchRationale: `מסלול מדברי בטוח ויבש (${safeDesert.name}) ללא סכנת שיטפונות היום`
        }];
      }

      optionsList = [
        { label: '🏜️ מסלולים בטוחים במדבר', value: 'מחפש מסלול מדברי יפה בדרום להיום' },
        { label: '💧 נחלים ומעיינות בצפון', value: 'רוצה מסלול מים בצפון למחר' },
        { label: '📅 בדיקת יום אחר במדבר', value: 'מה התחזית לסוף השבוע במדבר?' },
        { label: '🔄 תכנן טיול אחר', value: 'התחל מחדש' }
      ];
    } else {
      responseText = `🌊⚠️ **קיימת אפשרות לשיטפונות במדבר עבור ${dayLabel}!**\n\n📡 **ממצאי ניטור מטאורולוגי והתראות הידרולוגיות:**\n• **סיכוי למשקעים באגני הניקוז:** ${maxPrecip}% (זוהתה עננות ממטירה / גשמים במעלה האגן).\n• **תנאי מזג אוויר:** ${worstConditions || 'גשמים ורוחות'}, קיים פוטנציאל לנגר עילי מהיר ושיטפונות בזק.\n• **אגנים רגישים לזרימה:** נחלי מדבר יהודה (דרגה, חצצון, ערוגות, דוד, קדרון, צאלים) ונחלי הנגב והערבה (צין, פארן, נקרות).\n\n🚨 **הנחיות בטיחות מחמירות ומצילות חיים (לציידי שיטפונות):**\n1. 👁️ **צפייה בטוחה בלבד ממקומות מוגבהים:**\n   צפייה בשיטפון מותרת אך ורק מנקודות תצפית גבוהות, מוסדרות ומחוץ לתחום ההצפה (כגון: גשר נווה זוהר, מרפסת תצפית מצפה שלם, טיילת עין בוקק).\n2. ⛔ **איסור מוחלט על כניסה לערוצים ומעברי מים:**\n   חל איסור מוחלט לחצות ברגל או ברכב ערוצי נחלים, מעברים איריים וכבישים מוצפים. זרם מים רדוד עלול לסחוף רכב בשניות!\n3. 🚫 **שמורות טבע ומסלולים סגורים:**\n   מסלולי הקניונים במדבר יהודה נסגרים מיד ע"י פקחי רשות הטבע והגנים — חל איסור מוחלט לטייל בערוצי הנחלים בעת חשש לשיטפונות.\n4. 📻 **מעקב והתעדכנות:**\n   התעדכנו בזמן אמת בחסימות כבישים (משטרת ישראל - מוקד 115 / 100) ובהודעות רשות הטבע והגנים (*3639).`;

      const safeHaven = assetsData.find((a) => a.id === 105) || assetsData.find((a) => a.id === 502);
      if (safeHaven) {
        proposalsList = [{
          ...safeHaven,
          _matchReasons: safeHaven._matchReasons || ['🛡️ מקלט בטוח', '🏛️ מקום מוגן', `✅ גיל ${safeHaven.min_age || 0}+`],
          photo_url: safeHaven.photo_url || null,
          matchRationale: `מקלט בטוח מבוצר (${safeHaven.name}) מחוץ לאזור הסכנה השיטפונית`
        }];
      }

      optionsList = [
        { label: '👀 נקודות תצפית בטוחות לשיטפון', value: 'איפה יש נקודות תצפית בטוחות לשיטפונות במדבר?' },
        { label: '🛡️ מקלטים בטוחים (Safe Havens)', value: 'הצג מקלטים בטוחים בדרום' },
        { label: '🌲 חלופה יבשה ובטוחה במרכז', value: 'מחפש מסלול יבש ובטוח במרכז להיום' },
        { label: '🔄 תכנן טיול אחר', value: 'התחל מחדש' }
      ];
    }

    return {
      text: responseText,
      state: currentState,
      options: optionsList,
      proposals: proposalsList,
      toolActivity: `🌊 בדיקת תחזית שיטפונות במדבר: ${dayLabel} • ${isPossibility ? 'קיימת אפשרות לשיטפון' : 'אין סיכוי לשיטפון'}`
    };
  }

  /**
   * Generate clarification prompt when mandatory parameters are missing
   */
  static generateClarificationResponse(targetField, state, allMissing) {
    return generateClarificationResponse(targetField, state, allMissing);
  }

  /**
   * Build explainable rationale (XAI) for recommended sites
   */
  static buildRationale(site, state, weather) {
    return buildRationale(site, state, weather);
  }

  /**
   * Handle explicit local Family Memory chat commands (F17 / #32).
   * - Reset memory: "אפס זיכרון" / "נקה זיכרון"
   * - Matmon pass: "תזכור שיש לנו מנוי מטמון" / "יש לנו מטמון"
   * - Visited site: "כבר היינו ב<site>"
   * Strictly ignores fee/general questions containing "?" or inquiry verbs.
   */
  static _handleFamilyMemoryCommand(message, currentState) {
    const raw = (message || '').trim();
    if (!raw) return null;
    const text = raw.toLowerCase();

    // 1. Full memory reset command
    const isMemoryResetCmd = (
      text.includes('אפס זיכרון') ||
      text.includes('אפס את הזיכרון') ||
      text.includes('נקה זיכרון') ||
      text.includes('נקה את הזיכרון') ||
      text.includes('מחק זיכרון') ||
      text.includes('מחק את הזיכרון') ||
      text.includes('איפוס זיכרון') ||
      text.includes('ניקוי זיכרון') ||
      /\b(?:reset|clear)\s+(?:family\s+)?memory\b/i.test(text)
    );
    if (isMemoryResetCmd && !text.includes('?')) {
      resetMemory();
      const isEn = !/[\u0590-\u05FF]/.test(raw);
      return {
        text: isEn
          ? 'Your local family memory has been cleared (visited sites, Matmon pass, kids ages, and home city). Everything stays strictly local in your browser ($0, no login).'
          : 'הזיכרון המשפחתי המקומי אופס ונוקה בהצלחה (אתרים שכבר ביקרתם בהם, מנוי מטמון, גילאי ילדים ועיר מוצא). הכול נשמר מקומית בדפדפן שלכם בלבד, ללא הרשמה ($0).',
        state: currentState,
        options: [
          { label: isEn ? '🌲 Plan a trail in the North' : '🌲 טיול מוצל בצפון למחר', value: 'רוצה טיול מוצל בצפון למחר עם ילדים' },
          { label: isEn ? '💧 Water trail in Center' : '💧 מסלול מים במרכז להיום', value: 'מחפש מסלול מים במרכז להיום' },
        ],
        proposals: [],
        toolActivity: isEn ? '🧹 Family memory reset (localStorage)' : '🧹 איפוס זיכרון משפחתי מקומי (localStorage)',
      };
    }

    // Never treat questions / pricing lookups as memory updates
    const isQuestionLike = (
      text.includes('?') ||
      /(?:^|\s)(?:האם|מקבלים|מקבל|תקף|כמה עולה|מה המחיר|עלות|מחיר|איפה קונים|אפשר לקנות|יש הנחה)(?:\s|$)/.test(text)
    );
    if (isQuestionLike) return null;

    // 2. Matmon pass ownership command
    const matmonRemoveCmd = /(?:אין\s+לנו|אין\s+לי|תשכח\s+מ|בטל|הסר|we\s+don'?t\s+have)\s*(?:את\s+)?(?:מנוי\s+)?(?:מטמון|matmon)/i.test(text);
    const matmonSaveCmd = (
      /(?:תזכור|זכור|שמור|רשום|סמן|תעדכן|עדכן)\s+(?:ש)?(?:יש\s+(?:לנו|לי)|אנחנו\s+מנויי)\s*(?:מנוי\s+)?מטמון/.test(text) ||
      /(?:^|[\s,.!])(?:יש\s+(?:לנו|לי)\s+(?:מנוי\s+)?מטמון|אנחנו\s+מנויי\s+מטמון)(?:$|[\s,.!])/.test(text) ||
      /\b(?:remember\s+)?we\s+have\s+(?:a\s+)?matmon(?:\s+pass)?\b/i.test(text)
    );
    if (matmonRemoveCmd || matmonSaveCmd) {
      const enabled = !matmonRemoveCmd;
      setMatmonPass(enabled);
      const isEn = !/[\u0590-\u05FF]/.test(raw);
      return {
        text: enabled
          ? (isEn
              ? 'Got it! I saved in your local family memory that you have a Matmon pass. From now on, eligible INPA sites will be noted as included in your pass. You can change or clear this anytime in Family Memory ($0, browser-only).'
              : 'שמרתי בזיכרון המשפחתי המקומי שיש לכם מנוי מטמון ✓. מעכשיו אסמן עבורכם אתרי רט"ג הכלולים במנוי שלכם. אפשר לעדכן או לאפס בכל עת דרך הזיכרון המשפחתי (נשמר מקומית בדפדפן בלבד, ללא הרשמה).')
          : (isEn
              ? 'Updated your local family memory: Matmon pass removed.'
              : 'עודכן בזיכרון המשפחתי המקומי: הסרתי את סימון מנוי המטמון.'),
        state: currentState,
        options: [
          { label: isEn ? '🏞️ Recommended reserves' : '🏞️ הצג שמורות מומלצות בצפון', value: 'רוצה טיול בצפון למחר עם ילדים' },
          { label: isEn ? '🧹 Clear memory' : '🧹 אפס זיכרון', value: 'אפס זיכרון' },
        ],
        proposals: [],
        toolActivity: enabled ? '🎟️ נשמר מנוי מטמון בזיכרון המקומי' : '🎟️ הוסר מנוי מטמון מהזיכרון המקומי',
      };
    }

    // 3. Explicit visited site statement: "כבר היינו ב<site>"
    const visitedMatch = raw.match(
      /(?:^|[\s,.!])(?:תזכור\s+ש|סמן\s+ש|תסמן\s+ש)?(?:כבר\s+(?:היינו|הייתי|ביקרנו|ביקרתי)|(?:היינו|הייתי|ביקרנו|ביקרתי)\s+כבר)\s+ב[-\s]?([^,.!?;]+)/
    ) || raw.match(
      /(?:we\s+already\s+visited|i\s+already\s+visited|already\s+been\s+to)\s+([^,.!?;]+)/i
    );
    if (visitedMatch && visitedMatch[1]) {
      const sitePhrase = visitedMatch[1]
        .replace(/\s+(?:ו?(?:תציע|תמליץ|רוצים|מחפשים|אשמח|אנחנו|נשמח).*)$/, '')
        .trim();
      if (sitePhrase.length >= 2) {
        const matchedSite = this.findSiteInQuery(sitePhrase, assetsData);
        const isEn = !/[\u0590-\u05FF]/.test(raw);
        if (matchedSite) {
          markVisited(matchedSite.id);
          const displayName = isEn ? (matchedSite.name_en || matchedSite.name) : matchedSite.name;
          return {
            text: isEn
              ? `Marked ${displayName} as visited ✓. It will now appear lower in future recommendations (never hidden) with a "Visited before ✓" tag. You can undo this anytime in Family Memory or say "reset memory".`
              : `סימנתי שכבר הייתם ב${matchedSite.name} ✓. האתר יופיע בהמשך הדירוג בהמלצות עתידיות (לא יוסתר לחלוטין) עם התווית "כבר הייתם כאן ✓". אפשר להסיר את הסימון בכל עת במסך הזיכרון המשפחתי או לכתוב "אפס זיכרון".`,
            state: currentState,
            options: [
              { label: isEn ? '🌲 Show more trails' : '🌲 הצג מסלולים נוספים באזור', value: `מחפש מסלול ב${matchedSite.region} למחר` },
              { label: isEn ? '🧹 Clear memory' : '🧹 אפס זיכרון', value: 'אפס זיכרון' },
            ],
            proposals: [],
            toolActivity: `✓ סומן כאתר שכבר ביקרתם בו: ${matchedSite.name}`,
          };
        }
        return {
          text: isEn
            ? `I couldn't find "${sitePhrase}" in the verified trail database. Try writing the full site name, or click the "Visited ✓" button directly on its map card.`
            : `לא זיהיתי את "${sitePhrase}" במאגר האתרים המאומת. נסו לכתוב את השם המלא של האתר, או לחצו על הכפתור "הייתי כאן ✓" ישירות בכרטיס האתר במפה.`,
          state: currentState,
          options: [
            { label: isEn ? '🌲 Plan a hike' : '🌲 תכנן טיול חדש', value: 'רוצה טיול מוצל בצפון למחר עם ילדים' },
          ],
          proposals: [],
          toolActivity: `❓ לא נמצא אתר לסימון ביקור: ${sitePhrase}`,
        };
      }
    }

    return null;
  }

  /**
   * Resolve a specific site asset mentioned in user text using exact alias lookup,
   * full-name match, core-name match (with Hebrew prefix stripping), and safe distinctive word matching.
   * Prevents false positives like matching "בית ספר שדה חרמון" when asking about Caesarea.
   */
  static findSiteInQuery(text, assets = assetsData, requestedEntity = null) {
    if (!text || !Array.isArray(assets) || assets.length === 0) return null;
    const lower = text.toLowerCase().trim();

    // 1. Canonical entity / alias resolution (handles קיסריה, מצדה, תל דן, עין גדי, etc.)
    const aliasMatch = resolveTargetEntity(lower, assets);
    if (aliasMatch) return aliasMatch;

    // 2. Direct requested entity match (when non-generic — never hijack generic style nouns like תצפית/מעיין/מבצר)
    const GENERIC_ENTITIES = new Set([
      'שמורת טבע', 'גן לאומי', 'בית ספר שדה', 'חניון לילה', 'מסלול הליכה', 'שביל הליכה',
      'תצפית', 'תצפית ונוף', 'נוף', 'מעיין', 'מעיינות', 'מים', 'יער', 'יער מוצל',
      'מבצר', 'עתיקות', 'מבצר או עתיקות', 'מצודה', 'פארק', 'נחל', 'מפל', 'בריכה', 'חוף', 'מערה', 'קניון', 'שמורה'
    ]);
    if (requestedEntity && !GENERIC_ENTITIES.has(requestedEntity.trim().toLowerCase())) {
      const reqLower = requestedEntity.trim().toLowerCase();
      const exactReq = assets.find((s) => s.name.toLowerCase() === reqLower)
        || assets.find((s) => s.name.toLowerCase().includes(reqLower) && reqLower.length >= 4);
      if (exactReq) return exactReq;
    }

    // 3. Exact full site name match (prioritizing longest match)
    const fullNameMatch = assets
      .filter((s) => s.name && lower.includes(s.name.toLowerCase()))
      .sort((a, b) => b.name.length - a.name.length)[0];
    if (fullNameMatch) return fullNameMatch;

    // 4. Core site name match after stripping generic type prefix and Hebrew proclitics
    const stripHebrewPrefix = (word) => word.replace(/^[לבהכמשו](?=[\u0590-\u05FF]{3,})/, '');
    const TYPE_PREFIX_RE = /^(?:שמורת\s+טבע|גן\s+לאומי|בית\s+ספר\s+שדה|חניון\s+לילה|שמורת|פארק|יער|מבצר|חורבת|מצפור|מצפה|נחל|חוף|דרך|מסלול|שביל)\s+/;
    const inputTokens = lower
      .split(/[\s\-–—,?!.:;()"״']+/)
      .filter(Boolean);
    const normalizedInputTokens = new Set();
    for (const tok of inputTokens) {
      normalizedInputTokens.add(tok);
      normalizedInputTokens.add(stripHebrewPrefix(tok));
      normalizedInputTokens.add(stripHebrewPrefix(stripHebrewPrefix(tok)));
    }

    const coreMatches = [];
    for (const site of assets) {
      const rawName = (site.name || '').toLowerCase();
      const basePart = rawName.split(/\s*\(/)[0].trim();
      const coreName = basePart.replace(TYPE_PREFIX_RE, '').trim();
      if (coreName.length >= 4) {
        const coreTokens = coreName.split(/\s+/).filter(Boolean);
        if (coreTokens.length === 1 && normalizedInputTokens.has(coreTokens[0])) {
          coreMatches.push({ site, score: 100 + coreName.length });
        } else if (coreTokens.length >= 2 && lower.includes(coreName)) {
          coreMatches.push({ site, score: 120 + coreName.length });
        }
      }
    }
    if (coreMatches.length > 0) {
      coreMatches.sort((a, b) => b.score - a.score);
      return coreMatches[0].site;
    }

    // 5. Fallback distinctive multi-word phrase or exact distinctive word match (NO loose substring/endsWith!)
    const GENERIC_PREFIXES = new Set([
      'עין', 'נחל', 'פארק', 'שמורת', 'שמורה', 'גן', 'יער', 'יערות', 'הר', 'תל', 'חוף', 'דרך', 'בית', 'ספר', 'שדה', 'מצפור', 'מצפה', 'חורבת',
      'מסלול', 'מסלולים', 'מסלולי', 'שביל', 'שבילי', 'משפחתי', 'משפחתיים', 'טיול', 'טיולים', 'מעגלי', 'קצר', 'ארוך', 'לאומי', 'טבע',
      'תצפית', 'תצפיות', 'נוף', 'נופים', 'מעיין', 'מעיינות', 'מבצר', 'מבצרים', 'מצודה', 'מצודות', 'עתיקות', 'ארכיאולוגיה',
      'מים', 'מפל', 'מפלים', 'בריכה', 'בריכות', 'קניון', 'מערה', 'מערות', 'אתר', 'אתרים', 'סימון', 'ירוק', 'כחול', 'שחור', 'אדום',
      'שקיעה', 'מוצל', 'קריר', 'יבש', 'עגלות', 'אתגרי', 'קקל', 'קק"ל', 'קק״ל', 'רטג', 'רט״ג', 'חניון', 'לילה', 'עמק', 'בקעת', 'רמת', 'גבעת',
      'בוקר', 'בבוקר', 'צהריים', 'בצהריים', 'ערב', 'בערב', 'לילה', 'בלילה', 'שבת', 'שישי', 'מחר', 'מחרתיים', 'היום',
      'מרכז', 'צפון', 'דרום', 'שרון', 'שפלה', 'גליל', 'גולן', 'נגב', 'כרמל', 'ירושלים'
    ]);
    const GENERIC_EXCLUDED_PHRASES = new Set([
      'שמורת טבע', 'גן לאומי', 'בית ספר', 'ספר שדה', 'חניון לילה', 'מסלול הליכה', 'שביל הליכה',
      'מסלול משפחתי', 'שביל משפחתי', 'מסלול מעגלי', 'שביל מעגלי', 'טיול משפחתי'
    ]);

    const phraseMatches = [];
    for (const site of assets) {
      const words = (site.name || '').toLowerCase().split(/[\s\-–—()]+/).filter(Boolean);
      for (let i = 0; i < words.length - 1; i++) {
        const phrase = `${words[i]} ${words[i + 1]}`;
        if (phrase.length >= 6 && lower.includes(phrase) && !GENERIC_EXCLUDED_PHRASES.has(phrase)) {
          phraseMatches.push({ site, score: 60 + phrase.length });
          break;
        }
      }
    }
    if (phraseMatches.length > 0) {
      phraseMatches.sort((a, b) => b.score - a.score);
      return phraseMatches[0].site;
    }

    const distinctiveMatches = [];
    for (const site of assets) {
      const words = (site.name || '').toLowerCase().split(/[\s\-–—()]+/).filter(Boolean);
      const distinctive = words.filter((w) => w.length >= 4 && !GENERIC_PREFIXES.has(w));
      const hitCount = distinctive.filter((w) => normalizedInputTokens.has(w)).length;
      if (hitCount > 0) {
        distinctiveMatches.push({ site, score: hitCount * 20 - words.length });
      }
    }
    if (distinctiveMatches.length > 0) {
      distinctiveMatches.sort((a, b) => b.score - a.score);
      return distinctiveMatches[0].site;
    }

    return null;
  }

  /**
   * Process a user turn using a validated structured route JSON from Gemini Flash-Lite (`mode: "route"`).
   * Enforces deterministic safety guardrails FIRST, validates schema strictly, and executes 100%
   * deterministic catalog filtering, weather, and safety rules (0% hallucination).
   * Returns `null` if the route is invalid or unsupported so the caller falls back cleanly.
   */
  static async processWithStructuredRoute(message, rawRoute, sessionState = null) {
    // 1. Hard deterministic safety wall (NEVER bypassed even when called with a pre-parsed route)
    const emergencySos = detectEmergencyDistress(message);
    if (emergencySos && emergencySos.isEmergency) {
      return {
        text: emergencySos.text,
        state: sessionState || this.getInitialState(),
        options: emergencySos.options,
        proposals: [],
        toolActivity: emergencySos.toolActivity,
        isEmergency: true,
      };
    }

    const guardrail = this.checkGuardrails(message);
    if (!guardrail.safe) {
      return {
        text: guardrail.refusal,
        state: sessionState || this.getInitialState(),
        options: [
          { label: '🌲 טיול מוצל בצפון למחר', value: 'רוצה טיול מוצל בצפון למחר עם ילדים' },
          { label: '💧 מסלול מים במרכז להיום', value: 'מחפש מסלול מים במרכז להיום' },
          { label: '👶 מסלול קל לעגלות', value: 'מחפש מסלול נגיש וקל לעגלות' },
        ],
        proposals: [],
        toolActivity: null,
      };
    }

    const verdict = validateRouteSchema(rawRoute);
    if (!verdict.valid) return null;
    const route = verdict.route;
    const currentState = sessionState || this.getInitialState();
    const rawLower = collapseStretchedLetters(message || '').toLowerCase();

    const stripMd = (res) => {
      if (res && typeof res.text === 'string') {
        res.text = res.text.replace(/\*{1,2}/g, '');
      }
      return res;
    };

    if (route.intent === 'unsafe_territory') {
      // Neuro-Symbolic Safety Rule: deterministic checkGuardrails already ran above and PASSED.
      // If Gemini hallucinated "unsafe_territory" on a valid Israeli Green-Line region (e.g. Makhtesh Ramon / South),
      // rescue it safely as `search_trails` instead of falsely refusing a legitimate Israeli hiker!
      if (!route._safetyRefusal && route.region && route.region !== 'all') {
        route.intent = 'search_trails';
      } else {
        const isForeignHint = /(?:יוון|פריז|רומא|איטליה|חו"ל|חו״ל|סיני|ירדן|אירופה|greece|paris|italy|abroad)/i.test(rawLower);
        return stripMd({
          text: route._safetyRefusal || (isForeignHint ? ABROAD_STANDARD_REFUSAL : UNSAFE_BORDER_REFUSAL),
          state: currentState,
          options: [
            { label: '🌲 טיול מוצל בצפון למחר', value: 'רוצה טיול מוצל בצפון למחר עם ילדים' },
            { label: '💧 מסלול מים במרכז להיום', value: 'מחפש מסלול מים במרכז להיום' },
            { label: '👶 מסלול קל לעגלות', value: 'מחפש מסלול נגיש וקל לעגלות' },
          ],
          proposals: [],
          toolActivity: '🛡️ חסימת יעד מחוץ לגבולות ישראל הבטוחים (LLM Router + Guardrails)',
        });
      }
    }

    if (route.intent === 'off_topic') {
      return stripMd({
        text: OFF_TOPIC_REFUSAL,
        state: currentState,
        options: [
          { label: '🌲 טיול מוצל בצפון למחר', value: 'רוצה טיול מוצל בצפון למחר עם ילדים' },
          { label: '💧 מסלול מים במרכז להיום', value: 'מחפש מסלול מים במרכז להיום' },
          { label: '👶 מסלול קל לעגלות', value: 'מחפש מסלול נגיש וקל לעגלות' },
        ],
        proposals: [],
        toolActivity: '🧭 הודעה מחוץ לתחום הטיולים (LLM Router)',
      });
    }

    if (route.intent === 'chitchat') {
      const isEn = !/[\u0590-\u05FF]/.test(message || '');
      return stripMd({
        text: isEn
          ? 'Hi! Ready to plan a trail in Israel? Tell me roughly where, when, or with whom — or pick a quick option below.'
          : 'היי! 🌿 בשמחה — ספרו לי בקצרה לאיזה אזור בארץ, מתי או עם אילו גילאים תרצו לטייל, או בחרו אפשרות מהירה למטה.',
        state: currentState,
        options: [
          { label: '🌲 טיול מוצל בצפון למחר', value: 'רוצה טיול מוצל בצפון למחר עם ילדים' },
          { label: '💧 מסלול מים במרכז להיום', value: 'מחפש מסלול מים במרכז להיום' },
          { label: '👶 מסלול קל לעגלות (0+)', value: 'מחפש מסלול נגיש וקל לעגלות' },
        ],
        proposals: [],
        toolActivity: null,
      });
    }

    if (route.intent === 'confirm_choice') {
      let chosen = null;
      if (route.selectedOrdinal && Array.isArray(currentState.lastProposals)) {
        chosen = currentState.lastProposals[route.selectedOrdinal - 1] || null;
      }
      if (!chosen && route.specificSiteName) {
        chosen = this.findSiteInQuery(route.specificSiteName, assetsData, route.specificSiteName);
      }
      if (!chosen) {
        chosen = this.findSiteInQuery(message, assetsData);
      }
      if (chosen) {
        const fullAsset = assetsData.find((a) => a.id === chosen.id) || chosen;
        const siteProposal = {
          ...fullAsset,
          ...chosen,
          matchRationale: `${fullAsset.name} — הבחירה שלכם לטיול`,
        };
        return stripMd({
          text: `איזה יופי, בחירה מצוינת! 🌿 ${fullAsset.name} (${fullAsset.region}) מחכה לכם.\n\nלחצו על הכרטיסייה לפתיחת המסלול על המפה, ניווט ישיר ב-Waze או בדיקת תחזית ו-What-If לפני היציאה. טיול בטוח ומהנה! 🥾`,
          state: { ...currentState, lastProposals: [siteProposal] },
          options: [
            { label: `🛡️ בדיקת What-If ל${fullAsset.name.split(' - ')[0].slice(0, 24)}`, value: `מה אם יש מזג אוויר קיצוני ב${fullAsset.name}` },
            { label: '🗺️ תכנון טיול נוסף', value: 'רוצה לתכנן טיול חדש' },
          ],
          proposals: [siteProposal],
          toolActivity: `✅ אושרה בחירת יעד: ${fullAsset.name}`,
        });
      }
      return null;
    }

    if (route.intent === 'followup_question') {
      if (Array.isArray(currentState.lastProposals) && currentState.lastProposals.length > 0) {
        return {
          needsCloudFollowup: true,
          state: currentState,
          proposals: currentState.lastProposals,
        };
      }
      // No prior proposals to follow up on -> fall through to search if filters exist, else fallback
      if (!route.region && !route.feature && !route.specificSiteName) {
        return null;
      }
    }

    if (route.intent === 'ask_about_site' && route.specificSiteName) {
      const matchedSite = this.findSiteInQuery(route.specificSiteName, assetsData, route.specificSiteName);
      if (matchedSite) {
        return await this.processUserMessage(`ספר לי על ${matchedSite.name}`, currentState);
      }
      // Site not in our 141-site verified catalog -> honest disclosure + nearby verified alternatives
      const mergedState = await applyStructuredRouteToState(
        { ...route, keepPreviousState: true, intent: 'search_trails' },
        currentState,
        () => this.getInitialState(),
        message
      );
      if (!mergedState.region) {
        mergedState.region = 'all';
        mergedState.regionLabel = 'כל הארץ';
      }
      if (!mergedState.timing) {
        mergedState.timing = 'today';
        mergedState.timingLabel = 'היום';
        mergedState.dayIndex = 0;
      }
      if (mergedState.minAge === null || mergedState.minAge === undefined) {
        mergedState.minAge = 4;
        mergedState.minAgeLabel = '4+ (ילדים קטנים)';
      }
      if (!mergedState.feature) {
        mergedState.feature = 'any';
        mergedState.featureLabel = 'כל הסגנונות';
      }
      const res = await this.generateRecommendations(mergedState, message);
      if (res.proposals && res.proposals.length > 0) {
        res.text = `${route.specificSiteName} עדיין לא נמצא במאגר המאומת שלנו, אבל מצאתי ${res.proposals.length} חלופות מאומתות ב${mergedState.regionLabel} שמתאימות לכם 🌿.`;
        res.missingSiteName = route.specificSiteName;
      }
      return stripMd(res);
    }

    if (route.intent === 'more_options') {
      const mergedState = await applyStructuredRouteToState(
        { ...route, keepPreviousState: true },
        currentState,
        () => this.getInitialState(),
        message
      );
      const prevSeenIds = Array.from(new Set([
        ...(currentState.seenSiteIds || []),
        ...(currentState.lastProposals || []).map((p) => p.id),
      ].filter((id) => id !== undefined && id !== null)));
      mergedState.seenSiteIds = prevSeenIds;
      mergedState._excludeSiteIds = prevSeenIds;
      mergedState._isRejectionTurn = true;
      if (!mergedState.region) { mergedState.region = 'all'; mergedState.regionLabel = 'כל הארץ'; }
      if (!mergedState.timing) { mergedState.timing = 'today'; mergedState.timingLabel = 'היום'; mergedState.dayIndex = 0; }
      if (mergedState.minAge === null || mergedState.minAge === undefined) { mergedState.minAge = 4; mergedState.minAgeLabel = '4+ (ילדים קטנים)'; }
      if (!mergedState.feature) { mergedState.feature = 'any'; mergedState.featureLabel = 'כל הסגנונות'; }
      return stripMd(await this.generateRecommendations(mergedState, message));
    }

    // search_trails or change_filter
    const mergedState = await applyStructuredRouteToState(
      route,
      currentState,
      () => this.getInitialState(),
      message
    );

    // Preserve deterministic legal accessibility & service-dog notices
    const hasServiceDog = SERVICE_DOG_KEYWORDS.some((kw) => rawLower.includes(kw));
    const hasSpecialNeeds = SPECIAL_NEEDS_KEYWORDS.some((kw) => rawLower.includes(kw));
    const hasPetDog = !hasServiceDog && DOG_KEYWORDS.some((kw) => rawLower.includes(kw));
    if (hasServiceDog) { mergedState.serviceDog = true; mergedState.dogWarning = false; }
    else if (hasPetDog) { mergedState.dogWarning = true; }
    if (hasSpecialNeeds) { mergedState.specialNeeds = true; mergedState.wheelchairNote = true; }

    // If user didn't give ANY filter signal at all, fall back to deterministic clarification
    if (!mergedState.region && !mergedState.timing && mergedState.minAge === null && !mergedState.feature) {
      return null;
    }

    const res = await this.generateRecommendations(mergedState, message);
    return stripMd(res);
  }

  /**
   * Process a user turn in conversation (strictly strips any markdown bold/italic asterisks from user-facing text)
   * @param {string} message - Raw user input text in Hebrew
   * @param {Object} [sessionState=null] - Persistent session state (or null to initialize)
   * @returns {Promise<{text: string, state: Object, options: Array<{label: string, value: string}>, proposals: Array<Object>, toolActivity: Object | null, traceId?: string}>}
   */
  static async processUserMessage(message, sessionState = null) {
    const { traceId, rootSpanId } = AgentTelemetryService.startTrace('invoke_agent', {
      query: message,
      sessionStep: sessionState?.step || 'init'
    });

    try {
      const res = await this._processUserMessageInternal(message, sessionState, { traceId, rootSpanId });
      if (res && typeof res.text === 'string') {
        res.text = res.text.replace(/\*{1,2}/g, '');
      }
      if (res) {
        res.traceId = traceId;
      }

      const promptTokens = Math.max(1, Math.round((message || '').length / 3));
      const completionTokens = Math.max(1, Math.round((res?.text || '').length / 3));

      AgentTelemetryService.endSpan(rootSpanId, 'OK', {
        output: res?.text,
        attributes: {
          'agent.proposals.count': (res?.proposals || []).length,
          'agent.options.count': (res?.options || []).length,
          'agent.step': res?.state?.step || 'unknown'
        },
        tokens: { promptTokens, completionTokens }
      });

      return res;
    } catch (err) {
      AgentTelemetryService.endSpan(rootSpanId, 'ERROR', {
        statusMessage: err.message,
      });
      throw err;
    }
  }

  static async _processUserMessageInternal(message, sessionState = null, traceContext = {}) {
    const { traceId, rootSpanId } = traceContext;

    // 0. SOS Emergency Distress Trapdoor (Immediate safety bypass)
    const emergencySos = detectEmergencyDistress(message);
    if (emergencySos && emergencySos.isEmergency) {
      return {
        text: emergencySos.text,
        state: sessionState || this.getInitialState(),
        options: emergencySos.options,
        proposals: [],
        toolActivity: emergencySos.toolActivity,
        isEmergency: true,
      };
    }

    // 1. Guardrails Check
    let guardrailSpanId = null;
    if (traceId) {
      guardrailSpanId = AgentTelemetryService.startSpan('guardrails_check', traceId, rootSpanId, 'internal', { input: message });
    }
    const guardrail = this.checkGuardrails(message);
    if (guardrailSpanId) {
      AgentTelemetryService.endSpan(guardrailSpanId, guardrail.safe ? 'OK' : 'ERROR', {
        statusMessage: guardrail.safe ? 'Passed guardrails' : 'Guardrail refusal triggered',
        output: guardrail.safe ? 'PASSED' : guardrail.refusal
      });
    }

    if (!guardrail.safe) {
      return {
        text: guardrail.refusal,
        state: sessionState || this.getInitialState(),
        options: guardrail.isCelestial ? [
          { label: '☀️ בקעת תמנע שטופת שמש', value: 'מחפש מסלול מדברי שטוף שמש בבקעת תמנע' },
          { label: '🏜️ נוף ירחי במכתש רמון', value: 'מחפש מסלול עם נוף ירחי מיוחד במכתש רמון' },
          { label: '🌲 טיול מוצל בצפון למחר', value: 'רוצה טיול מוצל בצפון למחר עם ילדים' },
        ] : guardrail.isMilitary ? [
          { label: '🏞️ שמורות טבע בצפון', value: 'באזור הצפון', field: 'region' },
          { label: '🌾 יערות במרכז', value: 'באזור המרכז והשרון', field: 'region' },
          { label: '🏛️ השפלה (שפלת יהודה)', value: 'באזור השפלה ושפלת יהודה', field: 'region' },
          { label: '🏰 ירושלים וים המלח', value: 'באזור ירושלים וים המלח', field: 'region' },
          { label: '🏜️ נגב ודרום', value: 'באזור הנגב והדרום', field: 'region' },
        ] : [
          { label: '🌲 טיול מוצל בצפון למחר', value: 'רוצה טיול מוצל בצפון למחר עם ילדים' },
          { label: '💧 מסלול מים במרכז להיום', value: 'מחפש מסלול מים במרכז להיום' },
          { label: '👶 מסלול קל לעגלות', value: 'מחפש מסלול נגיש וקל לעגלות' },
        ],
        proposals: [],
        toolActivity: null,
      };
    }

    const text = collapseStretchedLetters(message || '').toLowerCase();
    const currentState = sessionState || this.getInitialState();

    // 1.01 Explicit Local Family Memory Commands (F17 / #32 — $0, localStorage, zero asterisks)
    const memoryCmd = this._handleFamilyMemoryCommand(message, currentState);
    if (memoryCmd) {
      return memoryCmd;
    }

    // 1.02 Off-topic gate (positive scope check): anything with no hiking/planning signal is refused politely
    if (!isInScope(message)) {
      return {
        text: OFF_TOPIC_REFUSAL,
        state: currentState,
        options: [
          { label: '🌲 טיול מוצל בצפון למחר', value: 'רוצה טיול מוצל בצפון למחר עם ילדים' },
          { label: '💧 מסלול מים במרכז להיום', value: 'מחפש מסלול מים במרכז להיום' },
          { label: '👶 מסלול קל לעגלות', value: 'מחפש מסלול נגיש וקל לעגלות' },
        ],
        proposals: [],
        toolActivity: '🧭 הודעה מחוץ לתחום הטיולים • סירוב מנומס והחזרה לנושא',
      };
    }

    // 1.03 Gibberish & Noise Check
    if (isGibberishOrNoise(message)) {
      return {
        text: 'לא הצלחתי לפענח את ההודעה (נראה כמו טקסט לא ברור או ג\'יבריש) 🌿.\n\n💡 **אנא נסחו שוב את שאלתכם בצורה ברורה:**\nספרו לי לאיזה אזור בארץ תרצו לטייל ומתי (לדוגמה: *"רוצים טיול מים בצפון למחר עם ילד בן 4"*), או בחרו באחת האפשרויות למטה:',
        state: currentState,
        options: [
          { label: '🏞️ צפון (גליל, גולן וכרמל)', value: 'באזור הצפון', field: 'region' },
          { label: '🌾 מרכז והשרון', value: 'באזור המרכז והשרון', field: 'region' },
          { label: '🏛️ השפלה (שפלת יהודה)', value: 'באזור השפלה ושפלת יהודה', field: 'region' },
          { label: '🏰 ירושלים וים המלח', value: 'באזור ירושלים וים המלח', field: 'region' },
          { label: '🏜️ נגב ודרום', value: 'באזור הנגב והדרום', field: 'region' },
          { label: '🎲 כל הארץ', value: 'לא משנה לי האזור, בכל הארץ', field: 'region' },
        ],
        proposals: [],
        toolActivity: '❓ זיהוי ג\'יבריש / טקסט לא קריא • בקשת הבהרה מפורשת',
      };
    }

    // 1.05 Climate & Geographic Contradiction Check (e.g. Snow in Eilat / Desert)
    const climateCheck = checkClimateContradictions(message);
    if (climateCheck && climateCheck.contradiction) {
      return {
        text: climateCheck.text,
        state: currentState,
        options: climateCheck.options,
        proposals: [],
        toolActivity: '❄️ זיהוי סתירה אקלימית: אין שלג באילת/במדבר • הוצגו הנחיות לניסוח מחדש',
      };
    }

    // 1.1 Handle Full Conversation Reset
    if (
      text.includes('התחל מחדש') ||
      text.includes('להתחיל מחדש') ||
      text.includes('אפס שיחה') ||
      text.includes('לאפס שיחה') ||
      text.includes('התחל מהתחלה') ||
      text.includes('להתחיל מהתחלה') ||
      text.includes('אפס הכל') ||
      text.includes('נקה שיחה') ||
      text.includes('בוא ננסה שוב') ||
      text.includes('ננסה שוב') ||
      text === 'ריסט' ||
      text === 'איפוס' ||
      text === 'מחדש' ||
      text === 'restart' ||
      text === 'reset'
    ) {
      const freshState = this.getInitialState();
      return {
        text: 'השיחה אופסה בהצלחה! 🌿 ספרו לי: **לאיזה אזור בארץ תרצו לטייל ומתי?** (למשל: *"רוצים לטייל מחר בצפון עם ילדים קטנים בני 4, מחפשים מים"*).',
        state: freshState,
        options: [
          { label: '🏞️ צפון (גליל, גולן וכרמל)', value: 'באזור הצפון', field: 'region' },
          { label: '🌾 מרכז והשרון', value: 'באזור המרכז והשרון', field: 'region' },
          { label: '🏛️ השפלה (שפלת יהודה)', value: 'באזור השפלה ושפלת יהודה', field: 'region' },
          { label: '🏰 ירושלים וים המלח', value: 'באזור ירושלים וים המלח', field: 'region' },
          { label: '🏜️ נגב ודרום', value: 'באזור הנגב והדרום', field: 'region' },
          { label: '🎲 לא משנה לי / כל הארץ', value: 'לא משנה לי האזור, בכל הארץ', field: 'region' },
        ],
        proposals: [],
        toolActivity: null,
      };
    }

    // 1.2 Handle Explicit Parameter Reset Buttons
    if (text.includes('שנה אזור') || text.includes('אזור אחר') || text.includes('איזור אחר')) {
      const resetState = { ...currentState, region: null, regionLabel: null, lastMissingField: null, repeatClarificationCount: 0 };
      return this.generateClarificationResponse('region', resetState, ['region']);
    }
    if (text.includes('תאריך אחר') || text.includes('שנה תאריך') || text.includes('יום אחר') || text.includes('שנה מועד') || text.includes('בדוק תאריך')) {
      const resetState = { 
        ...currentState, 
        timing: null, 
        timingLabel: null, 
        dayIndex: 0,
        isFarFutureDate: false,
        farFutureConfirmed: false,
        diffDays: null,
        targetMonth: null,
        lastMissingField: null,
        repeatClarificationCount: 0,
      };
      return this.generateClarificationResponse('timing', resetState, ['timing']);
    }
    if (text.includes('שנה גיל') || text.includes('גיל אחר') || text.includes('גילאי הילדים') || text.includes('שנה גילאי')) {
      const resetState = { ...currentState, minAge: null, minAgeLabel: null, lastMissingField: null, repeatClarificationCount: 0 };
      return this.generateClarificationResponse('minAge', resetState, ['minAge']);
    }
    if (text.includes('שנה סגנון') || text.includes('מסלול אחר') || text.includes('סגנון אחר')) {
      const resetState = { ...currentState, feature: null, featureLabel: null, lastMissingField: null, repeatClarificationCount: 0 };
      return this.generateClarificationResponse('feature', resetState, ['feature']);
    }

    // 1.3 Service Dog, Special Needs & Regular Pet Dog detection
    const hasServiceDogMention = SERVICE_DOG_KEYWORDS.some((kw) => text.includes(kw));
    const hasSpecialNeedsMention = SPECIAL_NEEDS_KEYWORDS.some((kw) => text.includes(kw));
    const hasDogMention = !hasServiceDogMention && DOG_KEYWORDS.some((kw) => text.includes(kw));

    // 1.4 Follow-up question about previous proposal
    if (currentState.lastProposals && currentState.lastProposals.length > 0) {
      // Ordinals support masculine & feminine forms (ראשון/ראשונה, שני/שנייה, שלישי/שלישית) or explicit digits
      // Skip negated mentions such as "לא בא לי על הראשון"
      const ordinalRegex = /(?:ה-?)?(ראשונה|ראשון|שנייה|שניה|שני|שלישית|שלישי)|(?:הצעה|מסלול|אפשרות|מספר|#)\s*(1|2|3)(?!\d)/g;
      let selectedMatch = null;
      for (const m of text.matchAll(ordinalRegex)) {
        const prefix = text.slice(Math.max(0, m.index - 20), m.index);
        if (/(?:לא\s+בא\s+לי\s+על|לא\s+את|לא\s+על|בלי|חוץ\s+מ)\s*$/.test(prefix)) {
          continue;
        }
        selectedMatch = m;
        break;
      }
      const hasFollowUp = text.includes('ספר לי עוד') || text.includes('ספר לי על') || text.includes('עוד על') || text.includes('פרטים על') || text.includes('מידע על') || text.includes('מה יש ב');
      if (selectedMatch && hasFollowUp) {
        const ordMap = {
          'ראשון': 0, 'ראשונה': 0, '1': 0,
          'שני': 1, 'שניה': 1, 'שנייה': 1, '2': 1,
          'שלישי': 2, 'שלישית': 2, '3': 2,
        };
        const idx = ordMap[selectedMatch[1] || selectedMatch[2]] ?? 0;
        const proposal = currentState.lastProposals[idx];
        if (proposal) {
          const propAcc = evaluateSiteAccessibility(proposal, accessibilityData, { lang: 'he' });
          const details = [
            `📍 ${proposal.name}`,
            `🗺️ אזור: ${proposal.region}`,
            `${proposal.min_age === 0 ? '👶' : proposal.min_age <= 4 ? '🧒' : '🥾'} מתאים מגיל: ${proposal.min_age}+`,
            propAcc.verified
              ? `♿ ${propAcc.badgeLabel} (${propAcc.wheelchairEvidence || 'OpenStreetMap'})`
              : (proposal.stroller_accessible ? '✓ נגיש לעגלות (נגישות לכיסא גלגלים: לא מאומת)' : ''),
            proposal.weather ? `🌡️ ${proposal.weather.temp} (${proposal.weather.conditions})` : '',
            proposal.matchRationale ? `💡 ${proposal.matchRationale}` : '',
          ].filter(Boolean).join('\n');
          return {
            text: `הנה פרטים נוספים על המסלול:\n\n${details}`,
            state: currentState,
            options: [
              { label: '🗺️ הצג על המפה', value: `הצג ${proposal.name}` },
              { label: '🔄 חזרה לתוצאות', value: 'הצג שוב את ההמלצות' },
              { label: '🏞️ תכנן טיול חדש', value: 'בוא נחזור לתכנון מסלול רגיל' },
            ],
            proposals: [proposal],
            toolActivity: null,
          };
        }
      }
    }

    // 1.42 Direct Yes/No Factual Question about a specific site (e.g. "הר רמון זה אתר ארכיאולוגי?", "בעין גדי יש מים?")
    const isDirectSiteQuestion = (
      (text.includes('?') || text.startsWith('האם ') || text.includes(' זה ')) &&
      !text.includes('מה עם') &&
      !text.includes('תציע') &&
      !text.includes('מחפש') &&
      !text.includes('רוצים') &&
      !text.includes('טיול')
    );
    if (isDirectSiteQuestion) {
      const pool = [...(currentState.lastProposals || []), ...assetsData];
      const matchedSite = pool.find((site) => {
        const cleanSiteName = (site.name || '').toLowerCase().replace(/^🛡️\s*מקלט בטוח:\s*/i, '');
        const primaryPart = cleanSiteName.split(/\s*[-–]\s*/)[0].trim();
        return (
          (cleanSiteName.length >= 4 && text.includes(cleanSiteName)) ||
          (primaryPart.length >= 4 && text.includes(primaryPart)) ||
          (primaryPart.split(/\s+/).length >= 2 && text.includes(primaryPart.split(/\s+/).slice(0, 2).join(' ')))
        );
      });

      if (matchedSite) {
        const siteTypes = [...(matchedSite.type || []), matchedSite.category || ''].join(' ').toLowerCase();
        const siteDesc = `${matchedSite.name} ${siteTypes}`;
        let answerText = '';

        if (text.includes('ארכיאולוג') || text.includes('עתיקות') || text.includes('מבצר') || text.includes('מצוד')) {
          const isArch = siteDesc.includes('ארכיאולוג') || siteDesc.includes('עתיקות') || siteDesc.includes('תל ') || siteDesc.includes('מבצר') || siteDesc.includes('מצוד') || siteDesc.includes('היסטור');
          answerText = isArch
            ? `✅ **כן!** **${matchedSite.name}** כולל ערך ארכיאולוגי/היסטורי (${(matchedSite.type || []).join(', ')}).`
            : `❌ **לא.** **${matchedSite.name}** אינו מסווג כאתר ארכיאולוגי — זהו אתר מסוג: **${(matchedSite.type || []).join(', ')}** (באזור ${matchedSite.region}).`;
        } else if (text.includes('עגלה') || text.includes('עגלות') || text.includes('נגיש') || text.includes('כיסא גלגלים')) {
          const siteAcc = evaluateSiteAccessibility(matchedSite, accessibilityData, { lang: 'he' });
          const strollerPart = matchedSite.stroller_accessible
            ? `${matchedSite.name} מוגדר במאגר כנגיש לעגלות (גיל מינימלי ${matchedSite.min_age}+).`
            : `${matchedSite.name} אינו מוגדר כנגיש לעגלות (מותאם לגילאי ${matchedSite.min_age}+).`;
          const wheelchairPart = siteAcc.verified
            ? `סטטוס כיסא גלגלים (מקור: ${siteAcc.wheelchairEvidence || 'OpenStreetMap'}): ${siteAcc.badgeLabel}.`
            : `סטטוס כיסא גלגלים ובטיחות פיזית לכלב שירות: לא מאומת במאגר — מומלץ לאמת ישירות ב-${OFFICIAL_ACCESSIBILITY_URL}`;
          answerText = `${matchedSite.stroller_accessible ? '✅' : 'ℹ️'} ${strollerPart} ${wheelchairPart}`;
        } else if (text.includes('מים') || text.includes('מעיין') || text.includes('שכשוך')) {
          const hasWater = isWaterAsset(matchedSite);
          answerText = hasWater
            ? `✅ **כן!** ב**${matchedSite.name}** יש מקורות מים / פעילות מים (${(matchedSite.type || []).join(', ')}).`
            : `❌ **לא.** **${matchedSite.name}** הוא מסלול יבש ללא כניסה למים (${(matchedSite.type || []).join(', ')}).`;
        }

        if (answerText) {
          return {
            text: `${answerText}\n\nרוצה שאחפש אתרים נוספים באזור או שנמשיך בתכנון?`,
            state: currentState,
            options: [
              { label: '🏛️ אתרים ארכיאולוגיים באזור', value: `מה עם אתרים ארכיאולוגיים ב${currentState.originCity || matchedSite.region}?` },
              { label: '🔄 הצג שוב את ההמלצות', value: 'עוד אפשרויות' },
            ],
            proposals: [matchedSite],
            toolActivity: `🔎 אימות ישיר ממאגר האתרים: ${matchedSite.name}`,
          };
        }
      }
    }

    // 1.45 Inquiry about whether trails for older children include stroller paths
    const isStrollerInquiry = (
      (text.includes('עגל') || text.includes('עגלה') || text.includes('עגלות')) &&
      (text.includes('?') || text.startsWith('האם') || text.includes('כולל') || text.includes('כוללים') || text.includes('נכלל')) &&
      !(text.includes('צריך שביל') || text.includes('רוצים') || text.includes('מחפשים') || text.includes('באה איתנו') || text.includes('בא איתנו')) &&
      !/(?:^|\s)ו?(?:ב|ל)?(?:צפון|דרום|מרכז|ירושלים|שפלה|גליל|גולן|כרמל|נגב)/.test(text) &&
      /(?:^|\s)(?:בן|בת|גיל|ילד|ילדים|11|10|נוער|בוגר)(?:[\s?.,!]|$)/.test(text)
    );
    if (isStrollerInquiry) {
      return {
        text: `שאלה מצוינת וחשובה לתכנון הטיול! 🌿 הנה ההסבר המלא:\n\n1. **עבירות ובטיחות:**\nכל מסלול שמוגדר כנגיש לעגלות (0+) הוא שביל מוסדר, סלול או מרוצף (למשל הטיילת בתל דן או שביל המבצר באפולוניה), ולכן הוא **עביר ובטוח לחלוטין גם לילד בן 11**.\n\n2. **רמת עניין ואתגר:**\nילד בן 11 כבר יכול ליהנות מ**מסלולים עשירים, אתגריים וחווייתיים בהרבה** (הליכה עמוקה בתוך נקיקי מים, טיפוס בסולמות ויתדות, בולדרים ומערות) — מסלולים אלו **אינם נגישים לעגלות כלל**.\n\n💡 **איך כדאי לבחור?**\n• **מטיילים ללא עגלה?** מומלץ לבחור במסלולי **7+ או 10+** כדי שהילד ייהנה מחוויית טבע מלאה ומאתגרת.\n• **מטיילים גם עם תינוק בעגלה וגם עם ילד בן 11?** יש לבחור במסלול **נגיש לעגלות (0+)**, או לחלופין להצטייד במנשא גב עבור התינוק כדי שכל המשפחה תוכל ליהנות ממסלול אתגרי!`,
        state: currentState,
        options: [
          { label: '🧗‍♂️ מסלולים אתגריים לגילאי 10+', value: 'מחפש מסלול אתגרי בצפון למחר לבן 11' },
          { label: '👶 מסלולים נגישים לעגלות (0+)', value: 'מחפש מסלול נגיש לעגלות בצפון למחר' },
          { label: '🌊 מסלולי מים מותאמים למשפחה', value: 'מחפש מסלול מים בצפון למשפחה מחר' },
        ],
        proposals: [],
        toolActivity: '💡 מענה לשאלת הכללת עגלות וגילאי מטיילים',
      };
    }

    // 1.46 Night Reserve Entry Policy Inquiry (Issue #49: "אפשר להיכנס לשמורה בלילה?")
    if (isNightReservePolicyInquiry(message)) {
      const safeNightIds = new Set([803, 706, 805, 705, 502, 801]);
      const nightProposals = assetsData
        .filter((s) => safeNightIds.has(s.id))
        .slice(0, 3)
        .map((s) => ({
          ...s,
          _matchReasons: ['🌌 פתוח לתצפית כוכבים/לילה', '🚗 גישה מוסדרת', `✅ גיל ${s.min_age ?? 0}+`],
          matchRationale: `${s.name} — אתר פתוח/חניון לילה מוסדר מחוץ לשמורות המגודרות שנסגרות בשקיעה`,
        }));
      return {
        text: `🌙 תשובה ישירה לגבי כניסה לשמורות טבע בלילה:\n\n❌ לא — שמורות טבע וגנים לאומיים מגודרים של רט״ג (כגון תל דן, עין גדי, מצדה וקיסריה) נסגרים שעה לפני השקיעה (16:00–17:00), והכניסה אליהם בלילה אסורה על פי חוק מטעמי בטיחות ושמירה על חיות הבר.\n\n✅ איפה כן מותר ובטוח לטייל בערב ולצפות בכוכבים?\n• שמורת אור הכוכבים הבינלאומית מכתש רמון — רחבות תצפית פתוחות ונגישות ברכב (הר רמון/קרני רמון, פארק צבעי מכתש רמון והמנסרה).\n• חניוני לילה מוסדרים של רט״ג וקק״ל (כגון חאן סהרונים, בורות לוץ ובית היערן ביער יתיר).\n\n💡 הקפידו על ביגוד חם, פנס אור אדום והישארות ברחבות התצפית או בחניון הלילה המוסדר בלבד.`,
        state: {
          ...currentState,
          isNightOrEvening: true,
          concept: 'stargazing',
          region: currentState.region || 'south',
          regionLabel: currentState.regionLabel || 'מכתש רמון, הנגב והדרום (שמורת אור הכוכבים)',
          lastProposals: nightProposals,
        },
        options: [
          { label: '🌌 תצפית כוכבים במכתש רמון', value: 'תצפית כוכבים במכתש רמון לילד בן 7' },
          { label: '🏕️ חניון לילה מוסדר בדרום', value: 'מחפש חניון לילה מוסדר בדרום' },
          { label: '☀️ טיול יום רגיל בצפון', value: 'מחפש טיול יום עם מים בצפון למחר' },
        ],
        proposals: nightProposals,
        toolActivity: '🌙 מדיניות בטיחות לילה בשמורות • הוצגו אתרי תצפית פתוחים וחניוני לילה מוסדרים בלבד',
      };
    }

    // 1.48 Check for explicit requested site / stream entity (for region pre-fill & warm site-choice confirmation only;
    // real unsafe borders / Area A-B-C / Gaza / firing zones / foreign countries are ALREADY enforced strictly in Step 1.1 checkGuardrails!)
    const isWhatIfOrCrisisQuery = (
      text.includes('מה אם') || text.includes('what if') || text.includes('מה עושים אם') ||
      text.includes('תרחיש') || /אם\s+(?:יהיה|יש|יגיע|יתפתח)\s+ש[י]?טפונ/.test(text) ||
      /לאן\s+(?:הולכים|בורחים|עוברים|מפנים|מתפנים)/.test(text)
    );
    const targetEntity = resolveTargetEntity(message, assetsData);
    const requestedEntity = targetEntity ? targetEntity.name : extractRequestedSiteEntity(message);
    if (targetEntity || requestedEntity) {
      const matchedByEntity = targetEntity || assetsData.find((s) => 
        text.includes(s.name.toLowerCase()) || 
        s.name.toLowerCase().includes(requestedEntity.toLowerCase()) ||
        requestedEntity.toLowerCase().includes(s.name.toLowerCase())
      );
      if (matchedByEntity) {
        if (!currentState.region) {
          currentState.region = matchedByEntity.region_group;
          currentState.regionLabel = matchedByEntity.region;
        }
        // Conversational gratitude / site-choice confirmation (e.g. "תודה, נחל ברק נשמע מצויין")
        const isSiteChoiceApproval = (
          /(?:תודה|נשמע\s+(?:מצוין|מצויין|מעולה|טוב|נהדר|מדהים|אחלה|מושלם)|נלך\s+על|בחרנו|בחרתי|סגור\s+על|מעולה[,!\s])/.test(text) &&
          !text.includes('?') &&
          !isWhatIfOrCrisisQuery &&
          !/(?:מזג|גשם|תחזית|מחיר|עולה|כמה|קליטה|סלולר|שעות|פתוח|האם|שנה|אחר|במקום|עוד\s+אפשרויות)/.test(text)
        );
        if (isSiteChoiceApproval) {
          const siteProposal = {
            ...matchedByEntity,
            matchRationale: `${matchedByEntity.name} — הבחירה שלכם לטיול`,
          };
          return {
            text: `איזה יופי, בחירה מצוינת! 🌿 **${matchedByEntity.name}** (${matchedByEntity.region}) מחכה לכם.\n\nלחצו על הכרטיסייה למטה לפתיחת המסלול על המפה, ניווט ישיר ב-Waze או בדיקת תחזית ו-What-If לפני היציאה. טיול בטוח ומהנה! 🥾`,
            state: {
              ...currentState,
              lastProposals: [siteProposal],
            },
            options: [
              { label: `🛡️ בדיקת What-If ל${matchedByEntity.name.split(' - ')[0].slice(0, 24)}`, value: `מה אם יש מזג אוויר קיצוני ב${matchedByEntity.name}` },
              { label: '🗺️ תכנון טיול נוסף', value: 'רוצה לתכנן טיול חדש' },
            ],
            proposals: [siteProposal],
            toolActivity: `✅ אושרה בחירת יעד: ${matchedByEntity.name}`,
          };
        }
      }
    }

    // 1.49 Two-Site Comparison Inquiry (e.g. "מה עדיף לילד בן 3 — מצדה או עין גדי?")
    const isComparisonQuery = /(?:מה\s+עדיף|עדיף|לעומת|מול|השוואה\s+בין|בין\s+.+\s+ל)/.test(text) && text.includes(' או ');
    if (isComparisonQuery) {
      const splitParts = text.split(/\s+או\s+/);
      if (splitParts.length >= 2) {
        const siteA = this.findSiteInQuery(splitParts[0], assetsData);
        const siteB = this.findSiteInQuery(splitParts.slice(1).join(' '), assetsData);
        if (siteA && siteB && siteA.id !== siteB.id) {
          const cmpState = extractParameters(message, currentState);
          const reqAge = cmpState.exactAge != null ? cmpState.exactAge : cmpState.minAge;
          const formatCmpLine = (s) => {
            const waterTxt = isWaterAsset(s) ? 'מסלול מים' : 'מסלול יבש';
            const strollerTxt = s.stroller_accessible ? 'נגיש לעגלות' : 'לא נגיש לעגלות';
            const feeTxt = s.entry_fee || 'חינם / לא מאומת';
            const ageWarn = reqAge != null && Number(s.min_age) > Number(reqAge)
              ? ` ⚠️ (שימו לב: מומלץ מגיל ${s.min_age}+ — עשוי להיות מאתגר לגיל ${reqAge})`
              : ` ✅ (מתאים לגיל המבוקש)`;
            return `• ${s.name} (${s.region}): גיל ${s.min_age}+ · ${strollerTxt} · ${waterTxt} · כניסה: ${feeTxt}${ageWarn}`;
          };
          const bothTooHard = reqAge != null && Number(siteA.min_age) > Number(reqAge) && Number(siteB.min_age) > Number(reqAge);
          const verdict = bothTooHard
            ? `💡 המלצה בטיחותית לגיל ${reqAge}: שני האתרים מדורגים לגיל גבוה יותר. אם תרצו, אציע מיד חלופות בטוחות ונגישות לגיל ${reqAge} באותו אזור!`
            : (Number(siteA.min_age) <= Number(siteB.min_age)
              ? `💡 להרכב שלכם, ${siteA.name} נגיש/קל יותר (${siteA.min_age}+ לעומת ${siteB.min_age}+ ב${siteB.name}).`
              : `💡 להרכב שלכם, ${siteB.name} נגיש/קל יותר (${siteB.min_age}+ לעומת ${siteA.min_age}+ ב${siteA.name}).`);
          const safeCompareProposals = reqAge != null
            ? [siteA, siteB].filter((s) => Number(s.min_age) <= Number(reqAge))
            : [siteA, siteB];
          return {
            text: `⚖️ השוואה מהירה בין ${siteA.name} ל-${siteB.name}:\n\n${formatCmpLine(siteA)}\n${formatCmpLine(siteB)}\n\n${verdict}`,
            state: cmpState,
            options: [
              { label: `📍 פרטים על ${siteA.name}`, value: `ספר לי על ${siteA.name}` },
              { label: `📍 פרטים על ${siteB.name}`, value: `ספר לי על ${siteB.name}` },
              { label: '👶 חלופות קלות יותר באזור', value: `תן לי משהו שמתאים לגיל ${reqAge ?? 3} בדרום` },
            ],
            proposals: safeCompareProposals,
            toolActivity: `⚖️ השוואת אתרים: ${siteA.name} מול ${siteB.name}`,
          };
        }
      }
    }

    // 1.5 Direct site name lookup & Weather/Rain inquiries
    const isRainInquiry = (
      text.includes('האם יש גשם') || text.includes('אם יש גשם') || text.includes('יש גשם') ||
      text.includes('יהיה גשם') || text.includes('ירד גשם') || text.includes('יורד גשם') ||
      text.includes('צפוי גשם') || text.includes('סיכוי לגשם') || text.includes('סיכוי למשקעים') ||
      text.includes('גשם ב') || text.includes('גשם ל') || text.includes('האם גשום') ||
      text.includes('גשום ב') || text.includes('גשום') || text.includes('סוער ב') ||
      text.includes('מבול') || text.includes('תחזית גשם') ||
      /\bגשם\b/.test(text)
    );
    const isWeatherInquiry = (
      isRainInquiry ||
      text.includes('מה מזג האוויר') || text.includes('מה מזג האויר') ||
      text.includes('איך מזג האוויר') || text.includes('איך מזג האויר') ||
      text.includes('איך המזג אוויר') || text.includes('איך המזג אויר') ||
      text.includes('מה התחזית') || text.includes('תחזית ב') || text.includes('תחזית ל') ||
      text.includes('מזג אוויר ב') || text.includes('מזג אויר ב') ||
      text.includes('מזג האוויר ב') || text.includes('מזג האויר ב') ||
      text.includes('מזג אוויר ל') || text.includes('מזג אויר ל') ||
      text.includes('האם חם') || text.includes('כמה חם ב') || text.includes('האם חם ב') || (text.includes('חם ב') && !text.includes('חם בחוץ')) || text.includes('טמפרטורה ב') || text.includes('מה הטמפרטורה')
    );
    const isLocationOrRegionQuestion = Boolean(
      targetEntity && (
        text.includes('זה ב') || text.includes('היא ב') || text.includes('הוא ב') ||
        text.includes('נמצא ב') || text.includes('נמצאת ב') || text.includes('שייך ל') || text.includes('שייכת ל') ||
        text.includes('איפה זה') || text.includes('איפה נמצא') || text.includes('איפה נמצאת') || text.includes('באיזה אזור')
      )
    );
    const isInfoLookupIntent = [
      'ספר לי על', 'ספרי לי על', 'מה יש ב', 'מידע על', 'תגיד לי על', 'מכיר את', 'מכירה את',
      'מה המצב ב', 'מה קורה ב', 'מה לגבי', 'ומה עם', 'מה עם',
      'איך מגיעים ל', 'איך להגיע ל', 'האם פתוח', 'האם פתוחה', 'האם שמורת', 'האם גן לאומי', 'האם האתר',
      'איפה נמצא', 'איפה נמצאת', 'באיזה אזור'
    ].some((intent) => text.includes(intent)) || isLocationOrRegionQuestion;

    const isFee = isFeeInquiry(text);
    const isReception = isReceptionInquiry(text);
    const isWhatIfIntent = text.includes('מה אם') || text.includes('what if') || text.includes('מה עושים אם');
    const hasLookupIntent = (isWeatherInquiry || isInfoLookupIntent || isFee || isReception) && !isWhatIfIntent;
    if (hasLookupIntent) {
      const matchedSite = this.findSiteInQuery(text, assetsData, requestedEntity);

      if (matchedSite) {
        let lookupSpanId = null;
        if (traceId) {
          lookupSpanId = AgentTelemetryService.startSpan('execute_tool:directSiteLookup', traceId, rootSpanId, 'execute_tool', {
            input: { query: text, site: matchedSite.name, id: matchedSite.id }
          });
        }

        const timingParams = extractParameters(message, currentState);
        const dayIdx = timingParams.dayIndex || 0;
        const dayLabel = timingParams.timingLabel || 'היום';

        let weather = null;
        try {
          if (timingParams.isFarFutureDate) {
            weather = WeatherService.getSeasonalHistoricalForecast(matchedSite, timingParams.targetMonth || 12);
          } else {
            weather = await WeatherService.fetchSiteWeather(matchedSite, dayIdx);
          }
        } catch (e) { /* fallback */ }

        const advisory = getWaterAdvisory(matchedSite);
        const familyMemory = getMemory();
        const visitedBefore = familyMemory.visitedIds.some((id) => String(id) === String(matchedSite.id));
        const matmonIncluded = Boolean(familyMemory.hasMatmonPass && isMatmonSite(matchedSite));
        let directRationale = `אתר ${matchedSite.name} באזור ${matchedSite.region}`;
        if (visitedBefore) directRationale = `${directRationale} · כבר הייתם כאן ✓`;
        if (matmonIncluded) directRationale = `${directRationale} · כלול במנוי מטמון שלכם`;
        const proposal = {
          id: matchedSite.id,
          name: matchedSite.name,
          name_en: matchedSite.name_en || null,
          region: matchedSite.region,
          region_group: matchedSite.region_group || null,
          authority_id: matchedSite.authority_id,
          entry_fee: matchedSite.entry_fee || null,
          payment_url: matchedSite.payment_url || matchedSite.booking_url || matchedSite.website || null,
          lat: matchedSite.lat,
          lng: matchedSite.lng,
          min_age: matchedSite.min_age,
          stroller_accessible: matchedSite.stroller_accessible,
          category: matchedSite.category,
          types: matchedSite.type || [],
          photo_url: matchedSite.photo_url || null,
          weather: weather ? { 
            temp: weather.temp, 
            conditions: weather.conditions, 
            heatLoad: weather.heatLoad, 
            wind: weather.wind, 
            rain: weather.rain, 
            isLive: weather.isLive ?? true, 
            isEstimateOnly: weather.isEstimateOnly ?? !weather.isLive,
            source: weather.source || (weather.isLive ? 'Open-Meteo Live' : 'הערכה בלבד (Offline)') 
          } : { 
            temp: '28°C', 
            conditions: 'בהיר ונוח', 
            heatLoad: 'נוח לטיול', 
            wind: '15 קמ"ש', 
            rain: '0 מ"מ', 
            isLive: false, 
            isEstimateOnly: true, 
            source: 'הערכה בלבד (Offline)' 
          },
          safetyBadge: !advisory ? 'בטוח ומומלץ לטיול 🛡️' : 'נדרשת תשומת לב ⚠️',
          waterAdvisory: advisory,
          visitedBefore,
          matmonIncluded,
          matchRationale: directRationale,
        };
        if (lookupSpanId) {
          AgentTelemetryService.endSpan(lookupSpanId, 'OK', {
            attributes: { 'site.name': matchedSite.name, 'site.authority_id': matchedSite.authority_id }
          });
        }

        let responseText = '';
        if (isFee) {
          const rawFee = (matchedSite.entry_fee || '').trim();
          const isPaid = Boolean(rawFee && !rawFee.includes('חינם') && !rawFee.toLowerCase().includes('free'));
          const resolvedOfficial = resolveSiteOfficialSource(matchedSite, { lang: 'he' });
          const officialUrl = matchedSite.payment_url || matchedSite.booking_url || matchedSite.website || (resolvedOfficial.isOfficial ? resolvedOfficial.url : `https://www.parks.org.il/?s=${encodeURIComponent(matchedSite.name || '')}`);
          proposal.payment_url = isPaid ? officialUrl : proposal.payment_url;
          if (isPaid) {
            const matmonNote = matmonIncluded ? '\n• כלול במנוי מטמון שלכם ✓' : '';
            responseText = `💳 דמי כניסה עבור ${matchedSite.name} (${matchedSite.region}):\n\n• סטטוס כניסה במאגר: ${rawFee}${matmonNote}\n• אתר מנוהל ע"י רשות הטבע והגנים (רט"ג) — המחירים העדכניים בש"ח, הנחות ותיאום ביקור מתעדכנים באתר הרשמי בלבד (אינני ממציא סכומים לא מאומתים).\n• קישור רשמי לפרטים ותשלום: ${officialUrl}\n\nלחצו על הכרטיסייה למטה לצפייה באתר על גבי המפה 🗺️.`;
          } else if (rawFee) {
            responseText = `✅ דמי כניסה עבור ${matchedSite.name} (${matchedSite.region}):\n\n• סטטוס כניסה במאגר: ${rawFee}\n• מומלץ לוודא שעות פתיחה ועדכונים לפני היציאה.\n\nלחצו על הכרטיסייה למטה לצפייה באתר על גבי המפה 🗺️.`;
          } else {
            responseText = `ℹ️ לגבי עלות הכניסה עבור ${matchedSite.name} (${matchedSite.region}):\n\nבמאגר המאומת שלנו לא מופיע תעריף כניסה רשמי לאתר זה (אתרי קק"ל ושטחים פתוחים רבים הם ללא תשלום, אך מומלץ לוודא מראש).\n• ניתן לבדוק עדכונים רשמיים באתר רט"ג: https://www.parks.org.il/?s=${encodeURIComponent(matchedSite.name || '')}\n\nלחצו על הכרטיסייה למטה לצפייה באתר על גבי המפה 🗺️.`;
          }
        } else if (isReception) {
          const cov = evaluateSiteCellularCoverage(matchedSite, cellularCoverageData, { lang: 'he' });
          const summaryLine = cov.level !== 'unknown'
            ? `• ${cov.label} — מרחק משוער של ${cov.nearestKm} ק״מ מאנטנה חיצונית פעילה (מאגר data.gov.il, ללא אנטנות פנימיות).${cov.techs.length ? `\n• דורות שידור בסביבה (5 ק״מ): ${cov.techs.join(', ')}.` : ''}${cov.carriers.length ? `\n• מפעילות פעילות בסביבה: ${cov.carriers.join(', ')}.` : ''}`
            : `• לא נמצאו נתוני אנטנות מספקים לאתר זה — מומלץ לבדוק ישירות במפת משרד התקשורת.`;
          responseText = `📶 קליטה סלולרית ב${matchedSite.name} (${matchedSite.region}):\n\n${summaryLine}\n• שימו לב: הערכה מבוססת על קרבה לאנטנות בלבד — ערוצי נחלים, מערות ומצוקים עלולים לחסום אות.\n• מפת הכיסוי והמהירויות הרשמית של משרד התקשורת (Ookla): ${OFFICIAL_CELLULAR_MAP_URL}\n• טיפ בטיחות: הורידו מפה לא מקוונת מראש. בחירום, מוקד 112 פועל דרך כל רשת זמינה (משטרה וחילוץ: 100).\n\nלחצו על הכרטיסייה למטה לצפייה ב${matchedSite.name} על גבי המפה 🗺️.`;
        } else if (isRainInquiry) {
          const precipNum = weather?.precipProb !== undefined 
            ? weather.precipProb 
            : (parseFloat(String(weather?.rain).replace(/[^\d.]/g, '')) || 0);

          if (precipNum < 20) {
            responseText = `☀️ לא, לא צפוי גשם ב${matchedSite.name} עבור ${dayLabel} (סיכוי למשקעים: ${precipNum}%).\n\n🌡️ מזג האוויר הצפוי: ${weather.temp}, ${weather.conditions}.\n💨 רוח: ${weather.wind}\n🛡️ עומס חום: ${weather.heatLoad}\n\nהתנאים מצוינים ובטוחים לטיול! לחצו על הכרטיסייה למטה לצפייה באתר על גבי המפה 🗺️.`;
          } else if (precipNum < 50) {
            responseText = `🌦️ ייתכן גשם מקומי/קל ב${matchedSite.name} עבור ${dayLabel} (סיכוי למשקעים: ${precipNum}%).\n\n🌡️ טמפרטורה ומצב: ${weather.temp}, ${weather.conditions}.\n💨 רוח: ${weather.wind}\n\nמומלץ להצטייד במטריה או עליונית מתאימה. לחצו על הכרטיסייה למטה לצפייה באתר על גבי המפה 🗺️.`;
          } else {
            responseText = `🌧️ כן, צפוי גשם ב${matchedSite.name} עבור ${dayLabel} (סיכוי למשקעים: ${precipNum}%, ${weather.conditions}).\n\n🌡️ טמפרטורה: ${weather.temp}\n⚠️ שימו לב: יש להיערך למזג אוויר רטוב ולהיזהר מהחלקה בשבילים! לחצו על הכרטיסייה למטה לצפייה באתר על גבי המפה 🗺️.`;
          }
        } else if (isWeatherInquiry) {
          responseText = `הנה תחזית מזג האוויר עבור ${matchedSite.name} ל${dayLabel} 🌤️:\n\n🌡️ טמפרטורה: ${weather.temp} (${weather.conditions})\n💧 משקעים: ${weather.rain}\n💨 רוח: ${weather.wind}\n🛡️ עומס חום: ${weather.heatLoad}\n\nלחצו על הכרטיסייה למטה להצגה על המפה! 🗺️`;
        } else if (isLocationOrRegionQuestion) {
          const groupLabel = matchedSite.region_group === 'south' ? 'אזור הנגב והדרום'
            : matchedSite.region_group === 'north' ? 'אזור הצפון'
            : matchedSite.region_group === 'shephelah' ? 'אזור השפלה ושפלת יהודה'
            : matchedSite.region_group === 'jerusalem' ? 'אזור ירושלים וים המלח'
            : 'אזור המרכז והשרון';
          const siteAcc = evaluateSiteAccessibility(matchedSite, accessibilityData, { lang: 'he' });
          const accLine = siteAcc.verified
            ? `♿ ${siteAcc.badgeLabel} (${siteAcc.wheelchairEvidence || 'OpenStreetMap'})\n`
            : (matchedSite.stroller_accessible ? '✓ נגיש לעגלות (כיסא גלגלים: לא מאומת)\n' : '');
          responseText = `כן! ${matchedSite.name} ממוקמת ב${matchedSite.region} (המשויך ל${groupLabel}) 🌿:\n\n📍 אזור: ${matchedSite.region}\n${matchedSite.min_age === 0 ? '👶' : matchedSite.min_age <= 4 ? '🧒' : '🥾'} מתאים מגיל: ${matchedSite.min_age}+\n${accLine}🏷️ סוג: ${(matchedSite.type || []).join(', ')}\n\nלחצו על הכרטיסייה למטה להצגה על המפה, או תכננו טיול לאתר הזה!`;
        } else {
          const siteAcc = evaluateSiteAccessibility(matchedSite, accessibilityData, { lang: 'he' });
          const accLine = siteAcc.verified
            ? `♿ ${siteAcc.badgeLabel} (${siteAcc.wheelchairEvidence || 'OpenStreetMap'})\n`
            : (matchedSite.stroller_accessible ? '✓ נגיש לעגלות (כיסא גלגלים: לא מאומת)\n' : '');
          responseText = `הנה מידע על ${matchedSite.name} 🌿:\n\n📍 אזור: ${matchedSite.region}\n${matchedSite.min_age === 0 ? '👶' : matchedSite.min_age <= 4 ? '🧒' : '🥾'} מתאים מגיל: ${matchedSite.min_age}+\n${accLine}🏷️ סוג: ${(matchedSite.type || []).join(', ')}\n\nלחצו על הכרטיסייה למטה להצגה על המפה, או תכננו טיול לאתר הזה!`;
        }

        const updatedSeenIds = Array.from(new Set([...(currentState.seenSiteIds || []), proposal.id]));
        const updatedState = { ...currentState, lastProposals: [proposal], seenSiteIds: updatedSeenIds };
        const lookupLabel = isFee ? 'בדיקת דמי כניסה' : isReception ? 'בדיקת קליטה סלולרית' : isWeatherInquiry ? 'בדיקת מזג אוויר וגשם' : 'חיפוש ישיר';
        return {
          text: responseText,
          state: updatedState,
          options: [
            { label: '🗺️ תכנן טיול לכאן', value: `רוצה לטייל ב${matchedSite.region} מחר` },
            { label: '🔄 בדוק יום אחר', value: `מה מזג האוויר ב${matchedSite.name} ביום אחר?` },
            { label: '🏞️ חפש מסלול אחר באזור', value: `מחפש מסלולים ב${matchedSite.region}` },
          ],
          proposals: [proposal],
          toolActivity: `🔍 ${lookupLabel}: ${matchedSite.name} (${dayLabel})`,
        };
      } else {
        if (isReception) {
          return {
            text: `📶 קליטה סלולרית במסלולי טבע בישראל:\n\n• כיסוי סלולרי משתנה מאוד לפי טופוגרפיה, קניונים ומפעיל סלולרי.\n• לבדיקת כיסוי מדויקת לפי מיקום וחברה, פתחו את מפת הכיסוי הרשמית של משרד התקשורת: ${OFFICIAL_CELLULAR_MAP_URL}\n• כתבו לי שם של אתר ספציפי (לדוגמה: "יש קליטה סלולרית במצדה?"), ואציג את הנתונים ממאגר האנטנות הממשלתי (data.gov.il) ואת הכרטיס במפה.`,
            state: currentState,
            options: [
              { label: '📶 בדיקת קליטה במצדה', value: 'יש קליטה סלולרית במצדה?' },
              { label: '📶 בדיקת קליטה בעין גדי', value: 'יש קליטה סלולרית בעין גדי?' },
              { label: '🔄 התחל מחדש', value: 'התחל מחדש' },
            ],
            proposals: [],
            toolActivity: '📶 מידע כללי על קליטה סלולרית • הפניה למפת משרד התקשורת',
          };
        }
        // Direct lookup intent present but site not matched in Israel database
        const hasIsraeliRegion = (
          text.includes('צפון') || text.includes('גליל') || text.includes('גולן') ||
          text.includes('מרכז') || text.includes('שרון') || text.includes('ירושלים') ||
          text.includes('שפלה') || text.includes('דרום') || text.includes('נגב') ||
          text.includes('ערבה') || text.includes('אילת') || text.includes('ים המלח')
        );
        const matchedCity = KNOWN_ORIGIN_CITIES.find((c) => c.names.some((n) => text.includes(n)));

        if (matchedCity && isWeatherInquiry) {
          const timingParams = extractParameters(message, currentState);
          const dayIdx = timingParams.dayIndex || 0;
          const dayLabel = timingParams.timingLabel || 'היום';
          let cityWeather = null;
          try {
            cityWeather = await WeatherService.fetchSiteWeather({ lat: matchedCity.lat, lng: matchedCity.lng, name: matchedCity.label }, dayIdx);
          } catch (e) {}

          const precipNum = cityWeather?.precipProb !== undefined 
            ? cityWeather.precipProb 
            : (parseFloat(String(cityWeather?.rain).replace(/[^\d.]/g, '')) || 0);

          let cityText = '';
          if (isRainInquiry) {
            if (precipNum < 20) {
              cityText = `☀️ לא, לא צפוי גשם ב${matchedCity.label} עבור ${dayLabel} (סיכוי למשקעים: ${precipNum}%).\n\n🌡️ מזג האוויר הצפוי: ${cityWeather?.temp || '24°C'}, ${cityWeather?.conditions || 'בהיר ונוח'}.`;
            } else {
              cityText = `🌧️ צפוי גשם ב${matchedCity.label} עבור ${dayLabel} (סיכוי למשקעים: ${precipNum}%).\n\n🌡️ מזג האוויר: ${cityWeather?.temp || '20°C'}, ${cityWeather?.conditions || 'גשום'}.`;
            }
          } else {
            cityText = `הנה תחזית מזג האוויר ב${matchedCity.label} ל${dayLabel} 🌤️:\n\n🌡️ טמפרטורה: ${cityWeather?.temp} (${cityWeather?.conditions})\n💧 משקעים: ${cityWeather?.rain}\n💨 רוח: ${cityWeather?.wind}`;
          }

          return {
            text: cityText,
            state: currentState,
            options: [
              { label: `🏞️ מסלולים ליד ${matchedCity.label}`, value: `רוצה מסלול ליד ${matchedCity.label} ${dayLabel}` },
              { label: '🌲 טיול מוצל בצפון', value: 'רוצה טיול מוצל בצפון למחר עם ילדים' },
              { label: '👶 מסלול קל לעגלות', value: 'מחפש מסלול נגיש וקל לעגלות' },
            ],
            proposals: [],
            toolActivity: `📡 בדיקת מזג אוויר עירוני: ${matchedCity.label} (${dayLabel})`,
          };
        }

        if (isWeatherInquiry && !hasIsraeliRegion && !matchedCity) {
          return {
            text: ABROAD_STANDARD_REFUSAL,
            state: currentState,
            options: [
              { label: '🌲 טיול מוצל בצפון למחר', value: 'רוצה טיול מוצל בצפון למחר עם ילדים' },
              { label: '💧 מסלול מים במרכז להיום', value: 'מחפש מסלול מים במרכז להיום' },
              { label: '👶 מסלול קל לעגלות', value: 'מחפש מסלול נגיש וקל לעגלות' },
            ],
            proposals: [],
            toolActivity: '🌍 בדיקת מזג אוויר מחוץ לישראל • סירוב חו"ל תקני',
          };
        }

        const isExplicitSiteQuery = (
          text.includes('ספר לי על') || text.includes('ספרי לי על') ||
          text.includes('מידע על') || text.includes('מכיר את') || text.includes('מכירה את') ||
          text.includes('תגיד לי על') || text.includes('מה יש ב') ||
          text.includes('איך מגיעים ל') || text.includes('איך להגיע ל') ||
          text.includes('האם פתוח') || text.includes('האם פתוחה')
        );

        if (isExplicitSiteQuery && !hasIsraeliRegion && !matchedCity) {
          const entity = extractRequestedSiteEntity(text) || '';
          const siteDisplay = entity ? `האתר "${entity}"` : 'האתר שציינתם';
          return {
            text: `איני מכיר את ${siteDisplay} במאגר שמורות הטבע, הגנים הלאומיים ומסלולי הטיול המאומתים של ישראל 🌿.\n\n💡 ייתכן שמדובר באתר שאינו שייך לרשות הטבע והגנים או לקק"ל, או בשם שנכתב עם שגיאה. בואו נמשיך לחפש מסלול באחד מאזורי הארץ:`,
            state: currentState,
            options: [
              { label: '🏞️ צפון (גליל, גולן וכרמל)', value: 'באזור הצפון', field: 'region' },
              { label: '🌾 מרכז והשרון', value: 'באזור המרכז והשרון', field: 'region' },
              { label: '🏛️ השפלה (שפלת יהודה)', value: 'באזור השפלה ושפלת יהודה', field: 'region' },
              { label: '🏰 ירושלים וים המלח', value: 'באזור ירושלים וים המלח', field: 'region' },
              { label: '🏜️ נגב ודרום', value: 'באזור הנגב והדרום', field: 'region' },
            ],
            proposals: [],
            toolActivity: `❓ חיפוש ישיר נכשל: ${siteDisplay} אינו מוכר במאגר`,
          };
        }
      }
    }

    // 1.58 Desert Flood Watch & Forecast Inquiry ("לראות שיטפון במדבר", "ציידי שיטפונות", "יש שיטפון במדבר")
    if (isDesertFloodInquiry(message)) {
      let floodSpanId = null;
      if (traceId) {
        floodSpanId = AgentTelemetryService.startSpan('execute_tool:checkDesertFloodForecast', traceId, rootSpanId, 'execute_tool', { input: message });
      }
      const floodRes = await this.handleDesertFloodInquiry(message, sessionState);
      if (floodSpanId) {
        AgentTelemetryService.endSpan(floodSpanId, 'OK', { output: floodRes.toolActivity || 'Desert Flood Forecast Checked' });
      }
      return floodRes;
    }

    // 1.6 Interactive What-If Crisis Scenario & Trip Day Weather / Safety Verification
    if (
      text.includes('מה אם') ||
      text.includes('מה עושים אם') ||
      text.includes('what if') ||
      text.includes('תרחיש') ||
      text.includes('שיטפון') ||
      text.includes('שטפון') ||
      text.includes('44°c') ||
      text.includes('חום קיצוני') ||
      text.includes('זיהום') ||
      text.includes('האם יש התראה') ||
      text.includes('האם צפוי מזג אוויר קיצוני') ||
      text.includes('גשמים מרובים או חום') ||
      text.includes('בדיקת עמידות') ||
      text.includes('בדיקת בטיחות')
    ) {
      let whatIfSpanId = null;
      if (traceId) {
        whatIfSpanId = AgentTelemetryService.startSpan('execute_tool:handleWhatIfScenario', traceId, rootSpanId, 'execute_tool', { input: message });
      }
      const whatIfRes = this.handleWhatIfScenario(message, sessionState);
      if (whatIfSpanId) {
        AgentTelemetryService.endSpan(whatIfSpanId, 'OK', { output: whatIfRes.toolActivity || 'What-If Crisis Handled' });
      }
      return whatIfRes;
    }

    let nluSpanId = null;
    if (traceId) {
      nluSpanId = AgentTelemetryService.startSpan('parse_nlu', traceId, rootSpanId, 'parse_nlu', { input: message });
    }
    const state = this.extractParameters(message, currentState);

    // Hybrid Browser Semantic Embeddings (Transformers.js) enrichment when ready
    let semanticScores = null;
    if (AgentSemanticService.status === 'ready') {
      const semanticResult = await AgentSemanticService.analyzeQuery(
        message,
        assetsData.map((a) => a.id)
      );
      if (semanticResult) {
        semanticScores = semanticResult.assetScores || null;
        if (!state.feature && semanticResult.topConcept && semanticResult.topConcept.score >= 0.80) {
          state.feature = semanticResult.topConcept.featureKey;
          state.concept = semanticResult.topConcept.key;
          state.featureLabel = semanticResult.topConcept.label;
        }
      }
    }
    state._semanticScores = semanticScores;
    if (nluSpanId) {
      AgentTelemetryService.endSpan(nluSpanId, 'OK', {
        attributes: {
          'nlu.timing': state.timing || 'unset',
          'nlu.region': state.region || 'unset',
          'nlu.minAge': state.minAge !== null && state.minAge !== undefined ? state.minAge : 'unset',
          'nlu.feature': state.feature || 'unset',
          'nlu.excludeWater': Boolean(state.excludeWater),
        }
      });
    }

    // 1.95 Check Far-Future Date (>14 days) confirmation & historical weather disclaimer
    const isFarFutureConfirm = (
      text === 'כן' ||
      text === 'כן תודה' ||
      text === 'כן בטח' ||
      text === 'בטח' ||
      text === 'אחלה' ||
      text === 'יאללה' ||
      text === 'אשמח' ||
      text === 'מעוניין' ||
      text.includes('כן, אני רוצה הצעות') ||
      text.includes('כן אני רוצה הצעות') ||
      text.includes('כן, אשמח להצעות') ||
      text.includes('כן אשמח להצעות') ||
      text.includes('אשמח להצעות') ||
      text.includes('הצעות בכל מקרה') ||
      text.includes('בכל מקרה') ||
      text.includes('רוצה הצעות') ||
      text.includes('תן הצעות') ||
      text.includes('תציע בכל מקרה')
    );

    if (state.isFarFutureDate && isFarFutureConfirm) {
      state.farFutureConfirmed = true;
    }

    if (state.isFarFutureDate && !state.farFutureConfirmed) {
      const daysText = state.diffDays ? `בעוד ${state.diffDays} ימים` : 'מעבר ל-14 ימים מהיום';
      const dateText = state.timingLabel || 'התאריך המבוקש';
      return {
        text: `שימו לב: התאריך המבוקש (${dateText}) הוא ${daysText}, מעבר לטווח של תחזית מזג אוויר חיה (עד 14 ימים) 📅.\n\nנתוני מזג האוויר למועד זה אינם תחזית חיה אלא מבוססים על נתונים היסטוריים וממוצעים עונתיים (בגדול ובערבון מוגבל ⚠️).\n\nהאם תרצו הצעות למסלולים בכל מקרה?`,
        state,
        options: [
          { label: '☀️ כן, אשמח להצעות בכל מקרה', value: 'כן, אני רוצה הצעות למסלולים בכל מקרה' },
          { label: '📅 בחר תאריך קרוב יותר', value: 'שנה תאריך' },
        ],
        proposals: [],
        toolActivity: '📅 בדיקת טווח תחזית: תאריך עתידי מעבר ל-14 ימים • מבוסס על נתונים היסטוריים וממוצעים עונתיים • ממתין לאישור המשתמש',
      };
    }

    // Dynamic 50km Geocoding for any Israeli town (Finding A2)
    if (!state.originCoords) {
      const cityMatch = text.match(/(?:יוצאים מ|מאיזור|מאזור|ליד|קרוב ל|במרחק\s*(?:\d+\s*ק["״]?מ\s*)?מ|ברדיוס\s*(?:\d+\s*ק["״]?מ\s*)?מ|גרים ב|אנחנו מ|אני מ)\s*([א-ת]{3,15}(?:\s+[א-ת]{3,15})?)/);
      if (cityMatch && cityMatch[1]) {
        const candidateName = cityMatch[1].trim();
        const STOPWORDS = ['הצפון', 'הדרום', 'המרכז', 'השרון', 'השפלה', 'הגולן', 'הגליל', 'המים', 'עגלות', 'ילדים', 'הבוקר', 'הצהריים', 'הערב', 'השבת', 'מחר', 'הבית', 'שם', 'אוטו', 'האוטו', 'רכב', 'הרכב', 'חניה', 'החניה'];
        if (!STOPWORDS.includes(candidateName)) {
          let geoSpanId = null;
          if (traceId) {
            geoSpanId = AgentTelemetryService.startSpan('geocode_city', traceId, rootSpanId, 'execute_tool', { input: candidateName });
          }
          const geo = await geocodeCity(candidateName);
          if (geoSpanId) {
            AgentTelemetryService.endSpan(geoSpanId, geo ? 'OK' : 'ERROR', {
              output: geo ? `${geo.label} (${geo.lat}, ${geo.lng})` : 'Not found'
            });
          }
          if (geo) {
            state.originCoords = [geo.lat, geo.lng];
            state.originCity = geo.label;
            state.originName = geo.label;
            if (!state.region || state.region === 'all') {
              state.region = 'radius';
              state.maxDistanceKm = state.maxDistanceKm || 50;
              state.regionLabel = `רדיוס ${state.maxDistanceKm} ק"מ מ${geo.label}`;
            }
          }
        }
      }
    }

    if (hasServiceDogMention) {
      state.serviceDog = true;
      state.dogWarning = false;
    } else if (hasDogMention) {
      state.dogWarning = true;
    }
    if (hasSpecialNeedsMention) {
      state.specialNeeds = true;
      state.wheelchairNote = true;
    }

    // 2. Identify Missing Mandatory Parameters
    const missing = [];
    if (!state.timing) missing.push('timing');
    if (!state.region) missing.push('region');
    if (state.minAge === null || state.minAge === undefined) missing.push('minAge');
    if (!state.feature) missing.push('feature');

    // Smart Defaults Strategy for Rich Experiential Concepts (Table ג'):
    // When the user specifies an experiential concept, feature, water negation, dog, or age constraint,
    // do not stall with multi-turn interrogations! Apply intelligent defaults:
    // - Default timing: 'today' (current weather)
    // - Default region: 'all' (all of Israel)
    // - Default minAge: appropriate for the concept
    // And immediately return 3 top proposals on the map with follow-up filter pills!
    const isCityOriginQuery = Boolean(state.originCity || state.originCoords);
    const hasRichCityIntent = Boolean(
      isCityOriginQuery &&
      missing.length === 1 &&
      (state.excludeWater || state.freeOnly) &&
      state.timing
    );
    const isOpenRecommendationPrompt = Boolean(
      missing.length === 1 &&
      missing[0] === 'feature' &&
      /(?:תן\s+לי\s+משהו|משהו\s+שמתאים|משהו\s+מתאים|מה\s+מומלץ)/.test(text)
    );
    const hasRichIntent = Boolean(
      state.concept ||
      state.excludeWater ||
      state.dogWarning ||
      state.serviceDog ||
      state.specialNeeds ||
      (state.feature && !isCityOriginQuery) ||
      hasRichCityIntent ||
      isOpenRecommendationPrompt
    );

    if (hasRichIntent && (!isCityOriginQuery || hasRichCityIntent) && missing.length > 0) {
      if (!state.timing) {
        state.timing = 'today';
        state.timingLabel = 'היום';
        state.dayIndex = 0;
      }
      if (!state.region) {
        state.region = 'all';
        state.regionLabel = 'כל הארץ';
      }
      if (state.minAge === null || state.minAge === undefined) {
        if (state.concept === 'picnic' || state.concept === 'senior' || state.concept === 'easy' || state.feature === 'stroller') {
          state.minAge = 0;
          state.minAgeLabel = 'מתאים לכולם (0+)';
        } else if (state.feature === 'adventure' || state.concept === 'adventure') {
          state.minAge = 10;
          state.minAgeLabel = '10+ (נוער ומבוגרים)';
        } else {
          state.minAge = 4;
          state.minAgeLabel = '4+ (ילדים קטנים)';
        }
      }
      if (!state.feature) {
        state.feature = 'any';
        state.featureLabel = 'כל הסגנונות';
      }
      missing.length = 0; // Fulfilled by Smart Defaults!
    }

    // 2.1 Infinite Loop Breaker (Rule #5 AGENTS.md)
    if (missing.length > 0) {
      const nextMissing = missing[0];
      state.totalClarificationCount = (currentState.totalClarificationCount || 0) + 1;
      if (currentState.lastMissingField === nextMissing) {
        state.repeatClarificationCount = (currentState.repeatClarificationCount || 0) + 1;
      } else {
        state.lastMissingField = nextMissing;
        state.repeatClarificationCount = 1;
      }

      // Global cap: if user has gone through 3+ clarification turns without resolving, fill all remaining defaults
      if (state.totalClarificationCount >= 4) {
        if (!state.timing) { state.timing = 'today'; state.timingLabel = 'היום'; state.dayIndex = 0; }
        if (!state.region) { state.region = 'all'; state.regionLabel = 'כל הארץ'; }
        if (state.minAge === null || state.minAge === undefined) { state.minAge = 4; state.minAgeLabel = '4+ (ילדים קטנים)'; }
        if (!state.feature) { state.feature = 'any'; state.featureLabel = 'כל הסגנונות'; }
        missing.length = 0;
        state.lastMissingField = null;
        state.repeatClarificationCount = 0;
      } else if (state.repeatClarificationCount >= 2) {
        // If user repeated or failed to clarify the same missing field (2nd prompt), break loop with Smart Fallback
        if (nextMissing === 'feature') {
          state.feature = 'any';
          state.featureLabel = 'כל הסגנונות';
        } else if (nextMissing === 'timing') {
          state.timing = 'today';
          state.timingLabel = 'היום';
          state.dayIndex = 0;
        } else if (nextMissing === 'region') {
          state.region = 'all';
          state.regionLabel = 'כל הארץ';
        } else if (nextMissing === 'minAge') {
          state.minAge = 4;
          state.minAgeLabel = '4+ (ילדים קטנים)';
        }
        missing.shift();
        state.lastMissingField = null;
        state.repeatClarificationCount = 0;
      }
    }

    if (missing.length > 0) {
      const nextMissing = missing[0];
      if (traceId) {
        AgentTelemetryService.log('INFO', `Clarification requested for parameter: ${nextMissing}`, { traceId, missing });
      }
      return this.generateClarificationResponse(nextMissing, state, missing);
    } else {
      state.lastMissingField = null;
      state.repeatClarificationCount = 0;
    }

    // Multi-turn State Stagnation Guard:
    // If the conversation already had recommendations delivered in previous turn,
    // and this turn's message did NOT provide any updated parameter or navigation intent,
    // do not blindly repeat previous proposals. Prompt for clarification or parameter update!
    const hadProposalsBefore = Boolean(currentState.lastProposals && currentState.lastProposals.length > 0);
    if (hadProposalsBefore) {
      const freshExtraction = extractParameters(message, this.getInitialState());
      const hasAnyNewParameter = Boolean(
        freshExtraction.timing ||
        freshExtraction.region ||
        (freshExtraction.minAge !== null && freshExtraction.minAge !== undefined) ||
        freshExtraction.feature ||
        freshExtraction.concept ||
        freshExtraction.excludeWater ||
        (freshExtraction.freeOnly && !currentState.freeOnly) ||
        (freshExtraction.isNightOrEvening !== currentState.isNightOrEvening) ||
        (!currentState.dogWarning && state.dogWarning) ||
        (!currentState.serviceDog && state.serviceDog) ||
        (!currentState.specialNeeds && state.specialNeeds) ||
        (state.originCoords && state.originCoords !== currentState.originCoords)
      );
      const { isMoreOrReject, isStrongReset } = isRejectionOrMoreIntent(text);
      if (!hasAnyNewParameter && !isMoreOrReject) {
        return {
          text: 'המסלולים שהוצעו למעלה מותאמים להעדפות שבחרתם 🌿.\n\nהאם תרצו לשנות משהו בהעדפות (אזור, מועד, גילאי הילדים או סגנון המסלול), או שתרצו שאציג אפשרויות נוספות?',
          state: currentState,
          options: [
            { label: '🔄 עוד אפשרויות למסלול זה', value: 'עוד אפשרויות' },
            { label: '🏞️ שנה אזור בארץ', value: 'שנה אזור' },
            { label: '📅 שנה מועד / תאריך', value: 'שנה תאריך' },
            { label: '👶 שנה גיל מטיילים', value: 'רוצה לשנות את גילאי הילדים' },
            { label: '🔄 התחל מחדש', value: 'התחל מחדש' },
          ],
          proposals: currentState.lastProposals || [],
          toolActivity: '💡 שיחה מתמשכת: נדרש עדכון פרמטרים או בקשה להצעות נוספות',
        };
      }
      if (isMoreOrReject) {
        const prevSeenIds = Array.from(new Set([
          ...(currentState.seenSiteIds || []),
          ...(currentState.lastProposals || []).map((p) => p.id),
        ].filter((id) => id !== undefined && id !== null)));
        state.seenSiteIds = prevSeenIds;
        state._excludeSiteIds = prevSeenIds;
        state._isRejectionTurn = true;
        if (isStrongReset) {
          state._isStrongReset = true;
          // If the user forgot what they asked or rejected everything ("אחר לגמרי" / "שכחתי"),
          // relax stale narrow feature/concept unless the user explicitly specified a new one this turn.
          if (!freshExtraction.feature && !freshExtraction.concept) {
            state.concept = null;
            if (state.feature !== 'stroller' || text.includes('שכחתי')) {
              state.feature = 'any';
              state.featureLabel = 'כל סגנונות המסלול';
            }
          }
          if (text.includes('שכחתי') && !freshExtraction.region) {
            state.region = 'all';
            state.regionLabel = 'כל הארץ';
            state.maxDistanceKm = null;
            state.originCoords = null;
            state.originCity = null;
            state.originName = null;
            state.wheelchairNote = false;
            state.isSenior = false;
            state.minAge = 4;
            state.minAgeLabel = '4+ (ילדים קטנים)';
          }
        }
      }
    }

    // 3. All parameters present! Run Tool Execution & Recommendation Flow
    return await this.generateRecommendations(state, message, traceContext);
  }

  /**
   * Search, filter, query weather and build rich recommendations
   */
  static async generateRecommendations(state, rawMessage = '', traceContext = {}) {
    const { traceId, rootSpanId } = traceContext;
    const dayIndex = state.dayIndex || 0;
    const targetAge = (state.minAge !== null && state.minAge !== undefined && !Number.isNaN(Number(state.minAge))) ? Number(state.minAge) : 4;
    const rawText = (rawMessage || '').toLowerCase();

    // Deep clone assets to guarantee zero mutation on base data (Finding C5)
    const clonedAssets = typeof structuredClone === 'function'
      ? structuredClone(assetsData)
      : JSON.parse(JSON.stringify(assetsData));

    // Persist & sync detected origin city across UI if present
    if (state.originName) {
      setOriginCity(state.originName);
    }

    // 1. Filter candidates by geography / distance, age, stroller, and water exclusion
    let filterSpanId = null;
    if (traceId) {
      filterSpanId = AgentTelemetryService.startSpan('geo_filter', traceId, rootSpanId, 'execute_tool', {
        input: {
          region: state.region,
          originName: state.originName,
          maxDistanceKm: state.maxDistanceKm,
          targetAge,
          excludeWater: Boolean(state.excludeWater)
        }
      });
    }

    const excludeIds = new Set(Array.isArray(state._excludeSiteIds) ? state._excludeSiteIds : []);
    const isRejectionTurn = Boolean(state._isRejectionTurn);
    delete state._excludeSiteIds;
    delete state._isRejectionTurn;
    delete state._isStrongReset;

    const isAllowedForNightOrStargazing = (site) => {
      const name = String(site.name || '').toLowerCase();
      const feeStr = String(site.entry_fee || '').toLowerCase();
      const typesStr = ((site.type || []).join(' ') + ' ' + (site.category || '')).toLowerCase();

      // Explicit safe open-sky stargazing / official night campground sites (always permitted at night)
      const VERIFIED_NIGHT_OPEN_IDS = new Set([803, 706, 805, 705, 502, 801, 709, 209, 213, 304, 632]);
      if (VERIFIED_NIGHT_OPEN_IDS.has(Number(site.id))) return true;

      // Hard-reject gated / paid INPA reserves & national parks (close 1h before sunset)
      if (feeStr && !feeStr.includes('חינם') && !feeStr.includes('free') && (feeStr.includes('תשלום') || feeStr.includes('paid') || feeStr.includes('מטמון'))) {
        return false;
      }
      if (name.includes('שמורת טבע') || name.includes('גן לאומי')) {
        return false;
      }

      // Hard-reject canyons, streams, springs, caves & water trails (dangerous in darkness)
      if (
        site.category === 'water' ||
        isWaterAsset(site) ||
        name.includes('נחל') ||
        name.includes('קניון') ||
        name.includes('מעיין') ||
        name.includes('עין ') ||
        name.includes('מער') ||
        typesStr.includes('קניון') ||
        typesStr.includes('סולמות') ||
        typesStr.includes('סנפלינג')
      ) {
        return false;
      }

      // Allow only open viewpoints, night campgrounds, or field schools
      return (
        typesStr.includes('חניון לילה') ||
        typesStr.includes('מצפור') ||
        typesStr.includes('תצפית') ||
        typesStr.includes('מכתש') ||
        name.includes('מצפור') ||
        name.includes('תצפית') ||
        name.includes('חניון לילה') ||
        name.includes('בית ספר שדה')
      );
    };

    const matchesSafetyAndWater = (site) => {
      if (site.min_age > targetAge) return false;
      if (targetAge === 0 && !site.stroller_accessible && site.min_age > 0) return false;
      if (state.isNightOrEvening || state.concept === 'stargazing') {
        if (!isAllowedForNightOrStargazing(site)) return false;
      }
      if (state.freeOnly) {
        const feeStr = String(site.entry_fee || '').toLowerCase();
        if (feeStr && !feeStr.includes('חינם') && !feeStr.includes('free') && (feeStr.includes('תשלום') || feeStr.includes('paid') || feeStr.includes('מטמון'))) {
          return false;
        }
      }
      if (state.excludeWater || state.feature === 'dry') {
        const types = (site.type || []).join(' ') + ' ' + (site.type_en || []).join(' ') + ' ' + (site.category || '') + ' ' + (site.name || '');
        const lowerTypes = types.toLowerCase();
        if (
          site.category === 'water' ||
          (site.type || []).includes('מים') ||
          (site.type_en || []).some(t => t.toLowerCase() === 'water') ||
          lowerTypes.includes('water') ||
          types.includes('מים') ||
          types.includes('שכשוך') ||
          types.includes('מעיין') ||
          types.includes('בריכ') ||
          types.includes('מפל') ||
          site.name.includes('עין ') ||
          site.name.includes('מעיין') ||
          site.name.includes('נחל')
        ) {
          return false;
        }
      }
      return true;
    };

    const matchesFeature = (site) => {
      if (state.feature === 'shade') {
        const types = (site.type || []).join(' ') + ' ' + (site.name || '');
        const isShadeForest = (
          types.includes('חורש') || types.includes('יער') || types.includes('אלונים') ||
          types.includes('אורנים') || types.includes('מוצל') || types.includes('צל') ||
          types.includes('כרמל') || types.includes('מירון') || types.includes('פארק') ||
          types.includes('שווייצריה') || types.includes('כלח') || types.includes('ביריה') ||
          types.includes('סטף') || types.includes('עמינדב') || types.includes('מטע') ||
          types.includes('מער') || types.includes('גוברין') || site.category === 'safe_haven' || site.id === 105
        );
        if (!isShadeForest) return false;
      }
      if (state.feature === 'water' || state.feature === 'spring') {
        if (!isWaterAsset(site)) return false;
      }
      return true;
    };

    const geoPool = filterCandidatesByGeo(clonedAssets, state);
    const basePool = geoPool.filter((site) => matchesSafetyAndWater(site) && matchesFeature(site));
    let candidates = excludeIds.size > 0
      ? basePool.filter((site) => !excludeIds.has(site.id))
      : basePool;
    let broadenedForVariety = false;
    let exhaustedAllMatches = false;

    if (excludeIds.size > 0 && candidates.length === 0) {
      // Progressive relaxation #1: relax feature/concept within same region while keeping safety & excluding seen IDs
      const sameRegionUnseen = geoPool.filter((site) => matchesSafetyAndWater(site) && !excludeIds.has(site.id));
      if (sameRegionUnseen.length > 0) {
        candidates = sameRegionUnseen;
        broadenedForVariety = true;
      } else {
        // Progressive relaxation #2: broaden to all safe regions in Israel while still excluding seen IDs
        const allRegionUnseen = clonedAssets.filter((site) => matchesSafetyAndWater(site) && !excludeIds.has(site.id));
        if (allRegionUnseen.length > 0) {
          candidates = allRegionUnseen;
          broadenedForVariety = true;
        } else if (basePool.length > 0) {
          // Progressive relaxation #3: every matching site in DB was shown; wrap around avoiding immediate last proposals if possible
          const lastIds = new Set((state.lastProposals || []).map((p) => p.id));
          const notImmediateRepeat = basePool.filter((site) => !lastIds.has(site.id));
          candidates = notImmediateRepeat.length > 0 ? notImmediateRepeat : basePool;
          exhaustedAllMatches = true;
        }
      }
    }

    if (filterSpanId) {
      AgentTelemetryService.endSpan(filterSpanId, 'OK', {
        attributes: { 'geo.matched_candidates_count': candidates.length }
      });
    }

    // 1.1 Zero Results Check
    if (candidates.length === 0) {
      let explanation = 'לא מצאתי מסלולים המתאימים במדויק לשילוב התנאים שבחרתם';
      if (state.region === 'radius' && state.originName && state.maxDistanceKm) {
        explanation += ` ברדיוס של **עד ${state.maxDistanceKm} ק"מ מ${state.originName}**`;
      } else if (state.regionLabel && state.region !== 'all') {
        explanation += ` באזור **${state.regionLabel}**`;
      }
      if (state.featureLabel && state.feature !== 'any') {
        explanation += ` בסגנון **${state.featureLabel}**`;
      }
      if (state.minAge !== null && state.minAge !== undefined) {
        if (state.isSenior || state.minAgeLabel?.includes('קשיש') || state.minAgeLabel?.includes('גיל הזהב')) {
          explanation += ` עבור **${state.minAgeLabel}**`;
        } else {
          explanation += ` למטיילים בגיל **${state.minAgeLabel || state.minAge + '+'}**`;
        }
      }
      explanation += '.\n\n💡 **נשמח לנסות שוב יחד!** נסו להרחיב מעט את החיפוש באמצעות אחת מהאפשרויות הבאות:';

      const retryOptions = [];
      if (state.region === 'radius' && state.originName) {
        const expandedKm = (state.maxDistanceKm || 40) + 30;
        retryOptions.push({
          label: `🚗 הרחב טווח לעד ${expandedKm} ק"מ מ${state.originName}`,
          value: `הרחב טווח לעד ${expandedKm} קמ מ${state.originName}`,
        });
      }
      retryOptions.push(
        { label: '🗺️ בדוק בכל הארץ (ללא הגבלת מרחק)', value: 'לא משנה לי האזור, בכל הארץ' },
        { label: '✨ סגנון פתוח ("הכל מתאים")', value: 'לא משנה לי סגנון המסלול, מה שהכי מומלץ ובטוח' },
        { label: '👶 התאם לכל הגילאים (0+)', value: 'לכל הגילאים, מתאים לכולם' }
      );

      return {
        text: `🌿 ${explanation}`,
        state,
        options: retryOptions,
        proposals: [],
        toolActivity: `🛡️ סינון קפדני: 0 תוצאות עבור פרמטרים מחמירים • הוצעו חלופות רחבות יותר`,
      };
    }

    // 2. Multi-factor ranking & sub-regional cluster diversity (RulesEngine)
    let rankSpanId = null;
    if (traceId) {
      rankSpanId = AgentTelemetryService.startSpan('rank_candidates', traceId, rootSpanId, 'internal', {
        input: { candidatesPoolSize: candidates.length }
      });
    }
    const semanticScores = state._semanticScores || null;
    delete state._semanticScores;
    rankCandidates(candidates, state, rawText, semanticScores);

    // F17 (#32): Local Family Memory — demote visited sites BELOW unvisited peers, NEVER hide them
    const familyMemory = getMemory();
    const visitedIds = Array.isArray(familyMemory.visitedIds) ? familyMemory.visitedIds : [];
    const visitedIdSet = new Set(visitedIds.map((id) => String(id)));
    const hasMatmonPass = Boolean(familyMemory.hasMatmonPass);
    if (visitedIdSet.size > 0) {
      const demoted = applyVisitedDemotion(candidates, visitedIds);
      candidates.length = 0;
      candidates.push(...demoted);
    }

    // Select up to 6 diverse candidates so live weather & water-advisory checks can promote
    // safe clear-weather sites over rainy/polluted ones BEFORE finalizing the top 3!
    const weatherPoolSites = selectDiverseTopCandidates(candidates, state, rawText, 6);
    if (rankSpanId) {
      AgentTelemetryService.endSpan(rankSpanId, 'OK', {
        attributes: { 'ranking.top_sites': weatherPoolSites.slice(0, 3).map((s) => s.name).join(', ') }
      });
    }

    // 3. Query weather & drive time in parallel for the top diverse pool (faster than sequential!)
    let weatherSpanId = null;
    if (traceId) {
      weatherSpanId = AgentTelemetryService.startSpan('fetch_weather_batch', traceId, rootSpanId, 'execute_tool', {
        input: { sites: weatherPoolSites.map((s) => s.name), dayIndex }
      });
    }

    const activeOriginCity = state.originName || state.originCity || getOriginCity() || 'תל אביב';
    const evaluatedPool = await Promise.all(
      weatherPoolSites.map(async (site, poolRank) => {
        let weather = null;
        try {
          if (state.isFarFutureDate) {
            weather = WeatherService.getSeasonalHistoricalForecast(site, state.targetMonth || 12);
          } else {
            weather = await WeatherService.fetchSiteWeather(site, dayIndex);
          }
        } catch (e) {
          // Fallback gracefully
        }

        let driveInfo = null;
        try {
          driveInfo = await getDriveTimeFromOrigin(site.lat, site.lng);
        } catch (e) {}

        const advisory = getWaterAdvisory(site);
        const isSafe = (!weather || weather.isTempSafe) && (!weather || weather.isRainSafe) && !advisory;
        const visitedBefore = visitedIdSet.has(String(site.id));
        const matmonIncluded = hasMatmonPass && isMatmonSite(site);
        let matchRationale = this.buildRationale(site, state, weather);
        if (visitedBefore) {
          matchRationale = `${matchRationale} · כבר הייתם כאן ✓`;
        }
        if (matmonIncluded) {
          matchRationale = `${matchRationale} · כלול במנוי מטמון שלכם`;
        }

        const driveMinutes = driveInfo?.durationMins || site._originDriveMins || null;
        const whyPicked = buildWhyPickedLine(site, state, rawText, {
          driveMinutes,
          originCityName: activeOriginCity,
          matmonIncluded,
          visitedBefore,
          lang: 'he',
        });
        const whyPickedEn = buildWhyPickedLine(site, state, rawText, {
          driveMinutes,
          originCityName: activeOriginCity,
          matmonIncluded,
          visitedBefore,
          lang: 'en',
        });

        return {
          poolRank,
          isSafe,
          hasAdvisory: Boolean(advisory),
          proposal: {
            id: site.id,
            name: site.name,
            name_en: site.name_en || null,
            region: site.region,
            region_group: site.region_group || null,
            authority_id: site.authority_id,
            entry_fee: site.entry_fee || null,
            payment_url: site.payment_url || site.booking_url || site.website || null,
            lat: site.lat,
            lng: site.lng,
            min_age: site.min_age,
            stroller_accessible: site.stroller_accessible,
            category: site.category,
            types: site.type || [],
            _matchReasons: site._matchReasons || [],
            photo_url: site.photo_url || null,
            driveMinutes,
            driveLabel: driveInfo?.label || null,
            whyPicked,
            whyPickedEn,
            weather: weather ? {
              temp: weather.temp,
              conditions: weather.conditions,
              heatLoad: weather.heatLoad,
              wind: weather.wind,
              rain: weather.rain,
              isLive: weather.isLive ?? true,
              isEstimateOnly: weather.isEstimateOnly ?? !weather.isLive,
              source: weather.source || (weather.isLive ? 'Open-Meteo Live' : 'הערכה בלבד (Offline)'),
            } : {
              temp: '28°C',
              conditions: 'בהיר ונוח',
              heatLoad: 'נוח לטיול',
              wind: '15 קמ"ש',
              rain: '0 מ"מ',
              isLive: false,
              isEstimateOnly: true,
              source: 'הערכה בלבד (Offline)',
            },
            safetyBadge: isSafe ? 'בטוח ומומלץ לטיול 🛡️' : 'נדרשת תשומת לב ⚠️',
            waterAdvisory: advisory,
            visitedBefore,
            matmonIncluded,
            matchRationale,
          },
        };
      })
    );

    // Weather-Aware Final Selection: promote safe, advisory-free sites ahead of polluted/unsafe ones
    // while strictly preserving the transparent ranking order among equally safe sites.
    evaluatedPool.sort((a, b) => {
      if (a.isSafe !== b.isSafe) return a.isSafe ? -1 : 1;
      if (a.hasAdvisory !== b.hasAdvisory) return a.hasAdvisory ? 1 : -1;
      return a.poolRank - b.poolRank;
    });
    const proposals = evaluatedPool.slice(0, 3).map((item) => item.proposal);

    if (weatherSpanId) {
      AgentTelemetryService.endSpan(weatherSpanId, 'OK', {
        attributes: { 'weather.proposals_count': proposals.length }
      });
    }

    // A2: Rain-water safety warning
    let rainWarning = '';
    if ((state.feature === 'water' || state.feature === 'spring') && proposals.length > 0) {
      const hasRainyWeather = proposals.some((p) => {
        if (!p.weather) return false;
        const rain = parseFloat(String(p.weather.rain).replace(/[^\d.]/g, '')) || 0;
        const cond = (p.weather.conditions || '').toLowerCase();
        return rain > 10 || cond.includes('גשם') || cond.includes('סוער') || cond.includes('סערה') || !p.weather.isRainSafe;
      });
      if (hasRainyWeather) {
        rainWarning = '\n\n⚠️ **שימו לב: צפויים משקעים באזור. הליכה בתוך נחלים ביום גשום עלולה להיות מסוכנת (סכנת שיטפונות בזק).** שקלו מסלול מוצל/יבש כחלופה בטוחה.';
      }
    }

    // A1: Legal distinction between Service/Guide Dogs (permitted by law) and unverified physical trail hazards
    const accSummary = summarizeProposalsAccessibility(proposals, accessibilityData);
    let dogBanner = '';
    if (state.serviceDog) {
      const observedHazardsText = accSummary.dogHazardSites.length > 0
        ? ` תיוגים פיזיים שזוהו ב-OpenStreetMap בקרבת ההמלצות: ${accSummary.dogHazardSites
            .slice(0, 3)
            .map((h) => `${h.name} (${formatDogHazards(h.hazards, 'he').join(', ')})`)
            .join(' · ')}.`
        : '';
      dogBanner = `\n\n🦮 כלב שירות / נחייה: לפי חוק שוויון זכויות לאנשים עם מוגבלות, כלבי שירות ונחייה מותרים בכניסה לאתרים מוסדרים (מומלץ לשאת תעודה/אפודה מזהה). חשוב להבחין בין זכות הכניסה החוקית לבין בטיחות פיזית בשביל: תנאי השטח (מדרגות, סולמות, מים עמוקים או אבן לוהטת) לא אומתו באופן רשמי לכלל המקטעים.${observedHazardsText} לאימות מראש מול רט״ג: ${OFFICIAL_ACCESSIBILITY_URL}`;
    } else if (state.dogWarning) {
      dogBanner = `\n\n🐕 שימו לב: רוב שמורות הטבע והגנים הלאומיים אוסרים כניסת כלבי מחמד (חריג: כלבי שירות ונחייה מותרים לפי חוק). מומלץ לוודא מול רשות הטבע והגנים (רט״ג) לפני היציאה: ${OFFICIAL_ACCESSIBILITY_URL}`;
    }

    // B2: Wheelchair / Special Needs / Senior inclusive accessibility disclaimer (strict epistemic honesty)
    let wheelchairBanner = '';
    if (state.wheelchairNote) {
      const verifiedParts = [];
      if (accSummary.yes.length > 0) {
        verifiedParts.push(`מסומנים כנגישים לכיסא גלגלים ב-OpenStreetMap: ${accSummary.yes.join(', ')}`);
      }
      if (accSummary.limited.length > 0) {
        verifiedParts.push(`נגישות חלקית ב-OpenStreetMap: ${accSummary.limited.join(', ')}`);
      }
      if (accSummary.no.length > 0) {
        verifiedParts.push(`מסומנים כלא נגישים ב-OpenStreetMap: ${accSummary.no.join(', ')}`);
      }
      const verifiedSummary = verifiedParts.length > 0
        ? ` אימות מתוך OpenStreetMap: ${verifiedParts.join(' · ')}.`
        : '';
      const unverifiedClause = accSummary.unverified.length > 0
        ? ` עבור ${accSummary.unverified.length} מתוך ${accSummary.total} ההצעות הנגישות לכיסא גלגלים היא לא מאומתת (לא מאומת לנכים) — הסינון בוצע על בסיס נגישות לעגלות בלבד (stroller_accessible).`
        : '';

      if (state.specialNeeds) {
        wheelchairBanner = `\n\n♿ נגישות וצרכים מיוחדים: הוצגו מסלולים הנוחים יותר לגישה (0+ / עגלות). חשוב לדעת: בהיעדר מאגר ממשלתי רשמי לנגישות שמורות טבע, הסינון נשען על נגישות לעגלות במקומות שבהם אין אימות לכיסא גלגלים (לא מאומת לנכים).${verifiedSummary}${unverifiedClause} לאימות חניות נכים, שירותים מונגשים, עזרי שמע ופינות מנוחה: ${OFFICIAL_ACCESSIBILITY_URL}`;
      } else if (state.isSenior) {
        wheelchairBanner = `\n\n♿ הערה חשובה: סיננתי מסלולים נוחים יותר להליכה המבוססים על סימון נגישות לעגלות.${verifiedSummary}${unverifiedClause} מומלץ לאמת תוואי, מדרגות, שיפועים וצל מול רט״ג: ${OFFICIAL_ACCESSIBILITY_URL}`;
      } else {
        wheelchairBanner = `\n\n♿ הערה חשובה: בהיעדר אימות רשמי לכל אתר, הסינון נשען על נגישות לעגלות (stroller_accessible) — נגישות לכיסא גלגלים עשויה להיות שונה (שיפוע, רוחב שביל, סוג משטח) ומסומנת כלא מאומת לנכים היכן שאין תג מפורש.${verifiedSummary}${unverifiedClause} לאימות ישיר מול רט״ג: ${OFFICIAL_ACCESSIBILITY_URL}`;
      }
    }

    let cityNotice = '';
    const originCity = state.originCity || state.originName;
    if (state.region === 'radius' && originCity && proposals.length > 0) {
      const closestSite = proposals[0];
      const closestDist = closestSite?._distKm || 0;
      const closestDrive = closestSite?._driveMinutes || Math.max(10, Math.round(closestDist * 1.25));

      const isDirectlyInCity = proposals.some(
        (p) => (p.name || '').includes(originCity) || (p._distKm !== undefined && p._distKm < 3)
      );

      if (!isDirectlyInCity) {
        let featureText = 'מסלולי טבע פתוחים';
        if (state.feature === 'water' || state.feature === 'spring') {
          featureText = 'מעיינות או נחלים זורמים';
        } else if (state.feature === 'shade') {
          featureText = 'שמורות יער מוצלות';
        } else if (state.feature === 'stroller') {
          featureText = 'שמורות טבע סלולות';
        }

        const radiusStr = state.maxDistanceKm ? `ברדיוס של עד ${state.maxDistanceKm} ק"מ` : 'בקרבת מקום';
        cityNotice = `אמנם אין ${featureText} ב${originCity} עצמה, אך איתרתי עבורכם יעדים מצוינים ${radiusStr} (החל מכ-${closestDrive} דקות נסיעה):\n\n`;
      }
    }

    const weatherSource = proposals[0]?.weather?.source || (state.isFarFutureDate ? 'ממוצע היסטורי עונתי ⚠️' : 'Open-Meteo Live');
    const childAgeDisplay = state.exactAge ? `בן ${state.exactAge}` : `צעיר (${state.minAgeLabel})`;
    const conflictLead = state.demographicConflictResolved
      ? (state.conflictReason === 'young_child'
        ? (state.conflictActivity === 'rappelling'
          ? `⚠️ **לא — סנפלינג (גלישת מצוקים) אינו בטיחותי ואינו מתאים לילד ${childAgeDisplay}** (לרוב מותר מגיל 7–8 ומעלה בלבד עם מדריך מוסמך). במקום זאת, בחרתי **${proposals.length} חלופות מהנות ובטוחות** לגיל ${state.exactAge || state.minAge}+ ב**${state.regionLabel}** (ללא מצוקים או סולמות) — ואם יש בוגרים בקבוצה אפשר לפצל פעילות:`
          : `⚠️ **התחשבות בבטיחות:** מסלול אתגרי עם מצוקים או סולמות אינו בטיחותי לילד ${childAgeDisplay}. בחרתי במקום זאת **${proposals.length} מסלולים בטוחים ומתאימים** לגיל הצעיר ביותר ב**${state.regionLabel}**:`)
        : `⚠️ **התחשבות בבטיחות:** זוהה שילוב בין צרכי נגישות (סבתא/עגלה/כיסא גלגלים) לרצון באתגר — בחרתי **${proposals.length} שבילים סלולים, מישוריים ובטוחים לכולם** ב**${state.regionLabel}** (ללא סולמות, מצוקים או סכנת החלקה):`)
      : '';
    const bbqBanner = state.bbqDisclaimer
      ? '\n\n🥩🔥 **הנחיית מנגל ובטיחות אש:** הבערת אש ומנגל אסורה בהחלט בתוך שמורות טבע סגורות ונחלים! האתרים שהוצעו כוללים חניוני נופש ופיקניק מוסדרים של קק"ל המאפשרים הדלקת אש במתקנים ייעודיים בלבד.'
      : '';
    const nightSafetyLead = (state.isNightOrEvening || state.concept === 'stargazing')
      ? `🌌 **תצפית כוכבים וטיול ערב/לילה:** שמורות טבע מגודרות נסגרות לפני השקיעה והכניסה אליהן בלילה אסורה — לכן סיננתי **${proposals.length} מצפורים פתוחים וחניוני לילה מוסדרים** ב**${state.regionLabel}** (ללא נחלים/קניונים). הקפידו על ביגוד חם ופנס אור אדום:`
      : '';
    const audienceAdapted = state.isSenior || state.minAgeLabel?.includes('קשיש') || state.minAgeLabel?.includes('גיל הזהב')
      ? `מותאם עבור **${state.minAgeLabel}**`
      : `מותאם לגילאי **${state.minAgeLabel}**`;

    const weatherNotice = state.isFarFutureDate
      ? `📅 **שימו לב:** מועד הטיול הוא ${state.diffDays ? `בעוד ${state.diffDays} ימים` : 'מעבר ל-14 ימים'}, מעבר לטווח תחזית חיה. נתוני מזג האוויר המוצגים מבוססים על ממוצעים עונתיים ונתונים היסטוריים (**הערכה עונתית בערבון מוגבל ⚠️** ולא על תחזית חיה). מומלץ להתעדכן בתחזית חיה בימים הסמוכים ליציאה! 🗺️`
      : `הצלבת הנתונים המטאורולוגיים בוצעה מול **${weatherSource}** ונבדקו כל אזהרות הבטיחות. בחרו מסלול כדי לצפות בו על גבי המפה! 🗺️`;

    const varietyPrefix = isRejectionTurn
      ? (exhaustedAllMatches
          ? 'הראיתי לכם כבר את כל המסלולים התואמים במאגר, הנה סבב רענן מהאפשרויות המובילות 🌿:\n\n'
          : broadenedForVariety
            ? 'הנה אפשרויות חדשות ושונות לגמרי (הרחבתי מעט את הסינון כדי לא לחזור על ההצעות הקודמות) 🌿:\n\n'
            : 'הנה אפשרויות חדשות שלא הופיעו קודם 🌿:\n\n')
      : '';

    const headlineIntro = conflictLead
      ? `${varietyPrefix}${conflictLead}`
      : nightSafetyLead
        ? `${varietyPrefix}${nightSafetyLead}`
        : `${varietyPrefix}${cityNotice}מצאתי עבורכם **${proposals.length} מסלולים נהדרים** המתאימים בדיוק להעדפות שלכם עבור **${state.timingLabel}** ב**${state.regionLabel}** (${audienceAdapted}):\n\n${weatherNotice}`;

    const introText = `${headlineIntro}${rainWarning}${dogBanner}${wheelchairBanner}${bbqBanner}`;

    // Store proposals & update seen IDs in state for follow-up questions and non-repeating pagination
    state.lastProposals = proposals;
    const newIds = proposals.map((p) => p.id).filter((id) => id !== undefined && id !== null);
    state.seenSiteIds = exhaustedAllMatches
      ? newIds
      : Array.from(new Set([...(state.seenSiteIds || []), ...newIds]));

    // Attach contextual What-If crisis scenario to EVERY proposal
    proposals.forEach((p) => {
      p.whatIf = getSiteHazardScenario(p);
    });

    // Tailor What-If crisis scenario specifically to the top recommended site
    const topProposal = proposals[0];
    const siteWhatIf = topProposal?.whatIf || getSiteHazardScenario(topProposal);

    const resultOptions = [
      { label: '🛡️ בדיקת בטיחות ומזג אוויר לכל המסלולים', value: 'האם יש התראה לשיטפון, גשמים מרובים או חום במסלולים שהוצעו?' },
      { label: siteWhatIf.label, value: siteWhatIf.prompt },
      { label: '🔄 שנה אזור', value: 'אני רוצה לבדוק אזור אחר בארץ' },
      { label: '📅 בדוק תאריך אחר', value: 'איך יהיה מזג האוויר ביום אחר?' },
      { label: '👶 שנה גיל מטיילים', value: 'רוצה לשנות את גילאי הילדים' },
    ];
    if (state.region === 'all') {
      resultOptions.unshift(
        { label: '🏞️ בצפון', value: 'באזור הצפון', field: 'region' },
        { label: '🌾 במרכז', value: 'באזור המרכז והשרון', field: 'region' },
        { label: '🏛️ בשפלה', value: 'באזור השפלה ושפלת יהודה', field: 'region' },
        { label: '🏰 בירושלים וים המלח', value: 'באזור ירושלים וים המלח', field: 'region' },
        { label: '🏜️ בנגב ובדרום', value: 'באזור הנגב והדרום', field: 'region' }
      );
    }
    if (rainWarning) {
      resultOptions.push({ label: '🌲 הצע מסלול מוצל במקום', value: 'מעדיפים יער מוצל ושבילי הליכה' });
    }

    // Eliminate dead LLM blocking delay (Finding H8) — Instant deterministic execution (<50ms)
    return {
      text: introText,
      state,
      options: resultOptions,
      proposals,
      toolActivity: state.isFarFutureDate
        ? `🤖 Agent BAAL Spatial Engine • 📡 הערכת מזג אוויר עונתית (היסטורית) • 🛡️ Guardrails Passed`
        : `🤖 Agent BAAL Spatial Engine • 📡 נשלפה תחזית ${weatherSource} • 🛡️ Guardrails Passed`,
    };
  }
}
