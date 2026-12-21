// Pure math engines for the Poker Calculators suite.

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

/**
 * Format a dollar/value amount cleanly: 2 decimals for cents, whole numbers when exact.
 */
export function formatCalcMoney(val, forceDecimals = true) {
  const num = Number(val) || 0;
  const r = round2(num);
  if (!forceDecimals && Math.abs(r - Math.round(r)) < 0.005) {
    return Math.round(r).toLocaleString('en-US');
  }
  return r.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/**
 * Exact Malmuth-Harville ICM using bitmask DP for up to 12 players with chips,
 * and fast deterministic Monte Carlo fallback for larger fields.
 */
export function calculateICM(stacks = [], payouts = []) {
  const n = stacks.length;
  const evs = new Array(n).fill(0);
  const cleanStacks = stacks.map((s) => Math.max(0, Number(s) || 0));
  const cleanPayouts = payouts.map((p) => Math.max(0, Number(p) || 0)).filter((p) => p > 0);
  const activeIndices = [];
  for (let i = 0; i < n; i++) {
    if (cleanStacks[i] > 0) activeIndices.push(i);
  }
  const totalChips = activeIndices.reduce((s, i) => s + cleanStacks[i], 0);
  const totalPool = cleanPayouts.reduce((s, p) => s + p, 0);

  if (activeIndices.length === 0 || totalChips <= 0 || cleanPayouts.length === 0) {
    return { evs, totalChips, totalPool };
  }
  if (activeIndices.length === 1) {
    evs[activeIndices[0]] = cleanPayouts[0];
    return { evs, totalChips, totalPool };
  }

  const m = activeIndices.length;
  const maxPlaces = Math.min(cleanPayouts.length, m);
  const s = activeIndices.map((i) => cleanStacks[i]);

  if (m <= 12) {
    const size = 1 << m;
    const prob = new Float64Array(size);
    prob[0] = 1;
    const localEv = new Float64Array(m);

    const byCount = Array.from({ length: maxPlaces }, () => []);
    for (let mask = 0; mask < size; mask++) {
      let c = 0;
      let tmp = mask;
      while (tmp) { c += tmp & 1; tmp >>= 1; }
      if (c < maxPlaces) byCount[c].push(mask);
    }

    for (let rank = 0; rank < maxPlaces; rank++) {
      const prize = cleanPayouts[rank];
      const masks = byCount[rank];
      for (let idx = 0; idx < masks.length; idx++) {
        const mask = masks[idx];
        const pMask = prob[mask];
        if (pMask === 0) continue;
        let rem = 0;
        for (let i = 0; i < m; i++) {
          if ((mask & (1 << i)) === 0) rem += s[i];
        }
        if (rem <= 0) continue;
        for (let i = 0; i < m; i++) {
          if ((mask & (1 << i)) !== 0) continue;
          const share = pMask * (s[i] / rem);
          localEv[i] += share * prize;
          if (rank + 1 < maxPlaces) {
            prob[mask | (1 << i)] += share;
          }
        }
      }
    }

    for (let i = 0; i < m; i++) {
      evs[activeIndices[i]] = round2(localEv[i]);
    }
    return { evs, totalChips, totalPool };
  }

  // Deterministic Monte Carlo fallback for >12 active players
  let seed = 0x51f2c3a7;
  const rng = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const TRIALS = 20000;
  const localEv = new Float64Array(m);
  const avail = new Array(m);
  for (let t = 0; t < TRIALS; t++) {
    let rem = totalChips;
    for (let i = 0; i < m; i++) avail[i] = i;
    let len = m;
    for (let rank = 0; rank < maxPlaces; rank++) {
      let pick = rng() * rem;
      let chosenPos = len - 1;
      for (let k = 0; k < len; k++) {
        pick -= s[avail[k]];
        if (pick <= 0) { chosenPos = k; break; }
      }
      const chosen = avail[chosenPos];
      localEv[chosen] += cleanPayouts[rank];
      rem -= s[chosen];
      avail[chosenPos] = avail[len - 1];
      len -= 1;
    }
  }
  for (let i = 0; i < m; i++) {
    evs[activeIndices[i]] = round2(localEv[i] / TRIALS);
  }
  return { evs, totalChips, totalPool };
}

/**
 * Simple proportional chip-chop.
 */
export function calculateChipChop(stacks = [], payouts = []) {
  const cleanStacks = stacks.map((s) => Math.max(0, Number(s) || 0));
  const totalChips = cleanStacks.reduce((s, v) => s + v, 0);
  const totalPool = payouts.slice(0, cleanStacks.length).reduce((s, p) => s + Math.max(0, Number(p) || 0), 0);
  if (totalChips <= 0 || totalPool <= 0) {
    return { values: cleanStacks.map(() => 0), totalChips, totalPool };
  }
  const values = cleanStacks.map((st) => round2((st / totalChips) * totalPool));
  return { values, totalChips, totalPool };
}

function gcd(a, b) {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x;
}

const NORMAL_DENOMS = [
  0.25, 0.5, 1, 2, 2.5, 5, 10, 20, 25, 50, 100, 250, 500,
  1000, 2000, 2500, 5000, 10000, 25000, 50000, 100000,
  250000, 500000, 1000000, 2500000, 5000000,
];

// Less efficient poker denominations avoided unless needed (e.g. for exact blinds or impossible otherwise)
const DISFAVORED_DENOMS = new Set([10, 50, 10000, 50000]);

export const CHIP_COLOR_DEFS = [
  { key: 'white',  label: 'White',  aliases: ['white', 'ivory', 'cream', 'off-white', 'offwhite', 'clear'], bases: [1],        altBases: [100],        swatch: '#f8fafc' },
  { key: 'red',    label: 'Red',    aliases: ['red', 'crimson', 'maroon', 'burgundy', 'scarlet'],           bases: [5],        altBases: [250, 50],    swatch: '#ef4444' },
  { key: 'blue',   label: 'Blue',   aliases: ['blue', 'light blue', 'navy', 'sky', 'cyan', 'royal'],        bases: [10],       altBases: [1, 500],     swatch: '#3b82f6' },
  { key: 'green',  label: 'Green',  aliases: ['green', 'lime', 'emerald', 'mint', 'teal', 'forest'],        bases: [25],       altBases: [250],        swatch: '#22c55e' },
  { key: 'black',  label: 'Black',  aliases: ['black', 'ebony', 'dark', 'onyx'],                            bases: [100],      altBases: [20, 500],    swatch: '#1e293b' },
  { key: 'purple', label: 'Purple', aliases: ['purple', 'violet', 'lavender', 'plum'],                      bases: [500],      altBases: [2500, 50],   swatch: '#a855f7' },
  { key: 'yellow', label: 'Yellow', aliases: ['yellow', 'gold', 'amber', 'canary', 'mustard'],              bases: [1000],     altBases: [20, 5],      swatch: '#eab308' },
  { key: 'orange', label: 'Orange', aliases: ['orange', 'coral', 'peach', 'copper', 'tangerine'],           bases: [1000],     altBases: [500, 50],    swatch: '#f97316' },
  { key: 'pink',   label: 'Pink',   aliases: ['pink', 'magenta', 'rose', 'hot pink', 'fuchsia'],            bases: [2.5],      altBases: [25, 25000],  swatch: '#f472b6' },
  { key: 'gray',   label: 'Gray',   aliases: ['gray', 'grey', 'silver', 'charcoal', 'slate'],               bases: [20],       altBases: [5000, 100],  swatch: '#94a3b8' },
  { key: 'brown',  label: 'Brown',  aliases: ['brown', 'chocolate', 'tan', 'bronze', 'beige'],              bases: [5000],     altBases: [25000, 10],  swatch: '#92400e' },
];

export function matchChipColorDef(rawColor) {
  const clean = String(rawColor || '').trim().toLowerCase();
  if (!clean) return null;
  for (const def of CHIP_COLOR_DEFS) {
    if (def.aliases.includes(clean)) return def;
  }
  for (const def of CHIP_COLOR_DEFS) {
    if (def.aliases.some((a) => clean.includes(a))) return def;
  }
  return null;
}

function blindNeedsDenom(val, sb, bb) {
  const r = round2(val);
  if (sb > 0 && Math.abs(r - sb) < 0.005) return true;
  if (bb > 0 && Math.abs(r - bb) < 0.005) return true;
  return false;
}

function isDisfavoredDenom(val, sb, bb) {
  const r = round2(val);
  if (!DISFAVORED_DENOMS.has(r)) return false;
  if (blindNeedsDenom(r, sb, bb)) return false;
  return true;
}

function buildCandidatesForColor(def, targetStack, sb, bb) {
  const maxUseful = Math.max(targetStack, 1);
  const map = new Map();
  const add = (val, penalty, source) => {
    if (!Number.isFinite(val) || val < 0.25) return;
    if (val > maxUseful * 25 && targetStack > 1) return;
    const key = round2(val);
    const disfavPen = isDisfavoredDenom(key, sb, bb) ? 5.5 : 0;
    const totalPen = penalty + disfavPen;
    const prev = map.get(key);
    if (!prev || totalPen < prev.penalty) {
      map.set(key, { value: key, penalty: totalPen, source });
    }
  };

  if (def) {
    // Primary base denomination and exact x1,000 / x1,000,000 / /1,000 familiarity family
    for (const b of def.bases) {
      add(b, 0, 'standard');
      add(b * 1000, 0.7, 'scaled_1000');
      add(b * 1000000, 1.8, 'scaled_1000000');
      add(b / 1000, 2.0, 'scaled_div_1000');
    }
    // Alternate common casino base denominations for this color
    for (const b of def.altBases) {
      add(b, 3.2, 'alternate');
      add(b * 1000, 4.0, 'alternate_scaled');
    }
  }

  // Fallback clean poker denominations (only if color family isn't practical)
  for (const d of NORMAL_DENOMS) {
    if (d <= maxUseful) {
      add(d, def ? 8.5 : (DISFAVORED_DENOMS.has(d) && !blindNeedsDenom(d, sb, bb) ? 7.5 : 2.0), 'fallback');
    }
  }

  const list = [...map.values()].map((c) => ({
    ...c,
    overPenalty: c.value > targetStack ? 6 : 0,
  }));
  list.sort((a, b) => (a.penalty + a.overPenalty) - (b.penalty + b.overPenalty) || a.value - b.value);
  return list;
}

/**
 * Checks whether an exact amount (e.g. SB or BB) can be formed using the player's
 * chip counts & denominations, returning how many chips are needed (or null if impossible).
 */
function minChipsForAmount(amount, distribution) {
  const amt = round2(amount);
  if (amt <= 0) return 0;
  const usable = distribution
    .filter((d) => d.perPlayer > 0 && d.value > 0 && d.value <= amt + 0.005)
    .sort((a, b) => b.value - a.value);
  if (usable.length === 0) return null;

  const hasDec = [amt, ...usable.map((d) => d.value)].some((v) => Math.abs(v - Math.round(v)) > 1e-6);
  const scale = hasDec ? 100 : 1;
  const t = Math.round(amt * scale);
  const ds = usable.map((d) => Math.round(d.value * scale));
  const caps = usable.map((d) => d.perPlayer);

  if (t > 2000) {
    // Fast greedy check for huge blind amounts
    let rem = t;
    let chips = 0;
    for (let i = 0; i < ds.length && rem > 0; i++) {
      const take = Math.min(caps[i], Math.floor(rem / ds[i]));
      rem -= take * ds[i];
      chips += take;
    }
    return rem === 0 ? chips : null;
  }

  const INF = 1e9;
  const dp = new Float64Array(t + 1).fill(INF);
  dp[0] = 0;
  for (let i = 0; i < ds.length; i++) {
    const v = ds[i];
    const cap = caps[i];
    const next = dp.slice();
    for (let s = 0; s <= t; s++) {
      if (dp[s] >= INF) continue;
      const maxK = Math.min(cap, Math.floor((t - s) / v));
      for (let k = 1; k <= maxK; k++) {
        if (dp[s] + k < next[s + k * v]) next[s + k * v] = dp[s] + k;
      }
    }
    dp.set(next);
  }
  return dp[t] < INF ? dp[t] : null;
}

function quickCanReachTarget(denoms, caps, targetStack) {
  const maxSum = denoms.reduce((s, d, i) => s + d * caps[i], 0);
  if (maxSum + 1e-6 < targetStack) return { reachable: false, shortfall: round2(targetStack - maxSum) };

  const hasDec = [targetStack, ...denoms].some((v) => Math.abs(v - Math.round(v)) > 1e-6);
  const scale = hasDec ? 100 : 1;
  const t = Math.round(targetStack * scale);
  const ds = denoms.map((v) => Math.round(v * scale));
  let g = ds[0];
  for (let i = 1; i < ds.length; i++) g = gcd(g, ds[i]);
  if (g > 0 && t % g !== 0) {
    return { reachable: false, shortfall: round2((t % g) / scale) };
  }
  const unitG = g > 0 ? g : 1;
  const tU = Math.floor(t / unitG);
  const dU = ds.map((v) => Math.round(v / unitG));
  if (tU > 3000) {
    let rem = t;
    const order = ds.map((v, i) => ({ v, cap: caps[i] })).sort((a, b) => b.v - a.v);
    for (const item of order) {
      const take = Math.min(item.cap, Math.floor(rem / item.v));
      rem -= take * item.v;
    }
    return { reachable: rem === 0, shortfall: round2(rem / scale) };
  }
  const reach = new Uint8Array(tU + 1);
  reach[0] = 1;
  for (let i = 0; i < dU.length; i++) {
    const v = dU[i];
    const cap = caps[i];
    if (v <= 0 || cap <= 0) continue;
    const next = reach.slice();
    for (let sum = 0; sum <= tU; sum++) {
      if (!reach[sum]) continue;
      const maxK = Math.min(cap, Math.floor((tU - sum) / v));
      for (let k = 1; k <= maxK; k++) next[sum + k * v] = 1;
    }
    reach.set(next);
  }
  if (reach[tU]) return { reachable: true, shortfall: 0 };
  for (let sum = tU; sum >= 0; sum--) {
    if (reach[sum]) return { reachable: false, shortfall: round2(((tU - sum) * unitG) / scale) };
  }
  return { reachable: false, shortfall: targetStack };
}

function evalBlindPlayability(distribution, sb, bb) {
  const activeDenoms = distribution.filter((d) => d.perPlayer > 0);
  if (sb <= 0 && bb <= 0) {
    return {
      checked: false,
      canPostSb: true,
      canPostBb: true,
      sbChips: 0,
      bbChips: 0,
      activeColors: activeDenoms.length,
    };
  }
  const sbChips = sb > 0 ? minChipsForAmount(sb, distribution) : 0;
  const bbChips = bb > 0 ? minChipsForAmount(bb, distribution) : 0;
  return {
    checked: true,
    canPostSb: sb <= 0 || sbChips !== null,
    canPostBb: bb <= 0 || bbChips !== null,
    sbChips: sbChips ?? null,
    bbChips: bbChips ?? null,
    activeColors: activeDenoms.length,
  };
}

function solveBlankColors({ players, startingStack, density, colorChips, smallBlind = 0, bigBlind = 0 }) {
  const sb = Math.max(0, Number(smallBlind) || 0);
  const bb = Math.max(0, Number(bigBlind) || 0);

  const entries = (colorChips || [])
    .map((row, idx) => {
      const color = String(row?.color || '').trim();
      const count = Math.floor(Number(row?.count) || 0);
      if (!color || count <= 0) return null;
      const def = matchChipColorDef(color);
      return {
        idx,
        color,
        count,
        maxPerPlayer: Math.floor(count / players),
        def,
        swatch: def?.swatch || '#64748b',
        candidates: buildCandidatesForColor(def, startingStack, sb, bb),
      };
    })
    .filter(Boolean);

  if (entries.length === 0) {
    return { error: 'Enter at least one chip color with a positive amount.', distribution: [], totalChipsPerPlayer: 0, achievedStack: 0, exact: false };
  }
  if (entries.every((e) => e.maxPerPlayer <= 0)) {
    return { error: `Not enough chips of any color for ${players} players.`, distribution: [], totalChipsPerPlayer: 0, achievedStack: 0, exact: false };
  }

  const poolSet = [];
  const tryUniform = (mult, sourceLabel) => {
    const used = new Set();
    const assignment = [];
    let pen = 0;
    for (const e of entries) {
      if (!e.def) return;
      const val = round2(e.def.bases[0] * mult);
      if (val < 0.25 || val > startingStack * 25 || used.has(val)) return;
      used.add(val);
      const baseP = mult === 1 ? 0 : mult === 1000 ? 0.7 : 1.8;
      const disfavP = isDisfavoredDenom(val, sb, bb) ? 5.5 : 0;
      assignment.push({ value: val, penalty: baseP + disfavP, source: sourceLabel });
      pen += baseP + disfavP;
    }
    poolSet.push({ assignment, pen, uniform: true });
  };
  tryUniform(1, 'standard');
  tryUniform(1000, 'scaled_1000');
  tryUniform(1000000, 'scaled_1000000');

  // Beam search allowing natural mixed standard + x1,000 sets while keeping unique values
  // and strongly preferring standard/x1,000 & avoiding 10, 50, 10k, 50k.
  const BEAM = 64;
  const maxCandsPerColor = 9;
  let beam = [{ assignment: [], used: new Set(), pen: 0, maxCapSum: 0, hasSmall: false }];
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    const nextBeam = [];
    const cands = e.candidates.slice(0, maxCandsPerColor);
    for (const state of beam) {
      for (const c of cands) {
        if (state.used.has(c.value)) continue;
        const used = new Set(state.used);
        used.add(c.value);
        const sizePen = c.value > startingStack ? 4 : 0;
        const hasSmall = state.hasSmall || (bb > 0 ? c.value <= bb : c.value <= startingStack / 50);
        nextBeam.push({
          assignment: [...state.assignment, c],
          used,
          pen: state.pen + c.penalty + sizePen,
          maxCapSum: state.maxCapSum + c.value * e.maxPerPlayer,
          hasSmall,
        });
      }
    }
    nextBeam.sort((a, b) => {
      if (i === entries.length - 1) {
        const aCan = a.maxCapSum >= startingStack ? 0 : 1;
        const bCan = b.maxCapSum >= startingStack ? 0 : 1;
        if (aCan !== bCan) return aCan - bCan;
      }
      return a.pen - b.pen || b.maxCapSum - a.maxCapSum;
    });
    beam = nextBeam.slice(0, BEAM);
    if (beam.length === 0) break;
  }

  for (const s of beam) {
    poolSet.push({ assignment: s.assignment, pen: s.pen, uniform: false });
  }

  // Ensure a guaranteed feasible fallback from clean poker denominations (avoiding 10/50/10k/50k if possible)
  const cleanNorms = NORMAL_DENOMS
    .filter((d) => d <= startingStack)
    .sort((a, b) => {
      const ad = isDisfavoredDenom(a, sb, bb) ? 1 : 0;
      const bd = isDisfavoredDenom(b, sb, bb) ? 1 : 0;
      if (ad !== bd) return ad - bd;
      return b - a;
    });
  if (cleanNorms.length >= entries.length) {
    const sortedEntries = [...entries].sort((a, b) => a.maxPerPlayer - b.maxPerPlayer);
    const picked = new Array(entries.length);
    const pickedVals = cleanNorms.slice(0, entries.length).sort((a, b) => a - b);
    sortedEntries.forEach((e, idx) => {
      const origIdx = entries.indexOf(e);
      const val = pickedVals[idx];
      picked[origIdx] = {
        value: val,
        penalty: 9 + (isDisfavoredDenom(val, sb, bb) ? 5.5 : 0),
        source: 'fallback',
      };
    });
    poolSet.push({ assignment: picked, pen: entries.length * 9, uniform: false });
  }

  // Dedupe assignments by value signature
  const seenSig = new Set();
  const uniqueAssignments = [];
  for (const cand of poolSet) {
    if (!cand.assignment || cand.assignment.length !== entries.length) continue;
    const sig = cand.assignment.map((x) => x.value).join('|');
    if (seenSig.has(sig)) continue;
    seenSig.add(sig);
    uniqueAssignments.push(cand);
  }

  // Pre-rank so we check the best-looking uniform AND mixed candidates
  uniqueAssignments.sort((a, b) => a.pen - b.pen);
  const toCheck = [];
  const uniformFirst = uniqueAssignments.filter((u) => u.uniform);
  const mixedRest = uniqueAssignments.filter((u) => !u.uniform);
  for (const u of uniformFirst) toCheck.push(u);
  for (const m of mixedRest) {
    if (toCheck.length >= 48) break;
    toCheck.push(m);
  }

  let bestResult = null;
  let bestScore = Infinity;

  for (const cand of toCheck) {
    const denoms = cand.assignment.map((x) => x.value);
    const caps = entries.map((e) => e.maxPerPlayer);
    const check = quickCanReachTarget(denoms, caps, startingStack);
    const usableCount = denoms.filter((d, i) => d <= startingStack && caps[i] > 0).length;
    const sources = cand.assignment.map((x) => x.source);
    const disfavCount = denoms.filter((d) => isDisfavoredDenom(d, sb, bb)).length;
    const allInFamily = sources.every((s) => s === 'standard' || s === 'scaled_1000' || s === 'scaled_1000000' || s === 'scaled_div_1000');

    // Quick feasibility check for blinds before running full DP
    const calc = check.reachable || bestScore >= 1e7
      ? calculateStartingStack({
          mode: 'denominations',
          players,
          startingStack,
          density,
          smallBlind: sb,
          bigBlind: bb,
          denominations: entries.map((e, i) => ({ value: denoms[i], count: e.count })),
        })
      : null;

    if (!calc) continue;

    const isExact = Boolean(calc.exact);
    const sf = Math.abs(calc.shortfall || 0);
    const bp = calc.blindPlayability || evalBlindPlayability(calc.distribution || [], sb, bb);
    const activeColors = (calc.distribution || []).filter((r) => r.perPlayer > 0).length;
    const minAssigned = Math.min(...denoms.filter((_, i) => caps[i] > 0));

    // Penalty for unplayable blind structure
    let blindPen = 0;
    if (sb > 0 && !bp.canPostSb) blindPen += 40000;
    if (bb > 0 && !bp.canPostBb) blindPen += 40000;
    if (sb > 0 && bp.canPostSb && bp.sbChips > 3) blindPen += (bp.sbChips - 3) * 18;
    if (bb > 0 && bp.canPostBb && bp.bbChips > 4) blindPen += (bp.bbChips - 4) * 12;
    // Encourage having a denom matching SB or cleanly small enough for bets; discourage tiny unneeded chips < SB
    if (sb > 0 && denoms.some((d, i) => caps[i] > 0 && Math.abs(d - sb) < 0.005)) {
      blindPen -= 140;
      const unneededSmall = denoms.filter((d, i) => caps[i] > 0 && d < sb - 0.005).length;
      blindPen += unneededSmall * 420;
    }
    if (bb > 0 && denoms.some((d, i) => caps[i] > 0 && Math.abs(d - bb) < 0.005)) blindPen -= 60;
    if (sb <= 0 && bb <= 0) {
      // Without explicit blinds, gently discourage sets whose smallest chip is huge (>2% of stack)
      if (minAssigned > startingStack / 40) blindPen += 400;
      if (minAssigned > startingStack / 10) blindPen += 2000;
    }

    // Playability bonus for usable chips (avoid collapsing a whole set into 1–2 chips)
    const totalChips = calc.totalChipsPerPlayer || 0;
    let playPen = 0;
    if (totalChips <= 2) playPen += 6000;
    else if (totalChips < 6) playPen += 1200;
    else if (totalChips < 10) playPen += 250;

    // Color familiarity & efficiency:
    // - Mixed standard + x1,000 is allowed and encouraged when it keeps more colors usable & avoids 10/50/10k/50k!
    // - Uniform gets only a gentle tie-break bonus so a genuinely playable mixed set beats an unplayable uniform set.
    const familyPen = allInFamily ? 0 : 900;
    const uniformBonus = cand.uniform ? -110 : 0;
    const disfavPen = disfavCount * 650;
    const activeBonus = -activeColors * 140 - usableCount * 55;

    const score =
      (isExact ? 0 : 1e7 + sf * 100)
      + blindPen
      + playPen
      + disfavPen
      + familyPen
      + uniformBonus
      + cand.pen * 90
      + activeBonus;

    if (score < bestScore) {
      bestScore = score;
      bestResult = { cand, calc };
    }
  }

  if (!bestResult) {
    return { error: 'Could not assign denominations for the entered colors.', distribution: [], totalChipsPerPlayer: 0, achievedStack: 0, exact: false };
  }

  const chosenDenoms = bestResult.cand.assignment;
  const calc = bestResult.calc;

  const byValue = new Map();
  entries.forEach((e, i) => {
    byValue.set(round2(chosenDenoms[i].value), {
      color: e.color,
      swatch: e.swatch,
      source: chosenDenoms[i].source,
      baseDenom: e.def?.bases?.[0] ?? null,
    });
  });

  return {
    ...calc,
    distribution: (calc.distribution || []).map((row) => {
      const meta = byValue.get(round2(row.value)) || { color: '', swatch: '#64748b', source: 'fallback', baseDenom: null };
      return {
        ...row,
        color: meta.color,
        swatch: meta.swatch,
        assignmentSource: meta.source,
        baseDenom: meta.baseDenom,
      };
    }),
  };
}

/**
 * Compute a lightweight playable reserve of smaller chips so `fewer` stays genuinely
 * playable (never collapses to 2 giant chips when blinds or small denominations exist).
 */
function buildPlayableReserve(list, caps, rawVals, rawTarget, scale, sb, bb, density) {
  const minCounts = new Array(list.length).fill(0);
  const usableIndices = [];
  for (let i = 0; i < list.length; i++) {
    if (caps[i] > 0 && rawVals[i] <= rawTarget) usableIndices.push(i);
  }
  if (usableIndices.length === 0) return minCounts;

  const sbRaw = Math.round(sb * scale);
  const bbRaw = Math.round(bb * scale);
  const maxReserveBudget = Math.floor(rawTarget * (density === 'fewer' ? 0.25 : 0.4));
  let spent = 0;

  if (bbRaw > 0 || sbRaw > 0) {
    const refSb = sbRaw > 0 ? sbRaw : Math.floor(bbRaw / 2);
    // Find best chip <= refSb that divides refSb cleanly (or smallest usable chip)
    let sbIdx = -1;
    for (let k = usableIndices.length - 1; k >= 0; k--) {
      const idx = usableIndices[k];
      if (rawVals[idx] <= refSb && refSb % rawVals[idx] === 0) {
        sbIdx = idx;
        break;
      }
    }
    if (sbIdx === -1) sbIdx = usableIndices[0];

    const sbChipVal = rawVals[sbIdx];
    const desiredSbChips = Math.max(
      2,
      Math.min(
        density === 'fewer' ? 6 : 10,
        Math.ceil(((bbRaw > 0 ? bbRaw : refSb * 2) * (density === 'fewer' ? 2 : 3)) / sbChipVal)
      )
    );
    const takeSb = Math.min(caps[sbIdx], desiredSbChips, Math.floor((maxReserveBudget - spent) / sbChipVal));
    if (takeSb > 0) {
      minCounts[sbIdx] = takeSb;
      spent += takeSb * sbChipVal;
    }

    // Reserve a few of the next 1–2 playable denominations above sbIdx
    const upLimit = density === 'fewer' ? 2 : 3;
    let addedUp = 0;
    for (const idx of usableIndices) {
      if (idx <= sbIdx || addedUp >= upLimit) continue;
      if (rawVals[idx] > rawTarget / 4) break;
      const want = density === 'fewer' ? 2 : 4;
      const take = Math.min(caps[idx], want, Math.floor((maxReserveBudget - spent) / rawVals[idx]));
      if (take > 0) {
        minCounts[idx] = take;
        spent += take * rawVals[idx];
        addedUp += 1;
      }
    }
  } else if (usableIndices.length >= 2) {
    // No blinds provided: still reserve a practical playable starter so `fewer` isn't 2 chips
    const wantFirst = density === 'fewer' ? 4 : 8;
    const first = usableIndices[0];
    if (rawVals[first] <= rawTarget / 10) {
      const take = Math.min(caps[first], wantFirst, Math.floor((maxReserveBudget - spent) / rawVals[first]));
      if (take > 0) {
        minCounts[first] = take;
        spent += take * rawVals[first];
      }
    }
    if (usableIndices.length >= 3) {
      const second = usableIndices[1];
      if (rawVals[second] <= rawTarget / 6) {
        const wantSecond = density === 'fewer' ? 3 : 6;
        const take = Math.min(caps[second], wantSecond, Math.floor((maxReserveBudget - spent) / rawVals[second]));
        if (take > 0) {
          minCounts[second] = take;
          spent += take * rawVals[second];
        }
      }
    }
  }

  return minCounts;
}

function solveWithDenoms(list, caps, rawVals, rawTarget, targetStack, unitG, density) {
  const tUnit = Math.floor(rawTarget / unitG);
  const dUnits = rawVals.map((v) => Math.round(v / unitG));
  let bestCounts = null;
  let bestAchievedUnit = 0;

  if (tUnit <= 4000) {
    const INF = 1e9;
    const width = tUnit + 1;

    if (density === 'fewer' || density === 'more') {
      const dpChips = new Float64Array(width).fill(density === 'more' ? -INF : INF);
      dpChips[0] = 0;
      const choice = new Int16Array(list.length * width).fill(0);

      for (let i = 0; i < list.length; i++) {
        const val = dUnits[i];
        const cap = caps[i];
        if (val <= 0 || cap <= 0) continue;
        const next = dpChips.slice();
        for (let sum = 0; sum <= tUnit; sum++) {
          const cur = dpChips[sum];
          if (density === 'fewer' ? cur >= INF : cur <= -INF) continue;
          const maxK = Math.min(cap, Math.floor((tUnit - sum) / val));
          for (let k = 1; k <= maxK; k++) {
            const ns = sum + k * val;
            const cand = cur + k;
            if (density === 'fewer' ? cand < next[ns] : cand > next[ns]) {
              next[ns] = cand;
              choice[i * width + ns] = k;
            }
          }
        }
        dpChips.set(next);
      }
      for (let sum = tUnit; sum >= 0; sum--) {
        if (density === 'fewer' ? dpChips[sum] < INF : dpChips[sum] > -INF) {
          bestAchievedUnit = sum;
          break;
        }
      }
      bestCounts = new Array(list.length).fill(0);
      let rem = bestAchievedUnit;
      for (let i = list.length - 1; i >= 0; i--) {
        const k = choice[i * width + rem];
        bestCounts[i] = k;
        rem -= k * dUnits[i];
      }
    } else {
      const dpMin = new Float64Array(width).fill(INF);
      const dpMax = new Float64Array(width).fill(-INF);
      dpMin[0] = 0;
      dpMax[0] = 0;
      for (let i = 0; i < list.length; i++) {
        const val = dUnits[i];
        const cap = caps[i];
        if (val <= 0 || cap <= 0) continue;
        const nMin = dpMin.slice();
        const nMax = dpMax.slice();
        for (let sum = 0; sum <= tUnit; sum++) {
          if (dpMin[sum] >= INF) continue;
          const maxK = Math.min(cap, Math.floor((tUnit - sum) / val));
          for (let k = 1; k <= maxK; k++) {
            const ns = sum + k * val;
            if (dpMin[sum] + k < nMin[ns]) nMin[ns] = dpMin[sum] + k;
            if (dpMax[sum] + k > nMax[ns]) nMax[ns] = dpMax[sum] + k;
          }
        }
        dpMin.set(nMin);
        dpMax.set(nMax);
      }
      for (let sum = tUnit; sum >= 0; sum--) {
        if (dpMin[sum] < INF) { bestAchievedUnit = sum; break; }
      }
      const loC = dpMin[bestAchievedUnit];
      const hiC = dpMax[bestAchievedUnit];
      const idealChips = Math.max(loC, Math.min(hiC, Math.round((loC + hiC) / 2)));
      const usableDenoms = list.filter((_, idx) => dUnits[idx] > 0 && dUnits[idx] <= bestAchievedUnit && caps[idx] > 0).length;
      const denomTargetBase = Math.max(1, Math.round(idealChips / Math.max(1, usableDenoms)));
      const maxC = Math.max(0, Math.min(200, Math.floor(hiC)));

      if ((bestAchievedUnit + 1) * (maxC + 1) <= 150000 && hiC <= 200) {
        const cWidth = maxC + 1;
        const bWidth = bestAchievedUnit + 1;
        const totalStates = bWidth * cWidth;
        const dp2 = new Float64Array(totalStates).fill(INF);
        dp2[0] = 0;
        const ch2 = new Int16Array(list.length * totalStates).fill(0);

        for (let i = 0; i < list.length; i++) {
          const val = dUnits[i];
          const cap = caps[i];
          if (val <= 0 || cap <= 0 || val > bestAchievedUnit) continue;
          const dTarget = Math.min(cap, denomTargetBase);
          const next2 = new Float64Array(totalStates).fill(INF);
          for (let sum = 0; sum <= bestAchievedUnit; sum++) {
            const rowOff = sum * cWidth;
            for (let c = 0; c <= maxC; c++) {
              const cur = dp2[rowOff + c];
              if (cur >= INF) continue;
              if (cur < next2[rowOff + c]) {
                next2[rowOff + c] = cur;
                ch2[i * totalStates + rowOff + c] = 0;
              }
              const maxK = Math.min(cap, Math.floor((bestAchievedUnit - sum) / val), maxC - c);
              for (let k = 1; k <= maxK; k++) {
                const idxN = (sum + k * val) * cWidth + (c + k);
                const spreadBonus = k >= 2 ? 2.5 : 1.0;
                const sc = cur + Math.abs(k - dTarget) * 0.35 - spreadBonus;
                if (sc < next2[idxN]) {
                  next2[idxN] = sc;
                  ch2[i * totalStates + idxN] = k;
                }
              }
            }
          }
          dp2.set(next2);
        }

        let bestC = -1;
        let bestFinal = INF;
        const finalOff = bestAchievedUnit * cWidth;
        for (let c = 0; c <= maxC; c++) {
          const sc = dp2[finalOff + c];
          if (sc >= INF) continue;
          const totalScore = sc + Math.abs(c - idealChips) * 1.5;
          if (totalScore < bestFinal) {
            bestFinal = totalScore;
            bestC = c;
          }
        }
        if (bestC >= 0) {
          bestCounts = new Array(list.length).fill(0);
          let remS = bestAchievedUnit;
          let remC = bestC;
          for (let i = list.length - 1; i >= 0; i--) {
            const k = ch2[i * totalStates + remS * cWidth + remC];
            bestCounts[i] = k;
            remS -= k * dUnits[i];
            remC -= k;
          }
        }
      } else {
        const dpScore = new Float64Array(width).fill(INF);
        const dpCnt = new Float64Array(width).fill(0);
        dpScore[0] = 0;
        const bChoice = new Int16Array(list.length * width).fill(0);
        for (let i = 0; i < list.length; i++) {
          const val = dUnits[i];
          const cap = caps[i];
          if (val <= 0 || cap <= 0) continue;
          const isLast = i === list.length - 1;
          const nScore = new Float64Array(width).fill(INF);
          const nCnt = new Float64Array(width).fill(0);
          const denomTarget = Math.min(cap, denomTargetBase);
          for (let sum = 0; sum <= tUnit; sum++) {
            if (dpScore[sum] >= INF) continue;
            {
              const totalC0 = dpCnt[sum];
              const sc0 = dpScore[sum] + (isLast ? Math.abs(totalC0 - idealChips) * 1.5 : 0);
              if (sc0 < nScore[sum]) {
                nScore[sum] = sc0;
                nCnt[sum] = totalC0;
                bChoice[i * width + sum] = 0;
              }
            }
            const maxK = Math.min(cap, Math.floor((tUnit - sum) / val));
            for (let k = 1; k <= maxK; k++) {
              const ns = sum + k * val;
              const totalC = dpCnt[sum] + k;
              const spreadBonus = k >= 2 ? 2.5 : 1.0;
              const denomPenalty = Math.abs(k - denomTarget) * 0.35;
              const finalPenalty = isLast ? Math.abs(totalC - idealChips) * 1.5 : 0;
              const sc = dpScore[sum] + denomPenalty + finalPenalty - spreadBonus;
              if (sc < nScore[ns]) {
                nScore[ns] = sc;
                nCnt[ns] = totalC;
                bChoice[i * width + ns] = k;
              }
            }
          }
          dpScore.set(nScore);
          dpCnt.set(nCnt);
        }
        if (dpScore[bestAchievedUnit] < INF) {
          bestCounts = new Array(list.length).fill(0);
          let rem = bestAchievedUnit;
          for (let i = list.length - 1; i >= 0; i--) {
            const k = bChoice[i * width + rem];
            bestCounts[i] = k;
            rem -= k * dUnits[i];
          }
        }
      }
    }
  }

  if (!bestCounts) {
    bestCounts = new Array(list.length).fill(0);
    const fillLargestFirst = (counts, rem) => {
      for (let i = list.length - 1; i >= 0 && rem > 0; i--) {
        const extra = Math.min(caps[i] - counts[i], Math.floor(rem / rawVals[i]));
        counts[i] += extra;
        rem -= extra * rawVals[i];
      }
      return rem;
    };
    let rem = rawTarget;
    if (density === 'more') {
      for (let i = 0; i < list.length && rem > 0; i++) {
        const take = Math.min(caps[i], Math.floor(rem / rawVals[i]));
        bestCounts[i] = take;
        rem -= take * rawVals[i];
      }
      if (rem > 0) {
        const alt = new Array(list.length).fill(0);
        const altRem = fillLargestFirst(alt, rawTarget);
        if (altRem < rem) bestCounts = alt;
      }
    } else if (density === 'balanced') {
      for (let i = 0; i < list.length && rem > 0; i++) {
        const share = i === list.length - 1 ? caps[i] : Math.min(caps[i], i === 0 ? 10 : i === 1 ? 8 : 6);
        const take = Math.min(share, Math.floor(rem / rawVals[i]));
        bestCounts[i] = take;
        rem -= take * rawVals[i];
      }
      rem = fillLargestFirst(bestCounts, rem);
      // If a small remainder is stranded, try slightly increasing lower-denom starter shares before jumping to largest-first.
      if (rem > 0) {
        const altLower = new Array(list.length).fill(0);
        let r2 = rawTarget;
        for (let i = list.length - 1; i >= 0 && r2 > 0; i--) {
          const leave = i === 0 ? Math.min(caps[0], 10) : 0;
          const avail = Math.max(0, caps[i] - (i === 0 ? leave : 0));
          const take = Math.min(avail, Math.floor(r2 / rawVals[i]));
          altLower[i] = take;
          r2 -= take * rawVals[i];
        }
        // Top off with smallest denom if possible
        for (let i = 0; i < list.length && r2 > 0; i++) {
          const extra = Math.min(caps[i] - altLower[i], Math.floor(r2 / rawVals[i]));
          altLower[i] += extra;
          r2 -= extra * rawVals[i];
        }
        if (r2 === 0) {
          bestCounts = altLower;
          rem = 0;
        }
      }
      // Also try seeding a clean set of lower chips (e.g. 5 of lowest, 4 of next) and filling remainder exactly
      if (rem > 0) {
        for (const seedLowest of [5, 10, 15, 0]) {
          const alt = new Array(list.length).fill(0);
          let r3 = rawTarget;
          if (seedLowest > 0 && caps[0] >= seedLowest && seedLowest * rawVals[0] <= r3) {
            alt[0] = seedLowest;
            r3 -= seedLowest * rawVals[0];
          }
          for (let i = list.length - 1; i >= 0 && r3 > 0; i--) {
            const extra = Math.min(caps[i] - alt[i], Math.floor(r3 / rawVals[i]));
            alt[i] += extra;
            r3 -= extra * rawVals[i];
          }
          if (r3 === 0) {
            bestCounts = alt;
            rem = 0;
            break;
          }
        }
      }
      if (rem > 0) {
        const alt = new Array(list.length).fill(0);
        const altRem = fillLargestFirst(alt, rawTarget);
        if (altRem < rem) bestCounts = alt;
      }
    } else {
      fillLargestFirst(bestCounts, rem);
    }
  }

  const achievedRaw = bestCounts.reduce((s, c, i) => s + c * rawVals[i], 0);
  return {
    counts: bestCounts,
    exact: Math.abs(achievedRaw - rawTarget) < 0.005,
    achievedRaw,
    targetStack,
  };
}

/**
 * Calculate per-player starting chip distribution.
 */
export function calculateStartingStack({
  mode = 'denominations',
  players = 6,
  startingStack = 10000,
  density = 'balanced',
  smallBlind = 0,
  bigBlind = 0,
  denominations = [],
  colorChips = [],
} = {}) {
  const p = Math.floor(Number(players));
  const targetStack = Number(startingStack);
  const sb = Math.max(0, Number(smallBlind) || 0);
  const bb = Math.max(0, Number(bigBlind) || 0);

  if (!Number.isFinite(p) || p < 2) {
    return { error: 'Number of players must be at least 2.', distribution: [], totalChipsPerPlayer: 0, achievedStack: 0, exact: false };
  }
  if (!Number.isFinite(targetStack) || targetStack <= 0) {
    return { error: 'Desired starting stack must be positive.', distribution: [], totalChipsPerPlayer: 0, achievedStack: 0, exact: false };
  }

  if (mode === 'blank') {
    return solveBlankColors({ players: p, startingStack: targetStack, density, colorChips, smallBlind: sb, bigBlind: bb });
  }

  const merged = new Map();
  for (const row of denominations || []) {
    const val = Number(row?.value);
    const cnt = Math.floor(Number(row?.count) || 0);
    if (!Number.isFinite(val) || val <= 0) continue;
    const key = round2(val);
    merged.set(key, (merged.get(key) || 0) + Math.max(0, cnt));
  }
  const list = Array.from(merged.entries())
    .map(([value, available]) => ({ value, available, maxPerPlayer: Math.floor(available / p) }))
    .sort((a, b) => a.value - b.value);

  if (list.length === 0) {
    return { error: 'Enter at least one denomination greater than 0.', distribution: [], totalChipsPerPlayer: 0, achievedStack: 0, exact: false };
  }

  const hasDecimal = [targetStack, sb, bb, ...list.map((d) => d.value)].some((v) => v > 0 && Math.abs(v - Math.round(v)) > 1e-6);
  const scale = hasDecimal ? 100 : 1;
  const rawTarget = Math.round(targetStack * scale);
  const rawVals = list.map((d) => Math.round(d.value * scale));
  let g = rawVals[0];
  for (let i = 1; i < rawVals.length; i++) g = gcd(g, rawVals[i]);
  const divisibleExact = g > 0 && rawTarget % g === 0;
  const unitG = divisibleExact ? g : 1;
  const caps = list.map((d) => d.maxPerPlayer);

  // First try keeping a playable reserve of smaller chips so `fewer` stays genuinely usable.
  let bestCounts = null;
  if (density === 'fewer' || density === 'balanced') {
    const reserve = buildPlayableReserve(list, caps, rawVals, rawTarget, scale, sb, bb, density);
    const reservedRaw = reserve.reduce((s, c, i) => s + c * rawVals[i], 0);
    const hasReserve = reserve.some((c) => c > 0);
    if (hasReserve && reservedRaw <= rawTarget) {
      const remCaps = caps.map((c, i) => Math.max(0, c - reserve[i]));
      const remRaw = rawTarget - reservedRaw;
      const remDiv = g > 0 && remRaw % g === 0 ? g : 1;
      const solvedRem = solveWithDenoms(list, remCaps, rawVals, remRaw, remRaw / scale, remDiv, density);
      if (solvedRem.exact) {
        bestCounts = reserve.map((r, i) => r + (solvedRem.counts[i] || 0));
      }
    }
  }

  // Fallback without reserve if reserve prevented exact match (or for `more` mode)
  if (!bestCounts) {
    const solved = solveWithDenoms(list, caps, rawVals, rawTarget, targetStack, unitG, density);
    bestCounts = solved.counts;
  }

  const distribution = list.map((d, i) => {
    const perPlayer = bestCounts[i] || 0;
    const totalNeeded = perPlayer * p;
    return {
      value: d.value,
      perPlayer,
      totalNeeded,
      available: d.available,
      leftover: d.available - totalNeeded,
    };
  });
  const achieved = round2(distribution.reduce((s, r) => s + r.value * r.perPlayer, 0));
  const totalChipsPerPlayer = distribution.reduce((s, r) => s + r.perPlayer, 0);
  const blindPlayability = evalBlindPlayability(distribution, sb, bb);

  return {
    error: null,
    exact: Math.abs(achieved - targetStack) < 0.005,
    achievedStack: achieved,
    shortfall: round2(targetStack - achieved),
    totalChipsPerPlayer,
    stackInBb: bb > 0 ? round2(achieved / bb) : null,
    blindPlayability,
    distribution,
  };
}

/**
 * Exact Pot Odds, Outs, EV, and Implied Odds calculator.
 */
export function calculatePotOdds({
  pot = 100,
  betToCall = 50,
  outs = 9,
  street = 'flop_river', // 'flop_turn' | 'turn_river' | 'flop_river'
  knownCards = 0, // optional override (e.g. 5 on flop, 6 on turn)
}) {
  const p = Math.max(0, Number(pot) || 0);
  const c = Math.max(0, Number(betToCall) || 0);
  const o = Math.max(0, Math.min(47, Math.floor(Number(outs) || 0)));

  const totalAfterCall = p + c;
  const requiredEquity = c > 0 && totalAfterCall > 0 ? (c / totalAfterCall) * 100 : 0;
  const ratio = c > 0 ? p / c : 0;

  const unseen1 = knownCards > 0 ? Math.max(1, 52 - knownCards) : street === 'turn_river' ? 46 : 47;
  let equity = 0;
  let ruleEstimate = 0;

  if (street === 'flop_river') {
    const miss1 = Math.max(0, unseen1 - o) / unseen1;
    const miss2 = Math.max(0, unseen1 - 1 - o) / Math.max(1, unseen1 - 1);
    equity = (1 - miss1 * miss2) * 100;
    ruleEstimate = Math.min(100, o * 4);
  } else {
    equity = (Math.min(unseen1, o) / unseen1) * 100;
    ruleEstimate = Math.min(100, o * 2);
  }

  const eqFrac = equity / 100;
  const ev = eqFrac * totalAfterCall - c;
  // Break-even implied pot addition: eqFrac * (p + c + x) = c => x = (c / eqFrac) - (p + c)
  const impliedNeeded = eqFrac > 0 ? Math.max(0, c / eqFrac - totalAfterCall) : null;

  return {
    pot: p,
    betToCall: c,
    outs: o,
    totalPotIfCall: round2(totalAfterCall),
    requiredEquity: round2(requiredEquity),
    oddsRatio: round2(ratio),
    exactEquity: round2(equity),
    ruleEstimate: round2(ruleEstimate),
    ev: round2(ev),
    profitable: ev >= -0.004,
    impliedNeeded: impliedNeeded !== null ? round2(impliedNeeded) : null,
  };
}

/**
 * SPR, Effective Stack Depth (BB / M-ratio), and Geometric Bet Sizing across 1–3 streets.
 */
export function calculateSprAndSizing({
  effectiveStack = 200,
  pot = 20,
  smallBlind = 1,
  bigBlind = 2,
  ante = 0,
  anteType = 'bb', // 'bb' | 'perPlayer'
  players = 6,
}) {
  const stack = Math.max(0, Number(effectiveStack) || 0);
  const p = Math.max(0, Number(pot) || 0);
  const sb = Math.max(0, Number(smallBlind) || 0);
  const bb = Math.max(0, Number(bigBlind) || 0);
  const a = Math.max(0, Number(ante) || 0);
  const n = Math.max(2, Math.floor(Number(players) || 2));

  const spr = p > 0 ? stack / p : 0;
  const bbDepth = bb > 0 ? stack / bb : 0;
  const orbitCost = sb + bb + (anteType === 'bb' ? a : a * n);
  const mRatio = orbitCost > 0 ? stack / orbitCost : 0;

  let mZone = 'Green';
  if (mRatio > 0 && mRatio < 5) mZone = 'Red';
  else if (mRatio >= 5 && mRatio < 10) mZone = 'Orange';
  else if (mRatio >= 10 && mRatio < 20) mZone = 'Yellow';

  let sprZone = 'Deep';
  if (spr <= 3) sprZone = 'Committed / Short';
  else if (spr <= 6) sprZone = 'Medium';
  else if (spr <= 13) sprZone = 'Standard';

  const geometricPlan = (streets) => {
    if (p <= 0 || stack <= 0) return { fraction: 0, pct: 0, rows: [] };
    const f = (Math.pow(1 + 2 * spr, 1 / streets) - 1) / 2;
    const rows = [];
    let curPot = p;
    let curStack = stack;
    const labels = streets === 1 ? ['River'] : streets === 2 ? ['Turn', 'River'] : ['Flop', 'Turn', 'River'];
    for (let i = 0; i < streets; i++) {
      const bet = i === streets - 1 ? curStack : Math.min(curStack, curPot * f);
      const nextPot = curPot + bet * 2;
      curStack = Math.max(0, curStack - bet);
      rows.push({
        street: labels[i],
        potBefore: round2(curPot),
        betSize: round2(bet),
        potAfter: round2(nextPot),
        stackLeft: round2(curStack),
        sprAfter: nextPot > 0 ? round2(curStack / nextPot) : 0,
      });
      curPot = nextPot;
    }
    return { fraction: f, pct: round2(f * 100), rows };
  };

  return {
    effectiveStack: stack,
    pot: p,
    spr: round2(spr),
    sprZone,
    bbDepth: round2(bbDepth),
    mRatio: round2(mRatio),
    mZone,
    orbitCost: round2(orbitCost),
    plans: {
      1: geometricPlan(1),
      2: geometricPlan(2),
      3: geometricPlan(3),
    },
  };
}

// Clean poker blind values (classic tournament levels including 50, 10k, 50k).
const CLEAN_BLIND_SEQUENCE = [
  1, 2, 3, 5, 10, 15, 20, 25, 50, 75, 100, 125, 150, 200, 250, 300, 400,
  500, 600, 800, 1000, 1200, 1500, 2000, 2500, 3000, 4000, 5000, 6000, 8000,
  10000, 12000, 15000, 20000, 25000, 30000, 40000, 50000, 60000, 80000,
  100000, 125000, 150000, 200000, 250000, 300000, 400000, 500000, 1000000,
];

function snapCleanBlind(val) {
  if (val <= 0) return 1;
  let best = CLEAN_BLIND_SEQUENCE[0];
  let bestErr = Infinity;
  for (const cand of CLEAN_BLIND_SEQUENCE) {
    const rel = Math.abs(Math.log(cand / val));
    if (rel < bestErr) {
      bestErr = rel;
      best = cand;
    }
  }
  return best;
}

/**
 * Generates a smooth, playable tournament blind structure paced to `deep`, `balanced`, or `turbo`.
 */
export function generateBlindStructure({
  startingStack = 10000,
  players = 9,
  targetMinutes = 180,
  levelMinutes = 15,
  startSb = 25,
  startBb = 50,
  pace = 'balanced', // 'deep' | 'balanced' | 'turbo'
  hasBbAnte = true,
  breakEveryLevels = 4,
  breakMinutes = 10,
}) {
  const stack = Math.max(1, Number(startingStack) || 10000);
  const n = Math.max(2, Math.floor(Number(players) || 9));
  const totalMins = Math.max(30, Number(targetMinutes) || 180);
  const lvlMins = Math.max(5, Number(levelMinutes) || 15);
  const brkEvery = Math.max(0, Math.floor(Number(breakEveryLevels) || 0));
  const brkMins = Math.max(0, Number(breakMinutes) || 0);
  const sb0 = Math.max(1, Number(startSb) || 25);
  const bb0 = Math.max(sb0, Number(startBb) || sb0 * 2);

  const totalChips = stack * n;
  const targetEndBb = Math.max(bb0 * 2, totalChips / 16);

  let approxLevels = Math.max(4, Math.floor(totalMins / lvlMins));
  if (brkEvery > 0 && brkMins > 0) {
    approxLevels = Math.max(4, Math.floor((totalMins * brkEvery) / (lvlMins * brkEvery + brkMins)));
  }

  const baseRatio = Math.pow(targetEndBb / bb0, 1 / Math.max(1, approxLevels - 1));
  let ratioPerLevel;
  let maxLevels;
  let minStopLevels;
  if (pace === 'deep') {
    ratioPerLevel = Math.max(1.2, Math.min(1.42, Math.pow(baseRatio, 0.72)));
    maxLevels = Math.min(36, Math.round(approxLevels * 1.65) + 4);
    minStopLevels = approxLevels + 2;
  } else if (pace === 'turbo') {
    ratioPerLevel = Math.max(1.5, Math.min(2.05, Math.pow(baseRatio, 1.32)));
    maxLevels = Math.max(6, Math.round(approxLevels * 0.9) + 2);
    minStopLevels = Math.max(4, Math.floor(approxLevels * 0.55));
  } else {
    ratioPerLevel = Math.max(1.28, Math.min(1.65, baseRatio));
    maxLevels = approxLevels + 3;
    minStopLevels = Math.max(4, approxLevels - 1);
  }

  const rows = [];
  let elapsed = 0;
  let curSb = sb0;
  let curBb = bb0;

  for (let lvl = 1; lvl <= maxLevels; lvl++) {
    if (lvl > 1) {
      let nextBb = snapCleanBlind(curBb * ratioPerLevel);
      if (nextBb <= curBb) {
        const idx = CLEAN_BLIND_SEQUENCE.findIndex((v) => v > curBb);
        nextBb = idx >= 0 ? CLEAN_BLIND_SEQUENCE[idx] : curBb * 2;
      }
      let nextSb = Math.round(nextBb / 2);
      if (nextSb >= nextBb) nextSb = Math.max(1, Math.floor(nextBb / 2));
      if (nextBb === 75) nextSb = 50;
      else if (nextBb === 125) nextSb = 75;
      else if (nextBb === 250) nextSb = 125;
      curSb = nextSb;
      curBb = nextBb;
    }

    const ante = hasBbAnte && lvl >= 2 ? curBb : 0;
    const avgBb = curBb > 0 ? round2((totalChips / Math.max(2, Math.ceil(n / (lvl > approxLevels ? 2 : 1)))) / curBb) : 0;

    rows.push({
      type: 'level',
      level: lvl,
      sb: curSb,
      bb: curBb,
      ante,
      minutes: lvlMins,
      startMin: elapsed,
      endMin: elapsed + lvlMins,
      totalBbInPlay: round2(totalChips / curBb),
      startStackBb: round2(stack / curBb),
      estAvgBb: avgBb,
    });
    elapsed += lvlMins;

    if (curBb >= targetEndBb && lvl >= minStopLevels) break;

    if (brkEvery > 0 && brkMins > 0 && lvl % brkEvery === 0) {
      rows.push({
        type: 'break',
        label: 'Break',
        minutes: brkMins,
        startMin: elapsed,
        endMin: elapsed + brkMins,
      });
      elapsed += brkMins;
    }
  }

  return {
    rows,
    totalChips,
    totalMinutes: elapsed,
    levelCount: rows.filter((r) => r.type === 'level').length,
    avgMultiplier: round2(ratioPerLevel),
    startingBbDepth: round2(stack / bb0),
    pace,
  };
}

/**
 * Cash Game Settlement calculator using minimum-transfer greedy matching.
 */
export function calculateSettlement(players = []) {
  const clean = (players || [])
    .map((p, i) => {
      const name = String(p?.name || '').trim() || `Player ${i + 1}`;
      const buyIn = Math.max(0, Number(p?.buyIn) || 0);
      const cashOut = Math.max(0, Number(p?.cashOut) || 0);
      return { name, buyIn: round2(buyIn), cashOut: round2(cashOut), net: round2(cashOut - buyIn) };
    })
    .filter((p) => p.buyIn > 0 || p.cashOut > 0);

  const totalBuyIn = round2(clean.reduce((s, p) => s + p.buyIn, 0));
  const totalCashOut = round2(clean.reduce((s, p) => s + p.cashOut, 0));
  const discrepancy = round2(totalCashOut - totalBuyIn);

  const debtors = clean
    .filter((p) => p.net < -0.004)
    .map((p) => ({ name: p.name, rem: -p.net }))
    .sort((a, b) => b.rem - a.rem);
  const creditors = clean
    .filter((p) => p.net > 0.004)
    .map((p) => ({ name: p.name, rem: p.net }))
    .sort((a, b) => b.rem - a.rem);

  const transfers = [];
  let di = 0;
  let ci = 0;
  while (di < debtors.length && ci < creditors.length) {
    const pay = round2(Math.min(debtors[di].rem, creditors[ci].rem));
    if (pay >= 0.01) {
      transfers.push({ from: debtors[di].name, to: creditors[ci].name, amount: pay });
    }
    debtors[di].rem = round2(debtors[di].rem - pay);
    creditors[ci].rem = round2(creditors[ci].rem - pay);
    if (debtors[di].rem < 0.005) di += 1;
    if (creditors[ci].rem < 0.005) ci += 1;
  }

  return {
    players: clean,
    totalBuyIn,
    totalCashOut,
    discrepancy,
    balanced: Math.abs(discrepancy) < 0.01,
    transfers,
  };
}

/**
 * EV, Fold Equity, Bluff Break-Even, and Minimum Defense Frequency (MDF).
 */
export function calculateEvAndMdf({
  pot = 100,
  heroBet = 75,
  villainCall = 75,
  foldEquityPct = 40,
  equityWhenCalledPct = 28,
}) {
  const p = Math.max(0, Number(pot) || 0);
  const risk = Math.max(0, Number(heroBet) || 0);
  const vCall = villainCall === '' || villainCall === null || villainCall === undefined ? risk : Math.max(0, Number(villainCall) || 0);
  const fe = Math.max(0, Math.min(100, Number(foldEquityPct) || 0)) / 100;
  const eq = Math.max(0, Math.min(100, Number(equityWhenCalledPct) || 0)) / 100;

  const finalPotWhenCalled = p + risk + vCall;
  const evWhenCalled = eq * finalPotWhenCalled - risk;
  const ev = fe * p + (1 - fe) * evWhenCalled;

  // Pure bluff break-even fold equity (when equityWhenCalled = 0)
  const pureBluffFoldEq = p + risk > 0 ? (risk / (p + risk)) * 100 : 0;
  // Minimum Defense Frequency for villain facing `risk` into `p`
  const mdf = p + risk > 0 ? (p / (p + risk)) * 100 : 100;
  // Required equity for villain to call
  const villainReqEq = p + risk + vCall > 0 ? (vCall / (p + risk + vCall)) * 100 : 0;

  // Break-even fold equity given hero's current equityWhenCalled
  const denom = p - evWhenCalled;
  let breakevenFoldEq = null;
  if (evWhenCalled >= 0) {
    breakevenFoldEq = 0;
  } else if (denom > 0) {
    breakevenFoldEq = Math.min(100, Math.max(0, (-evWhenCalled / denom) * 100));
  }

  const sizingPresets = [25, 33, 50, 66, 75, 100, 150].map((pct) => {
    const bet = p * (pct / 100);
    const beFold = p + bet > 0 ? (bet / (p + bet)) * 100 : 0;
    const presetMdf = p + bet > 0 ? (p / (p + bet)) * 100 : 100;
    const vReq = p + bet * 2 > 0 ? (bet / (p + bet * 2)) * 100 : 0;
    return {
      pct,
      bet: round2(bet),
      breakevenFoldEq: round2(beFold),
      mdf: round2(presetMdf),
      villainReqEq: round2(vReq),
    };
  });

  return {
    pot: p,
    heroBet: risk,
    villainCall: vCall,
    finalPotWhenCalled: round2(finalPotWhenCalled),
    ev: round2(ev),
    evWhenCalled: round2(evWhenCalled),
    profitable: ev >= -0.004,
    pureBluffFoldEq: round2(pureBluffFoldEq),
    breakevenFoldEq: breakevenFoldEq !== null ? round2(breakevenFoldEq) : null,
    mdf: round2(mdf),
    villainReqEq: round2(villainReqEq),
    sizingPresets,
  };
}

/**
 * Multi-way all-in side pot builder with per-pot eligibility and optional winner payout split.
 */
export function calculateSidePots(players = []) {
  const clean = (players || [])
    .map((p, idx) => ({
      id: p?.id || `sp_${idx}`,
      name: String(p?.name || '').trim() || `Player ${idx + 1}`,
      committed: Math.max(0, round2(Number(p?.committed) || 0)),
      folded: Boolean(p?.folded),
    }))
    .filter((p) => p.committed > 0);

  const totalPot = round2(clean.reduce((s, p) => s + p.committed, 0));
  if (clean.length === 0 || totalPot <= 0) {
    return { pots: [], totalPot: 0, players: clean };
  }

  const uniqueLevels = Array.from(
    new Set(clean.filter((p) => !p.folded).map((p) => p.committed))
  ).sort((a, b) => a - b);

  // If everyone folded or max committed comes from a folded player, cap cleanly at all committed levels
  const maxActive = uniqueLevels.length > 0 ? uniqueLevels[uniqueLevels.length - 1] : 0;
  const levels = [...uniqueLevels];
  const maxCommitted = Math.max(...clean.map((p) => p.committed));
  if (maxCommitted > maxActive) {
    levels.push(maxCommitted);
  }

  const pots = [];
  let prev = 0;
  for (const level of levels) {
    const slice = round2(level - prev);
    if (slice <= 0) continue;
    let amount = 0;
    const eligible = [];
    for (const p of clean) {
      const contrib = Math.max(0, Math.min(p.committed, level) - prev);
      amount += contrib;
      if (!p.folded && p.committed >= level) {
        eligible.push(p.name);
      }
    }
    amount = round2(amount);
    if (amount <= 0) continue;
    // Dead money slice from folded player above max active bet gets returned to the sole top bettor (or uncalled)
    const isUncalled = eligible.length === 1;
    pots.push({
      id: `pot_${pots.length}`,
      label: pots.length === 0 ? 'Main Pot' : isUncalled ? 'Uncalled / Returned' : `Side Pot ${pots.length}`,
      capPerPlayer: level,
      amount,
      eligible,
      isUncalled,
    });
    prev = level;
  }

  return { pots, totalPot, players: clean };
}

/**
 * Cash Game Risk of Ruin / Bankroll sizing + Tournament bankroll & variance estimate.
 */
export function calculateBankrollAndRor({
  mode = 'cash', // 'cash' | 'tournament'
  bbValue = 2,
  winrateBb100 = 6,
  stdDevBb100 = 85,
  bankroll = 6000,
  buyInBb = 100,
  handsPerHour = 30,
  sampleHands = 10000,
  tourneyBuyIn = 50,
  tourneyRoiPct = 15,
}) {
  if (mode === 'tournament') {
    const bi = Math.max(0.01, Number(tourneyBuyIn) || 50);
    const br = Math.max(0, Number(bankroll) || 0);
    const roi = Number(tourneyRoiPct) || 0;
    const buyIns = br / bi;
    const evPerTourney = bi * (roi / 100);
    let recommendedBi = 100;
    if (roi >= 30) recommendedBi = 50;
    else if (roi >= 20) recommendedBi = 75;
    else if (roi >= 10) recommendedBi = 100;
    else if (roi > 0) recommendedBi = 150;
    else recommendedBi = 0;

    return {
      mode: 'tournament',
      buyIns: round2(buyIns),
      evPerTourney: round2(evPerTourney),
      recommendedBuyIns: recommendedBi,
      recommendedBankroll: round2(recommendedBi * bi),
      health: roi <= 0 ? 'Losing / break-even ROI' : buyIns >= recommendedBi ? 'Well rolled' : buyIns >= recommendedBi * 0.6 ? 'Moderate risk' : 'Under-rolled',
    };
  }

  const bbVal = Math.max(0.01, Number(bbValue) || 1);
  const wr = Number(winrateBb100) || 0; // per 100 hands
  const sd = Math.max(1, Number(stdDevBb100) || 85); // per 100 hands
  const brDollars = Math.max(0, Number(bankroll) || 0);
  const brBb = brDollars / bbVal;
  const biBb = Math.max(1, Number(buyInBb) || 100);
  const buyIns = brBb / biBb;
  const hph = Math.max(1, Number(handsPerHour) || 30);
  const hands = Math.max(100, Number(sampleHands) || 10000);

  // Classic Gaussian approximation: RoR = exp(-2 * mu * B / sigma^2) where B is in BB, mu & sigma per 100 hands
  const rorFor = (bankrollBb) => {
    if (wr <= 0) return 100;
    const expVal = (-2 * wr * bankrollBb) / (sd * sd);
    return Math.min(100, Math.max(0, Math.exp(expVal) * 100));
  };
  const neededBbForRor = (targetRorPct) => {
    if (wr <= 0) return null;
    const target = Math.max(1e-6, targetRorPct / 100);
    return (sd * sd * Math.log(1 / target)) / (2 * wr);
  };

  const rorPct = rorFor(brBb);
  const bb1 = neededBbForRor(1);
  const bb5 = neededBbForRor(5);
  const bb10 = neededBbForRor(10);

  const hourlyBb = (wr / 100) * hph;
  const hourlyDollars = hourlyBb * bbVal;
  const blocks = hands / 100;
  const sampleEvBb = wr * blocks;
  const sampleSdBb = sd * Math.sqrt(blocks);

  return {
    mode: 'cash',
    bankrollBb: round2(brBb),
    buyIns: round2(buyIns),
    rorPct: round2(rorPct),
    hourlyBb: round2(hourlyBb),
    hourlyDollars: round2(hourlyDollars),
    sampleEvBb: round2(sampleEvBb),
    sampleEvDollars: round2(sampleEvBb * bbVal),
    sampleSdBb: round2(sampleSdBb),
    sampleLow1Sd: round2((sampleEvBb - sampleSdBb) * bbVal),
    sampleHigh1Sd: round2((sampleEvBb + sampleSdBb) * bbVal),
    sampleLow2Sd: round2((sampleEvBb - 2 * sampleSdBb) * bbVal),
    sampleHigh2Sd: round2((sampleEvBb + 2 * sampleSdBb) * bbVal),
    recommended: [
      { ror: 1, bb: bb1 !== null ? Math.ceil(bb1) : null, buyIns: bb1 !== null ? round2(bb1 / biBb) : null, dollars: bb1 !== null ? round2(bb1 * bbVal) : null },
      { ror: 5, bb: bb5 !== null ? Math.ceil(bb5) : null, buyIns: bb5 !== null ? round2(bb5 / biBb) : null, dollars: bb5 !== null ? round2(bb5 * bbVal) : null },
      { ror: 10, bb: bb10 !== null ? Math.ceil(bb10) : null, buyIns: bb10 !== null ? round2(bb10 / biBb) : null, dollars: bb10 !== null ? round2(bb10 * bbVal) : null },
    ],
  };
}

/**
 * Standalone tournament payout structure calculator with continuous steepness slider.
 * Steepness: 0 (completely flat) -> 100 (almost all goes to 1st).
 */
export function calculateTournamentPayouts({
  entries = 18,
  buyIn = 50,
  feePct = 0,
  poolOverride = '',
  placesPaid = 4,
  steepness = 55,
}) {
  const n = Math.max(1, Math.floor(Number(entries) || 1));
  const bi = Math.max(0, Number(buyIn) || 0);
  const fee = Math.max(0, Math.min(99, Number(feePct) || 0));
  const hasOverride = poolOverride !== '' && poolOverride !== null && poolOverride !== undefined && Number(poolOverride) > 0;
  const prizePool = round2(hasOverride ? Number(poolOverride) : n * bi * (1 - fee / 100));
  const paid = Math.max(1, Math.min(n, Math.floor(Number(placesPaid) || 1)));
  const st = Math.max(0, Math.min(100, Number(steepness) || 0));

  if (prizePool <= 0) {
    return { prizePool: 0, totalPaid: 0, rows: [], useCents: false };
  }

  // Smooth exponential decay driven continuously by steepness (0 = flat, 100 = nearly winner-take-all)
  let rawWeights;
  if (paid === 1) {
    rawWeights = [1];
  } else if (st <= 0.5) {
    rawWeights = new Array(paid).fill(1);
  } else {
    // Power curve: exponent maps 0..100 -> 0..3.6 smoothly
    const alpha = Math.pow(st / 100, 1.55) * 4.2;
    rawWeights = Array.from({ length: paid }, (_, i) => Math.pow(paid - i, alpha));
  }

  const weightSum = rawWeights.reduce((s, w) => s + w, 0);
  const exactPcts = rawWeights.map((w) => w / weightSum);
  const useCents = prizePool < paid * 5 || (prizePool < 100 && prizePool % 1 !== 0);

  let amounts;
  if (useCents) {
    amounts = exactPcts.map((pct) => Math.floor(prizePool * pct * 100) / 100);
    const remCents = Math.round((prizePool - amounts.reduce((s, a) => s + a, 0)) * 100);
    if (remCents > 0) amounts[0] = round2(amounts[0] + remCents / 100);
  } else {
    const unit = prizePool >= 5000 ? 5 : 1;
    amounts = exactPcts.map((pct) => Math.floor((prizePool * pct) / unit) * unit);
    const rem = round2(prizePool - amounts.reduce((s, a) => s + a, 0));
    if (rem > 0) amounts[0] = round2(amounts[0] + rem);
  }

  const rows = amounts.map((amount, idx) => ({
    place: idx + 1,
    amount,
    pct: round2((amount / prizePool) * 100),
    buyIns: bi > 0 ? round2(amount / bi) : null,
  }));

  return {
    prizePool,
    totalPaid: round2(amounts.reduce((s, a) => s + a, 0)),
    useCents,
    rows,
  };
}

