import React, { useMemo, useRef, useState, useEffect, useLayoutEffect } from 'react';
import { Clock } from 'lucide-react';
import {
  money,
  formatPotAmount,
  getMultipleBoardWinPercentages,
  formatSidePotAmount,
  formatPlayerTagAmount,
  formatBetAmount,
  SUIT_SYMBOL,
  SUIT_RED,
  SUIT_COLOR_CLASS,
  suitColorClass,
  rankDisplay,
  hasSoleDeepestStack,
  positionForSeat,
  calcEquity,
  STREET_LABEL,
  sortHoleCards,
  bettingFrozen,
  calculateAllInOuts,
  evaluateWinners,
  effectiveHoleSize,
  getLastActionPlayerName,
  getLastAggressivePlayerName,
  getDisplayLastAction,
  potTotal as getContestedPotTotal,
  isIndianPokerVariant,
  isNoBoardVariant,
  normalizeIndianPokerConfig,
  indianPokerRankDisplay,
} from '@/lib/poker';

const POSITION_ORDER = {
  SB: 1,
  BB: 2,
  UTG: 3,
  'UTG+1': 4,
  '+1': 4,
  'UTG+2': 5,
  '+2': 5,
  'UTG+3': 6,
  '+3': 6,
  'UTG+4': 7,
  '+4': 7,
  'UTG+5': 8,
  '+5': 8,
  LJ: 9,
  HJ: 10,
  CO: 11,
  BTN: 12,
  D: 12,
  'D/SB': 12,
};

function formatPosition(pos) {
  if (!pos) return '—';
  if (pos === 'D' || pos === 'D/SB') return 'BTN';
  if (pos === 'UTG+1') return '+1';
  if (pos === 'UTG+2') return '+2';
  if (pos === 'UTG+3') return '+3';
  if (pos === 'UTG+4') return '+4';
  if (pos === 'UTG+5') return '+5';
  return pos;
}

function getButtonIndex(hand) {
  if (!hand || !hand.players) return -1;
  return hand.players.findIndex((p) => p.seat === hand.buttonSeat);
}

function raiseLabelLocal(level) {
  if (!level || level <= 1) return 'Bet';
  if (level === 2) return 'Raise';
  return `${level}-bet`;
}

function AllInHoleCard({ card, highlight = null, animate = true, suitColors = 2, hand = null }) {
  if (!card || card.hidden) {
    return (
      <div className="w-8 h-6 rounded border border-[#2a2f37] bg-[#1e2227] flex items-center justify-center text-slate-500 font-bold text-xs select-none shadow-sm">
        ?
      </div>
    );
  }
  const suitColor = !card.suit
    ? 'text-slate-900'
    : card.suit === 'r'
    ? 'text-rose-600'
    : card.suit === 'b'
    ? 'text-slate-900'
    : suitColorClass(card.suit, suitColors);
  const suitSym = card.suit ? (SUIT_SYMBOL[card.suit] || card.suit) : '';
  const rankText = hand ? indianPokerRankDisplay(card.rank, hand) : rankDisplay(card.rank);
  const isHl = highlight && highlight.has(`${card.rank}${card.suit}`);

  return (
    <div
      className={`relative px-1.5 h-6 min-w-[30px] rounded border flex flex-row items-center justify-center gap-0.5 select-none transition-all shadow-md ${
        isHl
          ? 'bg-amber-100 border-amber-400 ring-2 ring-amber-400 -translate-y-0.5 z-10 scale-105'
          : 'bg-white border-slate-300'
      } ${animate ? 'animate-[fadeInDown_350ms_ease-out]' : ''}`}
    >
      <span className={`text-[12px] font-black font-bold leading-none ${suitColor}`}>
        <strong className="font-bold">{rankText}</strong>
      </span>
      {suitSym && (
        <span className={`text-[11px] font-bold leading-none ${suitColor}`}>
          {suitSym}
        </span>
      )}
    </div>
  );
}

function AllInBoardCard({ card, highlight = null, delay = 0, compact = false, suitColors = 2 }) {
  if (!card || card.hidden) {
    return (
      <div className={`${compact ? 'w-9 h-11' : 'w-12 h-14'} rounded-lg border-2 border-dashed border-[#2a2f37] bg-[#161a22]/50 flex items-center justify-center text-slate-600 text-xs font-mono font-bold`}>
        —
      </div>
    );
  }
  const suitColor = suitColorClass(card.suit, suitColors);
  const suitSym = SUIT_SYMBOL[card.suit] || card.suit;
  const isHl = highlight && highlight.has(`${card.rank}${card.suit}`);

  return (
    <div
      style={!compact ? { animation: 'lcDealIn 200ms ease-out both', animationDelay: `${delay}ms` } : undefined}
      className={`relative ${compact ? 'w-9 h-11 px-1' : 'w-12 h-14 px-1.5'} rounded-lg border flex flex-row items-center justify-center gap-1 select-none shadow-lg transition-transform ${
        isHl
          ? 'bg-amber-50 border-amber-400 ring-2 ring-amber-400 scale-105 z-10'
          : 'bg-white border-slate-300'
      }`}
    >
      <span className={`${compact ? 'text-xs' : 'text-base'} font-black font-bold leading-none ${suitColor}`}>
        <strong className="font-bold">{rankDisplay(card.rank)}</strong>
      </span>
      <span className={`${compact ? 'text-xs' : 'text-base'} font-bold leading-none ${suitColor}`}>
        {suitSym}
      </span>
    </div>
  );
}

function AllInOutCard({ card, suitColors = 2 }) {
  if (!card) return null;
  const suitColor = card.isChop ? 'text-amber-200' : suitColorClass(card.suit, suitColors);
  const suitSym = SUIT_SYMBOL[card.suit] || card.suit;
  return (
    <span
      title={card.isChop ? 'Chop out' : 'Winning out'}
      className={`inline-flex items-center gap-0.5 px-1 h-4 rounded text-[10px] font-bold leading-none border shadow-sm tabular-nums ${
        card.isChop
          ? 'bg-amber-950/90 border-amber-500/70 text-amber-200'
          : 'bg-white border-slate-300'
      }`}
    >
      <span className={suitColor}>{rankDisplay(card.rank)}</span>
      {suitSym && (
        <span className={card.isChop ? 'text-amber-300' : suitColor}>{suitSym}</span>
      )}
    </span>
  );
}

function formatEquity(val, isSecured = false, isMultipleBoards = false, isGuaranteedChop = false) {
  if (val == null) return '—';
  const num = Number(val);
  if (isNaN(num)) return '—';
  if (isMultipleBoards) {
    if (num >= 99.9) return '100%';
    if (num > 0 && num < 1) return '<1%';
    if (Math.round(num) === 33) return '33%';
    if (Math.round(num) === 67 || Math.round(num) === 66) return '67%';
    if (Math.round(num) === 50) return '50%';
    return `${Math.round(num)}%`;
  }
  if (isGuaranteedChop) return 'S';
  if (isSecured) return '100%';
  if (num > 0 && num < 1) return '<1%';
  if (num >= 99.95 && num < 100) return '>99%';
  return `${Math.round(num)}%`;
}

function getPlayerLastActionText(player, currency, hand, hideAmounts = false, activeUnit = 'chips') {
  if (!player) return 'Waiting';
  if (player.status === 'folded') return 'Fold';
  const la = getDisplayLastAction(hand, player, { hideAmounts });
  const isAllInPlayer = player.status === 'allin' || player.stack <= 0 || la?.type === 'allin';
  const isSoleDeepest = hand ? hasSoleDeepestStack(hand, player.id) : false;
  const frozen = hand ? bettingFrozen(hand) : false;
  const actionEnded = hand ? (frozen || hand.currentPlayer === -1 || hand.phase === 'ended' || hand.phase === 'awarded') : false;

  // When action ends, suppress spurious "All-in" on the deepest stack while preserving normalized bet/raise/call text
  if (actionEnded && isSoleDeepest && (!la || la.type === 'allin')) {
    return '';
  }

  const isCapped = player._wasCapped || player._allInCapped;
  if (isCapped) return 'All-in';
  if (!la) {
    if (isAllInPlayer) return 'All-in';
    if (frozen) return isSoleDeepest ? '' : 'All-in';
    return 'Waiting';
  }
  if (la.displaySuppressed) return '';
  const numCallAmt = Number(la.callAmount != null ? la.callAmount : la.amount) || 0;
  const numAmt = Number(la.amount) || 0;
  const callAmt = la.callAmount != null ? formatBetAmount(la.callAmount, currency, hand, activeUnit) : (la.amount != null ? formatBetAmount(la.amount, currency, hand, activeUnit) : '');
  const amt = la.amount != null ? formatBetAmount(la.amount, currency, hand, activeUnit) : '';
  switch (la.type) {
    case 'fold': return 'Fold';
    case 'check': return 'Check';
    case 'allin': return (!hideAmounts && numAmt <= 0) ? '' : (amt ? `All in for ${amt}` : 'All-in');
    case 'call': return (isAllInPlayer && hideAmounts)
      ? (amt ? `All in for ${amt}` : 'All-in')
      : ((!hideAmounts && numCallAmt <= 0) ? '' : (callAmt ? `Call ${callAmt}` : 'Call'));
    case 'bet':
    case 'raise': {
      if (isAllInPlayer && hideAmounts) {
        return amt ? `All in for ${amt}` : 'All-in';
      }
      if (!hideAmounts && numAmt <= 0) return '';
      const lbl = la.action || raiseLabelLocal(la.raiseLevel);
      return amt ? `${lbl} ${amt}` : lbl;
    }
    case 'sb': return amt ? `SB ${amt}` : 'SB';
    case 'bb': return amt ? `BB ${amt}` : 'BB';
    case '3b': return amt ? `3B ${amt}` : '3B';
    case '4b': return amt ? `4B ${amt}` : '4B';
    case 'btn_blind': return amt ? `BTN Blind ${amt}` : 'BTN Blind';
    case 'straddle': return (!hideAmounts && numAmt <= 0) ? '' : (amt ? `Straddle ${amt}` : 'Straddle');
    default: return 'Active';
  }
}

export default function AllInView({
  hand,
  holeCards = {},
  equity = null,
  sidePots = [],
  pot = 0,
  positions = [],
  highlightKeys = null,
  winningPlayerIds = new Set(),
  hideAmounts = false,
  showPosition = true,
  suitColors = 2,
  actionDisplayMode = 'all',
  stackVisibleIds = null,
  alwaysShow = false,
  showPot = undefined,
  clockSecondsLeft = null,
  clockActive = false,
  clockType = null,
  onUseTimeBank = null,
  displayUnit = 'chips',
  matchTableHeight = false,
  isFullScreen = false,
  onExitFullScreen = null,
}) {
  const isTournament = hand?.mode === 'tournament';
  const cur = isTournament ? '' : (hand?.currency || '');
  const activeUnit = displayUnit || hand?.displayUnit || 'chips';
  const isIndianPoker = isIndianPokerVariant(hand?.variant);
  const noBoardGame = isNoBoardVariant(hand?.variant);
  const ipCfg = isIndianPoker ? normalizeIndianPokerConfig(hand?.indianPokerConfig) : null;
  const n = hand?.players?.length || 0;
  const buttonIdx = getButtonIndex(hand);
  const isPreflop = hand?.street === 'preflop';

  const stackShown = (p) => (alwaysShow ? true : (stackVisibleIds ? stackVisibleIds.has(p.id) : !hideAmounts));
  const potShown = showPot !== undefined ? showPot : !hideAmounts;

  // Ordered list of player IDs who have acted or are acting
  const [preflopActorOrder, setPreflopActorOrder] = useState([]);
  const [fadingFoldIds, setFadingFoldIds] = useState(new Set());
  const [collapsingFoldIds, setCollapsingFoldIds] = useState(new Set());
  const [dismissedFoldIds, setDismissedFoldIds] = useState(new Set());
  const [newlyEnteredIds, setNewlyEnteredIds] = useState(new Set());

  const handNumRef = useRef(hand?.handNumber);
  const tagDomRefs = useRef({});
  const prevTopsRef = useRef({});
  const prevStreetRef = useRef(hand?.street);
  const lockedOrderRef = useRef(null);
  const timeoutsRef = useRef([]);

  useEffect(() => {
    return () => {
      timeoutsRef.current.forEach((id) => clearTimeout(id));
      timeoutsRef.current = [];
    };
  }, []);

  // Reset state on new hand
  useEffect(() => {
    if (hand?.handNumber !== handNumRef.current) {
      handNumRef.current = hand?.handNumber;
      timeoutsRef.current.forEach((id) => clearTimeout(id));
      timeoutsRef.current = [];
      lockedOrderRef.current = null;
      setPreflopActorOrder([]);
      setFadingFoldIds(new Set());
      setCollapsingFoldIds(new Set());
      setDismissedFoldIds(new Set());
      setNewlyEnteredIds(new Set());
      tagDomRefs.current = {};
      prevTopsRef.current = {};
      prevStreetRef.current = hand?.street;
    }
  }, [hand?.handNumber]);

  // Snapshot tag positions before preflop->postflop street transition for FLIP animation
  useEffect(() => {
    if (hand?.street === 'preflop') {
      const tops = {};
      const activeIds = new Set(
        (hand?.players || []).filter((p) => p.status !== 'folded').map((p) => String(p.id))
      );
      Object.keys(tagDomRefs.current).forEach((id) => {
        if (!activeIds.has(String(id))) return;
        const el = tagDomRefs.current[id];
        if (el) {
          tops[id] = el.getBoundingClientRect().top;
        }
      });
      prevTopsRef.current = tops;
    }
  }, [hand?.street, hand?.players, preflopActorOrder]);

  // FLIP animate re-ordering ONLY when leaving preflop to flop (one time shuffle, never on turn/river!)
  useLayoutEffect(() => {
    const prevStreet = prevStreetRef.current;
    const currentStreet = hand?.street;

    if (prevStreet === 'preflop' && currentStreet && currentStreet !== 'preflop') {
      setFadingFoldIds(new Set());
      setCollapsingFoldIds(new Set());

      const activeIds = new Set(
        (hand.players || []).filter((p) => p.status !== 'folded').map((p) => String(p.id))
      );
      Object.keys(tagDomRefs.current).forEach((id) => {
        if (!activeIds.has(String(id))) return;
        const el = tagDomRefs.current[id];
        const prevTop = prevTopsRef.current[id];
        if (el && prevTop != null) {
          const currentTop = el.getBoundingClientRect().top;
          const deltaY = prevTop - currentTop;
          if (Math.abs(deltaY) > 1) {
            el.style.transform = `translateY(${deltaY}px)`;
            el.style.transition = 'none';
            requestAnimationFrame(() => {
              el.style.transition = 'transform 700ms cubic-bezier(0.25, 1, 0.5, 1)';
              el.style.transform = '';
            });
          }
        }
      });
      prevTopsRef.current = {};
    }
    prevStreetRef.current = hand?.street;
  }, [hand?.street]);

  // Actor updates and smooth fold collapse
  useEffect(() => {
    if (!hand?.players) return;

    const currId = hand.currentPlayer >= 0 ? hand.players[hand.currentPlayer]?.id : null;

    // Detect players who folded
    hand.players.forEach((p) => {
      const inPreflop = isPreflop && preflopActorOrder.includes(p.id);
      const inPostflop = !isPreflop && !dismissedFoldIds.has(p.id);
      const shouldAnimateFold = p.status === 'folded' && (inPreflop || inPostflop) && !fadingFoldIds.has(p.id) && !dismissedFoldIds.has(p.id);

      if (shouldAnimateFold) {
        setFadingFoldIds((prev) => new Set([...prev, p.id]));

        timeoutsRef.current.push(setTimeout(() => {
          setCollapsingFoldIds((prev) => new Set([...prev, p.id]));
        }, 400));

        timeoutsRef.current.push(setTimeout(() => {
          setDismissedFoldIds((prev) => new Set([...prev, p.id]));
          if (isPreflop) {
            setPreflopActorOrder((prev) => prev.filter((id) => id !== p.id));
          }
          setFadingFoldIds((prev) => {
            const next = new Set(prev);
            next.delete(p.id);
            return next;
          });
          setCollapsingFoldIds((prev) => {
            const next = new Set(prev);
            next.delete(p.id);
            return next;
          });
        }, 900));
      }
    });

    if (currId != null) {
      if (!newlyEnteredIds.has(currId)) {
        setNewlyEnteredIds((n) => new Set([...n, currId]));
        timeoutsRef.current.push(setTimeout(() => {
          setNewlyEnteredIds((n) => {
            const next = new Set(n);
            next.delete(currId);
            return next;
          });
        }, 600));
      }

      if (isPreflop) {
        setPreflopActorOrder((prev) => {
          if (prev.length === 0) {
            const actedNames = new Set(
              (hand.actionHistory || [])
                .filter((a) => a.street === 'preflop' && !a.action?.toLowerCase().includes('fold'))
                .map((a) => a.player)
            );
            const pastActed = hand.players
              .filter((p) => p.status !== 'folded' && p.id !== currId && actedNames.has(p.name))
              .map((p) => p.id);

            return [...pastActed, currId];
          }

          if (prev.includes(currId)) {
            return prev;
          }
          return [...prev, currId];
        });
      }
    }
  }, [hand?.street, hand?.currentPlayer, hand?.players, isPreflop, preflopActorOrder, fadingFoldIds, dismissedFoldIds, newlyEnteredIds]);

  // Check if all-in condition or betting action has frozen/ended
  const isAllIn = useMemo(() => {
    if (!hand?.players) return false;
    const nonFolded = hand.players.filter((p) => p.status !== 'folded');
    return nonFolded.some((p) => p.status === 'allin' || p.stack <= 0);
  }, [hand]);

  const frozen = hand ? bettingFrozen(hand) : false;
  const actionEnded = Boolean(
    frozen ||
    hand?.phase === 'ended' ||
    hand?.phase === 'awarded'
  );

  // List of players to display
  const contestants = useMemo(() => {
    if (!hand?.players) return [];

    let playersToInclude = [];
    if (isPreflop && !actionEnded) {
      let order = preflopActorOrder;
      if (order.length === 0 && hand.currentPlayer >= 0) {
        order = [hand.players[hand.currentPlayer].id];
      }
      if (order.length === 0) {
        order = hand.players.filter((p) => p.status !== 'folded').map((p) => p.id);
      }
      playersToInclude = order.map((id) => hand.players.find((p) => p.id === id)).filter(Boolean);
    } else {
      playersToInclude = hand.players.filter((p) => p.status !== 'folded');
    }

    return playersToInclude.map((p) => {
      const idx = hand.players.findIndex((x) => x.id === p.id);
      const posLabel = positions[idx] || positionForSeat(n, buttonIdx, idx, hand?.variant) || '';
      const order = POSITION_ORDER[posLabel] ?? 99;
      const isAtRisk = (p.status === 'allin' || p.stack <= 0) &&
        !hand.players.some((o) => o.status !== 'folded' && o.status !== 'allin' && (o.initialStack - o.stack) >= (p.initialStack - p.stack));
      return {
        player: p,
        position: posLabel,
        posOrder: order,
        isAtRisk,
      };
    });
  }, [hand, positions, n, buttonIdx, isAllIn, isPreflop, preflopActorOrder, actionEnded]);

  const sortedContestants = useMemo(() => {
    const hasChipRank = contestants.some((c) => c.player?.chipRank != null);
    if (hasChipRank) {
      return [...contestants].sort((a, b) => (a.player?.chipRank || 99) - (b.player?.chipRank || 99));
    }
    if (isPreflop && !actionEnded) {
      return contestants;
    }
    // Lock the postflop order once determined so tags NEVER reorder or reverse on turn/river
    if (!lockedOrderRef.current) {
      const order = [...contestants].sort((a, b) => b.posOrder - a.posOrder).map((c) => c.player.id);
      lockedOrderRef.current = order;
    }
    const idMap = new Map(contestants.map((c) => [c.player.id, c]));
    const result = [];
    lockedOrderRef.current.forEach((id) => {
      const c = idMap.get(id);
      if (c) result.push(c);
    });
    contestants.forEach((c) => {
      if (!lockedOrderRef.current.includes(c.player.id)) result.push(c);
    });
    return result;
  }, [contestants, isPreflop, actionEnded]);

  const totalPot = useMemo(() => {
    if (pot > 0) return pot;
    return getContestedPotTotal(hand);
  }, [pot, hand]);

  const isTriple = (Number(hand?.bombBoards) >= 3) || (hand?.boardC && hand?.boardC.length > 0) || (Number(hand?.runTimes) >= 3);
  const isMultipleBoards = Boolean(hand?.doubleBoard || isTriple || (Number(hand?.runTimes) >= 2));

  const targetBoardLen = (hand?.variant === 'three_two_one' || hand?.variant === 'ocean') ? 6 : 5;

  const multipleBoardWinPct = useMemo(() => {
    const cardsALen = (hand?.communityCards || []).filter((c) => !c.hidden).length;
    const cardsBLen = (hand?.boardB || []).filter((c) => !c.hidden).length;
    const cardsCLen = (hand?.boardC || []).filter((c) => !c.hidden).length;
    const isMultiRun = Number(hand?.runTimes) >= 2;
    const isTripleRun = Number(hand?.runTimes) >= 3;
    const allComplete = isTripleRun
      ? (cardsALen >= targetBoardLen && cardsBLen >= targetBoardLen && cardsCLen >= targetBoardLen)
      : isMultiRun
      ? (cardsALen >= targetBoardLen && cardsBLen >= targetBoardLen)
      : (cardsALen >= targetBoardLen);
    if (!allComplete && hand?.phase !== 'awarded') {
      return null;
    }
    return getMultipleBoardWinPercentages(hand, holeCards);
  }, [hand, holeCards, targetBoardLen]);

  const computedEquity = useMemo(() => {
    if (equity?.byId) return equity;
    if (multipleBoardWinPct) {
      return { byId: multipleBoardWinPct, split: 0, isComplete: true };
    }
    if (!hand || !holeCards) return null;
    const eligibleContestants = contestants.filter((c) => holeCards[c.player.id] && holeCards[c.player.id].length > 0);
    if (eligibleContestants.length < 2) return null;
    const holes = eligibleContestants.map((c) => holeCards[c.player.id]);
    const variant = hand.variant || 'nlh';
    const iters = 5000;
    try {
      const byId = {};
      let split = 0;
      const holeSize = effectiveHoleSize(hand);
      const ipDead = undefined;
      const ipOptCfg = isIndianPoker ? hand.indianPokerConfig : undefined;
      if (isTriple) {
        const resA = calcEquity(holes, hand.communityCards || [], iters, variant, holeSize, ipDead, ipOptCfg);
        const resB = calcEquity(holes, hand.boardB || [], iters, variant, holeSize, ipDead, ipOptCfg);
        const resC = calcEquity(holes, hand.boardC || [], iters, variant, holeSize, ipDead, ipOptCfg);
        eligibleContestants.forEach((c, i) => {
          byId[c.player.id] = (resA.results[i].win + resB.results[i].win + resC.results[i].win) / 3;
        });
        split = (resA.split + resB.split + resC.split) / 3;
      } else if (isMultipleBoards) {
        const resA = calcEquity(holes, hand.communityCards || [], iters, variant, holeSize, ipDead, ipOptCfg);
        const resB = calcEquity(holes, hand.boardB || [], iters, variant, holeSize, ipDead, ipOptCfg);
        eligibleContestants.forEach((c, i) => {
          byId[c.player.id] = (resA.results[i].win + resB.results[i].win) / 2;
        });
        split = (resA.split + resB.split) / 2;
      } else {
        const res = calcEquity(holes, hand.communityCards || [], iters, variant, holeSize, ipDead, ipOptCfg);
        eligibleContestants.forEach((c, i) => {
          byId[c.player.id] = res.results[i].win;
        });
        split = res.split;
      }
      return { byId, split };
    } catch {
      return null;
    }
  }, [equity, hand, holeCards, contestants, isAllIn, isTriple, isMultipleBoards, multipleBoardWinPct, actionEnded, isIndianPoker, ipCfg]);

  const boardWinningsInfo = useMemo(() => {
    if (!isMultipleBoards || !hand) {
      return { playerWinnings: {}, totalAwardedSoFar: 0 };
    }
    const numBoards = isTriple ? 3 : 2;
    const boardShare = totalPot / numBoards;
    const eligiblePids = contestants.map((c) => c.player.id).filter((id) => holeCards[id] && holeCards[id].length > 0);
    if (eligiblePids.length < 2) {
      return { playerWinnings: {}, totalAwardedSoFar: 0 };
    }

    const cardsA = (hand.communityCards || []).filter((c) => c && !c.hidden);
    const cardsB = (hand.boardB || []).filter((c) => c && !c.hidden);
    const cardsC = (hand.boardC || []).filter((c) => c && !c.hidden);

    const playerWinnings = {};
    let totalAwardedSoFar = 0;
    const variant = hand.variant || 'nlh';
    const holeSize = effectiveHoleSize(hand);
    const evalOpts = isIndianPoker ? { indianPokerConfig: ipCfg } : undefined;

    // Board 1 / A
    if (cardsA.length >= targetBoardLen) {
      const winnersA = evaluateWinners(eligiblePids, holeCards, cardsA, variant, holeSize, evalOpts);
      if (winnersA && winnersA.length > 0) {
        const splitAmount = Math.round((boardShare / winnersA.length) * 100) / 100;
        winnersA.forEach((wId) => {
          playerWinnings[wId] = (playerWinnings[wId] || 0) + splitAmount;
        });
        totalAwardedSoFar += boardShare;
      }
    }

    // Board 2 / B
    if (cardsB.length >= targetBoardLen) {
      const winnersB = evaluateWinners(eligiblePids, holeCards, cardsB, variant, holeSize, evalOpts);
      if (winnersB && winnersB.length > 0) {
        const splitAmount = Math.round((boardShare / winnersB.length) * 100) / 100;
        winnersB.forEach((wId) => {
          playerWinnings[wId] = (playerWinnings[wId] || 0) + splitAmount;
        });
        totalAwardedSoFar += boardShare;
      }
    }

    // Board 3 / C
    if (isTriple && cardsC.length >= targetBoardLen) {
      const winnersC = evaluateWinners(eligiblePids, holeCards, cardsC, variant, holeSize, evalOpts);
      if (winnersC && winnersC.length > 0) {
        const splitAmount = Math.round((boardShare / winnersC.length) * 100) / 100;
        winnersC.forEach((wId) => {
          playerWinnings[wId] = (playerWinnings[wId] || 0) + splitAmount;
        });
        totalAwardedSoFar += boardShare;
      }
    }

    return { playerWinnings, totalAwardedSoFar };
  }, [isMultipleBoards, hand, totalPot, isTriple, contestants, holeCards, targetBoardLen, isIndianPoker, ipCfg]);

  const cardsALen = (hand?.communityCards || []).filter((c) => c && !c.hidden).length;
  const cardsBLen = (hand?.boardB || []).filter((c) => c && !c.hidden).length;
  const cardsCLen = (hand?.boardC || []).filter((c) => c && !c.hidden).length;

  // Compute active board and previous completed boards for multi-board runout
  const { currentActiveBoard, currentActiveName, previousCompletedBoards } = useMemo(() => {
    if (!isMultipleBoards) {
      return {
        currentActiveBoard: hand?.communityCards || [],
        currentActiveName: 'Board',
        previousCompletedBoards: [],
      };
    }

    const completed = [];
    let active = hand?.communityCards || [];
    let activeName = 'Board 1';

    if (cardsALen >= targetBoardLen) {
      completed.push({ id: 'a', name: 'Board 1', cards: (hand?.communityCards || []).slice(0, targetBoardLen) });
      active = hand?.boardB || [];
      activeName = 'Board 2';

      if (cardsBLen >= targetBoardLen && isTriple) {
        completed.push({ id: 'b', name: 'Board 2', cards: (hand?.boardB || []).slice(0, targetBoardLen) });
        active = hand?.boardC || [];
        activeName = 'Board 3';
      }
    }

    return {
      currentActiveBoard: active,
      currentActiveName: activeName,
      previousCompletedBoards: completed,
    };
  }, [isMultipleBoards, hand, cardsALen, cardsBLen, isTriple, targetBoardLen]);

  const activeBoardLen = (currentActiveBoard || []).filter((c) => c && !c.hidden).length;

  const allInOuts = useMemo(() => {
    if (!hand || !holeCards || noBoardGame || hand.phase === 'awarded') return [];
    if (activeBoardLen < 3 || activeBoardLen >= targetBoardLen) return [];
    try {
      return calculateAllInOuts(hand, holeCards) || [];
    } catch {
      return [];
    }
  }, [hand, holeCards, noBoardGame, activeBoardLen, targetBoardLen]);

  const outsByPlayerId = useMemo(() => {
    const map = {};
    allInOuts.forEach((entry) => {
      if (entry?.player?.id != null) map[entry.player.id] = entry;
    });
    return map;
  }, [allInOuts]);

  // Dynamic tag width based on number of hole cards so 4+ card games don't truncate names to ...
  const maxHoleCards = useMemo(() => {
    let max = effectiveHoleSize(hand);
    (contestants || []).forEach((c) => {
      const h = holeCards?.[c.player?.id];
      if (Array.isArray(h) && h.length > max) {
        max = h.length;
      }
    });
    return max;
  }, [hand, contestants, holeCards]);

  const tagWidthClass = maxHoleCards >= 6
    ? 'w-[430px]'
    : maxHoleCards === 5
    ? 'w-[370px]'
    : maxHoleCards === 4
    ? 'w-[325px]'
    : 'w-[260px]';

  // Render individual player tag
  const renderPlayerTag = (item) => {
    const p = item.player;
    const eqVal = computedEquity ? (computedEquity.byId ? (computedEquity.byId[p.id] ?? computedEquity.byId[p.seat]) : (computedEquity[p.id] ?? computedEquity[p.seat])) : null;
    const tieVal = computedEquity?.tieById ? (computedEquity.tieById[p.id] ?? computedEquity.tieById[p.seat]) : null;
    const splitVal = computedEquity?.split != null ? Number(computedEquity.split) : null;
    const isGuaranteedChop = Boolean(
      !isMultipleBoards &&
      eqVal != null &&
      Number(eqVal) <= 0.05 &&
      ((tieVal != null && Number(tieVal) >= 99.9) || (splitVal != null && splitVal >= 99.9))
    );
    const isAtRisk = item.isAtRisk;
    const cards = sortHoleCards(holeCards[p.id] || []);
    const isFolded = p.status === 'folded';
    const isFadingFold = fadingFoldIds.has(p.id);
    const isCollapsing = collapsingFoldIds.has(p.id);
    const isNewlyEntered = newlyEnteredIds.has(p.id);
    const isCurrentActor = hand?.currentPlayer >= 0 && hand?.players[hand.currentPlayer]?.id === p.id;
    const isWinner = Boolean(
      winningPlayerIds?.has?.(p.id) ||
      hand?.winners?.some?.((w) => w.playerId === p.id)
    );
    const isSoleDeepest = hand ? hasSoleDeepestStack(hand, p.id) : false;
    const pLaAgg = Boolean(
      p.lastAction && !['call', 'fold', 'check'].includes(p.lastAction.type) && (
        p.lastAction.didIncrease
        || p.lastAction.rawType === 'raise'
        || p.lastAction.rawType === 'bet'
        || p.lastAction.type === 'raise'
        || p.lastAction.type === 'bet'
      )
    );
    const isAllInRaisePlayer = pLaAgg && (p.status === 'allin' || p.stack <= 0 || p.lastAction?.type === 'allin' || isAtRisk);

    const toCall = isCurrentActor ? Math.max(0, (hand.currentBet || 0) - (p.currentBet || 0)) : 0;
    const rawAction = isFadingFold ? 'Fold' : getPlayerLastActionText(p, cur, hand, hideAmounts, activeUnit);
    const wonAmount = boardWinningsInfo.playerWinnings[p.id];
    const hasWonBoard = wonAmount != null && wonAmount > 0;
    const winText = hasWonBoard ? `Win ${money(wonAmount, cur)}` : null;

    let wonTotal = 0;
    if (hand?.winners && hand.winners.length > 0) {
      hand.winners.forEach((w) => {
        if (w.playerId === p.id) {
          wonTotal += Number(w.amount) || 0;
        }
      });
    } else if (hasWonBoard) {
      wonTotal = wonAmount || 0;
    }
    const playerProfit = wonTotal - (p.totalBet || 0);

    const isLastActionOnly = actionDisplayMode === 'last_action' || actionDisplayMode === 'last_only';
    const isLastAggressiveOnly = actionDisplayMode === 'last_aggressive';
    const targetActionPlayerName = isLastAggressiveOnly
      ? getLastAggressivePlayerName(hand)
      : isLastActionOnly
      ? getLastActionPlayerName(hand)
      : null;
    const restrictToTargetPlayer = isLastActionOnly || isLastAggressiveOnly;

    const baseActionText = isCurrentActor && toCall > 0
      ? `${money(toCall, cur)} TO CALL`
      : rawAction;

    const displayActionText = winText || (restrictToTargetPlayer
      ? (targetActionPlayerName && p.name === targetActionPlayerName ? baseActionText : '')
      : baseActionText);

    const otherContestants = contestants.filter((c) => c.player.status !== 'folded' && c.player.id !== p.id);
    const othersZeroEq = otherContestants.length > 0 && otherContestants.every((o) => {
      const oEq = computedEquity?.byId?.[o.player.id];
      return oEq == null || oEq <= 0.05;
    });
    const isScoop = eqVal != null && eqVal >= 99.9;
    const isSecured = isGuaranteedChop
      ? false
      : isMultipleBoards
      ? isScoop
      : (isWinner || (eqVal != null && eqVal >= 99 && othersZeroEq) || isScoop);

    return (
      <div
        key={p.id}
        ref={(el) => {
          if (el) tagDomRefs.current[p.id] = el;
          else delete tagDomRefs.current[p.id];
        }}
        style={{
          maxHeight: isCollapsing ? '0px' : (matchTableHeight ? '76px' : '90px'),
          opacity: isCollapsing ? 0 : 1,
          transform: isCollapsing ? 'scaleY(0)' : 'none',
          transformOrigin: 'bottom center',
          overflow: isCollapsing ? 'hidden' : 'visible',
          transition: 'max-height 400ms cubic-bezier(0.4, 0, 0.2, 1), opacity 350ms ease, transform 350ms ease',
          pointerEvents: isCollapsing ? 'none' : undefined,
        }}
        className={`${tagWidthClass} shrink-0 rounded-lg border overflow-hidden shadow-lg flex flex-col justify-between select-none relative transition-all duration-300 ${
          isNewlyEntered ? 'animate-[slideInDown_300ms_cubic-bezier(0.16,1,0.3,1)]' : ''
        } ${
          isFadingFold
            ? 'border-rose-900 bg-rose-950/40 opacity-50'
            : isWinner || hasWonBoard
            ? 'border-emerald-400 bg-emerald-950/60 ring-2 ring-emerald-400/80 shadow-[0_0_14px_rgba(52,211,153,0.35)]'
            : isCurrentActor
            ? 'border-amber-400 ring-2 ring-amber-400/80 shadow-[0_0_14px_rgba(245,158,11,0.4)]'
            : isFolded
            ? 'border-slate-800 bg-[#14171d]/60 opacity-40'
            : isAllInRaisePlayer && isSoleDeepest
            ? 'border-amber-400/90 bg-amber-950/75 shadow-[0_0_10px_rgba(245,158,11,0.28)]'
            : isAllInRaisePlayer || isAtRisk
            ? 'border-rose-500/80 bg-[#281c1c] shadow-[0_0_10px_rgba(244,63,94,0.25)]'
            : 'border-slate-800 bg-black'
        }`}
      >
        {/* TOP SECTION */}
        <div
          className={`px-2.5 ${matchTableHeight ? 'py-1 min-h-[38px]' : 'py-1.5 min-h-[46px]'} flex items-center justify-between transition-colors ${
            isCurrentActor
              ? 'bg-gradient-to-r from-[#cfac3e] via-[#f3d058] to-[#cfac3e]'
              : 'bg-black border-b border-zinc-800'
          }`}
        >
          {/* Left: Player Name */}
          <div className="flex items-center min-w-0 pr-1">
            <span
              className={`font-black uppercase text-sm tracking-wide truncate ${
                isCurrentActor ? 'text-black' : 'text-white'
              }`}
              title={p.name}
            >
              {p.name}
            </span>
          </div>

          {/* Center: Hole cards */}
          {(isAllIn || actionEnded) && cards.length > 0 && (
            <div className="flex items-center gap-1 px-1">
              {cards.map((c, j) => (
                <AllInHoleCard key={j} card={c} highlight={highlightKeys} animate={isAllIn || actionEnded} suitColors={suitColors} hand={hand} />
              ))}
            </div>
          )}

          {/* Right: Equity % & Position */}
          <div className="flex flex-col items-end shrink-0 pl-1 leading-none z-10 gap-0.5">
            {(isAllIn || actionEnded) && (
              <span
                title={isGuaranteedChop ? 'Guaranteed chop / split' : undefined}
                className={`font-black tabular-nums text-xs sm:text-[13px] ${
                  isCurrentActor ? 'text-black' : isGuaranteedChop ? 'text-amber-300' : 'text-white'
                }`}
              >
                {formatEquity(eqVal, isSecured, isMultipleBoards, isGuaranteedChop)}
              </span>
            )}
            {(showPosition || item.position === 'BTN' || item.position === 'D' || item.position === 'D/SB') && (
              <span
                className={`text-[10px] uppercase tracking-wider font-extrabold ${
                  isCurrentActor ? 'text-black' : 'text-slate-300'
                }`}
              >
                {formatPosition(item.position)}
              </span>
            )}
          </div>
        </div>

        {/* BOTTOM BAR: Left stack, right action area */}
        <div className={`bg-black px-2.5 ${matchTableHeight ? 'py-0.5 min-h-[24px]' : 'py-1 min-h-[30px]'} relative flex items-center justify-between border-t border-black`}>
          <div className="text-[#f3d058] font-black tabular-nums text-xs tracking-tight shrink-0 z-10">
            {stackShown(p) ? formatPlayerTagAmount(p.stack, cur, hand, false, activeUnit) : '—'}
          </div>
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none px-10">
            {(isWinner || hasWonBoard) && wonTotal > 0 ? (
              <span className="tabular-nums font-black text-xs text-emerald-400 flex items-center gap-1 font-extrabold tracking-wide">
                ✓ {money(playerProfit, cur)}
              </span>
            ) : (
              <span
                className={`tabular-nums font-black text-[10px] uppercase tracking-wide truncate ${
                  hasWonBoard
                    ? 'text-emerald-300 font-extrabold'
                    : (displayActionText.startsWith('All in') || displayActionText.startsWith('All-in') || displayActionText === 'ALL-IN') && isAllInRaisePlayer && isSoleDeepest
                    ? 'text-amber-300'
                    : displayActionText.startsWith('All in') || displayActionText.startsWith('All-in') || displayActionText === 'ALL-IN'
                    ? 'text-rose-400'
                    : displayActionText.includes('TO CALL')
                    ? 'text-cyan-300 animate-pulse'
                    : displayActionText === 'Fold'
                    ? 'text-slate-400'
                    : 'text-white'
                }`}
              >
                {displayActionText}
              </span>
            )}
          </div>
        </div>
      </div>
    );
  };

  const renderPlayerOuts = (item) => {
    const outEntry = outsByPlayerId[item.player.id];
    if (!outEntry || !outEntry.outs || outEntry.outs.length === 0) return null;
    const isSingular = outEntry.outs.length === 1;
    const labelText = outEntry.isChopOnly
      ? (isSingular ? 'Chop out' : 'Chop outs')
      : (isSingular ? 'Out' : 'Outs');
    const visibleOuts = outEntry.outs.slice(0, 12);
    const overflow = outEntry.outs.length - visibleOuts.length;
    return (
      <div className="flex flex-col items-start gap-1 max-w-[230px]">
        <span className={`text-[10px] font-extrabold uppercase tracking-wider leading-none ${
          outEntry.isChopOnly ? 'text-amber-300' : 'text-emerald-300'
        }`}>
          {outEntry.outs.length} {labelText}
        </span>
        <div className="flex flex-wrap items-center gap-1">
          {visibleOuts.map((c, idx) => (
            <AllInOutCard key={`${c.rank}${c.suit}-${idx}`} card={c} suitColors={suitColors} />
          ))}
          {overflow > 0 && (
            <span className="text-[10px] font-bold text-slate-300 px-1">+{overflow}</span>
          )}
        </div>
      </div>
    );
  };

  // Split into left and right sides when 5+ players
  const isFiveOrMore = sortedContestants.length >= 5;
  const splitIndex = isFiveOrMore ? Math.ceil(sortedContestants.length / 2) : sortedContestants.length;
  const leftContestants = sortedContestants.slice(0, splitIndex);
  const rightContestants = isFiveOrMore ? sortedContestants.slice(splitIndex) : [];

  const hasAwarded = isMultipleBoards && boardWinningsInfo.totalAwardedSoFar > 0;
  const remainingPot = Math.max(0, Math.round(totalPot - boardWinningsInfo.totalAwardedSoFar));
  const displayPot = hasAwarded ? remainingPot : totalPot;

  return (
    <div className={`relative w-full ${matchTableHeight ? (isFullScreen ? 'h-full min-h-[220px] lg:h-[480px] p-2.5 sm:p-3' : 'h-[310px] sm:h-[380px] lg:h-[480px] p-2.5 sm:p-3') : 'min-h-[500px] p-4'} rounded-2xl sm:rounded-[2rem] border-2 border-[#364536] bg-gradient-to-b from-[#14181e] via-[#111419] to-[#0c0f13] overflow-hidden flex flex-col justify-between shadow-2xl select-none transition-all duration-700 ease-in-out`}>
      <div className="absolute inset-4 rounded-[1.6rem] border border-[#273229]/50 pointer-events-none bg-[#182318]/10" />

      {/* Top Bar */}
      <div className="relative z-10 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          {isFullScreen && onExitFullScreen && (
            <button
              type="button"
              onClick={onExitFullScreen}
              className="lg:hidden px-2.5 py-1 rounded-lg bg-[#202630] hover:bg-[#2d3644] border border-slate-700 text-slate-200 font-semibold text-xs cursor-pointer shrink-0"
            >
              Exit
            </button>
          )}
          {isAllIn && (
            <span className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-950/80 border border-rose-600/80 text-rose-300 font-extrabold text-xs uppercase tracking-wider shadow-[0_0_12px_rgba(244,63,94,0.3)]">
              <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-ping" />
              ALL-IN
            </span>
          )}
          <span className="text-xs font-bold text-slate-300 px-3 py-1 rounded-full bg-[#1e242d] border border-[#2e3745] shrink-0">
            All-In View
          </span>
          <span className="text-xs font-semibold text-slate-400 truncate">
            {isIndianPoker ? 'Round:' : 'Street:'}{' '}
            <span className="text-emerald-400 font-bold">
              {isIndianPoker ? 'Forehead Betting' : (STREET_LABEL[hand?.street] || 'Preflop')}
            </span>
          </span>
          {computedEquity && Number(computedEquity.split) > 0 && (
            <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/50 bg-amber-950/60 px-2 py-0.5 text-[10px] font-bold text-amber-300 ml-1">
              <span>Split:</span>
              <span className="tabular-nums text-amber-200">{formatEquity(computedEquity.split)}</span>
            </span>
          )}
        </div>
      </div>

      {/* WHEN ACTION HAS ENDED: Redesigned Layout (Graphics slide to new position) */}
      {actionEnded ? (
        <div className={`relative z-10 flex-1 flex flex-col justify-between ${matchTableHeight ? 'mt-2 gap-2' : 'mt-3 gap-4'} min-h-0 transition-all duration-700 ease-in-out`}>
          {/* TOP / MIDDLE SECTION: Player Tags */}
          <div className={`flex-1 flex flex-row items-stretch justify-between gap-6 overflow-x-auto py-1 ${matchTableHeight ? 'min-h-0 overflow-y-auto' : 'min-h-[280px]'}`}>
            {/* Left Side: Player Tags (or Left half if 5+) */}
            <div className={`flex flex-col justify-start ${matchTableHeight ? 'gap-1.5' : 'gap-2.5'} shrink-0`}>
              {leftContestants.map((item) => (
                <div key={item.player.id} className="flex items-center gap-3">
                  {renderPlayerTag(item)}
                  {renderPlayerOuts(item)}
                </div>
              ))}
            </div>

            {/* Right Side: Second half of Player Tags (when 5+) */}
            {isFiveOrMore && (
              <div className="flex flex-col justify-start gap-2.5 shrink-0">
                {rightContestants.map((item) => (
                  <div key={item.player.id} className="flex items-center gap-3">
                    {renderPlayerTag(item)}
                    {renderPlayerOuts(item)}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* BOTTOM BAR: Pot on Bottom-Left, Active Board Bottom-Center, Previous Boards on Right */}
          <div className="w-full rounded-2xl border border-[#2b3748] bg-gradient-to-r from-[#111620] via-[#141b26] to-[#111620] p-3.5 shadow-2xl flex flex-col md:flex-row items-center justify-between gap-4 shrink-0 transition-all duration-700">
            {/* Bottom-Left: Pot Size */}
            <div className="flex flex-col items-start min-w-[140px] xl:min-w-[180px] shrink-0">
              <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                {hasAwarded ? 'Remaining Pot' : 'Total Pot'}
              </span>
              <div className="text-2xl sm:text-3xl font-black text-white tabular-nums tracking-tight drop-shadow">
                {potShown ? formatPotAmount(displayPot, cur, hand, activeUnit) : '—'}
              </div>
              {hasAwarded && potShown && (
                <div className="text-[10px] text-emerald-400 font-bold mt-0.5">
                  Awarded: {formatPotAmount(boardWinningsInfo.totalAwardedSoFar, cur, hand, activeUnit)}
                </div>
              )}
              {potShown && sidePots.length > 0 && (
                <div className="text-[10px] text-amber-300 font-semibold mt-0.5">
                  Side pots: {sidePots.map((sp) => formatSidePotAmount(sp.amount, cur, hand, activeUnit)).join(' / ')}
                </div>
              )}
            </div>

            {/* Bottom-Center: Active Board */}
            {!noBoardGame && (
              <div className="flex flex-col items-center gap-1.5 shrink-0">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                    {currentActiveName}
                  </span>
                  <span className="text-[11px] font-black text-emerald-400 uppercase">
                    {STREET_LABEL[hand?.street] || 'Preflop'}
                  </span>
                </div>
                <div className="flex gap-1.5 items-center justify-center">
                  {(() => {
                    const maxSlots = (hand?.variant === 'three_two_one' || hand?.variant === 'ocean') ? 6 : Math.max(5, (currentActiveBoard || []).length);
                    const slots = Array.from({ length: maxSlots }, (_, idx) => idx);
                    return slots.map((i) => {
                      const c = currentActiveBoard?.[i];
                      const cardKey = c && !c.hidden ? `card-${i}-${c.rank}${c.suit}` : c?.hidden ? `hidden-${i}` : `empty-${i}`;
                      return (
                        <div key={i} className="w-12 h-14 flex items-center justify-center">
                          <AllInBoardCard
                            key={cardKey}
                            card={c}
                            highlight={highlightKeys}
                            delay={Math.min(i, 4) * 55}
                            suitColors={suitColors}
                          />
                        </div>
                      );
                    });
                  })()}
                </div>
              </div>
            )}

            {/* Bottom-Right: Saved Previous Completed Boards (when running multiple times) */}
            <div className="flex items-center justify-end min-w-[140px] xl:min-w-[180px] shrink-0">
              {previousCompletedBoards.length > 0 ? (
                <div className="flex flex-col gap-1.5 items-end">
                  <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                    Completed Boards
                  </span>
                  <div className="flex flex-col gap-1">
                    {previousCompletedBoards.map((b) => (
                      <div key={b.id} className="flex items-center gap-1.5 bg-[#171f2c] border border-slate-700/80 rounded-xl px-2 py-1 shadow-md">
                        <span className="text-[10px] font-extrabold text-amber-300 uppercase shrink-0">
                          {b.name}:
                        </span>
                        <div className="flex gap-1">
                          {b.cards.map((c, ci) => (
                            <AllInBoardCard key={ci} card={c} compact={true} suitColors={suitColors} />
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                hand?.variant !== 'red_river' && (
                  <div className="text-right">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Showdown</div>
                    <div className="text-xs font-semibold text-slate-300">Action Complete</div>
                  </div>
                )
              )}
            </div>
          </div>
        </div>
      ) : (
        /* WHEN ACTION IS STILL IN PROGRESS: Standard Layout */
        <div className={`relative z-10 flex-1 flex flex-col md:flex-row gap-4 items-stretch ${matchTableHeight ? 'mt-2' : 'mt-3'} min-h-0`}>
          {/* Left: Player tags stacked vertically */}
          <div className={`flex-1 flex flex-row items-end gap-4 overflow-x-auto pb-1 ${matchTableHeight ? 'min-h-0 overflow-y-auto' : 'overflow-y-hidden min-h-[380px]'}`}>
            {(() => {
              const col1 = sortedContestants.slice(0, 5);
              const col2 = sortedContestants.slice(5, 10);

              return (
                <>
                  <div className={`flex flex-col-reverse justify-start ${matchTableHeight ? 'gap-1.5' : 'gap-2.5'}`}>
                    {col1.map((item) => (
                      <div key={item.player.id} className="flex items-center gap-2">
                        {renderPlayerTag(item)}
                        {renderPlayerOuts(item)}
                      </div>
                    ))}
                  </div>

                  {col2.length > 0 && (
                    <div className={`flex flex-col-reverse justify-start ${matchTableHeight ? 'gap-1.5' : 'gap-2.5'}`}>
                      {col2.map((item) => (
                        <div key={item.player.id} className="flex items-center gap-2">
                          {renderPlayerTag(item)}
                          {renderPlayerOuts(item)}
                        </div>
                      ))}
                    </div>
                  )}
                </>
              );
            })()}
          </div>

          {/* Right: Board & Pot & Action Clock */}
          <div className="flex flex-col justify-end items-end gap-3 shrink-0">
            {clockSecondsLeft != null && (
              <div className="flex items-center justify-between w-full min-w-[200px] rounded-xl border border-emerald-500/80 bg-[#161d26]/95 px-3.5 py-2 shadow-xl backdrop-blur-md animate-pulse">
                <div className="flex items-center gap-2">
                  <Clock size={16} className={clockSecondsLeft > 10 ? 'text-emerald-400' : clockSecondsLeft > 5 ? 'text-amber-400' : 'text-rose-400'} />
                  <span className="text-xs text-slate-300 font-semibold truncate max-w-[120px]">
                    {hand?.players?.[hand?.currentPlayer]?.name || 'Action'}
                  </span>
                </div>
                <span className={`text-xl font-black tabular-nums tracking-tight ${clockSecondsLeft > 10 ? 'text-emerald-400' : clockSecondsLeft > 5 ? 'text-amber-400' : 'text-rose-400'}`}>
                  {clockSecondsLeft}s
                </span>
              </div>
            )}
            {!noBoardGame && (
              <div className="flex flex-col items-end gap-1.5">
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Board</span>
                  <span className="text-[11px] font-bold text-emerald-400">
                    {STREET_LABEL[hand?.street] || 'Preflop'}
                  </span>
                </div>
                <div className="flex gap-1.5">
                  {Array.from({ length: targetBoardLen }, (_, i) => i).map((i) => {
                    const c = hand?.communityCards?.[i];
                    const cardKey = c && !c.hidden ? `card-${i}-${c.rank}${c.suit}` : c?.hidden ? `hidden-${i}` : `empty-${i}`;
                    return (
                      <div key={i} className="w-12 h-14 flex items-center justify-center">
                        <AllInBoardCard
                          key={cardKey}
                          card={c}
                          highlight={highlightKeys}
                          delay={Math.min(i, 4) * 55}
                          suitColors={suitColors}
                        />
                      </div>
                    );
                  })}
                </div>
                {hand?.doubleBoard && (
                  <div className="flex gap-1.5 mt-1">
                    {Array.from({ length: targetBoardLen }, (_, i) => i).map((i) => {
                      const c = (hand?.boardB || [])[i];
                      const cardKey = c && !c.hidden ? `b-card-${i}-${c.rank}${c.suit}` : c?.hidden ? `b-hidden-${i}` : `b-empty-${i}`;
                      return (
                        <div key={`b-${i}`} className="w-12 h-14 flex items-center justify-center">
                          <AllInBoardCard key={cardKey} card={c} highlight={highlightKeys} delay={Math.min(i, 4) * 55} suitColors={suitColors} />
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-col items-end rounded-xl border border-[#2a3442] bg-[#161d26]/95 px-4 py-2.5 shadow-xl min-w-[190px]">
              <div className="text-[9px] font-bold uppercase tracking-widest text-slate-400">
                Total Pot
              </div>
              <div className="text-2xl font-black text-white tabular-nums drop-shadow">
                {potShown ? formatPotAmount(displayPot, cur, hand, activeUnit) : '—'}
              </div>
              {potShown && sidePots.length > 0 && (
                <div className="text-[11px] text-amber-300 font-semibold mt-0.5">
                  Side pots: {sidePots.map((sp) => formatSidePotAmount(sp.amount, cur, hand, activeUnit)).join(' / ')}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
