import { calcEquity, evaluate7, evaluateOmahaStyle, isPotLimitVariant, potLimitMaxRaiseTo } from '@/lib/poker';
import { roundDownTo, roundToNearest, roundUpTo } from '@/lib/tableRules';
import {
  PLO_3BET_PCT,
  PLO_BB_DEFEND_PCT,
  PLO_RFI_PCT,
  analyzeLineHistory,
  calcRangeAdjustedEquity,
  estimateVillainRange,
  inNlh3BetChart,
  inNlhBbDefendChart,
  inNlhPushChart,
  inNlhRfiChart,
  resolveSeatPosition,
} from '@/lib/botRanges';

const CHEN_HIGH = {
  A: 10, K: 8, Q: 7, J: 6, T: 5, 9: 4.5, 8: 4, 7: 3.5, 6: 3, 5: 2.5, 4: 2, 3: 1.5, 2: 1,
};
const RANK_ORDER = ['A', 'K', 'Q', 'J', 'T', '9', '8', '7', '6', '5', '4', '3', '2'];
const RANK_VAL = { '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9, T: 10, J: 11, Q: 12, K: 13, A: 14 };
const DOMINATED_OFFSUIT_BROADWAYS = new Set(['KJo', 'QTo', 'QJo', 'JTo', 'A9o', 'KTo', 'A8o', 'A7o']);

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

/** Bill Chen's preflop power score for two hole cards. */
export function chenScore(cards) {
  if (!Array.isArray(cards) || cards.length < 2) return 0;
  const [a, b] = cards.length > 2 ? [cards[0], cards[1]] : cards;
  const hi = CHEN_HIGH[a.rank] >= CHEN_HIGH[b.rank] ? a : b;
  const lo = hi === a ? b : a;
  let score;
  if (a.rank === b.rank) {
    score = Math.max(5, CHEN_HIGH[a.rank] * 2);
  } else {
    score = CHEN_HIGH[hi.rank];
    const gap = Math.abs(RANK_ORDER.indexOf(hi.rank) - RANK_ORDER.indexOf(lo.rank));
    if (hi.suit === lo.suit) score += 2;
    if (gap === 1) score -= 1;
    else if (gap === 2) score -= 2;
    else if (gap === 3) score -= 4;
    else if (gap >= 4) score -= 5;
    if (gap <= 1 && CHEN_HIGH[hi.rank] < 7) score += 1;
  }
  return Math.round(score * 2) / 2;
}

// All 169 starting hand classes, weighted by exact combo count (6 pairs,
// 4 suited, 12 offsuit = 1,326 total) and tie-broken smoothly by pair status,
// high card, low card, and suitedness so thresholds never drop a cluster of
// pocket pairs (like 22-55) all at once.
const TOP_PERCENT = (() => {
  const types = [];
  for (let i = 0; i < RANK_ORDER.length; i++) {
    for (let j = 0; j < RANK_ORDER.length; j++) {
      const hiIdx = Math.min(i, j);
      const loIdx = Math.max(i, j);
      const hi = RANK_ORDER[hiIdx];
      const lo = RANK_ORDER[loIdx];
      const hiVal = RANK_VAL[hi];
      const loVal = RANK_VAL[lo];
      const isPair = i === j;
      const isSuited = i < j;
      const key = isPair ? `${hi}${lo}` : `${hi}${lo}${isSuited ? 's' : 'o'}`;
      const combos = isPair ? 6 : isSuited ? 4 : 12;
      const score = chenScore([{ rank: hi, suit: 's' }, { rank: lo, suit: isSuited ? 's' : 'h' }]);
      types.push({ key, score, isPair: isPair ? 1 : 0, hiVal, loVal, isSuited: isSuited ? 1 : 0, combos });
    }
  }
  types.sort((a, b) => (
    (b.score - a.score)
    || (b.isPair - a.isPair)
    || (b.hiVal - a.hiVal)
    || (b.loVal - a.loVal)
    || (b.isSuited - a.isSuited)
  ));
  const totalCombos = types.reduce((s, t) => s + t.combos, 0);
  const map = {};
  let cum = 0;
  for (const t of types) {
    cum += t.combos;
    map[t.key] = cum / totalCombos;
  }
  return map;
})();

export function handKey(cards) {
  if (!Array.isArray(cards) || cards.length < 2) return '72o';
  const [a, b] = cards;
  const hiFirst = CHEN_HIGH[a.rank] >= CHEN_HIGH[b.rank] ? a : b;
  const lo = hiFirst === a ? b : a;
  if (hiFirst.rank === lo.rank) return `${hiFirst.rank}${lo.rank}`;
  return `${hiFirst.rank}${lo.rank}${hiFirst.suit === lo.suit ? 's' : 'o'}`;
}

/** Share of all starting hands this one beats or ties: 0.006 (AA) to 1 (72o). */
export function topPercent(cards) {
  return TOP_PERCENT[handKey(cards)] ?? 1;
}

const SD_RANKS = ['A', 'K', 'Q', 'J', 'T', '9', '8', '7', '6'];
const SD_HIGH = { A: 11, K: 9, Q: 7.5, J: 6.5, T: 5.5, 9: 4.5, 8: 4, 7: 3.5, 6: 3 };
const SD_PAIR_SCORE = { A: 21, K: 18.5, Q: 16, J: 14, T: 12.2, 9: 10.6, 8: 9.2, 7: 8.0, 6: 7.0 };

function shortDeckHandScore(hi, lo, isPair, isSuited) {
  if (isPair) return SD_PAIR_SCORE[hi] ?? 7;
  const hiVal = RANK_VAL[hi] || 6;
  const loVal = RANK_VAL[lo] || 6;
  let score = (SD_HIGH[hi] ?? 3) + loVal * 0.25;
  // Flush beats full house in 6+ Hold'em, so suitedness carries a larger premium.
  if (isSuited) score += 3.2;
  const gap = hiVal - loVal;
  if (gap === 1) score += 1.6;
  else if (gap === 2) score += 0.6;
  else if (gap === 3) score -= 0.4;
  else score -= 1.8;
  // A-6-7-8-9 wheel connectivity bonus.
  if (hi === 'A' && loVal <= 9) score += 1.1;
  return Math.round(score * 100) / 100;
}

// All 45 starting hand classes in 36-card Short Deck (630 total combos).
const SD_TOP_PERCENT = (() => {
  const types = [];
  for (let i = 0; i < SD_RANKS.length; i++) {
    for (let j = 0; j < SD_RANKS.length; j++) {
      const hiIdx = Math.min(i, j);
      const loIdx = Math.max(i, j);
      const hi = SD_RANKS[hiIdx];
      const lo = SD_RANKS[loIdx];
      const hiVal = RANK_VAL[hi];
      const loVal = RANK_VAL[lo];
      const isPair = i === j;
      const isSuited = i < j;
      const key = isPair ? `${hi}${lo}` : `${hi}${lo}${isSuited ? 's' : 'o'}`;
      const combos = isPair ? 6 : isSuited ? 4 : 12;
      const score = shortDeckHandScore(hi, lo, isPair, isSuited);
      types.push({ key, score, isPair: isPair ? 1 : 0, hiVal, loVal, isSuited: isSuited ? 1 : 0, combos });
    }
  }
  types.sort((a, b) => (
    (b.score - a.score)
    || (b.isPair - a.isPair)
    || (b.hiVal - a.hiVal)
    || (b.loVal - a.loVal)
    || (b.isSuited - a.isSuited)
  ));
  const totalCombos = types.reduce((s, t) => s + t.combos, 0);
  const map = {};
  let cum = 0;
  for (const t of types) {
    cum += t.combos;
    map[t.key] = cum / totalCombos;
  }
  return map;
})();

/** Share of all 36-card Short Deck starting hands this one beats or ties: ~0.01 (AA) to 1 (J6o/Q6o). */
export function shortDeckTopPercent(cards) {
  return SD_TOP_PERCENT[handKey(cards)] ?? 1;
}

function classifyHoleCards(cards) {
  if (!Array.isArray(cards) || cards.length < 2) {
    return {
      key: '72o', suited: false, hasAce: false, broadway: false, smallPair: false,
      suitedConnector: false, suitedLowAce: false, suitedWheelAce: false,
      weakSuitedJunk: false, dominatedOffsuitBroadway: false, deepBluffCandidate: false,
    };
  }
  const [a, b] = cards;
  const va = RANK_VAL[a.rank] || 2;
  const vb = RANK_VAL[b.rank] || 2;
  const hi = Math.max(va, vb);
  const lo = Math.min(va, vb);
  const gap = hi - lo;
  const suited = a.suit === b.suit;
  const key = handKey(cards);
  const hasAce = hi === 14;
  return {
    key,
    suited,
    hasAce,
    broadway: va >= 10 && vb >= 10,
    smallPair: va === vb && va >= 2 && va <= 8,
    suitedConnector: suited && gap >= 1 && gap <= 2 && lo >= 4 && hi <= 11,
    suitedLowAce: suited && hasAce && lo >= 2 && lo <= 9,
    suitedWheelAce: suited && hasAce && lo >= 2 && lo <= 5,
    weakSuitedJunk: suited && hi <= 9 && gap >= 2 && gap <= 3,
    dominatedOffsuitBroadway: DOMINATED_OFFSUIT_BROADWAYS.has(key),
    deepBluffCandidate: key === 'A5s' || key === 'A4s' || key === '76s' || key === 'KQs',
  };
}

// ---------------------------------------------------------------------------
// 4-card Pot-Limit Omaha (PLO) preflop evaluation & percentile table
// ---------------------------------------------------------------------------
const PLO_SUITS = ['s', 'h', 'd', 'c'];

function suitQualityBonus(highRank) {
  if (highRank >= 14) return 7.5;
  if (highRank === 13) return 5.0;
  if (highRank === 12) return 3.6;
  if (highRank === 11) return 2.7;
  if (highRank === 10) return 2.1;
  if (highRank === 9) return 1.6;
  if (highRank >= 6) return 1.2;
  return 0.8;
}

function pairQualityScore(r) {
  if (r === 14) return 15.0;
  if (r === 13) return 10.5;
  if (r === 12) return 7.6;
  if (r === 11) return 5.6;
  if (r === 10) return 4.2;
  if (r === 9) return 3.0;
  if (r === 8) return 2.2;
  if (r === 7) return 1.6;
  if (r === 6) return 1.2;
  if (r === 5) return 0.9;
  if (r === 4) return 0.7;
  if (r === 3) return 0.55;
  return 0.45;
}

/**
 * Preflop strength score for a 4-card PLO starting hand.
 * Rewards AA/KK/high pairs with side connectivity, double-suitedness with nut
 * suits, high rundowns/1-gappers, and penalizes trips, quads, 3+/4-flush
 * hands, and unsuited danglers.
 */
function plo4PreflopScore(hand) {
  const vals = hand.map((c) => RANK_VAL[c.rank] || 2).sort((a, b) => b - a);

  const rankCounts = {};
  const suitRanks = { s: [], h: [], d: [], c: [] };
  for (const c of hand) {
    const v = RANK_VAL[c.rank] || 2;
    rankCounts[v] = (rankCounts[v] || 0) + 1;
    if (suitRanks[c.suit]) suitRanks[c.suit].push(v);
  }

  let score = 0;

  // 1. Pair / two-pair / trips / quads structure
  const pairs = [];
  let maxMult = 1;
  for (const [rk, cnt] of Object.entries(rankCounts)) {
    const r = Number(rk);
    if (cnt > maxMult) maxMult = cnt;
    if (cnt === 2) pairs.push(r);
  }
  pairs.sort((a, b) => b - a);

  if (maxMult === 4) {
    // Quads in hand: dead card blockages, virtually unplayable in PLO.
    score -= 28;
  } else if (maxMult === 3) {
    // Trips in hand: loses a vital set out and playability.
    const tripRank = Number(Object.keys(rankCounts).find((k) => rankCounts[k] === 3));
    score += pairQualityScore(tripRank) * 0.35 - 10;
  } else if (pairs.length === 2) {
    score += pairQualityScore(pairs[0]) + pairQualityScore(pairs[1]) * 0.85;
    // Double-pair connectivity (AAKK, KKQQ, QQJJ, JJTT, TT99) adds huge equity.
    const pGap = pairs[0] - pairs[1];
    if (pGap === 1) score += pairs[0] >= 10 ? 3.2 : 1.6;
    else if (pGap === 2) score += pairs[0] >= 10 ? 2.0 : 0.8;
    else if (pairs[0] === 14 && pairs[1] >= 11) score += 3.0;
  } else if (pairs.length === 1) {
    score += pairQualityScore(pairs[0]);
  }

  // 2. Suitedness (exact Omaha rules: only 2 cards of a suit may play)
  let cleanSuits = 0;
  let hasNutSuit = false;
  for (const s of PLO_SUITS) {
    const list = suitRanks[s];
    if (!list.length) continue;
    const top = Math.max(...list);
    if (list.length === 2) {
      cleanSuits += 1;
      score += suitQualityBonus(top);
      if (top === 14) hasNutSuit = true;
    } else if (list.length === 3) {
      // One flush out is self-blocked; weaker than a clean 2-suit.
      score += suitQualityBonus(top) * 0.65 - 2.6;
      if (top === 14) hasNutSuit = true;
    } else if (list.length >= 4) {
      // Monotone: two completely dead flush outs.
      score += suitQualityBonus(top) * 0.2 - 8.0;
    }
  }
  if (cleanSuits === 2) score += 2.0; // double-suited synergy bonus

  // 3. Connectivity / Straight / Wrap potential (check both A=14 and A=1)
  const uniqHigh = [...new Set(vals)].sort((a, b) => a - b);
  const uniqLow = vals.includes(14)
    ? [...new Set(vals.map((v) => (v === 14 ? 1 : v)))].sort((a, b) => a - b)
    : uniqHigh;

  const connScore = (uniq, wheelMode) => {
    const m = uniq.length;
    if (m <= 1) return 0;
    let best = 0;
    // 4-card straight window (unpaired hands)
    if (m === 4) {
      const span = uniq[3] - uniq[0];
      const top = uniq[3];
      const scale = wheelMode ? 0.60 : (0.62 + (top - 5) * 0.06); // T-A > 5-8 > wheel
      if (span === 3) {
        best = Math.max(best, 11.2 * scale);
      } else if (span === 4) {
        // 1-gapper: gap at bottom (e.g. KQJ9) makes more nut straights than gap at top (e.g. KJT9).
        const gapAtBottom = uniq[1] - uniq[0] === 2;
        const gapAtTop = uniq[3] - uniq[2] === 2;
        const gapMult = gapAtBottom ? 0.88 : gapAtTop ? 0.68 : 0.78;
        best = Math.max(best, 9.8 * scale * gapMult);
      } else if (span === 5) {
        best = Math.max(best, 7.0 * scale * 0.72);
      }
    }
    // 3-card connected cores (critical for AAJT, KQJ3, 9872, JJ98, etc.)
    for (let i = 0; i + 2 < m; i++) {
      const span = uniq[i + 2] - uniq[i];
      const top = uniq[i + 2];
      if (span <= 4) {
        const coreScale = wheelMode ? 0.56 : (0.58 + (top - 4) * 0.055);
        const tightness = span === 2 ? 1.0 : span === 3 ? 0.76 : 0.52;
        best = Math.max(best, 6.4 * coreScale * tightness);
      }
    }
    // Pairwise connectivity between close side cards (e.g. AAJT, AAKT, 7765)
    let closePairs = 0;
    for (let i = 0; i + 1 < m; i++) {
      const g = uniq[i + 1] - uniq[i];
      if (g === 1) closePairs += 1.0;
      else if (g === 2) closePairs += 0.55;
      else if (g === 3 && uniq[i + 1] >= 10) closePairs += 0.25;
    }
    best = Math.max(best, closePairs * 1.5);
    return best;
  };
  score += Math.max(connScore(uniqHigh, false), connScore(uniqLow, true));

  // 4. High-card & nut-broadway value (unpaired/paired side cards)
  let broadways = 0;
  for (const v of vals) {
    if (v >= 10) broadways += 1;
    score += (v - 6) * 0.14;
  }
  if (broadways >= 3) score += 1.6;
  if (broadways === 4) score += 2.0;

  // 5. Dangler penalty: isolated low card that neither pairs nor connects well.
  const lowest = vals[3];
  const isLowestPaired = rankCounts[lowest] >= 2;
  const distToNearest = Math.min(
    Math.abs(vals[2] - lowest),
    vals.includes(14) ? Math.abs(lowest - 1) : 99,
  );
  if (!isLowestPaired && lowest <= 6 && distToNearest >= 4) {
    score -= pairs[0] === 14 ? 1.0 : 2.5;
  }
  // Extra penalty for totally disconnected rainbow junk
  if (cleanSuits === 0 && pairs.length === 0 && vals[0] - vals[3] >= 9) {
    score -= 2.4;
  }
  // Bonus for nut flush potential with high pair (AAxs >> AAxx r)
  if (pairs[0] === 14 && hasNutSuit) score += 2.2;

  return Math.round(score * 100) / 100;
}

export function ploPreflopScore(cards) {
  if (!Array.isArray(cards) || cards.length < 4) return 0;
  if (cards.length === 4) return plo4PreflopScore(cards);
  // For PLO5/6, evaluate the strongest 4-card subset and add a small synergy bonus
  // for extra suited/paired/connected cards (ranked against the matching 5-card CDF).
  let best = -Infinity;
  const n = cards.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      for (let k = j + 1; k < n; k++) {
        for (let m = k + 1; m < n; m++) {
          const sc = plo4PreflopScore([cards[i], cards[j], cards[k], cards[m]]);
          if (sc > best) best = sc;
        }
      }
    }
  }
  const sc = { s: 0, h: 0, d: 0, c: 0 };
  for (const c of cards) if (sc[c.suit] != null) sc[c.suit] += 1;
  const twoSuited = Object.values(sc).filter((cnt) => cnt === 2).length;
  const extraBonus = (twoSuited >= 2 ? 0.55 : 0) + (n >= 6 ? 0.6 : 0);
  return Math.round((best + extraBonus) * 100) / 100;
}

function buildPloCdf(holeCount, samples) {
  let seed = holeCount === 4 ? 0x517cc1b7 : 0x9e3779b9;
  const nextRand = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const deck = [];
  for (const r of RANK_ORDER) {
    for (const s of PLO_SUITS) deck.push({ rank: r, suit: s });
  }
  const scores = [];
  for (let i = 0; i < samples; i++) {
    for (let k = 0; k < holeCount; k++) {
      const j = k + Math.floor(nextRand() * (deck.length - k));
      const tmp = deck[k];
      deck[k] = deck[j];
      deck[j] = tmp;
    }
    const sampleHand = [];
    for (let k = 0; k < holeCount; k++) sampleHand.push(deck[k]);
    scores.push(ploPreflopScore(sampleHand));
  }
  scores.sort((a, b) => a - b);
  return scores;
}

// Deterministic CDFs computed once lazily: 4-card PLO4 vs 5-card PLO5 so 5-card hands
// are never artificially inflated against the 4-card distribution.
let PLO_CDF = null;
let PLO5_CDF = null;
function getPloCdf() {
  if (!PLO_CDF) PLO_CDF = buildPloCdf(4, 18000);
  return PLO_CDF;
}
function getPlo5Cdf() {
  if (!PLO5_CDF) PLO5_CDF = buildPloCdf(5, 12000);
  return PLO5_CDF;
}

/** Share of all PLO4 (or PLO5+) hands this one beats or ties: ~0.001 (top) to 1.0 (bottom). */
export function ploTopPercent(cards) {
  if (!Array.isArray(cards) || cards.length < 4) return 1;
  const s = ploPreflopScore(cards);
  const cdf = cards.length >= 5 ? getPlo5Cdf() : getPloCdf();
  // Binary search first index strictly greater than s
  let lo = 0;
  let hi = cdf.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (cdf[mid] <= s) lo = mid + 1;
    else hi = mid;
  }
  const strictlyBetter = cdf.length - lo;
  return clamp((strictlyBetter + 1) / cdf.length, 0.001, 1);
}

function classifyPloHoleCards(cards) {
  if (!Array.isArray(cards) || cards.length < 4) {
    return {
      key: 'PLO', suited: false, doubleSuited: false, hasNutSuit: false,
      hasAce: false, broadway: false, highPair: false, smallPair: false,
      rundown: false, isMonotone: false, hasTrips: false, hasQuads: false,
      suitedConnector: false, suitedLowAce: false, suitedWheelAce: false,
      weakSuitedJunk: false, dominatedOffsuitBroadway: false, deepBluffCandidate: false,
    };
  }
  const vals = cards.map((c) => RANK_VAL[c.rank] || 2).sort((a, b) => b - a);
  const rc = {};
  const sc = { s: [], h: [], d: [], c: [] };
  for (const c of cards) {
    const v = RANK_VAL[c.rank] || 2;
    rc[v] = (rc[v] || 0) + 1;
    if (sc[c.suit]) sc[c.suit].push(v);
  }
  const maxMult = Math.max(...Object.values(rc));
  const pairs = Object.entries(rc).filter(([, n]) => n === 2).map(([r]) => Number(r));
  let cleanSuits = 0;
  let hasNutSuit = false;
  let isMonotone = false;
  for (const s of PLO_SUITS) {
    if (sc[s].length === 2) {
      cleanSuits += 1;
      if (sc[s].includes(14)) hasNutSuit = true;
    } else if (sc[s].length === 3 && sc[s].includes(14)) {
      hasNutSuit = true;
    } else if (sc[s].length >= 4) {
      isMonotone = true;
    }
  }
  const uniq = [...new Set(vals)].sort((a, b) => a - b);
  let rundown = false;
  for (let i = 0; i + 3 < uniq.length; i++) {
    if (uniq[i + 3] - uniq[i] <= 4) { rundown = true; break; }
  }
  const highPair = pairs.some((r) => r >= 12);
  const smallPair = pairs.length > 0 && pairs.every((r) => r <= 9);
  const broadways = vals.filter((v) => v >= 10).length;
  const hasAce = vals.includes(14);
  const lowest = vals[vals.length - 1];
  const nearLow = vals[vals.length - 2];
  const dangler = pairs.length === 0 && (nearLow - lowest >= 4) && lowest <= 6;
  return {
    key: 'PLO',
    suited: cleanSuits >= 1,
    doubleSuited: cleanSuits >= 2,
    hasNutSuit,
    hasAce,
    broadway: broadways >= 3,
    highPair,
    smallPair,
    rundown,
    isMonotone,
    hasTrips: maxMult === 3,
    hasQuads: maxMult >= 4,
    suitedConnector: cleanSuits >= 1 && rundown,
    suitedLowAce: hasNutSuit,
    suitedWheelAce: hasNutSuit && vals.some((v) => v <= 5),
    weakSuitedJunk: cleanSuits === 0 && !highPair && dangler,
    dominatedOffsuitBroadway: cleanSuits === 0 && broadways >= 2 && dangler,
    deepBluffCandidate: (cleanSuits >= 2 && rundown) || (hasNutSuit && pairs.includes(14)),
  };
}

/** How many players still act after this seat, preflop. */
function playersBehind(hand, playerIndex) {
  const n = hand.players.length;
  if (n <= 1) return 0;
  const buttonIndex = hand.players.findIndex((p) => p.seat === hand.buttonSeat);
  const isShortDeck = hand?.variant === 'short_deck';
  const bbIndex = isShortDeck
    ? buttonIndex
    : hand.bbSeat != null
      ? hand.players.findIndex((p) => p.seat === hand.bbSeat)
      : (n === 2 ? (buttonIndex + 1) % n : (buttonIndex + 2) % n);
  const raiseLevel = hand.raiseLevel || (hand.street === 'preflop' ? 1 : 0);
  let count = 0;
  if (raiseLevel <= 1) {
    if (playerIndex === bbIndex) return 0;
    for (let k = 1; k < n; k++) {
      const idx = (playerIndex + k) % n;
      const p = hand.players[idx];
      if (p.status !== 'folded' && (p.stack || 0) > 0) count += 1;
      if (idx === bbIndex) break;
    }
    return count;
  }
  for (let k = 1; k < n; k++) {
    const idx = (playerIndex + k) % n;
    const p = hand.players[idx];
    if (p.status !== 'folded' && (p.stack || 0) > 0 && (!p.hasActed || (p.currentBet || 0) < (hand.currentBet || 0))) {
      count += 1;
    }
  }
  return count;
}

function lastAggressionWasAllIn(hand) {
  const contenders = hand.players.filter((p) => p.status !== 'folded' && (p.currentBet || 0) === (hand.currentBet || 0));
  return contenders.some((p) => p.lastAction?.type === 'allin');
}

function raiseTarget(hand, cp, desiredTo, minChip = 1) {
  const chip = Math.max(1, Number(minChip) || 1);
  const minRaw = (hand.currentBet || 0) + Math.max(hand.lastRaiseAmount || hand.bigBlind || 1, hand.bigBlind || 1);
  const minTo = chip > 1 ? roundUpTo(minRaw, chip) : minRaw;
  const maxTo = (cp.currentBet || 0) + (cp.stack || 0);
  const roundedDesired = chip > 1 ? roundToNearest(desiredTo, chip) : Math.round(desiredTo);
  const target = maxTo < minTo
    ? maxTo
    : Math.min(Math.max(roundedDesired, minTo), maxTo);
  if (target <= (hand.currentBet || 0)) return null;
  return target;
}

/** Did this player make the last aggressive action on an earlier street? */
function isLastAggressor(hand, cp) {
  const history = hand.actionHistory || [];
  for (let i = history.length - 1; i >= 0; i--) {
    const e = history[i];
    if (e.street === hand.street) continue;
    return e.player === cp.name && /bet|raise|all/i.test(e.action || '');
  }
  return false;
}

/**
 * How coordinated the board is. Dry boards (paired, rainbow, disconnected) are
 * good to c-bet; wet boards (two-tone, connected, high cards) are not.
 */
function boardTexture(board) {
  const empty = { wet: 0, flushDraw: false, straightDraw: false, paired: false, high: false, broadway: false };
  if (!board || board.length < 3) return empty;
  const suitCount = {};
  board.forEach((c) => { suitCount[c.suit] = (suitCount[c.suit] || 0) + 1; });
  const flushDraw = Math.max(...Object.values(suitCount)) >= 2;
  const ranks = board.map((c) => RANK_ORDER.indexOf(c.rank)).sort((a, b) => a - b);
  let straightDraw = false;
  for (let i = 0; i + 2 < ranks.length; i++) {
    if (ranks[i + 2] - ranks[i] <= 4) straightDraw = true;
  }
  const paired = board.some((c, i) => board.some((d, j) => j > i && c.rank === d.rank));
  const high = board.filter((c) => RANK_ORDER.indexOf(c.rank) <= 3).length >= 2;
  const broadway = board.filter((c) => RANK_ORDER.indexOf(c.rank) <= 4).length >= 3;
  const wet = Math.min(1, (flushDraw ? 0.4 : 0) + (straightDraw ? 0.4 : 0) + (paired ? 0.15 : 0) + (high ? 0.1 : 0));
  return { wet, flushDraw, straightDraw, paired, high, broadway };
}

/** Draws and outs available to a hole-card hand on the current board. */
function drawInfo(holeCards, board, isShortDeck = false) {
  const info = { flushDraw: false, straightDraw: false, gutshot: false, overcards: 0, outs: 0, pair: false };
  if (!board || board.length < 3) return info;
  const cards = [...holeCards, ...board];
  const suitCount = {};
  cards.forEach((c) => { suitCount[c.suit] = (suitCount[c.suit] || 0) + 1; });
  info.flushDraw = Math.max(...Object.values(suitCount)) === 4;
  const rankVals = cards.map((c) => RANK_VAL[c.rank] || 2);
  if (isShortDeck && rankVals.includes(14)) rankVals.push(5); // A-6-7-8-9 wheel straight
  else if (!isShortDeck && rankVals.includes(14)) rankVals.push(1);
  const ranks = [...new Set(rankVals)].sort((a, b) => a - b);
  for (let i = 0; i + 3 < ranks.length; i++) {
    if (ranks[i + 3] - ranks[i] <= 4) info.straightDraw = true;
  }
  if (!info.straightDraw) {
    for (let i = 0; i + 2 < ranks.length; i++) {
      if (ranks[i + 2] - ranks[i] <= 4) info.gutshot = true;
    }
  }
  const boardMax = Math.max(...board.map((b) => RANK_VAL[b.rank] || 2));
  info.overcards = holeCards.filter((c) => (RANK_VAL[c.rank] || 2) > boardMax).length;
  const flushOuts = isShortDeck ? 5 : 9;
  info.outs = (info.flushDraw ? flushOuts : 0) + (info.straightDraw ? 8 : 0) + (info.gutshot ? 4 : 0) + info.overcards * 2;
  return info;
}

/**
 * How much the hole cards block the board's draws: an ace of the flush suit or
 * a card that fills the straight removes opponent combos. Pro uses this to
 * bluff more on boards its own hand blocks.
 */
function blockerBonus(holeCards, board) {
  if (!board || board.length < 3 || !holeCards?.length) return 0;
  const suitCount = {};
  board.forEach((c) => { suitCount[c.suit] = (suitCount[c.suit] || 0) + 1; });
  const flushSuit = Object.keys(suitCount).find((s) => suitCount[s] >= 2);
  let bonus = 0;
  if (flushSuit && holeCards.some((c) => c.suit === flushSuit)) {
    const rank = holeCards.find((c) => c.suit === flushSuit).rank;
    bonus += RANK_ORDER.indexOf(rank) <= 2 ? 0.12 : 0.06;
  }
  const ranks = new Set([...holeCards, ...board].map((c) => RANK_ORDER.indexOf(c.rank)));
  if (ranks.size >= 5) bonus += 0.03;
  return bonus;
}

/**
 * Exact 2-from-hand + 3-from-board draw analysis for 4-card PLO.
 * Correctly detects nut flush draws, wraps (13+ outs), OESDs, gutshots,
 * and avoids illegally counting 3 hole cards of one suit or 1-card flush draws.
 */
function ploDrawInfo(holeCards, board) {
  const info = {
    flushDraw: false,
    nutFlushDraw: false,
    nutFlush: false,
    nonNutFlush: false,
    straightDraw: false,
    wrap: false,
    nutStraightDraw: false,
    gutshot: false,
    overcards: 0,
    outs: 0,
    pair: false,
  };
  if (!board || board.length < 3 || !holeCards || holeCards.length < 4) return info;

  const boardSuit = { s: [], h: [], d: [], c: [] };
  for (const c of board) boardSuit[c.suit]?.push(RANK_VAL[c.rank] || 2);
  const holeSuit = { s: [], h: [], d: [], c: [] };
  for (const c of holeCards) holeSuit[c.suit]?.push(RANK_VAL[c.rank] || 2);

  let flushOuts = 0;
  for (const s of PLO_SUITS) {
    const bArr = boardSuit[s];
    const hArr = holeSuit[s];
    if (bArr.length >= 3 && hArr.length >= 2) {
      const topBoard = new Set(bArr);
      let nutRank = 14;
      while (topBoard.has(nutRank) && nutRank >= 2) nutRank -= 1;
      if (Math.max(...hArr) >= nutRank) info.nutFlush = true;
      else info.nonNutFlush = true;
    } else if (board.length < 5 && bArr.length === 2 && hArr.length >= 2) {
      info.flushDraw = true;
      const topBoard = new Set(bArr);
      let nutRank = 14;
      while (topBoard.has(nutRank) && nutRank >= 2) nutRank -= 1;
      if (Math.max(...hArr) >= nutRank) info.nutFlushDraw = true;
      // Exact flush outs remaining in deck (13 - 2 board - cards in own hand)
      flushOuts = Math.max(flushOuts, Math.max(0, 13 - bArr.length - hArr.length));
    }
  }

  // Exact straight-making rank outs using strictly 2 hole cards + 3 board cards
  let straightRankOuts = 0;
  if (board.length < 5) {
    const holeVals = holeCards.map((c) => RANK_VAL[c.rank] || 2);
    const boardVals = board.map((c) => RANK_VAL[c.rank] || 2);
    const canMakeStraightWith = (bList) => {
      const seen = new Set();
      let bestHigh = 0;
      for (let i = 0; i < holeVals.length; i++) {
        for (let j = i + 1; j < holeVals.length; j++) {
          const h1 = holeVals[i];
          const h2 = holeVals[j];
          for (let a = 0; a < bList.length; a++) {
            for (let b = a + 1; b < bList.length; b++) {
              for (let c = b + 1; c < bList.length; c++) {
                const five = [h1, h2, bList[a], bList[b], bList[c]];
                seen.clear();
                let lo = 15;
                let hi = 0;
                for (let k = 0; k < 5; k++) {
                  const v = five[k];
                  seen.add(v);
                  if (v < lo) lo = v;
                  if (v > hi) hi = v;
                }
                if (seen.size === 5) {
                  if (hi - lo === 4 && hi > bestHigh) bestHigh = hi;
                  else if (seen.has(14) && seen.has(2) && seen.has(3) && seen.has(4) && seen.has(5) && bestHigh < 5) {
                    bestHigh = 5;
                  }
                }
              }
            }
          }
        }
      }
      return bestHigh;
    };

    const maxBoardStraight = (bList) => {
      // Highest straight rank achievable by ANY 2 hole cards + 3 board cards
      const uniqB = [...new Set(bList)];
      let maxHi = 0;
      for (let top = 14; top >= 5; top--) {
        const window = top === 5 ? [14, 2, 3, 4, 5] : [top, top - 1, top - 2, top - 3, top - 4];
        let hits = 0;
        for (const w of window) if (uniqB.includes(w)) hits += 1;
        if (hits >= 3) {
          maxHi = top;
          break;
        }
      }
      return maxHi;
    };

    const alreadyStraight = canMakeStraightWith(boardVals);
    let straightMakingCards = 0;
    for (let r = 2; r <= 14; r++) {
      // Count remaining cards of rank r in the deck
      const used = holeVals.filter((v) => v === r).length + boardVals.filter((v) => v === r).length;
      const avail = Math.max(0, 4 - used);
      if (avail === 0) continue;
      const bPlus = [...boardVals, r];
      const hi = canMakeStraightWith(bPlus);
      if (hi > alreadyStraight) {
        straightMakingCards += avail;
        const nutHi = maxBoardStraight(bPlus);
        if (hi >= nutHi && nutHi > 0) info.nutStraightDraw = true;
      }
    }
    straightRankOuts = straightMakingCards;
    if (straightRankOuts >= 13) {
      info.wrap = true;
      info.straightDraw = true;
    } else if (straightRankOuts >= 7) {
      info.straightDraw = true;
    } else if (straightRankOuts >= 3) {
      info.gutshot = true;
    }
  }

  const boardMax = Math.max(...board.map((b) => RANK_VAL[b.rank] || 2));
  info.overcards = holeCards.filter((c) => (RANK_VAL[c.rank] || 2) > boardMax).length;
  // Slightly discount overlapping outs when holding both flush draw and straight draw.
  info.outs = Math.min(24, flushOuts + Math.round(straightRankOuts * (flushOuts > 0 ? 0.72 : 1)));
  return info;
}

/** Nut-flush and nut-straight blockers for PLO bluffing and river hero-bluffs. */
function ploBlockerBonus(holeCards, board) {
  if (!board || board.length < 3 || !holeCards || holeCards.length < 4) return 0;
  let bonus = 0;
  const boardSuit = { s: [], h: [], d: [], c: [] };
  board.forEach((c) => boardSuit[c.suit]?.push(RANK_VAL[c.rank] || 2));
  const holeSuit = { s: [], h: [], d: [], c: [] };
  holeCards.forEach((c) => holeSuit[c.suit]?.push(RANK_VAL[c.rank] || 2));

  for (const s of PLO_SUITS) {
    const bArr = boardSuit[s];
    const hArr = holeSuit[s];
    if (bArr.length >= 3 && hArr.length === 1) {
      const bSet = new Set(bArr);
      let nutRank = 14;
      while (bSet.has(nutRank) && nutRank >= 2) nutRank -= 1;
      if (hArr[0] === nutRank) bonus += 0.18;
      else if (hArr[0] >= 12) bonus += 0.08;
    } else if (bArr.length === 2 && hArr.length >= 1) {
      if (hArr.includes(14)) bonus += 0.10;
    }
  }

  const bVals = [...new Set(board.map((c) => RANK_VAL[c.rank] || 2))];
  const hVals = new Set(holeCards.map((c) => RANK_VAL[c.rank] || 2));
  for (let top = 14; top >= 5; top--) {
    const window = top === 5 ? [14, 2, 3, 4, 5] : [top, top - 1, top - 2, top - 3, top - 4];
    const bHits = window.filter((v) => bVals.includes(v)).length;
    if (bHits >= 3) {
      const missing = window.filter((v) => !bVals.includes(v));
      if (missing.some((v) => hVals.has(v))) bonus += 0.07;
      break;
    }
  }
  return Math.min(0.26, bonus);
}

/** Approximate cEV push range for a short stack facing N players behind. */
function nashPushPct(stackBB, behind, dealtCount = 6) {
  let base;
  if (stackBB <= 2) base = 0.95;
  else if (stackBB <= 4) base = 0.75;
  else if (stackBB <= 6) base = 0.55;
  else if (stackBB <= 8) base = 0.42;
  else if (stackBB <= 10) base = 0.34;
  else if (stackBB <= 12) base = 0.28;
  else if (stackBB <= 15) base = 0.22;
  else if (stackBB <= 20) base = 0.16;
  else base = 0.12;
  const huMul = dealtCount === 2 && behind <= 1 ? 1.35 : 1;
  return Math.min(0.95, base * Math.max(0.35, 1 - 0.12 * Math.max(0, behind)) * huMul);
}

/** Rough call range against a shove: about the pot odds plus a small edge. */
function nashCallPct(potOdds) {
  return clamp(potOdds * 1.15 + 0.04, 0.08, 0.7);
}

/**
 * Read an opponent's HUD stats. Returns null when the tier ignores HUD reads or
 * the sample is too small; otherwise multipliers the caller folds into ranges.
 */
function hudReads(hud, tuning) {
  if (!hud || !tuning.hud || tuning.hud === 'none') return null;
  const hands = Number(hud.hands) || 0;
  if (hands < (Number(tuning.hudMinHands) || 0)) return null;
  const vpip = Number.isFinite(hud.vpip) ? hud.vpip : null;
  const pfr = Number.isFinite(hud.pfr) ? hud.pfr : null;
  const threeBet = Number.isFinite(hud.threeBet) ? hud.threeBet : null;
  const foldToThreeBet = Number.isFinite(hud.foldToThreeBet) ? hud.foldToThreeBet : null;
  const foldToCbet = Number.isFinite(hud.foldToCbet) ? hud.foldToCbet : null;
  const foldToSteal = Number.isFinite(hud.foldToSteal) ? hud.foldToSteal : null;
  const ats = Number.isFinite(hud.ats) ? hud.ats : null;
  const af = Number.isFinite(hud.af) ? hud.af : null;
  const afq = Number.isFinite(hud.afq) ? hud.afq : null;
  const wtsd = Number.isFinite(hud.wtsd) ? hud.wtsd : null;
  const wsd = Number.isFinite(hud.wsd) ? hud.wsd : null;
  const limp = Number.isFinite(hud.limp) ? hud.limp : null;
  const showdown = Number.isFinite(hud.showdown) ? hud.showdown : wtsd;
  const fish = vpip != null && vpip >= 50;
  const callingStation = (vpip != null && vpip >= 42 && ((pfr != null && vpip - pfr >= 20) || (foldToCbet != null && foldToCbet <= 36) || (wtsd != null && wtsd >= 34)));
  const overFolder = (foldToCbet != null && foldToCbet >= 56) || (foldToSteal != null && foldToSteal >= 62);
  const nit = vpip != null && vpip > 0 && vpip <= 16;
  const passive = (af != null && af < 1.3) || (afq != null && afq < 26);
  const maniac = (af != null && af >= 3.5) || (afq != null && afq >= 50) || (vpip != null && vpip >= 48 && pfr != null && pfr >= 32);
  if (tuning.hud === 'outliers') {
    if (!fish && !nit) return null;
    return { fish, callingStation, overFolder, nit, passive, maniac, bluffMul: fish ? 0.35 : 1, openMul: nit ? 0.85 : 1, callMul: fish ? 1.15 : 1, valueBias: fish ? 0.08 : 0 };
  }
  // core / full: use every stat the sample supports.
  let bluffMul = foldToCbet != null ? clamp(0.6 + (foldToCbet - 45) / 55, 0.2, 1.7) : 1;
  if (tuning.hud === 'full' && callingStation) bluffMul = Math.min(bluffMul, 0.22);
  if (tuning.hud === 'full' && overFolder) bluffMul = Math.max(bluffMul, 1.35);
  return {
    fish, callingStation, overFolder, nit, passive, maniac,
    bluffMul,
    openMul: vpip != null ? clamp(0.7 + (vpip - 25) / 80, 0.5, 1.45) : 1,
    threeBetMul: (foldToThreeBet != null ? clamp(0.7 + (foldToThreeBet - 52) / 50, 0.5, 1.55) : 1)
      * (threeBet != null ? clamp(0.75 + (threeBet - 7) / 35, 0.55, 1.4) : 1),
    callMul: vpip != null ? clamp(0.75 + (vpip - 25) / 100, 0.5, 1.3) : 1,
    stealMul: foldToSteal != null
      ? clamp(0.7 + (foldToSteal - 50) / 55, 0.6, 1.55)
      : (ats != null ? clamp(0.8 + (ats - 30) / 100, 0.5, 1.4) : 1),
    valueBias: tuning.hud === 'full' && callingStation ? 0.09 : (fish ? 0.05 : 0),
    showdown,
    wtsd,
    wsd,
    af,
    afq,
    limp,
    pfr,
    vpip,
    foldToCbet,
    foldToThreeBet,
  };
}

/** Bet size as a fraction of the pot for the tier's sizing mode. */
function betFraction(tuning, texture, rng, streetsLeft = 1, isPotLimit = false) {
  let frac;
  if (tuning.sizing === 'erratic') {
    const choices = isPotLimit ? [0.33, 0.5, 0.75, 1.0] : [0.33, 0.5, 0.75, 1.1, 1.6];
    frac = choices[Math.floor(rng() * choices.length)];
  } else if (tuning.sizing === 'standard') {
    frac = 0.5 + rng() * 0.25;
  } else if (tuning.sizing === 'stack_scaled') {
    if (texture.wet >= 0.7) frac = isPotLimit ? 0.9 : 0.75;
    else if (texture.wet >= 0.4) frac = isPotLimit ? 0.66 : 0.55;
    else frac = 0.33;
  } else {
    // geometric: smaller flop c-bets on dry textures, larger polarized turn/river sizing.
    if (streetsLeft >= 2) frac = texture.wet >= 0.65 ? 0.7 : texture.wet >= 0.35 ? 0.52 : 0.35;
    else if (streetsLeft === 1) frac = texture.wet >= 0.55 ? 0.78 : 0.62;
    else frac = 0.75;
  }
  return isPotLimit ? Math.min(1.0, frac) : frac;
}

/**
 * Decide one bot action from range strength (preflop) and equity plus made-hand
 * strength (postflop). Postflop each style carries its own raise count and a
 * rising strength bar per extra raise, so a nit raises once while a maniac can
 * go to war - but only with a hand that keeps getting stronger. The tuning
 * flags decide how much position, stack depth, texture, draws, sizing and HUD
 * reads the tier actually uses.
 */
export function decideBotAction({ hand, playerIndex, holeCards, styleId, difficulty = 'medium', effStackBB = null, profile, tuning, hud = null, hudByPlayer = null, live = false, tilt = 0, liveMemory = null, minChip = 1, rng = Math.random }) {
  const cp = hand.players[playerIndex];
  if (!cp || !holeCards || holeCards.length === 0) return { type: 'check' };
  const diff = difficulty || 'medium';
  const tiltVal = Math.max(0, Math.min(1, Number(tilt) || 0));
  const chip = Math.max(1, Number(minChip) || 1);
  const roundChipBet = (v) => (chip > 1 ? roundToNearest(v, chip) : Math.round(v));
  const actualPot = hand.players.reduce((s, p) => s + (p.totalBet || 0), 0);
  // In Live Mode the pot isn't shown, so non-Pro bots eyeball the pot with small error.
  const potErrSpan = !live ? 0 : diff === 'easy' ? 0.18 : diff === 'medium' ? 0.08 : diff === 'hard' ? 0.03 : 0;
  const pot = potErrSpan > 0 ? Math.max(1, actualPot * (1 + (rng() * 2 - 1) * potErrSpan)) : actualPot;
  const toCall = Math.max(0, (hand.currentBet || 0) - (cp.currentBet || 0));
  const stack = cp.stack || 0;
  const bb = hand.bigBlind || 1;
  const stackBB = stack / bb;
  const effBB = effStackBB != null ? effStackBB : stackBB;
  const isPLO = Boolean(hand && (hand.variant === 'plo' || hand.variant === 'plo5' || hand.variant === 'plo6' || hand.variant === 'plo8'));
  const isShortDeck = Boolean(hand && hand.variant === 'short_deck');
  const sdUnit = isShortDeck ? Math.max(1, Number(hand.anteAmount) || bb * 0.5) : bb;
  const isPotLimit = Boolean(hand && (hand.gameType === 'pl' || hand.gameType === 'pot_limit' || isPotLimitVariant(hand.variant)));
  const maxStackTo = (cp.currentBet || 0) + stack;
  const rawPotMax = isPotLimit ? potLimitMaxRaiseTo(hand, playerIndex) : Infinity;
  const potMax = isPotLimit
    ? (chip > 1 ? roundDownTo(rawPotMax, chip) : Math.floor(rawPotMax))
    : Infinity;
  const effectiveMaxTo = isPotLimit ? Math.min(maxStackTo, potMax) : maxStackTo;
  const legalRaise = (desiredTo) => {
    const raw = raiseTarget(hand, cp, desiredTo, chip);
    if (raw == null) return null;
    const clamped = Math.min(raw, effectiveMaxTo);
    if (clamped <= (hand.currentBet || 0)) return null;
    // Stack-commitment discipline (NL only — Pot-Limit can never exceed pot!):
    // Never commit 45–80%+ of remaining stack leaving an awkward sliver behind; snap to all-in!
    if (!isPotLimit && stack > 0) {
      const commitChips = clamped - (cp.currentBet || 0);
      const commitRatio = commitChips / stack;
      const remaining = stack - commitChips;
      const potAfter = actualPot + commitChips;
      const snapRatio = diff === 'easy' ? 0.72 : 0.45;
      if (commitRatio >= snapRatio || remaining <= bb * 4 || (commitRatio >= 0.35 && remaining <= potAfter * 0.25)) {
        return effectiveMaxTo;
      }
    }
    return clamped;
  };

  const isDeepSpec = Boolean(profile.deepStack && effBB >= 80);
  const isDonkey = Boolean(profile.donkey);
  const hc = isPLO ? classifyPloHoleCards(holeCards) : classifyHoleCards(holeCards);
  const street = hand.street || 'preflop';
  const raiseLevel = hand.raiseLevel || (street === 'preflop' ? 1 : 0);
  const canRaise = cp.stack > toCall
    && effectiveMaxTo > (hand.currentBet || 0)
    && hand.players.filter((p) => p.id !== cp.id && p.status !== 'folded').some((p) => (p.stack || 0) > 0);
  const allInBet = lastAggressionWasAllIn(hand);
  const board = (hand.communityCards || []).filter((c) => c && !c.hidden);
  const behind = playersBehind(hand, playerIndex);
  const line = analyzeLineHistory(hand, playerIndex);
  // Table-wide realism: look up the actual opponent acting against us, falling back to `hud`.
  const activeOppList = hand.players.filter((p) => p.id !== cp.id && p.status !== 'folded');
  const primaryOppName = line.aggressorName || (activeOppList.length === 1 ? activeOppList[0]?.name : null);
  const rawHud = (hudByPlayer && primaryOppName && hudByPlayer[primaryOppName])
    || (hudByPlayer && activeOppList.length === 1 && hudByPlayer[activeOppList[0]?.name])
    || hud;
  // In Live Mode, humans don't have exact HUD percentages — fuzz stats based on sample size & tier.
  const effectiveHud = (() => {
    if (!live || !rawHud || diff === 'easy') return rawHud;
    const hands = Math.max(1, Number(rawHud.hands) || 1);
    const tierSpan = diff === 'medium' ? 14 : diff === 'hard' ? 7 : 3;
    const span = tierSpan * Math.min(1.6, Math.max(0.55, 25 / hands));
    const fuzz = (v) => (Number.isFinite(v) ? clamp(v + (rng() * 2 - 1) * span, 0, 100) : v);
    return {
      ...rawHud,
      vpip: fuzz(rawHud.vpip),
      pfr: fuzz(rawHud.pfr),
      threeBet: fuzz(rawHud.threeBet),
      foldToCbet: fuzz(rawHud.foldToCbet),
      foldToSteal: fuzz(rawHud.foldToSteal),
    };
  })();
  const villainMem = (live && liveMemory && primaryOppName && liveMemory[primaryOppName]) || null;
  const reads = hudReads(effectiveHud, tuning);
  const positionAware = tuning.positionAware !== false;
  // Tilt makes non-nit players looser, faster, and more mistake-prone (Pro barely tilts).
  const isCalmStyle = styleId === 'nit' || styleId === 'rock';
  const tiltLoose = tiltVal * (isCalmStyle ? 0.08 : 0.28);
  const tiltBluff = tiltVal * (isCalmStyle ? 0.04 : 0.22);
  const tiltCallSlack = tiltVal * (isCalmStyle ? 0.02 : 0.08);
  const makeRaise = (amount, meta = null) => {
    const isPotBet = Boolean(isPotLimit && amount === potMax && potMax > 0);
    return meta || isPotBet ? { type: 'raise', amount, meta: { ...(meta || {}), isPotBet } } : { type: 'raise', amount };
  };

  // In Pot-Limit games, max bet/raise is capped at Pot (only goes all-in if all-in < pot).
  const shove = (meta = null) => {
    if (!canRaise) return { type: 'call', ...(meta ? { meta } : {}) };
    return makeRaise(effectiveMaxTo, meta);
  };

  const cap = Math.min(Number(tuning.maxRaises) || 2, Math.max(1, Math.min(4, Number(profile.maxRaises) || 2)));
  const raisesSoFar = Math.max(0, (raiseLevel || 0) - 1);
  const effectiveMistake = isDonkey
    ? 0
    : ((street === 'preflop' ? (tuning.mistake || 0) * (diff === 'easy' ? 0.25 : 0.10) : (tuning.mistake || 0)) + tiltVal * 0.08);
  if (effectiveMistake > 0 && rng() < effectiveMistake) {
    const roll = rng();
    const mayOpenBet = canRaise && (street === 'preflop' ? raiseLevel <= 1 : raiseLevel === 0);
    if (toCall <= 0) {
      const reckless = mayOpenBet ? legalRaise((hand.currentBet || 0) + roundChipBet(pot * (diff === 'easy' ? 0.75 : 0.55))) : null;
      return roll < (diff === 'easy' ? 0.55 : 0.65) || !reckless ? { type: 'check' } : { type: 'raise', amount: reckless };
    }
    // Real beginners blunder by calling too wide rather than saving chips via over-folding.
    if (diff === 'easy') {
      if (roll < 0.20) return { type: 'fold' };
      return { type: 'call' };
    }
    if (roll < 0.45) return { type: 'fold' };
    return { type: 'call' };
  }

  if (street === 'preflop') {
    const dealtCount = Math.max(2, hand.players.length);
    const buttonIndex = hand.players.findIndex((p) => p.seat === hand.buttonSeat);
    const bbIndex = isShortDeck
      ? buttonIndex
      : hand.bbSeat != null
        ? hand.players.findIndex((p) => p.seat === hand.bbSeat)
        : (dealtCount === 2 ? (buttonIndex + 1) % dealtCount : (buttonIndex + 2) % dealtCount);
    const isBB = playerIndex === bbIndex;

    let posFactor = 1;
    if (positionAware) {
      if (dealtCount === 2) {
        posFactor = isBB ? 2.25 : 2.85;
      } else {
        const shortBonus = dealtCount <= 4 ? 1.12 : dealtCount === 5 ? 1.05 : 1.0;
        if (isBB || behind === 0) posFactor = 1.65 * shortBonus;
        else if (behind === 1) posFactor = 1.75 * shortBonus;
        else if (behind === 2) posFactor = 1.9 * shortBonus;
        else if (behind === 3) posFactor = 1.25 * shortBonus;
        else if (behind === 4) posFactor = 1.1;
        else if (behind === 5) posFactor = 0.96;
        else if (behind === 6) posFactor = 0.84;
        else if (behind === 7) posFactor = 0.75;
        else posFactor = 0.68;
      }
    } else {
      posFactor = dealtCount === 2 ? 1.85 : dealtCount === 3 ? 1.35 : dealtCount <= 5 ? 1.15 : dealtCount <= 7 ? 1.0 : 0.92;
    }

    const rawTop = isPLO
      ? ploTopPercent(holeCards)
      : isShortDeck
        ? shortDeckTopPercent(holeCards)
        : topPercent(holeCards);
    // On Easy in PLO / Short Deck, bots mis-grade marginal/suited hands and overvalue junk.
    const top = ((isPLO || isShortDeck) && diff === 'easy')
      ? clamp(rawTop + (rng() * 2 - 1) * (isShortDeck ? 0.14 : 0.18), 0.005, 1)
      : ((isPLO || isShortDeck) && diff === 'medium')
        ? clamp(rawTop + (rng() * 2 - 1) * 0.06, 0.003, 1)
        : rawTop;
    const looseMul = (Number(tuning.preflopLooseness) || 1) * (1 + tiltLoose);
    const stealMul = behind <= 1 && raiseLevel <= 1 ? (reads?.stealMul || 1) : 1;
    const passiveCap = posFactor > 1 && (profile.aggro ?? 0.5) < 0.35
      ? 1 + (posFactor - 1) * (0.35 + (profile.aggro ?? 0.2))
      : posFactor;
    const openPct = Math.min(0.92, profile.openPct * passiveCap * looseMul * (reads?.openMul || 1) * stealMul);
    const threeBetPosFactor = dealtCount === 2
      ? (isBB ? 1.55 : 1.45)
      : Math.min(1.3, Math.max(0.75, posFactor * 0.78));
    const threeBetDiffMul = diff === 'easy' ? 0.45 : diff === 'medium' ? 0.85 : diff === 'hard' ? 1.0 : 1.08;
    const threeBetPct = Math.min(0.24, profile.threeBetPct * threeBetPosFactor * threeBetDiffMul * (reads?.threeBetMul || 1));
    const limpScale = posFactor > 1 ? Math.min(1.6, 1 + (posFactor - 1) * 0.5) : Math.max(0.95, posFactor);
    const limpPct = profile.limpPct * limpScale * (diff === 'easy' ? 2.4 : 1.0);
    const isLoosePassive = (profile.aggro ?? 0.5) < 0.25 && profile.coldCallPct >= 0.35;
    const short = tuning.shortStack || 'none';
    const inPosition = playerIndex === buttonIndex || behind <= 1;
    const seatPos = resolveSeatPosition(dealtCount, behind, isBB, playerIndex === buttonIndex);
    const useCharts = (diff === 'hard' || diff === 'pro') && !isDonkey && !isLoosePassive;
    const isStandardStyle = styleId === 'tag' || styleId === 'shark' || styleId === 'deep_stack' || styleId === 'sss';
    const useNlhCharts = useCharts && !isPLO && !isShortDeck && isStandardStyle;
    const rfiInChart = useNlhCharts && inNlhRfiChart(holeCards, seatPos);
    const chartPloOpen = useCharts && isPLO ? (PLO_RFI_PCT[seatPos] ?? 0.28) : null;
    const effOpenPct = chartPloOpen != null
      ? clamp(chartPloOpen * (profile.openPct / 0.30) * looseMul * (reads?.openMul || 1) * stealMul, 0.08, 0.85)
      : openPct;
    const vsLateOpen = behind <= 2 || dealtCount === 2;
    const threeBetInChart = useNlhCharts && inNlh3BetChart(holeCards, { inPosition, vsLate: vsLateOpen, headsUp: dealtCount === 2 });
    const plo3BetChartPct = useCharts && isPLO
      ? (dealtCount === 2 && isBB ? PLO_3BET_PCT.HU_BB
        : inPosition ? (vsLateOpen ? PLO_3BET_PCT.IP_VS_LP : PLO_3BET_PCT.IP_VS_EP)
          : (vsLateOpen ? PLO_3BET_PCT.OOP_VS_LP : PLO_3BET_PCT.OOP_VS_EP))
      : null;

    // --- Short stack: each tier handles it differently. ---
    if (stackBB <= 20 && !isLoosePassive) {
      if (short === 'none') {
        // Easy: never shoves short - it limps or min-raises instead.
        if (raiseLevel <= 1 && toCall <= bb && top <= openPct && canRaise) {
          const amount = legalRaise(roundChipBet(bb * 2));
          if (amount) return { type: 'raise', amount };
        }
        if (toCall > 0 && top <= Math.min(0.95, openPct * 1.2 + limpPct)) return { type: 'call' };
        return toCall === 0 ? { type: 'check' } : { type: 'fold' };
      }
      if (short === 'shove_fold') {
        // Medium: all in or fold once the stack is short.
        if (raiseLevel <= 1) {
          if (top <= openPct && canRaise) return shove();
          if (toCall > 0 && top <= Math.min(0.95, openPct + limpPct * 0.6)) return { type: 'call' };
          return toCall === 0 ? { type: 'check' } : { type: 'fold' };
        }
        if (raiseLevel === 2) {
          const reShovePct = Math.min(0.24, Math.max(threeBetPct * 1.15, openPct * 0.36));
          if (top <= reShovePct && canRaise) return shove();
          if (top <= Math.min(0.6, Math.max(openPct * 0.75, threeBetPct + profile.coldCallPct))) return { type: 'call' };
          return { type: 'fold' };
        }
        const fourBetShovePct = Math.min(0.10, Math.max(profile.fourBetPct * 1.35, 0.035));
        if (top <= fourBetShovePct && canRaise) return shove();
        if (top <= Math.min(0.18, profile.callVs3Bet * 1.15)) return { type: 'call' };
        return { type: 'fold' };
      }
      // Hard / pro: real position-aware Nash push/fold charts + open-raising above 14bb.
      const stylePushMul = clamp(profile.openPct / 0.22, 0.7, 1.55);
      const pushPct = Math.min(0.95, nashPushPct(stackBB, behind, dealtCount) * stylePushMul);
      const chartPush = !isPLO && !isShortDeck && isStandardStyle && inNlhPushChart(holeCards, { stackBB, pos: seatPos });
      if (raiseLevel <= 1) {
        const iso = short === 'charts_iso' && toCall > 0 && toCall <= bb * 2;
        if ((chartPush || top <= pushPct * (iso ? 1.15 : 1)) && stackBB <= 14 && canRaise) return shove();
        if (top <= pushPct * (iso ? 1.15 : 1) && stackBB <= 18 && isPLO && canRaise) return shove();
        // Above 14bb, Hard/Pro open-raise chart hands instead of open-limping or blindly jamming.
        const shouldChartOpen = useNlhCharts ? rfiInChart : top <= effOpenPct;
        if (stackBB > 14 && !isShortDeck && (shouldChartOpen || (diff === 'pro' && line.limperCount >= 1 && inPosition && top <= Math.min(0.68, effOpenPct * 1.18))) && canRaise) {
          const limperBoost = line.limperCount >= 1 && diff === 'pro' ? line.limperCount * 0.65 : 0;
          const openSize = isPLO ? Math.min(effectiveMaxTo, roundChipBet(bb * (2.5 + limperBoost))) : roundChipBet(bb * ((short === 'charts_iso' ? 2.1 : 2.2) + limperBoost));
          const amt = legalRaise(openSize);
          if (amt) return { type: 'raise', amount: amt };
        }
        if (stackBB <= 14 && top <= effOpenPct * 0.4 && toCall === 0) return { type: 'check' };
        if (toCall > 0 && toCall <= bb * 0.6 && top <= (isShortDeck ? Math.min(0.85, effOpenPct * 1.65) : effOpenPct * 1.1)) return { type: 'call' };
        return toCall === 0 ? { type: 'check' } : { type: 'fold' };
      }
      if (raiseLevel === 2) {
        if ((threeBetInChart || top <= pushPct * 0.8) && canRaise) return shove();
        const effCall = Math.min(toCall, stack);
        const callOdds = effCall / Math.max(1, pot + effCall);
        if (allInBet || effCall >= stack * 0.5) {
          // Facing a shove or large jam: call based on true effective pot odds.
          const callPct = Math.max(nashCallPct(callOdds), profile.coldCallPct * 0.8);
          if (top <= callPct) return { type: 'call' };
          return { type: 'fold' };
        }
        // Facing a normal min-raise / 2-3x open: defend BB / late position using real charts!
        const minRaise = (hand.currentBet || 0) <= bb * 2.5;
        const chartBbDef = !isPLO && !isShortDeck && isBB && isStandardStyle && inNlhBbDefendChart(holeCards, { vsPos: 'BTN', headsUp: dealtCount === 2, minRaise });
        const bbDefend = isPLO
          ? (isBB ? (dealtCount === 2 && minRaise ? PLO_BB_DEFEND_PCT.HU_VS_MIN : PLO_BB_DEFEND_PCT.VS_BTN) : (inPosition ? 0.36 : 0.24))
          : (isBB ? (dealtCount === 2 ? 0.72 : 0.52) : (inPosition ? 0.36 : 0.24));
        const callPct = Math.min(0.85, Math.max(bbDefend, profile.coldCallPct * (isBB ? 2.0 : 1.15), nashCallPct(callOdds)));
        if (chartBbDef || top <= callPct) return { type: 'call' };
        if (short === 'charts_iso' && stackBB >= 12 && stackBB <= 25 && inPosition && top <= 0.12 && effCall < stack * 0.35) {
          return { type: 'call' }; // stop-and-go: call, then shove the flop
        }
        return { type: 'fold' };
      }
      if (top <= pushPct * 0.55) return { type: 'call' };
      return { type: 'fold' };
    }

    // --- Donkey preflop: high VPIP, open-limps monsters, min-clicks air, calls wide ---
    if (isDonkey) {
      if (raiseLevel <= 1) {
        if (toCall === 0) {
          // Option in BB or checked pot: randomly min-raise monsters or total air.
          if (canRaise && ((top <= 0.14 && rng() < 0.45) || rng() < 0.18)) {
            const amt = legalRaise(roundChipBet((hand.currentBet || bb) * (rng() < 0.5 ? 2 : 3.5)));
            if (amt) return { type: 'raise', amount: amt };
          }
          return { type: 'check' };
        }
        // Open-limp monsters frequently (60%+ on Easy, trickier trap mix on Pro).
        const limpMonsterChance = diff === 'easy' ? 0.65 : diff === 'medium' ? 0.5 : 0.38;
        if (top <= 0.05 && rng() < limpMonsterChance) {
          return { type: 'call' };
        }
        if (top <= 0.64 && rng() < (diff === 'easy' ? 0.72 : 0.55)) {
          return { type: 'call' };
        }
        if (canRaise && (top <= 0.22 || rng() < 0.25)) {
          const wackySize = rng() < 0.45 ? bb * 2 : bb * (3 + Math.floor(rng() * 3));
          const amt = legalRaise(roundChipBet(wackySize));
          if (amt) return { type: 'raise', amount: amt };
        }
        if (hc.suited || hc.broadway || top <= 0.66) return { type: 'call' };
        return { type: 'fold' };
      }
      if (raiseLevel === 2) {
        // Min-3-bet with both AA and junk, plus wide suited/broadway calls.
        const min3BetFreq = diff === 'easy' ? 0.08 : diff === 'medium' ? 0.16 : 0.22;
        if (canRaise && ((top <= 0.02 && rng() < 0.5) || (top >= 0.55 && rng() < min3BetFreq))) {
          const minClick = legalRaise(roundChipBet((hand.currentBet || 0) * 2));
          if (minClick) return { type: 'raise', amount: minClick };
        }
        if (hc.suited || hc.broadway || top <= (diff === 'easy' ? 0.68 : 0.58) || toCall <= bb * 4) {
          return { type: 'call' };
        }
        return { type: 'fold' };
      }
      if (raiseLevel === 3) {
        // Trap limp-reraises or stubborn calls.
        if (canRaise && top <= 0.025 && rng() < (diff === 'pro' ? 0.65 : 0.4)) {
          const amt = legalRaise(roundChipBet((hand.currentBet || 0) * (rng() < 0.5 ? 2 : 3)));
          if (amt) return { type: 'raise', amount: amt };
        }
        if (top <= 0.35 || hc.suited || (hc.broadway && rng() < 0.65)) return { type: 'call' };
        return { type: 'fold' };
      }
      if (top <= 0.18) return { type: 'call' };
      return { type: 'fold' };
    }

    // --- Deep-Stack Specialist preflop tuning (active when effBB >= 80) ---
    if (isDeepSpec) {
      // Medium / Hard / Pro avoid easily dominated offsuit broadways (KJo, QTo, A9o).
      if (diff !== 'easy' && hc.dominatedOffsuitBroadway && (raiseLevel >= 2 || behind >= 3)) {
        return toCall === 0 ? { type: 'check' } : { type: 'fold' };
      }
      if (raiseLevel <= 1 && toCall > 0 && diff !== 'easy' && hc.dominatedOffsuitBroadway && behind >= 2) {
        return { type: 'fold' };
      }
      if (raiseLevel === 2) {
        if (diff === 'hard' && effBB >= 110 && hc.deepBluffCandidate && canRaise && rng() < 0.45) {
          const threeBetSize = roundChipBet((hand.currentBet || 0) * (inPosition ? 3.2 : 4.0));
          const amt = legalRaise(threeBetSize);
          if (amt) return { type: 'raise', amount: amt };
        }
        if (diff === 'pro' && canRaise && top <= threeBetPct) {
          const proSize = roundChipBet((hand.currentBet || 0) * (inPosition ? 3.2 : 4.2));
          const amt = legalRaise(proSize);
          if (amt) return { type: 'raise', amount: amt };
        }
        if ((diff === 'medium' || diff === 'hard' || diff === 'pro') && inPosition && (hc.smallPair || hc.suitedConnector || hc.suitedLowAce)) {
          return { type: 'call' };
        }
      }
      if (raiseLevel === 3) {
        // Easy calls 3-bets OOP with weak suited junk chasing implied odds.
        if (diff === 'easy' && !inPosition && (hc.weakSuitedJunk || hc.suitedConnector || hc.smallPair)) {
          return { type: 'call' };
        }
        // Hard mixes deep 4-bet bluffs (A5s, 76s, KQs / DS rundowns & AAxxs).
        if (diff === 'hard' && effBB >= 110 && canRaise && (hc.deepBluffCandidate || hc.suitedWheelAce) && rng() < 0.32) {
          const amt = legalRaise(roundChipBet((hand.currentBet || 0) * 2.4));
          if (amt) return { type: 'raise', amount: amt };
        }
        if (diff !== 'easy' && (hc.smallPair || hc.suitedConnector || hc.suitedWheelAce) && effBB >= 110 && toCall <= stack * 0.14) {
          return { type: 'call' };
        }
      }
      if (raiseLevel >= 4 && diff === 'pro' && effBB >= 200 && canRaise && (top <= 0.025 || hc.suitedWheelAce)) {
        // Non-all-in 5-bets at 200bb+.
        const target5Bet = legalRaise(roundChipBet(Math.min(stack * 0.65, (hand.currentBet || 0) * 2.2)));
        if (target5Bet && target5Bet < (cp.currentBet || 0) + stack * 0.85) {
          return { type: 'raise', amount: target5Bet };
        }
      }
    }

    if (raiseLevel <= 1) {
      // Short Deck (6+): every player posts an ante and BTN posts 2 antes, giving massive
      // pot odds to limp preflop. IRL 6+ players open-limp 45-65%+ of played hands, mixing
      // in trap-limps with premiums and selective iso-raises over limpers.
      if (isShortDeck) {
        const limpers = Math.max(line.limperCount, hand.players.filter((p) => p.status !== 'folded' && p.id !== cp.id && (p.currentBet || 0) >= sdUnit).length - 1);
        const sdShortBonus = dealtCount <= 4 ? 1.12 : dealtCount === 5 ? 1.05 : 1.0;
        const sdPosFactor = (behind === 0 ? 1.32 : behind === 1 ? 1.24 : behind === 2 ? 1.12 : Math.max(0.84, 1.04 - (behind - 2) * 0.06)) * sdShortBonus;
        const sdStyleScale = clamp(profile.openPct / 0.25, 0.75, 1.38);
        const sdBaseVpip = diff === 'easy' ? 0.78 : diff === 'medium' ? 0.62 : diff === 'hard' ? 0.62 : 0.64;
        const sdPlayPct = clamp(sdBaseVpip * sdPosFactor * sdStyleScale * (1 + tiltLoose) * (reads?.openMul || 1), 0.30, 0.94);
        const isPremiumTrap = top <= 0.12;
        const trapChance = diff === 'pro' ? 0.45 : diff === 'hard' ? 0.35 : diff === 'medium' ? 0.22 : 0.18;
        const rawRaiseRate = diff === 'pro' ? 0.34 : diff === 'hard' ? 0.29 : diff === 'medium' ? 0.24 : 0.16;
        const raiseBand = clamp(sdPlayPct * rawRaiseRate * (limpers >= 1 && inPosition ? 1.22 : 1.0), 0.09, 0.40);
        const aggroBoost = clamp((profile.aggro ?? 0.5) / 0.5, 0.55, 1.55);
        const shouldRaiseSd = canRaise && (
          (top <= raiseBand * aggroBoost && !(isPremiumTrap && rng() < trapChance))
          || (diff === 'pro' && limpers >= 1 && inPosition && top <= Math.min(0.42, raiseBand * 1.45) && rng() < 0.55)
          || (diff === 'pro' && reads?.overFolder && behind <= 1 && top <= 0.55 && rng() < 0.5)
        );
        // BTN check-option vs all limpers: raise strong hands / punish wide limpers, check the rest.
        if (toCall === 0) {
          if (shouldRaiseSd && (top <= raiseBand * 1.15 || (diff === 'pro' && inPosition && rng() < 0.38))) {
            const isoSize = Math.max(bb * 2, sdUnit * (4.5 + limpers * 1.4));
            const amount = legalRaise(roundChipBet(isoSize));
            if (amount) return { type: 'raise', amount };
          }
          return { type: 'check' };
        }
        if (shouldRaiseSd) {
          const openSize = tuning.sizing === 'erratic'
            ? sdUnit * (3.5 + rng() * 4.5)
            : Math.max(bb * 2, sdUnit * (4.2 + limpers * 1.35 + (diff === 'pro' && limpers >= 1 ? 1.0 : 0)));
          const amount = legalRaise(roundChipBet(openSize));
          if (amount) return { type: 'raise', amount };
        }
        // Limp-in for 1 ante with playable hands (the default IRL Short Deck entry).
        if (toCall <= bb * 0.65 && (top <= sdPlayPct || (limpers >= 1 && top <= Math.min(0.92, sdPlayPct * 1.18)))) {
          return { type: 'call' };
        }
        return { type: 'fold' };
      }

      // Unopened (or limped) pot: use real NLH/PLO charts on Hard/Pro for standard styles;
      // exploitative Pro punishes limpers relentlessly with larger iso-raises IP.
      const proIsoRange = diff === 'pro' && line.limperCount >= 1 && inPosition && top <= Math.min(0.65, effOpenPct * 1.18);
      const shouldOpen = useNlhCharts
        ? (rfiInChart || proIsoRange || (diff === 'pro' && (reads?.overFolder) && behind <= 2 && top <= 0.72))
        : (top <= effOpenPct || proIsoRange);
      if (shouldOpen && canRaise) {
        const limpers = Math.max(line.limperCount, hand.players.filter((p) => p.status !== 'folded' && p.id !== cp.id && (p.currentBet || 0) >= bb).length - 1);
        let size;
        if (isPLO) {
          // PLO standard opens: 2.5x–3.5x or full pot vs limpers (capped strictly at potMax).
          if (tuning.sizing === 'erratic') size = bb * (2 + rng() * 2.5);
          else if (diff === 'pro' && limpers >= 1) size = effectiveMaxTo;
          else if (diff === 'pro' || diff === 'hard') size = limpers > 1 ? effectiveMaxTo : bb * (2.8 + (inPosition ? 0 : 0.4));
          else size = bb * (2.5 + 0.35 * Math.max(0, limpers - 1));
        } else if (tuning.sizing === 'erratic') size = bb * (2 + rng() * 2);
        else if (diff === 'pro' && limpers >= 1) size = bb * (3.2 + 0.9 * limpers);
        else if (tuning.sizing === 'stack_scaled') size = bb * (stackBB >= 40 ? 2.2 : stackBB >= 20 ? 2.5 : 2.0);
        else size = bb * (2.2 + 0.35 * Math.max(0, limpers) + (profile.size >= 0.75 ? 0.2 : 0));
        const amount = legalRaise(roundChipBet(size));
        if (amount) return { type: 'raise', amount };
      }
      if ((shouldOpen || top <= effOpenPct) && toCall === 0) return { type: 'check' };
      const allowOpenLimp = diff === 'easy' || isDonkey || profile.limpPct >= 0.08;
      if (toCall > 0 && allowOpenLimp && top <= Math.min(0.95, effOpenPct + limpPct * (reads?.callMul || 1))) return { type: 'call' };
      if (toCall > 0 && toCall <= bb * 0.5 && top <= Math.min(0.92, effOpenPct * 1.25)) return { type: 'call' };
      return toCall === 0 ? { type: 'check' } : { type: 'fold' };
    }
    if (raiseLevel === 2) {
      const eff3BetPct = plo3BetChartPct != null
        ? Math.min(0.24, plo3BetChartPct * (profile.threeBetPct / 0.062) * threeBetDiffMul * (reads?.threeBetMul || 1))
        : threeBetPct;
      const should3Bet = useNlhCharts
        ? (threeBetInChart && (diff === 'pro' || rng() < 0.88))
        : (top <= eff3BetPct);
      if (should3Bet && canRaise) {
        if (stack <= bb * 25 && top <= eff3BetPct * 0.6) return shove();
        if (isPLO) {
          // PLO 3-bets are normally pot-sized (capped strictly at potMax).
          const amt = legalRaise(diff === 'easy' ? roundChipBet((hand.currentBet || 0) * (2.2 + rng())) : effectiveMaxTo);
          if (amt) return { type: 'raise', amount: amt };
        }
        const mult = (isDeepSpec || diff === 'pro') && !inPosition ? 4.0 : 3.0;
        const multBet = roundChipBet((hand.currentBet || 0) * mult);
        const potBet = (hand.currentBet || 0) + roundChipBet(pot * 0.9);
        const amount = legalRaise(Math.max(multBet, potBet));
        if (amount) return { type: 'raise', amount };
      }
      // Cold-calling sits below the 3-bet range and uses real BB defense charts on Hard/Pro.
      if (useNlhCharts && isBB) {
        const minRaise = (hand.currentBet || 0) <= bb * 2.5;
        if (inNlhBbDefendChart(holeCards, { vsPos: behind <= 2 || dealtCount === 2 ? 'BTN' : 'CO', headsUp: dealtCount === 2, minRaise })) {
          return { type: 'call' };
        }
      }
      const defendPosFactor = dealtCount === 2 && isBB
        ? 2.8
        : isBB
          ? (dealtCount <= 4 ? 2.15 : 1.75)
          : behind === 1
            ? (isLoosePassive || profile.openPct >= 0.45 ? 1.25 : 0.98)
            : behind === 2
              ? (dealtCount <= 4 ? 1.7 : 1.4)
              : behind === 3
                ? 1.2
                : (isLoosePassive || profile.openPct >= 0.45)
                  ? 1.05
                  : Math.max(0.85, 1.05 - (behind - 4) * 0.06);
      const defendDiffMul = diff === 'easy' ? 1.28 : diff === 'medium' ? 1.05 : 1.0;
      const coldCallRange = Math.max(profile.coldCallPct, profile.openPct * 0.35) * defendPosFactor * defendDiffMul * (reads?.callMul || 1);
      const defendPct = Math.min(0.95, eff3BetPct + coldCallRange);
      if (top <= defendPct) return { type: 'call' };
      if (allInBet && top <= defendPct * 1.4) return { type: 'call' };
      if (toCall >= stack * 0.5) return { type: 'fold' };
      return { type: 'fold' };
    }
    if (raiseLevel === 3) {
      const fourBetDiffMul = diff === 'easy' ? 0.5 : diff === 'medium' ? 0.85 : 1.0;
      const fourBetCap = Math.min(0.075, profile.fourBetPct * fourBetDiffMul * (inPosition ? 1.05 : 0.9));
      if (top <= fourBetCap && canRaise) {
        if (stack <= bb * 30 || isPLO) return shove();
        const amount = legalRaise(roundChipBet((hand.currentBet || 0) * 2.3));
        if (amount) return { type: 'raise', amount };
      }
      const call3BetMul = diff === 'easy' ? 1.55 : diff === 'medium' ? 1.1 : 1.0;
      if (top <= Math.min(0.65, profile.callVs3Bet * call3BetMul * (reads?.callMul || 1))) return { type: 'call' };
      return { type: 'fold' };
    }
    // Facing a 4-bet or more: only continue with the top of the range (Easy calls too wide).
    const call4BetMul = diff === 'easy' ? 1.5 : 1.0;
    if (top <= profile.callVs3Bet * 0.45 * call4BetMul) return { type: 'call' };
    return { type: 'fold' };
  }

  // Postflop: range-narrowed equity (NLH & PLO) using street/action/sizing/HUD + line memory.
  const opponents = hand.players.filter((p) => p.id !== cp.id && p.status !== 'folded');
  const texture = boardTexture(board);
  const draw = isPLO ? ploDrawInfo(holeCards, board) : drawInfo(holeCards, board, isShortDeck);
  const villainRange = diff === 'easy'
    ? null
    : estimateVillainRange({ hand, line, villainHud: effectiveHud, diff, isPLO });
  const rawEquity = calcRangeAdjustedEquity({
    holeCards,
    board,
    opponentCount: opponents.length,
    villainRange,
    isPLO,
    iterations: tuning.iters,
    variant: hand.variant || 'nlh',
    rng,
  });
  const noise = tuning.noise + (profile.extraNoise || 0);
  const equity = Math.max(0.02, Math.min(0.98, rawEquity + (rng() * 2 - 1) * noise));
  let cat = 0;
  try {
    const score = isPLO
      ? evaluateOmahaStyle(holeCards, board)
      : evaluate7([...holeCards, ...board], hand.variant === 'short_deck');
    cat = Array.isArray(score) ? score[0] : 0;
  } catch (_) { cat = 0; }
  // Made-hand strength bonus: in PLO one pair is weak, while nutted hands/sets/flushes carry weight.
  let strength;
  if (isPLO) {
    const madeBonus = cat >= 4 ? (draw.nonNutFlush && cat === 5 ? 0.04 : 0.12)
      : cat === 3 ? (texture.flushDraw || texture.straightDraw ? 0.07 : 0.11)
      : cat === 2 ? 0.03
      : 0;
    strength = Math.min(0.99, equity + madeBonus);
    if (draw.wrap && street !== 'river') strength = Math.min(0.99, strength + 0.07);
    if (draw.nutFlushDraw && street !== 'river') strength = Math.min(0.99, strength + 0.05);
    // Easy PLO bots overvalue bare one-pair and non-nut flush draws.
    if (tuning.overvaluePairs && (cat === 1 || (draw.flushDraw && !draw.nutFlushDraw))) {
      strength = Math.min(0.99, strength + 0.14);
    }
  } else {
    strength = Math.min(0.99, equity + (cat >= 3 ? 0.12 : cat >= 1 ? 0.05 : 0));
    // Easy overvalues any pair and ignores draws.
    if (tuning.overvaluePairs && cat >= 1) strength = Math.min(0.99, strength + 0.15);
  }
  const effCallPost = Math.min(toCall, stack);
  const potOdds = effCallPost > 0 ? effCallPost / (pot + effCallPost) : 0;
  const streetsLeft = street === 'flop' ? 2 : street === 'turn' ? 1 : 0;

  // Fit-or-fold: no pair and no real draw means giving up against a bet (Donkeys refuse to fold Ace-high; Easy deep-spec chases gutshots).
  if (tuning.fitOrFold && !isDonkey && !(isDeepSpec && draw.gutshot) && toCall > 0 && cat < 1 && !draw.flushDraw && !draw.straightDraw) {
    return { type: 'fold' };
  }

  const maxRaises = Math.min(Number(tuning.maxRaises) || 2, Math.max(1, Math.min(4, Number(profile.maxRaises) || 2)));
  const raisesMade = Math.max(0, (raiseLevel || 0) - 1);
  const hasStrongDraw = street !== 'river' && (draw.flushDraw || draw.straightDraw || draw.wrap);
  const hasNutDraw = street !== 'river' && (draw.nutFlushDraw || draw.wrap || draw.nutStraightDraw);
  const hasComboDraw = street === 'flop' && draw.flushDraw && (draw.straightDraw || draw.gutshot || draw.wrap);
  const inPositionPost = behind <= 1;
  const raiseStep = profile.reRaiseStep ?? 0.06 + (1 - (profile.aggro || 0)) * 0.08;
  const raiseStrengthNeed = Math.min(0.96, profile.betLine + raiseStep * raisesMade);
  const raiseOdds = Math.max(0.06, 0.38 + (profile.aggro || 0) * 0.5 - raisesMade * 0.12);
  const showdownMul = reads?.showdown != null
    ? clamp(1.25 - (reads.showdown - 20) / 60, 0.55, 1.35)
    : 1;
  const bluffMul = (tuning.bluffMul || 1) * (reads?.bluffMul || 1) * showdownMul * (1 + tiltBluff);
  const blockers = (tuning.hud === 'full' || isDeepSpec || (isPLO && diff === 'hard'))
    ? (isPLO ? ploBlockerBonus(holeCards, board) : blockerBonus(holeCards, board))
    : 0;

  // Live showdown memory: caught bluffing -> call slightly wider; showed monster -> respect raises more.
  const memCallSlack = !villainMem || diff === 'easy'
    ? 0
    : clamp(
      (villainMem.caughtBluffing || 0) * (diff === 'pro' ? 0.03 : 0.015)
      - (villainMem.showedMonster || 0) * (diff === 'pro' ? 0.018 : 0.01),
      -0.05,
      0.07,
    );
  const callStationBias = (Number(tuning.callStationBias) || 0) + tiltCallSlack + memCallSlack;
  const drawEquity = draw.outs > 0 ? Math.min(0.45, draw.outs / (isShortDeck ? 26 : 40)) : 0;
  const nutDrawBonus = isPLO && (draw.nutFlushDraw || draw.wrap) && potOdds <= 0.38 ? 0.30 : 0.25;
  const callThreshold = tuning.drawOdds
    ? Math.max(0.02, potOdds - (profile.callBonus + callStationBias) - drawEquity * nutDrawBonus)
    : Math.max(0.02, 0.36 - (profile.callBonus + callStationBias));

  // Exploitative & nut-discipline guardrails (stops Pro/Hard from hero-calling stacks with air!)
  const potBeforeCall = Math.max(1, pot - toCall);
  const betFractionOfPot = toCall > 0 ? toCall / potBeforeCall : 0;
  const isProExploit = diff === 'pro' && !isDonkey;
  if (toCall > 0 && !isDonkey) {
    if (isPLO && (diff === 'hard' || diff === 'pro')) {
      if (cat === 1 && !hasNutDraw && !hasStrongDraw) {
        if (raisesMade >= 1) return { type: 'fold' };
        if (diff === 'pro' && betFractionOfPot >= 0.6 && (texture.broadway || texture.wet >= 0.4 || street === 'river')) {
          return { type: 'fold' };
        }
        if (street === 'river' && betFractionOfPot >= 0.45) {
          return { type: 'fold' };
        }
      }
      if (cat === 5 && draw.nonNutFlush && raisesMade >= (diff === 'pro' ? 1 : 2) && betFractionOfPot >= 0.45) {
        return { type: 'fold' };
      }
      if (isProExploit && cat === 0 && !hasStrongDraw && (street === 'river' || betFractionOfPot >= 0.55 || raisesMade >= 1)) {
        return { type: 'fold' };
      }
    } else if (!isPLO && (diff === 'hard' || diff === 'pro')) {
      // NLH: never call off river bets/raises or turn barrels with naked Ace-high / Queen-high / air!
      if (street === 'river' && cat === 0 && betFractionOfPot >= 0.38 && !reads?.maniac) {
        return { type: 'fold' };
      }
      if (street === 'river' && cat === 0 && raisesMade >= 1) {
        return { type: 'fold' };
      }
      // Facing a river raise or passive player's turn/river raise with only one pair: fold!
      if (isProExploit && cat === 1 && street === 'river' && (raisesMade >= 1 || (reads?.passive && betFractionOfPot >= 0.55))) {
        return { type: 'fold' };
      }
      // Four-flush or four-straight danger board on river with weak one pair / high card facing real bet.
      const suitCounts = {};
      for (const c of board) suitCounts[c.suit] = (suitCounts[c.suit] || 0) + 1;
      const fourFlushBoard = Object.values(suitCounts).some((cnt) => cnt >= 4);
      if (isProExploit && street === 'river' && fourFlushBoard && cat <= 2 && betFractionOfPot >= 0.45) {
        const flushSuit = Object.entries(suitCounts).find(([, cnt]) => cnt >= 4)[0];
        if (!holeCards.some((c) => c.suit === flushSuit)) return { type: 'fold' };
      }
      // Facing turn/river triple barrel or check-raise with no pair and no draw.
      if (isProExploit && cat === 0 && !hasStrongDraw && (line.checkRaisedThisStreet || line.streetsBarreled >= 2) && betFractionOfPot >= 0.45) {
        return { type: 'fold' };
      }
      // Respect passive villains raising postflop: almost always value!
      if (isProExploit && reads?.passive && raisesMade >= 1 && cat <= 1 && !hasNutDraw) {
        return { type: 'fold' };
      }
    }
  }

  const sizeTo = (fraction) => {
    const clampedFrac = isPotLimit ? Math.min(1.0, fraction) : fraction;
    const potBase = (isPotLimit && toCall > 0) ? (pot + toCall) : pot;
    const betRaw = Math.max(bb, potBase * clampedFrac);
    const betRounded = roundChipBet(betRaw);
    return legalRaise((hand.currentBet || 0) + betRounded);
  };

  // Starting postflop SPR calculation for Deep-Stack Specialist discipline.
  const preActions = (hand.actionHistory || []).filter((e) => (e.street || 'preflop') === 'preflop');
  const prePot = Math.max(bb * 2.5, preActions.reduce((s, e) => s + (Number(e.chips) || 0), 0) || (street === 'flop' ? pot : pot * 0.4));
  const cpStart = cp.initialStack != null ? cp.initialStack : stack + (cp.totalBet || 0);
  const maxOppStart = opponents.length
    ? Math.max(...opponents.map((p) => (p.initialStack != null ? p.initialStack : (p.stack || 0) + (p.totalBet || 0))))
    : cpStart;
  const startingSPR = Math.max(0, (Math.min(cpStart, maxOppStart) - prePot * 0.45) / Math.max(1, prePot));

  // --- Donkey postflop: frequent donk-bets, erratic sizings, cannot fold pair or Ace-high ---
  if (isDonkey) {
    const aggressor = isLastAggressor(hand, cp);
    if (toCall <= 0) {
      if (!aggressor && raisesMade === 0 && canRaise && rng() < (diff === 'easy' ? 0.45 : diff === 'pro' ? 0.56 : 0.50)) {
        // Frequent OOP donk-bet with erratic sizing: 1bb min-bet or big/pot bet.
        const r = rng();
        if (r < 0.42) {
          const minBet = legalRaise((hand.currentBet || 0) + bb);
          if (minBet) return { type: 'raise', amount: minBet };
        }
        if (cat === 1 && r > 0.78) return shove();
        const overAmt = sizeTo(isPotLimit ? 1.0 : (1.35 + rng() * 0.65));
        if (overAmt) return { type: 'raise', amount: overAmt };
      }
      if ((cat >= 1 || hasStrongDraw || rng() < 0.30) && canRaise) {
        const amt = rng() < 0.38
          ? legalRaise((hand.currentBet || 0) + bb)
          : sizeTo(rng() < 0.5 ? (isPotLimit ? 1.0 : 1.5 + rng() * 0.5) : 0.35 + rng() * 0.45);
        if (amt) return { type: 'raise', amount: amt };
      }
      return { type: 'check' };
    }
    // Facing a bet: cannot fold any pair or Ace-high; occasionally min-clicks or overbet-shoves.
    if (cat >= 1 || hc.hasAce) {
      if (canRaise && raisesMade === 0 && rng() < (diff === 'easy' ? 0.14 : diff === 'pro' ? 0.28 : 0.20)) {
        if (rng() < 0.65) {
          const minClick = legalRaise((hand.currentBet || 0) + Math.max(hand.lastRaiseAmount || bb, bb));
          if (minClick) return { type: 'raise', amount: minClick };
        }
        return shove();
      }
      return { type: 'call' };
    }
    if (canRaise && raisesMade === 0 && rng() < (diff === 'easy' ? 0.10 : 0.18)) {
      const minClick = legalRaise((hand.currentBet || 0) + Math.max(hand.lastRaiseAmount || bb, bb));
      if (minClick) return { type: 'raise', amount: minClick };
    }
    if (hasStrongDraw || draw.gutshot || rng() < 0.38) return { type: 'call' };
    return { type: 'fold' };
  }

  // --- Deep-Stack Specialist postflop (effBB >= 80) ---
  if (isDeepSpec) {
    const aggressor = isLastAggressor(hand, cp);
    const isOnePair = cat === 1;
    const isTwoPairPlus = cat >= 2;
    const isNutted = cat >= 3 || (cat === 2 && strength >= 0.82);

    // Easy chases gutshots/flush draws to river regardless of pot odds.
    if (diff === 'easy' && toCall > 0 && (draw.gutshot || draw.flushDraw || draw.straightDraw)) {
      return { type: 'call' };
    }

    // One-pair discipline at deep stacks / high SPR.
    if (isOnePair && toCall > 0) {
      if (diff === 'medium' && street === 'river' && raisesMade >= 1 && strength < 0.78) {
        return { type: 'fold' };
      }
      if (diff === 'hard' && (street === 'turn' || street === 'river') && raisesMade >= 1 && startingSPR >= 12) {
        return { type: 'fold' };
      }
      if (diff === 'pro' && startingSPR >= 10 && (raisesMade >= 1 || toCall > stack * 0.35)) {
        return { type: 'fold' };
      }
    }

    if (toCall <= 0) {
      if (diff === 'easy') {
        if (cat >= 3 && canRaise) {
          const amt = sizeTo(1.0);
          if (amt) return { type: 'raise', amount: amt };
        }
        if ((isTwoPairPlus || isOnePair) && canRaise) {
          const amt = sizeTo(0.5 + rng() * 0.25);
          if (amt) return { type: 'raise', amount: amt };
        }
        if (hasStrongDraw && canRaise && rng() < 0.55) {
          const amt = sizeTo(0.35);
          if (amt) return { type: 'raise', amount: amt };
        }
        return { type: 'check' };
      }
      if (diff === 'medium') {
        if (isTwoPairPlus && canRaise) {
          const amt = sizeTo(0.75 + rng() * 0.25);
          if (amt) return { type: 'raise', amount: amt };
        }
        // Check-call draws passively on Medium.
        if (hasStrongDraw && !isTwoPairPlus) return { type: 'check' };
      }
      if (diff === 'hard') {
        if ((street === 'turn' || street === 'river') && (isNutted || (street === 'turn' && hasComboDraw)) && canRaise) {
          const amt = sizeTo(1.25 + rng() * 0.25);
          if (amt) return { type: 'raise', amount: amt };
        }
        // Delayed c-bets / multi-street floats IP.
        if (street === 'turn' && inPositionPost && raisesMade === 0 && canRaise && (hasStrongDraw || strength >= 0.56) && rng() < 0.55) {
          const amt = sizeTo(0.75);
          if (amt) return { type: 'raise', amount: amt };
        }
      }
      if (diff === 'pro') {
        const geoTree = street === 'flop' ? 0.75 : street === 'turn' ? 1.25 : 1.60;
        if ((isNutted || (street !== 'river' && hasComboDraw)) && canRaise) {
          const amt = sizeTo(geoTree);
          if (amt) return { type: 'raise', amount: amt };
        }
        // Never turn one pair at SPR 10+ into a bloated pot OOP; check medium pairs as bluff-catchers.
        if (isOnePair && startingSPR >= 10 && strength < 0.78 && !aggressor) {
          return { type: 'check' };
        }
        // Polarized 150%+ river nut-blocker bluff when draws miss.
        if (street === 'river' && raisesMade === 0 && cat <= 1 && blockers >= 0.08 && canRaise && rng() < 0.42) {
          const amt = sizeTo(1.5 + rng() * 0.3);
          if (amt) return { type: 'raise', amount: amt };
        }
      }
    } else {
      // Facing a bet postflop as Deep-Stack Specialist.
      if (diff === 'medium') {
        if (hasStrongDraw && !isTwoPairPlus) return { type: 'call' };
        if (street === 'flop' && inPositionPost && texture.wet < 0.45 && toCall <= pot * 0.65 && rng() < 0.5) {
          return { type: 'call' };
        }
      }
      if (diff === 'hard' || diff === 'pro') {
        // Check-raise combo draws on flop.
        if (street === 'flop' && !inPositionPost && hasComboDraw && raisesMade === 0 && canRaise && rng() < 0.68) {
          const amt = sizeTo(diff === 'pro' ? 0.9 : 0.8);
          if (amt) return { type: 'raise', amount: amt };
        }
        // Multi-street float IP on flop/turn.
        if (street !== 'river' && inPositionPost && raisesMade === 0 && toCall <= pot * 0.7 && (hasStrongDraw || draw.overcards >= 2 || (cat >= 1 && strength >= 0.55))) {
          return { type: 'call' };
        }
        // Pro turns medium pairs into single-bet bluff catchers at high SPR instead of raising.
        if (diff === 'pro' && isOnePair && startingSPR >= 10 && raisesMade === 0) {
          return strength >= callThreshold ? { type: 'call' } : { type: 'fold' };
        }
      }
    }
  }

  if (toCall <= 0) {
    const aggressor = isLastAggressor(hand, cp) || line.preflopAggressorId === cp.id;
    let fraction = betFraction(tuning, texture, rng, streetsLeft, isPotLimit);
    // C-bet logic: medium+ checks wet boards and bets dry ones.
    if (tuning.texture !== 'none' && aggressor && raisesMade === 0) {
      if (tuning.texture === 'basic') {
        if (texture.wet >= 0.55 && strength < 0.7) return { type: 'check' };
        if (texture.wet < 0.55 && strength >= 0.35) fraction = 0.5;
      } else if (tuning.texture === 'sized') {
        fraction = texture.wet >= 0.7 ? 0.75 : texture.wet >= 0.4 ? 0.55 : 0.33;
        if (texture.wet >= 0.7 && strength < 0.62) return { type: 'check' };
      } else if (tuning.texture === 'advanced') {
        fraction = texture.wet >= 0.7 ? 0.75 : texture.wet >= 0.4 ? 0.55 : 0.33;
        // Exploitative Pro: punish over-folders with frequent small dry c-bets; value-bet fat vs stations!
        if (reads?.callingStation && cat >= 1 && strength >= 0.60) {
          fraction = isPotLimit ? 1.0 : (street === 'river' ? 0.95 : 0.80);
        } else if (reads?.overFolder && opponents.length === 1 && street === 'flop' && texture.wet < 0.55 && canRaise) {
          const amt = sizeTo(0.35);
          if (amt) return { type: 'raise', amount: amt };
        }
        // Protect checking range sparingly HU before the river (never slowplay against calling stations!).
        if (!reads?.callingStation && opponents.length === 1 && street !== 'river' && strength >= 0.82 && rng() < 0.10) {
          return { type: 'check' };
        }
      }
    }
    // Exploitative Pro: stab capped lines (when flop or turn checked through) heads-up!
    if (isProExploit && opponents.length === 1 && raisesMade === 0 && canRaise && (line.flopCheckedThrough || line.turnCheckedThrough)) {
      const canStabBluff = !reads?.callingStation && (blockers > 0.04 || hasStrongDraw || strength >= 0.42);
      if (canStabBluff && rng() < (reads?.overFolder ? 0.72 : 0.48)) {
        const amt = sizeTo(street === 'river' ? 0.66 : 0.55);
        if (amt) return { type: 'raise', amount: amt };
      }
    }
    const stationThinBonus = isProExploit && reads?.callingStation ? 0.09 : 0;
    const leadStrength = cat === 0 && !hasStrongDraw ? strength - 0.16 : strength;
    if (leadStrength >= profile.betLine - stationThinBonus && canRaise && raisesMade < maxRaises) {
      // River thin value with real made hands only (don't bet air for "value").
      if (street === 'river' && cat === 0 && !reads?.overFolder) {
        return { type: 'check' };
      }
      const valFrac = isProExploit && reads?.callingStation && cat >= 1
        ? (isPotLimit ? 1.0 : Math.max(fraction, street === 'river' ? 0.90 : 0.78))
        : fraction;
      const amount = sizeTo(valFrac);
      if (amount) {
        if (strength > 0.85 && cat >= 1 && stack <= pot * 1.4) return shove({ strength, isBluff: false, hasDraw: hasStrongDraw });
        return makeRaise(amount, { strength, isBluff: false, hasDraw: hasStrongDraw });
      }
    }
    const multiwayBluffMul = diff === 'easy'
      ? (opponents.length <= 2 ? 1.0 : 0.7)
      : (opponents.length <= 1 ? 1.0 : opponents.length === 2 ? 0.32 : 0.12);
    // Exploitative Pro stops bluffing calling stations and fires more at over-folders.
    const exploitBluffMul = isProExploit && reads?.callingStation ? 0.18
      : isProExploit && reads?.overFolder ? 1.45
        : 1.0;
    // Bluffs only open the betting; nobody bluffs into a street that is already raised.
    const bluffFreq = profile.bluff * bluffMul * exploitBluffMul * multiwayBluffMul * (1 + blockers);
    if (rng() < bluffFreq && raisesMade === 0 && canRaise) {
      const amount = sizeTo(fraction * (opponents.length >= 2 ? 0.6 : 0.7));
      if (amount) return makeRaise(amount, { strength, isBluff: true, hasDraw: hasStrongDraw });
    }
    return { type: 'check', meta: { strength, hasDraw: hasStrongDraw } };
  }

  // Draws: without draw awareness the call bar ignores the price entirely.
  if (strength < callThreshold) {
    if (strength < callThreshold - 0.15) return { type: 'fold', meta: { strength, hasDraw: hasStrongDraw } };
    return rng() < 0.2 ? { type: 'call', meta: { strength, hasDraw: hasStrongDraw } } : { type: 'fold', meta: { strength, hasDraw: hasStrongDraw } };
  }

  const canRaiseMore = canRaise && raisesMade < maxRaises;
  // Require real made hands (or flop/turn draws for a single raise) before escalating
  // postflop: random-hand equity alone inflates Ace/King high into fake 3-bets/4-bets.
  const valueHandQualifies = raisesMade >= 2
    ? (cat >= 2 && strength >= 0.86)
    : raisesMade === 1
      ? (cat >= 2 || (cat === 1 && strength >= 0.80 && !(isDeepSpec && startingSPR >= 10)) || (hasComboDraw && strength >= 0.68))
      : ((cat >= 2 || (cat === 1 && !(isDeepSpec && diff === 'pro' && startingSPR >= 10))) || (hasStrongDraw && strength >= 0.62));
  const raiseLine = Math.max(
    profile.betLine,
    callThreshold + 0.14,
    raisesMade === 1 ? Math.max(0.74, raiseStrengthNeed + 0.08) : raisesMade >= 2 ? 0.86 : raiseStrengthNeed,
  );
  if (canRaiseMore && valueHandQualifies && strength >= raiseLine && rng() < raiseOdds) {
    if (strength > 0.82 && cat >= 2 && stack <= pot * 1.3) return shove({ strength, isBluff: false, hasDraw: hasStrongDraw });
    const amount = sizeTo(betFraction(tuning, texture, rng, streetsLeft, isPotLimit));
    if (amount) return makeRaise(amount, { strength, isBluff: false, hasDraw: hasStrongDraw });
  }
  // A bluff raise over a single bet only, never a 3-bet or 4-bet, and requiring draw equity or blockers.
  if (
    canRaiseMore
    && raisesMade === 0
    && (hasStrongDraw || cat >= 1 || (street === 'river' && blockers > 0.05))
    && strength >= raiseStrengthNeed - 0.1
    && rng() < profile.bluff * 0.3 * (1 - profile.raiseGuard) * bluffMul
  ) {
    const amount = sizeTo(0.6);
    if (amount) return makeRaise(amount, { strength, isBluff: true, hasDraw: hasStrongDraw });
  }
  return { type: 'call', meta: { strength, hasDraw: hasStrongDraw } };
}
