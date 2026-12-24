import { collection, deleteDoc, doc, getDocs, limit, query, setDoc, where } from 'firebase/firestore';
import { auth, db } from './firebaseClient';
import { handleFirestoreError, OperationType } from './firestoreError';

export const RANKS = ['A', 'K', 'Q', 'J', 'T', '9', '8', '7', '6', '5', '4', '3', '2'];

export const SUITS = [
  { key: 's', symbol: '♠', color: 'text-slate-100', bg: 'bg-slate-800' },
  { key: 'h', symbol: '♥', color: 'text-rose-400', bg: 'bg-rose-950/60' },
  { key: 'd', symbol: '♦', color: 'text-sky-400', bg: 'bg-sky-950/60' },
  { key: 'c', symbol: '♣', color: 'text-emerald-400', bg: 'bg-emerald-950/60' },
];

export const ALL_HANDS = [];
for (let r = 0; r < 13; r += 1) {
  for (let c = 0; c < 13; c += 1) {
    if (r === c) ALL_HANDS.push(`${RANKS[r]}${RANKS[c]}`);
    else if (r < c) ALL_HANDS.push(`${RANKS[r]}${RANKS[c]}s`);
    else ALL_HANDS.push(`${RANKS[c]}${RANKS[r]}o`);
  }
}

export const SHORT_DECK_RANKS = ['A', 'K', 'Q', 'J', 'T', '9', '8', '7', '6'];

export function isShortDeckHand(hand) {
  return Boolean(hand && SHORT_DECK_RANKS.includes(hand[0]) && SHORT_DECK_RANKS.includes(hand[1]));
}

export const RANGE_CATEGORIES = [
  { id: 'rfi', label: 'RFI (Open Raise)' },
  { id: 'vs_open', label: 'Facing Open' },
  { id: 'bb_defense', label: 'BB Defense' },
  { id: 'vs_3bet', label: 'Facing 3-Bet' },
  { id: 'icm', label: 'MTT / ICM' },
  { id: 'short_deck', label: 'Short Deck (6+)' },
  { id: 'custom', label: 'Custom Spot' },
];

export const POSITIONS = ['UTG', 'UTG+1', 'UTG+2', 'LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB'];

export const TABLE_SIZE_OPTIONS = [
  { id: 'hu', label: 'Heads-Up', short: 'HU' },
  { id: '6max', label: '6-Max', short: '6-Max' },
  { id: '9max', label: '9-Max', short: '9-Max' },
];

export const STACK_DEPTH_OPTIONS = [100, 50, 25];

export const DEFAULT_ACTION_DEFS = {
  raise: { id: 'raise', label: 'Raise / Open', short: 'Raise', color: '#10b981', pill: 'bg-emerald-600' },
  '3bet': { id: '3bet', label: '3-Bet / Jam', short: '3-Bet', color: '#f43f5e', pill: 'bg-rose-600' },
  call: { id: 'call', label: 'Call', short: 'Call', color: '#0ea5e9', pill: 'bg-sky-600' },
  fold: { id: 'fold', label: 'Fold', short: 'Fold', color: '#1e2430', pill: 'bg-slate-700' },
};

export function getDefaultActionsForCategory(category) {
  if (category === 'rfi') {
    return [
      { id: 'raise', label: 'Open Raise', short: 'Raise', color: '#10b981' },
      { id: 'fold', label: 'Fold', short: 'Fold', color: '#1e2430' },
    ];
  }
  if (category === 'vs_3bet') {
    return [
      { id: '3bet', label: '4-Bet / Jam', short: '4-Bet', color: '#f43f5e' },
      { id: 'call', label: 'Call 3-Bet', short: 'Call', color: '#0ea5e9' },
      { id: 'fold', label: 'Fold', short: 'Fold', color: '#1e2430' },
    ];
  }
  if (category === 'icm') {
    return [
      { id: '3bet', label: 'All-In Jam', short: 'Jam', color: '#f43f5e' },
      { id: 'raise', label: 'Min-Raise', short: 'Raise', color: '#10b981' },
      { id: 'call', label: 'Call', short: 'Call', color: '#0ea5e9' },
      { id: 'fold', label: 'Fold', short: 'Fold', color: '#1e2430' },
    ];
  }
  if (category === 'short_deck') {
    return [
      { id: 'raise', label: 'Open / Iso Raise', short: 'Raise', color: '#10b981' },
      { id: 'call', label: 'Limp / Call', short: 'Limp', color: '#0ea5e9' },
      { id: 'fold', label: 'Fold', short: 'Fold', color: '#1e2430' },
    ];
  }
  return [
    { id: '3bet', label: '3-Bet', short: '3-Bet', color: '#f43f5e' },
    { id: 'call', label: 'Call', short: 'Call', color: '#0ea5e9' },
    { id: 'fold', label: 'Fold', short: 'Fold', color: '#1e2430' },
  ];
}

export function getHandCombos(hand) {
  if (!hand || hand.length < 2) return 0;
  if (hand.length === 2) return 6;
  return hand.endsWith('s') ? 4 : 12;
}

export function getHandType(hand) {
  if (!hand || hand.length < 2) return 'offsuit';
  if (hand.length === 2) return 'pair';
  return hand.endsWith('s') ? 'suited' : 'offsuit';
}

export function getHandIndex(row, col) {
  if (row === col) return `${RANKS[row]}${RANKS[col]}`;
  if (row < col) return `${RANKS[row]}${RANKS[col]}s`;
  return `${RANKS[col]}${RANKS[row]}o`;
}

export function normalizeFreqEntry(entry = {}) {
  const keys = ['3bet', 'raise', 'call'];
  const clean = { '3bet': 0, raise: 0, call: 0, fold: 100 };
  let activeSum = 0;
  for (const k of keys) {
    const val = Math.max(0, Math.min(100, Math.round(Number(entry[k]) || 0)));
    clean[k] = val;
    activeSum += val;
  }
  if (activeSum > 100) {
    const scale = 100 / activeSum;
    let running = 0;
    for (const k of keys) {
      clean[k] = Math.round(clean[k] * scale);
      running += clean[k];
    }
    if (running > 100) {
      for (const k of keys) {
        if (clean[k] > 0 && running > 100) {
          const drop = Math.min(clean[k], running - 100);
          clean[k] -= drop;
          running -= drop;
        }
      }
    }
    clean.fold = Math.max(0, 100 - running);
  } else {
    clean.fold = 100 - activeSum;
  }
  return clean;
}

export function paintCellFreq(grid, hand, actionId, pct, availableActionIds) {
  const next = { ...grid };
  const targetPct = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));

  if (actionId === 'fold') {
    if (targetPct >= 100) {
      delete next[hand];
      return next;
    }
    const prev = normalizeFreqEntry(next[hand]);
    const nonFold = 100 - prev.fold;
    if (nonFold <= 0) {
      const fallback = (availableActionIds || []).find((a) => a !== 'fold') || 'raise';
      next[hand] = normalizeFreqEntry({ [fallback]: 100 - targetPct });
      return next;
    }
    const keepTotal = 100 - targetPct;
    const scaled = {};
    for (const k of ['3bet', 'raise', 'call']) {
      scaled[k] = Math.round((prev[k] / nonFold) * keepTotal);
    }
    const norm = normalizeFreqEntry(scaled);
    if (norm.fold >= 100) delete next[hand];
    else next[hand] = compactFreq(norm);
    return next;
  }

  const prev = normalizeFreqEntry(next[hand]);
  const updated = { ...prev, [actionId]: targetPct };
  // Clamp remaining non-fold actions so total active <= 100
  const others = ['3bet', 'raise', 'call'].filter((k) => k !== actionId);
  const remainingCap = Math.max(0, 100 - targetPct);
  const othersSum = others.reduce((s, k) => s + (updated[k] || 0), 0);
  if (othersSum > remainingCap) {
    if (remainingCap === 0) {
      others.forEach((k) => { updated[k] = 0; });
    } else {
      others.forEach((k) => {
        updated[k] = Math.round(((updated[k] || 0) / othersSum) * remainingCap);
      });
    }
  }
  const norm = normalizeFreqEntry(updated);
  if (norm.fold >= 100) {
    delete next[hand];
  } else {
    next[hand] = compactFreq(norm);
  }
  return next;
}

export function compactFreq(norm) {
  const out = {};
  if (norm['3bet'] > 0) out['3bet'] = norm['3bet'];
  if (norm.raise > 0) out.raise = norm.raise;
  if (norm.call > 0) out.call = norm.call;
  return out;
}

export function compactGrid(grid) {
  const out = {};
  for (const h of ALL_HANDS) {
    if (!grid[h]) continue;
    const norm = normalizeFreqEntry(grid[h]);
    if (norm.fold < 100) {
      out[h] = compactFreq(norm);
    }
  }
  return out;
}

export function computeRangeStats(grid, isShortDeck = false) {
  const combos = { '3bet': 0, raise: 0, call: 0, fold: 0 };
  const pool = isShortDeck ? ALL_HANDS.filter(isShortDeckHand) : ALL_HANDS;
  for (const h of pool) {
    const c = getHandCombos(h);
    const freq = normalizeFreqEntry(grid?.[h]);
    combos['3bet'] += c * (freq['3bet'] / 100);
    combos.raise += c * (freq.raise / 100);
    combos.call += c * (freq.call / 100);
    combos.fold += c * (freq.fold / 100);
  }
  const total = isShortDeck ? 630 : 1326;
  const vpipCombos = combos['3bet'] + combos.raise + combos.call;
  return {
    totalCombos: total,
    vpipCombos,
    vpipPct: (vpipCombos / total) * 100,
    byAction: {
      '3bet': { combos: combos['3bet'], pct: (combos['3bet'] / total) * 100 },
      raise: { combos: combos.raise, pct: (combos.raise / total) * 100 },
      call: { combos: combos.call, pct: (combos.call / total) * 100 },
      fold: { combos: combos.fold, pct: (combos.fold / total) * 100 },
    },
  };
}

// Parse shorthand expressions like "AA-TT:100, AKs, A5s-A2s:50, KJo:75"
export function parseRangeExpression(exprText, actionId = 'raise', baseGrid = {}) {
  const tokens = String(exprText || '')
    .split(/[\s,;]+/)
    .map((t) => t.trim())
    .filter(Boolean);
  let next = { ...baseGrid };

  const expandSingleToken = (token) => {
    const matched = [];
    // Pair+ e.g. "77+" or "77-TT" or "AA"
    if (/^[AKQJT2-9]{2}\+$/.test(token)) {
      const idx = RANKS.indexOf(token[0]);
      if (idx >= 0) {
        for (let i = 0; i <= idx; i += 1) matched.push(`${RANKS[i]}${RANKS[i]}`);
      }
      return matched;
    }
    if (/^[AKQJT2-9]{2}-[AKQJT2-9]{2}$/.test(token)) {
      const [a, b] = token.split('-');
      const i1 = RANKS.indexOf(a[0]);
      const i2 = RANKS.indexOf(b[0]);
      if (i1 >= 0 && i2 >= 0) {
        const lo = Math.min(i1, i2);
        const hi = Math.max(i1, i2);
        for (let i = lo; i <= hi; i += 1) matched.push(`${RANKS[i]}${RANKS[i]}`);
      }
      return matched;
    }
    // Suited/Offsuit+ e.g. "ATs+" or "KJo+"
    if (/^[AKQJT2-9]{2}[so]\+$/.test(token)) {
      const high = RANKS.indexOf(token[0]);
      const low = RANKS.indexOf(token[1]);
      const suffix = token[2];
      if (high >= 0 && low > high) {
        for (let i = high + 1; i <= low; i += 1) matched.push(`${RANKS[high]}${RANKS[i]}${suffix}`);
      }
      return matched;
    }
    // Suited/Offsuit range e.g. "A5s-A2s" or "KQs-KTs"
    if (/^[AKQJT2-9]{2}[so]-[AKQJT2-9]{2}[so]$/.test(token)) {
      const [left, right] = token.split('-');
      if (left[0] === right[0] && left[2] === right[2]) {
        const hi = RANKS.indexOf(left[0]);
        const i1 = RANKS.indexOf(left[1]);
        const i2 = RANKS.indexOf(right[1]);
        if (hi >= 0 && i1 > hi && i2 > hi) {
          const lo = Math.min(i1, i2);
          const end = Math.max(i1, i2);
          for (let i = lo; i <= end; i += 1) matched.push(`${RANKS[hi]}${RANKS[i]}${left[2]}`);
        }
      }
      return matched;
    }
    // Exact hand e.g. "AA", "AKs", "AKo", or "AK" (both suited & offsuit)
    if (/^[AKQJT2-9]{2}[so]?$/.test(token)) {
      if (token.length === 2) {
        if (token[0] === token[1]) matched.push(token);
        else {
          const r1 = RANKS.indexOf(token[0]);
          const r2 = RANKS.indexOf(token[1]);
          const first = r1 < r2 ? token[0] : token[1];
          const second = r1 < r2 ? token[1] : token[0];
          matched.push(`${first}${second}s`, `${first}${second}o`);
        }
      } else {
        const r1 = RANKS.indexOf(token[0]);
        const r2 = RANKS.indexOf(token[1]);
        if (r1 !== r2 && r1 >= 0 && r2 >= 0) {
          const first = r1 < r2 ? token[0] : token[1];
          const second = r1 < r2 ? token[1] : token[0];
          matched.push(`${first}${second}${token[2]}`);
        }
      }
    }
    return matched;
  };

  for (const raw of tokens) {
    const [handPart, pctPart] = raw.split(':');
    const pct = pctPart !== undefined ? Math.max(0, Math.min(100, Number(pctPart))) : 100;
    if (Number.isNaN(pct)) continue;
    const hands = expandSingleToken(handPart);
    for (const h of hands) {
      if (ALL_HANDS.includes(h)) {
        next = paintCellFreq(next, h, actionId, pct);
      }
    }
  }
  return compactGrid(next);
}

export function exportRangeExpression(grid, actionId = 'raise') {
  const parts = [];
  for (const h of ALL_HANDS) {
    const norm = normalizeFreqEntry(grid?.[h]);
    const pct = norm[actionId] || 0;
    if (pct > 0) {
      parts.push(pct === 100 ? h : `${h}:${pct}`);
    }
  }
  return parts.join(', ');
}

function buildGridFromSpecs(specs) {
  let grid = {};
  for (const [actionId, expr] of specs) {
    grid = parseRangeExpression(expr, actionId, grid);
  }
  return compactGrid(grid);
}

export const BUILTIN_GTO_CHARTS = [
  // ==================== 6-MAX 100 BB ====================
  {
    id: 'gto_6max_utg_rfi',
    isBuiltin: true,
    tableSize: '6max',
    name: '6-Max 100BB • UTG Open (RFI)',
    category: 'rfi',
    position: 'UTG',
    stackDepth: 100,
    spotLabel: '6-Max Cash • 100 BB • Unopened to UTG',
    actions: getDefaultActionsForCategory('rfi'),
    grid: buildGridFromSpecs([
      ['raise', '55+, A9s+, A5s-A4s, KTs+, QTs+, JTs, T9s, 98s:50, AQo+, KQo:50, AJo:25'],
    ]),
  },
  {
    id: 'gto_6max_hj_rfi',
    isBuiltin: true,
    tableSize: '6max',
    name: '6-Max 100BB • HJ Open (RFI)',
    category: 'rfi',
    position: 'HJ',
    stackDepth: 100,
    spotLabel: '6-Max Cash • 100 BB • Unopened to Hijack',
    actions: getDefaultActionsForCategory('rfi'),
    grid: buildGridFromSpecs([
      ['raise', '44+, A4s+, K9s+, Q9s+, J9s+, T8s+, 98s, 87s:75, 76s:50, AJo+, KQo, KJo:50, ATo:25'],
    ]),
  },
  {
    id: 'gto_6max_co_rfi',
    isBuiltin: true,
    tableSize: '6max',
    name: '6-Max 100BB • CO Open (RFI)',
    category: 'rfi',
    position: 'CO',
    stackDepth: 100,
    spotLabel: '6-Max Cash • 100 BB • Folded to Cutoff',
    actions: getDefaultActionsForCategory('rfi'),
    grid: buildGridFromSpecs([
      ['raise', '22+, A2s+, K7s+, Q8s+, J8s+, T8s+, 97s+, 86s+, 76s, 65s:75, 54s:50, A9o+, KTo+, QTo+, JTo:75'],
    ]),
  },
  {
    id: 'gto_6max_btn_rfi',
    isBuiltin: true,
    tableSize: '6max',
    name: '6-Max 100BB • BTN Open (RFI)',
    category: 'rfi',
    position: 'BTN',
    stackDepth: 100,
    spotLabel: '6-Max Cash • 100 BB • Folded to Button',
    actions: getDefaultActionsForCategory('rfi'),
    grid: buildGridFromSpecs([
      ['raise', '22+, A2s+, K2s+, Q4s+, J6s+, T6s+, 96s+, 85s+, 75s+, 64s+, 54s, 53s:50, 43s:25, A4o+, K8o+, Q9o+, J9o+, T8o+, 98o:75'],
    ]),
  },
  {
    id: 'gto_6max_sb_rfi',
    isBuiltin: true,
    tableSize: '6max',
    name: '6-Max 100BB • SB Open vs BB',
    category: 'rfi',
    position: 'SB',
    stackDepth: 100,
    spotLabel: '6-Max Cash • 100 BB • Folded to Small Blind',
    actions: getDefaultActionsForCategory('rfi'),
    grid: buildGridFromSpecs([
      ['raise', '22+, A2s+, K2s+, Q4s+, J6s+, T6s+, 96s+, 85s+, 75s+, 64s+, 53s+, A3o+, K8o+, Q9o+, J9o+, T8o+, 98o:50, 87o:25'],
    ]),
  },
  {
    id: 'gto_6max_bb_vs_btn',
    isBuiltin: true,
    tableSize: '6max',
    name: '6-Max 100BB • BB vs BTN 2.5x Open',
    category: 'bb_defense',
    position: 'BB',
    stackDepth: 100,
    spotLabel: '6-Max 100 BB • BTN opens 2.5 BB → Hero in BB',
    actions: getDefaultActionsForCategory('bb_defense'),
    grid: buildGridFromSpecs([
      ['call', '22-99, A2s-A9s, ATs:50, K4s-KJs, Q6s-QJs, J7s-JTs, T7s-T9s, 96s-98s, 86s+, 75s+, 64s+, 53s+, 43s, A4o-AJo, K9o-KQo, Q9o-QJo, J9o+, T8o+, 98o:75, 87o:50'],
      ['3bet', 'TT+, ATs:50, AJs+, A5s-A3s:75, KQs, KJs:50, QJs:50, K5s:50, Q7s:25, J7s:25, AQo+, AJo:25, KQo:25, A9o:25, K8o:25'],
    ]),
  },
  {
    id: 'gto_6max_btn_vs_co',
    isBuiltin: true,
    tableSize: '6max',
    name: '6-Max 100BB • BTN vs CO 2.3x Open',
    category: 'vs_open',
    position: 'BTN',
    stackDepth: 100,
    spotLabel: '6-Max 100 BB • CO opens 2.3 BB → Hero on BTN',
    actions: getDefaultActionsForCategory('vs_open'),
    grid: buildGridFromSpecs([
      ['call', '44-88, 99:50, AJs:25, ATs, A9s:75, KQs:25, KJs:50, KTs, QJs:50, QTs, JTs, T9s, 98s, 87s:75, 76s:50, AQo:25, AJo:50, KQo:50'],
      ['3bet', '99:50, TT+, AQs+, AJs:75, A5s-A4s, KQs:75, KJs:50, K9s:50, QJs:50, Q9s:25, J9s:25, 65s:50, 54s:50, AKo, AQo:75, AJo:25, KQo:50, ATo:25'],
    ]),
  },
  {
    id: 'gto_6max_co_vs_btn_3bet',
    isBuiltin: true,
    tableSize: '6max',
    name: '6-Max 100BB • CO vs BTN 3-Bet',
    category: 'vs_3bet',
    position: 'CO',
    stackDepth: 100,
    spotLabel: '6-Max 100 BB • CO opens 2.3 BB, BTN 3-Bets 7.5 BB → Hero in CO',
    actions: getDefaultActionsForCategory('vs_3bet'),
    grid: buildGridFromSpecs([
      ['call', '66-JJ, QQ:25, AQs:75, AJs, ATs, A9s:50, KQs:75, KJs:75, KTs:50, QJs, QTs:50, JTs, T9s:75, 98s:50, AQo:50, AKo:25'],
      ['3bet', 'QQ:75, KK+, AKs, AQs:25, A5s-A4s:75, KQs:25, KTs:25, AKo:75, AQo:50, KQo:25'],
    ]),
  },

  // ==================== 6-MAX 50 BB ====================
  {
    id: 'gto_6max_50bb_utg_rfi',
    isBuiltin: true,
    tableSize: '6max',
    name: '6-Max 50BB • UTG Open (RFI)',
    category: 'rfi',
    position: 'UTG',
    stackDepth: 50,
    spotLabel: '6-Max Cash • 50 BB • Unopened to UTG',
    actions: getDefaultActionsForCategory('rfi'),
    grid: buildGridFromSpecs([
      ['raise', '66+, ATs+, A5s:75, KJs+, QJs, JTs, T9s:75, AQo+, KQo:75, AJo:25'],
    ]),
  },
  {
    id: 'gto_6max_50bb_co_rfi',
    isBuiltin: true,
    tableSize: '6max',
    name: '6-Max 50BB • CO Open (RFI)',
    category: 'rfi',
    position: 'CO',
    stackDepth: 50,
    spotLabel: '6-Max Cash • 50 BB • Folded to Cutoff',
    actions: getDefaultActionsForCategory('rfi'),
    grid: buildGridFromSpecs([
      ['raise', '33+, A2s+, K8s+, Q9s+, J9s+, T8s+, 98s, 87s:75, 76s:50, ATo+, KJo+, QJo:75'],
    ]),
  },
  {
    id: 'gto_6max_50bb_btn_rfi',
    isBuiltin: true,
    tableSize: '6max',
    name: '6-Max 50BB • BTN Open (RFI)',
    category: 'rfi',
    position: 'BTN',
    stackDepth: 50,
    spotLabel: '6-Max Cash • 50 BB • Folded to Button',
    actions: getDefaultActionsForCategory('rfi'),
    grid: buildGridFromSpecs([
      ['raise', '22+, A2s+, K4s+, Q6s+, J7s+, T7s+, 97s+, 86s+, 75s+, 65s, 54s:75, A6o+, K9o+, Q9o+, J9o+, T9o:75'],
    ]),
  },
  {
    id: 'gto_6max_50bb_btn_vs_co',
    isBuiltin: true,
    tableSize: '6max',
    name: '6-Max 50BB • BTN vs CO 2.2x Open',
    category: 'vs_open',
    position: 'BTN',
    stackDepth: 50,
    spotLabel: '6-Max 50 BB • CO opens 2.2 BB → Hero on BTN',
    actions: getDefaultActionsForCategory('vs_open'),
    grid: buildGridFromSpecs([
      ['call', '44-88, AJs:50, ATs, A9s:50, KJs:50, KTs, QJs:50, QTs, JTs, T9s:75, 98s:50, AJo:50, KQo:50'],
      ['3bet', '99+, AQs+, AJs:50, A5s-A4s:75, KQs, KJs:50, QJs:50, AKo, AQo:75, AJo:25, KQo:50, ATo:25'],
    ]),
  },
  {
    id: 'gto_6max_50bb_bb_vs_btn',
    isBuiltin: true,
    tableSize: '6max',
    name: '6-Max 50BB • BB vs BTN 2.2x Open',
    category: 'bb_defense',
    position: 'BB',
    stackDepth: 50,
    spotLabel: '6-Max 50 BB • BTN opens 2.2 BB → Hero in BB',
    actions: getDefaultActionsForCategory('bb_defense'),
    grid: buildGridFromSpecs([
      ['call', '22-99, A2s-A9s, ATs:50, K5s-KJs, Q7s-QJs, J8s-JTs, T8s-T9s, 97s+, 86s+, 75s+, 65s, 54s, A5o-AJo, K9o-KQo, QTo+, JTo, T9o:50'],
      ['3bet', 'TT+, ATs:50, AJs+, A5s-A4s:75, KQs, KJs:50, QJs:50, K6s:25, Q8s:25, AQo+, AJo:25, KQo:25, A9o:25'],
    ]),
  },
  {
    id: 'gto_6max_50bb_co_vs_btn_3bet',
    isBuiltin: true,
    tableSize: '6max',
    name: '6-Max 50BB • CO vs BTN 3-Bet',
    category: 'vs_3bet',
    position: 'CO',
    stackDepth: 50,
    spotLabel: '6-Max 50 BB • CO opens 2.2 BB, BTN 3-Bets 6.8 BB → Hero in CO',
    actions: getDefaultActionsForCategory('vs_3bet'),
    grid: buildGridFromSpecs([
      ['call', '66-TT, JJ:50, AJs, ATs:75, KQs:75, KJs:50, QJs:75, JTs:75, T9s:50, AQo:50'],
      ['3bet', 'JJ:50, QQ+, AKs, AQs, A5s:50, AKo, AQo:50'],
    ]),
  },

  // ==================== 6-MAX 25 BB ====================
  {
    id: 'gto_6max_25bb_utg_rfi',
    isBuiltin: true,
    tableSize: '6max',
    name: '6-Max 25BB • UTG Open (RFI)',
    category: 'rfi',
    position: 'UTG',
    stackDepth: 25,
    spotLabel: '6-Max • 25 BB • Unopened to UTG (Min-Raise)',
    actions: getDefaultActionsForCategory('rfi'),
    grid: buildGridFromSpecs([
      ['raise', '77+, ATs+, A5s:50, KJs+, QJs, JTs:75, AQo+, KQo:75, AJo:25'],
    ]),
  },
  {
    id: 'gto_6max_25bb_co_rfi',
    isBuiltin: true,
    tableSize: '6max',
    name: '6-Max 25BB • CO Open (RFI)',
    category: 'rfi',
    position: 'CO',
    stackDepth: 25,
    spotLabel: '6-Max • 25 BB • Folded to Cutoff (Min-Raise)',
    actions: getDefaultActionsForCategory('rfi'),
    grid: buildGridFromSpecs([
      ['raise', '44+, A2s+, K9s+, Q9s+, J9s+, T8s+, 98s:75, 87s:50, ATo+, KJo+, QJo:75'],
    ]),
  },
  {
    id: 'gto_6max_25bb_btn_rfi',
    isBuiltin: true,
    tableSize: '6max',
    name: '6-Max 25BB • BTN Open (RFI)',
    category: 'rfi',
    position: 'BTN',
    stackDepth: 25,
    spotLabel: '6-Max • 25 BB • Folded to Button (Min-Raise)',
    actions: getDefaultActionsForCategory('rfi'),
    grid: buildGridFromSpecs([
      ['raise', '22+, A2s+, K5s+, Q7s+, J8s+, T8s+, 97s+, 87s, 76s:75, 65s:50, A7o+, K9o+, QTo+, JTo'],
    ]),
  },
  {
    id: 'gto_6max_25bb_btn_vs_co',
    isBuiltin: true,
    tableSize: '6max',
    name: '6-Max 25BB • BTN vs CO 2x Open',
    category: 'vs_open',
    position: 'BTN',
    stackDepth: 25,
    spotLabel: '6-Max 25 BB • CO min-opens 2 BB → Hero on BTN',
    actions: getDefaultActionsForCategory('vs_open'),
    grid: buildGridFromSpecs([
      ['call', '44-77, A9s-ATs, KTs-KJs, QTs-QJs, JTs, T9s:50, AJo:50, KQo:50'],
      ['3bet', '88+, AJs+, A5s:50, KQs, AKo, AQo, AJo:50, KQo:50, KJo:25'],
    ]),
  },
  {
    id: 'gto_6max_25bb_bb_vs_btn',
    isBuiltin: true,
    tableSize: '6max',
    name: '6-Max 25BB • BB vs BTN 2x Open',
    category: 'bb_defense',
    position: 'BB',
    stackDepth: 25,
    spotLabel: '6-Max 25 BB • BTN min-opens 2 BB → Hero in BB',
    actions: getDefaultActionsForCategory('bb_defense'),
    grid: buildGridFromSpecs([
      ['call', '22-66, A2s-A8s, K5s-KJs, Q7s-QJs, J8s-JTs, T8s-T9s, 97s+, 87s, 76s, 65s, A3o-ATo, K9o-KJo, QTo+, JTo'],
      ['3bet', '77+, A9s+, KQs, KQo, AJo+, A5s-A4s:50, K9s:25, Q9s:25'],
    ]),
  },
  {
    id: 'gto_6max_25bb_co_vs_btn_3bet',
    isBuiltin: true,
    tableSize: '6max',
    name: '6-Max 25BB • CO vs BTN 3-Bet',
    category: 'vs_3bet',
    position: 'CO',
    stackDepth: 25,
    spotLabel: '6-Max 25 BB • CO opens 2 BB, BTN 3-Bets 5.5 BB → Hero in CO',
    actions: getDefaultActionsForCategory('vs_3bet'),
    grid: buildGridFromSpecs([
      ['call', '77-99, AJs:50, ATs:50, KQs:50, KJs:25, QJs:50, JTs:50, AQo:25'],
      ['3bet', 'TT+, AKs, AQs, AJs:50, KQs:50, AKo, AQo:75'],
    ]),
  },

  // ==================== HEADS-UP 100 BB ====================
  {
    id: 'gto_hu_100bb_btn_rfi',
    isBuiltin: true,
    tableSize: 'hu',
    name: 'Heads-Up 100BB • BTN (SB) Open',
    category: 'rfi',
    position: 'BTN',
    stackDepth: 100,
    spotLabel: 'Heads-Up Cash • 100 BB • BTN (SB) First to Act vs BB',
    actions: getDefaultActionsForCategory('rfi'),
    grid: buildGridFromSpecs([
      ['raise', '22+, A2s+, K2s+, Q2s+, J2s+, T2s+, 93s+, 84s+, 74s+, 63s+, 53s+, 43s, A2o+, K2o+, Q4o+, J6o+, T7o+, 97o+, 86o+, 76o, 65o:50'],
    ]),
  },
  {
    id: 'gto_hu_100bb_bb_vs_btn',
    isBuiltin: true,
    tableSize: 'hu',
    name: 'Heads-Up 100BB • BB vs BTN 2.2x Open',
    category: 'bb_defense',
    position: 'BB',
    stackDepth: 100,
    spotLabel: 'Heads-Up 100 BB • BTN opens 2.2 BB → Hero in BB',
    actions: getDefaultActionsForCategory('bb_defense'),
    grid: buildGridFromSpecs([
      ['call', '22-66, A2s-A7s, K2s-K9s, Q2s-Q9s, J4s-J9s, T5s-T9s, 95s-98s, 84s-87s, 74s-76s, 63s+, 53s+, 43s, A2o-A9o, K4o-KJo, Q7o-QJo, J7o+, T7o+, 97o+, 87o'],
      ['3bet', '77+, A8s+, KTs+, QTs+, JTs, K5s:25, Q6s:25, 96s:25, ATo+, KQo, KJo:25, QJo:25, K8o:25, Q9o:25'],
    ]),
  },
  {
    id: 'gto_hu_100bb_bb_vs_btn_3x',
    isBuiltin: true,
    tableSize: 'hu',
    name: 'Heads-Up 100BB • BB vs BTN 3x Open',
    category: 'vs_open',
    position: 'BB',
    stackDepth: 100,
    spotLabel: 'Heads-Up 100 BB • BTN opens 3 BB → Hero in BB',
    actions: getDefaultActionsForCategory('vs_open'),
    grid: buildGridFromSpecs([
      ['call', '22-77, A2s-A8s, K4s-KTs, Q6s-QTs, J7s-JTs, T7s-T9s, 96s+, 86s+, 75s+, 64s+, 54s, A3o-ATo, K8o-KJo, Q9o-QJo, J9o+, T9o'],
      ['3bet', '88+, A9s+, A5s-A3s:50, KJs+, QJs, K6s:25, AJo+, KQo, A9o:25, K9o:25'],
    ]),
  },
  {
    id: 'gto_hu_100bb_btn_vs_bb_3bet',
    isBuiltin: true,
    tableSize: 'hu',
    name: 'Heads-Up 100BB • BTN vs BB 3-Bet',
    category: 'vs_3bet',
    position: 'BTN',
    stackDepth: 100,
    spotLabel: 'Heads-Up 100 BB • BTN opens 2.2 BB, BB 3-Bets 8 BB → Hero on BTN',
    actions: getDefaultActionsForCategory('vs_3bet'),
    grid: buildGridFromSpecs([
      ['call', '33-99, TT:50, A2s-A9s, ATs:50, K7s-KJs, Q8s-QJs, J8s-JTs, T8s-T9s, 97s+, 87s, 76s, 65s, 54s, A8o-AJo, KTo-KQo, QTo-QJo, JTo'],
      ['3bet', 'TT:50, JJ+, ATs:50, AJs+, KQs, A5s-A3s:50, K6s:25, Q7s:25, AQo+, AJo:25, KQo:25'],
    ]),
  },

  // ==================== HEADS-UP 50 BB ====================
  {
    id: 'gto_hu_50bb_btn_rfi',
    isBuiltin: true,
    tableSize: 'hu',
    name: 'Heads-Up 50BB • BTN (SB) Open',
    category: 'rfi',
    position: 'BTN',
    stackDepth: 50,
    spotLabel: 'Heads-Up • 50 BB • BTN (SB) Min-Opens 2 BB vs BB',
    actions: getDefaultActionsForCategory('rfi'),
    grid: buildGridFromSpecs([
      ['raise', '22+, A2s+, K2s+, Q2s+, J2s+, T3s+, 94s+, 84s+, 74s+, 64s+, 53s+, 43s, A2o+, K2o+, Q5o+, J7o+, T7o+, 97o+, 87o'],
    ]),
  },
  {
    id: 'gto_hu_50bb_bb_vs_btn',
    isBuiltin: true,
    tableSize: 'hu',
    name: 'Heads-Up 50BB • BB vs BTN 2x Open',
    category: 'bb_defense',
    position: 'BB',
    stackDepth: 50,
    spotLabel: 'Heads-Up 50 BB • BTN opens 2 BB → Hero in BB',
    actions: getDefaultActionsForCategory('bb_defense'),
    grid: buildGridFromSpecs([
      ['call', '22-66, A2s-A7s, K2s-K9s, Q3s-Q9s, J5s-J9s, T6s-T9s, 96s-98s, 85s-87s, 75s-76s, 64s+, 53s+, A2o-A9o, K5o-KJo, Q8o-QJo, J8o+, T8o+, 98o'],
      ['3bet', '77+, A8s+, KTs+, QTs+, JTs, A5s-A3s:25, ATo+, KQo, KJo:25, A9o:25'],
    ]),
  },
  {
    id: 'gto_hu_50bb_bb_vs_btn_25x',
    isBuiltin: true,
    tableSize: 'hu',
    name: 'Heads-Up 50BB • BB vs BTN 2.5x Open',
    category: 'vs_open',
    position: 'BB',
    stackDepth: 50,
    spotLabel: 'Heads-Up 50 BB • BTN opens 2.5 BB → Hero in BB',
    actions: getDefaultActionsForCategory('vs_open'),
    grid: buildGridFromSpecs([
      ['call', '22-77, A2s-A8s, K4s-KTs, Q6s-QTs, J7s-JTs, T7s-T9s, 96s+, 86s+, 75s+, 65s, 54s, A3o-ATo, K8o-KJo, Q9o-QJo, J9o+, T9o'],
      ['3bet', '88+, A9s+, KJs+, QJs, AJo+, KQo, K9o:25, A9o:25'],
    ]),
  },
  {
    id: 'gto_hu_50bb_btn_vs_bb_3bet',
    isBuiltin: true,
    tableSize: 'hu',
    name: 'Heads-Up 50BB • BTN vs BB 3-Bet',
    category: 'vs_3bet',
    position: 'BTN',
    stackDepth: 50,
    spotLabel: 'Heads-Up 50 BB • BTN opens 2 BB, BB 3-Bets 7 BB → Hero on BTN',
    actions: getDefaultActionsForCategory('vs_3bet'),
    grid: buildGridFromSpecs([
      ['call', '33-88, 99:50, A2s-A9s, K8s-KJs, Q9s-QJs, J9s-JTs, T8s-T9s, 98s, 87s, 76s, A9o-AJo, KJo-KQo, QJo'],
      ['3bet', '99:50, TT+, ATs+, KQs, A5s:50, AQo+, AJo:25, KQo:25'],
    ]),
  },

  // ==================== HEADS-UP 25 BB ====================
  {
    id: 'gto_hu_25bb_btn_rfi',
    isBuiltin: true,
    tableSize: 'hu',
    name: 'Heads-Up 25BB • BTN (SB) Open',
    category: 'rfi',
    position: 'BTN',
    stackDepth: 25,
    spotLabel: 'Heads-Up • 25 BB • BTN (SB) Min-Opens 2 BB vs BB',
    actions: getDefaultActionsForCategory('rfi'),
    grid: buildGridFromSpecs([
      ['raise', '22+, A2s+, K2s+, Q2s+, J3s+, T4s+, 95s+, 85s+, 75s+, 64s+, 54s, A2o+, K3o+, Q6o+, J7o+, T8o+, 98o'],
    ]),
  },
  {
    id: 'gto_hu_25bb_bb_vs_btn',
    isBuiltin: true,
    tableSize: 'hu',
    name: 'Heads-Up 25BB • BB vs BTN 2x Open',
    category: 'bb_defense',
    position: 'BB',
    stackDepth: 25,
    spotLabel: 'Heads-Up 25 BB • BTN min-opens 2 BB → Hero in BB',
    actions: getDefaultActionsForCategory('bb_defense'),
    grid: buildGridFromSpecs([
      ['call', '22-55, A2s-A6s, K2s-K9s, Q4s-Q9s, J6s-J9s, T6s-T9s, 96s+, 86s+, 75s+, 65s, 54s, A2o-A8o, K5o-KJo, Q8o-QJo, J8o+, T8o+, 98o'],
      ['3bet', '66+, A7s+, KTs+, QTs+, JTs, A9o+, KQo, KJo:25'],
    ]),
  },
  {
    id: 'gto_hu_25bb_bb_vs_btn_25x',
    isBuiltin: true,
    tableSize: 'hu',
    name: 'Heads-Up 25BB • BB vs BTN 2.5x Open',
    category: 'vs_open',
    position: 'BB',
    stackDepth: 25,
    spotLabel: 'Heads-Up 25 BB • BTN opens 2.5 BB → Hero in BB',
    actions: getDefaultActionsForCategory('vs_open'),
    grid: buildGridFromSpecs([
      ['call', '22-66, A2s-A7s, K4s-KTs, Q6s-QTs, J7s-JTs, T7s-T9s, 97s+, 86s+, 76s, A3o-A9o, K8o-KJo, Q9o-QJo, J9o+'],
      ['3bet', '77+, A8s+, KJs+, QJs, ATo+, KQo'],
    ]),
  },
  {
    id: 'gto_hu_25bb_btn_vs_bb_3bet',
    isBuiltin: true,
    tableSize: 'hu',
    name: 'Heads-Up 25BB • BTN vs BB 3-Bet',
    category: 'vs_3bet',
    position: 'BTN',
    stackDepth: 25,
    spotLabel: 'Heads-Up 25 BB • BTN opens 2 BB, BB 3-Bets 6 BB → Hero on BTN',
    actions: getDefaultActionsForCategory('vs_3bet'),
    grid: buildGridFromSpecs([
      ['call', '22-66, A2s-A8s, K8s-KJs, Q9s-QJs, J9s-JTs, T9s, 98s, A9o-ATo, KJo-KQo:50'],
      ['3bet', '77+, A9s+, KQs, AJo+, KQo:50'],
    ]),
  },

  // ==================== 9-MAX 100 BB ====================
  {
    id: 'gto_9max_utg_rfi',
    isBuiltin: true,
    tableSize: '9max',
    name: '9-Max 100BB • UTG Open (RFI)',
    category: 'rfi',
    position: 'UTG',
    stackDepth: 100,
    spotLabel: '9-Max Cash • 100 BB • First to Act UTG',
    actions: getDefaultActionsForCategory('rfi'),
    grid: buildGridFromSpecs([
      ['raise', '77+, 66:50, ATs+, A5s:50, KJs+, QJs, JTs, T9s:25, AQo+, KQo:25'],
    ]),
  },
  {
    id: 'gto_9max_utg1_rfi',
    isBuiltin: true,
    tableSize: '9max',
    name: '9-Max 100BB • UTG+1 Open (RFI)',
    category: 'rfi',
    position: 'UTG+1',
    stackDepth: 100,
    spotLabel: '9-Max Cash • 100 BB • Unopened to UTG+1',
    actions: getDefaultActionsForCategory('rfi'),
    grid: buildGridFromSpecs([
      ['raise', '66+, ATs+, A5s:75, A4s:25, KTs+, QJs, QTs:50, JTs, T9s:50, AQo+, AJo:25, KQo:50'],
    ]),
  },
  {
    id: 'gto_9max_utg2_rfi',
    isBuiltin: true,
    tableSize: '9max',
    name: '9-Max 100BB • UTG+2 Open (RFI)',
    category: 'rfi',
    position: 'UTG+2',
    stackDepth: 100,
    spotLabel: '9-Max Cash • 100 BB • Unopened to UTG+2',
    actions: getDefaultActionsForCategory('rfi'),
    grid: buildGridFromSpecs([
      ['raise', '55+, A9s+, A5s-A4s:75, KTs+, QTs+, JTs, T9s, 98s:50, AQo+, AJo:50, KQo:75'],
    ]),
  },
  {
    id: 'gto_9max_lj_rfi',
    isBuiltin: true,
    tableSize: '9max',
    name: '9-Max 100BB • LJ Open (RFI)',
    category: 'rfi',
    position: 'LJ',
    stackDepth: 100,
    spotLabel: '9-Max Cash • 100 BB • Unopened to Lojack',
    actions: getDefaultActionsForCategory('rfi'),
    grid: buildGridFromSpecs([
      ['raise', '55+, A8s+, A5s-A3s, KTs+, QTs+, J9s+, T9s, 98s:75, 87s:25, AJo+, KQo, KJo:25, ATo:25'],
    ]),
  },
  {
    id: 'gto_9max_hj_rfi',
    isBuiltin: true,
    tableSize: '9max',
    name: '9-Max 100BB • HJ Open (RFI)',
    category: 'rfi',
    position: 'HJ',
    stackDepth: 100,
    spotLabel: '9-Max Cash • 100 BB • Unopened to Hijack',
    actions: getDefaultActionsForCategory('rfi'),
    grid: buildGridFromSpecs([
      ['raise', '44+, A4s+, K9s+, Q9s+, J9s+, T8s+, 98s, 87s:50, 76s:25, AJo+, KQo, KJo:50, ATo:50'],
    ]),
  },
  {
    id: 'gto_9max_co_rfi',
    isBuiltin: true,
    tableSize: '9max',
    name: '9-Max 100BB • CO Open (RFI)',
    category: 'rfi',
    position: 'CO',
    stackDepth: 100,
    spotLabel: '9-Max Cash • 100 BB • Folded to Cutoff',
    actions: getDefaultActionsForCategory('rfi'),
    grid: buildGridFromSpecs([
      ['raise', '22+, A2s+, K7s+, Q8s+, J8s+, T8s+, 97s+, 86s+, 76s, 65s:50, A9o+, KTo+, QTo+, JTo:50'],
    ]),
  },
  {
    id: 'gto_9max_btn_rfi',
    isBuiltin: true,
    tableSize: '9max',
    name: '9-Max 100BB • BTN Open (RFI)',
    category: 'rfi',
    position: 'BTN',
    stackDepth: 100,
    spotLabel: '9-Max Cash • 100 BB • Folded to Button',
    actions: getDefaultActionsForCategory('rfi'),
    grid: buildGridFromSpecs([
      ['raise', '22+, A2s+, K3s+, Q5s+, J7s+, T6s+, 96s+, 86s+, 75s+, 64s+, 54s, 53s:50, A5o+, K9o+, Q9o+, J9o+, T9o:75'],
    ]),
  },
  {
    id: 'gto_9max_sb_rfi',
    isBuiltin: true,
    tableSize: '9max',
    name: '9-Max 100BB • SB Open vs BB',
    category: 'rfi',
    position: 'SB',
    stackDepth: 100,
    spotLabel: '9-Max Cash • 100 BB • Folded to Small Blind',
    actions: getDefaultActionsForCategory('rfi'),
    grid: buildGridFromSpecs([
      ['raise', '22+, A2s+, K2s+, Q4s+, J6s+, T6s+, 96s+, 85s+, 75s+, 64s+, 53s+, A4o+, K8o+, Q9o+, J9o+, T8o+, 98o:50'],
    ]),
  },
  {
    id: 'gto_9max_hj_vs_utg',
    isBuiltin: true,
    tableSize: '9max',
    name: '9-Max 100BB • HJ vs UTG Open',
    category: 'vs_open',
    position: 'HJ',
    stackDepth: 100,
    spotLabel: '9-Max 100 BB • UTG opens 2.5 BB → Hero in HJ',
    actions: getDefaultActionsForCategory('vs_open'),
    grid: buildGridFromSpecs([
      ['call', '66-99, TT:50, AQs:50, AJs:50, KQs:50, QJs:25, JTs:50, T9s:25, AQo:25'],
      ['3bet', 'TT:50, JJ+, AKs, AQs:50, A5s:50, KQs:50, AKo, AQo:50'],
    ]),
  },
  {
    id: 'gto_9max_btn_vs_co',
    isBuiltin: true,
    tableSize: '9max',
    name: '9-Max 100BB • BTN vs CO Open',
    category: 'vs_open',
    position: 'BTN',
    stackDepth: 100,
    spotLabel: '9-Max 100 BB • CO opens 2.3 BB → Hero on BTN',
    actions: getDefaultActionsForCategory('vs_open'),
    grid: buildGridFromSpecs([
      ['call', '44-88, 99:50, AJs:25, ATs, A9s:50, KQs:25, KJs:50, KTs, QJs:50, QTs, JTs, T9s, 98s:75, 87s:50, AQo:25, AJo:50, KQo:50'],
      ['3bet', '99:50, TT+, AQs+, AJs:75, A5s-A4s, KQs:75, KJs:50, QJs:50, 65s:25, 54s:25, AKo, AQo:75, KQo:50'],
    ]),
  },
  {
    id: 'gto_9max_bb_vs_utg',
    isBuiltin: true,
    tableSize: '9max',
    name: '9-Max 100BB • BB vs UTG 2.5x Open',
    category: 'bb_defense',
    position: 'BB',
    stackDepth: 100,
    spotLabel: '9-Max 100 BB • UTG opens 2.5 BB → Hero in BB',
    actions: getDefaultActionsForCategory('bb_defense'),
    grid: buildGridFromSpecs([
      ['call', '22-TT, A9s-AJs, A5s-A2s, KTs-KQs, QTs-QJs, J9s+, T8s+, 98s, 87s, 76s, 65s:50, AQo, AJo:50, KQo:50'],
      ['3bet', 'JJ+, AKs, AQs:50, A5s:50, KQs:25, QJs:25, AKo, AQo:25'],
    ]),
  },
  {
    id: 'gto_9max_bb_vs_btn',
    isBuiltin: true,
    tableSize: '9max',
    name: '9-Max 100BB • BB vs BTN 2.5x Open',
    category: 'bb_defense',
    position: 'BB',
    stackDepth: 100,
    spotLabel: '9-Max 100 BB • BTN opens 2.5 BB → Hero in BB',
    actions: getDefaultActionsForCategory('bb_defense'),
    grid: buildGridFromSpecs([
      ['call', '22-99, A2s-A9s, ATs:50, K4s-KJs, Q6s-QJs, J7s-JTs, T7s-T9s, 96s-98s, 86s+, 75s+, 64s+, 54s, A4o-AJo, K9o-KQo, Q9o-QJo, J9o+, T9o'],
      ['3bet', 'TT+, ATs:50, AJs+, A5s-A3s:75, KQs, KJs:50, QJs:50, AQo+, AJo:25, KQo:25'],
    ]),
  },
  {
    id: 'gto_9max_utg_vs_btn_3bet',
    isBuiltin: true,
    tableSize: '9max',
    name: '9-Max 100BB • UTG vs BTN 3-Bet',
    category: 'vs_3bet',
    position: 'UTG',
    stackDepth: 100,
    spotLabel: '9-Max 100 BB • UTG opens 2.5 BB, BTN 3-Bets 8 BB → Hero in UTG',
    actions: getDefaultActionsForCategory('vs_3bet'),
    grid: buildGridFromSpecs([
      ['call', '88-QQ, AQs, AJs:75, KQs, KJs:50, QJs:50, JTs:50, AKo:50, AQo:50'],
      ['3bet', 'KK+, AKs, A5s:50, AKo:50'],
    ]),
  },
  {
    id: 'gto_9max_co_vs_btn_3bet',
    isBuiltin: true,
    tableSize: '9max',
    name: '9-Max 100BB • CO vs BTN 3-Bet',
    category: 'vs_3bet',
    position: 'CO',
    stackDepth: 100,
    spotLabel: '9-Max 100 BB • CO opens 2.3 BB, BTN 3-Bets 7.5 BB → Hero in CO',
    actions: getDefaultActionsForCategory('vs_3bet'),
    grid: buildGridFromSpecs([
      ['call', '66-JJ, QQ:25, AQs:75, AJs, ATs, KQs:75, KJs:75, KTs:50, QJs, JTs, T9s:50, AQo:50, AKo:25'],
      ['3bet', 'QQ:75, KK+, AKs, AQs:25, A5s-A4s:75, AKo:75, AQo:50'],
    ]),
  },

  // ==================== 9-MAX 50 BB ====================
  {
    id: 'gto_9max_50bb_utg_rfi',
    isBuiltin: true,
    tableSize: '9max',
    name: '9-Max 50BB • UTG Open (RFI)',
    category: 'rfi',
    position: 'UTG',
    stackDepth: 50,
    spotLabel: '9-Max • 50 BB • First to Act UTG',
    actions: getDefaultActionsForCategory('rfi'),
    grid: buildGridFromSpecs([
      ['raise', '77+, ATs+, A5s:25, KJs+, QJs, JTs:75, AQo+'],
    ]),
  },
  {
    id: 'gto_9max_50bb_lj_rfi',
    isBuiltin: true,
    tableSize: '9max',
    name: '9-Max 50BB • LJ Open (RFI)',
    category: 'rfi',
    position: 'LJ',
    stackDepth: 50,
    spotLabel: '9-Max • 50 BB • Folded to Lojack',
    actions: getDefaultActionsForCategory('rfi'),
    grid: buildGridFromSpecs([
      ['raise', '55+, A9s+, A5s-A4s, KTs+, QTs+, JTs, T9s:75, AJo+, KQo:75'],
    ]),
  },
  {
    id: 'gto_9max_50bb_co_rfi',
    isBuiltin: true,
    tableSize: '9max',
    name: '9-Max 50BB • CO Open (RFI)',
    category: 'rfi',
    position: 'CO',
    stackDepth: 50,
    spotLabel: '9-Max • 50 BB • Folded to Cutoff',
    actions: getDefaultActionsForCategory('rfi'),
    grid: buildGridFromSpecs([
      ['raise', '33+, A2s+, K8s+, Q9s+, J9s+, T8s+, 98s:75, 87s:50, ATo+, KJo+, QJo:75'],
    ]),
  },
  {
    id: 'gto_9max_50bb_btn_rfi',
    isBuiltin: true,
    tableSize: '9max',
    name: '9-Max 50BB • BTN Open (RFI)',
    category: 'rfi',
    position: 'BTN',
    stackDepth: 50,
    spotLabel: '9-Max • 50 BB • Folded to Button',
    actions: getDefaultActionsForCategory('rfi'),
    grid: buildGridFromSpecs([
      ['raise', '22+, A2s+, K4s+, Q6s+, J8s+, T7s+, 97s+, 86s+, 76s, 65s:50, A7o+, K9o+, QTo+, JTo'],
    ]),
  },
  {
    id: 'gto_9max_50bb_btn_vs_co',
    isBuiltin: true,
    tableSize: '9max',
    name: '9-Max 50BB • BTN vs CO Open',
    category: 'vs_open',
    position: 'BTN',
    stackDepth: 50,
    spotLabel: '9-Max 50 BB • CO opens 2.2 BB → Hero on BTN',
    actions: getDefaultActionsForCategory('vs_open'),
    grid: buildGridFromSpecs([
      ['call', '55-88, AJs:50, ATs, KJs:50, KTs, QJs:50, QTs, JTs, T9s:50, AJo:25, KQo:50'],
      ['3bet', '99+, AQs+, AJs:50, A5s:50, KQs, AKo, AQo:75, KQo:25'],
    ]),
  },
  {
    id: 'gto_9max_50bb_bb_vs_btn',
    isBuiltin: true,
    tableSize: '9max',
    name: '9-Max 50BB • BB vs BTN 2.2x Open',
    category: 'bb_defense',
    position: 'BB',
    stackDepth: 50,
    spotLabel: '9-Max 50 BB • BTN opens 2.2 BB → Hero in BB',
    actions: getDefaultActionsForCategory('bb_defense'),
    grid: buildGridFromSpecs([
      ['call', '22-99, A2s-A9s, ATs:50, K5s-KJs, Q7s-QJs, J8s-JTs, T8s-T9s, 97s+, 86s+, 76s, 65s, A5o-AJo, K9o-KQo, QTo+, JTo'],
      ['3bet', 'TT+, ATs:50, AJs+, A5s-A4s:50, KQs, KJs:50, QJs:50, AQo+, KQo:25'],
    ]),
  },
  {
    id: 'gto_9max_50bb_co_vs_btn_3bet',
    isBuiltin: true,
    tableSize: '9max',
    name: '9-Max 50BB • CO vs BTN 3-Bet',
    category: 'vs_3bet',
    position: 'CO',
    stackDepth: 50,
    spotLabel: '9-Max 50 BB • CO opens 2.2 BB, BTN 3-Bets 6.8 BB → Hero in CO',
    actions: getDefaultActionsForCategory('vs_3bet'),
    grid: buildGridFromSpecs([
      ['call', '77-TT, JJ:50, AJs, ATs:50, KQs:75, KJs:50, QJs:50, JTs:50, AQo:50'],
      ['3bet', 'JJ:50, QQ+, AKs, AQs, A5s:50, AKo, AQo:50'],
    ]),
  },

  // ==================== 9-MAX 25 BB ====================
  {
    id: 'gto_9max_25bb_utg_rfi',
    isBuiltin: true,
    tableSize: '9max',
    name: '9-Max 25BB • UTG Open (RFI)',
    category: 'rfi',
    position: 'UTG',
    stackDepth: 25,
    spotLabel: '9-Max • 25 BB • First to Act UTG (Min-Raise)',
    actions: getDefaultActionsForCategory('rfi'),
    grid: buildGridFromSpecs([
      ['raise', '88+, ATs+, KQs, KJs:50, QJs:50, AQo+'],
    ]),
  },
  {
    id: 'gto_9max_25bb_lj_rfi',
    isBuiltin: true,
    tableSize: '9max',
    name: '9-Max 25BB • LJ Open (RFI)',
    category: 'rfi',
    position: 'LJ',
    stackDepth: 25,
    spotLabel: '9-Max • 25 BB • Folded to Lojack (Min-Raise)',
    actions: getDefaultActionsForCategory('rfi'),
    grid: buildGridFromSpecs([
      ['raise', '66+, A9s+, A5s:50, KTs+, QTs+, JTs, AJo+, KQo'],
    ]),
  },
  {
    id: 'gto_9max_25bb_co_rfi',
    isBuiltin: true,
    tableSize: '9max',
    name: '9-Max 25BB • CO Open (RFI)',
    category: 'rfi',
    position: 'CO',
    stackDepth: 25,
    spotLabel: '9-Max • 25 BB • Folded to Cutoff (Min-Raise)',
    actions: getDefaultActionsForCategory('rfi'),
    grid: buildGridFromSpecs([
      ['raise', '44+, A2s+, K9s+, Q9s+, J9s+, T9s, 98s:50, ATo+, KJo+, QJo:50'],
    ]),
  },
  {
    id: 'gto_9max_25bb_btn_rfi',
    isBuiltin: true,
    tableSize: '9max',
    name: '9-Max 25BB • BTN Open (RFI)',
    category: 'rfi',
    position: 'BTN',
    stackDepth: 25,
    spotLabel: '9-Max • 25 BB • Folded to Button (Min-Raise)',
    actions: getDefaultActionsForCategory('rfi'),
    grid: buildGridFromSpecs([
      ['raise', '22+, A2s+, K5s+, Q7s+, J8s+, T8s+, 97s+, 87s, 76s:50, A8o+, KTo+, QTo+, JTo'],
    ]),
  },
  {
    id: 'gto_9max_25bb_btn_vs_co',
    isBuiltin: true,
    tableSize: '9max',
    name: '9-Max 25BB • BTN vs CO 2x Open',
    category: 'vs_open',
    position: 'BTN',
    stackDepth: 25,
    spotLabel: '9-Max 25 BB • CO min-opens 2 BB → Hero on BTN',
    actions: getDefaultActionsForCategory('vs_open'),
    grid: buildGridFromSpecs([
      ['call', '55-77, A9s-ATs, KTs-KJs, QTs-QJs, JTs, AJo:50, KQo:50'],
      ['3bet', '88+, AJs+, KQs, AKo, AQo, AJo:50, KQo:50'],
    ]),
  },
  {
    id: 'gto_9max_25bb_bb_vs_btn',
    isBuiltin: true,
    tableSize: '9max',
    name: '9-Max 25BB • BB vs BTN 2x Open',
    category: 'bb_defense',
    position: 'BB',
    stackDepth: 25,
    spotLabel: '9-Max 25 BB • BTN min-opens 2 BB → Hero in BB',
    actions: getDefaultActionsForCategory('bb_defense'),
    grid: buildGridFromSpecs([
      ['call', '22-66, A2s-A8s, K5s-KJs, Q7s-QJs, J8s-JTs, T8s-T9s, 97s+, 87s, 76s, 65s, A4o-ATo, K9o-KJo, QTo+, JTo'],
      ['3bet', '77+, A9s+, KQs, KQo, AJo+, A5s-A4s:50'],
    ]),
  },
  {
    id: 'gto_9max_25bb_co_vs_btn_3bet',
    isBuiltin: true,
    tableSize: '9max',
    name: '9-Max 25BB • CO vs BTN 3-Bet',
    category: 'vs_3bet',
    position: 'CO',
    stackDepth: 25,
    spotLabel: '9-Max 25 BB • CO opens 2 BB, BTN 3-Bets 5.5 BB → Hero in CO',
    actions: getDefaultActionsForCategory('vs_3bet'),
    grid: buildGridFromSpecs([
      ['call', '77-99, AJs:50, ATs:50, KQs:50, QJs:50, JTs:25, AQo:25'],
      ['3bet', 'TT+, AKs, AQs, AJs:50, KQs:50, AKo, AQo:75'],
    ]),
  },

  // ==================== MTT / ICM & SHORT DECK ====================
  {
    id: 'gto_mtt_20bb_btn_icm',
    isBuiltin: true,
    tableSize: '9max',
    name: 'MTT 20BB Final Table • BTN vs Blinds',
    category: 'icm',
    position: 'BTN',
    stackDepth: 20,
    spotLabel: '9-Max Final Table ICM • 20 BB Effective • Folded to BTN',
    actions: getDefaultActionsForCategory('icm'),
    grid: buildGridFromSpecs([
      ['raise', '99+, AJs+, KQs, AQo+, 76s:50, 65s:50, K9s:50, Q9s:50, J9s:50'],
      ['3bet', '22-88, A2s-ATs, A7o-AJo, KTs-KJs, QTs-QJs, JTs, KQo, KJo:50'],
    ]),
  },
  {
    id: 'gto_mtt_40bb_lj_rfi',
    isBuiltin: true,
    tableSize: '9max',
    name: 'MTT 40BB Ante • LJ Open (RFI)',
    category: 'icm',
    position: 'LJ',
    stackDepth: 40,
    spotLabel: '8-Max MTT (BBA) • 40 BB Effective • Unopened to LJ',
    actions: getDefaultActionsForCategory('rfi'),
    grid: buildGridFromSpecs([
      ['raise', '44+, A2s+, K9s+, Q9s+, J9s+, T8s+, 98s, 87s:75, 76s:50, ATo+, KJo+, QJo:50'],
    ]),
  },
  {
    id: 'gto_mtt_15bb_bb_vs_btn_shove',
    isBuiltin: true,
    tableSize: '9max',
    name: 'MTT 15BB • BB Call vs BTN Shove',
    category: 'icm',
    position: 'BB',
    stackDepth: 15,
    spotLabel: 'MTT 15 BB • BTN open-shoves 15 BB → Hero in BB',
    actions: [
      { id: 'call', label: 'Call All-In', short: 'Call', color: '#0ea5e9' },
      { id: 'fold', label: 'Fold', short: 'Fold', color: '#1e2430' },
    ],
    grid: buildGridFromSpecs([
      ['call', '44+, A7s+, A5s, A9o+, KTs+, KQo, KJo:50, QJs'],
    ]),
  },
  {
    id: 'gto_mtt_bubble_btn_icm',
    isBuiltin: true,
    tableSize: '9max',
    name: 'MTT Stone Bubble ICM • BTN Open Pressure',
    category: 'icm',
    position: 'BTN',
    stackDepth: 30,
    spotLabel: 'Bubble ICM (Big Stack 35 BB vs 14 BB Blinds) • Folded to BTN',
    actions: getDefaultActionsForCategory('rfi'),
    grid: buildGridFromSpecs([
      ['raise', '22+, A2s+, K5s+, Q7s+, J8s+, T8s+, 97s+, 86s+, 75s+, 65s, 54s, A5o+, K9o+, QTo+, JTo'],
    ]),
  },
  {
    id: 'gto_sd_btn_ante_open',
    isBuiltin: true,
    tableSize: '6max',
    shortDeck: true,
    name: 'Short Deck (6+) • BTN Ante Open / Raise',
    category: 'short_deck',
    position: 'BTN',
    stackDepth: 50,
    anteDesc: 'Ante-Only + BTN Ante (A-6-7-8-9 straight, Flush > Full House)',
    spotLabel: '6-Max Short Deck • 50 Ante • Folded to Button',
    actions: getDefaultActionsForCategory('short_deck'),
    grid: buildGridFromSpecs([
      ['raise', 'TT+, AKs, AQs, AJs, KQs, AKo, AQo:75, JTs:50, T9s:50'],
      ['call', '66-99, ATs-A6s, KJs-K8s, QJs-Q9s, J9s, T8s, 98s, 87s, 76s, AJo-A8o, KQo-KTo, QJo'],
    ]),
  },
  {
    id: 'gto_sd_co_strategy',
    isBuiltin: true,
    tableSize: '6max',
    shortDeck: true,
    name: 'Short Deck (6+) • CO First-In Strategy',
    category: 'short_deck',
    position: 'CO',
    stackDepth: 50,
    spotLabel: '6-Max Short Deck • 50 Ante • Action on Cutoff',
    actions: getDefaultActionsForCategory('short_deck'),
    grid: buildGridFromSpecs([
      ['raise', 'JJ+, AKs, AQs, KQs:75, AKo'],
      ['call', '77-TT, AJs-A8s, KJs-K9s, QJs-Q9s, JTs-J9s, T9s, 98s, 87s, AQo-ATo, KQo-KJo'],
    ]),
  },
];

const LOCAL_STORAGE_KEY = 'poker_custom_ranges_v1';
const TRAINER_STATS_KEY = 'poker_trainer_stats_v1';

export function loadLocalCustomRanges() {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalCustomRanges(list) {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore storage quota errors
  }
}

function hydrateFirestoreDoc(d) {
  let actions = getDefaultActionsForCategory(d.category);
  let grid = {};
  try {
    const parsedActions = JSON.parse(d.actionsJson || '[]');
    if (Array.isArray(parsedActions) && parsedActions.length > 0) actions = parsedActions;
  } catch {
    // fallback default actions
  }
  try {
    const parsedGrid = JSON.parse(d.gridJson || '{}');
    if (parsedGrid && typeof parsedGrid === 'object') grid = parsedGrid;
  } catch {
    // fallback empty grid
  }
  return {
    id: d.id,
    userId: d.userId,
    userEmail: d.userEmail || null,
    name: d.name,
    category: d.category,
    position: d.position,
    stackDepth: Number(d.stackDepth) || 100,
    spotLabel: d.spotLabel || '',
    actions,
    grid,
    updatedAt: Number(d.updatedAt) || Date.now(),
    isBuiltin: false,
  };
}

export async function fetchUserCustomRanges() {
  const local = loadLocalCustomRanges();
  const uid = auth.currentUser?.uid;
  if (!uid) return local;

  const path = 'custom_ranges';
  try {
    const q = query(collection(db, path), where('userId', '==', uid), limit(50));
    const snap = await getDocs(q);
    const cloud = snap.docs.map((docSnap) => hydrateFirestoreDoc({ id: docSnap.id, ...docSnap.data() }));
    const mergedMap = new Map();
    for (const r of local) mergedMap.set(r.id, r);
    for (const r of cloud) mergedMap.set(r.id, r);
    const merged = Array.from(mergedMap.values()).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    saveLocalCustomRanges(merged);
    return merged;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export function sanitizeRangeId(raw) {
  const cleaned = String(raw || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120);
  return cleaned || `range_${Date.now()}`;
}

export async function saveCustomRange(chart) {
  const id = sanitizeRangeId(chart.id || `range_${Date.now()}`);
  const now = Date.now();
  const cleanChart = {
    id,
    name: String(chart.name || 'Custom Range').trim().slice(0, 80) || 'Custom Range',
    category: ['rfi', 'vs_open', 'bb_defense', 'vs_3bet', 'icm', 'short_deck', 'custom'].includes(chart.category)
      ? chart.category
      : 'custom',
    shortDeck: Boolean(chart.shortDeck || chart.category === 'short_deck'),
    position: String(chart.position || 'BTN').trim().slice(0, 20) || 'BTN',
    stackDepth: Math.max(1, Math.min(5000, Number(chart.stackDepth) || 100)),
    spotLabel: String(chart.spotLabel || '').trim().slice(0, 120),
    actions: Array.isArray(chart.actions) && chart.actions.length >= 2
      ? chart.actions.slice(0, 5)
      : getDefaultActionsForCategory(chart.category),
    grid: compactGrid(chart.grid || {}),
    updatedAt: now,
    isBuiltin: false,
  };

  // Always update local store immediately
  const existingLocal = loadLocalCustomRanges();
  const nextLocal = [cleanChart, ...existingLocal.filter((r) => r.id !== id)].slice(0, 50);
  saveLocalCustomRanges(nextLocal);

  const user = auth.currentUser;
  if (user?.uid) {
    const path = `custom_ranges/${id}`;
    const actionsJson = JSON.stringify(cleanChart.actions).slice(0, 1000);
    const gridJson = JSON.stringify(cleanChart.grid).slice(0, 12000);
    const payload = {
      id,
      userId: user.uid,
      userEmail: user.email || null,
      name: cleanChart.name,
      category: cleanChart.category,
      position: cleanChart.position,
      stackDepth: cleanChart.stackDepth,
      spotLabel: cleanChart.spotLabel,
      actionsJson,
      gridJson,
      updatedAt: now,
    };
    try {
      await setDoc(doc(db, 'custom_ranges', id), payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  }

  return cleanChart;
}

export async function deleteCustomRange(rangeId) {
  const id = sanitizeRangeId(rangeId);
  const existingLocal = loadLocalCustomRanges();
  saveLocalCustomRanges(existingLocal.filter((r) => r.id !== id));

  const user = auth.currentUser;
  if (user?.uid) {
    const path = `custom_ranges/${id}`;
    try {
      await deleteDoc(doc(db, 'custom_ranges', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  }
}

export function loadTrainerStats() {
  try {
    const raw = localStorage.getItem(TRAINER_STATS_KEY);
    if (!raw) return { played: 0, correct: 0, streak: 0, bestStreak: 0, missed: [] };
    const parsed = JSON.parse(raw);
    return {
      played: Number(parsed.played) || 0,
      correct: Number(parsed.correct) || 0,
      streak: Number(parsed.streak) || 0,
      bestStreak: Number(parsed.bestStreak) || 0,
      missed: Array.isArray(parsed.missed) ? parsed.missed.slice(0, 40) : [],
    };
  } catch {
    return { played: 0, correct: 0, streak: 0, bestStreak: 0, missed: [] };
  }
}

export function saveTrainerStats(stats) {
  try {
    localStorage.setItem(TRAINER_STATS_KEY, JSON.stringify({
      played: stats.played || 0,
      correct: stats.correct || 0,
      streak: stats.streak || 0,
      bestStreak: stats.bestStreak || 0,
      missed: (stats.missed || []).slice(0, 40),
    }));
  } catch {
    // ignore
  }
}

export function dealHoleCardsForHand(hand) {
  const r1 = hand[0];
  const r2 = hand[1];
  const shuffledSuits = [...SUITS].sort(() => Math.random() - 0.5);
  if (hand.length === 2) {
    return [
      { rank: r1, suit: shuffledSuits[0] },
      { rank: r2, suit: shuffledSuits[1] },
    ];
  }
  if (hand.endsWith('s')) {
    return [
      { rank: r1, suit: shuffledSuits[0] },
      { rank: r2, suit: shuffledSuits[0] },
    ];
  }
  return [
    { rank: r1, suit: shuffledSuits[0] },
    { rank: r2, suit: shuffledSuits[1] },
  ];
}

function buildScenarioContext(chart) {
  const pos = chart.position || 'BTN';
  const stack = chart.stackDepth || 100;
  const tableSize = chart.tableSize || '6max';
  if (chart.category === 'rfi') {
    if (tableSize === 'hu') {
      return {
        heroPos: 'BTN',
        potBb: 1.5,
        stackBb: stack,
        actionLine: chart.spotLabel || `Heads-Up (${stack} BB) • BTN (SB) first to act vs BB`,
        villainPos: 'BB',
      };
    }
    const order =
      tableSize === '9max'
        ? ['UTG', 'UTG+1', 'UTG+2', 'LJ', 'HJ', 'CO', 'BTN', 'SB']
        : ['UTG', 'HJ', 'CO', 'BTN', 'SB'];
    const idx = order.indexOf(pos);
    const prev = idx > 0 ? order.slice(0, idx).map((p) => `${p} folds`).join(' → ') : 'First to act';
    return {
      heroPos: pos,
      potBb: 1.5,
      stackBb: stack,
      actionLine: idx > 0 ? `${prev} → Action on Hero (${pos})` : `First to act in ${pos}`,
      villainPos: 'BB',
    };
  }
  if (chart.category === 'bb_defense') {
    return {
      heroPos: 'BB',
      potBb: tableSize === 'hu' ? 3.5 : 4.0,
      stackBb: stack,
      actionLine: chart.spotLabel || 'BTN opens 2.5 BB → SB folds → Hero in BB',
      villainPos: 'BTN',
    };
  }
  if (chart.category === 'vs_3bet') {
    return {
      heroPos: pos,
      potBb: stack <= 25 ? 8.5 : 11.5,
      stackBb: stack,
      actionLine: chart.spotLabel || `${pos} opens → 3-Bet → Action on Hero (${pos})`,
      villainPos: tableSize === 'hu' ? 'BB' : 'BTN',
    };
  }
  if (chart.category === 'icm') {
    return {
      heroPos: pos,
      potBb: 2.6,
      stackBb: stack,
      actionLine: chart.spotLabel || `${stack} BB Effective • Action on Hero (${pos})`,
      villainPos: 'BB',
    };
  }
  return {
    heroPos: pos,
    potBb: 3.8,
    stackBb: stack,
    actionLine: chart.spotLabel || `Action on Hero (${pos})`,
    villainPos: tableSize === 'hu' ? 'BTN' : 'CO',
  };
}

function getNeighborHands(hand) {
  const r1 = RANKS.indexOf(hand[0]);
  const r2 = RANKS.indexOf(hand[1]);
  const row = hand.endsWith('o') ? r2 : r1;
  const col = hand.endsWith('o') ? r1 : r2;
  const neighbors = [];
  for (let dr = -1; dr <= 1; dr += 1) {
    for (let dc = -1; dc <= 1; dc += 1) {
      if (dr === 0 && dc === 0) continue;
      const nr = row + dr;
      const nc = col + dc;
      if (nr >= 0 && nr < 13 && nc >= 0 && nc < 13) {
        neighbors.push(getHandIndex(nr, nc));
      }
    }
  }
  return neighbors;
}

export function generateTrainerSpot(charts, options = {}) {
  const { focus = 'playable', missedQueue = [], forceMissed = false } = options;
  if (!charts || charts.length === 0) return null;

  // Drill missed spots if requested or occasionally when available
  if (forceMissed && missedQueue.length > 0) {
    const miss = missedQueue[Math.floor(Math.random() * missedQueue.length)];
    const matchedChart = charts.find((c) => c.id === miss.chartId) || charts[0];
    return {
      chart: matchedChart,
      hand: miss.hand,
      cards: dealHoleCardsForHand(miss.hand),
      rngRoll: Math.floor(Math.random() * 100),
      context: buildScenarioContext(matchedChart),
      fromMissedQueue: true,
    };
  }

  const chart = charts[Math.floor(Math.random() * charts.length)];
  const isSD = Boolean(chart.shortDeck || chart.category === 'short_deck');
  const handPool = isSD ? ALL_HANDS.filter(isShortDeckHand) : ALL_HANDS;
  const inRange = [];
  const borderlineFolds = new Set();

  for (const h of handPool) {
    const freq = normalizeFreqEntry(chart.grid?.[h]);
    if (freq.fold < 100) {
      inRange.push(h);
      for (const nb of getNeighborHands(h)) {
        if (isSD && !isShortDeckHand(nb)) continue;
        const nbFreq = normalizeFreqEntry(chart.grid?.[nb]);
        if (nbFreq.fold === 100) borderlineFolds.add(nb);
      }
    }
  }

  let hand;
  if (focus === 'playable' && inRange.length > 0) {
    const borderlineList = Array.from(borderlineFolds);
    const mixedHands = inRange.filter((h) => {
      const f = normalizeFreqEntry(chart.grid?.[h]);
      return Math.max(f['3bet'], f.raise, f.call) < 100;
    });
    const roll = Math.random();
    if (mixedHands.length > 0 && roll < 0.35) {
      hand = mixedHands[Math.floor(Math.random() * mixedHands.length)];
    } else if (borderlineList.length > 0 && roll < 0.65) {
      hand = borderlineList[Math.floor(Math.random() * borderlineList.length)];
    } else {
      hand = inRange[Math.floor(Math.random() * inRange.length)];
    }
  } else {
    hand = handPool[Math.floor(Math.random() * handPool.length)];
  }

  return {
    chart,
    hand,
    cards: dealHoleCardsForHand(hand),
    rngRoll: Math.floor(Math.random() * 100),
    context: buildScenarioContext(chart),
    fromMissedQueue: false,
  };
}

export function gradeTrainerDecision(spot, chosenActionId, useRngRoll = true) {
  const actions = spot.chart.actions || getDefaultActionsForCategory(spot.chart.category);
  const availableIds = actions.map((a) => a.id);
  const freq = normalizeFreqEntry(spot.chart.grid?.[spot.hand]);

  // Order buckets deterministically by action list order (non-fold first, fold last)
  const orderedIds = [
    ...availableIds.filter((id) => id !== 'fold'),
    ...(availableIds.includes('fold') ? ['fold'] : []),
  ];

  // Pick RNG target bucket
  let rngTargetId = orderedIds[orderedIds.length - 1] || 'fold';
  let acc = 0;
  for (const id of orderedIds) {
    const pct = freq[id] || 0;
    if (spot.rngRoll < acc + pct) {
      rngTargetId = id;
      break;
    }
    acc += pct;
  }

  // Pick highest frequency action
  let bestFreqId = orderedIds[0] || 'fold';
  let bestPct = -1;
  for (const id of orderedIds) {
    if ((freq[id] || 0) > bestPct) {
      bestPct = freq[id] || 0;
      bestFreqId = id;
    }
  }

  const chosenPct = freq[chosenActionId] || 0;
  const targetId = useRngRoll ? rngTargetId : bestFreqId;

  let verdict = 'mistake';
  if (chosenActionId === targetId) {
    verdict = 'optimal';
  } else if (chosenPct >= 15) {
    verdict = 'acceptable';
  }

  return {
    verdict,
    chosenActionId,
    targetActionId: targetId,
    bestFreqActionId: bestFreqId,
    chosenPct,
    freq,
    rngRoll: spot.rngRoll,
  };
}

// ---------- PLO4 Structured Preflop Tier Guides & 4-Card Spot Trainer ----------

export const PLO4_TIER_GUIDES = [
  {
    id: 'plo_tier_1',
    tier: 'Tier 1 · Premium 3-Bet / 4-Bet',
    examples: 'AAKKds, AAJTds, AAQ9ds, KKQJds, KQJTds',
    utgPct: '100% Open / 4-Bet',
    btnPct: '100% Open / 3-Bet',
    notes: 'Double-suited AAxx with connected side cards and double-suited high rundowns dominate multiway equities.',
  },
  {
    id: 'plo_tier_2',
    tier: 'Tier 2 · High Connected & Suited Aces',
    examples: 'AA72ss, KK98ss, QJT9ds, JT98ds, AKQ8ss',
    utgPct: 'Open EP (14%–16%)',
    btnPct: 'Open / 3-Bet IP',
    notes: 'Nut flush blocker + wrap draw potential flops huge share of the deck with strong backdoors.',
  },
  {
    id: 'plo_tier_3',
    tier: 'Tier 3 · Medium Pairs & Single-Suited Wraps',
    examples: 'TT98ss, T987ds, AQT7ss, K986ds, JJ87ss',
    utgPct: 'Fold UTG (CO+ only)',
    btnPct: 'Open CO/BTN',
    notes: 'Playable from late position and BB defense where nut wrap connectivity avoids second-best straights.',
  },
  {
    id: 'plo_tier_4',
    tier: 'Tier 4 · Dangled & Rainbow Trash',
    examples: 'KK72r, AA83r, KQ73r, J642ss, 8842r',
    utgPct: 'Fold',
    btnPct: 'Fold (except AA/KK IP open)',
    notes: 'Disconnected rainbow hands get reverse-implied-odds crushed against nut flushes and higher sets.',
  },
];

const PLO_SPOTS_BANK = [
  {
    id: 'plo_utg_aakqds',
    position: 'UTG',
    actionLine: '6-Max PLO4 100 BB • Unopened to Hero (UTG)',
    handLabel: 'As Ah Kd Qd (Double-Suited Aces + High Broadways)',
    cards: [
      { rank: 'A', suit: SUITS[0] },
      { rank: 'A', suit: SUITS[1] },
      { rank: 'K', suit: SUITS[2] },
      { rank: 'Q', suit: SUITS[2] },
    ],
    bestAction: 'raise',
    freq: { raise: 100, fold: 0 },
    explanation: 'Premium AAxx double-suited with broadway connectivity is an automatic EP open and happy to 4-bet any 3-bet.',
  },
  {
    id: 'plo_utg_kk72r',
    position: 'UTG',
    actionLine: '6-Max PLO4 100 BB • Unopened to Hero (UTG)',
    handLabel: 'Kh Kd 7c 2s (Dry Dangled Kings, Rainbow)',
    cards: [
      { rank: 'K', suit: SUITS[1] },
      { rank: 'K', suit: SUITS[2] },
      { rank: '7', suit: SUITS[3] },
      { rank: '2', suit: SUITS[0] },
    ],
    bestAction: 'fold',
    freq: { raise: 10, fold: 90 },
    explanation: 'Dry rainbow KKxx with dead side cards (7-2) has very poor playability out of position in 6-max PLO and belongs in the muck UTG.',
  },
  {
    id: 'plo_btn_jt98ds',
    position: 'BTN',
    actionLine: '6-Max PLO4 100 BB • Folded to Hero on BTN',
    handLabel: 'Js Ts 9h 8h (Double-Suited Top Rundown)',
    cards: [
      { rank: 'J', suit: SUITS[0] },
      { rank: 'T', suit: SUITS[0] },
      { rank: '9', suit: SUITS[1] },
      { rank: '8', suit: SUITS[1] },
    ],
    bestAction: 'raise',
    freq: { raise: 100, fold: 0 },
    explanation: 'Double-suited JT98 is one of the strongest rundown hands in PLO4, flopping massive wraps and two flush draws in position.',
  },
  {
    id: 'plo_bb_vs_co_a974ds',
    position: 'BB',
    actionLine: '6-Max PLO4 100 BB • CO opens 3.5 BB → Hero in BB',
    handLabel: 'Ad 9d 7s 4s (Double-Suited Nut-Flush Potential + Mid Connectivity)',
    cards: [
      { rank: 'A', suit: SUITS[2] },
      { rank: '9', suit: SUITS[2] },
      { rank: '7', suit: SUITS[0] },
      { rank: '4', suit: SUITS[0] },
    ],
    bestAction: 'call',
    freq: { '3bet': 10, call: 90, fold: 0 },
    explanation: 'Having the Ace-high diamond draw plus a secondary spade draw and 9-7 connectivity easily clears BB defense odds vs a CO open.',
  },
  {
    id: 'plo_btn_vs_co_kqjt_ds',
    position: 'BTN',
    actionLine: '6-Max PLO4 100 BB • CO opens 3 BB → Hero on BTN',
    handLabel: 'Ks Qs Jh Th (Double-Suited Broadway Rundown)',
    cards: [
      { rank: 'K', suit: SUITS[0] },
      { rank: 'Q', suit: SUITS[0] },
      { rank: 'J', suit: SUITS[1] },
      { rank: 'T', suit: SUITS[1] },
    ],
    bestAction: '3bet',
    freq: { '3bet': 75, call: 25, fold: 0 },
    explanation: 'Double-suited KQJT plays extraordinarily well in 3-bet pots IP because it flops nut straights, strong top pairs, and double flush draws.',
  },
  {
    id: 'plo_co_q842r',
    position: 'CO',
    actionLine: '6-Max PLO4 100 BB • Folded to Hero in CO',
    handLabel: 'Qh 8d 4c 2s (Disconnected Rainbow Trash)',
    cards: [
      { rank: 'Q', suit: SUITS[1] },
      { rank: '8', suit: SUITS[2] },
      { rank: '4', suit: SUITS[3] },
      { rank: '2', suit: SUITS[0] },
    ],
    bestAction: 'fold',
    freq: { raise: 0, fold: 100 },
    explanation: 'Four disconnected cards with zero flush draws and zero wrap potential should be folded from all positions in PLO4.',
  },
];

export function generatePlo4Spot() {
  const pick = PLO_SPOTS_BANK[Math.floor(Math.random() * PLO_SPOTS_BANK.length)];
  const actions = pick.actionLine.includes('opens')
    ? [
        { id: '3bet', label: '3-Bet Pot', short: '3-Bet', color: '#f43f5e' },
        { id: 'call', label: 'Call', short: 'Call', color: '#0ea5e9' },
        { id: 'fold', label: 'Fold', short: 'Fold', color: '#1e2430' },
      ]
    : [
        { id: 'raise', label: 'Open Pot', short: 'Open', color: '#10b981' },
        { id: 'fold', label: 'Fold', short: 'Fold', color: '#1e2430' },
      ];
  return {
    isPlo4: true,
    chart: {
      id: pick.id,
      name: `PLO4 • ${pick.position}`,
      category: 'plo4',
      actions,
      grid: {},
    },
    hand: pick.handLabel,
    cards: pick.cards,
    rngRoll: Math.floor(Math.random() * 100),
    context: {
      heroPos: pick.position,
      potBb: pick.actionLine.includes('opens') ? 4.5 : 1.5,
      stackBb: 100,
      actionLine: pick.actionLine,
      villainPos: pick.actionLine.includes('opens') ? 'CO' : 'BB',
    },
    ploSpec: pick,
  };
}

export function gradePlo4Decision(spot, chosenActionId) {
  const spec = spot.ploSpec;
  const pctChosen = spec.freq[chosenActionId] || 0;
  let verdict = 'mistake';
  if (chosenActionId === spec.bestAction) verdict = 'optimal';
  else if (pctChosen >= 20) verdict = 'acceptable';
  return {
    verdict,
    chosenActionId,
    targetActionId: spec.bestAction,
    chosenPct: pctChosen,
    freq: spec.freq,
    explanation: spec.explanation,
  };
}

