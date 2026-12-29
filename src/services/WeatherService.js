/**
 * WeatherService.js - Multi-Tier Zero-Cost Meteorological Service
 * 
 * Provides real-time and 5-day daily forecast microclimate weather telemetry
 * under a strict $0 operating policy:
 * 1. Tier 1: Tomorrow.io (only if custom VITE_TOMORROW_IO_API_KEY is supplied)
 * 2. Tier 2: Open-Meteo Live API (100% Free, NO API Key needed, 0$ cost, live Israeli weather)
 * 3. Tier 3: Deterministic Regional Simulation (Offline bunker fallback, 100% uptime)
 * 
 * Includes 20-min in-memory and sessionStorage caching, in-flight request
 * deduplication, and HTTP 429 cooldown/backoff.
 * Full transparency: provides `isLive`, `isSimulated`, `source`, and `badgeText`.
 */

const CACHE_TTL_MS = 20 * 60 * 1000; // 20 minutes cache per rounded coordinate
const COOLDOWN_BASE_MS = 60 * 1000; // 60 seconds base cooldown on HTTP 429
const COOLDOWN_MAX_MS = 5 * 60 * 1000; // 5 minutes max backoff cap
const COOLDOWN_STORAGE_KEY = 'open_meteo_cooldown_until';
const TOMORROW_COOLDOWN_KEY = 'tomorrow_io_cooldown_until';
const TOMORROW_COOLDOWN_MS = 10 * 60 * 1000; // 10 min backoff on Tomorrow.io 429/401/403

const memoryCache = new Map();
const inFlightRequests = new Map();
let openMeteoCooldownUntil = 0;
let openMeteoConsecutive429 = 0;
let tomorrowCooldownUntil = 0;

function getSessionStorage() {
  try {
    if (typeof sessionStorage !== 'undefined' && sessionStorage) {
      return sessionStorage;
    }
  } catch (e) {}
  return null;
}

function getCoordKey(lat, lng) {
  return `${Number(lat).toFixed(2)},${Number(lng).toFixed(2)}`;
}

function readCachedForecast(coordKey, now = Date.now()) {
  if (memoryCache.has(coordKey)) {
    const cached = memoryCache.get(coordKey);
    if (cached && now - cached.timestamp < CACHE_TTL_MS) {
      return cached.days;
    }
    memoryCache.delete(coordKey);
  }

  const storage = getSessionStorage();
  if (storage) {
    try {
      const rawStored = storage.getItem(`weather_forecast_${coordKey}`);
      if (rawStored) {
        const parsed = JSON.parse(rawStored);
        if (parsed && now - parsed.timestamp < CACHE_TTL_MS && Array.isArray(parsed.days)) {
          memoryCache.set(coordKey, parsed);
          return parsed.days;
        }
        storage.removeItem(`weather_forecast_${coordKey}`);
      }
    } catch (e) {}
  }

  return null;
}

function writeCachedForecast(coordKey, days, now = Date.now()) {
  const cacheObj = { timestamp: now, days };
  memoryCache.set(coordKey, cacheObj);
  const storage = getSessionStorage();
  if (storage) {
    try {
      storage.setItem(`weather_forecast_${coordKey}`, JSON.stringify(cacheObj));
    } catch (e) {}
  }
}

function getCooldownUntil() {
  if (openMeteoCooldownUntil > 0) return openMeteoCooldownUntil;
  const storage = getSessionStorage();
  if (storage) {
    try {
      const raw = Number(storage.getItem(COOLDOWN_STORAGE_KEY));
      if (Number.isFinite(raw) && raw > Date.now()) {
        openMeteoCooldownUntil = raw;
      }
    } catch (e) {}
  }
  return openMeteoCooldownUntil;
}

function activateRateLimitCooldown(retryAfterHeader = null) {
  const wasCoolingDown = Date.now() < getCooldownUntil();
  openMeteoConsecutive429 += 1;
  let cooldownMs = Math.min(COOLDOWN_BASE_MS * Math.pow(2, openMeteoConsecutive429 - 1), COOLDOWN_MAX_MS);
  if (retryAfterHeader) {
    const parsedSeconds = Number(retryAfterHeader);
    if (Number.isFinite(parsedSeconds) && parsedSeconds > 0) {
      cooldownMs = Math.min(Math.max(parsedSeconds * 1000, 30 * 1000), 10 * 60 * 1000);
    }
  }
  openMeteoCooldownUntil = Date.now() + cooldownMs;
  const storage = getSessionStorage();
  if (storage) {
    try {
      storage.setItem(COOLDOWN_STORAGE_KEY, String(openMeteoCooldownUntil));
    } catch (e) {}
  }
  if (!wasCoolingDown) {
    console.warn(`Open-Meteo HTTP 429 received; entering ${Math.round(cooldownMs / 1000)}s cooldown and using fallback forecast.`);
  }
}

function resetRateLimitCooldown() {
  openMeteoCooldownUntil = 0;
  openMeteoConsecutive429 = 0;
  tomorrowCooldownUntil = 0;
  const storage = getSessionStorage();
  if (storage) {
    try {
      storage.removeItem(COOLDOWN_STORAGE_KEY);
      storage.removeItem(TOMORROW_COOLDOWN_KEY);
    } catch (e) {}
  }
}

function getTomorrowCooldownUntil() {
  if (tomorrowCooldownUntil > 0) return tomorrowCooldownUntil;
  const storage = getSessionStorage();
  if (storage) {
    try {
      const raw = Number(storage.getItem(TOMORROW_COOLDOWN_KEY));
      if (Number.isFinite(raw) && raw > Date.now()) {
        tomorrowCooldownUntil = raw;
      }
    } catch (e) {}
  }
  return tomorrowCooldownUntil;
}

function activateTomorrowCooldown(status) {
  const wasCoolingDown = Date.now() < getTomorrowCooldownUntil();
  tomorrowCooldownUntil = Date.now() + TOMORROW_COOLDOWN_MS;
  const storage = getSessionStorage();
  if (storage) {
    try {
      storage.setItem(TOMORROW_COOLDOWN_KEY, String(tomorrowCooldownUntil));
    } catch (e) {}
  }
  if (!wasCoolingDown) {
    console.warn(`Tomorrow.io HTTP ${status}; pausing Tomorrow.io for 10m and using Open-Meteo.`);
  }
}

// Tomorrow.io Weather Codes mapping to Hebrew human-readable conditions
const TOMORROW_CODE_MAP = {
  1000: 'בהיר ושמשי',
  1100: 'בהיר ברובו',
  1101: 'מעונן חלקית',
  1102: 'מעונן ברובו',
  1001: 'מעונן',
  2000: 'ערפילים קלים',
  2100: 'ערפל',
  4000: 'טפטוף קל',
  4001: 'גשם מקומי',
  4200: 'גשם קל',
  4201: 'גשם כבד',
  5000: 'שלג קל',
  5001: 'סופת שלגים',
  8000: 'סופת רעמים וברקים',
};

// WMO Weather interpretation codes (used by Open-Meteo)
const WMO_CODE_MAP = {
  0: 'בהיר ושמשי',
  1: 'בהיר ברובו',
  2: 'מעונן חלקית',
  3: 'מעונן',
  45: 'ערפל קל',
  48: 'ערפל כבד',
  51: 'טפטוף קל',
  53: 'טפטוף מתון',
  55: 'טפטוף צפוף',
  61: 'גשם קל',
  63: 'גשם מקומי',
  65: 'גשם כבד',
  71: 'שלג קל',
  73: 'שלג בינוני',
  75: 'שלג כבד',
  80: 'ממטרים קלים',
  81: 'ממטרים מתונים',
  82: 'ממטרים עזים',
  95: 'סופת רעמים וברקים',
  96: 'סופת רעמים עם ברד',
  99: 'סופת רעמים עזה',
};

export class WeatherService {
  /**
   * Get Tomorrow.io API Key from environment if explicitly provided
   */
  static getTomorrowApiKey() {
    try {
      const key = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_TOMORROW_IO_API_KEY) ||
                  (typeof process !== 'undefined' ? process.env?.VITE_TOMORROW_IO_API_KEY : '');
      if (key && key !== 'your_tomorrow_io_api_key_here' && key.trim().length > 10) {
        return key.trim();
      }
    } catch (e) {}
    return null;
  }

  /**
   * Clear in-memory, in-flight, sessionStorage cache and 429 cooldown state (primarily for tests)
   */
  static clearCache() {
    memoryCache.clear();
    inFlightRequests.clear();
    resetRateLimitCooldown();
    const storage = getSessionStorage();
    if (storage) {
      try {
        const toRemove = [];
        for (let i = 0; i < storage.length; i++) {
          const key = storage.key(i);
          if (key && key.startsWith('weather_forecast_')) {
            toRemove.push(key);
          }
        }
        toRemove.forEach((k) => storage.removeItem(k));
      } catch (e) {}
    }
  }

  /**
   * Fetch weather forecast using Open-Meteo (100% Free, No API Key, $0 Cost)
   * Includes 20-min cache check, in-flight request deduplication, and HTTP 429 cooldown/backoff.
   * @param {number} lat
   * @param {number} lng
   * @returns {Promise<Array|null>} daily array of forecast items
   */
  static async fetchOpenMeteoForecast(lat, lng) {
    const coordKey = getCoordKey(lat, lng);
    const now = Date.now();

    // 1. Check cache before touching the network
    const cached = readCachedForecast(coordKey, now);
    if (cached) return cached;

    // 1.5 Instant offline fast-path (0ms fallback in no-signal field conditions)
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return null;
    }

    // 2. Respect HTTP 429 cooldown window (no spam during rate-limit backoff)
    if (now < getCooldownUntil()) {
      return null;
    }

    // 3. Deduplicate concurrent in-flight requests for the same rounded coordinate
    const flightKey = `openmeteo:${coordKey}`;
    if (inFlightRequests.has(flightKey)) {
      return inFlightRequests.get(flightKey);
    }

    const requestPromise = (async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2000);
      try {
        const roundedLat = Number(lat).toFixed(2);
        const roundedLng = Number(lng).toFixed(2);
        const url = `https://api.open-meteo.com/v1/forecast?latitude=${roundedLat}&longitude=${roundedLng}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max&timezone=auto`;
        const response = await fetch(url, { headers: { 'Accept': 'application/json' }, signal: controller.signal });
        if (response.status === 429) {
          const retryAfter = response.headers?.get?.('retry-after') || null;
          activateRateLimitCooldown(retryAfter);
          return null;
        }
        if (!response.ok) return null;
        const data = await response.json();
        const daily = data?.daily;
        if (!daily || !daily.time || daily.time.length === 0) return null;

        const days = [];
        for (let i = 0; i < daily.time.length; i++) {
          days.push({
            source: 'Open-Meteo Live',
            tempMax: Math.round(daily.temperature_2m_max?.[i] ?? 26),
            tempMin: Math.round(daily.temperature_2m_min?.[i] ?? 18),
            precipProb: daily.precipitation_probability_max?.[i] ?? 0,
            windSpeedKmh: Math.round(daily.wind_speed_10m_max?.[i] ?? 15),
            weatherCode: daily.weather_code?.[i] ?? 0,
            conditionDesc: WMO_CODE_MAP[daily.weather_code?.[i]] || 'בהיר ונעים',
            humidity: 50,
          });
        }
        resetRateLimitCooldown();
        writeCachedForecast(coordKey, days);
        return days;
      } catch (err) {
        console.warn('Open-Meteo live fetch failed, using fallback:', err.message);
        return null;
      } finally {
        clearTimeout(timer);
        inFlightRequests.delete(flightKey);
      }
    })();

    inFlightRequests.set(flightKey, requestPromise);
    return requestPromise;
  }

  /**
   * Fetch from Tomorrow.io if custom key is present
   */
  static async fetchTomorrowForecast(lat, lng, apiKey) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return null;
    }
    const now = Date.now();
    if (now < getTomorrowCooldownUntil()) {
      return null;
    }
    const coordKey = getCoordKey(lat, lng);
    const flightKey = `tomorrow:${coordKey}`;
    if (inFlightRequests.has(flightKey)) {
      return inFlightRequests.get(flightKey);
    }

    const requestPromise = (async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2000);
      try {
        const url = `https://api.tomorrow.io/v4/weather/forecast?location=${Number(lat).toFixed(2)},${Number(lng).toFixed(2)}&timesteps=1d&apikey=${apiKey}&units=metric`;
        const response = await fetch(url, { headers: { 'Accept': 'application/json' }, signal: controller.signal });
        if (response.status === 429 || response.status === 401 || response.status === 403) {
          activateTomorrowCooldown(response.status);
          return null;
        }
        if (!response.ok) return null;
        const json = await response.json();
        const dailyList = json?.timelines?.daily || [];
        if (dailyList.length === 0) return null;

        return dailyList.map(day => {
          const val = day.values || {};
          return {
            source: 'Tomorrow.io Live',
            tempMax: Math.round(val.temperatureMax ?? 28),
            tempMin: Math.round(val.temperatureMin ?? 20),
            precipProb: val.precipitationProbabilityMax ?? 0,
            windSpeedKmh: Math.round((val.windSpeedAvg ?? 4) * 3.6),
            weatherCode: val.weatherCodeMax || val.weatherCode || 1000,
            conditionDesc: TOMORROW_CODE_MAP[val.weatherCodeMax || val.weatherCode] || 'בהיר ונוח',
            humidity: Math.round(val.humidityAvg ?? 50),
          };
        });
      } catch (err) {
        console.warn('Tomorrow.io fetch failed:', err.message);
        return null;
      } finally {
        clearTimeout(timer);
        inFlightRequests.delete(flightKey);
      }
    })();

    inFlightRequests.set(flightKey, requestPromise);
    return requestPromise;
  }

  /**
   * Deterministic local fallback simulation when offline or disconnected
   */
  static getSimulatedForecast(asset, dayIndex = 0) {
    const lat = asset?.lat || 32.0;
    const lng = asset?.lng || 35.0;

    let baseTemp = 26;
    let precipProb = 10;
    let conditionDesc = 'בהיר ונוח';

    if (31.0 <= lat && lat <= 31.8 && 35.2 <= lng && lng <= 35.6) {
      // Dead sea / Judean desert
      baseTemp = 32;
      precipProb = 5;
    } else if (lat >= 33.0) {
      // Upper Galilee / Hermon
      baseTemp = 21;
      precipProb = 20;
    } else if (lat < 30.5) {
      // Eilat / Arava
      baseTemp = 35;
      precipProb = 0;
    }

    // Day variation
    const tempMax = baseTemp + (dayIndex * 1);
    const tempMin = Math.max(14, tempMax - 8);

    return {
      isLive: false,
      isSimulated: true,
      isEstimateOnly: true,
      source: 'הערכה בלבד (סימולציית אופליין)',
      badgeText: '⚠️ הערכה בלבד (מצב לא מקוון)',
      disclaimer: 'נתוני מזג האוויר מוערכים על בסיס מודל אזורי עקב היעדר תקשורת חיה.',
      dayIndex,
      temp: dayIndex === 0 ? `${tempMax}°C` : `${tempMax}° / ${tempMin}°`,
      tempNum: tempMax,
      tempMax,
      tempMin,
      humidity: '50%',
      wind: '14 קמ"ש',
      windSpeedNum: 14,
      rain: `0.0 מ"מ • ${precipProb}% סיכוי`,
      precipProb,
      conditions: conditionDesc,
      heatLoad: tempMax >= 38 ? 'עומס חום קיצוני' : tempMax >= 34 ? 'עומס חום כבד' : tempMax >= 30 ? 'חם' : 'נוח לטיול',
      isTempSafe: tempMax < 38,
      isRainSafe: precipProb < 40,
      fetchTime: new Date().toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' }),
    };
  }

  /**
   * Deterministic seasonal historical weather forecast for dates > 14 days out
   * Strictly adheres to $0 operating policy using historical Israeli climate models
   * @param {Object} asset 
   * @param {number} targetMonth (1-12)
   */
  static getSeasonalHistoricalForecast(asset, targetMonth = 12) {
    const lat = asset?.lat || 32.0;
    const lng = asset?.lng || 35.0;

    let tempMax = 18;
    let tempMin = 10;
    let precipProb = 20;
    let conditions = 'מעונן חלקית';
    let humidity = 60;

    const m = Number(targetMonth) || 12;

    if ([12, 1, 2].includes(m)) {
      // Winter
      if (lat >= 33.0) { // Upper Galilee / Golan
        tempMax = 14; tempMin = 7; precipProb = 35; conditions = 'קריר, ייתכן גשם חורפי';
      } else if (31.7 <= lat && lat <= 32.0 && lng >= 35.1) { // Jerusalem Mountains
        tempMax = 13; tempMin = 6; precipProb = 35; conditions = 'קר וקריר, ייתכן גשם';
      } else if (lat < 30.5) { // Eilat / Arava
        tempMax = 22; tempMin = 11; precipProb = 5; conditions = 'בהיר ונעים';
      } else if (31.0 <= lat && lat <= 31.8 && lng >= 35.2) { // Dead Sea
        tempMax = 21; tempMin = 12; precipProb = 10; conditions = 'נוח ובהיר';
      } else { // Center / Coastal Plain
        tempMax = 17; tempMin = 10; precipProb = 30; conditions = 'נוח עד קריר, עונתי';
      }
    } else if ([3, 4, 5].includes(m)) {
      // Spring
      if (lat >= 33.0) {
        tempMax = 22; tempMin = 12; precipProb = 15; conditions = 'נעים ונוח';
      } else if (lat < 30.5) {
        tempMax = 29; tempMin = 17; precipProb = 0; conditions = 'חם ויבש';
      } else {
        tempMax = 24; tempMin = 15; precipProb = 10; conditions = 'בהיר ונעים';
      }
    } else if ([6, 7, 8].includes(m)) {
      // Summer
      if (lat >= 33.0) {
        tempMax = 30; tempMin = 19; precipProb = 0; conditions = 'חם ושמשי';
      } else if (lat < 30.5) {
        tempMax = 40; tempMin = 26; precipProb = 0; conditions = 'עומס חום כבד';
      } else {
        tempMax = 31; tempMin = 23; precipProb = 0; conditions = 'חם ושמשי';
      }
    } else {
      // Autumn (9, 10, 11)
      if (lat >= 33.0) {
        tempMax = 25; tempMin = 15; precipProb = 10; conditions = 'נעים ונוח';
      } else if (lat < 30.5) {
        tempMax = 31; tempMin = 19; precipProb = 5; conditions = 'חם ונעים';
      } else {
        tempMax = 26; tempMin = 18; precipProb = 10; conditions = 'נוח לטיול';
      }
    }

    return {
      isLive: false,
      isSimulated: true,
      isEstimateOnly: true,
      isHistoricalAverage: true,
      source: 'ממוצע היסטורי עונתי ⚠️',
      badgeText: '⚠️ הערכה עונתית (נתונים היסטוריים)',
      disclaimer: 'נתוני מזג האוויר מבוססים על ממוצעים עונתיים היסטוריים (בערבון מוגבל) ולא על תחזית חיה.',
      dayIndex: 0,
      temp: `${tempMax}° / ${tempMin}° (הערכה עונתית)`,
      tempNum: tempMax,
      tempMax,
      tempMin,
      humidity: `${humidity}%`,
      wind: '12 קמ"ש',
      windSpeedNum: 12,
      rain: `ממוצע עונתי: ${precipProb}% סיכוי`,
      precipProb,
      conditions,
      heatLoad: tempMax >= 38 ? 'עומס חום קיצוני' : tempMax >= 34 ? 'עומס חום כבד' : tempMax >= 30 ? 'חם' : tempMax <= 14 ? 'קר' : 'נוח לטיול',
      isTempSafe: tempMax < 38,
      isRainSafe: precipProb < 50,
      fetchTime: 'ממוצע היסטורי',
    };
  }

  /**
   * Fetch site weather taking dayIndex and far-future constraints into account

   * Fetch 5-day forecast + realtime data for an asset
   * @param {Object} asset - Asset with lat and lng
   * @param {number} dayIndex - 0 for today, 1 for tomorrow, etc.
   * @returns {Promise<Object>}
   */
  static async fetchSiteWeather(asset, dayIndex = 0) {
    if (!asset || typeof asset.lat !== 'number' || typeof asset.lng !== 'number') {
      return this.getSimulatedForecast(asset, dayIndex);
    }

    const coordKey = getCoordKey(asset.lat, asset.lng);
    const now = Date.now();

    // 1. Check in-memory and sessionStorage cache (20-min TTL)
    let forecastDays = readCachedForecast(coordKey, now);

    // 2. Fetch live data with in-flight deduplication
    if (!forecastDays) {
      const siteFlightKey = `site:${coordKey}`;
      if (inFlightRequests.has(siteFlightKey)) {
        forecastDays = await inFlightRequests.get(siteFlightKey);
      } else {
        const fetchPromise = (async () => {
          let result = null;
          const tomorrowKey = this.getTomorrowApiKey();
          if (tomorrowKey) {
            result = await this.fetchTomorrowForecast(asset.lat, asset.lng, tomorrowKey);
          }

          // If no Tomorrow.io or it failed, use Open-Meteo Free Tier ($0 cost)
          if (!result) {
            result = await this.fetchOpenMeteoForecast(asset.lat, asset.lng);
          }

          if (result && result.length > 0) {
            writeCachedForecast(coordKey, result);
          }
          return result;
        })().finally(() => {
          inFlightRequests.delete(siteFlightKey);
        });

        inFlightRequests.set(siteFlightKey, fetchPromise);
        forecastDays = await fetchPromise;
      }
    }

    // 4. Return formatted data or fallback
    if (!forecastDays || forecastDays.length === 0) {
      return this.getSimulatedForecast(asset, dayIndex);
    }

    const targetIdx = Math.min(Math.max(0, dayIndex), forecastDays.length - 1);
    const dayData = forecastDays[targetIdx];

    const displayTemp = targetIdx === 0 ? `${dayData.tempMax}°C` : `${dayData.tempMax}° / ${dayData.tempMin}°`;
    const representativeTemp = dayData.tempMax;

    return {
      isLive: true,
      isSimulated: false,
      isEstimateOnly: false,
      source: dayData.source || 'Open-Meteo Live',
      badgeText: `🟢 מזג אוויר חי (${dayData.source || 'Open-Meteo'})`,
      dayIndex: targetIdx,
      temp: displayTemp,
      tempNum: representativeTemp,
      tempMax: dayData.tempMax,
      tempMin: dayData.tempMin,
      humidity: `${dayData.humidity}%`,
      wind: `${dayData.windSpeedKmh} קמ"ש`,
      windSpeedNum: dayData.windSpeedKmh,
      rain: `${dayData.precipProb}% סיכוי למשקעים`,
      precipProb: dayData.precipProb,
      conditions: dayData.conditionDesc,
      heatLoad: representativeTemp >= 38 ? 'עומס חום קיצוני' : representativeTemp >= 34 ? 'עומס חום כבד' : representativeTemp >= 30 ? 'חם' : representativeTemp >= 22 ? 'נוח לטיול' : 'קריר',
      isTempSafe: representativeTemp < 38,
      isRainSafe: dayData.precipProb < 40,
      fetchTime: new Date().toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' }),
    };
  }

  /**
   * Backward-compatible alias for fetchLiveWeather
   */
  static async fetchLiveWeather(asset, dayIndex = 0) {
    return this.fetchSiteWeather(asset, dayIndex);
  }
}
