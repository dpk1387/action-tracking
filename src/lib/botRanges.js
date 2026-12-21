import { calcEquity, evaluate7, evaluateOmahaStyle } from '@/lib/poker';

const RANKS = ['A', 'K', 'Q', 'J', 'T', '9', '8', '7', '6', '5', '4', '3', '2'];
const SUITS = ['s', 'h', 'd', 'c'];
const RANK_VAL = { '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9, T: 10, J: 11, Q: 12, K: 13, A: 14 };
const RANK_IDX = Object.fromEntries(RANKS.map((r, i) => [r, i]));

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

/** Canonical 2-card key, e.g. 'AA', 'AKs', 'QJo'. */
export function nlhHandKey(cards) {
  if (!Array.isArray(cards) || cards.length < 2) return '72o';
  const [a, b] = cards;
  const va = RANK_VAL[a.rank] || 2;
  const vb = RANK_VAL[b.rank] || 2;
  const hi = va >= vb ? a : b;
  const lo = hi === a ? b : a;
  if (hi.rank === lo.rank) return `${hi.rank}${lo.rank}`;
  return `${hi.rank}${lo.rank}${hi.suit === lo.suit ? 's' : 'o'}`;
}

/**
 * Parse compact poker range notation into a Set of 169 hand keys.
 * Supports: 'AA', 'JJ-77', '88+', 'AKs', 'A9s-A2s', 'A5s+', 'KQo', 'QJo-Q9o'.
 */
export function parseRange(spec) {
  const set = new Set();
  if (!spec) return set;
  const tokens = spec.split(/[\s,]+/).filter(Boolean);
  for (const tok of tokens) {
    if (tok.includes('-')) {
      const [start, end] = tok.split('-');
      if (start.length === 2 && start[0] === start[1]) {
        const i1 = RANK_IDX[start[0]];
        const i2 = RANK_IDX[end[0]];
        const lo = Math.min(i1, i2);
        const hi = Math.max(i1, i2);
        for (let i = lo; i <= hi; i++) set.add(`${RANKS[i]}${RANKS[i]}`);
      } else {
        const hiR = start[0];
        const suf = start[2] || '';
        const i1 = RANK_IDX[start[1]];
        const i2 = RANK_IDX[end[1]];
        const lo = Math.min(i1, i2);
        const hi = Math.max(i1, i2);
        for (let i = lo; i <= hi; i++) {
          if (RANKS[i] !== hiR) set.add(`${hiR}${RANKS[i]}${suf}`);
        }
      }
    } else if (tok.endsWith('+')) {
      const base = tok.slice(0, -1);
      if (base.length === 2 && base[0] === base[1]) {
        const idx = RANK_IDX[base[0]];
        for (let i = 0; i <= idx; i++) set.add(`${RANKS[i]}${RANKS[i]}`);
      } else {
        const hiR = base[0];
        const suf = base[2] || '';
        const hiIdx = RANK_IDX[hiR];
        const loIdx = RANK_IDX[base[1]];
        for (let i = hiIdx + 1; i <= loIdx; i++) set.add(`${hiR}${RANKS[i]}${suf}`);
      }
    } else {
      set.add(tok);
    }
  }
  return set;
}

// ============================================================================
// REAL NLH PREFLOP CHARTS (100bb RFI, 3-Bet, BB Defend, 20bb Nash Push/Fold)
// ============================================================================
export const NLH_RFI_CHARTS = {
  // ~14% UTG (9-max / 8-max)
  UTG: parseRange('AA-66, AKs-A2s, KQs-K9s, QJs-Q9s, JTs-J9s, T9s, 98s, 87s, 76s, AKo-ATo, KQo-KJo'),
  // ~18% HJ / MP
  HJ: parseRange('AA-55, AKs-A2s, KQs-K8s, QJs-Q9s, JTs-J8s, T9s-T8s, 98s-97s, 87s, 76s, 65s, 54s, AKo-ATo, KQo-KTo, QJo'),
  // ~26% CO (and 4-max UTG!)
  CO: parseRange('AA-22, AKs-A2s, KQs-K5s, QJs-Q7s, JTs-J7s, T9s-T7s, 98s-97s, 87s-86s, 76s-75s, 65s, 54s, AKo-A8o, KQo-K9o, QJo-Q9o, JTo-J9o, T9o'),
  // ~44% BTN
  BTN: parseRange('AA-22, AKs-A2s, KQs-K2s, QJs-Q4s, JTs-J5s, T9s-T6s, 98s-95s, 87s-85s, 76s-74s, 65s-64s, 54s-53s, 43s, AKo-A2o, KQo-K7o, QJo-Q8o, JTo-J8o, T9o-T8o, 98o, 87o, 76o'),
  // ~38% SB (open-raise vs BB)
  SB: parseRange('AA-22, AKs-A2s, KQs-K3s, QJs-Q5s, JTs-J6s, T9s-T6s, 98s-96s, 87s-85s, 76s-74s, 65s-64s, 54s, AKo-A4o, KQo-K8o, QJo-Q9o, JTo-J8o, T9o-T8o, 98o'),
  // ~78% HU BTN/SB (deep / normal)
  HU_SB: parseRange('AA-22, AKs-A2s, KQs-K2s, QJs-Q2s, JTs-J2s, T9s-T2s, 98s-92s, 87s-83s, 76s-73s, 65s-63s, 54s-52s, 43s-42s, 32s, AKo-A2o, KQo-K3o, QJo-Q5o, JTo-J6o, T9o-T6o, 98o-96o, 87o-85o, 76o-75o, 65o-64o, 54o'),
};

export const NLH_3BET_CHARTS = {
  // Polarized + linear IP 3-bet vs early/mid open (~8%)
  IP_VS_EP: parseRange('AA-JJ, AKs-AJs, A5s-A4s, KQs-KJs, QJs, T9s, 76s, AKo-AQo'),
  // Wider IP 3-bet vs CO/BTN (~12%)
  IP_VS_LP: parseRange('AA-99, AKs-ATs, A5s-A2s, KQs-KTs, K9s, QJs-QTs, JTs-J9s, T9s-T8s, 98s, 87s, 76s, 65s, AKo-AJo, KQo'),
  // Tighter polar OOP 3-bet vs EP/MP (~7%)
  OOP_VS_EP: parseRange('AA-JJ, AKs-AQs, A5s-A4s, KQs, AKo-AQo'),
  // Active OOP 3-bet vs BTN/CO steal (~13%)
  OOP_VS_LP: parseRange('AA-88, AKs-A9s, A5s-A2s, KQs-K9s, QJs-Q9s, JTs-J9s, T9s, 98s, 87s, 76s, 65s, 54s, AKo-ATo, KQo-KJo'),
  // HU BB 3-bet vs SB (~16%)
  HU_BB: parseRange('AA-77, AKs-A8s, A5s-A2s, KQs-K8s, QJs-Q9s, JTs-J9s, T9s-T8s, 98s, 87s, 76s, 65s, 54s, AKo-ATo, KQo-KTo, QJo'),
};

export const NLH_BB_DEFEND_CHARTS = {
  // vs UTG / HJ (~30%)
  VS_EP: parseRange('AA-22, AKs-A2s, KQs-K8s, QJs-Q9s, JTs-J9s, T9s-T8s, 98s-97s, 87s-86s, 76s-75s, 65s, 54s, AKo-ATo, KQo-KJo, QJo'),
  // vs CO (~44%)
  VS_CO: parseRange('AA-22, AKs-A2s, KQs-K4s, QJs-Q6s, JTs-J7s, T9s-T7s, 98s-96s, 87s-85s, 76s-74s, 65s-64s, 54s-53s, AKo-A7o, KQo-K9o, QJo-Q9o, JTo-J9o, T9o'),
  // vs BTN / SB (~60%)
  VS_BTN: parseRange('AA-22, AKs-A2s, KQs-K2s, QJs-Q3s, JTs-J4s, T9s-T5s, 98s-95s, 87s-84s, 76s-74s, 65s-63s, 54s-52s, 43s, AKo-A2o, KQo-K6o, QJo-Q7o, JTo-J7o, T9o-T7o, 98o-97o, 87o, 76o, 65o'),
  // HU BB vs min-raise (~74%)
  HU_VS_MIN: parseRange('AA-22, AKs-A2s, KQs-K2s, QJs-Q2s, JTs-J2s, T9s-T3s, 98s-94s, 87s-84s, 76s-73s, 65s-63s, 54s-52s, 43s-42s, 32s, AKo-A2o, KQo-K4o, QJo-Q5o, JTo-J6o, T9o-T6o, 98o-96o, 87o-85o, 76o-75o, 65o-64o, 54o'),
};

// Real Nash-approximated push/fold charts (cEV, BB ante environment).
export const NLH_PUSH_CHARTS = {
  // <=10bb BTN / SB
  SB_10: parseRange('AA-22, AKs-A2s, KQs-K2s, QJs-Q4s, JTs-J6s, T9s-T6s, 98s-96s, 87s-85s, 76s-75s, 65s, 54s, AKo-A2o, KQo-K5o, QJo-Q7o, JTo-J7o, T9o-T7o, 98o-97o, 87o'),
  // <=15bb SB/BTN
  SB_15: parseRange('AA-22, AKs-A2s, KQs-K4s, QJs-Q6s, JTs-J7s, T9s-T7s, 98s-97s, 87s-86s, 76s, 65s, AKo-A2o, KQo-K7o, QJo-Q8o, JTo-J8o, T9o-T8o, 98o'),
  // <=20bb shove-or-fold jam subset (strong offsuit broadways, small-mid pairs, suited aces)
  SB_20: parseRange('AA-22, AKs-A2s, KQs-K8s, QJs-Q9s, JTs-J9s, T9s, 98s, AKo-A5o, KQo-K9o, QJo-QTo, JTo'),
  // <=12bb CO
  CO_12: parseRange('AA-22, AKs-A2s, KQs-K5s, QJs-Q7s, JTs-J8s, T9s-T8s, 98s, 87s, 76s, AKo-A4o, KQo-K8o, QJo-Q9o, JTo'),
  // <=12bb UTG/HJ
  UTG_12: parseRange('AA-33, AKs-A2s, KQs-K8s, QJs-Q9s, JTs, T9s, 98s, AKo-A8o, KQo-KTo, QJo'),
  // <=8bb UTG/HJ
  UTG_8: parseRange('AA-22, AKs-A2s, KQs-K5s, QJs-Q7s, JTs-J8s, T9s-T8s, 98s, 87s, AKo-A5o, KQo-K9o, QJo-QTo, JTo'),
};

/** Resolve canonical seat position name ('UTG'|'HJ'|'CO'|'BTN'|'SB'|'BB'). */
export function resolveSeatPosition(dealtCount, behind, isBB, isButton) {
  if (isBB) return 'BB';
  if (dealtCount === 2) return 'HU_SB';
  if (isButton || behind === 2) return 'BTN';
  if (behind === 1) return 'SB';
  if (behind === 3) return 'CO';
  if (behind === 4) return 'HJ';
  return 'UTG';
}

/** Check if an NLH hand belongs to the real preflop RFI chart for a seat. */
export function inNlhRfiChart(holeCards, pos) {
  const key = nlhHandKey(holeCards);
  const chart = NLH_RFI_CHARTS[pos] || NLH_RFI_CHARTS.CO;
  return chart.has(key);
}

export function inNlh3BetChart(holeCards, { inPosition, vsLate, headsUp }) {
  const key = nlhHandKey(holeCards);
  if (headsUp && !inPosition) return NLH_3BET_CHARTS.HU_BB.has(key);
  if (inPosition) return (vsLate ? NLH_3BET_CHARTS.IP_VS_LP : NLH_3BET_CHARTS.IP_VS_EP).has(key);
  return (vsLate ? NLH_3BET_CHARTS.OOP_VS_LP : NLH_3BET_CHARTS.OOP_VS_EP).has(key);
}

export function inNlhBbDefendChart(holeCards, { vsPos, headsUp, minRaise }) {
  const key = nlhHandKey(holeCards);
  if (headsUp && minRaise) return NLH_BB_DEFEND_CHARTS.HU_VS_MIN.has(key);
  if (vsPos === 'BTN' || vsPos === 'SB' || vsPos === 'HU_SB') return NLH_BB_DEFEND_CHARTS.VS_BTN.has(key);
  if (vsPos === 'CO') return NLH_BB_DEFEND_CHARTS.VS_CO.has(key);
  return NLH_BB_DEFEND_CHARTS.VS_EP.has(key);
}

export function inNlhPushChart(holeCards, { stackBB, pos }) {
  const key = nlhHandKey(holeCards);
  const isLate = pos === 'BTN' || pos === 'SB' || pos === 'HU_SB';
  if (stackBB <= 5) return true; // near-atc short jam handled by caller too
  if (isLate) {
    if (stackBB <= 10) return NLH_PUSH_CHARTS.SB_10.has(key);
    if (stackBB <= 15) return NLH_PUSH_CHARTS.SB_15.has(key);
    return NLH_PUSH_CHARTS.SB_20.has(key);
  }
  if (pos === 'CO') return stackBB <= 13 ? NLH_PUSH_CHARTS.CO_12.has(key) : NLH_PUSH_CHARTS.SB_20.has(key);
  return stackBB <= 8 ? NLH_PUSH_CHARTS.UTG_8.has(key) : NLH_PUSH_CHARTS.UTG_12.has(key);
}

// ============================================================================
// REAL PLO PREFLOP POSITION TIERS (percentage of best 4-card hands)
// ============================================================================
export const PLO_RFI_PCT = {
  UTG: 0.16,
  HJ: 0.21,
  CO: 0.29,
  BTN: 0.44,
  SB: 0.38,
  HU_SB: 0.68,
};

export const PLO_3BET_PCT = {
  IP_VS_EP: 0.055,
  IP_VS_LP: 0.088,
  OOP_VS_EP: 0.045,
  OOP_VS_LP: 0.095,
  HU_BB: 0.125,
};

export const PLO_BB_DEFEND_PCT = {
  VS_EP: 0.28,
  VS_CO: 0.40,
  VS_BTN: 0.56,
  HU_VS_MIN: 0.72,
};

// ============================================================================
// MULTI-STREET LINE MEMORY (who did what, sizing, check-raises, capped lines)
// ============================================================================
export function analyzeLineHistory(hand, selfIndex) {
  const history = Array.isArray(hand?.actionHistory) ? hand.actionHistory : [];
  const cp = hand?.players?.[selfIndex];
  const selfId = cp?.id;
  const street = hand?.street || 'preflop';

  let preflopAggressorId = null;
  let preflopRaises = 0;
  let limperCount = 0;
  const streetAggressor = { preflop: null, flop: null, turn: null, river: null };
  const streetRaises = { preflop: 0, flop: 0, turn: 0, river: 0 };
  const streetChecked = { flop: new Set(), turn: new Set(), river: new Set() };
  const streetActions = { preflop: [], flop: [], turn: [], river: [] };
  let checkRaisedThisStreet = false;
  let checkRaisedAnyStreet = false;
  let donkBetThisStreet = false;
  let lastAggAction = null;
  let lastAggPlayerId = null;
  let lastAggPlayerName = null;

  for (const ev of history) {
    const st = ev.street || 'preflop';
    const actType = ev.rawType || ev.action || '';
    const pid = ev.playerId;
    const isAgg = Boolean(ev.isAggressive) || actType === 'bet' || actType === 'raise' || actType === 'allin' || actType === 'all-in';

    if (streetActions[st]) streetActions[st].push(ev);

    if (st === 'preflop') {
      if (isAgg && Number(ev.chips || ev.rawChips || 0) > 0) {
        preflopRaises += 1;
        preflopAggressorId = pid;
        streetAggressor.preflop = pid;
        streetRaises.preflop += 1;
      } else if (actType === 'call' && preflopRaises === 0) {
        limperCount += 1;
      }
    } else if (streetChecked[st]) {
      if (actType === 'check') {
        streetChecked[st].add(pid);
      } else if (isAgg) {
        const hadChecked = streetChecked[st].has(pid);
        if (hadChecked) {
          checkRaisedAnyStreet = true;
          if (st === street) checkRaisedThisStreet = true;
        }
        const prevAgg = st === 'flop' ? preflopAggressorId : st === 'turn' ? (streetAggressor.flop ?? preflopAggressorId) : (streetAggressor.turn ?? streetAggressor.flop ?? preflopAggressorId);
        if (st === street && streetRaises[st] === 0 && prevAgg != null && pid !== prevAgg && !streetChecked[st].has(prevAgg)) {
          donkBetThisStreet = true;
        }
        streetAggressor[st] = pid;
        streetRaises[st] += 1;
      }
    }

    if (st === street && isAgg && pid !== selfId) {
      lastAggAction = ev;
      lastAggPlayerId = pid;
      lastAggPlayerName = ev.player || null;
    }
  }

  // Fallback aggressor lookup from hand.players if actionHistory is sparse (e.g. unit tests)
  if (lastAggPlayerId == null && (hand?.currentBet || 0) > (cp?.currentBet || 0)) {
    const opp = hand.players
      .filter((p) => p.id !== selfId && p.status !== 'folded')
      .sort((a, b) => (b.currentBet || 0) - (a.currentBet || 0))[0];
    if (opp) {
      lastAggPlayerId = opp.id;
      lastAggPlayerName = opp.name || null;
    }
  }

  let streetsBarreled = 0;
  if (lastAggPlayerId != null) {
    if (streetAggressor.flop === lastAggPlayerId) streetsBarreled += 1;
    if (streetAggressor.turn === lastAggPlayerId) streetsBarreled += 1;
    if (streetAggressor.river === lastAggPlayerId) streetsBarreled += 1;
  }
  const aggBetBefore = lastAggAction?.potBefore ?? Math.max(1, (lastAggAction?.pot || 0) - (lastAggAction?.chips || 0));
  const aggChips = Number(lastAggAction?.betChips ?? lastAggAction?.chips ?? 0);
  const lastBetPotFrac = aggChips > 0 ? clamp(aggChips / Math.max(1, aggBetBefore), 0.1, 4.0) : 0;

  const flopHadBet = streetRaises.flop > 0;
  const turnHadBet = streetRaises.turn > 0;
  const flopCheckedThrough = street !== 'preflop' && street !== 'flop' && !flopHadBet;
  const turnCheckedThrough = street === 'river' && !turnHadBet;

  const potType = preflopRaises === 0 ? 'limped' : preflopRaises === 1 ? 'srp' : preflopRaises === 2 ? '3bp' : '4bp';

  return {
    potType,
    preflopRaises,
    preflopAggressorId,
    limperCount,
    streetAggressor,
    streetRaises,
    streetsBarreled,
    checkRaisedThisStreet,
    checkRaisedAnyStreet,
    donkBetThisStreet,
    flopCheckedThrough,
    turnCheckedThrough,
    lastBetPotFrac,
    aggressorId: lastAggPlayerId,
    aggressorName: lastAggPlayerName,
    aggressorWasAllIn: Boolean(lastAggAction?.rawWentAllIn),
    villainIsAggressor: lastAggPlayerId != null && lastAggPlayerId !== selfId,
  };
}

// ============================================================================
// REAL RANGE NARROWING (NLH & PLO)
// ============================================================================
/**
 * Estimate how tight the primary opponent's range is right now based on
 * street, pot type, number of streets barreled, check-raises, bet sizing,
 * and opponent HUD stats.
 *
 * Returns { tightness (0.06..1.0), bluffFrac (0.05..0.42), isNarrowed }.
 */
export function estimateVillainRange({ hand, line, villainHud, diff, isPLO }) {
  const street = hand?.street || 'preflop';
  const facingBet = (hand?.currentBet || 0) > 0;
  if (street === 'preflop' || !facingBet || !line) {
    return { tightness: 1.0, bluffFrac: 0.25, isNarrowed: false };
  }

  let tightness = 1.0;
  let bluffFrac = 0.28;

  // Pot type baseline (3bp/4bp are already much narrower preflop)
  if (line.potType === '3bp') tightness *= 0.62;
  else if (line.potType === '4bp') tightness *= 0.42;
  else if (line.potType === 'srp') tightness *= 0.85;

  // Action across streets
  const stRaises = line.streetRaises?.[street] || 0;
  if (line.streetsBarreled >= 3) {
    tightness *= 0.42;
    bluffFrac = 0.18;
  } else if (line.streetsBarreled === 2) {
    tightness *= 0.58;
    bluffFrac = 0.24;
  } else if (line.streetsBarreled === 1) {
    tightness *= 0.78;
    bluffFrac = 0.30;
  }

  // Raising / check-raising on this street strongly condenses range toward value
  if (stRaises >= 2) {
    tightness *= 0.44;
    bluffFrac = line.checkRaisedThisStreet ? 0.16 : 0.12;
  }
  if (line.checkRaisedThisStreet) {
    tightness *= 0.56;
    bluffFrac = 0.16;
  } else if (line.donkBetThisStreet) {
    tightness *= 0.72;
    bluffFrac = 0.22;
  }

  // Bet sizing signal (small bets = wide range, pot/overbets = condensed/polarized)
  const frac = line.lastBetPotFrac || 0.5;
  if (frac >= 1.15) {
    tightness *= 0.58;
    bluffFrac = street === 'river' ? 0.20 : 0.24;
  } else if (frac >= 0.75) {
    tightness *= 0.74;
    bluffFrac = street === 'river' ? 0.20 : 0.26;
  } else if (frac <= 0.38) {
    tightness *= 1.18;
    bluffFrac = 0.34;
  }

  // River aggression is the strongest range-condensing signal in poker
  if (street === 'river' && (stRaises >= 2 || line.streetsBarreled >= 2 || frac >= 0.65)) {
    tightness *= 0.68;
    bluffFrac = Math.min(bluffFrac, 0.18);
  }
  if (line.aggressorWasAllIn && street !== 'flop') {
    tightness *= 0.65;
    bluffFrac = Math.min(bluffFrac, 0.16);
  }

  // HUD adjustment: loose/maniac villains keep wider ranges; nits/passive players are way tighter!
  if (villainHud && (Number(villainHud.hands) || 0) >= 8) {
    const vpip = Number(villainHud.vpip);
    const af = Number(villainHud.af);
    const afq = Number(villainHud.afq);
    if (Number.isFinite(vpip)) {
      if (vpip >= 50) { tightness *= 1.28; bluffFrac += 0.05; }
      else if (vpip <= 18) { tightness *= 0.72; bluffFrac -= 0.06; }
    }
    if (Number.isFinite(af) && af < 1.2 && stRaises >= 2) {
      // Passive player raising turn/river is almost ALWAYS the nuts!
      tightness *= 0.55;
      bluffFrac = 0.05;
    } else if ((Number.isFinite(af) && af >= 3.5) || (Number.isFinite(afq) && afq >= 50)) {
      tightness *= 1.22;
      bluffFrac += 0.10;
    }
  }

  // Difficulty scales how accurately bots read villain ranges
  if (diff === 'medium') {
    tightness = 1 - (1 - clamp(tightness, 0.08, 1)) * 0.45;
  } else if (diff === 'hard') {
    tightness = 1 - (1 - clamp(tightness, 0.08, 1)) * 0.80;
  }

  tightness = clamp(tightness, isPLO ? 0.10 : 0.08, 1.0);
  bluffFrac = clamp(bluffFrac, 0.05, 0.42);
  return { tightness, bluffFrac, isNarrowed: tightness < 0.94 };
}

/** Fast NLH postflop strength bucket score (higher = stronger made/draw hand) for range filtering. */
function fastNlhRangeScore(hole, board, isShortDeck = false) {
  const bVals = board.map((c) => RANK_VAL[c.rank] || 2);
  const bMax = Math.max(...bVals);
  const bCounts = {};
  const bSuits = {};
  for (const c of board) {
    const v = RANK_VAL[c.rank] || 2;
    bCounts[v] = (bCounts[v] || 0) + 1;
    bSuits[c.suit] = (bSuits[c.suit] || 0) + 1;
  }
  const va = RANK_VAL[hole[0].rank] || 2;
  const vb = RANK_VAL[hole[1].rank] || 2;
  const hi = Math.max(va, vb);
  const lo = Math.min(va, vb);
  const suited = hole[0].suit === hole[1].suit;
  const isPair = va === vb;
  const isRiver = board.length >= 5;

  const hitA = bCounts[va] || 0;
  const hitB = bCounts[vb] || 0;
  const boardFlush = Math.max(...Object.values(bSuits));
  const holeMatchesFlush = Object.entries(bSuits).some(([s, cnt]) => cnt >= 3 && (hole[0].suit === s || hole[1].suit === s));
  const hasFlushDraw = !isRiver && (
    (suited && (bSuits[hole[0].suit] || 0) >= 2)
    || (bSuits[hole[0].suit] || 0) >= 3
    || (bSuits[hole[1].suit] || 0) >= 3
  );

  // Quick made-hand score
  let score = 0;
  if (isPair && hitA >= 1) score = 0.90; // set / quads
  else if (holeMatchesFlush && boardFlush >= 3) {
    const fSuit = Object.entries(bSuits).find(([, cnt]) => cnt >= 3)[0];
    const fHigh = Math.max(hole[0].suit === fSuit ? va : 0, hole[1].suit === fSuit ? vb : 0);
    // In Short Deck, flush beats full house so rank it higher.
    score = (isShortDeck ? 0.93 : 0.88) + fHigh * 0.004;
  } else if (hitA >= 2 || hitB >= 2) score = 0.86; // trips
  else if (hitA >= 1 && hitB >= 1 && va !== vb) score = 0.80; // two pair
  else if (isPair && va > bMax) score = 0.72 + va * 0.004; // overpair
  else if ((hitA >= 1 && va === bMax) || (hitB >= 1 && vb === bMax)) {
    const kicker = (hitA >= 1 && va === bMax) ? vb : va;
    score = 0.56 + kicker * 0.011; // top pair (TPTK ~0.71, TPNK ~0.58)
  } else if (isPair && va >= 7) score = 0.48 + va * 0.006;
  else if (hitA >= 1 || hitB >= 1) {
    const paired = hitA >= 1 ? va : vb;
    score = 0.34 + paired * 0.010; // mid/bottom pair
  } else if (isPair) score = 0.30 + va * 0.01;
  else {
    score = 0.05 + hi * 0.008 + lo * 0.004 + (suited ? 0.04 : 0);
  }

  // Draw equity boost before the river (semi-bluff / continuing range)
  if (!isRiver) {
    if (hasFlushDraw) score = Math.max(score, 0.54 + (hi === 14 ? 0.08 : 0));
    const uniq = new Set([...bVals, va, vb]);
    if (uniq.has(14)) uniq.add(isShortDeck ? 5 : 1);
    const sorted = [...uniq].sort((x, y) => x - y);
    let maxRun = 1;
    let cur = 1;
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i] - sorted[i - 1] === 1) { cur += 1; if (cur > maxRun) maxRun = cur; }
      else cur = 1;
    }
    if (maxRun >= 5) score = Math.max(score, 0.87);
    else if (maxRun === 4) score = Math.max(score, 0.50);
  } else {
    // River straight check
    const uniq = new Set([...bVals, va, vb]);
    if (uniq.has(14)) uniq.add(isShortDeck ? 5 : 1);
    const sorted = [...uniq].sort((x, y) => x - y);
    let maxRun = 1;
    let cur = 1;
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i] - sorted[i - 1] === 1) { cur += 1; if (cur > maxRun) maxRun = cur; }
      else cur = 1;
    }
    if (maxRun >= 5) score = Math.max(score, 0.87);
  }
  return clamp(score, 0, 1);
}

/** Fast PLO postflop strength bucket score (must use 2 hole + 3 board) for range filtering. */
function fastPloRangeScore(hole, board) {
  try {
    const sc = evaluateOmahaStyle(hole, board);
    const cat = Array.isArray(sc) ? sc[0] : 0;
    const isRiver = board.length >= 5;
    if (cat >= 6) return 0.96; // boat/quads/SF
    if (cat === 5) return 0.89; // flush
    if (cat === 4) return 0.84; // straight
    if (cat === 3) return 0.78; // set/trips
    if (cat === 2) return 0.62; // two pair
    if (!isRiver) {
      const bSuit = {};
      const hSuit = {};
      for (const c of board) bSuit[c.suit] = (bSuit[c.suit] || 0) + 1;
      for (const c of hole) hSuit[c.suit] = (hSuit[c.suit] || 0) + 1;
      const nutFd = Object.entries(bSuit).some(([s, cnt]) => cnt >= 2 && (hSuit[s] || 0) >= 2 && hole.some((c) => c.suit === s && c.rank === 'A'));
      const fd = Object.entries(bSuit).some(([s, cnt]) => cnt >= 2 && (hSuit[s] || 0) >= 2);
      if (nutFd) return 0.70;
      if (fd) return 0.56;
    }
    if (cat === 1) return 0.36; // one pair in PLO is weak!
    return 0.14;
  } catch {
    return 0.2;
  }
}

/**
 * Compute hero equity against opponent range narrowed by street/action/sizing/HUD.
 * Falls back cleanly to raw calcEquity when range is un-narrowed or on error.
 */
export function calcRangeAdjustedEquity({
  holeCards,
  board,
  opponentCount,
  villainRange,
  isPLO = false,
  iterations = 350,
  variant = 'nlh',
  rng = Math.random,
}) {
  if (!villainRange || !villainRange.isNarrowed || !board || board.length < 3 || opponentCount < 1) {
    try {
      const res = calcEquity([holeCards, ...Array(opponentCount).fill(null)], board, iterations, variant);
      const r = res?.results?.[0] || {};
      return ((r.win || 0) + (res?.split || 0) / 2) / 100;
    } catch {
      return 1 / Math.max(1, opponentCount + 1);
    }
  }

  const isShortDeck = variant === 'short_deck';
  const deckRanks = isShortDeck ? ['A', 'K', 'Q', 'J', 'T', '9', '8', '7', '6'] : RANKS;
  const holeSize = isPLO ? (variant === 'plo6' ? 6 : variant === 'plo5' ? 5 : 4) : 2;
  const known = new Set([...holeCards, ...board].map((c) => `${c.rank}${c.suit}`));
  const baseDeck = [];
  for (const r of deckRanks) for (const s of SUITS) {
    const k = `${r}${s}`;
    if (!known.has(k)) baseDeck.push({ rank: r, suit: s });
  }

  const evalScore = isPLO
    ? (h, b) => evaluateOmahaStyle(h, b)
    : (h, b) => evaluate7([...h, ...b], isShortDeck);
  const cmpArr = (a, b) => {
    for (let i = 0; i < Math.min(a.length, b.length); i++) {
      if (a[i] !== b[i]) return a[i] - b[i];
    }
    return 0;
  };

  // Minimum hand-bucket score required to represent villain's narrowed value range.
  const minValScore = clamp(0.88 - villainRange.tightness * 0.62, isPLO ? 0.34 : 0.26, 0.80);
  const bluffFrac = villainRange.bluffFrac || 0.2;
  const iters = Math.max(80, Math.min(iterations, isPLO ? 240 : 420));
  const boardNeed = Math.max(0, 5 - board.length);

  let wins = 0;
  let ties = 0;

  for (let it = 0; it < iters; it++) {
    // Partial Fisher-Yates shuffle on a shallow copy
    const deck = baseDeck.slice();
    let ptr = 0;
    const drawN = (n) => {
      const out = [];
      for (let i = 0; i < n; i++) {
        const j = ptr + Math.floor(rng() * (deck.length - ptr));
        const tmp = deck[ptr]; deck[ptr] = deck[j]; deck[j] = tmp;
        out.push(deck[ptr++]);
      }
      return out;
    };

    const runout = boardNeed > 0 ? [...board, ...drawN(boardNeed)] : board;
    const heroScore = evalScore(holeCards, runout);

    let heroLost = false;
    let tieCount = 0;

    for (let o = 0; o < opponentCount; o++) {
      // Primary opponent (index 0) is sampled from the narrowed betting range;
      // other callers get a softer filter.
      const targetTight = o === 0 ? minValScore : Math.max(0.22, minValScore - 0.18);
      const allowBluff = rng() < bluffFrac;
      let oppHand = drawN(holeSize);

      if (!allowBluff) {
        const tries = isPLO ? 7 : 10;
        let bestHand = oppHand;
        let bestBucket = isPLO ? fastPloRangeScore(oppHand, board) : fastNlhRangeScore(oppHand, board, isShortDeck);
        for (let t = 1; t < tries && bestBucket < targetTight; t++) {
          if (ptr + holeSize >= deck.length) break;
          // Temporarily peek-swap from remaining deck
          const cand = [];
          const idxs = [];
          for (let k = 0; k < holeSize; k++) {
            const j = ptr + k + Math.floor(rng() * (deck.length - ptr - k));
            const tmp = deck[ptr + k]; deck[ptr + k] = deck[j]; deck[j] = tmp;
            cand.push(deck[ptr + k]);
            idxs.push(ptr + k);
          }
          const bScore = isPLO ? fastPloRangeScore(cand, board) : fastNlhRangeScore(cand, board, isShortDeck);
          if (bScore >= targetTight) {
            bestHand = cand;
            bestBucket = bScore;
            ptr += holeSize;
            break;
          }
          if (bScore > bestBucket) {
            bestHand = cand;
            bestBucket = bScore;
          }
        }
        oppHand = bestHand;
      }

      const oppScore = evalScore(oppHand, runout);
      const c = cmpArr(heroScore, oppScore);
      if (c < 0) { heroLost = true; break; }
      if (c === 0) tieCount += 1;
    }

    if (!heroLost) {
      if (tieCount > 0) ties += 1 / (tieCount + 1);
      else wins += 1;
    }
  }

  return clamp((wins + ties) / iters, 0.01, 0.99);
}
