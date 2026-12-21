import {
  RANKS as RANKS_ASC,
  SUITS,
  SUIT_SYMBOLS,
  cardIntToCode,
  eval7Fast,
  parseCardList,
} from '@/lib/toolsMath';
import { ALL_HANDS, normalizeFreqEntry } from '@/lib/gtoRanges';

export const BOARD_TEXTURE_PRESETS = [
  { id: 'dry_ahigh', label: 'Dry A-High (A♠ 7♦ 2♣)', board: 'As 7d 2c', street: 'Flop' },
  { id: 'dry_khigh', label: 'Dry K-High (K♥ 8♦ 3♣)', board: 'Kh 8d 3c', street: 'Flop' },
  { id: 'paired_mid', label: 'Paired Mid (J♠ J♦ 5♣)', board: 'Js Jd 5c', street: 'Flop' },
  { id: 'wet_mid', label: 'Connected Mid (8♥ 7♥ 6♣)', board: '8h 7h 6c', street: 'Flop' },
  { id: 'monotone_q', label: 'Monotone (Q♠ 9♠ 4♠)', board: 'Qs 9s 4s', street: 'Flop' },
  { id: 'wet_bway', label: 'Broadway Wet (K♦ J♣ T♠)', board: 'Kd Jc Ts', street: 'Flop' },
  { id: 'turn_ace', label: 'Dynamic Turn (A♠ 8♦ 3♣ 9♥)', board: 'As 8d 3c 9h', street: 'Turn' },
  { id: 'river_brick', label: 'River Spot (K♥ 9♥ 4♣ 2♦ Q♠)', board: 'Kh 9h 4c 2d Qs', street: 'River' },
];

export const HAND_CLASS_BUCKETS = [
  { id: 'quads_sf', label: 'Straight Flush / Quads', color: '#f59e0b' },
  { id: 'full_house', label: 'Full House', color: '#eab308' },
  { id: 'flush', label: 'Flush', color: '#10b981' },
  { id: 'straight', label: 'Straight', color: '#14b8a6' },
  { id: 'set_trips', label: 'Set / Trips', color: '#06b6d4' },
  { id: 'two_pair', label: 'Two Pair', color: '#0ea5e9' },
  { id: 'overpair', label: 'Overpair', color: '#3b82f6' },
  { id: 'top_pair', label: 'Top Pair', color: '#6366f1' },
  { id: 'mid_low_pair', label: 'Mid / Low Pair', color: '#8b5cf6' },
  { id: 'flush_draw', label: 'Flush Draw', color: '#ec4899' },
  { id: 'straight_draw', label: 'Straight Draw', color: '#f43f5e' },
  { id: 'air', label: 'Air / High Card', color: '#475569' },
];

const NUT_IDS = new Set(['quads_sf', 'full_house', 'flush', 'straight', 'set_trips', 'two_pair']);

function rankIndexFromChar(ch) {
  return RANKS_ASC.indexOf(String(ch || '').toUpperCase());
}

/** Expand a 13x13 gtoRanges grid into non-dead [c1, c2, weight] combos. */
export function expandGridCombos(grid, deadCardsSet) {
  const combos = [];
  for (const hand of ALL_HANDS) {
    const freq = normalizeFreqEntry(grid?.[hand]);
    const playPct = Math.min(100, (freq.raise || 0) + (freq['3bet'] || 0) + (freq.call || 0));
    if (playPct <= 0) continue;
    const weight = playPct / 100;
    const r1 = rankIndexFromChar(hand[0]);
    const r2 = rankIndexFromChar(hand[1]);
    if (r1 < 0 || r2 < 0) continue;

    if (hand.length === 2) {
      for (let s1 = 0; s1 < 4; s1++) {
        for (let s2 = s1 + 1; s2 < 4; s2++) {
          const c1 = r1 * 4 + s1;
          const c2 = r2 * 4 + s2;
          if (deadCardsSet.has(c1) || deadCardsSet.has(c2)) continue;
          combos.push([c1, c2, weight]);
        }
      }
    } else if (hand.endsWith('s')) {
      for (let s = 0; s < 4; s++) {
        const c1 = r1 * 4 + s;
        const c2 = r2 * 4 + s;
        if (deadCardsSet.has(c1) || deadCardsSet.has(c2)) continue;
        combos.push([c1, c2, weight]);
      }
    } else {
      for (let s1 = 0; s1 < 4; s1++) {
        for (let s2 = 0; s2 < 4; s2++) {
          if (s1 === s2) continue;
          const c1 = r1 * 4 + s1;
          const c2 = r2 * 4 + s2;
          if (deadCardsSet.has(c1) || deadCardsSet.has(c2)) continue;
          combos.push([c1, c2, weight]);
        }
      }
    }
  }
  return combos;
}

function hasStraightInMask(mask) {
  for (let hi = 12; hi >= 4; hi--) {
    const seq = 0b11111 << (hi - 4);
    if ((mask & seq) === seq) return true;
  }
  return (mask & 0b1000000001111) === 0b1000000001111;
}

function hasStraightDrawInMask(mask) {
  if (hasStraightInMask(mask)) return false;
  // Check any missing 1 card completing a 5-card straight
  for (let add = 0; add < 13; add++) {
    if (mask & (1 << add)) continue;
    if (hasStraightInMask(mask | (1 << add))) return true;
  }
  return false;
}

/** Classify 2 hole cards against 3..5 board integer cards into 12 semantic postflop buckets. */
export function classifyPostflopHand(c1, c2, boardInts) {
  const all = [c1, c2, ...boardInts];
  const rankCounts = new Array(13).fill(0);
  const suitCounts = [0, 0, 0, 0];
  const suitMasks = [0, 0, 0, 0];
  let allMask = 0;

  for (const c of all) {
    const r = c >> 2;
    const s = c & 3;
    rankCounts[r] += 1;
    suitCounts[s] += 1;
    suitMasks[s] |= 1 << r;
    allMask |= 1 << r;
  }

  let flushSuit = -1;
  for (let s = 0; s < 4; s++) {
    if (suitCounts[s] >= 5) flushSuit = s;
  }
  if (flushSuit >= 0 && hasStraightInMask(suitMasks[flushSuit])) return 'quads_sf';
  if (rankCounts.some((n) => n === 4)) return 'quads_sf';

  const trips = [];
  const pairs = [];
  for (let r = 12; r >= 0; r--) {
    if (rankCounts[r] === 3) trips.push(r);
    else if (rankCounts[r] === 2) pairs.push(r);
  }
  if (trips.length >= 2 || (trips.length === 1 && pairs.length >= 1)) return 'full_house';
  if (flushSuit >= 0) return 'flush';
  if (hasStraightInMask(allMask)) return 'straight';

  const boardRankCounts = new Array(13).fill(0);
  let topBoardRank = -1;
  for (const b of boardInts) {
    const r = b >> 2;
    boardRankCounts[r] += 1;
    if (r > topBoardRank) topBoardRank = r;
  }

  const h1 = c1 >> 2;
  const h2 = c2 >> 2;

  if (trips.length >= 1) return 'set_trips';

  // Distinguish board-only pairs vs hero-connected pairs
  const heroTwoPair =
    pairs.length >= 2 ||
    (h1 !== h2 && boardRankCounts[h1] >= 1 && boardRankCounts[h2] >= 1);
  if (pairs.length >= 2) {
    const boardPairCount = boardRankCounts.filter((n) => n >= 2).length;
    if (boardPairCount === 0 || h1 === h2 || boardRankCounts[h1] >= 1 || boardRankCounts[h2] >= 1) {
      return 'two_pair';
    }
  } else if (heroTwoPair) {
    return 'two_pair';
  }

  if (h1 === h2 && h1 > topBoardRank) return 'overpair';
  if (boardRankCounts[h1] >= 1 && h1 === topBoardRank) return 'top_pair';
  if (boardRankCounts[h2] >= 1 && h2 === topBoardRank) return 'top_pair';
  if (h1 === h2 || boardRankCounts[h1] >= 1 || boardRankCounts[h2] >= 1) return 'mid_low_pair';

  if (boardInts.length < 5) {
    const heroSuits = new Set([c1 & 3, c2 & 3]);
    for (const hs of heroSuits) {
      if (suitCounts[hs] === 4) return 'flush_draw';
    }
    if (hasStraightDrawInMask(allMask)) return 'straight_draw';
  }

  return 'air';
}

function weightedPick(combos) {
  const totalW = combos.reduce((s, c) => s + c[2], 0);
  if (totalW <= 0) return combos[0];
  let r = Math.random() * totalW;
  for (let i = 0; i < combos.length; i++) {
    r -= combos[i][2];
    if (r <= 0) return combos[i];
  }
  return combos[combos.length - 1];
}

/** Analyze IP Range vs OOP Range on a 3..5 card board texture. */
export function analyzeRangeVsRangeBoard({ ipGrid, oopGrid, boardText, iterations = 1400 }) {
  const rawCards = parseCardList(boardText);
  const seen = new Set();
  const boardInts = [];
  for (const c of rawCards) {
    if (!seen.has(c) && boardInts.length < 5) {
      seen.add(c);
      boardInts.push(c);
    }
  }
  if (boardInts.length < 3) {
    return { error: 'Enter 3 to 5 unique board cards (e.g. As 7d 2c).' };
  }

  const ipCombos = expandGridCombos(ipGrid, seen);
  const oopCombos = expandGridCombos(oopGrid, seen);
  if (!ipCombos.length || !oopCombos.length) {
    return { error: 'Both IP and OOP ranges must contain at least one playable hand.' };
  }

  // Exact 12-bucket distribution for IP and OOP
  const ipBuckets = Object.fromEntries(HAND_CLASS_BUCKETS.map((b) => [b.id, 0]));
  const oopBuckets = Object.fromEntries(HAND_CLASS_BUCKETS.map((b) => [b.id, 0]));

  let ipTotalW = 0;
  let ipNutW = 0;
  for (const [c1, c2, w] of ipCombos) {
    const cat = classifyPostflopHand(c1, c2, boardInts);
    ipBuckets[cat] += w;
    ipTotalW += w;
    if (NUT_IDS.has(cat)) ipNutW += w;
  }

  let oopTotalW = 0;
  let oopNutW = 0;
  for (const [c1, c2, w] of oopCombos) {
    const cat = classifyPostflopHand(c1, c2, boardInts);
    oopBuckets[cat] += w;
    oopTotalW += w;
    if (NUT_IDS.has(cat)) oopNutW += w;
  }

  // Build remaining deck for Monte Carlo runouts
  const remainingDeck = [];
  for (let c = 0; c < 52; c++) {
    if (!seen.has(c)) remainingDeck.push(c);
  }
  const needCards = 5 - boardInts.length;

  let ipEqSum = 0;
  let oopEqSum = 0;
  let validSamples = 0;
  let attempts = 0;
  const maxAttempts = iterations * 4;

  while (validSamples < iterations && attempts < maxAttempts) {
    attempts++;
    const ip = weightedPick(ipCombos);
    const oop = weightedPick(oopCombos);
    if (ip[0] === oop[0] || ip[0] === oop[1] || ip[1] === oop[0] || ip[1] === oop[1]) continue;

    let b3 = boardInts[3];
    let b4 = boardInts[4];
    if (needCards > 0) {
      const dead = new Set([ip[0], ip[1], oop[0], oop[1]]);
      const picks = [];
      let safety = 0;
      while (picks.length < needCards && safety < 25) {
        safety++;
        const cand = remainingDeck[Math.floor(Math.random() * remainingDeck.length)];
        if (!dead.has(cand)) {
          dead.add(cand);
          picks.push(cand);
        }
      }
      if (picks.length < needCards) continue;
      if (boardInts.length === 3) {
        b3 = picks[0];
        b4 = picks[1];
      } else {
        b4 = picks[0];
      }
    }

    const sIp = eval7Fast(ip[0], ip[1], boardInts[0], boardInts[1], boardInts[2], b3, b4);
    const sOop = eval7Fast(oop[0], oop[1], boardInts[0], boardInts[1], boardInts[2], b3, b4);
    validSamples++;
    if (sIp > sOop) ipEqSum += 1;
    else if (sOop > sIp) oopEqSum += 1;
    else {
      ipEqSum += 0.5;
      oopEqSum += 0.5;
    }
  }

  const ipEquity = validSamples > 0 ? (ipEqSum / validSamples) * 100 : 50;
  const oopEquity = 100 - ipEquity;
  const equityDelta = ipEquity - oopEquity;

  const ipNutPct = ipTotalW > 0 ? (ipNutW / ipTotalW) * 100 : 0;
  const oopNutPct = oopTotalW > 0 ? (oopNutW / oopTotalW) * 100 : 0;
  const nutDelta = ipNutPct - oopNutPct;

  // Board coordination score
  const boardSuits = new Set(boardInts.map((c) => c & 3));
  const boardRanks = boardInts.map((c) => c >> 2).sort((a, b) => a - b);
  const spread = boardRanks[boardRanks.length - 1] - boardRanks[0];
  const isMonotone = boardSuits.size === 1;
  const isPaired = new Set(boardRanks).size < boardRanks.length;
  const isConnected = spread <= 4 && !isPaired;

  let recommendedFreq = '55%–65%';
  let preferredSizing = '50% Pot';
  let headline = 'Balanced Mixed C-Bet Texture';
  let reason = 'Neither player runs away with both range equity and nut density; mix medium C-bets with protected checks.';

  if (equityDelta >= 7 && (nutDelta >= -1.5 || isPaired || !isConnected)) {
    recommendedFreq = '75%–95%';
    preferredSizing = '25%–33% Pot';
    headline = 'High-Frequency Small Range C-Bet (IP Advantage)';
    reason = 'IP carries a decisive range equity and top-pair/overpair advantage on a static board, letting a small 1/3-pot range bet deny equity cheaply.';
  } else if (nutDelta >= 4 && isConnected) {
    recommendedFreq = '40%–55%';
    preferredSizing = '66%–75% Pot';
    headline = 'Polarized Big Sizing (Nut Advantage)';
    reason = 'Coordinated draws make protection valuable: IP should bet strong hands and high-equity draws for a large 2/3–3/4 pot sizing while checking medium pairs.';
  } else if (isMonotone) {
    recommendedFreq = '35%–50%';
    preferredSizing = '25%–33% Pot';
    headline = 'Conservative Small Sizing (Monotone Texture)';
    reason = 'Monotone flops flatten nut distributions cleanly; solvers check back weak one-pair hands and c-bet at moderate frequency for a 1/4–1/3 pot sizing.';
  } else if (equityDelta < 1 && isConnected) {
    recommendedFreq = '25%–40%';
    preferredSizing = '50%–66% Pot (or Check Back)';
    headline = 'Defensive / Selective C-Bet (Connected Low Board)';
    reason = 'The caller retains dense sets, two-pair, and straight draws here; check back marginal pairs and favor polarized turn barrels.';
  }

  const categories = HAND_CLASS_BUCKETS.map((b) => {
    const ipPct = ipTotalW > 0 ? (ipBuckets[b.id] / ipTotalW) * 100 : 0;
    const oopPct = oopTotalW > 0 ? (oopBuckets[b.id] / oopTotalW) * 100 : 0;
    return {
      ...b,
      ipPct,
      oopPct,
      delta: ipPct - oopPct,
    };
  });

  return {
    boardCodes: boardInts.map(cardIntToCode),
    ipComboCount: Math.round(ipTotalW),
    oopComboCount: Math.round(oopTotalW),
    ipEquity,
    oopEquity,
    equityDelta,
    ipNutPct,
    oopNutPct,
    nutDelta,
    categories,
    cbetGuidance: {
      recommendedFreq,
      preferredSizing,
      headline,
      reason,
    },
    samples: validSamples,
  };
}

// ---------- Flop / Turn / River C-Bet & Defense Quiz Bank ----------

function uiCard(code) {
  const rank = code[0].toUpperCase();
  const sk = code[1].toLowerCase();
  const suitObj = SUITS.find((s) => s.key === sk) || SUITS[0];
  return { rank, suit: suitObj, symbol: SUIT_SYMBOLS[sk] || suitObj.symbol };
}

const POSTFLOP_QUIZ_SPOTS = [
  {
    id: 'pf_flop_ahigh_ip_cbet',
    street: 'flop',
    spotType: 'Flop C-Bet (IP)',
    title: 'BTN vs BB Single-Raised Pot • Dry Ace-High Board',
    contextLine: 'BTN opens 2.5 BB, BB calls. Flop pot = 5.5 BB · Eff. Stack = 97.5 BB.',
    potBb: 5.5,
    facingBetBb: 0,
    heroPos: 'BTN (IP)',
    villainPos: 'BB (OOP)',
    board: ['As', '7d', '2c'],
    heroCards: ['Kd', 'Qs'],
    actions: [
      { id: 'bet_33', label: 'Bet 33% Pot (1.8 BB)', color: '#10b981' },
      { id: 'bet_75', label: 'Bet 75% Pot (4.1 BB)', color: '#0ea5e9' },
      { id: 'check', label: 'Check Back', color: '#475569' },
    ],
    bestAction: 'bet_33',
    acceptable: ['check'],
    mdfPct: null,
    equityNote: 'KQo has ~52% equity vs BB calling range plus immediate fold equity vs air/low pairs.',
    explanation:
      'On A-7-2 rainbow, the preflop BTN opener holds a huge range & nut advantage (all AA/AK/AQ/AJ). Solver strategies range-bet small (25%–33% pot) to fold out BB equity like 98s/T6s at low risk.',
  },
  {
    id: 'pf_flop_bb_mdf_vs_33',
    street: 'flop',
    spotType: 'Flop C-Bet Defense (OOP)',
    title: 'BB Defense vs Small 33% Flop C-Bet',
    contextLine: 'BTN opens 2.5 BB, BB calls. BTN C-bets 1.8 BB into 5.5 BB pot.',
    potBb: 5.5,
    facingBetBb: 1.8,
    heroPos: 'BB (OOP)',
    villainPos: 'BTN (IP)',
    board: ['Kh', '9c', '4d'],
    heroCards: ['Qs', 'Js'],
    actions: [
      { id: 'call', label: 'Call (1.8 BB)', color: '#0ea5e9' },
      { id: 'raise', label: 'Check-Raise (6.2 BB)', color: '#f43f5e' },
      { id: 'fold', label: 'Fold', color: '#334155' },
    ],
    bestAction: 'call',
    acceptable: ['raise'],
    mdfPct: 75.3,
    potOddsPct: 19.8,
    equityNote: 'QJs holds 2 overcards/gutshot-backdoor spades (34%+ equity vs range) needing just 19.8% pot odds.',
    explanation:
      'Facing a 33% pot bet, Minimum Defense Frequency is 5.5 / (5.5 + 1.8) = 75.3%. With backdoor flush draw, backdoor straight draw, and two live broadways needing only 19.8% to continue, folding QJs is a major over-fold leak.',
  },
  {
    id: 'pf_flop_low_wet_check',
    street: 'flop',
    spotType: 'Flop OOP / IP Check Discipline',
    title: 'CO vs BB • Connected Low Board Caution',
    contextLine: 'CO opens 2.5 BB, BB calls. BB checks on 7♥ 6♥ 5♦. Pot = 5.5 BB.',
    potBb: 5.5,
    facingBetBb: 0,
    heroPos: 'CO (IP)',
    villainPos: 'BB (OOP)',
    board: ['7h', '6h', '5d'],
    heroCards: ['Ac', 'Kd'],
    actions: [
      { id: 'bet_33', label: 'Bet 33% Pot (1.8 BB)', color: '#10b981' },
      { id: 'bet_75', label: 'Bet 75% Pot (4.1 BB)', color: '#0ea5e9' },
      { id: 'check', label: 'Check Back', color: '#475569' },
    ],
    bestAction: 'check',
    acceptable: [],
    mdfPct: null,
    equityNote: 'BB hits 7-6-5 with far more two-pairs, sets, and made straights (98s, 84s, 65s, 76s, 43s).',
    explanation:
      'Connected low textures invert the usual IP advantage: BB has dense two-pairs, sets, and straights, so BB check-raises aggressively. AKo without a heart belongs in a high-frequency check-back range.',
  },
  {
    id: 'pf_flop_bb_vs_75_mdf',
    street: 'flop',
    spotType: 'Facing Polarized 75% C-Bet',
    title: 'BB vs Large Polarized C-Bet on Q-T-3 Two-Tone',
    contextLine: 'CO opens 2.5 BB, BB calls. CO bets 4.1 BB into 5.5 BB pot (75%).',
    potBb: 5.5,
    facingBetBb: 4.1,
    heroPos: 'BB (OOP)',
    villainPos: 'CO (IP)',
    board: ['Qh', 'Ts', '3h'],
    heroCards: ['Ah', '5c'],
    actions: [
      { id: 'call', label: 'Call (4.1 BB)', color: '#0ea5e9' },
      { id: 'raise', label: 'Check-Raise (12.5 BB)', color: '#f43f5e' },
      { id: 'fold', label: 'Fold', color: '#334155' },
    ],
    bestAction: 'fold',
    acceptable: [],
    mdfPct: 57.3,
    potOddsPct: 29.9,
    equityNote: 'A5o with only Ace-high and no heart flush draw drops sharply vs a polarized 75% range.',
    explanation:
      'Against a 75% pot bet, MDF falls to 57.3% (pot odds 29.9%). Without a pair or a heart draw (holding Ah blocks villain’s heart bluffs too!), A5o offsuit is an easy fold while pairs + draws defend.',
  },
  {
    id: 'pf_turn_second_barrel',
    street: 'turn',
    spotType: 'Turn 2nd Barrel',
    title: 'Turn Overcard Barrel With Equity & Fold Equity',
    contextLine: 'BTN c-bets 1.8 BB on J♠ 7♦ 2♣, BB calls. Turn is A♥. Pot = 9.1 BB.',
    potBb: 9.1,
    facingBetBb: 0,
    heroPos: 'BTN (IP)',
    villainPos: 'BB (OOP)',
    board: ['Js', '7d', '2c', 'Ah'],
    heroCards: ['Kc', 'Ts'],
    actions: [
      { id: 'bet_75', label: 'Barrel 75% Pot (6.8 BB)', color: '#10b981' },
      { id: 'bet_33', label: 'Bet 33% Pot (3.0 BB)', color: '#0ea5e9' },
      { id: 'check', label: 'Check Back', color: '#475569' },
    ],
    bestAction: 'bet_75',
    acceptable: ['bet_33'],
    mdfPct: null,
    equityNote: 'KTs holds a Queen-gutter + King overcard (~18% vs Ax, higher vs Jx) while the Ace turn strongly favors BTN.',
    explanation:
      'An offsuit Ace turn dramatically shifts equity toward the BTN opener while putting pressure on BB’s Jx and 7x flop floats. With gutshot equity to the nuts (Queen) and zero showdown value, firing a polarized 75% barrel folds out middle pairs cleanly.',
  },
  {
    id: 'pf_turn_overbet_defense',
    street: 'turn',
    spotType: 'Turn Defense vs Overbet',
    title: 'Defending Strong Top Pair vs 125% Turn Overbet',
    contextLine: 'Pot = 14 BB on Q♠ 8♥ 4♦ 2♣. CO fires 17.5 BB (125% pot). Eff. Stack = 78 BB.',
    potBb: 14,
    facingBetBb: 17.5,
    heroPos: 'BB (OOP)',
    villainPos: 'CO (IP)',
    board: ['Qs', '8h', '4d', '2c'],
    heroCards: ['Ad', 'Qc'],
    actions: [
      { id: 'call', label: 'Call (17.5 BB)', color: '#0ea5e9' },
      { id: 'raise', label: 'Check-Raise All-In', color: '#f43f5e' },
      { id: 'fold', label: 'Fold', color: '#334155' },
    ],
    bestAction: 'call',
    acceptable: [],
    mdfPct: 44.4,
    potOddsPct: 35.7,
    equityNote: 'Top Pair Top Kicker (AQ) sits high enough in BB’s uncapped/capped Qx continuum to comfortably call one overbet.',
    explanation:
      'Facing a 125% overbet, MDF is 44.4%. AQ is near the very top of BB’s single-pair bluff-catchers, beating KQ/QJ value bets that occasionally size up while catching missed broadways and backdoor floats. Folding TPTK here is far too tight; raising only isolates against 88/44/QQ.',
  },
  {
    id: 'pf_river_thin_value',
    street: 'river',
    spotType: 'River Value Bet vs Check',
    title: 'Thin River Value on Safe Brick Runout',
    contextLine: 'BTN vs BB · Bet flop, checked turn on K♦ 9♣ 4♠ 2♥ 6♦. River Pot = 13 BB.',
    potBb: 13,
    facingBetBb: 0,
    heroPos: 'BTN (IP)',
    villainPos: 'BB (OOP)',
    board: ['Kd', '9c', '4s', '2h', '6d'],
    heroCards: ['Kh', 'Jc'],
    actions: [
      { id: 'bet_50', label: 'Value Bet 50% (6.5 BB)', color: '#10b981' },
      { id: 'bet_100', label: 'Overbet 125% (16 BB)', color: '#0ea5e9' },
      { id: 'check', label: 'Check Back', color: '#475569' },
    ],
    bestAction: 'bet_50',
    acceptable: [],
    mdfPct: null,
    equityNote: 'BB capped their range after checking flop, calling once, and checking river twice.',
    explanation:
      'After turn goes check-check and BB checks river on a brick 6♦, BB’s range is heavily weighted toward 9x, K-weak, 4x, and 55–88. KJ easily extracts thin value with a ~50% pot bet; checking leaves significant value on the table.',
  },
  {
    id: 'pf_river_blocker_bluff',
    street: 'river',
    spotType: 'River Polarized Bluff',
    title: 'River Triple-Barrel Bluff With Nut-Flush Blocker',
    contextLine: 'BTN vs BB · Flop K♠ 9♠ 4♣, Turn 2♦, River 7♥ (missed flush). Pot = 36 BB.',
    potBb: 36,
    facingBetBb: 0,
    heroPos: 'BTN (IP)',
    villainPos: 'BB (OOP)',
    board: ['Ks', '9s', '4c', '2d', '7h'],
    heroCards: ['As', '5s'],
    actions: [
      { id: 'bet_75', label: 'Bluff 75% Pot (27 BB)', color: '#f43f5e' },
      { id: 'bet_33', label: 'Bet 33% Pot (12 BB)', color: '#0ea5e9' },
      { id: 'check', label: 'Check / Give Up', color: '#475569' },
    ],
    bestAction: 'bet_75',
    acceptable: [],
    mdfPct: null,
    equityNote: 'As5s cannot win at showdown against any pair, yet holds the As blocker (reducing BB slowplayed flushes/AKs).',
    explanation:
      'Missed Ace-high flush draws with zero showdown value (As5s) are prime river triple-barrel bluff candidates. Betting 75% pot forces K-weak, Q9s, and 88–TT into tough river spots while you balance value hands like AK/K9/99.',
  },
];

export function generatePostflopQuizSpot(streetFilter = 'all') {
  const pool =
    streetFilter === 'all'
      ? POSTFLOP_QUIZ_SPOTS
      : POSTFLOP_QUIZ_SPOTS.filter((s) => s.street === streetFilter);
  const pick = (pool.length ? pool : POSTFLOP_QUIZ_SPOTS)[
    Math.floor(Math.random() * (pool.length || POSTFLOP_QUIZ_SPOTS.length))
  ];
  return {
    ...pick,
    boardUi: pick.board.map(uiCard),
    heroUi: pick.heroCards.map(uiCard),
  };
}

export function gradePostflopQuizDecision(spot, actionId) {
  const isOptimal = actionId === spot.bestAction;
  const isAcceptable = !isOptimal && (spot.acceptable || []).includes(actionId);
  const bestLabel =
    (spot.actions || []).find((a) => a.id === spot.bestAction)?.label || spot.bestAction;
  return {
    isOptimal,
    isAcceptable,
    chosenId: actionId,
    bestActionId: spot.bestAction,
    bestLabel,
    verdictLabel: isOptimal
      ? 'Optimal Solver Line'
      : isAcceptable
      ? 'Playable Mixed Line'
      : `Suboptimal — Preferred: ${bestLabel}`,
    explanation: spot.explanation,
    mdfPct: spot.mdfPct,
    potOddsPct: spot.potOddsPct,
    equityNote: spot.equityNote,
  };
}
