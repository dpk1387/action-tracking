/**
 * Tools math engines:
 * 1. Exact Hand vs Hand / Range Equity (fast 32-bit Hold'em 7-card evaluator)
 * 2. Push/Fold Nash charts by BB depth, position, action, and ante
 * 3. Rake & Tip impact calculator (hourly & BB/100)
 */

export const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K', 'A'];
export const RANKS_DESC = ['A', 'K', 'Q', 'J', 'T', '9', '8', '7', '6', '5', '4', '3', '2'];
export const SUITS = ['s', 'h', 'd', 'c'];
export const SUIT_SYMBOLS = { s: '♠', h: '♥', d: '♦', c: '♣' };
export const RANK_MAP = Object.fromEntries(RANKS.map((r, i) => [r, i]));
export const SUIT_MAP = { s: 0, h: 1, d: 2, c: 3 };

// Integer card: 0..51 = rank * 4 + suit
export function makeCardInt(rankStr, suitStr) {
  const r = RANK_MAP[String(rankStr || '').toUpperCase()];
  const s = SUIT_MAP[String(suitStr || '').toLowerCase()];
  if (r == null || s == null) return -1;
  return r * 4 + s;
}

export function cardIntToCode(c) {
  return `${RANKS[c >> 2]}${SUITS[c & 3]}`;
}

export function parseCardCode(code) {
  const s = String(code || '').trim();
  if (s.length !== 2) return -1;
  return makeCardInt(s[0], s[1]);
}

export function parseCardList(text) {
  const clean = String(text || '').replace(/[^2-9tjqkaTJQKAshdcSHDC]/g, '');
  const cards = [];
  for (let i = 0; i + 1 < clean.length; i += 2) {
    const c = makeCardInt(clean[i], clean[i + 1]);
    if (c >= 0) cards.push(c);
  }
  return cards;
}

// Precompute straight high card (rank index 3..12, or -1 if none) for any 13-bit rank mask.
const STRAIGHT_TABLE = new Int8Array(8192);
STRAIGHT_TABLE.fill(-1);
for (let mask = 0; mask < 8192; mask++) {
  let found = -1;
  for (let high = 12; high >= 4; high--) {
    const seq = 0b11111 << (high - 4);
    if ((mask & seq) === seq) {
      found = high;
      break;
    }
  }
  if (found === -1 && (mask & 0b1000000001111) === 0b1000000001111) {
    found = 3; // A-2-3-4-5 wheel (5-high)
  }
  STRAIGHT_TABLE[mask] = found;
}

// Precompute top 5 set bits for any 13-bit mask as packed nibbles (r1<<16 | r2<<12 | ...).
const TOP5_TABLE = new Int32Array(8192);
for (let mask = 0; mask < 8192; mask++) {
  let packed = 0;
  let picked = 0;
  for (let r = 12; r >= 0 && picked < 5; r--) {
    if (mask & (1 << r)) {
      packed = (packed << 4) | r;
      picked++;
    }
  }
  if (picked < 5) packed <<= (5 - picked) * 4;
  TOP5_TABLE[mask] = packed;
}

const RANK_COUNT = new Uint8Array(13);

/**
 * Fast 7-card Hold'em evaluator.
 * Accepts 7 integer cards (0..51) and returns a single comparable integer score.
 */
export function eval7Fast(c0, c1, c2, c3, c4, c5, c6) {
  let m0 = 0, m1 = 0, m2 = 0, m3 = 0;
  let s0 = 0, s1 = 0, s2 = 0, s3 = 0;
  RANK_COUNT.fill(0);

  const cards = [c0, c1, c2, c3, c4, c5, c6];
  for (let i = 0; i < 7; i++) {
    const c = cards[i];
    const r = c >> 2;
    const s = c & 3;
    const bit = 1 << r;
    RANK_COUNT[r]++;
    if (s === 0) { m0 |= bit; s0++; }
    else if (s === 1) { m1 |= bit; s1++; }
    else if (s === 2) { m2 |= bit; s2++; }
    else { m3 |= bit; s3++; }
  }

  let flushMask = 0;
  if (s0 >= 5) flushMask = m0;
  else if (s1 >= 5) flushMask = m1;
  else if (s2 >= 5) flushMask = m2;
  else if (s3 >= 5) flushMask = m3;

  if (flushMask) {
    const sf = STRAIGHT_TABLE[flushMask];
    if (sf >= 0) return (8 << 20) | (sf << 16);
  }

  let q = -1, t1 = -1, t2 = -1, p1 = -1, p2 = -1;
  for (let r = 12; r >= 0; r--) {
    const cnt = RANK_COUNT[r];
    if (cnt === 4) q = r;
    else if (cnt === 3) {
      if (t1 === -1) t1 = r;
      else if (t2 === -1) t2 = r;
    } else if (cnt === 2) {
      if (p1 === -1) p1 = r;
      else if (p2 === -1) p2 = r;
    }
  }

  if (q >= 0) {
    let k = -1;
    for (let r = 12; r >= 0; r--) {
      if (r !== q && RANK_COUNT[r] > 0) { k = r; break; }
    }
    return (7 << 20) | (q << 16) | (k << 12);
  }

  if (t1 >= 0 && (t2 >= 0 || p1 >= 0)) {
    const pairRank = t2 > p1 ? t2 : p1;
    return (6 << 20) | (t1 << 16) | (pairRank << 12);
  }

  if (flushMask) {
    return (5 << 20) | TOP5_TABLE[flushMask];
  }

  const allMask = m0 | m1 | m2 | m3;
  const st = STRAIGHT_TABLE[allMask];
  if (st >= 0) {
    return (4 << 20) | (st << 16);
  }

  if (t1 >= 0) {
    let k1 = -1, k2 = -1;
    for (let r = 12; r >= 0; r--) {
      if (r !== t1 && RANK_COUNT[r] > 0) {
        if (k1 === -1) k1 = r;
        else { k2 = r; break; }
      }
    }
    return (3 << 20) | (t1 << 16) | (k1 << 12) | (k2 << 8);
  }

  if (p1 >= 0 && p2 >= 0) {
    let k = -1;
    for (let r = 12; r >= 0; r--) {
      if (r !== p1 && r !== p2 && RANK_COUNT[r] > 0) { k = r; break; }
    }
    return (2 << 20) | (p1 << 16) | (p2 << 12) | (k << 8);
  }

  if (p1 >= 0) {
    let k1 = -1, k2 = -1, k3 = -1;
    for (let r = 12; r >= 0; r--) {
      if (r !== p1 && RANK_COUNT[r] > 0) {
        if (k1 === -1) k1 = r;
        else if (k2 === -1) k2 = r;
        else { k3 = r; break; }
      }
    }
    return (1 << 20) | (p1 << 16) | (k1 << 12) | (k2 << 8) | (k3 << 4);
  }

  return TOP5_TABLE[allMask];
}

function expandHandToken(rawToken) {
  const token = rawToken.trim();
  if (!token) return [];
  const lower = token.toLowerCase();

  // Wildcard random hand
  if (lower === 'random' || token === '*' || lower === 'any') {
    const out = [];
    for (let a = 0; a < 52; a++) {
      for (let b = a + 1; b < 52; b++) out.push([a, b]);
    }
    return out;
  }

  // Exact 4-char hand like "AhKh" or "asqd"
  if (/^[2-9tjqkaTJQKA][shdcSHDC][2-9tjqkaTJQKA][shdcSHDC]$/.test(token)) {
    const c1 = makeCardInt(token[0], token[1]);
    const c2 = makeCardInt(token[2], token[3]);
    if (c1 >= 0 && c2 >= 0 && c1 !== c2) {
      return c1 < c2 ? [[c1, c2]] : [[c2, c1]];
    }
    return [];
  }

  const expandPairRange = (rStart, rEnd) => {
    const out = [];
    const lo = Math.min(rStart, rEnd);
    const hi = Math.max(rStart, rEnd);
    for (let r = lo; r <= hi; r++) {
      for (let s1 = 0; s1 < 4; s1++) {
        for (let s2 = s1 + 1; s2 < 4; s2++) {
          out.push([r * 4 + s1, r * 4 + s2]);
        }
      }
    }
    return out;
  };

  const expandUnpaired = (high, low, kind) => {
    const out = [];
    const hi = Math.max(high, low);
    const lo = Math.min(high, low);
    if (hi === lo) return expandPairRange(hi, hi);
    if (kind === 's' || kind === 'both') {
      for (let s = 0; s < 4; s++) {
        const a = lo * 4 + s;
        const b = hi * 4 + s;
        out.push(a < b ? [a, b] : [b, a]);
      }
    }
    if (kind === 'o' || kind === 'both') {
      for (let s1 = 0; s1 < 4; s1++) {
        for (let s2 = 0; s2 < 4; s2++) {
          if (s1 === s2) continue;
          const a = lo * 4 + s1;
          const b = hi * 4 + s2;
          out.push(a < b ? [a, b] : [b, a]);
        }
      }
    }
    return out;
  };

  // Dash range: e.g. "77-TT", "AJs-ATs", "KQo-KTo", "54s-87s"
  const dashMatch = token.match(/^([2-9tjqkaTJQKA]{2}[soSO]?)\s*-\s*([2-9tjqkaTJQKA]{2}[soSO]?)$/);
  if (dashMatch) {
    const p1 = dashMatch[1].toUpperCase();
    const p2 = dashMatch[2].toUpperCase();
    const a1 = RANK_MAP[p1[0]], a2 = RANK_MAP[p1[1]];
    const b1 = RANK_MAP[p2[0]], b2 = RANK_MAP[p2[1]];
    const s1 = p1[2]?.toLowerCase() || '';
    const s2 = p2[2]?.toLowerCase() || '';
    if (a1 === a2 && b1 === b2) {
      return expandPairRange(a1, b1);
    }
    if (a1 === b1 && (s1 === s2 || !s1 || !s2)) {
      const kind = (s1 || s2) === 's' ? 's' : (s1 || s2) === 'o' ? 'o' : 'both';
      const out = [];
      const lo = Math.min(a2, b2);
      const hi = Math.max(a2, b2);
      for (let k = lo; k <= hi; k++) {
        if (k === a1) continue;
        out.push(...expandUnpaired(a1, k, kind));
      }
      return out;
    }
    // Connector range like 54s-87s
    if (a1 - a2 === b1 - b2 && a1 > a2 && s1 === s2) {
      const gap = a1 - a2;
      const kind = s1 === 's' ? 's' : s1 === 'o' ? 'o' : 'both';
      const out = [];
      const lo = Math.min(a1, b1);
      const hi = Math.max(a1, b1);
      for (let h = lo; h <= hi; h++) {
        if (h - gap >= 0) out.push(...expandUnpaired(h, h - gap, kind));
      }
      return out;
    }
  }

  // Single notation with optional + : e.g. "AA", "QQ+", "AKs", "AJs+", "KQo", "AK"
  const singleMatch = token.match(/^([2-9tjqkaTJQKA])([2-9tjqkaTJQKA])([soSO]?)(\+?)$/);
  if (singleMatch) {
    const r1 = RANK_MAP[singleMatch[1].toUpperCase()];
    const r2 = RANK_MAP[singleMatch[2].toUpperCase()];
    const suf = singleMatch[3].toLowerCase();
    const isPlus = singleMatch[4] === '+';
    const hi = Math.max(r1, r2);
    const lo = Math.min(r1, r2);
    if (hi === lo) {
      return expandPairRange(hi, isPlus ? 12 : hi);
    }
    const kind = suf === 's' ? 's' : suf === 'o' ? 'o' : 'both';
    if (!isPlus) return expandUnpaired(hi, lo, kind);
    const out = [];
    for (let k = lo; k < hi; k++) {
      out.push(...expandUnpaired(hi, k, kind));
    }
    return out;
  }

  return [];
}

/**
 * Parse a hand or range string (e.g. "AhKh" or "AA,KK,QQ+,AKs").
 */
export function parseHandOrRange(text) {
  const clean = String(text || '').trim();
  if (!clean) {
    return { combos: [], label: '', isExactHand: false, error: 'Enter a hand or range' };
  }

  // Check for plain 4-character exact hand with optional space: "Ah Kd"
  const compact = clean.replace(/\s+/g, '');
  if (/^[2-9tjqkaTJQKA][shdcSHDC][2-9tjqkaTJQKA][shdcSHDC]$/.test(compact)) {
    const c1 = makeCardInt(compact[0], compact[1]);
    const c2 = makeCardInt(compact[2], compact[3]);
    if (c1 === c2) {
      return { combos: [], label: clean, isExactHand: true, error: 'Duplicate card in hand' };
    }
    const combo = c1 < c2 ? [c1, c2] : [c2, c1];
    return {
      combos: [combo],
      label: `${cardIntToCode(c1)}${cardIntToCode(c2)}`,
      isExactHand: true,
      error: null,
    };
  }

  const tokens = clean.split(/[,\s]+/).filter(Boolean);
  const seen = new Set();
  const combos = [];
  const invalid = [];

  for (const tok of tokens) {
    const expanded = expandHandToken(tok);
    if (expanded.length === 0) {
      invalid.push(tok);
      continue;
    }
    for (const [a, b] of expanded) {
      const key = (a << 6) | b;
      if (!seen.has(key)) {
        seen.add(key);
        combos.push([a, b]);
      }
    }
  }

  if (combos.length === 0) {
    return {
      combos: [],
      label: clean,
      isExactHand: false,
      error: invalid.length > 0 ? `Unrecognized: ${invalid[0]}` : 'No valid combos found',
    };
  }

  return {
    combos,
    label: clean,
    isExactHand: combos.length === 1,
    invalid,
    error: null,
  };
}

function createRng(seed = 1337) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Computes exact or Monte Carlo Hold'em equity for 2-4 players (exact hands or ranges)
 * with optional board (0, 3, 4, or 5 cards) and dead cards.
 */
export function calculateHandRangeEquity({
  players = [],
  board = [],
  dead = [],
  iterations = 25000,
  seed = 202501,
}) {
  if (!Array.isArray(players) || players.length < 2) {
    return { error: 'Add at least 2 players to calculate equity.', results: [] };
  }

  const boardCards = [...new Set(board.filter((c) => c >= 0 && c < 52))];
  if (boardCards.length > 5) {
    return { error: 'Board cannot have more than 5 cards.', results: [] };
  }
  const deadCards = [...new Set(dead.filter((c) => c >= 0 && c < 52))];

  const blocked = new Set([...boardCards, ...deadCards]);
  for (const c of boardCards) {
    if (deadCards.includes(c)) {
      return { error: `Card ${cardIntToCode(c)} is on both the board and dead list.`, results: [] };
    }
  }

  const parsedPlayers = players.map((p, idx) => {
    const parsed = parseHandOrRange(p.input);
    const validCombos = parsed.combos.filter(([a, b]) => !blocked.has(a) && !blocked.has(b));
    return {
      id: p.id ?? idx,
      label: p.label || `Player ${idx + 1}`,
      input: p.input,
      validCombos,
      error: parsed.error || (validCombos.length === 0 ? 'All combos blocked by board/dead cards' : null),
    };
  });

  for (const p of parsedPlayers) {
    if (p.error) return { error: `${p.label}: ${p.error}`, results: [] };
  }

  // Check if all exact-hand players collide
  if (parsedPlayers.every((p) => p.validCombos.length === 1)) {
    const used = new Set();
    for (const p of parsedPlayers) {
      const [a, b] = p.validCombos[0];
      if (used.has(a) || used.has(b)) {
        return { error: 'Duplicate card across player hands.', results: [] };
      }
      used.add(a);
      used.add(b);
    }
  }

  const n = parsedPlayers.length;
  const needBoard = 5 - boardCards.length;
  const wins = new Float64Array(n);
  const ties = new Float64Array(n);
  const equities = new Float64Array(n);
  const scores = new Int32Array(n);
  const chosenCombos = new Array(n);

  const countCombos = (k, nChoose) => {
    if (k === 0) return 1;
    let res = 1;
    for (let i = 0; i < k; i++) res = (res * (nChoose - i)) / (i + 1);
    return Math.round(res);
  };

  // Estimate exact evaluation size
  let comboProduct = 1;
  for (const p of parsedPlayers) {
    comboProduct *= p.validCombos.length;
    if (comboProduct > 60000) break;
  }
  const approxRunouts = countCombos(needBoard, Math.max(0, 52 - blocked.size - n * 2));
  const useExact = comboProduct <= 60000 && comboProduct * approxRunouts <= 65000;

  let trials = 0;
  const boardBuf = new Int32Array(5);
  for (let i = 0; i < boardCards.length; i++) boardBuf[i] = boardCards[i];

  const usedMask = new Uint8Array(52);
  for (const c of blocked) usedMask[c] = 1;

  const scoreCurrent = () => {
    let best = -1;
    let winnersCount = 0;
    const b0 = boardBuf[0], b1 = boardBuf[1], b2 = boardBuf[2], b3 = boardBuf[3], b4 = boardBuf[4];
    for (let i = 0; i < n; i++) {
      const [h0, h1] = chosenCombos[i];
      const sc = eval7Fast(h0, h1, b0, b1, b2, b3, b4);
      scores[i] = sc;
      if (sc > best) {
        best = sc;
        winnersCount = 1;
      } else if (sc === best) {
        winnersCount++;
      }
    }
    if (winnersCount === 1) {
      for (let i = 0; i < n; i++) {
        if (scores[i] === best) {
          wins[i] += 1;
          equities[i] += 1;
          break;
        }
      }
    } else {
      const share = 1 / winnersCount;
      for (let i = 0; i < n; i++) {
        if (scores[i] === best) {
          ties[i] += 1;
          equities[i] += share;
        }
      }
    }
    trials++;
  };

  if (useExact) {
    const deck = [];
    const enumerateBoards = (startIdx, filled) => {
      if (filled === 5) {
        scoreCurrent();
        return;
      }
      const need = 5 - filled;
      for (let i = startIdx; i <= deck.length - need; i++) {
        boardBuf[filled] = deck[i];
        enumerateBoards(i + 1, filled + 1);
      }
    };

    const enumeratePlayers = (pIdx) => {
      if (pIdx === n) {
        if (needBoard === 0) {
          scoreCurrent();
        } else {
          deck.length = 0;
          for (let c = 0; c < 52; c++) {
            if (!usedMask[c]) deck.push(c);
          }
          enumerateBoards(0, boardCards.length);
        }
        return;
      }
      const list = parsedPlayers[pIdx].validCombos;
      for (let i = 0; i < list.length; i++) {
        const combo = list[i];
        const a = combo[0], b = combo[1];
        if (usedMask[a] || usedMask[b]) continue;
        usedMask[a] = 1;
        usedMask[b] = 1;
        chosenCombos[pIdx] = combo;
        enumeratePlayers(pIdx + 1);
        usedMask[a] = 0;
        usedMask[b] = 0;
      }
    };

    enumeratePlayers(0);
  } else {
    const rng = createRng(seed);
    const avail = [];
    for (let c = 0; c < 52; c++) {
      if (!usedMask[c]) avail.push(c);
    }

    const targetTrials = Math.max(5000, Math.min(50000, Math.round(iterations)));
    let attempts = 0;
    const maxAttempts = targetTrials * 15;

    while (trials < targetTrials && attempts < maxAttempts) {
      attempts++;
      let ok = true;
      for (let pIdx = 0; pIdx < n; pIdx++) {
        const list = parsedPlayers[pIdx].validCombos;
        let picked = null;
        for (let tries = 0; tries < 10; tries++) {
          const cand = list[Math.floor(rng() * list.length)];
          if (!usedMask[cand[0]] && !usedMask[cand[1]]) {
            picked = cand;
            break;
          }
        }
        if (!picked) {
          ok = false;
          for (let k = 0; k < pIdx; k++) {
            usedMask[chosenCombos[k][0]] = 0;
            usedMask[chosenCombos[k][1]] = 0;
          }
          break;
        }
        usedMask[picked[0]] = 1;
        usedMask[picked[1]] = 1;
        chosenCombos[pIdx] = picked;
      }
      if (!ok) continue;

      if (needBoard > 0) {
        let drawn = 0;
        let safety = 0;
        const drawnCards = [];
        while (drawn < needBoard && safety++ < 200) {
          const c = avail[Math.floor(rng() * avail.length)];
          if (!usedMask[c]) {
            usedMask[c] = 1;
            boardBuf[boardCards.length + drawn] = c;
            drawnCards.push(c);
            drawn++;
          }
        }
        if (drawn === needBoard) {
          scoreCurrent();
        }
        for (let i = 0; i < drawnCards.length; i++) usedMask[drawnCards[i]] = 0;
      } else {
        scoreCurrent();
      }

      for (let k = 0; k < n; k++) {
        usedMask[chosenCombos[k][0]] = 0;
        usedMask[chosenCombos[k][1]] = 0;
      }
    }
  }

  if (trials === 0) {
    return { error: 'No non-overlapping matchups exist with these ranges and dead cards.', results: [] };
  }

  return {
    method: useExact ? 'exact' : 'montecarlo',
    trials,
    boardCount: boardCards.length,
    deadCount: deadCards.length,
    error: null,
    results: parsedPlayers.map((p, i) => ({
      id: p.id,
      label: p.label,
      validCombos: p.validCombos.length,
      wins: wins[i],
      ties: ties[i],
      winPct: (wins[i] / trials) * 100,
      tiePct: (ties[i] / trials) * 100,
      equity: (equities[i] / trials) * 100,
    })),
  };
}

// ============================================================
// 2. PUSH / FOLD NASH CHARTS
// ============================================================

export const PUSH_FOLD_DEPTHS = [3, 4, 5, 6, 7, 8, 9, 10, 12, 15, 20];
export const PUSH_FOLD_POSITIONS = [
  { id: 'SB', label: 'SB (vs BB)' },
  { id: 'BTN', label: 'BTN' },
  { id: 'CO', label: 'CO' },
  { id: 'HJ', label: 'HJ' },
  { id: 'UTG1', label: 'UTG+1' },
  { id: 'UTG', label: 'UTG' },
];

// Nash Push/Fold ordering for all 169 starting hands (best -> worst).
// Prioritizes pairs, Aces, Kings, suited broadways, and high-equity blockers.
export const NASH_PUSH_ORDER = [
  'AA','KK','QQ','JJ','TT','99','88','77','66','55','44','33','22',
  'AKs','AQs','AJs','ATs','A9s','A8s','A7s','A6s','A5s','A4s','A3s','A2s',
  'AKo','AQo','AJo','ATo','A9o','A8o','A7o','A6o','A5o','A4o','A3o','A2o',
  'KQs','KJs','KTs','K9s','K8s','K7s','K6s','K5s','K4s','K3s','K2s',
  'KQo','KJo','KTo','QJs','QTs','Q9s','K9o','Q8s','JTs','K8o','Q7s',
  'QJo','J9s','T9s','K7o','Q6s','Q5s','QTo','J8s','K6o','Q4s','T8s',
  '98s','K5o','Q3s','J7s','K4o','Q2s','JTo','K3o','97s','87s','T7s',
  'K2o','Q9o','J6s','J5s','J9o','T9o','J4s','86s','76s','J3s','96s',
  'Q8o','T6s','J2s','65s','75s','85s','Q7o','T5s','54s','T8o','98o',
  'J8o','Q6o','T4s','95s','T3s','64s','Q5o','74s','T2s','84s','Q4o',
  '53s','94s','Q3o','87o','97o','J7o','63s','43s','Q2o','93s','T7o',
  '73s','83s','92s','86o','52s','82s','76o','J6o','42s','62s','72s',
  '32s','J5o','65o','J4o','T6o','96o','75o','85o','J3o','54o','J2o',
  'T5o','95o','64o','T4o','74o','84o','T3o','53o','T2o','94o','63o',
  '43o','93o','73o','83o','92o','52o','82o','42o','62o','72o','32o',
];

// Nash Call-vs-Jam ordering favors raw showdown equity (pairs, Ax, Kx, broadways).
export const NASH_CALL_ORDER = [
  'AA','KK','QQ','JJ','TT','99','88','77','66','55','44','33','22',
  'AKs','AKo','AQs','AQo','AJs','AJo','ATs','ATo','A9s','A9o','A8s','A8o',
  'A7s','A7o','A6s','A5s','A6o','A4s','A5o','A3s','A4o','A2s','A3o','A2o',
  'KQs','KQo','KJs','KJo','KTs','KTo','K9s','K9o','K8s','K8o','K7s','K7o',
  'K6s','K5s','K6o','K4s','K5o','K3s','K2s','QJs','QJo','QTs','QTo','Q9s',
  'Q9o','Q8s','Q7s','Q8o','JTs','JTo','J9s','Q6s','K4o','K3o','Q5s','J8s',
  'T9s','K2o','Q4s','Q7o','J9o','Q3s','T8s','Q2s','Q6o','J7s','98s','T9o',
  'Q5o','J6s','97s','87s','T7s','J8o','Q4o','J5s','Q3o','J4s','86s','76s',
  'T8o','J3s','96s','Q2o','J2s','T6s','98o','65s','75s','85s','J7o','T5s',
  '54s','T4s','T3s','95s','64s','74s','T2s','84s','53s','97o','87o','T7o',
  '94s','J6o','63s','43s','93s','86o','73s','92s','83s','76o','J5o','52s',
  '82s','65o','42s','62s','J4o','72s','32s','T6o','96o','75o','85o','J3o',
  '54o','J2o','T5o','95o','64o','T4o','74o','84o','T3o','53o','T2o','94o',
  '63o','43o','93o','73o','83o','92o','52o','82o','42o','62o','72o','32o',
];

function comboCountForHand(hand) {
  if (hand.length === 2) return 6;
  return hand[2] === 's' ? 4 : 12;
}

// Lookup push percentage of hands (0..100) by position & BB depth with BB ante.
// Tuned to standard equilibrium charts (HU/SB Push ~48-85%, BTN ~26-62%, CO ~19-46%, etc.)
const PUSH_PCT_BBA = {
  SB:   { 3: 94, 4: 88, 5: 82, 6: 76, 7: 70, 8: 64, 9: 59, 10: 54, 12: 47, 15: 40, 20: 32 },
  BTN:  { 3: 80, 4: 72, 5: 64, 6: 56, 7: 49, 8: 44, 9: 39, 10: 35, 12: 29, 15: 23, 20: 17 },
  CO:   { 3: 66, 4: 58, 5: 50, 6: 43, 7: 37, 8: 33, 9: 29, 10: 26, 12: 21, 15: 17, 20: 12 },
  HJ:   { 3: 55, 4: 47, 5: 40, 6: 34, 7: 29, 8: 25, 9: 22, 10: 20, 12: 16, 15: 13, 20: 9 },
  UTG1: { 3: 46, 4: 39, 5: 33, 6: 28, 7: 24, 8: 21, 9: 18, 10: 16, 12: 13, 15: 10, 20: 7 },
  UTG:  { 3: 39, 4: 33, 5: 28, 6: 24, 7: 20, 8: 18, 9: 15, 10: 14, 12: 11, 15: 8.5, 20: 6 },
};

const CALL_PCT_BBA = {
  SB:   { 3: 78, 4: 68, 5: 59, 6: 52, 7: 46, 8: 41, 9: 37, 10: 33, 12: 27, 15: 21, 20: 15 },
  BTN:  { 3: 64, 4: 54, 5: 46, 6: 39, 7: 34, 8: 30, 9: 26, 10: 23, 12: 19, 15: 14, 20: 10 },
  CO:   { 3: 52, 4: 44, 5: 37, 6: 31, 7: 27, 8: 23, 9: 20, 10: 18, 12: 14, 15: 11, 20: 8 },
  HJ:   { 3: 43, 4: 36, 5: 30, 6: 25, 7: 21, 8: 18, 9: 16, 10: 14, 12: 11, 15: 8.5, 20: 6 },
  UTG1: { 3: 36, 4: 30, 5: 25, 6: 21, 7: 17, 8: 15, 9: 13, 10: 11, 12: 9, 15: 7, 20: 5 },
  UTG:  { 3: 30, 4: 25, 5: 20, 6: 17, 7: 14, 8: 12, 9: 10.5, 10: 9, 12: 7.5, 15: 6, 20: 4.5 },
};

function interpolatePct(table, depth) {
  const keys = Object.keys(table).map(Number).sort((a, b) => a - b);
  if (depth <= keys[0]) return table[keys[0]];
  if (depth >= keys[keys.length - 1]) return table[keys[keys.length - 1]];
  for (let i = 0; i < keys.length - 1; i++) {
    const k0 = keys[i], k1 = keys[i + 1];
    if (depth >= k0 && depth <= k1) {
      const t = (depth - k0) / (k1 - k0);
      return table[k0] + (table[k1] - table[k0]) * t;
    }
  }
  return table[10];
}

export function getHandLabelAt(row, col) {
  const r = RANKS_DESC[row];
  const c = RANKS_DESC[col];
  if (row === col) return `${r}${c}`;
  if (row < col) return `${r}${c}s`;
  return `${c}${r}o`;
}

export function getPushFoldRange({
  depth = 10,
  position = 'SB',
  action = 'push',
  ante = 'bba',
}) {
  const posKey = PUSH_PCT_BBA[position] ? position : 'SB';
  const baseTable = action === 'call' ? CALL_PCT_BBA[posKey] : PUSH_PCT_BBA[posKey];
  let targetPct = interpolatePct(baseTable, Math.max(2, Math.min(25, Number(depth) || 10)));

  // Without ante, dead money drops dramatically -> tighten push/call ranges
  if (ante === 'none') {
    targetPct = targetPct * (action === 'call' ? 0.78 : 0.74);
  }

  targetPct = Math.max(1.5, Math.min(98, targetPct));
  const targetCombos = Math.round((targetPct / 100) * 1326);
  const ordering = action === 'call' ? NASH_CALL_ORDER : NASH_PUSH_ORDER;

  const selected = new Set();
  const rankIndexMap = {};
  let totalCombos = 0;

  for (let i = 0; i < ordering.length; i++) {
    const hand = ordering[i];
    rankIndexMap[hand] = i;
    const cc = comboCountForHand(hand);
    if (totalCombos + cc <= targetCombos || selected.size === 0) {
      selected.add(hand);
      totalCombos += cc;
    } else if (Math.abs(totalCombos + cc - targetCombos) < Math.abs(totalCombos - targetCombos)) {
      selected.add(hand);
      totalCombos += cc;
    } else {
      break;
    }
  }

  const grid = Array.from({ length: 13 }, (_, row) =>
    Array.from({ length: 13 }, (_, col) => {
      const hand = getHandLabelAt(row, col);
      const combos = comboCountForHand(hand);
      return {
        hand,
        combos,
        inRange: selected.has(hand),
        orderIndex: rankIndexMap[hand] ?? 168,
        kind: row === col ? 'pair' : row < col ? 'suited' : 'offsuit',
      };
    })
  );

  return {
    grid,
    selectedHands: [...selected],
    totalCombos,
    rangePct: (totalCombos / 1326) * 100,
    targetPct,
    action,
    position: posKey,
    depth,
    ante,
  };
}

// ============================================================
// 3. RAKE & TIP IMPACT
// ============================================================

export function calculateRakeAndTip({
  rakePct = 5,
  rakeCap = 5,
  avgPot = 80,
  tipPerWin = 1,
  handsPerHour = 30,
  winHandFreqPct = 11,
  preRakeBb100 = 10,
  bigBlind = 2,
  timeRakePerHour = 0,
}) {
  const bb = Math.max(0.01, Number(bigBlind) || 1);
  const hph = Math.max(1, Number(handsPerHour) || 30);
  const pct = Math.max(0, Number(rakePct) || 0) / 100;
  const cap = Math.max(0, Number(rakeCap) || 0);
  const pot = Math.max(0, Number(avgPot) || 0);
  const tip = Math.max(0, Number(tipPerWin) || 0);
  const winFreq = Math.max(0, Math.min(100, Number(winHandFreqPct) || 0)) / 100;
  const preBb100 = Number(preRakeBb100) || 0;
  const timeHr = Math.max(0, Number(timeRakePerHour) || 0);

  const rawPotRake = pot * pct;
  const rakePerPot = cap > 0 ? Math.min(rawPotRake, cap) : rawPotRake;
  const wonHandsPerHour = hph * winFreq;

  // Player's direct share paid when winning a pot (standard accounting:
  // winner effectively absorbs the rake & tip from won pots).
  const rakePerHour = rakePerPot * wonHandsPerHour;
  const tipPerHour = tip * wonHandsPerHour;
  const totalDropPerHour = rakePerHour + tipPerHour + timeHr;

  const toBb100 = (perHour) => (perHour / hph) * 100 / bb;

  const rakeBb100 = toBb100(rakePerHour);
  const tipBb100 = toBb100(tipPerHour);
  const timeRakeBb100 = toBb100(timeHr);
  const totalImpactBb100 = rakeBb100 + tipBb100 + timeRakeBb100;

  const preRakeHourly = (preBb100 / 100) * bb * hph;
  const postRakeBb100 = preBb100 - totalImpactBb100;
  const postRakeHourly = preRakeHourly - totalDropPerHour;

  // Table-wide total rake collected by the house per hour
  const tableRakePerHour = rakePerPot * hph * 0.65 + timeHr * 9;

  // Break-even pre-rake winrate needed just to beat rake & tip
  const breakEvenPreBb100 = totalImpactBb100;

  const presetStructures = [
    { label: 'No Rake', rakePct: 0, rakeCap: 0, timeRakePerHour: 0 },
    { label: '5% / $3 cap', rakePct: 5, rakeCap: 3, timeRakePerHour: 0 },
    { label: '5% / $5 cap', rakePct: 5, rakeCap: 5, timeRakePerHour: 0 },
    { label: '10% / $5 cap', rakePct: 10, rakeCap: 5, timeRakePerHour: 0 },
    { label: '10% / $10 cap', rakePct: 10, rakeCap: 10, timeRakePerHour: 0 },
    { label: 'Time $12/hr', rakePct: 0, rakeCap: 0, timeRakePerHour: 12 },
  ];

  const comparison = presetStructures.map((st) => {
    const pRake = st.rakeCap > 0 ? Math.min(pot * (st.rakePct / 100), st.rakeCap) : pot * (st.rakePct / 100);
    const rHr = pRake * wonHandsPerHour;
    const tHr = tip * wonHandsPerHour;
    const totDrop = rHr + tHr + st.timeRakePerHour;
    const impactBb = toBb100(totDrop);
    return {
      label: st.label,
      dropPerHour: totDrop,
      impactBb100: impactBb,
      netBb100: preBb100 - impactBb,
      netHourly: preRakeHourly - totDrop,
    };
  });

  return {
    rakePerPot,
    wonHandsPerHour,
    rakePerHour,
    tipPerHour,
    timeRakePerHour: timeHr,
    totalDropPerHour,
    rakeBb100,
    tipBb100,
    timeRakeBb100,
    totalImpactBb100,
    preRakeBb100: preBb100,
    postRakeBb100,
    preRakeHourly,
    postRakeHourly,
    breakEvenPreBb100,
    tableRakePerHour,
    comparison,
  };
}
