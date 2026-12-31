import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { Compass, Sun, Moon, ShieldAlert, CloudRain, Flame, RotateCcw, AlertTriangle } from 'lucide-react';
import initialAssetsData from '../assets_db.json';
import TacticalMap from './components/TacticalMap';
import MapErrorBoundary from './components/MapErrorBoundary';
import AgentOperationsModal from './components/AgentOperationsModal';
import AgentChatBot from './components/AgentChatBot';
import LuxeTopBar from './components/LuxeTopBar';
import OnboardingModal from './components/OnboardingModal';
import MemoryModal from './components/MemoryModal';
import ConsentPill from './components/ConsentPill';
import { AgentService } from './services/AgentService';
import { AgentBotService } from './services/AgentBotService';
import { AnalyticsService } from './services/AnalyticsService';
import { loadFavoriteIds, toggleFavoriteId, getInitialSiteIdFromUrl } from './services/FavoritesService';
import { getDefaultDayIndex, isWaterAsset, isAntiquityAsset, dayIndexFromTiming } from './utils/weatherUtils';
import { getOriginCity, setOriginCity } from './services/osrmService';
import { getInitialLang, setStoredLang, applyDocumentLang, t } from './i18n/translations';

export default function App() {
  // Initialize assets from assets_db.json
  const [assets, setAssets] = useState(() =>
    initialAssetsData.map((asset) => ({
      ...asset,
      status: asset.vulnerabilities?.includes('Safe Haven') || asset.category === 'safe_haven' ? 'SAFE HAVEN' : 'SAFE',
      rerouteTarget: null,
      agentSummary: null,
    }))
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedAgeFilter, setSelectedAgeFilter] = useState('all'); // 'all' | '0' | '4' | '7' | '10'
  const [activeRoute, setActiveRoute] = useState(null);
  const [selectedAssetId, setSelectedAssetId] = useState(() => {
    const deepId = getInitialSiteIdFromUrl();
    if (deepId && initialAssetsData.some((a) => a.id === deepId)) return deepId;
    return null;
  });
  const [whatIfAlert, setWhatIfAlert] = useState(null);
  const [favoriteIds, setFavoriteIds] = useState(() => loadFavoriteIds());

  const handleToggleFavorite = (siteId) => {
    setFavoriteIds((prev) => {
      const wasFav = prev.includes(siteId);
      const next = toggleFavoriteId(prev, siteId);
      AnalyticsService.track('favorite_toggle', { site_id: siteId, action: wasFav ? 'remove' : 'add', total_favorites: next.length, lang });
      return next;
    });
  };
  const [isProcessing, setIsProcessing] = useState(false);
  const [agentStatus, setAgentStatus] = useState('ONLINE'); // 'ONLINE' | 'PROCESSING' | 'ALERT_REROUTED'
  const [agentLastDecision, setAgentLastDecision] = useState(`כל ${initialAssetsData.length} השמורות והמסלולים נסרקו ונמצאו בטוחים לפעילות ללא סיכוני מזג אוויר.`);
  const [activeScenario, setActiveScenario] = useState('NORMAL'); // 'NORMAL' | 'FLOOD' | 'HEATWAVE'
  const [selectedDayIndex, setSelectedDayIndex] = useState(getDefaultDayIndex); // 0 (today) or 1 (tomorrow if >= 16:00)
  const [showNationalRadar, setShowNationalRadar] = useState(false);
  const [isAgentModalOpen, setIsAgentModalOpen] = useState(false);
  const [isMemoryModalOpen, setIsMemoryModalOpen] = useState(false);
  const [manualFilterTick, setManualFilterTick] = useState(0);
  const [isChatBotOpen, setIsChatBotOpen] = useState(false);
  const [recommendedAssetIds, setRecommendedAssetIds] = useState(null); // null when showing all, or array of IDs
  const [chatBotQueryTrigger, setChatBotQueryTrigger] = useState(null);
  const [isLightMode, setIsLightMode] = useState(true);
  // ── UI Language (Hebrew RTL default <-> English LTR for LinkedIn evaluators) ──
  const [lang, setLang] = useState(() => getInitialLang());

  const assetsRef = useRef(assets);
  assetsRef.current = assets;
  const langRef = useRef(lang);
  langRef.current = lang;

  const handleSelectAsset = useCallback((id) => {
    setSelectedAssetId(id);
    setShowNationalRadar(false);
    const chosen = assetsRef.current.find((a) => a.id === id);
    if (chosen) {
      AnalyticsService.track('site_card_open', {
        site_id: chosen.id,
        region_group: chosen.region_group || 'unknown',
        lang: langRef.current,
      });
    }
  }, []);

  useEffect(() => {
    applyDocumentLang(lang);
    setStoredLang(lang);
  }, [lang]);

  useEffect(() => {
    document.documentElement.classList.toggle('light', isLightMode);
    document.documentElement.classList.toggle('dark', !isLightMode);
  }, [isLightMode]);

  useEffect(() => {
    AnalyticsService.initIfConsented({
      lang,
      theme: isLightMode ? 'light' : 'dark',
    });
  }, []);

  const handleToggleLang = () => {
    setLang((prev) => {
      const next = prev === 'he' ? 'en' : 'he';
      AnalyticsService.track('language_switch', { from_lang: prev, to_lang: next });
      return next;
    });
  };
  // ── Origin / Departure City ──
  const [originCity, setOriginCityState] = useState(() => getOriginCity());

  const handleOriginCityChange = (newCity) => {
    setOriginCity(newCity);
    setOriginCityState(newCity);
  };

  useEffect(() => {
    const handleCityEvent = (e) => {
      if (e.detail?.city) {
        setOriginCityState(e.detail.city);
      }
    };
    window.addEventListener('tiyuli_origin_city_changed', handleCityEvent);
    return () => window.removeEventListener('tiyuli_origin_city_changed', handleCityEvent);
  }, []);

  // ── Region filter (for LuxeTopBar) ──
  const [selectedRegion, setSelectedRegion] = useState('all');

  // ── Visit date & forecast horizon ──
  const [visitDate, setVisitDate] = useState(() => {
    const d = new Date();
    return d.toISOString().split('T')[0];
  });
  const daysAhead = useMemo(() => {
    const today = new Date(); today.setHours(0,0,0,0);
    const target = new Date(visitDate); target.setHours(0,0,0,0);
    return Math.round((target - today) / 86400000);
  }, [visitDate]);
  const isOutOfHorizon = daysAhead > 5;

  // UX-02: Keep selectedDayIndex synced when user changes date picker in top bar
  const handleDateChange = useCallback((isoStr) => {
    setVisitDate(isoStr);
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const target = new Date(isoStr); target.setHours(0, 0, 0, 0);
    const diff = Math.round((target - today) / 86400000);
    if (!Number.isNaN(diff)) {
      setSelectedDayIndex(Math.max(0, Math.min(3, diff)));
    }
  }, []);

  // UX-02 + UX-10 + Single Source of Truth: Sync chat NLU filters -> top bar controls & forecast dayIndex
  const handleChatFiltersSync = useCallback((state) => {
    if (!state) return;
    const northSubregions = new Set(['north', 'haifa_carmel', 'golan', 'upper_galilee', 'west_galilee', 'carmel']);
    const validRegions = ['north', 'haifa_carmel', 'center', 'jerusalem', 'shephelah', 'south'];
    if (northSubregions.has(state.region)) {
      setSelectedRegion(state.region === 'haifa_carmel' ? 'haifa_carmel' : 'north');
    } else {
      setSelectedRegion(validRegions.includes(state.region) ? state.region : 'all');
    }

    if (state.feature === 'water' || state.feature === 'spring' || state.concept === 'water') {
      setSelectedCategory('water');
    } else if (state.concept === 'history' || /עתיקות|ארכיאולוג|מבצר|מצוד/.test(state.featureLabel || '')) {
      setSelectedCategory('antiquities');
    } else if (state.feature === 'shade' || state.concept === 'forest') {
      setSelectedCategory('forest');
    } else {
      setSelectedCategory('all');
    }

    if (state.minAge != null) {
      const a = Number(state.minAge);
      if (a <= 0) setSelectedAgeFilter('0');
      else if (a < 7) setSelectedAgeFilter('4');
      else if (a < 10) setSelectedAgeFilter('7');
      else setSelectedAgeFilter('10');
    } else {
      setSelectedAgeFilter('all');
    }

    const syncedDay = dayIndexFromTiming(state.timingLabel || state.timing);
    if (syncedDay != null) {
      setSelectedDayIndex(syncedDay);
      const d = new Date();
      d.setDate(d.getDate() + syncedDay);
      setVisitDate(d.toISOString().split('T')[0]);
    }
  }, []);

  // Single Source of Truth ("Last Touch Wins"): changing any Top Bar filter releases the Bot's
  // 3-proposal map lock immediately so Top Bar filters & map pins are ALWAYS 100% synchronized.
  const releaseAgentMapLock = useCallback(() => {
    setRecommendedAssetIds(null);
    setActiveRoute(null);
    setWhatIfAlert(null);
    setSelectedAssetId(null);
    setAgentStatus((prev) => (prev === 'ALERT_REROUTED' ? 'ONLINE' : prev));
    setManualFilterTick((n) => n + 1);
  }, []);

  const handleManualRegionChange = useCallback((region) => {
    setSelectedRegion(region);
    releaseAgentMapLock();
  }, [releaseAgentMapLock]);

  const handleManualCategoryChange = useCallback((category) => {
    setSelectedCategory(category);
    releaseAgentMapLock();
  }, [releaseAgentMapLock]);

  const handleManualAgeChange = useCallback((age) => {
    setSelectedAgeFilter(age);
    releaseAgentMapLock();
  }, [releaseAgentMapLock]);

  // ── Onboarding (disabled auto-popup so first-time devices land directly on the clean initial map state) ──
  const [showOnboarding, setShowOnboarding] = useState(false);
  const handleDismissOnboarding = () => {
    try { localStorage.setItem('tiyuli_onboarded', '1'); } catch {}
    AnalyticsService.track('onboarding_action', { action: 'dismiss', lang });
    setShowOnboarding(false);
  };
  const handleOnboardingCTA = () => {
    try { localStorage.setItem('tiyuli_onboarded', '1'); } catch {}
    AnalyticsService.track('onboarding_action', { action: 'cta_start', lang });
    setShowOnboarding(false);
    setIsChatBotOpen(true);
  };

  // Finding H5: Full keyboard navigation (Escape closes topmost modal/drawer)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (isAgentModalOpen) {
          setIsAgentModalOpen(false);
        } else if (isChatBotOpen) {
          setIsChatBotOpen(false);
        } else if (selectedAssetId) {
          setSelectedAssetId(null);
        } else if (showNationalRadar) {
          setShowNationalRadar(false);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isAgentModalOpen, isChatBotOpen, selectedAssetId, showNationalRadar]);

  // Trigger What-If directly on the map on mobile (BUG-20: never hijack the screen with full-screen chat!)
  const handleAskAgentAboutSite = async (asset, customPrompt) => {
    const promptText = customPrompt || `ספר לי על ${asset.name}`;
    const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
    if (isMobile) {
      setIsChatBotOpen(false);
      setIsAgentModalOpen(false);
      try {
        const res = await AgentBotService.processUserMessage(promptText, AgentBotService.getInitialState());
        if (res?.whatIfMeta) {
          handleWhatIfResult(res.whatIfMeta);
          return;
        }
      } catch {}
    }
    setIsChatBotOpen(true);
    setChatBotQueryTrigger(promptText);
  };

  // Filtered & Sorted Assets Pipeline
  const filteredAssets = useMemo(() => {
    const pinnedVisibleIds = new Set(
      [selectedAssetId, activeRoute?.from, activeRoute?.to, ...(recommendedAssetIds || [])]
        .filter((id) => id != null)
        .map((id) => String(id))
    );

    let list = assets.filter((asset) => {
      // Never hide the actively inspected site or active What-If source / Safe Haven endpoints
      if (pinnedVisibleIds.has(String(asset.id))) {
        return true;
      }

      // 1. Smart Search Anchor Filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchName = asset.name?.toLowerCase().includes(q) || asset.name_en?.toLowerCase().includes(q);
        const matchRegion = asset.region?.toLowerCase().includes(q) || asset.region_group?.toLowerCase().includes(q);
        const matchType = asset.type?.some((t) => t.toLowerCase().includes(q));
        const matchDesc = asset.description?.toLowerCase().includes(q);

        // Smart keyword anchors
        const isStrollerQuery = q.includes('עגל') || q.includes('נגיש') || q === '0' || q === '0+';
        const matchStroller = isStrollerQuery && (asset.stroller_accessible || asset.min_age === 0);

        const isWaterQuery = q.includes('מים') || q.includes('מעיין') || q.includes('נחל') || q.includes('שכשוך') || q.includes('בריכ');
        const matchWater = isWaterQuery && isWaterAsset(asset);

        const isForestQuery = q.includes('יער') || q.includes('חורש') || q.includes('צל') || q.includes('מוצל');
        const matchForest = isForestQuery && (asset.type?.some(t => t.includes('חורש') || t.includes('יער')) || asset.category === 'forest');

        const isAntiquityQuery = q.includes('עתיק') || q.includes('ארכיאולוג') || q.includes('מבצר') || q.includes('מורשת');
        const matchAntiquity = isAntiquityQuery && (asset.type?.some(t => t.includes('ארכיאולוגיה') || t.includes('עתיקות') || t.includes('מורשת') || t.includes('מבצר')));

        const isDesertQuery = q.includes('מדבר') || q.includes('נגב') || q.includes('דיונ') || q.includes('ערבה');
        const matchDesert = isDesertQuery && (asset.region_group === 'south' || asset.type?.some(t => t.includes('מדבר')));

        const isFreeQuery = q.includes('חינם') || q.includes('ללא תשלום');
        const matchFree = isFreeQuery && (!asset.entry_fee || asset.entry_fee.includes('חינם'));

        // Age number match (e.g. "4", "7", "10")
        const ageMatch = q.match(/\b(0|4|7|10|12)\b/);
        const matchAge = ageMatch ? asset.min_age <= Number(ageMatch[1]) : false;

        if (!matchName && !matchRegion && !matchType && !matchDesc && !matchStroller && !matchWater && !matchForest && !matchAntiquity && !matchDesert && !matchFree && !matchAge) {
          return false;
        }
      }

      // 2. Region filter ('north' includes 'haifa_carmel' to match AgentGeoEngine)
      if (selectedRegion !== 'all') {
        if (selectedRegion === 'north') {
          if (asset.region_group !== 'north' && asset.region_group !== 'haifa_carmel') return false;
        } else if (asset.region_group !== selectedRegion) {
          return false;
        }
      }

      // 3. Category filter
      if (selectedCategory !== 'all') {
        if (selectedCategory === 'safe_haven') {
          const isHaven = asset.vulnerabilities?.includes('Safe Haven') || asset.category === 'safe_haven';
          if (!isHaven) return false;
        } else if (selectedCategory === 'spni') {
          if (asset.category !== 'spni' && !asset.org?.includes('החברה להגנת הטבע')) return false;
        } else if (selectedCategory === 'water') {
          if (!isWaterAsset(asset)) return false;
        } else if (selectedCategory === 'antiquities') {
          if (!isAntiquityAsset(asset)) return false;
        } else if (asset.category !== selectedCategory) {
          return false;
        }
      }

      // 4. Minimum Age filter
      if (selectedAgeFilter !== 'all') {
        const reqAge = Number(selectedAgeFilter);
        if (reqAge === 0) {
          if (asset.min_age !== 0 && !asset.stroller_accessible) return false;
        } else if (reqAge === 4) {
          if (asset.min_age > 4) return false;
        } else if (reqAge === 7) {
          if (asset.min_age > 7) return false;
        } else if (reqAge === 10) {
          if (asset.min_age < 10) return false;
        }
      }

      return true;
    });

    // Show alerts / rerouted at the top
    list.sort((a, b) => (a.status === 'CRITICAL' || a.status === 'REROUTED' ? -1 : 1));

    return list;
  }, [assets, searchQuery, selectedRegion, selectedCategory, selectedAgeFilter, recommendedAssetIds, selectedAssetId, activeRoute]);

  // 1. Simulate Flood Trigger
  const handleSimulateFlood = async () => {
    if (isProcessing) return;
    setIsProcessing(true);
    setAgentStatus('PROCESSING');
    setActiveScenario('FLOOD');

    try {
      const evaluation = AgentService.evaluateLocalFailsafe('SIMULATE_FLOOD', initialAssetsData, selectedAssetId, recommendedAssetIds);
      applyEvaluation(evaluation);
    } catch (err) {
      const fallbackEval = AgentService.evaluateLocalFailsafe('SIMULATE_FLOOD', initialAssetsData, selectedAssetId, recommendedAssetIds);
      applyEvaluation(fallbackEval);
    } finally {
      setIsProcessing(false);
    }
  };

  // 2. Simulate Heatwave Trigger
  const handleSimulateHeatwave = async () => {
    if (isProcessing) return;
    setIsProcessing(true);
    setAgentStatus('PROCESSING');
    setActiveScenario('HEATWAVE');

    try {
      const evaluation = AgentService.evaluateLocalFailsafe('SIMULATE_HEATWAVE', initialAssetsData, selectedAssetId, recommendedAssetIds);
      applyEvaluation(evaluation);
    } finally {
      setIsProcessing(false);
    }
  };

  // 3. Simulate Water Pollution Trigger
  const handleSimulatePollution = async () => {
    if (isProcessing) return;
    setIsProcessing(true);
    setAgentStatus('PROCESSING');
    setActiveScenario('POLLUTION');

    try {
      const evaluation = AgentService.evaluateLocalFailsafe('SIMULATE_POLLUTION', initialAssetsData, selectedAssetId);
      applyEvaluation(evaluation);
      setAgentLastDecision(evaluation.reasoning_log);
      setAgentStatus('ALERT_REROUTED');
    } finally {
      setIsProcessing(false);
    }
  };

  // 4. Simulate Stroller Emergency Trigger
  const handleSimulateStroller = async () => {
    if (isProcessing) return;
    setIsProcessing(true);
    setAgentStatus('PROCESSING');
    setActiveScenario('STROLLER');

    try {
      const evaluation = AgentService.evaluateLocalFailsafe('SIMULATE_STROLLER', initialAssetsData, selectedAssetId);
      applyEvaluation(evaluation);
      setAgentLastDecision(evaluation.reasoning_log);
      setAgentStatus('ALERT_REROUTED');
    } finally {
      setIsProcessing(false);
    }
  };

  // Helper to apply evaluation results to assets state
  const applyEvaluation = (evalResult) => {
    if (!evalResult || evalResult.new_status !== 'REROUTED') {
      setActiveRoute(null);
      setAgentStatus('SAFE_VERIFIED');
      setAgentLastDecision(evalResult?.reasoning_log || 'האתר הנבחר בטוח לטיול');
      return;
    }

    const targetHaven = initialAssetsData.find((a) => a.id === evalResult.fallback_asset_id);

    setAssets((prev) =>
      prev.map((asset) => {
        if (asset.id === evalResult.affected_trip_id) {
          return {
            ...asset,
            status: 'REROUTED',
            rerouteTarget: targetHaven || { id: evalResult.fallback_asset_id, name: 'Safe Haven' },
            agentSummary: evalResult.reasoning_log,
          };
        }
        return asset;
      })
    );

    setActiveRoute({
      from: evalResult.affected_trip_id,
      to: evalResult.fallback_asset_id,
    });

    setSelectedAssetId(evalResult.affected_trip_id);
    setAgentStatus('ALERT_REROUTED');
    setAgentLastDecision(evalResult.reasoning_log);
  };

  // Coordinated What-If Crisis UX Handler
  const handleWhatIfResult = (meta) => {
    if (!meta) return;
    if (meta.type === 'REROUTED') {
      setAssets((prev) =>
        prev.map((a) => {
          const baseStatus = a.vulnerabilities?.includes('Safe Haven') || a.category === 'safe_haven' ? 'SAFE HAVEN' : 'SAFE';
          if (a.id === meta.fromSiteId) {
            return { ...a, status: 'REROUTED', rerouteTarget: { id: meta.toSiteId, name: meta.toSiteName }, agentSummary: meta.rationale };
          }
          return { ...a, status: baseStatus, rerouteTarget: null, agentSummary: null };
        })
      );
      setActiveRoute({ from: meta.fromSiteId, to: meta.toSiteId });
      setRecommendedAssetIds([meta.fromSiteId, meta.toSiteId]);
      // On mobile (<768px), keep the map unobstructed so BOTH pins & the dashed route line are clearly visible (BUG-20)
      const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
      setSelectedAssetId(isMobile ? null : meta.toSiteId);
      setWhatIfAlert(meta);
      setAgentStatus('ALERT_REROUTED');
      setAgentLastDecision(
        lang === 'en'
          ? `What-If Simulation: If ${meta.hazardType} hits ${meta.fromSiteNameEn} -> Auto-rerouted to nearest Safe Haven: ${meta.toSiteNameEn} (${meta.distanceKm} km)`
          : `סימולציית What-If: במקרה של ${meta.hazard} ב-${meta.fromSiteName} ← הועברתם אוטומטית לחלופה הבטוחה הקרובה: ${meta.toSiteName} (${meta.distanceKm} ק״מ)`
      );
    } else if (meta.type === 'SAFE_VERIFIED') {
      setActiveRoute(null);
      setWhatIfAlert(null);
      setAgentStatus('SAFE_VERIFIED');
      setAgentLastDecision(meta.rationale || 'האתר בטוח ומוגן בתרחיש שנבדק.');
    }
  };

  // Return cleanly from What-If reroute back to the original inspected site
  const handleReturnFromWhatIf = (originalSiteId) => {
    setAssets(
      initialAssetsData.map((asset) => ({
        ...asset,
        status: asset.vulnerabilities?.includes('Safe Haven') || asset.category === 'safe_haven' ? 'SAFE HAVEN' : 'SAFE',
        rerouteTarget: null,
        agentSummary: null,
      }))
    );
    setActiveRoute(null);
    setWhatIfAlert(null);
    setAgentStatus('ONLINE');
    setRecommendedAssetIds(null);
    setSelectedAssetId(originalSiteId || null);
  };

  // 3. Clear Trigger
  const handleClear = () => {
    setAssets(
      initialAssetsData.map((asset) => ({
        ...asset,
        status: asset.vulnerabilities?.includes('Safe Haven') || asset.category === 'safe_haven' ? 'SAFE HAVEN' : 'SAFE',
        rerouteTarget: null,
        agentSummary: null,
      }))
    );
    setActiveRoute(null);
    setWhatIfAlert(null);
    setRecommendedAssetIds(null);
    setSelectedAssetId(null);
    setShowNationalRadar(false);
    setIsAgentModalOpen(false);
    setSelectedDayIndex(getDefaultDayIndex());
    setVisitDate(new Date().toISOString().split('T')[0]);
    setSearchQuery('');
    setSelectedRegion('all');
    setSelectedCategory('all');
    setSelectedAgeFilter('all');
    setActiveScenario('NORMAL');
    setAgentStatus('ONLINE');
    setManualFilterTick((n) => n + 1);
    setAgentLastDecision(`כל ${initialAssetsData.length} השמורות והמסלולים נסרקו ונמצאו בטוחים לפעילות ללא סיכוני מזג אוויר.`);
  };


  const handleSelectSiteFromBot = useCallback((site, opts = {}) => {
    if (!site || site.id == null) return;
    const isVisibleInFilters = filteredAssets.some((a) => String(a.id) === String(site.id));
    if (!isVisibleInFilters) {
      setSelectedRegion('all');
      setSelectedCategory('all');
      setSelectedAgeFilter('all');
      setSearchQuery('');
    }
    setShowNationalRadar(false);
    setSelectedAssetId(site.id);
    if (!opts?.auto && typeof window !== 'undefined' && window.innerWidth < 768) {
      setIsChatBotOpen(false);
    }
  }, [filteredAssets]);

  return (
    <div className={`fixed inset-0 flex flex-col bg-brand-deep text-[var(--text-primary)] overflow-hidden font-body select-none ${isLightMode ? 'light' : 'dark'}`}>

      {/* ── Top Bar (UX 1 Single-Row Command Strip) ── */}
      <LuxeTopBar
        selectedRegion={selectedRegion}
        onRegionChange={handleManualRegionChange}
        selectedCategory={selectedCategory}
        onCategoryChange={handleManualCategoryChange}
        selectedDifficulty={selectedAgeFilter}
        onDifficultyChange={handleManualAgeChange}
        originCity={originCity}
        onOriginCityChange={handleOriginCityChange}
        visitDate={visitDate}
        daysAhead={daysAhead}
        isOutOfHorizon={isOutOfHorizon}
        onDateChange={handleDateChange}
        onClear={handleClear}
        isProcessing={isProcessing}
        totalAssetsCount={initialAssetsData.length}
        visibleAssetsCount={filteredAssets.length}
        isLightMode={isLightMode}
        lang={lang}
        onToggleLang={handleToggleLang}
        onToggleTheme={() => {
          setIsLightMode((prev) => {
            const next = !prev;
            AnalyticsService.track('theme_toggle', { theme: next ? 'light' : 'dark', lang });
            return next;
          });
        }}
        onOpenSafetyModal={() => setIsAgentModalOpen(true)}
        onOpenMemory={() => setIsMemoryModalOpen(true)}
        agentStatus={agentStatus}
      />

      {/* ── Main Content Area ── */}
      <div className="flex-1 flex overflow-hidden min-h-0">

        {/* ── AI Panel: visible on desktop (md+), hidden on mobile ── */}
        <aside className={`hidden md:flex md:w-[400px] lg:w-[440px] xl:w-[460px] flex-shrink-0 flex-col border-l overflow-hidden z-[1000] relative ${
          isLightMode
            ? 'border-[#D8DFD9] shadow-[-4px_0_16px_rgba(24,29,26,0.05)] bg-white'
            : 'border-[#2B352F] shadow-[-10px_0_28px_rgba(0,0,0,0.45)] bg-[#171C19]'
        }`}>
          <AgentChatBot
            isOpen={true}
            onClose={() => {}}
            isLightMode={isLightMode}
            isPanelMode={true}
            lang={lang}
            onProposalsUpdate={(proposals) => {
              setWhatIfAlert(null);
              setActiveRoute(null);
              if (proposals && proposals.length > 0) {
                const nextIds = proposals.map((p) => p.id);
                setRecommendedAssetIds(nextIds);
                // BUG-10 (#29): Close any previously opened site card not in the new search results
                setSelectedAssetId((prevId) => (prevId && nextIds.includes(prevId) ? prevId : null));
              } else {
                setRecommendedAssetIds(null);
                setSelectedAssetId(null);
              }
            }}
            onWhatIfResult={handleWhatIfResult}
            onSelectSite={handleSelectSiteFromBot}
            selectedAssetId={selectedAssetId}
            assets={assets}
            favoriteIds={favoriteIds}
            onToggleFavorite={handleToggleFavorite}
            onFiltersSync={handleChatFiltersSync}
            queryTrigger={chatBotQueryTrigger}
            onClearQueryTrigger={() => setChatBotQueryTrigger(null)}
          />
        </aside>

        {/* ── Map Panel ── */}
        <div className="flex-1 relative z-10 min-w-0">

          {/* ── Crisis Alert Banner (visible on map when reroute is active) ── */}
          {agentStatus === 'ALERT_REROUTED' && agentLastDecision && (
            <div
              data-testid="what-if-map-banner"
              className="absolute top-0 left-0 right-0 z-[1100] flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 px-3.5 py-2.5 bg-[#DC2626] shadow-lg animate-fade-in pointer-events-auto"
              dir={lang === 'en' ? 'ltr' : 'rtl'}
            >
              <div className="flex items-start gap-2 flex-1 min-w-0">
                <AlertTriangle size={15} className="text-pure-white flex-shrink-0 mt-0.5" style={{ color: '#FFFFFF' }} />
                <p className="text-pure-white text-[11.5px] sm:text-xs font-bold leading-snug flex-1 m-0" style={{ color: '#FFFFFF' }}>
                  {agentLastDecision}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {whatIfAlert?.fromSiteId && (
                  <button
                    type="button"
                    onClick={() => handleReturnFromWhatIf(whatIfAlert.fromSiteId)}
                    className="flex-shrink-0 bg-black/25 hover:bg-black/35 text-pure-white text-[11px] font-bold px-2.5 py-1 rounded-lg transition cursor-pointer"
                    style={{ color: '#FFFFFF' }}
                  >
                    {lang === 'en' ? 'Return to site' : 'חזור לאתר המקורי'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleClear}
                  className="flex-shrink-0 text-pure-white hover:opacity-80 text-[10.5px] font-bold underline underline-offset-2 transition cursor-pointer bg-transparent"
                  style={{ color: '#FFFFFF' }}
                >
                  {lang === 'en' ? 'Reset' : 'איפוס'}
                </button>
              </div>
            </div>
          )}

          {/* ── Safe Verification Banner (site is safe from scenario threat) ── */}
          {agentStatus === 'SAFE_VERIFIED' && agentLastDecision && (
            <div className="absolute top-0 left-0 right-0 z-[1100] flex items-center gap-3 px-4 py-2.5 bg-emerald-700/95 backdrop-blur-sm shadow-lg animate-fade-in pointer-events-auto" dir="rtl">
              <span className="text-pure-white text-sm font-bold flex-shrink-0">🛡️</span>
              <p className="text-pure-white text-xs font-bold leading-snug flex-1 truncate">
                {agentLastDecision}
              </p>
              <button
                onClick={handleClear}
                className="flex-shrink-0 text-pure-white hover:opacity-80 text-[10px] font-bold underline underline-offset-2 transition"
              >
                סגור
              </button>
            </div>
          )}

          <MapErrorBoundary>
            <TacticalMap
              assets={filteredAssets}
              allAssets={assets}
              activeRoute={activeRoute}
              selectedAssetId={selectedAssetId}
              onSelectAsset={handleSelectAsset}
              onCloseCard={() => setSelectedAssetId(null)}
              activeScenario={activeScenario}
              selectedDayIndex={selectedDayIndex}
              showNationalRadar={showNationalRadar}
              onCloseNationalRadar={() => setShowNationalRadar(false)}
              isLightMode={isLightMode}
              lang={lang}
              recommendedAssetIds={recommendedAssetIds}
              manualFilterTick={manualFilterTick}
              whatIfAlert={whatIfAlert}
              onReturnFromWhatIf={handleReturnFromWhatIf}
              favoriteIds={favoriteIds}
              onToggleFavorite={handleToggleFavorite}
              onAskAgentAboutSite={handleAskAgentAboutSite}
              onClearRecommendations={() => setRecommendedAssetIds(null)}
              onBackToProposals={() => {
                setSelectedAssetId(null);
                setIsChatBotOpen(true);
              }}
            />
          </MapErrorBoundary>

          {/* ── Mobile-only floating controls (hidden when a site card or chat modal is open to avoid window clutter — BUG-20) ── */}
          <div className={`absolute bottom-4 right-3 left-3 sm:left-auto sm:bottom-6 sm:right-6 z-[1000] items-center justify-between sm:justify-end gap-2.5 pointer-events-auto md:hidden ${(selectedAssetId || isChatBotOpen) ? 'hidden' : 'flex'}`}>
            {/* Mobile chat trigger */}
            <button
              onClick={() => setIsChatBotOpen(true)}
              title={lang === 'en' ? 'Open Hiking Companion' : 'פתח את סוכן הטיולים'}
              aria-label={lang === 'en' ? 'Open Hiking Companion' : 'פתח את סוכן הטיולים'}
              className={`px-4 py-3 rounded-2xl shadow-lg flex items-center gap-2.5 font-extrabold text-sm border transition-all active:scale-95 ${
                isLightMode
                  ? 'bg-[#1F5E4B] bg-cypress text-pure-white border-[#174839]'
                  : 'bg-[#3FB58E] text-[#0B1612] border-[#2D8D6E]'
              }`}
              style={isLightMode ? { color: '#FFFFFF' } : undefined}
            >
              <Compass className="w-5 h-5 shrink-0" />
              <div className={lang === 'en' ? 'text-left leading-tight' : 'text-right leading-tight'}>
                <div>{lang === 'en' ? 'Hiking Assistant' : 'סוכן הטיולים'}</div>
                <div className="text-[11px] font-medium opacity-90">
                  {lang === 'en' ? 'Personalized trail advisor' : 'תכנון מסלולים מותאם אישית'}
                </div>
              </div>
            </button>

            {/* Safety Center (consumer copy — no military/brain jargon) */}
            <button
              onClick={() => setIsAgentModalOpen(true)}
              title={t(lang, 'safetyCenterTitle')}
              aria-label={t(lang, 'safetyCenterTitle')}
              className={`h-[48px] px-3.5 rounded-2xl glass-panel flex items-center gap-1.5 border shadow-lg transition active:scale-95 text-xs font-bold ${
                agentStatus === 'ALERT_REROUTED'
                  ? 'text-[#B91C1C] border-[#F3B2B2] bg-[#FDECEC] animate-pulse'
                  : isLightMode
                    ? 'text-[#181D1A] border-[#D8DFD9] bg-white/95'
                    : 'text-[#ECEFEA] border-[#2B352F] bg-[#171C19]/95'
              }`}
            >
              <ShieldAlert className={`w-4 h-4 shrink-0 ${agentStatus === 'ALERT_REROUTED' ? '' : (isLightMode ? 'text-[#1F5E4B]' : 'text-[#3FB58E]')}`} />
              <span>{lang === 'en' ? 'Safety' : 'בטיחות'}</span>
            </button>

            {/* Theme Toggle */}
            <button
              onClick={() => setIsLightMode(!isLightMode)}
              title={lang === 'en' ? 'Toggle Light / Dark mode' : 'החלף מצב בהיר / כהה'}
              aria-label={lang === 'en' ? 'Toggle Light / Dark mode' : 'החלף מצב בהיר / כהה'}
              className={`h-[48px] w-[48px] rounded-2xl glass-panel flex items-center justify-center border shadow-lg transition active:scale-95 ${
                isLightMode
                  ? 'border-[#D8DFD9] bg-white/95'
                  : 'border-[#2B352F] bg-[#171C19]/95'
              }`}
            >
              {isLightMode ? <Moon className="w-4 h-4 text-[#1F5E4B]" /> : <Sun className="w-4 h-4 text-amber-400" />}
            </button>
          </div>
        </div>
      </div>

      {/* ── Onboarding Modal ── */}
      {showOnboarding && (
        <OnboardingModal
          isLightMode={isLightMode}
          lang={lang}
          onDismiss={handleDismissOnboarding}
          onCTA={handleOnboardingCTA}
        />
      )}

      {/* Popup: Consumer-Friendly AI Safety Center Modal (F09) */}
      <AgentOperationsModal
        isOpen={isAgentModalOpen}
        onClose={() => setIsAgentModalOpen(false)}
        agentStatus={agentStatus}
        agentLastDecision={agentLastDecision}
        onClear={handleClear}
        isProcessing={isProcessing}
        isLightMode={isLightMode}
        lang={lang}
      />

      {/* Top-level Family Memory Modal (F17) */}
      <MemoryModal
        isOpen={isMemoryModalOpen}
        onClose={() => setIsMemoryModalOpen(false)}
        assets={assets}
        isLightMode={isLightMode}
        lang={lang}
      />

      {/* Mobile-only: Conversational AI Hiking Bot Drawer */}
      <div className="md:hidden">
        <AgentChatBot
          isOpen={isChatBotOpen}
          onClose={() => setIsChatBotOpen(false)}
          isLightMode={isLightMode}
          lang={lang}
          onProposalsUpdate={(proposals) => {
            setWhatIfAlert(null);
            setActiveRoute(null);
            if (proposals && proposals.length > 0) {
              const nextIds = proposals.map((p) => p.id);
              setRecommendedAssetIds(nextIds);
              setSelectedAssetId((prevId) => (prevId && nextIds.includes(prevId) ? prevId : null));
            } else {
              setRecommendedAssetIds(null);
              setSelectedAssetId(null);
            }
          }}
          onWhatIfResult={handleWhatIfResult}
          onSelectSite={handleSelectSiteFromBot}
          selectedAssetId={selectedAssetId}
          assets={assets}
          favoriteIds={favoriteIds}
          onToggleFavorite={handleToggleFavorite}
          onFiltersSync={handleChatFiltersSync}
          queryTrigger={chatBotQueryTrigger}
          onClearQueryTrigger={() => setChatBotQueryTrigger(null)}
        />
      </div>
      {/* Lightweight Opt-In GA4 Consent Pill (hidden on mobile while any modal, card, chat, or What-If alert is active — BUG-20) */}
      <ConsentPill lang={lang} isLightMode={isLightMode} hideOnMobile={showOnboarding || isChatBotOpen || Boolean(selectedAssetId) || Boolean(whatIfAlert)} />
    </div>
  );
}
