// Help-mode math: sizing translator, pot odds, and M-value.
// Deliberately NO hand-strength information (no made-hand labels, draws, outs,
// or equity) — only arithmetic on amounts already visible on the table.

function fmtPct(x) {
  if (!Number.isFinite(x)) return '—';
  return `${x >= 100 ? Math.round(x) : x.toFixed(x >= 10 ? 0 : 1)}%`;
}
function fmtNum(x, digits = 1) {
  if (!Number.isFinite(x)) return '—';
  return x.toFixed(digits).replace(/\.0$/, '');
}

/** Translate a typed chip amount into % of the current pot and in big blinds. */
export function sizingInfo({ typed, pot, bigBlind } = {}) {
  const t = Number(typed);
  const p = Number(pot);
  if (!Number.isFinite(t) || t <= 0) return null;
  const bb = Number(bigBlind) > 0 ? Number(bigBlind) : null;
  return {
    potPct: p > 0 ? fmtPct((t / p) * 100) : null,
    bb: bb ? fmtNum(t / bb, 1) : null,
  };
}

/** Pot odds for a call: price as % of the final pot, and the odds ratio. */
export function potOddsInfo({ pot, call } = {}) {
  const p = Number(pot);
  const c = Number(call);
  if (!Number.isFinite(c) || c <= 0) return null;
  const finalPot = (Number.isFinite(p) && p > 0 ? p : 0) + c;
  return {
    pct: fmtPct((c / finalPot) * 100),
    odds: `${fmtNum(finalPot / c, 1)}:1`,
  };
}

/** Always one decimal place (M/Q/SPR are rounded to the nearest 0.1). */
export function fmt1(x) {
  if (!Number.isFinite(x)) return '—';
  return Number(x).toFixed(1);
}

/**
 * M and effective M for a stack.
 * Orbit cost = SB + BB + antes over a full orbit (ante × player count).
 * M = stack / orbit cost. Effective M = M × (players / 10).
 * With a big-blind ante the orbit effectively costs 2.5 BB, so the
 * effective M is simply stack / (2.5 × BB).
 */
export function mValueInfo({ stack, smallBlind, bigBlind, antePerPlayer = 0, playerCount = 0, activeCount = 0, anteType = '' } = {}) {
  const s = Number(stack);
  const bb = Number(bigBlind) || 0;
  const n = Number(playerCount) > 0 ? Number(playerCount) : Number(activeCount) || 0;
  if (!Number.isFinite(s)) return null;
  if (anteType === 'bba') {
    const cost = 2.5 * bb;
    if (cost <= 0) return null;
    const m = s / cost;
    return { m: fmt1(m), effectiveM: fmt1(m), cost };
  }
  const cost =
    (Number(smallBlind) || 0) +
    bb +
    (Number(antePerPlayer) || 0) * n;
  if (cost <= 0) return null;
  const m = s / cost;
  const effectiveM = n > 0 ? m * (n / 10) : m;
  return { m: fmt1(m), effectiveM: fmt1(effectiveM), cost };
}

/** Q-ratio: your stack divided by the average stack at the table. */
export function qRatioInfo({ stack, stacks } = {}) {
  const s = Number(stack);
  const vals = (stacks || []).map(Number).filter((n) => Number.isFinite(n));
  if (!Number.isFinite(s) || !vals.length) return null;
  const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
  if (avg <= 0) return null;
  return { q: fmt1(s / avg), average: avg };
}

/** SPR: effective stack divided by the current pot. */
export function sprInfo({ effectiveStack, pot } = {}) {
  const eff = Number(effectiveStack);
  const p = Number(pot);
  if (!Number.isFinite(eff) || !Number.isFinite(p) || p <= 0) return null;
  return { spr: fmt1(eff / p) };
}

/**
 * The effective stack: the smallest stack still in the hand (not folded,
 * with chips behind). Returns { playerId, name, stack } or null.
 */
export function effectiveStackPlayer(players) {
  const live = (players || []).filter((p) => p && p.status !== 'folded' && (Number(p.stack) || 0) > 0);
  if (!live.length) return null;
  let best = live[0];
  for (const p of live) {
    if ((Number(p.stack) || 0) < (Number(best.stack) || 0)) best = p;
  }
  return { playerId: best.id, name: best.name, stack: Number(best.stack) || 0 };
}
