import React, { useState, useEffect, useMemo, useRef } from 'react';
import { initializeApp } from 'firebase/app';
import {
  getAuth,
  signInAnonymously,
  signInWithCustomToken,
  onAuthStateChanged,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  setDoc,
  updateDoc,
  onSnapshot,
  collection,
} from 'firebase/firestore';
import {
  Bell,
  CheckCircle2,
  Clock,
  ExternalLink,
  ShieldCheck,
  User,
  Settings,
  Edit3,
  Copy,
  Check,
  Lock,
  LogOut,
  RefreshCw,
  MessageCircle,
  AlertCircle,
  Calendar,
  ChevronRight,
  Smartphone,
  Sparkles,
  FileText,
  X,
  Delete,
  Zap,
  Share2,
  Type,
  RotateCcw,
  Eye,
  Layers,
  Download,
  Flame,
  Trophy,
  Medal,
  Send,
  History,
  BellRing,
  CheckSquare,
  Square,
  ThumbsUp,
  Frown,
} from 'lucide-react';

// ============================================================================
// INICIALIZACIÓN DE FIREBASE (Reglas estrictas del entorno)
// ============================================================================
const firebaseConfig = {
  apiKey: "AIzaSyDp0COrIx-j5IWEnFkfy047WtTWBk_oxVY",
  authDomain: "control-semanal-kine.firebaseapp.com",
  projectId: "control-semanal-kine",
  storageBucket: "control-semanal-kine.firebasestorage.app",
  messagingSenderId: "101574175787",
  appId: "1:101574175787:web:38f1531ff1915ea50e4e6e"
};
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const appId = typeof __app_id !== 'undefined' ? __app_id : 'kine-sports-app';

// ============================================================================
// TEXTOS ORIGINALES EDITABLES POR EL STAFF KINÉ
// ============================================================================
const DEFAULT_TEXTS = {
  brandSubtitle: 'KINESIOLOGÍA DEPORTIVA\nY FUNCIONAL.',
  homeTitle: 'Control Semanal de Jugadores',
  homeDescription:
    'Seleccioná tu nombre e ingresá tu PIN para acceder a tu formulario semanal y ver tu posición en el ranking.',
  playerGreeting: 'Hola, {nombre}',
  pendingBadge: 'PENDIENTE ESTA SEMANA',
  pendingCardTitle: 'Formulario de Monitoreo Semanal',
  pendingInstruction:
    'Completá el formulario a continuación. Al presionar Enviar al final del cuestionario, quedará registrado automáticamente y sumará +1 a tu racha.',
  openFormButton: '¿Problemas de carga? Abrir externo',
  completedBadge: 'AL DÍA',
  completedTitle: '¡Formulario recibido y racha actualizada!',
  completedMessage:
    'Tu registro de esta semana ya fue guardado automáticamente. ¡Excelente compromiso con tu entrenamiento!',
  notifSunday:
    'Hola {nombre}, ya está disponible tu formulario semanal de KINÉ. Ingresá a la app para completarlo y mantener tu racha.',
  notifMonday:
    'Hola {nombre}, te recordamos completar tu formulario semanal de KINÉ para no perder tu racha semanal.',
  notifTuesday:
    '¡Buen día {nombre}! Último recordatorio: por favor completá tu formulario de KINÉ antes de entrenar.',
};

// ============================================================================
// UTILIDADES DE CICLO SEMANAL (REINICIO AUTOMÁTICO: DOMINGO 00:00:00 HS)
// ============================================================================
const getCurrentSundayWeekInfo = () => {
  const now = new Date();
  const dayOfWeek = now.getDay(); // 0 = Domingo, 1 = Lunes ... 6 = Sábado

  // Inicio exacto de la semana actual: Domingo 00:00:00 hs (hora local)
  const sundayStart = new Date(now);
  sundayStart.setDate(now.getDate() - dayOfWeek);
  sundayStart.setHours(0, 0, 0, 0);

  const yyyy = sundayStart.getFullYear();
  const mm = String(sundayStart.getMonth() + 1).padStart(2, '0');
  const dd = String(sundayStart.getDate()).padStart(2, '0');
  const currentWeekId = `${yyyy}-${mm}-${dd}`; // Identificador único del Domingo 00:00 hs

  // Domingo anterior (para verificar quién completó la semana pasada al cerrar ciclo)
  const prevSunday = new Date(sundayStart);
  prevSunday.setDate(sundayStart.getDate() - 7);
  const pY = prevSunday.getFullYear();
  const pM = String(prevSunday.getMonth() + 1).padStart(2, '0');
  const pD = String(prevSunday.getDate()).padStart(2, '0');
  const previousWeekId = `${pY}-${pM}-${pD}`;

  // Número de semana del año para mostrar etiqueta clara
  const startOfYear = new Date(yyyy, 0, 1);
  const daysSinceStart = Math.floor((sundayStart - startOfYear) / 86400000);
  const weekNumber = Math.max(1, Math.ceil((daysSinceStart + startOfYear.getDay() + 1) / 7));

  const months = [
    'Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun',
    'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic',
  ];
  const label = `Semana #${weekNumber} · Dom ${sundayStart.getDate()} ${months[sundayStart.getMonth()]}`;

  return {
    currentWeekId,
    previousWeekId,
    weekNumber,
    year: yyyy,
    label,
    sundayDate: sundayStart,
  };
};

const formatTimestamp = (isoString) => {
  if (!isoString) return '';
  try {
    const d = new Date(isoString);
    const days = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
    const hours = String(d.getHours()).padStart(2, '0');
    const mins = String(d.getMinutes()).padStart(2, '0');
    return `${days[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1} · ${hours}:${mins} hs`;
  } catch {
    return '';
  }
};

// Detecta la plataforma del dispositivo del jugador para guiar la activación Push
const detectDevicePlatform = () => {
  if (typeof navigator === 'undefined') {
    return { os: 'Desconocido', isIOS: false, isStandalone: false };
  }
  const ua = navigator.userAgent || '';
  const isIOS =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  const isStandalone =
    (typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(display-mode: standalone)').matches) ||
    window.navigator.standalone === true;

  let os = 'Computadora / Web';
  if (isIOS) os = isStandalone ? 'iPhone (App Instalada)' : 'iPhone / iPad (Safari)';
  else if (isAndroid) os = isStandalone ? 'Android (App Instalada)' : 'Android (Chrome)';

  return { os, isIOS, isAndroid, isStandalone };
};

// Convierte cualquier link de Google Forms en formato embebido (?embedded=true)
const getEmbeddableFormUrl = (url) => {
  if (!url) return '';
  const trimmed = url.trim();
  if (trimmed.includes('embedded=true')) return trimmed;
  if (trimmed.includes('docs.google.com/forms')) {
    const separator = trimmed.includes('?') ? '&' : '?';
    return `${trimmed}${separator}embedded=true`;
  }
  return trimmed;
};

// Reemplaza la variable {nombre} dinámicamente en cualquier texto editable
const interpolateText = (template, playerName = '') => {
  if (!template) return '';
  return template.replace(/\{nombre\}/gi, playerName || 'Jugador');
};

// ============================================================================
// REGLA VISUAL DE INSIGNIA DE RACHA SEMANAL KINÉ (0 -> 😢 | 1..3 -> 👍 | 4+ -> 🔥)
// ============================================================================
const getStreakBadge = (rawStreak) => {
  const streak = Math.max(0, Number(rawStreak) || 0);

  if (streak === 0) {
    return {
      streak,
      emoji: '😢',
      IconComp: Frown,
      shortText: '0 sem.',
      longText: '0 semanas seguidas',
      motivational: '¡Completá hoy tu formulario para arrancar tu racha!',
      pillClass:
        'bg-slate-800/90 border-amber-500/30 text-amber-200/90',
      cardBorderClass: 'border-amber-500/30 bg-[#090D16]',
      textClass: 'text-amber-200',
    };
  }

  if (streak >= 1 && streak <= 3) {
    return {
      streak,
      emoji: '👍',
      IconComp: ThumbsUp,
      shortText: `${streak} sem.`,
      longText: `${streak} ${streak === 1 ? 'semana seguida' : 'semanas seguidas'}`,
      motivational: `¡Buen ritmo! A las 4 seguidas encendés el fueguito 🔥`,
      pillClass:
        'bg-[#1B9AD6]/15 border-[#1B9AD6]/45 text-sky-300',
      cardBorderClass: 'border-[#1B9AD6]/45 bg-[#090D16]',
      textClass: 'text-sky-300',
    };
  }

  return {
    streak,
    emoji: '🔥',
    IconComp: Flame,
    shortText: `${streak} sem.`,
    longText: `${streak} semanas seguidas`,
    motivational: '¡Racha encendida! Compromiso de élite con tu preparación.',
    pillClass:
      'bg-[#F37021]/20 border-[#F37021]/60 text-orange-300 shadow-[0_0_12px_rgba(243,112,33,0.28)]',
    cardBorderClass:
      'border-[#F37021]/60 bg-gradient-to-br from-[#F37021]/10 to-[#090D16] shadow-[0_0_16px_rgba(243,112,33,0.16)]',
    textClass: 'text-orange-300',
  };
};

// ============================================================================
// COMPONENTE LOGO VECTORIAL FIEL AL OFICIAL DE "KINÉ"
// ============================================================================
const KineLogo = ({
  size = 'md',
  showSubtitle = true,
  subtitleText = DEFAULT_TEXTS.brandSubtitle,
}) => {
  const dimensions = {
    sm: { svgH: 44, titleSize: 'text-2xl', subSize: 'text-[8.5px]' },
    md: { svgH: 62, titleSize: 'text-4xl', subSize: 'text-[10px]' },
    lg: { svgH: 80, titleSize: 'text-5xl', subSize: 'text-xs' },
  }[size];

  const subtitleLines = (subtitleText || DEFAULT_TEXTS.brandSubtitle).split('\n');

  return (
    <div className="inline-flex items-center gap-3 select-none">
      {/* Dos trazos curvos verticales estilizados: Naranja #F37021 ")" y Azul #1D9AD6 "(" */}
      <svg
        height={dimensions.svgH}
        viewBox="0 0 78 112"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0 drop-shadow-[0_0_12px_rgba(243,112,33,0.22)]"
      >
        {/* Arco izquierdo más alto Naranja KINÉ (#F37021) curvado hacia la derecha ")" */}
        <path
          d="M7 5C5 3 10 2 13 6C33 34 39 70 16 106C14 109 10 108 12 104C29 70 24 36 7 5Z"
          fill="#F37021"
        />
        {/* Arco derecho más corto Azul KINÉ (#1D9AD6) curvado hacia la izquierda "(" */}
        <path
          d="M63 27C65 24 69 26 67 30C52 51 52 70 68 90C70 93 66 95 63 92C43 71 43 50 63 27Z"
          fill="#1D9AD6"
        />
      </svg>

      {/* Texto "KINÉ" + Subtítulo institucional */}
      <div className="flex flex-col justify-center">
        <span
          className={`${dimensions.titleSize} font-normal tracking-[0.09em] leading-none text-[#1D9AD6]`}
          style={{ fontFamily: 'Georgia, "Times New Roman", Times, serif' }}
        >
          KINÉ
        </span>
        {showSubtitle && (
          <div
            className={`${dimensions.subSize} mt-1.5 text-[#5CC3FA] tracking-[0.17em] leading-tight font-medium uppercase`}
            style={{ fontFamily: 'Georgia, "Times New Roman", Times, serif' }}
          >
            {subtitleLines.map((line, i) => (
              <div key={i}>{line}</div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// DATOS SEMILLA INICIALES (12 JUGADORES CON RACHA Y TOTAL ANUAL VARIADOS)
// ============================================================================
const SEED_STATS = [
  { streak: 8, totalYear: 34 },
  { streak: 6, totalYear: 31 },
  { streak: 5, totalYear: 29 },
  { streak: 4, totalYear: 27 },
  { streak: 4, totalYear: 25 },
  { streak: 3, totalYear: 24 },
  { streak: 2, totalYear: 22 },
  { streak: 2, totalYear: 20 },
  { streak: 1, totalYear: 19 },
  { streak: 1, totalYear: 17 },
  { streak: 0, totalYear: 15 },
  { streak: 0, totalYear: 14 },
];

const INITIAL_PLAYERS = Array.from({ length: 12 }, (_, idx) => {
  const num = idx + 1;
  const seed = SEED_STATS[idx] || { streak: 0, totalYear: 0 };
  return {
    id: `player_${String(num).padStart(2, '0')}`,
    order: num,
    name: `Jugador ${num}`,
    pin: '1234',
    phone: '',
    formPages: 1,
    formUrl:
      'https://docs.google.com/forms/d/e/1FAIpQLSc_ejemplo_individual/viewform',
    completed: false,
    completedAt: null,
    streak: seed.streak,
    totalYear: seed.totalYear,
    lastIncrementedWeekId: '',
    completions: {},
    pushEnabled: false,
    pushPlatform: '',
    pushUpdatedAt: null,
  };
});

const DEFAULT_CONFIG = {
  adminPin: '0000',
  currentWeekId: '',
  weeklyHistory: [], // Archivo histórico de cierres de cada domingo 00:00 hs
  publishedUrl: '',
  oneSignalAppId: '',
  schedules: {
    sundayOpen: '19:00',
    mondayReminder: '17:00',
    tuesdayFinal: '08:00',
  },
  texts: DEFAULT_TEXTS,
};

// ============================================================================
// COMPONENTE IFRAME CON DETECCIÓN AUTOMÁTICA DE ENVÍO (SIN BOTÓN EXTRA)
// ============================================================================
const AutoDetectGoogleForm = ({
  player,
  openButtonLabel,
  onAutoCompleted,
}) => {
  const [iframeLoads, setIframeLoads] = useState(0);
  const [iframeReady, setIframeReady] = useState(false);
  const requiredPages = Math.max(1, Number(player.formPages) || 1);
  const hasTriggeredRef = useRef(false);

  useEffect(() => {
    setIframeLoads(0);
    setIframeReady(false);
    hasTriggeredRef.current = false;
  }, [player.id, player.formUrl]);

  const handleIframeLoad = () => {
    setIframeReady(true);
    setIframeLoads((prev) => {
      const nextCount = prev + 1;
      if (nextCount > requiredPages && !hasTriggeredRef.current) {
        hasTriggeredRef.current = true;
        onAutoCompleted();
      }
      return nextCount;
    });
  };

  const embedUrl = getEmbeddableFormUrl(player.formUrl);
  const isPlaceholderUrl =
    !player.formUrl || player.formUrl.includes('1FAIpQLSc_ejemplo_individual');

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-2xl bg-[#090D16] border border-[#26334D] text-xs">
        <div className="flex items-center gap-2 text-sky-300 font-medium">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span>
            Detección automática activa
            {requiredPages > 1
              ? ` · Sección ${Math.min(iframeLoads || 1, requiredPages)} de ${requiredPages}`
              : ' · Suma +1 a tu racha apenas tocás "Enviar"'}
          </span>
        </div>

        <a
          href={player.formUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-slate-400 hover:text-white font-medium underline decoration-[#1D9AD6]"
        >
          <span>{openButtonLabel}</span>
          <ExternalLink className="w-3.5 h-3.5 text-[#1D9AD6]" />
        </a>
      </div>

      {isPlaceholderUrl ? (
        <div className="rounded-2xl bg-[#090D16] border border-dashed border-[#26334D] p-7 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#F37021]/15 border border-[#F37021]/30 flex items-center justify-center mx-auto">
            <FileText className="w-6 h-6 text-[#F37021]" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h4 className="text-sm font-bold text-white">
              Formulario de demostración listo para vincular
            </h4>
            <p className="text-xs text-slate-400 leading-relaxed">
              Desde <strong className="text-slate-200">Staff KINÉ</strong> pegá el link del Google Form individual de{' '}
              <strong className="text-white">{player.name}</strong>. Podés probar ahora mismo cómo sube automáticamente su racha y posición:
            </p>
          </div>
          <button
            type="button"
            onClick={onAutoCompleted}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-[#1D9AD6] to-[#29B6F6] hover:brightness-110 text-white text-xs font-bold shadow-lg transition-all"
          >
            <Sparkles className="w-4 h-4" />
            <span>Simular envío de Google Form (+1 Racha automática)</span>
          </button>
        </div>
      ) : (
        <div className="relative rounded-2xl overflow-hidden border border-[#26334D] bg-white shadow-2xl">
          {!iframeReady && (
            <div className="absolute inset-0 bg-[#111827] flex flex-col items-center justify-center gap-2 z-10 text-slate-300 text-xs">
              <RefreshCw className="w-5 h-5 animate-spin text-[#1D9AD6]" />
              <span>Cargando formulario individual de {player.name}...</span>
            </div>
          )}
          <iframe
            title={`Google Form - ${player.name}`}
            src={embedUrl}
            onLoad={handleIframeLoad}
            className="w-full h-[560px] sm:h-[620px] border-0"
          />
        </div>
      )}
    </div>
  );
};

// ============================================================================
// MODAL / PANTALLA: TABLA DE POSICIONES COMPETITIVA KINÉ
// ============================================================================
const LeaderboardModal = ({
  isOpen,
  onClose,
  players,
  currentWeekId,
  weekLabel,
  highlightPlayerId,
}) => {
  const [sortBy, setSortBy] = useState('streak'); // 'streak' | 'totalYear'

  const sortedPlayers = useMemo(() => {
    const copy = [...players];
    copy.sort((a, b) => {
      const aStreak = Number(a.streak) || 0;
      const bStreak = Number(b.streak) || 0;
      const aTotal = Number(a.totalYear) || 0;
      const bTotal = Number(b.totalYear) || 0;

      if (sortBy === 'streak') {
        if (bStreak !== aStreak) return bStreak - aStreak;
        if (bTotal !== aTotal) return bTotal - aTotal;
      } else {
        if (bTotal !== aTotal) return bTotal - aTotal;
        if (bStreak !== aStreak) return bStreak - aStreak;
      }
      return (a.order || 0) - (b.order || 0);
    });
    return copy;
  }, [players, sortBy]);

  if (!isOpen) return null;

  const renderRankBadge = (position) => {
    if (position === 1) {
      return (
        <div className="w-8 h-8 rounded-xl bg-amber-400/20 border border-amber-400/60 flex items-center justify-center text-amber-300 font-black text-xs shadow-[0_0_12px_rgba(251,191,36,0.25)]">
          🥇
        </div>
      );
    }
    if (position === 2) {
      return (
        <div className="w-8 h-8 rounded-xl bg-slate-300/20 border border-slate-300/50 flex items-center justify-center text-slate-200 font-black text-xs">
          🥈
        </div>
      );
    }
    if (position === 3) {
      return (
        <div className="w-8 h-8 rounded-xl bg-orange-500/20 border border-orange-400/50 flex items-center justify-center text-orange-300 font-black text-xs">
          🥉
        </div>
      );
    }
    return (
      <div className="w-8 h-8 rounded-xl bg-[#090D16] border border-[#26334D] flex items-center justify-center text-slate-400 font-bold text-xs">
        #{position}
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-5">
      <div className="w-full max-w-2xl rounded-3xl bg-[#111827] border border-[#26334D] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Cabecera deportiva */}
        <div className="p-5 sm:p-6 bg-gradient-to-r from-[#182235] via-[#111827] to-[#182235] border-b border-[#26334D] flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#F37021]">
              <Trophy className="w-3.5 h-3.5" />
              <span>Competencia Anual del Plantel · {weekLabel}</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-white">
              Tabla de Posiciones KINÉ
            </h2>
            <p className="text-xs text-slate-400">
              Completá tu formulario cada semana antes del cierre de los domingos para sostener tu racha.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-[#090D16] hover:bg-slate-800 border border-[#26334D] text-slate-300 hover:text-white transition-all"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Selector de criterio de ordenamiento */}
        <div className="px-5 py-3.5 bg-[#090D16]/70 border-b border-[#26334D] flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-slate-400 font-medium">
            Ordenar ranking por:
          </span>
          <div className="inline-flex p-1 rounded-xl bg-[#182235] border border-[#26334D]">
            <button
              type="button"
              onClick={() => setSortBy('streak')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all ${
                sortBy === 'streak'
                  ? 'bg-[#F37021] text-white shadow-md'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Flame className="w-3.5 h-3.5" />
              <span>Por Racha Semanal</span>
            </button>
            <button
              type="button"
              onClick={() => setSortBy('totalYear')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all ${
                sortBy === 'totalYear'
                  ? 'bg-[#1D9AD6] text-white shadow-md'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Por Total del Año</span>
            </button>
          </div>
        </div>

        {/* Lista de los 12 jugadores */}
        <div className="overflow-y-auto p-4 sm:p-5 space-y-2.5 flex-1">
          {sortedPlayers.map((p, index) => {
            const pos = index + 1;
            const isMe = p.id === highlightPlayerId;
            const isWeekDone =
              Boolean(p.completed) || Boolean(p.completions?.[currentWeekId]);
            const streakBadge = getStreakBadge(p.streak);
            const totalVal = Number(p.totalYear) || 0;
            const totalPct = Math.min(100, Math.round((totalVal / 52) * 100));

            return (
              <div
                key={p.id}
                className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 transition-all ${
                  isMe
                    ? 'bg-gradient-to-r from-[#F37021]/20 via-[#182235] to-[#1B9AD6]/15 border-[#F37021] shadow-[0_0_18px_rgba(243,112,33,0.18)]'
                    : pos <= 3
                    ? 'bg-[#182235] border-[#26334D]'
                    : 'bg-[#182235]/60 border-[#26334D]/70'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  {renderRankBadge(pos)}
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm sm:text-base text-white truncate">
                        {p.name}
                      </span>
                      {isMe && (
                        <span className="px-2 py-0.5 rounded-md bg-[#F37021] text-white text-[10px] font-black uppercase tracking-wider shrink-0">
                          VOS
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex items-center gap-2 text-[11px]">
                      {isWeekDone ? (
                        <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                          <CheckCircle2 className="w-3 h-3" />
                          Al día esta semana
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-slate-400">
                          <Clock className="w-3 h-3 text-[#F37021]" />
                          Pendiente esta semana
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Columnas siempre visibles: Racha Semanal (😢 / 👍 / 🔥) y Total del Año con barra */}
                <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                  <div
                    className={`px-3 py-1.5 rounded-xl border text-center min-w-[82px] ${
                      sortBy === 'streak'
                        ? streakBadge.pillClass
                        : 'bg-[#090D16] border-[#26334D]'
                    }`}
                  >
                    <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                      Racha
                    </div>
                    <div
                      className={`text-sm font-extrabold flex items-center justify-center gap-1 ${streakBadge.textClass}`}
                    >
                      <span>{streakBadge.emoji}</span>
                      <span>{streakBadge.shortText}</span>
                    </div>
                  </div>

                  <div
                    className={`px-3 py-1.5 rounded-xl border text-center min-w-[90px] ${
                      sortBy === 'totalYear'
                        ? 'bg-[#1B9AD6]/20 border-[#1B9AD6]/60'
                        : 'bg-[#090D16] border-[#26334D]'
                    }`}
                  >
                    <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                      Total Año
                    </div>
                    <div className="text-sm font-extrabold text-sky-300">
                      {totalVal}{' '}
                      <span className="text-[11px] font-normal text-slate-400">
                        / 52
                      </span>
                    </div>
                    <div className="mt-1 w-full h-1 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-[#1B9AD6]"
                        style={{ width: `${totalPct}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="px-5 py-3.5 bg-[#090D16] border-t border-[#26334D] flex items-center justify-between text-[11px] text-slate-400">
          <span>Reinicio semanal automático: Domingos 00:00 hs</span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-[#182235] hover:bg-slate-700 text-white font-bold text-xs transition-all"
          >
            Cerrar Tabla
          </button>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// COMPONENTE PRINCIPAL DE LA APLICACIÓN
// ============================================================================
export default function App() {
  const [user, setUser] = useState(null);
  const [loadingData, setLoadingData] = useState(true);
  const [dbError, setDbError] = useState(null);

  const [players, setPlayers] = useState([]);
  const [config, setConfig] = useState(DEFAULT_CONFIG);

  // Dispositivo Recordado en este Celular (Auto-login para no pedir PIN cada domingo)
  const [rememberDeviceCheckbox, setRememberDeviceCheckbox] = useState(true);
  const [rememberedPlayerId, setRememberedPlayerId] = useState(() => {
    try {
      return window.localStorage.getItem('kine_remembered_player') || '';
    } catch {
      return '';
    }
  });
  const [rememberedAdmin, setRememberedAdmin] = useState(() => {
    try {
      return window.localStorage.getItem('kine_remembered_admin') === 'true';
    } catch {
      return false;
    }
  });
  const hasAutoLoggedRef = useRef(false);
  const rolloverRunningRef = useRef(false);

  // Vistas: 'home' | 'pin_player' | 'pin_admin' | 'player_dashboard' | 'admin_dashboard'
  const [view, setView] = useState('home');
  const [selectedPlayerId, setSelectedPlayerId] = useState(null);
  const [enteredPin, setEnteredPin] = useState('');
  const [pinError, setPinError] = useState('');

  // Modal de Tabla de Posiciones Competitiva
  const [showLeaderboard, setShowLeaderboard] = useState(false);

  // Celebración al subir racha automáticamente
  const [justAutoCompleted, setJustAutoCompleted] = useState(false);
  const [showFormAgain, setShowFormAgain] = useState(false);

  // Estado y plataforma de Notificaciones Push
  const [notifPermission, setNotifPermission] = useState(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );
  const deviceInfo = useMemo(() => detectDevicePlatform(), []);

  const [toast, setToast] = useState(null);
  const lastAutoAlertRef = useRef('');

  // Pestañas del Panel Staff KINÉ:
  // 'players' | 'texts' | 'share' | 'automation' | 'settings'
  const [adminTab, setAdminTab] = useState('players');
  const [statusFilter, setStatusFilter] = useState('all');
  const [editingPlayer, setEditingPlayer] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);

  // Borradores de Edición de Textos y Configuración
  const [textsDraft, setTextsDraft] = useState(DEFAULT_TEXTS);
  const [savingTexts, setSavingTexts] = useState(false);
  const [previewMode, setPreviewMode] = useState('pending');

  const [scheduleDraft, setScheduleDraft] = useState(DEFAULT_CONFIG.schedules);
  const [newAdminPin, setNewAdminPin] = useState('');
  const [publishedUrlDraft, setPublishedUrlDraft] = useState('');
  const [oneSignalAppIdDraft, setOneSignalAppIdDraft] = useState('');
  const [copiedKey, setCopiedKey] = useState('');

  // Información de la semana actual (Reinicio: Domingo 00:00:00 hs)
  const [weekClockTick, setWeekClockTick] = useState(0);
  const activeWeek = useMemo(() => getCurrentSundayWeekInfo(), [weekClockTick]);

  // Reloj que verifica cada 30 seg si cruzó las 00:00 hs de un nuevo Domingo
  useEffect(() => {
    const timer = setInterval(() => {
      setWeekClockTick((t) => t + 1);
    }, 30000);
    return () => clearInterval(timer);
  }, []);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4200);
  };

  const copyToClipboard = (text, key, successMsg) => {
    navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    showToast(successMsg);
    setTimeout(() => setCopiedKey(''), 2500);
  };

  // --------------------------------------------------------------------------
  // 1. AUTENTICACIÓN FIREBASE (Regla 3)
  // --------------------------------------------------------------------------
  useEffect(() => {
    const initAuth = async () => {
      try {
          await signInAnonymously(auth);
      } catch (err) {
        console.error('Error iniciando sesión en Firebase:', err);
        setDbError('No se pudo conectar con la base de datos en tiempo real.');
      }
    };
    initAuth();

    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
    });
    return () => unsubscribe();
  }, []);

  // --------------------------------------------------------------------------
  // 2. LECTURA Y AUTO-SEMBRADO EN FIRESTORE (Reglas 1 y 2)
  // --------------------------------------------------------------------------
  useEffect(() => {
    if (!user) return;

    const playersColRef = collection(
      db,
      'artifacts',
      appId,
      'public',
      'data',
      'kine_players'
    );
    const configDocRef = doc(
      db,
      'artifacts',
      appId,
      'public',
      'data',
      'kine_settings',
      'general'
    );

    const unsubPlayers = onSnapshot(
      playersColRef,
      async (snapshot) => {
        if (snapshot.empty) {
          try {
            await Promise.all(
              INITIAL_PLAYERS.map((p) =>
                setDoc(
                  doc(
                    db,
                    'artifacts',
                    appId,
                    'public',
                    'data',
                    'kine_players',
                    p.id
                  ),
                  p
                )
              )
            );
          } catch (seedErr) {
            console.error('Error sembrando 12 jugadores:', seedErr);
          }
        } else {
          const list = snapshot.docs.map((d, idx) => {
            const raw = d.data();
            const fallbackStats = SEED_STATS[idx] || { streak: 0, totalYear: 0 };
            return {
              formPages: 1,
              completed: false,
              completedAt: null,
              streak:
                typeof raw.streak === 'number'
                  ? raw.streak
                  : fallbackStats.streak,
              totalYear:
                typeof raw.totalYear === 'number'
                  ? raw.totalYear
                  : fallbackStats.totalYear,
              pushEnabled: Boolean(raw.pushEnabled),
              pushPlatform: raw.pushPlatform || '',
              ...raw,
              id: d.id,
            };
          });
          list.sort((a, b) => (a.order || 0) - (b.order || 0));
          setPlayers(list);
        }
        setLoadingData(false);
      },
      (err) => {
        console.error('Error escuchando jugadores:', err);
        setDbError('Error sincronizando datos del plantel.');
        setLoadingData(false);
      }
    );

    const unsubConfig = onSnapshot(
      configDocRef,
      async (docSnap) => {
        if (!docSnap.exists()) {
          try {
            const initialWeek = getCurrentSundayWeekInfo();
            await setDoc(configDocRef, {
              ...DEFAULT_CONFIG,
              currentWeekId: initialWeek.currentWeekId,
            });
          } catch (e) {
            console.error('Error creando configuración inicial:', e);
          }
        } else {
          const raw = docSnap.data();
          const mergedTexts = { ...DEFAULT_TEXTS, ...(raw.texts || {}) };
          const mergedSchedules = {
            ...DEFAULT_CONFIG.schedules,
            ...(raw.schedules || {}),
          };
          const mergedConfig = {
            ...DEFAULT_CONFIG,
            ...raw,
            texts: mergedTexts,
            schedules: mergedSchedules,
          };
          setConfig(mergedConfig);
          setTextsDraft(mergedTexts);
          setScheduleDraft(mergedSchedules);
          setPublishedUrlDraft(raw.publishedUrl || '');
          setOneSignalAppIdDraft(raw.oneSignalAppId || '');
        }
      },
      (err) => {
        console.error('Error leyendo configuración:', err);
      }
    );

    return () => {
      unsubPlayers();
      unsubConfig();
    };
  }, [user]);

  // --------------------------------------------------------------------------
  // 3. AUTO-LOGIN SI EL JUGADOR ELIGIÓ "RECORDARME EN ESTE CELULAR"
  // --------------------------------------------------------------------------
 useEffect(() => {
    if (!loadingData && players.length > 0 && !hasAutoLoggedRef.current) {
      if (rememberedAdmin) {
        hasAutoLoggedRef.current = true;
        setView('admin_dashboard');
        return;
      }
      if (rememberedPlayerId) {
        const found = players.find((p) => p.id === rememberedPlayerId);
        if (found) {
          hasAutoLoggedRef.current = true;
          setSelectedPlayerId(found.id);
          setView('player_dashboard');
        }
      }
    }
  }, [loadingData, players, rememberedPlayerId, rememberedAdmin]);

  // --------------------------------------------------------------------------
  // 4. CIERRE Y REINICIO AUTOMÁTICO CADA DOMINGO A LAS 00:00 HS
  // --------------------------------------------------------------------------
  useEffect(() => {
    if (!user || loadingData || players.length === 0) return;
    if (rolloverRunningRef.current) return;

    const storedWeekId = config.currentWeekId;
    const calculatedWeekId = activeWeek.currentWeekId;

    // Primera inicialización de currentWeekId sin resetear rachas semilla
    if (!storedWeekId) {
      rolloverRunningRef.current = true;
      const configRef = doc(
        db,
        'artifacts',
        appId,
        'public',
        'data',
        'kine_settings',
        'general'
      );
      updateDoc(configRef, { currentWeekId: calculatedWeekId })
        .catch((e) => console.error('Error fijando currentWeekId inicial:', e))
        .finally(() => {
          rolloverRunningRef.current = false;
        });
      return;
    }

    // Si comenzó un nuevo Domingo (>= Domingo 00:00 hs y cambió el ID de semana)
    if (storedWeekId !== calculatedWeekId) {
      rolloverRunningRef.current = true;

      const performSundayMidnightRollover = async () => {
        try {
          const completedPlayers = players.filter(
            (p) =>
              Boolean(p.completed) || Boolean(p.completions?.[storedWeekId])
          );

          const archiveEntry = {
            weekId: storedWeekId,
            closedAt: new Date().toISOString(),
            completedCount: completedPlayers.length,
            totalPlayers: players.length,
            completedNames: completedPlayers.map((p) => p.name),
          };

          const existingHistory = Array.isArray(config.weeklyHistory)
            ? config.weeklyHistory
            : [];
          const updatedHistory = [archiveEntry, ...existingHistory].slice(0, 52);

          // 1) Pasar los 12 jugadores a Pendiente para la nueva semana;
          //    quien NO completó la semana que cerró pierde su racha actual (streak -> 0)
          await Promise.all(
            players.map((p) => {
              const didCompleteClosedWeek =
                Boolean(p.completed) || Boolean(p.completions?.[storedWeekId]);
              const nextStreak = didCompleteClosedWeek
                ? Number(p.streak) || 0
                : 0;

              return updateDoc(
                doc(
                  db,
                  'artifacts',
                  appId,
                  'public',
                  'data',
                  'kine_players',
                  p.id
                ),
                {
                  completed: false,
                  completedAt: null,
                  streak: nextStreak,
                }
              );
            })
          );

          // 2) Guardar nuevo currentWeekId y archivar resumen semanal
          await updateDoc(
            doc(
              db,
              'artifacts',
              appId,
              'public',
              'data',
              'kine_settings',
              'general'
            ),
            {
              currentWeekId: calculatedWeekId,
              weeklyHistory: updatedHistory,
            }
          );

          showToast(
            `Nuevo ciclo semanal iniciado (${activeWeek.label}). Semana anterior archivada.`
          );
        } catch (err) {
          console.error('Error en reinicio automático de Domingo 00:00 hs:', err);
        } finally {
          rolloverRunningRef.current = false;
        }
      };

      performSundayMidnightRollover();
    }
  }, [
    user,
    loadingData,
    players,
    config.currentWeekId,
    config.weeklyHistory,
    activeWeek.currentWeekId,
    activeWeek.label,
  ]);

  const uiTexts = useMemo(
    () => ({ ...DEFAULT_TEXTS, ...(config.texts || {}) }),
    [config.texts]
  );

  const currentPlayer = useMemo(
    () => players.find((p) => p.id === selectedPlayerId) || null,
    [players, selectedPlayerId]
  );

  // Verifica si un jugador completó la semana activa
  const isPlayerDoneThisWeek = (player) => {
    if (!player) return false;
    return (
      Boolean(player.completed) ||
      Boolean(player.completions?.[activeWeek.currentWeekId])
    );
  };

  // Calcula el puesto actual de un jugador en el Ranking por Racha
  const getPlayerRankPosition = (playerId) => {
    if (!playerId || players.length === 0) return 1;
    const sorted = [...players].sort((a, b) => {
      const sDiff = (Number(b.streak) || 0) - (Number(a.streak) || 0);
      if (sDiff !== 0) return sDiff;
      const tDiff = (Number(b.totalYear) || 0) - (Number(a.totalYear) || 0);
      if (tDiff !== 0) return tDiff;
      return (a.order || 0) - (b.order || 0);
    });
    const idx = sorted.findIndex((p) => p.id === playerId);
    return idx >= 0 ? idx + 1 : 1;
  };

  // --------------------------------------------------------------------------
  // 5. DISPARADOR LOCAL DE NOTIFICACIONES EN HORARIOS CONFIGURADOS
  // --------------------------------------------------------------------------
  useEffect(() => {
    if (notifPermission !== 'granted' || !currentPlayer) return;

    const checkScheduleTrigger = () => {
      if (isPlayerDoneThisWeek(currentPlayer)) return;

      const now = new Date();
      const day = now.getDay(); // 0=Dom, 1=Lun, 2=Mar
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(
        now.getMinutes()
      ).padStart(2, '0')}`;

      const sched = config.schedules || DEFAULT_CONFIG.schedules;
      let shouldNotify = false;
      let title = 'KINÉ · Control Semanal';
      let body = '';

      if (day === 0 && hhmm === sched.sundayOpen) {
        shouldNotify = true;
        title = 'KINÉ · Formulario Disponible';
        body = interpolateText(uiTexts.notifSunday, currentPlayer.name);
      } else if (day === 1 && hhmm === sched.mondayReminder) {
        shouldNotify = true;
        title = 'KINÉ · Recordatorio Semanal';
        body = interpolateText(uiTexts.notifMonday, currentPlayer.name);
      } else if (day === 2 && hhmm === sched.tuesdayFinal) {
        shouldNotify = true;
        title = 'KINÉ · Último Recordatorio';
        body = interpolateText(uiTexts.notifTuesday, currentPlayer.name);
      }

      const triggerId = `${activeWeek.currentWeekId}-${day}-${hhmm}`;
      if (shouldNotify && lastAutoAlertRef.current !== triggerId) {
        lastAutoAlertRef.current = triggerId;
        try {
          new Notification(title, { body });
        } catch (e) {
          console.warn('Error disparando notificación local:', e);
        }
      }
    };

    const interval = setInterval(checkScheduleTrigger, 30000);
    return () => clearInterval(interval);
  }, [
    notifPermission,
    currentPlayer,
    activeWeek.currentWeekId,
    config.schedules,
    uiTexts,
  ]);

  // --------------------------------------------------------------------------
  // ACTIVACIÓN Y PRUEBA DE NOTIFICACIONES PUSH EN EL CELULAR DEL JUGADOR
  // --------------------------------------------------------------------------
  const requestPushPermissionForPlayer = async (playerTarget) => {
    if (typeof Notification === 'undefined') {
      showToast(
        deviceInfo.isIOS && !deviceInfo.isStandalone
          ? 'En iPhone primero tocá Compartir -> "Agregar a inicio" para habilitar Push.'
          : 'Este navegador no soporta notificaciones Push directas.',
        'error'
      );
      return;
    }

    try {
      const result = await Notification.requestPermission();
      setNotifPermission(result);

      if (result === 'granted') {
        // Si hay OneSignal App ID cargado en la web publicada, etiqueta el celular con el jugador
        if (
          typeof window !== 'undefined' &&
          window.OneSignalDeferred &&
          playerTarget
        ) {
          window.OneSignalDeferred.push(async function (OneSignal) {
            try {
              await OneSignal.User.addTag('player_id', playerTarget.id);
              await OneSignal.User.addTag('jugador', playerTarget.name);
            } catch (tagErr) {
              console.warn('Aviso etiquetando OneSignal:', tagErr);
            }
          });
        }

        if (user && playerTarget) {
          await updateDoc(
            doc(
              db,
              'artifacts',
              appId,
              'public',
              'data',
              'kine_players',
              playerTarget.id
            ),
            {
              pushEnabled: true,
              pushPlatform: deviceInfo.os,
              pushUpdatedAt: new Date().toISOString(),
            }
          );
        }
        showToast('¡Notificaciones Push activadas y verificadas en tu ficha!');
        triggerTestPushOnDevice(playerTarget);
      } else {
        showToast(
          'Permiso bloqueado. Habilitalo desde el candado de la barra superior del navegador.',
          'error'
        );
      }
    } catch {
      showToast(
        'Abrí la app desde su link publicado en tu celular para activar Push.',
        'error'
      );
    }
  };

  const triggerTestPushOnDevice = (playerTarget) => {
    const pName = playerTarget?.name || 'Jugador';
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      try {
        new Notification('KINÉ · Aviso de Prueba Exitoso', {
          body: `¡Perfecto ${pName}! Tu celular ya está listo para recibir el formulario los domingos ${
            config.schedules?.sundayOpen || '19:00'
          } hs.`,
        });
        showToast('¡Aviso de prueba enviado a tu celular!');
        return;
      } catch {
        // Fallback visual si el entorno iframe restringe Notification constructor
      }
    }
    showToast(
      `Simulación de Push: "¡Perfecto ${pName}! Tu celular recibirá los avisos de KINÉ."`
    );
  };

  // Sincroniza automáticamente pushEnabled si el jugador ya tenía permiso granted
  useEffect(() => {
    if (
      user &&
      view === 'player_dashboard' &&
      currentPlayer &&
      notifPermission === 'granted' &&
      !currentPlayer.pushEnabled
    ) {
      updateDoc(
        doc(
          db,
          'artifacts',
          appId,
          'public',
          'data',
          'kine_players',
          currentPlayer.id
        ),
        {
          pushEnabled: true,
          pushPlatform: deviceInfo.os,
          pushUpdatedAt: new Date().toISOString(),
        }
      ).catch(() => {});
    }
  }, [user, view, currentPlayer, notifPermission, deviceInfo.os]);

  // --------------------------------------------------------------------------
  // TECLADO PIN (4 DÍGITOS) + GUARDADO DE "RECORDARME EN ESTE CELULAR"
  // --------------------------------------------------------------------------
  const handlePinDigit = (digit) => {
    if (enteredPin.length >= 4) return;
    const nextPin = enteredPin + digit;
    setEnteredPin(nextPin);
    setPinError('');

    if (nextPin.length === 4) {
      setTimeout(() => verifyPin(nextPin), 130);
    }
  };

  const handlePinBackspace = () => {
    setEnteredPin((prev) => prev.slice(0, -1));
    setPinError('');
  };

  const verifyPin = (pinToCheck) => {
    if (view === 'pin_player' && currentPlayer) {
      if (pinToCheck === (currentPlayer.pin || '1234')) {
        if (rememberDeviceCheckbox) {
          try {
            window.localStorage.setItem('kine_remembered_player', currentPlayer.id);
            window.localStorage.removeItem('kine_remembered_admin');
            setRememberedPlayerId(currentPlayer.id);
            setRememberedAdmin(false);
          } catch {}
        } else {
          try {
            window.localStorage.removeItem('kine_remembered_player');
            setRememberedPlayerId('');
          } catch {}
        }
        setEnteredPin('');
        setPinError('');
        setJustAutoCompleted(false);
        setShowFormAgain(false);
        setView('player_dashboard');
      } else {
        setPinError('PIN incorrecto. Consultá al staff de KINÉ.');
        setEnteredPin('');
      }
    } else if (view === 'pin_admin') {
      if (pinToCheck === (config.adminPin || '0000')) {
        if (rememberDeviceCheckbox) {
          try {
            window.localStorage.setItem('kine_remembered_admin', 'true');
            setRememberedAdmin(true);
          } catch {}
        } else {
          try {
            window.localStorage.removeItem('kine_remembered_admin');
            setRememberedAdmin(false);
          } catch {}
        }
        setEnteredPin('');
        setPinError('');
        setView('admin_dashboard');
      } else {
        setPinError('PIN de Staff KINÉ incorrecto.');
        setEnteredPin('');
      }
    }
  };

  // Vuelve a la pantalla de inicio SIN borrar el PIN recordado
  const handleBackToHome = () => {
    setEnteredPin('');
    setPinError('');
    setView('home');
  };

  // Solo si alguien quiere olvidar el PIN guardado en ese teléfono a propósito
  const handleForgetDevice = () => {
    try {
      window.localStorage.removeItem('kine_remembered_player');
      window.localStorage.removeItem('kine_remembered_admin');
    } catch {}
    setRememberedPlayerId('');
    setRememberedAdmin(false);
    setEnteredPin('');
    setPinError('');
    setSelectedPlayerId(null);
    setView('home');
    showToast('Se olvidó el PIN guardado en este teléfono.');
  };

  // --------------------------------------------------------------------------
  // GUARDADO AUTOMÁTICO DE FORMULARIO + INCREMENTO ÚNICO DE RACHA Y TOTAL ANUAL
  // --------------------------------------------------------------------------
  const handleMarkCompleted = async (
    playerObj,
    completedState = true,
    isAutomatic = false
  ) => {
    if (!user || !playerObj) return;
    try {
      const playerRef = doc(
        db,
        'artifacts',
        appId,
        'public',
        'data',
        'kine_players',
        playerObj.id
      );

      const weekId = activeWeek.currentWeekId;
      const nowIso = new Date().toISOString();
      const updatedCompletions = { ...(playerObj.completions || {}) };

      let nextStreak = Number(playerObj.streak) || 0;
      let nextTotalYear = Number(playerObj.totalYear) || 0;
      let nextLastIncWeek = playerObj.lastIncrementedWeekId || '';

      if (completedState) {
        updatedCompletions[weekId] = nowIso;
        // Incrementa racha y total del año UNA ÚNICA VEZ por semana activa
        if (nextLastIncWeek !== weekId) {
          nextStreak += 1;
          nextTotalYear = Math.min(52, nextTotalYear + 1);
          nextLastIncWeek = weekId;
        }
      } else {
        delete updatedCompletions[weekId];
        // Si el Staff revierte manualmente un completado de esta misma semana, descuenta ese +1
        if (nextLastIncWeek === weekId) {
          nextStreak = Math.max(0, nextStreak - 1);
          nextTotalYear = Math.max(0, nextTotalYear - 1);
          nextLastIncWeek = '';
        }
      }

      await updateDoc(playerRef, {
        completed: completedState,
        completedAt: completedState ? nowIso : null,
        completions: updatedCompletions,
        streak: nextStreak,
        totalYear: nextTotalYear,
        lastIncrementedWeekId: nextLastIncWeek,
      });

      if (completedState) {
        if (isAutomatic) {
          setJustAutoCompleted(true);
          setShowFormAgain(false);
        }
        showToast(
          `¡Registrado! ${playerObj.name} suma ${nextStreak} sem. de racha.`
        );
      } else {
        showToast(`${playerObj.name} volvió a estado Pendiente esta semana.`);
      }
    } catch (err) {
      console.error('Error guardando estado:', err);
      showToast('No se pudo actualizar el estado.', 'error');
    }
  };

  // --------------------------------------------------------------------------
  // ACCIONES DEL STAFF: GUARDAR JUGADOR (INCLUYE RACHA Y TOTAL AÑO), TEXTOS Y AJUSTES
  // --------------------------------------------------------------------------
  const handleSavePlayerEdit = async (e) => {
    e.preventDefault();
    if (!user || !editingPlayer) return;

    const cleanPin = (editingPlayer.pin || '').replace(/\D/g, '');
    if (cleanPin.length !== 4) {
      showToast('El PIN debe tener exactamente 4 dígitos numéricos.', 'error');
      return;
    }

    setSavingEdit(true);
    try {
      const playerRef = doc(
        db,
        'artifacts',
        appId,
        'public',
        'data',
        'kine_players',
        editingPlayer.id
      );
      await updateDoc(playerRef, {
        name: editingPlayer.name.trim() || `Jugador ${editingPlayer.order}`,
        pin: cleanPin,
        phone: (editingPlayer.phone || '').replace(/[^\d+]/g, ''),
        formPages: Math.max(1, Number(editingPlayer.formPages) || 1),
        formUrl: (editingPlayer.formUrl || '').trim(),
        streak: Math.max(0, Number(editingPlayer.streak) || 0),
        totalYear: Math.min(52, Math.max(0, Number(editingPlayer.totalYear) || 0)),
      });
      showToast(`Ficha, link y estadísticas de ${editingPlayer.name} actualizados.`);
      setEditingPlayer(null);
    } catch (err) {
      console.error('Error editando jugador:', err);
      showToast('Error al guardar cambios del jugador.', 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleSaveAllTexts = async (e) => {
    if (e) e.preventDefault();
    if (!user) return;
    setSavingTexts(true);
    try {
      const configRef = doc(
        db,
        'artifacts',
        appId,
        'public',
        'data',
        'kine_settings',
        'general'
      );
      await updateDoc(configRef, { texts: textsDraft });
      showToast('¡Todos los textos fueron actualizados en tiempo real!');
    } catch (err) {
      console.error('Error guardando textos:', err);
      showToast('No se pudieron guardar los textos.', 'error');
    } finally {
      setSavingTexts(false);
    }
  };

  const handleRestoreDefaultTexts = async () => {
    setTextsDraft(DEFAULT_TEXTS);
    if (!user) return;
    try {
      const configRef = doc(
        db,
        'artifacts',
        appId,
        'public',
        'data',
        'kine_settings',
        'general'
      );
      await updateDoc(configRef, { texts: DEFAULT_TEXTS });
      showToast('Textos originales de KINÉ restaurados.');
    } catch (err) {
      console.error('Error restaurando textos:', err);
    }
  };

  const handleSaveGeneralSettings = async (e) => {
    if (e) e.preventDefault();
    if (!user) return;

    const updates = {
      schedules: scheduleDraft,
      publishedUrl: publishedUrlDraft.trim(),
      oneSignalAppId: oneSignalAppIdDraft.trim(),
    };

    if (newAdminPin.trim() !== '') {
      const cleanAdminPin = newAdminPin.replace(/\D/g, '');
      if (cleanAdminPin.length !== 4) {
        showToast('El nuevo PIN de Staff debe tener 4 dígitos numéricos.', 'error');
        return;
      }
      updates.adminPin = cleanAdminPin;
    }

    try {
      const configRef = doc(
        db,
        'artifacts',
        appId,
        'public',
        'data',
        'kine_settings',
        'general'
      );
      await updateDoc(configRef, updates);
      setNewAdminPin('');
      showToast('Configuración general guardada correctamente.');
    } catch (err) {
      console.error('Error guardando configuración general:', err);
      showToast('No se pudieron guardar los ajustes.', 'error');
    }
  };

  const handleResetAllCurrentWeek = async () => {
    if (!user || players.length === 0) return;
    try {
      const weekId = activeWeek.currentWeekId;
      await Promise.all(
        players.map((p) => {
          const updatedCompletions = { ...(p.completions || {}) };
          delete updatedCompletions[weekId];

          let nextStreak = Number(p.streak) || 0;
          let nextTotalYear = Number(p.totalYear) || 0;
          let nextLastIncWeek = p.lastIncrementedWeekId || '';

          if (nextLastIncWeek === weekId) {
            nextStreak = Math.max(0, nextStreak - 1);
            nextTotalYear = Math.max(0, nextTotalYear - 1);
            nextLastIncWeek = '';
          }

          return updateDoc(
            doc(db, 'artifacts', appId, 'public', 'data', 'kine_players', p.id),
            {
              completed: false,
              completedAt: null,
              completions: updatedCompletions,
              streak: nextStreak,
              totalYear: nextTotalYear,
              lastIncrementedWeekId: nextLastIncWeek,
            }
          );
        })
      );
      showToast('Se reinició el estado de los 12 jugadores a Pendiente en la semana actual.');
    } catch (err) {
      console.error('Error reiniciando semana actual:', err);
      showToast('No se pudo reiniciar la semana actual.', 'error');
    }
  };

  const handleSimulateSundayRollover = async () => {
    if (!user || players.length === 0) return;
    try {
      const closedWeekLabel = `${activeWeek.currentWeekId} (Simulación)`;
      const completedPlayers = players.filter((p) => isPlayerDoneThisWeek(p));
      const archiveEntry = {
        weekId: closedWeekLabel,
        closedAt: new Date().toISOString(),
        completedCount: completedPlayers.length,
        totalPlayers: players.length,
        completedNames: completedPlayers.map((p) => p.name),
      };

      const existingHistory = Array.isArray(config.weeklyHistory)
        ? config.weeklyHistory
        : [];

      await Promise.all(
        players.map((p) => {
          const didComplete = isPlayerDoneThisWeek(p);
          const nextStreak = didComplete ? Number(p.streak) || 0 : 0;
          const updatedCompletions = { ...(p.completions || {}) };
          delete updatedCompletions[activeWeek.currentWeekId];

          return updateDoc(
            doc(db, 'artifacts', appId, 'public', 'data', 'kine_players', p.id),
            {
              completed: false,
              completedAt: null,
              completions: updatedCompletions,
              streak: nextStreak,
            }
          );
        })
      );

      await updateDoc(
        doc(
          db,
          'artifacts',
          appId,
          'public',
          'data',
          'kine_settings',
          'general'
        ),
        {
          weeklyHistory: [archiveEntry, ...existingHistory].slice(0, 52),
        }
      );

      showToast(
        'Simulación Domingo 00:00 hs ejecutada: quienes no habían completado pasaron a racha 0 (😢).'
      );
    } catch (err) {
      console.error('Error simulando cierre de domingo:', err);
      showToast('No se pudo simular el cierre semanal.', 'error');
    }
  };

  // Botón WhatsApp 1-clic para rezagados (o cualquier jugador)
  const buildWhatsAppLink = (player) => {
    const cleanPhone = (player.phone || '').replace(/\D/g, '');
    const day = new Date().getDay();
    let template = uiTexts.notifMonday;
    if (day === 0) template = uiTexts.notifSunday;
    else if (day === 2) template = uiTexts.notifTuesday;

    const appLink =
      config.publishedUrl?.trim() ||
      (typeof window !== 'undefined' ? window.location.href : '');
    const personalized = interpolateText(template, player.name);
    const badge = getStreakBadge(player.streak);
    const streakNote =
      badge.streak > 0
        ? `\n${badge.emoji} Llevás ${badge.longText} de racha, ¡no la pierdas!`
        : `\n😢 Tu racha actual está en 0 semanas, ¡sumá hoy para volver a subir!`;
    const fullMsg = `${personalized}${streakNote}\n\n📲 Entrá directo acá: ${appLink}`;
    const encoded = encodeURIComponent(fullMsg);

    return cleanPhone
      ? `https://wa.me/${cleanPhone}?text=${encoded}`
      : `https://api.whatsapp.com/send?text=${encoded}`;
  };

  // Estadísticas generales del plantel (Cumplimiento + Celulares con Push Activo)
  const stats = useMemo(() => {
    const total = players.length || 12;
    const completedCount = players.filter((p) => isPlayerDoneThisWeek(p)).length;
    const pendingCount = total - completedCount;
    const pct = total > 0 ? Math.round((completedCount / total) * 100) : 0;
    const pushActiveCount = players.filter((p) => Boolean(p.pushEnabled)).length;
    return { total, completedCount, pendingCount, pct, pushActiveCount };
  }, [players, activeWeek.currentWeekId]);

  const filteredPlayers = useMemo(() => {
    return players.filter((p) => {
      const done = isPlayerDoneThisWeek(p);
      if (statusFilter === 'completed') return done;
      if (statusFilter === 'pending') return !done;
      return true;
    });
  }, [players, statusFilter, activeWeek.currentWeekId]);

  const shareableAppUrl =
    config.publishedUrl?.trim() ||
    (typeof window !== 'undefined'
      ? window.location.href
      : 'https://kine-control.vercel.app');

  // Mensaje listo para el grupo de WhatsApp de los 12 jugadores
  const whatsappGroupWelcomeMsg = useMemo(() => {
    return `👋 *¡Hola equipo! Bienvenidos a la App Oficial de KINÉ* 🟠🔵

Desde este domingo completamos el monitoreo semanal y seguimos la *Tabla de Posiciones y Rachas* desde nuestra app:
🔗 ${shareableAppUrl}

📲 *Paso 1: Instalala en tu pantalla de inicio (10 seg):*
• *En iPhone (Safari):* Abrí el link -> tocá *Compartir* (cuadrado con flecha) -> *"Agregar a inicio"*.
• *En Android (Chrome):* Abrí el link -> tocá los *3 puntitos (⋮)* -> *"Instalar aplicación"* o *"Agregar a pantalla principal"*.

🔐 *Paso 2: Entrá una sola vez y activá alertas:*
1. Elegí tu nombre, poné tu PIN dejando tildado *"Recordarme en este celular"* (así la próxima semana entrás directo sin PIN).
2. Tocá el botón *"Activar Notificaciones Push"* para recibir el aviso de cada domingo.
3. Respondé tu formulario adentro de la app: al tocar *Enviar* suma +1 a tu racha automáticamente 🏆.`;
  }, [shareableAppUrl]);

  // Código Google Apps Script actualizado (Reinicio Dom 00:00 + Push Dom 19:00, Lun 17:00 y Mar 08:00)
  const generatedAppsScript = useMemo(() => {
    const playersArrayCode = players
      .map(
        (p) =>
          `  { id: "${p.id}", nombre: "${p.name.replace(/"/g, '')}", formUrl: "${p.formUrl}" }`
      )
      .join(',\n');

    const configuredAppId =
      config.oneSignalAppId?.trim() || 'PEGAR_TU_ONESIGNAL_APP_ID';

    return `/**
 * AUTOMATIZACIÓN SEMANAL KINÉ (REINICIO DOMINGO 00:00 HS + PUSH ONESIGNAL)
 * - Ciclo semanal: inicia cada Domingo 00:00 hs
 * - Domingo ${config.schedules?.sundayOpen || '19:00'} hs: Notificación general a los 12 jugadores
 * - Lunes ${config.schedules?.mondayReminder || '17:00'} hs: 1° Recordatorio SOLO a quienes no enviaron su Google Form desde el Domingo 00:00 hs
 * - Martes ${config.schedules?.tuesdayFinal || '08:00'} hs: Último Recordatorio SOLO a quienes siguen pendientes
 */

const ONESIGNAL_APP_ID = "${configuredAppId}";
const ONESIGNAL_API_KEY = "PEGAR_TU_ONESIGNAL_REST_API_KEY";
const URL_APP_KINE = "${shareableAppUrl}";

const TEXTOS_KINE = {
  domingo: ${JSON.stringify(uiTexts.notifSunday)},
  lunes: ${JSON.stringify(uiTexts.notifMonday)},
  martes: ${JSON.stringify(uiTexts.notifTuesday)}
};

const PLANTEL_KINE = [
${playersArrayCode}
];

// Activador 1: DOMINGO ${config.schedules?.sundayOpen || '19:00'} hs
function enviarNotificacionDomingo() {
  PLANTEL_KINE.forEach(j => {
    const msg = TEXTOS_KINE.domingo.replace("{nombre}", j.nombre);
    enviarPushJugador("KINÉ · Formulario Semanal", msg, j.nombre);
  });
}

// Activador 2: LUNES ${config.schedules?.mondayReminder || '17:00'} hs
function enviarRecordatorioLunes() {
  verificarPendientesDesdeDomingo00(TEXTOS_KINE.lunes, "KINÉ · Recordatorio Semanal");
}

// Activador 3: MARTES ${config.schedules?.tuesdayFinal || '08:00'} hs
function enviarRecordatorioMartes() {
  verificarPendientesDesdeDomingo00(TEXTOS_KINE.martes, "KINÉ · Último Recordatorio");
}

function verificarPendientesDesdeDomingo00(plantillaTexto, tituloPush) {
  const inicioSemanaDomingo00 = obtenerDomingoCeroHoras();

  PLANTEL_KINE.forEach(j => {
    let yaRespondio = false;
    try {
      const editUrl = j.formUrl.split("?")[0].replace("/viewform", "/edit");
      const form = FormApp.openByUrl(editUrl);
      yaRespondio = form.getResponses(inicioSemanaDomingo00).length > 0;
    } catch (err) {
      Logger.log("Revisar link de edición de " + j.nombre + ": " + err);
    }

    if (!yaRespondio) {
      const msg = plantillaTexto.replace("{nombre}", j.nombre);
      enviarPushJugador(tituloPush, msg, j.nombre);
    }
  });
}

function obtenerDomingoCeroHoras() {
  const ahora = new Date();
  const dom = new Date(ahora);
  dom.setDate(ahora.getDate() - ahora.getDay());
  dom.setHours(0, 0, 0, 0); // Corte exacto Domingo 00:00:00 hs
  return dom;
}

function enviarPushJugador(titulo, mensaje, nombreJugador) {
  const payload = {
    app_id: ONESIGNAL_APP_ID,
    headings: { es: titulo, en: titulo },
    contents: { es: mensaje, en: mensaje },
    url: URL_APP_KINE,
    filters: [{ field: "tag", key: "jugador", relation: "=", value: nombreJugador }]
  };

  UrlFetchApp.fetch("https://onesignal.com/api/v1/notifications", {
    method: "post",
    contentType: "application/json",
    headers: { Authorization: "Basic " + ONESIGNAL_API_KEY },
    payload: JSON.stringify(payload)
  });
}`;
  }, [
    players,
    config.schedules,
    config.oneSignalAppId,
    uiTexts,
    shareableAppUrl,
  ]);

  // ==========================================================================
  // PANTALLA DE CARGA INICIAL
  // ==========================================================================
  if (loadingData) {
    return (
      <div className="min-h-screen bg-[#090D16] text-white flex flex-col items-center justify-center p-6">
        <KineLogo size="lg" subtitleText={uiTexts.brandSubtitle} />
        <div className="mt-8 flex items-center gap-3 text-[#1D9AD6] text-sm font-medium">
          <RefreshCw className="w-5 h-5 animate-spin text-[#F37021]" />
          <span>Sincronizando plantel y ranking KINÉ...</span>
        </div>
      </div>
    );
  }

  // ==========================================================================
  // RENDERIZADO PRINCIPAL
  // ==========================================================================
  return (
    <div className="min-h-screen bg-[#090D16] text-slate-100 font-sans selection:bg-[#1D9AD6]/30 relative overflow-x-hidden">
      {/* Luces ambientales deportivas */}
      <div className="pointer-events-none fixed top-[-130px] left-[-100px] w-96 h-96 rounded-full bg-[#1D9AD6]/12 blur-[120px]" />
      <div className="pointer-events-none fixed bottom-[-130px] right-[-100px] w-96 h-96 rounded-full bg-[#F37021]/10 blur-[120px]" />

      {/* Notificación flotante Toast */}
      {toast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 w-[92%] max-w-md">
          <div
            className={`flex items-center gap-3 px-4 py-3.5 rounded-2xl shadow-2xl border backdrop-blur-md ${
              toast.type === 'error'
                ? 'bg-red-950/95 border-red-500/40 text-red-100'
                : 'bg-[#111827]/95 border-[#1D9AD6]/60 text-white'
            }`}
          >
            {toast.type === 'error' ? (
              <AlertCircle className="w-5 h-5 text-red-400 shrink-0" />
            ) : (
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
            )}
            <p className="text-sm font-medium leading-snug">{toast.message}</p>
          </div>
        </div>
      )}

      {/* Modal de Tabla de Posiciones KINÉ */}
      <LeaderboardModal
        isOpen={showLeaderboard}
        onClose={() => setShowLeaderboard(false)}
        players={players}
        currentWeekId={activeWeek.currentWeekId}
        weekLabel={activeWeek.label}
        highlightPlayerId={currentPlayer?.id || null}
      />

      {/* HEADER SUPERIOR */}
      <header className="sticky top-0 z-30 bg-[#090D16]/90 backdrop-blur-xl border-b border-[#26334D]">
        <div className="max-w-5xl mx-auto px-4 py-3.5 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleBackToHome}
            className="text-left focus:outline-none"
          >
            <KineLogo
              size="sm"
              showSubtitle={true}
              subtitleText={uiTexts.brandSubtitle}
            />
          </button>

          <div className="flex items-center gap-2">
            {/* Etiqueta de Ciclo Activo + Reinicio Domingo 00:00 hs */}
            <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#182235] border border-[#26334D] text-[11px] text-slate-300">
              <Calendar className="w-3.5 h-3.5 text-[#F37021]" />
              <span>{activeWeek.label} · Reinicio Dom 00:00 hs</span>
            </div>

            {view === 'home' && (
              <>
                <button
                  type="button"
                  onClick={() => setShowLeaderboard(true)}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#182235] hover:bg-[#202E46] border border-[#26334D] text-xs font-bold text-amber-300 transition-all"
                >
                  <Trophy className="w-4 h-4 text-[#F37021]" />
                  <span className="hidden sm:inline">Posiciones</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setEnteredPin('');
                    setPinError('');
                    if (rememberedAdmin) {
                      setView('admin_dashboard');
                    } else {
                      setRememberDeviceCheckbox(true);
                      setView('pin_admin');
                    }
                  }}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#182235] hover:bg-[#202E46] border border-[#26334D] hover:border-[#1D9AD6]/60 text-xs font-semibold text-slate-200 transition-all"
                >
                  <ShieldCheck className="w-4 h-4 text-[#1D9AD6]" />
                  <span>Staff KINÉ</span>
                </button>
              </>
            )}

            {(view === 'player_dashboard' || view === 'admin_dashboard') && (
              <>
                <button
                  type="button"
                  onClick={handleBackToHome}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#182235] hover:bg-[#202E46] border border-[#26334D] text-xs font-semibold text-slate-200 transition-all"
                >
                  <span>← Volver al inicio</span>
                </button>

                {((view === 'player_dashboard' && rememberedPlayerId === currentPlayer?.id) ||
                  (view === 'admin_dashboard' && rememberedAdmin)) && (
                  <button
                    type="button"
                    onClick={handleForgetDevice}
                    className="p-2 rounded-xl bg-[#090D16] hover:bg-slate-800 border border-[#26334D] text-slate-400 hover:text-red-300 transition-all"
                    title="Olvidar mi PIN guardado en este teléfono"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                )}
              </>
            )}

            {(view === 'pin_player' || view === 'pin_admin') && (
              <button
                type="button"
                onClick={handleBackToHome}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#182235] hover:bg-[#202E46] border border-[#26334D] text-xs font-semibold text-slate-300 transition-all"
              >
                <span>← Volver al inicio</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* CONTENIDO PRINCIPAL */}
      <main className="max-w-5xl mx-auto px-4 py-6 pb-16 relative z-10">
        {dbError && (
          <div className="mb-6 p-4 rounded-2xl bg-red-950/50 border border-red-500/30 text-red-200 text-sm flex items-center gap-3">
            <AlertCircle className="w-5 h-5 text-red-400 shrink-0" />
            <span>{dbError}</span>
          </div>
        )}

        {/* ==================================================================
            VISTA 1: INICIO - SELECCIÓN DE LOS 12 JUGADORES
           ================================================================== */}
        {view === 'home' && (
          <div className="space-y-7">
            {/* Banner de Bienvenida */}
            <div className="rounded-3xl bg-gradient-to-br from-[#111827] via-[#182235] to-[#0E1525] border border-[#26334D] p-6 sm:p-8 shadow-2xl relative overflow-hidden">
              <div className="absolute top-0 right-0 w-72 h-72 bg-gradient-to-bl from-[#1D9AD6]/15 via-[#F37021]/10 to-transparent rounded-bl-full pointer-events-none" />

              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
                <div className="space-y-3">
                  <div className="inline-flex flex-wrap items-center gap-2 px-3 py-1 rounded-full bg-[#1D9AD6]/15 border border-[#1D9AD6]/35 text-[#5CC3FA] text-xs font-semibold tracking-wide">
                    <Zap className="w-3.5 h-3.5 text-[#F37021]" />
                    <span>{activeWeek.label} • Reinicio automático: Domingos 00:00 hs</span>
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
                    {uiTexts.homeTitle}
                  </h1>
                  <p className="text-sm text-slate-300 max-w-xl leading-relaxed">
                    {uiTexts.homeDescription}
                  </p>

                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => setShowLeaderboard(true)}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#090D16]/90 hover:bg-[#090D16] border border-[#F37021]/50 text-xs font-bold text-orange-300 shadow-lg transition-all"
                    >
                      <Trophy className="w-4 h-4 text-[#F37021]" />
                      <span>Ver Tabla de Posiciones y Rachas del Plantel</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Esquema de Horarios */}
                <div className="bg-[#090D16]/85 border border-[#26334D] rounded-2xl p-4 shrink-0 md:w-72 space-y-2.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <Bell className="w-3.5 h-3.5 text-[#F37021]" />
                    <span>Esquema Semanal KINÉ</span>
                  </div>
                  <div className="space-y-1.5 text-xs">
                    <div className="flex items-center justify-between text-slate-400">
                      <span>Dom 00:00 hs</span>
                      <span className="text-[11px] text-emerald-400 font-medium">
                        Nuevo ciclo semanal
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-slate-200">
                      <span className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-[#1D9AD6]" />
                        Domingo (Aviso Push)
                      </span>
                      <span className="font-mono font-semibold text-[#5CC3FA]">
                        {config.schedules?.sundayOpen || '19:00'} hs
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-slate-300">
                      <span className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-[#F37021]" />
                        Lunes (1° Recordatorio)
                      </span>
                      <span className="font-mono font-semibold text-orange-400">
                        {config.schedules?.mondayReminder || '17:00'} hs
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-slate-300">
                      <span className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-amber-400" />
                        Martes (Último Aviso)
                      </span>
                      <span className="font-mono font-semibold text-amber-300">
                        {config.schedules?.tuesdayFinal || '08:00'} hs
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Grilla de los 12 Jugadores */}
            <div>
              <div className="flex items-center justify-between mb-4 px-1">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Plantel KINÉ ({players.length} Jugadores)
                </h2>
                <span className="text-xs text-slate-400">
                  {stats.completedCount}/{stats.total} al día esta semana
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {players.map((player) => {
                  const isDone = isPlayerDoneThisWeek(player);
                  const streakBadge = getStreakBadge(player.streak);
                  return (
                    <button
                      key={player.id}
                      type="button"
                      onClick={() => {
                        setSelectedPlayerId(player.id);
                        setEnteredPin('');
                        setPinError('');
                        if (rememberedPlayerId === player.id) {
                          setJustAutoCompleted(false);
                          setShowFormAgain(false);
                          setView('player_dashboard');
                        } else {
                          setRememberDeviceCheckbox(true);
                          setView('pin_player');
                        }
                      }}
                      className="group text-left p-4 rounded-2xl bg-[#182235] hover:bg-[#1E2B42] border border-[#26334D] hover:border-[#1B9AD6] transition-all duration-200 flex items-center justify-between shadow-lg"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div
                          className={`w-11 h-11 rounded-xl flex items-center justify-center font-bold text-sm shrink-0 border transition-colors ${
                            isDone
                              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                              : 'bg-[#1B9AD6]/15 border-[#1B9AD6]/35 text-[#1B9AD6] group-hover:bg-[#1B9AD6]/25'
                          }`}
                        >
                          {String(player.order).padStart(2, '0')}
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-white truncate group-hover:text-[#5CC3FA] transition-colors">
                              {player.name}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[10px] font-bold shrink-0 ${streakBadge.pillClass}`}
                              title={`Racha actual: ${streakBadge.longText}`}
                            >
                              <span>{streakBadge.emoji}</span>
                              <span>{streakBadge.shortText}</span>
                            </span>
                          </div>
                          <div className="mt-1 flex items-center gap-1.5 text-[11px]">
                            {isDone ? (
                              <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                {uiTexts.completedBadge}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[#F37021] font-semibold">
                                <Clock className="w-3.5 h-3.5" />
                                {uiTexts.pendingBadge}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <ChevronRight className="w-5 h-5 text-slate-500 group-hover:text-[#1B9AD6] group-hover:translate-x-0.5 transition-all shrink-0" />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ==================================================================
            VISTA 2: TECLADO PIN + OPCIÓN "RECORDARME EN ESTE CELULAR"
           ================================================================== */}
        {(view === 'pin_player' || view === 'pin_admin') && (
          <div className="max-w-sm mx-auto mt-3">
            <div className="rounded-3xl bg-[#111827] border border-[#26334D] p-6 sm:p-7 shadow-2xl text-center">
              <div className="w-14 h-14 rounded-2xl mx-auto flex items-center justify-center bg-gradient-to-br from-[#1D9AD6]/20 to-[#F37021]/20 border border-[#1D9AD6]/40 mb-3">
                {view === 'pin_admin' ? (
                  <ShieldCheck className="w-7 h-7 text-[#1D9AD6]" />
                ) : (
                  <Lock className="w-7 h-7 text-[#F37021]" />
                )}
              </div>

              <div className="text-xs uppercase tracking-widest text-[#5CC3FA] font-semibold">
                {view === 'pin_admin' ? 'Acceso Staff KINÉ' : 'Acceso Jugador'}
              </div>
              <h2 className="text-xl font-bold text-white mt-1">
                {view === 'pin_admin'
                  ? 'Panel de Administración'
                  : currentPlayer?.name}
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Ingresá tu PIN de 4 dígitos
                {view === 'pin_admin' && config.adminPin === '0000'
                  ? ' (PIN inicial: 0000)'
                  : view === 'pin_player' && currentPlayer?.pin === '1234'
                  ? ' (PIN inicial: 1234)'
                  : ''}
              </p>

              {/* Casilla "Recordarme en este celular" (Solo para Jugadores, activada por defecto) */}
              {(view === 'pin_player' || view === 'pin_admin') && (
                <button
                  type="button"
                  onClick={() =>
                    setRememberDeviceCheckbox((prev) => !prev)
                  }
                  className={`mt-4 w-full px-3.5 py-2.5 rounded-xl border text-left flex items-center gap-2.5 transition-all ${
                    rememberDeviceCheckbox
                      ? 'bg-[#1D9AD6]/15 border-[#1D9AD6]/50 text-white'
                      : 'bg-[#090D16] border-[#26334D] text-slate-400'
                  }`}
                >
                  {rememberDeviceCheckbox ? (
                    <CheckSquare className="w-4 h-4 text-[#1D9AD6] shrink-0" />
                  ) : (
                    <Square className="w-4 h-4 text-slate-500 shrink-0" />
                  )}
                  <div className="leading-tight">
                    <div className="text-xs font-bold">
                      Recordarme en este celular
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {view === 'pin_admin'
                        ? 'Entrá directo al Panel Staff KINÉ sin volver a poner el PIN'
                        : 'Entrá directo a tu formulario cada domingo sin poner el PIN'}
                    </div>
                  </div>
                </button>
              )}
                  className={`mt-4 w-full px-3.5 py-2.5 rounded-xl border text-left flex items-center gap-2.5 transition-all ${
                    rememberDeviceCheckbox
                      ? 'bg-[#1D9AD6]/15 border-[#1D9AD6]/50 text-white'
                      : 'bg-[#090D16] border-[#26334D] text-slate-400'
                  }`}
                >
                  {rememberDeviceCheckbox ? (
                    <CheckSquare className="w-4 h-4 text-[#1D9AD6] shrink-0" />
                  ) : (
                    <Square className="w-4 h-4 text-slate-500 shrink-0" />
                  )}
                  <div className="leading-tight">
                    <div className="text-xs font-bold">
                      Recordarme en este celular
                    </div>
                    <div className="text-[10px] text-slate-400">
                      Entrá directo a tu formulario cada domingo sin poner el PIN
                    </div>
                  </div>
                </button>
              )}

              <div className="flex items-center justify-center gap-3.5 my-5">
                {[0, 1, 2, 3].map((idx) => {
                  const filled = enteredPin.length > idx;
                  return (
                    <div
                      key={idx}
                      className={`w-12 h-14 rounded-2xl border flex items-center justify-center text-2xl font-bold transition-all ${
                        filled
                          ? 'bg-[#1D9AD6]/20 border-[#1D9AD6] text-white scale-105 shadow-[0_0_15px_rgba(29,154,214,0.3)]'
                          : 'bg-[#090D16] border-[#26334D] text-slate-600'
                      }`}
                    >
                      {filled ? '•' : ''}
                    </div>
                  );
                })}
              </div>

              {pinError && (
                <div className="mb-4 px-3 py-2 rounded-xl bg-red-950/60 border border-red-500/30 text-red-300 text-xs font-medium">
                  {pinError}
                </div>
              )}

              <div className="grid grid-cols-3 gap-2.5">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => handlePinDigit(num)}
                    className="h-14 rounded-2xl bg-[#182235] hover:bg-[#22304A] active:scale-95 border border-[#26334D] text-lg font-bold text-white transition-all"
                  >
                    {num}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setEnteredPin('');
                    setPinError('');
                    setView('home');
                  }}
                  className="h-14 rounded-2xl bg-[#090D16] hover:bg-slate-800 text-xs font-semibold text-slate-400 border border-[#26334D] transition-all"
                >
                  Volver
                </button>
                <button
                  type="button"
                  onClick={() => handlePinDigit('0')}
                  className="h-14 rounded-2xl bg-[#182235] hover:bg-[#22304A] active:scale-95 border border-[#26334D] text-lg font-bold text-white transition-all"
                >
                  0
                </button>
                <button
                  type="button"
                  onClick={handlePinBackspace}
                  className="h-14 rounded-2xl bg-[#090D16] hover:bg-slate-800 flex items-center justify-center text-slate-300 border border-[#26334D] active:scale-95 transition-all"
                  aria-label="Borrar"
                >
                  <Delete className="w-5 h-5" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ==================================================================
            VISTA 3: PERFIL DEL JUGADOR (RACHA + RANKING + FORM + VERIFICACIÓN PUSH)
           ================================================================== */}
        {view === 'player_dashboard' && currentPlayer && (
          <div className="max-w-3xl mx-auto space-y-5">
            {(() => {
              const isCompleted = isPlayerDoneThisWeek(currentPlayer);
              const completionTimestamp =
                currentPlayer.completedAt ||
                currentPlayer.completions?.[activeWeek.currentWeekId];
              const streakBadge = getStreakBadge(currentPlayer.streak);
              const totalYearCount = Number(currentPlayer.totalYear) || 0;
              const rankPos = getPlayerRankPosition(currentPlayer.id);

              return (
                <>
                  {/* BLOQUE DE RACHA SEMANAL (😢 / 👍 / 🔥), TOTAL ANUAL Y ACCESO A TABLA DE POSICIONES */}
                  <div className="rounded-3xl bg-[#182235] border border-[#26334D] p-5 shadow-xl space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2 text-xs text-slate-300">
                        <span className="px-2.5 py-1 rounded-lg bg-[#090D16] border border-[#26334D] font-semibold text-[#5CC3FA]">
                          {activeWeek.label}
                        </span>
                        {rememberedPlayerId === currentPlayer.id && (
                          <span className="text-[11px] text-emerald-400 font-medium hidden sm:inline">
                            • Celular vinculado a tu perfil
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => setShowLeaderboard(true)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#F37021] to-orange-500 hover:brightness-110 text-white text-xs font-extrabold shadow-lg transition-all"
                      >
                        <Trophy className="w-4 h-4" />
                        <span>Ver Tabla de Posiciones</span>
                      </button>
                    </div>

                    {/* 3 Tarjetas Deportivas Compactas */}
                    <div className="grid grid-cols-3 gap-2.5 sm:gap-3.5">
                      <div
                        className={`p-3.5 rounded-2xl border ${streakBadge.cardBorderClass}`}
                      >
                        <div className="text-[10px] sm:text-xs text-slate-400 font-semibold uppercase tracking-wider">
                          Racha Actual
                        </div>
                        <div
                          className={`mt-1 text-base sm:text-xl font-black flex items-center gap-1.5 ${streakBadge.textClass}`}
                        >
                          <span>
                            {streakBadge.emoji} {streakBadge.streak}
                          </span>
                          <span className="text-[11px] sm:text-xs font-semibold text-slate-400">
                            seguidas
                          </span>
                        </div>
                      </div>

                      <div className="p-3.5 rounded-2xl bg-[#090D16] border border-[#1B9AD6]/35">
                        <div className="text-[10px] sm:text-xs text-slate-400 font-semibold uppercase tracking-wider">
                          Total Anual
                        </div>
                        <div className="mt-1 text-base sm:text-xl font-black text-sky-300 flex items-center gap-1">
                          <span>📅 {totalYearCount}</span>
                          <span className="text-[11px] sm:text-xs font-semibold text-slate-400">
                            / 52 sem.
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setShowLeaderboard(true)}
                        className="p-3.5 rounded-2xl bg-[#090D16] hover:bg-[#111827] border border-amber-400/35 text-left transition-all"
                      >
                        <div className="text-[10px] sm:text-xs text-slate-400 font-semibold uppercase tracking-wider">
                          Tu Posición
                        </div>
                        <div className="mt-1 text-base sm:text-xl font-black text-amber-300 flex items-center gap-1">
                          <span>🏆 #{rankPos}</span>
                          <span className="text-[11px] sm:text-xs font-semibold text-slate-400">
                            de {players.length}
                          </span>
                        </div>
                      </button>
                    </div>

                    {/* Mensaje motivador dinámico según la racha (0 -> 😢, 1-3 -> 👍, 4+ -> 🔥) */}
                    <div className="px-3.5 py-2 rounded-xl bg-[#090D16]/70 border border-[#26334D] flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-300">
                        <strong className={streakBadge.textClass}>
                          {streakBadge.emoji} {streakBadge.longText}:
                        </strong>{' '}
                        {streakBadge.motivational}
                      </span>
                    </div>
                  </div>

                  {/* TARJETA PRINCIPAL DEL FORMULARIO SEMANAL */}
                  <div className="rounded-3xl bg-[#111827] border border-[#26334D] p-6 sm:p-8 shadow-2xl relative overflow-hidden">
                    <div
                      className={`absolute top-0 left-0 right-0 h-1.5 ${
                        isCompleted
                          ? 'bg-gradient-to-r from-emerald-500 to-teal-400'
                          : 'bg-gradient-to-r from-[#F37021] to-[#1D9AD6]'
                      }`}
                    />

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <h1 className="text-2xl sm:text-3xl font-bold text-white">
                          {interpolateText(
                            uiTexts.playerGreeting,
                            currentPlayer.name
                          )}
                        </h1>
                        <p className="text-xs text-slate-400 mt-0.5">
                          El ciclo semanal se reinicia automáticamente todos los Domingos 00:00 hs.
                        </p>
                      </div>

                      {isCompleted ? (
                        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-bold uppercase tracking-wider self-start">
                          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                          <span>{uiTexts.completedBadge}</span>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-[#F37021]/15 border border-[#F37021]/40 text-orange-300 text-xs font-bold uppercase tracking-wider self-start">
                          <Clock className="w-4 h-4 text-[#F37021]" />
                          <span>{uiTexts.pendingBadge}</span>
                        </div>
                      )}
                    </div>

                    {!isCompleted || showFormAgain ? (
                      <div className="mt-6 space-y-4">
                        <div className="p-4 rounded-2xl bg-[#182235] border border-[#26334D]">
                          <h2 className="text-base font-bold text-white">
                            {uiTexts.pendingCardTitle}
                          </h2>
                          <p className="text-xs sm:text-sm text-slate-300 mt-1 leading-relaxed">
                            {uiTexts.pendingInstruction}
                          </p>
                        </div>

                        <AutoDetectGoogleForm
                          player={currentPlayer}
                          openButtonLabel={uiTexts.openFormButton}
                          onAutoCompleted={() =>
                            handleMarkCompleted(currentPlayer, true, true)
                          }
                        />

                        {isCompleted && showFormAgain && (
                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={() => setShowFormAgain(false)}
                              className="text-xs text-slate-400 hover:text-white underline"
                            >
                              Cerrar vista del formulario
                            </button>
                          </div>
                        )}
                      </div>
                    ) : (
                      /* CELEBRACIÓN DE FORMULARIO RECIBIDO Y RACHA ACTUALIZADA */
                      <div className="mt-6 p-6 sm:p-8 rounded-2xl bg-gradient-to-br from-emerald-950/40 via-[#182235] to-[#090D16] border border-emerald-500/35 text-center space-y-4">
                        <div
                          className={`w-16 h-16 rounded-full bg-emerald-500/20 border-2 border-emerald-400 flex items-center justify-center mx-auto ${
                            justAutoCompleted ? 'animate-bounce' : ''
                          }`}
                        >
                          <CheckCircle2 className="w-9 h-9 text-emerald-400" />
                        </div>

                        <div className="space-y-1.5 max-w-md mx-auto">
                          <h2 className="text-xl sm:text-2xl font-bold text-white">
                            {uiTexts.completedTitle}
                          </h2>
                          <p className="text-sm text-slate-300 leading-relaxed">
                            {uiTexts.completedMessage}
                          </p>
                          <div className="pt-2 inline-flex flex-wrap items-center justify-center gap-2 text-xs">
                            <span
                              className={`px-3 py-1 rounded-full border font-bold ${streakBadge.pillClass}`}
                            >
                              {streakBadge.emoji} Racha: {streakBadge.longText}
                            </span>
                            <span className="px-3 py-1 rounded-full bg-[#1B9AD6]/20 border border-[#1B9AD6]/40 text-sky-300 font-bold">
                              🏆 Puesto #{rankPos} del plantel
                            </span>
                          </div>
                          {completionTimestamp && (
                            <p className="text-xs text-emerald-400 font-medium pt-1">
                              Enviado el {formatTimestamp(completionTimestamp)}
                            </p>
                          )}
                        </div>

                        <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                          <button
                            type="button"
                            onClick={() => setShowLeaderboard(true)}
                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#F37021] hover:bg-orange-500 text-white text-xs font-bold shadow-lg transition-all"
                          >
                            <Trophy className="w-4 h-4" />
                            <span>Ver mi puesto en la Tabla</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setShowFormAgain(true)}
                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#182235] hover:bg-slate-800 border border-[#26334D] text-xs font-semibold text-slate-300 transition-all"
                          >
                            <FileText className="w-3.5 h-3.5 text-[#1D9AD6]" />
                            <span>Ver formulario nuevamente</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* BLOQUE DE CONTROL Y VERIFICACIÓN DE NOTIFICACIONES PUSH EN EL CELULAR */}
                  <div className="rounded-3xl bg-[#182235] border border-[#26334D] p-6">
                    <div className="flex flex-col sm:flex-row items-start gap-4">
                      <div
                        className={`w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0 ${
                          notifPermission === 'granted' ||
                          currentPlayer.pushEnabled
                            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                            : 'bg-[#F37021]/15 border-[#F37021]/40 text-[#F37021]'
                        }`}
                      >
                        <BellRing className="w-5 h-5" />
                      </div>

                      <div className="flex-1 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h3 className="text-base font-bold text-white">
                              Estado de Notificaciones en tu Celular
                            </h3>
                            <p className="text-[11px] text-slate-400">
                              Dispositivo detectado:{' '}
                              <strong className="text-slate-200">
                                {deviceInfo.os}
                              </strong>
                            </p>
                          </div>

                          {notifPermission === 'granted' ||
                          currentPlayer.pushEnabled ? (
                            <span className="px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-[11px] font-bold">
                              ● Push Activo
                            </span>
                          ) : (
                            <span className="px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-300 text-[11px] font-bold">
                              ● Falta activar en este celular
                            </span>
                          )}
                        </div>

                        {/* Guía especial automática si entra desde un iPhone sin instalar en pantalla de inicio */}
                        {deviceInfo.isIOS && !deviceInfo.isStandalone && (
                          <div className="p-3.5 rounded-2xl bg-[#090D16] border border-[#1D9AD6]/40 text-xs text-slate-300 leading-relaxed">
                            <strong className="text-[#5CC3FA]">
                              📱 Importante en iPhone:
                            </strong>{' '}
                            Para que Apple habilite las notificaciones Push, primero tocá el ícono{' '}
                            <strong className="text-white">Compartir</strong> de Safari y elegí{' '}
                            <strong className="text-white">"Agregar a inicio"</strong>. Luego abrí KINÉ desde ese ícono y presioná el botón de abajo.
                          </div>
                        )}

                        <p className="text-xs text-slate-300 leading-relaxed">
                          Recibís el aviso cada{' '}
                          <strong className="text-white">
                            Domingo {config.schedules?.sundayOpen || '19:00'} hs
                          </strong>
                          . Si completás el formulario, el sistema cancela tus recordatorios de{' '}
                          <strong className="text-white">
                            Lunes {config.schedules?.mondayReminder || '17:00'} hs
                          </strong>{' '}
                          y{' '}
                          <strong className="text-white">
                            Martes {config.schedules?.tuesdayFinal || '08:00'} hs
                          </strong>
                          .
                        </p>

                        <div className="flex flex-wrap items-center gap-2.5 pt-1">
                          {notifPermission !== 'granted' && (
                            <button
                              type="button"
                              onClick={() =>
                                requestPushPermissionForPlayer(currentPlayer)
                              }
                              className="px-4 py-2.5 rounded-xl bg-[#F37021] hover:bg-orange-500 text-white font-bold text-xs flex items-center gap-2 shadow-lg transition-all"
                            >
                              <Smartphone className="w-4 h-4" />
                              <span>Activar Notificaciones Push</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() =>
                              triggerTestPushOnDevice(currentPlayer)
                            }
                            className="px-4 py-2.5 rounded-xl bg-[#090D16] hover:bg-[#111827] border border-[#26334D] text-sky-300 font-bold text-xs flex items-center gap-2 transition-all"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>Probar aviso en mi celular</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </>
              );
            })()}
          </div>
        )}

        {/* ==================================================================
            VISTA 4: PANEL DE ADMINISTRACIÓN "STAFF KINÉ"
           ================================================================== */}
        {view === 'admin_dashboard' && (
          <div className="space-y-6">
            {/* Cabecera Ejecutiva + Contadores de Respuestas y de Celulares con Push Activo */}
            <div className="rounded-3xl bg-[#111827] border border-[#26334D] p-6 shadow-2xl">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#5CC3FA]">
                      <ShieldCheck className="w-4 h-4 text-[#1D9AD6]" />
                      Panel Staff KINÉ
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#182235] border border-[#26334D] text-[11px] text-emerald-400 font-semibold">
                      Reinicio automático: Domingos 00:00 hs
                    </span>
                  </div>
                  <h1 className="text-2xl font-bold text-white">
                    {activeWeek.label}
                  </h1>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowLeaderboard(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#182235] hover:bg-[#22304A] border border-[#26334D] text-xs font-bold text-amber-300 transition-all"
                    >
                      <Trophy className="w-3.5 h-3.5 text-[#F37021]" />
                      <span>Ver Tabla de Posiciones</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setAdminTab('texts')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F37021]/15 hover:bg-[#F37021]/25 border border-[#F37021]/35 text-xs font-semibold text-orange-300 transition-all"
                    >
                      <Type className="w-3.5 h-3.5" />
                      <span>Editar Textos</span>
                    </button>
                  </div>
                </div>

                {/* Dos tarjetas métricas: Respuestas de la semana + Notificaciones Push activas */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 lg:w-[460px]">
                  <div className="bg-[#090D16] border border-[#26334D] rounded-2xl p-4">
                    <div className="flex items-center justify-between text-xs mb-2">
                      <span className="text-slate-400 font-medium">
                        Cumplimiento Semanal
                      </span>
                      <span className="font-bold text-white">
                        {stats.completedCount}/{stats.total} ({stats.pct}%)
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-[#1D9AD6] to-emerald-400 transition-all duration-500"
                        style={{ width: `${stats.pct}%` }}
                      />
                    </div>
                    <div className="mt-2 flex items-center justify-between text-[11px]">
                      <span className="text-emerald-400 font-medium">
                        ● {stats.completedCount} Al día
                      </span>
                      <span className="text-[#F37021] font-medium">
                        ● {stats.pendingCount} Pendientes
                      </span>
                    </div>
                  </div>

                  <div className="bg-[#090D16] border border-[#26334D] rounded-2xl p-4 flex flex-col justify-between">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400 font-medium">
                        Notificaciones Activas
                      </span>
                      <BellRing className="w-4 h-4 text-[#1D9AD6]" />
                    </div>
                    <div className="text-xl font-black text-white my-1">
                      {stats.pushActiveCount} / {stats.total}{' '}
                      <span className="text-xs font-normal text-slate-400">
                        celulares
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Verificá abajo quién falta aceptar Push
                    </div>
                  </div>
                </div>
              </div>

              {/* Pestañas del Panel Staff */}
              <div className="mt-6 pt-4 border-t border-[#26334D] flex flex-wrap gap-2">
                {[
                  {
                    id: 'players',
                    label: 'Jugadores, WhatsApp y Push (12)',
                    icon: User,
                    activeClass: 'bg-[#1D9AD6] text-white',
                  },
                  {
                    id: 'texts',
                    label: 'Editar Textos',
                    icon: Type,
                    activeClass: 'bg-[#F37021] text-white',
                  },
                  {
                    id: 'share',
                    label: 'Compartir / Instalar',
                    icon: Share2,
                    activeClass: 'bg-emerald-600 text-white',
                  },
                  {
                    id: 'automation',
                    label: 'Automatización Push (Dom / Lun / Mar)',
                    icon: Zap,
                    activeClass: 'bg-[#1D9AD6] text-white',
                  },
                  {
                    id: 'settings',
                    label: 'Horarios e Historial',
                    icon: Settings,
                    activeClass: 'bg-[#1D9AD6] text-white',
                  },
                ].map((tab) => {
                  const Icon = tab.icon;
                  const isActive = adminTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setAdminTab(tab.id)}
                      className={`px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${
                        isActive
                          ? `${tab.activeClass} shadow-lg`
                          : 'bg-[#182235] text-slate-300 hover:bg-slate-800 border border-[#26334D]'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* --------------------------------------------------------------
                PESTAÑA 1: JUGADORES, WHATSAPP 1-CLIC, RACHA Y ESTADO PUSH
               -------------------------------------------------------------- */}
            {adminTab === 'players' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  {/* Filtro rápido Todos / Pendientes / Completados */}
                  <div className="inline-flex p-1 rounded-xl bg-[#111827] border border-[#26334D]">
                    {[
                      { id: 'all', label: `Todos (${stats.total})` },
                      {
                        id: 'pending',
                        label: `Pendientes (${stats.pendingCount})`,
                      },
                      {
                        id: 'completed',
                        label: `Completados (${stats.completedCount})`,
                      },
                    ].map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setStatusFilter(f.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                          statusFilter === f.id
                            ? 'bg-[#182235] text-white shadow'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={handleResetAllCurrentWeek}
                    className="px-3.5 py-2 rounded-xl bg-[#182235] hover:bg-[#22304A] border border-[#26334D] text-xs font-semibold text-slate-300 flex items-center gap-1.5 transition-all"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-[#F37021]" />
                    <span>Reiniciar semana actual manualmente</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredPlayers.map((player) => {
                    const isDone = isPlayerDoneThisWeek(player);
                    const completedAt =
                      player.completedAt ||
                      player.completions?.[activeWeek.currentWeekId];
                    const streakBadge = getStreakBadge(player.streak);

                    return (
                      <div
                        key={player.id}
                        className="rounded-2xl bg-[#182235] border border-[#26334D] p-4 flex flex-col justify-between gap-3.5 hover:border-slate-600 transition-all"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-9 h-9 rounded-xl bg-[#090D16] border border-[#26334D] flex items-center justify-center text-xs font-bold text-[#5CC3FA] shrink-0">
                                #{player.order}
                              </div>
                              <div className="min-w-0">
                                <h3 className="font-bold text-white text-base truncate">
                                  {player.name}
                                </h3>
                                <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400 mt-0.5">
                                  <span>
                                    PIN:{' '}
                                    <strong className="font-mono text-slate-200">
                                      {player.pin}
                                    </strong>
                                  </span>
                                  <span
                                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border font-semibold ${streakBadge.pillClass}`}
                                  >
                                    <span>{streakBadge.emoji}</span>
                                    <span>Racha: {streakBadge.shortText}</span>
                                  </span>
                                  <span className="text-sky-300 font-semibold">
                                    📅 Año: {player.totalYear || 0}/52
                                  </span>
                                </div>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() =>
                                handleMarkCompleted(player, !isDone, false)
                              }
                              title="Cambiar estado de esta semana"
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold uppercase tracking-wide border shrink-0 transition-all ${
                                isDone
                                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/25'
                                  : 'bg-[#F37021]/15 border-[#F37021]/40 text-orange-300 hover:bg-[#F37021]/25'
                              }`}
                            >
                              {isDone ? 'Completado' : 'Pendiente'}
                            </button>
                          </div>

                          {/* Indicadores de Verificación Push + Teléfono WhatsApp */}
                          <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px]">
                            {player.pushEnabled ? (
                              <span
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#1D9AD6]/15 border border-[#1D9AD6]/40 text-sky-300 font-semibold"
                                title={player.pushPlatform || 'Notificaciones activas'}
                              >
                                <BellRing className="w-3 h-3 text-emerald-400" />
                                Push Activo
                                {player.pushPlatform
                                  ? ` (${player.pushPlatform.split(' ')[0]})`
                                  : ''}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-300 font-medium">
                                <Bell className="w-3 h-3" />
                                Push Sin Activar
                              </span>
                            )}

                            {player.phone ? (
                              <span className="px-2.5 py-1 rounded-lg bg-[#090D16] border border-[#26334D] text-slate-300 font-mono">
                                +{player.phone.replace(/^\+/, '')}
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingPlayer({
                                    formPages: 1,
                                    streak: 0,
                                    totalYear: 0,
                                    ...player,
                                  })
                                }
                                className="px-2.5 py-1 rounded-lg bg-[#090D16] hover:bg-slate-800 border border-dashed border-slate-700 text-slate-400 hover:text-white"
                              >
                                + Cargar teléfono WA
                              </button>
                            )}
                          </div>

                          {isDone && completedAt && (
                            <div className="mt-2 text-[11px] text-emerald-400">
                              ✓ Respondido: {formatTimestamp(completedAt)}
                            </div>
                          )}

                          {/* Link Google Form */}
                          <div className="mt-2.5 p-2.5 rounded-xl bg-[#090D16] border border-[#26334D] flex items-center justify-between gap-2">
                            <div className="truncate text-xs text-slate-400 font-mono">
                              {player.formUrl || 'Sin link configurado'}
                            </div>
                            <a
                              href={player.formUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[#1D9AD6] hover:text-white shrink-0 p-1"
                              title="Abrir Google Form"
                            >
                              <ExternalLink className="w-4 h-4" />
                            </a>
                          </div>
                        </div>

                        {/* Botonera: Editar Jugador + Botón WhatsApp 1-Clic (destacado en esmeralda para Pendientes) */}
                        <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[#26334D]">
                          <button
                            type="button"
                            onClick={() =>
                              setEditingPlayer({
                                formPages: 1,
                                streak: 0,
                                totalYear: 0,
                                ...player,
                              })
                            }
                            className="flex-1 py-2.5 px-3 rounded-xl bg-[#111827] hover:bg-[#090D16] border border-[#26334D] text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition-all"
                          >
                            <Edit3 className="w-3.5 h-3.5 text-[#5CC3FA]" />
                            <span>Editar Ficha / Racha</span>
                          </button>

                          <a
                            href={buildWhatsAppLink(player)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`py-2.5 px-3.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
                              !isDone
                                ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-600/20'
                                : 'bg-emerald-600/15 hover:bg-emerald-600/25 border border-emerald-500/30 text-emerald-300'
                            }`}
                            title={
                              player.phone
                                ? `Enviar recordatorio directo a ${player.name}`
                                : 'Elegir contacto en WhatsApp con el mensaje ya escrito'
                            }
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>WhatsApp</span>
                          </a>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* --------------------------------------------------------------
                PESTAÑA 2: EDITOR EN VIVO DE TEXTOS ESCRITOS
               -------------------------------------------------------------- */}
            {adminTab === 'texts' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <form
                  onSubmit={handleSaveAllTexts}
                  className="lg:col-span-7 rounded-3xl bg-[#111827] border border-[#26334D] p-6 space-y-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#26334D] pb-4">
                    <div>
                      <span className="text-xs font-bold uppercase tracking-wider text-[#F37021]">
                        Personalización en Vivo
                      </span>
                      <h2 className="text-lg font-bold text-white">
                        Editar todos los textos de la App y Notificaciones
                      </h2>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Usá <code className="text-sky-300">{'{nombre}'}</code> para insertar automáticamente el nombre de cada jugador.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={handleRestoreDefaultTexts}
                      className="px-3 py-2 rounded-xl bg-[#182235] hover:bg-slate-800 border border-[#26334D] text-xs font-semibold text-slate-300 flex items-center gap-1.5 transition-all"
                    >
                      <RotateCcw className="w-3.5 h-3.5 text-[#F37021]" />
                      <span>Restaurar originales</span>
                    </button>
                  </div>

                  {/* 1. Marca e Inicio */}
                  <div className="space-y-3.5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#5CC3FA]">
                      1. Marca y Pantalla de Inicio
                    </h3>

                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Subtítulo debajo del logo KINÉ
                      </label>
                      <textarea
                        rows={2}
                        value={textsDraft.brandSubtitle}
                        onChange={(e) =>
                          setTextsDraft({
                            ...textsDraft,
                            brandSubtitle: e.target.value,
                          })
                        }
                        className="w-full px-3.5 py-2 rounded-xl bg-[#090D16] border border-[#26334D] text-white text-xs focus:border-[#1D9AD6] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Título principal de inicio
                      </label>
                      <input
                        type="text"
                        value={textsDraft.homeTitle}
                        onChange={(e) =>
                          setTextsDraft({
                            ...textsDraft,
                            homeTitle: e.target.value,
                          })
                        }
                        className="w-full px-3.5 py-2 rounded-xl bg-[#090D16] border border-[#26334D] text-white text-sm focus:border-[#1D9AD6] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Descripción de bienvenida
                      </label>
                      <textarea
                        rows={2}
                        value={textsDraft.homeDescription}
                        onChange={(e) =>
                          setTextsDraft({
                            ...textsDraft,
                            homeDescription: e.target.value,
                          })
                        }
                        className="w-full px-3.5 py-2 rounded-xl bg-[#090D16] border border-[#26334D] text-white text-xs focus:border-[#1D9AD6] focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* 2. Perfil del Jugador */}
                  <div className="space-y-3.5 pt-4 border-t border-[#26334D]">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#5CC3FA]">
                      2. Perfil del Jugador (Pendiente y Completado)
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-300 mb-1">
                          Saludo ({'{nombre}'})
                        </label>
                        <input
                          type="text"
                          value={textsDraft.playerGreeting}
                          onChange={(e) =>
                            setTextsDraft({
                              ...textsDraft,
                              playerGreeting: e.target.value,
                            })
                          }
                          className="w-full px-3.5 py-2 rounded-xl bg-[#090D16] border border-[#26334D] text-white text-xs focus:border-[#1D9AD6] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-300 mb-1">
                          Etiqueta Pendiente
                        </label>
                        <input
                          type="text"
                          value={textsDraft.pendingBadge}
                          onChange={(e) =>
                            setTextsDraft({
                              ...textsDraft,
                              pendingBadge: e.target.value,
                            })
                          }
                          className="w-full px-3.5 py-2 rounded-xl bg-[#090D16] border border-[#26334D] text-orange-300 text-xs font-semibold focus:border-[#1D9AD6] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-300 mb-1">
                          Título tarjeta formulario
                        </label>
                        <input
                          type="text"
                          value={textsDraft.pendingCardTitle}
                          onChange={(e) =>
                            setTextsDraft({
                              ...textsDraft,
                              pendingCardTitle: e.target.value,
                            })
                          }
                          className="w-full px-3.5 py-2 rounded-xl bg-[#090D16] border border-[#26334D] text-white text-xs focus:border-[#1D9AD6] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-300 mb-1">
                          Link respaldo externo
                        </label>
                        <input
                          type="text"
                          value={textsDraft.openFormButton}
                          onChange={(e) =>
                            setTextsDraft({
                              ...textsDraft,
                              openFormButton: e.target.value,
                            })
                          }
                          className="w-full px-3.5 py-2 rounded-xl bg-[#090D16] border border-[#26334D] text-white text-xs focus:border-[#1D9AD6] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Instrucción encima del formulario
                      </label>
                      <textarea
                        rows={2}
                        value={textsDraft.pendingInstruction}
                        onChange={(e) =>
                          setTextsDraft({
                            ...textsDraft,
                            pendingInstruction: e.target.value,
                          })
                        }
                        className="w-full px-3.5 py-2 rounded-xl bg-[#090D16] border border-[#26334D] text-white text-xs focus:border-[#1D9AD6] focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-300 mb-1">
                          Etiqueta Completado
                        </label>
                        <input
                          type="text"
                          value={textsDraft.completedBadge}
                          onChange={(e) =>
                            setTextsDraft({
                              ...textsDraft,
                              completedBadge: e.target.value,
                            })
                          }
                          className="w-full px-3.5 py-2 rounded-xl bg-[#090D16] border border-[#26334D] text-emerald-300 text-xs font-semibold focus:border-[#1D9AD6] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-300 mb-1">
                          Título confirmación exitosa
                        </label>
                        <input
                          type="text"
                          value={textsDraft.completedTitle}
                          onChange={(e) =>
                            setTextsDraft({
                              ...textsDraft,
                              completedTitle: e.target.value,
                            })
                          }
                          className="w-full px-3.5 py-2 rounded-xl bg-[#090D16] border border-[#26334D] text-white text-xs focus:border-[#1D9AD6] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Mensaje confirmación exitosa
                      </label>
                      <textarea
                        rows={2}
                        value={textsDraft.completedMessage}
                        onChange={(e) =>
                          setTextsDraft({
                            ...textsDraft,
                            completedMessage: e.target.value,
                          })
                        }
                        className="w-full px-3.5 py-2 rounded-xl bg-[#090D16] border border-[#26334D] text-white text-xs focus:border-[#1D9AD6] focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* 3. Mensajes Push / WhatsApp */}
                  <div className="space-y-3.5 pt-4 border-t border-[#26334D]">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#F37021]">
                      3. Textos de Notificaciones (Domingo / Lunes / Martes)
                    </h3>

                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Domingo ({config.schedules?.sundayOpen || '19:00'} hs)
                      </label>
                      <textarea
                        rows={2}
                        value={textsDraft.notifSunday}
                        onChange={(e) =>
                          setTextsDraft({
                            ...textsDraft,
                            notifSunday: e.target.value,
                          })
                        }
                        className="w-full px-3.5 py-2 rounded-xl bg-[#090D16] border border-[#26334D] text-white text-xs focus:border-[#1D9AD6] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Lunes ({config.schedules?.mondayReminder || '17:00'} hs - 1° Recordatorio)
                      </label>
                      <textarea
                        rows={2}
                        value={textsDraft.notifMonday}
                        onChange={(e) =>
                          setTextsDraft({
                            ...textsDraft,
                            notifMonday: e.target.value,
                          })
                        }
                        className="w-full px-3.5 py-2 rounded-xl bg-[#090D16] border border-[#26334D] text-white text-xs focus:border-[#1D9AD6] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Martes ({config.schedules?.tuesdayFinal || '08:00'} hs - Último Aviso)
                      </label>
                      <textarea
                        rows={2}
                        value={textsDraft.notifTuesday}
                        onChange={(e) =>
                          setTextsDraft({
                            ...textsDraft,
                            notifTuesday: e.target.value,
                          })
                        }
                        className="w-full px-3.5 py-2 rounded-xl bg-[#090D16] border border-[#26334D] text-white text-xs focus:border-[#1D9AD6] focus:outline-none"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={savingTexts}
                    className="w-full py-3.5 px-6 rounded-2xl bg-gradient-to-r from-[#F37021] to-orange-500 hover:brightness-110 text-white font-bold text-xs uppercase tracking-wider shadow-xl transition-all"
                  >
                    {savingTexts
                      ? 'Guardando textos...'
                      : 'Guardar Todos los Textos en Vivo'}
                  </button>
                </form>

                {/* Vista Previa en Vivo */}
                <div className="lg:col-span-5">
                  <div className="rounded-3xl bg-[#111827] border border-[#26334D] p-5 sticky top-24 space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#5CC3FA]">
                        <Eye className="w-4 h-4" />
                        Vista Previa en Vivo
                      </span>
                      <div className="inline-flex p-0.5 rounded-lg bg-[#090D16] border border-[#26334D] text-[11px]">
                        <button
                          type="button"
                          onClick={() => setPreviewMode('pending')}
                          className={`px-2.5 py-1 rounded-md font-semibold ${
                            previewMode === 'pending'
                              ? 'bg-[#182235] text-orange-300'
                              : 'text-slate-400'
                          }`}
                        >
                          Pendiente
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewMode('completed')}
                          className={`px-2.5 py-1 rounded-md font-semibold ${
                            previewMode === 'completed'
                              ? 'bg-[#182235] text-emerald-300'
                              : 'text-slate-400'
                          }`}
                        >
                          Completado
                        </button>
                      </div>
                    </div>

                    <div className="rounded-2xl bg-[#090D16] border border-[#26334D] p-4 space-y-4">
                      <KineLogo
                        size="sm"
                        subtitleText={textsDraft.brandSubtitle}
                      />

                      <div className="pt-2 border-t border-[#26334D]">
                        <div className="text-sm font-bold text-white">
                          {textsDraft.homeTitle}
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          {textsDraft.homeDescription}
                        </p>
                      </div>

                      <div className="p-3.5 rounded-xl bg-[#182235] border border-[#26334D] space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-sm text-white">
                            {interpolateText(
                              textsDraft.playerGreeting,
                              players[0]?.name || 'Martín'
                            )}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                              previewMode === 'pending'
                                ? 'bg-[#F37021]/20 text-orange-300'
                                : 'bg-emerald-500/20 text-emerald-300'
                            }`}
                          >
                            {previewMode === 'pending'
                              ? textsDraft.pendingBadge
                              : textsDraft.completedBadge}
                          </span>
                        </div>

                        {previewMode === 'pending' ? (
                          <>
                            <div className="text-xs font-semibold text-slate-200">
                              {textsDraft.pendingCardTitle}
                            </div>
                            <p className="text-[11px] text-slate-400 leading-relaxed">
                              {textsDraft.pendingInstruction}
                            </p>
                          </>
                        ) : (
                          <>
                            <div className="text-xs font-semibold text-emerald-300">
                              {textsDraft.completedTitle}
                            </div>
                            <p className="text-[11px] text-slate-300 leading-relaxed">
                              {textsDraft.completedMessage}
                            </p>
                          </>
                        )}
                      </div>

                      <div className="p-3 rounded-xl bg-[#111827] border border-[#26334D] space-y-1">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-[#F37021]">
                          Notificación Domingo {config.schedules?.sundayOpen || '19:00'} hs
                        </div>
                        <p className="text-[11px] text-slate-200 leading-snug">
                          {interpolateText(
                            textsDraft.notifSunday,
                            players[0]?.name || 'Martín'
                          )}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* --------------------------------------------------------------
                PESTAÑA 3: COMPARTIR / INSTALAR EN CELULARES
               -------------------------------------------------------------- */}
            {adminTab === 'share' && (
              <div className="rounded-3xl bg-[#111827] border border-[#26334D] p-6 space-y-6">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                    Instalación Directa · iPhone y Android
                  </span>
                  <h2 className="text-xl font-bold text-white mt-1">
                    Enviar la App a los 12 jugadores y asegurar que activen Push
                  </h2>
                  <p className="text-xs text-slate-400 mt-1 max-w-3xl leading-relaxed">
                    Copiá el mensaje de bienvenida de abajo y pegalo en el grupo de WhatsApp del equipo. Cuando cada jugador entra y toca <strong className="text-white">"Activar Notificaciones Push"</strong>, en tu pestaña de Jugadores vas a ver cambiar su estado a <strong className="text-emerald-400">Push Activo</strong>.
                  </p>
                </div>

                <div className="p-5 rounded-2xl bg-[#090D16] border border-[#26334D] space-y-4">
                  <div className="flex flex-col sm:flex-row gap-3">
                    <div className="flex-1">
                      <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                        Link publicado de tu App KINÉ
                      </label>
                      <input
                        type="url"
                        placeholder="https://kine-control.vercel.app"
                        value={publishedUrlDraft}
                        onChange={(e) => setPublishedUrlDraft(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#111827] border border-[#26334D] text-sky-300 text-xs font-mono focus:border-[#1D9AD6] focus:outline-none"
                      />
                    </div>
                    <div className="flex items-end gap-2">
                      <button
                        type="button"
                        onClick={handleSaveGeneralSettings}
                        className="px-4 py-2.5 rounded-xl bg-[#182235] hover:bg-slate-800 border border-[#26334D] text-xs font-bold text-white"
                      >
                        Guardar Link
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          copyToClipboard(
                            shareableAppUrl,
                            'app_url',
                            'Link de la app copiado.'
                          )
                        }
                        className="px-4 py-2.5 rounded-xl bg-[#1D9AD6] hover:brightness-110 text-xs font-bold text-white flex items-center gap-1.5"
                      >
                        {copiedKey === 'app_url' ? (
                          <Check className="w-4 h-4" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                        <span>Copiar Link</span>
                      </button>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#26334D] space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-emerald-400">
                        Mensaje con instrucciones listo para el grupo de WhatsApp:
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          copyToClipboard(
                            whatsappGroupWelcomeMsg,
                            'wa_welcome',
                            '¡Mensaje para el grupo de WhatsApp copiado!'
                          )
                        }
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-lg"
                      >
                        {copiedKey === 'wa_welcome' ? (
                          <Check className="w-4 h-4" />
                        ) : (
                          <MessageCircle className="w-4 h-4" />
                        )}
                        <span>Copiar Mensaje Grupal</span>
                      </button>
                    </div>

                    <pre className="p-4 rounded-xl bg-[#111827] border border-[#26334D] text-xs text-slate-300 whitespace-pre-wrap font-sans leading-relaxed">
                      {whatsappGroupWelcomeMsg}
                    </pre>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-5 rounded-2xl bg-[#182235] border border-[#26334D] space-y-2.5">
                    <h3 className="font-bold text-white text-sm flex items-center gap-2">
                      <Smartphone className="w-4 h-4 text-[#5CC3FA]" />
                      <span>Requisito clave en iPhone (iOS 16.4+)</span>
                    </h3>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      En iPhone, las notificaciones Push web funcionan <strong className="text-white">únicamente cuando el jugador agrega la app a su Pantalla de Inicio</strong> desde Safari (Compartir → Agregar a inicio). La app detecta automáticamente si un jugador entra desde un iPhone sin instalarla y le muestra ese paso en pantalla.
                    </p>
                  </div>

                  <div className="p-5 rounded-2xl bg-[#182235] border border-[#26334D] space-y-2.5">
                    <h3 className="font-bold text-white text-sm flex items-center gap-2">
                      <Download className="w-4 h-4 text-[#F37021]" />
                      <span>Cómo verificar tus 12 jugadores</span>
                    </h3>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      Arriba a la derecha de este panel ves el contador <strong className="text-white">"Notificaciones Activas: X/12 celulares"</strong>. Al que figure <em>"Push Sin Activar"</em> podés pedirle en el consultorio que toque el botón naranja en su perfil, o mandarle el recordatorio con el botón verde de <strong className="text-emerald-400">WhatsApp en 1 clic</strong>.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* --------------------------------------------------------------
                PESTAÑA 4: AUTOMATIZACIÓN PUSH (DOM 19HS / LUN 17HS / MAR 8HS)
               -------------------------------------------------------------- */}
            {adminTab === 'automation' && (
              <div className="rounded-3xl bg-[#111827] border border-[#26334D] p-6 space-y-6">
                <div className="border-b border-[#26334D] pb-5">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#F37021]">
                    Cómo garantizar que Push llegue con el celular bloqueado
                  </span>
                  <h2 className="text-xl font-bold text-white mt-1">
                    Servidor Push gratuito (OneSignal + Google Apps Script)
                  </h2>
                  <p className="text-xs text-slate-400 mt-1.5 max-w-3xl leading-relaxed">
                    Para que el celular suene el <strong className="text-white">Domingo {config.schedules?.sundayOpen || '19:00'} hs</strong>, <strong className="text-white">Lunes {config.schedules?.mondayReminder || '17:00'} hs</strong> y <strong className="text-white">Martes {config.schedules?.tuesdayFinal || '08:00'} hs</strong> aunque el jugador tenga la app cerrada, conectá tu <code className="text-sky-300">OneSignal App ID</code> abajo y copiá el script automático para tu cuenta de Google.
                  </p>
                </div>

                {/* Conector directo de OneSignal App ID guardado en Firestore */}
                <div className="p-5 rounded-2xl bg-[#090D16] border border-[#26334D] flex flex-col sm:flex-row items-stretch sm:items-end gap-3">
                  <div className="flex-1">
                    <label className="block text-xs font-bold text-[#5CC3FA] mb-1.5">
                      OneSignal App ID (Pegalo acá sin tocar código)
                    </label>
                    <input
                      type="text"
                      placeholder="Ej: 8f3b21c0-xxxx-4xxx-9xxx-xxxxxxxxxxxx"
                      value={oneSignalAppIdDraft}
                      onChange={(e) => setOneSignalAppIdDraft(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#111827] border border-[#26334D] text-white text-xs font-mono focus:border-[#1B9AD6] focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveGeneralSettings}
                    className="px-5 py-2.5 rounded-xl bg-[#F37021] hover:bg-orange-500 text-white text-xs font-bold shadow-lg transition-all"
                  >
                    Guardar OneSignal ID
                  </button>
                </div>

                {/* Cronograma visual de las 4 ventanas automáticas de la semana */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="p-3.5 rounded-2xl bg-[#182235] border border-emerald-500/30">
                    <div className="text-[11px] font-bold text-emerald-400 uppercase">
                      Domingo 00:00 hs
                    </div>
                    <div className="text-xs font-bold text-white mt-0.5">
                      Reinicio Semanal
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1">
                      Archiva la semana; quien no respondió pasa a racha 0 (😢).
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-[#182235] border border-[#1B9AD6]/40">
                    <div className="text-[11px] font-bold text-[#5CC3FA] uppercase">
                      Domingo {config.schedules?.sundayOpen || '19:00'} hs
                    </div>
                    <div className="text-xs font-bold text-white mt-0.5">
                      Aviso General (12/12)
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1">
                      Envía Push a los 12 celulares con acceso directo al Form.
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-[#182235] border border-[#F37021]/40">
                    <div className="text-[11px] font-bold text-orange-300 uppercase">
                      Lunes {config.schedules?.mondayReminder || '17:00'} hs
                    </div>
                    <div className="text-xs font-bold text-white mt-0.5">
                      1° Recordatorio
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1">
                      Suena SOLO en los celulares que siguen pendientes.
                    </p>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-[#182235] border border-amber-400/40">
                    <div className="text-[11px] font-bold text-amber-300 uppercase">
                      Martes {config.schedules?.tuesdayFinal || '08:00'} hs
                    </div>
                    <div className="text-xs font-bold text-white mt-0.5">
                      Último Recordatorio
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1">
                      Aviso final previo al entrenamiento solo a pendientes.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="p-4 rounded-2xl bg-[#090D16] border border-[#26334D] space-y-1.5">
                    <div className="text-xs font-bold text-[#5CC3FA]">
                      1. Cuenta Web Push en OneSignal
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      Creá tu proyecto gratis en <span className="text-slate-200 font-mono">onesignal.com</span> con la URL de tu app y copiá el <code className="text-sky-300">APP_ID</code> y <code className="text-sky-300">REST_API_KEY</code>.
                    </p>
                  </div>
                  <div className="p-4 rounded-2xl bg-[#090D16] border border-[#26334D] space-y-1.5">
                    <div className="text-xs font-bold text-orange-400">
                      2. Pegar en script.google.com
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      Abrí <span className="text-slate-200 font-mono">script.google.com</span> con la cuenta dueña de tus 12 Google Forms y pegá el código de abajo.
                    </p>
                  </div>
                  <div className="p-4 rounded-2xl bg-[#090D16] border border-[#26334D] space-y-1.5">
                    <div className="text-xs font-bold text-emerald-400">
                      3. Tres relojes semanales
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      En "Activadores" programá: Domingo 19hs, Lunes 17hs y Martes 8am. Solo notificará a quienes sigan pendientes desde el Domingo 00:00 hs.
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-300">
                      Código Google Apps Script sincronizado con tus 12 jugadores y textos:
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        copyToClipboard(
                          generatedAppsScript,
                          'apps_script',
                          'Código Google Apps Script copiado.'
                        )
                      }
                      className="px-4 py-2 rounded-xl bg-[#1D9AD6] hover:brightness-110 text-white text-xs font-bold flex items-center gap-1.5 transition-all"
                    >
                      {copiedKey === 'apps_script' ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Copiado</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copiar Código</span>
                        </>
                      )}
                    </button>
                  </div>

                  <pre className="p-4 rounded-2xl bg-[#060910] border border-[#26334D] text-[11px] text-sky-200/90 font-mono overflow-x-auto max-h-80 leading-relaxed">
                    {generatedAppsScript}
                  </pre>
                </div>
              </div>
            )}

            {/* --------------------------------------------------------------
                PESTAÑA 5: HORARIOS, SEGURIDAD E HISTORIAL DE CIERRES SEMANALES
               -------------------------------------------------------------- */}
            {adminTab === 'settings' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <form
                  onSubmit={handleSaveGeneralSettings}
                  className="lg:col-span-6 rounded-3xl bg-[#111827] border border-[#26334D] p-6 space-y-6"
                >
                  <div>
                    <h2 className="text-lg font-bold text-white">
                      Horarios Semanales y PIN Staff
                    </h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      El reinicio de estados a "Pendiente" ocurre automáticamente cada <strong className="text-slate-200">Domingo a las 00:00 hs</strong>. Acá ajustás los horarios de aviso:
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                        Domingo (Envío)
                      </label>
                      <input
                        type="time"
                        value={scheduleDraft.sundayOpen}
                        onChange={(e) =>
                          setScheduleDraft({
                            ...scheduleDraft,
                            sundayOpen: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2.5 rounded-xl bg-[#090D16] border border-[#26334D] text-white text-sm focus:border-[#1D9AD6] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                        Lunes (1° Aviso)
                      </label>
                      <input
                        type="time"
                        value={scheduleDraft.mondayReminder}
                        onChange={(e) =>
                          setScheduleDraft({
                            ...scheduleDraft,
                            mondayReminder: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2.5 rounded-xl bg-[#090D16] border border-[#26334D] text-white text-sm focus:border-[#1D9AD6] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                        Martes (Último)
                      </label>
                      <input
                        type="time"
                        value={scheduleDraft.tuesdayFinal}
                        onChange={(e) =>
                          setScheduleDraft({
                            ...scheduleDraft,
                            tuesdayFinal: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2.5 rounded-xl bg-[#090D16] border border-[#26334D] text-white text-sm focus:border-[#1D9AD6] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                      Cambiar PIN de Staff KINÉ (actual: {config.adminPin})
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      placeholder="Nuevo PIN de 4 dígitos"
                      value={newAdminPin}
                      onChange={(e) =>
                        setNewAdminPin(e.target.value.replace(/\D/g, ''))
                      }
                      className="w-full sm:w-64 px-3.5 py-2.5 rounded-xl bg-[#090D16] border border-[#26334D] text-white text-sm font-mono focus:border-[#1D9AD6] focus:outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    className="px-6 py-3 rounded-xl bg-[#1B9AD6] hover:brightness-110 text-white font-bold text-xs uppercase tracking-wider shadow-lg transition-all"
                  >
                    Guardar Ajustes
                  </button>

                  <div className="pt-4 border-t border-[#26334D] space-y-2">
                    <div className="text-xs font-semibold text-slate-300">
                      Prueba de cambio de semana (Staff Test)
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Permite probar ahora mismo qué ocurre un Domingo a las 00:00 hs: archiva la semana actual, pone a los 12 como Pendientes y pasa a racha 0 (😢) a quienes figuraban sin responder.
                    </p>
                    <button
                      type="button"
                      onClick={handleSimulateSundayRollover}
                      className="px-4 py-2.5 rounded-xl bg-[#182235] hover:bg-slate-800 border border-[#F37021]/40 text-orange-300 text-xs font-bold flex items-center gap-2 transition-all"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Simular Cierre de Domingo 00:00 hs</span>
                    </button>
                  </div>
                </form>

                {/* Historial de semanas archivadas automáticamente cada Domingo 00:00 hs */}
                <div className="lg:col-span-6 rounded-3xl bg-[#111827] border border-[#26334D] p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-lg font-bold text-white flex items-center gap-2">
                        <History className="w-5 h-5 text-[#F37021]" />
                        <span>Archivo Histórico de Semanas</span>
                      </h2>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Ciclo actual activo: <strong className="text-sky-300">{config.currentWeekId || activeWeek.currentWeekId}</strong> (Dom 00:00 hs)
                      </p>
                    </div>
                  </div>

                  {Array.isArray(config.weeklyHistory) &&
                  config.weeklyHistory.length > 0 ? (
                    <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                      {config.weeklyHistory.map((item, idx) => (
                        <div
                          key={`${item.weekId}-${idx}`}
                          className="p-3.5 rounded-2xl bg-[#182235] border border-[#26334D] flex items-center justify-between gap-3"
                        >
                          <div>
                            <div className="text-xs font-bold text-white">
                              Semana del Domingo {item.weekId}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              Cerrada: {formatTimestamp(item.closedAt)}
                            </div>
                          </div>
                          <span className="px-3 py-1 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-bold">
                            {item.completedCount}/{item.totalPlayers} completaron
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="p-6 rounded-2xl bg-[#090D16] border border-dashed border-[#26334D] text-center text-xs text-slate-400 leading-relaxed">
                      El próximo <strong className="text-slate-200">Domingo a las 00:00 hs</strong> se archivará automáticamente el resumen de esta semana acá mismo y los 12 jugadores pasarán a estado Pendiente para la nueva semana.
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* ====================================================================
          MODAL EDITAR JUGADOR (NOMBRE, PIN, WHATSAPP, FORM, RACHA Y TOTAL AÑO)
         ==================================================================== */}
      {editingPlayer && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-3xl bg-[#111827] border border-[#26334D] p-6 shadow-2xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#26334D] pb-4">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#5CC3FA]">
                  Jugador #{editingPlayer.order}
                </span>
                <h3 className="text-lg font-bold text-white">
                  Editar Perfil, Google Form y Ranking
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingPlayer(null)}
                className="p-2 rounded-xl bg-[#182235] text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSavePlayerEdit} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Nombre del Jugador
                  </label>
                  <input
                    type="text"
                    required
                    value={editingPlayer.name}
                    onChange={(e) =>
                      setEditingPlayer({
                        ...editingPlayer,
                        name: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#090D16] border border-[#26334D] text-white text-sm focus:border-[#1D9AD6] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    PIN (4 dígitos)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    required
                    value={editingPlayer.pin}
                    onChange={(e) =>
                      setEditingPlayer({
                        ...editingPlayer,
                        pin: e.target.value.replace(/\D/g, ''),
                      })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#090D16] border border-[#26334D] text-white text-sm font-mono text-center tracking-widest focus:border-[#1D9AD6] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Link individual de Google Forms
                </label>
                <input
                  type="url"
                  required
                  placeholder="https://docs.google.com/forms/d/e/.../viewform"
                  value={editingPlayer.formUrl}
                  onChange={(e) =>
                    setEditingPlayer({
                      ...editingPlayer,
                      formUrl: e.target.value,
                    })
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#090D16] border border-[#26334D] text-sky-300 text-xs font-mono focus:border-[#1D9AD6] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    WhatsApp (con código país, ej: 54911...)
                  </label>
                  <input
                    type="tel"
                    placeholder="5491122334455"
                    value={editingPlayer.phone || ''}
                    onChange={(e) =>
                      setEditingPlayer({
                        ...editingPlayer,
                        phone: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#090D16] border border-[#26334D] text-white text-sm focus:border-[#1D9AD6] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1 flex items-center gap-1">
                    <Layers className="w-3.5 h-3.5 text-[#F37021]" />
                    <span>Páginas/secciones del Form</span>
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={15}
                    value={editingPlayer.formPages || 1}
                    onChange={(e) =>
                      setEditingPlayer({
                        ...editingPlayer,
                        formPages: Math.max(1, Number(e.target.value) || 1),
                      })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#090D16] border border-[#26334D] text-white text-sm focus:border-[#1D9AD6] focus:outline-none"
                  />
                </div>
              </div>

              {/* Ajuste manual de Racha Actual y Total de Semanas en el Año */}
              <div className="p-4 rounded-2xl bg-[#182235] border border-[#26334D] space-y-3">
                <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                  <Trophy className="w-3.5 h-3.5 text-[#F37021]" />
                  <span>Estadísticas para la Tabla de Posiciones</span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                      {getStreakBadge(editingPlayer.streak).emoji} Racha actual (0=😢, 1-3=👍, 4+=🔥)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={200}
                      value={editingPlayer.streak ?? 0}
                      onChange={(e) =>
                        setEditingPlayer({
                          ...editingPlayer,
                          streak: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl bg-[#090D16] border border-[#26334D] text-orange-300 font-bold text-sm focus:border-[#1D9AD6] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                      📅 Total en el año (0 a 52)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={52}
                      value={editingPlayer.totalYear ?? 0}
                      onChange={(e) =>
                        setEditingPlayer({
                          ...editingPlayer,
                          totalYear: Math.min(
                            52,
                            Math.max(0, Number(e.target.value) || 0)
                          ),
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl bg-[#090D16] border border-[#26334D] text-sky-300 font-bold text-sm focus:border-[#1D9AD6] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-3 flex items-center justify-end gap-2.5 border-t border-[#26334D]">
                <button
                  type="button"
                  onClick={() => setEditingPlayer(null)}
                  className="px-4 py-2.5 rounded-xl bg-[#182235] hover:bg-slate-700 text-slate-300 text-xs font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-5 py-2.5 rounded-xl bg-[#1D9AD6] hover:brightness-110 text-white text-xs font-bold shadow-lg"
                >
                  {savingEdit ? 'Guardando...' : 'Guardar Cambios'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
