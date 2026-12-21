import { randomInt } from 'node:crypto';

export type ClubVariant =
  | 'nlh'
  | 'plo4'
  | 'plo5'
  | 'plo6'
  | 'plo8'
  | 'short_deck'
  | 'pineapple'
  | 'crazy_pineapple';

export interface HandEvalResult {
  score: number;
  label: string;
}

export interface LowEvalResult {
  score: number; // higher is better (negated packed A-5 value)
  label: string;
}

const RANKS_FULL = ['2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K', 'A'];
const RANKS_SHORT = ['6', '7', '8', '9', 'T', 'J', 'Q', 'K', 'A'];
const SUITS = ['s', 'h', 'd', 'c'];

const RANK_VAL: Record<string, number> = {
  '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8,
  '9': 9, T: 10, J: 11, Q: 12, K: 13, A: 14,
};

const LOW_RANK_VAL: Record<string, number> = {
  A: 1, '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8,
};

const RANK_NAME: Record<number, string> = {
  1: 'A', 2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8',
  9: '9', 10: 'T', 11: 'J', 12: 'Q', 13: 'K', 14: 'A',
};

export function normalizeClubVariant(raw: unknown): ClubVariant {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'plo' || s === 'plo4') return 'plo4';
  if (s === 'plo5') return 'plo5';
  if (s === 'plo6') return 'plo6';
  if (s === 'plo8') return 'plo8';
  if (s === 'short_deck') return 'short_deck';
  if (s === 'pineapple') return 'pineapple';
  if (s === 'crazy_pineapple') return 'crazy_pineapple';
  return 'nlh';
}

export function createShuffledDeck(variant: ClubVariant = 'nlh'): string[] {
  const ranks = variant === 'short_deck' ? RANKS_SHORT : RANKS_FULL;
  const deck: string[] = [];
  for (const r of ranks) {
    for (const s of SUITS) deck.push(`${r}${s}`);
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    const tmp = deck[i];
    deck[i] = deck[j];
    deck[j] = tmp;
  }
  return deck;
}

export function holeCardCountForVariant(variant: ClubVariant): number {
  if (variant === 'plo4' || variant === 'plo8') return 4;
  if (variant === 'plo5') return 5;
  if (variant === 'plo6') return 6;
  if (variant === 'pineapple' || variant === 'crazy_pineapple') return 3;
  return 2;
}

export function isPotLimitClubVariant(variant: ClubVariant): boolean {
  return variant === 'plo4' || variant === 'plo5' || variant === 'plo6' || variant === 'plo8';
}

export function isOmahaStyleVariant(variant: ClubVariant): boolean {
  return variant === 'plo4' || variant === 'plo5' || variant === 'plo6' || variant === 'plo8';
}

function packScore(category: number, tiebreakers: number[]): number {
  let s = category;
  for (let i = 0; i < 5; i++) {
    s = s * 16 + (tiebreakers[i] ?? 0);
  }
  return s;
}

function straightHigh5(vals: number[], shortDeck: boolean): number {
  const uniq = [...new Set(vals)].sort((a, b) => b - a);
  if (uniq.length !== 5) return 0;
  if (uniq[0] - uniq[4] === 4) return uniq[0];
  if (!shortDeck && uniq[0] === 14 && uniq[1] === 5 && uniq[4] === 2) return 5;
  if (shortDeck && uniq[0] === 14 && uniq[1] === 9 && uniq[4] === 6) return 9;
  return 0;
}

export function eval5Cards(cards5: string[], shortDeck = false): HandEvalResult {
  const vals = cards5.map((c) => RANK_VAL[c[0]]).sort((a, b) => b - a);
  const isFlush = cards5.every((c) => c[1] === cards5[0][1]);
  const counts = new Map<number, number>();
  for (const v of vals) counts.set(v, (counts.get(v) || 0) + 1);
  const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const st = straightHigh5(vals, shortDeck);

  if (isFlush && st) {
    return {
      score: packScore(8, [st]),
      label: st === 14 ? 'Royal Flush' : `Straight Flush (${RANK_NAME[st]}-high)`,
    };
  }
  if (groups[0][1] === 4) {
    return {
      score: packScore(7, [groups[0][0], groups[1][0]]),
      label: `Four of a Kind (${RANK_NAME[groups[0][0]]}s)`,
    };
  }
  if (groups[0][1] === 3 && groups[1]?.[1] === 2) {
    const cat = shortDeck ? 5 : 6;
    return {
      score: packScore(cat, [groups[0][0], groups[1][0]]),
      label: `Full House (${RANK_NAME[groups[0][0]]}s full)`,
    };
  }
  if (isFlush) {
    const cat = shortDeck ? 6 : 5;
    return {
      score: packScore(cat, vals),
      label: `Flush (${RANK_NAME[vals[0]]}-high)`,
    };
  }
  if (st) {
    return {
      score: packScore(4, [st]),
      label: `Straight (${RANK_NAME[st]}-high)`,
    };
  }
  if (groups[0][1] === 3) {
    const kickers = groups.slice(1).map((g) => g[0]);
    return {
      score: packScore(3, [groups[0][0], ...kickers]),
      label: `Three of a Kind (${RANK_NAME[groups[0][0]]}s)`,
    };
  }
  if (groups[0][1] === 2 && groups[1]?.[1] === 2) {
    return {
      score: packScore(2, [groups[0][0], groups[1][0], groups[2][0]]),
      label: `Two Pair (${RANK_NAME[groups[0][0]]}s & ${RANK_NAME[groups[1][0]]}s)`,
    };
  }
  if (groups[0][1] === 2) {
    const kickers = groups.slice(1).map((g) => g[0]);
    return {
      score: packScore(1, [groups[0][0], ...kickers]),
      label: `Pair (${RANK_NAME[groups[0][0]]}s)`,
    };
  }
  return {
    score: packScore(0, vals),
    label: `High Card (${RANK_NAME[vals[0]]})`,
  };
}

function combos<T>(arr: T[], k: number): T[][] {
  const res: T[][] = [];
  const cur: T[] = [];
  function walk(start: number) {
    if (cur.length === k) {
      res.push([...cur]);
      return;
    }
    for (let i = start; i <= arr.length - (k - cur.length); i++) {
      cur.push(arr[i]);
      walk(i + 1);
      cur.pop();
    }
  }
  if (k <= arr.length) walk(0);
  return res;
}

export function evaluateBestHand(
  holeCards: string[],
  boardCards: string[],
  variant: ClubVariant = 'nlh'
): HandEvalResult {
  const shortDeck = variant === 'short_deck';
  let best: HandEvalResult = { score: -1, label: 'High Card' };

  if (isOmahaStyleVariant(variant)) {
    const hCombos = combos(holeCards, 2);
    const bCombos = combos(boardCards, 3);
    for (const hc of hCombos) {
      for (const bc of bCombos) {
        const res = eval5Cards([...hc, ...bc], false);
        if (res.score > best.score) best = res;
      }
    }
    return best;
  }

  const all = [...holeCards, ...boardCards];
  for (const c5 of combos(all, 5)) {
    const res = eval5Cards(c5, shortDeck);
    if (res.score > best.score) best = res;
  }
  return best;
}

export function evaluateBestLowHand(
  holeCards: string[],
  boardCards: string[]
): LowEvalResult | null {
  const hCombos = combos(holeCards, 2);
  const bCombos = combos(boardCards, 3);
  let bestScore = -Infinity;
  let bestVals: number[] | null = null;

  for (const hc of hCombos) {
    const hVals = hc.map((c) => LOW_RANK_VAL[c[0]]);
    if (hVals.some((v) => v == null) || hVals[0] === hVals[1]) continue;
    for (const bc of bCombos) {
      const bVals = bc.map((c) => LOW_RANK_VAL[c[0]]);
      if (bVals.some((v) => v == null)) continue;
      const merged = [...hVals, ...bVals];
      if (new Set(merged).size !== 5) continue;
      const desc = merged.sort((a, b) => b - a);
      let packed = 0;
      for (const v of desc) packed = packed * 16 + v;
      const score = -packed; // higher negative = better (lower) low
      if (score > bestScore) {
        bestScore = score;
        bestVals = desc;
      }
    }
  }

  if (!bestVals) return null;
  const label = `Low (${bestVals.map((v) => RANK_NAME[v]).join('-')})`;
  return { score: bestScore, label };
}

export interface ClubEquityEntry {
  playerId: string;
  winPct: number;
  tiePct: number;
  equityPct: number;
  cleanOuts: string[];
  chopOuts: string[];
  handLabel: string;
  isDrawingDead: boolean;
}

function buildRemainingDeck(variant: ClubVariant, usedCards: Set<string>): string[] {
  const ranks = variant === 'short_deck' ? RANKS_SHORT : RANKS_FULL;
  const out: string[] = [];
  for (const r of ranks) {
    for (const s of SUITS) {
      const code = `${r}${s}`;
      if (!usedCards.has(code)) out.push(code);
    }
  }
  return out;
}

function roundPct(v: number): number {
  return Math.round(v * 10) / 10;
}

function scoreBoardShowdown(
  holeCardsById: Record<string, string[]>,
  contenderIds: string[],
  board: string[],
  variant: ClubVariant
): { shares: Record<string, number>; winnerIds: string[]; tieIds: string[] } {
  const shares: Record<string, number> = {};
  for (const id of contenderIds) shares[id] = 0;

  if (variant === 'plo8') {
    const highEvals = contenderIds.map((id) => ({
      id,
      score: evaluateBestHand(holeCardsById[id] || [], board, 'plo8').score,
    }));
    const lowEvals = contenderIds
      .map((id) => {
        const res = evaluateBestLowHand(holeCardsById[id] || [], board);
        return res ? { id, score: res.score } : null;
      })
      .filter((x): x is { id: string; score: number } => x !== null);

    const bestHi = Math.max(...highEvals.map((e) => e.score));
    const hiWinners = highEvals.filter((e) => e.score === bestHi).map((e) => e.id);
    if (lowEvals.length > 0) {
      const bestLo = Math.max(...lowEvals.map((e) => e.score));
      const loWinners = lowEvals.filter((e) => e.score === bestLo).map((e) => e.id);
      for (const id of hiWinners) shares[id] += 0.5 / hiWinners.length;
      for (const id of loWinners) shares[id] += 0.5 / loWinners.length;
    } else {
      for (const id of hiWinners) shares[id] += 1 / hiWinners.length;
    }
  } else {
    const evals = contenderIds.map((id) => ({
      id,
      score: evaluateBestHand(holeCardsById[id] || [], board, variant).score,
    }));
    const best = Math.max(...evals.map((e) => e.score));
    const winners = evals.filter((e) => e.score === best).map((e) => e.id);
    for (const id of winners) shares[id] += 1 / winners.length;
  }

  const maxShare = Math.max(...contenderIds.map((id) => shares[id]));
  const winners = contenderIds.filter((id) => shares[id] > 0);
  const fullWinner = contenderIds.filter((id) => shares[id] >= 0.9999);
  if (fullWinner.length === 1) {
    return { shares, winnerIds: fullWinner, tieIds: [] };
  }
  const topIds = contenderIds.filter((id) => shares[id] >= maxShare - 0.0001 && shares[id] > 0);
  return { shares, winnerIds: [], tieIds: topIds.length > 0 ? topIds : winners };
}

export function computeBoardEquityAndOuts({
  holeCardsById,
  contenderIds,
  board,
  variant = 'nlh',
  allKnownCards = [],
}: {
  holeCardsById: Record<string, string[]>;
  contenderIds: string[];
  board: string[];
  variant?: ClubVariant;
  allKnownCards?: string[];
}): ClubEquityEntry[] {
  const validIds = contenderIds.filter((id) => (holeCardsById[id] || []).length >= 2);
  if (validIds.length === 0) return [];
  if (validIds.length === 1) {
    const id = validIds[0];
    const lbl = board.length >= 3
      ? evaluateBestHand(holeCardsById[id] || [], board, variant).label
      : 'Preflop';
    return [{
      playerId: id,
      winPct: 100,
      tiePct: 0,
      equityPct: 100,
      cleanOuts: [],
      chopOuts: [],
      handLabel: lbl,
      isDrawingDead: false,
    }];
  }

  const used = new Set<string>();
  for (const c of board) used.add(c);
  for (const c of allKnownCards) used.add(c);
  for (const id of validIds) {
    for (const c of holeCardsById[id] || []) used.add(c);
  }
  const deck = buildRemainingDeck(variant, used);
  const needed = Math.max(0, 5 - board.length);

  const equitySum: Record<string, number> = {};
  const winCount: Record<string, number> = {};
  const tieCount: Record<string, number> = {};
  const cleanOuts: Record<string, string[]> = {};
  const chopOuts: Record<string, string[]> = {};
  for (const id of validIds) {
    equitySum[id] = 0;
    winCount[id] = 0;
    tieCount[id] = 0;
    cleanOuts[id] = [];
    chopOuts[id] = [];
  }

  let trials = 0;
  const recordBoard = (fullBoard: string[], cardAdded?: string) => {
    const res = scoreBoardShowdown(holeCardsById, validIds, fullBoard, variant);
    for (const id of validIds) {
      equitySum[id] += res.shares[id];
      if (res.winnerIds.includes(id)) {
        winCount[id] += 1;
        if (cardAdded) cleanOuts[id].push(cardAdded);
      } else if (res.tieIds.includes(id)) {
        tieCount[id] += 1;
        if (cardAdded) chopOuts[id].push(cardAdded);
      }
    }
    trials += 1;
  };

  if (needed === 0) {
    recordBoard(board);
  } else if (needed === 1) {
    // Exact river enumeration & exact outs
    for (const c of deck) {
      recordBoard([...board, c], c);
    }
  } else {
    const isHeavy =
      isOmahaStyleVariant(variant) ||
      validIds.length > 2 ||
      needed > 2;

    if (!isHeavy && needed === 2 && deck.length <= 48) {
      // Exact flop-to-river enumeration for heads-up NLH / Short Deck / Pineapple
      for (let i = 0; i < deck.length; i++) {
        for (let j = i + 1; j < deck.length; j++) {
          recordBoard([...board, deck[i], deck[j]]);
        }
      }
    } else {
      const targetTrials = isOmahaStyleVariant(variant)
        ? (variant === 'plo6' ? 240 : variant === 'plo5' ? 320 : 420)
        : 550;
      const pool = [...deck];
      for (let t = 0; t < targetTrials && pool.length >= needed; t++) {
        // Partial Fisher-Yates for fast unbiased sampling
        for (let k = 0; k < needed; k++) {
          const j = k + randomInt(pool.length - k);
          const tmp = pool[k];
          pool[k] = pool[j];
          pool[j] = tmp;
        }
        recordBoard([...board, ...pool.slice(0, needed)]);
      }
    }

    // On flop (needed === 2), compute single-card turn outs for trailing players (cards that put them ahead on turn)
    if (needed === 2 && board.length === 3 && !isOmahaStyleVariant(variant)) {
      const curNow = scoreBoardShowdown(holeCardsById, validIds, board, variant);
      const leaderIds = new Set([...curNow.winnerIds, ...curNow.tieIds]);
      const trailingIds = validIds.filter((id) => !leaderIds.has(id));
      if (trailingIds.length > 0) {
        for (const c of deck) {
          const nextRes = scoreBoardShowdown(holeCardsById, validIds, [...board, c], variant);
          for (const id of trailingIds) {
            if (nextRes.winnerIds.includes(id)) cleanOuts[id].push(c);
            else if (nextRes.tieIds.includes(id)) chopOuts[id].push(c);
          }
        }
      }
    }
  }

  const denom = Math.max(1, trials);
  // Only expose outs list for players who are NOT already leading on turn (or everyone trailing with <= 20 outs)
  const rawEntries = validIds.map((id) => {
    const eq = (equitySum[id] / denom) * 100;
    const winP = (winCount[id] / denom) * 100;
    const tieP = (tieCount[id] / denom) * 100;
    const handLabel = board.length >= 3
      ? evaluateBestHand(holeCardsById[id] || [], board, variant).label
      : 'Preflop';
    return {
      playerId: id,
      winPct: roundPct(winP),
      tiePct: roundPct(tieP),
      equityPct: roundPct(eq),
      cleanOuts: cleanOuts[id],
      chopOuts: chopOuts[id],
      handLabel,
      isDrawingDead: needed > 0 && equitySum[id] === 0,
    };
  });

  // Sort leaders cleanly only inside UI; trim outs for current leader on turn if > 24 cards
  const bestCurrentEq = Math.max(...rawEntries.map((e) => e.equityPct));
  return rawEntries.map((entry) => {
    const isClearLeader = entry.equityPct >= bestCurrentEq && entry.cleanOuts.length > 22;
    return {
      ...entry,
      cleanOuts: isClearLeader ? [] : entry.cleanOuts.slice(0, 20),
      chopOuts: isClearLeader ? [] : entry.chopOuts.slice(0, 12),
    };
  });
}
