import React, { useState, useEffect, useRef } from 'react';
import { bettingFrozen, formatBlinds, isBombPotVariant, mandatoryCallBlocker, money, parseAmount, potTotal } from '@/lib/poker';
import { formatTimer, formatTimerLabel, levelTimerState, scheduledLevelNumber } from '@/lib/levelTimer';

function KeyBadge({ label }) {
  return (
    <kbd className="kbd-shortcut-hint hidden md:inline-block px-1.5 py-0.5 ml-1.5 text-[10px] font-black rounded bg-black/50 text-amber-300 border border-amber-500/30 uppercase tracking-wider select-none leading-none">
      {label}
    </kbd>
  );
}

export default function ActionRecorder({ hand, onAction, onUndo, canUndo = false, onSelectRedRiverColor, compact = false, now: nowProp = null }) {
  const [amount, setAmount] = useState('');
  const [muckArmed, setMuckArmed] = useState(false);
  const [isDesktop, setIsDesktop] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return true;
    return window.matchMedia('(min-width: 768px) and (hover: hover) and (pointer: fine)').matches;
  });
  const [localNow, setLocalNow] = useState(() => Date.now());
  const raiseInputRef = useRef(null);

  useEffect(() => {
    if (nowProp != null || hand?.mode !== 'tournament') return undefined;
    const id = setInterval(() => setLocalNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [nowProp, hand?.mode]);

  const now = nowProp != null ? nowProp : localNow;

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(min-width: 768px) and (hover: hover) and (pointer: fine)');
    const onChange = (e) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  const cp = hand.currentPlayer >= 0 ? hand.players[hand.currentPlayer] : null;
  const cur = hand.currency;
  const gt = hand.gameType || 'nl';
  const isPL = gt === 'pl' || gt === 'pot_limit';
  const isFL = gt === 'fl' || gt === 'fixed_limit';

  useEffect(() => { setAmount(''); setMuckArmed(false); }, [hand.currentPlayer, hand.street]);

  const ootForCurrent = cp && Array.isArray(hand.ootActions)
    ? hand.ootActions.find((o) => o.playerId === cp.id && o.street === hand.street)
    : null;
  const passiveBoundThisStreet = cp && hand.passiveBound && hand.passiveBound[cp.id] === hand.street;
  const ootPassiveBound = !!(ootForCurrent && ootForCurrent.kind === 'passive') || passiveBoundThisStreet;

  const toCall = cp ? Math.max(0, hand.currentBet - cp.currentBet) : 0;
  const canCheck = cp ? toCall === 0 : false;
  const callAmt = cp ? Math.min(toCall, cp.stack) : 0;
  const maxTotalCommitment = cp ? cp.currentBet + cp.stack : 0;
  const otherNonFolded = cp ? hand.players.filter((p) => p.id !== cp.id && p.status !== 'folded') : [];
  const othersHaveChips = otherNonFolded.some((p) => (p.stack || 0) > 0);
  const canReopenRaise = cp ? (!hand.shortAllinOpen || !cp.hasActed || cp.currentBet < hand.currentBet) : false;
  const canRaise = cp ? (cp.stack > toCall && canReopenRaise && othersHaveChips) : false;
  const mustAllinToCall = cp ? (!canCheck && cp.stack <= toCall) : false;
  const mandatoryBlock = mandatoryCallBlocker(hand);
  const disableCall = mustAllinToCall || !!mandatoryBlock;
  const effectiveLiveBlind = (hand.street === 'preflop')
    ? (hand.anteType === 'four_blinds'
        ? (Number(hand.fourthBlind) || (hand.bigBlind * 4))
        : hand.anteType === 'three_blinds'
        ? (Number(hand.thirdBlind) || (hand.bigBlind * 2))
        : hand.bigBlind)
    : (hand.bigBlind || hand.bombAmount || hand.anteAmount || 1);
  const minRaise = hand.currentBet === 0
    ? (hand.bigBlind || hand.bombAmount || hand.anteAmount || 1)
    : (hand.street === 'preflop' && (!hand.raiseLevel || hand.raiseLevel <= 1))
    ? Math.max(hand.currentBet * 2, hand.currentBet + (hand.lastRaiseAmount || effectiveLiveBlind))
    : (hand.currentBet + Math.max(hand.lastRaiseAmount || 0, hand.bigBlind || hand.bombAmount || hand.anteAmount || 1));
  const isBet = hand.currentBet === 0;

  const potNow = potTotal(hand);
  const facingBet = hand.currentBet;
  const potRaiseTo = isBet ? potNow : (potNow - facingBet) + 3 * facingBet;
  const potChips = cp ? potRaiseTo - cp.currentBet : 0;
  const canCoverPot = cp ? (potChips > 0 && potChips <= cp.stack && othersHaveChips) : false;
  const potAction = !othersHaveChips
    ? () => onAction('call')
    : canCoverPot
    ? () => onAction(isBet ? 'bet' : 'raise', potRaiseTo)
    : () => onAction('allin');
  const potLabel = !othersHaveChips ? `Call ${money(callAmt, cur)}` : canCoverPot ? `Pot ${money(potRaiseTo, cur)}` : `All-in ${money(maxTotalCommitment, cur)}`;
  const overLimit = isPL && amount !== '' && (parseAmount(amount) ?? 0) > potRaiseTo;

  const flSize = (hand.street === 'preflop' || hand.street === 'flop') ? (hand.smallBet || hand.bigBlind) : (hand.bigBet || hand.bigBlind * 2);
  const flRaiseTo = hand.currentBet + flSize;
  const flCap = (hand.raiseLevel || 0) >= ((hand.flMaxRaises || 4) + 1);
  const flRaiseChips = isBet ? flSize : (flRaiseTo - (cp?.currentBet || 0));
  const flCanRaise = cp && !flCap && cp.stack > toCall && cp.stack >= flRaiseChips && othersHaveChips;
  const flLabel = `Raise ${money(flRaiseTo, cur)}`;
  const callLabel = cp?.stack < toCall ? `All-in ${money(cp.currentBet + callAmt, cur)}` : `Call ${money(callAmt, cur)}`;
  const canStraddle = cp && !isFL && !isPL && hand.street === 'preflop' && hand.straddleOpen
    && (hand.straddleLevel || 0) < (hand.maxStraddles || 0) && !cp.hasActed && cp.status === 'active';
  const highestBlind = Math.max(
    hand.bigBlind || 0,
    Number(hand.thirdBlind) || 0,
    Number(hand.fourthBlind) || 0
  );
  const defaultBaseStraddle = hand.straddleAmount || (highestBlind * 2);
  const straddleAmt = (hand.straddleLevel || 0) === 0
    ? defaultBaseStraddle
    : (defaultBaseStraddle * Math.pow(2, hand.straddleLevel || 0));
  const straddlePutsAllIn = cp ? cp.stack <= (straddleAmt - cp.currentBet) : false;
  const straddleLabel = straddlePutsAllIn
    ? `All-in ${money((cp?.currentBet || 0) + (cp?.stack || 0), cur)}`
    : `Straddle ${money(straddleAmt, cur)}`;

  const playerStack = cp ? cp.stack : 0;
  const showKeypadK = playerStack >= 1000;
  const showKeypadM = playerStack >= 1000000;
  const keypadRow1 = ['0', '1', '2', '3', '4', '5', '6'];
  const keypadRow2 = [
    '7', '8', '9', '.',
    ...(showKeypadK ? ['K'] : []),
    ...(showKeypadM ? ['M'] : []),
    '⌫',
  ];

  const handleKeypadPress = (key) => {
    if (key === '⌫') {
      setAmount((prev) => (prev ? prev.slice(0, -1) : ''));
      return;
    }
    if (key === '.') {
      setAmount((prev) => {
        if (!prev) return '0.';
        if (prev.includes('.')) return prev;
        return prev + '.';
      });
      return;
    }
    if (key === 'K') {
      setAmount((prev) => {
        if (!prev || prev.includes('K') || prev.includes('k') || prev.includes('M') || prev.includes('m')) return prev;
        return prev + 'K';
      });
      return;
    }
    if (key === 'M') {
      setAmount((prev) => {
        if (!prev || prev.includes('M') || prev.includes('m') || prev.includes('K') || prev.includes('k')) return prev;
        return prev + 'M';
      });
      return;
    }
    setAmount((prev) => prev + key);
  };

  const submitRaise = () => {
    if (!cp) return;
    if (!othersHaveChips) {
      onAction('call');
      return;
    }
    const v = parseAmount(amount);
    if (v == null) return;
    const isAllinAmount = v === maxTotalCommitment;
    if (v < minRaise && !isAllinAmount) return;
    if (v > maxTotalCommitment) return;
    if (isPL && v > potRaiseTo) return;
    if (isAllinAmount) {
      onAction('allin');
    } else {
      onAction(isBet ? 'bet' : 'raise', v);
    }
  };
  const submitAllin = () => {
    if (!cp) return;
    if (!othersHaveChips && toCall > 0) {
      onAction('call');
      return;
    }
    onAction('allin');
  };
  const canMinRaise = canRaise
    && maxTotalCommitment >= minRaise
    && (!isPL || potRaiseTo >= minRaise)
    && minRaise > (cp?.currentBet || 0);
  const showMinRaise = canMinRaise && !mustAllinToCall && !ootPassiveBound;
  const submitMinRaise = () => {
    if (!cp) return;
    if (!othersHaveChips) {
      onAction('call');
      return;
    }
    if (!canMinRaise) return;
    onAction(isBet ? 'bet' : 'raise', minRaise);
  };
  const minRaiseLabel = `Min ${money(minRaise, cur)}`;

  const handleFold = () => {
    if (canCheck) {
      if (!muckArmed) { setMuckArmed(true); return; }
      setMuckArmed(false);
    }
    onAction('fold');
  };

  // Global Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e) => {
      const activeEl = document.activeElement;
      const isInput = activeEl?.tagName === 'INPUT' || activeEl?.tagName === 'TEXTAREA' || activeEl?.isContentEditable;
      if (isInput) {
        if (e.key === 'Escape') {
          activeEl.blur();
        }
        return;
      }

      // Shift + A -> All in
      if (e.shiftKey && (e.key === 'A' || e.key === 'a')) {
        e.preventDefault();
        if (cp && (!mustAllinToCall && !ootPassiveBound)) {
          if (isPL) potAction();
          else submitAllin();
        } else if (cp && mustAllinToCall) {
          submitAllin();
        }
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const key = e.key.toUpperCase();

      if (key === 'U') {
        if (canUndo && onUndo) {
          e.preventDefault();
          onUndo();
        }
        return;
      }

      if (!cp) return;

      if (key === 'F') {
        e.preventDefault();
        handleFold();
      } else if (key === 'X' || key === 'C') {
        e.preventDefault();
        if (canCheck) {
          onAction('check');
        } else if (mustAllinToCall) {
          submitAllin();
        } else if (!disableCall) {
          onAction('call');
        }
      } else if (key === 'R') {
        if (isFL) {
          if (flCanRaise && !mustAllinToCall && !ootPassiveBound) {
            e.preventDefault();
            onAction(isBet ? 'bet' : 'raise', flRaiseTo);
          }
        } else if (canMinRaise && !mustAllinToCall && !ootPassiveBound) {
          e.preventDefault();
          raiseInputRef.current?.focus();
          raiseInputRef.current?.select();
        }
      } else if (key === 'M') {
        if (showMinRaise) {
          e.preventDefault();
          submitMinRaise();
        }
      } else if (key === 'S') {
        if (canStraddle && !mustAllinToCall && !ootPassiveBound) {
          e.preventDefault();
          onAction(straddlePutsAllIn ? 'allin' : 'straddle', straddleAmt);
        }
      } else if (key === 'P') {
        if (isPL && !mustAllinToCall && !ootPassiveBound) {
          e.preventDefault();
          potAction();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    cp, canCheck, toCall, mustAllinToCall, canRaise, canMinRaise, showMinRaise, minRaise,
    canStraddle, straddleAmt, straddlePutsAllIn, isPL, isFL, flCanRaise, flRaiseTo,
    isBet, ootPassiveBound, onUndo, canUndo, muckArmed
  ]);

  if (hand.variant === 'red_river' && (hand.redRiverPendingChoice || (hand.street === 'river' && hand.currentPlayer === -1 && hand.phase !== 'ended' && !bettingFrozen(hand)))) {
    return (
      <div className="rounded-xl border border-rose-500/50 bg-[#1e2227] p-5 shadow-xl">
        <div className="text-sm font-bold text-rose-300 mb-1">
          Red River Card Color Selection
        </div>
        <div className="text-xs text-slate-300 mb-4">
          River betting round is complete. Select the color of the river card dealt by the dealer:
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onSelectRedRiverColor && onSelectRedRiverColor('red')}
            className="flex-1 rounded-xl bg-gradient-to-r from-rose-700 to-red-600 hover:from-rose-600 hover:to-red-500 text-white font-bold text-sm py-3 px-4 shadow-lg cursor-pointer transition-all flex items-center justify-center gap-2 border border-rose-400/30"
          >
            <span className="text-lg">♦</span>
            <span>Red (♦ / ♥) — Extra Betting Round</span>
          </button>
          <button
            type="button"
            onClick={() => onSelectRedRiverColor && onSelectRedRiverColor('black')}
            className="flex-1 rounded-xl bg-gradient-to-r from-slate-800 to-slate-700 hover:from-slate-700 hover:to-slate-600 text-white font-bold text-sm py-3 px-4 shadow-lg cursor-pointer transition-all flex items-center justify-center gap-2 border border-slate-500/40"
          >
            <span className="text-lg">♠</span>
            <span>Black (♠ / ♣) — Go to Showdown</span>
          </button>
        </div>
      </div>
    );
  }

  if (!cp || bettingFrozen(hand)) {
    return (
      <div className="rounded-xl border border-[#2a2f37] bg-[#1e2227] p-4">
        <div className="text-sm text-slate-400">
          {hand.blindsPosted === false
            ? 'Break in progress – resume play to post blinds and start the hand.'
            : hand.phase === 'ended'
            ? 'Hand complete – award the pots to finish.'
            : (hand.message || 'Betting complete.')}
        </div>
      </div>
    );
  }

  const timerSt = levelTimerState(hand, now);
  const lvlNum = scheduledLevelNumber(hand);
  const blindsText = formatBlinds(hand);
  const isButton = hand.players.findIndex((p) => p.id === cp.id) === hand.players.findIndex((p) => p.seat === hand.buttonSeat);
  const showRaiseControls = !isFL && !mustAllinToCall && canMinRaise && !ootPassiveBound;
  const showFlRaise = isFL && !mustAllinToCall && flCanRaise && !ootPassiveBound;
  const showRow1MinOrFl = (!isFL && showMinRaise && !mustAllinToCall) || showFlRaise;
  const showStraddleAction = !isFL && canStraddle && !mustAllinToCall && !ootPassiveBound;
  const showRow1StraddleNonCompact = !compact && showStraddleAction;
  const showRow1StraddleCompactDesktop = compact && showStraddleAction;
  const mobileRow1Cols = 2 + (showRow1MinOrFl ? 1 : 0) + (showRow1StraddleNonCompact ? 1 : 0);
  const desktopRow1Cols = compact
    ? (showStraddleAction ? 3 : 2 + (showRow1MinOrFl ? 1 : 0))
    : mobileRow1Cols;
  const colClassMap = { 2: 'grid-cols-2', 3: 'grid-cols-3', 4: 'grid-cols-4' };
  const mdColClassMap = { 2: 'md:grid-cols-2', 3: 'md:grid-cols-3', 4: 'md:grid-cols-4' };
  const row1GridClass = compact && mobileRow1Cols !== desktopRow1Cols
    ? `${colClassMap[mobileRow1Cols] || 'grid-cols-2'} ${mdColClassMap[desktopRow1Cols] || 'md:grid-cols-3'}`
    : (colClassMap[mobileRow1Cols] || 'grid-cols-2');
  const keypadRow2Cols = keypadRow2.length === 7 ? 'grid-cols-7' : keypadRow2.length === 6 ? 'grid-cols-6' : 'grid-cols-5';

  const isPreflopShortcutsVisible = showRaiseControls
    && hand.street === 'preflop'
    && !isBombPotVariant(hand.variant)
    && !hand.bombPot;
  const isFacingRaisePreflop = (hand.raiseLevel || 1) >= 2;
  const isTourney = hand.mode === 'tournament';
  const preflopShortcutMults = isFacingRaisePreflop
    ? (isTourney ? [2.5, 3, 3.5, 4] : [2.5, 3, 4, 5])
    : (isTourney ? [2, 2.5, 3, 3.5] : [2.5, 3, 4, 5]);
  const preflopShortcutBase = isFacingRaisePreflop
    ? (hand.currentBet || effectiveLiveBlind)
    : (hand.currentBet > 0 ? hand.currentBet : effectiveLiveBlind);
  const applyPreflopShortcut = (mult) => {
    const rawTarget = preflopShortcutBase * mult;
    const clamped = Math.min(rawTarget, maxTotalCommitment);
    const clean = Number(clamped.toFixed(2));
    setAmount(String(clean));
  };

  const renderAllInButton = ({ fullWidth = false, className = '' } = {}) => {
    const widthCls = fullWidth ? 'w-full' : (showRaiseControls ? 'shrink-0' : 'flex-1');
    if (isPL) {
      return (
        <button
          onClick={potAction}
          disabled={!mustAllinToCall && ootPassiveBound}
          className={`${widthCls} rounded-lg bg-[#c94c4c] hover:bg-[#d95959] text-white text-xs sm:text-sm px-2.5 sm:px-3 py-2 min-h-[38px] disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center cursor-pointer whitespace-nowrap tabular-nums ${className}`}
        >
          <span>{mustAllinToCall ? `All-in ${money(maxTotalCommitment, cur)}` : potLabel}</span>
          <KeyBadge label="P" />
        </button>
      );
    }
    return (
      <button
        onClick={submitAllin}
        disabled={!mustAllinToCall && ootPassiveBound}
        className={`${widthCls} rounded-lg bg-[#c94c4c] hover:bg-[#d95959] text-white text-xs sm:text-sm px-2.5 sm:px-3 py-2 min-h-[38px] disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center cursor-pointer whitespace-nowrap tabular-nums ${className}`}
      >
        <span>All-in {money(maxTotalCommitment, cur)}</span>
        <KeyBadge label="⇧A" />
      </button>
    );
  };

  return (
    <div className={`rounded-xl border border-[#2a2f37] bg-[#1e2227] ${compact ? 'p-2.5 sm:p-3' : 'p-3 sm:p-4'}`}>
      {/* Top Info Row: Left = Player to act / Name / Call prompt | Right = Blinds & Level clock */}
      <div className="flex items-start justify-between gap-2 mb-2">
        <div className="min-w-0 flex-1">
          <div className="text-[11px] sm:text-xs text-slate-400 leading-tight">Player to Act</div>
          <div className="text-sm sm:text-base font-semibold text-white leading-tight truncate mt-0.5">
            {cp.name}{isButton ? ' – BTN' : ''}
          </div>
          <div className="text-[11px] sm:text-xs text-slate-400 leading-tight mt-0.5">
            {canCheck
              ? 'Check is available.'
              : mustAllinToCall
              ? `Call ${money(callAmt, cur)} (all-in or fold)`
              : `Call ${money(callAmt, cur)} to stay in.`}
          </div>
        </div>
        <div className="shrink-0 text-right flex flex-col items-end gap-0.5">
          {blindsText && (
            <div className="text-[11px] sm:text-xs font-semibold text-slate-300 tabular-nums whitespace-nowrap">
              {blindsText}
            </div>
          )}
          {timerSt.active && (
            <div className={`text-[11px] sm:text-xs font-semibold tabular-nums whitespace-nowrap flex items-center gap-1 ${
              timerSt.expired
                ? 'text-rose-300'
                : timerSt.paused || (timerSt.method === 'minutes' && (timerSt.remainingMs || 0) <= 60000)
                ? 'text-amber-300'
                : 'text-emerald-300'
            }`}>
              <span className="font-mono font-bold">
                {formatTimer(timerSt)}
                {timerSt.phase === 'level' && formatTimerLabel(timerSt) ? ` ${formatTimerLabel(timerSt)}` : ''}
              </span>
              <span className="text-slate-500">·</span>
              <span className="text-slate-300">
                {timerSt.phase === 'color_up' ? 'Color Up' : (timerSt.phase === 'break' || hand.inBreak) ? 'Break' : `Lvl ${lvlNum}`}
              </span>
            </div>
          )}
        </div>
      </div>

      {ootPassiveBound && (
        <div className="text-[11px] text-amber-300/90 mb-1.5">
          {passiveBoundThisStreet && !(ootForCurrent && ootForCurrent.kind === 'passive')
            ? `${cp.name} acted out of turn (check/call) earlier this street – only passive moves are allowed${mustAllinToCall ? ' (all-in to call permitted)' : ''}.`
            : `${cp.name} acted out of turn (check/call) – action is binding, so only a passive move is allowed${mustAllinToCall ? ' (all-in to call permitted)' : ''}.`}
        </div>
      )}

      {mustAllinToCall ? (
        /* When calling puts player all-in (< toCall), show ONLY Fold and All-in on the same row */
        <div className="grid grid-cols-2 gap-1.5">
          <button
            onClick={handleFold}
            className="rounded-lg bg-[#2a2f37] hover:bg-[#363c45] text-white text-xs sm:text-sm px-2 sm:px-3 py-2 min-h-[38px] transition-colors flex items-center justify-center whitespace-nowrap cursor-pointer"
          >
            <span className="truncate">Fold</span>
            <KeyBadge label="F" />
          </button>
          <button
            onClick={submitAllin}
            disabled={!!mandatoryBlock}
            title={mandatoryBlock ? mandatoryBlock.reason : ''}
            className="rounded-lg bg-[#c94c4c] hover:bg-[#d95959] text-white text-xs sm:text-sm px-2.5 sm:px-3 py-2 min-h-[38px] disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center cursor-pointer whitespace-nowrap tabular-nums"
          >
            <span className="truncate">All-in {money(maxTotalCommitment, cur)}</span>
            <KeyBadge label="⇧A" />
          </button>
        </div>
      ) : (
        <>
          {/* Row 1 */}
          <div className={`grid ${row1GridClass} gap-1.5 mb-1.5`}>
            <button
              onClick={handleFold}
              className={`rounded-lg text-white text-xs sm:text-sm px-2 sm:px-3 py-2 min-h-[38px] transition-colors flex items-center justify-center whitespace-nowrap cursor-pointer ${
                canCheck && muckArmed
                  ? 'bg-[#c94c4c] hover:bg-[#d95959]'
                  : canCheck
                  ? 'bg-[#2a2f37] hover:bg-[#363c45] opacity-40'
                  : 'bg-[#2a2f37] hover:bg-[#363c45]'
              }`}
            >
              <span className="truncate">{canCheck && muckArmed ? 'Confirm muck?' : 'Fold'}</span>
              <KeyBadge label="F" />
            </button>

            {canCheck ? (
              <button
                onClick={() => onAction('check')}
                className="rounded-lg bg-[#4a5a4a] hover:bg-[#5a6a5a] text-white text-xs sm:text-sm px-2 sm:px-3 py-2 min-h-[38px] font-normal flex items-center justify-center shadow cursor-pointer whitespace-nowrap"
              >
                <span>Check</span>
                <KeyBadge label="C" />
              </button>
            ) : (
              <button
                onClick={() => onAction('call')}
                disabled={disableCall}
                title={mandatoryBlock ? mandatoryBlock.reason : ''}
                className="rounded-lg bg-[#4a5a4a] hover:bg-[#5a6a5a] text-white text-xs sm:text-sm px-2 sm:px-3 py-2 min-h-[38px] font-normal disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center shadow cursor-pointer whitespace-nowrap tabular-nums"
              >
                <span className="truncate">{callLabel}</span>
                <KeyBadge label="C" />
              </button>
            )}

            {showFlRaise && (
              <button
                onClick={() => onAction(isBet ? 'bet' : 'raise', flRaiseTo)}
                className="rounded-lg bg-[#4a5a4a] hover:bg-[#5a6a5a] text-white text-xs sm:text-sm px-2 sm:px-3 py-2 min-h-[38px] flex items-center justify-center whitespace-nowrap cursor-pointer tabular-nums"
              >
                <span className="truncate">{flLabel}{flCap ? ' (capped)' : ''}</span>
                <KeyBadge label="R" />
              </button>
            )}

            {!isFL && showMinRaise && (
              <button
                onClick={submitMinRaise}
                className={`${showRow1StraddleCompactDesktop ? 'md:hidden ' : ''}rounded-lg bg-[#3a4a3a] hover:bg-[#4a5a4a] text-white text-xs sm:text-sm px-2 sm:px-3 py-2 min-h-[38px] flex items-center justify-center cursor-pointer whitespace-nowrap tabular-nums`}
              >
                <span className="truncate">{minRaiseLabel}</span>
                <KeyBadge label="M" />
              </button>
            )}

            {(showRow1StraddleNonCompact || showRow1StraddleCompactDesktop) && (
              <button
                onClick={() => onAction(straddlePutsAllIn ? 'allin' : 'straddle', straddleAmt)}
                className={`${showRow1StraddleCompactDesktop ? 'hidden md:flex ' : 'flex '}rounded-lg text-white text-xs sm:text-sm px-2 py-2 min-h-[38px] cursor-pointer transition-colors items-center justify-center whitespace-nowrap tabular-nums ${
                  straddlePutsAllIn ? 'bg-[#c94c4c] hover:bg-[#d95959] font-bold' : 'bg-[#6b4a2a] hover:bg-[#7d5934]'
                }`}
              >
                <span className="truncate">{straddleLabel}</span>
                <KeyBadge label="S" />
              </button>
            )}
          </div>

          {/* Row 2 (+ Desktop Fullscreen Row 3) */}
          {!isFL && (
            <div className="space-y-1.5">
              <div className={`${compact && !showRaiseControls ? 'md:hidden ' : !compact && !showRaiseControls ? 'lg:hidden ' : ''}flex flex-wrap items-center gap-1`}>
                {isPreflopShortcutsVisible && (
                  <div className="flex items-center gap-0.5 shrink-0">
                    {preflopShortcutMults.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => applyPreflopShortcut(m)}
                        className="h-[34px] px-1.5 rounded-md bg-[#2a2f37] hover:bg-[#363c45] active:bg-[#434a56] border border-[#3b434e] text-[11px] font-semibold text-slate-200 cursor-pointer tabular-nums whitespace-nowrap transition-colors"
                        title={`Fill ${m}x (${Number((Math.min(preflopShortcutBase * m, maxTotalCommitment)).toFixed(2))})`}
                      >
                        {m}x
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex items-center gap-1 flex-1 min-w-[140px]">
                  {showRaiseControls && (
                    <>
                      <input
                        ref={raiseInputRef}
                        type="text"
                        inputMode="decimal"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            submitRaise();
                          } else if (e.key === 'Escape') {
                            e.target.blur();
                          }
                        }}
                        placeholder={isDesktop ? 'Chips (R)' : 'Chips'}
                        className="flex-1 min-w-[52px] h-[38px] rounded-lg bg-[#15181d] border border-[#2a2f37] px-2 py-1.5 text-white text-sm tabular-nums"
                      />
                      <button
                        onClick={submitRaise}
                        disabled={overLimit}
                        className="rounded-lg bg-[#4a5a4a] hover:bg-[#5a6a5a] text-white text-xs sm:text-sm px-2.5 sm:px-3 py-2 min-h-[38px] disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <span>{isBet ? 'Bet' : 'Raise'}</span>
                        <KeyBadge label="R" />
                      </button>
                    </>
                  )}

                  {compact && showStraddleAction && (
                    <button
                      onClick={() => onAction(straddlePutsAllIn ? 'allin' : 'straddle', straddleAmt)}
                      className={`md:hidden rounded-lg text-white text-xs sm:text-sm px-2.5 py-2 min-h-[38px] cursor-pointer transition-colors flex items-center justify-center whitespace-nowrap shrink-0 tabular-nums ${
                        straddlePutsAllIn ? 'bg-[#c94c4c] hover:bg-[#d95959] font-bold' : 'bg-[#6b4a2a] hover:bg-[#7d5934]'
                      }`}
                    >
                      <span>{straddleLabel}</span>
                      <KeyBadge label="S" />
                    </button>
                  )}

                  {renderAllInButton({ className: compact ? 'md:hidden' : 'lg:hidden' })}
                </div>
              </div>

              {/* Row 3: All-in full width whenever betting panel sits beside table (lg:+), and md:+ in fullscreen */}
              {compact ? (
                <div className={`hidden md:grid gap-1.5 ${showStraddleAction && showMinRaise ? 'md:grid-cols-2' : 'md:grid-cols-1'}`}>
                  {showStraddleAction && showMinRaise && (
                    <button
                      onClick={submitMinRaise}
                      className="rounded-lg bg-[#3a4a3a] hover:bg-[#4a5a4a] text-white text-xs sm:text-sm px-2 sm:px-3 py-2 min-h-[38px] flex items-center justify-center cursor-pointer whitespace-nowrap tabular-nums"
                    >
                      <span className="truncate">{minRaiseLabel}</span>
                      <KeyBadge label="M" />
                    </button>
                  )}
                  {renderAllInButton({ fullWidth: true })}
                </div>
              ) : (
                <div className="hidden lg:grid lg:grid-cols-1 gap-1.5">
                  {renderAllInButton({ fullWidth: true })}
                </div>
              )}

              {isPL && overLimit && (
                <div className="text-[10px] text-rose-400">
                  {`Over pot limit – max ${money(potRaiseTo, cur)}`}
                </div>
              )}

              {/* Mobile/Vertical Keypad: Row 3 = [0-6], Row 4 = [7-9, ., K, (M), delete] */}
              {showRaiseControls && (
                <div className="space-y-1 pt-0.5 md:hidden">
                  <div className="grid grid-cols-7 gap-1">
                    {keypadRow1.map((k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => handleKeypadPress(k)}
                        className="h-9 rounded-md text-xs font-bold bg-[#2a2f37] text-white border border-[#3b434e] active:bg-[#3f4754] flex items-center justify-center cursor-pointer tabular-nums"
                      >
                        {k}
                      </button>
                    ))}
                  </div>
                  <div className={`grid ${keypadRow2Cols} gap-1`}>
                    {keypadRow2.map((k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => handleKeypadPress(k)}
                        className={`h-9 rounded-md text-xs font-bold transition-colors flex items-center justify-center cursor-pointer tabular-nums ${
                          k === 'K' || k === 'M'
                            ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-700/60 active:bg-emerald-800'
                            : k === '⌫'
                            ? 'bg-rose-950/70 text-rose-300 border border-rose-800/60 active:bg-rose-900'
                            : 'bg-[#2a2f37] text-white border border-[#3b434e] active:bg-[#3f4754]'
                        }`}
                      >
                        {k}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

