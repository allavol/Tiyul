/**
 * weatherUtils.js - Shared Weather, Environmental & Age Suitability Utilities
 */

import { getDistanceKm } from './geoUtils.js';

export const isShelteredSafeHaven = (asset) => {
  if (!asset) return false;
  const vulns = asset.vulnerabilities || [];
  return asset.category === 'safe_haven' || vulns.includes('Safe Haven');
};

export const getSafeAlternatives = (
  currentAsset,
  assetsDb,
  scenario = 'NORMAL',
  dayIndex = 0,
  limit = 3,
  reason = null
) => {
  if (!currentAsset || !assetsDb || !currentAsset.lat || !currentAsset.lng) return [];

  const effectiveReason = reason || (
    scenario === 'FLOOD' ? 'rain' : scenario === 'HEATWAVE' ? 'heat' : 'general'
  );

  // Never create a circular reroute away from an already-sheltered Safe Haven for weather
  if (isShelteredSafeHaven(currentAsset) && (effectiveReason === 'rain' || effectiveReason === 'heat')) {
    return [];
  }

  const isOutdoorNightCamp = (asset) => /חניון לילה/.test(asset.name || '');

  // Filter out the current asset and enforce hazard-appropriate safety guarantees
  const safeCandidates = assetsDb.filter((asset) => {
    if (asset.id === currentAsset.id) return false;

    const waterAdv = getWaterAdvisory(asset);
    if (waterAdv && waterAdv.level === 'danger') return false;

    if (effectiveReason === 'rain') {
      // In rain/flood conditions, ONLY verified sheltered Safe Havens (never streams, ponds, or outdoor campgrounds)
      if (!isShelteredSafeHaven(asset)) return false;
      if (isOutdoorNightCamp(asset)) return false;
      if (isWaterAsset(asset)) return false;
      return true;
    }

    if (effectiveReason === 'heat') {
      const weather = getSiteWeather(asset, 'HEATWAVE', dayIndex);
      if (isShelteredSafeHaven(asset) && !isOutdoorNightCamp(asset)) return true;
      if (weather.isHeatVulnerable || asset.category === 'desert') return false;
      return weather.isTempSafe;
    }

    if (effectiveReason === 'water') {
      if (waterAdv && (waterAdv.level === 'danger' || waterAdv.level === 'warning')) return false;
      const weather = getSiteWeather(asset, scenario, dayIndex);
      return weather.isTempSafe && weather.isRainSafe;
    }

    const weather = getSiteWeather(asset, scenario, dayIndex);
    return weather.isTempSafe && weather.isRainSafe;
  });

  // Calculate distance and attach honest safety reason tag
  const withDistance = safeCandidates.map((asset) => {
    const dist = getDistanceKm(currentAsset.lat, currentAsset.lng, asset.lat, asset.lng);
    const sheltered = isShelteredSafeHaven(asset);
    const safeReasonHe = effectiveReason === 'rain'
      ? 'מקלט מוגן'
      : effectiveReason === 'heat'
        ? (sheltered ? 'מוצל / מוגן' : 'מוצל וקריר')
        : 'פתוח ובטוח';
    const safeReasonEn = effectiveReason === 'rain'
      ? 'Sheltered'
      : effectiveReason === 'heat'
        ? (sheltered ? 'Sheltered' : 'Shaded')
        : 'Open & Safe';
    return { ...asset, distanceKm: dist, safeReasonHe, safeReasonEn };
  });

  // For heat, prioritize Safe Havens first when within reasonable reach, otherwise sort by distance
  withDistance.sort((a, b) => {
    if (effectiveReason === 'heat') {
      const aHaven = isShelteredSafeHaven(a) ? 0 : 1;
      const bHaven = isShelteredSafeHaven(b) ? 0 : 1;
      if (aHaven !== bHaven && Math.abs(a.distanceKm - b.distanceKm) < 25) {
        return aHaven - bHaven;
      }
    }
    return a.distanceKm - b.distanceKm;
  });

  return withDistance.slice(0, limit);
};

/**
 * UX-03: Build exact hazard reason + matching actionable advice for forecast UI.
 * Never advises "go earlier" on a rainy day or leaves the trigger vague.
 */
export const getHazardAdvice = ({
  isTempSafe = true,
  isRainSafe = true,
  waterAdvisory = null,
  displayTemp = 20,
  hourString = '14:00',
  isEn = false,
} = {}) => {
  if (waterAdvisory?.level === 'danger') {
    return {
      reason: 'water',
      shortLabel: isEn ? `Swimming ban · ${displayTemp}°` : `אזהרת רחצה · ${displayTemp}°`,
      headline: isEn
        ? `Water advisory at ${hourString} — avoid entering the water`
        : `אזהרת רחצה ב-${hourString} — הימנעו מכניסה למים`,
    };
  }
  if (!isRainSafe) {
    return {
      reason: 'rain',
      shortLabel: isEn ? `Rain risk · ${displayTemp}°` : `סיכוי לגשם · ${displayTemp}°`,
      headline: isEn
        ? `Rain at ${hourString} (${displayTemp}°C) — pick dry trail`
        : `גשם ב-${hourString} (${displayTemp}°C) · עדיף מסלול יבש`,
    };
  }
  if (!isTempSafe) {
    return {
      reason: 'heat',
      shortLabel: isEn ? `Heat load · ${displayTemp}°` : `עומס חום · ${displayTemp}°`,
      headline: isEn
        ? `Heat load at ${hourString} (${displayTemp}°C) — start early around 08:00`
        : `עומס חום ב-${hourString} (${displayTemp}°C) — מומלץ להקדים ל-08:00`,
    };
  }
  if (waterAdvisory?.level === 'warning') {
    return {
      reason: 'warning',
      shortLabel: isEn ? `Water check · ${displayTemp}°` : `בדקו מים · ${displayTemp}°`,
      headline: isEn
        ? `Advisory at ${hourString} (${displayTemp}°C) — check water status`
        : `זהירות ב-${hourString} (${displayTemp}°C) — בדקו אזהרת מים`,
    };
  }
  return {
    reason: 'safe',
    shortLabel: isEn ? `Safe · ${displayTemp}°` : `בטוח · ${displayTemp}°`,
    headline: isEn
      ? `Safe & recommended at ${hourString}`
      : `בטוח ומומלץ לטיול ב-${hourString}`,
  };
};

/**
 * UX-02: Map NLU timing labels/values to forecast dayIndex (0..3).
 */
export const dayIndexFromTiming = (timing, now = new Date()) => {
  if (!timing) return null;
  const s = String(timing).toLowerCase();
  if (s === 'today' || s.includes('היום')) return 0;
  if (s === 'tomorrow' || s.includes('מחר')) return 1;
  if (s === 'weekend' || s === 'saturday' || s.includes('שבת') || s.includes('סוף שבוע') || s.includes('סופ')) {
    const day = now.getDay(); // 0=Sun..6=Sat
    const diff = day === 6 ? 0 : (6 - day);
    return Math.min(3, Math.max(0, diff));
  }
  if (s === 'friday' || s.includes('שישי')) {
    const day = now.getDay();
    const diff = (5 - day + 7) % 7;
    return Math.min(3, Math.max(0, diff));
  }
  return null;
};

export const AGE_TIERS_CONFIG = [
  { id: 'all', label: 'הכל' },
  { id: '0', label: '👶 גיל 0+ (עגלות)' },
  { id: '4', label: '🧒 גיל 4+ (ילדים)' },
  { id: '7', label: '🥾 גיל 7+ (לכת)' },
  { id: '10', label: '🧗 גיל 10+ (אתגרי)' },
];

/**
 * Formats authority IDs (e.g., INPA-103, KKL-204, OSM-NODE-4021) into friendly Hebrew agency labels.
 * Strictly eliminates internal technical acronyms (INPA, OSM) from user-facing views.
 */
export const formatAuthorityBadge = (authId) => {
  if (!authId || typeof authId !== 'string') return 'אתר מאומת';
  const upper = authId.toUpperCase();
  if (upper.startsWith('INPA')) return '🌿 שמורת רט״ג';
  if (upper.startsWith('KKL')) return '🌲 יער קק״ל';
  if (upper.startsWith('SPNI')) return '🦅 החברה להגנת הטבע';
  if (upper.startsWith('ITC')) return '🥾 שביל מסומן';
  if (upper.startsWith('IAA')) return '🏛️ רשות העתיקות';
  if (upper.startsWith('AGRI')) return '🌾 שביל חקלאי';
  if (upper.startsWith('MUNI') || upper.startsWith('MUN')) return '🏙️ פארק עירוני';
  if (upper.startsWith('OSM')) return '🌿 מסלול טבע פתוח';
  if (upper.startsWith('WATER')) return '💧 רשות המים';
  if (upper.startsWith('SAFE')) return '🛡️ מקלט בטוח';
  return 'אתר מאומת';
};

export const getAuthorityFullName = (authId) => {
  if (!authId || typeof authId !== 'string') return 'אתר טבע מוסדר ומאומת';
  const upper = authId.toUpperCase();
  if (upper.startsWith('INPA')) return 'רשות הטבע והגנים (רט״ג)';
  if (upper.startsWith('KKL')) return 'קרן קימת לישראל (קק״ל)';
  if (upper.startsWith('SPNI')) return 'החברה להגנת הטבע (חל״ט)';
  if (upper.startsWith('ITC')) return 'הוועדה לשבילי ישראל (שביל מסומן)';
  if (upper.startsWith('IAA')) return 'רשות העתיקות (אתר היסטורי מאומת)';
  if (upper.startsWith('AGRI')) return 'משרד החקלאות (שביל כפרי / חקלאי)';
  if (upper.startsWith('MUNI') || upper.startsWith('MUN')) return 'פארק עירוני / רשות מקומית';
  if (upper.startsWith('OSM')) return 'מיפוי שבילים פתוח (OpenStreetMap)';
  if (upper.startsWith('WATER')) return 'רשות המים ומשרד הבריאות';
  if (upper.startsWith('SAFE')) return 'מרחב מוגן ומקלט בטוח מפגעי מזג אוויר';
  return 'אתר טבע מוסדר ומאומת';
};

export const getAgeBadge = (minAge, isLightMode = false) => {
  const age = Number(minAge);
  if (age === 0) {
    return {
      label: 'גיל 0+ (עגלות)',
      shortLabel: '0+ עגלות',
      icon: '👶',
      color: isLightMode
        ? 'bg-emerald-50 text-emerald-800 border-emerald-300 shadow-sm'
        : 'bg-emerald-950/70 text-emerald-300 border-emerald-700/60',
    };
  }
  if (age <= 4) {
    return {
      label: 'גיל 4+ (ילדים)',
      shortLabel: 'גיל 4+',
      icon: '🧒',
      color: isLightMode
        ? 'bg-sky-50 text-sky-800 border-sky-300 shadow-sm'
        : 'bg-sky-950/70 text-sky-200 border-sky-700/60',
    };
  }
  if (age <= 7) {
    return {
      label: 'גיל 7+ (לכת)',
      shortLabel: 'גיל 7+',
      icon: '🥾',
      color: isLightMode
        ? 'bg-amber-50 text-amber-900 border-amber-300 shadow-sm'
        : 'bg-amber-950/70 text-amber-200 border-amber-700/60',
    };
  }
  return {
    label: 'גיל 10+ (אתגרי)',
    shortLabel: 'גיל 10+',
    icon: '🧗',
    color: isLightMode
      ? 'bg-purple-50 text-purple-900 border-purple-300 shadow-sm'
      : 'bg-purple-950/70 text-purple-200 border-purple-700/60',
  };
};

/**
 * Determines whether an asset is a genuine water destination (spring, flowing stream, pool)
 * and strictly filters out false positives from Hebrew plural suffixes (כרמים, אדומים, תמרים, תאומים)
 * as well as seasonal dry desert seeps (עין סהרונים / פרסת נקרות).
 */
export const isWaterAsset = (asset) => {
  if (!asset) return false;
  if (asset.category === 'water') return true;

  const types = asset.type || [];

  // Exclude seasonal dry desert seeps and dry wadis that are not swimming/splashing destinations
  if (asset.category === 'desert' && ((asset.name || '').includes('סהרונים') || (asset.name || '').includes('נקרות'))) {
    return false;
  }

  // Exclude false positive substrings (כרמים, אדומים, תמרים, תאומים, בורות מים קדומים, מפעל מים קדום, באר מים)
  const isFalsePositiveTag = (t) => (
    t.includes('כרמים') || t.includes('אדומים') || t.includes('תמרים') || 
    t.includes('תאומים') || t.includes('בורות מים קדומים') || t.includes('דרך היין') ||
    t.includes('מפעל מים קדום') || t.includes('באר מים')
  );

  const hasIsolatedWaterWord = types.some(t => !isFalsePositiveTag(t) && /(?:^|[^\u0590-\u05fe])מים(?=[^\u0590-\u05fe]|$)/.test(t));
  const hasGenuineWaterTag = types.some(t => 
    t === 'מעיין' || t === 'מעיין נקבה' || t === 'מעיין הררי' || t === 'מעיין עמוק' || t === 'מעיין פועם' ||
    t === 'נחל זורם' || t === 'בריכת שכשוך' || t === 'הליכה במים' || t === 'מסלול מים רטוב' ||
    t === 'בריכת מים' || t === 'מפל מים' || t === 'אגם מים' || t === 'פלג מים' || t === 'גב מים' || t === 'גבי מים'
  );

  return hasIsolatedWaterWord || hasGenuineWaterTag;
};

/**
 * Determines whether an asset is a verified antiquities / archaeology / fortress / historical tell site.
 */
export const isAntiquityAsset = (asset) => {
  if (!asset) return false;
  if (String(asset.authority_id || '').toUpperCase().startsWith('IAA')) return true;
  const types = (asset.type || []).join(' ');
  if (/ארכיאולוג|עתיקות|תל מקראי|אתר מורשת עולמית|מבצר|מצודה|צלבנ|חורבה|מערות מסתור|תל ארכיאולוגי/.test(types)) {
    return true;
  }
  const name = asset.name || '';
  return /מבצר|מצודה|חורבת|תל באר שבע|מצדה|קיסריה|בית גוברין|גן לאומי ציפורי|בית שאן|אפולוניה|מגדל צדק|ממשית|עיר דוד|שבטה/.test(name);
};

export const getCategoryIconChar = (asset) => {
  if (!asset) return '🌿';
  const isSafeHaven = asset.vulnerabilities?.includes('Safe Haven') || asset.category === 'safe_haven';
  if (isSafeHaven) return '🛡️';
  if (isWaterAsset(asset)) return '💧';
  if (asset.category === 'spni') return '🦅';

  const types = (asset.type || []).join(' ');
  if (types.includes('ארכיאולוגיה') || types.includes('עתיקות') || types.includes('תל מקראי') || types.includes('אתר מורשת עולמית')) return '🏛️';
  if (types.includes('הרים') || types.includes('שלג') || types.includes('מכתש')) return '⛰️';
  if (types.includes('מדבר') || asset.category === 'desert' || types.includes('דיונות')) return '☀️';
  if (types.includes('חורש') || types.includes('טבע') || types.includes('יער')) return '🌲';
  return '🌿';
};

export const getWaterAdvisory = (asset) => {
  if (!asset) return null;
  const name = asset.name || '';
  if (name.includes('דליות') || name.includes('זכי') || name.includes('זאכי') || name.includes('מג\'רסה') || name.includes('מג׳רסה')) {
    return {
      level: 'warning',
      title: 'אזהרת רחצה זמנית (משרד הבריאות)',
      desc: 'חריגה בקולי צואתי בדיגום אחרון. מומלץ להימנע מכניסה למים.'
    };
  }
  if (name.includes('צלמון')) {
    return {
      level: 'danger',
      title: 'סגור לרחצה (משרד הבריאות)',
      desc: 'זיהום מים פעיל - הכניסה לנחל אסורה בהחלט.'
    };
  }
  return null;
};

export const getFiveDaysList = () => {
  const days = [];
  const now = new Date();

  for (let i = 0; i < 5; i++) {
    const d = new Date(now);
    d.setDate(now.getDate() + i);

    let label = '';
    if (i === 0) label = 'היום';
    else if (i === 1) label = 'מחר';
    else {
      label = d.toLocaleDateString('he-IL', { weekday: 'short' });
    }

    const dateStr = d.toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric' });

    days.push({
      index: i,
      id: `day-${i}`,
      label,
      dateStr,
      fullDate: d,
      isToday: i === 0,
      isTomorrow: i === 1,
    });
  }

  return days;
};

export const getDefaultDayIndex = () => {
  const currentHour = new Date().getHours();
  // If after 16:00 (4:00 PM), default to tomorrow (index 1)
  return currentHour >= 16 ? 1 : 0;
};

export const getSiteWeather = (asset, scenario = 'NORMAL', dayIndex = 0) => {
  if (!asset) return null;

  const dayOffset = typeof dayIndex === 'number' ? dayIndex : (dayIndex === 'tomorrow' ? 1 : 0);
  const isTomorrow = dayOffset === 1 || dayIndex === 'tomorrow';
  const name = asset.name || '';
  const region = asset.region || '';
  const vulns = asset.vulnerabilities || [];
  const isSafeHaven = vulns.includes('Safe Haven') || asset.category === 'safe_haven';

  // Regional geographic characteristics
  const isDeadSea = region.includes('ים המלח') || name.includes('מצדה') || name.includes('עין גדי');
  const isAravaEilat = region.includes('אילת') || region.includes('ערבה');
  const isNegev = region.includes('נגב') || region.includes('מכתש') || name.includes('רמון') || name.includes('בוקר') || name.includes('יורקעם') || name.includes('עבדת') || name.includes('ממשית') || name.includes('לוץ') || name.includes('שבטה') || name.includes('עזוז');
  const isHighNorth = region.includes('חרמון') || region.includes('גולן') || region.includes('מירון') || name.includes('חרמון') || name.includes('דן') || name.includes('ביריה') || name.includes('שניר');
  const isCoast = region.includes('חוף') || region.includes('שרון') || asset.category === 'coast' || name.includes('קיסריה') || name.includes('פלמחים') || name.includes('מיכאל') || name.includes('ניצנים') || name.includes('פולג') || name.includes('חדרה') || name.includes('חפר');
  const isJerusalemHills = region.includes('ירושלים') || region.includes('יהודה') || name.includes('ירושלים') || name.includes('עציון') || name.includes('גוברין') || name.includes('ספיר');

  // Deterministic variation based on asset ID for distinct per-site metrics
  const delta = (Number(asset.id) % 7) - 3; // -3 to +3
  const dayShift = (dayOffset * 2 + delta) % 3; // slight drift per day

  let baseTemp = 26 + dayShift;
  let humidity = 50;
  let wind = 14 + (dayOffset % 3);
  let conditions = dayOffset === 0 ? 'בהיר ונוח לטיול' : `תחזית ליום ${dayOffset + 1}: בהיר ונעים`;
  let heatLoad = 'נוח';

  if (isDeadSea) {
    baseTemp = 33 + (delta % 3) + dayShift;
    humidity = 28;
    wind = 12 + Math.abs(delta);
    heatLoad = 'חם עד בינוני';
    conditions = dayOffset === 0 ? 'שמשי ויבש • נווה מדבר' : `תחזית: שמשי וחם בים המלח`;
  } else if (isAravaEilat) {
    baseTemp = 34 + (delta % 2) + dayShift;
    humidity = 22;
    wind = 16;
    heatLoad = 'חם ויבש';
    conditions = dayOffset === 0 ? 'בהיר וחם בערבה' : `תחזית: שמשי ויבש בערבה`;
  } else if (isNegev) {
    baseTemp = 28 + delta + dayShift;
    humidity = 24;
    wind = 18 + Math.abs(delta);
    heatLoad = 'נוח-יבש';
    conditions = dayOffset === 0 ? 'אוויר מדברי צלול' : `תחזית: אוויר פסגות מדברי`;
  } else if (isHighNorth) {
    baseTemp = 21 + delta + dayShift;
    humidity = 42;
    wind = 17 + Math.abs(delta);
    heatLoad = 'קריר ונעים';
    conditions = dayOffset === 0 ? 'רוח הרים קרירה וצלולה' : `תחזית: קריר ונעים בהרים`;
  } else if (isCoast) {
    baseTemp = 27 + (delta % 2) + dayShift;
    humidity = 64 + delta * 2;
    wind = 15 + Math.abs(delta);
    heatLoad = 'הביל במקצת';
    conditions = dayOffset === 0 ? 'בריזה ימית נוחה' : `תחזית: בריזה מתונה בחוף`;
  } else if (isJerusalemHills) {
    baseTemp = 23 + delta + dayShift;
    humidity = 45;
    wind = 16 + Math.abs(delta);
    heatLoad = 'נוח מאוד';
    conditions = dayOffset === 0 ? 'אוויר הרים יבש' : `תחזית: רוח הרים צלולה`;
  }

  // Scenario Modifiers
  if (scenario === 'HEATWAVE') {
    baseTemp += 8;
    humidity = Math.max(12, humidity - 25);
    wind = Math.min(30, wind + 6);
    conditions = 'שרב כבד • יבש ולוהט';
    heatLoad = 'עומס חום קיצוני';
  } else if (scenario === 'FLOOD') {
    baseTemp -= 5;
    humidity = Math.min(95, humidity + 35);
    wind = Math.min(45, wind + 14);
    conditions = 'גשמים עזים • סכנת שיטפונות באפיקים';
    heatLoad = 'קריר וגשום';
  }

  // Vulnerability & Threat Logic
  const isFloodVulnerable = vulns.includes('שיטפונות') || vulns.includes('שיטפונות בזק') || vulns.includes('הצפות') || vulns.includes('Flash Floods') || vulns.includes('Floods');
  const isHeatVulnerable = vulns.includes('עומס חום') || vulns.includes('עומס חום קיצוני') || vulns.includes('Extreme Heat');

  let alertTitle = 'אין התרעות — האתר פתוח ובטוח';
  let alertDesc = `תנאי מזג האוויר ב${name} מעולים. כל המסלולים פתוחים לפעילות.`;
  let alertLevel = 'safe'; // 'safe' | 'warning' | 'danger'

  if (isSafeHaven) {
    alertTitle = '🛡️ מקלט בטוח ומאושר (Safe Haven)';
    alertDesc = `אתר מקורה/מוצל המספק הגנה מלאה מרוחות, גשמים ועומסי חום קיצוניים.`;
    alertLevel = 'safe';
  } else if (scenario === 'FLOOD') {
    if (isFloodVulnerable) {
      alertTitle = isTomorrow ? `🌧️ מחר: סכנת שיטפונות ב${name}` : `⚠️ סכנת שיטפון בזק באגן נחל ${name}`;
      alertDesc = `זרימות נגר חזקות וסכנת חסימת מעברים. המסלול מסוכן ואינו מומלץ לכניסה.`;
      alertLevel = 'danger';
    } else {
      alertTitle = `גשמים מקומיים באזור ${region}`;
      alertDesc = `מזג אוויר חורפי ומשקעים. מומלץ להצטייד במעיל גשם ולבדוק דרכי גישה.`;
      alertLevel = 'warning';
    }
  } else if (scenario === 'HEATWAVE') {
    if (isHeatVulnerable || isDeadSea || isAravaEilat) {
      alertTitle = isTomorrow ? `🔥 מחר: שיא עומס החום ב${name} (${baseTemp}°C)` : `🔥 עומס חום קיצוני ב${name} (${baseTemp}°C)`;
      alertDesc = `חריגה מסף עומס חום מותר. סכנת התייבשות ומכת חום במסלולים חשופים.`;
      alertLevel = 'danger';
    } else {
      alertTitle = `עומס חום בינוני באזור ${region}`;
      alertDesc = `מומלץ לטייל בשעות הבוקר המוקדמות, להצטייד בכובע ובהרבה מים.`;
      alertLevel = 'warning';
    }
  }

  // Decision Thresholds Matrix
  const tempThreshold = isHeatVulnerable ? 38 : 42;
  const isTempSafe = isSafeHaven || baseTemp < tempThreshold;
  const isRainSafe = (scenario !== 'FLOOD') || isSafeHaven || (!isFloodVulnerable && !isWaterAsset(asset));
  const isWindSafe = isSafeHaven || wind < 35;
  const shadeType = isSafeHaven 
    ? 'מוצל וממוזג (מערות/מבנה)' 
    : (asset.type?.includes('חורש') || asset.type?.includes('מים') ? 'חלקי (עצים/מצוקים)' : 'חשוף לשמש');
  const overallScore = alertLevel === 'danger' ? 35 : alertLevel === 'warning' ? 75 : isSafeHaven ? 100 : 98;

  return {
    temp: `${baseTemp}°C`,
    tempVal: baseTemp,
    tempDesc: conditions,
    heatIndex: heatLoad,
    rain: scenario === 'FLOOD' ? (isTomorrow ? `5 מ"מ • לחות ${humidity}%` : `${25 + Math.abs(delta * 3)} מ"מ • לחות ${humidity}%`) : `0 מ"מ • לחות ${humidity}%`,
    wind: `${wind} קמ"ש`,
    alertTitle,
    alertDesc,
    alertLevel,
    isSafeHaven,
    tempThreshold,
    isTempSafe,
    isRainSafe,
    isWindSafe,
    isFloodVulnerable,
    isHeatVulnerable,
    shadeType,
    overallScore,
  };
};
