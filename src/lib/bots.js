import { decideBotAction as decideFromRanges } from '@/lib/botStrategy';
import { minChipForBlinds } from '@/lib/tableRules';
import { getCustomBot, customBotToEngineProfile } from '@/lib/customBotsStore';

export const BOT_DIFFICULTIES = [
  { id: 'easy', label: 'Easy', desc: 'Ignores position and pot odds, overvalues weak pairs, erratic sizing.' },
  { id: 'medium', label: 'Medium', desc: 'Position-aware, shove-or-fold short, c-bets dry boards, respects pot odds.' },
  { id: 'hard', label: 'Hard', desc: 'Preflop charts, range narrowing, stack-scaled sizing, core HUD reads.' },
  { id: 'pro', label: 'Pro', desc: 'Exploitative shark: full range narrowing, line memory, table-wide counter-exploits.' },
];

export const BOT_STYLES = [
  { id: 'random', label: 'Random', desc: 'Random style each session' },
  { id: 'nit', label: 'Nit', desc: 'Extremely tight' },
  { id: 'tag', label: 'TAG', desc: 'Tight aggressive' },
  { id: 'lag', label: 'LAG', desc: 'Loose aggressive' },
  { id: 'shark', label: 'Shark', desc: 'Strong, aggressive, tricky' },
  { id: 'calling_station', label: 'Calling station', desc: 'Calls nearly anything' },
  { id: 'rock', label: 'Rock', desc: 'Tight passive: waits for big hands' },
  { id: 'maniac', label: 'Maniac', desc: 'Raises constantly with a very wide range' },
  { id: 'sss', label: 'Short stack specialist', desc: 'Shoves or folds below 20 BB, avoids postflop spots' },
  { id: 'deep_stack', label: 'Deep-stack specialist', desc: 'Thrives 120+ bb deep with concealed nuts & overbets; plays Shark below 80 bb' },
  { id: 'donkey', label: 'Donkey', desc: 'Open-limps monsters, min-clicks air, donk-bets wildly & cannot fold pairs or Ace-high' },
];

// Short badges used when playstyles are shown at the table.
export const STYLE_SHORT = {
  lag: 'LAG',
  tag: 'TAG',
  calling_station: 'LP',
  rock: 'TP',
  nit: 'NIT',
  shark: 'SHARK',
  maniac: 'MANIAC',
  sss: 'SSS',
  deep_stack: 'DSS',
  donkey: 'DNK',
  random: 'MIX',
};

export const BOT_SPEEDS = [
  { id: 'slow', label: 'Slow', handsPerPlayer: 4.5 },
  { id: 'regular', label: 'Regular', handsPerPlayer: 3 },
  { id: 'turbo', label: 'Turbo', handsPerPlayer: 1.75 },
  { id: 'hyper', label: 'Hyper-turbo', handsPerPlayer: 1 },
];

// Every bot move takes the same 0.7s; the speed choice only changes how many
// hands each blind level lasts.
export const BOT_THINK_MS = 700;

const STANDARD_BLINDS = [
  [25, 50], [50, 100], [75, 150], [100, 200], [150, 300], [200, 400], [250, 500],
  [300, 600], [400, 800], [500, 1000], [600, 1200], [800, 1600], [1000, 2000],
  [1500, 3000], [2000, 4000], [2500, 5000], [3000, 6000], [4000, 8000],
  [5000, 10000], [6000, 12000],
];

const HYPER_BLINDS = [
  [25, 50], [50, 100], [100, 200], [150, 300], [250, 500], [400, 800], [600, 1200],
  [1000, 2000], [1500, 3000], [2500, 5000], [4000, 8000], [6000, 12000], [10000, 20000],
];

export function blindLevelsForSpeed(speedId) {
  const rows = speedId === 'hyper' ? HYPER_BLINDS : STANDARD_BLINDS;
  return rows.map(([sb, bb]) => ({ sb, bb, ante: bb }));
}

export function handsPerLevel(speedId, playerCount) {
  const speed = BOT_SPEEDS.find((s) => s.id === speedId) || BOT_SPEEDS[1];
  return Math.max(1, Math.round(speed.handsPerPlayer * Math.max(2, playerCount)));
}

export function thinkDelay() {
  return BOT_THINK_MS;
}

/**
 * Contextual human-like think timing for live bot tables (online stays snappy
 * at BOT_THINK_MS). Includes archetype- and difficulty-appropriate physical
 * timing tells plus tilt impatience:
 * - Easy: transparent tells (snap-calls weak pairs/draws, awkward bluffs).
 * - Medium: moderate tells (nits tank longer on rivers, stations snap-call).
 * - Hard: disciplined timing (mostly balanced, slight river/all-in tank).
 * - Pro: balanced / occasional Hollywood tank with strong hands.
 */
export function botThinkDelay({
  hand,
  playerIndex,
  action,
  styleId = 'tag',
  difficulty = 'medium',
  tilt = 0,
  live = false,
  rng = Math.random,
}) {
  if (!live || !hand) return BOT_THINK_MS;
  const cp = hand.players?.[playerIndex];
  if (!cp) return BOT_THINK_MS;
  const street = hand.street || 'preflop';
  const bb = Math.max(1, hand.bigBlind || 1);
  const stack = Math.max(1, cp.stack || 1);
  const toCall = Math.max(0, (hand.currentBet || 0) - (cp.currentBet || 0));
  const pot = Math.max(bb, hand.players.reduce((s, p) => s + (p.totalBet || 0), 0));
  const betPotFrac = toCall > 0 ? toCall / Math.max(1, pot - toCall) : 0;
  const isAllInSpot = (toCall >= stack * 0.75) || (action?.type === 'raise' && (action.amount || 0) >= (cp.currentBet || 0) + stack * 0.85);
  const raiseLevel = hand.raiseLevel || (street === 'preflop' ? 1 : 0);
  const jitter = (lo, hi) => Math.round(lo + rng() * (hi - lo));

  // Style timing baseline multiplier
  const styleMul = styleId === 'maniac' || styleId === 'donkey' ? 0.74
    : styleId === 'calling_station' ? 0.82
      : styleId === 'nit' || styleId === 'rock' ? 1.24
        : styleId === 'lag' ? 0.90
          : styleId === 'deep_stack' ? 1.12
            : 1.0;

  let ms;
  // Fast snap actions
  if (action?.type === 'fold' && street === 'preflop' && raiseLevel <= 2 && toCall < stack * 0.4) {
    ms = jitter(420, 820);
  } else if (action?.type === 'check' && toCall === 0 && street === 'flop' && raiseLevel === 0) {
    ms = jitter(520, 980);
  } else if (isAllInSpot && (street !== 'preflop' || raiseLevel >= 2)) {
    // Big all-in decisions: Pro occasionally Hollywood-tanks; maniacs/donkeys snap more often.
    const tankChance = difficulty === 'pro' ? 0.34 : styleId === 'nit' || styleId === 'rock' ? 0.40 : styleId === 'maniac' ? 0.10 : 0.25;
    ms = rng() < tankChance ? jitter(4200, 6200) : jitter(2400, 4200);
  } else if (street === 'river' && (betPotFrac >= 0.55 || raiseLevel >= 2 || (action?.type === 'raise' && toCall > 0))) {
    const tankChance = difficulty === 'easy' ? 0.15 : styleId === 'nit' ? 0.35 : 0.24;
    ms = rng() < tankChance ? jitter(3700, 5400) : jitter(2000, 3600);
  } else if (street === 'river') {
    ms = jitter(1350, 2500);
  } else if (street === 'turn' && (raiseLevel >= 2 || betPotFrac >= 0.55)) {
    ms = jitter(1700, 3100);
  } else if (street === 'turn') {
    ms = jitter(1100, 2050);
  } else if (raiseLevel >= 3) {
    ms = jitter(1550, 2850);
  } else if (raiseLevel >= 2 && action?.type === 'raise') {
    ms = jitter(1200, 2250);
  } else if (street === 'flop' && toCall > 0 && betPotFrac >= 0.6) {
    ms = jitter(1250, 2350);
  } else if (street === 'flop') {
    ms = jitter(820, 1600);
  } else {
    ms = jitter(720, 1400);
  }

  // Transparent physical tells on Easy / Medium (suppressed on Hard / Pro).
  const isEasy = difficulty === 'easy';
  const isMed = difficulty === 'medium';
  const strength = Number(action?.meta?.strength);
  if ((isEasy || isMed) && toCall > 0 && action?.type === 'call') {
    if (styleId === 'calling_station' || (isEasy && action?.meta?.hasDraw)) {
      ms = Math.min(ms, jitter(500, 950)); // snap-calls draws/pairs!
    } else if (Number.isFinite(strength) && strength >= 0.80 && isEasy) {
      ms = Math.min(ms, jitter(480, 900)); // snap-calls monsters without Hollywooding
    } else if (Number.isFinite(strength) && strength < 0.55 && isEasy) {
      ms = Math.round(ms * 1.32); // visibly hesitant with marginal call
    }
  } else if (isEasy && action?.type === 'raise' && action?.meta?.isBluff) {
    // Nervous quick click on bluffs or awkward tank-bet
    ms = rng() < 0.55 ? jitter(520, 980) : Math.round(ms * 1.4);
  } else if (difficulty === 'pro' && Number.isFinite(strength) && strength >= 0.86 && street === 'river' && rng() < 0.30) {
    // Pro Hollywood-tanks with the nuts on the river
    ms = Math.max(ms, jitter(3100, 4800));
  }

  // Tilt makes bots impatient and faster to act.
  const tiltFactor = 1 - Math.min(0.40, Math.max(0, Number(tilt) || 0) * 0.38);
  const diffStyleBlend = difficulty === 'hard' || difficulty === 'pro' ? (1 + (styleMul - 1) * 0.35) : styleMul;
  return Math.max(360, Math.round(ms * diffStyleBlend * tiltFactor));
}

/**
 * Bounded per-seat difficulty mix for Live Mode tables. Stays close to the
 * chosen difficulty so Easy never seats Pros and Pro never seats Easy players.
 */
const LIVE_DIFF_POOLS = {
  easy: ['easy', 'easy', 'easy', 'easy', 'medium'],
  medium: ['easy', 'medium', 'medium', 'medium', 'hard'],
  hard: ['medium', 'hard', 'hard', 'hard', 'pro'],
  pro: ['hard', 'pro', 'pro', 'pro', 'pro'],
};

export function assignLiveDifficulties(baseDifficulty, count, rng = Math.random) {
  const pool = LIVE_DIFF_POOLS[baseDifficulty] || LIVE_DIFF_POOLS.medium;
  const out = [];
  for (let i = 0; i < count; i++) {
    out.push(pool[Math.floor(rng() * pool.length)]);
  }
  // Ensure at least one seat actually matches the user's chosen difficulty.
  if (out.length > 0 && !out.includes(baseDifficulty)) {
    out[Math.floor(rng() * out.length)] = baseDifficulty;
  }
  return out;
}

/**
 * Update a bot's tilt level (0..1) after a hand concludes. Appropriate to both
 * player type and difficulty (Pro is nearly tilt-proof; Easy/Maniac tilt hard).
 */
export function updateTiltOnHandEnd(currentTilt, { netBb = 0, styleId = 'tag', difficulty = 'medium', suckedOut = false } = {}) {
  const prev = Math.max(0, Math.min(1, Number(currentTilt) || 0));
  const decay = difficulty === 'pro' ? 0.65 : difficulty === 'hard' ? 0.74 : difficulty === 'medium' ? 0.82 : 0.88;
  let next = prev * decay;

  const diffScale = difficulty === 'pro' ? 0.14 : difficulty === 'hard' ? 0.38 : difficulty === 'medium' ? 0.68 : 1.0;
  const diffCap = difficulty === 'pro' ? 0.25 : difficulty === 'hard' ? 0.45 : difficulty === 'medium' ? 0.75 : 1.0;
  const styleScale = styleId === 'maniac' || styleId === 'donkey' ? 1.35
    : styleId === 'lag' ? 1.15
      : styleId === 'calling_station' ? 0.85
        : styleId === 'nit' || styleId === 'rock' ? 0.42
          : styleId === 'shark' ? 0.65
            : 1.0;

  if (netBb <= -18) {
    const lossBump = Math.min(0.65, (-netBb - 12) / 90);
    const badBeatBonus = suckedOut ? 0.22 : 0;
    next += (lossBump + badBeatBonus) * diffScale * styleScale;
  } else if (netBb >= 25) {
    // Winning a nice pot calms tilt down.
    next *= 0.65;
  }
  return Math.max(0, Math.min(diffCap, Number(next.toFixed(3))));
}

/** Optional brief live-table action cue (tasteful & rare, live mode only). */
export function pickLiveCue({ hand, playerIndex, action, delayMs = 0, tilt = 0, isLive = false, isPotLimit = false, rng = Math.random }) {
  if (!isLive || !hand) return null;
  const cp = hand.players?.[playerIndex];
  if (!cp) return null;
  const stack = Math.max(1, cp.stack || 1);
  const toCall = Math.max(0, (hand.currentBet || 0) - (cp.currentBet || 0));
  const street = hand.street || 'preflop';

  if (toCall >= stack * 0.65 && (street !== 'preflop' || (hand.raiseLevel || 1) >= 2)) {
    return rng() < 0.7 ? 'Asks for a count' : 'Tanking...';
  }
  if (isPotLimit && action?.type === 'raise' && action?.meta?.isPotBet) {
    return 'Announces pot';
  }
  if (tilt >= 0.45 && action?.type === 'raise' && rng() < 0.5) {
    return 'Slams chips in';
  }
  if (delayMs >= 3600) {
    return 'Tanking...';
  }
  return null;
}

/** Index of the level to start on for a stack of `bb` big blinds. */
export function startLevelForStack(stackBb, levels) {
  return 0;
}

export function formatBlindLevel(levels, levelIndex) {
  const lvl = levels[Math.min(levelIndex, levels.length - 1)];
  if (!lvl) return '';
  const fmt = (n) => n.toLocaleString('en-US');
  return `${fmt(lvl.sb)}/${fmt(lvl.bb)} (${fmt(lvl.ante)})`;
}

/**
 * Dead-button seat rotation.
 * The button always moves to the seat that posted the small blind, the small
 * blind moves to the seat that posted the big blind (which may now be empty =
 * dead small blind), and the big blind goes to the next occupied seat after the
 * old big blind seat. Nobody is skipped and nobody posts the big blind twice.
 */
export function nextBlindSeats({ ring, activeSeats, buttonSeat, sbSeat, bbSeat }) {
  const active = new Set(activeSeats);
  if (active.size <= 1) return { buttonSeat, sbSeat, bbSeat };
  if (active.size === 2) {
    // Heads-up: the button posts the small blind, so the seat that just posted
    // the big blind becomes the new button. This also covers the 3-handed to
    // heads-up changeover: the two survivors did not both pay the BB, and the
    // ex-BB takes the button/SB while the other posts the BB.
    const others = ring.filter((s) => active.has(s));
    const newButton = [bbSeat, sbSeat].find((s) => s != null && active.has(s)) ?? others[0];
    const other = others.find((s) => s !== newButton);
    return { buttonSeat: newButton, sbSeat: newButton, bbSeat: other, deadSb: false, deadBb: false, headsUp: true };
  }
  const seatAfter = (seat) => {
    const i = ring.indexOf(seat);
    if (i === -1) return ring.find((s) => active.has(s));
    for (let k = 1; k <= ring.length; k++) {
      const s = ring[(i + k) % ring.length];
      if (active.has(s)) return s;
    }
    return null;
  };
  const newButton = buttonSeat == null ? ring.find((s) => active.has(s)) : sbSeat;
  const newSb = bbSeat;
  const newBb = newSb == null ? null : seatAfter(newSb);
  return {
    buttonSeat: newButton,
    sbSeat: newSb,
    bbSeat: newBb,
    deadSb: newSb == null || !active.has(newSb),
    deadBb: newBb == null,
  };
}

// Ranges are shares of all starting hands (0.19 = the best 19%). openPct is a
// late-position opening range and is tightened in early seats by the strategy.
// betLine is the postflop strength that bets, raiseGuard the reluctance to
// raise a second time, callBonus the slack against raw pot odds.
const STYLE_PROFILES = {
  nit: { openPct: 0.16, limpPct: 0.02, threeBetPct: 0.04, coldCallPct: 0.06, fourBetPct: 0.015, callVs3Bet: 0.055, betLine: 0.62, raiseGuard: 0.35, bluff: 0.02, size: 0.6, callBonus: -0.06, aggro: 0.35, maxRaises: 1, reRaiseStep: 0.16 },
  tag: { openPct: 0.25, limpPct: 0.02, threeBetPct: 0.08, coldCallPct: 0.14, fourBetPct: 0.032, callVs3Bet: 0.095, betLine: 0.55, raiseGuard: 0.2, bluff: 0.09, size: 0.7, callBonus: -0.02, aggro: 0.58, maxRaises: 2, reRaiseStep: 0.1 },
  lag: { openPct: 0.38, limpPct: 0.04, threeBetPct: 0.13, coldCallPct: 0.20, fourBetPct: 0.05, callVs3Bet: 0.13, betLine: 0.48, raiseGuard: 0.1, bluff: 0.2, size: 0.8, callBonus: 0, aggro: 0.76, maxRaises: 3, reRaiseStep: 0.07 },
  shark: { openPct: 0.30, limpPct: 0.02, threeBetPct: 0.095, coldCallPct: 0.16, fourBetPct: 0.042, callVs3Bet: 0.11, betLine: 0.5, raiseGuard: 0.15, bluff: 0.17, size: 0.75, callBonus: 0, aggro: 0.7, maxRaises: 2, reRaiseStep: 0.09 },
  calling_station: { openPct: 0.11, limpPct: 0.50, threeBetPct: 0.015, coldCallPct: 0.58, fourBetPct: 0.005, callVs3Bet: 0.26, betLine: 0.7, raiseGuard: 0.5, bluff: 0.01, size: 0.4, callBonus: 0.18, aggro: 0.08, maxRaises: 1, reRaiseStep: 0.2 },
  rock: { openPct: 0.12, limpPct: 0.14, threeBetPct: 0.025, coldCallPct: 0.16, fourBetPct: 0.012, callVs3Bet: 0.065, betLine: 0.6, raiseGuard: 0.4, bluff: 0.02, size: 0.45, callBonus: 0.02, aggro: 0.2, maxRaises: 1, reRaiseStep: 0.18 },
  maniac: { openPct: 0.60, limpPct: 0.06, threeBetPct: 0.26, coldCallPct: 0.35, fourBetPct: 0.10, callVs3Bet: 0.20, betLine: 0.38, raiseGuard: 0, bluff: 0.3, size: 0.95, callBonus: 0.02, extraNoise: 0.06, aggro: 0.92, maxRaises: 4, reRaiseStep: 0.05 },
  sss: { openPct: 0.25, limpPct: 0.01, threeBetPct: 0.09, coldCallPct: 0.09, fourBetPct: 0.035, callVs3Bet: 0.075, betLine: 0.6, raiseGuard: 0.15, bluff: 0.05, size: 0.9, callBonus: -0.02, aggro: 0.7, maxRaises: 2, reRaiseStep: 0.08, shortStack: true },
  deep_stack: { openPct: 0.31, limpPct: 0.02, threeBetPct: 0.105, coldCallPct: 0.21, fourBetPct: 0.045, callVs3Bet: 0.125, betLine: 0.50, raiseGuard: 0.14, bluff: 0.18, size: 0.85, callBonus: 0.02, aggro: 0.72, maxRaises: 3, reRaiseStep: 0.09, deepStack: true },
  donkey: { openPct: 0.24, limpPct: 0.62, threeBetPct: 0.075, coldCallPct: 0.56, fourBetPct: 0.025, callVs3Bet: 0.24, betLine: 0.52, raiseGuard: 0.12, bluff: 0.22, size: 0.9, callBonus: 0.22, extraNoise: 0.07, aggro: 0.52, maxRaises: 3, reRaiseStep: 0.06, donkey: true },
};

// PLO opening/3-bet/call baselines differ sharply from Hold'em: late-position
// opens are wider with connected/double-suited hands, 3-betting is tighter and
// more nut-oriented, cold-calling IP is wider, and postflop betLine demands
// stronger equities because equities run much closer in 4-card Omaha.
const PLO_STYLE_PROFILES = {
  nit: { openPct: 0.18, limpPct: 0.03, threeBetPct: 0.032, coldCallPct: 0.07, fourBetPct: 0.012, callVs3Bet: 0.05, betLine: 0.66, raiseGuard: 0.35, bluff: 0.02, size: 0.65, callBonus: -0.05, aggro: 0.32, maxRaises: 1, reRaiseStep: 0.16 },
  tag: { openPct: 0.30, limpPct: 0.03, threeBetPct: 0.062, coldCallPct: 0.17, fourBetPct: 0.024, callVs3Bet: 0.095, betLine: 0.58, raiseGuard: 0.22, bluff: 0.08, size: 0.72, callBonus: -0.01, aggro: 0.56, maxRaises: 2, reRaiseStep: 0.10 },
  lag: { openPct: 0.44, limpPct: 0.05, threeBetPct: 0.098, coldCallPct: 0.25, fourBetPct: 0.038, callVs3Bet: 0.135, betLine: 0.52, raiseGuard: 0.12, bluff: 0.18, size: 0.85, callBonus: 0.01, aggro: 0.74, maxRaises: 3, reRaiseStep: 0.07 },
  shark: { openPct: 0.36, limpPct: 0.03, threeBetPct: 0.078, coldCallPct: 0.21, fourBetPct: 0.030, callVs3Bet: 0.115, betLine: 0.54, raiseGuard: 0.15, bluff: 0.15, size: 0.78, callBonus: 0, aggro: 0.68, maxRaises: 2, reRaiseStep: 0.09 },
  calling_station: { openPct: 0.14, limpPct: 0.56, threeBetPct: 0.014, coldCallPct: 0.62, fourBetPct: 0.005, callVs3Bet: 0.28, betLine: 0.72, raiseGuard: 0.5, bluff: 0.01, size: 0.45, callBonus: 0.18, aggro: 0.08, maxRaises: 1, reRaiseStep: 0.20 },
  rock: { openPct: 0.15, limpPct: 0.18, threeBetPct: 0.022, coldCallPct: 0.18, fourBetPct: 0.010, callVs3Bet: 0.06, betLine: 0.64, raiseGuard: 0.4, bluff: 0.02, size: 0.50, callBonus: 0.02, aggro: 0.20, maxRaises: 1, reRaiseStep: 0.18 },
  maniac: { openPct: 0.68, limpPct: 0.08, threeBetPct: 0.20, coldCallPct: 0.40, fourBetPct: 0.08, callVs3Bet: 0.22, betLine: 0.42, raiseGuard: 0, bluff: 0.28, size: 0.95, callBonus: 0.03, extraNoise: 0.06, aggro: 0.90, maxRaises: 4, reRaiseStep: 0.05 },
  sss: { openPct: 0.28, limpPct: 0.01, threeBetPct: 0.075, coldCallPct: 0.10, fourBetPct: 0.030, callVs3Bet: 0.08, betLine: 0.62, raiseGuard: 0.15, bluff: 0.05, size: 0.95, callBonus: -0.01, aggro: 0.70, maxRaises: 2, reRaiseStep: 0.08, shortStack: true },
  deep_stack: { openPct: 0.37, limpPct: 0.04, threeBetPct: 0.082, coldCallPct: 0.26, fourBetPct: 0.032, callVs3Bet: 0.14, betLine: 0.53, raiseGuard: 0.14, bluff: 0.16, size: 0.85, callBonus: 0.02, aggro: 0.70, maxRaises: 3, reRaiseStep: 0.09, deepStack: true },
  donkey: { openPct: 0.28, limpPct: 0.66, threeBetPct: 0.06, coldCallPct: 0.60, fourBetPct: 0.02, callVs3Bet: 0.26, betLine: 0.55, raiseGuard: 0.12, bluff: 0.20, size: 0.92, callBonus: 0.22, extraNoise: 0.07, aggro: 0.52, maxRaises: 3, reRaiseStep: 0.06, donkey: true },
};

const PLO_DIFFICULTY_ITERS = { easy: 60, medium: 160, hard: 300, pro: 500 };

function applyPloProfileOverlay(nlhProfile, styleId) {
  const nlhBase = STYLE_PROFILES[styleId] || STYLE_PROFILES.tag;
  const ploBase = PLO_STYLE_PROFILES[styleId] || PLO_STYLE_PROFILES.tag;
  if (!nlhProfile) return { ...ploBase };
  if (nlhProfile.custom) {
    return {
      ...ploBase,
      openPct: clamp((nlhProfile.openPct ?? ploBase.openPct) * 1.12, 0.05, 0.85),
      limpPct: clamp(nlhProfile.limpPct ?? ploBase.limpPct, 0, 0.72),
      threeBetPct: clamp((nlhProfile.threeBetPct ?? ploBase.threeBetPct) * 0.82, 0.005, 0.28),
      coldCallPct: clamp((nlhProfile.coldCallPct ?? ploBase.coldCallPct) * 1.08, 0.03, 0.72),
      fourBetPct: clamp((nlhProfile.fourBetPct ?? ploBase.fourBetPct) * 0.8, 0.002, 0.12),
      betLine: clamp((nlhProfile.betLine ?? ploBase.betLine) + 0.03, 0.38, 0.76),
      raiseGuard: nlhProfile.raiseGuard ?? ploBase.raiseGuard,
      bluff: clamp(nlhProfile.bluff ?? ploBase.bluff, 0, 0.42),
      size: nlhProfile.size ?? ploBase.size,
      callBonus: nlhProfile.callBonus ?? ploBase.callBonus,
      aggro: nlhProfile.aggro ?? ploBase.aggro,
      maxRaises: nlhProfile.maxRaises ?? ploBase.maxRaises,
      reRaiseStep: nlhProfile.reRaiseStep ?? ploBase.reRaiseStep,
      custom: true,
    };
  }
  // Preserve per-bot jitter ratio from the selected profile relative to NLH base.
  const ratio = (key) => {
    const b = Number(nlhBase[key]);
    const p = Number(nlhProfile[key]);
    if (!Number.isFinite(b) || b <= 0 || !Number.isFinite(p)) return 1;
    return clamp(p / b, 0.7, 1.3);
  };
  return {
    ...ploBase,
    openPct: clamp(ploBase.openPct * ratio('openPct'), 0.04, 0.85),
    limpPct: clamp(ploBase.limpPct * ratio('limpPct'), 0, 0.72),
    threeBetPct: clamp(ploBase.threeBetPct * ratio('threeBetPct'), 0.005, 0.28),
    coldCallPct: clamp(ploBase.coldCallPct * ratio('coldCallPct'), 0.03, 0.72),
    fourBetPct: clamp(ploBase.fourBetPct * ratio('fourBetPct'), 0.002, 0.12),
    bluff: clamp((ploBase.bluff ?? 0.05) * ratio('bluff'), 0, 0.38),
    aggro: clamp(ploBase.aggro * ratio('aggro'), 0.02, 0.98),
  };
}

// Each playstyle ships 12 profiles (6 male + 6 female from BabyCenter 2026 top
// 60 boy/girl names = 120 unique bots across all 10 archetypes).
export const BOT_PROFILE_COUNT = 12;

const STYLE_NAMES = {
  nit: ['Maverick', 'Camila', 'Liam', 'Nora', 'Elijah', 'Amelia', 'Grayson', 'Evelyn', 'Benjamin', 'Penelope', 'Elias', 'Lainey'],
  tag: ['Julian', 'Aria', 'Cooper', 'Nova', 'Asher', 'Aurora', 'Samuel', 'Luna', 'Levi', 'Eliana', 'James', 'Mila'],
  lag: ['Hudson', 'Scarlett', 'Theo', 'Harper', 'Alexander', 'Emma', 'Mateo', 'Ivy', 'Leo', 'Lily', 'Muhammad', 'Gianna'],
  shark: ['Oliver', 'Willow', 'Wyatt', 'Delilah', 'Lucas', 'Olivia', 'Noah', 'Violet', 'Luke', 'Stella', 'Waylon', 'Avery'],
  calling_station: ['Mason', 'Paisley', 'Santiago', 'Elena', 'Weston', 'Ella', 'Sebastian', 'Iris', 'Luca', 'Sophia', 'Carter', 'Valentina'],
  rock: ['Owen', 'Mia', 'Josiah', 'Layla', 'Daniel', 'Ayla', 'Ethan', 'Sofia', 'Isaiah', 'Zoe', 'Ezra', 'Eleanor'],
  maniac: ['Gabriel', 'Elizabeth', 'Silas', 'Isabella', 'Theodore', 'Charlotte', 'Jack', 'Amara', 'Rowan', 'Lucy', 'Michael', 'Sadie'],
  sss: ['Bennett', 'Chloe', 'Joseph', 'Ava', 'Ezekiel', 'Abigail', 'Atlas', 'Hazel', 'Henry', 'Isla', 'William', 'Riley'],
  deep_stack: ['Enzo', 'Naomi', 'Thomas', 'Zoey', 'Isaac', 'Emilia', 'Caleb', 'Claire', 'David', 'Maya', 'Jackson', 'Alice'],
  donkey: ['Kai', 'Grace', 'Nathan', 'Clara', 'Beau', 'Hannah', 'Miles', 'Madison', 'Jeremiah', 'Brooklyn', 'Logan', 'Ellie'],
};

// Multiplicative offsets that shape one profile out of its style baseline.
const PROFILE_JITTER = [0, 0.05, -0.05, 0.09, -0.09, 0.13, -0.13, 0.03, -0.03, 0.07, -0.07, 0.11];

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

function buildProfile(base, m) {
  return {
    ...base,
    openPct: clamp(base.openPct * (1 + m), 0.03, 0.78),
    limpPct: clamp(base.limpPct * (1 + m * 0.4), 0, 0.6),
    threeBetPct: clamp(base.threeBetPct * (1 - m * 0.5), 0.005, 0.32),
    coldCallPct: clamp(base.coldCallPct * (1 + m * 0.35), 0.02, 0.65),
    fourBetPct: clamp(base.fourBetPct * (1 - m * 0.5), 0.002, 0.14),
    bluff: clamp((base.bluff ?? 0.05) * (1 + m), 0, 0.4),
    aggro: clamp(base.aggro * (1 + m * 0.5), 0.02, 0.98),
  };
}

/** All 12 profiles for one playstyle: stable ids, short single names, varied stats. */
export function botProfilesForStyle(styleId) {
  const baseId = STYLE_PROFILES[styleId] ? styleId : 'tag';
  const base = STYLE_PROFILES[baseId];
  const names = STYLE_NAMES[baseId] || STYLE_NAMES.tag;
  return Array.from({ length: BOT_PROFILE_COUNT }, (_, i) => ({
    id: `${baseId}-${i + 1}`,
    styleId: baseId,
    name: names[i],
    profile: buildProfile(base, PROFILE_JITTER[i]),
  }));
}

/** All 120 named bot profiles across every archetype. */
export function allBotProfiles() {
  return Object.keys(STYLE_PROFILES).flatMap((id) => botProfilesForStyle(id));
}

export function findBotProfile(profileId) {
  if (!profileId) return null;
  if (String(profileId).startsWith('custom:')) {
    const custom = getCustomBot(profileId);
    if (!custom) return null;
    return {
      id: `custom:${custom.id}`,
      styleId: `custom:${custom.id}`,
      name: custom.name,
      shortLabel: custom.shortLabel,
      color: custom.color,
      custom: true,
      profile: customBotToEngineProfile(custom),
    };
  }
  const styleId = String(profileId).replace(/-\d+$/, '');
  return botProfilesForStyle(styleId).find((p) => p.id === profileId) || null;
}

/**
 * Pick a distinct profile for every bot. Bots sharing a style get different
 * profiles from that style's 12 before any profile is reused.
 */
export function assignProfiles(styleIds, rng = Math.random) {
  const used = {};
  return (styleIds || []).map((styleId) => {
    if (String(styleId || '').startsWith('custom:')) {
      const custom = getCustomBot(styleId);
      if (custom) {
        return {
          id: `custom:${custom.id}`,
          styleId: `custom:${custom.id}`,
          name: custom.name,
          shortLabel: custom.shortLabel,
          color: custom.color,
          custom: true,
          profile: customBotToEngineProfile(custom),
        };
      }
    }
    const profiles = botProfilesForStyle(resolveStyle(styleId, rng));
    const taken = used[profiles[0].styleId] || new Set();
    let candidates = profiles.filter((p) => !taken.has(p.id));
    if (!candidates.length) candidates = profiles;
    const pick = candidates[Math.floor(rng() * candidates.length)];
    taken.add(pick.id);
    used[profiles[0].styleId] = taken;
    return pick;
  });
}

// Live tables play a touch looser and 3-bet less than online ones.
export function liveTuning(profile) {
  return {
    ...profile,
    openPct: clamp(profile.openPct * 1.06, 0.03, 0.8),
    limpPct: clamp(profile.limpPct * 1.06, 0, 0.4),
    threeBetPct: profile.threeBetPct * 0.8,
    fourBetPct: profile.fourBetPct * 0.85,
    coldCallPct: clamp(profile.coldCallPct * 1.04, 0.02, 0.55),
  };
}

/**
 * Difficulty is more than an equity-noise knob. Each tier turns on a set of
 * behaviours in botStrategy: position awareness, short-stack push/fold, board
 * texture, draw odds, bet sizing, HUD reads and how often it blunders.
 */
const DIFFICULTY_TUNING = {
  easy: {
    noise: 0.19, iters: 60, bluffMul: 0.72, mistake: 0.30,
    positionAware: false, shortStack: 'none', texture: 'none', drawOdds: false,
    sizing: 'erratic', hud: 'none', hudMinHands: Infinity, maxRaises: 1,
    overvaluePairs: true, fitOrFold: false,
    preflopLooseness: 1.38, callStationBias: 0.16,
  },
  medium: {
    noise: 0.08, iters: 220, bluffMul: 0.80, mistake: 0.11,
    positionAware: true, shortStack: 'shove_fold', texture: 'basic', drawOdds: true,
    sizing: 'standard', hud: 'outliers', hudMinHands: 30, maxRaises: 2,
    overvaluePairs: false, fitOrFold: false,
    preflopLooseness: 1.06, callStationBias: 0.02,
  },
  hard: {
    noise: 0.045, iters: 380, bluffMul: 0.88, mistake: 0.055,
    positionAware: true, shortStack: 'charts', texture: 'sized', drawOdds: true,
    sizing: 'stack_scaled', hud: 'core', hudMinHands: 20, maxRaises: 3,
    overvaluePairs: false, fitOrFold: false,
    preflopLooseness: 1.0, callStationBias: 0.01,
  },
  pro: {
    noise: 0.008, iters: 700, bluffMul: 1.0, mistake: 0.002,
    positionAware: true, shortStack: 'charts_iso', texture: 'advanced', drawOdds: true,
    sizing: 'geometric', hud: 'full', hudMinHands: 8, maxRaises: 4,
    overvaluePairs: false, fitOrFold: false,
    preflopLooseness: 1.0, callStationBias: 0,
  },
};

export function difficultyTuning(id) {
  return DIFFICULTY_TUNING[id] || DIFFICULTY_TUNING.medium;
}

export function resolveStyle(styleId, rng = Math.random) {
  if (styleId && String(styleId).startsWith('custom:')) {
    if (getCustomBot(styleId)) return styleId;
  }
  if (styleId && styleId !== 'random' && STYLE_PROFILES[styleId]) return styleId;
  const ids = Object.keys(STYLE_PROFILES);
  return ids[Math.floor(rng() * ids.length)];
}

/** Parse one style count: "2" (exact) or "2-3" (range). Blank means 0. */
export function parseStyleSpec(text) {
  const t = String(text ?? '').trim();
  if (!t) return { min: 0, max: 0 };
  const m = t.match(/^(\d+)\s*(?:-\s*(\d+))?$/);
  if (!m) return null;
  const min = Number(m[1]);
  const max = m[2] == null ? min : Number(m[2]);
  if (max < min) return null;
  return { min, max };
}

/**
 * Turn per-style counts/ranges into one style per bot.
 * Bots not covered by the counts are filled in as random players, so the mix
 * always fills the table; only impossible or malformed counts are an error.
 */
export function assignStyles(specs, count, rng = Math.random) {
  const parsed = {};
  const excluded = new Set();
  let minSum = 0;
  for (const [id, text] of Object.entries(specs || {})) {
    const raw = String(text ?? '').trim();
    const spec = parseStyleSpec(raw);
    const label = BOT_STYLES.find((s) => s.id === id)?.label || id;
    if (!spec) return { error: `${label}: use a number like 2 or a range like 2-3.` };
    parsed[id] = spec;
    minSum += spec.min;
    if (raw !== '' && spec.max === 0) {
      excluded.add(id);
    }
  }
  if (minSum > count) {
    return { error: `Those counts need at least ${minSum} bots, but the table has ${count}.` };
  }
  const counts = {};
  Object.entries(parsed).forEach(([id, spec]) => { counts[id] = spec.min; });
  let budget = count - minSum;
  // Ranges take the leftover seats first, then anything still open goes random.
  let guard = 0;
  while (budget > 0 && guard++ < 1000) {
    const room = Object.keys(parsed).filter((id) => counts[id] < parsed[id].max);
    if (!room.length) break;
    const pick = room[Math.floor(rng() * room.length)];
    counts[pick] += 1;
    budget -= 1;
  }
  const pool = [];
  Object.entries(counts).forEach(([id, n]) => { for (let i = 0; i < n; i++) pool.push(id); });
  if (pool.length < count) {
    const allowedStyles = Object.keys(STYLE_PROFILES).filter((id) => !excluded.has(id));
    if (!allowedStyles.length) {
      return { error: 'All playstyles are set to 0. Leave at least one blank or enter a count above 0.' };
    }
    while (pool.length < count) {
      pool.push(allowedStyles[Math.floor(rng() * allowedStyles.length)]);
    }
  }
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return { styles: pool };
}

export function styleProfile(styleId) {
  return STYLE_PROFILES[styleId] || STYLE_PROFILES.tag;
}

/**
 * Decide an action for one bot. Ranges and sizing live in botStrategy; this
 * wrapper resolves the style and applies the difficulty tuning.
 */
export function decideBotAction({ hand, playerIndex, holeCards, styleId, difficulty, profile, hud = null, hudByPlayer = null, live = false, tilt = 0, liveMemory = null, rng = Math.random }) {
  const isPLO = Boolean(hand && (hand.variant === 'plo' || hand.variant === 'plo5' || hand.variant === 'plo6' || hand.variant === 'plo8'));
  const baseTuning = difficultyTuning(difficulty);
  const tuning = isPLO
    ? { ...baseTuning, iters: PLO_DIFFICULTY_ITERS[difficulty] || PLO_DIFFICULTY_ITERS.medium }
    : baseTuning;
  const resolvedStyle = resolveStyle(styleId, rng);
  let activeStyleId = styleId && styleId !== 'random' ? styleId : resolvedStyle;
  let resolved = isPLO
    ? applyPloProfileOverlay(profile, resolvedStyle)
    : (profile || styleProfile(resolvedStyle));
  const bb = hand?.bigBlind || 1;
  const cp = hand?.players?.[playerIndex];
  const cpStart = cp ? (cp.initialStack != null ? cp.initialStack : (cp.stack || 0) + (cp.totalBet || 0)) : 0;
  const activeOpps = (hand?.players || []).filter((p, idx) => idx !== playerIndex && p.status !== 'folded');
  const maxOppStart = activeOpps.length
    ? Math.max(...activeOpps.map((p) => (p.initialStack != null ? p.initialStack : (p.stack || 0) + (p.totalBet || 0))))
    : cpStart;
  const effStackBB = Math.min(cpStart, maxOppStart) / bb;
  // Deep-stack specialist transitions into Shark below 80 BB so it stays effective late.
  if (resolved?.deepStack && effStackBB < 80) {
    resolved = isPLO ? { ...PLO_STYLE_PROFILES.shark } : STYLE_PROFILES.shark;
    activeStyleId = 'shark';
  }
  const minChip = live ? minChipForBlinds(bb) : 1;
  if (live) resolved = liveTuning(resolved);
  return decideFromRanges({
    hand,
    playerIndex,
    holeCards,
    styleId: activeStyleId,
    difficulty: difficulty || 'medium',
    effStackBB,
    profile: resolved,
    tuning,
    hud,
    hudByPlayer,
    live,
    tilt,
    liveMemory,
    minChip,
    rng,
  });
}
