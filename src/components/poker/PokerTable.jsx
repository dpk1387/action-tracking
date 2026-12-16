import React, { useMemo } from 'react';
import { Clock, Minimize2 } from 'lucide-react';
import { money, formatPotAmount, formatPlayerTagAmount, formatBetAmount, formatSidePotAmount, SUIT_SYMBOL, SUIT_RED, SUIT_COLOR_CLASS, suitColorClass, rankDisplay, variantMeta, describeHand, calculateAllInOuts, isAllInSituation, isAllInShowdown, hasSoleDeepestStack, bettingFrozen, getLastActionPlayerName, isBombPotVariant, getDisplayLastAction, getDisplayStreetBet, potTotal } from '@/lib/poker';
import AllInView from './AllInView';
import { mValueInfo, sprInfo, effectiveStackPlayer } from '@/lib/helpMode';

function raiseLabelLocal(level) {
  if (!level || level <= 1) return 'Bet';
  if (level === 2) return 'Raise';
  return `${level}-bet`;
}

function OutCard({ card, suitColors = 2 }) {
  if (!card) return null;
  const suitColor = suitColorClass(card.suit, suitColors);
  return (
    <div
      className={`inline-flex items-center justify-center gap-0.5 px-1.5 py-0.5 min-w-[34px] h-[20px] rounded border border-slate-300 bg-white shadow-sm text-xs font-bold leading-none select-none ${suitColor}`}
    >
      <strong className="font-bold">{rankDisplay(card.rank)}</strong>
      <span className="text-[11px] leading-none font-bold">{SUIT_SYMBOL[card.suit]}</span>
    </div>
  );
}

function Card({ card, highlight, delay = 0, suitColors = 2 }) {
  if (!card) return <div className="w-8 h-11 rounded-md border border-dashed border-slate-600/70" />;
  const isHidden = card.hidden;
  const suitColor = !isHidden && suitColorClass(card.suit, suitColors);
  const hl = highlight && !isHidden && highlight.has(card.rank + card.suit);
  const ring = hl ? 'ring-2 ring-emerald-400 ring-offset-1 ring-offset-[#1e2227]' : '';
  const dealStyle = { animation: 'lcDealIn 200ms ease-out both', animationDelay: `${delay}ms` };

  if (isHidden) {
    return (
      <div
        className="w-8 h-11 rounded-md bg-[#3a4a3a] border border-[#4a5a4a] flex items-center justify-center"
        style={dealStyle}
      >
        <span className="text-[#7fae7f] text-xs">?</span>
      </div>
    );
  }

  return (
    <div
      className={`w-8 h-11 rounded-md bg-slate-100 flex items-center justify-center text-sm font-bold shadow ${suitColor} ${ring}`}
      style={dealStyle}
    >
      <span><strong className="font-bold">{rankDisplay(card.rank)}</strong>{SUIT_SYMBOL[card.suit]}</span>
    </div>
  );
}

function MiniCard({ card, highlight, suitColors = 2 }) {
  if (card.hidden) return (
    <span className="inline-flex items-center justify-center w-5 h-7 rounded bg-[#3a4a3a] border border-[#4a5a4a] text-[10px] text-[#7fae7f] mr-0.5">?</span>
  );
  const suitColor = suitColorClass(card.suit, suitColors);
  const hl = highlight && highlight.has(card.rank + card.suit);
  return (
    <span className={`inline-flex items-center justify-center w-5 h-7 rounded bg-slate-100 text-[10px] font-bold mr-0.5 ${suitColor} ${hl ? 'ring-2 ring-emerald-400 ring-offset-1 ring-offset-[#1e2227]' : ''}`}>
      <strong className="font-bold">{rankDisplay(card.rank)}</strong>{SUIT_SYMBOL[card.suit]}
    </span>
  );
}

export default function PokerTable({
  hand, positions, pot, sidePots = [], holeCards, equity, hideAmounts,
  showPosition = true, suitColors = 2, actionDisplayMode = 'all',
  highlightKeys, winningPlayerIds, stackVisibleIds, showPot, alwaysShow,
  helpMode = false, clockSecondsLeft, clockActive, clockType, onUseTimeBank, onAdjustTimeBanks,
  displayUnit = 'chips', exposedCards = null, isFullScreen = false, onExitFullScreen = null
}) {
  const n = hand.players.length;
  const tableSize = hand.tableSize || n;
  const isTourney = hand.mode === 'tournament';
  const cur = isTourney ? '' : hand.currency;
  const activeUnit = displayUnit || hand?.displayUnit || 'chips';
  const lowGame = variantMeta(hand.variant).group === 'low';

  const stackFor = (p) => p.stack;

  const fmtEq = (v) => {
    if (v <= 0) return '0';
    if (v >= 100) return '100';
    if (v < 0.1) return '<0.1';
    if (v > 99.9) return '>99.9';
    return v.toFixed(1);
  };

  const buttonIndex = hand.players.findIndex((p) => p.seat === hand.buttonSeat);
  const isThreeBlinds = hand.anteType === 'three_blinds' && n >= 3;
  const isFourBlinds = hand.anteType === 'four_blinds' && n >= 4;
  const isShortDeckTable = hand.variant === 'short_deck';
  const sbIndex = n === 2 ? buttonIndex : (buttonIndex + 1) % n;
  const bbIndex = n === 2 ? (buttonIndex + 1) % n : (buttonIndex + 2) % n;
  const tbIndex = (isThreeBlinds || isFourBlinds) ? (buttonIndex + 3) % n : -1;
  const fbIndex = isFourBlinds ? (buttonIndex + 4) % n : -1;
  const isPermBomb = isBombPotVariant(hand.variant) || (Number(hand.smallBlind) === 0 && Number(hand.bigBlind) === 0 && Boolean(hand.bombPot));
  const sbSeat = isPermBomb ? null : hand.players[sbIndex]?.seat;
  const bbSeat = isPermBomb ? null : hand.players[bbIndex]?.seat;
  const tbSeat = isPermBomb ? null : (tbIndex >= 0 ? hand.players[tbIndex]?.seat : null);
  const fbSeat = isPermBomb ? null : (fbIndex >= 0 ? hand.players[fbIndex]?.seat : null);
  const potIsPublic = hand.gameType === 'pl';

  const stackShown = (p) => (alwaysShow ? true : (stackVisibleIds ? stackVisibleIds.has(p.id) : !hideAmounts));
  const potShown = showPot !== undefined ? showPot : (!hideAmounts || potIsPublic);
  const sg = hand.sideGames || {};
  const killOn = !!(sg.killPot || sg.halfKill);
  const standUp = !!sg.standUp;
  const wonSet = new Set((hand.wonPots || []).map((s) => Number(s)));
  const nonFolded = hand.players.filter((p) => p.status !== 'folded');
  const shownHoles = nonFolded.filter((p) => (alwaysShow && p.status === 'allin') || (holeCards && holeCards[p.id]));

  const potOdds = (() => {
    if (!helpMode || !hand || hand.phase === 'ended' || hand.phase === 'awarded') return null;
    if (hand.currentPlayer < 0 || !hand.players) return null;
    const actor = hand.players[hand.currentPlayer];
    if (!actor || actor.status === 'folded' || actor.status === 'allin') return null;
    const toCall = Math.max(0, (hand.currentBet || 0) - (actor.currentBet || 0));
    const costToCall = Math.min(toCall, actor.stack || 0);
    const potNow = potTotal(hand);
    const totalPotAfterCall = potNow + costToCall;
    if (totalPotAfterCall <= 0) return { percent: 0, ratio: null, costToCall: 0, totalPotAfterCall: 0 };
    const pct = Math.round((costToCall / totalPotAfterCall) * 100);
    // Ratio = pot before the call : amount to call, to the nearest 0.1, no trailing zero (e.g. 4:1, 2.5:1).
    let ratio = null;
    if (costToCall > 0) {
      const x = Math.round((potNow / costToCall) * 10) / 10;
      ratio = Number.isInteger(x) ? `${x}:1` : `${x.toFixed(1)}:1`;
    }
    return {
      percent: pct,
      ratio,
      costToCall,
      totalPotAfterCall,
    };
  })();

  const helpEffStack = helpMode ? effectiveStackPlayer(hand.players) : null;
  const helpSPR = helpMode ? sprInfo({ effectiveStack: helpEffStack?.stack, pot: potTotal(hand) }) : null;

  const hasAllIn = nonFolded.some((p) => p.status === 'allin' || p.stack <= 0 || p.lastAction?.type === 'allin');
  const actionOver = bettingFrozen(hand) || hand.phase === 'ended' || hand.phase === 'awarded';
  const showAllInView = nonFolded.length >= 2 && hasAllIn && actionOver;

  const allInOuts = useMemo(() => {
    return calculateAllInOuts(hand, holeCards);
  }, [hand, holeCards]);

  const resolvedWinningIds = useMemo(() => {
    if (winningPlayerIds && winningPlayerIds.size) return winningPlayerIds;
    const set = new Set();
    if (hand?.winners) {
      hand.winners.forEach((w) => set.add(w.playerId));
    }
    return set;
  }, [winningPlayerIds, hand?.winners]);

  if (showAllInView) {
    return (
      <AllInView
        hand={hand}
        holeCards={holeCards}
        equity={equity}
        sidePots={sidePots}
        pot={pot}
        positions={positions}
        highlightKeys={highlightKeys}
        winningPlayerIds={resolvedWinningIds}
        hideAmounts={hideAmounts}
        showPosition={showPosition}
        suitColors={suitColors}
        actionDisplayMode={actionDisplayMode}
        stackVisibleIds={stackVisibleIds}
        alwaysShow={alwaysShow}
        showPot={showPot}
        clockSecondsLeft={clockSecondsLeft}
        clockActive={clockActive}
        clockType={clockType}
        onUseTimeBank={onUseTimeBank}
        displayUnit={activeUnit}
        matchTableHeight={true}
        isFullScreen={isFullScreen}
        onExitFullScreen={onExitFullScreen}
      />
    );
  }

  const hasBoardC = (Number(hand.bombBoards) >= 3) || (hand.boardC && hand.boardC.length > 0) || (Number(hand.runTimes) >= 3);

  return (
    <div className={`relative w-full ${isFullScreen ? 'h-full min-h-[220px] lg:h-[480px]' : 'h-[310px] sm:h-[380px] lg:h-[480px]'} rounded-2xl sm:rounded-[2rem] border-2 border-[#364536] bg-[#1e2227] overflow-hidden`}>
      {isFullScreen && onExitFullScreen && (
        <button
          type="button"
          onClick={onExitFullScreen}
          className="lg:hidden absolute top-2.5 left-2.5 z-30 px-2.5 py-1.5 rounded-lg bg-[#202630]/95 hover:bg-[#2d3644] border border-slate-700 text-slate-200 font-semibold text-xs shadow-lg cursor-pointer transition-colors flex items-center gap-1"
          title="Exit full screen"
        >
          <Minimize2 size={13} />
          <span>Exit</span>
        </button>
      )}
      <div className="absolute inset-3 sm:inset-6 rounded-xl sm:rounded-[1.6rem] bg-[#232a23]/40" />
      {(hand.mode === 'cash'
        ? hand.players.map((player, idx) => ({
            p: player,
            seatNum: player.seat,
            seatIdx: idx,
            totalSeats: hand.players.length,
            playerIndex: idx,
          }))
        : Array.from({ length: tableSize }, (_, seatIdx) => {
            const seatNum = seatIdx + 1;
            const playerIndex = hand.players.findIndex((p) => p.seat === seatNum);
            return {
              p: playerIndex >= 0 ? hand.players[playerIndex] : null,
              seatNum,
              seatIdx,
              totalSeats: tableSize,
              playerIndex,
            };
          })
      ).map(({ p, seatNum, seatIdx, totalSeats, playerIndex }) => {
        const angle = (-90 + (seatIdx * 360) / totalSeats) * (Math.PI / 180);
        const x = 50 + 40 * Math.cos(angle);
        const y = 50 + 40 * Math.sin(angle);

        if (!p) {
          return (
            <div key={`empty-${seatNum}`} className="absolute" style={{ left: `${x}%`, top: `${y}%`, transform: 'translate(-50%, -50%)' }}>
              <div className="relative w-20 sm:w-28 rounded-lg border-2 border-dashed border-[#2a2f37] bg-[#15181d]/40 px-1.5 sm:px-2 py-1.5 sm:py-2 text-center opacity-40">
                <div className="text-[9px] sm:text-[10px] text-slate-600">{hand.mode === 'cash' ? 'Open' : `Seat ${seatNum}`}</div>
                <div className="text-[9px] sm:text-[10px] text-slate-700 mt-0.5">Empty</div>
              </div>
            </div>
          );
        }

        const i = playerIndex;
        const isCurrent = hand.currentPlayer === i;
        const isButton = i === buttonIndex;
        const isKiller = killOn && hand.lastWinnerSeat != null && Number(p.seat) === Number(hand.lastWinnerSeat);
        const isNit = standUp && !wonSet.has(Number(p.seat));
        const allin = p.status === 'allin';
        const folded = p.status === 'folded';
        const isCapped = p._wasCapped || p._allInCapped;
        const la = getDisplayLastAction(hand, p, { hideAmounts });
        const isSoleDeepest = hasSoleDeepestStack(hand, p.id);
        const actionEnded = hand.currentPlayer === -1 || bettingFrozen(hand) || hand.phase === 'ended' || hand.phase === 'awarded';
        const isAllInPlayer = allin || p.stack <= 0 || la?.type === 'allin';
        const atRisk = !isSoleDeepest && (la?.type === 'allin' || allin || isCapped);
        const isAllInDisplay = la?.type === 'allin' || (!la && isAllInPlayer);
        const suppressDeepestAllIn = actionEnded && isSoleDeepest && isAllInDisplay;
        const effectiveAmt = la
          ? (la.type === 'call'
              ? Number(la.callAmount != null ? la.callAmount : la.amount) || 0
              : (la.type === 'allin' || (isAllInPlayer && hideAmounts))
              ? Number(hideAmounts ? (la.rawAmount || la.amount) : la.amount) || 0
              : Number(la.amount) || 0)
          : 0;
        const suppressZeroAction = Boolean(
          la && (
            la.displaySuppressed
            || (!hideAmounts && ['bet', 'raise', 'allin', 'call', 'straddle', 'kill'].includes(la.type) && effectiveAmt <= 0)
          )
        );
        const laText = suppressDeepestAllIn
          ? ''
          : suppressZeroAction
          ? ''
          : isCapped
          ? 'All-in'
          : la
          ? la.type === 'fold'
            ? 'Fold'
            : la.type === 'check'
            ? 'Check'
            : la.type === 'allin'
            ? (effectiveAmt > 0 ? `All in for ${formatBetAmount(hideAmounts ? (la.rawAmount || la.amount) : la.amount, cur, hand, activeUnit)}` : '')
            : la.type === 'straddle'
            ? (effectiveAmt > 0 ? `Straddle ${formatBetAmount(la.amount, cur, hand, activeUnit)}` : '')
            : la.type === 'kill'
            ? (effectiveAmt > 0 ? `Kill ${formatBetAmount(la.amount, cur, hand, activeUnit)}` : '')
            : la.type === 'bet' || la.type === 'raise'
            ? (isAllInPlayer && hideAmounts
                ? (actionEnded && isSoleDeepest ? '' : (effectiveAmt > 0 ? `All in for ${formatBetAmount(la.rawAmount || la.amount, cur, hand, activeUnit)}` : ''))
                : (effectiveAmt > 0 || hideAmounts ? `${la.action || raiseLabelLocal(la.raiseLevel)} ${formatBetAmount(la.amount, cur, hand, activeUnit)}` : ''))
            : la.type === 'call'
            ? (isAllInPlayer && hideAmounts
                ? (actionEnded && isSoleDeepest ? '' : `All in for ${formatBetAmount(la.rawAmount || (la.amount != null ? la.amount : p.currentBet), cur, hand, activeUnit)}`)
                : (effectiveAmt > 0 || hideAmounts ? `Call ${formatBetAmount(la.callAmount != null ? la.callAmount : la.amount, cur, hand, activeUnit)}` : ''))
            : la.type === 'sb'
            ? `SB ${formatBetAmount(la.amount, cur, hand, activeUnit)}`
            : la.type === 'bb'
            ? `BB ${formatBetAmount(la.amount, cur, hand, activeUnit)}`
            : la.type === 'ante'
            ? (isShortDeckTable ? 'Waiting for the rest of the players' : `Ante ${formatBetAmount(la.amount, cur, hand, activeUnit)}`)
            : la.type === 'btn_ante'
            ? `BTN ${formatBetAmount(la.amount, cur, hand, activeUnit)}`
            : la.type === '3b'
            ? `3B ${formatBetAmount(la.amount, cur, hand, activeUnit)}`
            : la.type === '4b'
            ? `4B ${formatBetAmount(la.amount, cur, hand, activeUnit)}`
            : ''
          : isAllInPlayer
          ? (actionEnded && isSoleDeepest ? '' : 'All-in')
          : 'Waiting';

        // An all-in that puts in more than the current bet reads as a raise; one that only
        // reaches the bet is a call, so it should not borrow the all-in red styling.
        const allinRaise = la?.type === 'allin' && Boolean(la?.didIncrease);
        const allinCall = la?.type === 'allin' && !la?.didIncrease;
        const isLastActionOnly = actionDisplayMode === 'last_action' || actionDisplayMode === 'last_only';
        const lastActionPlayerName = getLastActionPlayerName(hand);
        const displayLaText = isLastActionOnly ? (p.name === lastActionPlayerName ? laText : '') : laText;
        const betPct = (() => {
          if (!helpMode || !la) return null;
          const bc = Number(la.betChips) || 0;
          const pb = Number(la.potBefore) || 0;
          if (!(bc > 0 && pb > 0)) return null;
          return Math.round((bc / pb) * 100);
        })();
        const displayLaTextPct = displayLaText; // bet % renders on its own line below the pill (tag is too narrow for "Bet 1,000 (40%)")
        const isLongStatus = displayLaText === 'Waiting for the rest of the players';
        const showBetChip = isLastActionOnly ? (p.name === lastActionPlayerName) : true;

        return (
          <React.Fragment key={p.id}>
            <div className="absolute" style={{ left: `${x}%`, top: `${y}%`, transform: 'translate(-50%, -50%)' }}>
              <div
                className={`relative ${helpMode ? 'w-24 sm:w-36 xl:w-40' : 'w-20 sm:w-28 xl:w-32'} rounded-lg border px-1.5 sm:px-2 py-1 sm:py-1.5 text-center transition-all ${
                  atRisk
                    ? 'bg-[#3a1f1f] border-[#c94c4c]'
                    : folded
                    ? 'bg-[#1a1d22] border-[#2a2f37] opacity-40'
                    : isCurrent
                    ? 'bg-[#2a3329] border-[#7fae7f] shadow-[0_0_0_2px_rgba(127,174,127,0.4)]'
                    : 'bg-[#15181d] border-[#2a2f37]'
                }`}
              >
                {/* Short deck has no blinds, so the button is the only position marker on the table. */}
                {(isButton || (!isShortDeckTable && showPosition && (p.seat === bbSeat || p.seat === sbSeat || p.seat === tbSeat || p.seat === fbSeat))) && (
                  <span className={`absolute -top-2 -right-2 px-1.5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center whitespace-nowrap ${
                    isButton ? 'bg-white text-[#15181d]'
                      : p.seat === fbSeat ? 'bg-[#5a3a8a] text-white'
                      : p.seat === tbSeat ? 'bg-[#3a7a8a] text-white'
                      : p.seat === bbSeat ? 'bg-[#3a4a8a] text-white'
                      : 'bg-[#8a6a3a] text-white'
                  }`}>
                    {isButton ? 'D'
                      : p.seat === fbSeat ? '4B'
                      : p.seat === tbSeat ? '3B'
                      : p.seat === bbSeat ? 'BB'
                      : 'SB'}
                  </span>
                )}
                {isKiller && (
                  <span className={`absolute -top-2 -left-2 px-1.5 h-5 rounded-full text-[9px] font-bold flex items-center justify-center ${hand.killActive ? 'bg-[#c94c4c] text-white' : 'bg-[#6b4a2a] text-white'}`}>KILL</span>
                )}
                <div className="text-[10px] sm:text-[11px] text-slate-400 truncate flex items-center justify-center gap-1">
                  <span className="truncate">{p.name}{showPosition ? ` · ${positions[i]}` : ''}</span>
                  {isNit && <span className="shrink-0 rounded bg-amber-500/20 text-amber-300 px-1 text-[9px] font-semibold">NIT</span>}
                </div>
                {stackShown(p) && (
                  <div className={`text-xs sm:text-sm font-medium tabular-nums ${helpEffStack && helpEffStack.playerId === p.id ? 'text-amber-300 font-black underline decoration-amber-400 decoration-2 underline-offset-2' : atRisk ? 'text-rose-300' : 'text-white'}`}>{formatPlayerTagAmount(p.stack, cur, hand, false, activeUnit)}</div>
                )}
                {(() => {
                  const pEq = equity ? (equity.byId ? (equity.byId[p.id] ?? equity.byId[p.seat]) : (equity[p.id] ?? equity[p.seat])) : null;
                  const pOutEntry = allInOuts ? allInOuts.find((e) => e.player.id === p.id) : null;
                  if (!folded && (pEq != null || pOutEntry)) {
                    return (
                      <div className="flex flex-col items-center gap-0.5 mt-0.5">
                        {pEq != null && (
                          <div className="text-xs font-bold text-emerald-400">
                            Eq: {fmtEq(pEq)}%
                          </div>
                        )}
                        {pOutEntry && (
                          <div className="flex flex-col items-center gap-0.5">
                            {pOutEntry.isChopOnly ? (
                              <div className="text-[10px] font-semibold text-amber-300 bg-amber-950/80 px-1.5 py-0.5 rounded border border-amber-500/50 shadow-sm">
                                Chop: {pOutEntry.chopOuts?.length || 0} outs
                              </div>
                            ) : (
                              <div className="text-[10px] font-semibold text-blue-300 bg-blue-950/80 px-1.5 py-0.5 rounded border border-blue-500/50 shadow-sm flex items-center gap-1">
                                <span>Outs: {(pOutEntry.winOuts || []).length}</span>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  }
                  return null;
                })()}
                {helpMode && (p.stack || 0) > 0 && (() => {
                  const mv = mValueInfo({
                    stack: p.stack,
                    smallBlind: hand.smallBlind || 0,
                    bigBlind: hand.bigBlind || 0,
                    antePerPlayer: hand.anteType === 'bba' ? 0 : (hand.anteAmount || hand.bombAmount || 0),
                    playerCount: (hand.players || []).length,
                    anteType: hand.anteType || '',
                  });
                  if (!mv) return null;
                  return (
                    <div className="text-[10px] tabular-nums font-medium text-cyan-300 mt-0.5 whitespace-nowrap">
                      Eff M {mv.effectiveM}
                    </div>
                  );
                })()}

                {/* High-visibility Bet / Action Pill */}
                {displayLaText ? (
                  <div className="mt-1 flex items-center justify-center">
                    <span className={`px-2 py-0.5 rounded-md text-xs font-medium tracking-tight shadow-sm transition-all ${
                      isLongStatus
                        ? 'text-[9px] leading-tight whitespace-normal text-center max-w-[92px] bg-slate-800 text-slate-300 border border-slate-700'
                        : allinRaise
                        ? 'bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-400 text-slate-950 font-medium border border-yellow-200 shadow-[0_0_8px_rgba(245,158,11,0.35)]'
                        : allinCall
                        ? 'bg-emerald-500 text-slate-950 font-medium border border-emerald-300'
                        : atRisk || isAllInPlayer
                        ? 'bg-rose-600 text-white border border-rose-400 shadow-[0_0_8px_rgba(225,29,72,0.4)]'
                        : la?.type === 'bet' || la?.type === 'raise' || la?.type === '3b' || la?.type === '4b' || la?.type === 'straddle' || la?.type === 'kill'
                        ? 'bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-400 text-slate-950 font-medium border border-yellow-200 shadow-[0_0_8px_rgba(245,158,11,0.35)]'
                        : la?.type === 'call'
                        ? 'bg-emerald-500 text-slate-950 font-medium border border-emerald-300'
                        : la?.type === 'check'
                        ? 'bg-slate-800 text-slate-300 border border-slate-700'
                        : folded
                        ? 'bg-zinc-900 text-slate-500'
                        : 'bg-emerald-950 border border-emerald-500/70 text-emerald-300'
                    }`}>
                      {displayLaTextPct}
                    </span>
                  </div>
                ) : null}

                {/* Bet size vs pot on its own line — the pill is too narrow for "Bet 1,000 (40%)" */}
                {betPct != null && displayLaText && (
                  <div className="text-[10px] tabular-nums font-medium text-cyan-300 mt-0.5 whitespace-nowrap">
                    {betPct}% of pot
                  </div>
                )}

                {/* Pirate Poker: the one hole card this player exposed is public */}
                {exposedCards && exposedCards[p.id] && (
                  <div className="mt-1 flex items-center justify-center" data-testid={`exposed-${p.id}`}>
                    <span className={`px-1.5 py-0.5 rounded bg-amber-100 border border-amber-300 text-[10px] font-bold leading-none shadow-sm ${suitColorClass(exposedCards[p.id].suit, suitColors)}`}>
                      <strong className="font-bold">{rankDisplay(exposedCards[p.id].rank)}</strong>{SUIT_SYMBOL[exposedCards[p.id].suit]}
                    </span>
                  </div>
                )}

                {/* Naked Hold 'Em: Face-up Folded Cards Display on player tag */}
                {folded && hand.variant === 'showtime' && (
                  <div className="mt-1 flex items-center justify-center gap-1">
                    {holeCards[p.id] && holeCards[p.id].length > 0 ? (
                      <div className="flex items-center gap-0.5">
                        {holeCards[p.id].map((c, ci) => (
                          c ? (
                            <span key={ci} className={`px-1 py-0.5 rounded bg-white text-[9px] font-bold ${suitColorClass(c.suit, suitColors)} leading-none shadow-sm`}>
                              <strong className="font-bold">{rankDisplay(c.rank)}</strong>{SUIT_SYMBOL[c.suit]}
                            </span>
                          ) : null
                        ))}
                      </div>
                    ) : (
                      <span className="text-[9px] text-purple-300 bg-purple-950/70 border border-purple-500/40 px-1 py-0.5 rounded">
                        Naked Hold 'Em Fold
                      </span>
                    )}
                  </div>
                )}

                {/* Show TIME badge if player used a time bank */}
                {p.usedBanks > 0 && (
                  <div className="mt-1 flex items-center justify-center">
                    <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-500/50 text-[9px] font-bold text-amber-300">
                      TIME{p.usedBanks > 1 ? ` ×${p.usedBanks}` : ''}
                    </span>
                  </div>
                )}
                {(() => {
                  const oot = Array.isArray(hand.ootActions) && hand.ootActions.find((o) => o.playerId === p.id && o.street === hand.street);
                  if (!oot) return null;
                  const label = oot.kind === 'passive'
                    ? 'OOT: check/call'
                    : oot.kind === 'aggressive'
                    ? (() => {
                        const lvl = oot.raiseLevel || 2;
                        const tier = lvl <= 1 ? 'bet' : lvl === 2 ? 'raise' : `${lvl}-bet`;
                        const sep = lvl >= 2 ? ' to ' : ' ';
                        return `OOT: ${tier}${oot.amount ? sep + formatBetAmount(oot.amount, cur, hand, activeUnit) : ''}`;
                      })()
                    : `OOT: ${oot.kind}`;
                  return (
                    <div className="text-[10px] mt-0.5 font-medium text-amber-300/90 truncate">
                      {label}
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* Dedicated High-Visibility Felt Bet Chip in front of player.
                A folder keeps the chip showing what they put in this street; it
                disappears when the next street is dealt or the hand ends. */}
            {(() => {
              const displayBet = hideAmounts ? (p.currentBet || 0) : getDisplayStreetBet(hand, p);
              const handOver = hand.phase === 'ended' || hand.phase === 'awarded';
              if (!(displayBet > 0) || handOver || !showBetChip) return null;
              return (
                <div
                  className="absolute z-20 pointer-events-none transition-all duration-300 -translate-x-1/2 -translate-y-1/2"
                  style={{
                    left: `${x + (50 - x) * 0.28}%`,
                    top: `${y + (50 - y) * 0.28}%`,
                  }}
                >
                  <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 text-slate-950 font-black text-xs shadow-[0_4px_12px_rgba(0,0,0,0.8),0_0_10px_rgba(251,191,36,0.6)] border-2 border-amber-100 ring-1 ring-black/50">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-600 border border-white/80 shrink-0 shadow-inner" />
                    <span className="tabular-nums tracking-tight font-extrabold">{formatBetAmount(displayBet, cur, hand, activeUnit)}</span>
                  </div>
                </div>
              );
            })()}
          </React.Fragment>
        );
      })}
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-2 w-[85%] max-w-[440px]">
        {/* Action Clock Timer in the middle of the screen */}
        {clockActive && clockSecondsLeft != null && (
          <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#12161c]/95 border border-emerald-500/80 shadow-[0_0_18px_rgba(16,185,129,0.35)] backdrop-blur-md animate-pulse">
            <Clock size={16} className={clockSecondsLeft > 10 ? 'text-emerald-400' : clockSecondsLeft > 5 ? 'text-amber-400' : 'text-rose-400'} />
            <span className="text-xs text-slate-300 font-semibold truncate max-w-[120px]">
              {hand.players[hand.currentPlayer]?.name}
            </span>
            <span className={`text-base font-black tabular-nums tracking-tight ${clockSecondsLeft > 10 ? 'text-emerald-400' : clockSecondsLeft > 5 ? 'text-amber-400' : 'text-rose-400'}`}>
              {clockSecondsLeft}s
            </span>
          </div>
        )}
        <div className="text-center">
          <div className="text-xs text-slate-400 uppercase tracking-wider">Pot</div>
          <div className="text-3xl font-bold text-white tabular-nums">{potShown ? formatPotAmount(pot, cur, hand, activeUnit) : '—'}</div>
          {potShown && sidePots.length > 0 && (
            <div className="text-xs text-amber-300/85 tabular-nums mt-0.5 text-center">
              {sidePots.map((sp) => formatSidePotAmount(sp.amount, cur, hand, activeUnit)).join(' / ')}
            </div>
          )}
        </div>
        {!lowGame && (
          <div className="flex flex-col items-center gap-1">
              {(() => {
                const maxSlots = (hand.variant === 'three_two_one' || hand.variant === 'ocean') ? 6 : Math.max(5, (hand.communityCards || []).length);
                const slots = Array.from({ length: maxSlots }, (_, idx) => idx);
                const renderBoardRow = (board, prefix) => slots.map((i) => {
                  const c = (board || [])[i];
                  const cardKey = c ? (c.hidden ? `${prefix}-hidden-${i}` : `${prefix}-card-${i}-${c.rank}${c.suit}`) : `${prefix}-empty-${i}`;
                  return (
                    <span key={`${prefix}-slot-${i}`} className="inline-flex items-center justify-center w-8 h-11">
                      <Card key={cardKey} card={c} highlight={highlightKeys} delay={Math.min(i, 4) * 55} suitColors={suitColors} />
                    </span>
                  );
                });
                return (
                  <>
                    <div className="flex gap-1.5">
                      {renderBoardRow(hand.communityCards, 'main')}
                    </div>
                    {hand.doubleBoard && (
                      <div className="flex gap-1.5">
                        {renderBoardRow(hand.boardB, 'b')}
                      </div>
                    )}
                    {hasBoardC && (
                      <div className="flex gap-1.5">
                        {renderBoardRow(hand.boardC, 'c')}
                      </div>
                    )}
                  </>
                );
              })()}
            {helpMode && potOdds && (
              <div className="flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-emerald-950/80 border border-emerald-600/70 text-emerald-300 text-xs font-semibold shadow-sm mt-1">
                <span>Pot odds: {potOdds.ratio ? `${potOdds.ratio} ` : ''}({potOdds.percent}%)</span>
                {helpSPR && (
                  <span className="text-[10px] text-emerald-400/80 font-normal">
                    SPR {helpSPR.spr}
                  </span>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
