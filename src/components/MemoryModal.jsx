import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  BookmarkCheck,
  Ticket,
  Users,
  MapPin,
  Trash2,
  RotateCcw,
  AlertTriangle,
  ShieldCheck,
  Check,
} from 'lucide-react';
import {
  getMemory,
  removeVisited,
  setMatmonPass,
  setKidsAges,
  setMemoryOriginCity,
  isKidsAgesStale,
  resetMemory,
} from '../services/FamilyMemoryService';

/**
 * MemoryModal — F17 (#32): Local Family Memory Panel (localStorage, $0, zero login)
 * Follows the approved "אבן וברוש" (Limestone & Deep Cypress) design system, Light/Dark & HE/EN.
 */
export default function MemoryModal({
  isOpen = false,
  onClose,
  onMemoryChange,
  assets = [],
  isLightMode = true,
  lang = 'he',
}) {
  const isEn = lang === 'en';
  const currentYear = new Date().getFullYear();

  const [memory, setMemory] = useState(() => getMemory());
  const [agesInput, setAgesInput] = useState('');
  const [agesFeedback, setAgesFeedback] = useState(null);
  const [originInput, setOriginInput] = useState('');
  const [originSaved, setOriginSaved] = useState(false);
  const [confirmingReset, setConfirmingReset] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const fresh = getMemory();
    setMemory(fresh);
    setAgesInput(fresh.kidsAges.join(', '));
    setOriginInput(fresh.originCity || '');
    setAgesFeedback(null);
    setOriginSaved(false);
    setConfirmingReset(false);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' || e.key === 'Esc') {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, onClose]);

  const visitedSites = useMemo(() => {
    const byId = new Map((assets || []).map((site) => [String(site.id), site]));
    return (memory.visitedIds || []).map((id) => {
      const site = byId.get(String(id));
      return site || { id, name: isEn ? `Site #${id}` : `אתר #${id}`, name_en: `Site #${id}`, region: '' };
    });
  }, [memory.visitedIds, assets, isEn]);

  const staleAges = isOpen ? isKidsAgesStale(currentYear) : false;

  if (!isOpen) return null;

  const commitChange = (next) => {
    setMemory(next);
    onMemoryChange?.(next);
  };

  const handleToggleMatmon = () => {
    const next = setMatmonPass(!memory.hasMatmonPass);
    commitChange(next);
  };

  const handleSaveAges = (e) => {
    e?.preventDefault?.();
    const trimmed = agesInput.trim();
    if (!trimmed) {
      const next = setKidsAges([], currentYear);
      commitChange(next);
      setAgesFeedback({ type: 'ok', text: isEn ? 'Kids ages cleared.' : 'גילאי הילדים נוקו.' });
      return;
    }
    const tokens = trimmed.split(/[\s,;]+/).filter(Boolean);
    const parsed = tokens.map((t) => Number(t));
    if (parsed.some((n) => !Number.isFinite(n) || n < 0 || n > 18)) {
      setAgesFeedback({
        type: 'error',
        text: isEn
          ? 'Please enter valid ages between 0 and 18 (e.g. 3, 7, 11).'
          : 'נא להזין גילאים תקינים בין 0 ל-18 (לדוגמה: 3, 7, 11).',
      });
      return;
    }
    const next = setKidsAges(parsed, currentYear);
    setAgesInput(next.kidsAges.join(', '));
    commitChange(next);
    setAgesFeedback({
      type: 'ok',
      text: isEn
        ? `Saved for ${currentYear}.`
        : `נשמר ועודכן לשנת ${currentYear}.`,
    });
  };

  const handleMarkAgesCurrent = () => {
    const next = setKidsAges(memory.kidsAges, currentYear);
    commitChange(next);
    setAgesFeedback({
      type: 'ok',
      text: isEn
        ? `Confirmed for ${currentYear}.`
        : `אושר לשנת ${currentYear}.`,
    });
  };

  const handleSaveOrigin = (e) => {
    e?.preventDefault?.();
    const next = setMemoryOriginCity(originInput);
    commitChange(next);
    setOriginSaved(true);
    setTimeout(() => setOriginSaved(false), 2000);
  };

  const handleRemoveVisited = (siteId) => {
    const next = removeVisited(siteId);
    commitChange(next);
  };

  const handleConfirmReset = () => {
    const empty = resetMemory();
    setAgesInput('');
    setOriginInput('');
    setAgesFeedback(null);
    setOriginSaved(false);
    setConfirmingReset(false);
    commitChange(empty);
  };

  // Limestone & Cypress ("אבן וברוש") semantic classes
  const surfaceClass = isLightMode
    ? 'bg-white border-[#D8DFD9] text-[#181D1A]'
    : 'bg-[#171C19] border-[#2B352F] text-[#ECEFEA]';
  const sectionClass = isLightMode
    ? 'bg-[#F6F7F5] border-[#D8DFD9]'
    : 'bg-[#111513] border-[#2B352F]';
  const mutedClass = isLightMode ? 'text-[#535E58]' : 'text-[#95A19A]';
  const accentSoftClass = isLightMode
    ? 'bg-[#E8F2EE] text-[#1F5E4B] border-[#1F5E4B]/20'
    : 'bg-[#182D26] text-[#3FB58E] border-[#3FB58E]/30';
  const accentBtnClass = isLightMode
    ? 'bg-[#1F5E4B] hover:bg-[#174839] text-pure-white'
    : 'bg-[#3FB58E] hover:bg-[#35a17d] text-[#111513]';
  const inputClass = isLightMode
    ? 'bg-white border-[#D8DFD9] text-[#181D1A] placeholder-[#535E58]/60 focus:border-[#1F5E4B] focus:ring-[#1F5E4B]/30'
    : 'bg-[#171C19] border-[#2B352F] text-[#ECEFEA] placeholder-[#95A19A]/60 focus:border-[#3FB58E] focus:ring-[#3FB58E]/30';

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      className="fixed inset-0 z-[2000] flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm animate-fade-in"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isEn ? 'Local Family Memory' : 'זיכרון משפחתי מקומי'}
        dir={isEn ? 'ltr' : 'rtl'}
        className={`w-full max-w-md max-h-[90vh] flex flex-col rounded-3xl shadow-2xl border overflow-hidden ${surfaceClass}`}
      >
        {/* Header */}
        <div
          className={`flex items-center justify-between px-5 py-4 border-b flex-shrink-0 ${
            isLightMode ? 'border-[#D8DFD9]' : 'border-[#2B352F]'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className={`w-9 h-9 rounded-xl border flex items-center justify-center flex-shrink-0 ${accentSoftClass}`}>
              <BookmarkCheck size={19} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-black tracking-tight truncate">
                {isEn ? 'Family Memory' : 'זיכרון משפחתי'}
              </h2>
              <p className={`text-[11px] truncate ${mutedClass}`}>
                {isEn
                  ? 'Personalize trails without any account'
                  : 'התאמה אישית למסלולים ללא צורך בחשבון'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={isEn ? 'Close Family Memory' : 'סגור זיכרון משפחתי'}
            className={`w-8 h-8 rounded-xl border flex items-center justify-center transition flex-shrink-0 focus:outline-none focus:ring-2 ${
              isLightMode
                ? 'bg-[#F6F7F5] hover:bg-[#E8F2EE] text-[#535E58] border-[#D8DFD9] focus:ring-[#1F5E4B]'
                : 'bg-[#111513] hover:bg-[#182D26] text-[#95A19A] border-[#2B352F] focus:ring-[#3FB58E]'
            }`}
          >
            <X size={17} />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-4 sm:p-5 space-y-3.5 overflow-y-auto flex-1">
          {/* 1. Matmon Pass Toggle */}
          <section className={`rounded-2xl border p-3.5 flex items-center justify-between gap-3 ${sectionClass}`}>
            <div className="flex items-center gap-2.5 min-w-0">
              <Ticket size={18} className={isLightMode ? 'text-[#1F5E4B]' : 'text-[#3FB58E]'} aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-sm font-bold leading-tight">
                  {isEn ? 'We have a Matmon pass' : 'יש לנו מנוי מטמון'}
                </p>
                <p className={`text-[11px] mt-0.5 ${mutedClass}`}>
                  {isEn
                    ? 'Highlights INPA reserves included in your pass'
                    : 'מסמן אתרי רט"ג הכלולים במנוי שלכם'}
                </p>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={memory.hasMatmonPass}
              aria-label={isEn ? 'We have a Matmon pass' : 'יש לנו מנוי מטמון'}
              data-testid="memory-matmon-toggle"
              onClick={handleToggleMatmon}
              className={`relative w-12 h-7 rounded-full transition-colors flex-shrink-0 focus:outline-none focus:ring-2 ${
                memory.hasMatmonPass
                  ? isLightMode
                    ? 'bg-[#1F5E4B] focus:ring-[#1F5E4B]/50'
                    : 'bg-[#3FB58E] focus:ring-[#3FB58E]/50'
                  : isLightMode
                    ? 'bg-[#D8DFD9] focus:ring-[#1F5E4B]/40'
                    : 'bg-[#2B352F] focus:ring-[#3FB58E]/40'
              }`}
            >
              <span
                className={`absolute top-1 w-5 h-5 rounded-full bg-white shadow transition-transform ${
                  memory.hasMatmonPass
                    ? isEn ? 'translate-x-6 left-0' : '-translate-x-6 right-0'
                    : isEn ? 'translate-x-1 left-0' : '-translate-x-1 right-0'
                }`}
              />
            </button>
          </section>

          {/* 2. Kids Ages + Stale-Year Reminder Badge */}
          <section className={`rounded-2xl border p-3.5 space-y-2.5 ${sectionClass}`}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users size={16} className={isLightMode ? 'text-[#1F5E4B]' : 'text-[#3FB58E]'} aria-hidden="true" />
                <label htmlFor="memory-kids-ages" className="text-sm font-bold">
                  {isEn ? "Kids' ages" : 'גילאי הילדים'}
                </label>
              </div>
              {memory.kidsAges.length > 0 && memory.kidsAgesUpdatedYear && (
                <span className={`text-[10px] font-semibold tabular-nums ${mutedClass}`}>
                  {isEn
                    ? `Updated ${memory.kidsAgesUpdatedYear}`
                    : `עודכן ב-${memory.kidsAgesUpdatedYear}`}
                </span>
              )}
            </div>

            {staleAges && (
              <div
                data-testid="memory-stale-ages-badge"
                className={`rounded-xl border px-3 py-2 flex items-center justify-between gap-2 text-xs ${
                  isLightMode
                    ? 'bg-[#FEF3C7] border-[#F59E0B]/40 text-[#854D0E]'
                    : 'bg-[#3D2E0A] border-[#F59E0B]/40 text-[#FDE68A]'
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <AlertTriangle size={14} className="flex-shrink-0" aria-hidden="true" />
                  <span>
                    {isEn
                      ? `Saved in ${memory.kidsAgesUpdatedYear || 'an earlier year'} — please update ages`
                      : `נשמר ב-${memory.kidsAgesUpdatedYear || 'שנה קודמת'} — כדאי לעדכן גילאים`}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleMarkAgesCurrent}
                  className="text-[11px] font-bold underline whitespace-nowrap focus:outline-none focus:ring-2 rounded px-1"
                >
                  {isEn ? 'Still accurate' : 'עדיין עדכני'}
                </button>
              </div>
            )}

            <form onSubmit={handleSaveAges} className="flex items-center gap-2">
              <input
                id="memory-kids-ages"
                data-testid="memory-kids-ages-input"
                type="text"
                inputMode="text"
                value={agesInput}
                onChange={(e) => {
                  setAgesInput(e.target.value);
                  if (agesFeedback) setAgesFeedback(null);
                }}
                placeholder={isEn ? 'e.g. 3, 7, 11' : 'לדוגמה: 3, 7, 11'}
                className={`flex-1 min-w-0 rounded-xl border px-3 py-2 text-sm tabular-nums focus:outline-none focus:ring-2 ${inputClass}`}
              />
              <button
                type="submit"
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition focus:outline-none focus:ring-2 whitespace-nowrap ${accentBtnClass}`}
              >
                {isEn ? 'Save' : 'שמור'}
              </button>
            </form>

            {agesFeedback && (
              <p
                className={`text-[11px] font-medium ${
                  agesFeedback.type === 'error'
                    ? 'text-[#C2302B]'
                    : isLightMode
                      ? 'text-[#1F5E4B]'
                      : 'text-[#3FB58E]'
                }`}
              >
                {agesFeedback.text}
              </p>
            )}
          </section>

          {/* 3. Origin City */}
          <section className={`rounded-2xl border p-3.5 space-y-2 ${sectionClass}`}>
            <div className="flex items-center gap-2">
              <MapPin size={16} className={isLightMode ? 'text-[#1F5E4B]' : 'text-[#3FB58E]'} aria-hidden="true" />
              <label htmlFor="memory-origin-city" className="text-sm font-bold">
                {isEn ? 'Home city' : 'עיר מוצא'}
              </label>
            </div>
            <form onSubmit={handleSaveOrigin} className="flex items-center gap-2">
              <input
                id="memory-origin-city"
                type="text"
                value={originInput}
                onChange={(e) => setOriginInput(e.target.value)}
                placeholder={isEn ? 'e.g. Tel Aviv' : 'לדוגמה: תל אביב'}
                className={`flex-1 min-w-0 rounded-xl border px-3 py-2 text-sm focus:outline-none focus:ring-2 ${inputClass}`}
              />
              <button
                type="submit"
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition focus:outline-none focus:ring-2 flex items-center gap-1 whitespace-nowrap ${accentBtnClass}`}
              >
                {originSaved ? <Check size={14} /> : null}
                {originSaved ? (isEn ? 'Saved' : 'נשמר') : (isEn ? 'Save' : 'שמור')}
              </button>
            </form>
          </section>

          {/* 4. Explicitly Visited Sites List */}
          <section className={`rounded-2xl border p-3.5 space-y-2.5 ${sectionClass}`}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold">
                {isEn ? 'Sites you visited' : 'אתרים שכבר הייתם בהם'}
              </h3>
              <span className={`text-[11px] font-bold tabular-nums px-2 py-0.5 rounded-full border ${accentSoftClass}`}>
                {visitedSites.length}
              </span>
            </div>

            {visitedSites.length === 0 ? (
              <p data-testid="memory-visited-empty" className={`text-xs leading-relaxed ${mutedClass}`}>
                {isEn
                  ? 'No sites marked yet. Tap "Visited ✓" on any trail card to remember it — visited sites move lower in suggestions and are never hidden.'
                  : 'עדיין לא סומנו אתרים. לחצו על "הייתי כאן ✓" בכרטיס אתר כדי לשמור אותו — אתרים שסומנו יופיעו בהמשך הדירוג ולעולם לא יוסתרו.'}
              </p>
            ) : (
              <ul data-testid="memory-visited-list" className="space-y-2 max-h-44 overflow-y-auto">
                {visitedSites.map((site) => (
                  <li
                    key={String(site.id)}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 ${
                      isLightMode
                        ? 'bg-white border-[#D8DFD9]'
                        : 'bg-[#171C19] border-[#2B352F]'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold truncate">
                        {isEn ? (site.name_en || site.name) : site.name}
                      </p>
                      {site.region && (
                        <p className={`text-[10px] truncate ${mutedClass}`}>
                          {isEn ? (site.region_group || site.region) : site.region}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveVisited(site.id)}
                      aria-label={isEn ? `Remove ${site.name_en || site.name}` : `הסר את ${site.name}`}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border flex items-center gap-1 transition flex-shrink-0 focus:outline-none focus:ring-2 ${
                        isLightMode
                          ? 'bg-[#F6F7F5] hover:bg-[#FEE2E2] text-[#535E58] hover:text-[#C2302B] border-[#D8DFD9] focus:ring-[#C2302B]/40'
                          : 'bg-[#111513] hover:bg-[#3A1918] text-[#95A19A] hover:text-[#FCA5A5] border-[#2B352F] focus:ring-[#C2302B]/40'
                      }`}
                    >
                      <Trash2 size={12} aria-hidden="true" />
                      {isEn ? 'Remove' : 'הסר'}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* 5. One-Click Full Reset with Inline Confirmation */}
          <div className="pt-1">
            {!confirmingReset ? (
              <button
                type="button"
                data-testid="memory-reset-btn"
                onClick={() => setConfirmingReset(true)}
                className={`w-full py-2.5 px-4 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition focus:outline-none focus:ring-2 ${
                  isLightMode
                    ? 'bg-white hover:bg-[#FEF2F2] text-[#C2302B] border-[#D8DFD9] hover:border-[#C2302B]/40 focus:ring-[#C2302B]/40'
                    : 'bg-[#111513] hover:bg-[#2F1616] text-[#FCA5A5] border-[#2B352F] hover:border-[#C2302B]/50 focus:ring-[#C2302B]/40'
                }`}
              >
                <RotateCcw size={14} aria-hidden="true" />
                {isEn ? 'Clear all memory' : 'נקה את כל הזיכרון'}
              </button>
            ) : (
              <div
                data-testid="memory-reset-confirm"
                className={`rounded-2xl border p-3 space-y-2.5 ${
                  isLightMode
                    ? 'bg-[#FEF2F2] border-[#C2302B]/30 text-[#7F1D1D]'
                    : 'bg-[#2A1414] border-[#C2302B]/40 text-[#FECACA]'
                }`}
              >
                <p className="text-xs font-bold text-center">
                  {isEn
                    ? 'Clear all locally saved visits, ages, home city, and Matmon pass?'
                    : 'לנקות את כל המקומות שסומנו, גילאי הילדים, עיר המוצא ומנוי המטמון?'}
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    data-testid="memory-reset-confirm-yes"
                    onClick={handleConfirmReset}
                    className="flex-1 py-2 rounded-xl bg-[#C2302B] hover:bg-[#a62622] text-pure-white text-xs font-bold transition focus:outline-none focus:ring-2 focus:ring-[#C2302B]/50"
                  >
                    {isEn ? 'Yes, clear all' : 'כן, נקה הכל'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingReset(false)}
                    className={`flex-1 py-2 rounded-xl border text-xs font-bold transition focus:outline-none focus:ring-2 ${
                      isLightMode
                        ? 'bg-white border-[#D8DFD9] text-[#181D1A] hover:bg-[#F6F7F5] focus:ring-[#1F5E4B]/40'
                        : 'bg-[#171C19] border-[#2B352F] text-[#ECEFEA] hover:bg-[#111513] focus:ring-[#3FB58E]/40'
                    }`}
                  >
                    {isEn ? 'Cancel' : 'ביטול'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Privacy Footer */}
        <div
          className={`px-5 py-3 border-t flex items-center justify-center gap-1.5 text-[11px] font-medium flex-shrink-0 ${
            isLightMode
              ? 'bg-[#F6F7F5] border-[#D8DFD9] text-[#535E58]'
              : 'bg-[#111513] border-[#2B352F] text-[#95A19A]'
          }`}
        >
          <ShieldCheck size={13} className={isLightMode ? 'text-[#1F5E4B]' : 'text-[#3FB58E]'} aria-hidden="true" />
          <span data-testid="memory-privacy-line">
            {isEn
              ? 'Stored locally in your browser only · No login · $0'
              : 'נשמר מקומית בדפדפן שלכם בלבד · ללא הרשמה · $0'}
          </span>
        </div>
      </div>
    </div>
  );
}
