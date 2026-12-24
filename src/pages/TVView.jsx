import React, { useState, useEffect, useMemo } from 'react';
import { subscribeLive, readLive, getShareCode } from '@/lib/liveSync';
import { useTheme } from '@/lib/ThemeContext';
import {
  money,
  formatPotAmount,
  formatSidePotAmount,
  getMultipleBoardWinPercentages,
  formatBlinds,
  formatPlayerTagAmount,
  formatBetAmount,
  VARIANTS,
  GAME_TYPES,
  STREET_LABEL,
  SUIT_SYMBOL,
  rankDisplay,
  variantMeta,
  isAllInSituation,
  isAllInShowdown,
  positionForSeat,
  hasSoleDeepestStack,
  bettingFrozen,
  positions,
  getLastActionPlayerName,
  getLastAggressivePlayerName,
  getDisplayLastAction,
  getDisplayStreetBet,
  potTotal as getContestedPotTotal,
  computePots,
  bbaPotOpts,
  isNoBoardVariant,
  isIndianPokerVariant,
  indianPokerRankDisplay,
} from '@/lib/poker';
import { getTableTheme, deckSuitColorClass, loadTableAppearance } from '@/lib/tableAppearance';
import { levelTimerState, formatTimer, scheduledLevelNumber } from '@/lib/levelTimer';
import { Maximize2, Minimize2, Tv } from 'lucide-react';
import TournamentClockView from '@/components/poker/TournamentClockView';
import PokerTable from '@/components/poker/PokerTable';
import BroadcastEquityBar from '@/components/poker/BroadcastEquityBar';
import { computeBroadcastEquity } from '@/lib/broadcastEquity';
import { useMTT } from '@/lib/mttStore';

function raiseLabelLocal(level) {
  if (!level || level <= 1) return 'Bet';
  if (level === 2) return 'Raise';
  return `${level}-bet`;
}

function BroadcastCard({
  card,
  suitColors = 2,
  deckStyle = 'classic',
  themeObj = null,
  size = 'md',
  placeholderLabel = null,
  hand = null,
}) {
  const sizeCls =
    size === 'lg'
      ? 'w-11 h-16 sm:w-12 sm:h-[68px] lg:w-14 lg:h-20'
      : size === 'sm'
      ? 'w-7 h-10 sm:w-8 sm:h-11'
      : 'w-9 h-12 sm:w-10 sm:h-14';

  if (!card) {
    return (
      <div
        className={`${sizeCls} rounded-md border border-dashed border-white/15 bg-black/25 flex items-center justify-center shrink-0 select-none`}
      >
        {placeholderLabel && (
          <span className="text-[10px] font-bold tracking-wider uppercase text-white/25">
            {placeholderLabel}
          </span>
        )}
      </div>
    );
  }

  if (card.hidden) {
    return (
      <div
        className={`${sizeCls} rounded-md border flex items-center justify-center shadow-lg shrink-0 select-none`}
        style={{
          background: themeObj?.cardBackBg || 'repeating-linear-gradient(45deg, #243026 0px, #243026 4px, #314234 4px, #314234 8px)',
          borderColor: themeObj?.cardBackBorder || '#55705a',
        }}
      >
        <span
          className="text-sm font-bold opacity-90"
          style={{ color: themeObj?.cardBackGlyph || '#99c79f' }}
        >
          ♦
        </span>
      </div>
    );
  }

  const suitColor = card.suit
    ? deckSuitColorClass(card.suit, suitColors, deckStyle)
    : (deckStyle === 'dark' ? 'text-slate-100' : 'text-slate-900');
  const faceCls =
    deckStyle === 'dark'
      ? 'deck-dark-card bg-gradient-to-b from-[#232730] to-[#15181e] border border-slate-600/80 shadow-xl'
      : 'bg-gradient-to-b from-white to-slate-100 border border-slate-300 shadow-lg';

  const rankCls =
    deckStyle === 'jumbo'
      ? size === 'lg'
        ? 'text-lg sm:text-xl lg:text-2xl font-black tracking-tighter leading-none'
        : 'text-sm sm:text-base font-black tracking-tighter leading-none'
      : size === 'lg'
      ? 'text-base sm:text-lg lg:text-xl font-black leading-none'
      : 'text-xs sm:text-sm font-black leading-none';

  const suitCls =
    deckStyle === 'jumbo'
      ? size === 'lg'
        ? 'text-base sm:text-lg leading-none -mt-0.5'
        : 'text-xs sm:text-sm leading-none -mt-0.5'
      : size === 'lg'
      ? 'text-sm sm:text-base leading-none'
      : 'text-xs sm:text-sm leading-none';

  const rankLabel = hand ? indianPokerRankDisplay(card.rank, hand) : rankDisplay(card.rank);
  return (
    <div
      className={`${sizeCls} rounded-md flex flex-col items-center justify-center leading-none select-none px-1 shrink-0 ${faceCls} ${suitColor}`}
    >
      <span className={rankCls}>{rankLabel}</span>
      {card.suit ? <span className={`${suitCls} suit-glyph`}>{SUIT_SYMBOL[card.suit]}</span> : null}
    </div>
  );
}

function getPlayerEquity(equity, p, hand, holeCards) {
  if (p.status === 'folded') return null;

  const isTriple = (Number(hand?.bombBoards) >= 3) || (hand?.boardC && hand?.boardC.length > 0) || (Number(hand?.runTimes) >= 3);
  const isMultipleBoards = Boolean(hand?.doubleBoard || isTriple || (Number(hand?.runTimes) >= 2));

  if (isMultipleBoards && hand && holeCards) {
    const multiPct = getMultipleBoardWinPercentages(hand, holeCards);
    if (multiPct && multiPct[p.id] != null) {
      const val = multiPct[p.id];
      if (val >= 99.9) return '100%';
      if (val <= 0.05 && val > 0) return '<1%';
      if (Math.round(val) === 33) return '33%';
      if (Math.round(val) === 67 || Math.round(val) === 66) return '67%';
      if (Math.round(val) === 50) return '50%';
      return `${Math.round(val)}%`;
    }
  }

  if (!equity) return null;
  const val = equity.byId ? (equity.byId[p.id] ?? equity.byId[p.seat]) : (equity[p.id] ?? equity[p.seat]);
  if (val == null) return null;
  const num = Number(val);
  if (isNaN(num)) return null;
  const pct = num <= 1 ? (num * 100) : num;
  if (isMultipleBoards) {
    if (pct >= 99.9) return '100%';
    if (pct <= 0.05 && pct > 0) return '<1%';
    if (Math.round(pct) === 33) return '33%';
    if (Math.round(pct) === 67 || Math.round(pct) === 66) return '67%';
    if (Math.round(pct) === 50) return '50%';
    return `${Math.round(pct)}%`;
  }
  const tieRaw = equity.tieById ? (equity.tieById[p.id] ?? equity.tieById[p.seat]) : null;
  const tieNum = tieRaw != null && !isNaN(Number(tieRaw)) ? (Number(tieRaw) <= 1 && Number(tieRaw) > 0 ? Number(tieRaw) * 100 : Number(tieRaw)) : null;
  const splitRaw = equity.split != null && !isNaN(Number(equity.split)) ? Number(equity.split) : null;
  const splitPct = splitRaw != null ? (splitRaw <= 1 && splitRaw > 0 ? splitRaw * 100 : splitRaw) : null;
  if (pct <= 0.05 && ((tieNum != null && tieNum >= 99.9) || (splitPct != null && splitPct >= 99.9))) {
    return 'S';
  }
  return `${Math.round(pct)}%`;
}

function getBroadcastActionText(p, isTurn, hand, cur, isSoleDeepest, actionEnded, viewOption = 'grid', lastActionPlayerName = null, activeUnit = 'chips', hideAmounts = false) {
  if (p.status === 'folded') return 'FOLDED';

  const la = getDisplayLastAction(hand, p, { hideAmounts });
  const allin = p.status === 'allin' || p.stack <= 0 || la?.type === 'allin';
  const hasEffectiveType = Boolean(!hideAmounts && la && (la.type === 'call' || la.type === 'bet' || la.type === 'raise'));
  if (actionEnded && isSoleDeepest && (!la || la.type === 'allin')) {
    return '';
  }
  if (allin && !hasEffectiveType) {
    const amt = la?.amount || (hideAmounts ? p.currentBet : getDisplayStreetBet(hand, p));
    return amt ? `ALL IN FOR ${formatBetAmount(amt, cur, hand, activeUnit)}` : 'ALL-IN';
  }

  if (viewOption === 'last_action' || viewOption === 'last_only' || viewOption === 'last_aggressive') {
    if (!lastActionPlayerName || p.name !== lastActionPlayerName) {
      return '';
    }
  }

  if (isTurn) {
    const toCall = Math.max(0, (hand.currentBet || 0) - (p.currentBet || 0));
    if (toCall > 0) {
      return `${formatBetAmount(toCall, cur, hand, activeUnit)} TO CALL`;
    }
    return 'TO ACT';
  }

  if (la) {
    if (la.displaySuppressed) return '';
    if (la.type === 'check') return 'CHECK';
    if (la.type === 'fold') return 'FOLDED';
    if (la.type === 'call') {
      const cVal = Number(la.callAmount != null ? la.callAmount : la.amount) || 0;
      if (!hideAmounts && cVal <= 0) return '';
      return `CALL ${formatBetAmount(la.callAmount != null ? la.callAmount : la.amount, cur, hand, activeUnit)}`;
    }
    if (la.type === 'bet' || la.type === 'raise') {
      const aVal = Number(la.amount) || 0;
      if (!hideAmounts && aVal <= 0) return '';
      const lbl = (la.action || raiseLabelLocal(la.raiseLevel)).toUpperCase();
      return `${lbl} ${formatBetAmount(la.amount, cur, hand, activeUnit)}`;
    }
    if (la.type === 'sb' || la.type === 'bb' || la.type === '3b' || la.type === '4b') {
      return `${la.type.toUpperCase()} ${formatBetAmount(la.amount, cur, hand, activeUnit)}`;
    }
    if (la.type === 'btn_blind') {
      return `BTN BLIND ${formatBetAmount(la.amount, cur, hand, activeUnit)}`;
    }
    if (la.type === 'straddle') {
      if (!hideAmounts && !(Number(la.amount) > 0)) return '';
      return `STRADDLE ${formatBetAmount(la.amount, cur, hand, activeUnit)}`;
    }
    if (la.type === 'kill') {
      if (!hideAmounts && !(Number(la.amount) > 0)) return '';
      return `KILL ${formatBetAmount(la.amount, cur, hand, activeUnit)}`;
    }
  }

  const dispBet = hideAmounts ? (p.currentBet || 0) : getDisplayStreetBet(hand, p);
  if (dispBet > 0 && viewOption !== 'last_action' && viewOption !== 'last_aggressive') {
    return `POSTED ${formatBetAmount(dispBet, cur, hand, activeUnit)}`;
  }

  return '';
}

function BoardStrip({ cards = [], slots = 5, suitColors, deckStyle, themeObj, size = 'lg', label = null, labelColor = 'text-slate-300' }) {
  const placeholders = ['F', 'F', 'F', 'T', 'R'];
  const count = Math.max(slots, cards.length);
  return (
    <div className="flex items-center justify-center gap-1.5 sm:gap-2 flex-wrap">
      {label && (
        <span className={`text-[11px] font-bold uppercase tracking-wider mr-1 ${labelColor}`}>
          {label}
        </span>
      )}
      {Array.from({ length: count }).map((_, i) => (
        <BroadcastCard
          key={i}
          card={cards[i] || null}
          suitColors={suitColors}
          deckStyle={deckStyle}
          themeObj={themeObj}
          size={size}
          placeholderLabel={placeholders[i] || null}
        />
      ))}
    </div>
  );
}

export default function TVView() {
  const shareCodeFromUrl = useMemo(() => {
    try {
      const code = new URLSearchParams(window.location.search).get('code');
      return code || getShareCode() || null;
    } catch {
      return getShareCode() || null;
    }
  }, []);

  const [liveState, setLiveState] = useState(() => readLive());
  const localMTT = useMTT();
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [viewOption, setViewOption] = useState('grid'); // 'grid' | 'last_action' | 'last_aggressive' | 'table'
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const unsub = subscribeLive((state) => {
      if (state) setLiveState(state);
    }, shareCodeFromUrl);
    return unsub;
  }, [shareCodeFromUrl]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen().then(() => setIsFullscreen(false)).catch(() => {});
    }
  };

  const fallbackAppearance = useMemo(() => loadTableAppearance(), []);
  const tableTheme = liveState?.tableTheme || fallbackAppearance.tableTheme || 'midnight';
  const deckStyle = liveState?.deckStyle || fallbackAppearance.deckStyle || 'classic';
  const tableAnimations = liveState?.tableAnimations || fallbackAppearance.tableAnimations || 'smooth';
  const { isLight } = useTheme();
  const themeObj = useMemo(() => getTableTheme(tableTheme, isLight), [tableTheme, isLight]);

  const director = liveState?.director?.active ? liveState.director : (localMTT?.active ? localMTT : null);
  const hand = liveState?.hand;
  const holeCards = liveState?.holeCards || liveState?._holeCards || {};
  const equity = liveState?.equity || null;
  const config = liveState?.config;
  const gameOver = liveState?.gameOver;
  const isTournament = hand?.mode === 'tournament' || config?.mode === 'tournament';
  const cur = isTournament ? '' : (hand?.currency || '$');
  const hideAmounts = !!liveState?.hideAmounts;
  const showPosition = liveState?.showPosition !== false;
  const suitColors = liveState?.suitColors || 2;
  const actionDisplayMode = liveState?.actionDisplayMode || 'all';
  const activeUnit = liveState?.displayUnit || hand?.displayUnit || 'chips';
  const stackCurrency = cur;

  const n = hand?.players?.length || 0;
  const buttonIdx = hand?.players ? hand.players.findIndex((p) => p.seat === hand.buttonSeat) : -1;

  const orderedPlayers = useMemo(() => {
    if (!hand?.players || hand.players.length === 0) return [];
    return hand.players.map((p, originalIdx) => {
      const offset = (originalIdx - buttonIdx + n) % n;
      const posRank = offset === 0 ? n : offset;
      const posLabel = positionForSeat(n, buttonIdx, originalIdx, hand?.variant) || '';
      return { p, originalIdx, posRank, posLabel };
    }).sort((a, b) => a.posRank - b.posRank);
  }, [hand?.players, hand?.variant, buttonIdx, n]);

  const playerWinnings = useMemo(() => {
    if (!hand || hand.phase !== 'awarded' || !hand.pots) return {};
    const wins = {};
    (hand.pots || []).forEach((pot) => {
      (pot.winners || []).forEach((w) => {
        const pid = typeof w === 'object' ? w.playerId : w;
        const amt = typeof w === 'object' ? (w.amount || 0) : (pot.amount / (pot.winners.length || 1));
        wins[pid] = (wins[pid] || 0) + amt;
      });
    });
    return wins;
  }, [hand]);

  const equityCacheKey = useMemo(() => {
    if (!hand) return '';
    const boardKey = (hand.communityCards || []).map((c) => (c && !c.hidden ? `${c.rank}${c.suit}` : '?')).join('');
    const holeKey = (hand.players || [])
      .map((p) => `${p.id}:${p.status}:${(holeCards?.[p.id] ?? holeCards?.[String(p.id)] ?? []).map((c) => (c && !c.hidden ? `${c.rank}${c.suit}` : '?')).join('')}`)
      .join('|');
    return `${hand.handNumber || 0}:${hand.variant || 'nlh'}:${hand.phase}:${hand.currentPlayer}:${hand.currentBet || 0}:${boardKey}:${holeKey}`;
  }, [hand, holeCards]);

  const broadcastEquity = useMemo(() => {
    if (!hand || hand.phase === 'awarded') return null;
    return computeBroadcastEquity({
      hand,
      holeCards,
      incomingEquity: equity,
      iterations: 3500,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [equityCacheKey, equity]);

  const effectiveEquity = useMemo(() => {
    if (broadcastEquity?.byId && Object.keys(broadcastEquity.byId).length >= 2) {
      return { byId: broadcastEquity.byId, tieById: broadcastEquity.tieById, split: broadcastEquity.splitPct };
    }
    return equity;
  }, [broadcastEquity, equity]);

  if (director) {
    return (
      <div className="relative min-h-screen bg-[#0a0a12]">
        <TournamentClockView directorState={director} isTV={true} />
        <button
          onClick={toggleFullscreen}
          className="fixed top-4 right-4 p-2.5 rounded-xl bg-slate-900/80 hover:bg-slate-800 text-slate-400 hover:text-white border border-slate-800 transition-colors cursor-pointer z-50 shadow-lg"
          title="Toggle Fullscreen"
        >
          {isFullscreen ? <Minimize2 size={20} /> : <Maximize2 size={20} />}
        </button>
      </div>
    );
  }

  const nonFoldedTV = (hand?.players || []).filter((p) => p.status !== 'folded');
  const inAllIn = Boolean(
    hand && nonFoldedTV.length >= 2 && (
      isAllInShowdown(hand) ||
      isAllInSituation(hand, holeCards) ||
      nonFoldedTV.some((p) => p.status === 'allin' || p.stack <= 0 || p.lastAction?.type === 'allin')
    )
  );

  if (!hand && !gameOver) {
    return (
      <div className="min-h-screen bg-[#07090b] text-white flex items-center justify-center p-4">
        <div
          className="w-full max-w-[1440px] lg:aspect-video rounded-2xl border flex flex-col items-center justify-center p-8 text-center shadow-2xl"
          style={{
            background: themeObj.outerBg,
            borderColor: themeObj.railBorder,
            boxShadow: themeObj.railShadow,
          }}
        >
          <div className="w-16 h-16 rounded-2xl bg-black/40 border border-white/10 flex items-center justify-center mb-4">
            <Tv size={32} className="text-emerald-400" />
          </div>
          <h1 className="text-2xl font-bold mb-2">Poker TV Display Ready</h1>
          <p className="text-slate-300 max-w-md text-sm">
            Waiting for active game broadcast. Start or resume a session from Action Tracker to mirror the table and board here.
          </p>
          <div className="mt-4 font-mono text-xs text-slate-400 bg-black/35 px-3 py-1.5 rounded-lg border border-white/10">
            Session Code: {shareCodeFromUrl || 'local'}
          </div>
        </div>
      </div>
    );
  }

  if (gameOver) {
    const isCashGameOver = gameOver?.mode === 'cash' || config?.mode === 'cash';
    return (
      <div className="min-h-screen bg-[#07090b] text-white flex items-center justify-center p-4">
        <div
          className="w-full max-w-[1440px] lg:aspect-video rounded-2xl border flex flex-col items-center justify-center p-8 text-center shadow-2xl"
          style={{
            background: themeObj.outerBg,
            borderColor: themeObj.railBorder,
            boxShadow: themeObj.railShadow,
          }}
        >
          <div className="text-emerald-400 text-4xl sm:text-5xl font-black mb-4 tracking-wider uppercase">
            {isCashGameOver ? 'Game Over' : 'Tournament Champion'}
          </div>
          <div className="text-5xl sm:text-6xl font-extrabold text-white mb-6">
            {gameOver.name || 'Player'}
          </div>
          <div className="text-slate-300 text-lg">
            {isCashGameOver ? 'Session complete!' : 'Congratulations to the winner!'}
          </div>
        </div>
      </div>
    );
  }

  const timer = levelTimerState(hand, now);
  const totalPot = hand.players ? getContestedPotTotal(hand) : 0;
  const activeTVCount = nonFoldedTV.filter((p) => p.status === 'active').length;
  const hasAllInTV = nonFoldedTV.some((p) => p.status === 'allin' || p.stack <= 0);
  const livePotsTV = hand.phase !== 'awarded' && hasAllInTV && hand.players
    ? computePots(hand.players, bbaPotOpts(hand))
    : [];
  const liveSideTV = livePotsTV.slice(1).filter((pt) => (pt.eligible?.length || 0) >= 2);
  const showBreakdownTV = hand.phase !== 'playing' || (activeTVCount <= 1 && hand.currentPlayer === -1) || bettingFrozen(hand) || liveSideTV.length > 0;
  const rawPotsTV =
    hand.phase === 'awarded' && hand.pots?.length
      ? hand.pots
      : showBreakdownTV && hand.players
      ? (livePotsTV.length > 0 ? livePotsTV : computePots(hand.players, bbaPotOpts(hand)))
      : [];
  const mainPot = rawPotsTV.length > 0 ? (rawPotsTV[0]?.amount ?? 0) : totalPot;
  const sidePotsTV =
    rawPotsTV.length > 1
      ? rawPotsTV
          .slice(1)
          .filter((pt) => (pt.eligible?.length || 0) >= 2)
          .sort((a, b) => (b.eligible?.length || 0) - (a.eligible?.length || 0))
      : [];
  const actionEnded = bettingFrozen(hand) || hand.phase === 'ended' || hand.phase === 'awarded';
  const noBoardGame = isNoBoardVariant(hand.variant);
  const isIndianPoker = isIndianPokerVariant(hand.variant);

  const boardAAll = (hand.communityCards || []).filter(Boolean);
  const boardBAll = (hand.boardB || []).filter(Boolean);
  const boardCAll = (hand.boardC || []).filter(Boolean);
  const isTriple = boardCAll.length > 0 || Number(hand.bombBoards) >= 3 || Number(hand.runTimes) >= 3;
  const isDouble = !isTriple && (boardBAll.length > 0 || hand.doubleBoard || Number(hand.runTimes) >= 2);
  const numBoards = isTriple ? 3 : isDouble ? 2 : 1;

  const showAllInView = !isIndianPoker && actionEnded && inAllIn;
  const broadcastPlayers = orderedPlayers.filter(
    ({ p }) => !inAllIn || (p.status !== 'folded' && p.status !== 'eliminated' && p.status !== 'out')
  );
  const gridColsClass =
    broadcastPlayers.length <= 2
      ? 'grid-cols-1 sm:grid-cols-2 max-w-4xl'
      : broadcastPlayers.length <= 4
      ? 'grid-cols-1 sm:grid-cols-2 max-w-5xl'
      : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 max-w-6xl';

  return (
    <div className="min-h-screen bg-[#07090b] text-white flex items-center justify-center p-2 sm:p-4 select-none overflow-x-hidden">
      {/* 16:9 Widescreen Broadcast Frame synced to the table theme */}
      <div
        className="w-full max-w-[1600px] lg:aspect-video lg:max-h-[calc(100vh-1.5rem)] rounded-2xl border flex flex-col overflow-hidden relative"
        style={{
          background: themeObj.outerBg,
          borderColor: themeObj.railBorder,
          boxShadow: themeObj.railShadow,
        }}
      >
        {/* Subtle felt glow layer */}
        <div
          className="pointer-events-none absolute inset-3 rounded-[28px] border"
          style={{
            background: themeObj.innerFelt,
            borderColor: themeObj.innerBorder,
          }}
        />

        {/* Content layer */}
        <div className="relative z-10 flex flex-col flex-1 min-h-0 p-3 sm:p-5">
          {/* Top Broadcast Header */}
          <div className="flex flex-wrap items-center justify-between border-b border-white/10 pb-2.5 mb-3 gap-2.5 shrink-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-2">
                <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-[10px] font-black tracking-wider text-emerald-300 uppercase">
                  Live
                </span>
                <span className="text-base sm:text-xl font-black tracking-tight text-white font-mono tabular-nums">
                  HAND #{hand.handNumber}
                </span>
              </div>
              <span className="text-white/25">|</span>
              <span className="text-slate-100 font-bold text-sm sm:text-base">
                {VARIANTS[hand.variant]?.label || "Hold'em"} ({GAME_TYPES[hand.gameType] || 'NL'})
              </span>
              {hand.blindSchedule?.length > 0 && (
                <span className="bg-black/40 border border-white/15 text-emerald-300 text-xs px-2.5 py-0.5 rounded-md font-bold tabular-nums">
                  Lvl {scheduledLevelNumber(hand)}
                </span>
              )}
              <span className="text-white/25">|</span>
              <div className="flex items-center gap-1.5">
                <span className="text-xs uppercase font-bold text-slate-300/80">Blinds</span>
                <span className="text-sm sm:text-base font-extrabold text-white font-mono tabular-nums">
                  {formatBlinds(hand)}
                </span>
              </div>
              <span className="text-white/25 hidden sm:inline">|</span>
              <div className="flex items-center gap-1.5">
                <span className="text-xs uppercase font-bold text-slate-300/80">{isIndianPoker ? 'Round' : 'Street'}</span>
                <span className="text-sm sm:text-base font-extrabold text-amber-300 uppercase">
                  {isIndianPoker ? 'Forehead Betting' : (STREET_LABEL[hand.street] || 'Preflop')}
                </span>
              </div>
            </div>

            {/* Right Controls: View Modes, Clock, Fullscreen */}
            <div className="flex flex-wrap items-center gap-2 ml-auto">
              <div className="flex items-center gap-1 bg-black/45 border border-white/15 p-1 rounded-xl">
                {[
                  { id: 'grid', label: 'Broadcast Grid' },
                  { id: 'last_action', label: 'Last Action' },
                  { id: 'last_aggressive', label: 'Last Aggressive' },
                  { id: 'table', label: 'Table View' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setViewOption(opt.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      viewOption === opt.id
                        ? 'bg-emerald-600 text-white shadow'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {timer.active && (
                <div className="flex items-center gap-2.5 bg-black/45 border border-white/15 px-3 py-1 rounded-xl">
                  <span className={`font-mono text-lg sm:text-xl font-black tabular-nums ${timer.expired ? 'text-rose-400' : 'text-amber-300'}`}>
                    {formatTimer(timer)}
                  </span>
                  <div className="flex flex-col text-left leading-tight border-l border-white/15 pl-2">
                    <span className="text-[11px] font-bold text-white uppercase tracking-wide">
                      {timer.phase === 'break' || hand?.inBreak ? 'Break' : `Level ${scheduledLevelNumber(hand)}`}
                    </span>
                    <span className="text-[11px] font-mono text-emerald-300 font-semibold tabular-nums">
                      {formatBlinds(hand)}
                    </span>
                  </div>
                </div>
              )}

              <button
                onClick={toggleFullscreen}
                className="p-2 rounded-xl bg-black/45 hover:bg-black/65 text-slate-200 border border-white/15 cursor-pointer"
                title="Toggle Fullscreen"
              >
                {isFullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
              </button>
            </div>
          </div>

          {/* Main 16:9 Stage */}
          <div className="flex-1 min-h-0 flex flex-col justify-center gap-3 overflow-y-auto">
            {viewOption === 'table' ? (
              <div className="w-full max-w-5xl mx-auto my-auto">
                <PokerTable
                  hand={{ ...hand, displayUnit: activeUnit }}
                  holeCards={holeCards}
                  equity={effectiveEquity}
                  sidePots={sidePotsTV}
                  pot={mainPot}
                  positions={positions(hand)}
                  tableSize={hand.tableSize || hand.players?.length || 9}
                  hideAmounts={hideAmounts}
                  showPosition={showPosition}
                  suitColors={suitColors}
                  actionDisplayMode={actionDisplayMode}
                  cur={cur}
                  alwaysShow={false}
                  showPot={!hideAmounts}
                  displayUnit={activeUnit}
                  tableTheme={tableTheme}
                  deckStyle={deckStyle}
                  tableAnimations={tableAnimations}
                />
              </div>
            ) : (
              <>
                {/* Unified Center Pot + Live Board Hero Bar (visible on every street, not just all-in) */}
                <div className="w-full max-w-5xl mx-auto rounded-2xl bg-black/40 border border-white/12 px-4 py-3 flex flex-col lg:flex-row items-center justify-between gap-4 shadow-xl shrink-0">
                  {/* Left: Main Pot & Side Pots */}
                  <div className="flex flex-col items-center lg:items-start text-center lg:text-left shrink-0">
                    <div className="text-[11px] uppercase tracking-widest text-amber-300 font-extrabold">
                      {sidePotsTV.length > 0 ? 'Main Pot' : 'Total Pot'}
                    </div>
                    <div className="text-3xl sm:text-4xl lg:text-5xl font-black text-white font-mono tracking-tight tabular-nums leading-none mt-0.5">
                      {hideAmounts ? '—' : formatPotAmount(mainPot, cur, hand, activeUnit)}
                    </div>
                    {!hideAmounts && sidePotsTV.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-1.5">
                        {sidePotsTV.map((sp, idx) => (
                          <span
                            key={idx}
                            className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-black/50 border border-white/10 text-slate-200 tabular-nums"
                          >
                            Side {idx + 1}: {formatSidePotAmount(sp.amount, cur, hand, activeUnit)}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Right/Center: Live Community Board(s) */}
                  {!noBoardGame && (
                    <div className="flex flex-col items-center lg:items-end gap-2">
                      <BoardStrip
                        cards={boardAAll}
                        slots={5}
                        suitColors={suitColors}
                        deckStyle={deckStyle}
                        themeObj={themeObj}
                        size={numBoards > 1 ? 'md' : 'lg'}
                        label={numBoards > 1 ? 'Board 1' : null}
                        labelColor="text-slate-300"
                      />
                      {(isDouble || boardBAll.length > 0) && (
                        <BoardStrip
                          cards={boardBAll}
                          slots={5}
                          suitColors={suitColors}
                          deckStyle={deckStyle}
                          themeObj={themeObj}
                          size="sm"
                          label="Board 2"
                          labelColor="text-purple-300"
                        />
                      )}
                      {(isTriple || boardCAll.length > 0) && (
                        <BoardStrip
                          cards={boardCAll}
                          slots={5}
                          suitColors={suitColors}
                          deckStyle={deckStyle}
                          themeObj={themeObj}
                          size="sm"
                          label="Board 3"
                          labelColor="text-cyan-300"
                        />
                      )}
                    </div>
                  )}
                </div>

                {broadcastEquity && (
                  <div className="w-full max-w-5xl mx-auto shrink-0">
                    <BroadcastEquityBar equityData={broadcastEquity} compact={false} hideAmounts={hideAmounts} />
                  </div>
                )}

                {showAllInView ? (
                  /* ALL-IN CONTESTANTS LIST */
                  <div className="w-full max-w-4xl mx-auto space-y-2 overflow-y-auto pr-0.5">
                    {orderedPlayers
                      .filter(({ p }) => p.status !== 'folded' && p.status !== 'eliminated' && p.status !== 'out')
                      .map(({ p, posLabel }) => {
                        const pCards = holeCards[p.id] ?? holeCards[String(p.id)] ?? [];
                        const playerEquity = getPlayerEquity(effectiveEquity, p, hand, holeCards);
                        const outsRow = broadcastEquity?.outsById?.[p.id];
                        const isDead = Boolean(broadcastEquity?.rows?.find((r) => r.id === p.id)?.drawingDead);
                        const isAllInPlayer = p.status === 'allin' || p.stack <= 0;
                        const laTV = getDisplayLastAction(hand, p, { hideAmounts });
                        const isSoleDeepestTV = hasSoleDeepestStack(hand, p.id);
                        const isAllInRaiseTV = isAllInPlayer && isSoleDeepestTV && laTV && !['call', 'fold', 'check'].includes(laTV.type) && (Boolean(laTV.didIncrease) || laTV.rawType === 'raise' || laTV.rawType === 'bet' || laTV.type === 'raise' || laTV.type === 'bet');
                        const wonAmt = playerWinnings[p.id];
                        const hasWon = wonAmt != null && wonAmt > 0;
                        const profit = hasWon ? wonAmt - (p.totalBet || 0) : null;

                        return (
                          <div
                            key={p.id}
                            className={`flex flex-wrap items-center justify-between rounded-xl px-3.5 py-2.5 border-2 transition-all gap-3 shadow-xl ${
                              hasWon
                                ? 'bg-[#152418]/95 border-emerald-500 shadow-[0_0_20px_rgba(16,185,129,0.28)]'
                                : isAllInRaiseTV
                                ? 'bg-amber-950/90 border-amber-400/90'
                                : isAllInPlayer
                                ? 'bg-[#1c131d]/95 border-rose-500/75'
                                : 'bg-black/65 border-white/15'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              {(showPosition || posLabel === 'BTN' || posLabel === 'D' || posLabel === 'D/SB') && (
                                <span className="px-2 py-0.5 rounded bg-black/60 border border-white/15 text-xs font-extrabold text-slate-200 uppercase shrink-0">
                                  {posLabel || '—'}
                                </span>
                              )}
                              <div className="flex items-baseline gap-2 truncate">
                                <span className="text-base sm:text-lg font-black text-white truncate">
                                  {p.name}
                                </span>
                                {!isTournament && (
                                  <span className="text-xs text-slate-400 shrink-0">
                                    (Seat {p.seat})
                                  </span>
                                )}
                              </div>
                              <span className="font-mono font-black text-amber-300 text-sm sm:text-base shrink-0 ml-1 tabular-nums">
                                {hideAmounts ? '—' : formatPlayerTagAmount(p.stack, stackCurrency, hand, false, activeUnit)}
                              </span>
                              {hasWon && profit != null ? (
                                <span className="px-2 py-0.5 rounded bg-emerald-950 border border-emerald-500 text-emerald-300 text-xs font-black shrink-0 flex items-center gap-1 shadow tabular-nums">
                                  ✓ {profit >= 0 ? `+${money(profit, cur)}` : money(profit, cur)}
                                </span>
                              ) : isAllInRaiseTV ? (
                                <span className="px-2 py-0.5 rounded bg-amber-950 border border-amber-500/70 text-amber-300 text-[11px] font-bold shrink-0">
                                  RAISE · ALL-IN
                                </span>
                              ) : isAllInPlayer ? (
                                <span className="px-2 py-0.5 rounded bg-rose-950 border border-rose-600/70 text-rose-300 text-[11px] font-bold shrink-0">
                                  ALL-IN
                                </span>
                              ) : null}
                            </div>

                            <div className="flex items-center gap-2.5 shrink-0 ml-auto">
                              {isDead ? (
                                <span className="px-2 py-1 rounded-lg bg-rose-950/90 border border-rose-500/80 text-rose-200 font-mono text-xs font-black uppercase tracking-wider shadow">
                                  Drawing Dead
                                </span>
                              ) : outsRow && outsRow.count > 0 ? (
                                <span className="px-2 py-1 rounded-lg bg-amber-950/85 border border-amber-400/60 text-amber-200 font-mono text-xs font-bold shadow tabular-nums">
                                  {outsRow.count} {outsRow.count === 1 ? 'out' : 'outs'}
                                </span>
                              ) : null}
                              {playerEquity && (
                                <span
                                  title={playerEquity === 'S' ? 'Guaranteed chop / split' : undefined}
                                  className={`px-2.5 py-1 rounded-lg border font-mono text-sm sm:text-base font-black shadow tabular-nums ${
                                    playerEquity === 'S'
                                      ? 'bg-amber-950/90 border-amber-400/80 text-amber-300'
                                      : 'bg-emerald-950/90 border-emerald-500/80 text-emerald-300'
                                  }`}
                                >
                                  {playerEquity}
                                </span>
                              )}
                              <div className="flex items-center gap-1.5">
                                {pCards.map((c, ci) => (
                                  <BroadcastCard
                                    key={ci}
                                    card={c}
                                    suitColors={suitColors}
                                    deckStyle={deckStyle}
                                    themeObj={themeObj}
                                    size="md"
                                    hand={hand}
                                  />
                                ))}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                ) : (
                  /* BROADCAST PLAYER GRID */
                  <div className={`grid ${gridColsClass} gap-3 w-full mx-auto`}>
                    {broadcastPlayers.map(({ p, originalIdx, posLabel }) => {
                      const isTurn = hand.currentPlayer === originalIdx;
                      const isFolded = p.status === 'folded';
                      const isOut = p.status === 'eliminated' || p.status === 'out';
                      const isAllInPlayer = p.status === 'allin';
                      const isSoleDeepest = hasSoleDeepestStack(hand, p.id);
                      const effectiveViewOption =
                        viewOption === 'last_aggressive' || (viewOption === 'grid' && actionDisplayMode === 'last_aggressive')
                          ? 'last_aggressive'
                          : (viewOption === 'last_action' || actionDisplayMode === 'last_action' || actionDisplayMode === 'last_only')
                          ? 'last_action'
                          : viewOption;
                      const targetPlayerName =
                        effectiveViewOption === 'last_aggressive'
                          ? getLastAggressivePlayerName(hand)
                          : getLastActionPlayerName(hand);
                      const actionText = getBroadcastActionText(
                        p,
                        isTurn,
                        hand,
                        cur,
                        isSoleDeepest,
                        actionEnded,
                        effectiveViewOption,
                        targetPlayerName,
                        activeUnit,
                        hideAmounts
                      );

                      const pCards = (!isFolded && !isOut) ? (holeCards[p.id] ?? holeCards[String(p.id)] ?? []) : [];
                      const showCardsAndEquity = inAllIn && !isFolded && !isOut;
                      const playerEquity = showCardsAndEquity ? getPlayerEquity(effectiveEquity, p, hand, holeCards) : null;

                      return (
                        <div
                          key={p.id}
                          className={`rounded-xl overflow-hidden border-2 transition-all flex flex-col shadow-2xl relative w-full ${
                            isTurn
                              ? 'border-amber-400 ring-2 ring-amber-400/80 shadow-[0_0_20px_rgba(245,158,11,0.45)]'
                              : isAllInPlayer && isSoleDeepest && (() => { const laB = getDisplayLastAction(hand, p, { hideAmounts }); return laB && !['call', 'fold', 'check'].includes(laB.type) && (Boolean(laB.didIncrease) || laB.rawType === 'raise' || laB.rawType === 'bet' || laB.type === 'raise' || laB.type === 'bet'); })()
                              ? 'border-amber-400 ring-1 ring-amber-400/60'
                              : isAllInPlayer
                              ? 'border-rose-500 ring-1 ring-rose-500/60'
                              : isFolded || isOut
                              ? 'border-white/10 opacity-45 grayscale'
                              : 'border-white/15'
                          }`}
                        >
                          <div
                            className={`px-3.5 py-2 flex items-center justify-between min-h-[52px] transition-colors ${
                              isTurn
                                ? 'bg-gradient-to-r from-[#cfac3e] via-[#f3d058] to-[#cfac3e]'
                                : 'bg-black/85 border-b border-white/10'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0 pr-2">
                              <span
                                className={`font-black uppercase text-sm sm:text-base tracking-wider truncate ${
                                  isTurn ? 'text-black' : 'text-white'
                                }`}
                              >
                                {p.name}
                              </span>
                            </div>

                            {showCardsAndEquity && pCards.length > 0 && (
                              <div className="flex items-center gap-1 px-1.5">
                                {pCards.map((c, ci) => (
                                  <BroadcastCard
                                    key={ci}
                                    card={c}
                                    suitColors={suitColors}
                                    deckStyle={deckStyle}
                                    themeObj={themeObj}
                                    size="sm"
                                    hand={hand}
                                  />
                                ))}
                              </div>
                            )}

                            <div className="flex flex-col items-end shrink-0 pl-2 leading-none z-10 gap-0.5">
                              {showCardsAndEquity && playerEquity && (
                                <span
                                  className={`font-black text-sm font-mono tabular-nums ${
                                    isTurn ? 'text-black' : 'text-emerald-300'
                                  }`}
                                >
                                  {playerEquity}
                                </span>
                              )}
                              {(showPosition || posLabel === 'BTN' || posLabel === 'D' || posLabel === 'D/SB') && (
                                <span
                                  className={`font-extrabold text-xs uppercase tracking-wider ${
                                    isTurn ? 'text-black' : 'text-slate-300'
                                  }`}
                                >
                                  {posLabel || '—'}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="bg-black/95 px-3 py-1.5 relative flex items-center justify-between min-h-[34px]">
                            <div className="text-[#f3d058] font-black font-mono text-sm tracking-tight shrink-0 z-10 tabular-nums">
                              {hideAmounts ? '—' : formatPlayerTagAmount(p.stack, stackCurrency, hand, false, activeUnit)}
                            </div>
                            <div className="flex-1 flex items-center justify-end pl-3 min-w-0">
                              <span className="text-white font-black text-xs uppercase tracking-wide truncate font-mono tabular-nums">
                                {actionText}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
