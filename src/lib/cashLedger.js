import { sessionStore } from './sessionStore';
import { profileColorForName } from './playerProfilesStore';

// Session cash ledger, keyed by seat:
// { [seat]: { seat, name, boughtIn, cashedOut } }
// boughtIn = initial buy-in + every rebuy; cashedOut = full-stack cash-outs
// recorded when they happen. Players still in the game are settled at their
// current stack by the settle-up screen.
export function seedCashLedger(players) {
  const existing = sessionStore.get().cashLedger;
  if (existing && Object.keys(existing).length) return;
  const ledger = {};
  (players || []).forEach((p) => {
    const seat = Number(p.seat);
    if (!seat) return;
    ledger[seat] = { seat, name: p.name || `Player ${seat}`, boughtIn: Number(p.stack) || 0, cashedOut: 0 };
  });
  sessionStore.set({ cashLedger: ledger });
}

// Fallback for sessions saved before the ledger was persisted (or resumed
// after a crash): seed buy-ins from each player's starting stack. Only runs
// when the ledger is empty, so a restored ledger always wins.
export function seedCashLedgerFromHand(hand) {
  if (!hand?.players?.length) return;
  const cur = sessionStore.get().cashLedger || {};
  if (Object.keys(cur).length) return;
  const ledger = {};
  [...(hand.players || []), ...(hand.eliminatedPlayers || [])].forEach((p) => {
    const seat = Number(p.seat);
    if (!seat || ledger[seat]) return;
    ledger[seat] = { seat, name: p.name, boughtIn: Number(p.initialStack ?? p.stack) || 0, cashedOut: 0 };
  });
  sessionStore.set({ cashLedger: ledger });
}

export function recordCashBuyIn(seat, name, amount) {
  const amt = Number(amount) || 0;
  if (!seat || amt <= 0) return;
  const ledger = { ...(sessionStore.get().cashLedger || {}) };
  const cur = ledger[seat] || { seat, name: name || `Player ${seat}`, boughtIn: 0, cashedOut: 0 };
  ledger[seat] = { ...cur, name: name || cur.name, boughtIn: (Number(cur.boughtIn) || 0) + amt };
  sessionStore.set({ cashLedger: ledger });
}

export function recordCashOut(seat, name, amount) {
  const amt = Number(amount) || 0;
  if (!seat || amt <= 0) return;
  const ledger = { ...(sessionStore.get().cashLedger || {}) };
  const cur = ledger[seat] || { seat, name: name || `Player ${seat}`, boughtIn: 0, cashedOut: 0 };
  ledger[seat] = { ...cur, name: name || cur.name, cashedOut: (Number(cur.cashedOut) || 0) + amt };
  sessionStore.set({ cashLedger: ledger });
}

export function getCashLedger() {
  return sessionStore.get().cashLedger || {};
}

/** Rows for the settle-up screen. `activePlayers` = players still in the game (settled at current stack). */
export function settleUpRows(activePlayers = []) {
  const ledger = getCashLedger();
  const activeBySeat = new Map((activePlayers || []).map((p) => [Number(p.seat), p]));
  const seats = new Set([...Object.keys(ledger).map(Number), ...activeBySeat.keys()]);
  const rows = [...seats].sort((a, b) => a - b).map((seat) => {
    const entry = ledger[seat] || { name: activeBySeat.get(seat)?.name, boughtIn: 0, cashedOut: 0 };
    const active = activeBySeat.get(seat);
    const cashedOut = (Number(entry.cashedOut) || 0) + (active ? (Number(active.stack) || 0) : 0);
    const boughtIn = Number(entry.boughtIn) || 0;
    const name = entry.name || active?.name || `Player ${seat}`;
    return { seat, name, boughtIn, cashedOut, net: cashedOut - boughtIn, color: profileColorForName(name) };
  });
  const totalIn = rows.reduce((s, r) => s + r.boughtIn, 0);
  const totalOut = rows.reduce((s, r) => s + r.cashedOut, 0);
  return { rows, totalIn, totalOut, imbalance: totalOut - totalIn };
}

/** Greedy debtor->creditor transfers that settle all nets (amounts > 0 only). */
export function buildSettlements(rows) {
  const epsilon = 0.005;
  const debtors = rows.filter((r) => r.net < -epsilon).map((r) => ({ name: r.name, amount: -r.net })).sort((a, b) => b.amount - a.amount);
  const creditors = rows.filter((r) => r.net > epsilon).map((r) => ({ name: r.name, amount: r.net })).sort((a, b) => b.amount - a.amount);
  const payments = [];
  let di = 0; let ci = 0;
  while (di < debtors.length && ci < creditors.length) {
    const pay = Math.min(debtors[di].amount, creditors[ci].amount);
    if (pay > epsilon) payments.push({ from: debtors[di].name, to: creditors[ci].name, amount: pay });
    debtors[di].amount -= pay;
    creditors[ci].amount -= pay;
    if (debtors[di].amount <= epsilon) di++;
    if (creditors[ci].amount <= epsilon) ci++;
  }
  return payments;
}
