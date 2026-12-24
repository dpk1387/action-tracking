import React, { useState, useEffect, useMemo } from 'react';
import { Eye, Clock, ChevronLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { subscribeLive, readLive, getShareCode } from '@/lib/liveSync';
import {
  positions,
  potTotal as getContestedPotTotal,
  computePots,
  bbaPotOpts,
  formatBlinds,
  VARIANTS,
  GAME_TYPES,
  STREET_LABEL,
  bettingFrozen,
  isAllInSituation,
  isAllInShowdown,
  tryAutoWinners,
  winningHandCards,
  money,
  rankDisplay,
  SUIT_SYMBOL,
  suitColorClass,
} from '@/lib/poker';
import { levelTimerState, formatTimer, scheduledLevelNumber } from '@/lib/levelTimer';
import { getTableTheme, loadTableAppearance } from '@/lib/tableAppearance';
import { useTheme } from '@/lib/ThemeContext';
import StacksBar from '@/components/poker/StacksBar';
import PokerTable from '@/components/poker/PokerTable';
import HandHistoryCard from '@/components/poker/HandHistoryCard';
import TournamentClockView from '@/components/poker/TournamentClockView';
import BroadcastEquityBar from '@/components/poker/BroadcastEquityBar';
import { computeBroadcastEquity } from '@/lib/broadcastEquity';

const STREET_BADGE_STYLE = {
  preflop: 'bg-slate-800/90 text-slate-200 border-slate-600/60',
  flop: 'bg-emerald-950/90 text-emerald-300 border-emerald-500/40',
  turn: 'bg-amber-950/90 text-amber-300 border-amber-500/40',
  river: 'bg-sky-950/90 text-sky-300 border-sky-500/40',
};

export default function SpectatorView() {
  const initialCode = useMemo(() => {
    try {
      const code = new URLSearchParams(window.location.search).get('code');
      return code || getShareCode() || '';
    } catch {
      return getShareCode() || '';
    }
  }, []);

  const [shareCode, setShareCode] = useState(initialCode);
  const [codeDraft, setCodeDraft] = useState(initialCode);
  const [liveState, setLiveState] = useState(() => readLive());
  const [localUnit, setLocalUnit] = useState(null); // null -> follow host displayUnit
  const [bottomTab, setBottomTab] = useState('feed'); // 'feed' | 'last_hand'
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const unsub = subscribeLive((state) => {
      if (state) setLiveState(state);
    }, shareCode || null);
    return unsub;
  }, [shareCode]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const fallbackAppearance = useMemo(() => loadTableAppearance(), []);
  const tableTheme = liveState?.tableTheme || fallbackAppearance.tableTheme || 'midnight';
  const deckStyle = liveState?.deckStyle || fallbackAppearance.deckStyle || 'classic';
  const tableAnimations = liveState?.tableAnimations || fallbackAppearance.tableAnimations || 'smooth';
  const { isLight } = useTheme();
  const themeObj = useMemo(() => getTableTheme(tableTheme, isLight), [tableTheme, isLight]);

  const director = liveState?.director?.active ? liveState.director : null;
  const hand = liveState?.hand || null;
  const rawHoleCards = liveState?.holeCards || liveState?._holeCards || {};
  const equity = liveState?.equity || null;
  const config = liveState?.config || null;
  const gameOver = liveState?.gameOver || null;
  const history = Array.isArray(liveState?.history) ? liveState.history : [];
  const lastHand = history.length > 0 ? history[history.length - 1] : null;

  const isTournament = hand?.mode === 'tournament' || config?.mode === 'tournament';
  const cur = isTournament ? '' : (hand?.currency || '$');
  const hideAmounts = !!liveState?.hideAmounts;
  const showPosition = liveState?.showPosition !== false;
  const suitColors = liveState?.suitColors || 2;
  const actionDisplayMode = liveState?.actionDisplayMode || 'all';
  const hostUnit = liveState?.displayUnit || hand?.displayUnit || 'chips';
  const activeUnit = localUnit || hostUnit;

  // Mask hole cards from spectators while betting is open unless all-in/showdown/ended/awarded
  // (folded Showtime hands stay visible just like on the live table).
  const safeHoleCards = useMemo(() => {
    if (!hand) return {};
    const nonFolded = (hand.players || []).filter((p) => p.status !== 'folded');
    const isAllIn =
      nonFolded.length >= 2 &&
      (isAllInShowdown(hand) ||
        isAllInSituation(hand, rawHoleCards) ||
        nonFolded.some((p) => p.status === 'allin' || p.stack <= 0 || p.lastAction?.type === 'allin'));
    const canShowShowdown =
      hand.phase === 'ended' ||
      hand.phase === 'awarded' ||
      bettingFrozen(hand) ||
      isAllIn;

    if (canShowShowdown) return rawHoleCards;

    // Showtime folded cards are intentionally face-up on the table
    if (hand.variant === 'showtime') {
      const out = {};
      (hand.players || []).forEach((p) => {
        if (p.status === 'folded' && rawHoleCards[p.id]) {
          out[p.id] = rawHoleCards[p.id];
        }
      });
      return out;
    }
    return {};
  }, [hand, rawHoleCards]);

  const { highlightKeys, winningPlayerIds } = useMemo(() => {
    const keys = new Set();
    const winIds = new Set();
    if (!hand) return { highlightKeys: null, winningPlayerIds: winIds };

    if (hand.phase === 'awarded' && hand.winners) {
      hand.winners.forEach((w) => {
        winIds.add(w.playerId);
        const hole = safeHoleCards[w.playerId];
        if (!hole) return;
        const board = w.board === 'b' ? (hand.boardB || []) : hand.communityCards;
        const cards = winningHandCards(hole, board, hand.variant);
        if (cards) cards.forEach((c) => keys.add(c.rank + c.suit));
      });
    } else {
      const auto = tryAutoWinners(hand, safeHoleCards);
      if (auto && auto.winnersA) {
        Object.values(auto.winnersA).flat().forEach((pid) => {
          winIds.add(pid);
          const hole = safeHoleCards[pid];
          if (!hole) return;
          const cards = winningHandCards(hole, hand.communityCards, hand.variant);
          if (cards) cards.forEach((c) => keys.add(c.rank + c.suit));
        });
        if (auto.winnersB) {
          Object.values(auto.winnersB).flat().forEach((pid) => {
            winIds.add(pid);
            const hole = safeHoleCards[pid];
            if (!hole) return;
            const cards = winningHandCards(hole, hand.boardB || [], hand.variant);
            if (cards) cards.forEach((c) => keys.add(c.rank + c.suit));
          });
        }
        if (auto.winnersLow) {
          Object.values(auto.winnersLow).flat().forEach((pid) => winIds.add(pid));
        }
      }
    }
    return {
      highlightKeys: keys.size ? keys : null,
      winningPlayerIds: winIds,
    };
  }, [hand, safeHoleCards]);

  const specEquityKey = useMemo(() => {
    if (!hand) return '';
    const boardKey = (hand.communityCards || []).map((c) => (c && !c.hidden ? `${c.rank}${c.suit}` : '?')).join('');
    const holeKey = (hand.players || [])
      .map((p) => `${p.id}:${p.status}:${(safeHoleCards?.[p.id] ?? safeHoleCards?.[String(p.id)] ?? []).map((c) => (c && !c.hidden ? `${c.rank}${c.suit}` : '?')).join('')}`)
      .join('|');
    return `${hand.handNumber || 0}:${hand.variant || 'nlh'}:${hand.phase}:${hand.currentPlayer}:${hand.currentBet || 0}:${boardKey}:${holeKey}`;
  }, [hand, safeHoleCards]);

  const broadcastEquity = useMemo(() => {
    if (!hand || hand.phase === 'awarded') return null;
    return computeBroadcastEquity({
      hand,
      holeCards: safeHoleCards,
      incomingEquity: equity,
      iterations: 3000,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [specEquityKey, equity]);

  const effectiveEquity = useMemo(() => {
    if (broadcastEquity?.byId && Object.keys(broadcastEquity.byId).length >= 2) {
      return { byId: broadcastEquity.byId, tieById: broadcastEquity.tieById, split: broadcastEquity.splitPct };
    }
    return equity;
  }, [broadcastEquity, equity]);

  const handleJoinCode = (e) => {
    e.preventDefault();
    const trimmed = codeDraft.trim();
    if (!trimmed) return;
    setShareCode(trimmed);
    const url = new URL(window.location.href);
    url.searchParams.set('code', trimmed);
    window.history.replaceState({}, '', url.toString());
  };

  if (director) {
    return (
      <div className="min-h-screen bg-[#0a0a12] text-white">
        <TournamentClockView directorState={director} isTV={true} />
      </div>
    );
  }

  if (!hand && !gameOver) {
    return (
      <div
        className="min-h-screen text-white flex flex-col items-center justify-center p-5 text-center"
        style={{ background: themeObj.outerBg }}
      >
        <div className="w-full max-w-md rounded-2xl border border-white/15 bg-black/50 p-6 shadow-2xl">
          <div className="w-12 h-12 rounded-xl bg-emerald-950/80 border border-emerald-500/40 flex items-center justify-center mx-auto mb-4">
            <Eye size={24} className="text-emerald-300" />
          </div>
          <h1 className="text-xl font-bold text-white mb-1.5">Spectator Rail Ready</h1>
          <p className="text-sm text-slate-300 mb-5">
            Waiting for the active table to broadcast. Enter a session code if you are watching from another device.
          </p>
          <form onSubmit={handleJoinCode} className="flex gap-2">
            <input
              type="text"
              value={codeDraft}
              onChange={(e) => setCodeDraft(e.target.value)}
              placeholder="Paste session code..."
              className="flex-1 min-h-[44px] rounded-xl bg-[#12161b] border border-white/15 px-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
            />
            <button
              type="submit"
              className="min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold cursor-pointer"
            >
              Watch
            </button>
          </form>
          <div className="mt-4">
            <Link to="/" className="text-xs text-slate-400 hover:text-white inline-flex items-center gap-1">
              <ChevronLeft size={14} /> Back to Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (gameOver) {
    const isCashGameOver = gameOver?.mode === 'cash' || config?.mode === 'cash';
    return (
      <div
        className="min-h-screen text-white flex flex-col items-center justify-center p-6 text-center"
        style={{ background: themeObj.outerBg }}
      >
        <div className="w-full max-w-lg rounded-2xl border border-white/15 bg-black/55 p-8 shadow-2xl">
          <div className="text-emerald-400 text-xs font-extrabold uppercase tracking-widest mb-2">
            {isCashGameOver ? 'Session Complete' : 'Tournament Champion'}
          </div>
          <div className="text-4xl sm:text-5xl font-black text-white mb-4">
            {gameOver.name || 'Player'}
          </div>
          <p className="text-sm text-slate-300 mb-6">
            {isCashGameOver ? 'Thanks for watching the cash game.' : 'Congratulations to the winner!'}
          </p>
          <Link
            to="/"
            className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold"
          >
            Return to Lobby
          </Link>
        </div>
      </div>
    );
  }

  const timer = levelTimerState(hand, now);
  const posList = positions(hand);
  const nonFoldedList = (hand.players || []).filter((p) => p.status !== 'folded');
  const activeCount = nonFoldedList.filter((p) => p.status === 'active').length;
  const hasAllInSpec = nonFoldedList.some((p) => p.status === 'allin' || p.stack <= 0);
  const livePotsSpec = hand.phase !== 'awarded' && hasAllInSpec && hand.players
    ? computePots(hand.players, bbaPotOpts(hand))
    : [];
  const liveSideSpec = livePotsSpec.slice(1).filter((pt) => (pt.eligible?.length || 0) >= 2);
  const showBreakdown = hand.phase !== 'playing' || (activeCount <= 1 && hand.currentPlayer === -1) || bettingFrozen(hand) || liveSideSpec.length > 0;
  const rawPots =
    hand.phase === 'awarded' && hand.pots?.length
      ? hand.pots
      : showBreakdown && hand.players
      ? (livePotsSpec.length > 0 ? livePotsSpec : computePots(hand.players, bbaPotOpts(hand)))
      : [];
  const mainPot = rawPots.length > 0 ? (rawPots[0]?.amount ?? 0) : (hand.players ? getContestedPotTotal(hand) : 0);
  const sidePots =
    rawPots.length > 1
      ? rawPots
          .slice(1)
          .filter((pt) => (pt.eligible?.length || 0) >= 2)
          .sort((a, b) => (b.eligible?.length || 0) - (a.eligible?.length || 0))
      : [];
  const feedActions = Array.isArray(hand.actionHistory) ? hand.actionHistory : [];

  const formatActionAmount = (act) => {
    const val = act?.chips ?? act?.amount;
    if (!(Number(val) > 0) || hideAmounts) return '';
    if (activeUnit === 'bb') {
      const bb = Number(hand.bigBlind) || 1;
      const num = Number(val) / bb;
      const fmt = Number.isInteger(num) ? `${num}` : num.toFixed(2).replace(/\.00$/, '').replace(/(\.[0-9])0$/, '$1');
      return `${fmt} BB`;
    }
    return money(val, cur);
  };

  return (
    <div
      className="min-h-screen text-white flex flex-col overflow-x-hidden"
      style={{ background: themeObj.outerBg }}
    >
      {/* Compact Rail Top Header */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0d1115]/90 backdrop-blur-md px-3 sm:px-5 py-2.5">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-emerald-950/90 border border-emerald-500/40 text-[11px] font-bold text-emerald-300 uppercase tracking-wide shrink-0">
              <Eye size={12} /> Spectator
            </span>
            <span className="font-mono font-black text-sm sm:text-base text-white tabular-nums">
              Hand #{hand.handNumber}
            </span>
            <span className="text-white/25 hidden sm:inline">|</span>
            <span className="text-xs sm:text-sm font-semibold text-slate-200 truncate">
              {VARIANTS[hand.variant]?.label || "Hold'em"} ({GAME_TYPES[hand.gameType] || 'NL'})
            </span>
            <span className="text-white/25 hidden sm:inline">|</span>
            <span className="text-xs font-mono font-bold text-slate-300 tabular-nums">
              {formatBlinds(hand)}
            </span>
            <span className="text-[11px] font-bold uppercase text-amber-300 bg-black/40 border border-white/10 px-2 py-0.5 rounded">
              {STREET_LABEL[hand.street] || 'Preflop'}
            </span>
          </div>

          <div className="flex items-center gap-2 ml-auto">
            {timer.active && (
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/45 border border-white/10 text-xs font-mono font-bold tabular-nums">
                <Clock size={12} className="text-slate-400" />
                <span className={timer.expired ? 'text-rose-400' : 'text-amber-300'}>
                  {formatTimer(timer)}
                </span>
                <span className="text-slate-400 hidden sm:inline">
                  · {timer.phase === 'break' || hand?.inBreak ? 'Break' : `Lvl ${scheduledLevelNumber(hand)}`}
                </span>
              </div>
            )}

            {!hideAmounts && (
              <div className="flex items-center rounded-lg bg-black/45 border border-white/10 p-0.5">
                {['chips', 'bb'].map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => setLocalUnit(u)}
                    className={`min-h-[30px] px-2.5 rounded-md text-[11px] font-bold uppercase cursor-pointer transition-colors ${
                      activeUnit === u
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {u === 'bb' ? 'BB' : 'Chips'}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-5xl mx-auto px-3 sm:px-5 py-3 flex flex-col gap-3.5">
        {/* TOP: Live Current Stacks Row */}
        {(hand.players || []).length > 0 && (
          <section aria-label="Player stacks">
            <StacksBar
              hand={{ ...hand, displayUnit: activeUnit }}
              players={hand.players}
              positions={posList}
              currency={cur}
              hideAmounts={hideAmounts}
              showPosition={showPosition}
              freezeStacks={false}
              animateAmounts={false}
              displayUnit={activeUnit}
            />
          </section>
        )}

        {/* CENTER: Exact Table View Copy */}
        <section aria-label="Live poker table" className="w-full">
          <PokerTable
            hand={{ ...hand, displayUnit: activeUnit }}
            holeCards={safeHoleCards}
            equity={effectiveEquity}
            sidePots={sidePots}
            pot={mainPot}
            positions={posList}
            tableSize={hand.tableSize || hand.players?.length || 9}
            hideAmounts={hideAmounts}
            showPosition={showPosition}
            suitColors={suitColors}
            actionDisplayMode={actionDisplayMode}
            cur={cur}
            alwaysShow={false}
            showPot={!hideAmounts}
            displayUnit={activeUnit}
            highlightKeys={highlightKeys}
            winningPlayerIds={winningPlayerIds}
            tableTheme={tableTheme}
            deckStyle={deckStyle}
            tableAnimations={tableAnimations}
          />
        </section>

        {broadcastEquity && (
          <section aria-label="Live equity and outs">
            <BroadcastEquityBar equityData={broadcastEquity} compact hideAmounts={hideAmounts} />
          </section>
        )}

        {/* BOTTOM: Live Action Feed & Last Hand Recap */}
        <section className="rounded-2xl border border-white/10 bg-[#14181e]/90 p-3 sm:p-4 shadow-xl">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-1.5 bg-black/40 border border-white/10 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setBottomTab('feed')}
                className={`min-h-[38px] px-3.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                  bottomTab === 'feed'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Live Action ({feedActions.length})
              </button>
              <button
                type="button"
                onClick={() => setBottomTab('last_hand')}
                className={`min-h-[38px] px-3.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                  bottomTab === 'last_hand'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Last Hand Recap
              </button>
            </div>
            {hand.communityCards?.length > 0 && bottomTab === 'feed' && (
              <div className="hidden sm:flex items-center gap-1 text-xs">
                <span className="text-slate-400 mr-1">Board:</span>
                {hand.communityCards.map((c, idx) =>
                  c && !c.hidden ? (
                    <span
                      key={idx}
                      className={`px-1.5 py-0.5 rounded bg-white border border-slate-300 font-bold text-xs leading-none ${suitColorClass(c.suit, suitColors)}`}
                    >
                      {rankDisplay(c.rank)}{SUIT_SYMBOL[c.suit]}
                    </span>
                  ) : null
                )}
              </div>
            )}
          </div>

          {bottomTab === 'feed' ? (
            feedActions.length === 0 ? (
              <div className="text-xs text-slate-400 py-4 text-center">
                No voluntary actions recorded yet this hand.
              </div>
            ) : (
              <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                {feedActions.map((act, idx) => {
                  if (!act || act.displaySuppressed) return null;
                  const streetKey = (act.street || 'preflop').toLowerCase();
                  const badgeCls = STREET_BADGE_STYLE[streetKey] || STREET_BADGE_STYLE.preflop;
                  const amtStr = formatActionAmount(act);
                  return (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-2 rounded-xl bg-black/35 border border-white/8 px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`px-2 py-0.5 rounded border text-[10px] font-bold uppercase shrink-0 ${badgeCls}`}>
                          {STREET_LABEL[streetKey] || streetKey}
                        </span>
                        <span className="font-bold text-white truncate">{act.player}</span>
                      </div>
                      <div className="font-mono font-bold text-amber-300 shrink-0 tabular-nums">
                        {(act.action || act.rawAction || '').toUpperCase()}
                        {amtStr ? ` ${amtStr}` : ''}
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : lastHand ? (
            <HandHistoryCard
              h={lastHand}
              displayUnit={activeUnit}
              isLive={false}
              hideAmounts={hideAmounts}
            />
          ) : (
            <div className="text-xs text-slate-400 py-4 text-center">
              No completed hand recap yet in this session.
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
