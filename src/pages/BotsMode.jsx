import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { BarChart3, Download, ExternalLink, FileSpreadsheet, History, Layers, ListTree, Loader2, LogOut, Settings, SkipForward, Sliders, Trophy, Volume2, VolumeX } from 'lucide-react';
import { applyAction, awardPots, bbaPotOpts, calcEquity, computePots, dealNextStreet, evaluate7, evaluateOmahaStyle, evaluateWinners, fillBoard, getDisplayLastAction, getDisplayStreetBet, isPotLimitVariant, POS, positionForSeat, potLimitMaxRaiseTo, potTotal as getContestedPotTotal, raiseLabel, refundUncontestedPots, startHand, tryAutoWinners, winningHandCards } from '@/lib/poker';
import { isSevenTwo } from '@/lib/sevenTwoPatterns';
import { exportHandsToCSV, exportHandsToGoogleSheet, exportHandsToXlsx } from '@/lib/googleSheetsExport';
import { downloadPokerStarsTxt } from '@/lib/pokerStarsExport';
import { generateGoDeck } from '@/lib/goMode';
import {
  GAME_TYPES,
  betShortcuts,
  displayBet,
  displayStack,
  minChipForBlinds,
  roundDownTo,
  roundToNearest,
  roundUpTo,
} from '@/lib/tableRules';
import {
  BOT_DIFFICULTIES,
  BOT_SPEEDS,
  BOT_STYLES,
  STYLE_SHORT,
  allBotProfiles,
  blindLevelsForSpeed,
  botThinkDelay,
  decideBotAction,
  formatBlindLevel,
  handsPerLevel,
  assignLiveDifficulties,
  assignStyles,
  assignProfiles,
  findBotProfile,
  nextBlindSeats,
  parseStyleSpec,
  pickLiveCue,
  resolveStyle,
  thinkDelay,
  updateTiltOnHandEnd,
} from '@/lib/bots';
import { getBotsSession, upsertBotsSession } from '@/lib/botsSessionsStore';
import { ensureProfileBaseline, recordHandForBots, profileStats, subscribeBotProfiles } from '@/lib/botProfilesStore';
import { computePlayerStats, isAggressiveAction } from '@/lib/botStats';
import { listCustomBots, subscribeCustomBots } from '@/lib/customBotsStore';
import CustomBotBuilderModal from '@/components/poker/CustomBotBuilderModal';
import HandHistoryCard from '@/components/poker/HandHistoryCard';
import BetKeypad from '@/components/poker/BetKeypad';
import TableThemePicker from '@/components/poker/TableThemePicker';
import { getTableTheme, useTableAppearance } from '@/lib/tableAppearance';
import { useTheme } from '@/lib/ThemeContext';
import {
  isClubAudioMuted,
  setClubAudioMuted,
  playDealSound,
  playChipSound,
  playCheckSound,
  playFoldSound,
  playAllInSound,
  playTurnAlert,
  playWinSound,
  playBombPotSound,
} from '@/lib/clubAudio';

const SUIT_SYMBOL = { s: '♠', h: '♥', d: '♦', c: '♣' };
const RED_SUITS = { h: true, d: true };
const RANK_VALUE = { '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9, T: 10, J: 11, Q: 12, K: 13, A: 14 };
const SUIT_VALUE = { s: 4, h: 3, d: 2, c: 1 };
const STACK_PRESETS = [25, 50, 100, 150, 200];
const CASH_STACK_PRESETS = [100, 200, 300, 500, 1000];

function defaultTournamentPayouts(seats) {
  const n = Math.max(2, Number(seats) || 6);
  if (n === 2) return [100];
  if (n === 3) return [70, 30];
  return [50, 30, 20];
}

function payoutOrdinal(n) {
  const num = Math.round(Number(n) || 0);
  const s = ['th', 'st', 'nd', 'rd'];
  const v = num % 100;
  return `${num}${s[(v - 20) % 10] || s[v] || s[0]}`;
}

function randomCashBotBuyIn(bb, minAllowed = 0) {
  const b = Math.max(1, Number(bb) || 2);
  const rolled = Math.round((200 + Math.random() * 800) * b);
  return Math.max(rolled, Math.round(Number(minAllowed) || 0));
}

function pickNewCashBot(existingProfileIds, baseDifficulty, gameType) {
  const pool = allBotProfiles().filter((p) => !existingProfileIds.has(p.id));
  const list = pool.length > 0 ? pool : allBotProfiles();
  const profile = list[Math.floor(Math.random() * list.length)];
  const diff = gameType === 'live'
    ? (assignLiveDifficulties(baseDifficulty, 1)[0] || baseDifficulty)
    : baseDifficulty;
  return { profile, difficulty: diff };
}

function awardRunItMultiple(settled, holes, boards, pots) {
  const variant = settled.variant || 'nlh';
  const holeSize = variant === 'plo5' ? 5 : variant === 'plo' ? 4 : 2;
  const players = settled.players.map((p) => ({ ...p }));
  const numRuns = boards.length;
  const winners = [];
  const boardSummaries = boards.map((board, bIdx) => {
    const wonBy = new Map();
    pots.forEach((pot, pIdx) => {
      if (!pot || pot.amount <= 0) return;
      const baseShare = Math.floor(pot.amount / numRuns);
      const rem = pot.amount - baseShare * numRuns;
      const slice = baseShare + (bIdx === 0 ? rem : 0);
      if (slice <= 0) return;
      const eligible = (pot.eligible || []).filter((id) => players.find((p) => p.id === id)?.status !== 'folded');
      if (!eligible.length) return;
      const wIds = evaluateWinners(eligible, holes, board, variant, holeSize);
      const picks = Array.isArray(wIds) && wIds.length ? wIds : [eligible[0]];
      const each = Math.floor(slice / picks.length);
      let odd = slice - each * picks.length;
      picks.forEach((pid) => {
        const gain = each + (odd > 0 ? 1 : 0);
        if (odd > 0) odd -= 1;
        const pl = players.find((x) => x.id === pid);
        if (pl) pl.stack += gain;
        winners.push({ potIndex: pIdx, boardIndex: bIdx, playerId: pid, amount: gain });
        wonBy.set(pid, (wonBy.get(pid) || 0) + gain);
      });
    });
    const winnerList = [...wonBy.entries()].map(([playerId, amount]) => {
      const pl = players.find((x) => x.id === playerId);
      return { playerId, name: pl?.name || `P${playerId}`, amount };
    });
    return { boardIndex: bIdx, board, winners: winnerList };
  });
  return {
    ...settled,
    phase: 'awarded',
    players,
    pots,
    winners,
    communityCards: boards[0],
    runItCount: numRuns,
    runItBoards: boards,
    runItSummaries: boardSummaries,
  };
}

function cardText(card) {
  if (!card) return '';
  return `${card.rank === 'T' ? '10' : card.rank}${SUIT_SYMBOL[card.suit] || card.suit}`;
}

function sortHole(cards) {
  if (!Array.isArray(cards)) return [];
  return [...cards].sort((a, b) => {
    const rd = (RANK_VALUE[b?.rank] || 0) - (RANK_VALUE[a?.rank] || 0);
    return rd !== 0 ? rd : (SUIT_VALUE[b?.suit] || 0) - (SUIT_VALUE[a?.suit] || 0);
  });
}

const ACTION_LABEL = { fold: 'Fold', check: 'Check', call: 'Call', bet: 'Bet', raise: 'Raise', allin: 'All-in', sb: 'SB', bb: 'BB', straddle: 'Straddle' };

// Online shows bet/raise/3-bet/4-bet; live rooms call every later raise a raise.
function seatActionLabel(la, live = false) {
  if (!la || !la.type) return '';
  if (la.type === 'bet' || la.type === 'raise') return raiseLabel(la.raiseLevel, live);
  if (la.type === 'allin') return live ? 'All in' : 'All-in';
  return ACTION_LABEL[la.type] || la.type;
}

function CardChip({ card, fourColor = false, delay = 0, highlighted = false }) {
  if (!card) {
    return (
      <span className="inline-flex items-center justify-center w-7 h-10 sm:w-8 sm:h-11 rounded-md bg-[#0f1319] border border-slate-700/70" />
    );
  }
  const red = RED_SUITS[card.suit];
  const color = !fourColor
    ? (red ? 'text-rose-600' : 'text-slate-900')
    : card.suit === 'h' ? 'text-rose-600'
      : card.suit === 'd' ? 'text-sky-600'
        : card.suit === 'c' ? 'text-emerald-600'
          : 'text-slate-900';
  const rankText = card.rank === 'T' ? '10' : card.rank;
  return (
    <span
      className={`inline-flex items-center justify-center w-7 h-10 sm:w-8 sm:h-11 rounded-md border text-sm font-black leading-none transition-transform ${
        highlighted
          ? 'bg-amber-100 border-amber-400 ring-2 ring-amber-400 scale-105 shadow-[0_0_12px_rgba(245,158,11,0.8)]'
          : 'bg-white border-slate-300 shadow-sm'
      }`}
      style={{ animation: 'lcDealIn 200ms ease-out both', animationDelay: `${delay}ms` }}
    >
      <span className={color}>
        <span>{rankText}</span>
        <span className="suit-glyph">{SUIT_SYMBOL[card.suit] || card.suit}</span>
      </span>
    </span>
  );
}

function formatChips(n, unit, bigBlind) {
  const v = Math.round(Number(n) || 0);
  if (unit === 'bb') {
    const bb = Number(bigBlind) || 1;
    return `${(v / bb).toFixed(v % bb === 0 ? 0 : 1)} bb`;
  }
  return v.toLocaleString('en-US');
}

const STYLE_CHOICES = BOT_STYLES.filter((s) => s.id !== 'random');

/** Canonical seat-order positions (D..BB, UTG..CO) for a hand's players. */
function positionLabels(hand) {
  const dealt = [...(hand.players || [])].sort((a, b) => a.seat - b.seat);
  if (!dealt.length) return {};
  const n = dealt.length;
  const labels = {};
  if (n === 2) {
    dealt.forEach((p) => {
      labels[p.name] = p.seat === hand.sbSeat || p.seat === hand.buttonSeat ? 'BTN' : 'BB';
    });
    return labels;
  }
  const btnIdx = dealt.findIndex((p) => Number(p.seat) === Number(hand.buttonSeat));
  if (btnIdx >= 0) {
    dealt.forEach((p, i) => {
      labels[p.name] = positionForSeat(n, btnIdx, i, hand.variant);
    });
    return labels;
  }
  const sbIdx = dealt.findIndex((p) => Number(p.seat) === Number(hand.sbSeat));
  const bbIdx = dealt.findIndex((p) => Number(p.seat) === Number(hand.bbSeat));
  if (sbIdx >= 0) {
    const posList = (POS[n + 1] || POS[10]).filter((x) => x !== 'BTN');
    dealt.forEach((p, i) => {
      const offset = (i - sbIdx + n) % n;
      labels[p.name] = posList[offset] || 'P';
    });
    return labels;
  }
  if (bbIdx >= 0) {
    const posList = (POS[n + 1] || POS[10]).filter((x) => x !== 'BTN' && x !== 'SB');
    dealt.forEach((p, i) => {
      const offset = (i - bbIdx + n) % n;
      labels[p.name] = posList[offset] || 'P';
    });
    return labels;
  }
  return labels;
}

/** Snapshot of one finished hand, shaped like Action Tracking hand records. */
function buildHandRecord(hand, awarded, holes, levelLabel, live = false, pots = null, seats = null) {
  const positions = positionLabels(hand);
  const holeCards = {};
  hand.players.forEach((p) => { holeCards[p.id] = holes[p.id] || []; });
  return {
    id: `${awarded.handNumber}-${Date.now()}`,
    handNumber: awarded.handNumber,
    mode: awarded.isCashMode ? 'cash' : 'tournament',
    gameType: live ? 'live' : 'online',
    isLive: live,
    variant: awarded.variant || 'nlh',
    refunds: Array.isArray(awarded.refunds) ? awarded.refunds : undefined,
    level: levelLabel,
    smallBlind: awarded.smallBlind,
    bigBlind: awarded.bigBlind,
    anteType: awarded.anteType || (awarded.variant === 'short_deck' ? 'short_deck' : (awarded.isCashMode ? 'none' : 'bba')),
    anteAmount: awarded.anteAmount,
    runItCount: awarded.runItCount || undefined,
    runItBoards: Array.isArray(awarded.runItBoards) && awarded.runItBoards.length > 1 ? awarded.runItBoards : undefined,
    sideGameNote: awarded.sideGameNote || undefined,
    buttonSeat: awarded.buttonSeat ?? hand.buttonSeat,
    sbSeat: awarded.sbSeat ?? hand.sbSeat,
    bbSeat: awarded.bbSeat ?? hand.bbSeat,
    pots: Array.isArray(pots) ? pots : undefined,
    currency: '',
    players: hand.players.map((p) => {
      const end = awarded.players.find((x) => x.seat === p.seat);
      const seat = Array.isArray(seats) ? seats.find((s) => s.seat === p.seat) : null;
      const isHero = p.name === 'You' || !!seat?.isHero;
      const styleId = seat?.styleId || p.styleId || null;
      const playstyle = isHero
        ? 'Hero'
        : styleId
        ? (BOT_STYLES.find((b) => b.id === styleId)?.label || STYLE_SHORT[styleId] || findBotProfile(styleId)?.shortLabel || styleId)
        : '';
      return {
        id: p.id,
        seat: p.seat,
        name: p.name,
        position: positions[p.name] || '',
        isHero,
        styleId,
        playstyle,
        rank: p.rank,
        stack: p.initialStack ?? p.stack,
        initialStack: p.initialStack ?? p.stack,
        endStack: end ? end.stack : p.stack,
        totalBet: p.totalBet || 0,
        antePaid: p.antePaid || 0,
      };
    }),
    positions,
    holeCards,
    communityCards: (awarded.communityCards || []).filter((c) => c && !c.hidden),
    actions: (hand.actionHistory || []).map((a) => ({
      street: a.street,
      player: a.player,
      playerId: a.playerId,
      action: live && /^\d+-bet$/.test(a.action || '') ? 'Raise' : a.action,
      rawAction: a.rawAction,
      rawType: a.rawType,
      rawRaiseLevel: a.rawRaiseLevel,
      rawWentAllIn: a.rawWentAllIn,
      rawAmount: a.rawAmount,
      rawBetTo: a.rawBetTo,
      rawChips: a.rawChips,
      chips: a.chips,
      betTo: a.betTo,
      facingBet: a.facingBet,
      isAggressive: a.isAggressive != null ? a.isAggressive : isAggressiveAction(a),
      raiseLevel: a.raiseLevel,
    })),
    winners: (awarded.winners || []).map((w) => ({ potIndex: w.potIndex, playerId: w.playerId, amount: w.amount })),
  };
}

const DEFAULT_SETUP = {
  sessionName: '',
  gameFormat: 'tournament', // 'tournament' | 'cash'
  variant: 'nlh',
  gameType: 'online',
  difficulty: 'medium',
  seats: 6,
  stackBb: 100,
  speed: 'regular',
  styleSpecs: {},
  customBotIds: [],
  // Tournament payout percentages (auto-defaulted by seat count until customized)
  payoutStructure: [50, 30, 20],
  payoutsCustomized: false,
  // Cash-specific settings
  cashSb: 1,
  cashBb: 2,
  allowStraddle: true,
  allowRestraddle: true,
  allowRunItTwice: true,
  sideGames: {
    sevenTwo: false,
    sevenTwoAmount: 10,
    nit: false,
    nitAmount: 10,
    bombPot: false,
    bombPotCost: 10,
    bombPotEvery: 10,
  },
};

export default function BotsMode() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { isLight } = useTheme();
  const [tableAppearance, updateTableAppearance] = useTableAppearance();
  const feltTheme = useMemo(() => getTableTheme(tableAppearance.tableTheme, isLight), [tableAppearance.tableTheme, isLight]);
  const [soundMuted, setSoundMuted] = useState(() => isClubAudioMuted());
  const prevBotsAudioRef = useRef({ handNum: 0, phase: '', street: '', boardLen: 0, actionCount: 0, isHeroTurn: false });
  const [setup, setSetup] = useState(null);
  const [setupDraft, setSetupDraft] = useState(DEFAULT_SETUP);
  const [game, setGame] = useState(null);
  const [hand, setHand] = useState(null);
  const [holes, setHoles] = useState({});
  const [history, setHistory] = useState([]);
  const [handRecords, setHandRecords] = useState([]);
  const [showHistory, setShowHistory] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showStructure, setShowStructure] = useState(false);
  const [showLevels, setShowLevels] = useState(false);
  const [showEnd, setShowEnd] = useState(false);
  const [showStyle, setShowStyle] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const [showCustomBuilder, setShowCustomBuilder] = useState(false);
  const [customBots, setCustomBots] = useState(() => listCustomBots());

  useEffect(() => {
    return subscribeCustomBots(() => setCustomBots(listCustomBots()));
  }, []);
  const [botStats, setBotStats] = useState(null);
  const [statsVersion, setStatsVersion] = useState(0);
  const [setupError, setSetupError] = useState(null);
  const [equity, setEquity] = useState(null);
  const [unit, setUnit] = useState('chips');
  const [fourColor, setFourColor] = useState(false);
  const [levelSeconds, setLevelSeconds] = useState(0);
  const [champion, setChampion] = useState(null);
  const [heroBusted, setHeroBusted] = useState(false);
  const [sessionOutcome, setSessionOutcome] = useState(null);
  const [raiseTo, setRaiseTo] = useState('');
  const [checkFold, setCheckFold] = useState(false);
  const [showKeypad, setShowKeypad] = useState(false);
  const [flash, setFlash] = useState(null);
  const [liveCue, setLiveCue] = useState(null);
  const [showOffCards, setShowOffCards] = useState(null);
  const [tableNotice, setTableNotice] = useState(null);
  const [runItChoice, setRunItChoice] = useState(null); // null | 1 | 2 | 3
  const [cashRebuyOpen, setCashRebuyOpen] = useState(false);
  const [cashRebuyBb, setCashRebuyBb] = useState(200);
  const tiltRef = useRef({});
  const liveMemoryRef = useRef({});
  const botExitStacksRef = useRef({});
  const noticeTimerRef = useRef(null);
  const [hydrated, setHydrated] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportUrl, setExportUrl] = useState(null);
  const [exportError, setExportError] = useState('');

  const deckRef = useRef([]);
  const raiseInputRef = useRef(null);
  const gameRef = useRef(null);
  const handRef = useRef(null);
  const sessionIdRef = useRef(null);
  const sessionStartRef = useRef(0);
  const handRecordsRef = useRef([]);
  const heroRankRef = useRef(null);
  const runItChoiceRef = useRef(null);

  useEffect(() => { runItChoiceRef.current = runItChoice; }, [runItChoice]);

  const showNotice = useCallback((msg, ms = 3600) => {
    if (!msg) return;
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    setTableNotice(msg);
    noticeTimerRef.current = setTimeout(() => setTableNotice(null), ms);
  }, []);

  useEffect(() => { gameRef.current = game; }, [game]);
  useEffect(() => { handRef.current = hand; }, [hand]);
  useEffect(() => { handRecordsRef.current = handRecords; }, [handRecords]);

  const levels = useMemo(() => blindLevelsForSpeed(setup?.speed || setupDraft.speed), [setup?.speed, setupDraft.speed]);

  // Level clock (informational; blinds advance by hands played, per structure setup)
  useEffect(() => {
    if (!game || champion || heroBusted) return;
    const id = setInterval(() => setLevelSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [game, champion, heroBusted]);

  // Resume a saved session (home screen "Resume" opens /bots?s=<id>).
  useEffect(() => {
    const id = searchParams.get('s');
    if (!id) { setHydrated(true); return; }
    const saved = getBotsSession(id);
    if (!saved || saved.status !== 'in_progress' || !saved.state?.game) {
      setHydrated(true);
      return;
    }
    sessionIdRef.current = saved.id;
    sessionStartRef.current = saved.createdAt || Date.now();
    heroRankRef.current = saved.heroRank || null;
    setSetup(saved.setup || DEFAULT_SETUP);
    setSetupDraft(saved.setup || DEFAULT_SETUP);
    if (saved.sessionName) {
      setSetup((s) => ({ ...s, sessionName: saved.sessionName }));
      setSetupDraft((s) => ({ ...s, sessionName: saved.sessionName }));
    }
    setGame(saved.state.game);
    setHand(saved.state.hand || null);
    setHoles(saved.state.holes || {});
    setHistory(saved.state.history || []);
    setHandRecords(saved.handRecords || []);
    deckRef.current = saved.state.deck || [];
    setLevelSeconds(saved.state.levelSeconds || 0);
    setHydrated(true);
    // Only the first mount should hydrate; later navigation inside the page is a new game.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const persistSession = useCallback((outcome) => {
    const id = sessionIdRef.current;
    if (!id || !setup || !game) return;
    const isCashGame = (game.gameFormat || setup.gameFormat) === 'cash';
    const heroSeatObj = (game.seats || []).find((s) => s.isHero);
    const heroStackNow = heroSeatObj ? Number(game.stacks?.[heroSeatObj.seat] || 0) : 0;
    const heroNet = isCashGame ? heroStackNow - Number(game.heroBuyInTotal || 0) : null;
    upsertBotsSession({
      id,
      sessionName: (setup.sessionName || game?.sessionName || '').trim(),
      createdAt: sessionStartRef.current || Date.now(),
      updatedAt: Date.now(),
      status: outcome ? 'complete' : 'in_progress',
      outcome: outcome || null,
      heroRank: isCashGame ? null : (heroRankRef.current || (outcome === 'win' ? 1 : null)),
      heroNet,
      totalPlayers: (game.seats || []).length,
      setup,
      heroName: 'You',
      seats: (game.seats || []).map((s) => ({
        seat: s.seat,
        name: s.name,
        isHero: !!s.isHero,
        styleId: s.styleId || null,
        eliminated: !!s.eliminated,
      })),
      handCount: handRecords.length,
      handRecords,
      state: outcome ? null : {
        game,
        hand,
        holes,
        deck: deckRef.current,
        history,
        levelSeconds,
      },
    });
  }, [setup, game, hand, holes, history, handRecords, levelSeconds]);

  // Keep the saved session current so a refresh or the home screen can resume it.
  useEffect(() => {
    if (!hydrated || !sessionIdRef.current) return;
    persistSession(sessionOutcome);
  }, [hydrated, persistSession, sessionOutcome]);

  const startGame = (draft) => {
    const botCount = Number(draft.seats) - 1;
    const pickedCustomIds = (Array.isArray(draft.customBotIds) ? draft.customBotIds : [])
      .filter((id) => customBots.some((b) => b.id === id))
      .slice(0, botCount);
    const remainingBotCount = Math.max(0, botCount - pickedCustomIds.length);
    const specs = draft.styleSpecs || {};
    const anySpec = Object.values(specs).some((v) => String(v ?? '').trim() !== '');
    let builtInStyles = [];
    if (remainingBotCount > 0) {
      if (!anySpec) {
        builtInStyles = Array.from({ length: remainingBotCount }, () => resolveStyle('random'));
      } else {
        const assigned = assignStyles(specs, remainingBotCount);
        if (assigned.error) {
          setSetupError(assigned.error);
          return;
        }
        builtInStyles = assigned.styles.map((id) => resolveStyle(id));
      }
    }
    const botStyles = [
      ...pickedCustomIds.map((id) => `custom:${id}`),
      ...builtInStyles,
    ];
    // One distinct named profile per bot, so a table never seats the same
    // player twice unless a style runs out of its 13 profiles.
    const botProfiles = assignProfiles(botStyles);
    const liveDifficulties = draft.gameType === 'live'
      ? assignLiveDifficulties(draft.difficulty, botStyles.length)
      : botStyles.map(() => draft.difficulty);
    setSetupError(null);
    const seats = [];
    const ring = [];
    for (let i = 0; i < Number(draft.seats); i++) {
      const profile = i === 0 ? null : botProfiles[i - 1];
      seats.push({
        seat: i,
        playerId: i,
        name: i === 0 ? 'You' : (profile?.name || `Bot ${i}`),
        isHero: i === 0,
        styleId: i === 0 ? null : (profile?.styleId || 'random'),
        profileId: i === 0 ? null : (profile?.id || null),
        difficulty: i === 0 ? null : (liveDifficulties[i - 1] || draft.difficulty),
        eliminated: false,
      });
      ring.push(i);
    }
    const isCash = draft.gameFormat === 'cash';
    const cashSb = Math.max(0.5, Number(draft.cashSb) || 1);
    const cashBb = Math.max(cashSb, Number(draft.cashBb) || 2);
    const bb = isCash ? cashBb : blindLevelsForSpeed(draft.speed)[0].bb;
    const heroStartStack = Math.round(Number(draft.stackBb) * bb);
    const stacks = {};
    seats.forEach((s) => {
      stacks[s.playerId] = s.isHero
        ? heroStartStack
        : isCash
          ? randomCashBotBuyIn(bb)
          : heroStartStack;
    });
    const payouts = isCash
      ? []
      : (Array.isArray(draft.payoutStructure) && draft.payoutStructure.length
        ? draft.payoutStructure
        : defaultTournamentPayouts(seats.length));
    const g = {
      ...draft,
      gameFormat: isCash ? 'cash' : 'tournament',
      cashSb,
      cashBb,
      heroBuyInTotal: heroStartStack,
      payoutStructure: payouts,
      nitPending: isCash && draft.sideGames?.nit ? seats.map((s) => s.seat) : [],
      sessionName: (draft.sessionName || '').trim(),
      seats,
      ring,
      stacks,
      difficulty: draft.difficulty,
      speed: draft.speed,
      levelIndex: 0,
      handsThisLevel: 0,
      handsTarget: handsPerLevel(draft.speed, seats.length),
      buttonSeat: ring[Math.floor(Math.random() * ring.length)],
      sbSeat: null,
      bbSeat: null,
      handNumber: 0,
    };
    sessionIdRef.current = `bots_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    sessionStartRef.current = Date.now();
    heroRankRef.current = null;
    botExitStacksRef.current = {};
    setSetup({ ...draft, gameFormat: isCash ? 'cash' : 'tournament', cashSb, cashBb, payoutStructure: payouts });
    setHistory([]);
    setHandRecords([]);
    setChampion(null);
    setHeroBusted(false);
    setCashRebuyOpen(false);
    setCashRebuyBb(Math.max(100, Math.min(1000, Number(draft.stackBb) || 200)));
    setRunItChoice(null);
    setSessionOutcome(null);
    setLevelSeconds(0);
    tiltRef.current = {};
    liveMemoryRef.current = {};
    setLiveCue(null);
    setShowOffCards(null);
    setTableNotice(null);
    setHoles({});
    setHand(null);
    setGame(g);
  };

  const dealHand = useCallback((g) => {
    if (!g) return;
    const isCash = g.gameFormat === 'cash';
    const live = g.seats.filter((s) => !s.eliminated && (g.stacks[s.seat] || 0) > 0);
    if (live.length < 2) {
      if (isCash) {
        // In cash games, keep the table alive by seating a replacement bot if Hero is still playing.
        const heroSeat = g.seats.find((s) => s.isHero);
        if (heroSeat && !heroSeat.eliminated && (g.stacks[heroSeat.seat] || 0) > 0) {
          const bb = Number(g.cashBb) || 2;
          const used = new Set(g.seats.map((s) => s.profileId).filter(Boolean));
          const { profile, difficulty } = pickNewCashBot(used, g.difficulty, g.gameType);
          const openSeatIdx = g.seats.findIndex((s) => !s.isHero && s.eliminated);
          const newSeatNo = openSeatIdx >= 0 ? g.seats[openSeatIdx].seat : g.seats.length;
          const minBuy = botExitStacksRef.current[profile?.id] || 0;
          const buyIn = randomCashBotBuyIn(bb, minBuy);
          const newSeat = {
            seat: newSeatNo,
            playerId: newSeatNo,
            name: profile?.name || `Bot ${newSeatNo}`,
            isHero: false,
            styleId: profile?.styleId || 'tag',
            profileId: profile?.id || null,
            difficulty,
            eliminated: false,
          };
          const nextSeats = openSeatIdx >= 0
            ? g.seats.map((s, i) => (i === openSeatIdx ? newSeat : s))
            : [...g.seats, newSeat];
          const nextRing = g.ring.includes(newSeatNo) ? g.ring : [...g.ring, newSeatNo];
          const nextStacks = { ...g.stacks, [newSeatNo]: buyIn };
          const nextNit = g.sideGames?.nit ? [...new Set([...(g.nitPending || []), newSeatNo])] : [];
          showNotice(`${newSeat.name} joined the table (${buyIn.toLocaleString('en-US')})`);
          dealHand({ ...g, seats: nextSeats, ring: nextRing, stacks: nextStacks, nitPending: nextNit });
          return;
        }
      }
      setChampion(g.seats.find((s) => !s.eliminated) || null);
      setGame({ ...g });
      return;
    }
    const ring = g.ring;
    const activeSeats = live.map((s) => s.seat);
    const nextActive = (seat) => {
      const i = ring.indexOf(seat);
      for (let k = 1; k <= ring.length; k++) {
        const s = ring[(i + k) % ring.length];
        if (activeSeats.includes(s)) return s;
      }
      return null;
    };
    let sbSeat = g.sbSeat;
    let bbSeat = g.bbSeat;
    if (sbSeat == null || bbSeat == null || !activeSeats.includes(bbSeat)) {
      if (activeSeats.length === 2) {
        sbSeat = g.buttonSeat;
        bbSeat = nextActive(g.buttonSeat);
      } else {
        sbSeat = nextActive(g.buttonSeat);
        bbSeat = nextActive(sbSeat);
      }
    }
    const nextHandNo = g.handNumber + 1;
    const level = isCash
      ? { sb: Number(g.cashSb) || 1, bb: Number(g.cashBb) || 2, ante: 0 }
      : (blindLevelsForSpeed(g.speed)[g.levelIndex] || blindLevelsForSpeed(g.speed)[0]);
    const isBombPotHand = isCash && Boolean(g.sideGames?.bombPot)
      && nextHandNo % Math.max(1, Number(g.sideGames?.bombPotEvery) || 10) === 0;
    const players = live.map((s) => ({ name: s.name, seat: s.seat, stack: g.stacks[s.seat] }));
    const variant = ['nlh', 'plo', 'plo5', 'short_deck'].includes(g.variant) ? g.variant : 'nlh';
    const isPloVar = variant === 'plo' || variant === 'plo5';
    const holeCount = variant === 'plo5' ? 5 : variant === 'plo' ? 4 : 2;
    const deck = generateGoDeck(variant);
    const dealtHoles = {};
    live.forEach((s) => {
      const cards = Array.from({ length: holeCount }, () => deck.pop());
      // engine ids follow array order
      dealtHoles[players.findIndex((p) => p.seat === s.seat)] = cards;
    });
    deckRef.current = deck;
    const next = startHand(
      {
        players,
        smallBlind: level.sb,
        bigBlind: level.bb,
        anteType: variant === 'short_deck' ? 'short_deck' : (isCash ? 'none' : 'bba'),
        anteAmount: variant === 'short_deck' ? level.sb : (isCash ? 0 : level.ante),
        mode: 'cash',
        variant,
        gameType: isPloVar ? 'pl' : 'nl',
        blindSeats: { sbSeat, bbSeat },
        tableSize: players.length,
        chipDenominations: [g.gameType === 'live' ? minChipForBlinds(level.bb) : 1],
        levelConfig: { type: 'hands' },
        bombPot: isBombPotHand,
        bombAmount: isBombPotHand ? Math.max(1, Number(g.sideGames?.bombPotCost) || level.bb * 2) : 0,
        bombBoards: 1,
        straddleType: isCash && !isBombPotHand && g.allowStraddle ? 'utg' : 'none',
        allowStraddle: isCash && !isBombPotHand && Boolean(g.allowStraddle),
        allowMultiStraddle: isCash && !isBombPotHand && Boolean(g.allowStraddle && g.allowRestraddle),
      },
      g.buttonSeat,
      nextHandNo,
    );
    const initialHand = {
      ...next,
      isLive: g.gameType === 'live',
      isCashMode: isCash,
      bombPotHand: isBombPotHand,
    };
    if (isBombPotHand) {
      showNotice(`Bomb Pot! Everyone antes ${Number(g.sideGames?.bombPotCost) || level.bb * 2}`, 3200);
    }
    setRunItChoice(null);
    setHoles(dealtHoles);
    setHand(initialHand);
    setRaiseTo('');
    setGame({ ...g, sbSeat, bbSeat, handNumber: nextHandNo });
  }, [showNotice]);

  // Deals the first hand once a game is created. Later hands are dealt by the
  // timer in finishHand, so this must not fire for a handNumber above zero.
  useEffect(() => {
    if (game && !hand && !champion && game.handNumber === 0) dealHand(game);
  }, [game, hand, champion, dealHand]);

  const finishHand = useCallback((currentHand, forcedRunItCount = null) => {
    const g = gameRef.current;
    if (!g || !currentHand || currentHand.phase === 'awarded') return;
    const isCash = g.gameFormat === 'cash';
    // Betting is over: an all-in a shorter stack could not cover goes back to
    // the player who shoved it rather than sitting in an uncalled side pot.
    const potBeforeRefund = getContestedPotTotal(currentHand);
    const settled = refundUncontestedPots(currentHand) || currentHand;
    const nonFolded = settled.players.filter((p) => p.status !== 'folded');
    const pots = computePots(settled.players, bbaPotOpts(settled));
    const runCount = forcedRunItCount || runItChoiceRef.current || 1;
    let awarded;
    if (nonFolded.length >= 2 && runCount > 1 && Array.isArray(currentHand.runItBoards) && currentHand.runItBoards.length > 1) {
      awarded = awardRunItMultiple(settled, holes, currentHand.runItBoards, pots);
    } else {
      let winners = null;
      if (nonFolded.length === 1) {
        const map = {};
        pots.forEach((_, i) => { map[i] = [nonFolded[0].id]; });
        winners = { winnersA: map };
      } else {
        winners = tryAutoWinners(settled, holes);
        if (!winners) {
          const map = {};
          pots.forEach((_, i) => { map[i] = pots[i].eligible; });
          winners = { winnersA: map };
        }
      }
      awarded = awardPots(settled, winners.winnersA, { winnersB: winners.winnersB, winnersC: winners.winnersC, holeCards: holes });
    }
    awarded.isCashMode = isCash;
    // Keep the shown pot size at the committed total when everyone folds to a
    // bet so it never drops/switches after uncalled-bet settlement.
    if (nonFolded.length === 1) {
      awarded.displayPot = potBeforeRefund;
    }

    // --- Side Games: 7-2 bounty & Nit penalty (Cash Mode) ---
    const sideNotes = [];
    const stacks = { ...g.stacks };
    awarded.players.forEach((p) => { stacks[p.seat] = p.stack; });
    const winnerIdSet = new Set((awarded.winners || []).map((w) => w.playerId));
    const winnerSeats = [...winnerIdSet]
      .map((pid) => awarded.players.find((p) => p.id === pid)?.seat)
      .filter((s) => s != null);

    // 7-2 Game: winner holding 7-2 collects configured payout from every other dealt player.
    if (isCash && g.sideGames?.sevenTwo && (awarded.variant === 'nlh' || !awarded.variant)) {
      const bounty = Math.max(0, Number(g.sideGames.sevenTwoAmount) || 0);
      if (bounty > 0) {
        for (const wid of winnerIdSet) {
          if (!isSevenTwo(holes[wid])) continue;
          const wPlayer = awarded.players.find((p) => p.id === wid);
          if (!wPlayer) continue;
          let collected = 0;
          awarded.players.forEach((other) => {
            if (other.id === wid) return;
            const avail = Math.max(0, stacks[other.seat] || 0);
            const pay = Math.min(avail, bounty);
            if (pay > 0) {
              stacks[other.seat] = avail - pay;
              other.stack = stacks[other.seat];
              collected += pay;
            }
          });
          if (collected > 0) {
            stacks[wPlayer.seat] = (stacks[wPlayer.seat] || 0) + collected;
            wPlayer.stack = stacks[wPlayer.seat];
            sideNotes.push(`${wPlayer.name} wins 7-2 game (+${collected.toLocaleString('en-US')})`);
          }
        }
      }
    }

    // Nit Game: everyone who hasn't won a hand yet holds a NIT badge. When 1 remains, they pay everyone else.
    let nextNitPending = Array.isArray(g.nitPending) ? [...g.nitPending] : [];
    if (isCash && g.sideGames?.nit) {
      const activeSeatIds = g.seats.filter((s) => !s.eliminated).map((s) => s.seat);
      if (nextNitPending.length === 0) nextNitPending = [...activeSeatIds];
      nextNitPending = nextNitPending.filter((sn) => activeSeatIds.includes(sn) && !winnerSeats.includes(sn));
      if (nextNitPending.length === 1 && activeSeatIds.length >= 2) {
        const nitSeatNo = nextNitPending[0];
        const nitSeatObj = g.seats.find((s) => s.seat === nitSeatNo);
        const penalty = Math.max(0, Number(g.sideGames.nitAmount) || 0);
        const others = activeSeatIds.filter((sn) => sn !== nitSeatNo);
        if (penalty > 0 && others.length > 0) {
          let nitAvail = Math.max(0, stacks[nitSeatNo] || 0);
          let paidTotal = 0;
          others.forEach((oSeat) => {
            const pay = Math.min(nitAvail, penalty);
            if (pay > 0) {
              nitAvail -= pay;
              stacks[oSeat] = (stacks[oSeat] || 0) + pay;
              const oPlayer = awarded.players.find((p) => p.seat === oSeat);
              if (oPlayer) oPlayer.stack = stacks[oSeat];
              paidTotal += pay;
            }
          });
          stacks[nitSeatNo] = nitAvail;
          const nitPlayer = awarded.players.find((p) => p.seat === nitSeatNo);
          if (nitPlayer) nitPlayer.stack = nitAvail;
          if (paidTotal > 0) {
            sideNotes.push(`${nitSeatObj?.name || 'Player'} is the NIT (-${paidTotal.toLocaleString('en-US')})`);
          }
        }
        nextNitPending = [...activeSeatIds];
      } else if (nextNitPending.length === 0) {
        nextNitPending = [...activeSeatIds];
      }
    }
    if (sideNotes.length > 0) {
      awarded.sideGameNote = sideNotes.join(' · ');
      showNotice(awarded.sideGameNote, 4500);
    }

    setHand(awarded);
    setLiveCue(null);

    const levelLabel = isCash
      ? `${g.cashSb || 1}/${g.cashBb || 2}`
      : formatBlindLevel(blindLevelsForSpeed(g.speed), g.levelIndex);
    // Keep bot cards out of the saved record unless they were shown at showdown.
    const heroSeatNo = g.seats.find((s) => s.isHero)?.seat;
    const uncontested = nonFolded.length === 1;
    const recordHoles = {};
    settled.players.forEach((p) => {
      const shown = p.seat === heroSeatNo || (!uncontested && p.status !== 'folded');
      recordHoles[p.id] = shown ? (holes[p.id] || []) : [];
    });
    const record = buildHandRecord(settled, awarded, recordHoles, levelLabel, g.gameType === 'live', pots, g.seats);
    setHandRecords((records) => [record, ...records]);
    // Every seated bot's long-term stats get this hand (last 900 are kept).
    recordHandForBots(g.seats, record);

    // Update live tilt and showdown memory (caught bluffing / showed monsters).
    const handBb = Math.max(1, settled.bigBlind || 1);
    const commCards = (awarded.communityCards || []).filter((c) => c && !c.hidden);
    const isPloHand = settled.variant === 'plo' || settled.variant === 'plo5';
    const isShortDeckHand = settled.variant === 'short_deck';
    const nextTilt = { ...tiltRef.current };
    const nextMem = { ...liveMemoryRef.current };
    awarded.players.forEach((p) => {
      const seatObj = g.seats.find((s) => s.seat === p.seat);
      const startStackP = p.initialStack != null ? p.initialStack : g.stacks[p.seat];
      const netBb = (p.stack - startStackP) / handBb;
      if (seatObj && !seatObj.isHero) {
        const suckedOut = !uncontested && netBb <= -30 && p.status !== 'folded';
        nextTilt[p.seat] = updateTiltOnHandEnd(nextTilt[p.seat] || 0, {
          netBb,
          styleId: seatObj.styleId || 'tag',
          difficulty: seatObj.difficulty || g.difficulty,
          suckedOut,
        });
      }
      if (!uncontested && p.status !== 'folded' && commCards.length >= 5 && holes[p.id]?.length) {
        try {
          const sc = isPloHand
            ? evaluateOmahaStyle(holes[p.id], commCards)
            : evaluate7([...holes[p.id], ...commCards], isShortDeckHand);
          const cat = Array.isArray(sc) ? sc[0] : 0;
          const prevM = nextMem[p.name] || { caughtBluffing: 0, showedMonster: 0 };
          const aggPost = (settled.actionHistory || []).some(
            (ev) => ev.playerId === p.id && (ev.street === 'turn' || ev.street === 'river') && ev.isAggressive,
          );
          if (aggPost && netBb < -5 && cat <= 1) {
            nextMem[p.name] = { ...prevM, caughtBluffing: Math.min(4, (prevM.caughtBluffing || 0) + 1) };
          } else if (netBb > 10 && cat >= (isPloHand ? 4 : 3)) {
            nextMem[p.name] = { ...prevM, showedMonster: Math.min(4, (prevM.showedMonster || 0) + 1) };
          }
        } catch { /* ignore evaluation quirks */ }
      }
    });
    tiltRef.current = nextTilt;
    liveMemoryRef.current = nextMem;

    // Live Mode uncontested quirk: occasionally a winning bot shows 1 card or flips a bluff!
    if (g.gameType === 'live' && uncontested) {
      const wPlayer = nonFolded[0];
      const wSeat = g.seats.find((s) => s.seat === wPlayer.seat);
      if (wSeat && !wSeat.isHero && holes[wPlayer.id]?.length) {
        const showChance = (wSeat.styleId === 'maniac' || wSeat.styleId === 'lag' || wSeat.styleId === 'donkey' || wSeat.difficulty === 'easy') ? 0.16 : 0.05;
        if (Math.random() < showChance) {
          const fullShow = Math.random() < 0.45;
          setShowOffCards({
            seat: wPlayer.seat,
            count: fullShow ? holes[wPlayer.id].length : 1,
            text: fullShow ? 'Shows hand' : 'Shows one',
          });
        } else {
          setShowOffCards(null);
        }
      } else {
        setShowOffCards(null);
      }
    } else {
      setShowOffCards(null);
    }

    // Engine ids are positional, so keep the persistent stacks keyed by seat
    // (already synced with side game payouts above).
    let seats = g.seats.map((s) => {
      const idx = awarded.players.findIndex((p) => p.seat === s.seat);
      return idx === -1 ? s : { ...s, eliminated: (stacks[s.seat] || 0) <= 0 };
    });
    const potTotal = pots.reduce((sum, p) => sum + p.amount, 0);
    const winnerNames = [...new Set(awarded.winners.map((w) => awarded.players.find((p) => p.id === w.playerId)?.name).filter(Boolean))];
    setHistory((h) => [
      {
        handNumber: awarded.handNumber,
        level: levelLabel,
        pot: potTotal,
        board: (awarded.communityCards || []).filter((c) => c && !c.hidden).map(cardText).join(' '),
        winners: winnerNames,
        maxWon: Math.max(0, ...awarded.winners.map((w) => w.amount || 0)),
        runItCount: awarded.runItCount || undefined,
      },
      ...h,
    ]);

    // --- Dynamic Cash Table: bot rebuys, leaves, joins (anti-rathole) ---
    const dynamicNotices = [];
    if (isCash) {
      const bb = Number(g.cashBb) || 2;
      const maxTableSeats = Math.max(2, Number(setup?.seats || g.seats.length || 6));
      const heroSeat = seats.find((s) => s.isHero);

      // 1. Handle busted bots: 75% rebuy immediately (200-1000 BB, no ratholing), else leave seat open.
      seats = seats.map((s) => {
        if (s.isHero || !s.eliminated) return s;
        if (Math.random() < 0.75) {
          const prevExit = botExitStacksRef.current[s.profileId] || 0;
          const buyIn = randomCashBotBuyIn(bb, prevExit);
          stacks[s.seat] = buyIn;
          dynamicNotices.push(`${s.name} rebought for ${buyIn.toLocaleString('en-US')}`);
          if (g.sideGames?.nit && !nextNitPending.includes(s.seat)) nextNitPending.push(s.seat);
          return { ...s, eliminated: false };
        }
        return s;
      });

      // 2. Small chance (~6% per hand) an active bot leaves (records exit stack to prevent ratholing).
      const activeBots = seats.filter((s) => !s.isHero && !s.eliminated);
      if (activeBots.length >= 2 && Math.random() < 0.06) {
        const leaver = activeBots[Math.floor(Math.random() * activeBots.length)];
        const leftStack = Math.max(0, stacks[leaver.seat] || 0);
        if (leaver.profileId && leftStack > 0) {
          botExitStacksRef.current[leaver.profileId] = Math.max(
            botExitStacksRef.current[leaver.profileId] || 0,
            leftStack,
          );
        }
        stacks[leaver.seat] = 0;
        seats = seats.map((s) => (s.seat === leaver.seat ? { ...s, eliminated: true } : s));
        nextNitPending = nextNitPending.filter((sn) => sn !== leaver.seat);
        dynamicNotices.push(`${leaver.name} left (${leftStack.toLocaleString('en-US')})`);
      }

      // 3. Chance (~22% per hand, or guaranteed if table < 2) a new bot joins an open seat.
      const liveCountNow = seats.filter((s) => !s.eliminated).length;
      const openSeat = seats.find((s) => !s.isHero && s.eliminated);
      const needsImmediate = liveCountNow < 2 && heroSeat && !heroSeat.eliminated;
      if ((openSeat || seats.length < maxTableSeats) && (needsImmediate || Math.random() < 0.22)) {
        const currentlySeatedIds = new Set(seats.filter((s) => !s.eliminated && s.profileId).map((s) => s.profileId));
        const { profile, difficulty } = pickNewCashBot(currentlySeatedIds, g.difficulty, g.gameType);
        const minBuy = profile?.id ? (botExitStacksRef.current[profile.id] || 0) : 0;
        const buyIn = randomCashBotBuyIn(bb, minBuy);
        const targetSeatNo = openSeat ? openSeat.seat : seats.length;
        const newSeatObj = {
          seat: targetSeatNo,
          playerId: targetSeatNo,
          name: profile?.name || `Bot ${targetSeatNo}`,
          isHero: false,
          styleId: profile?.styleId || 'tag',
          profileId: profile?.id || null,
          difficulty,
          eliminated: false,
        };
        if (openSeat) {
          seats = seats.map((s) => (s.seat === targetSeatNo ? newSeatObj : s));
        } else {
          seats = [...seats, newSeatObj];
        }
        stacks[targetSeatNo] = buyIn;
        if (g.sideGames?.nit && !nextNitPending.includes(targetSeatNo)) nextNitPending.push(targetSeatNo);
        dynamicNotices.push(`${newSeatObj.name} joined (${buyIn.toLocaleString('en-US')})`);
      }
      if (dynamicNotices.length && sideNotes.length === 0) {
        showNotice(dynamicNotices[0], 3000);
      }
    }

    const live = seats.filter((s) => !s.eliminated);
    const heroOut = seats.find((s) => s.isHero)?.eliminated;

    if (isCash && heroOut) {
      // Offer Hero a Cash Rebuy or Cash-Out instead of Tournament bust screen.
      setCashRebuyOpen(true);
      setGame({ ...g, seats, stacks, nitPending: nextNitPending });
      return;
    }

    if (!isCash && (live.length <= 1 || heroOut)) {
      const winnerSeat = live.length <= 1 ? live[0] || null : null;
      heroRankRef.current = winnerSeat?.isHero ? 1 : (heroOut ? live.length + 1 : null);
      setChampion(winnerSeat);
      setHeroBusted(Boolean(heroOut) && !winnerSeat?.isHero);
      setSessionOutcome(winnerSeat?.isHero ? 'win' : 'bust');
      setGame({ ...g, seats, stacks });
      return;
    }

    let handsThisLevel = g.handsThisLevel;
    let levelIndex = g.levelIndex;
    let handsTarget = g.handsTarget;
    if (!isCash) {
      handsThisLevel = g.handsThisLevel + 1;
      const levelCount = blindLevelsForSpeed(g.speed).length;
      if (handsThisLevel >= g.handsTarget && levelIndex < levelCount - 1) {
        levelIndex += 1;
        handsThisLevel = 0;
        handsTarget = handsPerLevel(g.speed, live.length);
        setLevelSeconds(0);
      }
    }
    const nextRing = [...new Set([...g.ring, ...seats.map((s) => s.seat)])];
    const rotated = nextBlindSeats({
      ring: nextRing,
      activeSeats: live.map((s) => s.seat),
      buttonSeat: g.buttonSeat,
      sbSeat: g.sbSeat,
      bbSeat: g.bbSeat,
    });
    const nextGame = {
      ...g,
      seats,
      ring: nextRing,
      stacks,
      nitPending: nextNitPending,
      levelIndex,
      handsThisLevel,
      handsTarget,
      buttonSeat: rotated.buttonSeat,
      sbSeat: rotated.sbSeat,
      bbSeat: rotated.bbSeat,
    };
    const showdown = nonFolded.length >= 2
      && settled.players.some((p) => p.status === 'allin' || p.stack <= 0 || p.lastAction?.type === 'allin');
    setTimeout(() => {
      setHoles({});
      setHand(null);
      setRunItChoice(null);
      dealHand(gameRef.current || nextGame);
    }, showdown ? (awarded.runItCount > 1 ? 3800 : 2800) : 2200);
    setGame(nextGame);
  }, [holes, dealHand, showNotice, setup?.seats]);

  // Board dealing and hand completion. applyAction opens the next street with
  // hidden placeholders, so the board is filled from the deck here.
  useEffect(() => {
    if (!hand || !game || hand.phase === 'awarded') return undefined;
    // Wait until a Run It 2x/3x multi-board hand finishes its award pause.
    if (Array.isArray(hand.runItBoards) && hand.runItBoards.length > 1) {
      const t = setTimeout(() => finishHand(hand, hand.runItBoards.length), 650);
      return () => clearTimeout(t);
    }
    const nonFolded = hand.players.filter((p) => p.status !== 'folded');
    if (nonFolded.length <= 1) {
      const t = setTimeout(() => finishHand(hand), 700);
      return () => clearTimeout(t);
    }
    // Fill the street straight away; rendering drops hidden placeholders, so
    // the new cards appear once with their deal-in animation instead of a
    // blank frame followed by a second, sudden render.
    const hidden = (hand.communityCards || []).filter((c) => c && c.hidden).length;
    if (hidden > 0) {
      const cards = deckRef.current.splice(0, hidden);
      const res = fillBoard(hand, cards);
      if (!res.error) setHand(res.hand);
      return undefined;
    }
    if (hand.currentPlayer !== -1) return undefined;
    // An all-in run-out is a show, not a formality: pause on the cards and
    // equity, then deal one street at a time and let the river result sit
    // long enough to read before the next hand (or the session end) starts.
    const showdown = nonFolded.length >= 2
      && hand.players.some((p) => p.status === 'allin' || p.stack <= 0 || p.lastAction?.type === 'allin');
    const heroSeatNoLocal = game.seats.find((s) => s.isHero)?.seat;
    const heroStillIn = nonFolded.some((p) => p.seat === heroSeatNoLocal);
    const canOfferRunIt = game.gameFormat === 'cash'
      && Boolean(game.allowRunItTwice)
      && showdown
      && heroStillIn
      && hand.street !== 'river'
      && runItChoice == null;
    if (canOfferRunIt) {
      return undefined; // Pause until Hero picks Run it 1x / 2x / 3x.
    }
    if (hand.street !== 'river') {
      const cardsNeeded = hand.street === 'preflop' ? 3 : 1;
      const t = setTimeout(() => {
        const cards = deckRef.current.splice(0, cardsNeeded);
        const res = dealNextStreet(hand, cards);
        if (!res.error) setHand(res.hand);
      }, showdown ? 1500 : 650);
      return () => clearTimeout(t);
    }
    // Award as soon as the river lands so the winner is visible, then hold the
    // result on screen longer for an all-in (finishHand waits longer too).
    const t = setTimeout(() => finishHand(hand), showdown ? 900 : 800);
    return () => clearTimeout(t);
  }, [hand, game, finishHand, runItChoice]);

  // Bot turns.
  useEffect(() => {
    if (!hand || !game || hand.phase !== 'playing' || hand.currentPlayer < 0) {
      setLiveCue(null);
      return undefined;
    }
    const active = hand.players[hand.currentPlayer];
    const seat = game.seats.find((s) => s.seat === active?.seat);
    if (!seat || seat.isHero) {
      setLiveCue(null);
      return undefined;
    }
    const isLiveTable = game.gameType === 'live';
    const isBotPLO = hand.variant === 'plo' || hand.variant === 'plo5' || hand.gameType === 'pl' || isPotLimitVariant(hand.variant);
    const seatDiff = seat.difficulty || game.difficulty;
    const botTilt = tiltRef.current[seat.seat] || 0;
    const hudByPlayer = {};
    hand.players.forEach((p) => {
      if (p.id !== active.id && p.status !== 'folded') {
        hudByPlayer[p.name] = computePlayerStats(handRecordsRef.current, p.name);
      }
    });
    const heroHud = hudByPlayer.You || computePlayerStats(handRecordsRef.current, 'You');
    const action = decideBotAction({
      hand,
      playerIndex: hand.currentPlayer,
      holeCards: holes[active.id],
      styleId: seat.styleId,
      profile: findBotProfile(seat.profileId)?.profile || null,
      difficulty: seatDiff,
      live: isLiveTable,
      tilt: isLiveTable ? botTilt : 0,
      liveMemory: isLiveTable ? liveMemoryRef.current : null,
      // Table-wide live HUD reads: bots track both Hero and each other from hands played this session.
      hud: heroHud,
      hudByPlayer,
    });
    const delay = botThinkDelay({
      hand,
      playerIndex: hand.currentPlayer,
      action,
      styleId: seat.styleId || 'tag',
      difficulty: seatDiff,
      tilt: isLiveTable ? botTilt : 0,
      live: isLiveTable,
    });
    const cueText = pickLiveCue({
      hand,
      playerIndex: hand.currentPlayer,
      action,
      delayMs: delay,
      tilt: botTilt,
      isLive: isLiveTable,
      isPotLimit: isBotPLO,
    });
    setLiveCue(cueText ? { seat: seat.seat, text: cueText } : null);
    const t = setTimeout(() => {
      const actOpts = { live: isLiveTable, hideAmounts: false, enforcePotLimit: isBotPLO };
      // Occasional voluntary straddle / re-straddle in Cash mode when legal.
      const nextStradTarget = (hand.bigBlind || 2) * Math.pow(2, (hand.straddleLevel || 0) + 1);
      const botCanStraddle = game.gameFormat === 'cash'
        && Boolean(game.allowStraddle)
        && hand.street === 'preflop'
        && Boolean(hand.straddleOpen)
        && (hand.straddleLevel || 0) < (hand.maxStraddles || 0)
        && active.stack >= nextStradTarget
        && (hand.straddleLevel === 0 || Boolean(game.allowRestraddle));
      if (botCanStraddle) {
        const styleId = seat.styleId || 'tag';
        const wild = styleId === 'maniac' || styleId === 'lag' || styleId === 'donkey';
        const chance = hand.straddleLevel === 0 ? (wild ? 0.14 : 0.04) : (wild ? 0.09 : 0.02);
        if (Math.random() < chance) {
          const sRes = applyAction(hand, hand.currentPlayer, 'straddle', undefined, actOpts);
          if (sRes && !sRes.error) {
            setLiveCue(null);
            showNotice(`${active.name} ${hand.straddleLevel > 0 ? 're-straddled' : 'straddled'} to ${nextStradTarget}`, 2200);
            setHand(sRes);
            return;
          }
        }
      }
      let amount = action.amount;
      const chip = minChipForBlinds(hand.bigBlind);
      const rawBotPotCap = isBotPLO ? potLimitMaxRaiseTo(hand, hand.currentPlayer) : Infinity;
      const botPotCap = isBotPLO
        ? (isLiveTable ? roundDownTo(rawBotPotCap, chip) : Math.floor(rawBotPotCap))
        : Infinity;
      if (amount != null) {
        const maxStackTo = active.currentBet + active.stack;
        const maxTo = Math.min(maxStackTo, botPotCap);
        if (isLiveTable) {
          const minTo = (hand.currentBet || 0) + Math.max(hand.lastRaiseAmount || hand.bigBlind, hand.bigBlind);
          const rounded = roundToNearest(amount, chip);
          const floor = Math.min(maxTo, roundUpTo(minTo, chip));
          amount = Math.min(maxTo, Math.max(floor, rounded));
        } else if (isBotPLO) {
          amount = Math.min(maxTo, Math.round(amount));
        }
      }
      let res = applyAction(hand, hand.currentPlayer, action.type, amount, actOpts);
      if (res && res.error) res = applyAction(hand, hand.currentPlayer, action.type === 'raise' ? 'call' : 'check', undefined, actOpts);
      if (res && res.error) res = applyAction(hand, hand.currentPlayer, 'fold', undefined, actOpts);
      setLiveCue(null);
      if (res && !res.error) setHand(res);
    }, delay);
    return () => clearTimeout(t);
  }, [hand, game, holes, showNotice]);

  const heroIndex = hand ? hand.players.findIndex((p) => (game?.seats.find((s) => s.isHero)?.seat === p.seat)) : -1;
  const hero = heroIndex >= 0 ? hand.players[heroIndex] : null;
  const isHeroTurn = !!hand && hand.phase === 'playing' && hand.currentPlayer === heroIndex;

  // Play synthesized Web Audio cues & subtle haptics during Bot Games
  useEffect(() => {
    if (!hand) {
      prevBotsAudioRef.current = { handNum: 0, phase: '', street: '', boardLen: 0, actionCount: 0, isHeroTurn: false };
      return;
    }
    const prev = prevBotsAudioRef.current;
    const boardLen = (hand.communityCards || []).filter((c) => c && !c.hidden).length;
    const actionList = Array.isArray(hand.actionHistory) ? hand.actionHistory : (Array.isArray(hand.actions) ? hand.actions : []);
    const actionCount = actionList.length;

    if (hand.handNumber !== prev.handNum) {
      if (hand.bombPotHand) playBombPotSound();
      else playDealSound();
    } else {
      if (actionCount > prev.actionCount) {
        const last = actionList[actionCount - 1];
        const t = last?.type || last?.action;
        if (t === 'fold') playFoldSound();
        else if (t === 'check') playCheckSound();
        else if (t === 'allin' || t === 'all_in') playAllInSound();
        else if (t === 'bet' || t === 'raise' || t === 'call' || t === 'straddle') playChipSound();
      }
      if (boardLen > prev.boardLen) {
        playDealSound();
      }
      if (hand.phase === 'awarded' && prev.phase !== 'awarded') {
        playWinSound();
      }
    }

    if (isHeroTurn && !prev.isHeroTurn && hand.phase === 'playing') {
      playTurnAlert();
    }

    prevBotsAudioRef.current = {
      handNum: hand.handNumber,
      phase: hand.phase,
      street: hand.street,
      boardLen,
      actionCount,
      isHeroTurn,
    };
  }, [hand, isHeroTurn]);
  const pot = hand ? getContestedPotTotal(hand) : 0;
  const displayPot = (hand?.phase === 'awarded' && hand.displayPot != null) ? hand.displayPot : pot;
  const toCall = hero ? Math.max(0, (hand.currentBet || 0) - (hero.currentBet || 0)) : 0;
  const isAllInToCall = Boolean(hero && toCall > 0 && hero.stack <= toCall);
  const minRaiseTo = hand ? (hand.currentBet || 0) + Math.max(hand.lastRaiseAmount || hand.bigBlind, hand.bigBlind) : 0;

  // Online vs live: the live table hides the pot, rounds every bet to the
  // smallest chip in play and shows stacks the way a live player would see them.
  const bigBlind = hand?.bigBlind || 1;
  const gameType = game?.gameType || setup?.gameType || 'online';
  const isLive = gameType === 'live';
  const minChip = minChipForBlinds(bigBlind);
  const isPLO = Boolean(hand && (hand.variant === 'plo' || hand.variant === 'plo5' || hand.gameType === 'pl' || isPotLimitVariant(hand.variant)));
  const maxStackRaiseTo = hero ? hero.currentBet + hero.stack : 0;
  const rawPotRaiseTo = (hand && heroIndex >= 0) ? potLimitMaxRaiseTo(hand, heroIndex) : 0;
  const potRaiseTo = isLive && rawPotRaiseTo > 0
    ? Math.max(0, roundDownTo(rawPotRaiseTo, minChip))
    : Math.floor(rawPotRaiseTo);
  // In PLO, the player can only bet/raise up to pot (and only goes all in if all in < pot).
  const maxRaiseTo = isPLO ? Math.min(maxStackRaiseTo, potRaiseTo) : maxStackRaiseTo;
  const heroCanCoverPot = isPLO && potRaiseTo > 0 && maxStackRaiseTo >= potRaiseTo;
  const roundBet = useCallback((v) => {
    const num = Number(v) || 0;
    if (!isLive) return Math.min(maxRaiseTo, Math.round(num));
    // Bets must be rounded first before clamping to the legal raise floor/cap.
    const rounded = roundToNearest(num, minChip);
    const floor = Math.min(maxRaiseTo, roundUpTo(minRaiseTo, minChip));
    return Math.min(maxRaiseTo, Math.max(floor, rounded));
  }, [isLive, minChip, minRaiseTo, maxRaiseTo]);
  const betLabel = useCallback((v) => displayBet({ value: v, unit, bb: bigBlind }), [unit, bigBlind]);
  const stackLabel = useCallback((p, seat) => displayStack({
    value: p.stack,
    unit,
    bb: bigBlind,
    gameType,
    isHero: !!seat?.isHero,
    allIn: p.status === 'allin',
    minChip,
  }), [unit, bigBlind, gameType, minChip]);
  const shortcuts = useMemo(() => betShortcuts({
    street: hand?.street || 'preflop',
    currentBet: hand?.currentBet || 0,
    bigBlind,
    pot,
    minRaiseTo,
    maxRaiseTo,
    minChip: isLive ? minChip : 1,
    isPotLimit: isPLO,
    potRaiseTo: isPLO ? potRaiseTo : null,
    heroBet: hero?.currentBet || 0,
  }), [hand?.street, hand?.currentBet, bigBlind, pot, minRaiseTo, maxRaiseTo, minChip, isLive, isPLO, potRaiseTo, hero?.currentBet]);

  // Equity only belongs on screen once the betting is finished: showing it
  // while someone can still fold or call leaks information and looks wrong.
  const bettingClosed = !!hand && (hand.currentPlayer === -1 || hand.phase !== 'playing');
  const allInSpot = bettingClosed && hand.players.some((p) => p.status === 'allin' || p.stack <= 0 || p.lastAction?.type === 'allin');
  useEffect(() => {
    if (!hand || !allInSpot) {
      setEquity(null);
      return undefined;
    }
    const live = hand.players.filter((p) => p.status !== 'folded');
    const ids = live.map((p) => p.id);
    const holeArrays = ids.map((id) => holes[id]);
    const needCards = hand.variant === 'plo5' ? 5 : hand.variant === 'plo' ? 4 : 2;
    if (holeArrays.length < 2 || holeArrays.some((h) => !Array.isArray(h) || h.length < needCards)) {
      setEquity(null);
      return undefined;
    }
    const board = (hand.communityCards || []).filter((c) => c && !c.hidden);
    const t = setTimeout(() => {
      const { results } = calcEquity(holeArrays, board, 1500, hand.variant || 'nlh');
      const next = {};
      ids.forEach((id, i) => { next[id] = results[i]?.win ?? 0; });
      setEquity(next);
    }, 350);
    return () => clearTimeout(t);
  }, [hand, holes, allInSpot]);

  // Each bot's baseline is simulated once (250 hands) and real hands are appended
  // (pushed out after 600 played hands). Seed all 120 profiles asynchronously
  // in the background so none ever show missing stats, prioritizing seated bots.
  useEffect(() => subscribeBotProfiles(() => setStatsVersion((v) => v + 1)), []);

  useEffect(() => {
    const seatedIds = new Set((game?.seats || []).filter((s) => !s.isHero && s.profileId).map((s) => s.profileId));
    const all = allBotProfiles();
    const ordered = [
      ...all.filter((p) => seatedIds.has(p.id)),
      ...all.filter((p) => !seatedIds.has(p.id)),
    ];
    let cancelled = false;
    let timer = null;
    const seed = (i) => {
      if (cancelled || i >= ordered.length) return;
      ensureProfileBaseline(ordered[i], {
        seats: game?.seats?.length || setupDraft?.seats || 6,
        difficulty: game?.difficulty || setupDraft?.difficulty || 'medium',
        live: (game?.gameType || setupDraft?.gameType) === 'live',
      });
      timer = setTimeout(() => seed(i + 1), 25);
    };
    timer = setTimeout(() => seed(0), 200);
    return () => { cancelled = true; if (timer) clearTimeout(timer); };
  }, [game?.seats?.length, game?.difficulty, game?.gameType]);

  const allPots = useMemo(() => {
    if (!hand) return [];
    return hand.phase === 'awarded' && hand.pots?.length
      ? hand.pots
      : computePots(hand.players, bbaPotOpts(hand));
  }, [hand]);
  const contestedPots = useMemo(
    () => allPots.filter((pt) => pt.amount > 0 && (pt.eligible?.length || 0) >= 2),
    [allPots],
  );
  const hasSidePots = contestedPots.length > 1;
  const displayMainPot = hasSidePots ? contestedPots[0].amount : displayPot;
  const displaySidePots = hasSidePots ? contestedPots.slice(1) : [];

  // Reset Check/Fold at the start of every street and every new hand.
  useEffect(() => {
    setCheckFold(false);
  }, [hand?.handNumber, hand?.street]);

  // Auto check/fold when action reaches the hero with the checkbox ticked (uses bot turn duration).
  useEffect(() => {
    if (!checkFold || !isHeroTurn || !hand || !hero || hero.status !== 'active') return undefined;
    const t = setTimeout(() => {
      const actionType = toCall > 0 ? 'fold' : 'check';
      const res = applyAction(hand, heroIndex, actionType, undefined, { live: game?.gameType === 'live', hideAmounts: false });
      if (res && !res.error) {
        setHand(res);
        setRaiseTo('');
      }
    }, thinkDelay());
    return () => clearTimeout(t);
  }, [checkFold, isHeroTurn, hand, hero, heroIndex, toCall, game?.speed]);

  useEffect(() => {
    if (!showStats || !game || game.gameType === 'live') return undefined;
    const bots = game.seats.filter((s) => !s.isHero);
    const key = `${bots.map((b) => b.profileId).join(',')}|${statsVersion}`;
    if (botStats?.key === key) return undefined;
    const timer = setTimeout(() => {
      const rows = bots.map((b) => ({
        seat: b.seat,
        name: b.name,
        styleId: b.styleId,
        eliminated: b.eliminated,
        stats: b.profileId ? profileStats(b.profileId) : null,
      }));
      setBotStats({ key, rows });
    }, 30);
    return () => clearTimeout(timer);
  }, [showStats, game, botStats?.key, statsVersion]);

  const seatCount = game?.seats?.length || 0;
  const heroSeatNo = game?.seats?.find((s) => s.isHero)?.seat ?? 0;
  const orderedPlayers = useMemo(() => {
    if (!hand) return [];
    const offset = (seat) => (((seat - heroSeatNo) % seatCount) + seatCount) % seatCount;
    return [...hand.players].sort((a, b) => offset(a.seat) - offset(b.seat));
  }, [hand, heroSeatNo, seatCount]);
  const seatPosition = (p) => {
    const n = Math.max(orderedPlayers.length, 2);
    const idx = orderedPlayers.findIndex((q) => q.id === p.id);
    if (idx <= 0) return { left: '50%', top: '90%' };
    const theta = Math.PI / 2 + (idx / n) * Math.PI * 2;
    return { left: `${50 + 37 * Math.cos(theta)}%`, top: `${50 + 32 * Math.sin(theta)}%` };
  };

  const act = (type, amount) => {
    if (!hand || !isHeroTurn) return;
    const res = applyAction(hand, heroIndex, type, amount, { live: game?.gameType === 'live', hideAmounts: false, enforcePotLimit: isPLO });
    if (res && !res.error) {
      setHand(res);
      setRaiseTo('');
    } else if (res?.error) {
      setFlash(res.error);
      setTimeout(() => setFlash(null), 2500);
    }
  };

  const submitRaise = (value) => {
    const amount = roundBet(value);
    if (!amount) return;
    const capped = Math.min(amount, maxRaiseTo);
    act(toCall > 0 ? 'raise' : 'bet', Math.max(capped, Math.min(maxRaiseTo, minRaiseTo)));
  };

  // Shortcuts: F fold (or toggle Check/Fold when waiting or queued), C call/check,
  // R bet/raise, M min bet/raise, Shift+A all in, +/- adjust bet by 0.5 BB.
  useEffect(() => {
    const onKey = (e) => {
      if (!hand || e.ctrlKey || e.metaKey || e.altKey) return;
      if (showSettings || showStats || showHistory || showStructure || showLevels || showEnd) return;
      const tag = e.target?.tagName;
      const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if (typing && e.target?.type !== 'number') return;

      const canToggleCheckFold = hand.phase === 'playing' && hand.currentPlayer >= 0 && hero?.status === 'active' && (!isHeroTurn || checkFold);
      if (e.key.toLowerCase() === 'f' && canToggleCheckFold) {
        if (typing) e.target.blur();
        e.preventDefault();
        setCheckFold((v) => !v);
        return;
      }

      if (!isHeroTurn || checkFold) return;
      if (e.shiftKey && (e.key === 'A' || e.key === 'a')) {
        e.preventDefault();
        act(toCall > 0 ? 'raise' : 'bet', maxRaiseTo);
        return;
      }
      if (typing && /^[+\-=]$/.test(e.key)) {
        e.preventDefault();
        const step = isLive
          ? Math.max(minChip, roundToNearest(hand.bigBlind / 2, minChip))
          : Math.max(1, Math.round(hand.bigBlind / 2));
        const base = Number(e.target.value) || (isLive ? roundUpTo(minRaiseTo, minChip) : minRaiseTo);
        const next = e.key === '-' ? base - step : base + step;
        const floor = isLive ? roundUpTo(minRaiseTo, minChip) : minRaiseTo;
        setRaiseTo(String(Math.min(Math.max(next, floor), maxRaiseTo)));
        return;
      }
      // The raise box is a number field, so letter shortcuts still work while it
      // has focus; blur it first so the typed text is not captured again.
      if (typing && !/^[acfmpr]$/.test(e.key.toLowerCase())) return;
      if (typing) e.target.blur();
      const key = e.key.toLowerCase();
      if (key === 'f') {
        if (toCall <= 0) return;
        e.preventDefault();
        act('fold');
      } else if (key === 'c') {
        e.preventDefault();
        if (toCall <= 0) {
          act('check');
        } else if (isAllInToCall) {
          act('raise', maxStackRaiseTo);
        } else {
          act('call');
        }
      } else if (key === 'p' && isPLO) {
        e.preventDefault();
        act(toCall > 0 ? 'raise' : 'bet', maxRaiseTo);
      } else if (key === 'r') {
        e.preventDefault();
        const halfPotBet = isLive ? roundToNearest(pot * 0.5, minChip) : Math.round(pot * 0.5);
        const rawTarget = (hand.currentBet || 0) + Math.max(halfPotBet, minRaiseTo - (hand.currentBet || 0));
        const roundedTarget = isLive
          ? Math.min(Math.max(Math.min(maxRaiseTo, roundUpTo(minRaiseTo, minChip)), roundToNearest(rawTarget, minChip)), maxRaiseTo)
          : Math.min(Math.max(rawTarget, minRaiseTo), maxRaiseTo);
        setRaiseTo(String(roundedTarget));
        raiseInputRef.current?.focus();
        raiseInputRef.current?.select();
      } else if (key === 'm') {
        e.preventDefault();
        const minTarget = isLive ? Math.min(roundUpTo(minRaiseTo, minChip), maxRaiseTo) : Math.min(minRaiseTo, maxRaiseTo);
        setRaiseTo(String(minTarget));
        raiseInputRef.current?.focus();
      } else if (key === '+' || key === '=' || key === '-') {
        e.preventDefault();
        const step = isLive
          ? Math.max(minChip, roundToNearest(hand.bigBlind / 2, minChip))
          : Math.max(1, Math.round(hand.bigBlind / 2));
        const base = Number(raiseTo) || (isLive ? roundUpTo(minRaiseTo, minChip) : minRaiseTo);
        const next = key === '-' ? base - step : base + step;
        const floor = Math.min(maxRaiseTo, isLive ? roundUpTo(minRaiseTo, minChip) : minRaiseTo);
        setRaiseTo(String(Math.min(Math.max(next, floor), maxRaiseTo)));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hand, hero?.status, isHeroTurn, checkFold, toCall, pot, minRaiseTo, maxRaiseTo, maxStackRaiseTo, isPLO, isAllInToCall, raiseTo, isLive, minChip, showSettings, showStats, showHistory, showStructure, showLevels, showEnd]);

  const handleExportXlsx = async () => {
    try {
      await exportHandsToXlsx(handRecords, {
        filenamePrefix: (game?.sessionName || setup?.sessionName || '').trim() ? (game?.sessionName || setup?.sessionName || '').trim().replace(/\s+/g, '_') : 'Play_Bots_Hand_History',
        seats: game?.seats,
        heroName: 'You',
        gameType: isLive ? 'live' : 'online',
        live: isLive,
      });
    } catch (e) {
      setExportError(e?.message || 'Export to Excel failed.');
    }
  };

  const handleExportCSV = useCallback(() => {
    if (!handRecords.length) {
      setExportError('No hand history available to export.');
      return;
    }
    setExportError('');
    try {
      const customName = (game?.sessionName || setup?.sessionName || '').trim();
      exportHandsToCSV(handRecords, {
        filenamePrefix: customName ? customName.replace(/\s+/g, '_') : 'Play_Bots_Hand_History',
        seats: game?.seats,
        heroName: 'You',
        gameType: isLive ? 'live' : 'online',
        live: isLive,
      });
    } catch (e) {
      setExportError(e?.message || 'Export to CSV failed.');
    }
  }, [handRecords, game?.sessionName, setup?.sessionName, game?.seats, isLive]);

  const handleExportTxt = useCallback(() => {
    if (!handRecords.length) {
      setExportError('No hand history available to export.');
      return;
    }
    setExportError('');
    try {
      const customName = (game?.sessionName || setup?.sessionName || '').trim();
      downloadPokerStarsTxt(handRecords, {
        sessionKey: customName || 'Play_Bots',
        heroName: 'You',
        filenamePrefix: customName ? customName.replace(/\s+/g, '_') : 'Play_Bots_Hand_History',
      });
    } catch (e) {
      setExportError(e?.message || 'Export to .txt failed.');
    }
  }, [handRecords, game?.sessionName, setup?.sessionName]);

  const handleExportSheets = useCallback(async () => {
    if (!handRecords.length || exporting) {
      if (!handRecords.length) setExportError('No hand history available to export.');
      return;
    }
    setExporting(true);
    setExportError('');
    setExportUrl(null);
    try {
      const dateStr = new Date().toISOString().split('T')[0];
      const customName = (game?.sessionName || setup?.sessionName || '').trim();
      const seatsText = setup?.seats === 2 ? 'Heads-up' : `${setup?.seats || 6}-max`;
      const title = customName
        ? `${customName} - ${dateStr}`
        : `Play Bots Hand History (${seatsText}) - ${dateStr}`;
      const res = await exportHandsToGoogleSheet(handRecords, {
        title,
        sessionName: customName,
        seats: game?.seats,
        heroName: 'You',
        gameType: isLive ? 'live' : 'online',
        live: isLive,
      });
      if (res?.spreadsheetUrl) {
        setExportUrl(res.spreadsheetUrl);
      } else {
        setExportError('Export failed – no sheet URL returned.');
      }
    } catch (e) {
      setExportError(e?.message || 'Export to Google Sheets failed.');
    } finally {
      setExporting(false);
    }
  }, [handRecords, exporting, setup?.seats, setup?.sessionName, game?.seats, game?.sessionName, isLive]);

  const isCashMode = (game?.gameFormat || setup?.gameFormat) === 'cash';
  const levelLabel = isCashMode
    ? `${game?.cashSb ?? setup?.cashSb ?? 1}/${game?.cashBb ?? setup?.cashBb ?? 2}`
    : formatBlindLevel(levels, game?.levelIndex || 0);

  const heroSeatObjNow = game?.seats?.find((s) => s.isHero);
  const heroStackTotal = heroSeatObjNow ? Number(game?.stacks?.[heroSeatObjNow.seat] ?? hero?.stack ?? 0) : 0;
  const heroNetCash = isCashMode ? Math.round(heroStackTotal - Number(game?.heroBuyInTotal || 0)) : 0;

  // Run It 1x / 2x / 3x handler for Cash all-ins before the river.
  const handleChooseRunIt = useCallback((times) => {
    if (!hand || !game) return;
    const t = Math.max(1, Math.min(3, Number(times) || 1));
    setRunItChoice(t);
    if (t === 1) return;
    const existing = (hand.communityCards || []).filter((c) => c && !c.hidden);
    const need = Math.max(0, 5 - existing.length);
    if (need === 0) return;
    const maxRuns = Math.floor(deckRef.current.length / need);
    const runs = Math.min(t, maxRuns);
    if (runs < 2) {
      showNotice('Not enough cards left in deck — running it once.');
      return;
    }
    const boards = [];
    for (let i = 0; i < runs; i++) {
      const extra = deckRef.current.splice(0, need);
      boards.push([...existing, ...extra]);
    }
    showNotice(`Running it ${runs}×!`, 2400);
    setHand((prev) => (prev ? { ...prev, communityCards: boards[0], runItBoards: boards, runItCount: runs } : prev));
  }, [hand, game, showNotice]);

  // Hero rebuy handler in Cash mode.
  const handleConfirmCashRebuy = useCallback(() => {
    const g = gameRef.current;
    if (!g) return;
    const bb = Math.max(1, Number(g.cashBb) || 2);
    const clampedBb = Math.min(1000, Math.max(100, Math.round(Number(cashRebuyBb) || 200)));
    const amount = Math.round(clampedBb * bb);
    const heroSeatObj = g.seats.find((s) => s.isHero);
    if (!heroSeatObj) return;
    const nextStacks = { ...g.stacks, [heroSeatObj.seat]: amount };
    const nextSeats = g.seats.map((s) => (s.isHero ? { ...s, eliminated: false } : s));
    const nextBuyInTotal = Number(g.heroBuyInTotal || 0) + amount;
    const nextNit = g.sideGames?.nit ? [...new Set([...(g.nitPending || []), heroSeatObj.seat])] : (g.nitPending || []);
    const nextRing = [...new Set([...g.ring, ...nextSeats.map((s) => s.seat)])];
    const rotated = nextBlindSeats({
      ring: nextRing,
      activeSeats: nextSeats.filter((s) => !s.eliminated).map((s) => s.seat),
      buttonSeat: g.buttonSeat,
      sbSeat: g.sbSeat,
      bbSeat: g.bbSeat,
    });
    const nextGame = {
      ...g,
      seats: nextSeats,
      ring: nextRing,
      stacks: nextStacks,
      heroBuyInTotal: nextBuyInTotal,
      nitPending: nextNit,
      buttonSeat: rotated.buttonSeat,
      sbSeat: rotated.sbSeat,
      bbSeat: rotated.bbSeat,
    };
    setCashRebuyOpen(false);
    setHoles({});
    setHand(null);
    setRunItChoice(null);
    setGame(nextGame);
    showNotice(`Rebought for ${amount.toLocaleString('en-US')} (${clampedBb} bb)`, 2800);
    setTimeout(() => dealHand(nextGame), 400);
  }, [cashRebuyBb, dealHand, showNotice]);

  // One line for the award banner, with the amount each player actually took
  // across all side pots and correct grammar for the hero.
  const winSummary = useMemo(() => {
    if (!hand || hand.phase !== 'awarded') return null;
    if (Array.isArray(hand.runItSummaries) && hand.runItSummaries.length > 1) {
      return {
        text: hand.runItSummaries
          .map((s) => `Board ${s.boardIndex + 1}: ${s.winners.map((w) => `${w.name} ${betLabel(w.amount)}`).join(', ')}`)
          .join(' · '),
      };
    }
    const byPlayer = new Map();
    for (const w of hand.winners || []) {
      const p = hand.players.find((x) => x.id === w.playerId);
      if (!p) continue;
      const entry = byPlayer.get(p.id) || { name: p.name, isHero: p.seat === heroSeatNo, amount: 0 };
      entry.amount += w.amount || 0;
      byPlayer.set(p.id, entry);
    }
    const list = [...byPlayer.values()].sort((a, b) => b.amount - a.amount);
    if (!list.length) return { text: 'Hand complete' };
    if (list.length === 1) {
      const w = list[0];
      return { text: `${w.isHero ? 'You win' : `${w.name} wins`} ${betLabel(w.amount)}` };
    }
    return { text: list.map((w) => `${w.isHero ? 'You win' : `${w.name} wins`} ${betLabel(w.amount)}`).join(' · ') };
  }, [hand, betLabel, heroSeatNo]);

  const styleFill = useMemo(() => {
    const entries = Object.entries(setupDraft.styleSpecs || {});
    if (!entries.some(([, v]) => String(v ?? '').trim() !== '')) return 'blank';
    let min = 0;
    let max = 0;
    let excludedCount = 0;
    for (const [, v] of entries) {
      const raw = String(v ?? '').trim();
      const parsed = parseStyleSpec(raw);
      if (!parsed) return 'invalid';
      min += parsed.min;
      max += parsed.max;
      if (raw !== '' && parsed.max === 0) excludedCount += 1;
    }
    return { min, max, excludedCount };
  }, [setupDraft.styleSpecs]);

  if (!setup) {
    const isCashDraft = setupDraft.gameFormat === 'cash';
    const totalBotCount = Math.max(1, Number(setupDraft.seats) - 1);
    const customPickedCount = (Array.isArray(setupDraft.customBotIds) ? setupDraft.customBotIds : [])
      .filter((id) => customBots.some((b) => b.id === id))
      .slice(0, totalBotCount).length;
    const botCount = Math.max(0, totalBotCount - customPickedCount);
    const allExcluded = botCount > 0 && styleFill !== 'blank' && styleFill !== 'invalid'
      && styleFill.excludedCount >= STYLE_CHOICES.length && styleFill.max < botCount;
    const fillText = styleFill === 'blank'
      ? (customPickedCount > 0
          ? `${customPickedCount} custom bot${customPickedCount === 1 ? '' : 's'} seated · ${botCount} remaining filled randomly.`
          : `Bots to seat: ${totalBotCount}. Leave every box blank for a random mix.`)
      : styleFill === 'invalid'
        ? 'Use a number like 2, or a range like 2-3.'
        : allExcluded
          ? 'All playstyles are set to 0. Leave at least one blank or enter a count above 0.'
          : styleFill.min > botCount
            ? `Needs at least ${styleFill.min} more bot${styleFill.min === 1 ? '' : 's'}, but ${botCount} open seat${botCount === 1 ? '' : 's'} remain.`
            : `${customPickedCount > 0 ? `${customPickedCount} custom + ` : ''}${styleFill.min}-${styleFill.max} picked · ${botCount - styleFill.max > 0 ? `${botCount - styleFill.max} random` : 'rest filled by ranges'}.`;
    const fillOk = styleFill === 'blank' || (styleFill !== 'invalid' && !allExcluded && styleFill.min <= botCount);
    const payoutList = Array.isArray(setupDraft.payoutStructure) && setupDraft.payoutStructure.length
      ? setupDraft.payoutStructure
      : defaultTournamentPayouts(setupDraft.seats);
    const payoutSum = Math.round(payoutList.reduce((s, v) => s + (Number(v) || 0), 0) * 100) / 100;
    const sideDraft = setupDraft.sideGames || {};
    const updateSide = (patch) => setSetupDraft((s) => ({ ...s, sideGames: { ...(s.sideGames || {}), ...patch } }));
    return (
      <div className="min-h-screen bg-[#121417] text-white p-4 sm:p-6">
        <div className="w-full max-w-xl lg:max-w-4xl xl:max-w-6xl mx-auto space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="text-2xl font-black tracking-tight text-white">Play Bots</h1>
              <p className="text-xs text-slate-400 mt-1">
                {isCashDraft
                  ? 'Cash game against AI opponents. Flat blinds, dynamic seating, optional side games & straddles.'
                  : 'Solo practice against AI opponents. Blind levels use a big-blind ante.'}
              </p>
            </div>
            <button type="button" onClick={() => navigate('/')} className="px-3 py-2 rounded-xl bg-[#222834] hover:bg-[#2d3545] border border-slate-700/60 text-xs font-medium cursor-pointer">
              Back to Home
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="bg-[#151921] border border-slate-800 rounded-2xl p-4 shadow-xl sm:col-span-2 grid gap-4 sm:grid-cols-2">
              <div>
                <div className="text-[10px] uppercase tracking-widest font-bold text-slate-400 mb-2">Session name (optional)</div>
                <input
                  type="text"
                  value={setupDraft.sessionName || ''}
                  onChange={(e) => setSetupDraft((s) => ({ ...s, sessionName: e.target.value }))}
                  placeholder="e.g. Saturday Practice, Heads-up Drills..."
                  className="w-full bg-[#0e1219] border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-widest font-bold text-slate-400 mb-2">Format</div>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'tournament', label: 'Tournament', sub: 'Rising blinds · payouts' },
                    { id: 'cash', label: 'Cash Game', sub: 'Flat blinds · rebuys & side games' },
                  ].map((fmt) => (
                    <button
                      key={fmt.id}
                      type="button"
                      onClick={() => {
                        setSetupDraft((s) => {
                          if (fmt.id === 'cash') {
                            return { ...s, gameFormat: 'cash', stackBb: Math.min(1000, Math.max(100, s.stackBb < 100 ? 200 : s.stackBb)) };
                          }
                          return {
                            ...s,
                            gameFormat: 'tournament',
                            stackBb: Math.min(300, Math.max(10, s.stackBb > 300 ? 100 : s.stackBb)),
                            payoutStructure: s.payoutsCustomized ? s.payoutStructure : defaultTournamentPayouts(s.seats),
                          };
                        });
                      }}
                      className={`px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer text-left ${setupDraft.gameFormat === fmt.id ? 'bg-emerald-600/20 border-emerald-500 text-emerald-200' : 'bg-[#1d2430] border-slate-700/60 text-slate-200 hover:bg-[#283244]'}`}
                    >
                      {fmt.label}
                      <div className="text-[10px] font-normal text-slate-400 mt-0.5">{fmt.sub}</div>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="bg-[#151921] border border-slate-800 rounded-2xl p-4 shadow-xl">
              <div className="text-[10px] uppercase tracking-widest font-bold text-slate-400 mb-2">Difficulty</div>
              <div className="grid grid-cols-2 gap-2">
                {BOT_DIFFICULTIES.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setSetupDraft((s) => ({ ...s, difficulty: d.id }))}
                    className={`px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer text-left ${setupDraft.difficulty === d.id ? 'bg-emerald-600/20 border-emerald-500 text-emerald-200' : 'bg-[#1d2430] border-slate-700/60 text-slate-200 hover:bg-[#283244]'}`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-[#151921] border border-slate-800 rounded-2xl p-4 shadow-xl">
              <div className="text-[10px] uppercase tracking-widest font-bold text-slate-400 mb-2">Game type</div>
              <div className="grid grid-cols-2 gap-2">
                {GAME_TYPES.map((gt) => (
                  <button
                    key={gt.id}
                    type="button"
                    onClick={() => setSetupDraft((s2) => ({ ...s2, gameType: gt.id }))}
                    className={`px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer text-left ${(setupDraft.gameType || 'online') === gt.id ? 'bg-emerald-600/20 border-emerald-500 text-emerald-200' : 'bg-[#1d2430] border-slate-700/60 text-slate-200 hover:bg-[#283244]'}`}
                  >
                    {gt.label}
                  </button>
                ))}
              </div>
              <div className="mt-2 space-y-0.5 text-[11px] text-slate-500">
                <p><span className="font-semibold text-slate-400">Online:</span> Exact stacks, pot size shown.</p>
                <p><span className="font-semibold text-slate-400">Live:</span> Hides the pot, rounds stacks and bets to real chips, and starts bets at the level’s smallest chip.</p>
              </div>
            </div>

            <div className="bg-[#151921] border border-slate-800 rounded-2xl p-4 shadow-xl sm:col-span-2">
              <div className="text-[10px] uppercase tracking-widest font-bold text-slate-400 mb-2">Variant</div>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: 'nlh', label: "No-Limit Hold'em", sub: '2 hole cards' },
                  { id: 'plo', label: 'Pot-Limit Omaha', sub: '4 hole cards, use exactly 2' },
                  { id: 'plo5', label: 'Pot-Limit Omaha 5', sub: '5 hole cards, use exactly 2' },
                  { id: 'short_deck', label: 'Short Deck (6+)', sub: '36-card deck · flush > full house' },
                ].map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setSetupDraft((s2) => ({ ...s2, variant: v.id }))}
                    className={`px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer text-left ${(setupDraft.variant || 'nlh') === v.id ? 'bg-emerald-600/20 border-emerald-500 text-emerald-200' : 'bg-[#1d2430] border-slate-700/60 text-slate-200 hover:bg-[#283244]'}`}
                  >
                    {v.label}
                    <div className="text-[10px] font-normal text-slate-400 mt-0.5">{v.sub}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-[#151921] border border-slate-800 rounded-2xl p-4 shadow-xl sm:col-span-2">
              <div className={`grid gap-4 ${isCashDraft ? 'sm:grid-cols-2 lg:grid-cols-3' : 'sm:grid-cols-3'}`}>
                <div>
                  <div className="text-[10px] uppercase tracking-widest font-bold text-slate-400 mb-2">Seats ({setupDraft.seats === 2 ? 'Heads-up' : `${setupDraft.seats}-max`})</div>
                  <input
                    type="range"
                    min={2}
                    max={10}
                    value={setupDraft.seats}
                    onChange={(e) => {
                      const nextSeats = Number(e.target.value);
                      setSetupDraft((s) => ({
                        ...s,
                        seats: nextSeats,
                        payoutStructure: s.payoutsCustomized ? s.payoutStructure : defaultTournamentPayouts(nextSeats),
                      }));
                    }}
                    className="w-full accent-emerald-500"
                  />
                  <div className="flex justify-between text-[10px] text-slate-500 mt-1">
                    <span>Heads-up</span><span>10-max</span>
                  </div>
                  {!isCashDraft && (
                    <p className="text-[11px] text-slate-500 mt-2">
                      {handsPerLevel(setupDraft.speed, setupDraft.seats)} hands per level ({BOT_SPEEDS.find((s) => s.id === setupDraft.speed)?.handsPerPlayer} × {setupDraft.seats} players)
                    </p>
                  )}
                  {isCashDraft && (
                    <p className="text-[11px] text-slate-500 mt-2">
                      Bots join, leave, and rebuy dynamically (no ratholing).
                    </p>
                  )}
                </div>

                <div>
                  <div className="flex items-baseline justify-between mb-2">
                    <div className="text-[10px] uppercase tracking-widest font-bold text-slate-400">
                      {isCashDraft ? 'Your starting stack' : 'Starting stack'}
                    </div>
                    <div className="text-[11px] font-mono text-emerald-300">{setupDraft.stackBb} bb</div>
                  </div>
                  <input
                    type="range"
                    min={isCashDraft ? 100 : 10}
                    max={isCashDraft ? 1000 : 300}
                    step={isCashDraft ? 10 : 5}
                    value={setupDraft.stackBb}
                    onChange={(e) => setSetupDraft((s) => ({ ...s, stackBb: Number(e.target.value) }))}
                    className="w-full accent-emerald-500"
                  />
                  <div className="flex flex-wrap items-center gap-1.5 mt-3">
                    <input
                      type="number"
                      min={isCashDraft ? 100 : 10}
                      max={isCashDraft ? 1000 : 300}
                      value={setupDraft.stackBb}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        const lo = isCashDraft ? 100 : 10;
                        const hi = isCashDraft ? 1000 : 300;
                        setSetupDraft((s) => ({ ...s, stackBb: Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : lo }));
                      }}
                      className="w-20 bg-[#0e1219] border border-slate-700 rounded-xl px-2 py-1.5 text-xs font-mono text-slate-100"
                    />
                    <span className="text-[11px] text-slate-500">bb</span>
                    {(isCashDraft ? CASH_STACK_PRESETS : STACK_PRESETS).map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setSetupDraft((s) => ({ ...s, stackBb: v }))}
                        className={`px-2 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${setupDraft.stackBb === v ? 'bg-emerald-600/20 border-emerald-500 text-emerald-200' : 'bg-[#1d2430] border-slate-700/60 text-slate-300 hover:bg-[#283244]'}`}
                      >
                        {v}
                      </button>
                    ))}
                  </div>
                  {isCashDraft && (
                    <p className="text-[11px] text-slate-500 mt-2">
                      Bots buy in randomly between 200 and 1,000 bb.
                    </p>
                  )}
                </div>

                {!isCashDraft ? (
                  <div>
                    <div className="text-[10px] uppercase tracking-widest font-bold text-slate-400 mb-2">Speed</div>
                    <div className="grid grid-cols-2 gap-2">
                      {BOT_SPEEDS.map((sp) => (
                        <button
                          key={sp.id}
                          type="button"
                          onClick={() => setSetupDraft((s) => ({ ...s, speed: sp.id }))}
                          className={`px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${setupDraft.speed === sp.id ? 'bg-emerald-600/20 border-emerald-500 text-emerald-200' : 'bg-[#1d2430] border-slate-700/60 text-slate-200 hover:bg-[#283244]'}`}
                        >
                          {sp.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div>
                    <div className="text-[10px] uppercase tracking-widest font-bold text-slate-400 mb-2">Blinds (flat)</div>
                    <div className="flex items-center gap-2">
                      <label className="flex-1">
                        <span className="block text-[10px] text-slate-500 mb-1">SB</span>
                        <input
                          type="number"
                          min={0.5}
                          step="any"
                          value={setupDraft.cashSb ?? 1}
                          onChange={(e) => setSetupDraft((s) => ({ ...s, cashSb: Math.max(0.5, Number(e.target.value) || 1) }))}
                          className="w-full bg-[#0e1219] border border-slate-700 rounded-xl px-2.5 py-2 text-sm font-mono text-slate-100"
                        />
                      </label>
                      <span className="text-slate-500 font-bold mt-4">/</span>
                      <label className="flex-1">
                        <span className="block text-[10px] text-slate-500 mb-1">BB</span>
                        <input
                          type="number"
                          min={1}
                          step="any"
                          value={setupDraft.cashBb ?? 2}
                          onChange={(e) => setSetupDraft((s) => ({ ...s, cashBb: Math.max(1, Number(e.target.value) || 2) }))}
                          className="w-full bg-[#0e1219] border border-slate-700 rounded-xl px-2.5 py-2 text-sm font-mono text-slate-100"
                        />
                      </label>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {isCashDraft ? (
              <>
                <div className="bg-[#151921] border border-slate-800 rounded-2xl p-4 shadow-xl space-y-3">
                  <div className="text-[10px] uppercase tracking-widest font-bold text-slate-400">Straddles &amp; Run It</div>
                  <label className="flex items-center justify-between gap-2 text-xs text-slate-200 cursor-pointer">
                    <span>Allow straddle</span>
                    <input
                      type="checkbox"
                      checked={Boolean(setupDraft.allowStraddle)}
                      onChange={(e) => setSetupDraft((s) => ({ ...s, allowStraddle: e.target.checked, allowRestraddle: e.target.checked ? s.allowRestraddle : false }))}
                      className="w-4 h-4 accent-emerald-500"
                    />
                  </label>
                  <label className={`flex items-center justify-between gap-2 text-xs cursor-pointer ${setupDraft.allowStraddle ? 'text-slate-200' : 'text-slate-500 opacity-50 pointer-events-none'}`}>
                    <span className="pl-3">Allow re-straddle</span>
                    <input
                      type="checkbox"
                      disabled={!setupDraft.allowStraddle}
                      checked={Boolean(setupDraft.allowStraddle && setupDraft.allowRestraddle)}
                      onChange={(e) => setSetupDraft((s) => ({ ...s, allowRestraddle: e.target.checked }))}
                      className="w-4 h-4 accent-emerald-500"
                    />
                  </label>
                  <label className="flex items-center justify-between gap-2 text-xs text-slate-200 cursor-pointer pt-1 border-t border-slate-800/80">
                    <span>Allow Run it 2× / 3× (all-ins)</span>
                    <input
                      type="checkbox"
                      checked={Boolean(setupDraft.allowRunItTwice)}
                      onChange={(e) => setSetupDraft((s) => ({ ...s, allowRunItTwice: e.target.checked }))}
                      className="w-4 h-4 accent-emerald-500"
                    />
                  </label>
                </div>

                <div className="bg-[#151921] border border-slate-800 rounded-2xl p-4 shadow-xl space-y-3">
                  <div className="text-[10px] uppercase tracking-widest font-bold text-slate-400">Side games</div>
                  <div className="space-y-2.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-2 cursor-pointer text-slate-200">
                        <input
                          type="checkbox"
                          checked={Boolean(sideDraft.sevenTwo)}
                          onChange={(e) => updateSide({ sevenTwo: e.target.checked })}
                          className="w-4 h-4 accent-emerald-500"
                        />
                        7-2 game
                      </label>
                      {sideDraft.sevenTwo && (
                        <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-400">
                          Payout/player
                          <input
                            type="number"
                            min={1}
                            value={sideDraft.sevenTwoAmount ?? 10}
                            onChange={(e) => updateSide({ sevenTwoAmount: Math.max(0, Number(e.target.value) || 0) })}
                            className="w-16 bg-[#0e1219] border border-slate-700 rounded-lg px-2 py-1 text-xs font-mono text-slate-100"
                          />
                        </label>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-2 cursor-pointer text-slate-200">
                        <input
                          type="checkbox"
                          checked={Boolean(sideDraft.nit)}
                          onChange={(e) => updateSide({ nit: e.target.checked })}
                          className="w-4 h-4 accent-emerald-500"
                        />
                        Nit game
                      </label>
                      {sideDraft.nit && (
                        <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-400">
                          Cost/player
                          <input
                            type="number"
                            min={1}
                            value={sideDraft.nitAmount ?? 10}
                            onChange={(e) => updateSide({ nitAmount: Math.max(0, Number(e.target.value) || 0) })}
                            className="w-16 bg-[#0e1219] border border-slate-700 rounded-lg px-2 py-1 text-xs font-mono text-slate-100"
                          />
                        </label>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <label className="inline-flex items-center gap-2 cursor-pointer text-slate-200">
                        <input
                          type="checkbox"
                          checked={Boolean(sideDraft.bombPot)}
                          onChange={(e) => updateSide({ bombPot: e.target.checked })}
                          className="w-4 h-4 accent-emerald-500"
                        />
                        Bomb pot
                      </label>
                      {sideDraft.bombPot && (
                        <div className="flex flex-wrap items-center gap-3 pl-6 text-[11px] text-slate-400">
                          <label className="inline-flex items-center gap-1.5">
                            Cost
                            <input
                              type="number"
                              min={1}
                              value={sideDraft.bombPotCost ?? 10}
                              onChange={(e) => updateSide({ bombPotCost: Math.max(1, Number(e.target.value) || 1) })}
                              className="w-16 bg-[#0e1219] border border-slate-700 rounded-lg px-2 py-1 text-xs font-mono text-slate-100"
                            />
                          </label>
                          <label className="inline-flex items-center gap-1.5">
                            Every
                            <input
                              type="number"
                              min={1}
                              value={sideDraft.bombPotEvery ?? 10}
                              onChange={(e) => updateSide({ bombPotEvery: Math.max(1, Math.round(Number(e.target.value) || 1)) })}
                              className="w-14 bg-[#0e1219] border border-slate-700 rounded-lg px-2 py-1 text-xs font-mono text-slate-100"
                            />
                            hands
                          </label>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <div className="bg-[#151921] border border-slate-800 rounded-2xl p-4 shadow-xl sm:col-span-2 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] uppercase tracking-widest font-bold text-slate-400">Payout structure</span>
                    <span className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded-lg border ${Math.abs(payoutSum - 100) < 0.01 ? 'bg-emerald-950/50 border-emerald-700/60 text-emerald-300' : 'bg-amber-950/50 border-amber-700/60 text-amber-300'}`}>
                      Total: {payoutSum}%
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSetupDraft((s) => ({
                        ...s,
                        payoutsCustomized: false,
                        payoutStructure: defaultTournamentPayouts(s.seats),
                      }))}
                      className="px-2.5 py-1 rounded-lg bg-[#1d2430] hover:bg-[#283244] border border-slate-700/70 text-[11px] font-semibold text-slate-300 cursor-pointer"
                    >
                      Reset default
                    </button>
                    {payoutList.length < Number(setupDraft.seats) && (
                      <button
                        type="button"
                        onClick={() => setSetupDraft((s) => ({
                          ...s,
                          payoutsCustomized: true,
                          payoutStructure: [...payoutList, 0],
                        }))}
                        className="px-2.5 py-1 rounded-lg bg-emerald-700/30 hover:bg-emerald-700/50 border border-emerald-600/50 text-[11px] font-semibold text-emerald-200 cursor-pointer"
                      >
                        + Add spot
                      </button>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                  {payoutList.map((pct, i) => (
                    <div key={i} className="flex items-center justify-between gap-1.5 rounded-xl bg-[#19202b] border border-slate-700/70 px-2.5 py-1.5">
                      <span className="text-[11px] font-bold text-amber-200 w-7">{payoutOrdinal(i + 1)}</span>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step="any"
                          value={pct}
                          onChange={(e) => {
                            const val = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                            setSetupDraft((s) => {
                              const next = [...payoutList];
                              next[i] = val;
                              return { ...s, payoutsCustomized: true, payoutStructure: next };
                            });
                          }}
                          className="w-14 bg-[#0e1219] border border-slate-700 rounded-lg px-1.5 py-1 text-[11px] font-mono text-right text-slate-100"
                        />
                        <span className="text-[10px] text-slate-400">%</span>
                      </div>
                      {payoutList.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setSetupDraft((s) => ({
                            ...s,
                            payoutsCustomized: true,
                            payoutStructure: payoutList.filter((_, idx) => idx !== i),
                          }))}
                          className="text-slate-500 hover:text-rose-400 text-xs px-1 cursor-pointer"
                          title="Remove paid spot"
                        >
                          ×
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                {Math.abs(payoutSum - 100) >= 0.01 && (
                  <p className="text-[11px] text-amber-300">Payout percentages currently sum to {payoutSum}% (recommended: 100%).</p>
                )}
              </div>
            )}

            <div className="bg-[#151921] border border-slate-800 rounded-2xl p-4 shadow-xl sm:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <div className="text-[10px] uppercase tracking-widest font-bold text-slate-400">Bot playstyles</div>
                <button
                  type="button"
                  onClick={() => setShowCustomBuilder(true)}
                  className="px-2.5 py-1 rounded-lg bg-sky-600/20 hover:bg-sky-600/35 border border-sky-500/40 text-[11px] font-bold text-sky-300 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Sliders size={12} /> Custom Bots {customBots.length > 0 ? `(${customBots.length})` : ''}
                </button>
              </div>
              {customBots.length > 0 && (
                <div className="mb-3 space-y-1.5">
                  <div className="text-[10px] text-slate-400">Seat your custom bots (click to toggle):</div>
                  <div className="flex flex-wrap gap-1.5">
                    {customBots.map((cb) => {
                      const active = (setupDraft.customBotIds || []).includes(cb.id);
                      return (
                        <button
                          key={cb.id}
                          type="button"
                          onClick={() => {
                            setSetupDraft((s) => {
                              const prev = Array.isArray(s.customBotIds) ? s.customBotIds : [];
                              const next = prev.includes(cb.id)
                                ? prev.filter((id) => id !== cb.id)
                                : [...prev, cb.id].slice(0, Math.max(1, Number(s.seats) - 1));
                              return { ...s, customBotIds: next };
                            });
                          }}
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1.5 transition-colors ${
                            active
                              ? 'bg-emerald-600/25 border-emerald-400 text-emerald-200'
                              : 'bg-[#19202b] border-slate-700/70 text-slate-300 hover:border-slate-500'
                          }`}
                        >
                          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: cb.color || '#10b981' }} />
                          <span>{cb.name}</span>
                          <span className="font-mono text-[9px] text-slate-400">{cb.vpip}/{cb.pfr}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                {STYLE_CHOICES.map((st) => (
                  <label key={st.id} title={st.desc} className="flex items-center justify-between gap-2 rounded-xl bg-[#19202b] border border-slate-700/70 px-2.5 py-1.5">
                    <span className="text-[11px] font-semibold text-slate-300 truncate">{st.label}</span>
                    <input
                      value={setupDraft.styleSpecs?.[st.id] ?? ''}
                      onChange={(e) => setSetupDraft((s) => ({ ...s, styleSpecs: { ...s.styleSpecs, [st.id]: e.target.value } }))}
                      inputMode="numeric"
                      placeholder="0"
                      aria-label={`${st.label} bots`}
                      className="w-12 bg-[#0e1219] border border-slate-700 rounded-lg px-1.5 py-1 text-[11px] font-mono text-center text-slate-100"
                    />
                  </label>
                ))}
              </div>
              <p className={`text-[11px] mt-2 ${fillOk ? 'text-slate-500' : 'text-rose-300'}`}>{fillText}</p>
              <p className="text-[11px] text-slate-500">Enter an exact count (2) or a range (2-3) per style; any seats you leave uncovered are filled with random players.</p>
            </div>
          </div>

          {setupError && <div className="text-xs px-3 py-2 rounded-xl bg-rose-950/60 border border-rose-700 text-rose-200">{setupError}</div>}

          <button
            type="button"
            onClick={() => startGame(setupDraft)}
            className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-base cursor-pointer shadow-xl transition-all active:scale-[0.99]"
          >
            Start Game
          </button>
        </div>
        {showCustomBuilder && (
          <CustomBotBuilderModal
            onClose={() => setShowCustomBuilder(false)}
            onSaved={(list) => setCustomBots(list)}
          />
        )}
      </div>
    );
  }

  // Five fixed slots, one per board card, centred on the screen: the flop lands
  // in slots 1-3, the turn adds slot 4 and the river slot 5, so a card that is
  // already dealt never moves and the board reads left to right.
  const boardCards = (hand?.communityCards || []).filter((c) => c && !c.hidden);

  return (
    <div className="h-[100dvh] min-h-[560px] bg-[#121417] text-white flex flex-col overflow-hidden">
      <div className="w-full max-w-6xl mx-auto flex-1 min-h-0 flex flex-col gap-2 p-2 sm:p-3 lg:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 bg-[#151921] border border-slate-800 rounded-2xl px-3.5 py-2.5 shadow-xl">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-black uppercase tracking-widest text-emerald-400">
              {setup.sessionName ? `${setup.sessionName} · ` : ''}Play Bots · {BOT_DIFFICULTIES.find((d) => d.id === setup.difficulty)?.label}
            </span>
            <span data-testid="game-type" className="text-[10px] font-bold uppercase tracking-widest text-slate-500">{isLive ? 'Live' : 'Online'}</span>
            {isCashMode ? (
              <>
                <span className="text-xs font-semibold text-amber-300">Cash {levelLabel}</span>
                <span className={`text-xs font-mono font-bold ${heroNetCash >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                  P/L: {heroNetCash >= 0 ? '+' : '-'}{Math.abs(heroNetCash).toLocaleString('en-US')}
                </span>
                {game?.sideGames?.sevenTwo && <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-950/60 border border-purple-700/50 text-purple-200 font-semibold">7-2</span>}
                {game?.sideGames?.nit && <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-950/60 border border-amber-700/50 text-amber-200 font-semibold">Nit</span>}
                {game?.sideGames?.bombPot && <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-950/60 border border-rose-700/50 text-rose-200 font-semibold">Bomb/{game.sideGames.bombPotEvery}h</span>}
              </>
            ) : (
              <>
                <span className="text-xs text-slate-400">Level {game.levelIndex + 1}</span>
                <span className="text-xs font-mono text-slate-300">{levelLabel}</span>
                <span className="text-xs text-slate-500">Hand {game.handsThisLevel}/{game.handsTarget}</span>
                <span className="text-xs font-mono text-slate-500">{Math.floor(levelSeconds / 60)}:{String(levelSeconds % 60).padStart(2, '0')}</span>
              </>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <TableThemePicker
              variant="button"
              value={tableAppearance.tableTheme}
              onChange={(id) => updateTableAppearance({ tableTheme: id })}
            />
            <button
              type="button"
              onClick={() => {
                const next = !soundMuted;
                setSoundMuted(next);
                setClubAudioMuted(next);
              }}
              title={soundMuted ? 'Unmute table sounds' : 'Mute table sounds'}
              className="p-2 rounded-lg bg-[#222834] hover:bg-[#2d3545] text-slate-300 border border-slate-700/60 cursor-pointer"
            >
              {soundMuted ? <VolumeX size={14} className="text-slate-400" /> : <Volume2 size={14} className="text-emerald-300" />}
            </button>
            <button type="button" onClick={() => setShowSettings(true)} title="Settings" className="p-2 rounded-lg bg-[#222834] hover:bg-[#2d3545] text-slate-300 border border-slate-700/60 cursor-pointer"><Settings size={14} /></button>
            {!isLive && (
              <button type="button" data-testid="bot-stats-button" onClick={() => setShowStats(true)} title="Bot stats" className="p-2 rounded-lg bg-[#222834] hover:bg-[#2d3545] text-slate-300 border border-slate-700/60 cursor-pointer"><BarChart3 size={14} /></button>
            )}
            <button type="button" onClick={() => setShowHistory(true)} title="Hand history" className="p-2 rounded-lg bg-[#222834] hover:bg-[#2d3545] text-slate-300 border border-slate-700/60 cursor-pointer"><History size={14} /></button>
            <button type="button" onClick={() => setShowStructure(true)} title="Structure setup" className="p-2 rounded-lg bg-[#222834] hover:bg-[#2d3545] text-slate-300 border border-slate-700/60 cursor-pointer"><Layers size={14} /></button>
            {!isCashMode && (
              <>
                <button type="button" onClick={() => setShowLevels(true)} title="Set level" className="p-2 rounded-lg bg-[#222834] hover:bg-[#2d3545] text-slate-300 border border-slate-700/60 cursor-pointer"><ListTree size={14} /></button>
                <button type="button" onClick={() => { setGame((g) => ({ ...g, levelIndex: Math.min(levels.length - 1, g.levelIndex + 1), handsThisLevel: 0, handsTarget: handsPerLevel(g.speed, g.seats.filter((s) => !s.eliminated).length) })); setLevelSeconds(0); }} title="Next level" className="p-2 rounded-lg bg-[#222834] hover:bg-[#2d3545] text-slate-300 border border-slate-700/60 cursor-pointer"><SkipForward size={14} /></button>
              </>
            )}
            <button type="button" onClick={() => setShowEnd(true)} title="End session" className="p-2 rounded-lg bg-rose-900/50 hover:bg-rose-800/60 cursor-pointer"><LogOut size={14} /></button>
          </div>
        </div>

        {flash && <div className="text-xs px-3 py-2 rounded-xl bg-rose-950/60 border border-rose-700 text-rose-200">{flash}</div>}
        {tableNotice && <div className="text-xs px-3 py-1.5 rounded-xl bg-amber-950/60 border border-amber-700/60 text-amber-200 text-center font-semibold">{tableNotice}</div>}

        {champion || heroBusted ? (
          <div data-testid="session-complete" className="bg-[#151921] border border-emerald-700/60 rounded-2xl p-8 text-center space-y-3 shadow-xl">
            <Trophy className="mx-auto text-amber-400" size={40} />
            <h2 className="text-xl font-black text-white">
              {champion ? (champion.isHero ? 'You win it all!' : `${champion.name} wins it all`) : 'You busted'}
            </h2>
            {!isCashMode && (() => {
              const rank = heroRankRef.current || (champion?.isHero ? 1 : null);
              const payouts = game?.payoutStructure || setup?.payoutStructure || defaultTournamentPayouts(game?.seats?.length || 6);
              const pct = rank && rank >= 1 && rank <= payouts.length ? Number(payouts[rank - 1]) || 0 : 0;
              return rank ? (
                <p className="text-sm font-bold text-emerald-300">
                  Finished {payoutOrdinal(rank)} of {game?.seats?.length || 0} · Payout: {pct > 0 ? `${pct}% of prize pool` : '0% (outside the money)'}
                </p>
              ) : null;
            })()}
            <p className="text-xs text-slate-400">
              {history.length} hands played · saved to Completed sessions with your stats and every hand.
            </p>
            <div className="flex flex-wrap justify-center gap-2 pt-2">
              {!isLive && (
                <button type="button" onClick={() => setShowStats(true)} className="px-4 py-2 rounded-xl bg-[#222834] hover:bg-[#2d3545] text-xs font-semibold cursor-pointer">Bot stats</button>
              )}
              <button type="button" onClick={() => setShowHistory(true)} className="px-4 py-2 rounded-xl bg-[#222834] hover:bg-[#2d3545] text-xs font-semibold cursor-pointer">Hand history</button>
              <button
                type="button"
                onClick={handleExportTxt}
                disabled={handRecords.length === 0}
                className="px-4 py-2 rounded-xl bg-slate-600 hover:bg-slate-500 disabled:opacity-40 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download size={14} /> Export .txt
              </button>
              <button
                type="button"
                onClick={handleExportCSV}
                disabled={handRecords.length === 0}
                className="px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-600 disabled:opacity-40 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download size={14} /> Export CSV
              </button>
              <button
                onClick={handleExportXlsx}
                disabled={handRecords.length === 0}
                title="Download a formatted .xlsx (open in Google Sheets — no sign-in needed)"
                className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 disabled:opacity-40 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors shadow"
              >
                <FileSpreadsheet size={13} />
                Export Excel (.xlsx)
              </button>
              <button
                type="button"
                onClick={handleExportSheets}
                disabled={exporting || handRecords.length === 0}
                className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 disabled:opacity-40 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {exporting ? <Loader2 size={14} className="animate-spin" /> : <FileSpreadsheet size={14} />}
                Export to Google Sheets
              </button>
              <button
                type="button"
                onClick={() => { setSetup(null); setGame(null); setHand(null); setChampion(null); setHeroBusted(false); setSessionOutcome(null); setExportUrl(null); setExportError(''); }}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-black cursor-pointer"
              >
                New game
              </button>
              <button type="button" onClick={() => navigate('/')} className="px-4 py-2 rounded-xl bg-[#222834] hover:bg-[#2d3545] text-xs font-semibold cursor-pointer">Home</button>
            </div>
            {exportError && (
              <div className="max-w-md mx-auto text-xs text-rose-400 bg-rose-950/60 border border-rose-500/40 p-2.5 rounded-xl">
                {exportError}
              </div>
            )}
            {exportUrl && (
              <div className="max-w-md mx-auto p-3 bg-[#131c17] border border-emerald-500/50 rounded-xl flex items-center justify-center flex-wrap gap-2">
                <span className="text-xs text-emerald-300 font-medium">Exported to Google Sheets!</span>
                <a
                  href={exportUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white"
                >
                  <ExternalLink size={12} /> Open Sheet
                </a>
              </div>
            )}
          </div>
        ) : (
          <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-2 lg:gap-3">
            <div className="flex-1 min-h-0 min-w-0 flex flex-col gap-2">
            <div data-testid="table" className="bots-table-shell relative w-full flex-1 min-h-[280px] bg-[#11141b] border border-slate-800/90 rounded-2xl shadow-md overflow-hidden">
              <div
                className="bots-felt-stage absolute inset-[11%] rounded-[50%] border-2 transition-all duration-300"
                style={{
                  background: feltTheme.outerBg,
                  borderColor: feltTheme.railBorder,
                  boxShadow: feltTheme.railShadow,
                }}
              >
                <div
                  className="pointer-events-none absolute inset-[5%] rounded-[50%] border"
                  style={{
                    background: feltTheme.innerFelt,
                    borderColor: feltTheme.innerBorder,
                  }}
                />
              </div>

              <div className="absolute inset-0 flex flex-col items-center justify-center gap-0.5 pointer-events-none px-12">
                {!isLive && (
                  <div className="bots-pot-display text-center">
                    <div className="bots-pot-label text-[10px] uppercase tracking-widest font-bold text-emerald-200/60">Pot</div>
                    <div className="bots-pot-value text-xl sm:text-2xl font-black text-white font-mono leading-tight">{formatChips(displayMainPot, unit, hand?.bigBlind)}</div>
                    {displaySidePots.length > 0 && (
                      <div data-testid="side-pots" className="bots-pot-side text-xs font-mono text-amber-300/90 leading-tight mt-0.5 text-center">
                        {displaySidePots.map((sp) => formatChips(sp.amount, unit, hand?.bigBlind)).join(' / ')}
                      </div>
                    )}
                  </div>
                )}
                <div data-testid="board" className="flex flex-col items-center gap-1 mt-1 min-h-[44px] justify-center">
                  {Array.isArray(hand?.runItBoards) && hand.runItBoards.length > 1 ? (
                    hand.runItBoards.map((rb, bIdx) => (
                      <div key={bIdx} className="flex items-center gap-1">
                        <span className="text-[9px] font-bold uppercase text-amber-300/80 w-4">B{bIdx + 1}</span>
                        {rb.map((card, slot) => (
                          <span key={slot} className="inline-flex items-center justify-center w-6 h-8 sm:w-7 sm:h-9">
                            {card && <CardChip card={card} fourColor={fourColor} delay={slot * 40} />}
                          </span>
                        ))}
                      </div>
                    ))
                  ) : (
                    <div className="flex justify-center gap-1 sm:gap-1.5 items-center">
                      {(() => {
                        const sdContenders = hand?.players?.filter((x) => x.status !== 'folded') || [];
                        const isRealShowdown = hand?.phase === 'awarded' && sdContenders.length >= 2 && boardCards.length >= 5 && (hand.winners || []).length > 0;
                        const winCardKeys = new Set();
                        if (isRealShowdown) {
                          for (const w of hand.winners) {
                            const best5 = winningHandCards(holes[w.playerId] || [], boardCards, hand.variant || 'nlh');
                            if (Array.isArray(best5)) {
                              for (const c of best5) {
                                if (c?.rank && c?.suit) winCardKeys.add(`${c.rank}${c.suit}`);
                              }
                            }
                          }
                        }
                        return [0, 1, 2, 3, 4].map((slot) => {
                          const card = boardCards[slot];
                          const hi = Boolean(card && winCardKeys.has(`${card.rank}${card.suit}`));
                          return (
                            <span key={slot} className="inline-flex items-center justify-center w-7 h-10 sm:w-8 sm:h-11">
                              {card && <CardChip card={card} fourColor={fourColor} delay={Math.min(slot, 4) * 55} highlighted={hi} />}
                            </span>
                          );
                        });
                      })()}
                    </div>
                  )}
                </div>
                <div className="bots-hand-meta text-[9px] text-slate-500 font-mono">
                  Hand #{hand?.handNumber || 0}{hand?.bombPotHand ? ' · BOMB POT' : ''}{hand?.runItCount > 1 ? ` · Run ${hand.runItCount}×` : ''}
                </div>
              </div>

              {orderedPlayers.map((p) => {
                // Cards stay hidden through live betting, then every non-folded
                // contender in an all-in or river showdown turns them face up.
                const bettingOver = hand.currentPlayer === -1 || hand.phase !== 'playing';
                const seat = game.seats.find((s) => s.seat === p.seat);
                const isTurn = hand.currentPlayer === p.id && hand.phase === 'playing';
                const folded = p.status === 'folded';
                // A pot won by everyone else folding stays face down.
                const contenders = hand.players.filter((x) => x.status !== 'folded');
                const uncontested = hand.phase === 'awarded' && contenders.length === 1;
                const anyContenderAllIn = contenders.some((x) => x.status === 'allin' || x.stack <= 0 || x.lastAction?.type === 'allin');
                const allInShowdown = bettingOver && contenders.length >= 2 && anyContenderAllIn;
                const riverShowdown = bettingOver && contenders.length >= 2 && hand.street === 'river';
                const showOff = uncontested && showOffCards?.seat === p.seat ? showOffCards : null;
                const reveal = Boolean(seat?.isHero)
                  || (!folded && (allInShowdown || riverShowdown))
                  || (hand.phase === 'awarded' && !folded && !uncontested);
                const visibleHoleCards = reveal
                  ? sortHole(holes[p.id])
                  : showOff
                    ? sortHole(holes[p.id]).slice(0, showOff.count)
                    : [];
                const isShowdownWinner = hand.phase === 'awarded' && contenders.length >= 2 && boardCards.length >= 5
                  && (hand.winners || []).some((w) => w.playerId === p.id);
                const winnerBest5Keys = isShowdownWinner
                  ? new Set((winningHandCards(holes[p.id] || [], boardCards, hand.variant || 'nlh') || []).map((c) => `${c.rank}${c.suit}`))
                  : null;
                const activeCue = liveCue?.seat === p.seat ? liveCue.text : (showOff?.text || null);
                const diffTag = seat?.difficulty ? seat.difficulty[0].toUpperCase() : null;
                return (
                  <div key={p.id} data-testid={`seat-${p.seat}`} data-status={p.status} className="absolute -translate-x-1/2 -translate-y-1/2 z-10" style={seatPosition(p)}>
                    <div className={`flex flex-col items-center ${folded ? 'opacity-45' : ''}`}>
                      <div data-testid={`cards-${p.seat}`} className="flex items-end justify-center gap-0.5 h-[34px] sm:h-[40px] -mb-2 z-20 relative">
                        {visibleHoleCards.length > 0
                          ? visibleHoleCards.map((c, i) => (
                            <CardChip
                              key={`${i}-${c?.rank}${c?.suit}`}
                              card={c}
                              fourColor={fourColor}
                              delay={i * 70}
                              highlighted={Boolean(winnerBest5Keys && c && winnerBest5Keys.has(`${c.rank}${c.suit}`))}
                            />
                          ))
                          : !folded ? <span className="text-[10px] text-slate-600">—</span> : null}
                      </div>
                      <div className={`w-[80px] sm:w-[98px] lg:w-[110px] rounded-xl border px-1 pt-2.5 pb-1 text-center shadow-lg ${isTurn ? 'border-amber-400 bg-amber-500/15 ring-2 ring-amber-400/40' : 'border-slate-700/80 bg-[#19202b]/95'}`}>
                        <div className="flex items-center justify-center gap-0.5 flex-wrap">
                          {p.seat === hand.buttonSeat && <span className="text-[8px] px-0.5 rounded bg-white text-black font-black leading-tight">D</span>}
                          {p.seat === hand.sbSeat && p.seat !== hand.bbSeat && <span className="text-[8px] px-0.5 rounded bg-sky-500/30 text-sky-200 font-bold leading-tight">SB</span>}
                          {p.seat === hand.bbSeat && <span className="text-[8px] px-0.5 rounded bg-rose-500/30 text-rose-200 font-bold leading-tight">BB</span>}
                          {p.lastAction?.type === 'straddle' && <span className="text-[8px] px-0.5 rounded bg-purple-500/40 text-purple-200 font-bold leading-tight">STR</span>}
                          {isCashMode && game?.sideGames?.nit && (game.nitPending || []).includes(p.seat) && (
                            <span className="text-[8px] px-0.5 rounded bg-amber-500/30 text-amber-200 font-bold leading-tight">NIT</span>
                          )}
                          <span className="text-[10px] font-bold text-white truncate">{p.name}</span>
                        </div>
                        {showStyle && seat?.styleId && (
                          <div data-testid={`style-${p.seat}`} className="text-[9px] text-slate-500 leading-tight">
                            {STYLE_SHORT[seat.styleId] || findBotProfile(seat.profileId || seat.styleId)?.shortLabel || 'CUST'}
                            {isLive && diffTag && seat.difficulty !== game.difficulty ? ` · ${diffTag}` : ''}
                          </div>
                        )}
                        <div data-testid={`stack-${p.seat}`} className="text-[11px] font-mono text-emerald-300 leading-tight">{stackLabel(p, seat)}</div>
                        <div className="flex items-center justify-center gap-1 text-[9px] min-h-[12px] whitespace-nowrap">
                          {activeCue ? (
                            <span className="text-amber-200 italic truncate">{activeCue}</span>
                          ) : (() => {
                            const dispLa = getDisplayLastAction(hand, p, { live: isLive });
                            const dispStreetBet = getDisplayStreetBet(hand, p);
                            if (dispLa?.type) {
                              return (
                                <span className="text-slate-400 truncate">
                                  {seatActionLabel(dispLa, isLive)}
                                  {Number(dispLa.amount) > 0 && <span className="font-mono text-amber-300"> {betLabel(dispLa.amount)}</span>}
                                </span>
                              );
                            }
                            if (dispStreetBet > 0) {
                              return <span className="font-mono text-amber-300">{betLabel(dispStreetBet)}</span>;
                            }
                            return null;
                          })()}
                          {equity && equity[p.id] != null && <span className="font-mono text-sky-300">{equity[p.id].toFixed(0)}%</span>}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="shrink-0 bg-[#0f1319]/95 border border-slate-800 rounded-2xl shadow-xl">
              {/* Reserved height: the hero controls and the "bot is acting" line keep the table the same size. */}
              <div className="w-full p-2 sm:p-2.5 space-y-2 min-h-[112px] flex flex-col justify-center">
                {hand?.phase === 'awarded' ? (
                  <div data-testid="winner-banner" className="text-center text-sm font-bold text-amber-300">
                    {winSummary?.text || 'Hand complete'}
                  </div>
                ) : (() => {
                  const nf = hand ? hand.players.filter((p) => p.status !== 'folded') : [];
                  const heroIn = nf.some((p) => p.seat === heroSeatNo);
                  const needRunIt = isCashMode
                    && Boolean(game?.allowRunItTwice)
                    && bettingClosed
                    && allInSpot
                    && nf.length >= 2
                    && heroIn
                    && hand?.street !== 'river'
                    && runItChoice == null;
                  if (!needRunIt) return null;
                  return (
                    <div className="flex flex-col items-center justify-center gap-2 py-1">
                      <div className="text-xs font-bold text-amber-300">All in! How many times do you want to run it?</div>
                      <div className="flex gap-2 w-full max-w-sm">
                        {[1, 2, 3].map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => handleChooseRunIt(n)}
                            className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 border border-emerald-400/50 text-white font-black text-sm cursor-pointer"
                          >
                            Run it {n}×
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })() || ((isHeroTurn && !checkFold) ? (
                  <>
                    <div className="flex gap-2">
                      {toCall > 0 && (
                        <button type="button" data-action="fold" onClick={() => act('fold')} title="Fold (F)" className="flex-1 py-3 rounded-xl bg-[#222834] hover:bg-[#2d3545] border border-slate-700/60 text-rose-300 font-bold text-sm cursor-pointer">Fold</button>
                      )}
                      {toCall > 0 ? (
                        !isAllInToCall && (
                          <button type="button" data-action="call" onClick={() => act('call')} title="Call (C)" className="flex-1 py-3 rounded-xl bg-[#222834] hover:bg-[#2d3545] border border-slate-700/60 text-emerald-300 font-medium text-sm cursor-pointer">
                            Call {betLabel(Math.min(toCall, hero.stack))}
                          </button>
                        )
                      ) : (
                        <button type="button" data-action="check" onClick={() => act('check')} title="Check (C)" className="flex-1 py-3 rounded-xl bg-[#222834] hover:bg-[#2d3545] border border-slate-700/60 text-emerald-300 font-medium text-sm cursor-pointer">Check</button>
                      )}
                      {isCashMode
                        && Boolean(game?.allowStraddle)
                        && hand?.street === 'preflop'
                        && Boolean(hand?.straddleOpen)
                        && (hand.straddleLevel || 0) < (hand.maxStraddles || 0)
                        && ((hand.straddleLevel || 0) === 0 || Boolean(game?.allowRestraddle))
                        && hero
                        && hero.stack >= (hand.bigBlind || 2) * Math.pow(2, (hand.straddleLevel || 0) + 1) && (
                          <button
                            type="button"
                            onClick={() => act('straddle')}
                            className="flex-1 py-3 rounded-xl bg-purple-700 hover:bg-purple-600 border border-purple-400/50 text-white font-bold text-sm cursor-pointer"
                          >
                            {(hand.straddleLevel || 0) > 0 ? 'Re-straddle' : 'Straddle'} {betLabel((hand.bigBlind || 2) * Math.pow(2, (hand.straddleLevel || 0) + 1))}
                          </button>
                      )}
                      <button
                        type="button"
                        data-action={heroCanCoverPot ? 'pot' : 'allin'}
                        onClick={() => act(toCall > 0 ? 'raise' : 'bet', heroCanCoverPot ? potRaiseTo : maxStackRaiseTo)}
                        title={heroCanCoverPot ? `Pot ${betLabel(potRaiseTo)} (P)` : 'All in (Shift + A)'}
                        className="flex-1 py-3 rounded-xl bg-rose-600 hover:bg-rose-500 border border-rose-400/60 text-white font-bold text-sm cursor-pointer transition-colors shadow-lg shadow-rose-950/40"
                      >
                        {heroCanCoverPot ? (isLive ? 'Pot' : `Pot ${betLabel(potRaiseTo)}`) : 'All in'}
                      </button>
                    </div>
                    {!isAllInToCall && (
                      <>
                        <div className="flex gap-2 items-stretch md:items-center">
                          <div className="flex flex-col md:flex-row gap-1.5 md:gap-2 shrink-0 w-[122px] sm:w-32 md:w-auto md:items-center">
                            <div className="flex gap-1 items-center">
                              <input
                                ref={raiseInputRef}
                                data-testid="raise-input"
                                type="number"
                                max={maxRaiseTo}
                                value={raiseTo}
                                onChange={(e) => setRaiseTo(e.target.value)}
                                placeholder={`${minRaiseTo}`}
                                title={isPLO ? `Bet size (max pot ${maxRaiseTo}): M = min, R = half pot, P = pot, +/- = half a big blind` : 'Bet size: M = min, R = half pot, +/- = half a big blind'}
                                className="w-full md:w-28 min-w-0 bg-[#0e1219] border border-slate-700 rounded-xl px-2.5 md:px-3 py-2 text-sm font-mono"
                              />
                              <button
                                type="button"
                                onClick={() => setShowKeypad(true)}
                                title="Keypad"
                                className="md:hidden shrink-0 px-2 py-2 rounded-xl bg-[#222834] hover:bg-[#2d3545] border border-slate-700/60 text-xs font-bold cursor-pointer"
                              >
                                123
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => submitRaise(raiseTo)}
                              className="w-full md:w-auto px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold cursor-pointer whitespace-nowrap"
                            >
                              {toCall > 0 ? 'Raise to' : 'Bet'}
                            </button>
                          </div>
                          <div className="flex-1 min-w-0 grid grid-cols-3 md:flex md:flex-wrap items-center gap-1.5 content-center">
                            {shortcuts.map((sc) => (
                              <button
                                key={sc.id}
                                type="button"
                                data-shortcut={sc.id}
                                onClick={() => submitRaise(sc.amount)}
                                title={isLive ? undefined : betLabel(sc.amount)}
                                className="px-1.5 md:px-2.5 py-2 rounded-xl bg-[#222834] hover:bg-[#2d3545] border border-slate-700/60 text-[11px] font-semibold cursor-pointer text-center whitespace-nowrap"
                              >
                                {sc.label}
                              </button>
                            ))}
                          </div>
                        </div>
                        {showKeypad && (
                          <BetKeypad
                            value={raiseTo}
                            maxAmount={maxStackRaiseTo}
                            onChange={setRaiseTo}
                            onDone={() => setShowKeypad(false)}
                            label={toCall > 0 ? 'Raise to' : 'Bet amount'}
                          />
                        )}
                      </>
                    )}
                  </>
                ) : (() => {
                  const activePlayer = hand && hand.currentPlayer >= 0 ? hand.players[hand.currentPlayer] : null;
                  const nonFoldedCount = hand ? hand.players.filter((p) => p.status !== 'folded').length : 0;
                  const statusMessage = !hand
                    ? 'Dealing…'
                    : activePlayer
                      ? (activePlayer.seat === heroSeatNo ? 'You are acting…' : `${activePlayer.name} is acting…`)
                      : nonFoldedCount <= 1
                        ? 'Finishing hand…'
                        : allInSpot
                          ? (hand.street === 'river' ? 'All in — showdown…' : 'All in — dealing board…')
                          : hand.street === 'river'
                            ? 'Showdown…'
                            : 'Dealing next street…';
                  const canCheckFold = Boolean(hand && hand.phase === 'playing' && hand.currentPlayer >= 0 && hero?.status === 'active');
                  return (
                    <div className="flex flex-col items-center justify-center gap-2.5 py-2">
                      <div className="text-center text-xs text-slate-400">
                        {statusMessage}
                      </div>
                      {canCheckFold && (
                        <label title="Toggle Check / Fold (F)" className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#19202b] hover:bg-[#202938] border border-slate-700/80 text-xs font-semibold text-slate-200 cursor-pointer select-none transition-colors">
                          <input
                            type="checkbox"
                            data-testid="check-fold-checkbox"
                            checked={checkFold}
                            onChange={(e) => setCheckFold(e.target.checked)}
                            className="w-4 h-4 rounded accent-emerald-500 cursor-pointer"
                          />
                          <span>Check / Fold</span>
                        </label>
                      )}
                    </div>
                  );
                })())}
              </div>
            </div>
            </div>

            <aside className="hidden lg:flex w-60 xl:w-72 shrink-0 flex-col gap-2 min-h-0">
              <div className="bg-[#151921] border border-slate-800 rounded-2xl p-3 shadow-xl">
                <div className="text-[10px] uppercase tracking-widest font-bold text-slate-400 mb-2">Recent hands</div>
                {history.length === 0 ? (
                  <p className="text-[11px] text-slate-500">No hands played yet.</p>
                ) : (
                  <div className="space-y-1.5 max-h-[45vh] overflow-y-auto pr-1">
                    {history.slice(0, 12).map((h, i) => (
                      <div key={`${h.handNumber}-${i}`} className="rounded-lg bg-[#19202b] border border-slate-800 px-2 py-1.5">
                        <div className="flex items-center justify-between text-[10px] text-slate-500">
                          <span>#{h.handNumber}</span>
                          <span className="font-mono text-amber-300">{formatChips(h.maxWon, unit, hand?.bigBlind)}</span>
                        </div>
                        <div className="text-[11px] text-white font-semibold truncate">{h.winners.join(', ')}</div>
                        {h.board && <div className="text-[10px] font-mono text-slate-500 truncate">{h.board}</div>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="bg-[#151921] border border-slate-800 rounded-2xl p-3 shadow-xl text-[11px] text-slate-400 space-y-1">
                {isCashMode ? (
                  <>
                    <div className="flex justify-between"><span>Blinds</span><span className="font-mono text-slate-200">{levelLabel}</span></div>
                    <div className="flex justify-between"><span>Players seated</span><span className="font-mono text-slate-200">{game.seats.filter((x) => !x.eliminated).length}</span></div>
                    <div className="flex justify-between"><span>Total buy-in</span><span className="font-mono text-slate-200">{Number(game.heroBuyInTotal || 0).toLocaleString('en-US')}</span></div>
                    <div className="flex justify-between">
                      <span>Net P/L</span>
                      <span className={`font-mono font-bold ${heroNetCash >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                        {heroNetCash >= 0 ? '+' : '-'}{Math.abs(heroNetCash).toLocaleString('en-US')}
                      </span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex justify-between"><span>Level</span><span className="font-mono text-slate-200">{levelLabel}</span></div>
                    <div className="flex justify-between"><span>Hands this level</span><span className="font-mono text-slate-200">{game.handsThisLevel}/{game.handsTarget}</span></div>
                    <div className="flex justify-between"><span>Players left</span><span className="font-mono text-slate-200">{game.seats.filter((x) => !x.eliminated).length}</span></div>
                    <div className="flex justify-between"><span>Big blind ante</span><span className="font-mono text-slate-200">{formatChips(hand?.anteAmount || 0, unit, hand?.bigBlind)}</span></div>
                  </>
                )}
              </div>
            </aside>
          </div>
        )}
      </div>

      {showStats && !isLive && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setShowStats(false)}>
          <div data-testid="bot-stats-modal" className="bg-[#141922] border border-slate-800 rounded-2xl w-full max-w-2xl max-h-[85vh] overflow-y-auto p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-1">
              <h3 className="text-sm font-bold text-white">Bot stats</h3>
              <button type="button" onClick={() => setShowStats(false)} className="text-xs text-slate-400 hover:text-white cursor-pointer">Close</button>
            </div>
            <p className="text-[11px] text-slate-500 mb-3">250 simulated baseline hands per bot; pushed out after 600 played hands. Live tables hide these stats.</p>
            {!botStats?.rows?.length ? (
              <p className="text-xs text-slate-400">Simulating…</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-[10px] uppercase tracking-widest text-slate-500 border-b border-slate-800">
                      <th className="py-1.5 pr-2">Bot</th>
                      <th className="py-1.5 px-2">VPIP</th>
                      <th className="py-1.5 px-2">PFR</th>
                      <th className="py-1.5 px-2">3-bet</th>
                      <th className="py-1.5 px-2">ATS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {botStats.rows.map((r) => (
                      <tr key={r.seat} className="border-b border-slate-800/70">
                        <td className="py-1.5 pr-2">
                          <div className="text-white font-medium flex items-center gap-1.5">
                            {r.name}
                            {r.eliminated && <span className="text-[9px] px-1 rounded bg-rose-500/20 text-rose-300 font-bold">OUT</span>}
                          </div>
                          <div className="text-[10px] text-slate-500">{STYLE_SHORT[r.styleId] || findBotProfile(r.styleId)?.shortLabel || r.styleId}</div>
                        </td>
                        <td className="py-1.5 px-2 font-mono text-emerald-300">{r.stats?.vpip ?? '—'}{r.stats?.vpip != null ? '%' : ''}</td>
                        <td className="py-1.5 px-2 font-mono text-sky-300">{r.stats?.pfr ?? '—'}{r.stats?.pfr != null ? '%' : ''}</td>
                        <td className="py-1.5 px-2 font-mono text-amber-300">{r.stats?.threeBet ?? '—'}{r.stats?.threeBet != null ? '%' : ''}</td>
                        <td className="py-1.5 px-2 font-mono text-slate-300">{r.stats?.ats ?? '—'}{r.stats?.ats != null ? '%' : ''}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {showHistory && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setShowHistory(false)}>
          <div className="bg-[#141922] border border-slate-800 rounded-2xl w-full max-w-3xl max-h-[85vh] overflow-y-auto p-5 space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <h3 className="text-sm font-bold text-white">Hand History ({handRecords.length || history.length})</h3>
                <div className="flex items-center gap-1 bg-[#181d26] p-0.5 rounded-lg border border-slate-700">
                  {['chips', 'bb'].map((u) => (
                    <button
                      key={u}
                      type="button"
                      onClick={() => setUnit(u)}
                      className={`px-2 py-0.5 rounded-md text-[11px] font-bold cursor-pointer ${unit === u ? 'bg-amber-500 text-black' : 'text-slate-400 hover:text-white'}`}
                    >
                      {u === 'chips' ? 'Chips' : 'BB'}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={handleExportTxt}
                  disabled={handRecords.length === 0}
                  className="px-3 py-1.5 rounded-lg bg-slate-600 hover:bg-slate-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Download size={13} /> Export .txt
                </button>
                <button
                  type="button"
                  onClick={handleExportCSV}
                  disabled={handRecords.length === 0}
                  className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Download size={13} /> Export CSV
                </button>
                <button
                  onClick={handleExportXlsx}
                  disabled={handRecords.length === 0}
                  title="Download a formatted .xlsx (open in Google Sheets — no sign-in needed)"
                  className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 disabled:opacity-40 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors shadow"
                >
                  <FileSpreadsheet size={13} />
                  Export Excel (.xlsx)
                </button>
                <button
                  type="button"
                  onClick={handleExportSheets}
                  disabled={exporting || handRecords.length === 0}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  {exporting ? <Loader2 size={13} className="animate-spin" /> : <FileSpreadsheet size={13} />}
                  {exporting ? 'Exporting...' : 'Export to Google Sheets'}
                </button>
                <button type="button" onClick={() => setShowHistory(false)} className="text-xs text-slate-400 hover:text-white cursor-pointer ml-1">Close</button>
              </div>
            </div>
            {exportError && (
              <div className="text-xs text-rose-400 bg-rose-950/60 border border-rose-500/40 p-2.5 rounded-xl">
                {exportError}
              </div>
            )}
            {exportUrl && (
              <div className="p-2.5 bg-[#131c17] border border-emerald-500/50 rounded-xl flex items-center justify-between flex-wrap gap-2">
                <span className="text-xs text-emerald-300 font-medium">Exported to Google Sheets ({unit === 'bb' ? 'Big Blinds' : 'Chips'})!</span>
                <a
                  href={exportUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white"
                >
                  <ExternalLink size={12} /> Open in Google Sheets
                </a>
              </div>
            )}
            {handRecords.length === 0 && history.length === 0 ? (
              <p className="text-xs text-slate-500">No hands played yet.</p>
            ) : handRecords.length > 0 ? (
              <div className="space-y-3">
                {handRecords.map((h) => (
                  <HandHistoryCard key={h.id || h.handNumber} h={h} displayUnit={unit} isLive={isLive} />
                ))}
              </div>
            ) : (
              <div className="space-y-2">
                {history.map((h, i) => (
                  <div key={i} className="rounded-xl bg-[#19202b] border border-slate-800 px-3 py-2">
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>Hand #{h.handNumber} · {h.level}</span>
                      <span className="font-mono text-amber-300">{formatChips(h.pot, unit, hand?.bigBlind)}</span>
                    </div>
                    <div className="text-xs text-white font-semibold mt-0.5">{h.winners.join(', ')}</div>
                    {h.board && <div className="text-[11px] font-mono text-slate-500 mt-0.5">{h.board}</div>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {showSettings && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setShowSettings(false)}>
          <div className="bg-[#141922] border border-slate-800 rounded-2xl w-full max-w-sm max-h-[85vh] overflow-y-auto p-5 space-y-4" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-sm font-bold text-white">Settings</h3>
            <div>
              <div className="text-[10px] uppercase tracking-widest font-bold text-slate-400 mb-2">Session name</div>
              <input
                type="text"
                value={setup?.sessionName || ''}
                onChange={(e) => {
                  const val = e.target.value;
                  setSetup((s) => ({ ...s, sessionName: val }));
                  setGame((g) => (g ? { ...g, sessionName: val } : g));
                }}
                placeholder="Session name"
                className="w-full bg-[#19202b] border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-widest font-bold text-slate-400 mb-2">Show stack in</div>
              <div className="grid grid-cols-2 gap-2">
                {['chips', 'bb'].map((u) => (
                  <button key={u} type="button" onClick={() => setUnit(u)} className={`px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${unit === u ? 'bg-emerald-600/20 border-emerald-500 text-emerald-200' : 'bg-[#19202b] border-slate-700 text-slate-300'}`}>
                    {u === 'chips' ? 'Chips' : 'Big blinds'}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-widest font-bold text-slate-400 mb-2">Deck colors</div>
              <div className="grid grid-cols-2 gap-2">
                {[2, 4].map((n) => (
                  <button key={n} type="button" onClick={() => setFourColor(n === 4)} className={`px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${(n === 4) === fourColor ? 'bg-emerald-600/20 border-emerald-500 text-emerald-200' : 'bg-[#19202b] border-slate-700 text-slate-300'}`}>
                    {n} color
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-widest font-bold text-slate-400 mb-2">Table felt color</div>
              <TableThemePicker
                variant="grid"
                value={tableAppearance.tableTheme}
                onChange={(id) => updateTableAppearance({ tableTheme: id })}
              />
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-widest font-bold text-slate-400 mb-2">Bot playstyles</div>
              <button type="button" onClick={() => setShowStyle((v) => !v)} className={`w-full px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${showStyle ? 'bg-emerald-600/20 border-emerald-500 text-emerald-200' : 'bg-[#19202b] border-slate-700 text-slate-300'}`}>
                {showStyle ? 'Shown under each name' : 'Hidden'}
              </button>
            </div>
            <button type="button" onClick={() => setShowSettings(false)} className="w-full py-2 rounded-xl bg-[#222834] hover:bg-[#2d3545] text-xs font-semibold cursor-pointer">Done</button>
          </div>
        </div>
      )}

      {showStructure && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setShowStructure(false)}>
          <div className="bg-[#141922] border border-slate-800 rounded-2xl w-full max-w-md max-h-[80vh] overflow-y-auto p-5 space-y-3" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-sm font-bold text-white">{isCashMode ? 'Cash game rules' : 'Structure setup'}</h3>
            {isCashMode ? (
              <div className="space-y-2 text-xs text-slate-300">
                <div className="flex justify-between"><span>Blinds (flat)</span><span className="font-mono text-amber-300">{levelLabel}</span></div>
                <div className="flex justify-between"><span>Straddle</span><span className="text-slate-100">{game?.allowStraddle ? (game?.allowRestraddle ? 'On (re-straddles allowed)' : 'On (single)') : 'Off'}</span></div>
                <div className="flex justify-between"><span>Run it 2× / 3×</span><span className="text-slate-100">{game?.allowRunItTwice ? 'Allowed' : 'Off'}</span></div>
                <div className="flex justify-between"><span>7-2 game</span><span className="text-slate-100">{game?.sideGames?.sevenTwo ? `On (${game.sideGames.sevenTwoAmount}/player)` : 'Off'}</span></div>
                <div className="flex justify-between"><span>Nit game</span><span className="text-slate-100">{game?.sideGames?.nit ? `On (${game.sideGames.nitAmount}/player)` : 'Off'}</span></div>
                <div className="flex justify-between"><span>Bomb pot</span><span className="text-slate-100">{game?.sideGames?.bombPot ? `On (${game.sideGames.bombPotCost} every ${game.sideGames.bombPotEvery} hands)` : 'Off'}</span></div>
                <p className="text-[11px] text-slate-500 pt-1">Bots buy in between 200–1,000 bb and cannot rathole if they return after leaving.</p>
              </div>
            ) : (
              <>
                <div className="text-[10px] uppercase tracking-widest font-bold text-slate-400">Speed</div>
                <div className="grid grid-cols-2 gap-2">
                  {BOT_SPEEDS.map((sp) => (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => {
                        setSetup((s) => ({ ...s, speed: sp.id }));
                        setGame((g) => (g ? { ...g, speed: sp.id, handsTarget: handsPerLevel(sp.id, g.seats.filter((s) => !s.eliminated).length) } : g));
                      }}
                      className={`px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${setup?.speed === sp.id ? 'bg-emerald-600/20 border-emerald-500 text-emerald-200' : 'bg-[#19202b] border-slate-700 text-slate-300'}`}
                    >
                      {sp.label}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-slate-500">Every level antes one big blind (BBA). Hands per level are recalculated when a level changes.</p>
                <div className="space-y-1">
                  {levels.map((l, i) => (
                    <div key={i} className={`flex items-center justify-between text-[11px] px-2 py-1 rounded ${game?.levelIndex === i ? 'bg-emerald-900/40 text-emerald-200' : 'text-slate-400'}`}>
                      <span>Level {i + 1}</span>
                      <span className="font-mono">{l.sb.toLocaleString('en-US')}/{l.bb.toLocaleString('en-US')} ({l.ante.toLocaleString('en-US')})</span>
                    </div>
                  ))}
                </div>
                <div className="pt-2 border-t border-slate-800 space-y-1">
                  <div className="text-[10px] uppercase tracking-widest font-bold text-slate-400">Payouts</div>
                  {(game?.payoutStructure || setup?.payoutStructure || defaultTournamentPayouts(game?.seats?.length || 6)).map((pct, i) => (
                    <div key={i} className="flex justify-between text-[11px] px-2 py-0.5 text-slate-300">
                      <span>{payoutOrdinal(i + 1)}</span>
                      <span className="font-mono text-amber-300">{pct}%</span>
                    </div>
                  ))}
                </div>
              </>
            )}
            <button type="button" onClick={() => setShowStructure(false)} className="w-full py-2 rounded-xl bg-[#222834] hover:bg-[#2d3545] text-xs font-semibold cursor-pointer">Done</button>
          </div>
        </div>
      )}

      {showLevels && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setShowLevels(false)}>
          <div className="bg-[#141922] border border-slate-800 rounded-2xl w-full max-w-sm max-h-[80vh] overflow-y-auto p-5 space-y-2" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-sm font-bold text-white mb-1">Set level</h3>
            {levels.map((l, i) => (
              <button
                key={i}
                type="button"
                onClick={() => {
                  setGame((g) => ({ ...g, levelIndex: i, handsThisLevel: 0, handsTarget: handsPerLevel(g.speed, g.seats.filter((s) => !s.eliminated).length) }));
                  setLevelSeconds(0);
                  setShowLevels(false);
                }}
                className={`w-full flex items-center justify-between text-xs px-3 py-2 rounded-xl border cursor-pointer ${game?.levelIndex === i ? 'border-emerald-500 bg-emerald-600/20 text-emerald-200' : 'border-slate-700 bg-[#19202b] text-slate-300 hover:border-slate-500'}`}
              >
                <span>Level {i + 1}</span>
                <span className="font-mono">{l.sb.toLocaleString('en-US')}/{l.bb.toLocaleString('en-US')} ({l.ante.toLocaleString('en-US')})</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {showEnd && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setShowEnd(false)}>
          <div className="bg-[#141922] border border-slate-800 rounded-2xl w-full max-w-sm p-5 space-y-4 text-center" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-sm font-bold text-white">Leave or end session?</h3>
            <p className="text-xs text-slate-400">
              Save as in-progress to resume later from Bot Games, or end it now to finalize your stats and hand history.
            </p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => { setShowEnd(false); persistSession(null); navigate('/'); }}
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-black text-white cursor-pointer"
              >
                Save as in-progress &amp; exit
              </button>
              <button
                type="button"
                onClick={() => { setShowEnd(false); persistSession('ended'); navigate('/'); }}
                className="w-full py-2.5 rounded-xl bg-rose-700 hover:bg-rose-600 text-xs font-black text-white cursor-pointer"
              >
                End &amp; complete session
              </button>
              <button
                type="button"
                onClick={() => setShowEnd(false)}
                className="w-full py-2 rounded-xl bg-[#222834] hover:bg-[#2d3545] text-xs font-semibold text-slate-200 cursor-pointer"
              >
                Keep playing
              </button>
            </div>
          </div>
        </div>
      )}
      {cashRebuyOpen && isCashMode && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#141922] border border-slate-800 rounded-2xl w-full max-w-sm p-5 space-y-4 text-center">
            <h3 className="text-base font-black text-white">Out of chips</h3>
            <p className="text-xs text-slate-400">
              Rebuy to keep playing at {levelLabel} or cash out and end the session.
            </p>
            <div className="space-y-2 text-left">
              <div className="flex justify-between text-xs">
                <span className="text-slate-400 font-semibold">Rebuy amount</span>
                <span className="font-mono text-emerald-300">{cashRebuyBb} bb ({Math.round(cashRebuyBb * (Number(game?.cashBb) || 2)).toLocaleString('en-US')})</span>
              </div>
              <input
                type="range"
                min={100}
                max={1000}
                step={10}
                value={cashRebuyBb}
                onChange={(e) => setCashRebuyBb(Number(e.target.value))}
                className="w-full accent-emerald-500"
              />
              <div className="flex flex-wrap gap-1.5">
                {CASH_STACK_PRESETS.map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setCashRebuyBb(v)}
                    className={`px-2 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${cashRebuyBb === v ? 'bg-emerald-600/20 border-emerald-500 text-emerald-200' : 'bg-[#1d2430] border-slate-700/60 text-slate-300'}`}
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={handleConfirmCashRebuy}
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-black text-white cursor-pointer"
              >
                Rebuy {cashRebuyBb} bb
              </button>
              <button
                type="button"
                onClick={() => { setCashRebuyOpen(false); persistSession('ended'); navigate('/'); }}
                className="w-full py-2.5 rounded-xl bg-rose-700 hover:bg-rose-600 text-xs font-black text-white cursor-pointer"
              >
                Cash out &amp; end session
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
