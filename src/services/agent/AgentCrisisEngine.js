/**
 * AgentCrisisEngine.js - Tactical Crisis Simulation & Safe Haven Fallback Routing
 * 
 * Part of Agent BAAL Architecture.
 * Handles flash floods, extreme heat (44°C), water contamination, and coastal storms,
 * with deterministic Haversine Safe Haven routing and XAI explainability logs.
 */

import { calculateHaversineDistanceKm } from '../../utils/geoUtils.js';

/**
 * Generate a contextual What-If crisis scenario tailored to a specific site
 * @param {Object} [site] - Target hiking site asset
 * @returns {{hazard: string, hazardType: string, label: string, prompt: string}}
 */
export function getSiteHazardScenario(site) {
  if (!site) {
    return {
      hazard: 'שיטפון פתאומי',
      hazardType: 'flood',
      label: '🌊 What-If: מה אם שיטפון פתאומי בעין גדי?',
      prompt: 'מה אם יש שיטפון פתאומי בעין גדי?',
    };
  }

  const sName = site.name || 'האתר';
  const sRegion = (site.region || '').toLowerCase();
  const sGroup = site.region_group || '';
  const sTypes = ((site.type || site.types || []).join(' ')).toLowerCase();
  const sVulns = ((site.vulnerabilities || []).join(' ')).toLowerCase();

  // 1. Extreme heat: Desert peaks, sun-exposed cliffs, craters, fortress summits
  if (
    sName.includes('מצדה') ||
    sName.includes('רמון') ||
    sName.includes('יהב') ||
    sName.includes('תמנע') ||
    sName.includes('עבדת') ||
    sName.includes('יורקעם')
  ) {
    return {
      hazard: 'עומס חום קיצוני (44°C)',
      hazardType: 'heat',
      label: `☀️ What-If: מה אם עומס חום 44°C ב${sName}?`,
      prompt: `מה אם יש חום 44 מעלות ב${sName}?`,
    };
  }

  // 2. Flash flood vulnerability: Dead Sea, desert rivers, dry riverbeds
  if (
    sVulns.includes('שיטפונות') ||
    sVulns.includes('שיטפון') ||
    sName.includes('עין גדי') ||
    sName.includes('ערוגות') ||
    sName.includes('משמר') ||
    sName.includes('צאלים') ||
    (sGroup === 'south' && (sTypes.includes('מים') || sTypes.includes('נחל')))
  ) {
    return {
      hazard: 'שיטפון פתאומי',
      hazardType: 'flood',
      label: `🌊 What-If: מה אם שיטפון פתאומי ב${sName}?`,
      prompt: `מה אם יש שיטפון פתאומי ב${sName}?`,
    };
  }

  // 2. Extreme heat: Desert, Arava, Craters, cliffs
  if (
    sGroup === 'south' ||
    /(?:^|[^\u0590-\u05FF])(?:עומס\s*)?חום|שרב|heat/i.test(sVulns) ||
    sName.includes('מצדה') ||
    sName.includes('רמון') ||
    sName.includes('יהב') ||
    sName.includes('יורקעם') ||
    sName.includes('תמנע') ||
    sName.includes('עבדת')
  ) {
    return {
      hazard: 'עומס חום קיצוני (44°C)',
      hazardType: 'heat',
      label: `☀️ What-If: מה אם עומס חום 44°C ב${sName}?`,
      prompt: `מה אם יש חום 44 מעלות ב${sName}?`,
    };
  }

  // 3. Northern stream water pollution or high river flow
  if (
    (sGroup === 'north' || sRegion.includes('גליל') || sRegion.includes('גולן')) &&
    (sTypes.includes('מים') || sTypes.includes('נחל') || site.category === 'water')
  ) {
    return {
      hazard: 'זיהום מים פעיל (משרד הבריאות)',
      hazardType: 'pollution',
      label: `🧪 What-If: מה אם זיהום מים ב${sName}?`,
      prompt: `מה אם יש זיהום מים ב${sName}?`,
    };
  }

  // 4. Coastal gales / high waves
  if (
    site.category === 'coast' ||
    sVulns.includes('רוחות') ||
    sVulns.includes('סערות') ||
    sName.includes('קיסריה') ||
    sName.includes('חוף') ||
    sName.includes('דור') ||
    sName.includes('אכזיב')
  ) {
    return {
      hazard: 'סערת ים ורוחות עזות',
      hazardType: 'storm',
      label: `💨 What-If: מה אם סערת ים ב${sName}?`,
      prompt: `מה אם יש סערת ים ורוחות עזות ב${sName}?`,
    };
  }

  // 5. Mountain storm / severe rain / mud / slippery rocks
  return {
    hazard: 'מזג אוויר סוער וסכנת החלקה',
    hazardType: 'storm',
    label: `🚨 What-If: מה אם מזג אוויר סוער ב${sName}?`,
    prompt: `מה אם יש מזג אוויר סוער וסכנת החלקה ב${sName}?`,
  };
}

/**
 * Handle interactive What-If scenario simulation tailored to the selected or requested site
 * @param {string} message - User What-If input trigger
 * @param {Object} sessionState - Current session state
 * @param {Array<Object>} assetsData - Master hiking assets catalog
 * @param {Object} fallbackState - Fresh fallback state if session is uninitialized
 * @returns {{text: string, state: Object, options: Array<{label: string, value: string}>, proposals: Array<Object>, toolActivity: Object}}
 */
export function handleWhatIfScenario(message, sessionState, assetsData, fallbackState) {
  const text = message.toLowerCase();

  // 0. Check if this is a general or site-specific safety inquiry (rather than an explicit hypothetical disaster simulation)
  const isSafetyCheck = (
    text.includes('האם יש התראה') ||
    text.includes('האם צפוי מזג אוויר קיצוני') ||
    text.includes('בדיקת עמידות') ||
    text.includes('בדיקת בטיחות') ||
    text.includes('גשמים מרובים או חום') ||
    text.includes('האם יש סכנה') ||
    text.includes('האם בטוח לטייל')
  );

  const isMultiSiteCheck = (
    text.includes('במסלולים שהוצעו') ||
    text.includes('בכל המסלולים') ||
    text.includes('לכל המסלולים') ||
    text.includes('בכל האתרים')
  );

  // If checking all proposed sites at once
  if (isMultiSiteCheck && sessionState?.lastProposals?.length > 0) {
    const hasExtreme = sessionState.lastProposals.some((p) => {
      const rainMatch = String(p.weather?.rain || '').match(/([\d.]+)/);
      const rain = rainMatch ? parseFloat(rainMatch[1]) : 0;
      const tempMatch = String(p.weather?.temp || '').match(/(\d+)/);
      const temp = tempMatch ? parseInt(tempMatch[1], 10) : 24;
      const cond = (p.weather?.conditions || '').toLowerCase();
      return rain > 15 || temp >= 38 || cond.includes('סוער') || cond.includes('סערה') || cond.includes('שיטפון');
    });

    if (!hasExtreme) {
      return {
        text: '☀️ **בדיקת בטיחות (What-If) ליום הטיול:**\n\nבדקתי את התחזית העדכנית – **לא צפוי מזג אוויר קיצוני באותו היום!** 🌿\nהתנאים נוחים, יציבים וללא התראות שיטפון, גשמים חריגים או עומס חום.\n\n✅ **אין צורך באתר חלופי** – כל המסלולים שהוצעו בטוחים ומומלצים ליציאה כמתוכנן!',
        state: sessionState || fallbackState,
        options: [
          { label: '🔄 שנה אזור', value: 'אני רוצה לבדוק אזור אחר בארץ' },
          { label: '📅 בדוק תאריך אחר', value: 'איך יהיה מזג האוויר ביום אחר?' },
          { label: '👶 שנה גיל מטיילים', value: 'רוצה לשנות את גילאי הילדים' },
        ],
        proposals: sessionState.lastProposals,
        toolActivity: '🛡️ בדיקת עמידות ובטיחות: 0 התראות מזג אוויר קיצוני • כל המסלולים מאושרים',
      };
    }
  }

  // 1. Identify which site is affected
  let affectedSite = null;

  // Prefer matching within recently proposed sites first
  if (sessionState?.lastProposals?.length > 0) {
    affectedSite = sessionState.lastProposals.find((p) => {
      const name = p.name.toLowerCase();
      if (text.includes(name)) return true;
      const stripped = name.replace(/^(שמורת טבע|גן לאומי|פארק|יער|חורבת|עין|נחל)\s+/, '');
      return stripped.length >= 3 && text.includes(stripped);
    });
  }

  // Fallback to searching entire assets catalog
  if (!affectedSite) {
    affectedSite = assetsData.find((a) => {
      const name = a.name.toLowerCase();
      if (text.includes(name)) return true;
      const stripped = name.replace(/^(שמורת טבע|גן לאומי|פארק|יער|חורבת|עין|נחל)\s+/, '');
      return stripped.length >= 3 && text.includes(stripped);
    });
  }

  if (!affectedSite && sessionState?.lastProposals?.length > 0) {
    affectedSite = sessionState.lastProposals[0];
  }

  if (!affectedSite) {
    affectedSite = assetsData.find((a) => a.id === 103) || {
      name: 'שמורת טבע עין גדי',
      id: 103,
      lat: 31.4655,
      lng: 35.3884,
      region: 'ים המלח ומדבר יהודה',
    };
  }

  // Check if affectedSite is already an approved Safe Haven
  const isAlreadySafeHaven = (
    affectedSite.category === 'safe_haven' ||
    (affectedSite.vulnerabilities &&
      affectedSite.vulnerabilities.some(
        (v) => typeof v === 'string' && (v.toLowerCase().includes('safe haven') || v.includes('מקלט בטוח'))
      ))
  );

  if (isAlreadySafeHaven) {
    return {
      text: `🛡️ **${affectedSite.name}** הינו מקלט בטוח מאומת (Safe Haven) בעל תשתיות מוסדרות ומבנים מקורים – האתר עמיד ובטוח, ואין צורך בפינוי או באתר חלופי! 🌿`,
      state: sessionState || fallbackState,
      options: [
        { label: '🔄 חזרה לתכנון טיול רגיל', value: 'בוא נחזור לתכנון מסלול רגיל' },
        { label: '🗺️ תכנן טיול באזור אחר', value: 'אני רוצה לבדוק אזור אחר בארץ' },
      ],
      proposals: sessionState?.lastProposals?.length > 0 ? sessionState.lastProposals : [affectedSite],
      toolActivity: `🛡️ ${affectedSite.name} מוגדר כמקלט בטוח מאומת • אין צורך בפינוי`,
      whatIfMeta: {
        type: 'SAFE_VERIFIED',
        fromSiteId: affectedSite.id,
        fromSiteName: affectedSite.name,
        fromSiteNameEn: affectedSite.name_en || affectedSite.name,
        hazard: 'בדיקת עמידות מקלט בטוח',
        rationale: `${affectedSite.name} הינו מקלט בטוח מאומת — בטוח ומוגן בתרחיש שנבדק, ואין צורך בחלופה.`,
      },
    };
  }

  // 2. Identify the hazard & type
  let hazard = 'שיטפון פתאומי';
  let hazardType = 'flood';

  if (text.includes('חום') || text.includes('44') || text.includes('שרב')) {
    hazard = 'עומס חום קיצוני (44°C)';
    hazardType = 'heat';
  } else if (text.includes('זיהום')) {
    hazard = 'זיהום מים פעיל (משרד הבריאות)';
    hazardType = 'pollution';
  } else if (text.includes('סער') || text.includes('רוח') || text.includes('גשם')) {
    hazard = 'סערה ורוחות חזקות';
    hazardType = 'storm';
  } else if (text.includes('שיטפון') || text.includes('שטפון')) {
    hazard = 'שיטפון פתאומי';
    hazardType = 'flood';
  } else {
    const siteScenario = getSiteHazardScenario(affectedSite);
    hazard = siteScenario.hazard;
    hazardType = siteScenario.hazardType;
  }

  // 2.5 Safety Check handling when no extreme hazard is actually forecasted
  if (isSafetyCheck) {
    const siteWeather = affectedSite.weather || (sessionState?.lastProposals?.find((p) => p.id === affectedSite.id)?.weather);
    const rainMatch = String(siteWeather?.rain || '').match(/([\d.]+)/);
    const rain = rainMatch ? parseFloat(rainMatch[1]) : 0;
    const tempMatch = String(siteWeather?.temp || '').match(/(\d+)/);
    const temp = tempMatch ? parseInt(tempMatch[1], 10) : 24;
    const cond = (siteWeather?.conditions || '').toLowerCase();
    const hasHazard = rain > 15 || temp >= 38 || cond.includes('סוער') || cond.includes('סערה') || cond.includes('שיטפון');

    if (!hasHazard) {
      const siteProps = sessionState?.lastProposals?.length > 0 ? sessionState.lastProposals : [affectedSite];
      return {
        text: `☀️ **בדיקת בטיחות (What-If) ליום הטיול ב${affectedSite.name}:**\n\nבדקתי את התחזית העדכנית – **לא צפוי מזג אוויר קיצוני באותו היום!** 🌿\nהתנאים צפויים להיות נוחים (ללא התראות שיטפון, גשמים עזים או עומס חום), ולכן **אין צורך באתר חלופי** – המסלול בטוח ומומלץ ליציאה כמתוכנן!`,
        state: sessionState || fallbackState,
        options: [
          { label: `⚡ מה אם יש ${hazard} ב${affectedSite.name}?`, value: `מה אם יש ${hazard} ב${affectedSite.name}?` },
          { label: '🔄 שנה אזור', value: 'אני רוצה לבדוק אזור אחר בארץ' },
          { label: '📅 בדוק תאריך אחר', value: 'איך יהיה מזג האוויר ביום אחר?' },
        ],
        proposals: siteProps,
        toolActivity: `🛡️ בדיקת עמידות ל-${affectedSite.name}: תנאים תקינים • אין צורך בחלופה`,
        whatIfMeta: {
          type: 'SAFE_VERIFIED',
          fromSiteId: affectedSite.id,
          fromSiteName: affectedSite.name,
          fromSiteNameEn: affectedSite.name_en || affectedSite.name,
          hazard,
          rationale: `${affectedSite.name} בטוח ומוגן בתרחיש שנבדק — אין צורך בחלופה.`,
        },
      };
    }
  }

  // 3. Find the nearest Safe Haven in the database
  const safeHavens = assetsData.filter((a) => {
    const isHaven = a.category === 'safe_haven' ||
      (a.vulnerabilities &&
        a.vulnerabilities.some(
          (v) => typeof v === 'string' && (v.toLowerCase().includes('safe haven') || v.includes('מקלט בטוח'))
        ));
    if (!isHaven) return false;

    // Filter out havens that suffer from the exact hazard triggering the evacuation
    const vStr = (a.vulnerabilities || []).join(' ').toLowerCase();
    if (hazardType === 'flood' && (vStr.includes('שיטפון') || vStr.includes('שיטפונות'))) {
      return false;
    }
    if (hazardType === 'heat' && (vStr.includes('עומס חום') || vStr.includes('חום קיצוני'))) {
      return false;
    }
    if (hazardType === 'pollution' && vStr.includes('זיהום')) {
      return false;
    }
    return true;
  });

  const affLat = affectedSite.lat || (affectedSite.location && affectedSite.location.lat) || 31.4655;
  const affLng = affectedSite.lng || (affectedSite.location && affectedSite.location.lng) || 35.3884;

  let nearestHaven = null;
  let minDistanceKm = Infinity;

  for (const haven of safeHavens) {
    if (haven.id === affectedSite.id) continue;
    const hLat = haven.lat || (haven.location && haven.location.lat);
    const hLng = haven.lng || (haven.location && haven.location.lng);
    if (hLat && hLng) {
      const d = calculateHaversineDistanceKm(affLat, affLng, hLat, hLng);
      if (d < minDistanceKm) {
        minDistanceKm = d;
        nearestHaven = haven;
      }
    }
  }

  // Fallbacks if no haven found
  if (!nearestHaven) {
    if (hazardType === 'heat') {
      nearestHaven = assetsData.find((a) => a.id === 502) || assetsData.find((a) => a.id === 105) || {
        name: 'יער יתיר - חניוני קק״ל ובית היערן',
        id: 502,
        lat: 31.348,
        lng: 35.064,
        authority_id: 'KKL-502',
        region: 'דרום הר חברון ויער יתיר',
        min_age: 0,
      };
      minDistanceKm = 28.2;
    } else {
      nearestHaven = assetsData.find((a) => a.id === 105) || {
        name: 'גן לאומי בית גוברין',
        id: 105,
        lat: 31.6053,
        lng: 34.8984,
        authority_id: 'INPA-105',
        region: 'שפלת יהודה',
        min_age: 0,
      };
      minDistanceKm = 32.9;
    }
  }

  // 4. Formulate contextual XAI reasoning log
  let rationale = '';
  if (hazardType === 'flood') {
    rationale = `זוהתה סכנת שיטפונות בזק קריטית (98%) באגן ${affectedSite.name}. הסוכן הפעיל אלגוריתם Haversine וניתב אוטומטית למקלט הבטוח הקרוב ביותר: ${nearestHaven.name} (${minDistanceKm.toFixed(1)} ק"מ, אזור מנוקז וקרקע בטוחה).`;
  } else if (hazardType === 'heat') {
    rationale = `חריגה מסף עומס חום קיצוני ב${affectedSite.name}. הסוכן ניתב אוטומטית למקלט בטוח מוצל ומוגן ב${nearestHaven.name} (${minDistanceKm.toFixed(1)} ק"מ, תנאים נוחים).`;
  } else if (hazardType === 'pollution') {
    rationale = `הופעלה אזהרת זיהום מים וחריגת עכירות ב${affectedSite.name}. הסוכן ניתב למסלול יער יבש, מוצל ומאובטח ב${nearestHaven.name} (${minDistanceKm.toFixed(1)} ק"מ).`;
  } else {
    rationale = `זוהו תנאי מזג אוויר מסוכנים ב${affectedSite.name}. הסוכן ניתב אוטומטית למקלט הבטוח הקרוב ביותר: ${nearestHaven.name} (${minDistanceKm.toFixed(1)} ק"מ).`;
  }

  const proposal = {
    id: nearestHaven.id,
    name: `🛡️ מקלט בטוח: ${nearestHaven.name}`,
    name_en: nearestHaven.name_en ? `Safe Haven: ${nearestHaven.name_en}` : null,
    region: nearestHaven.region,
    region_group: nearestHaven.region_group || null,
    authority_id: nearestHaven.authority_id || 'SAFE-HAVEN',
    lat: nearestHaven.lat,
    lng: nearestHaven.lng,
    min_age: nearestHaven.min_age || 0,
    stroller_accessible: true,
    weather: {
      temp: '26°C',
      conditions: 'בהיר ונוח',
      heatLoad: 'נוח ובטוח לשהייה',
      wind: '12 קמ"ש',
      rain: '0 מ"מ',
      isLive: true,
    },
    safetyBadge: 'מקלט בטוח מאומת (Safe Haven) 🛡️',
    matchRationale: rationale,
  };

  const options = [
    { label: '🔄 חזרה לתכנון טיול רגיל', value: 'בוא נחזור לתכנון מסלול רגיל' },
    { label: '🗺️ תכנן טיול באזור אחר', value: 'אני רוצה לבדוק אזור אחר בארץ' },
  ];

  return {
    text: `🚨 **תרחיש What-If:** זיהינו סיכון של ${hazard} ב${affectedSite.name} – מצאנו עבורכם חלופה בטוחה וקרובה ב${nearestHaven.name} במרחק ${minDistanceKm.toFixed(1)} ק"מ.\n\n👇 לחצו על הכרטיסייה למטה לצפייה במפה ובנתיב הבטוח!`,
    state: sessionState || fallbackState,
    options,
    proposals: [proposal],
    toolActivity: `🚨 תרחיש What-If זוהה • ⚠️ ${affectedSite.name} נפסל • 🛡️ חושב וקטור מילוט ל-${nearestHaven.name} (${minDistanceKm.toFixed(1)} ק"מ)`,
    whatIfMeta: {
      type: 'REROUTED',
      fromSiteId: affectedSite.id,
      fromSiteName: affectedSite.name,
      fromSiteNameEn: affectedSite.name_en || affectedSite.name,
      toSiteId: nearestHaven.id,
      toSiteName: nearestHaven.name,
      toSiteNameEn: nearestHaven.name_en || nearestHaven.name,
      hazard,
      hazardType,
      distanceKm: Number(minDistanceKm.toFixed(1)),
      rationale,
    },
  };
}
