import React, { useState, useEffect, useRef } from 'react';
import BetKeypadGrid from '@/components/poker/BetKeypadGrid';
import MississippiStraddlePicker from '@/components/poker/MississippiStraddlePicker';
import { bettingFrozen, formatBlinds, isAllInOrFoldVariant, isBombPotVariant, isPotLimitVariant, mandatoryCallBlocker, minChipInPlay, money, normalizeStraddleType, parseAmount, potLimitMaxRaiseTo, potTotal } from '@/lib/poker';
import { mValueInfo, sprInfo, effectiveStackPlayer } from '@/lib/helpMode';
import { parseVoiceCommand } from '@/lib/voiceCommands';
import { formatTimer, formatTimerLabel, levelTimerState, scheduledLevelNumber } from '@/lib/levelTimer';

function KeyBadge({ label }) {
  return (
    <kbd className="kbd-shortcut-hint hidden md:inline-block px-1.5 py-0.5 ml-1.5 text-[10px] font-black rounded bg-black/50 text-amber-300 border border-amber-500/30 uppercase tracking-wider select-none leading-none">
      {label}
    </kbd>
  );
}

export default function ActionRecorder({ hand, onAction, onUndo, canUndo = false, onSelectRedRiverColor, compact = false, now: nowProp = null, hideAmounts = false, helpOn: helpOnProp = undefined, onHelpChange = undefined }) {
  const [amount, setAmount] = useState('');
  const [showMissPicker, setShowMissPicker] = useState(false);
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
  const isPL = gt === 'pl' || gt === 'pot_limit' || isPotLimitVariant(hand.variant);
  const isFL = gt === 'fl' || gt === 'fixed_limit';

  useEffect(() => { setAmount(''); setMuckArmed(false); setShowMissPicker(false); }, [hand.currentPlayer, hand.street]);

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
  // All-In or Fold: preflop the recorder shows only Fold and All-in.
  const isAoFPreflop = isAllInOrFoldVariant(hand.variant) && hand.street === 'preflop';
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
  const helpM = mValueInfo({
    stack: cp?.stack,
    smallBlind: hand.smallBlind || 0,
    bigBlind: hand.bigBlind || 0,
    antePerPlayer: hand.anteType === 'bba' ? 0 : (hand.anteAmount || hand.bombAmount || 0),
    playerCount: hand.players.length,
    anteType: hand.anteType || '',
  });
  const helpEffStack = effectiveStackPlayer(hand.players);
  const helpSPR = sprInfo({ effectiveStack: helpEffStack?.stack, pot: potNow });
  const facingBet = hand.currentBet;
  const potRaiseTo = cp ? potLimitMaxRaiseTo(hand, hand.currentPlayer) : (isBet ? potNow : (potNow - facingBet) + 3 * facingBet);
  const potChips = cp ? potRaiseTo - cp.currentBet : 0;
  const canCoverPot = cp ? (potChips > 0 && potChips <= cp.stack && othersHaveChips) : false;
  const potAction = !othersHaveChips
    ? () => onAction('call')
    : canCoverPot
    ? () => onAction(isBet ? 'bet' : 'raise', potRaiseTo)
    : () => onAction('allin');
  // With amounts hidden the all-in button stays a plain label: showing the size would leak the stack.
  const hideAmts = hideAmounts || hand.hideAmounts === true;
  const allinLabel = hideAmts ? 'All-in' : `All-in ${money(maxTotalCommitment, cur)}`;
  const potLabel = !othersHaveChips ? `Call ${money(callAmt, cur)}` : canCoverPot ? `Pot ${money(potRaiseTo, cur)}` : allinLabel;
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
  const isMississippi = normalizeStraddleType(hand) === 'mississippi';
  const openStraddle = () => {
    if (isMississippi) setShowMissPicker(true);
    else onAction(straddlePutsAllIn ? 'allin' : 'straddle', straddleAmt);
  };
  const straddleLabel = straddlePutsAllIn
    ? `All-in ${money((cp?.currentBet || 0) + (cp?.stack || 0), cur)}`
    : `Straddle ${money(straddleAmt, cur)}`;


  const applyRecorderKeypadKey = (prev, key) => {
    const s = String(prev || '');
    if (key === '⌫') {
      return s ? s.slice(0, -1) : '';
    }
    if (key === '.') {
      if (/[KMB]$/i.test(s)) return s;
      if (!s) return '0.';
      if (s.includes('.')) return s;
      return s + '.';
    }
    if (key === 'K') {
      // Cycle the multiplier suffix: none -> K -> M -> B -> K ...
      if (!s || s === '.') return s;
      const m = s.match(/^(.*?)([KMB])?$/i);
      const base = m?.[1];
      if (!base) return s;
      const suf = (m[2] || '').toUpperCase();
      const next = suf === '' ? 'K' : suf === 'K' ? 'M' : suf === 'M' ? 'B' : 'K';
      return base + next;
    }
    if (key === 'M' || key === 'B') {
      // M = million, B = billion when the box already has something in it
      // (an empty box is handled by the keyboard M shortcut = min-raise).
      if (!s || s === '.') return s;
      const base = s.replace(/[KMB]$/i, '');
      if (!base) return s;
      return base + key;
    }
    if (/[KMB]$/i.test(s)) {
      const base = s.slice(0, -1);
      const suf = s.slice(-1);
      if (base === '0') return (key === '0' ? '0' : key) + suf;
      return base + key + suf;
    }
    if (s === '0') return key === '0' ? '0' : key;
    return s + key;
  };

  const wouldKeypadExceedStack = (current, key) => {
    if (key === '⌫') return false;
    const nextStr = applyRecorderKeypadKey(current, key);
    const parsed = parseAmount(nextStr);
    if (parsed == null) return false;
    return parsed > maxTotalCommitment + 1e-9;
  };

  const handleKeypadPress = (key) => {
    setAmount((prev) => {
      if (wouldKeypadExceedStack(prev, key)) return prev;
      return applyRecorderKeypadKey(prev, key);
    });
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
    if (canCheck && !isAoFPreflop) {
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
        if (cp && isAoFPreflop) {
          submitAllin();
        } else if (cp && (!mustAllinToCall && !ootPassiveBound)) {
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
      // AoF preflop: only Fold (F) and All-in (Shift+A) are legal.
      if (isAoFPreflop && key !== 'F') return;

      // Pad keys work without clicking the chips box first (typing in any
      // input, including the chips box itself, is handled by the guard above).
      if (!isFL && !mustAllinToCall && canMinRaise && !ootPassiveBound && !isAoFPreflop) {
        if (/^[0-9]$/.test(e.key)) { e.preventDefault(); handleKeypadPress(e.key); return; }
        if (e.key === '.') { e.preventDefault(); handleKeypadPress('.'); return; }
        if (e.key === 'Backspace') { e.preventDefault(); handleKeypadPress('\u232b'); return; }
        if (key === 'K') { e.preventDefault(); handleKeypadPress('K'); return; }
      }

      if (key === 'ENTER') {
        if (!isFL && !mustAllinToCall && canMinRaise && !ootPassiveBound && amount.trim()) {
          e.preventDefault();
          submitRaise();
        }
      } else if (key === 'F') {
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
          if (amount.trim()) {
            // Already have an amount typed: R performs the bet/raise.
            // submitRaise no-ops on invalid amounts (below the minimum
            // raise, over the stack, or over the pot in pot-limit games).
            submitRaise();
          } else {
            raiseInputRef.current?.focus();
            raiseInputRef.current?.select();
          }
        }
      } else if (key === 'M') {
        if (amount.trim()) {
          // Something typed: M means million, not the min-raise.
          e.preventDefault();
          handleKeypadPress('M');
        } else if (showMinRaise) {
          e.preventDefault();
          submitMinRaise();
        }
      } else if (key === 'B') {
        if (amount.trim()) {
          e.preventDefault();
          handleKeypadPress('B');
        }
      } else if (key === 'S') {
        if (canStraddle && !mustAllinToCall && !ootPassiveBound) {
          e.preventDefault();
          openStraddle();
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
    isBet, ootPassiveBound, onUndo, canUndo, muckArmed, isAoFPreflop, isMississippi, amount
  ]);

  const missPickerPanel = (showMissPicker && canStraddle) ? (
      <MississippiStraddlePicker
        hand={hand}
        amountLabel={money(straddleAmt, cur)}
        onPick={(idx) => { setShowMissPicker(false); onAction(idx, 'straddle', straddleAmt); }}
        onCancel={() => setShowMissPicker(false)}
      />
    ) : null;
  const redRiverPanel = (hand.variant === 'red_river' && (hand.redRiverPendingChoice || (hand.street === 'river' && hand.currentPlayer === -1 && hand.phase !== 'ended' && !bettingFrozen(hand)))) ? (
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
    ) : null;

  const noActorPanel = (!cp || bettingFrozen(hand)) ? (
      <div className="rounded-xl border border-[#2a2f37] bg-[#1e2227] p-4">
        <div className="text-sm text-slate-400">
          {hand.blindsPosted === false
            ? 'Break in progress – resume play to post blinds and start the hand.'
            : hand.phase === 'ended'
            ? 'Hand complete – award the pots to finish.'
            : (hand.message || 'Betting complete.')}
        </div>
      </div>
    ) : null;

  const timerSt = levelTimerState(hand, now);
  const lvlNum = scheduledLevelNumber(hand);
  const blindsText = formatBlinds(hand);
  const isButton = hand.players.findIndex((p) => p.id === cp?.id) === hand.players.findIndex((p) => p.seat === hand.buttonSeat);
  const showRaiseControls = !isFL && !mustAllinToCall && canMinRaise && !ootPassiveBound;
  const showFlRaise = isFL && !mustAllinToCall && flCanRaise && !ootPassiveBound;
  const showStraddleAction = !isFL && canStraddle && !mustAllinToCall && !ootPassiveBound;
  // Betting layout breakpoints: beside-the-table (non-compact) goes "large" at
  // lg, fullscreen (compact) at md. Small screens: row 1 = Fold, Call, Min,
  // Straddle; row 2 = presets, chips, Bet/Raise, All-in/Pot; then the keypad.
  // Large screens: row 1 = Fold, Call (+Min when there is no straddle row);
  // row 2 = Straddle, Min (only when a straddle is available); row 3 =
  // presets, chips, Bet/Raise; row 4 = All-in/Pot.
  const bpHidden = compact ? 'md:hidden' : 'lg:hidden';
  const bpGrid = compact ? 'md:grid' : 'lg:grid';
  const BP_COLS = compact
    ? { 1: 'md:grid-cols-1', 2: 'md:grid-cols-2', 3: 'md:grid-cols-3', 4: 'md:grid-cols-4' }
    : { 1: 'lg:grid-cols-1', 2: 'lg:grid-cols-2', 3: 'lg:grid-cols-3', 4: 'lg:grid-cols-4' };
  const colClassMap = { 1: 'grid-cols-1', 2: 'grid-cols-2', 3: 'grid-cols-3', 4: 'grid-cols-4' };
  const largeRow2 = showStraddleAction && !isFL;
  const smallRow1Cols = 2 + (showFlRaise ? 1 : 0) + (!isFL && showMinRaise ? 1 : 0) + (showStraddleAction ? 1 : 0);
  const largeRow1Cols = 2 + (showFlRaise ? 1 : 0) + (!isFL && showMinRaise && !largeRow2 ? 1 : 0);
  const row1GridClass = `${colClassMap[smallRow1Cols] || 'grid-cols-2'} ${BP_COLS[largeRow1Cols] || ''}`;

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
  // Shortcut sizes land on a real bet: nearest multiple of the lowest chip in play
  // (2.5x of 125 must be 300 or 325, never 312.5).
  const shortcutChip = Math.max(1, Number(minChipInPlay(hand)) || 1);
  const roundToChip = (value) => Math.round(value / shortcutChip) * shortcutChip;
  const preflopShortcutTarget = (mult) => {
    const rawTarget = preflopShortcutBase * mult;
    return Math.min(roundToChip(rawTarget), maxTotalCommitment);
  };
  const applyPreflopShortcut = (mult) => {
    setAmount(String(preflopShortcutTarget(mult)));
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
          <span>{mustAllinToCall ? allinLabel : potLabel}</span>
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
        <span>{allinLabel}</span>
        <KeyBadge label="⇧A" />
      </button>
    );
  };

  const renderStraddleButton = ({ className = '' } = {}) => (
    <button
      onClick={openStraddle}
      className={`${className} rounded-lg text-white text-xs sm:text-sm px-2 py-2 min-h-[38px] cursor-pointer transition-colors items-center justify-center whitespace-nowrap tabular-nums ${
        straddlePutsAllIn ? 'bg-[#c94c4c] hover:bg-[#d95959] font-bold' : 'bg-[#6b4a2a] hover:bg-[#7d5934]'
      }`}
    >
      <span className="truncate">{straddleLabel}</span>
      <KeyBadge label="S" />
    </button>
  );

  // ---- Voice control (toggle): mic stays armed until tapped off. ----
  const [helpOnState, setHelpOnState] = useState(() => { try { return localStorage.getItem('poker_help_mode') === '1'; } catch { return false; } });
  const helpOn = helpOnProp !== undefined ? helpOnProp : helpOnState;
  const setHelpOn = (updater) => {
    const next = typeof updater === 'function' ? updater(helpOn) : updater;
    if (helpOnProp !== undefined) onHelpChange?.(next);
    else setHelpOnState(next);
  };
  useEffect(() => { if (helpOnProp === undefined) { try { localStorage.setItem('poker_help_mode', helpOn ? '1' : '0'); } catch {} } }, [helpOn, helpOnProp]);
  const [voiceOn, setVoiceOn] = useState(false);
  const [voiceInterim, setVoiceInterim] = useState('');
  const [voiceMsg, setVoiceMsg] = useState('');
  const [pendingVoice, setPendingVoice] = useState(null); // { parsed, label, expiresAt }
  const recognitionRef = useRef(null);
  const voiceFragmentRef = useRef(null); // last rejected final fragment (split-phrase buffer)
  const voiceOnRef = useRef(false);
  const pendingRef = useRef(null);
  const voiceMsgTimerRef = useRef(null);

  const showVoiceMsg = (msg) => {
    setVoiceMsg(msg);
    if (voiceMsgTimerRef.current) clearTimeout(voiceMsgTimerRef.current);
    voiceMsgTimerRef.current = setTimeout(() => setVoiceMsg(''), 3000);
  };

  const buildVoiceCtx = () => ({
    canCheck: !!canCheck && !isAoFPreflop,
    canCall: toCall > 0 && !disableCall && !isAoFPreflop,
    canRaise: !!canRaise && !isAoFPreflop,
    canFold: !ootPassiveBound,
    aofOnly: !!isAoFPreflop,
    isBet,
    minRaiseTo: minRaise,
    currentBet: hand.currentBet,
    currentBetOfPlayer: cp?.currentBet || 0,
    maxTotal: maxTotalCommitment,
    potRaiseTo,
    potCap: isPL ? potRaiseTo : Infinity,
    fixedLimit: !!isFL,
    fixedRaiseTo: flRaiseTo,
    canStraddle: !!canStraddle,
    straddlePutsAllIn: !!straddlePutsAllIn,
    toCallAmount: toCall,
    pot: potNow,
    isPL: !!isPL,
  });

  const executeVoiceParsed = (parsed) => {
    // Correction commands ("undo and call", "wrong player, check", ...):
    // undo first, then re-run the replacement action through the latest
    // render's executor so it validates against post-undo state.
    if (parsed.type === 'undoThen' || parsed.action === 'undoThen') {
      const sub = parsed.then;
      if (canUndo && onUndo) { onUndo(); showVoiceMsg('Undone — applying correction…'); }
      else showVoiceMsg('Nothing to undo — applying…');
      if (sub) setTimeout(() => { try { executeVoiceRef.current?.(sub); } catch { /* stale */ } }, 250);
      return true;
    }
    const ctxNow = buildVoiceCtx();
    // Re-validate against live state at execution time (state may have moved on).
    if (parsed.action === 'check' && !ctxNow.canCheck) { showVoiceMsg('Check is no longer available'); return false; }
    if (parsed.action === 'call' && !ctxNow.canCall) { showVoiceMsg('Call is no longer available'); return false; }
    if (parsed.action === 'raise' && !ctxNow.canRaise) { showVoiceMsg('Raise is no longer available'); return false; }
    if (parsed.action === 'fold' && ootPassiveBound) { showVoiceMsg('Only check/call allowed here'); return false; }
    if (parsed.action === 'straddle' && !ctxNow.canStraddle) { showVoiceMsg('Straddle is no longer available'); return false; }
    switch (parsed.action) {
      case 'check': onAction('check'); break;
      case 'call': onAction('call'); break;
      case 'fold': onAction('fold'); break;
      case 'allin': onAction('allin'); break;
      case 'straddle': openStraddle(); break;
      case 'raise': {
        const amt = isFL ? flRaiseTo : Math.min(parsed.amount, ctxNow.potCap === Infinity ? parsed.amount : ctxNow.potCap);
        onAction(isBet ? 'bet' : 'raise', amt);
        break;
      }
      default: return false;
    }
    showVoiceMsg(`Voice: ${parsed.label || parsed.action} — say "undo" to take it back`);
    return true;
  };

  const executeVoiceRef = useRef(null);
  executeVoiceRef.current = executeVoiceParsed;

  const clearPendingVoice = (msg) => {
    pendingRef.current = null;
    setPendingVoice(null);
    if (msg) showVoiceMsg(msg);
  };

  const processVoiceTranscript = (transcript) => {
    if (!cp) { showVoiceMsg('No player to act right now'); return; }
    if (showMissPicker) {
      const quick = parseVoiceCommand(transcript, buildVoiceCtx());
      if (quick.type === 'cancel') setShowMissPicker(false);
      return;
    }
    if (!hand.currentPlayer || hand.currentPlayer < 0 || !cp) {
      const r0 = parseVoiceCommand(transcript, buildVoiceCtx());
      if ((r0.type === 'undo' || r0.type === 'undoThen') && canUndo && onUndo) onUndo();
      return;
    }
    // Fragment buffer: Chrome sometimes finalizes mid-phrase when the speaker
    // pauses ("i'm" then "all in", "all" then "in", "raise to" then "200").
    // If the previous fragment alone rejected <3s ago, try the combination
    // first — only a clean whole-phrase parse executes, so table talk that
    // follows a rejected fragment still cannot trigger an action.
    const frag = voiceFragmentRef.current;
    if (frag && Date.now() - frag.at < 3000) {
      const combined = parseVoiceCommand(`${frag.text} ${transcript}`, buildVoiceCtx());
      if (combined.type === 'action' || combined.type === 'undoThen') {
        voiceFragmentRef.current = null;
        executeVoiceParsed(combined);
        return;
      }
    }
    voiceFragmentRef.current = null;
    const r = parseVoiceCommand(transcript, buildVoiceCtx());
    if (r.type === 'undoThen') { executeVoiceParsed(r); return; }
    if (r.type === 'undo') {
      if (canUndo && onUndo) { onUndo(); showVoiceMsg('Undone'); }
      else showVoiceMsg('Nothing to undo');
      return;
    }
    if (r.type === 'next') { showVoiceMsg('Use the Next Hand button'); return; }
    if (r.type === 'confirm' || r.type === 'cancel') return; // stray confirm/cancel with nothing pending
    if (r.type === 'reject') { voiceFragmentRef.current = { text: transcript, at: Date.now() }; showVoiceMsg(r.reason); return; }
    executeVoiceParsed(r);
  };
  const processVoiceRef = useRef(processVoiceTranscript);
  processVoiceRef.current = processVoiceTranscript;

  useEffect(() => {
    voiceOnRef.current = voiceOn;
    if (!voiceOn) {
      try { recognitionRef.current?.stop(); } catch { /* already stopped */ }
      recognitionRef.current = null;
      voiceFragmentRef.current = null;
      setVoiceInterim('');
      clearPendingVoice();
      return;
    }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      showVoiceMsg('Voice not supported in this browser (try Chrome)');
      setVoiceOn(false);
      return;
    }
    const rec = new SR();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = 'en-US';
    rec.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i += 1) {
        const res = e.results[i];
        const txt = res[0]?.transcript || '';
        if (res.isFinal) {
          if (txt.trim()) processVoiceRef.current(txt.trim());
        } else {
          interim += txt;
        }
      }
      setVoiceInterim(interim.trim());
    };
    rec.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        showVoiceMsg('Microphone permission denied');
        setVoiceOn(false);
      }
    };
    rec.onend = () => {
      if (voiceOnRef.current) {
        try { rec.start(); } catch { /* restart race: onend will fire again */ }
      }
    };
    recognitionRef.current = rec;
    try { rec.start(); } catch { /* already started */ }
    showVoiceMsg('Voice on — speak commands; tap 🎤 to turn off');
    return () => {
      try { rec.stop(); } catch { /* noop */ }
      if (recognitionRef.current === rec) recognitionRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voiceOn]);

  useEffect(() => () => {
    try { recognitionRef.current?.stop(); } catch { /* noop */ }
  }, []);

  if (missPickerPanel) return missPickerPanel;
  if (redRiverPanel) return redRiverPanel;
  if (noActorPanel) return noActorPanel;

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
            {isAoFPreflop
              ? 'All-In or Fold: shove all-in or fold.'
              : canCheck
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

      {helpOn && cp && (
        <div className="rounded-lg px-3 py-2 mb-2 text-xs sm:text-sm bg-amber-950/40 border border-amber-600/50 text-amber-100" aria-label="Help mode">
          <div className="font-semibold mb-1">❓ Help — {cp.name}&apos;s turn</div>
          <div className="space-y-0.5">
            {helpM && (
              <div>
                <span className="text-amber-300 font-semibold">Effective M:</span>{' '}
                {helpM.effectiveM} (M {helpM.m}) — stack ÷ {money(helpM.cost, cur)} per round (blinds + antes)
              </div>
            )}
            {helpEffStack && helpSPR && (
              <div>
                <span className="text-amber-300 font-semibold">Effective stack / SPR:</span>{' '}
                {helpEffStack.name} {money(helpEffStack.stack, cur)} · SPR {helpSPR.spr}
              </div>
            )}
          </div>
        </div>
      )}

      {(voiceOn || voiceMsg || pendingVoice) && (
        <div className={`rounded-lg px-3 py-2 mb-2 text-xs sm:text-sm ${
          pendingVoice ? 'bg-amber-900/40 border border-amber-600/60 text-amber-100' : 'bg-[#15181d] border border-[#2a2f37] text-slate-300'
        }`}>
          {pendingVoice ? (
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="font-semibold">{pendingVoice.label} — confirm?</span>
              <span className="flex gap-1.5">
                <button type="button" onClick={() => { clearPendingVoice(); executeVoiceParsed(pendingVoice.parsed); }} className="rounded-md bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-2.5 py-1 cursor-pointer">Confirm</button>
                <button type="button" onClick={() => clearPendingVoice('Voice command cancelled')} className="rounded-md bg-[#2a2f37] hover:bg-[#363c45] text-white px-2.5 py-1 cursor-pointer">Cancel</button>
              </span>
            </div>
          ) : (
            <span>
              <span className="font-bold text-slate-200">🎤 Voice:</span>{' '}
              {voiceInterim ? <span className="italic text-slate-400">“{voiceInterim}”</span> : voiceMsg || 'listening…'}
            </span>
          )}
        </div>
      )}

      {ootPassiveBound && (
        <div className="text-[11px] text-amber-300/90 mb-1.5">
          {passiveBoundThisStreet && !(ootForCurrent && ootForCurrent.kind === 'passive')
            ? `${cp.name} acted out of turn (check/call) earlier this street – only passive moves are allowed${mustAllinToCall ? ' (all-in to call permitted)' : ''}.`
            : `${cp.name} acted out of turn (check/call) – action is binding, so only a passive move is allowed${mustAllinToCall ? ' (all-in to call permitted)' : ''}.`}
        </div>
      )}

      {/* Voice + help toggles, inline in the betting layout */}
      <div className="flex items-center justify-end gap-1.5 mb-1.5">
        <button
          type="button"
          onClick={() => setVoiceOn((v) => !v)}
          aria-pressed={voiceOn}
          title={voiceOn ? 'Voice control on — tap to turn off' : 'Turn voice control on'}
          className={`rounded-full px-2.5 py-1 flex items-center gap-1 text-[11px] sm:text-xs font-semibold cursor-pointer transition-colors ${
            voiceOn ? 'bg-rose-600 hover:bg-rose-500 text-white animate-pulse' : 'bg-[#15181d] hover:bg-[#2a2f37] border border-[#2a2f37] text-slate-300'
          }`}
        >
          <span className="text-sm leading-none">🎤</span> Voice{voiceOn ? ' on' : ''}
        </button>
        <button
          type="button"
          onClick={() => setHelpOn((v) => !v)}
          aria-pressed={helpOn}
          title={helpOn ? 'Help mode on — tap to turn off' : 'Turn help mode on (effective M, SPR, pot odds)'}
          className={`rounded-full px-2.5 py-1 flex items-center gap-1 text-[11px] sm:text-xs font-semibold cursor-pointer transition-colors ${
            helpOn ? 'bg-amber-500 hover:bg-amber-400 text-black' : 'bg-[#15181d] hover:bg-[#2a2f37] border border-[#2a2f37] text-slate-300'
          }`}
        >
          <span className="text-sm leading-none">❓</span> Help{helpOn ? ' on' : ''}
        </button>
      </div>

      {mustAllinToCall || isAoFPreflop ? (
        /* When calling puts player all-in (< toCall), or in AoF preflop, show ONLY Fold and All-in on the same row */
        <div className="grid grid-cols-2 gap-1.5">
          <button
            onClick={handleFold}
            className="rounded-xl sm:rounded-lg bg-[#2a2f37] hover:bg-[#363c45] active:scale-[0.97] text-white text-sm sm:text-sm font-semibold px-2.5 sm:px-3 py-2 min-h-[44px] sm:min-h-[38px] transition-all flex items-center justify-center whitespace-nowrap cursor-pointer"
          >
            <span className="truncate">Fold</span>
            <KeyBadge label="F" />
          </button>
          <button
            onClick={submitAllin}
            disabled={!!mandatoryBlock}
            title={mandatoryBlock ? mandatoryBlock.reason : ''}
            className="rounded-xl sm:rounded-lg bg-[#c94c4c] hover:bg-[#d95959] active:scale-[0.97] text-white text-sm font-semibold px-2.5 sm:px-3 py-2 min-h-[44px] sm:min-h-[38px] disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center cursor-pointer whitespace-nowrap tabular-nums transition-all"
          >
            <span className="truncate">{allinLabel}</span>
            <KeyBadge label="⇧A" />
          </button>
        </div>
      ) : (
        <>
          {/* Row 1 */}
          <div className={`grid ${row1GridClass} gap-1.5 mb-1.5`}>
            <button
              onClick={handleFold}
              className={`rounded-xl sm:rounded-lg text-white text-xs sm:text-sm font-semibold px-2 sm:px-3 py-2 min-h-[44px] sm:min-h-[38px] active:scale-[0.97] transition-all flex items-center justify-center whitespace-nowrap cursor-pointer ${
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
                className="rounded-xl sm:rounded-lg bg-[#4a5a4a] hover:bg-[#5a6a5a] active:scale-[0.97] text-white text-xs sm:text-sm font-semibold sm:font-normal px-2 sm:px-3 py-2 min-h-[44px] sm:min-h-[38px] flex items-center justify-center shadow cursor-pointer whitespace-nowrap transition-all"
              >
                <span>Check</span>
                <KeyBadge label="C" />
              </button>
            ) : (
              <button
                onClick={() => onAction('call')}
                disabled={disableCall}
                title={mandatoryBlock ? mandatoryBlock.reason : ''}
                className="rounded-xl sm:rounded-lg bg-[#4a5a4a] hover:bg-[#5a6a5a] active:scale-[0.97] text-white text-xs sm:text-sm font-semibold sm:font-normal px-2 sm:px-3 py-2 min-h-[44px] sm:min-h-[38px] disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center shadow cursor-pointer whitespace-nowrap tabular-nums transition-all"
              >
                <span className="truncate">{callLabel}</span>
                <KeyBadge label="C" />
              </button>
            )}

            {showFlRaise && (
              <button
                onClick={() => onAction(isBet ? 'bet' : 'raise', flRaiseTo)}
                className="rounded-xl sm:rounded-lg bg-[#4a5a4a] hover:bg-[#5a6a5a] active:scale-[0.97] text-white text-xs sm:text-sm font-semibold sm:font-normal px-2 sm:px-3 py-2 min-h-[44px] sm:min-h-[38px] flex items-center justify-center whitespace-nowrap cursor-pointer tabular-nums transition-all"
              >
                <span className="truncate">{flLabel}{flCap ? ' (capped)' : ''}</span>
                <KeyBadge label="R" />
              </button>
            )}

            {!isFL && showMinRaise && (
              <button
                onClick={submitMinRaise}
                className={`${largeRow2 ? bpHidden + ' ' : ''}rounded-xl sm:rounded-lg bg-[#3a4a3a] hover:bg-[#4a5a4a] active:scale-[0.97] text-white text-xs sm:text-sm font-semibold sm:font-normal px-2 sm:px-3 py-2 min-h-[44px] sm:min-h-[38px] flex items-center justify-center cursor-pointer whitespace-nowrap tabular-nums transition-all`}
              >
                <span className="truncate">{minRaiseLabel}</span>
                <KeyBadge label="M" />
              </button>
            )}

            {showStraddleAction && renderStraddleButton({
              className: compact ? 'flex md:hidden' : 'flex lg:hidden',
            })}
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
                        title={`Fill ${m}x (${preflopShortcutTarget(m)})`}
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
                        className="flex-1 min-w-[52px] h-[44px] sm:h-[38px] rounded-xl sm:rounded-lg bg-[#15181d] border border-[#2a2f37] px-2.5 py-1.5 text-white text-sm tabular-nums"
                      />
                      <button
                        onClick={submitRaise}
                        disabled={overLimit}
                        className="rounded-xl sm:rounded-lg bg-[#4a5a4a] hover:bg-[#5a6a5a] active:scale-[0.97] text-white text-xs sm:text-sm font-semibold sm:font-normal px-3 py-2 min-h-[44px] sm:min-h-[38px] disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center cursor-pointer whitespace-nowrap shrink-0 transition-all"
                      >
                        <span>{isBet ? 'Bet' : 'Raise'}</span>
                        <KeyBadge label="R" />
                      </button>
                    </>
                  )}

                  {renderAllInButton({ className: compact ? 'md:hidden' : 'lg:hidden' })}
                </div>
              </div>

              {/* Large screens only: row 2 = Straddle + Min (exists only when a
                  straddle is available; otherwise Min sits in row 1). */}
              {largeRow2 && (
                <div className={`hidden ${bpGrid} gap-1.5 ${BP_COLS[showMinRaise ? 2 : 1]}`}>
                  {renderStraddleButton({ className: 'flex w-full' })}
                  {showMinRaise && (
                    <button
                      onClick={submitMinRaise}
                      className="rounded-lg bg-[#3a4a3a] hover:bg-[#4a5a4a] text-white text-xs sm:text-sm px-2 sm:px-3 py-2 min-h-[38px] flex items-center justify-center cursor-pointer whitespace-nowrap tabular-nums"
                    >
                      <span className="truncate">{minRaiseLabel}</span>
                      <KeyBadge label="M" />
                    </button>
                  )}
                </div>
              )}

              {/* Large screens only: last row = All-in/Pot full width. */}
              <div className={`hidden ${bpGrid} gap-1.5`}>
                {renderAllInButton({ fullWidth: true })}
              </div>

              {isPL && overLimit && (
                <div className="text-[10px] text-rose-400">
                  {`Over pot limit – max ${money(potRaiseTo, cur)}`}
                </div>
              )}

              {/* Keypad (below the large breakpoint): tournament rows are
                  [0-7] / [8 9 . K ⌫]; cash rows are [0-6] / [7 8 9 . ⌫]. */}
              {showRaiseControls && (
                <div className={`pt-0.5 ${bpHidden}`}>
                  <BetKeypadGrid
                    onKey={handleKeypadPress}
                    cash={!isTourney}
                    decimalDisabled={amount.includes('.') || /[KMB]$/i.test(amount)}
                    isKeyDisabled={(key) => wouldKeypadExceedStack(amount, key)}
                  />
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

