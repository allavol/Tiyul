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
    brandTitle: 'טיולי',
    brandSubtitle: 'לאן יוצאים היום?',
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
    catAntiquities: '🏛️ עתיקות ומורשת',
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
    chatFooter: '🌿 141 אתרים מאומתים בקו הירוק • נתוני רט״ג וקק״ל • ללא הרשמה',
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
    consentText: 'עזרו לשפר את "טיולי" באמצעות סטטיסטיקת שימוש אנונימית (GA4, ללא מידע אישי).',
    consentAccept: 'אישור',
    consentDecline: 'לא תודה',
  },
  en: {
    brandTitle: 'Tiyuli',
    brandSubtitle: 'Where to hike today?',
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
    catAntiquities: '🏛️ Antiquities & Heritage',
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
    chatFooter: '🌿 141 Verified Green-Line Sites (INPA / KKL / OSM) • No Sign-Up',
    chatWelcome:
      'Welcome! 🧭 I am Tiyuli — an autonomous $0-cost AI hiking advisor for Israel.\n\nTry a one-tap demo prompt below or ask for a region, kids\' age, and date (Hebrew or English):',
    // Onboarding
    obTitle: 'Hi! 👋 I am your AI Hiking Advisor',
    obSub: 'Describe your trip — I match 141 verified Israeli trails with live weather & safety guardrails',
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

const CITY_EN_MAP = {
  'תל אביב': 'Tel Aviv',
  'ירושלים': 'Jerusalem',
  'חיפה': 'Haifa',
  'באר שבע': 'Beer Sheva',
  'אילת': 'Eilat',
  'נתניה': 'Netanya',
  'ראשון לציון': 'Rishon LeZion',
  'פתח תקווה': 'Petah Tikva',
  'אשדוד': 'Ashdod',
  'מודיעין': 'Modiin',
  'טבריה': 'Tiberias',
  'צפת': 'Safed',
  'מצפה רמון': 'Mitzpe Ramon',
  'מרכז / שרון': 'Center / Sharon',
};

export function getCityDisplayName(city, lang = 'he') {
  if (!city) return '';
  if (lang !== 'en') return city;
  return CITY_EN_MAP[city] || city;
}

const REGION_GROUP_EN = {
  north: 'North & Galilee',
  haifa_carmel: 'Haifa & Carmel',
  center: 'Center & Sharon',
  jerusalem: 'Jerusalem Hills',
  shephelah: 'Judean Lowlands',
  south: 'South & Negev',
  golan: 'Golan Heights',
  upper_galilee: 'Upper Galilee',
  west_galilee: 'Western Galilee',
  carmel: 'Mount Carmel',
  radius: 'Nearby Area',
  all: 'All Israel',
};

export function translateRegionGroup(regionKey, lang = 'he', fallback = '') {
  if (lang !== 'en') return fallback || regionKey || '';
  return REGION_GROUP_EN[regionKey] || fallback || 'Israel';
}

export function translateAgeLabel(minAge, lang = 'he', fallback = '') {
  if (lang !== 'en') return fallback || `גיל ${minAge ?? 0}+`;
  const age = Number(minAge ?? 0);
  if (age <= 0) return '0+ (Strollers)';
  if (age <= 4) return '4+ (Young Kids)';
  if (age <= 7) return '7+ (Juniors)';
  return `${age}+ (Adventure)`;
}

// Ordered most-specific first (e.g. 'מחרתיים' before 'מחר', 'לא משנה לי / כל הארץ' before 'כל הארץ')
const OPTION_EN_ENTRIES = [
  ['בדיקת בטיחות ומזג אוויר לכל המסלולים', 'Safety & Weather Check for All Picks'],
  ['לא משנה לי / כל הארץ', 'Anywhere in Israel'],
  ['לא משנה לי האזור', 'Anywhere in Israel'],
  ['בכל הארץ', 'Anywhere in Israel'],
  ['לא משנה לי / הכל מתאים', 'Any Trail Style'],
  ['לא משנה לי סגנון המסלול', 'Any Trail Style'],
  ['לא משנה לי התאריך', 'Any Date (Flexible)'],
  ['לכל הגילאים / לא משנה', 'All Ages (Flexible)'],
  ['לכל הגילאים', 'All Ages (0+)'],
  ['השפלה (שפלת יהודה)', 'Judean Lowlands (Shephelah)'],
  ['באזור השפלה ושפלת יהודה', 'Judean Lowlands (Shephelah)'],
  ['שפלת יהודה', 'Judean Lowlands'],
  ['השפלה', 'Judean Lowlands'],
  ['צפון (גליל, גולן וכרמל)', 'North & Galilee'],
  ['באזור הצפון', 'North & Galilee'],
  ['מרכז והשרון', 'Center & Sharon'],
  ['באזור המרכז והשרון', 'Center & Sharon'],
  ['ירושלים וים המלח', 'Jerusalem & Dead Sea'],
  ['באזור ירושלים וים המלח', 'Jerusalem & Dead Sea'],
  ['נגב ודרום', 'South & Negev'],
  ['באזור הנגב והדרום', 'South & Negev'],
  ['סוף השבוע (שבת)', 'This Weekend (Sat)'],
  ['מתכננים לסוף השבוע', 'This Weekend'],
  ['סוף השבוע', 'This Weekend'],
  ['מתכננים למחרתיים', 'In 2 Days'],
  ['מחרתיים', 'In 2 Days'],
  ['מתכננים למחר', 'Tomorrow'],
  ['מחר', 'Tomorrow'],
  ['מתכננים להיום', 'Today'],
  ['היום', 'Today'],
  ['0+ (תינוק / עגלה)', '0+ (Baby / Stroller)'],
  ['מטיילים עם עגלה ותינוק', '0+ (Baby / Stroller)'],
  ['4+ (ילדים קטנים)', '4+ (Young Kids)'],
  ['הילד הצעיר בן 4', '4+ (Young Kids)'],
  ['7+ (ילדים בוגרים)', '7+ (Older Kids)'],
  ['הילד הצעיר בן 7', '7+ (Older Kids)'],
  ['10+ (נוער / מבוגרים)', '10+ (Teens & Adults)'],
  ['כולם בני 10 ומעלה', '10+ (Teens & Adults)'],
  ['הליכה בתוך המים', 'Water & Stream Walk'],
  ['רוצים מסלול רטוב', 'Water & Stream Walk'],
  ['מעיין / בריכת שכשוך', 'Spring / Swimming Pool'],
  ['מחפשים מעיין', 'Spring / Swimming Pool'],
  ['יער מוצל וקריר', 'Shaded Cool Forest'],
  ['יער מוצל', 'Shaded Forest'],
  ['סנפלינג / מסלול אתגרי', 'Adventure / Challenging'],
  ['מסלול אתגרי', 'Adventure Trail'],
  ['עתיקות ותצפית', 'Antiquities & Views'],
  ['תצפית ועתיקות', 'Scenic Views & Heritage'],
  ['תצפית נוף', 'Scenic Views & Heritage'],
  ['גם וגם / שילוב סגנונות', 'Mix of Styles'],
  ['גם וגם', 'Mix of Styles'],
  ['הכל מתאים', 'Any Style'],
  ['חזרה לתכנון טיול רגיל', 'Back to Regular Trip Planning'],
  ['תכנן טיול באזור אחר', 'Plan Trip in Another Region'],
  ['בדיקת בטיחות ומזג אוויר לכל המסלולים', 'Check Weather & Safety for All Trails'],
  ['תצפית כוכבים במכתש רמון', 'Stargazing in Ramon Crater'],
  ['חניון לילה מוסדר בדרום', 'Night Campground in the South'],
  ['טיול יום רגיל בצפון', 'Daytime Hike in the North'],
  ['חזרה לצ\'אט הטיולים הרגיל', 'Back to Regular Trip Chat'],
  ['תכנן טיול חדש', 'Plan a New Trip'],
  ['מסלול קל לעגלות', 'Easy Stroller Trail'],
  ['טיול מוצל בצפון למחר', 'Shaded North Hike Tomorrow'],
  ['טיול מוצל בצפון', 'Shaded North Hike'],
  ['שנה מועד / תאריך', 'Change Date / Timing'],
  ['הצג שוב את ההמלצות', 'Show Recommendations Again'],
  ['חזרה לתוצאות', 'Back to Results'],
  ['עוד אפשרויות למסלול זה', 'More Options for This Trail'],
  ['עוד אפשרויות', 'More Options'],
  ['שנה אזור', 'Change Region'],
  ['אזור אחר בארץ', 'Change Region'],
  ['שנה גיל מטיילים', "Change Kids' Age"],
  ['לשנות את גילאי הילדים', "Change Kids' Age"],
  ['בדוק תאריך אחר', 'Check Another Date'],
  ['מזג האוויר ביום אחר', 'Check Another Date'],
  ['בדוק יום אחר', 'Check Another Day'],
  ['הצע מסלול מוצל במקום', 'Suggest Shaded Alternative'],
  ['תכנן טיול לכאן', 'Plan Trip Here'],
  ['חפש מסלול אחר באזור', 'Another Trail Nearby'],
  ['התחל מחדש', 'Start Over'],
  ['תפתיע אותי', 'Surprise Me!'],
  ['צפון', 'North'],
  ['מרכז', 'Center'],
  ['ירושלים', 'Jerusalem'],
  ['דרום', 'South'],
];

export function translateOptionLabel(label, lang = 'he') {
  if (lang !== 'en' || !label) return label || '';
  const stripped = label.replace(/^[^\u0590-\u05FFA-Za-z0-9+]+/, '').trim();
  if (!/[\u0590-\u05FF]/.test(stripped)) return stripped || label;
  for (const [he, en] of OPTION_EN_ENTRIES) {
    if (stripped.includes(he)) return en;
  }
  return 'Explore Option';
}

export function formatUserTextForLang(msg, lang = 'he') {
  if (!msg) return '';
  if (lang !== 'en') return msg.text || '';
  if (msg.displayTextEn) return msg.displayTextEn;
  const raw = msg.text || '';
  if (!/[\u0590-\u05FF]/.test(raw)) return raw;
  for (const [he, en] of OPTION_EN_ENTRIES) {
    if (raw.includes(he)) return en;
  }
  return raw;
}

const FEATURE_EN_MAP = {
  water: 'Streams & Water',
  spring: 'Spring & Pool',
  shade: 'Shaded Forest',
  stroller: 'Stroller Accessible',
  view: 'Scenic Views',
  history: 'Heritage & Ruins',
  adventure: 'Adventure Trail',
  challenge: 'Adventure Trail',
  dry: 'Dry Trail (No Water)',
  any: 'Best Overall Picks',
};

const DAY_NUM_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function translateContextPill(key, state, lang = 'he') {
  if (lang !== 'en') {
    if (key === 'region') return state.regionLabel;
    if (key === 'timing') return state.timingLabel;
    if (key === 'minAge') return state.minAgeLabel;
    if (key === 'feature') return state.featureLabel;
    return '';
  }
  if (key === 'region') {
    if (state.subRegionKeyword === 'crater') return 'Makhtesh Ramon & Craters';
    return translateRegionGroup(state.region, 'en', 'Israel');
  }
  if (key === 'timing') {
    if (state.timing === 'today') return 'Today';
    if (state.timing === 'tomorrow') return 'Tomorrow';
    if (state.timing === 'day_after') return 'In 2 Days';
    if (state.timing === 'weekend') return 'This Weekend';
    if (typeof state.timing === 'string' && state.timing.startsWith('day_')) {
      const idx = parseInt(state.timing.slice(4), 10);
      if (!Number.isNaN(idx) && DAY_NUM_EN[idx]) return DAY_NUM_EN[idx];
    }
    if (typeof state.timing === 'string' && state.timing.startsWith('calendar_')) {
      const [, d, m] = state.timing.split('_');
      if (d && m) return `${d}/${m}`;
    }
    return 'Selected Date';
  }
  if (key === 'minAge') return translateAgeLabel(state.minAge, 'en');
  if (key === 'feature') return FEATURE_EN_MAP[state.feature] || 'Curated Nature';
  return '';
}

export function formatBotTextForLang(msg, lang = 'he') {
  if (lang !== 'en' || !msg) return msg?.text || '';
  if (msg.id === 'welcome') return TRANSLATIONS.en.chatWelcome;
  const raw = msg.text || '';
  // Already English
  if (!/[\u0590-\u05FF]/.test(raw)) return raw;

  if (Array.isArray(msg.proposals) && msg.proposals.length > 0) {
    const names = msg.proposals.map((p) => getAssetDisplayName(p, 'en')).join(', ');
    if (raw.includes('What-If') || raw.includes('תרחיש')) {
      return `Safety Simulation (What-If): Extreme hazard detected on the selected trail. Automatically rerouted to the nearest verified Safe Haven:\n${names}\n\nTap the card below to view it on the map.`;
    }
    const safetyNote = raw.includes('התחשבות בבטיחות')
      ? '\n\nSafety Priority: Adjusted trail difficulty to match the youngest hiker in your group.'
      : '';
    return `Found ${msg.proposals.length} safety-verified Israeli trail${msg.proposals.length > 1 ? 's' : ''} matching your filters (weather, age & guardrails checked):\n${names}${safetyNote}\n\nTap any trail below to zoom in on the map and inspect live hourly weather & What-If safety.`;
  }

  // Context-aware English clarification prompts (prevents repeating generic text!)
  if (raw.includes('אופסו בהצלחה')) {
    return 'Conversation reset! Which region in Israel would you like to explore?';
  }
  if (raw.includes('באיזה') && raw.includes('אזור')) {
    return 'Got it! Which region of Israel would you like to hike in?';
  }
  if (raw.includes('מתי') && raw.includes('מתכננים')) {
    return 'Got it! When are you planning to go on your hike?';
  }
  if (raw.includes('גיל המטייל הצעיר')) {
    return 'Great! What is the age of the youngest hiker joining you?';
  }
  if (raw.includes('סגנון מסלול')) {
    return 'Almost ready! What trail style fits your group best?';
  }
  if (raw.includes('100') && raw.includes('101')) {
    return 'Emergency Field Protocol: 100 Police & Rescue | 101 MDA Medical | 102 Fire & Rescue | 112 Cellular Emergency. Stay together, move to high ground during floods, and share your GPS coordinates.';
  }
  if (raw.includes('מחוץ לגבולות') || raw.includes('בישראל בלבד')) {
    return 'I specialize exclusively in verified nature reserves, national parks, and hiking trails within safe Israeli borders. Pick a region in Israel to get started!';
  }
  if (raw.includes('אין סיכוי לראות שיטפון')) {
    return 'Live hydrological forecast check: No flash flood risk is currently forecasted for the Judean Desert / Dead Sea basins. Desert trails are dry and clear for hiking.';
  }
  if (raw.includes('אפשרות לשיטפונות')) {
    return 'Flash Flood Advisory: Precipitation detected over desert drainage basins. Do not enter canyons or streambeds — view only from elevated official lookouts.';
  }
  return 'Tell me your preferred region in Israel (North, Center, Judean Lowlands, Jerusalem, South / Makhtesh Ramon), kids\' ages, and trip day — or pick a quick option below.';
}

