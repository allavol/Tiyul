import React, { useState, useEffect, useCallback } from 'react';
import {
  X,
  Car,
  Droplets,
  Footprints,
  Users,
  ShieldCheck,
  Clock,
  CheckCircle2,
  AlertCircle,
  MapPin,
  Send,
  MessageSquareOff,
} from 'lucide-react';
import {
  REPORT_CATEGORIES,
  CATEGORY_ORDER,
  getLatestSummaryByCategory,
  fetchSiteReports,
  submitSiteReport,
  formatReportFreshness,
  getStatusMeta,
  isFieldReportsRemoteEnabled,
} from '../services/FieldReportsService.js';

const CATEGORY_ICONS = {
  parking: Car,
  water: Droplets,
  trail: Footprints,
  crowd: Users,
};

function toneClasses(tone, isLightMode) {
  if (tone === 'safe') {
    return isLightMode
      ? 'bg-[#E8F2EE] text-[#1F5E4B] border-[#B8D6C9]'
      : 'bg-[#182D26] text-[#3FB58E] border-[#2A5344]';
  }
  if (tone === 'warn') {
    return isLightMode
      ? 'bg-[#FEF3C7] text-[#854D0E] border-[#FDE68A]'
      : 'bg-[#3A2F12] text-[#F3C969] border-[#5E4B1D]';
  }
  if (tone === 'danger') {
    return isLightMode
      ? 'bg-[#FDECEC] text-[#C2302B] border-[#F5C2C0]'
      : 'bg-[#3A1B1A] text-[#F28B86] border-[#662D2B]';
  }
  return isLightMode
    ? 'bg-[#F1F3F0] text-[#535E58] border-[#D8DFD9]'
    : 'bg-[#1E2521] text-[#95A19A] border-[#2B352F]';
}

function getOneShotCoords() {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation?.getCurrentPosition) {
      resolve(null);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => resolve(position?.coords || null),
      () => resolve(null),
      { enableHighAccuracy: false, timeout: 6000, maximumAge: 60000 }
    );
  });
}

/**
 * FieldReportsSheet — 3-tap structured community field reports modal/sheet (F19 #34).
 * Follows the approved "אבן וברוש" (Limestone & Single Deep Cypress) design system.
 */
export default function FieldReportsSheet({
  isOpen,
  onClose,
  site,
  isLightMode = true,
  lang = 'he',
  onReportSubmitted,
}) {
  const isEn = lang === 'en';
  const [selectedCategory, setSelectedCategory] = useState('parking');
  const [selectedStatus, setSelectedStatus] = useState('');
  const [verifyLocation, setVerifyLocation] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [loadingRemote, setLoadingRemote] = useState(false);
  const [summaries, setSummaries] = useState(() =>
    site?.id ? getLatestSummaryByCategory(site.id) : { parking: null, water: null, trail: null, crowd: null }
  );
  const [feedback, setFeedback] = useState(null);

  const refreshSummaries = useCallback(async () => {
    if (!site?.id) return;
    setSummaries(getLatestSummaryByCategory(site.id));
    if (isFieldReportsRemoteEnabled()) {
      setLoadingRemote(true);
      try {
        await fetchSiteReports(site.id);
        setSummaries(getLatestSummaryByCategory(site.id));
      } finally {
        setLoadingRemote(false);
      }
    }
  }, [site?.id]);

  useEffect(() => {
    if (!isOpen || !site?.id) return;
    setSelectedStatus('');
    setFeedback(null);
    refreshSummaries();
  }, [isOpen, site?.id, refreshSummaries]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose?.();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, onClose]);

  if (!isOpen || !site) return null;

  const siteName = isEn ? (site.name_en || site.name) : site.name;
  const activeCat = REPORT_CATEGORIES[selectedCategory] || REPORT_CATEGORIES.parking;
  const hasRemote = isFieldReportsRemoteEnabled();

  const handleCategoryChange = (catId) => {
    setSelectedCategory(catId);
    setSelectedStatus('');
    setFeedback(null);
  };

  const handleSubmit = async () => {
    if (!selectedCategory || !selectedStatus || submitting) return;
    setSubmitting(true);
    setFeedback(null);

    try {
      let coords = null;
      if (verifyLocation) {
        // One-shot proximity check in memory; raw coords are NEVER stored or sent
        coords = await getOneShotCoords();
      }

      const result = await submitSiteReport(site, {
        category: selectedCategory,
        status: selectedStatus,
        coords,
      });
      // Immediately drop reference to coords
      coords = null;

      if (!result.ok) {
        if (result.error === 'rate_limited') {
          const minsLeft = Math.max(1, Math.ceil((result.retryAfterMs || 60000) / 60000));
          setFeedback({
            type: 'warn',
            text: isEn
              ? `You already reported this category. Try again in ~${minsLeft}m.`
              : `כבר דיווחת על קטגוריה זו בשעה האחרונה (נסה שוב בעוד כ-${minsLeft} דק׳).`,
          });
        } else {
          setFeedback({
            type: 'error',
            text: isEn ? 'Could not submit report. Please try again.' : 'לא ניתן לשלוח את הדיווח כרגע. נסו שוב.',
          });
        }
        return;
      }

      const updatedSummaries = getLatestSummaryByCategory(site.id);
      setSummaries(updatedSummaries);
      setSelectedStatus('');

      const verifiedNote = result.report?.geo_verified
        ? isEn
          ? ' · Field verified ✓'
          : ' · מאומת מהשטח ✓'
        : verifyLocation
          ? isEn
            ? ' · Saved without location badge'
            : ' · נשמר ללא תג אימות מיקום'
          : '';
      const modeNote =
        result.source === 'local_fallback'
          ? isEn
            ? ' (saved locally offline)'
            : ' (נשמר מקומית — מצב לא מקוון)'
          : '';

      setFeedback({
        type: 'success',
        text: isEn
          ? `Report posted${verifiedNote}${modeNote}`
          : `הדיווח נשמר${verifiedNote}${modeNote}`,
      });

      onReportSubmitted?.(result.report, updatedSummaries);
    } finally {
      setSubmitting(false);
    }
  };

  const surfaceBg = isLightMode
    ? 'bg-[#FFFFFF] border-[#D8DFD9] text-[#181D1A]'
    : 'bg-[#171C19] border-[#2B352F] text-[#ECEFEA]';
  const subSurfaceBg = isLightMode
    ? 'bg-[#F6F7F5] border-[#D8DFD9]'
    : 'bg-[#111513] border-[#2B352F]';
  const mutedText = isLightMode ? 'text-[#535E58]' : 'text-[#95A19A]';
  const cypressText = isLightMode ? 'text-[#1F5E4B]' : 'text-[#3FB58E]';
  const focusRing = isLightMode
    ? 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5E4B] focus-visible:ring-offset-1'
    : 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3FB58E] focus-visible:ring-offset-1 focus-visible:ring-offset-[#171C19]';

  return (
    <div
      className="fixed inset-0 z-[2100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50 backdrop-blur-sm animate-fade-in"
      dir={isEn ? 'ltr' : 'rtl'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      data-testid="field-reports-backdrop"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="field-reports-title"
        data-testid="field-reports-sheet"
        className={`relative w-full sm:max-w-[460px] max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border shadow-2xl flex flex-col animate-slide-up ${surfaceBg}`}
      >
        {/* Header */}
        <div
          className={`sticky top-0 z-10 flex items-center justify-between gap-3 px-4 py-3.5 border-b ${
            isLightMode ? 'bg-[#FFFFFF]/95 border-[#D8DFD9]' : 'bg-[#171C19]/95 border-[#2B352F]'
          } backdrop-blur-md`}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 id="field-reports-title" className="text-[15px] font-black tracking-tight truncate">
                {isEn ? 'Community Field Reports' : 'דיווחי שטח מהקהילה'}
              </h2>
              {loadingRemote && (
                <span className={`text-[10px] font-medium ${mutedText}`}>
                  {isEn ? 'syncing…' : 'מעדכן…'}
                </span>
              )}
            </div>
            <p className={`text-xs truncate mt-0.5 ${mutedText}`}>{siteName}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isEn ? 'Close field reports' : 'סגור דיווחי שטח'}
            data-testid="field-reports-close"
            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition cursor-pointer ${focusRing} ${
              isLightMode
                ? 'bg-[#F6F7F5] hover:bg-[#E8ECE9] text-[#535E58]'
                : 'bg-[#1F2622] hover:bg-[#2B352F] text-[#95A19A]'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 flex flex-col gap-4">
          {/* Active Summaries Grid (2×2) */}
          <section aria-label={isEn ? 'Current site status' : 'סטטוס נוכחי בשטח'}>
            <div className="flex items-center justify-between mb-2">
              <span className={`text-[11px] font-bold uppercase tracking-wide ${mutedText}`}>
                {isEn ? 'Active Reports' : 'דיווחים פעילים'}
              </span>
              {!hasRemote && (
                <span
                  className={`text-[10px] px-2 py-0.5 rounded-full border ${
                    isLightMode
                      ? 'bg-[#F6F7F5] border-[#D8DFD9] text-[#535E58]'
                      : 'bg-[#111513] border-[#2B352F] text-[#95A19A]'
                  }`}
                >
                  {isEn ? 'Local mode' : 'שמירה מקומית'}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              {CATEGORY_ORDER.map((catId) => {
                const cat = REPORT_CATEGORIES[catId];
                const Icon = CATEGORY_ICONS[catId];
                const sum = summaries[catId];
                const statusMeta = sum ? getStatusMeta(catId, sum.status) : null;
                const freshness = sum ? formatReportFreshness(sum.created_at, lang) : '';

                return (
                  <div
                    key={catId}
                    data-testid={`field-summary-${catId}`}
                    className={`rounded-2xl border p-2.5 flex flex-col gap-1.5 min-w-0 ${subSurfaceBg}`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="flex items-center gap-1.5 text-xs font-bold truncate">
                        <Icon className={`w-3.5 h-3.5 shrink-0 ${cypressText}`} />
                        <span className="truncate">{isEn ? cat.label_en : cat.label_he}</span>
                      </span>
                      {sum && sum.report_count > 1 && (
                        <span className={`text-[10px] font-semibold tabular-nums ${mutedText}`}>
                          ×{sum.report_count}
                        </span>
                      )}
                    </div>

                    {sum && statusMeta ? (
                      <>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-lg text-[11px] font-bold border ${toneClasses(
                              statusMeta.tone,
                              isLightMode
                            )}`}
                          >
                            {isEn ? statusMeta.label_en : statusMeta.label_he}
                          </span>
                          {sum.geo_verified && (
                            <span
                              data-testid={`field-verified-${catId}`}
                              className={`inline-flex items-center gap-0.5 text-[10px] font-bold ${cypressText}`}
                            >
                              <ShieldCheck className="w-3 h-3 shrink-0" />
                              {isEn ? 'Verified ✓' : 'מאומת מהשטח ✓'}
                            </span>
                          )}
                        </div>
                        <span className={`flex items-center gap-1 text-[10px] tabular-nums ${mutedText}`}>
                          <Clock className="w-3 h-3 shrink-0" />
                          {freshness}
                        </span>
                      </>
                    ) : (
                      <span className={`text-[11px] py-1 ${mutedText}`}>
                        {isEn ? 'No active report' : 'אין דיווח פעיל'}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* 3-Tap Submission Flow */}
          <section
            aria-label={isEn ? 'Submit quick report' : 'דיווח מהיר ב-3 הקשות'}
            className={`rounded-2xl border p-3.5 flex flex-col gap-3 ${subSurfaceBg}`}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-extrabold">
                {isEn ? 'Add a 3-Tap Field Report' : 'עדכנו מהשטח ב-3 הקשות'}
              </h3>
              <span className={`text-[10px] tabular-nums ${mutedText}`}>
                {isEn
                  ? `TTL: ${activeCat.ttl_ms / 3600000}h`
                  : `תוקף: ${activeCat.ttl_ms / 3600000} ש׳`}
              </span>
            </div>

            {/* Tap 1: Category */}
            <div className="flex flex-col gap-1.5">
              <span className={`text-[10px] font-bold ${mutedText}`}>
                {isEn ? '1. Category' : '1. מה מעדכנים?'}
              </span>
              <div className="grid grid-cols-4 gap-1.5">
                {CATEGORY_ORDER.map((catId) => {
                  const cat = REPORT_CATEGORIES[catId];
                  const Icon = CATEGORY_ICONS[catId];
                  const active = selectedCategory === catId;
                  return (
                    <button
                      key={catId}
                      type="button"
                      data-testid={`field-cat-${catId}`}
                      aria-pressed={active}
                      onClick={() => handleCategoryChange(catId)}
                      className={`flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-xl border text-[11px] font-bold transition cursor-pointer ${focusRing} ${
                        active
                          ? isLightMode
                            ? 'bg-[#1F5E4B] border-[#1F5E4B] bg-cypress text-pure-white shadow-sm'
                            : 'bg-[#3FB58E] border-[#3FB58E] text-[#0B1612] shadow-sm'
                          : isLightMode
                            ? 'bg-white border-[#D8DFD9] text-[#181D1A] hover:border-[#1F5E4B]/50'
                            : 'bg-[#171C19] border-[#2B352F] text-[#ECEFEA] hover:border-[#3FB58E]/50'
                      }`}
                      style={active && isLightMode ? { color: '#FFFFFF' } : undefined}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate max-w-full">{isEn ? cat.label_en : cat.label_he}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Tap 2: Status */}
            <div className="flex flex-col gap-1.5">
              <span className={`text-[10px] font-bold ${mutedText}`}>
                {isEn ? '2. Status' : '2. מה המצב כרגע?'}
              </span>
              <div
                className={`grid gap-1.5 ${
                  activeCat.statuses.length === 2 ? 'grid-cols-2' : 'grid-cols-3'
                }`}
              >
                {activeCat.statuses.map((st) => {
                  const active = selectedStatus === st.value;
                  return (
                    <button
                      key={st.value}
                      type="button"
                      data-testid={`field-status-${st.value}`}
                      aria-pressed={active}
                      onClick={() => {
                        setSelectedStatus(st.value);
                        setFeedback(null);
                      }}
                      className={`py-2 px-2 rounded-xl border text-xs font-bold transition cursor-pointer ${focusRing} ${
                        active
                          ? toneClasses(st.tone, isLightMode) + ' ring-1 ring-current'
                          : isLightMode
                            ? 'bg-white border-[#D8DFD9] text-[#181D1A] hover:bg-[#F1F3F0]'
                            : 'bg-[#171C19] border-[#2B352F] text-[#ECEFEA] hover:bg-[#1E2521]'
                      }`}
                    >
                      {isEn ? st.label_en : st.label_he}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Optional Privacy-First Proximity Toggle */}
            <button
              type="button"
              role="switch"
              aria-checked={verifyLocation}
              data-testid="field-geo-toggle"
              onClick={() => setVerifyLocation((prev) => !prev)}
              className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-[11px] font-semibold transition cursor-pointer ${focusRing} ${
                verifyLocation
                  ? isLightMode
                    ? 'bg-[#E8F2EE] border-[#1F5E4B]/40 text-[#1F5E4B]'
                    : 'bg-[#182D26] border-[#3FB58E]/40 text-[#3FB58E]'
                  : isLightMode
                    ? 'bg-white border-[#D8DFD9] text-[#535E58]'
                    : 'bg-[#171C19] border-[#2B352F] text-[#95A19A]'
              }`}
            >
              <span className="flex items-center gap-1.5 text-start">
                <MapPin className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {isEn
                    ? 'Verify location (no GPS saved)'
                    : 'אמת מיקום (ללא שמירת GPS)'}
                </span>
              </span>
              <span
                aria-hidden="true"
                className={`w-9 h-5 rounded-full p-0.5 flex items-center transition shrink-0 ${
                  verifyLocation
                    ? isLightMode
                      ? 'bg-[#1F5E4B] justify-end'
                      : 'bg-[#3FB58E] justify-end'
                    : isLightMode
                      ? 'bg-[#D8DFD9] justify-start'
                      : 'bg-[#2B352F] justify-start'
                }`}
              >
                <span className="w-4 h-4 rounded-full bg-white shadow-sm block" />
              </span>
            </button>

            {/* Tap 3: Submit */}
            <button
              type="button"
              data-testid="field-submit-btn"
              disabled={!selectedStatus || submitting}
              onClick={handleSubmit}
              className={`w-full py-2.5 px-4 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${focusRing} ${
                isLightMode
                  ? 'bg-[#1F5E4B] hover:bg-[#174839] bg-cypress text-pure-white'
                  : 'bg-[#3FB58E] hover:bg-[#4EC59D] text-[#0B1612]'
              }`}
              style={isLightMode ? { color: '#FFFFFF' } : undefined}
            >
              <Send className="w-3.5 h-3.5 shrink-0" />
              <span>
                {submitting
                  ? isEn
                    ? 'Submitting…'
                    : 'שולח דיווח…'
                  : isEn
                    ? 'Submit Report'
                    : 'שליחת דיווח'}
              </span>
            </button>

            {feedback && (
              <div
                role={feedback.type === 'error' ? 'alert' : 'status'}
                data-testid="field-feedback"
                className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-[11px] font-bold ${
                  feedback.type === 'success'
                    ? toneClasses('safe', isLightMode)
                    : feedback.type === 'warn'
                      ? toneClasses('warn', isLightMode)
                      : toneClasses('danger', isLightMode)
                }`}
              >
                {feedback.type === 'success' ? (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{feedback.text}</span>
              </div>
            )}
          </section>

          {/* Privacy & Auto-Expiry Notice */}
          <p
            data-testid="field-privacy-note"
            className={`flex items-start gap-1.5 text-[10px] leading-relaxed m-0 ${mutedText}`}
          >
            <MessageSquareOff className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>
              {isEn
                ? 'No free text · No sign-up · Auto-expiring (parking/crowd 4h · water/trail 48h)'
                : 'ללא טקסט חופשי · ללא הרשמה · פקיעת תוקף אוטומטית (חניה/עומס 4 ש׳ · מים/שביל 48 ש׳)'}
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}
