import React, { useEffect, useRef, useState, useMemo } from 'react';
import L from 'leaflet';
import FloatingMapCard from './FloatingMapCard';
import NationalRadarCard from './NationalRadarCard';
import { isWaterAsset, getCategoryIconChar } from '../utils/weatherUtils';
import { t, getAssetDisplayName } from '../i18n/translations';

export default function TacticalMap({
  assets = [],
  allAssets = [],
  activeRoute = null,
  selectedAssetId = null,
  onSelectAsset,
  onCloseCard,
  activeScenario = 'NORMAL',
  selectedDayIndex = 0,
  showNationalRadar = false,
  onCloseNationalRadar,
  isLightMode = false,
  lang = 'he',
  recommendedAssetIds = null,
  manualFilterTick = 0,
  whatIfAlert = null,
  onReturnFromWhatIf = null,
  favoriteIds = [],
  onToggleFavorite = null,
  onAskAgentAboutSite = null,
  onClearRecommendations = null,
  onBackToProposals = null,
}) {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const tileLayerRef = useRef(null);
  const markersRef = useRef({});
  const polylineRef = useRef(null);
  const prevSelectedIdRef = useRef(null);
  const prevRecommendedIdsRef = useRef(null);
  const onSelectAssetRef = useRef(onSelectAsset);
  onSelectAssetRef.current = onSelectAsset;

  // Filters State ('all', 'proposals', 'water', 'stroller', 'safe')
  const [activeFilter, setActiveFilter] = useState(
    recommendedAssetIds && recommendedAssetIds.length > 0 ? 'proposals' : 'all'
  );

  // Single Source of Truth: auto-switch to 'proposals' when Agent delivers picks,
  // and IMMEDIATELY release back to 'all' when proposals are cleared by Top Bar or Reset!
  useEffect(() => {
    if (recommendedAssetIds && recommendedAssetIds.length > 0) {
      setActiveFilter('proposals');
    } else {
      prevRecommendedIdsRef.current = '';
      setActiveFilter((prev) => (prev === 'proposals' ? 'all' : prev));
    }
  }, [recommendedAssetIds]);

  // When user manually changes a Top Bar filter or clicks Reset, ensure 'all' filter is active
  // and smoothly frame the matching filtered sites on the map.
  const prevManualTickRef = useRef(0);
  useEffect(() => {
    if (!manualFilterTick || manualFilterTick === prevManualTickRef.current) return;
    prevManualTickRef.current = manualFilterTick;
    setActiveFilter('all');
    const map = mapInstanceRef.current;
    if (!map) return;
    const validPts = assets.filter((a) => typeof a.lat === 'number' && typeof a.lng === 'number');
    if (validPts.length > 0 && validPts.length < (allAssets.length || 140)) {
      if (validPts.length === 1) {
        map.flyTo([validPts[0].lat, validPts[0].lng], 12, { duration: 0.7 });
      } else {
        const bounds = L.latLngBounds(validPts.map((a) => [a.lat, a.lng]));
        map.flyToBounds(bounds, {
          paddingTopLeft: [65, 80],
          paddingBottomRight: [65, 55],
          maxZoom: 11,
          duration: 0.7,
        });
      }
    } else {
      map.flyTo([31.5, 35.1], 8, { duration: 0.7 });
    }
  }, [manualFilterTick, assets, allAssets.length]);

  const lookupPool = allAssets.length > 0 ? allAssets : assets;

  // Filter Assets — ALWAYS keep selectedAssetId and active What-If endpoints (from/to) visible on map
  const filteredAssets = useMemo(() => {
    const base = assets.filter((asset) => {
      if (activeFilter === 'proposals') {
        return recommendedAssetIds ? recommendedAssetIds.includes(asset.id) : true;
      }
      if (activeFilter === 'favorites') {
        return favoriteIds.includes(asset.id);
      }
      if (activeFilter === 'all') return true;
      if (activeFilter === 'water') return isWaterAsset(asset);
      if (activeFilter === 'stroller') return asset.stroller_accessible || asset.min_age === 0;
      if (activeFilter === 'safe') {
        const isAlert = asset.status === 'CRITICAL' || asset.status === 'REROUTED';
        const isPolluted = (asset.name || '').includes('צלמון');
        return !isAlert && !isPolluted;
      }
      return true;
    });

    const mustShowIds = [selectedAssetId, activeRoute?.from, activeRoute?.to].filter((id) => id != null);
    if (mustShowIds.length === 0) return base;

    const existingIds = new Set(base.map((a) => String(a.id)));
    const extras = [];
    for (const reqId of mustShowIds) {
      const key = String(reqId);
      if (!existingIds.has(key)) {
        const found = lookupPool.find((a) => String(a.id) === key);
        if (found) {
          extras.push(found);
          existingIds.add(key);
        }
      }
    }
    return extras.length > 0 ? [...base, ...extras] : base;
  }, [assets, lookupPool, activeFilter, recommendedAssetIds, favoriteIds, selectedAssetId, activeRoute]);

  const [isFallbackTiles, setIsFallbackTiles] = useState(false);
  const fallbackTriggeredRef = useRef(false);
  const [mapReady, setMapReady] = useState(0);
  const [currentZoom, setCurrentZoom] = useState(8);

  // Initialize Map
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    // Defer init by one frame so the flex container has settled to its final size.
    // Without this, Leaflet measures 0×0 when rendered inside a flex child and crashes.
    const initMap = () => {
    const map = L.map(mapContainerRef.current, {
      center: [31.5, 35.1],
      zoom: 8,
      minZoom: 7,
      maxZoom: 18,
      zoomControl: false,
    });

    // Fast, clean, zero-API-key basemap tiles with dynamic Hebrew/English labels (BUG-06: Carto now stamps API KEY REQUIRED)
    const getTileUrl = (activeLang) =>
      `https://mt{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}&hl=${activeLang === 'en' ? 'en' : 'he'}`;

    const primaryTileLayer = L.tileLayer(getTileUrl(lang), {
      attribution: '&copy; Map Data',
      subdomains: ['0', '1', '2', '3'],
      maxZoom: 20,
      className: isLightMode ? 'light-map-tiles' : 'dark-map-tiles',
    });

    // Tile error detection & automatic failover to Esri World Street Map ($0 free, no API key)
    let consecutiveTileErrors = 0;
    primaryTileLayer.on('tileerror', () => {
      consecutiveTileErrors++;
      if (consecutiveTileErrors >= 3 && !fallbackTriggeredRef.current) {
        fallbackTriggeredRef.current = true;
        setIsFallbackTiles(true);
        primaryTileLayer.setUrl(
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}'
        );
      }
    });

    primaryTileLayer.on('tileload', () => {
      consecutiveTileErrors = 0;
    });

    primaryTileLayer.addTo(map);
    tileLayerRef.current = primaryTileLayer;

    // Zoom control at bottom-left
    L.control.zoom({ position: 'bottomleft' }).addTo(map);
    const syncZoomClass = () => {
      const el = map.getContainer();
      const z = map.getZoom();
      setCurrentZoom(z);
      if (el) el.classList.toggle('tiyuli-zoom-compact', z < 10);
    };
    syncZoomClass();
    map.on('zoomend', syncZoomClass);

    // Store map instance and signal readiness so marker effects run immediately
    mapInstanceRef.current = map;
    setMapReady((prev) => prev + 1);

    // Immediately invalidate size so Leaflet re-measures the now-visible container
    requestAnimationFrame(() => {
      map.invalidateSize({ animate: false });
    });

    // Also watch for container resize (e.g. panel open/close, window resize)
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => {
        if (mapInstanceRef.current) {
          mapInstanceRef.current.invalidateSize({ animate: false });
        }
      });
      ro.observe(mapContainerRef.current);
      map._resizeObserver = ro;
    }
    }; // end initMap

    // Run after the browser has painted so the container has real dimensions
    const rafId = requestAnimationFrame(initMap);

    return () => {
      cancelAnimationFrame(rafId);
      if (mapInstanceRef.current) {
        if (mapInstanceRef.current._resizeObserver) {
          mapInstanceRef.current._resizeObserver.disconnect();
        }
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, []);

  // Update map theme & label language dynamically when isLightMode or lang changes
  useEffect(() => {
    if (tileLayerRef.current) {
      if (!fallbackTriggeredRef.current) {
        tileLayerRef.current.setUrl(
          `https://mt{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}&hl=${lang === 'en' ? 'en' : 'he'}`
        );
      }
      const container = tileLayerRef.current.getContainer();
      if (container) {
        if (isLightMode) {
          container.classList.remove('dark-map-tiles');
          container.classList.add('light-map-tiles');
        } else {
          container.classList.remove('light-map-tiles');
          container.classList.add('dark-map-tiles');
        }
      }
    }
    if (mapInstanceRef.current) {
      requestAnimationFrame(() => {
        mapInstanceRef.current?.invalidateSize({ animate: false });
      });
    }
  }, [isLightMode, lang]);

  // Update Map Pins — Option 2: Breathable Limestone & Single Deep Cypress Cartography
  // Zero giant black circles, zero noisy "100✓" pills; crisp micro-dots at country zoom,
  // clean white-and-cypress markers when zoomed in or showing curated AI recommendations.
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    Object.values(markersRef.current).forEach((m) => m.remove());
    markersRef.current = {};

    const cypress = isLightMode ? '#1F5E4B' : '#3FB58E';
    const pinBg = isLightMode ? '#FFFFFF' : '#171C19';
    const pinText = isLightMode ? '#181D1A' : '#ECEFEA';
    const labelDirClass = lang === 'en' ? 'dir-ltr' : 'dir-rtl';

    // UX-09: Lightweight zero-dependency regional clusters at country zoom (< 10)
    const shouldCluster =
      currentZoom < 10 &&
      activeFilter !== 'proposals' &&
      activeFilter !== 'favorites' &&
      !selectedAssetId &&
      !activeRoute &&
      filteredAssets.length > 25;

    if (shouldCluster) {
      const clusterLabels = {
        north: lang === 'en' ? 'Galilee & Golan' : 'גליל וגולן',
        haifa_carmel: lang === 'en' ? 'Haifa & Carmel' : 'חיפה וכרמל',
        center: lang === 'en' ? 'Center & Sharon' : 'מרכז ושרון',
        jerusalem: lang === 'en' ? 'Jerusalem Hills' : 'ירושלים וההר',
        shephelah: lang === 'en' ? 'Shephelah' : 'השפלה',
        south: lang === 'en' ? 'South & Negev' : 'דרום ונגב',
      };
      const groups = new Map();
      filteredAssets.forEach((asset) => {
        if (typeof asset.lat !== 'number' || typeof asset.lng !== 'number') return;
        const key = asset.region_group || 'center';
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(asset);
      });

      groups.forEach((items, key) => {
        let avgLat = items.reduce((s, a) => s + a.lat, 0) / items.length;
        let avgLng = items.reduce((s, a) => s + a.lng, 0) / items.length;
        // UX-09: Visually separate Shephelah from Jerusalem Hills at country zoom (<10)
        if (key === 'shephelah') {
          avgLat -= 0.08;
          avgLng -= 0.34;
        } else if (key === 'jerusalem') {
          avgLat += 0.04;
          avgLng += 0.14;
        }
        const label = clusterLabels[key] || (lang === 'en' ? 'Israel' : 'ישראל');
        const darkClass = isLightMode ? '' : 'dark';
        const clusterIcon = L.divIcon({
          className: 'tiyuli-cluster-icon',
          html: `<button type="button" class="tiyuli-cluster-pill ${darkClass}" data-cluster-pill="true" data-cluster-region="${key}" aria-label="${label} (${items.length})"><span>${label}</span><span class="tiyuli-cluster-count">${items.length}</span></button>`,
          iconSize: [120, 32],
          iconAnchor: [60, 16],
        });
        const marker = L.marker([avgLat, avgLng], { icon: clusterIcon, zIndexOffset: 200 }).addTo(map);
        marker.on('click', () => {
          const bounds = L.latLngBounds(items.map((a) => [a.lat, a.lng]));
          const targetZoom = Math.min(12, Math.max(10, map.getBoundsZoom(bounds, false, [55, 55])));
          map.flyTo(bounds.getCenter(), targetZoom, { duration: 0.45 });
        });
        markersRef.current[`cluster-${key}`] = marker;
      });
      return;
    }

    // Dead-center fixed iconSize/iconAnchor [28,28] / [14,14] for EVERY pin
    // so markers NEVER drift or jump during zoom-in/zoom-out in RTL or LTR.
    filteredAssets.forEach((asset) => {
      const isAlert = asset.status === 'CRITICAL' || asset.status === 'REROUTED';
      const isSelected = selectedAssetId === asset.id;
      const isRecommended = recommendedAssetIds && recommendedAssetIds.includes(asset.id);
      const iconChar = getCategoryIconChar(asset);
      const displayName = getAssetDisplayName(asset, lang);
      const safeTitle = String(displayName).replace(/"/g, '&quot;');

      let iconHtml;

      if (isSelected) {
        const fill = isAlert ? '#C2302B' : cypress;
        const halo = isAlert ? 'rgba(194,48,43,0.22)' : (isLightMode ? 'rgba(31,94,75,0.22)' : 'rgba(63,181,142,0.26)');
        iconHtml = `
          <div class="tiyuli-pin-wrap tiyuli-pin-selected" data-pin-state="selected" data-asset-id="${asset.id}" title="${safeTitle}">
            <div class="tiyuli-pin-dot" style="
              background:${fill};border:2.5px solid #FFFFFF;transform:scale(1.16);
              box-shadow:0 0 0 5px ${halo}, 0 6px 16px rgba(24,29,26,0.24);
              color:#FFFFFF;
            "><span class="tiyuli-pin-icon">${iconChar}</span></div>
            <span class="tiyuli-pin-label ${labelDirClass}" style="
              background:${pinBg};color:${pinText};border:1.5px solid ${fill};
            ">${displayName}</span>
          </div>
        `;
      } else if (isAlert) {
        iconHtml = `
          <div class="tiyuli-pin-wrap tiyuli-pin-alert" data-pin-state="alert" data-asset-id="${asset.id}" title="${safeTitle}">
            <div class="tiyuli-pin-dot" style="
              background:#C2302B;border:2px solid #FFFFFF;
              box-shadow:0 3px 10px rgba(194,48,43,0.35);color:#FFFFFF;
              font-weight:900;font-size:13px;
            ">!</div>
            <span class="tiyuli-pin-label ${labelDirClass}" style="
              background:${pinBg};color:#C2302B;border:1.5px solid #C2302B;
            ">${displayName}</span>
          </div>
        `;
      } else if (isRecommended) {
        const isPaidSite = Boolean(asset.entry_fee && !asset.entry_fee.includes('חינם') && !asset.entry_fee.toLowerCase().includes('free'));
        const paidTag = isPaidSite ? ' <span style="color:#9A550B;font-size:10px;">💳</span>' : '';
        const halo = isLightMode ? 'rgba(31,94,75,0.20)' : 'rgba(63,181,142,0.25)';
        iconHtml = `
          <div class="tiyuli-pin-wrap tiyuli-pin-recommended" data-recommended-pin="true" data-pin-state="recommended" data-asset-id="${asset.id}" title="${safeTitle}">
            <div class="tiyuli-pin-dot" style="
              background:${cypress};border:2.5px solid #FFFFFF;transform:scale(1.06);
              box-shadow:0 0 0 4px ${halo}, 0 4px 12px rgba(24,29,26,0.24);
              color:#FFFFFF;
            "><span class="tiyuli-pin-icon">${iconChar}</span></div>
            <span class="tiyuli-pin-label ${labelDirClass}" style="
              background:${pinBg};color:${pinText};border:1.5px solid ${cypress};
            ">${displayName}${paidTag}</span>
          </div>
        `;
      } else {
        // Unified standard pin across ALL zoom levels (CSS scales smoothly on zoom < 10 — zero inversion/flicker)
        iconHtml = `
          <div class="tiyuli-pin-wrap tiyuli-pin-standard" data-pin-state="standard" data-asset-id="${asset.id}" title="${safeTitle}">
            <div class="tiyuli-pin-dot" style="
              background:${pinBg};border:2.2px solid ${cypress};
              box-shadow:0 2px 8px rgba(24,29,26,0.20);
            "><span class="tiyuli-pin-icon">${iconChar}</span></div>
          </div>
        `;
      }

      const customIcon = L.divIcon({
        className: 'reference-badge-pin',
        html: iconHtml,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });

      const marker = L.marker([asset.lat, asset.lng], {
        icon: customIcon,
        zIndexOffset: isSelected ? 1000 : isRecommended ? 500 : isAlert ? 400 : 0,
      }).addTo(map);

      marker.on('click', () => {
        onSelectAssetRef.current?.(asset.id);
      });

      markersRef.current[asset.id] = marker;
    });
  }, [filteredAssets, selectedAssetId, mapReady, isLightMode, recommendedAssetIds, lang, currentZoom, activeFilter, activeRoute]);

  // Smoothly frame newly recommended proposals when they are first generated
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !recommendedAssetIds || recommendedAssetIds.length === 0) return;
    // Never fight the What-If activeRoute fitBounds framing
    if (activeRoute && activeRoute.from && activeRoute.to) return;

    const idsKey = recommendedAssetIds.slice().sort().join(',');
    if (idsKey === prevRecommendedIdsRef.current) return;
    prevRecommendedIdsRef.current = idsKey;

    const sites = lookupPool.filter((a) => recommendedAssetIds.includes(a.id));
    if (sites.length === 1 && typeof sites[0].lat === 'number') {
      map.flyTo([sites[0].lat, sites[0].lng], 12, { duration: 1.0 });
    } else if (sites.length > 1) {
      const bounds = L.latLngBounds(sites.map((a) => [a.lat, a.lng]));
      map.flyToBounds(bounds, {
        paddingTopLeft: [65, 80],
        paddingBottomRight: [65, 55],
        maxZoom: 11,
        duration: 0.9,
      });
    }
  }, [recommendedAssetIds, lookupPool, mapReady, activeRoute]);

  // Handle flyTo + zoom-in when a single asset is selected
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (selectedAssetId && selectedAssetId !== prevSelectedIdRef.current) {
      prevSelectedIdRef.current = selectedAssetId;
      // When What-If reroute vector is active, keep fitBounds framing BOTH endangered source & Safe Haven
      if (activeRoute && activeRoute.to === selectedAssetId) return;
      const targetAsset = lookupPool.find((a) => String(a.id) === String(selectedAssetId));
      if (targetAsset && typeof targetAsset.lat === 'number' && typeof targetAsset.lng === 'number') {
        map.flyTo([targetAsset.lat, targetAsset.lng], 14, {
          duration: 0.9,
        });
      }
    } else if (!selectedAssetId) {
      prevSelectedIdRef.current = null;
    }
  }, [selectedAssetId, lookupPool, mapReady, activeRoute]);

  // Teal Routing Line matching Surfline accent
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (polylineRef.current) {
      polylineRef.current.remove();
      polylineRef.current = null;
    }

    if (activeRoute && activeRoute.from && activeRoute.to) {
      const fromAsset = lookupPool.find((a) => String(a.id) === String(activeRoute.from));
      const toAsset = lookupPool.find((a) => String(a.id) === String(activeRoute.to));

      if (fromAsset && toAsset) {
        const latlngs = [
          [fromAsset.lat, fromAsset.lng],
          [toAsset.lat, toAsset.lng],
        ];

        const polyline = L.polyline(latlngs, {
          color: '#1F5E4B', // Single Deep Cypress routing line
          weight: 4,
          opacity: 0.95,
          dashArray: '8 6',
          lineCap: 'round',
          lineJoin: 'round',
        }).addTo(map);

        polylineRef.current = polyline;
        const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
        map.fitBounds(latlngs, isMobile
          ? { paddingTopLeft: [76, 155], paddingBottomRight: [76, 110], maxZoom: 11 }
          : { paddingTopLeft: [390, 95], paddingBottomRight: [75, 75], maxZoom: 11 });
      }
    }
  }, [activeRoute, lookupPool, mapReady]);

  const selectedAsset = lookupPool.find((a) => String(a.id) === String(selectedAssetId));

  return (
    <div className="w-full h-full relative">
      {/* Map Container */}
      <div ref={mapContainerRef} className="w-full h-full" />

      {/* Fallback tiles indicator banner */}
      {isFallbackTiles && (
        <div className="absolute top-3 left-3 z-[1000] px-2.5 py-1 bg-[#FEF4E6] text-[#9A550B] border border-[#ECCB9E] font-bold text-[11px] rounded-lg shadow-sm flex items-center gap-1.5 pointer-events-none">
          <span>{lang === 'en' ? 'Fallback map active (Esri)' : 'מפת גיבוי פעילה (Esri)'}</span>
        </div>
      )}

      {/* Unified Limestone & Single Cypress Map Filter Capsule */}
      <div className={`absolute top-3 left-1/2 transform -translate-x-1/2 z-[1000] flex flex-nowrap items-center gap-1 px-1.5 py-1 rounded-full border shadow-md pointer-events-auto max-w-[95vw] sm:max-w-max overflow-x-auto no-scrollbar ${
        isLightMode
          ? 'bg-white/95 border-[#D8DFD9]'
          : 'bg-[#171C19]/95 border-[#2B352F]'
      }`}>
        {recommendedAssetIds && recommendedAssetIds.length > 0 && (
          <button
            onClick={() => setActiveFilter('proposals')}
            className={`shrink-0 whitespace-nowrap px-3 py-1 rounded-full text-xs font-bold transition-colors flex items-center gap-1.5 tabular-nums ${
              activeFilter === 'proposals'
                ? isLightMode ? 'bg-[#1F5E4B] bg-cypress text-pure-white' : 'bg-[#3FB58E] text-[#0B1612]'
                : isLightMode ? 'text-[#1F5E4B] bg-[#E8F2EE]' : 'text-[#3FB58E] bg-[#182D26]'
            }`}
          >
            <span>{t(lang, 'mapProposals')} ({recommendedAssetIds.length})</span>
          </button>
        )}
        {favoriteIds.length > 0 && (
          <button
            data-testid="map-favorites-filter"
            onClick={() => setActiveFilter('favorites')}
            className={`shrink-0 whitespace-nowrap px-3 py-1 rounded-full text-xs font-bold transition-colors flex items-center gap-1 tabular-nums ${
              activeFilter === 'favorites'
                ? isLightMode ? 'bg-[#1F5E4B] bg-cypress text-pure-white' : 'bg-[#3FB58E] text-[#0B1612]'
                : isLightMode ? 'text-rose-700 bg-rose-50 hover:bg-rose-100' : 'text-rose-300 bg-rose-500/15 hover:bg-rose-500/25'
            }`}
            style={activeFilter === 'favorites' && isLightMode ? { color: '#FFFFFF' } : undefined}
          >
            <span>❤️</span>
            <span>{lang === 'en' ? `Saved (${favoriteIds.length})` : `מועדפים (${favoriteIds.length})`}</span>
          </button>
        )}
        {['all', 'water', 'stroller', 'safe'].map((filterKey) => {
          const hasProposals = Boolean(recommendedAssetIds && recommendedAssetIds.length > 0);
          const labelMap = {
            all: hasProposals
              ? `${t(lang, 'mapAll')} (${assets.length})`
              : t(lang, 'mapAll'),
            water: t(lang, 'mapWater'),
            stroller: t(lang, 'mapStroller'),
            safe: t(lang, 'mapSafeNow'),
          };
          const isActive = activeFilter === filterKey;
          return (
            <button
              key={filterKey}
              onClick={() => setActiveFilter(filterKey)}
              className={`shrink-0 whitespace-nowrap min-h-[34px] sm:min-h-0 px-3 py-1.5 sm:py-1 rounded-full text-xs font-semibold transition-colors ${
                isActive
                  ? isLightMode ? 'bg-[#1F5E4B] bg-cypress text-pure-white' : 'bg-[#3FB58E] text-[#0B1612]'
                  : isLightMode ? 'text-[#535E58] hover:bg-[#F1F3F0] hover:text-[#181D1A]' : 'text-[#95A19A] hover:bg-[#1E2521] hover:text-[#ECEFEA]'
              }`}
              style={isActive && isLightMode ? { color: '#FFFFFF' } : undefined}
            >
              {labelMap[filterKey]}
            </button>
          );
        })}
      </div>

      {/* Floating Rich Detail Card over the map on the left */}
      {selectedAsset && (
        <FloatingMapCard
          asset={selectedAsset}
          activeScenario={activeScenario}
          selectedDayIndex={selectedDayIndex}
          onClose={onCloseCard}
          onSelectAlternative={(alt) => onSelectAsset(alt.id)}
          onAskAgentAboutSite={onAskAgentAboutSite}
          whatIfAlert={whatIfAlert}
          onReturnFromWhatIf={onReturnFromWhatIf}
          isFavorite={favoriteIds.includes(selectedAsset.id)}
          onToggleFavorite={onToggleFavorite}
          isLightMode={isLightMode}
          lang={lang}
          proposalsCount={recommendedAssetIds?.length || 0}
          onBackToProposals={onBackToProposals}
        />
      )}

      {/* Floating National Radar Card on the left when no asset is selected and radar requested */}
      {!selectedAsset && showNationalRadar && (
        <NationalRadarCard
          activeScenario={activeScenario}
          selectedDay={selectedDayIndex}
          totalAssetsCount={assets.length}
          onClose={onCloseNationalRadar || onCloseCard}
        />
      )}
    </div>
  );
}
