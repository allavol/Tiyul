import React, { useEffect } from 'react';
import {
  ShieldCheck,
  Radio,
  CloudRain,
  ThermometerSun,
  Baby,
  X,
  RotateCcw,
} from 'lucide-react';

/**
 * AgentOperationsModal — Consumer-Friendly Bilingual AI Safety Center (MOD-04 / F09 / D-011)
 * Replaces legacy military/C4I jargon ("מוח") with transparent family safety thresholds in HE/EN & Light/Dark.
 */
export default function AgentOperationsModal({
  isOpen = false,
  onClose,
  agentStatus = 'ONLINE',
  onClear,
  isProcessing = false,
  isLightMode = true,
  lang = 'he',
}) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' || e.key === 'Esc') {
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isEn = lang === 'en';
  const isAlertState = agentStatus === 'ALERT_REROUTED';

  const dataSources = isEn
    ? [
        { icon: '📡', name: 'Open-Meteo & Tomorrow.io', desc: 'Micro-climate live forecasts ($0)' },
        { icon: '🏞️', name: 'INPA & KKL-JNF', desc: '129 verified reserves & 20 safe havens' },
        { icon: '🌊', name: 'Water Authority & MoH', desc: 'Stream water quality & flash-flood alerts' },
        { icon: '🏛️', name: 'IAA & Israel Trails', desc: 'Marked trails & heritage sites' },
      ]
    : [
        { icon: '📡', name: 'Open-Meteo & Tomorrow.io', desc: 'תחזית מיקרו-אקלים חיה ($0)' },
        { icon: '🏞️', name: 'רט"ג וקק"ל', desc: '129 שמורות מאומתות ו-20 מקלטים בטוחים' },
        { icon: '🌊', name: 'רשות המים ומשרד הבריאות', desc: 'איכות מים והתרעות שיטפונות' },
        { icon: '🏛️', name: 'רשות העתיקות ושבילי ישראל', desc: 'שבילים מסומנים ואתרי מורשת' },
      ];

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      className="fixed inset-0 z-[2000] flex items-center justify-center p-4 bg-black/60 backdrop-blur-md animate-fade-in font-body"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isEn ? 'AI Safety Center' : 'מרכז בטיחות AI'}
        dir={isEn ? 'ltr' : 'rtl'}
        className={`w-full max-w-md rounded-3xl p-5 sm:p-6 shadow-2xl relative overflow-hidden space-y-4 border ${
          isLightMode
            ? 'bg-white border-slate-200 text-slate-900'
            : 'bg-brand-card border-accent/30 text-zinc-100'
        }`}
      >
        {/* 1. Header Row */}
        <div className={`flex items-center justify-between border-b pb-3 ${isLightMode ? 'border-slate-200' : 'border-white/[0.08]'}`}>
          <div className="flex items-center gap-2.5">
            <div className={`w-9 h-9 rounded-xl border flex items-center justify-center shadow-inner ${
              isLightMode
                ? 'bg-teal-50 border-teal-200 text-teal-700'
                : 'bg-accent/15 border-accent/30 text-accent'
            }`}>
              <ShieldCheck size={20} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-black tracking-tight font-display">
                  {isEn ? 'AI Safety Center' : 'מרכז בטיחות AI'}
                </h2>
                <span className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-mono font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/25">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" />
                  ACTIVE
                </span>
              </div>
              <p className={`text-[11px] ${isLightMode ? 'text-slate-500' : 'text-zinc-400'}`}>
                {isEn
                  ? 'Real-time weather fusion & family trail safety guardrails'
                  : 'היתוך מזג אוויר בזמן אמת וגדרות בטיחות למשפחות'}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            title={isEn ? 'Close (Esc)' : 'סגור (Esc)'}
            aria-label={isEn ? 'Close Safety Center' : 'סגור מרכז בטיחות'}
            className={`w-8 h-8 rounded-xl border flex items-center justify-center transition active:scale-95 flex-shrink-0 ${
              isLightMode
                ? 'bg-slate-100 hover:bg-slate-200 text-slate-600 border-slate-200'
                : 'bg-white/[0.08] hover:bg-white/[0.16] text-zinc-300 border-white/10'
            }`}
          >
            <X size={18} />
          </button>
        </div>

        {/* 2. Verified Data Sources */}
        <div className="space-y-1.5">
          <h3 className={`text-[10px] font-bold flex items-center gap-1.5 uppercase tracking-wider ${isLightMode ? 'text-slate-500' : 'text-zinc-400'}`}>
            <Radio size={12} className="text-accent" />
            {isEn ? 'Verified Open Data Sources ($0):' : 'מקורות מידע פתוחים ומאומתים ($0):'}
          </h3>
          <div className="grid grid-cols-2 gap-2">
            {dataSources.map((ds, idx) => (
              <div
                key={idx}
                className={`p-2.5 rounded-xl border flex items-start gap-2 transition ${
                  isLightMode
                    ? 'bg-slate-50 border-slate-200/80'
                    : 'bg-brand-deep/70 border-white/[0.06]'
                }`}
              >
                <span className="text-base leading-none mt-0.5">{ds.icon}</span>
                <div className="min-w-0">
                  <div className="text-[11px] font-bold truncate">{ds.name}</div>
                  <div className={`text-[10px] leading-snug ${isLightMode ? 'text-slate-500' : 'text-zinc-400'}`}>{ds.desc}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 3. Transparent Family Safety Guardrails (XAI) */}
        <div className="space-y-1.5">
          <h3 className={`text-[10px] font-bold flex items-center gap-1.5 uppercase tracking-wider ${isLightMode ? 'text-slate-500' : 'text-zinc-400'}`}>
            <ShieldCheck size={12} className="text-accent" />
            {isEn ? 'Automatic Weather & Age Guardrails:' : 'כללי הבטיחות האוטומטיים שלנו:'}
          </h3>
          <div className={`p-3 rounded-2xl border space-y-2.5 text-xs ${
            isLightMode ? 'bg-slate-50 border-slate-200/80' : 'bg-brand-deep/70 border-white/[0.06]'
          }`}>
            <div className="flex items-start gap-2">
              <ThermometerSun size={15} className="text-amber-500 mt-0.5 flex-shrink-0" />
              <div>
                <strong className="text-[11px]">
                  {isEn ? 'Extreme Heat Protection (36°C–40°C+):' : 'הגנה מעומס חום קיצוני (36°C–40°C+):'}
                </strong>
                <p className={`text-[10.5px] leading-snug ${isLightMode ? 'text-slate-600' : 'text-zinc-400'}`}>
                  {isEn
                    ? 'Automatically blocks exposed desert trails during extreme heatwaves and proposes the nearest shaded/cool alternative.'
                    : 'מזהה אוטומטית עומס חום קיצוני בתחזית יום הטיול ומציע את החלופה הקרובה והמוצלת ביותר.'}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2">
              <CloudRain size={15} className="text-blue-500 mt-0.5 flex-shrink-0" />
              <div>
                <strong className="text-[11px]">
                  {isEn ? 'Flash-Flood & Heavy Rain Detection:' : 'זיהוי גשם כבד וסכנת שיטפונות:'}
                </strong>
                <p className={`text-[10.5px] leading-snug ${isLightMode ? 'text-slate-600' : 'text-zinc-400'}`}>
                  {isEn
                    ? 'Flags flood-prone desert canyons on rainy forecast days and calculates the closest weather-safe site via Haversine distance.'
                    : 'מתריע אוטומטית על סכנת שיטפון בנחלי מדבר בימי גשם ומאתר את האתר הבטוח הקרוב ביותר.'}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2">
              <Baby size={15} className="text-accent mt-0.5 flex-shrink-0" />
              <div>
                <strong className="text-[11px]">
                  {isEn ? 'Age & Stroller Matching (0+, 4+, 7+, 10+):' : 'התאמת גילאים ועגלות (0+, 4+, 7+, 10+):'}
                </strong>
                <p className={`text-[10.5px] leading-snug ${isLightMode ? 'text-slate-600' : 'text-zinc-400'}`}>
                  {isEn
                    ? 'Weakest-link family rule: always matches terrain difficulty to the youngest child or stroller in your group.'
                    : 'כלל האחריות המשפחתית: התאמה קשיחה למשתתף הצעיר או המוגבל ביותר בקבוצה.'}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* 4. Reset Alert CTA */}
        {isAlertState && (
          <div className={`pt-2 border-t text-center ${isLightMode ? 'border-slate-200' : 'border-white/[0.08]'}`}>
            <button
              onClick={() => {
                onClear?.();
                onClose?.();
              }}
              disabled={isProcessing}
              className="py-1.5 px-4 rounded-full bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 text-xs font-bold inline-flex items-center gap-1.5 transition border border-amber-500/30 shadow-sm cursor-pointer"
            >
              <RotateCcw size={13} />
              <span>{isEn ? 'Reset Safety Alert' : 'איפוס התרעה וחזרה למסלולים'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
