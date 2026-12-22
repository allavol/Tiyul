/**
 * translations.js — Lightweight $0 Bilingual Localization (Hebrew RTL <-> English LTR)
 *
 * Implements MOD-01 / EP-01.1 (D-014):
 * - Native Hebrew RTL ('he', dir='rtl') default for Israeli families
 * - Instant English LTR ('en', dir='ltr') toggle + `?lang=en` deep-link for LinkedIn evaluators
 */

export const LANG_STORAGE_KEY = 'tiyuli_lang';

export const TRANSLATIONS = {
  he: {
    brandTitle: 'לאן נטייל?',
    sitesCountSuffix: 'אתרים',
    langToggleLabel: 'EN',
    langToggleTitle: 'Switch interface to English (LTR)',
    originPrefix: 'מ',
    originTitle: 'נקודת מוצא לחישוב זמני נסיעה ועומסי פקקים',
    allRegions: 'כל האזורים',
    regionNorth: '🌲 צפון וגליל',
    regionHaifaCarmel: '⛰️ חיפה והכרמל',
    regionCenter: '🌾 מרכז ושרון',
    regionJerusalem: '🕍 ירושלים וההר',
    regionShephelah: '🏛️ השפלה',
    regionSouth: '☀️ דרום ונגב',
    allCategories: 'כל סוגי הטיול',
    catWater: '💧 מים ונחלים',
    catNature: '🌿 טבע וחי בר',
    catDesert: '🏜️ מדבר ונגב',
    catCoast: '🏖️ חוף וים',
    catSafeHaven: '🛡️ מקלטים בטוחים',
    allLevels: 'כל הרמות',
    lvlStroller: '🟢 קל — עגלות (0+)',
    lvlKids: '🟡 קל — ילדים (4+)',
    lvlJuniors: '🟠 בינוני — לכת (7+)',
    lvlChallenge: '🔴 מאתגר — 10+',
    outOfHorizon: '⚠️ מחוץ לתחזית',
    today: 'היום',
    daysAheadPrefix: '+',
    daysAheadSuffix: ' ימים',
    reset: 'איפוס',
    resetTitle: 'איפוס פילטרים וחיפוש',
    close: 'סגור',
    // Crisis strip & buttons
    safetyCheckTitle: 'בדוק תרחיש בטיחות',
    simFlood: 'גשם / שיטפון',
    simFloodTitle: 'סמלץ גשם כבד — הסוכן יחסום אתרי שיטפון וינתב למקלט הקרוב',
    simHeat: 'שרב קיצוני',
    simHeatTitle: 'סמלץ שרב קיצוני — הסוכן יחסום אתרים חשופים וינתב למקלט מוצל',
    safetyCenterBtn: 'מרכז בטיחות AI',
    safetyCenterTitle: 'מרכז בטיחות והחלטות AI',
    themeToggleTitle: 'החלף מצב תצוגה',
    mobileChatTitle: 'סוכן הטיולים 🧭',
    mobileChatSub: 'תכנון מסלולים מותאם אישית',
    // Map filter pills
    mapProposals: 'הצעות',
    mapAll: 'הכל',
    mapWater: 'מים',
    mapStroller: 'עגלות',
    mapSafeNow: 'בטוח כעת',
    // Site card
    wazeCta: 'נווט ב-Waze',
    whatIfBtn: 'בדיקת What-If',
    safeAltsPrefix: 'הצג',
    safeAltsSuffix: 'חלופות בטוחות באזור',
    safeAltsHeader: 'חלופות מאובטחות',
    cardDisclaimer: 'הנתונים מבוססים על מודלים ואומדנים. חובה לוודא אישור פתיחה והתרעות באתר רט״ג טרם היציאה.',
    // Chat header & composer
    chatTitle: 'סוכן הטיולים',
    semanticReady: '🧠 סמנטיקה פעילה',
    semanticLoading: '⏳ טוען מנוע סמנטי...',
    chatResetTitle: 'איפוס שיחה',
    chatMoreTitle: 'אפשרויות נוספות ובקרת איכות',
    chatDownloadJson: 'הורד יומן ולידציה (JSON)',
    chatQualityReport: 'דיווח ובקרת איכות',
    chatPlaceholder: 'כתבו בקשה חופשית... (למשל: טיול מים מחר בצפון לגיל 4)',
    chatFooter: '🌿 נתונים רשמיים מרשות הטבע והגנים (רט״ג) • פרטיות מלאה',
    chatWelcome:
      'שלום וברוכים הבאים! 🧭 אני סוכן הטיולים החכם שלכם.\n\nספרו לי: לאן תרצו לטייל ומתי? (למשל: "רוצים לטייל מחר בצפון עם ילדים קטנים בני 3, מחפשים מים").',
    // Onboarding
    obTitle: 'שלום! 👋 אני סוכן הטיולים החכם שלך',
    obSub: 'מחפש טיול? ספר לי — אני אמצא את המקום המושלם',
    obExample: 'לדוגמה:',
    obOriginQ: 'מאיפה אתם נוסעים?',
    obOriginHint: 'לחישוב זמני נסיעה',
    obCta: 'בוא נמצא טיול 🧭',
    obDismiss: 'כבר יודע, תראה לי את המפה',
    // Analytics consent pill (F06)
    consentText: 'עזרו לשפר את "לאן נטייל?" באמצעות סטטיסטיקת שימוש אנונימית (GA4, ללא מידע אישי).',
    consentAccept: 'אישור',
    consentDecline: 'לא תודה',
  },
  en: {
    brandTitle: 'Tiyuli — Where to Hike?',
    sitesCountSuffix: 'sites',
    langToggleLabel: 'עב',
    langToggleTitle: 'החלף ממשק לעברית (RTL)',
    originPrefix: 'From ',
    originTitle: 'Departure city for drive-time and traffic estimates',
    allRegions: 'All Regions',
    regionNorth: '🌲 North & Galilee',
    regionHaifaCarmel: '⛰️ Haifa & Carmel',
    regionCenter: '🌾 Center & Sharon',
    regionJerusalem: '🕍 Jerusalem Hills',
    regionShephelah: '🏛️ Judean Lowlands (Shephelah)',
    regionSouth: '☀️ South & Negev',
    allCategories: 'All Trail Types',
    catWater: '💧 Streams & Water',
    catNature: '🌿 Nature & Wildlife',
    catDesert: '🏜️ Desert & Craters',
    catCoast: '🏖️ Coast & Sea',
    catSafeHaven: '🛡️ Safe Havens',
    allLevels: 'All Ages / Levels',
    lvlStroller: '🟢 Easy — Strollers (0+)',
    lvlKids: '🟡 Easy — Young Kids (4+)',
    lvlJuniors: '🟠 Moderate — Juniors (7+)',
    lvlChallenge: '🔴 Challenging — 10+',
    outOfHorizon: '⚠️ Beyond Forecast',
    today: 'Today',
    daysAheadPrefix: '+',
    daysAheadSuffix: 'd',
    reset: 'Reset',
    resetTitle: 'Reset all filters and search',
    close: 'Close',
    // Crisis strip & buttons
    safetyCheckTitle: 'Test AI Safety Scenario (What-If)',
    simFlood: 'Flash Flood',
    simFloodTitle: 'Simulate heavy rain — AI blocks flood-prone canyons and reroutes to nearest Safe Haven',
    simHeat: 'Extreme Heat',
    simHeatTitle: 'Simulate extreme heatwave — AI blocks exposed desert trails and reroutes to shaded Safe Haven',
    safetyCenterBtn: 'AI Safety Center',
    safetyCenterTitle: 'AI Safety Decisions & Thresholds',
    themeToggleTitle: 'Toggle Light / Dark theme',
    mobileChatTitle: 'Hiking AI Agent 🧭',
    mobileChatSub: 'Personalized safe trail planner',
    // Map filter pills
    mapProposals: 'AI Picks',
    mapAll: 'All',
    mapWater: 'Water',
    mapStroller: 'Strollers',
    mapSafeNow: 'Safe Now',
    // Site card
    wazeCta: 'Navigate (Waze)',
    whatIfBtn: 'What-If Safety',
    safeAltsPrefix: 'Show',
    safeAltsSuffix: 'Safe Alternatives Nearby',
    safeAltsHeader: 'Verified Safe Alternatives',
    cardDisclaimer: 'Estimates based on live/regional weather models. Verify official INPA trail status before departure.',
    // Chat header & composer
    chatTitle: 'Hiking AI Agent',
    semanticReady: '🧠 Semantic Active',
    semanticLoading: '⏳ Loading Semantic Engine...',
    chatResetTitle: 'Reset conversation',
    chatMoreTitle: 'More options & QA audit',
    chatDownloadJson: 'Download Validation Log (JSON)',
    chatQualityReport: 'QA & Safety Report',
    chatPlaceholder: 'Ask in English or Hebrew... (e.g., Water hike in North tomorrow, age 4)',
    chatFooter: '🌿 Verified Open GIS Data (INPA / KKL / OSM) • $0 Client-Side AI',
    chatWelcome:
      'Welcome! 🧭 I am Tiyuli — an autonomous $0-cost AI hiking advisor for Israel.\n\nTry a one-tap demo prompt below or ask for a region, kids\' age, and date (Hebrew or English):',
    // Onboarding
    obTitle: 'Hi! 👋 I am your AI Hiking Advisor',
    obSub: 'Describe your trip — I match 129 verified Israeli trails with live weather & safety guardrails',
    obExample: 'Live Example:',
    obOriginQ: 'Departing from:',
    obOriginHint: 'For drive-time estimates',
    obCta: 'Start Exploring 🧭',
    obDismiss: 'Skip — show me the map',
    // Analytics consent pill (F06)
    consentText: 'Help improve Tiyuli with anonymous usage analytics (GA4, zero personal data).',
    consentAccept: 'Accept',
    consentDecline: 'Decline',
  },
};

export const DEMO_QUICK_OPTIONS = {
  he: [
    { label: 'תפתיע אותי!', value: 'תפתיע אותי עם מסלול טיול מומלץ ומותאם להיום' },
    { label: 'טיול מים בצפון למחר (גיל 4+)', value: 'אני רוצה לטייל מחר בצפון עם ילדים קטנים בני 4, מחפשים מסלול מים' },
    { label: 'מסלול במכתש רמון (4+)', value: 'בא לי מסלול במכתש' },
    { label: 'טיול עגלות מוצל בשרון (0+)', value: 'מחפשים מסלול נגיש לעגלות מוצל בשרון לתינוק 0+' },
  ],
  en: [
    { label: '🏜️ Makhtesh Ramon Crater (Age 4+)', value: 'בא לי מסלול במכתש' },
    { label: '💧 North Water Hike Tomorrow (Age 4+)', value: 'אני רוצה לטייל מחר בצפון עם ילדים קטנים בני 4, מחפשים מסלול מים' },
    { label: '👶 Shaded Stroller Trail in Center (0+)', value: 'מחפשים מסלול נגיש לעגלות מוצל בשרון לתינוק 0+' },
    { label: '✨ Surprise Safe Trip Today', value: 'תפתיע אותי עם מסלול טיול מומלץ ומותאם להיום' },
  ],
};

export const ONBOARDING_SAMPLES = {
  he: [
    { sender: 'user', text: 'טיול עם ילד בן 4 ותינוק עם עגלה, מחר בצפון 🌿' },
    { sender: 'bot', text: 'מצוין! מצאתי 3 מסלולים מתאימים לגיל 0+ ו-4+ בצפון. מזג האוויר מחר: 24°C שמשי — תנאים אידיאליים לטיול עם עגלה 👇' },
    { sender: 'bot', text: '1. שמורת תל דן — גליל עליון · עגלה-ידידותי · נחל זורם\n2. נחל עמוד — גליל תחתון · מסלול מים · גיל 4+\n3. יער ביריה — צפת · צל מלא · 0+' },
  ],
  en: [
    { sender: 'user', text: 'Family hike in North Israel tomorrow with a 4-year-old and a stroller 🌿' },
    { sender: 'bot', text: 'Found 3 safety-verified trails for ages 0+ & 4+ in the North. Tomorrow: 24°C sunny — ideal for strollers 👇' },
    { sender: 'bot', text: '1. Tel Dan Reserve — Upper Galilee · Stroller Accessible · Flowing Stream\n2. Ein Afek — Shaded Boardwalk · 0+\n3. Biriya Forest — Safed · Full Shade · 0+' },
  ],
};

export function getInitialLang(searchStr, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  try {
    const query = typeof searchStr === 'string'
      ? searchStr
      : (typeof window !== 'undefined' ? window.location.search : '');
    const params = new URLSearchParams(query);
    const urlLang = (params.get('lang') || '').toLowerCase();
    if (urlLang === 'en' || urlLang === 'he') return urlLang;

    const stored = storage?.getItem?.(LANG_STORAGE_KEY);
    if (stored === 'en' || stored === 'he') return stored;
  } catch {
    // Ignore storage/URL errors
  }
  return 'he';
}

export function setStoredLang(lang, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  const normalized = lang === 'en' ? 'en' : 'he';
  try {
    storage?.setItem?.(LANG_STORAGE_KEY, normalized);
  } catch {
    // Ignore storage errors
  }
  return normalized;
}

export function applyDocumentLang(lang) {
  if (typeof document === 'undefined' || !document.documentElement) return;
  const isEn = lang === 'en';
  document.documentElement.lang = isEn ? 'en' : 'he';
  document.documentElement.dir = isEn ? 'ltr' : 'rtl';
}

export function t(lang, key) {
  const dict = TRANSLATIONS[lang === 'en' ? 'en' : 'he'] || TRANSLATIONS.he;
  return dict[key] ?? TRANSLATIONS.he[key] ?? key;
}

export function getAssetDisplayName(asset, lang = 'he') {
  if (!asset) return '';
  if (lang === 'en' && asset.name_en && asset.name_en.trim()) {
    return asset.name_en;
  }
  return asset.name || asset.name_en || '';
}
