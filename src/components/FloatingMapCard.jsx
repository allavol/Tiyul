import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Sparkles,
  AlertTriangle,
  ShieldCheck,
  ShieldAlert,
  Radio,
  Heart,
  Check,
} from 'lucide-react';
import {
  getSiteWeather,
  getWaterAdvisory,
  getAgeBadge,
  getCategoryIconChar,
  getSafeAlternatives,
  isWaterAsset,
  isShelteredSafeHaven,
  getHazardAdvice,
} from '../utils/weatherUtils';
import { WeatherService } from '../services/WeatherService';
import { getDriveTimeFromOrigin, setOriginCity, getOriginCity, KNOWN_CITIES } from '../services/osrmService';
import { getSiteHazardScenario } from '../services/AgentBotService';
import { AnalyticsService } from '../services/AnalyticsService';
import { buildWhatsAppShareUrl } from '../services/FavoritesService';
import { t, getAssetDisplayName } from '../i18n/translations';
import { getRegionHeroTheme, getSitePhotoUrl } from '../utils/regionHero';
import { checkSiteLiveAlerts } from '../services/LiveAlertsService';
import { resolveSiteOfficialSource } from '../services/OfficialSourceService';
import { getSiteCellularCoverage } from '../services/CellularCoverageService';
import { evaluateSiteAccessibility } from '../services/AccessibilityService';
import { isVisited as isSiteVisited, toggleVisited as toggleSiteVisited } from '../services/FamilyMemoryService';
import { getSiteReports } from '../services/FieldReportsService';
import MemoryModal from './MemoryModal';
import FieldReportsSheet from './FieldReportsSheet';
import assetsData from '../../assets_db.json';

/**
 * FloatingMapCard — Option B: "2 Smart Tabs" (Zero-Scroll Redesign by Ariel)
 * Fits comfortably inside standard desktop/laptop viewports (~495px, no scrolling!)
 * while preserving 100% of site facts, live 4-day forecast, 06:00–20:00 hourly slider,
 * What-If reroute UX, Waze navigation, favorites, paid-entry links, and WhatsApp share.
 */
export default function FloatingMapCard({
  asset,
  onClose,
  activeScenario = 'NORMAL',
  selectedDayIndex = 0,
  onSelectAlternative,
  whatIfAlert = null,
  onReturnFromWhatIf = null,
  isFavorite = false,
  onToggleFavorite = null,
  isLightMode = false,
  lang = 'he',
  onAskAgentAboutSite,
  proposalsCount = 0,
  onBackToProposals = null,
}) {
  if (!asset) return null;

  const isEn = lang === 'en';
  const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'weather'
  const [activeDay, setActiveDay] = useState(Math.max(0, Math.min(3, selectedDayIndex || 0)));
  const [isPeekMode, setIsPeekMode] = useState(false);
  const [selectedHour, setSelectedHour] = useState(14); // 06 to 20
  const [liveWeather, setLiveWeather] = useState(null);
  const [liveDays, setLiveDays] = useState(null);
  const [driveInfo, setDriveInfo] = useState(null);
  const [showCityPicker, setShowCityPicker] = useState(false);
  const [originCity, setOriginCityState] = useState(() => getOriginCity());
  const [alternatives, setAlternatives] = useState([]);
  const [imgFailed, setImgFailed] = useState(false);
  const [imgLoaded, setImgLoaded] = useState(false);
  const [alertCheck, setAlertCheck] = useState({ loading: true, result: null });
  const [cellular, setCellular] = useState(null);
  const [visited, setVisited] = useState(() => isSiteVisited(asset?.id));
  const [reportCount, setReportCount] = useState(() => getSiteReports(asset?.id).length);
  const [showMemoryModal, setShowMemoryModal] = useState(false);
  const [showReportsSheet, setShowReportsSheet] = useState(false);

  // Sync explicit visited state & active field report count on site change or memory event
  useEffect(() => {
    setVisited(isSiteVisited(asset?.id));
    setReportCount(getSiteReports(asset?.id).length);
    const onMemoryEvt = () => setVisited(isSiteVisited(asset?.id));
    window.addEventListener('tiyuli:family-memory-changed', onMemoryEvt);
    return () => window.removeEventListener('tiyuli:family-memory-changed', onMemoryEvt);
  }, [asset?.id]);

  // Reset transient states when switching sites & run non-blocking live alerts + cellular check (F18 + F20)
  useEffect(() => {
    setImgFailed(false);
    setImgLoaded(false);
    setLiveDays(null);
    setActiveTab('overview');
    setShowCityPicker(false);
    setIsPeekMode(false);
    let active = true;
    setAlertCheck({ loading: true, result: null });
    checkSiteLiveAlerts(asset, { lang })
      .then((result) => {
        if (active) setAlertCheck({ loading: false, result });
      })
      .catch(() => {
        if (active) setAlertCheck({ loading: false, result: null });
      });
    getSiteCellularCoverage(asset, { lang })
      .then((info) => {
        if (active) setCellular(info);
      })
      .catch(() => {
        if (active) setCellular(null);
      });
    return () => { active = false; };
  }, [asset?.id, lang]);

  // UX-02: Sync requested forecast day (from chat or top bar) whenever site or day changes
  useEffect(() => {
    setActiveDay(Math.max(0, Math.min(3, selectedDayIndex || 0)));
  }, [selectedDayIndex, asset?.id]);

  // Fetch travel time incorporating origin city and target hour traffic
  useEffect(() => {
    let isMounted = true;
    if (asset?.lat && asset?.lng) {
      getDriveTimeFromOrigin(asset.lat, asset.lng, selectedHour)
        .then((info) => {
          if (isMounted && info?.durationMins) setDriveInfo(info);
        })
        .catch(() => {});
    } else {
      setDriveInfo(null);
    }
    return () => { isMounted = false; };
  }, [asset?.lat, asset?.lng, selectedHour, originCity]);

  // Synchronize origin city if changed elsewhere
  useEffect(() => {
    const handleCityEvent = (e) => {
      const newCity = e.detail?.city || getOriginCity();
      setOriginCityState(newCity);
    };
    window.addEventListener('tiyuli_origin_city_changed', handleCityEvent);
    return () => window.removeEventListener('tiyuli_origin_city_changed', handleCityEvent);
  }, []);

  // Build 4-day forecast data (merges live Open-Meteo/Tomorrow daily array so hero pill & 4-day peek always agree — BUG-17)
  const fourDaysForecast = useMemo(() => {
    const days = [];
    const now = new Date();
    const heDayNames = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'שבת'];
    const enDayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

    for (let i = 0; i < 4; i++) {
      const d = new Date(now);
      d.setDate(now.getDate() + i);

      const label = isEn
        ? (i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : enDayNames[d.getDay()])
        : (i === 0 ? 'היום' : i === 1 ? 'מחר' : `יום ${heDayNames[d.getDay()]}`);
      const shortLabel = isEn
        ? (i === 0 ? 'Today' : i === 1 ? 'Tmrw' : enDayNames[d.getDay()])
        : (i === 0 ? 'היום' : i === 1 ? 'מחר' : heDayNames[d.getDay()]);
      const dateStr = `${d.getDate()}/${d.getMonth() + 1}`;
      const baseWeather = getSiteWeather(asset, activeScenario, i);
      const liveDay = (activeScenario === 'NORMAL' && Array.isArray(liveDays) && liveDays[i]) ? liveDays[i] : null;
      const weather = liveDay
        ? {
            ...baseWeather,
            tempVal: liveDay.tempMax ?? baseWeather.tempVal,
            isTempSafe: (liveDay.tempMax ?? baseWeather.tempVal) < 38,
            isRainSafe: (liveDay.precipProb ?? 0) < 40,
            rain: `${liveDay.precipProb ?? 0}%`,
          }
        : baseWeather;
      const waterAdv = getWaterAdvisory(asset);
      const isDaySafe = weather.isTempSafe && weather.isRainSafe && (!waterAdv || waterAdv.level !== 'danger');
      const isDayWarning = waterAdv && waterAdv.level === 'warning';
      const isFloodRisk = activeScenario === 'FLOOD' && weather.isFloodVulnerable;

      const rainStr = (weather.rain || '').split('•')[0].trim();
      const rainMatch = rainStr.match(/(\d+)/);
      const rainMmVal = rainMatch ? Number(rainMatch[1]) : 0;

      let weatherIcon = '☀️';
      if (isFloodRisk) weatherIcon = '🌊';
      else if (activeScenario === 'FLOOD' || (liveDay ? (liveDay.precipProb ?? 0) >= 40 : rainMmVal > 0)) weatherIcon = '🌧️';
      else if (activeScenario === 'HEATWAVE' || !weather.isTempSafe) weatherIcon = '🌡️';
      else if (weather.tempVal < 23) weatherIcon = '🌤️';

      days.push({
        index: i,
        label,
        shortLabel,
        dateStr,
        weather,
        weatherIcon,
        isFloodRisk,
        isSafe: isDaySafe,
        isWarning: isDayWarning,
      });
    }
    return days;
  }, [asset, activeScenario, isEn, liveDays]);

  const fallbackWeather = getSiteWeather(asset, activeScenario, activeDay);
  const waterAdvisory = getWaterAdvisory(asset);
  const ageBadge = getAgeBadge(asset.min_age, isLightMode);
  const categoryIcon = getCategoryIconChar(asset);
  const hasWater = isWaterAsset(asset);

  // Fetch live Open-Meteo / Tomorrow.io forecast for selected day (0..3) and full 4-day array (BUG-17)
  useEffect(() => {
    let isMounted = true;
    if (activeScenario === 'NORMAL') {
      WeatherService.fetchLiveWeather(asset, activeDay)
        .then((data) => {
          if (isMounted && data) setLiveWeather(data);
        })
        .catch(() => {});
      if (asset?.lat != null && asset?.lng != null) {
        WeatherService.fetchOpenMeteoForecast(asset.lat, asset.lng)
          .then((days) => {
            if (isMounted && Array.isArray(days)) setLiveDays(days);
          })
          .catch(() => {});
      }
    } else {
      setLiveWeather(null);
      setLiveDays(null);
    }
    return () => { isMounted = false; };
  }, [asset?.id, activeDay, activeScenario]);

  const effectiveWeather = (liveWeather && activeScenario === 'NORMAL')
    ? {
        ...fallbackWeather,
        tempVal: liveWeather.tempMax || parseInt(liveWeather.temp, 10) || fallbackWeather.tempVal,
        isTempSafe: liveWeather.isTempSafe,
        isRainSafe: liveWeather.isRainSafe,
        isLive: liveWeather.isLive ?? true,
        sourceLabel: liveWeather.badgeText || `${liveWeather.source || 'Live Weather'}`,
      }
    : {
        ...fallbackWeather,
        isLive: false,
        sourceLabel: isEn ? 'Open-Meteo Forecast' : 'מודל Open-Meteo',
      };

  // Diurnal hourly calculation (06:00 to 20:00)
  const hourDelta = useMemo(() => {
    if (selectedHour <= 8) return -6;
    if (selectedHour <= 11) return -3;
    if (selectedHour <= 15) return 0;
    if (selectedHour <= 18) return -3;
    return -5;
  }, [selectedHour]);

  const displayTemp = effectiveWeather.tempVal + hourDelta;
  const isCurrentSafeHaven = isShelteredSafeHaven(asset);
  const isPeriodTempSafe = isCurrentSafeHaven || displayTemp < 37;
  const isPeriodRainSafe = isCurrentSafeHaven || effectiveWeather.isRainSafe;
  const isSafe = isPeriodTempSafe && isPeriodRainSafe && (!waterAdvisory || waterAdvisory.level !== 'danger');
  const isWarning = (waterAdvisory && waterAdvisory.level === 'warning') || (isCurrentSafeHaven && !effectiveWeather.isRainSafe);
  const hourString = `${selectedHour < 10 ? '0' : ''}${selectedHour}:00`;
  const activeDayLabel = fourDaysForecast[activeDay]?.label || (isEn ? 'Today' : 'היום');
  const hazardAdvice = isCurrentSafeHaven && !effectiveWeather.isRainSafe
    ? {
        reason: 'sheltered_rain',
        shortLabel: isEn ? `Sheltered · ${displayTemp}°` : `מוגן בגשם · ${displayTemp}°`,
        headline: isEn
          ? `Rain nearby at ${hourString} — sheltered Safe Haven`
          : `גשם באזור ב-${hourString} · אתר מוגן ומאושר`,
      }
    : getHazardAdvice({
        isTempSafe: isPeriodTempSafe,
        isRainSafe: effectiveWeather.isRainSafe,
        waterAdvisory,
        displayTemp,
        hourString,
        isEn,
      });

  // Nearest weather-safe alternatives automatically when forecast shows hazard (never loop away from Safe Havens)
  const extremeWeatherScenario = !effectiveWeather.isRainSafe
    ? 'FLOOD'
    : (!isPeriodTempSafe || !effectiveWeather.isTempSafe)
      ? 'HEATWAVE'
      : activeScenario;

  useEffect(() => {
    if (!isSafe && asset && !isCurrentSafeHaven) {
      setAlternatives(
        getSafeAlternatives(asset, assetsData, extremeWeatherScenario, activeDay, 2, hazardAdvice.reason)
      );
    } else {
      setAlternatives([]);
    }
  }, [isSafe, isCurrentSafeHaven, asset, extremeWeatherScenario, activeDay, hazardAdvice.reason]);

  const officialSource = useMemo(() => resolveSiteOfficialSource(asset, { lang }), [asset, lang]);
  const isFree = !asset.entry_fee || asset.entry_fee.includes('חינם') || asset.entry_fee.toLowerCase().includes('free');
  const paymentUrl = !isFree
    ? (asset.payment_url || asset.booking_url || asset.website || (officialSource.isOfficial ? officialSource.url : `https://www.parks.org.il/?s=${encodeURIComponent(asset.name || '')}`))
    : null;

  // Primary highlight for the 4th fact cell (avoids duplicating difficulty)
  const highlightFact = (() => {
    if (asset.type?.includes('אתר מורשת עולמית')) {
      return { icon: '🏛️', label: isEn ? 'UNESCO Heritage' : 'מורשת עולמית' };
    }
    if (hasWater) {
      return { icon: '💧', label: isEn ? 'Springs & Water' : 'מעיינות ומים' };
    }
    const fallbackType = isEn ? (asset.type_en?.[0] || 'Nature Reserve') : (asset.type?.[0] || 'שמורת טבע');
    return { icon: categoryIcon, label: fallbackType };
  })();

  const isTrailUnverified = !asset.trail_length_km && !asset.difficulty;
  const trailFactLabel = asset.trail_length_km
    ? (isEn ? `${asset.trail_length_km} km (${asset.difficulty || 'Easy'})` : `${asset.trail_length_km} ק״מ (${asset.difficulty || 'קל'})`)
    : asset.difficulty
      ? asset.difficulty
      : (isEn ? 'Trail details unverified' : 'פרטי שביל לא מאומתים');
  const trailOfficialUrl = officialSource.isOfficial ? officialSource.url : (asset.website || officialSource.url);

  const accessInfo = evaluateSiteAccessibility(asset, undefined, { lang });

  const ageLabel = isEn
    ? (asset.min_age === 0 ? 'Ages 0+ (Stroller)' : `Ages ${asset.min_age}+`)
    : (asset.min_age === 0 ? 'מתאים מגיל 0+' : `מתאים מגיל ${asset.min_age}+`);

  // Theme tokens — Option 2: Limestone & Single Deep Cypress (אבן וברוש)
  const theme = {
    cardBg: isLightMode
      ? 'bg-white/95 text-[#181D1A] border-[#D8DFD9] shadow-[0_18px_42px_rgba(24,29,26,0.12)]'
      : 'bg-[#171C19]/95 text-[#ECEFEA] border-[#2B352F] shadow-[0_22px_50px_rgba(0,0,0,0.55)]',
    boxBg: isLightMode
      ? 'bg-[#F6F7F5] border-[#D8DFD9]'
      : 'bg-[#111513]/85 border-[#2B352F]',
    titleColor: isLightMode ? 'text-[#181D1A]' : 'text-[#ECEFEA]',
    subTextColor: isLightMode ? 'text-[#535E58]' : 'text-[#95A19A]',
    accentText: isLightMode ? 'text-[#1F5E4B]' : 'text-[#3FB58E]',
    borderColor: isLightMode ? '#D8DFD9' : '#2B352F',
    activeDayBorder: isLightMode
      ? 'bg-[#E8F2EE] border-[#1F5E4B] text-[#181D1A]'
      : 'bg-[#182D26] border-[#3FB58E] text-[#ECEFEA]',
    inactiveDayBg: isLightMode
      ? 'bg-white hover:bg-[#F1F3F0] text-[#535E58] border-[#D8DFD9]'
      : 'bg-[#1E2521]/70 hover:bg-[#1E2521] text-[#95A19A] border-[#2B352F]',
    tabTrack: isLightMode
      ? 'bg-[#F6F7F5] border-[#D8DFD9]'
      : 'bg-[#111513] border-[#2B352F]',
    tabActive: isLightMode
      ? 'bg-white text-[#1F5E4B] shadow-sm'
      : 'bg-[#1F2A24] text-[#3FB58E] shadow-sm',
  };

  return (
    <>
    <div
      data-testid="floating-map-card"
      data-peek-mode={isPeekMode ? 'true' : 'false'}
      className={`fixed left-3 right-3 sm:absolute sm:top-14 sm:left-4 sm:right-auto sm:bottom-auto sm:w-[372px] z-[1300] backdrop-blur-xl rounded-2xl border animate-floating-card font-body select-none pointer-events-auto max-h-[calc(100vh-118px)] sm:max-h-[calc(100vh-76px)] overflow-y-auto no-scrollbar transition-all duration-200 tabular-nums ${
        isPeekMode ? 'bottom-3 top-auto' : 'top-[106px] sm:top-14'
      } ${theme.cardBg}`}
      style={{ direction: isEn ? 'ltr' : 'rtl' }}
    >
      {/* UX-07: Mobile Peek Handle + Quick Back to Proposals */}
      <div className="sm:hidden flex items-center justify-between gap-2 px-3 pt-2 pb-0.5">
        {proposalsCount > 1 && onBackToProposals ? (
          <button
            type="button"
            data-testid="back-to-proposals-btn"
            onClick={onBackToProposals}
            className={`min-h-[36px] px-2.5 rounded-full text-[11.5px] font-bold border inline-flex items-center gap-1 cursor-pointer ${
              isLightMode
                ? 'bg-[#E8F2EE] text-[#1F5E4B] border-[#C4DAD0]'
                : 'bg-[#182D26] text-[#3FB58E] border-[#2A4F42]'
            }`}
          >
            <span>{isEn ? `← ${proposalsCount} results` : `← ל-${proposalsCount} הצעות`}</span>
          </button>
        ) : (
          <span className="w-2" />
        )}
        <button
          type="button"
          data-testid="card-peek-toggle"
          onClick={() => setIsPeekMode((prev) => !prev)}
          aria-expanded={!isPeekMode}
          aria-label={isPeekMode ? (isEn ? 'Expand site details' : 'הרחב פרטי אתר') : (isEn ? 'Collapse to map peek' : 'כווץ להצצה במפה')}
          className={`min-h-[36px] px-3 rounded-full text-[11px] font-bold border inline-flex items-center gap-1.5 cursor-pointer ${
            isLightMode
              ? 'bg-[#F6F7F5] text-[#535E58] border-[#D8DFD9]'
              : 'bg-[#1E2521] text-[#95A19A] border-[#2B352F]'
          }`}
        >
          <span className="w-6 h-1 rounded-full bg-current opacity-40" aria-hidden="true" />
          <span>{isPeekMode ? (isEn ? 'Details' : 'הרחב') : (isEn ? 'Peek map' : 'הצצה במפה')}</span>
        </button>
      </div>

      {/* ── 1. Compact Header: Title, Region, Single Drive Time Pill, Heart & Close ── */}
      <div className="flex items-start justify-between gap-2 px-3.5 pt-2 sm:pt-2.5 pb-1.5">
        <div className="min-w-0 flex-1">
          <h3 className={`text-[15.5px] font-extrabold truncate leading-snug font-display tracking-tight flex items-center gap-1.5 ${theme.titleColor}`}>
            <span className="text-[15px] shrink-0" aria-hidden="true">{categoryIcon}</span>
            <span className="truncate">{getAssetDisplayName(asset, lang)}</span>
          </h3>

          <div className="flex items-center gap-2 mt-0.5 flex-wrap text-[11px] tabular-nums relative">
            <span className={`font-bold ${theme.accentText}`}>{asset.region}</span>
            {driveInfo && (
              <div className="relative inline-block">
                <button
                  type="button"
                  data-testid="drive-time-btn"
                  onClick={() => setShowCityPicker((prev) => !prev)}
                  className={`font-semibold transition flex items-center gap-1 cursor-pointer hover:underline ${theme.subTextColor}`}
                  title={isEn ? `Drive from ${originCity}. Click to change origin.` : `נסיעה מ${originCity}. לחצו לשינוי נקודת מוצא`}
                >
                  <span>🚗 ~{driveInfo.durationMins} {isEn ? `min from ${originCity}` : `דק׳ מ${originCity}`} ▾</span>
                </button>

                {showCityPicker && (
                  <div className="absolute top-full right-0 mt-1 z-50 p-2.5 rounded-2xl shadow-2xl border bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 min-w-[200px] text-xs">
                    <div className="flex items-center justify-between mb-1.5 pb-1 border-b border-slate-100 dark:border-slate-800">
                      <span className="font-bold text-slate-800 dark:text-zinc-200 text-[11px]">
                        {isEn ? 'Departure city?' : 'מאיפה יוצאים?'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowCityPicker(false)}
                        className="text-slate-400 hover:text-slate-600 text-xs font-bold cursor-pointer"
                      >
                        ✕
                      </button>
                    </div>
                    <select
                      value={originCity}
                      onChange={(e) => {
                        const c = e.target.value;
                        setOriginCity(c);
                        setOriginCityState(c);
                        setShowCityPicker(false);
                      }}
                      className="w-full p-1.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-zinc-100 font-bold outline-none cursor-pointer text-xs"
                    >
                      {Object.keys(KNOWN_CITIES).map((city) => (
                        <option key={city} value={city}>
                          🚗 {isEn ? city : `מ${city}`}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="shrink-0 flex items-center gap-1.5">
          <button
            type="button"
            data-testid="visited-toggle-btn"
            onClick={() => {
              toggleSiteVisited(asset.id);
              const nowVisited = isSiteVisited(asset.id);
              setVisited(nowVisited);
              AnalyticsService.track('site_visited_toggle', { site_id: asset.id, visited: nowVisited, lang });
            }}
            aria-pressed={Boolean(visited)}
            aria-label={visited ? (isEn ? 'Visited (click to remove)' : 'הייתי כאן (לחצו להסרה)') : (isEn ? 'Mark as visited' : 'הייתי כאן')}
            title={visited ? (isEn ? 'Visited — saved locally in Family Memory' : 'כבר הייתם כאן — נשמר בזיכרון המקומי') : (isEn ? 'Mark "Been here ✓" (local memory, $0)' : 'סמן ״הייתי כאן ✓״ (זיכרון מקומי)')}
            className={`min-h-[36px] sm:min-h-0 h-9 sm:h-7 px-2.5 rounded-full border transition inline-flex items-center justify-center gap-1 text-[11px] font-bold whitespace-nowrap active:scale-95 cursor-pointer ${
              visited
                ? 'bg-[#1F5E4B] bg-cypress text-pure-white border-[#174839]'
                : isLightMode
                  ? 'bg-[#F6F7F5] hover:bg-[#E8F2EE] text-[#535E58] hover:text-[#1F5E4B] border-[#D8DFD9]'
                  : 'bg-[#1E2521] hover:bg-[#182D26] text-[#95A19A] hover:text-[#3FB58E] border-[#2B352F]'
            }`}
          >
            <Check size={13} strokeWidth={visited ? 3 : 2.2} />
            <span>{isEn ? 'Been here' : 'הייתי'}</span>
          </button>
          {onToggleFavorite && (
            <button
              type="button"
              data-testid="favorite-toggle-btn"
              onClick={() => onToggleFavorite(asset.id)}
              aria-pressed={isFavorite}
              aria-label={isFavorite ? (isEn ? 'Remove from favorites' : 'הסר ממועדפים') : (isEn ? 'Save to favorites' : 'שמור למועדפים')}
              title={isFavorite ? (isEn ? 'Remove from favorites' : 'הסר ממועדפים') : (isEn ? 'Save to favorites' : 'שמור למועדפים')}
              className={`min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 w-9 h-9 sm:w-7 sm:h-7 rounded-full border transition flex items-center justify-center active:scale-95 cursor-pointer ${
                isFavorite
                  ? 'bg-rose-50 border-rose-300 text-rose-600 dark:bg-rose-500/20 dark:border-rose-500/40 dark:text-rose-300'
                  : isLightMode
                    ? 'bg-[#F6F7F5] hover:bg-rose-50 text-[#535E58] hover:text-rose-600 border-[#D8DFD9]'
                    : 'bg-[#1E2521] hover:bg-rose-500/15 text-[#95A19A] hover:text-rose-300 border-[#2B352F]'
              }`}
            >
              <Heart size={14} className={isFavorite ? 'fill-current' : ''} />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className={`min-w-[36px] min-h-[36px] sm:min-w-0 sm:min-h-0 w-9 h-9 sm:w-7 sm:h-7 rounded-full border transition flex items-center justify-center active:scale-95 cursor-pointer ${
              isLightMode
                ? 'bg-[#F6F7F5] hover:bg-[#E8ECE9] text-[#535E58] border-[#D8DFD9]'
                : 'bg-[#1E2521] hover:bg-[#2B352F] text-[#ECEFEA] border-[#2B352F]'
            }`}
            title={isEn ? 'Close' : 'סגור'}
            aria-label="סגור חלון"
          >
            <X size={15} />
          </button>
        </div>
      </div>

      {/* ── 1.1 UX-01: Single Unified Safety & Weather Verdict Strip (neutral gray if >24h stale) ── */}
      {(() => {
        const res = alertCheck.result;
        const alertStatus = alertCheck.loading ? 'loading' : (res?.status || 'unverified');
        const isStaleAlert = !alertCheck.loading && Boolean(res?.isStale);
        const firstAlert = res?.alerts?.[0];

        // Single honest verdict combining live alerts + selected-day weather (zero green/red contradiction!)
        let displayState = alertStatus;
        let displayMessage = '';
        if (alertStatus === 'loading') {
          displayMessage = isEn ? 'Checking live alerts…' : 'בודק התראות ומצב עדכני…';
        } else if (alertStatus === 'danger' || alertStatus === 'warning') {
          displayState = alertStatus;
          displayMessage = isEn ? `⚠ ${firstAlert?.title_en || 'Active advisory'}` : `⚠ ${firstAlert?.title_he || 'התראה פעילה'}`;
        } else if (!isSafe) {
          displayState = 'hazard';
          const staleNote = isStaleAlert
            ? (isEn ? ' · Alerts outdated' : ' · בדיקת התראות ישנה')
            : '';
          displayMessage = `${hazardAdvice.headline}${staleNote}`;
        } else if (isWarning) {
          displayState = 'warning';
          displayMessage = hazardAdvice.headline;
        } else if (isStaleAlert) {
          displayState = 'stale';
          displayMessage = isEn
            ? `✓ ${activeDayLabel} ${displayTemp}° · ${res?.staleLabel || 'Verify on official site'}`
            : `✓ ${activeDayLabel} ${displayTemp}° · ${res?.staleLabel || 'מומלץ לאמת באתר הרשמי'}`;
        } else if (alertStatus === 'clear') {
          displayState = 'clear';
          displayMessage = isEn
            ? `✓ Safe ${activeDayLabel} ${displayTemp}° · No alerts (${res.freshnessLabel})`
            : `✓ בטוח ${activeDayLabel} ${displayTemp}° · אין התראות (${res.freshnessLabel})`;
        } else {
          displayState = 'unverified';
          displayMessage = isEn
            ? `${activeDayLabel} ${displayTemp}° · Verify before departure`
            : `${activeDayLabel} ${displayTemp}° · אימות התראות לא זמין — בדקו לפני היציאה`;
        }

        const tone =
          displayState === 'hazard' || displayState === 'danger'
            ? (isLightMode ? 'bg-[#FDECEC] border-[#F2B5B2] text-[#B42318]' : 'bg-red-950/50 border-red-500/40 text-red-200')
            : displayState === 'warning'
              ? (isLightMode ? 'bg-[#FEF3C7] border-[#F5D08A] text-[#854D0E]' : 'bg-amber-950/50 border-amber-500/40 text-amber-200')
              : displayState === 'clear'
                ? (isLightMode ? 'bg-[#E8F2EE] border-[#C4DAD0] text-[#145A3E]' : 'bg-[#182D26] border-[#2A4F42] text-[#6EE7B7]')
                : (isLightMode ? 'bg-[#F2F4F1] border-[#D8DFD9] text-[#535E58]' : 'bg-[#1E2521] border-[#2B352F] text-[#95A19A]');

        return (
          <div
            data-testid="live-alert-status"
            data-alert-state={alertStatus}
            data-verdict-state={displayState}
            data-alert-stale={isStaleAlert ? 'true' : 'false'}
            className={`mx-3.5 mb-1.5 px-2.5 py-1 sm:py-1 rounded-lg border text-[10.5px] font-bold flex items-center justify-between gap-2 ${tone}`}
          >
            <span className="flex items-center gap-1.5 min-w-0 truncate">
              {alertStatus === 'loading' && (
                <span className="w-3 h-3 rounded-full border-2 border-current border-t-transparent animate-spin shrink-0" aria-hidden="true" />
              )}
              <span className="truncate" title={displayMessage}>{displayMessage}</span>
            </span>
            {alertStatus !== 'loading' && (
              <a
                href={res?.officialUrl || officialSource.url}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="official-source-link"
                data-source-type={res?.officialSourceType || officialSource.sourceType}
                title={officialSource.title}
                className="shrink-0 underline underline-offset-2 hover:opacity-80 inline-flex items-center min-h-[36px] sm:min-h-0 px-0.5"
              >
                {res?.officialLabel || officialSource.label}
              </a>
            )}
          </div>
        );
      })()}

      {/* ── 1.2 Prominent What-If Reroute Explanation Banner (when active) ── */}
      {whatIfAlert && whatIfAlert.type === 'REROUTED' && whatIfAlert.toSiteId === asset.id && (
        <div
          data-testid="what-if-card-banner"
          className={`mx-3 mb-2.5 p-2.5 rounded-xl border space-y-1.5 ${
            isLightMode
              ? 'bg-[#FDECEC] border-[#F2B5B2] text-[#7A1B14]'
              : 'bg-red-950/50 border-red-500/40 text-red-100'
          }`}
        >
          <div className="flex items-start gap-2">
            <AlertTriangle size={15} className="shrink-0 mt-0.5 text-[#C2302B]" />
            <div className="text-[11px] leading-snug">
              <strong className="block font-extrabold mb-0.5">
                {isEn ? '⚠️ What-If Simulation Result' : '⚠️ תוצאת בדיקת What-If (סימולציית חירום)'}
              </strong>
              <span>
                {isEn
                  ? `If ${whatIfAlert.hazardType} hits ${whatIfAlert.fromSiteNameEn}, that site closes and you are auto-rerouted to this nearest Safe Haven (${whatIfAlert.distanceKm} km away).`
                  : `במקרה של ${whatIfAlert.hazard} ב-${whatIfAlert.fromSiteName} — האתר נסגר והועברתם לחלופה הבטוחה הקרובה (${whatIfAlert.distanceKm} ק״מ).`}
              </span>
            </div>
          </div>
          {onReturnFromWhatIf && (
            <button
              type="button"
              data-testid="what-if-return-btn"
              onClick={() => onReturnFromWhatIf(whatIfAlert.fromSiteId)}
              className={`w-full py-1 px-2.5 rounded-lg text-[11px] font-bold border transition active:scale-[0.98] cursor-pointer ${
                isLightMode
                  ? 'bg-white hover:bg-red-50 text-[#991B1B] border-[#F2B5B2]'
                  : 'bg-red-900/40 hover:bg-red-900/60 text-red-100 border-red-400/40'
              }`}
            >
              {isEn
                ? `↩️ Return to ${whatIfAlert.fromSiteNameEn}`
                : `↩️ חזור לאתר המקורי (${whatIfAlert.fromSiteName})`}
            </button>
          )}
        </div>
      )}

      {/* ── 2. Compact Hero Photo + Unclipped Paid Badge + Synced Weather Pill (UX-01/UX-03) ── */}
      {(() => {
        const photoUrl = getSitePhotoUrl(asset);
        const hero = getRegionHeroTheme(asset);
        const verdictPill = (
          <span
            data-testid="hero-verdict-pill"
            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold shadow-md text-pure-white ${
              isSafe && !isWarning
                ? 'bg-[#145A3E]'
                : isWarning
                  ? 'bg-amber-600'
                  : 'bg-red-700'
            }`}
          >
            {isSafe && !isWarning
              ? (isEn ? `✓ ${activeDayLabel} · ${displayTemp}°` : `✓ ${activeDayLabel} · ${displayTemp}°`)
              : hazardAdvice.shortLabel}
          </span>
        );

        const entryOverlayBadge = isFree ? (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-extrabold bg-white/95 text-[#145A3E] shadow-sm">
            🎟️ {isEn ? 'Free Entry' : 'כניסה חינם'}
          </span>
        ) : (
          <a
            href={paymentUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="paid-entry-link"
            onClick={() => AnalyticsService.track('paid_ticket_click', { site_id: asset.id, source: 'floating_card', lang })}
            title={isEn ? 'View official ticket fees & reservation details' : `פרטי תשלום והזמנת כרטיסים עבור ${asset.name}`}
            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-extrabold bg-[#FEF3C7] hover:bg-[#FDE68A] text-[#854D0E] border border-[#F5D08A] shadow-sm transition cursor-pointer"
          >
            <span>💳</span>
            <span>{isEn ? 'Paid · Tickets ↗' : 'בתשלום · פרטים ↗'}</span>
          </a>
        );

        if (isPeekMode) {
          return (
            <div className="px-3.5 pb-3 pt-1 flex items-center gap-2.5">
              {photoUrl && !imgFailed && (
                <img
                  src={photoUrl}
                  alt={getAssetDisplayName(asset, lang)}
                  className="w-12 h-12 rounded-xl object-cover shrink-0"
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                />
              )}
              <div className="flex-1 min-w-0 flex items-center justify-between gap-2">
                {verdictPill}
                <a
                  href={`https://waze.com/ul?ll=${asset.lat},${asset.lng}&navigate=yes`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-9 px-3 rounded-xl bg-[#33ccff] text-slate-900 font-extrabold text-xs inline-flex items-center gap-1 shrink-0"
                >
                  <span>{isEn ? 'Waze' : 'נווט ב-Waze'}</span>
                </a>
              </div>
            </div>
          );
        }

        if (photoUrl && !imgFailed) {
          return (
            <div
              className="mx-3.5 mb-1.5 h-[108px] sm:h-[94px] rounded-xl overflow-hidden relative flex-shrink-0"
              style={{ background: hero.gradient }}
            >
              {/* Regional gradient & silhouette placeholder visible immediately while photo loads */}
              {!imgLoaded && (
                <svg
                  viewBox="0 0 400 110"
                  preserveAspectRatio="none"
                  className="absolute inset-0 w-full h-full opacity-25 pointer-events-none"
                  aria-hidden="true"
                >
                  <path d={hero.silhouette} fill="#0f172a" />
                </svg>
              )}
              <img
                src={photoUrl}
                alt={getAssetDisplayName(asset, lang)}
                className={`w-full h-full object-cover transition-opacity duration-300 ${imgLoaded ? 'opacity-100' : 'opacity-0'}`}
                loading="eager"
                decoding="async"
                referrerPolicy="no-referrer"
                onLoad={() => setImgLoaded(true)}
                onError={() => setImgFailed(true)}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-black/15 pointer-events-none" />
              <div className={`absolute top-2 ${isEn ? 'left-2' : 'right-2'}`}>{entryOverlayBadge}</div>
              <div className={`absolute bottom-2 ${isEn ? 'right-2' : 'left-2'}`}>{verdictPill}</div>
            </div>
          );
        }

        return (
          <div
            data-testid="region-hero-fallback"
            className="mx-3.5 mb-2 h-[88px] rounded-xl overflow-hidden relative flex items-end p-2.5 shadow-inner"
            style={{ background: hero.gradient }}
          >
            <svg
              viewBox="0 0 400 110"
              preserveAspectRatio="none"
              className="absolute inset-0 w-full h-full opacity-25 pointer-events-none"
              aria-hidden="true"
            >
              <path d={hero.silhouette} fill="#0f172a" />
            </svg>
            <div className={`absolute top-2 ${isEn ? 'left-2' : 'right-2'} z-10`}>{entryOverlayBadge}</div>
            <div className="relative z-10 flex items-center justify-between w-full gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-base leading-none">{hero.icon}</span>
                <span className="text-[11px] font-bold truncate drop-shadow-sm text-pure-white">
                  {isEn ? hero.labelEn : hero.labelHe}
                </span>
              </div>
              {verdictPill}
            </div>
          </div>
        );
      })()}

      {!isPeekMode && (
      <>
      {/* ── 3. Segmented Tab Switcher (Overview | Forecast & Hours) ── */}
      <div
        data-testid="card-tabs"
        role="tablist"
        className={`mx-3.5 mb-2 grid grid-cols-2 gap-1 p-1 rounded-xl border ${theme.tabTrack}`}
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'overview'}
          data-testid="tab-overview"
          onClick={() => setActiveTab('overview')}
          className={`py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
            activeTab === 'overview' ? theme.tabActive : theme.subTextColor
          }`}
        >
          {isEn ? 'Overview & Trail' : 'פרטים ומסלול'}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'weather'}
          data-testid="tab-weather"
          onClick={() => setActiveTab('weather')}
          className={`py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
            activeTab === 'weather' ? theme.tabActive : theme.subTextColor
          }`}
        >
          {isEn ? 'Forecast & Hours' : 'תחזית ושעות'}
        </button>
      </div>

      {/* ── 4. Active Tab Content (fixed compact footprint = zero scroll) ── */}
      <div className="px-3.5">
        {activeTab === 'overview' ? (
          <div className="min-h-[144px] flex flex-col justify-between gap-2" data-testid="panel-overview">
            {/* 2x2 Key Facts Grid — zero horizontal scroll, zero clipped badges */}
            <div className="grid grid-cols-2 gap-1.5">
              <div className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold truncate ${theme.boxBg}`}>
                <span className="shrink-0">{ageBadge.icon}</span>
                <span className="truncate">{ageLabel}</span>
              </div>
              <div
                data-testid="accessibility-fact-badge"
                data-wheelchair-status={accessInfo.wheelchair}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold truncate ${
                  accessInfo.badgeClass || theme.boxBg
                }`}
                title={accessInfo.tooltip}
              >
                <span className="shrink-0" aria-hidden="true">{accessInfo.badgeIcon}</span>
                <span className="truncate">{accessInfo.badgeLabel}</span>
              </div>
              {isTrailUnverified ? (
                <a
                  href={trailOfficialUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="trail-fact-badge"
                  data-trail-verified="false"
                  title={isEn ? 'Length & difficulty are not verified locally — check INPA official page' : 'אורך ורמת קושי לא מאומתים במאגר — לחצו לבדיקה באתר רט״ג'}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold truncate hover:underline ${theme.boxBg} ${theme.subTextColor}`}
                >
                  <span className="shrink-0" aria-hidden="true">ℹ️</span>
                  <span className="truncate">{trailFactLabel}</span>
                </a>
              ) : (
                <div
                  data-testid="trail-fact-badge"
                  data-trail-verified="true"
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold truncate ${theme.boxBg}`}
                >
                  <span className="shrink-0" aria-hidden="true">🚶</span>
                  <span className="truncate">{trailFactLabel}</span>
                </div>
              )}
              <div className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold truncate ${theme.boxBg}`}>
                <span className="shrink-0">{highlightFact.icon}</span>
                <span className="truncate">{highlightFact.label}</span>
              </div>
            </div>

            {/* Water Advisory (only when active) */}
            {waterAdvisory && (
              <div className={`px-2.5 py-1.5 rounded-lg text-[10.5px] flex items-center gap-1.5 border ${
                waterAdvisory.level === 'danger'
                  ? 'bg-red-500/10 text-red-700 dark:text-red-200 border-red-500/30'
                  : 'bg-amber-500/10 text-amber-800 dark:text-amber-200 border-amber-500/30'
              }`}>
                <AlertTriangle size={13} className="shrink-0 text-red-500" />
                <span className="font-bold truncate">{waterAdvisory.title}</span>
              </div>
            )}

            {/* Clean 3-line summary (no nested heavy box) */}
            {(isEn ? asset.description_en : asset.description) && (
              <p className={`text-[11.5px] leading-relaxed line-clamp-3 ${theme.subTextColor}`}>
                {isEn ? asset.description_en : asset.description}
              </p>
            )}

            {/* Compact Government Cellular Coverage Strip (F20 — data.gov.il + MoC Ookla Map) */}
            {cellular && (
              <div
                data-testid="cellular-coverage-row"
                data-cellular-level={cellular.level}
                className={`flex items-center justify-between gap-2 px-2 py-1 rounded-lg border text-[10px] font-bold ${cellular.badgeClass}`}
                title={
                  isEn
                    ? `Estimated from ${cellular.nearestKm ?? '?'} km to nearest active outdoor antenna (data.gov.il)${cellular.carriers?.length ? ` · ${cellular.carriers.join(', ')}` : ''}. Terrain (canyons/caves) may block signal.`
                    : `הערכה לפי מרחק של ${cellular.nearestKm ?? '?'} ק״מ מאנטנה חיצונית פעילה (data.gov.il)${cellular.carriers?.length ? ` · ${cellular.carriers.join(', ')}` : ''}. ערוצי נחלים ומצוקים עלולים להחליש קליטה.`
                }
              >
                <span className="flex items-center gap-1 min-w-0 truncate">
                  <span className="shrink-0">📶</span>
                  <span className="truncate">
                    {isEn ? `Signal: ${cellular.shortLabel}` : `קליטה: ${cellular.shortLabel}`}
                    {cellular.techs?.length > 0 ? ` · ${cellular.techs[0]}` : ''}
                    {cellular.nearestKm != null ? (isEn ? ` (${cellular.nearestKm} km)` : ` (${cellular.nearestKm} ק״מ מאנטנה)`) : ''}
                  </span>
                </span>
                <a
                  href={cellular.officialMapUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="shrink-0 underline underline-offset-2 hover:opacity-80 inline-flex items-center min-h-[36px] sm:min-h-0 px-0.5"
                >
                  {isEn ? 'MoC Map ↗' : 'מפת קליטה ↗'}
                </a>
              </div>
            )}

            {/* Compact 4-day peek + jump to Forecast & Hours tab */}
            <div
              className="flex items-center justify-between gap-2 pt-2 border-t text-[10.5px]"
              style={{ borderColor: theme.borderColor }}
            >
              <div className={`flex items-center gap-1.5 truncate ${theme.subTextColor}`}>
                {fourDaysForecast.map((d) => (
                  <span
                    key={d.index}
                    className={d.index === activeDay ? `font-extrabold ${theme.titleColor}` : ''}
                  >
                    {d.shortLabel} {d.weather.tempVal}°
                  </span>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('weather')}
                className={`font-bold shrink-0 hover:underline cursor-pointer inline-flex items-center min-h-[36px] sm:min-h-0 px-1 ${theme.accentText}`}
              >
                {isEn ? 'By hour →' : 'בדיקת שעה ←'}
              </button>
            </div>
          </div>
        ) : (
          <div className="min-h-[144px] flex flex-col justify-between gap-2" data-testid="panel-weather">
            {/* 4-Day Forecast Selector */}
            <div className="grid grid-cols-4 gap-1.5 text-center">
              {fourDaysForecast.map((day) => {
                const isSelected = activeDay === day.index;
                return (
                  <button
                    type="button"
                    key={day.index}
                    onClick={() => setActiveDay(day.index)}
                    className={`p-1.5 rounded-xl flex flex-col items-center justify-between border transition cursor-pointer ${
                      isSelected ? theme.activeDayBorder : theme.inactiveDayBg
                    }`}
                  >
                    <span className={`text-[10px] font-bold leading-tight ${isSelected ? theme.accentText : ''}`}>
                      {day.label}
                    </span>
                    <span className="text-sm my-0.5">{day.weatherIcon}</span>
                    <span className={`text-[11.5px] font-black leading-none ${isSelected ? theme.titleColor : theme.subTextColor}`}>
                      {day.weather.tempVal}°
                    </span>
                    <span className={`text-[8px] font-bold mt-0.5 px-1 rounded leading-tight ${
                      day.isSafe && !day.isWarning
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : day.isWarning
                          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          : 'bg-red-500/15 text-red-600 dark:text-red-300'
                    }`}>
                      {day.isSafe && !day.isWarning
                        ? (isEn ? 'Safe' : 'בטוח')
                        : day.isWarning
                          ? (isEn ? 'Warn' : 'זהירות')
                          : (isEn ? 'Risk' : 'אזהרה')}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Hourly Slider (06:00–20:00) */}
            <div>
              <div className="flex items-center justify-between text-[11px] font-bold mb-0.5">
                <span className={theme.subTextColor}>
                  {isEn ? 'Planned departure hour' : 'שעת יציאה משוערת'}
                </span>
                <span className={`font-black ${theme.accentText}`}>
                  {hourString} · {displayTemp}°C
                </span>
              </div>
              <input
                type="range"
                min="6"
                max="20"
                step="1"
                value={selectedHour}
                onChange={(e) => setSelectedHour(Number(e.target.value))}
                className="w-full h-1.5 rounded-lg cursor-pointer accent-[#1F5E4B]"
                aria-label="סליידר בחירת שעה"
              />
              <div className={`flex justify-between text-[9px] font-semibold -mt-0.5 ${theme.subTextColor}`}>
                <span>06:00</span>
                <span>10:00</span>
                <span>14:00</span>
                <span>18:00</span>
                <span>20:00</span>
              </div>
            </div>

            {/* Combined Safety + Traffic Verdict */}
            <div className={`py-1.5 px-2.5 rounded-lg text-center text-[10.5px] font-bold border flex items-center justify-center gap-1.5 ${
              isSafe && !isWarning
                ? 'bg-emerald-500/[0.12] text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                : isWarning
                  ? 'bg-amber-500/[0.12] text-amber-800 dark:text-amber-300 border-amber-500/30'
                  : 'bg-red-500/[0.12] text-red-700 dark:text-red-300 border-red-500/30'
            }`}>
              {isSafe && !isWarning ? (
                <ShieldCheck size={13} className="shrink-0" />
              ) : isWarning ? (
                <AlertTriangle size={13} className="shrink-0" />
              ) : (
                <ShieldAlert size={13} className="shrink-0" />
              )}
              <span className="truncate">
                {isSafe && !isWarning
                  ? (driveInfo
                    ? (isEn ? `Safe · ~${driveInfo.durationMins} min from ${originCity}` : `בטוח ומומלץ · ${driveInfo.trafficStatus} מ${originCity} (~${driveInfo.durationMins} דק׳)`)
                    : hazardAdvice.headline)
                  : hazardAdvice.headline}
              </span>
            </div>
          </div>
        )}

        {/* Automatic Nearest Sheltered Alternative (context-aware, never recommends streams/ponds in rain) */}
        {!isSafe && alternatives.length > 0 && (() => {
          const altHeading = hazardAdvice.reason === 'water'
            ? (isEn ? 'Water advisory — Closest safe alternative:' : 'אזהרת רחצה באתר — חלופה בטוחה קרובה:')
            : hazardAdvice.reason === 'heat'
              ? (isEn ? 'Heat load — Closest shaded/sheltered alternative:' : 'עומס חום באתר — חלופה מוצלת/מוגנת קרובה:')
              : activeScenario === 'FLOOD'
                ? (isEn ? 'Flood alert — Closest Safe Haven:' : 'התרעת גשם ושיטפונות — מקלט בטוח קרוב:')
                : (isEn ? 'Rain expected — Closest sheltered alternative:' : 'צפוי גשם באתר — חלופה מוגנת קרובה:');
          return (
            <div className="mt-2" data-testid="auto-safe-alternatives">
              <div className={`p-2 rounded-xl border space-y-1.5 ${
                isLightMode
                  ? 'bg-[#FEF3C7]/65 border-[#F5D08A]'
                  : 'bg-amber-950/35 border-amber-500/35'
              }`}>
                <h5 className={`text-[10.5px] font-extrabold flex items-center gap-1.5 ${
                  isLightMode ? 'text-[#854D0E]' : 'text-amber-300'
                }`}>
                  <ShieldAlert size={13} className="shrink-0" />
                  <span>{altHeading}</span>
                </h5>
                {alternatives.map((alt) => (
                  <button
                    type="button"
                    key={alt.id}
                    data-testid="safe-alternative-item"
                    onClick={() => onSelectAlternative && onSelectAlternative(alt)}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border cursor-pointer transition text-start ${
                      isLightMode
                        ? 'bg-white hover:bg-[#E8F2EE]/60 border-[#D8DFD9] hover:border-[#1F5E4B]'
                        : 'bg-[#171C19]/90 hover:bg-[#182D26] border-[#2B352F] hover:border-[#3FB58E]'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-xs shrink-0" aria-hidden="true">{getCategoryIconChar(alt)}</span>
                      <span className={`text-[11px] font-bold truncate ${theme.titleColor}`}>
                        {getAssetDisplayName(alt, lang)}
                      </span>
                    </div>
                    <span className={`text-[10px] font-bold shrink-0 tabular-nums whitespace-nowrap ${
                      isLightMode ? 'text-[#1F5E4B]' : 'text-[#3FB58E]'
                    }`}>
                      {isEn
                        ? `${alt.safeReasonEn || 'Sheltered'} · ${alt.distanceKm.toFixed(1)} km`
                        : `${alt.safeReasonHe || 'מקלט מוגן'} · ${alt.distanceKm.toFixed(1)} ק״מ`}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          );
        })()}

        {/* ── 5. UX-04: Primary Labeled Waze + Secondary "מה אם יש סכנה?" + WhatsApp Icon ── */}
        <div className="flex items-center gap-1.5 mt-2">
          <a
            href={`https://waze.com/ul?ll=${asset.lat},${asset.lng}&navigate=yes`}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="waze-navigate-btn"
            onClick={() => AnalyticsService.track('waze_navigate_click', { site_id: asset.id, region_group: asset.region_group || 'unknown', lang })}
            title={t(lang, 'wazeCta')}
            aria-label={t(lang, 'wazeCta')}
            className="flex-1 h-[38px] px-2.5 rounded-xl bg-[#33ccff] hover:bg-[#28b8eb] text-slate-900 shadow-sm flex items-center justify-center gap-1.5 font-extrabold text-[12px] transition active:scale-[0.98] border border-[#1cb8e8]/40 whitespace-nowrap"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 32 32" fill="none" aria-hidden="true">
              <circle cx="10" cy="24" r="2.2" fill="#0f172a" />
              <circle cx="22" cy="24" r="2.2" fill="#0f172a" />
              <path
                d="M26 15c0-5.523-4.477-10-10-10S6 9.477 6 15c0 2.2.71 4.23 1.92 5.88L6.5 24.5l4.15-1.12C12.18 24.36 14.04 25 16 25c5.523 0 10-4.477 10-10z"
                fill="#ffffff"
                stroke="#0f172a"
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
              <circle cx="12" cy="14" r="1.5" fill="#0f172a" />
              <circle cx="20" cy="14" r="1.5" fill="#0f172a" />
              <path
                d="M12.5 17.5c1 1.2 2.2 1.8 3.5 1.8s2.5-.6 3.5-1.8"
                stroke="#0f172a"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </svg>
            <span>{t(lang, 'wazeCta')}</span>
          </a>

          {onAskAgentAboutSite && (() => {
            const scenario = getSiteHazardScenario(asset);
            return (
              <button
                type="button"
                data-testid="what-if-trigger-btn"
                onClick={() => {
                  AnalyticsService.track('what_if_crisis_triggered', {
                    scenario: scenario.type || 'hazard',
                    site_id: asset.id,
                    region_group: asset.region_group || 'unknown',
                    lang,
                  });
                  onAskAgentAboutSite(asset, scenario.prompt);
                }}
                className={`shrink-0 h-[38px] px-2.5 rounded-xl font-bold text-[11px] border flex items-center justify-center gap-1 transition active:scale-[0.98] cursor-pointer whitespace-nowrap ${
                  isLightMode
                    ? 'bg-[#FEF3C7] hover:bg-[#FDE68A] text-[#854D0E] border-[#F5D08A]'
                    : 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border-amber-500/35'
                }`}
                title={`What-If safety simulation for ${getAssetDisplayName(asset, lang)}`}
              >
                <ShieldAlert size={13} className="text-amber-500 shrink-0" />
                <span>{isEn ? 'What if hazard?' : 'מה אם יש סכנה?'}</span>
              </button>
            );
          })()}

          <a
            href={buildWhatsAppShareUrl(asset, lang, { temp: `${displayTemp}°C` })}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="whatsapp-share-btn"
            aria-label={isEn ? 'Share Site on WhatsApp' : 'שתפו אתר בוואטסאפ'}
            title={isEn ? 'Share Site on WhatsApp' : 'שתפו אתר בוואטסאפ'}
            onClick={() => AnalyticsService.track('whatsapp_share_click', { site_id: asset.id, source: 'floating_card', lang })}
            className={`shrink-0 w-[44px] h-[38px] rounded-xl border flex items-center justify-center transition active:scale-[0.98] ${
              isLightMode
                ? 'bg-[#E8F2EE] hover:bg-[#D8EAE2] text-[#1F5E4B] border-[#C4DAD0]'
                : 'bg-[#182D26] hover:bg-[#1E3B31] text-[#3FB58E] border-[#26463B]'
            }`}
          >
            <svg className="w-5 h-5 shrink-0" viewBox="0 0 32 32" fill="none" aria-hidden="true">
              <path
                d="M16 3C8.82 3 3 8.82 3 16c0 2.3.6 4.46 1.65 6.33L3 29l6.87-1.6A12.93 12.93 0 0 0 16 29c7.18 0 13-5.82 13-13S23.18 3 16 3Z"
                fill="#25D366"
              />
              <path
                d="M22.2 19.35c-.34-.17-2.02-.99-2.33-1.1-.31-.12-.54-.17-.77.17-.23.34-.88 1.1-1.08 1.33-.2.23-.4.25-.74.08-.34-.17-1.44-.53-2.74-1.69-1.01-.9-1.7-2.02-1.9-2.36-.2-.34-.02-.52.15-.69.15-.15.34-.4.51-.6.17-.2.23-.34.34-.57.11-.23.06-.43-.03-.6-.09-.17-.77-1.85-1.05-2.53-.28-.66-.56-.57-.77-.58h-.66c-.23 0-.6.09-.91.43-.31.34-1.2 1.17-1.2 2.85s1.23 3.3 1.4 3.53c.17.23 2.42 3.7 5.87 5.19.82.35 1.46.56 1.96.72.82.26 1.57.22 2.16.13.66-.1 2.02-.83 2.3-1.63.28-.8.28-1.48.2-1.63-.09-.14-.31-.23-.65-.4Z"
                fill="#FFFFFF"
              />
            </svg>
          </a>
        </div>

        {/* ── 6. Single-Line Micro-Footer (Live source + Field Reports F19 + Memory F17) ── */}
        <div
          className={`flex items-center justify-between gap-2 text-[9.5px] py-1.5 mt-1.5 border-t ${theme.subTextColor}`}
          style={{ borderColor: theme.borderColor }}
          title={t(lang, 'cardDisclaimer')}
        >
          <span className={`flex items-center gap-1 truncate opacity-85 ${effectiveWeather.isLive ? theme.accentText + ' font-bold' : ''}`}>
            <Radio size={9} className={effectiveWeather.isLive ? 'animate-pulse shrink-0' : 'shrink-0'} />
            <span className="truncate">{effectiveWeather.sourceLabel}</span>
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="field-reports-btn"
              onClick={() => setShowReportsSheet(true)}
              className={`font-bold hover:underline cursor-pointer inline-flex items-center min-h-[36px] sm:min-h-0 px-0.5 ${theme.accentText}`}
            >
              {isEn
                ? `📣 Reports${reportCount > 0 ? ` (${reportCount})` : ''}`
                : `📣 דיווח שטח${reportCount > 0 ? ` (${reportCount})` : ''}`}
            </button>
            <span className="opacity-30">|</span>
            <button
              type="button"
              data-testid="memory-modal-btn"
              onClick={() => setShowMemoryModal(true)}
              className="font-bold hover:underline cursor-pointer inline-flex items-center min-h-[36px] sm:min-h-0 px-0.5"
            >
              {isEn ? '🧠 Memory' : '🧠 זיכרון'}
            </button>
          </div>
        </div>
      </div>
      </>
      )}
    </div>

    <FieldReportsSheet
      isOpen={showReportsSheet}
      onClose={() => setShowReportsSheet(false)}
      site={asset}
      isLightMode={isLightMode}
      lang={lang}
      onReportSubmitted={() => setReportCount(getSiteReports(asset?.id).length)}
    />
    <MemoryModal
      isOpen={showMemoryModal}
      onClose={() => setShowMemoryModal(false)}
      onMemoryChange={() => setVisited(isSiteVisited(asset?.id))}
      assets={assetsData}
      isLightMode={isLightMode}
      lang={lang}
    />
    </>
  );
}
