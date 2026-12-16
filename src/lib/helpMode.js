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

/**
 * M-value and effective M-value for the current player.
 * M = stack / (SB + BB + total antes this round).
 * Effective M uses the effective stack: the smaller of your stack and the
 * biggest stack still in the hand against you.
 */
export function mValueInfo({ stack, smallBlind, bigBlind, antePerPlayer = 0, activeCount = 0, opponentStacks = [] } = {}) {
  const cost =
    (Number(smallBlind) || 0) +
    (Number(bigBlind) || 0) +
    (Number(antePerPlayer) || 0) * (Number(activeCount) || 0);
  const s = Number(stack);
  if (!Number.isFinite(s) || cost <= 0) return null;
  const opp = (opponentStacks || []).map(Number).filter((n) => Number.isFinite(n) && n > 0);
  const effStack = opp.length ? Math.min(s, Math.max(...opp)) : s;
  return {
    m: fmtNum(s / cost, 1),
    effectiveM: fmtNum(effStack / cost, 1),
    cost,
  };
}
