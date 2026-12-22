import React, { useState, useEffect, useRef } from 'react';
import { 
  Compass, 
  Send, 
  X, 
  Sparkles, 
  Bot, 
  User, 
  MapPin, 
  ShieldCheck, 
  ShieldAlert,
  Sun, 
  Droplets, 
  Baby, 
  Trees, 
  ExternalLink,
  RotateCcw,
  Radio,
  CheckCircle2,
  AlertTriangle,
  Navigation,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  Activity,
  Download,
  Bug,
  Share2,
  MoreHorizontal,
  Heart
} from 'lucide-react';
import { AgentBotService, getSiteHazardScenario } from '../services/AgentBotService';
import { AgentSemanticService } from '../services/agent/AgentSemanticService';
import { AgentWebLLMService } from '../services/agent/AgentWebLLMService';
import { AgentAuditLogger } from '../services/AgentAuditLogger';
import { AnalyticsService } from '../services/AnalyticsService';
import { buildWhatsAppShareUrl } from '../services/FavoritesService';
import { getCategoryIconChar, getAgeBadge, formatAuthorityBadge, getAuthorityFullName } from '../utils/weatherUtils';
import {
  t,
  DEMO_QUICK_OPTIONS,
  getAssetDisplayName,
  translateAgeLabel,
  translateRegionGroup,
  translateOptionLabel,
  translateContextPill,
  formatBotTextForLang,
  formatUserTextForLang,
} from '../i18n/translations';

const ThinkingIndicator = () => {
  const [phaseIndex, setPhaseIndex] = useState(0);
  const phases = [
    '📡 שואב נתוני מזג אוויר וחירום מקומיים...',
    '🗺️ מצליב נתוני שטח למסלולים מותאמים...',
    '🧠 מגבש המלצות בטיחות מותאמות אישית...'
  ];

  useEffect(() => {
    const interval = setInterval(() => {
      setPhaseIndex((prev) => (prev + 1) % phases.length);
    }, 280);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="flex flex-col gap-2 items-start mt-2">
      <div className="bg-brand-card text-zinc-300 border border-white/[0.06] shadow-md max-w-[88%] rounded-2xl p-3.5 leading-relaxed text-sm flex flex-col gap-2">
        <div className="flex items-center gap-1.5 text-accent">
          <span className="w-1.5 h-1.5 bg-accent rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></span>
          <span className="w-1.5 h-1.5 bg-accent rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></span>
          <span className="w-1.5 h-1.5 bg-accent rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></span>
        </div>
        <div className="text-xs text-zinc-400 animate-pulse transition-all duration-300">
          {phases[phaseIndex]}
        </div>
      </div>
    </div>
  );
};

// Renders clean formatted text, turning **bold** into stylish strong elements while preserving line breaks (Finding H7)
export function renderFormattedText(text) {
  if (!text || typeof text !== 'string') return '';
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={i} className="font-bold text-white bg-white/10 px-1 py-0.5 rounded">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return part.replace(/\*/g, '');
  });
}

// Clean any markdown asterisks formatting so raw stars are never shown in chat bubbles
export function stripAsterisks(text) {
  if (!text || typeof text !== 'string') return '';
  return text.replace(/\*{1,2}/g, '');
}

export default function AgentChatBot({
  isOpen,
  onClose,
  onSelectSite,
  onProposalsUpdate,
  onWhatIfResult = null,
  assets = [],
  favoriteIds = [],
  onToggleFavorite = null,
  queryTrigger = null,
  onClearQueryTrigger = null,
  onOpenObservability = null,
  isLightMode = true,
  isPanelMode = false,   // when true: always visible, fills parent container, no floating positioning
  lang = 'he',
}) {
  const isEn = lang === 'en';
  const CHAT_STORAGE_KEY = 'tiyul_agent_chat_messages_v2';
  const SESSION_STORAGE_KEY = 'tiyul_agent_session_state_v2';
  const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24-hour session expiration window

  const defaultWelcomeMessages = [
    {
      id: 'welcome',
      sender: 'bot',
      text: t(lang, 'chatWelcome'),
      options: DEMO_QUICK_OPTIONS[isEn ? 'en' : 'he'],
      proposals: [],
      toolActivity: null,
    }
  ];

  const [messages, setMessages] = useState(() => {
    try {
      // Purge legacy untimed v1 sessions to ensure clean slate
      localStorage.removeItem('tiyul_agent_chat_messages_v1');
      localStorage.removeItem('tiyul_agent_session_state_v1');
      localStorage.removeItem('tiyul_chat_messages');
      localStorage.removeItem('tiyul_session_state');

      const saved = localStorage.getItem(CHAT_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        const isFresh = parsed?.timestamp && (Date.now() - parsed.timestamp < SESSION_TTL_MS);
        const msgs = parsed?.messages || (Array.isArray(parsed) && !parsed.timestamp ? parsed : null);
        if (isFresh && Array.isArray(msgs) && msgs.length > 0) {
          // Keep welcome options in sync with latest definitions
          if (msgs[0]?.id === 'welcome') {
            msgs[0].options = defaultWelcomeMessages[0].options;
          }
          return msgs;
        } else {
          // Stale / Expired (>24h) session -> Purge
          localStorage.removeItem(CHAT_STORAGE_KEY);
        }
      }
    } catch (e) {}
    return defaultWelcomeMessages;
  });

  const [sessionState, setSessionState] = useState(() => {
    try {
      const saved = localStorage.getItem(SESSION_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        const isFresh = parsed?.timestamp && (Date.now() - parsed.timestamp < SESSION_TTL_MS);
        const state = parsed?.state || (parsed && typeof parsed === 'object' && !parsed.timestamp ? parsed : null);
        if (isFresh && state && typeof state === 'object') {
          return state;
        } else {
          localStorage.removeItem(SESSION_STORAGE_KEY);
        }
      }
    } catch (e) {}
    return AgentBotService.getInitialState();
  });

  const [inputVal, setInputVal] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const [expandedCards, setExpandedCards] = useState({});
  const [exportedAudit, setExportedAudit] = useState(false);
  const [reportedIssue, setReportedIssue] = useState(false);
  const [showAuditModal, setShowAuditModal] = useState(false);
  const [showHeaderMenu, setShowHeaderMenu] = useState(false);
  const messagesEndRef = useRef(null);

  const clearContextPill = (pillKey) => {
    setSessionState((prev) => {
      const next = { ...prev };
      if (pillKey === 'region') {
        next.region = null;
        next.regionLabel = null;
        next.originCity = null;
        next.originName = null;
        next.originCoords = null;
        next.maxDistanceKm = null;
        next.subRegionKeyword = null;
      } else if (pillKey === 'timing') {
        next.timing = null;
        next.timingLabel = null;
      } else if (pillKey === 'minAge') {
        next.minAge = null;
        next.minAgeLabel = null;
        next.exactAge = null;
      } else if (pillKey === 'feature') {
        next.feature = null;
        next.featureLabel = null;
        next.concept = null;
        next.excludeWater = false;
      }
      return next;
    });
  };

  const toggleCardExpansion = (cardId) => {
    setExpandedCards((prev) => ({
      ...prev,
      [cardId]: !prev[cardId],
    }));
  };

  const [semanticStatus, setSemanticStatus] = useState('idle');
  const semanticInitTriggeredRef = useRef(false);

  // Subscribe to semantic worker status without eagerly downloading 27MB model on cold boot (F08 / D-019)
  useEffect(() => {
    return AgentSemanticService.subscribe(setSemanticStatus);
  }, []);

  // Lazy-init semantic Web Worker + silent WebGPU WebLLM ONLY on first actual user message (zero cold-load overhead)
  const ensureSemanticWorkerStarted = () => {
    if (semanticInitTriggeredRef.current) return;
    semanticInitTriggeredRef.current = true;
    AgentSemanticService.init();
    AgentWebLLMService.ensureWarmup();
  };

  // Sync welcome bubble language & quick demo prompts whenever UI language toggles (F04)
  useEffect(() => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === 'welcome'
          ? { ...m, text: t(lang, 'chatWelcome'), options: DEMO_QUICK_OPTIONS[lang === 'en' ? 'en' : 'he'] }
          : m
      )
    );
  }, [lang]);

  // Sync messages to localStorage with timestamp for 24h expiration
  useEffect(() => {
    try {
      const payload = {
        timestamp: Date.now(),
        messages,
      };
      localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(payload));
    } catch (e) {}
  }, [messages]);

  // Sync sessionState to localStorage with timestamp for 24h expiration
  useEffect(() => {
    try {
      const payload = {
        timestamp: Date.now(),
        state: sessionState,
      };
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(payload));
    } catch (e) {}
  }, [sessionState]);

  // Auto scroll to bottom
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    if (isOpen) {
      scrollToBottom();
    }
  }, [messages, isOpen, isProcessing]);

  // Handle external query trigger (e.g. from FloatingMapCard "שאל את הסוכן" / "What-If")
  useEffect(() => {
    if (queryTrigger && isOpen) {
      handleSendMessage(queryTrigger);
      onClearQueryTrigger?.();
    }
  }, [queryTrigger, isOpen]);

  // Copy recommendation to clipboard
  const handleCopyProposal = (prop) => {
    const text = `🧭 המלצת טיול: ${prop.name} (${prop.region})
🌡️ מזג אוויר: ${prop.weather?.temp || ''} (${prop.weather?.conditions || ''})
💡 נימוק: ${prop.matchRationale || ''}
🚗 Waze: https://waze.com/ul?ll=${prop.lat},${prop.lng}&navigate=yes`;
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(text);
    }
    setCopiedId(prop.id);
    setTimeout(() => setCopiedId(null), 2500);
  };

  // Handle Send message (supports translated English displayText when clicking quick-reply buttons)
  const handleSendMessage = async (textToSend, displayLabelEn = null) => {
    const text = (textToSend || inputVal).trim();
    if (!text || isProcessing) return;

    // Warm semantic worker lazily in background on first user interaction (never blocks cold boot)
    ensureSemanticWorkerStarted();

    // 1. Append User Message
    const userMsg = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text,
      ...(displayLabelEn ? { displayTextEn: displayLabelEn } : {}),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputVal('');
    setIsProcessing(true);

    // 2. Process with AgentBotService
    const startTime = performance.now();
    try {
      // Natural responsive micro-delay for smooth UI transition (<100ms, Finding H6)
      await new Promise((r) => setTimeout(r, 80));

      const response = await AgentBotService.processUserMessage(text, sessionState);
      const latencyMs = performance.now() - startTime;

      // Silent Grounded WebLLM Verbalization (only if WebGPU Qwen2.5-0.5B is ready & passes 0%-hallucination gate)
      let finalBotText = response.text;
      if (response.proposals && response.proposals.length > 0) {
        const verbalized = await AgentWebLLMService.verbalizeGroundedProposals({
          userQuery: text,
          proposals: response.proposals,
          state: response.state,
          lang,
          toolActivity: response.toolActivity,
          fallbackText: response.text,
        });
        finalBotText = verbalized.text;
      }

      // Record to validation audit trail with immutable timestamp
      AgentAuditLogger.recordTurn({
        query: text,
        response: finalBotText,
        nluState: response.state,
        proposals: response.proposals,
        toolActivity: response.toolActivity,
        latencyMs
      });

      // Record anonymized non-PII funnel event to GA4 if visitor consented (F06 / D-015)
      AnalyticsService.track('agent_query_sent', {
        region: response.state?.region || 'unset',
        sub_region: response.state?.subRegionKeyword || 'none',
        min_age: response.state?.minAge ?? -1,
        feature: response.state?.feature || 'unset',
        proposals_count: response.proposals?.length || 0,
        lang,
      });

      setSessionState(response.state);

      const botMsg = {
        id: `bot-${Date.now()}`,
        sender: 'bot',
        text: finalBotText,
        options: response.options || [],
        proposals: response.proposals || [],
        toolActivity: response.toolActivity,
        traceId: response.traceId || null,
      };

      setMessages((prev) => [...prev, botMsg]);

      // Coordinated What-If Crisis UX (red source pin + dashed reroute vector + safe destination + clear banners)
      if (response.whatIfMeta && onWhatIfResult) {
        onWhatIfResult(response.whatIfMeta);
      } else {
        // If recommendations were generated, notify parent map to show ONLY them!
        if (response.proposals && response.proposals.length > 0 && onProposalsUpdate) {
          onProposalsUpdate(response.proposals);
        }

        // If a single site was directly requested/returned, automatically select and pop it up on the map!
        if (response.proposals && response.proposals.length === 1 && onSelectSite) {
          const singleSite = response.proposals[0];
          const fullAsset = assets.find((a) => a.id === singleSite.id) || singleSite;
          onSelectSite(fullAsset);
        }
      }
    } catch (err) {
      console.error('Agent bot processing error:', err);
      setMessages((prev) => [
        ...prev,
        {
          id: `bot-err-${Date.now()}`,
          sender: 'bot',
          text: 'סליחה, אירעה שגיאה בעיבוד הבקשה. אנא נסו שוב או בחרו באחת האפשרויות למטה.',
          options: [
            { label: '🏞️ מסלול מים בצפון למחר', value: 'אני רוצה לטייל מחר בצפון עם ילדים, מחפש מים' }
          ],
          proposals: [],
        }
      ]);
    } finally {
      setIsProcessing(false);
    }
  };

  // Reset conversation
  const handleReset = () => {
    try {
      localStorage.removeItem(CHAT_STORAGE_KEY);
      localStorage.removeItem(SESSION_STORAGE_KEY);
      localStorage.removeItem('tiyul_agent_chat_messages_v1');
      localStorage.removeItem('tiyul_agent_session_state_v1');
      localStorage.removeItem('tiyul_chat_messages');
      localStorage.removeItem('tiyul_session_state');
      AgentAuditLogger.clearLog();
    } catch (e) {}
    setSessionState(AgentBotService.getInitialState());
    if (onProposalsUpdate) {
      onProposalsUpdate([]);
    }
    setMessages([
      {
        id: `welcome-${Date.now()}`,
        sender: 'bot',
        text: isEn
          ? 'Conversation reset! Which region in Israel would you like to explore?'
          : 'השיחה וההיסטוריה אופסו בהצלחה! 🌿 ספרו לי: לאיזה אזור בארץ תרצו לטייל ומתי?',
        options: [
          { label: '🏞️ צפון (גליל, גולן וכרמל)', value: 'באזור הצפון' },
          { label: '🌾 מרכז והשרון', value: 'באזור המרכז והשרון' },
          { label: '🏛️ השפלה (שפלת יהודה)', value: 'באזור השפלה ושפלת יהודה' },
          { label: '🏰 ירושלים וים המלח', value: 'באזור ירושלים וים המלח' },
          { label: '🏜️ נגב ודרום', value: 'באזור הנגב והדרום' },
        ],
        proposals: [],
        toolActivity: null,
      }
    ]);
  };

  if (!isOpen && !isPanelMode) return null;

  return (
    /* Panel mode (desktop side panel) or floating drawer (mobile) */
    <div
      role={isPanelMode ? 'complementary' : 'dialog'}
      aria-modal={isPanelMode ? undefined : 'true'}
      aria-label="סוכן הטיולים החכם"
      className={
        isPanelMode
          ? `w-full h-full flex flex-col overflow-hidden font-body select-none pointer-events-auto ${
              isLightMode
                ? 'bg-white text-slate-800'
                : 'bg-brand-card text-zinc-100'
            }`
          : `fixed inset-3 bottom-16 sm:inset-auto sm:bottom-5 sm:right-5 sm:w-[420px] sm:h-[580px] sm:max-h-[85vh] z-[1200] rounded-3xl shadow-2xl flex flex-col overflow-hidden animate-floating-card font-body select-none pointer-events-auto border backdrop-blur-2xl ${
              isLightMode
                ? 'bg-white/95 text-slate-800 border-slate-200/90 shadow-slate-900/10'
                : 'glass-panel text-zinc-100 border-[var(--border-accent)]'
            }`
      }
    >
      {/* Top Header — Option 2: Limestone & Single Deep Cypress */}
      <div className={`px-4 py-3 border-b flex items-center justify-between gap-3 ${
        isLightMode ? 'bg-[#F8F9F7] border-[#D8DFD9]' : 'bg-[#171C19] border-[#2B352F]'
      }`}>
          <div className="flex items-center gap-2.5 min-w-0">
            <div className={`w-8 h-8 rounded-xl border flex items-center justify-center flex-shrink-0 ${
              isLightMode
                ? 'bg-[#E8F2EE] border-[#C9DED5] text-[#1F5E4B]'
                : 'bg-[#182D26] border-[#26463B] text-[#3FB58E]'
            }`}>
              <Compass className="w-4 h-4 animate-spin-slow" />
            </div>
            <div className="flex items-center gap-2 min-w-0 flex-wrap">
              <h3 className={`font-black text-base sm:text-lg tracking-tight font-sans ${isLightMode ? 'text-[#181D1A]' : 'text-[#ECEFEA]'}`}>
                {t(lang, 'chatTitle')}
              </h3>
              {semanticStatus === 'ready' && (
                <span
                  title="Local browser semantic engine active ($0)"
                  className={`inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full border ${
                    isLightMode
                      ? 'text-[#1F5E4B] bg-[#E8F2EE] border-[#C9DED5]'
                      : 'text-[#3FB58E] bg-[#182D26] border-[#26463B]'
                  }`}
                >
                  {t(lang, 'semanticReady')}
                </span>
              )}
              {semanticStatus === 'loading' && (
                <span
                  title="Loading local browser semantic model..."
                  className={`inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full border ${
                    isLightMode
                      ? 'text-amber-700 bg-amber-50 border-amber-200'
                      : 'text-amber-400 bg-amber-500/10 border-amber-500/25'
                  }`}
                >
                  {t(lang, 'semanticLoading')}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1 relative">
            <button
              onClick={handleReset}
              title={t(lang, 'chatResetTitle')}
              aria-label={t(lang, 'chatResetTitle')}
              className={`w-8 h-8 rounded-xl flex items-center justify-center transition ${
                isLightMode
                  ? 'bg-[#F2F4F1] hover:bg-[#E8F2EE] text-[#535E58] hover:text-[#1F5E4B]'
                  : 'bg-white/[0.04] hover:bg-white/[0.08] text-[#95A19A] hover:text-[#3FB58E]'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setShowHeaderMenu((prev) => !prev)}
              title={isEn ? 'More options and audit log' : 'אפשרויות נוספות ולוג'}
              aria-label={isEn ? 'More options and audit log' : 'אפשרויות נוספות ולוג'}
              className={`w-8 h-8 rounded-xl flex items-center justify-center transition ${
                isLightMode
                  ? 'bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900'
                  : 'bg-white/[0.04] hover:bg-white/[0.08] text-zinc-400 hover:text-white'
              }`}
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>

            {showHeaderMenu && (
              <div
                className={`absolute left-0 top-10 z-50 w-52 rounded-xl border p-1.5 shadow-xl ${
                  isLightMode
                    ? 'bg-white border-slate-200 text-slate-700'
                    : 'bg-brand-card border-white/10 text-zinc-200'
                }`}
              >
                <button
                  onClick={() => {
                    const ok = AgentAuditLogger.exportAsJsonFile();
                    if (ok) {
                      setExportedAudit(true);
                      setTimeout(() => setExportedAudit(false), 2000);
                    }
                    setShowHeaderMenu(false);
                  }}
                  className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium transition ${
                    isLightMode ? 'hover:bg-slate-100' : 'hover:bg-white/[0.06]'
                  }`}
                >
                  {exportedAudit ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Download className="w-3.5 h-3.5" />}
                  <span>{t(lang, 'chatDownloadJson')}</span>
                </button>
                <button
                  onClick={() => {
                    try {
                      const fullReport = AgentAuditLogger.generateFullReportMarkdown();
                      if (navigator?.clipboard?.writeText) {
                        navigator.clipboard.writeText(fullReport).catch(() => {});
                      }
                    } catch (e) {}
                    setShowAuditModal(true);
                    setShowHeaderMenu(false);
                  }}
                  className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium transition ${
                    isLightMode ? 'hover:bg-slate-100' : 'hover:bg-white/[0.06]'
                  }`}
                >
                  <Bug className="w-3.5 h-3.5 text-amber-500" />
                  <span>{t(lang, 'chatQualityReport')}</span>
                </button>
              </div>
            )}

            {/* Close button - only on floating/mobile drawer mode */}
            {!isPanelMode && onClose && (
              <button
                onClick={onClose}
                title="סגור"
                className={`w-8 h-8 rounded-xl flex items-center justify-center transition ${
                  isLightMode
                    ? 'bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900'
                    : 'bg-white/[0.04] hover:bg-white/[0.08] text-zinc-500 hover:text-zinc-200'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Live Context Filter Bar (Spotify Filter Pills — wrapped to prevent RTL/LTR edge clipping) */}
        {(sessionState.regionLabel || sessionState.timingLabel || sessionState.minAgeLabel || sessionState.featureLabel) && (
          <div
            data-testid="context-filter-bar"
            className={`px-3 py-2 border-b flex flex-wrap items-center gap-1.5 ${
              isLightMode ? 'bg-slate-50/70 border-slate-200/80' : 'bg-brand-deep/60 border-white/[0.05]'
            }`}
          >
            {[
              sessionState.regionLabel ? { key: 'region', icon: '📍', label: translateContextPill('region', sessionState, lang) } : null,
              sessionState.timingLabel ? { key: 'timing', icon: '📅', label: translateContextPill('timing', sessionState, lang) } : null,
              sessionState.minAgeLabel ? { key: 'minAge', icon: '👶', label: translateContextPill('minAge', sessionState, lang) } : null,
              sessionState.featureLabel ? { key: 'feature', icon: '✨', label: translateContextPill('feature', sessionState, lang) } : null,
            ]
              .filter(Boolean)
              .map((pill) => (
                <button
                  key={pill.key}
                  onClick={() => clearContextPill(pill.key)}
                  title={`לחץ להסרת ${pill.label}`}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium border whitespace-nowrap transition active:scale-95 ${
                    isLightMode
                      ? 'bg-white hover:bg-rose-50 text-slate-700 hover:text-rose-700 border-slate-200 hover:border-rose-200 shadow-2xs'
                      : 'bg-white/[0.06] hover:bg-rose-500/15 text-zinc-200 hover:text-rose-200 border-white/10 hover:border-rose-400/30'
                  }`}
                >
                  <span>{pill.icon}</span>
                  <span>{pill.label}</span>
                  <X className="w-3 h-3 opacity-60" />
                </button>
              ))}
          </div>
        )}

        {/* Chat Stream */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-sm no-scrollbar">
          {messages.map((msg) => {
            const isBot = msg.sender === 'bot';

            return (
              <div
                key={msg.id}
                className={`flex flex-col gap-2 ${isBot ? 'items-start' : 'items-end'}`}
              >
                {/* Message Bubble — Option 2: Limestone & Single Deep Cypress */}
                <div
                  className={`max-w-[88%] rounded-2xl p-3.5 leading-relaxed ${
                    isBot
                      ? isLightMode
                        ? 'bg-[#F2F4F1] text-[#181D1A] border border-[#D8DFD9]'
                        : 'bg-[#1E2521] text-[#ECEFEA] border border-[#2B352F]'
                      : isLightMode
                        ? 'bg-[#1F5E4B] bg-cypress text-pure-white font-semibold'
                        : 'bg-[#3FB58E] text-[#0B1612] font-semibold'
                  }`}
                  style={!isBot && isLightMode ? { color: '#FFFFFF' } : undefined}
                >
                  <div className="whitespace-pre-line text-sm">
                    {renderFormattedText(isBot ? formatBotTextForLang(msg, lang) : formatUserTextForLang(msg, lang))}
                  </div>

                  {/* Quiet consumer forecast attribution */}
                  {msg.toolActivity && (
                    <div className={`mt-1.5 text-[11px] truncate opacity-75 ${
                      isLightMode ? 'text-[#535E58]' : 'text-[#95A19A]'
                    }`}>
                      {isEn ? 'Verified regional safety & weather check' : 'בדיקת בטיחות ותחזית אזורית מאומתת'}
                    </div>
                  )}
                </div>

                {/* Rich Graphical Proposals (Collapsible UN-COLLAPSE MODE) */}
                {msg.proposals && msg.proposals.length > 0 && (
                  <div className="w-full space-y-2 my-1.5">
                    {msg.proposals.map((prop) => {
                      const ageBadge = getAgeBadge(prop.min_age, isLightMode);
                      const fullAsset = assets.find((a) => a.id === prop.id) || prop;
                      const cardKey = `${msg.id || 'msg'}-${prop.id}`;
                      const isExpanded = !!expandedCards[cardKey];

                      // ── Build reason chips from available proposal data ──
                      const reasonChips = [];
                      if (prop.min_age === 0) reasonChips.push({ label: 'עגלה-ידידותי', color: 'chip-age' });
                      else reasonChips.push({ label: `גיל ${prop.min_age}+`, color: 'chip-age' });
                      const types = prop.type || [];
                      if (types.some((t) => t.includes('מים') || t.includes('נחל') || t.includes('מעיין') || t.includes('בריכה'))) {
                        reasonChips.push({ label: '💧 מים', color: 'chip-water' });
                      }
                      if (types.some((t) => t.includes('יער') || t.includes('חורש'))) {
                        reasonChips.push({ label: '🌲 צל', color: 'chip-shade' });
                      }
                      if (types.some((t) => t.includes('מדבר') || t.includes('נגב') || t.includes('מכתש'))) {
                        reasonChips.push({ label: '🏜️ מדבר', color: 'chip-desert' });
                      }
                      if (prop.weather?.temp) {
                        reasonChips.push({ label: prop.weather.temp, color: 'chip-weather' });
                      }
                      if (prop._distKm) {
                        reasonChips.push({ label: `📍 ${Math.round(prop._distKm)} ק"מ`, color: 'chip-dist' });
                      }

                      const displayChips = (prop._matchReasons && prop._matchReasons.length > 0)
                        ? prop._matchReasons
                        : reasonChips.map((c) => c.label);

                      const photoUrl = fullAsset?.photo_url || prop.photo_url;
                      const rawEntryFee = prop.entry_fee || fullAsset?.entry_fee || '';
                      const isPaidEntry = Boolean(
                        rawEntryFee &&
                        !rawEntryFee.includes('חינם') &&
                        !rawEntryFee.toLowerCase().includes('free')
                      );
                      const paymentUrl = isPaidEntry
                        ? (prop.payment_url || fullAsset?.payment_url || fullAsset?.booking_url || fullAsset?.website || `https://www.parks.org.il/?s=${encodeURIComponent(prop.name || fullAsset?.name || '')}`)
                        : null;

                      return (
                        <div
                          key={cardKey}
                          className={`w-full p-3 rounded-xl border transition-colors duration-150 group ${
                            isLightMode
                              ? 'bg-white border-[#D8DFD9] hover:border-[#1F5E4B]'
                              : 'bg-[#171C19] border-[#2B352F] hover:border-[#3FB58E]'
                          }`}
                        >
                          {/* Clean Editorial Trail Proposal Row (No middots, tabular numerals) */}
                          <div className="flex items-center gap-2.5">
                            {photoUrl && (
                              <div
                                onClick={() => {
                                  if (onSelectSite) onSelectSite(fullAsset);
                                  toggleCardExpansion(cardKey);
                                }}
                                className={`w-14 h-14 rounded-lg overflow-hidden flex-shrink-0 cursor-pointer ${
                                  isLightMode ? 'bg-[#EFF2EC]' : 'bg-[#202C28]'
                                }`}
                              >
                                <img
                                  src={photoUrl}
                                  alt={prop.name}
                                  loading="lazy"
                                  referrerPolicy="no-referrer"
                                  onError={(e) => { e.currentTarget.parentElement.style.display = 'none'; }}
                                  className="w-full h-full object-cover"
                                />
                              </div>
                            )}

                            <div
                              onClick={() => {
                                if (onSelectSite) onSelectSite(fullAsset);
                                toggleCardExpansion(cardKey);
                              }}
                              className="min-w-0 flex-1 cursor-pointer"
                            >
                              <div className="flex items-baseline justify-between gap-2">
                                <h4 className={`text-sm font-extrabold transition-colors font-display truncate ${
                                  isLightMode ? 'text-[#181D1A] group-hover:text-[#1F5E4B]' : 'text-[#ECEFEA] group-hover:text-[#3FB58E]'
                                }`}>
                                  {getAssetDisplayName(prop, lang)}
                                </h4>
                                {prop.weather?.temp && (
                                  <span className={`text-xs font-extrabold whitespace-nowrap tabular-nums ${
                                    isLightMode ? 'text-[#1F5E4B]' : 'text-[#3FB58E]'
                                  }`}>
                                    {prop.weather.temp}
                                  </span>
                                )}
                              </div>

                              <div className={`flex items-center flex-wrap gap-x-2.5 gap-y-0.5 text-[11px] mt-0.5 tabular-nums ${
                                isLightMode ? 'text-[#535E58]' : 'text-[#95A19A]'
                              }`}>
                                <span className={`font-semibold truncate ${isLightMode ? 'text-[#1F5E4B]' : 'text-[#3FB58E]'}`}>
                                  {prop._distKm ? `${Math.round(prop._distKm)} ${isEn ? 'km' : 'ק"מ'}` : translateRegionGroup(prop.region_group, lang, prop.region)}
                                </span>
                                <span className="whitespace-nowrap">{translateAgeLabel(prop.min_age, lang, ageBadge.label)}</span>
                                {isPaidEntry && (
                                  <span
                                    data-testid="proposal-paid-badge"
                                    title={rawEntryFee}
                                    className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-bold border whitespace-nowrap ${
                                      isLightMode
                                        ? 'bg-[#FEF4E6] text-[#9A550B] border-[#ECCB9E]'
                                        : 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                                    }`}
                                  >
                                    <span>🔖</span>
                                    <span>{isEn ? 'Paid' : 'בתשלום'}</span>
                                  </span>
                                )}
                              </div>

                              {/* Compact Single-Row Actions */}
                              <div className="flex items-center gap-1.5 mt-2">
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (onSelectSite) {
                                      onSelectSite(fullAsset);
                                    }
                                    if (window.innerWidth < 640 && onClose) {
                                      onClose();
                                    }
                                  }}
                                  className={`py-1 px-2.5 active:scale-[0.98] font-bold text-[11px] leading-tight rounded-lg inline-flex items-center gap-1 transition ${
                                    isLightMode
                                      ? 'bg-[#1F5E4B] hover:bg-[#174839] bg-cypress text-pure-white'
                                      : 'bg-[#3FB58E] hover:bg-[#4EC59D] text-[#0B1612]'
                                  }`}
                                  style={isLightMode ? { color: '#FFFFFF' } : undefined}
                                >
                                  <MapPin className="w-3 h-3 flex-shrink-0" />
                                  <span>{isEn ? 'Show on Map' : 'הצג במפה'}</span>
                                </button>

                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleCardExpansion(cardKey);
                                  }}
                                  className={`py-1 px-2 active:scale-[0.98] font-semibold text-[11px] leading-tight rounded-lg inline-flex items-center gap-1 transition border ${
                                    isLightMode
                                      ? 'bg-slate-50 hover:bg-slate-100 text-slate-600 border-slate-200'
                                      : 'bg-white/[0.04] hover:bg-white/[0.08] text-zinc-300 border-white/[0.08]'
                                  }`}
                                >
                                  {isExpanded ? (
                                    <>
                                      <ChevronUp className={`w-3 h-3 ${isLightMode ? 'text-[#1F5E4B]' : 'text-[#3FB58E]'}`} />
                                      <span>{isEn ? 'Hide' : 'סגור פרטים'}</span>
                                    </>
                                  ) : (
                                    <>
                                      <ChevronDown className={`w-3 h-3 ${isLightMode ? 'text-[#1F5E4B]' : 'text-[#3FB58E]'}`} />
                                      <span>{isEn ? 'Details' : 'פרטים נוספים'}</span>
                                    </>
                                  )}
                                </button>

                                {onToggleFavorite && (
                                  <button
                                    type="button"
                                    data-testid="proposal-favorite-btn"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onToggleFavorite(prop.id);
                                    }}
                                    aria-pressed={favoriteIds.includes(prop.id)}
                                    aria-label={favoriteIds.includes(prop.id) ? (isEn ? 'Remove from favorites' : 'הסר ממועדפים') : (isEn ? 'Save to favorites' : 'שמור למועדפים')}
                                    title={favoriteIds.includes(prop.id) ? (isEn ? 'Remove from favorites' : 'הסר ממועדפים') : (isEn ? 'Save to favorites' : 'שמור למועדפים')}
                                    className={`p-1 rounded-lg border transition active:scale-95 ${
                                      favoriteIds.includes(prop.id)
                                        ? 'bg-rose-50 border-rose-300 text-rose-600 dark:bg-rose-500/20 dark:border-rose-500/40 dark:text-rose-300'
                                        : isLightMode
                                          ? 'bg-[#F6F7F5] hover:bg-rose-50 text-[#535E58] hover:text-rose-600 border-[#D8DFD9]'
                                          : 'bg-white/[0.04] hover:bg-rose-500/15 text-[#95A19A] hover:text-rose-300 border-white/[0.08]'
                                    }`}
                                  >
                                    <Heart className={`w-3.5 h-3.5 ${favoriteIds.includes(prop.id) ? 'fill-current' : ''}`} />
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Expandable Details Container (Now-Playing Sheet) */}
                          {isExpanded && (
                            <div className={`pt-2.5 mt-2.5 space-y-2 border-t animate-in fade-in duration-200 ${
                              isLightMode ? 'border-slate-200' : 'border-white/[0.06]'
                            }`}>
                              {(displayChips.length > 0 || isPaidEntry) && (
                                <div className="flex flex-wrap gap-1.5">
                                  {isPaidEntry && (
                                    <a
                                      href={paymentUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      data-testid="proposal-paid-link"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        AnalyticsService.track('paid_ticket_click', { site_id: prop.id, source: 'chat_proposal', lang });
                                      }}
                                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border underline underline-offset-2 transition ${
                                        isLightMode
                                          ? 'bg-[#FEF4E6] hover:bg-[#FDE7C8] text-[#9A550B] border-[#ECCB9E]'
                                          : 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border-amber-500/35'
                                      }`}
                                    >
                                      <span>🔖</span>
                                      <span>{isEn ? 'Paid Entry · Tickets ↗' : 'כניסה בתשלום · פרטי תשלום ↗'}</span>
                                    </a>
                                  )}
                                  {displayChips.slice(0, 4).map((chipText, ci) => (
                                    <span
                                      key={ci}
                                      className={`px-2 py-0.5 rounded-full text-[10px] font-medium border ${
                                        isLightMode
                                          ? 'bg-[#E8F2EE] text-[#1F5E4B] border-[#C9DED5]'
                                          : 'bg-[#182D26] text-[#3FB58E] border-[#26463B]'
                                      }`}
                                    >
                                      {chipText}
                                    </span>
                                  ))}
                                </div>
                              )}

                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  AnalyticsService.track('what_if_triggered', { site_id: prop.id, source: 'chat_proposal', lang });
                                  handleSendMessage(`האם יש התראה לשיטפון, גשמים מרובים או חום ב${prop.name} ביום הטיול?`);
                                }}
                                disabled={isProcessing}
                                className={`w-full py-1.5 px-2.5 rounded-xl font-bold text-xs flex items-center justify-between gap-1.5 transition-all border active:scale-[0.98] cursor-pointer disabled:opacity-50 ${
                                  isLightMode
                                    ? 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-200'
                                    : 'bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border-amber-500/30'
                                }`}
                                title={`בדיקת בטיחות ומזג אוויר קיצוני עבור ${prop.name}`}
                              >
                                <span className="flex items-center gap-1.5 text-[11px]">
                                  <ShieldAlert className="w-3.5 h-3.5 text-amber-500" />
                                  <span>{isEn ? 'Safety & Weather Check (What-If)' : 'בדיקת בטיחות ומזג אוויר (What-If)'}</span>
                                </span>
                                <span className={`text-[10px] px-2 py-0.5 rounded-md font-bold ${
                                  isLightMode ? 'bg-amber-200/80 text-amber-950' : 'bg-amber-500/20 text-amber-200'
                                }`}>
                                  {isEn ? 'Run' : 'בדוק'}
                                </span>
                              </button>
                              {/* Weather & Climate Pill */}
                              <div className={`grid grid-cols-2 gap-1.5 text-xs p-2 rounded-xl border ${
                                isLightMode
                                  ? 'bg-slate-50 border-slate-200 text-slate-800'
                                  : 'bg-brand-deep/60 border-white/[0.04]'
                              }`}>
                                <div className={`flex items-center gap-1.5 ${isLightMode ? 'text-amber-600' : 'text-amber-300'}`}>
                                  <Sun className="w-3.5 h-3.5 flex-shrink-0" />
                                  <span className="font-bold">{prop.weather.temp}</span>
                                  <span className={`text-[10px] truncate ${isLightMode ? 'text-slate-500' : 'text-zinc-500'}`}>
                                    ({prop.weather.conditions})
                                  </span>
                                </div>
                                <div className={`flex items-center gap-1.5 ${isLightMode ? 'text-[#1F5E4B]' : 'text-[#3FB58E]'}`}>
                                  <Droplets className="w-3.5 h-3.5 flex-shrink-0" />
                                  <span className={`text-xs truncate ${isLightMode ? 'text-[#535E58]' : 'text-[#95A19A]'}`}>
                                    {prop.weather.heatLoad}
                                  </span>
                                </div>
                              </div>

                              {/* XAI Explainability Rationale */}
                              <p className={`text-xs p-2 rounded-xl leading-snug border ${
                                isLightMode
                                  ? 'text-[#181D1A] bg-[#F2F4F1] border-[#D8DFD9]'
                                  : 'text-[#ECEFEA] bg-[#1E2521] border-[#2B352F]'
                              }`}>
                                💡 {isEn
                                  ? `Verified safe for age ${prop.min_age ?? 0}+ · ${prop.stroller_accessible ? 'Stroller accessible' : 'Nature trail'} · Weather: ${prop.weather?.temp || 'Mild'}`
                                  : prop.matchRationale}
                              </p>

                              {/* Water Advisory if any */}
                              {prop.waterAdvisory && (
                                <div className={`flex items-center gap-1.5 text-xs p-2 rounded-xl border ${
                                  isLightMode
                                    ? 'text-amber-800 bg-amber-50 border-amber-200'
                                    : 'text-amber-300 bg-amber-500/10 border-amber-500/20'
                                }`}>
                                  <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
                                  <span>{prop.waterAdvisory.title}</span>
                                </div>
                              )}

                              {/* Navigation, WhatsApp Share & Copy Actions */}
                              <div className="grid grid-cols-3 gap-1.5 pt-0.5">
                                <a
                                  href={`https://waze.com/ul?ll=${prop.lat},${prop.lng}&navigate=yes`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={() => AnalyticsService.track('waze_navigate_click', { site_id: prop.id, source: 'chat_proposal', lang })}
                                  className={`py-1.5 px-2 active:scale-[0.98] font-bold text-[11px] leading-tight rounded-lg flex items-center justify-center gap-1 transition text-center border ${
                                    isLightMode
                                      ? 'bg-blue-50 hover:bg-blue-100 text-blue-700 border-blue-200'
                                      : 'bg-brand-deep/80 hover:bg-brand-deep text-zinc-200 hover:text-white border-white/[0.08]'
                                  }`}
                                >
                                  <Navigation className={`w-3 h-3 flex-shrink-0 ${isLightMode ? 'text-blue-600' : 'text-blue-400'}`} />
                                  <span className="truncate">{isEn ? 'Waze' : 'Waze'}</span>
                                </a>

                                <a
                                  href={buildWhatsAppShareUrl(fullAsset, lang, { temp: prop.weather?.temp })}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  data-testid="proposal-whatsapp-share"
                                  onClick={() => AnalyticsService.track('whatsapp_share_click', { site_id: prop.id, source: 'chat_proposal', lang })}
                                  className={`py-1.5 px-2 active:scale-[0.98] font-bold text-[11px] leading-tight rounded-lg flex items-center justify-center gap-1 transition text-center border ${
                                    isLightMode
                                      ? 'bg-[#E8F2EE] hover:bg-[#D8EAE2] text-[#1F5E4B] border-[#C9DED5]'
                                      : 'bg-[#182D26] hover:bg-[#1E3B31] text-[#3FB58E] border-[#26463B]'
                                  }`}
                                >
                                  <svg
                                    className="w-3.5 h-3.5 shrink-0"
                                    viewBox="0 0 32 32"
                                    fill="none"
                                    aria-hidden="true"
                                  >
                                    <path
                                      d="M16 3C8.82 3 3 8.82 3 16c0 2.3.6 4.46 1.65 6.33L3 29l6.87-1.6A12.93 12.93 0 0 0 16 29c7.18 0 13-5.82 13-13S23.18 3 16 3Z"
                                      fill="#25D366"
                                    />
                                    <path
                                      d="M22.2 19.35c-.34-.17-2.02-.99-2.33-1.1-.31-.12-.54-.17-.77.17-.23.34-.88 1.1-1.08 1.33-.2.23-.4.25-.74.08-.34-.17-1.44-.53-2.74-1.69-1.01-.9-1.7-2.02-1.9-2.36-.2-.34-.02-.52.15-.69.15-.15.34-.4.51-.6.17-.2.23-.34.34-.57.11-.23.06-.43-.03-.6-.09-.17-.77-1.85-1.05-2.53-.28-.66-.56-.57-.77-.58h-.66c-.23 0-.6.09-.91.43-.31.34-1.2 1.17-1.2 2.85s1.23 3.3 1.4 3.53c.17.23 2.42 3.7 5.87 5.19.82.35 1.46.56 1.96.72.82.26 1.57.22 2.16.13.66-.1 2.02-.83 2.3-1.63.28-.8.28-1.48.2-1.63-.09-.14-.31-.23-.65-.4Z"
                                      fill="#FFFFFF"
                                    />
                                  </svg>
                                  <span className="truncate">{isEn ? 'WhatsApp' : 'וואטסאפ'}</span>
                                </a>

                                <button
                                  onClick={() => handleCopyProposal(prop)}
                                  className={`py-1.5 px-2 active:scale-[0.98] font-bold text-[11px] leading-tight rounded-lg flex items-center justify-center gap-1 transition text-center border ${
                                    isLightMode
                                      ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                                      : 'bg-brand-deep/80 hover:bg-brand-deep text-zinc-200 hover:text-white border-white/[0.08]'
                                  }`}
                                >
                                  {copiedId === prop.id ? (
                                    <>
                                      <Check className={`w-3 h-3 ${isLightMode ? 'text-[#1F5E4B]' : 'text-[#3FB58E]'}`} />
                                      <span className={`truncate ${isLightMode ? 'text-[#1F5E4B]' : 'text-[#3FB58E]'}`}>{isEn ? 'Copied!' : 'הועתק ללוח!'}</span>
                                    </>
                                  ) : (
                                    <>
                                      <Copy className={`w-3 h-3 ${isLightMode ? 'text-[#1F5E4B]' : 'text-[#3FB58E]'}`} />
                                      <span className="truncate">{isEn ? 'Copy Details' : 'העתק פרטים'}</span>
                                    </>
                                  )}
                                </button>
                              </div>

                              {/* Coordinates */}
                              <div className={`flex items-center justify-end text-[10px] font-mono px-1 ${
                                isLightMode ? 'text-slate-400' : 'text-zinc-500'
                              }`}>
                                📍 {prop.lat.toFixed(3)}, {prop.lng.toFixed(3)}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Quick Selection Options / Pills */}
                {msg.options && msg.options.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-1 max-w-[95%]">
                    {msg.options
                      .filter((opt) => {
                        // If this message already contains proposal cards, each card has its own dedicated What-If button!
                        // Hide single-site What-If from bottom pills so What-If doesn't appear for only one site at the bottom.
                        if (msg.proposals && msg.proposals.length > 0 && (opt.label?.includes('What-If') || opt.value?.includes('מה אם'))) {
                          return false;
                        }
                        return true;
                      })
                      .map((opt, idx) => {
                        const cleanLabel = (opt.label || '').replace(/[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F1E0}-\u{1F1FF}\u{FE00}-\u{FE0F}]/gu, '').trim();
                        const displayLabel = isEn ? translateOptionLabel(cleanLabel || opt.label, 'en') : (cleanLabel || opt.label);
                        return (
                          <button
                            key={idx}
                            onClick={() => handleSendMessage(opt.value, isEn ? displayLabel : null)}
                            disabled={isProcessing}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-sans font-semibold text-xs active:scale-[0.98] border transition-colors cursor-pointer ${isEn ? 'text-left' : 'text-right'} disabled:opacity-50 disabled:cursor-not-allowed ${
                              isLightMode
                                ? 'bg-[#F2F4F1] hover:bg-[#E8F2EE] text-[#181D1A] border-[#D5DDD6] hover:border-[#1F5E4B]'
                                : 'bg-[#1E2521] hover:bg-[#182D26] text-[#ECEFEA] border-[#2B352F] hover:border-[#3FB58E]'
                            }`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${isLightMode ? 'bg-[#1F5E4B]' : 'bg-[#3FB58E]'}`} />
                            <span>{displayLabel}</span>
                          </button>
                        );
                      })}
                  </div>
                )}
              </div>
            );
          })}

          {/* Thinking Indicator */}
          {isProcessing && <ThinkingIndicator />}

          <div ref={messagesEndRef} />
        </div>

        {/* Chat Input Bar */}
        <div className={`p-3 border-t ${
          isLightMode ? 'bg-[#F8F9F7] border-[#D8DFD9]' : 'bg-[#171C19] border-[#2B352F]'
        }`}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendMessage();
            }}
            className={`flex items-center gap-2 border rounded-2xl px-3 py-1.5 transition-colors shadow-inner ${
              isLightMode
                ? 'bg-white border-[#D8DFD9] focus-within:border-[#1F5E4B]'
                : 'bg-[#111513] border-[#2B352F] focus-within:border-[#3FB58E]'
            }`}
          >
            <input
              type="text"
              value={inputVal}
              onChange={(e) => setInputVal(e.target.value)}
              placeholder={t(lang, 'chatPlaceholder')}
              aria-label={t(lang, 'chatPlaceholder')}
              disabled={isProcessing}
              className={`flex-1 bg-transparent text-xs py-1.5 ${isEn ? 'text-left' : 'text-right'} font-body focus:outline-none ${
                isLightMode ? 'text-[#181D1A] placeholder-[#6F7B74]' : 'text-[#ECEFEA] placeholder-[#7B8881]'
              }`}
            />
            <button
              type="submit"
              disabled={!inputVal.trim() || isProcessing}
              aria-label={isEn ? 'Send message' : 'שלח הודעה'}
              title={isEn ? 'Send message' : 'שלח הודעה'}
              className={`w-8 h-8 rounded-xl disabled:opacity-30 flex items-center justify-center transition flex-shrink-0 font-bold ${
                isLightMode
                  ? 'bg-[#1F5E4B] hover:bg-[#174839] bg-cypress text-pure-white'
                  : 'bg-[#3FB58E] hover:bg-[#4EC59D] text-[#0B1612]'
              }`}
              style={isLightMode ? { color: '#FFFFFF' } : undefined}
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
          <div className={`flex items-center justify-center text-[10px] mt-2 px-1 ${
            isLightMode ? 'text-slate-500' : 'text-zinc-500'
          }`}>
            <span>{t(lang, 'chatFooter')}</span>
          </div>
        </div>

        {/* Audit Log Modal */}
        {showAuditModal && (
          <div className={`fixed inset-0 z-50 flex items-center justify-center p-3 rounded-3xl animate-fade-in ${
            isLightMode ? 'bg-slate-900/20 backdrop-blur-[2px]' : 'bg-black/70 backdrop-blur-sm'
          }`} dir="rtl">
            <div className={`relative w-full border rounded-2xl shadow-2xl p-4 flex flex-col gap-3 max-h-full overflow-y-auto ${
              isLightMode
                ? 'bg-white border-slate-200 text-slate-900 shadow-xl'
                : 'bg-zinc-900 border-white/10 text-zinc-100'
            }`}>
              {/* Header */}
              <div className={`flex items-center justify-between border-b pb-3 ${
                isLightMode ? 'border-slate-200' : 'border-white/10'
              }`}>
                <div className="flex items-center gap-2.5">
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                    isLightMode
                      ? 'bg-teal-50 border border-teal-200 text-teal-700'
                      : 'bg-amber-500/10 border border-amber-500/20 text-amber-400'
                  }`}>
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className={`text-sm font-bold ${isLightMode ? 'text-slate-900' : 'text-white'}`}>שליחת לוג ובקרת איכות</h3>
                    <p className={`text-[11px] ${isLightMode ? 'text-slate-500' : 'text-zinc-400'}`}>פרוטוקול השיחה מתועד ומוכן לשיתוף</p>
                  </div>
                </div>
                <button
                  onClick={() => setShowAuditModal(false)}
                  className={`w-7 h-7 rounded-lg flex items-center justify-center transition ${
                    isLightMode ? 'bg-slate-100 hover:bg-slate-200 text-slate-500' : 'bg-white/5 hover:bg-white/10 text-zinc-400 hover:text-white'
                  }`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Auto-copy Alert */}
              <div className={`p-3 rounded-xl border flex items-start gap-2.5 ${
                isLightMode
                  ? 'bg-teal-50/80 border-teal-200 text-teal-900'
                  : 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-300'
              }`}>
                <Check className={`w-4 h-4 shrink-0 mt-0.5 ${isLightMode ? 'text-teal-600' : 'text-emerald-400'}`} />
                <p className="text-xs leading-relaxed">
                  <strong>הפרוטוקול המלא וה-JSON הועתקו ללוח!</strong> כעת תוכלו לשתף אותו ישירות או להדביקו בכל מקום.
                </p>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col gap-2.5">
                {/* Native Mobile Share */}
                {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                  <button
                    onClick={async () => {
                      await AgentAuditLogger.shareAuditLog();
                      setShowAuditModal(false);
                    }}
                    className={`w-full p-3.5 rounded-xl border flex items-center gap-3 transition group text-right shadow-sm ${
                      isLightMode
                        ? 'bg-teal-600 hover:bg-teal-700 border-teal-700 text-white'
                        : 'bg-accent/20 hover:bg-accent/30 border border-accent/40 text-white'
                    }`}
                  >
                    <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                      isLightMode ? 'bg-white/20 text-white' : 'bg-accent/20 text-accent'
                    }`}>
                      <Share2 className="w-4 h-4" />
                    </div>
                    <div className="flex-1">
                      <div className="text-xs font-bold text-white">שיתוף ישיר בנייד (WhatsApp / Drive / מייל)</div>
                      <div className={`text-[10px] ${isLightMode ? 'text-teal-100' : 'text-zinc-400'}`}>פתיחת תפריט השיתוף הטבעי של הטלפון לשליחה מיידית</div>
                    </div>
                  </button>
                )}

                {/* GitHub Issue with Ultra-Short URL */}
                <button
                  onClick={() => {
                    AgentAuditLogger.openGitHubIssueReport();
                    setShowAuditModal(false);
                  }}
                  className={`w-full p-3.5 rounded-xl border flex items-center gap-3 transition group text-right ${
                    isLightMode
                      ? 'bg-amber-50/70 hover:bg-amber-100/70 border-amber-200 text-slate-800'
                      : 'bg-white/[0.04] hover:bg-white/[0.08] border-white/10 text-white'
                  }`}
                >
                  <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                    isLightMode ? 'bg-amber-100 text-amber-700' : 'bg-amber-500/10 text-amber-400'
                  }`}>
                    <Bug className="w-4 h-4" />
                  </div>
                  <div className="flex-1">
                    <div className="text-xs font-bold">פתיחה ב-GitHub Issues</div>
                    <div className={`text-[10px] ${isLightMode ? 'text-slate-500' : 'text-zinc-400'}`}>פתיחת דיווח קצר ונקי (עשו 'הדבק' כדי לצרף את הלוג המלא)</div>
                  </div>
                </button>

                {/* Download JSON File */}
                <button
                  onClick={() => {
                    AgentAuditLogger.exportAsJsonFile();
                    setExportedAudit(true);
                    setTimeout(() => setExportedAudit(false), 2000);
                  }}
                  className={`w-full p-3.5 rounded-xl border flex items-center gap-3 transition group text-right ${
                    isLightMode
                      ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800'
                      : 'bg-white/[0.04] hover:bg-white/[0.08] border-white/10 text-white'
                  }`}
                >
                  <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                    isLightMode ? 'bg-slate-200 text-slate-700' : 'bg-emerald-500/10 text-emerald-400'
                  }`}>
                    <Download className="w-4 h-4" />
                  </div>
                  <div className="flex-1">
                    <div className="text-xs font-bold">הורדת קובץ לוג (JSON)</div>
                    <div className={`text-[10px] ${isLightMode ? 'text-slate-500' : 'text-zinc-400'}`}>שמירת קובץ הנתונים המלא ישירות למכשיר</div>
                  </div>
                </button>
              </div>

              {/* Close Footer */}
              <div className={`pt-2 border-t flex justify-end ${isLightMode ? 'border-slate-200' : 'border-white/10'}`}>
                <button
                  onClick={() => setShowAuditModal(false)}
                  className={`px-4 py-1.5 text-xs font-medium rounded-lg transition ${
                    isLightMode ? 'bg-slate-100 hover:bg-slate-200 text-slate-700' : 'bg-white/10 hover:bg-white/15 text-zinc-300'
                  }`}
                >
                  סגור
                </button>
              </div>
            </div>
          </div>
        )}

      </div>
  );
}
