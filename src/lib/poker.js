// Pure poker engine helpers for the action tracker.
import { minChipInPlay, isMakeableBet } from './chipMath.js';

export const RANKS = ['2','3','4','5','6','7','8','9','T','J','Q','K','A'];
export const SUITS = ['s','h','d','c'];
export const SUIT_SYMBOL = { s: '♠', h: '♥', d: '♦', c: '♣', r: '★', b: '☆' };
export const SUIT_RED = { s: false, h: true, d: true, c: false, r: true, b: false };

export const POS = {
  2: ['BTN', 'BB'],
  3: ['BTN', 'SB', 'BB'],
  4: ['BTN', 'SB', 'BB', 'CO'],
  5: ['BTN', 'SB', 'BB', 'HJ', 'CO'],
  6: ['BTN', 'SB', 'BB', 'UTG', 'HJ', 'CO'],
  7: ['BTN', 'SB', 'BB', 'UTG', 'LJ', 'HJ', 'CO'],
  8: ['BTN', 'SB', 'BB', 'UTG', '+1', 'LJ', 'HJ', 'CO'],
  9: ['BTN', 'SB', 'BB', 'UTG', '+1', '+2', 'LJ', 'HJ', 'CO'],
  10: ['BTN', 'SB', 'BB', 'UTG', '+1', '+2', '+3', 'LJ', 'HJ', 'CO'],
  11: ['BTN', 'SB', 'BB', 'UTG', '+1', '+2', '+3', '+4', 'LJ', 'HJ', 'CO'],
  12: ['BTN', 'SB', 'BB', 'UTG', '+1', '+2', '+3', '+4', '+5', 'LJ', 'HJ', 'CO'],
};

// Straddle mode: 'none' | 'utg' (UTG posts) | 'mississippi' (any player may post,
// by BTN-first priority; action starts left of the straddler, who acts last).
export function normalizeStraddleType(config = {}) {
  if (config.straddleType === 'mississippi' || config.straddleType === 'utg' || config.straddleType === 'none') {
    return config.straddleType;
  }
  return (config.allowStraddle || config.mandatoryStraddle) ? 'utg' : 'none';
}

// Players in Mississippi-straddle priority order: BTN first, then clockwise
// (CO, HJ, ... by seat order) all the way around to SB last.
export function straddlePriorityList(hand) {
  if (!hand || !Array.isArray(hand.players) || hand.players.length === 0) return [];
  const n = hand.players.length;
  const labels = POS[n] || POS[10];
  const btnIdx = getButtonIndex(hand);
  const start = btnIdx >= 0 ? btnIdx : 0;
  // Priority: BTN first, then counter-clockwise (CO, HJ, ...), ending at SB.
  // POS offsets from the button run clockwise (BTN, SB, BB, UTG, ..., CO),
  // so the priority order is offset 0 followed by n-1 down to 1.
  const offsets = [0];
  for (let off = n - 1; off >= 1; off--) offsets.push(off);
  return offsets.map((off) => {
    const idx = (start + off) % n;
    return { index: idx, player: hand.players[idx], label: labels[off] || '' };
  });
}

export const STREET_ORDER = ['preflop', 'flop', 'turn', 'river', 'ocean'];
export const STREET_LABEL = { preflop: 'Preflop', flop: 'Flop', turn: 'Turn', river: 'River', ocean: 'Ocean' };

export const VARIANTS = {
  nlh: { label: "Hold'em", group: 'holdem', holeSize: 2, deck: 'full' },
  plo: { label: 'Omaha 4', group: 'omaha', holeSize: 4, deck: 'full' },
  short_deck: { label: 'Short Deck', group: 'holdem', holeSize: 2, deck: 'short' },
  pineapple: { label: 'Pineapple', group: 'holdem', holeSize: 3, deck: 'full' },
  lazy_pineapple: { label: 'Lazy Pineapple', group: 'holdem', holeSize: 3, deck: 'full' },
  crazy_pineapple: { label: 'Crazy Pineapple', group: 'holdem', holeSize: 3, deck: 'full' },
  super_holdem: { label: "Super Hold'em", group: 'holdem', holeSize: 3, deck: 'full' },
  plo5: { label: 'Omaha 5', group: 'omaha', holeSize: 5, deck: 'full' },
  plo6: { label: 'Omaha 6', group: 'omaha', holeSize: 6, deck: 'full' },
  plo4: { label: 'Omaha 4', group: 'omaha', holeSize: 4, deck: 'full' },
  dramaha: { label: 'Dramaha', group: 'dramaha', holeSize: 5, deck: 'full' },
  plo8: { label: 'Omaha Hi/Lo', group: 'omaha', holeSize: 4, deck: 'full' },
  second_best: { label: '2nd Best', group: 'degen', holeSize: 2, deck: 'full' },
  three_two_one: { label: '3-2-1', group: 'degen', holeSize: 2, deck: 'full' },
  ocean: { label: 'Ocean', group: 'degen', holeSize: 2, deck: 'full' },
  showtime: { label: "Naked Hold 'Em", group: 'extra_info', holeSize: 2, deck: 'full' },
  pirate_poker: { label: 'Pirate Poker', group: 'extra_info', holeSize: 2, deck: 'full', exposeOne: true },
  mandatory_3bet: { label: 'Mandatory 3-Bet', group: 'mandatory', holeSize: 2, deck: 'full' },
  mandatory_raise: { label: 'Mandatory Raise', group: 'mandatory', holeSize: 2, deck: 'full' },
  // All-In or Fold: tiny starting stacks, preflop shove-or-fold only, then dealt out.
  nlh_aof: { label: 'NLH AoF', group: 'aof', holeSize: 2, deck: 'full', allInOrFold: true, defaultStackBB: 8 },
  plo_aof: { label: 'PLO AoF', group: 'omaha', holeSize: 4, deck: 'full', allInOrFold: true, defaultStackBB: 4 },
  bomb_pot: { label: 'Bomb Pot', group: 'degen', holeSize: 2, deck: 'full' },
  double_board_bomb_pot: { label: 'Double Board Bomb Pot', group: 'degen', holeSize: 2, deck: 'full' },
  red_river: { label: 'Red River', group: 'degen', holeSize: 2, deck: 'full' },
  win_button: { label: 'Win the Button', group: 'degen', holeSize: 2, deck: 'full' },
  deuces_wild: { label: 'Deuces Wild', group: 'degen', holeSize: 2, deck: 'full' },
  indian_poker: { label: 'Indian Poker', group: 'degen', holeSize: 1, deck: 'full', singleStreet: true, noBoard: true },
};

export const GAME_TYPES = { nl: 'No Limit', pl: 'Pot Limit' };

export function variantMeta(v) {
  if (v === 'holdem') return VARIANTS.nlh;
  return VARIANTS[v] || VARIANTS.nlh;
}

export function isBombPotVariant(v) {
  return v === 'bomb_pot' || v === 'double_board_bomb_pot';
}

export function isIndianPokerVariant(v) {
  return v === 'indian_poker';
}

export function isNoBoardVariant(v) {
  const meta = variantMeta(v);
  return meta.group === 'low' || !!meta.noBoard;
}

export const INDIAN_POKER_DEFAULT_CONFIG = {
  deckType: 'standard_52', // 'standard_52' | 'short_20'
  reshuffleTiming: 'every_hand',
  jokers: 'off', // 'off' | 'highest' | 'lowest'
  foldPenaltyEnabled: false,
  foldPenaltyMode: 'multiplier', // 'multiplier' | 'fixed'
  foldPenaltyMultiplier: 5,
  foldPenaltyFixed: 10,
  foldPenaltyDestination: 'rollover', // 'rollover' | 'direct'
  tieBreaker: 'split', // 'split' | 'rollover' | 'suit_rank'
  headsUpAutoSwitch: false,
};

export function normalizeIndianPokerConfig(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const deckType = src.deckType === 'short_20' ? 'short_20' : 'standard_52';
  const reshuffleTiming = 'every_hand';
  const jokers = (src.jokers === 'highest' || src.jokers === 'lowest') ? src.jokers : 'off';
  const foldPenaltyEnabled = !!src.foldPenaltyEnabled;
  const foldPenaltyMode = src.foldPenaltyMode === 'fixed' ? 'fixed' : 'multiplier';
  const multNum = Number(src.foldPenaltyMultiplier);
  const foldPenaltyMultiplier = Number.isFinite(multNum) && multNum > 0 ? multNum : 5;
  const fixedNum = Number(src.foldPenaltyFixed);
  const foldPenaltyFixed = Number.isFinite(fixedNum) && fixedNum >= 0 ? fixedNum : 10;
  const foldPenaltyDestination = src.foldPenaltyDestination === 'direct' ? 'direct' : 'rollover';
  let tieBreaker = (src.tieBreaker === 'rollover' || src.tieBreaker === 'suit_rank') ? src.tieBreaker : 'split';
  if (deckType === 'short_20' && tieBreaker === 'suit_rank') {
    tieBreaker = 'split';
  }
  const headsUpAutoSwitch = !!src.headsUpAutoSwitch;
  return {
    deckType,
    reshuffleTiming,
    jokers,
    foldPenaltyEnabled,
    foldPenaltyMode,
    foldPenaltyMultiplier,
    foldPenaltyFixed,
    foldPenaltyDestination,
    tieBreaker,
    headsUpAutoSwitch,
  };
}

export const INDIAN_POKER_SHORT_20_RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', 'T'];
export const INDIAN_POKER_SHORT_20_SUITS = ['s', 'h']; // Set 1 ('s') & Set 2 ('h')

export function buildIndianPokerDeck(ipConfig = {}) {
  const cfg = normalizeIndianPokerConfig(ipConfig);
  const deck = [];
  if (cfg.deckType === 'short_20') {
    for (const r of INDIAN_POKER_SHORT_20_RANKS) {
      for (const s of INDIAN_POKER_SHORT_20_SUITS) {
        deck.push({ rank: r, suit: s });
      }
    }
  } else {
    for (const r of RANKS) {
      for (const s of SUITS) {
        deck.push({ rank: r, suit: s });
      }
    }
  }
  if (cfg.jokers !== 'off') {
    deck.push({ rank: 'JK', suit: 'r' });
    deck.push({ rank: 'JK', suit: 'b' });
  }
  return deck;
}

export function indianPokerRemainingDeck(hand, extraUsedCards = []) {
  const ipCfg = normalizeIndianPokerConfig(hand?.indianPokerConfig);
  const deck = buildIndianPokerDeck(ipCfg);
  const used = new Set();
  if (ipCfg.reshuffleTiming === 'burn_used' && Array.isArray(hand?.burnedCards)) {
    for (const c of hand.burnedCards) {
      if (c && c.rank && c.suit) used.add(c.rank + c.suit);
    }
  }
  if (Array.isArray(extraUsedCards)) {
    for (const c of extraUsedCards) {
      if (c && c.rank && c.suit) used.add(c.rank + c.suit);
    }
  }
  return deck.filter((c) => !used.has(c.rank + c.suit));
}

export function indianPokerRankDisplay(r, handOrCfg) {
  if (r === 'JK') return 'JKR';
  if (r === 'T') return '10';
  const cfg = handOrCfg?.indianPokerConfig || handOrCfg;
  if (r === 'A' && (cfg?.deckType === 'short_20' || handOrCfg === 'short_20')) return '1';
  return r;
}

const INDIAN_SUIT_RANK = { s: 4, h: 3, d: 2, c: 1 };

export function indianPokerCardScore(card, ipConfig = {}) {
  const cfg = normalizeIndianPokerConfig(ipConfig);
  if (!card) return [0, 0];
  if (card.rank === 'JK') {
    const rv = cfg.jokers === 'highest' ? 100 : (cfg.jokers === 'lowest' ? 0 : -1);
    return [rv, 0];
  }
  const rv = cfg.deckType === 'short_20'
    ? (card.rank === 'A' ? 1 : (RV[card.rank] || 0))
    : (RV[card.rank] || 0);
  const sv = (cfg.tieBreaker === 'suit_rank' && cfg.deckType === 'standard_52')
    ? (INDIAN_SUIT_RANK[card.suit] || 0)
    : 0;
  return [rv, sv];
}

export function isIndianPokerTopCard(card, ipConfig = {}) {
  const cfg = normalizeIndianPokerConfig(ipConfig);
  if (!card) return false;
  if (cfg.jokers === 'highest') return card.rank === 'JK';
  if (cfg.deckType === 'short_20') return card.rank === 'T' || card.rank === '10';
  return card.rank === 'A';
}

export function indianPokerTopCardLabel(ipConfig = {}) {
  const cfg = normalizeIndianPokerConfig(ipConfig);
  if (cfg.jokers === 'highest') return 'Joker';
  if (cfg.deckType === 'short_20') return '10';
  return 'Ace';
}

// Omaha-family (non-AoF) and Dramaha games are always played pot limit.
export function isPotLimitVariant(v) {
  const meta = variantMeta(v);
  if (meta.allInOrFold) return false;
  return meta.group === 'omaha' || meta.group === 'dramaha';
}

// Degen / extra-information / mandatory-action variants are Action Tracking
// only for now: their special rules have no GO Mode handling.
export const GO_UNSUPPORTED_GROUPS = ['degen', 'extra_info', 'mandatory', 'aof'];

export function goModeSupported(v) {
  return !isAllInOrFoldVariant(v) && !GO_UNSUPPORTED_GROUPS.includes(variantMeta(v).group);
}

// All-In or Fold variants: preflop the only options are all-in or fold.
export function isAllInOrFoldVariant(v) {
  return !!variantMeta(v).allInOrFold;
}

export function aofDefaultStackBB(v) {
  return variantMeta(v).defaultStackBB || null;
}

// Pineapple games are dealt three cards and discard one at some point:
// Pineapple before the flop, Crazy Pineapple after the flop, Lazy Pineapple on the river.
export function goDiscardStage(hand) {
  if (!hand || hand.cpDiscarded) return null;
  if (hand.variant === 'pineapple') return 'preflop';
  if (hand.variant === 'crazy_pineapple') return 'flop';
  if (hand.variant === 'lazy_pineapple') return 'river';
  return null;
}

// Rebuy eligibility for a single player; null means allowed, a string is the reason it is blocked.
export function rebuyBlocker(hand, player, level) {
  const rules = hand?.rebuyRules || {};
  const rebuyChips = Number(hand?.rebuyChips) || 0;
  const activeLevel = (Number(level ?? hand?.blindLevel) || 0) + 1;

  const timeLimit = rules.timeLimitEnabled ?? rules.timeCapEnabled;
  const cutoffLevel = Number(rules.timeCutoffLevel ?? rules.timeCapLevel) || 4;
  if (timeLimit && activeLevel > cutoffLevel) {
    return `Cutoff passed (lvl ${cutoffLevel})`;
  }
  if (!player) return 'No player';
  if (rules.stackCapEnabled) {
    const cap = Number(rules.stackCapAmount) || rebuyChips;
    if (cap > 0 && (Number(player.stack) || 0) > cap) return `Stack above ${cap}`;
  }
  // The live game and the MTT director use different keys for the same cap.
  if (rules.maxRebuysEnabled ?? rules.cappedRebuysEnabled) {
    const max = Number(rules.maxRebuys) || 0;
    if (max > 0 && (Number(player.rebuys) || 0) >= max) return `Max ${max} rebuys used`;
  }
  return null;
}

export { minChipInPlay, isMakeableBet } from './chipMath.js';

export function suggestAnte(bb) {
  bb = Number(bb) || 0;
  if (bb < 200) return 0;
  const raw = bb / 8;
  const inc = bb >= 800 ? 100 : bb >= 400 ? 50 : 25;
  return Math.max(inc, Math.round(raw / inc) * inc);
}

export function parseAmount(raw) {
  if (raw == null || raw === '') return null;
  if (typeof raw === 'number') return isFinite(raw) && !isNaN(raw) ? raw : null;
  let s = String(raw).trim().replace(/,/g, '');
  if (s === '') return null;
  s = s.replace(/^[^0-9.]+/, '').trim();
  if (s === '') return null;
  let mult = 1;
  const last = s.slice(-1).toLowerCase();
  if (last === 'k') {
    mult = 1000;
    s = s.slice(0, -1).trim();
  } else if (last === 'm') {
    mult = 1000000;
    s = s.slice(0, -1).trim();
  } else if (last === 'b') {
    mult = 1000000000;
    s = s.slice(0, -1).trim();
  }
  const v = Number(s);
  if (!isFinite(v) || isNaN(v)) return null;
  return Math.round(v * mult * 100) / 100;
}

export function playableLevelNumber(schedule, blindLevel) {
  const idx = Number(blindLevel) || 0;
  if (!Array.isArray(schedule) || !schedule.length) return idx + 1;
  let count = 0;
  for (let i = 0; i <= idx && i < schedule.length; i++) {
    if (schedule[i]?.type !== 'break' && schedule[i]?.type !== 'color_up') count++;
  }
  return Math.max(1, count);
}

export function calcAnteForType(anteType, bigBlind, levelAnte, bbaEarlyHalfAnte = false, bbaEarlyHalfAnteLevel = 2, currentLevelNum = 1) {
  const bb = parseAmount(bigBlind) ?? Number(bigBlind) ?? 0;
  const lAnte = parseAmount(levelAnte) ?? Number(levelAnte) ?? 0;
  if (anteType === 'bba') {
    if (bbaEarlyHalfAnte && currentLevelNum <= (Number(bbaEarlyHalfAnteLevel) || 2)) {
      return 0;
    }
    return bb;
  }
  if (anteType === 'btn_ante') return bb;
  if (anteType === 'sb_half_ante') return Math.round(bb * 0.5 * 100) / 100;
  if (anteType === 'traditional') {
    if (levelAnte === '' || levelAnte == null) return 0;
    const parsed = parseAmount(levelAnte) ?? Number(levelAnte);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  }
  return 0;
}

// Short Deck in this app posts the sheet's small blind as a per-player ante and
// the sheet's big blind as the button's total commitment for the level.
export function shortDeckPosting(config = {}) {
  const bb = Number(config.bigBlind) || 0;
  const ante = Number(config.anteAmount) || (bb > 0 ? bb / 2 : (config.mode === 'cash' ? 1 : 1));
  const btnTotal = bb > 0 ? bb : ante * 2;
  return { ante, btnTotal, btnExtra: Math.max(0, btnTotal - ante) };
}

export function anteForLevel(hand, bigBlind, levelAnte, levelSmallBlind, levelNum = 1) {
  if (hand?.variant === 'short_deck') {
    const sb = parseAmount(levelSmallBlind) ?? Number(levelSmallBlind);
    if (sb > 0) return sb;
    return Number(hand.anteAmount) || Number(hand.bigBlind) / 2 || 1;
  }
  return calcAnteForType(hand?.anteType, bigBlind, levelAnte, hand?.bbaEarlyHalfAnte, hand?.bbaEarlyHalfAnteLevel, levelNum);
}

export function formatBlinds(hand) {
  if (!hand) return '';
  const isTourney = hand.mode === 'tournament';
  const cur = isTourney ? '' : (hand.currency || '');
  const fmt = (v) => `${cur}${formatKM(v)}`;

  if (hand.bombPot || isBombPotVariant(hand.variant)) {
    const bombAmt = hand.bombAmount || hand.anteAmount || (hand.bigBlind ? hand.bigBlind * 5 : 0);
    const label = (hand.doubleBoard || hand.variant === 'double_board_bomb_pot')
      ? 'Double Board Bomb Pot'
      : 'Bomb Pot';
    return `${fmt(bombAmt)} Ante (${label})`;
  }
  if (hand.variant === 'indian_poker') {
    const anteAmt = Number(hand.anteAmount) || 0;
    const ipCfg = normalizeIndianPokerConfig(hand.indianPokerConfig);
    const huBtn = !!(hand.headsUpAutoSwitchActive || (ipCfg.headsUpAutoSwitch && (hand.players || []).length === 2));
    if (huBtn) {
      return `${fmt(anteAmt)} BTN Blind (Indian Poker)`;
    }
    return `${fmt(anteAmt)} Ante (Indian Poker)`;
  }
  if (hand.variant === 'short_deck') {
    const { ante, btnTotal } = shortDeckPosting(hand);
    return `${fmt(ante)} Ante (BTN ${fmt(btnTotal)})`;
  }

  const sb = fmt(hand.smallBlind);
  const bb = fmt(hand.bigBlind);

  if (hand.anteType === 'four_blinds') {
    const tbVal = hand.thirdBlind || (hand.bigBlind * 2);
    const fbVal = hand.fourthBlind || (hand.bigBlind * 4);
    const tb = fmt(tbVal);
    const fb = fmt(fbVal);
    return `${sb} / ${bb} / ${tb} / ${fb} (4 BLINDS)`;
  }

  if (hand.anteType === 'three_blinds') {
    const tbVal = hand.thirdBlind || (hand.bigBlind * 2);
    const tb = fmt(tbVal);
    return `${sb} / ${bb} / ${tb} (3 BLINDS)`;
  }

  const curLevelNum = playableLevelNumber(hand.blindSchedule, hand.blindLevel);
  const isEarlyNoAnte = hand.anteType === 'bba' && hand.bbaEarlyHalfAnte && curLevelNum <= (Number(hand.bbaEarlyHalfAnteLevel) || 2);
  if (isEarlyNoAnte) {
    return `${sb} / ${bb}`;
  }

  const activeCount = (hand.players || []).filter((p) => p.status !== 'eliminated' && p.status !== 'out').length;
  const isShortHandedSB = hand.sbHalfAnteShortHanded && activeCount < (Number(hand.shortHandedThreshold) || 5);
  const effectiveAnte = hand.anteType === 'bba' && isShortHandedSB ? 'sb_half_ante' : hand.anteType;

  if (effectiveAnte === 'sb_half_ante') {
    const halfAmt = Math.round((Number(hand.bigBlind) || 0) * 0.5 * 100) / 100;
    const halfStr = fmt(halfAmt);
    return `${sb} / ${bb} - ${halfStr} (BBA 1/2 ANTE)`;
  }

  if (effectiveAnte === 'btn_ante') {
    const btnAmt = hand.anteAmount || hand.bigBlind;
    const btnStr = fmt(btnAmt);
    return `${sb} / ${bb} - ${btnStr} (BTN ANTE)`;
  }

  if (effectiveAnte === 'bba') {
    const bbaAmt = hand.anteAmount || hand.bigBlind;
    const bba = fmt(bbaAmt);
    return `${sb} / ${bb} - ${bba} (BBA)`;
  }

  if (effectiveAnte === 'traditional' && (parseAmount(hand.anteAmount) ?? Number(hand.anteAmount)) > 0) {
    const ante = fmt(hand.anteAmount);
    return `${sb} / ${bb} / ${ante} (ANTE)`;
  }

  return `${sb} / ${bb}`;
}

export function getSmallestChip(hand) {
  if (!hand) return 25;
  if (Array.isArray(hand.chipDenominations) && hand.chipDenominations.length > 0) {
    const valid = hand.chipDenominations.map(Number).filter((d) => d > 0);
    if (valid.length > 0) return Math.min(...valid);
  }
  return Number(hand.smallBlind) || Number(hand.anteAmount) || Number(hand.bombAmount) || 25;
}

export function getSmallestChipInPlay(hand) {
  const active = minChipInPlay(hand);
  if (active != null && active > 0) return active;
  return getSmallestChip(hand);
}

function formatNumberTrimmed(n, maxDecimals) {
  if (maxDecimals <= 0) return String(Math.round(n));
  const rounded = Number(n.toFixed(maxDecimals));
  return String(rounded);
}

export function formatKWithDec(n, sym = '', sign = '') {
  const k = n / 1000;
  const rounded = Math.round(k * 10) / 10;
  const kStr = rounded % 1 === 0 ? rounded.toFixed(0) : rounded.toFixed(1);
  return `${sign}${sym}${kStr}K`;
}

/**
 * Compact stack shorthand for player tags: full number under 1K, one-decimal K
 * up to 100K, whole K up to 1M, one-decimal M up to 10M, then whole M.
 */
export function approxChips(val) {
  const abs = Math.abs(Number(val) || 0);
  if (abs < 1000) return abs.toLocaleString('en-US');
  if (abs < 100000) {
    const k = Math.round((abs / 1000) * 10) / 10;
    return `${k % 1 === 0 ? k.toFixed(0) : k.toFixed(1)}K`;
  }
  if (abs < 1000000) {
    const k = Math.round(abs / 1000);
    return k >= 1000 ? '1M' : `${k}K`;
  }
  if (abs < 10000000) {
    const m = Math.round((abs / 1000000) * 10) / 10;
    return `${m % 1 === 0 ? m.toFixed(0) : m.toFixed(1)}M`;
  }
  if (abs < 1000000000) {
    const m = Math.round(abs / 1000000);
    return m >= 1000 ? '1B' : `${m}M`;
  }
  const b = Math.round((abs / 1000000000) * 10) / 10;
  return `${b % 1 === 0 ? b.toFixed(0) : b.toFixed(1)}B`;
}

export function formatKM(val) {
  if (val == null || val === '') return '';
  const n = typeof val === 'number' ? val : (parseAmount(val) ?? Number(val));
  if (isNaN(n) || !isFinite(n)) return String(val);
  const absN = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (absN >= 1000000000) {
    const b = absN / 1000000000;
    return `${sign}${b % 1 === 0 ? b.toFixed(0) : b.toFixed(1)}B`;
  }
  if (absN >= 100000000) {
    return `${sign}${Math.round(absN / 1000000)}M`;
  }
  if (absN >= 1000000) {
    const m = absN / 1000000;
    const mStr = Math.round(m * 10) / 10;
    return `${sign}${mStr % 1 === 0 ? mStr.toFixed(0) : mStr.toFixed(1)}M`;
  }
  if (absN >= 100000) {
    return `${sign}${Math.round(absN / 1000)}K`;
  }
  if (absN >= 1000) {
    const k = absN / 1000;
    const kStr = Math.round(k * 10) / 10;
    return `${sign}${kStr % 1 === 0 ? kStr.toFixed(0) : kStr.toFixed(1)}K`;
  }
  return `${sign}${absN.toLocaleString('en-US')}`;
}

const SUIT_SORT_ORDER = { s: 0, h: 1, d: 2, c: 3 };

export function sortHoleCards(cards) {
  if (!Array.isArray(cards)) return cards;
  return [...cards].sort((a, b) => {
    if (!a || !b) return 0;
    const rankDiff = (RANKS.indexOf(b.rank) ?? -1) - (RANKS.indexOf(a.rank) ?? -1);
    if (rankDiff !== 0) return rankDiff;
    return (SUIT_SORT_ORDER[a.suit] ?? 99) - (SUIT_SORT_ORDER[b.suit] ?? 99);
  });
}

export function formatPlayerTagAmount(val, currency = '', hand = null, _unused = false, displayUnit = 'chips') {
  if (val == null || val === '') return '';
  const n = Number(val);
  if (!isFinite(n)) return '';
  const absN = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  const isTourney = hand?.mode === 'tournament';
  const sym = isTourney ? '' : (currency || '');
  const activeUnit = displayUnit || hand?.displayUnit || 'chips';

  // 'both' is used at an all-in when players picked different stack units.
  if (activeUnit === 'both') {
    const chipsStr = formatPlayerTagAmount(val, currency, hand, false, 'chips');
    const bbVal = Number(hand?.bigBlind) || 0;
    if (bbVal > 0) {
      const bbs = absN / bbVal;
      const rounded = absN > 0 && bbs < 1 ? '<1' : String(Math.round(bbs));
      return `${chipsStr} (${rounded} BB)`;
    }
    return chipsStr;
  }

  // In Big Blinds mode: round to 1 BB without a terminating zero, show <1 BB if stack < 1 BB
  if (activeUnit === 'bb') {
    const bbVal = Number(hand?.bigBlind) || 0;
    if (bbVal > 0) {
      const bbs = absN / bbVal;
      if (absN > 0 && bbs < 1) {
        return `${sign}<1 BB`;
      }
      const rounded = Math.round(bbs);
      return `${sign}${rounded} BB`;
    }
  }

  // Below 1K: full number without terminating zeros
  if (absN < 1000) {
    const trimmed = Number(absN.toFixed(2));
    const numStr = trimmed.toLocaleString('en-US', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    });
    return `${sign}${sym}${numStr}`;
  }

  // 1K-99,999: K, 1 decimal without terminating .0
  if (absN < 100000) {
    const k = absN / 1000;
    const rounded = Math.round(k * 10) / 10;
    const kStr = rounded % 1 === 0 ? rounded.toFixed(0) : rounded.toFixed(1);
    return `${sign}${sym}${kStr}K`;
  }

  // 100K-999,999: K, no decimal (1000K rolls over to 1M)
  if (absN < 1000000) {
    const roundedK = Math.round(absN / 1000);
    if (roundedK >= 1000) {
      return `${sign}${sym}1M`;
    }
    return `${sign}${sym}${roundedK}K`;
  }

  // 1M-9,999,999: M, 1 decimal without terminating .0
  if (absN < 10000000) {
    const m = absN / 1000000;
    const rounded = Math.round(m * 10) / 10;
    const mStr = rounded % 1 === 0 ? rounded.toFixed(0) : rounded.toFixed(1);
    return `${sign}${sym}${mStr}M`;
  }

  // 10M-999,999,999: M, no decimal (1000M rolls over to 1B)
  if (absN < 1000000000) {
    const roundedM = Math.round(absN / 1000000);
    if (roundedM >= 1000) {
      return `${sign}${sym}1B`;
    }
    return `${sign}${sym}${roundedM}M`;
  }

  // 1B-9,999,999,999: B, 1 decimal without terminating .0
  if (absN < 10000000000) {
    const b = absN / 1000000000;
    const rounded = Math.round(b * 10) / 10;
    const bStr = rounded % 1 === 0 ? rounded.toFixed(0) : rounded.toFixed(1);
    return `${sign}${sym}${bStr}B`;
  }

  // 10B+: B, no decimal
  return `${sign}${sym}${Math.round(absN / 1000000000)}B`;
}

export function formatSidePotAmount(amt, currency = '', hand = null, displayUnit = 'chips') {
  if (amt == null || amt === '') return '';
  const n = Number(amt);
  if (!isFinite(n)) return '';
  const absN = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  const isTourney = hand?.mode === 'tournament';
  const sym = isTourney ? '' : (currency || '');
  const activeUnit = displayUnit || hand?.displayUnit || 'chips';

  if (activeUnit === 'bb') {
    const bbVal = Number(hand?.bigBlind) || 0;
    if (bbVal > 0) {
      const bbs = absN / bbVal;
      const rounded = Math.round(bbs * 10) / 10;
      const str = rounded % 1 === 0 ? rounded.toFixed(0) : rounded.toFixed(1);
      return `${sign}${str} BB`;
    }
  }

  if (absN < 1000) {
    return `${sign}${sym}${absN}`;
  }
  if (absN < 1000000) {
    const k = absN / 1000;
    const kStr = k >= 100 ? Math.round(k) : (k % 1 === 0 ? k : k.toFixed(1));
    return `${sign}${sym}${kStr}K`;
  }
  const m = absN / 1000000;
  const mStr = m >= 100 ? Math.round(m) : (m % 1 === 0 ? m : m.toFixed(1));
  return `${sign}${sym}${mStr}M`;
}

export function formatBetAmount(val, currency = '', hand = null, displayUnit = 'chips') {
  if (val == null || val === '') return '';
  const n = Number(val);
  if (!isFinite(n)) return '';
  const absN = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  const isTourney = hand?.mode === 'tournament';
  const sym = isTourney ? '' : (currency || '');
  const activeUnit = displayUnit || hand?.displayUnit || 'chips';

  // If in BB mode: round betting amounts to nearest 0.1 BB without trailing zero
  if (activeUnit === 'bb') {
    const bbVal = Number(hand?.bigBlind) || 0;
    if (bbVal > 0) {
      const bbs = absN / bbVal;
      const rounded = Math.round(bbs * 10) / 10;
      const str = rounded % 1 === 0 ? rounded.toFixed(0) : rounded.toFixed(1);
      return `${sign}${str} BB`;
    }
  }

  if (absN < 1000) {
    const hasDec = !Number.isInteger(absN);
    const numStr = absN.toLocaleString('en-US', {
      minimumFractionDigits: hasDec ? 2 : 0,
      maximumFractionDigits: hasDec ? 2 : 0,
    });
    return `${sign}${sym}${numStr}`;
  }
  if (absN < 1000000) {
    const k = absN / 1000;
    if (k >= 100) {
      return `${sign}${sym}${Math.round(k)}K`;
    }
    const rounded = Math.round(k * 100) / 100;
    let kStr;
    if (rounded % 1 === 0) kStr = rounded.toFixed(0);
    else if ((rounded * 10) % 1 === 0) kStr = rounded.toFixed(1);
    else kStr = rounded.toFixed(2);
    return `${sign}${sym}${kStr}K`;
  }
  const m = absN / 1000000;
  if (m >= 100) {
    return `${sign}${sym}${Math.round(m)}M`;
  }
  const roundedM = Math.round(m * 100) / 100;
  let mStr;
  if (roundedM % 1 === 0) mStr = roundedM.toFixed(0);
  else if ((roundedM * 10) % 1 === 0) mStr = roundedM.toFixed(1);
  else mStr = roundedM.toFixed(2);
  return `${sign}${sym}${mStr}M`;
}

export function shortDeckPositions(n) {
  if (n <= 2) return ['BTN', 'UTG'];
  if (n === 3) return ['BTN', 'UTG', 'CO'];
  if (n === 4) return ['BTN', 'UTG', '+1', 'CO'];
  if (n === 5) return ['BTN', 'UTG', '+1', 'HJ', 'CO'];
  if (n === 6) return ['BTN', 'UTG', '+1', 'LJ', 'HJ', 'CO'];
  const middlePlusCount = n - 5;
  const pluses = [];
  for (let i = 1; i <= middlePlusCount; i++) {
    pluses.push(i === 1 ? '+1' : `+${i}`);
  }
  return ['BTN', 'UTG', ...pluses, 'LJ', 'HJ', 'CO'];
}

export function positionForSeat(n, buttonIndex, seatOrderIndex, variant = null) {
  const offset = (seatOrderIndex - buttonIndex + n) % n;
  if (variant === 'short_deck') {
    const sLabels = shortDeckPositions(n);
    return sLabels[offset] || 'P';
  }
  const labels = POS[n] || POS[10];
  return labels[offset] || 'P';
}

export function positions(h) {
  if (!h || !h.players) return [];
  const n = h.players.length;
  const bi = getButtonIndex(h);
  return h.players.map((_, i) => positionForSeat(n, bi, i, h.variant));
}

export function effectiveHoleSize(hand) {
  const variant = (typeof hand === 'string' ? hand : hand?.variant) || 'nlh';
  const meta = variantMeta(variant);
  if (variant === 'pineapple') return 2;
  if (variant === 'lazy_pineapple') return hand?.street === 'river' ? 2 : 3;
  if (variant === 'crazy_pineapple') return hand?.cpDiscarded ? 2 : (hand?.cpNeedsDiscard ? 3 : 2);
  return meta.holeSize;
}

export function holeCardsComplete(hand, cards) {
  if (!cards) return false;
  const variant = hand.variant || 'nlh';
  const need = effectiveHoleSize(hand);
  if (variant === 'lazy_pineapple' && hand.street === 'river') return cards.length === 2 || cards.length === 3;
  return cards.length === need;
}

export function variantRanks(variant, indianPokerConfig = null) {
  if (variant === 'indian_poker') {
    const cfg = normalizeIndianPokerConfig(indianPokerConfig);
    return cfg.deckType === 'short_20' ? INDIAN_POKER_SHORT_20_RANKS : RANKS;
  }
  const meta = variantMeta(variant);
  return meta.deck === 'short' ? ['6', '7', '8', '9', 'T', 'J', 'Q', 'K', 'A'] : RANKS;
}

export const SUIT_COLOR_CLASS = {
  s: 'text-slate-900 font-bold',
  h: 'text-rose-600 font-bold',
  d: 'text-blue-600 font-bold',
  c: 'text-emerald-600 font-bold',
  r: 'text-rose-600 font-bold',
  b: 'text-slate-900 font-bold',
};

export function suitColorClass(suit, suitColors = 2) {
  if (suit === 'r') return 'text-rose-600';
  if (suit === 'b') return 'text-slate-900';
  if (suitColors === 2) {
    if (suit === 'h' || suit === 'd') return 'text-rose-600';
    return 'text-slate-900';
  }
  return SUIT_COLOR_CLASS[suit] || 'text-slate-900 font-bold';
}

export function parseCards(text, allowedRanks, opts = {}) {
  const ranks = allowedRanks || RANKS;
  const rankSet = new Set(ranks);
  const allowJokers = !!opts.allowJokers;
  const oneAsAce = !!opts.oneAsAce;
  const allowRankOnly = !!opts.allowRankOnly;
  const allowedSuits = Array.isArray(opts.allowedSuits) && opts.allowedSuits.length
    ? new Set(opts.allowedSuits)
    : null;
  // Accept space-separated tokens ("As Kd") and glued pairs ("AsKd2c") alike —
  // fast typing during an all-in runout rarely hits the space bar.
  const tokens = [];
  for (const raw of text.trim().split(/\s+/).filter(Boolean)) {
    if (allowJokers && /^(jkr|jk|j1|j2|jkr?[rb★☆]?)$/i.test(raw)) tokens.push(raw);
    else if (/^(10|[1-9TJQKA])[shdc]$/i.test(raw)) tokens.push(raw);
    else if (raw.length >= 4 && raw.length % 2 === 0 && /^[2-9TJQKA][shdc]([2-9TJQKA][shdc])+$/i.test(raw)) {
      for (let i = 0; i < raw.length; i += 2) tokens.push(raw.slice(i, i + 2));
    } else tokens.push(raw);
  }
  const cards = [];
  for (const t of tokens) {
    if (allowJokers) {
      const up = t.toUpperCase();
      if (up === 'JKR' || up === 'JK' || up === 'J1' || up === 'JK★' || up === 'JKR★') {
        cards.push({ rank: 'JK', suit: allowRankOnly ? '' : 'r' });
        continue;
      }
      if (up === 'JKB' || up === 'J2' || up === 'JK☆' || up === 'JKR☆') {
        cards.push({ rank: 'JK', suit: allowRankOnly ? '' : 'b' });
        continue;
      }
    }
    const mSuit = t.match(/^(10|[1-9TJQKA])([shdc])$/i);
    const mRank = !mSuit && allowRankOnly ? t.match(/^(10|[1-9TJQKA])$/i) : null;
    if (!mSuit && !mRank) return { error: `Invalid card: "${t}"` };
    let r = (mSuit ? mSuit[1] : mRank[1]).toUpperCase();
    if (r === '10') r = 'T';
    if (r === '1' && oneAsAce) r = 'A';
    if (!rankSet.has(r)) return { error: `"${t}" is not a valid card for this variant` };
    if (mSuit) {
      const s = mSuit[2].toLowerCase();
      if (allowedSuits && !allowedSuits.has(s)) return { error: `"${t}" suit is not active in this deck` };
      cards.push({ rank: r, suit: allowRankOnly ? '' : s });
    } else {
      cards.push({ rank: r, suit: '' });
    }
  }
  return { cards };
}

export function clone(h) {
  return JSON.parse(JSON.stringify(h));
}

export function getButtonIndex(h) {
  return h.players.findIndex((p) => p.seat === h.buttonSeat);
}

export function getPostflopButtonAnchor(h) {
  if (!h || !Array.isArray(h.players) || h.players.length === 0) return -1;
  const bi = getButtonIndex(h);
  if (bi >= 0) return bi;
  const n = h.players.length;
  const nextIdx = h.players.findIndex((p) => Number(p.seat) > Number(h.buttonSeat));
  const targetIdx = nextIdx >= 0 ? nextIdx : 0;
  return (targetIdx - 1 + n) % n;
}

export function getSBIndex(h) {
  const n = h.players.length;
  return n === 2 ? getButtonIndex(h) : (getButtonIndex(h) + 1) % n;
}

export function getBBIndex(h) {
  const n = h.players.length;
  return n === 2 ? (getButtonIndex(h) + 1) % n : (getButtonIndex(h) + 2) % n;
}

export function firstActiveAfter(players, fromIndex) {
  const n = players.length;
  for (let i = 1; i <= n; i++) {
    const idx = (fromIndex + i) % n;
    if (players[idx].status === 'active' && players[idx].stack > 0) return idx;
  }
  return -1;
}

export function nextToAct(players, fromIndex, killIdx, killDeferred, shortAllinOpen) {
  const n = players.length;
  const currentBet = players.reduce((max, p) => Math.max(max, p.currentBet || 0), 0);
  for (let i = 1; i <= n; i++) {
    const idx = (fromIndex + i) % n;
    const p = players[idx];
    if (p.status !== 'active' || p.stack <= 0) continue;
    if (shortAllinOpen && p.hasActed && p.currentBet >= currentBet) continue;
    if (killDeferred && idx === killIdx) {
      const others = players.some((pl, j) => j !== killIdx && pl.status === 'active' && pl.stack > 0 && !pl.hasActed);
      if (others) continue;
    }
    return idx;
  }
  return -1;
}

export function canActPlayers(h) {
  return h.players.filter((p) => p.status === 'active' && p.stack > 0);
}

export function bettingFrozen(h) {
  if (!h || !h.players) return true;
  const nf = h.players.filter((p) => p.status !== 'folded');
  if (nf.length < 2) return true;
  const activeWithChips = nf.filter((p) => p.status !== 'allin' && p.stack > 0);
  if (activeWithChips.length === 0) return true;
  if (activeWithChips.length === 1) {
    const p = activeWithChips[0];
    if (h.currentBet > 0) {
      return (p.currentBet || 0) >= h.currentBet;
    }
    return true;
  }
  return false;
}

export function streetComplete(h) {
  const act = canActPlayers(h);
  if (act.length === 0) return true;
  if (bettingFrozen(h)) {
    if (act.some((p) => p.currentBet < h.currentBet)) return false;
    return true;
  }
  if (act.some((p) => p.currentBet < h.currentBet)) return false;
  if (h.shortAllinOpen) {
    const unacted = act.filter((p) => !p.hasActed || p.currentBet < h.currentBet);
    if (unacted.length === 0) return true;
    return false;
  }
  if (act.length === 1) {
    const p = act[0];
    if (p.currentBet < h.currentBet) return false;
    if (!p.hasActed) return false;
    return true;
  }
  if (act.every((p) => p.hasActed && p.currentBet === h.currentBet)) return true;
  return false;
}

export function getUncalledExcess(h) {
  if (!h || !Array.isArray(h.players) || h.players.length === 0) return 0;
  const nonFolded = h.players.filter((p) => p && p.status !== 'folded');
  if (nonFolded.length <= 1) return 0;

  let top = null;
  let topBet = 0;
  for (const p of nonFolded) {
    const cb = Number(p.currentBet) || 0;
    if (cb > topBet) {
      topBet = cb;
      top = p;
    }
  }
  if (top && topBet > 0) {
    let maxMatch = 0;
    for (const o of h.players) {
      if (!o || o.id === top.id) continue;
      const oBet = Number(o.currentBet) || 0;
      const cap = (nonFolded.length >= 2 && o.status !== 'folded')
        ? oBet + Math.max(0, Number(o.stack) || 0)
        : oBet;
      if (cap > maxMatch) maxMatch = cap;
    }
    const streetUncalled = Math.max(0, Math.round((topBet - maxMatch) * 100) / 100);
    if (streetUncalled > 0) return streetUncalled;
  }

  // Fallback for hands after street bets reset or when checking full-hand live contributions
  const opts = bbaPotOpts(h);
  const liveEntries = h.players.map((p, idx) => {
    const contrib = Math.max(0, (p.initialStack ?? p.stack ?? 0) - (p.stack ?? 0) - (p.penaltyPaid || 0) + (p.penaltyReceived || 0));
    const deadAnte = Math.min(contrib, getDeadAnte(p, idx, opts));
    return { p, live: Math.max(0, contrib - deadAnte) };
  });
  const topContender = liveEntries
    .filter((e) => e.p.status !== 'folded')
    .sort((a, b) => b.live - a.live)[0];
  if (!topContender || topContender.live <= 0) return 0;
  let secondMaxLive = 0;
  for (const e of liveEntries) {
    if (e.p.id === topContender.p.id) continue;
    const cap = (nonFolded.length >= 2 && e.p.status !== 'folded')
      ? e.live + Math.max(0, Number(e.p.stack) || 0)
      : e.live;
    if (cap > secondMaxLive) secondMaxLive = cap;
  }
  return Math.max(0, Math.round((topContender.live - secondMaxLive) * 100) / 100);
}

export function potTotal(h) {
  // Everything players have committed stays in the pot until the hand ends; an
  // uncalled bet is handed back by refundUncontestedPots, which lowers totalBet.
  if (!h || !Array.isArray(h.players)) return 0;
  const raw = h.players.reduce((s, p) => s + (Number(p.totalBet) || 0), 0) + (Number(h.rollOverPot) || 0);
  return Math.max(0, Math.round(raw * 100) / 100);
}

/**
 * Maximum legal total bet ("raise to") in Pot-Limit games (e.g. PLO).
 * Facing no bet: max(bigBlind, pot).
 * Facing a bet:  facingBet + (pot + toCall) = pot + 2 * facingBet - heroBet.
 */
export function potLimitMaxRaiseTo(hand, playerIndex) {
  if (!hand || !Array.isArray(hand.players)) return 0;
  const p = typeof playerIndex === 'number'
    ? hand.players[playerIndex]
    : hand.players.find((pl) => pl.id === playerIndex);
  if (!p) return 0;
  const pot = potTotal(hand);
  const facingBet = Math.max(0, Number(hand.currentBet) || 0);
  const heroBet = Math.max(0, Number(p.currentBet) || 0);
  const bb = Math.max(1, Number(hand.bigBlind || hand.bombAmount || hand.anteAmount || 1));
  if (facingBet <= 0) {
    return Math.max(bb, Math.round(pot * 100) / 100);
  }
  const toCall = Math.max(0, facingBet - heroBet);
  const potAfterCall = pot + toCall;
  return Math.round((facingBet + potAfterCall) * 100) / 100;
}

export function hasSoleDeepestStack(h, playerId) {
  if (!h || !h.players) return false;
  const p = h.players.find((pl) => pl.id === playerId);
  if (!p) return false;
  const n = h.players.length;
  const buttonIndex = h.players.findIndex((pl) => pl.seat === h.buttonSeat);
  const bbIndex = n === 2 ? (buttonIndex + 1) % n : (buttonIndex + 2) % n;

  const getCapacity = (pl) => {
    return (pl.currentBet || 0) + (pl.stack || 0);
  };

  const pTotal = getCapacity(p);
  const otherNonFolded = h.players.filter((pl) => pl.id !== playerId && pl.status !== 'folded');
  if (otherNonFolded.length === 0) return true;
  return otherNonFolded.every((o) => pTotal > getCapacity(o));
}

export function raiseLabel(level, live = false) {
  if (!level || level <= 1) return 'Bet';
  // Live rooms call the first bet and every later raise a "raise".
  if (live) return 'Raise';
  if (level === 2) return 'Raise';
  return `${level}-bet`;
}

export function actionLabel(la, live = false) {
  if (!la) return '';
  if (la.type === 'fold') return 'Fold';
  if (la.type === 'check') return 'Check';
  if (la.type === 'call') return 'Call';
  if (la.type === 'allin') return 'All-in';
  if (la.type === 'sb') return 'SB';
  if (la.type === 'bb') return 'BB';
  if (la.type === 'ante') return 'Ante';
  if (la.type === 'btn_ante') return 'BTN Ante';
  if (la.type === 'btn_blind') return 'BTN Blind';
  if (la.type === '3b') return '3B';
  if (la.type === '4b') return '4B';
  if (la.type === 'straddle') return 'Straddle';
  if (la.type === 'kill') return 'Kill';
  if (la.type === 'bet' || la.type === 'raise') return raiseLabel(la.raiseLevel, live);
  return la.type;
}

export function startHand(config, buttonSeat, handNumber) {
  const players = config.players.map((p, i) => ({
    id: i,
    name: p.name || `Player ${i + 1}`,
    seat: p.seat,
    initialStack: p.stack,
    stack: p.stack,
    currentBet: 0,
    totalBet: 0,
    antePaid: 0,
    penaltyPaid: 0,
    penaltyReceived: 0,
    status: 'active',
    lastAction: null,
    hasActed: false,
    reentries: p.reentries || 0,
    rebuys: p.rebuys || 0,
    timeBanks: p.timeBanks != null ? p.timeBanks : (config.clockConfig?.initialTimeBanks ?? 3),
    usedBanks: p.usedBanks || 0,
  }));
  const n = players.length;
  const buttonIndex = players.findIndex((p) => p.seat === buttonSeat);
  const isThreeBlinds = config.anteType === 'three_blinds' && n >= 3;
  const isFourBlinds = config.anteType === 'four_blinds' && n >= 4;
  // Explicit blind seats let callers model a dead button / dead small blind: a
  // seat that is no longer occupied simply posts nothing.
  const blindCfg = config.blindSeats || null;
  const resolveSeat = (seat) => (seat == null ? -1 : players.findIndex((p) => Number(p.seat) === Number(seat)));
  const sbIndex = blindCfg && blindCfg.sbSeat != null
    ? resolveSeat(blindCfg.sbSeat)
    : (n === 2 ? buttonIndex : (buttonIndex + 1) % n);
  const bbIndex = blindCfg && blindCfg.bbSeat != null
    ? resolveSeat(blindCfg.bbSeat)
    : (n === 2 ? (buttonIndex + 1) % n : (buttonIndex + 2) % n);
  const tbIndex = (isThreeBlinds || isFourBlinds) ? (buttonIndex + 3) % n : -1;
  const fbIndex = isFourBlinds ? (buttonIndex + 4) % n : -1;

  const curLevelNum = playableLevelNumber(config.blindSchedule, config.blindLevel);
  const isEarlyNoAnte = config.anteType === 'bba' && config.bbaEarlyHalfAnte && curLevelNum <= (Number(config.bbaEarlyHalfAnteLevel) || 2);

  const activeCount = players.filter((p) => p.status !== 'eliminated' && p.status !== 'out').length;
  const isShortHandedSB = config.sbHalfAnteShortHanded && activeCount < (Number(config.shortHandedThreshold) || 5);
  let effectiveAnteType = config.anteType;
  if (config.anteType === 'bba' && isEarlyNoAnte) {
    effectiveAnteType = 'none';
  } else if (config.anteType === 'bba' && isShortHandedSB) {
    effectiveAnteType = 'sb_half_ante';
  }

  const bba = effectiveAnteType === 'bba';
  const isBtnAnte = effectiveAnteType === 'btn_ante';
  const isSBHalfAnte = effectiveAnteType === 'sb_half_ante';
  const ante = isEarlyNoAnte
    ? 0
    : (bba || isBtnAnte)
    ? config.bigBlind
    : isSBHalfAnte
    ? Math.round((Number(config.bigBlind) || 0) * 0.5 * 100) / 100
    : (config.anteAmount || 0);
  const variant = config.variant || 'holdem';
  const isPermBomb = isBombPotVariant(variant);
  const isIndianPoker = isIndianPokerVariant(variant);
  const isBlindFree = isPermBomb || isIndianPoker;
  const ipCfg = isIndianPoker ? normalizeIndianPokerConfig(config.indianPokerConfig) : null;
  const ipAnteVal = Math.max(0, Number(config.anteAmount) || 0);
  const ipRollOverPot = Math.max(0, Math.round((Number(config.rollOverPot) || 0) * 100) / 100);
  const bombPot = isPermBomb || !!config.bombPot;
  const bombAmount = Number(config.bombAmount) || (isPermBomb ? (Number(config.anteAmount) || 10) : 0) || config.bigBlind || 10;
  const permBoards = variant === 'double_board_bomb_pot' ? 2 : 1;
  const bombBoardsCount = isPermBomb && config.bombBoards == null ? permBoards : (Number(config.bombBoards) || (config.doubleBoard ? 2 : 1));
  const wasKill = !!config.killActive && config.killSeat != null;

  const common = {
    players,
    buttonSeat,
    sbSeat: sbIndex >= 0 ? players[sbIndex].seat : (blindCfg ? Number(blindCfg.sbSeat) : null),
    bbSeat: bbIndex >= 0 ? players[bbIndex].seat : (blindCfg ? Number(blindCfg.bbSeat) : null),
    smallBlind: isBlindFree ? 0 : config.smallBlind,
    bigBlind: isBlindFree ? 0 : config.bigBlind,
    thirdBlind: config.thirdBlind != null ? Number(config.thirdBlind) : (config.bigBlind * 2),
    fourthBlind: config.fourthBlind != null ? Number(config.fourthBlind) : (config.bigBlind * 4),
    anteType: isBlindFree ? 'traditional' : config.anteType,
    effectiveAnteType: isBlindFree ? 'traditional' : effectiveAnteType,
    sbHalfAnteShortHanded: !!config.sbHalfAnteShortHanded,
    shortHandedThreshold: Number(config.shortHandedThreshold) || 5,
    bbaEarlyHalfAnte: !!config.bbaEarlyHalfAnte,
    bbaEarlyHalfAnteLevel: Number(config.bbaEarlyHalfAnteLevel) || 2,
    anteAmount: isPermBomb
      ? bombAmount
      : isIndianPoker
      ? ipAnteVal
      : variant === 'short_deck'
      ? (Number(config.anteAmount) || Number(config.smallBlind) || Math.max(1, Number(config.bigBlind) / 2))
      : isEarlyNoAnte
      ? 0
      : (effectiveAnteType === 'bba' || effectiveAnteType === 'btn_ante')
      ? config.bigBlind
      : effectiveAnteType === 'sb_half_ante'
      ? Math.round((Number(config.bigBlind) || 0) * 0.5 * 100) / 100
      : (config.anteAmount || 0),
    actionHistory: [],
    handNumber,
    phase: 'playing',
    pots: [],
    winners: [],
    currency: config.currency || '',
    mode: config.mode || 'tournament',
    blindSchedule: config.blindSchedule || [],
    blindLevel: config.blindLevel || 0,
    levelConfig: config.levelConfig || null,
    levelStartEpoch: config.levelStartEpoch || null,
    levelHandsCompleted: config.levelHandsCompleted || 0,
    levelCount: config.levelCount || players.length,
    tLevel: config.tLevel ?? 0,
    inBreak: !!config.inBreak,
    pausedMs: config.pausedMs || 0,
    pauseStart: config.pauseStart ?? null,
    pendingLevelIdx: config.pendingLevelIdx ?? (config.blindLevel || 0),
    variant,
    baseVariant: isPermBomb ? variant : (config.baseVariant || (bombPot ? (config.baseVariant || 'holdem') : variant)),
    bombPot,
    bombAmount,
    bombBoards: bombBoardsCount,
    sideGames: config.sideGames || {},
    wonPots: config.wonPots || [],
    lastWinnerSeat: config.lastWinnerSeat ?? null,
    consecWins: config.consecWins || 0,
    killActive: config.killActive != null ? !!config.killActive : false,
    killSeat: config.killSeat ?? null,
    killType: config.killType || 'kill',
    killIdx: -1,
    killDeferred: false,
    doubleBoard: bombPot ? (bombBoardsCount >= 2) : !!config.doubleBoard,
    baseDoubleBoard: isPermBomb ? (variant === 'double_board_bomb_pot') : (config.baseDoubleBoard !== undefined ? config.baseDoubleBoard : !!config.doubleBoard),
    temporaryGames: config.temporaryGames || [],
    isTemporaryGame: !!config.isTemporaryGame,
    temporaryGameTitle: config.temporaryGameTitle || null,
    gameType: isPotLimitVariant(variant) ? 'pl' : (config.gameType || 'nl'),
    baseGameType: isPotLimitVariant(variant) ? 'pl' : (config.baseGameType || config.gameType || 'nl'),
    baseBombPot: isPermBomb ? true : (config.baseBombPot !== undefined ? config.baseBombPot : !!config.bombPot),
    baseBombBoards: isPermBomb ? permBoards : (config.baseBombBoards || (config.bombBoards || 1)),
    runTimes: 1,
    boardB: [],
    boardC: [],
    straddleType: isBlindFree ? 'none' : normalizeStraddleType(config),
    mississippiStraddle: !isBlindFree && normalizeStraddleType(config) === 'mississippi',
    straddleAmount: isBlindFree ? null : (config.straddleAmount != null ? Number(config.straddleAmount) : null),
    mandatoryStraddleAmount: isBlindFree ? null : (config.mandatoryStraddleAmount != null ? Number(config.mandatoryStraddleAmount) : null),
    mandatoryDoubleStraddle: !isBlindFree && !!config.mandatoryDoubleStraddle,
    mandatoryDoubleStraddleAmount: isBlindFree ? null : (config.mandatoryDoubleStraddleAmount != null ? Number(config.mandatoryDoubleStraddleAmount) : null),
    smallBet: Number(config.smallBet) || config.bigBlind,
    bigBet: Number(config.bigBet) || (config.bigBlind * 2),
    flMaxRaises: Number(config.flMaxRaises) || 4,
    chipDenominations: Array.isArray(config.chipDenominations) ? config.chipDenominations : null,
    tableSize: config.tableSize || players.length,
    tournamentFormat: config.tournamentFormat || 'freezeout',
    maxReEntries: config.maxReEntries || 0,
    lateRegLevel: config.lateRegLevel || 0,
    lateRegEnabled: config.lateRegEnabled !== false,
    startingStack: config.startingStack || (players.length ? players[0].initialStack : 0),
    rebuyPrice: config.rebuyPrice,
    rebuyChips: config.rebuyChips,
    rebuyRules: config.rebuyRules || null,
    allowAddOn: config.allowAddOn,
    addOnPrice: config.addOnPrice,
    addOnChips: config.addOnChips,
    eliminatedPlayers: config.eliminatedPlayers || [],
    simultaneousEliminationRule: config.simultaneousEliminationRule || 'equal',
    clockConfig: config.clockConfig || { clockSystem: 'call_clock', callClockSeconds: 30 },
    shotClockEnabled: config.shotClockEnabled !== undefined ? config.shotClockEnabled : true,
    ...(isIndianPoker ? {
      indianPokerConfig: ipCfg,
      headsUpAutoSwitchActive: !!(ipCfg.headsUpAutoSwitch && players.length === 2),
      rollOverPot: ipRollOverPot,
      nextRollOverPot: 0,
      pendingPenaltyRollover: 0,
      penalties: [],
      handFoldedCards: [],
      burnedCards: ipCfg.reshuffleTiming === 'burn_used' && Array.isArray(config.burnedCards) ? config.burnedCards.slice() : [],
      indianPokerShuffleCount: Number(config.indianPokerShuffleCount) || 1,
      deckReshuffledThisHand: !!config.deckReshuffledThisHand,
    } : {}),
  };

  if (config.inBreak && config.mode === 'tournament') {
    return {
      ...common,
      street: 'preflop',
      currentBet: 0,
      lastRaiseAmount: isPermBomb ? bombAmount : (isIndianPoker ? Math.max(1, ipAnteVal) : config.bigBlind),
      communityCards: [],
      currentPlayer: -1,
      message: isPermBomb
        ? 'Break in progress – resume play to post antes and start the hand'
        : isIndianPoker
        ? 'Break in progress – resume play to post antes and start the hand'
        : 'Break in progress – resume play to post blinds and start the hand',
      raiseLevel: 0,
      allowStraddle: !isBlindFree && !bombPot && normalizeStraddleType(config) !== 'none',
      allowMultiStraddle: !isBlindFree && !bombPot && !!config.allowMultiStraddle,
      mandatoryStraddle: !isBlindFree && !bombPot && !!config.mandatoryStraddle,
      straddleType: isBlindFree || bombPot ? 'none' : normalizeStraddleType(config),
      mississippiStraddle: !isBlindFree && !bombPot && normalizeStraddleType(config) === 'mississippi',
      maxStraddles: (!isBlindFree && !bombPot && (normalizeStraddleType(config) !== 'none' || config.mandatoryStraddle)) ? (config.allowMultiStraddle ? 99 : 1) : 0,
      straddleLevel: 0,
      straddleOpen: !isBlindFree && !bombPot && (normalizeStraddleType(config) !== 'none' || !!config.mandatoryStraddle),
      killIdx: -1,
      killDeferred: false,
      blindsPosted: false,
    };
  }

  if (isIndianPoker) {
    const huButtonBlind = !!(ipCfg.headsUpAutoSwitch && players.length === 2);
    if (huButtonBlind) {
      if (ipAnteVal > 0 && buttonIndex >= 0) {
        const bPay = Math.min(ipAnteVal, players[buttonIndex].stack);
        players[buttonIndex].stack = Math.max(0, Math.round((players[buttonIndex].stack - bPay) * 100) / 100);
        players[buttonIndex].currentBet = 0;
        players[buttonIndex].totalBet = bPay;
        players[buttonIndex].antePaid = bPay;
        players[buttonIndex].lastAction = { type: 'btn_blind', amount: bPay };
      }
    } else if (ipAnteVal > 0) {
      players.forEach((p) => {
        const a = Math.min(ipAnteVal, p.stack);
        p.stack = Math.max(0, Math.round((p.stack - a) * 100) / 100);
        p.totalBet = a;
        p.antePaid = a;
        p.currentBet = 0;
        p.lastAction = { type: 'ante', amount: a };
      });
    }
    players.forEach((p) => { if (p.stack === 0) p.status = 'allin'; });
    const currentBet = 0;
    const lastRaiseAmount = Math.max(1, ipAnteVal || 1);
    const firstIdx = bettingFrozen({ players, currentBet })
      ? -1
      : firstActiveAfter(players, buttonIndex >= 0 ? buttonIndex : 0);
    const rollMsg = ipRollOverPot > 0 ? ` · ${money(ipRollOverPot, config.currency)} roll-over pot` : '';
    const deckMsg = common.deckReshuffledThisHand ? ' · Deck reshuffled' : '';
    return {
      ...common,
      street: 'preflop',
      currentBet,
      lastRaiseAmount,
      raiseLevel: 0,
      communityCards: [],
      currentPlayer: firstIdx,
      blindsPosted: true,
      pots: computePots(players, { rollOverPot: ipRollOverPot }),
      message: huButtonBlind
        ? `Indian Poker (HU Button Blind ${money(ipAnteVal, config.currency)})${rollMsg}${deckMsg}`
        : `Indian Poker${ipAnteVal > 0 ? ` (${money(ipAnteVal, config.currency)} ante)` : ' (No ante)'}${rollMsg}${deckMsg}`,
      allowStraddle: false,
      allowMultiStraddle: false,
      mandatoryStraddle: false,
      straddleType: 'none',
      mississippiStraddle: false,
      mandatoryDoubleStraddle: false,
      maxStraddles: 0,
      straddleLevel: 0,
      straddleOpen: false,
    };
  }

  if (bombPot) {
    players.forEach((p) => {
      const a = Math.min(bombAmount, p.stack);
      p.stack -= a;
      p.totalBet += a;
      p.antePaid = (p.antePaid || 0) + a;
      p.currentBet = 0;
      p.lastAction = { type: 'ante', amount: a };
    });
    players.forEach((p) => { if (p.stack === 0) p.status = 'allin'; });
    const bCount = bombBoardsCount;
    const mainPotAmt = players.reduce((s, p) => s + p.totalBet, 0);
    const anchor = getPostflopButtonAnchor({ players, buttonSeat });
    return {
      ...common,
      pots: [{ amount: mainPotAmt, eligible: players.map((p) => p.id) }],
      street: 'flop',
      currentBet: 0,
      lastRaiseAmount: config.bigBlind || bombAmount || 10,
      raiseLevel: 0,
      communityCards: [{ hidden: true }, { hidden: true }, { hidden: true }],
      boardB: bCount >= 2 ? [{ hidden: true }, { hidden: true }, { hidden: true }] : [],
      boardC: bCount >= 3 ? [{ hidden: true }, { hidden: true }, { hidden: true }] : [],
      doubleBoard: bCount >= 2,
      bombBoards: bCount,
      currentPlayer: bettingFrozen({ players, currentBet: 0 }) ? -1 : firstActiveAfter(players, anchor),
      message: `${bCount >= 2 ? 'Double board bomb pot' : 'Bomb pot'} – flop is out, no preflop action`,
      allowStraddle: false,
      allowMultiStraddle: false,
      mandatoryStraddle: false,
      straddleType: 'none',
      mississippiStraddle: false,
      mandatoryDoubleStraddle: false,
      maxStraddles: 0,
      straddleLevel: 0,
      straddleOpen: false,
    };
  }

  if (variant === 'short_deck') {
    const { ante, btnExtra } = shortDeckPosting(config);
    players.forEach((p) => {
      const a = Math.min(ante, p.stack);
      p.stack -= a;
      p.totalBet += a;
      p.antePaid = (p.antePaid || 0) + a;
      p.currentBet = 0;
      p.lastAction = { type: 'ante', amount: a };
    });
    const btnPay = Math.min(btnExtra, players[buttonIndex].stack);
    players[buttonIndex].stack -= btnPay;
    players[buttonIndex].totalBet += btnPay;
    players[buttonIndex].currentBet = btnPay;
    players[buttonIndex].lastAction = { type: 'btn_ante', amount: players[buttonIndex].totalBet };
    players.forEach((p) => { if (p.stack === 0) p.status = 'allin'; });

    return {
      ...common,
      street: 'preflop',
      currentBet: btnPay,
      lastRaiseAmount: btnPay,
      raiseLevel: 1,
      communityCards: [],
      currentPlayer: firstActiveAfter(players, buttonIndex),
      blindsPosted: true,
      message: `Short Deck: ${money(ante, config.currency)} ante (${money(btnPay + ante, config.currency)} on BTN)`,
      allowStraddle: false,
      allowMultiStraddle: false,
      mandatoryStraddle: false,
      straddleType: 'none',
      mississippiStraddle: false,
      mandatoryDoubleStraddle: false,
      maxStraddles: 0,
      straddleLevel: 0,
      straddleOpen: false,
      anteAmount: ante,
    };
  }

  if (effectiveAnteType === 'traditional' && ante > 0) {
    players.forEach((p) => {
      const a = Math.min(ante, p.stack);
      p.stack -= a;
      p.totalBet += a;
      p.antePaid = (p.antePaid || 0) + a;
    });
  }

  if (sbIndex >= 0) {
    const sb = Math.min(config.smallBlind, players[sbIndex].stack);
    players[sbIndex].stack -= sb;
    players[sbIndex].currentBet = sb;
    players[sbIndex].totalBet += sb;
    players[sbIndex].lastAction = { type: 'sb', amount: sb };
  }

  let bb = config.bigBlind;
  if (bbIndex >= 0) {
    bb = Math.min(config.bigBlind, players[bbIndex].stack);
    players[bbIndex].stack -= bb;
    players[bbIndex].currentBet = bb;
    players[bbIndex].totalBet += bb;
    players[bbIndex].lastAction = { type: 'bb', amount: bb };
  }

  if (isFourBlinds && tbIndex >= 0 && fbIndex >= 0) {
    const tbTarget = Number(config.thirdBlind) || (config.bigBlind * 2);
    const tb = Math.min(tbTarget, players[tbIndex].stack);
    players[tbIndex].stack -= tb;
    players[tbIndex].currentBet = tb;
    players[tbIndex].totalBet += tb;
    players[tbIndex].lastAction = { type: '3b', amount: tb };

    const fbTarget = Number(config.fourthBlind) || (config.bigBlind * 4);
    const fb = Math.min(fbTarget, players[fbIndex].stack);
    players[fbIndex].stack -= fb;
    players[fbIndex].currentBet = fb;
    players[fbIndex].totalBet += fb;
    players[fbIndex].lastAction = { type: '4b', amount: fb };
  } else if (isThreeBlinds && tbIndex >= 0) {
    const tbTarget = Number(config.thirdBlind) || (config.bigBlind * 2);
    const tb = Math.min(tbTarget, players[tbIndex].stack);
    players[tbIndex].stack -= tb;
    players[tbIndex].currentBet = tb;
    players[tbIndex].totalBet += tb;
    players[tbIndex].lastAction = { type: '3b', amount: tb };
  }

  if (bba && ante > 0 && bbIndex >= 0) {
    const a = Math.min(ante, players[bbIndex].stack);
    players[bbIndex].stack -= a;
    players[bbIndex].totalBet += a;
    players[bbIndex].antePaid = (players[bbIndex].antePaid || 0) + a;
  }
  if (isBtnAnte && ante > 0) {
    const a = Math.min(ante, players[buttonIndex].stack);
    players[buttonIndex].stack -= a;
    players[buttonIndex].totalBet += a;
    players[buttonIndex].antePaid = (players[buttonIndex].antePaid || 0) + a;
  }
  if (isSBHalfAnte && ante > 0 && bbIndex >= 0) {
    const a = Math.min(ante, players[bbIndex].stack);
    players[bbIndex].stack -= a;
    players[bbIndex].totalBet += a;
    players[bbIndex].antePaid = (players[bbIndex].antePaid || 0) + a;
  }

  players.forEach((p) => { if (p.stack === 0) p.status = 'allin'; });

  const straddleType = normalizeStraddleType(config);
  const allowStraddle = straddleType !== 'none';
  const allowMulti = !!config.allowMultiStraddle;
  const mandatoryStraddle = !!config.mandatoryStraddle;
  const straddleEnabled = allowStraddle || mandatoryStraddle;
  const maxStraddles = straddleEnabled ? (allowMulti ? 99 : 1) : 0;
  let straddleLevel = 0;
  let straddleOpen = straddleEnabled;

  let currentBet = Math.max(Number(config.bigBlind) || 0, players.reduce((m, p) => Math.max(m, p.currentBet || 0), 0)) || bb;
  let lastRaiseAmount = config.bigBlind;
  let raiseLevel = 1;
  let first = bbIndex >= 0 ? firstActiveAfter(players, bbIndex) : firstActiveAfter(players, buttonIndex);

  if (isFourBlinds && fbIndex >= 0) {
    const fbTarget = Number(config.fourthBlind) || (config.bigBlind * 4);
    currentBet = Math.max(currentBet, fbTarget, players[fbIndex].currentBet || 0);
    lastRaiseAmount = currentBet;
    raiseLevel = 1;
    first = firstActiveAfter(players, fbIndex);
  } else if (isThreeBlinds && tbIndex >= 0) {
    const tbTarget = Number(config.thirdBlind) || (config.bigBlind * 2);
    currentBet = Math.max(currentBet, tbTarget, players[tbIndex].currentBet || 0);
    lastRaiseAmount = currentBet;
    raiseLevel = 1;
    first = firstActiveAfter(players, tbIndex);
  }

  let killPosted = false;
  let killIdx = -1;
  let killDeferred = false;
  if (wasKill) {
    const kIdx = players.findIndex((p) => Number(p.seat) === Number(config.killSeat));
    if (kIdx >= 0 && players[kIdx].status === 'active') {
      const killBlind = Math.round(config.bigBlind * (config.killType === 'half' ? 1.5 : 2));
      const prevBet = currentBet;
      const pay = Math.min(Math.max(killBlind - players[kIdx].currentBet, 0), players[kIdx].stack);
      players[kIdx].stack -= pay;
      players[kIdx].currentBet += pay;
      players[kIdx].totalBet += pay;
      if (players[kIdx].currentBet > prevBet) {
        lastRaiseAmount = Math.max(players[kIdx].currentBet - prevBet, config.bigBlind);
        currentBet = players[kIdx].currentBet;
        raiseLevel = 2;
      }
      players[kIdx].lastAction = { type: 'kill', amount: players[kIdx].currentBet, raiseLevel: 2 };
      if (players[kIdx].stack === 0) players[kIdx].status = 'allin';
      killIdx = kIdx;
      killDeferred = true;
      killPosted = true;
      first = nextToAct(players, bbIndex, killIdx, killDeferred);
    }
  }

  if (mandatoryStraddle && !killPosted) {
    const sidx = firstActiveAfter(players, bbIndex);
    if (sidx >= 0) {
      const target = Number(config.mandatoryStraddleAmount) || (Number(config.straddleAmount) || (config.bigBlind * 2));
      const a = Math.min(target, players[sidx].stack);
      players[sidx].stack -= a;
      players[sidx].currentBet = a;
      players[sidx].totalBet += a;
      straddleLevel = 1;
      lastRaiseAmount = Math.max(target - currentBet, a - currentBet, config.bigBlind);
      currentBet = Math.max(currentBet, target, a);
      raiseLevel = 1;
      first = firstActiveAfter(players, sidx);
      if (players[sidx].stack === 0) {
        players[sidx].status = 'allin';
        players[sidx].lastAction = { type: 'allin', amount: a, raiseLevel: 1 };
      } else {
        players[sidx].lastAction = { type: 'straddle', amount: a, raiseLevel: 1 };
      }
      if (config.mandatoryDoubleStraddle) {
        const dsidx = firstActiveAfter(players, sidx);
        if (dsidx >= 0 && dsidx !== sidx) {
          const doubleTarget = Number(config.mandatoryDoubleStraddleAmount) || (target * 2);
          const da = Math.min(doubleTarget, players[dsidx].stack);
          players[dsidx].stack -= da;
          players[dsidx].currentBet = da;
          players[dsidx].totalBet += da;
          straddleLevel = 2;
          lastRaiseAmount = Math.max(doubleTarget - currentBet, da - currentBet, config.bigBlind);
          currentBet = Math.max(currentBet, doubleTarget, da);
          raiseLevel = 1;
          first = firstActiveAfter(players, dsidx);
          if (players[dsidx].stack === 0) {
            players[dsidx].status = 'allin';
            players[dsidx].lastAction = { type: 'allin', amount: da, raiseLevel: 1 };
          } else {
            players[dsidx].lastAction = { type: 'straddle', amount: da, raiseLevel: 1 };
          }
        }
      }
    }
  }

  players.forEach((p) => {
    if (p.stack === 0) p.status = 'allin';
  });

  if (bettingFrozen({ players, currentBet })) {
    first = -1;
    straddleOpen = false;
  }

  return {
    ...common,
    street: 'preflop',
    currentBet,
    lastRaiseAmount,
    communityCards: [],
    currentPlayer: first,
    message: null,
    raiseLevel,
    allowStraddle,
    allowMultiStraddle: allowMulti,
    mandatoryStraddle,
    maxStraddles,
    straddleLevel,
    straddleOpen,
    killIdx,
    killDeferred,
  };
}

const NORM_STREET_ORDER = ['preflop', 'flop', 'turn', 'river', 'ocean'];
const NORM_BLIND_TYPES = new Set(['sb', 'bb', 'bba', '3b', '4b', 'straddle', 'ante', 'btn_ante', 'btn_blind', 'kill']);

function inferRawTypeFromAction(act) {
  if (act?.rawType) return String(act.rawType).toLowerCase();
  const label = String(act?.rawAction || act?.action || act?.type || '').trim().toLowerCase();
  if (!label) return '';
  if (label === 'fold') return 'fold';
  if (label === 'check') return 'check';
  if (label === 'call') return 'call';
  if (/^all[- ]?in$/.test(label)) return 'allin';
  if (label === 'bet') return 'bet';
  if (label === 'raise' || /^\d+-bet$/.test(label)) return 'raise';
  if (NORM_BLIND_TYPES.has(label)) return label;
  return label;
}

function inferRaiseLevelFromAction(act, rawType, currentRaiseLevel) {
  if (Number.isFinite(Number(act?.rawRaiseLevel)) && Number(act.rawRaiseLevel) > 0) {
    return Number(act.rawRaiseLevel);
  }
  const label = String(act?.rawAction || act?.action || '').trim().toLowerCase();
  const m = label.match(/^(\d+)-bet$/);
  if (m) return Number(m[1]);
  if (Number.isFinite(Number(act?.raiseLevel)) && Number(act.raiseLevel) > 0) {
    return Number(act.raiseLevel);
  }
  if (rawType === 'bet') return 1;
  if (rawType === 'raise') return Math.max(2, (currentRaiseLevel || 1) + 1);
  return currentRaiseLevel || 0;
}

/**
 * Shared single-source-of-truth normalization for both live gameplay and saved hand histories.
 * Computes the maximum contestable display amount for every bet/raise/all-in/call on each street
 * based on remaining eligible opponents (recalculating on subsequent folds without altering
 * previous streets, turning bets into checks, or mutating actual chip commitments).
 */
export function normalizeActionsForDisplay(hand, rawHistory, seatedPlayersInput, options = {}) {
  if (!hand || !Array.isArray(rawHistory)) {
    return { actions: Array.isArray(rawHistory) ? rawHistory : [], currentStreetDisplayBets: {}, currentStreetLastActions: {} };
  }
  const seatedPlayers = Array.isArray(seatedPlayersInput) && seatedPlayersInput.length > 0
    ? seatedPlayersInput
    : (Array.isArray(hand.players) ? hand.players : []);
  if (seatedPlayers.length === 0) {
    return { actions: rawHistory, currentStreetDisplayBets: {}, currentStreetLastActions: {} };
  }

  const isLive = Boolean(options.live ?? (hand.gameType === 'live' || hand.isLive === true));
  const hideAmounts = Boolean(options.hideAmounts ?? hand.hideAmounts === true);
  const activeStreet = String(options.activeStreet ?? hand.street ?? 'preflop').toLowerCase();

  const playerKey = (act) => {
    if (!act) return -1;
    if (act.playerId != null) {
      const idx = seatedPlayers.findIndex((pl) => pl && pl.id === act.playerId);
      if (idx >= 0) return idx;
    }
    if (act.player) {
      const idx = seatedPlayers.findIndex((pl) => pl && pl.name === act.player);
      if (idx >= 0) return idx;
    }
    if (act.seat != null) {
      const idx = seatedPlayers.findIndex((pl) => pl && Number(pl.seat) === Number(act.seat));
      if (idx >= 0) return idx;
    }
    return -1;
  };

  const initLiveStack = {};
  const anteType = String(hand.effectiveAnteType || hand.anteType || '').toLowerCase();
  const isBombPot = Boolean(hand.bombPot || isBombPotVariant(hand.variant));
  const anteAmt = isBombPot ? (Number(hand.bombAmount ?? hand.anteAmount) || 0) : (Number(hand.anteAmount) || 0);
  const bbAmt = Number(hand.bigBlind) || 0;
  const sbAmt = Number(hand.smallBlind) || 0;

  seatedPlayers.forEach((pl, idx) => {
    if (!pl) {
      initLiveStack[idx] = 0;
      return;
    }
    const startSt = pl.initialStack != null
      ? Number(pl.initialStack)
      : ((Number(pl.stack) || 0) + (Number(pl.totalBet) || 0) + (Number(pl.refunded) || 0));
    let deadAnte = 0;
    if (pl.antePaid != null) {
      deadAnte = Math.min(startSt, Math.max(0, Number(pl.antePaid) || 0));
    } else if (anteAmt > 0) {
      if (isBombPot || anteType === 'traditional' || hand.variant === 'short_deck') {
        deadAnte = Math.min(anteAmt, startSt);
      } else if ((anteType === 'bba' || anteType === 'sb_half_ante') && hand.bbSeat != null && Number(pl.seat) === Number(hand.bbSeat)) {
        const bbPost = Math.min(bbAmt, startSt);
        deadAnte = Math.min(anteAmt, Math.max(0, startSt - bbPost));
      } else if (anteType === 'btn_ante' && hand.buttonSeat != null && Number(pl.seat) === Number(hand.buttonSeat)) {
        deadAnte = Math.min(anteAmt, startSt);
      }
    }
    initLiveStack[idx] = Math.max(0, Math.round((startSt - deadAnte) * 100) / 100);
  });

  const byStreet = {};
  NORM_STREET_ORDER.forEach((st) => { byStreet[st] = []; });
  rawHistory.forEach((act, seqIdx) => {
    const st = String(act?.street || 'preflop').toLowerCase();
    if (!byStreet[st]) byStreet[st] = [];
    byStreet[st].push({ act, seqIdx });
  });

  const remLiveStack = { ...initLiveStack };
  const foldedAtPreviousStreet = {};
  seatedPlayers.forEach((_, idx) => { foldedAtPreviousStreet[idx] = false; });

  const normalizedBySeq = {};
  const streetDisplayBets = {};
  const streetLastActions = {};

  const streetsToProcess = [...new Set([
    ...NORM_STREET_ORDER.filter((st) => (byStreet[st] && byStreet[st].length > 0) || st === 'preflop' || st === activeStreet),
    ...Object.keys(byStreet).filter((st) => !NORM_STREET_ORDER.includes(st)),
  ])];

  streetsToProcess.forEach((st) => {
    const list = byStreet[st] || [];
    const remStart = { ...remLiveStack };
    const foldedBeforeStreet = { ...foldedAtPreviousStreet };
    const committed = {};
    const foldedInStreet = {};
    const committedAtFold = {};
    seatedPlayers.forEach((_, idx) => {
      committed[idx] = 0;
      foldedInStreet[idx] = false;
      committedAtFold[idx] = 0;
    });

    let lastFoldIdxInStreet = -1;

    if (st === 'preflop' && !isBombPot) {
      const hasBlindActs = list.some(({ act }) => NORM_BLIND_TYPES.has(inferRawTypeFromAction(act)));
      if (!hasBlindActs) {
        if (hand.variant === 'short_deck') {
          if (hand.buttonSeat != null && anteAmt > 0) {
            const btnIdx = seatedPlayers.findIndex((pl) => pl && Number(pl.seat) === Number(hand.buttonSeat));
            if (btnIdx >= 0) committed[btnIdx] = Math.min(anteAmt, remStart[btnIdx]);
          }
        } else {
          if (hand.sbSeat != null) {
            const sbIdx = seatedPlayers.findIndex((pl) => pl && Number(pl.seat) === Number(hand.sbSeat));
            if (sbIdx >= 0) committed[sbIdx] = Math.min(sbAmt, remStart[sbIdx]);
          }
          if (hand.bbSeat != null) {
            const bbIdx = seatedPlayers.findIndex((pl) => pl && Number(pl.seat) === Number(hand.bbSeat));
            if (bbIdx >= 0) committed[bbIdx] = Math.min(bbAmt, remStart[bbIdx]);
          }
          if (hand.anteType === 'three_blinds' && hand.tbSeat != null) {
            const tbAmt = Number(hand.thirdBlind) || (bbAmt * 2);
            const tbIdx = seatedPlayers.findIndex((pl) => pl && Number(pl.seat) === Number(hand.tbSeat));
            if (tbIdx >= 0) committed[tbIdx] = Math.min(tbAmt, remStart[tbIdx]);
          }
          if (hand.anteType === 'four_blinds' && hand.fbSeat != null) {
            const fbAmt = Number(hand.fourthBlind) || (bbAmt * 4);
            const fbIdx = seatedPlayers.findIndex((pl) => pl && Number(pl.seat) === Number(hand.fbSeat));
            if (fbIdx >= 0) committed[fbIdx] = Math.min(fbAmt, remStart[fbIdx]);
          }
        }
      }
      // Account for preflop live postings such as blind/straddle/kill even if hand is mid-action
      if (st === activeStreet) {
        seatedPlayers.forEach((pl, idx) => {
          if (pl && !foldedBeforeStreet[idx]) {
            const curB = Math.max(0, Number(pl.currentBet) || 0);
            if (curB > committed[idx] && list.length === 0) {
              committed[idx] = Math.min(remStart[idx], curB);
            }
          }
        });
      }
    }

    const isIndianPoker = isIndianPokerVariant(hand.variant);
    const initialStreetDisplayBet = { ...committed };
    let runningMaxBet = Math.max(0, ...Object.values(committed));
    let runningRaiseLevel = st === 'preflop' && !isBombPot && !isIndianPoker ? 1 : 0;

    const parsedActions = [];
    list.forEach(({ act, seqIdx }) => {
      const pIdx = playerKey(act);
      const rawType = inferRawTypeFromAction(act);
      if (pIdx < 0) {
        parsedActions.push({ act, seqIdx, pIdx, rawType, isUnknownPlayer: true });
        return;
      }
      if (rawType === 'fold') {
        foldedInStreet[pIdx] = true;
        committedAtFold[pIdx] = committed[pIdx];
        lastFoldIdxInStreet = pIdx;
        parsedActions.push({ act, seqIdx, pIdx, rawType, isFold: true, rawBetTo: committed[pIdx] });
        return;
      }
      if (rawType === 'check') {
        parsedActions.push({ act, seqIdx, pIdx, rawType, isCheck: true, rawBetTo: committed[pIdx] });
        return;
      }

      const isBlind = NORM_BLIND_TYPES.has(rawType);
      const prevCommitted = committed[pIdx];
      let rawBetTo = prevCommitted;

      if (act.rawBetTo != null) {
        rawBetTo = Number(act.rawBetTo);
      } else if (act.betTo != null) {
        rawBetTo = Number(act.betTo);
      } else if (rawType === 'call') {
        const pay = Number(act.rawChips ?? act.callAmount ?? act.chips) || 0;
        rawBetTo = prevCommitted + pay;
      } else if (rawType === 'allin') {
        rawBetTo = act.rawAmount != null ? Number(act.rawAmount) : remStart[pIdx];
      } else if (isBlind) {
        rawBetTo = Number(act.rawAmount ?? act.chips ?? act.amount) || prevCommitted;
      } else {
        rawBetTo = Number(act.rawAmount ?? act.chips ?? act.amount) || prevCommitted;
      }

      rawBetTo = Math.min(remStart[pIdx], Math.max(prevCommitted, Math.round((Number(rawBetTo) || 0) * 100) / 100));
      const rawChips = Math.max(0, Math.round((rawBetTo - prevCommitted) * 100) / 100);
      const rawWentAllIn = Boolean(act.rawWentAllIn) || rawType === 'allin' || (remStart[pIdx] > 0 && rawBetTo >= remStart[pIdx] - 1e-6);

      const facingBefore = act.facingBet != null ? Number(act.facingBet) : runningMaxBet;
      let rawRaiseLevel = inferRaiseLevelFromAction(act, rawType, runningRaiseLevel);
      if (rawType === 'allin' && rawBetTo > runningMaxBet) {
        const isRaiseSeq = runningMaxBet > 0;
        if (!(Number.isFinite(Number(act?.rawRaiseLevel)) && Number(act.rawRaiseLevel) > 0)) {
          rawRaiseLevel = isRaiseSeq ? Math.max(2, runningRaiseLevel + 1) : 1;
        }
      }
      if (rawBetTo > runningMaxBet) {
        runningMaxBet = rawBetTo;
        if (!isBlind) runningRaiseLevel = rawRaiseLevel;
      }

      const rawLabel = act.rawAction || (
        rawWentAllIn
          ? (isLive ? 'All in' : 'All-in')
          : rawType === 'call'
          ? 'Call'
          : rawType === 'straddle'
          ? 'Straddle'
          : rawType === 'kill'
          ? 'Kill'
          : isBlind
          ? rawType.toUpperCase()
          : raiseLabel(rawRaiseLevel, isLive)
      );

      committed[pIdx] = rawBetTo;
      parsedActions.push({
        act,
        seqIdx,
        pIdx,
        rawType,
        rawLabel,
        rawRaiseLevel,
        rawWentAllIn,
        isBlind,
        facingBefore,
        prevCommitted,
        rawBetTo,
        rawChips,
      });
    });

    // Respect live player fold status on current active street (e.g. if folded out-of-turn or synced from player flags)
    if (st === activeStreet) {
      seatedPlayers.forEach((pl, idx) => {
        if (pl && pl.status === 'folded' && !foldedBeforeStreet[idx] && !foldedInStreet[idx]) {
          foldedInStreet[idx] = true;
          committedAtFold[idx] = committed[idx];
          lastFoldIdxInStreet = idx;
        }
      });
    }

    const endContenders = seatedPlayers
      .map((_, idx) => idx)
      .filter((idx) => !foldedBeforeStreet[idx] && !foldedInStreet[idx]);

    // Calculate max amount opponents on this street can contest / already committed on this street
    const oppCapForPlayer = (pIdx) => {
      let maxCap = 0;
      for (let qIdx = 0; qIdx < seatedPlayers.length; qIdx++) {
        if (qIdx === pIdx || foldedBeforeStreet[qIdx]) continue;
        let qCap = 0;
        if (!foldedInStreet[qIdx]) {
          qCap = remStart[qIdx];
        } else if (endContenders.length <= 1 && qIdx === lastFoldIdxInStreet) {
          // If the very last remaining opponent folded, preserve what they could contest when facing the bet
          qCap = remStart[qIdx];
        } else {
          // Opponent folded while other contender(s) remained: only chips they already committed count
          qCap = committedAtFold[qIdx];
        }
        if (qCap > maxCap) maxCap = qCap;
      }
      return Math.round(maxCap * 100) / 100;
    };

    const displayBetByPlayer = { ...initialStreetDisplayBet };
    const lastNormalizedForPlayer = {};

    parsedActions.forEach((item) => {
      const { act, seqIdx, pIdx, rawType, isUnknownPlayer, isFold, isCheck, isBlind } = item;
      if (isUnknownPlayer) {
        normalizedBySeq[seqIdx] = act;
        return;
      }
      if (isFold) {
        const nextAct = {
          ...act,
          action: 'Fold',
          rawAction: act.rawAction || 'Fold',
          rawType: act.rawType || 'fold',
          chips: 0,
          betTo: displayBetByPlayer[pIdx] || 0,
          displayAction: 'Fold',
          displayType: 'fold',
          displayAmount: 0,
          displayChips: 0,
          displayBetTo: displayBetByPlayer[pIdx] || 0,
          uncalledAmount: 0,
        };
        normalizedBySeq[seqIdx] = nextAct;
        lastNormalizedForPlayer[pIdx] = {
          type: 'fold',
          action: 'Fold',
          amount: 0,
          callAmount: 0,
          uncalledAmount: 0,
        };
        return;
      }
      if (isCheck) {
        const nextAct = {
          ...act,
          action: 'Check',
          rawAction: act.rawAction || 'Check',
          rawType: act.rawType || 'check',
          chips: 0,
          betTo: displayBetByPlayer[pIdx] || 0,
          displayAction: 'Check',
          displayType: 'check',
          displayAmount: 0,
          displayChips: 0,
          displayBetTo: displayBetByPlayer[pIdx] || 0,
          uncalledAmount: 0,
        };
        normalizedBySeq[seqIdx] = nextAct;
        lastNormalizedForPlayer[pIdx] = {
          type: 'check',
          action: 'Check',
          amount: 0,
          callAmount: 0,
          uncalledAmount: 0,
        };
        return;
      }

      const {
        rawLabel,
        rawRaiseLevel,
        rawWentAllIn,
        facingBefore,
        rawBetTo,
        rawChips,
      } = item;

      const prevDisplayBet = displayBetByPlayer[pIdx] || 0;
      const cap = isBlind ? rawBetTo : oppCapForPlayer(pIdx);
      const uncapped = rawBetTo;
      const cappedBetTo = isBlind
        ? rawBetTo
        : Math.max(prevDisplayBet, Math.min(rawBetTo, Math.max(prevDisplayBet, cap)));
      const displayBetTo = hideAmounts ? uncapped : cappedBetTo;
      const displayAdded = Math.max(0, Math.round((displayBetTo - prevDisplayBet) * 100) / 100);
      const uncalledAmount = Math.max(0, Math.round((rawBetTo - displayBetTo) * 100) / 100);

      let displayType = rawType;
      let displayAction = rawLabel;
      let displayRaiseLevel = rawRaiseLevel;

      if (hideAmounts) {
        displayType = rawWentAllIn ? 'allin' : rawType;
        displayAction = rawWentAllIn ? (isLive ? 'All in' : 'All-in') : rawLabel;
      } else if (isBlind) {
        displayType = rawWentAllIn && displayBetTo >= remStart[pIdx] - 1e-6 ? 'allin' : rawType;
        displayAction = rawLabel;
      } else if (rawType === 'call') {
        displayType = 'call';
        displayAction = 'Call';
      } else {
        // Aggressive action (bet / raise / 3-bet / 4-bet / allin):
        // Never turn into Check or Call simply because opponents had fewer chips or folded.
        const effectivelyAllIn = rawWentAllIn && displayBetTo > 0 && displayBetTo >= remStart[pIdx] - 1e-6;
        if (effectivelyAllIn) {
          displayType = 'allin';
          displayAction = isLive ? 'All in' : 'All-in';
        } else if (rawType === 'bet' || (facingBefore <= 0 && (st !== 'preflop' || isIndianPoker) && rawRaiseLevel <= 1)) {
          displayType = 'bet';
          displayRaiseLevel = 1;
          displayAction = 'Bet';
        } else {
          displayType = 'raise';
          displayRaiseLevel = Math.max(2, rawRaiseLevel || 2);
          displayAction = raiseLabel(displayRaiseLevel, isLive);
        }
      }

      displayBetByPlayer[pIdx] = displayBetTo;

      const displayChips = (displayType === 'call') ? displayAdded : displayBetTo;
      const displayAmount = displayBetTo;
      const isZeroEffectiveBet = !hideAmounts && !isBlind && (
        (displayType === 'call' && displayAdded <= 0 && displayBetTo <= 0)
        || (displayType !== 'call' && displayBetTo <= 0)
      );
      if (isZeroEffectiveBet) {
        displayAction = '';
      }

      const nextAct = {
        ...act,
        rawAction: act.rawAction || rawLabel,
        rawType: act.rawType || rawType,
        rawRaiseLevel: act.rawRaiseLevel ?? rawRaiseLevel,
        rawWentAllIn,
        rawBetTo,
        rawChips: act.rawChips ?? (rawType === 'call' ? rawChips : rawBetTo),
        rawAmount: act.rawAmount ?? rawBetTo,
        action: displayAction,
        chips: displayChips,
        betTo: displayBetTo,
        raiseLevel: displayRaiseLevel,
        effectiveAction: displayAction,
        effectiveType: displayType,
        effectiveRaiseLevel: displayRaiseLevel,
        effectiveBetTo: displayBetTo,
        effectiveChips: displayChips,
        effectiveAmount: displayAmount,
        displayAction,
        displayType,
        displayAmount,
        displayCallAmount: displayType === 'call' ? displayAdded : displayBetTo,
        displayChips,
        displayBetTo,
        displaySuppressed: isZeroEffectiveBet,
        contestableCap: cap,
        cappedExcess: uncalledAmount,
        uncalledAmount,
        isAggressive: isBlind ? Boolean(act.isAggressive) : (displayType !== 'call'),
      };
      normalizedBySeq[seqIdx] = nextAct;
      lastNormalizedForPlayer[pIdx] = {
        type: displayType,
        action: displayAction,
        amount: displayAmount,
        callAmount: displayType === 'call' ? displayAdded : displayBetTo,
        raiseLevel: displayRaiseLevel,
        // Whether this action put in more than the bet it faced: an all-in that
        // does so is a raise, otherwise it is a call.
        didIncrease: Boolean(rawBetTo > facingBefore),
        rawType,
        rawAction: nextAct.rawAction,
        rawAmount: nextAct.rawAmount,
        rawBetTo,
        rawWentAllIn,
        uncalledAmount,
        potBefore: act.potBefore ?? null,
        betChips: act.betChips ?? null,
        displaySuppressed: isZeroEffectiveBet,
        isEffective: !hideAmounts,
      };
    });

    if (st === activeStreet) {
      seatedPlayers.forEach((pl, idx) => {
        if (!pl) return;
        const pid = pl.id ?? idx;
        if (parsedActions.length === 0 && !foldedBeforeStreet[idx]) {
          // Even before voluntary action on this street, compute display street bet cleanly
          streetDisplayBets[pid] = committed[idx] || 0;
        } else {
          streetDisplayBets[pid] = displayBetByPlayer[idx] || 0;
        }
        if (lastNormalizedForPlayer[idx]) {
          streetLastActions[pid] = lastNormalizedForPlayer[idx];
        }
      });
    }

    seatedPlayers.forEach((_, idx) => {
      if (foldedInStreet[idx]) foldedAtPreviousStreet[idx] = true;
      remLiveStack[idx] = Math.max(0, Math.round((remStart[idx] - committed[idx]) * 100) / 100);
    });
  });

  const actions = rawHistory.map((act, idx) => normalizedBySeq[idx] || act);
  return { actions, currentStreetDisplayBets: streetDisplayBets, currentStreetLastActions: streetLastActions };
}

export function getDisplayStreetBet(hand, player, options = {}) {
  if (!player) return 0;
  if (!hand) return Number(player.currentBet) || 0;
  if (player.displayStreetBet != null && !options.forceRecompute && options.hideAmounts == null) {
    return Number(player.displayStreetBet) || 0;
  }
  const { currentStreetDisplayBets } = normalizeActionsForDisplay(
    hand,
    hand.actionHistory || hand.actions || [],
    hand.players || [],
    options,
  );
  const val = currentStreetDisplayBets[player.id];
  return val != null ? val : (Number(player.currentBet) || 0);
}

export function getDisplayLastAction(hand, player, options = {}) {
  if (!player) return null;
  const la = player.lastAction;
  if (!hand) return la || null;
  const isLive = Boolean(options.live ?? (hand.gameType === 'live' || hand.isLive === true));
  const hideAmounts = Boolean(options.hideAmounts ?? hand.hideAmounts === true);

  if (la && (la.displayType || la.displayAction !== undefined || la.displaySuppressed) && options.hideAmounts == null && options.live == null) {
    return {
      ...la,
      type: la.displayType || la.type,
      action: la.displaySuppressed ? '' : (la.displayAction || la.action || actionLabel(la, isLive)),
      amount: la.displayAmount != null ? la.displayAmount : la.amount,
      callAmount: la.displayCallAmount != null ? la.displayCallAmount : la.callAmount,
      raiseLevel: la.displayRaiseLevel != null ? la.displayRaiseLevel : la.raiseLevel,
    };
  }

  const { currentStreetLastActions } = normalizeActionsForDisplay(
    hand,
    hand.actionHistory || hand.actions || [],
    hand.players || [],
    { live: isLive, hideAmounts },
  );
  const norm = currentStreetLastActions[player.id];
  if (norm) return norm;
  if (!la) return null;
  return {
    ...la,
    action: actionLabel(la, isLive),
  };
}

export function normalizeHandActions(hand, options = {}) {
  if (!hand) return hand;
  const h = clone(hand);
  const isLive = Boolean(options.live ?? (h.gameType === 'live' || h.isLive === true));
  const hideAmounts = Boolean(options.hideAmounts ?? h.hideAmounts === true);
  h.hideAmounts = hideAmounts;

  const { actions, currentStreetDisplayBets, currentStreetLastActions } = normalizeActionsForDisplay(
    h,
    h.actionHistory || [],
    h.players || [],
    { live: isLive, hideAmounts, activeStreet: h.street },
  );
  h.actionHistory = actions;

  // Keep running pot snapshots on the active street accurate (excluding uncalled excess)
  if (Array.isArray(h.actionHistory) && h.actionHistory.length > 0 && Array.isArray(h.players)) {
    const activeUncalled = getUncalledExcess(h);
    const curPot = potTotal(h);
    for (let i = h.actionHistory.length - 1; i >= 0; i--) {
      const entry = h.actionHistory[i];
      if (!entry || entry.street !== h.street) break;
      if (i === h.actionHistory.length - 1) {
        entry.pot = curPot;
      } else if (activeUncalled > 0 && typeof entry.rawPot === 'number') {
        entry.pot = Math.max(0, Math.round((entry.rawPot - (entry.uncalledAmount || 0)) * 100) / 100);
      }
    }
  }

  if (Array.isArray(h.players)) {
    h.players = h.players.map((p) => {
      if (!p) return p;
      const nextP = { ...p };
      const dispBet = currentStreetDisplayBets[nextP.id];
      if (dispBet != null) {
        nextP.displayStreetBet = dispBet;
      } else {
        nextP.displayStreetBet = Number(nextP.currentBet) || 0;
      }
      const normLa = currentStreetLastActions[nextP.id];
      if (normLa && nextP.lastAction) {
        nextP.lastAction = {
          ...nextP.lastAction,
          rawType: normLa.rawType || nextP.lastAction.rawType || nextP.lastAction.type,
          rawAction: normLa.rawAction || nextP.lastAction.rawAction,
          rawAmount: normLa.rawAmount ?? nextP.lastAction.rawAmount ?? nextP.lastAction.amount,
          rawBetTo: normLa.rawBetTo ?? nextP.lastAction.rawBetTo,
          rawWentAllIn: normLa.rawWentAllIn ?? nextP.lastAction.rawWentAllIn,
          effectiveType: normLa.type,
          effectiveAction: normLa.action,
          effectiveAmount: normLa.amount,
          effectiveBetTo: normLa.amount,
          effectiveRaiseLevel: normLa.raiseLevel,
          displayType: normLa.type,
          displayAction: normLa.action,
          displayAmount: normLa.amount,
          displayCallAmount: normLa.callAmount,
          displayRaiseLevel: normLa.raiseLevel,
          uncalledAmount: normLa.uncalledAmount || 0,
          type: normLa.type,
          amount: normLa.amount,
          ...(normLa.type === 'call' ? { callAmount: normLa.callAmount } : {}),
          raiseLevel: normLa.raiseLevel ?? nextP.lastAction.raiseLevel,
          didIncrease: normLa.didIncrease ?? nextP.lastAction.didIncrease,
          isEffective: !hideAmounts,
        };
      }
      return nextP;
    });
  }
  return h;
}

const MANDATORY_LABEL = {
  mandatory_3bet: 'Mandatory 3-Bet',
  mandatory_raise: 'Mandatory Raise',
};

/**
 * Mandatory-action variants forbid calling or limping until the required amount
 * of aggression has happened. Returns null when calling is allowed, or an object
 * with the reason it is not. An all-in bet may always be called, and a call that
 * puts the caller all in is always allowed (there is nothing else to do).
 */
export function mandatoryCallBlocker(hand, playerIndex) {
  if (!hand) return null;
  const variant = hand.variant;
  if (!MANDATORY_LABEL[variant]) return null;
  const street = hand.street || 'preflop';
  if (variant === 'mandatory_3bet' && street !== 'preflop') return null;
  const level = Number(hand.raiseLevel) || (street === 'preflop' ? 1 : 0);
  const need = street === 'preflop'
    ? (variant === 'mandatory_3bet' ? 3 : 2)
    : 1;
  if (level >= need) return null;
  if (variant === 'mandatory_3bet' && hand.threeBetOccurred) return null;

  const idx = playerIndex != null ? playerIndex : hand.currentPlayer;
  const p = idx != null && idx >= 0 ? hand.players?.[idx] : null;
  const toCall = p ? Math.max(0, (hand.currentBet || 0) - (p.currentBet || 0)) : 0;
  if (p && toCall > 0 && toCall >= (p.stack || 0)) return null;
  const betWasAllIn = (hand.players || []).some((o) => o.status !== 'folded'
    && o.id !== (p && p.id)
    && (o.stack || 0) === 0
    && (o.currentBet || 0) === (hand.currentBet || 0)
    && (hand.currentBet || 0) > 0);
  if (betWasAllIn) return null;

  const label = MANDATORY_LABEL[variant];
  const what = variant === 'mandatory_3bet' ? 'a 3-bet' : 'a raise';
  const where = street === 'preflop' ? ' preflop' : ' on this street';
  return { label, reason: `${label}: calling or limping is not allowed until there is ${what}${where}. Raise or fold.` };
}

export function applyAction(hand, playerId, type, amount, opts = {}) {
  let h = clone(hand);
  h._refundsApplied = false;
  if (h.ootActions) h.ootActions = h.ootActions.filter((o) => o.playerId !== playerId);
  const p = h.players[playerId];
  if (!p) return { error: 'Invalid player.' };
  const isLive = Boolean(opts.live ?? (h.gameType === 'live' || h.isLive === true));
  const hideAmounts = opts.hideAmounts != null
    ? Boolean(opts.hideAmounts)
    : (opts.resolveEffective != null ? !opts.resolveEffective : Boolean(h.hideAmounts));

  const prevPlayerBet = p.currentBet || 0;
  const prevPlayerStack = p.stack || 0;
  const prevGlobalBet = h.currentBet || 0;
  const isIndianAction = isIndianPokerVariant(h.variant);
  const prevGlobalRaiseLevel = h.raiseLevel || (h.street === 'preflop' && !isIndianAction && !isBombPotVariant(h.variant) ? 1 : 0);
  const otherNonFolded = h.players.filter((o) => o.id !== p.id && o.status !== 'folded');
  const otherMaxBet = otherNonFolded.length > 0 ? Math.max(...otherNonFolded.map((o) => o.currentBet || 0)) : 0;
  const toCall = Math.max(0, prevGlobalBet - prevPlayerBet);

  const rawInputType = type;
  const rawDesiredTotal = rawInputType === 'allin'
    ? (prevPlayerBet + prevPlayerStack)
    : (rawInputType === 'bet' || rawInputType === 'raise')
    ? Math.min(Number(amount) || 0, prevPlayerBet + prevPlayerStack)
    : rawInputType === 'call'
    ? Math.min(prevPlayerBet + toCall, prevPlayerBet + prevPlayerStack)
    : 0;
  const rawWentAllIn = (rawInputType === 'allin' && prevPlayerStack > 0)
    || ((rawInputType === 'bet' || rawInputType === 'raise' || rawInputType === 'call') && prevPlayerStack > 0 && rawDesiredTotal >= prevPlayerBet + prevPlayerStack - 1e-6);
  const rawIsRaise = prevGlobalBet > 0;
  const rawIncreased = (rawInputType === 'bet' || rawInputType === 'raise' || rawInputType === 'allin') && rawDesiredTotal > prevGlobalBet;
  const rawLevelGuess = rawIncreased ? (rawIsRaise ? (prevGlobalRaiseLevel || 1) + 1 : 1) : prevGlobalRaiseLevel;

  // Only convert to 'call' when facing a bet and the submitted amount does NOT exceed the facing bet itself
  if ((type === 'bet' || type === 'raise') && toCall > 0) {
    if (amount != null && amount <= Math.max(otherMaxBet, toCall + prevPlayerBet) && rawDesiredTotal <= prevGlobalBet) {
      type = 'call';
    }
  }

  if (h.mode === 'tournament' && (type === 'bet' || type === 'raise')) {
    if (!isMakeableBet(h, amount)) {
      const min = minChipInPlay(h);
      return { error: `Bet must be a multiple of ${min}.` };
    }
  }

  // Never pre-cap or convert bet/raise/allin into check; record the original chip commitment in full
  if (type === 'allin' && toCall > 0 && prevPlayerBet + prevPlayerStack <= prevGlobalBet) {
    type = 'call';
  }

  const isPLGame = h.gameType === 'pl' || h.gameType === 'pot_limit' || isPotLimitVariant(h.variant);
  if (opts.enforcePotLimit !== false && isPLGame && (type === 'bet' || type === 'raise' || type === 'allin')) {
    const plMax = potLimitMaxRaiseTo(h, playerId);
    if (type === 'allin' && prevPlayerBet + prevPlayerStack > plMax + 1e-6) {
      type = prevGlobalBet > 0 ? 'raise' : 'bet';
      amount = plMax;
    } else if ((type === 'bet' || type === 'raise') && (Number(amount) || 0) > plMax + 1e-6) {
      return { error: `Over pot limit – max ${Math.floor(plMax).toLocaleString('en-US')}.` };
    }
  }

  if (type !== 'straddle') h.straddleOpen = false;

  // All-In or Fold: preflop there is no check, call-partway, partial raise or
  // straddle — the only legal moves are fold and committing your whole stack.
  // (A "call" that consumes the player's whole stack is an all-in call, allowed.)
  if (isAllInOrFoldVariant(h.variant) && h.street === 'preflop'
    && type !== 'fold' && type !== 'allin') {
    const commitsAll = rawDesiredTotal >= prevPlayerBet + prevPlayerStack - 1e-6;
    if (type === 'check' || type === 'straddle' || !commitsAll) {
      return { error: 'All-In or Fold: preflop you can only all-in or fold.' };
    }
  }

  if (type === 'fold') {
    p.status = 'folded';
    p.lastAction = { type: 'fold' };
    p.hasActed = true;
    if (h.variant === 'indian_poker') {
      const ipCfg = normalizeIndianPokerConfig(h.indianPokerConfig);
      if (opts.foldedCard && opts.foldedCard.rank) {
        if (!Array.isArray(h.handFoldedCards)) h.handFoldedCards = [];
        h.handFoldedCards.push(opts.foldedCard);
      }
      const triggered = ipCfg.foldPenaltyEnabled && (
        Boolean(opts.isTopCardFold) ||
        (opts.foldedCard ? isIndianPokerTopCard(opts.foldedCard, ipCfg) : false)
      );
      if (triggered) {
        const rawPen = ipCfg.foldPenaltyMode === 'fixed'
          ? ipCfg.foldPenaltyFixed
          : ((Number(h.anteAmount) || 0) * ipCfg.foldPenaltyMultiplier);
        const pen = Math.min(Math.max(0, Math.round(rawPen * 100) / 100), p.stack);
        if (pen > 0) {
          p.stack = Math.max(0, Math.round((p.stack - pen) * 100) / 100);
          p.penaltyPaid = Math.round(((p.penaltyPaid || 0) + pen) * 100) / 100;
          const dest = (ipCfg.headsUpAutoSwitch && h.players.length === 2)
            ? 'direct'
            : ipCfg.foldPenaltyDestination;
          const recipients = dest === 'direct'
            ? h.players.filter((o) => o.id !== p.id && o.status !== 'folded')
            : [];
          if (dest === 'direct' && recipients.length > 0) {
            const shares = chopSplit(pen, recipients.map((r) => r.id), h.players, h.buttonSeat, minChipInPlay(h) || 1);
            shares.forEach((s) => {
              const rec = h.players.find((o) => o.id === s.playerId);
              if (rec) {
                rec.stack = Math.round((rec.stack + s.amount) * 100) / 100;
                rec.penaltyReceived = Math.round(((rec.penaltyReceived || 0) + s.amount) * 100) / 100;
              }
            });
            h.penalties = [...(h.penalties || []), {
              playerId: p.id,
              playerName: p.name,
              amount: pen,
              destination: 'direct',
              recipientNames: recipients.map((r) => r.name),
            }];
            p.lastAction.penalty = pen;
            p.lastAction.penaltyDest = 'direct';
          } else {
            h.pendingPenaltyRollover = Math.round(((h.pendingPenaltyRollover || 0) + pen) * 100) / 100;
            h.penalties = [...(h.penalties || []), {
              playerId: p.id,
              playerName: p.name,
              amount: pen,
              destination: 'rollover',
            }];
            p.lastAction.penalty = pen;
            p.lastAction.penaltyDest = 'rollover';
          }
        }
      }
    }
  } else if (type === 'check') {
    p.lastAction = { type: 'check' };
    p.hasActed = true;
  } else if (type === 'call') {
    const mandatoryBlock = mandatoryCallBlocker(h, h.players.findIndex((o) => o.id === p.id));
    if (mandatoryBlock) return { error: mandatoryBlock.reason };
    const pay = Math.min(toCall, p.stack);
    p.stack = Math.max(0, Math.round((p.stack - pay) * 100) / 100);
    p.currentBet = Math.round((p.currentBet + pay) * 100) / 100;
    p.totalBet = Math.round((p.totalBet + pay) * 100) / 100;
    const isShortAllinCall = p.stack === 0 && p.currentBet < h.currentBet;
    p.lastAction = {
      type: (isShortAllinCall && hideAmounts) ? 'allin' : 'call',
      amount: p.currentBet,
      callAmount: pay,
      raiseLevel: h.raiseLevel || 1,
      facingBet: prevGlobalBet,
    };
    p.hasActed = true;
    if (p.stack === 0) p.status = 'allin';
    if (h.ootActions) h.ootActions = h.ootActions.filter((o) => o.playerId !== p.id);
  } else if (type === 'bet' || type === 'raise') {
    const potBeforeAction = h.players.reduce((s, pl) => s + (Number(pl.totalBet) || 0), 0);
    const raiseTo = Math.max(prevPlayerBet, Number(amount) || 0);
    const isIndian = isIndianPokerVariant(h.variant);
    const minOpenBet = isIndian
      ? (h.gameType === 'fl' ? (Number(h.smallBet) || Number(h.anteAmount) || 1) : (Number(h.anteAmount) || 1))
      : (h.bigBlind || h.bombAmount || h.anteAmount || 1);
    const minReq = prevGlobalBet === 0
      ? minOpenBet
      : (h.street === 'preflop' && !isIndian && (!h.raiseLevel || h.raiseLevel <= 1))
      ? Math.max(prevGlobalBet * 2, prevGlobalBet + (h.lastRaiseAmount || minOpenBet))
      : (prevGlobalBet + Math.max(h.lastRaiseAmount || 0, minOpenBet));
    const isAllin = raiseTo >= prevPlayerBet + prevPlayerStack - 1e-6;
    if (raiseTo < minReq && !isAllin) {
      return { error: prevGlobalBet === 0 ? `Minimum bet is ${money(minReq, h.currency)}.` : `Minimum raise is ${money(minReq, h.currency)}.` };
    }
    const pay = Math.max(0, raiseTo - p.currentBet);
    const actual = Math.min(pay, p.stack);
    p.stack = Math.max(0, Math.round((p.stack - actual) * 100) / 100);
    p.currentBet = Math.round((p.currentBet + actual) * 100) / 100;
    p.totalBet = Math.round((p.totalBet + actual) * 100) / 100;
    const isRaise = prevGlobalBet > 0;
    const increased = p.currentBet > prevGlobalBet;
    const wentAllin = p.stack === 0;
    const prevLastRaise = h.lastRaiseAmount || h.bigBlind || h.bombAmount || 10;
    const isShortRaise = wentAllin && increased && (p.currentBet - prevGlobalBet) < prevLastRaise;
    let level = h.raiseLevel;
    if (increased) {
      h.raiseLevel = isRaise ? (h.raiseLevel || 1) + 1 : 1;
      if (h.raiseLevel >= 3) h.threeBetOccurred = true;
      level = h.raiseLevel;
      h.lastRaiseAmount = p.currentBet - prevGlobalBet;
      h.currentBet = p.currentBet;
      if (!isShortRaise) {
        h.shortAllinOpen = false;
        h.players.forEach((o) => {
          if (o.id !== p.id && o.status === 'active') o.hasActed = false;
        });
        if (h.ootActions) h.ootActions = h.ootActions.filter((o) => o.playerId === p.id);
      } else {
        h.shortAllinOpen = true;
        h.players.forEach((o) => {
          if (o.id !== p.id && o.status === 'active' && o.currentBet < h.currentBet) {
            o.hasActed = false;
          }
        });
      }
    }
    const baseType = wentAllin ? 'allin' : (isRaise ? 'raise' : 'bet');
    p.lastAction = {
      type: baseType,
      amount: p.currentBet,
      betChips: actual,
      potBefore: potBeforeAction,
      raiseLevel: level || (isRaise ? 2 : 1),
      didIncrease: increased,
      facingBet: prevGlobalBet,
    };
    if (wentAllin) p.status = 'allin';
    p.hasActed = true;
  } else if (type === 'allin') {
    const potBeforeAction = h.players.reduce((s, pl) => s + (Number(pl.totalBet) || 0), 0);
    const pay = p.stack;
    const prevLastRaise = h.lastRaiseAmount || h.bigBlind || h.bombAmount || 10;
    p.stack = 0;
    p.currentBet = Math.round((p.currentBet + pay) * 100) / 100;
    p.totalBet = Math.round((p.totalBet + pay) * 100) / 100;
    const newBet = p.currentBet;
    const increased = newBet > prevGlobalBet;
    const isShortRaise = increased && (newBet - prevGlobalBet) < prevLastRaise;
    const isCoveredCall = newBet <= prevGlobalBet && prevGlobalBet > 0;
    const isRaise = prevGlobalBet > 0;
    let level = h.raiseLevel;
    if (increased && !isCoveredCall) {
      h.raiseLevel = isRaise ? (h.raiseLevel || 1) + 1 : 1;
      if (h.raiseLevel >= 3) h.threeBetOccurred = true;
      level = h.raiseLevel;
      h.lastRaiseAmount = newBet - prevGlobalBet;
      h.currentBet = newBet;
      if (!isShortRaise) {
        h.shortAllinOpen = false;
        h.players.forEach((o) => {
          if (o.id !== p.id && o.status === 'active') o.hasActed = false;
        });
        if (h.ootActions) h.ootActions = h.ootActions.filter((o) => o.playerId === p.id);
      } else {
        h.shortAllinOpen = true;
        h.players.forEach((o) => {
          if (o.id !== p.id && o.status === 'active' && o.currentBet < h.currentBet) {
            o.hasActed = false;
          }
        });
      }
    }
    p.lastAction = {
      type: isCoveredCall && !hideAmounts ? 'call' : 'allin',
      amount: newBet,
      betChips: pay,
      potBefore: potBeforeAction,
      ...(isCoveredCall ? { callAmount: pay } : {}),
      raiseLevel: isCoveredCall ? (prevGlobalRaiseLevel || 1) : (level || (isRaise ? 2 : 1)),
      didIncrease: increased && !isCoveredCall,
      facingBet: prevGlobalBet,
    };
    p.hasActed = true;
    p.status = 'allin';
  } else if (type === 'straddle') {
    if (normalizeStraddleType(h) === 'none' && !h.mandatoryStraddle) {
      return { error: 'Straddles are not enabled in this game.' };
    }
    if (normalizeStraddleType(h) === 'mississippi') {
      // Mississippi: the chosen player posts before action reaches them; they
      // keep their option (hasActed stays false) and act last if unraised.
      if (p.status !== 'active' || p.stack <= 0) return { error: 'That player cannot straddle.' };
      if (p.hasActed) return { error: 'That player has already acted.' };
      if (p.lastAction && p.lastAction.type === 'straddle') return { error: 'That player has already straddled.' };
    }
    const newLevel = (h.straddleLevel || 0) + 1;
    const highestBlind = Math.max(
      h.bigBlind || 0,
      Number(h.thirdBlind) || 0,
      Number(h.fourthBlind) || 0
    );
    const baseTarget = Number(h.straddleAmount) || (highestBlind * 2);
    const target = amount != null && amount > 0
      ? Number(amount)
      : (baseTarget * Math.pow(2, newLevel - 1));
    const pay = Math.min(target - p.currentBet, p.stack);
    p.stack -= pay;
    p.currentBet += pay;
    p.totalBet += pay;
    h.straddleLevel = newLevel;
    h.raiseLevel = 1;
    h.lastRaiseAmount = Math.max(p.currentBet - h.currentBet, h.bigBlind);
    const didIncrease = p.currentBet > h.currentBet;
    h.currentBet = p.currentBet;
    if (p.stack === 0) {
      p.status = 'allin';
      p.lastAction = { type: 'allin', amount: p.currentBet, raiseLevel: 1, didIncrease, facingBet: prevGlobalBet };
    } else {
      p.lastAction = { type: 'straddle', amount: p.currentBet, raiseLevel: 1, didIncrease, facingBet: prevGlobalBet };
    }
    h.players.forEach((o) => {
      if (o.id !== p.id && o.status === 'active') o.hasActed = false;
    });
  }

  const rawPotAfter = h.players.reduce((s, pl) => s + (Number(pl.totalBet) || 0), 0) + (Number(h.rollOverPot) || 0);
  const potAfter = potTotal(h);
  const chips = p.lastAction && (p.lastAction.type === 'fold' || p.lastAction.type === 'check')
    ? 0
    : (p.lastAction && (p.lastAction.callAmount != null ? p.lastAction.callAmount : p.lastAction.amount)) || 0;
  const isAggressive = Boolean(
    p.lastAction && (
      p.lastAction.didIncrease ||
      p.lastAction.type === 'bet' ||
      p.lastAction.type === 'raise' ||
      p.lastAction.type === 'kill' ||
      (p.lastAction.type === 'allin' && (rawInputType === 'bet' || rawInputType === 'raise' || rawIncreased))
    )
  );

  // Record original raw action and amount separately from normalized display fields
  let rawActionStr = actionLabel(p.lastAction, isLive);
  let rawLastType = p.lastAction?.type || rawInputType;
  if (rawInputType !== 'fold' && rawInputType !== 'check') {
    if (rawWentAllIn && (rawInputType === 'allin' || rawInputType === 'bet' || rawInputType === 'raise')) {
      rawActionStr = isLive ? 'All in' : 'All-in';
      rawLastType = 'allin';
    } else if (rawInputType === 'call' || type === 'call') {
      rawActionStr = 'Call';
      rawLastType = 'call';
    } else if (rawInputType === 'bet' || rawInputType === 'raise') {
      const rType = rawIsRaise ? 'raise' : 'bet';
      rawActionStr = actionLabel({ type: rType, raiseLevel: rawLevelGuess }, isLive);
      rawLastType = rType;
    } else if (rawInputType === 'straddle') {
      rawActionStr = normalizeStraddleType(h) === 'mississippi' ? 'Mississippi Straddle' : 'Straddle';
      rawLastType = 'straddle';
    }
  }

  const rawBetToVal = p.currentBet || 0;
  const rawChipsVal = rawLastType === 'call' ? Math.max(0, rawBetToVal - prevPlayerBet) : rawBetToVal;

  if (p.lastAction) {
    p.lastAction.rawType = rawLastType;
    p.lastAction.rawAction = rawActionStr;
    p.lastAction.rawWentAllIn = rawWentAllIn;
    p.lastAction.rawRaiseLevel = rawLevelGuess;
    p.lastAction.rawDidIncrease = rawIncreased;
    p.lastAction.rawAmount = rawBetToVal;
    p.lastAction.rawBetTo = rawBetToVal;
    p.lastAction.rawStack = p.stack;
    if (p.lastAction.facingBet == null && rawInputType !== 'fold' && rawInputType !== 'check') {
      p.lastAction.facingBet = prevGlobalBet;
    }
  }

  h.actionHistory.push({
    street: h.street,
    player: p.name,
    playerId: p.id,
    action: rawActionStr,
    rawAction: rawActionStr,
    rawType: rawLastType,
    rawWentAllIn,
    rawRaiseLevel: rawLevelGuess,
    rawAmount: rawBetToVal,
    rawBetTo: rawBetToVal,
    rawChips: rawChipsVal,
    chips,
    betTo: rawBetToVal,
    prevBet: prevPlayerBet,
    facingBet: prevGlobalBet,
    raiseLevel: p.lastAction?.raiseLevel ?? h.raiseLevel ?? 0,
    isAggressive,
    rawPot: rawPotAfter,
    pot: potAfter,
    potBefore: p.lastAction?.potBefore ?? null,
    betChips: p.lastAction?.betChips ?? null,
  });

  // Dynamically normalize all active-street actions (recalculates caps on folds too)
  h = normalizeHandActions(h, { live: isLive, hideAmounts });

  if (h.variant === 'crazy_pineapple' && h.street === 'preflop' && p.status === 'allin') {
    h.cpNeedsDiscard = true;
  }

  const nonFolded = h.players.filter((pl) => pl.status !== 'folded');
  if (nonFolded.length <= 1) {
    h.phase = 'ended';
    h.currentPlayer = -1;
    return h;
  }

  const nextPlayer = nextToAct(h.players, playerId, h.killIdx, h.killDeferred, h.shortAllinOpen);
  if (streetComplete(h) || nextPlayer === -1 || bettingFrozen(h)) {
    h.currentPlayer = -1;
    const isLastStreet = h.street === 'ocean' || (h.street === 'river' && h.variant !== 'ocean') || !!variantMeta(h.variant).singleStreet;
    if (isLastStreet) {
      if (h.variant === 'red_river') {
        const cards = (h.communityCards || []).filter((c) => c && !c.hidden);
        const lastCard = cards[cards.length - 1];
        const isRed = lastCard && (lastCard.suit === 'h' || lastCard.suit === 'd' || lastCard.suit === '♥' || lastCard.suit === '♦');
        if (isRed) {
          h.phase = 'playing';
          if (!h.communityCards.some((c) => c.hidden)) {
            h.communityCards.push({ hidden: true });
          }
          h.players.forEach((pl) => {
            if (pl.status === 'active') {
              pl.currentBet = 0;
              pl.displayStreetBet = 0;
              pl.hasActed = false;
            }
          });
          h.currentBet = 0;
          h.lastRaiseAmount = h.bigBlind || h.bombAmount || 10;
          h.raiseLevel = 0;
          h.currentPlayer = bettingFrozen(h) ? -1 : firstActiveAfter(h.players, getPostflopButtonAnchor(h));
          h.message = 'Red river! Extra river card added – another round of betting.';
        } else {
          h.phase = 'ended';
        }
      } else {
        h.phase = 'ended';
      }
    } else {
      const nextMap = { preflop: 'flop', flop: 'turn', turn: 'river', ...(h.variant === 'ocean' ? { river: 'ocean' } : {}) };
      const next = nextMap[h.street];
      const frozen = bettingFrozen(h);
      if (!frozen) {
        const lowGame = variantMeta(h.variant).group === 'low';
        if (!lowGame) {
          const expected = next === 'flop' ? 3 : (next === 'turn' && h.variant === 'three_two_one') ? 2 : 1;
          for (let i = 0; i < expected; i++) h.communityCards.push({ hidden: true });
          if (h.doubleBoard) for (let i = 0; i < expected; i++) h.boardB.push({ hidden: true });
        }
        h.players.forEach((pl) => {
          pl.currentBet = 0;
          pl.displayStreetBet = 0;
          pl._oversizedCap = undefined;
          pl._effectiveCapped = false;
          const isCapped = pl._wasCapped || pl._allInCapped;
          if (pl.status === 'active' && !isCapped) {
            pl.hasActed = false;
            pl.lastAction = null;
            pl._wasCapped = false;
            pl._allInCapped = false;
          }
        });
        h.currentBet = 0;
        h.lastRaiseAmount = h.bigBlind || h.bombAmount || 10;
        h.raiseLevel = 0;
        h.straddleOpen = false;
        h.killDeferred = false;
        h.shortAllinOpen = false;
        h.ootActions = [];
        h.passiveBound = {};
        h.street = next;
        h.message = `Dealt the ${next.toUpperCase()}`;
        h.currentPlayer = firstActiveAfter(h.players, getPostflopButtonAnchor(h));
      } else {
        h.shortAllinOpen = false;
        h.message = `Betting complete – deal the ${next.toUpperCase()}`;
      }
    }
  } else {
    h.currentPlayer = nextPlayer;
    h.message = null;
  }
  if (h.killDeferred && h.killIdx >= 0 && h.killIdx === playerId) h.killDeferred = false;
  return h;
}

export function reconcileHandHideAmounts(hand, nextHideAmounts) {
  if (!hand) return hand;
  return normalizeHandActions(hand, { hideAmounts: Boolean(nextHideAmounts) });
}

export function getOotAggressiveLevel(hand, targetBet) {
  if (!hand) return 2;
  const street = hand.street || 'preflop';
  if (street === 'preflop') {
    const curLevel = Number(hand.raiseLevel) || 1;
    return Math.max(2, curLevel + 1);
  }
  const curBet = Number(hand.currentBet) || 0;
  if (curBet === 0) return 1;
  const curLevel = Number(hand.raiseLevel) || 1;
  return Math.max(2, curLevel + 1);
}

export function recordOutOfTurn(hand, playerId, kind, amount) {
  const h = clone(hand);
  if (!h.ootActions) h.ootActions = [];
  h.ootActions = h.ootActions.filter((o) => o.playerId !== playerId);
  const parsedAmount = parseAmount(amount);
  const entry = {
    playerId,
    street: h.street,
    kind,
    amount: parsedAmount != null ? parsedAmount : null,
    raiseLevel: null,
  };
  if (kind === 'aggressive' && parsedAmount != null && parsedAmount > 0) {
    entry.raiseLevel = getOotAggressiveLevel(h, parsedAmount);
  }
  h.ootActions.push(entry);
  if (kind === 'passive') {
    if (!h.passiveBound) h.passiveBound = {};
    h.passiveBound[playerId] = h.street;
  }
  return h;
}

export function dealNextStreet(hand, cards = [], hidden = false) {
  const nextMap = {
    preflop: 'flop',
    flop: 'turn',
    turn: 'river',
    ...(hand.variant === 'ocean' ? { river: 'ocean' } : {})
  };
  let next = nextMap[hand.street];
  if (!next && hand.variant === 'red_river') {
    const realCards = (hand.communityCards || []).filter((c) => c && !c.hidden);
    const lastCard = realCards[realCards.length - 1];
    const isRed = lastCard && (lastCard.suit === 'd' || lastCard.suit === 'h' || lastCard.suit === '♦' || lastCard.suit === '♥');
    if (isRed) next = 'river';
  }
  if (!next) return { error: 'No more streets to deal.' };
  const expected = next === 'flop' ? 3 : (next === 'turn' && hand.variant === 'three_two_one') ? 2 : 1;
  const boardCount = Number(hand.bombBoards) || (hand.runTimes >= 3 ? 3 : hand.doubleBoard ? 2 : 1);
  const isTriple = boardCount >= 3;
  const isDouble = boardCount >= 2;
  const totalExpected = expected * boardCount;
  const h = clone(hand);
  if (!Array.isArray(h.boardB)) h.boardB = [];
  if (!Array.isArray(h.boardC)) h.boardC = [];
  const targetLenAfterDeal =
    next === 'flop'
      ? 3
      : next === 'turn'
      ? (hand.variant === 'three_two_one' ? 5 : 4)
      : next === 'ocean'
      ? 6
      : (hand.variant === 'red_river'
          ? Math.max(5, (hand.communityCards || []).length + 1)
          : (hand.variant === 'three_two_one' ? 6 : 5));
  if (hidden) {
    while (h.communityCards.length < targetLenAfterDeal) h.communityCards.push({ hidden: true });
    if (isDouble) while (h.boardB.length < targetLenAfterDeal) h.boardB.push({ hidden: true });
    if (isTriple) while (h.boardC.length < targetLenAfterDeal) h.boardC.push({ hidden: true });
  } else {
    if (cards.length !== totalExpected) {
      return { error: `Deal exactly ${totalExpected} card(s) for the ${next.toUpperCase()}.` };
    }
    h.communityCards.push(...cards.slice(0, expected));
    if (isDouble) h.boardB.push(...cards.slice(expected, expected * 2));
    if (isTriple) h.boardC.push(...cards.slice(expected * 2, expected * 3));
  }
  const isFrozen = bettingFrozen(h);
  h.players.forEach((p) => {
    p.currentBet = 0;
    p._oversizedCap = undefined;
    p._effectiveCapped = false;
    if (p.stack === 0 && p.status !== 'folded') {
      p.status = 'allin';
    }
    const isCapped = p._wasCapped || p._allInCapped;
    if (p.status === 'active') {
      if (!isFrozen && !isCapped) {
        p.hasActed = false;
        p.lastAction = null;
        p._wasCapped = false;
        p._allInCapped = false;
      }
    }
  });
  h.currentBet = 0;
  h.lastRaiseAmount = h.bigBlind || h.bombAmount || 10;
  h.raiseLevel = 0;
  h.straddleOpen = false;
  h.killDeferred = false;
  h.shortAllinOpen = false;
  h.ootActions = [];
  h.passiveBound = {};
  h.street = next;
  h.message = null;
  h.currentPlayer = firstActiveAfter(h.players, getPostflopButtonAnchor(h));
  if (bettingFrozen(h)) {
    h.currentPlayer = -1;
    const isLastStreet = h.street === 'ocean' || (h.street === 'river' && h.variant !== 'ocean');
    if (isLastStreet) {
      const realCards = (h.communityCards || []).filter((c) => c && !c.hidden);
      const lastCard = realCards[realCards.length - 1];
      const isRed = h.variant === 'red_river' && realCards.length >= 5 && lastCard && (lastCard.suit === 'd' || lastCard.suit === 'h' || lastCard.suit === '♦' || lastCard.suit === '♥');
      if (isRed) {
        h.phase = 'playing';
        h.message = 'Red River card is RED! Deal next river card.';
      } else {
        h.phase = 'ended';
        h.message = 'Hand complete – award the pots to finish.';
      }
    } else {
      const nextStreet = { flop: 'turn', turn: 'river', river: 'ocean' }[h.street];
      if (nextStreet) {
        h.message = `Betting complete – deal the ${nextStreet.toUpperCase()}`;
      } else {
        h.message = 'Betting complete.';
      }
    }
  }
  return { hand: h };
}

export function fillBoard(hand, cards) {
  const isTriple = (Number(hand.bombBoards) >= 3) || (hand.boardC && hand.boardC.length > 0) || (hand.runTimes >= 3);
  const hiddenA = (hand.communityCards || []).filter((c) => c.hidden).length;
  const hiddenB = hand.doubleBoard ? (hand.boardB || []).filter((c) => c.hidden).length : 0;
  const hiddenC = isTriple ? (hand.boardC || []).filter((c) => c.hidden).length : 0;
  const total = hiddenA + hiddenB + hiddenC;
  if (total === 0) return { error: 'No hidden board cards to enter.' };

  // If cards.length === hiddenA and running multiple times on flop/turn of a single board:
  // This is the common flop (or flop+turn) being revealed across all boards!
  if (hand.runTimes && hand.runTimes >= 2 && !hand.doubleBoard && !hand.bombBoards && cards.length === hiddenA) {
    const h = clone(hand);
    let ci = 0;
    h.communityCards = (h.communityCards || []).map((c) => (c.hidden ? cards[ci++] : c));
    h.boardB = h.communityCards.map((c) => ({ ...c }));
    if (isTriple) h.boardC = h.communityCards.map((c) => ({ ...c }));
    return { hand: h };
  }

  if (cards.length !== total) return { error: `Enter ${total} card(s) for the board.` };
  const h = clone(hand);
  let ci = 0;
  h.communityCards = (h.communityCards || []).map((c) => (c.hidden ? cards[ci++] : c));
  if (h.doubleBoard) h.boardB = (h.boardB || []).map((c) => (c.hidden ? cards[ci++] : c));
  if (isTriple) h.boardC = (h.boardC || []).map((c) => (c.hidden ? cards[ci++] : c));
  return { hand: h };
}

export function postBlinds(hand) {
  if (!hand || hand.blindsPosted) return hand;
  const h = clone(hand);
  const n = h.players.length;
  if (h.bombPot || isBombPotVariant(h.variant)) {
    const bombAmt = Number(h.bombAmount) || Number(h.anteAmount) || Number(h.bigBlind) || 10;
    const bCount = h.variant === 'double_board_bomb_pot' ? 2 : (Number(h.bombBoards) || (h.doubleBoard ? 2 : 1));
    h.players.forEach((p) => {
      const a = Math.min(bombAmt, p.stack);
      p.stack -= a;
      p.totalBet += a;
      p.antePaid = (p.antePaid || 0) + a;
      p.currentBet = 0;
      p.lastAction = { type: 'ante', amount: a };
      if (p.stack === 0) p.status = 'allin';
    });
    const anchor = getPostflopButtonAnchor(h);
    h.pots = [{ amount: h.players.reduce((s, p) => s + p.totalBet, 0), eligible: h.players.map((p) => p.id) }];
    h.street = 'flop';
    h.currentBet = 0;
    h.lastRaiseAmount = h.bigBlind || bombAmt || 10;
    h.raiseLevel = 0;
    h.communityCards = [{ hidden: true }, { hidden: true }, { hidden: true }];
    h.boardB = bCount >= 2 ? [{ hidden: true }, { hidden: true }, { hidden: true }] : [];
    h.boardC = bCount >= 3 ? [{ hidden: true }, { hidden: true }, { hidden: true }] : [];
    h.doubleBoard = bCount >= 2;
    h.bombBoards = bCount;
    h.bombPot = true;
    h.bombAmount = bombAmt;
    h.currentPlayer = bettingFrozen({ players: h.players, currentBet: 0 }) ? -1 : firstActiveAfter(h.players, anchor);
    h.allowStraddle = false;
    h.straddleType = 'none';
    h.mississippiStraddle = false;
    h.allowMultiStraddle = false;
    h.mandatoryStraddle = false;
    h.mandatoryDoubleStraddle = false;
    h.maxStraddles = 0;
    h.straddleLevel = 0;
    h.straddleOpen = false;
    h.blindsPosted = true;
    h.message = `${bCount >= 2 ? 'Double board bomb pot' : 'Bomb pot'} – flop is out, no preflop action`;
    return h;
  }
  const buttonIndex = h.players.findIndex((p) => p.seat === h.buttonSeat);
  if (buttonIndex === -1) return h;
  if (h.variant === 'indian_poker') {
    const ipCfg = normalizeIndianPokerConfig(h.indianPokerConfig);
    const ipAnte = Math.max(0, Number(h.anteAmount) || 0);
    const huButtonBlind = !!(ipCfg.headsUpAutoSwitch && h.players.length === 2);
    h.headsUpAutoSwitchActive = huButtonBlind;
    if (huButtonBlind) {
      if (ipAnte > 0) {
        const bPay = Math.min(ipAnte, h.players[buttonIndex].stack);
        h.players[buttonIndex].stack = Math.max(0, Math.round((h.players[buttonIndex].stack - bPay) * 100) / 100);
        h.players[buttonIndex].currentBet = 0;
        h.players[buttonIndex].totalBet += bPay;
        h.players[buttonIndex].antePaid = (h.players[buttonIndex].antePaid || 0) + bPay;
        h.players[buttonIndex].lastAction = { type: 'btn_blind', amount: bPay };
      }
    } else if (ipAnte > 0) {
      h.players.forEach((p) => {
        const a = Math.min(ipAnte, p.stack);
        p.stack = Math.max(0, Math.round((p.stack - a) * 100) / 100);
        p.totalBet += a;
        p.antePaid = (p.antePaid || 0) + a;
        p.currentBet = 0;
        p.lastAction = { type: 'ante', amount: a };
      });
    }
    h.players.forEach((p) => { if (p.stack === 0) p.status = 'allin'; });
    h.pots = computePots(h.players, { rollOverPot: h.rollOverPot || 0 });
    h.anteAmount = ipAnte;
    h.currentBet = 0;
    h.lastRaiseAmount = Math.max(1, ipAnte || 1);
    h.raiseLevel = 0;
    h.currentPlayer = bettingFrozen({ players: h.players, currentBet: h.currentBet })
      ? -1
      : firstActiveAfter(h.players, buttonIndex);
    h.blindsPosted = true;
    const rollMsg = (Number(h.rollOverPot) || 0) > 0 ? ` · ${money(h.rollOverPot, h.currency)} roll-over pot` : '';
    h.message = huButtonBlind
      ? `Indian Poker (HU Button Blind ${money(ipAnte, h.currency)})${rollMsg}`
      : `Indian Poker${ipAnte > 0 ? ` (${money(ipAnte, h.currency)} ante)` : ' (No ante)'}${rollMsg}`;
    return h;
  }
  if (h.variant === 'short_deck') {
    const { ante, btnExtra } = shortDeckPosting(h);
    h.players.forEach((p) => {
      const a = Math.min(ante, p.stack);
      p.stack -= a;
      p.totalBet += a;
      p.antePaid = (p.antePaid || 0) + a;
      p.currentBet = 0;
      p.lastAction = { type: 'ante', amount: a };
    });
    const btnPay = Math.min(btnExtra, h.players[buttonIndex].stack);
    h.players[buttonIndex].stack -= btnPay;
    h.players[buttonIndex].totalBet += btnPay;
    h.players[buttonIndex].currentBet = btnPay;
    h.players[buttonIndex].lastAction = { type: 'btn_ante', amount: h.players[buttonIndex].totalBet };
    h.players.forEach((p) => { if (p.stack === 0) p.status = 'allin'; });
    h.pots = [{ amount: h.players.reduce((s, p) => s + p.totalBet, 0), eligible: h.players.map((p) => p.id) }];
    h.anteAmount = ante;
    h.currentBet = btnPay;
    h.lastRaiseAmount = btnPay || ante;
    h.raiseLevel = 1;
    h.currentPlayer = bettingFrozen({ players: h.players, currentBet: btnPay }) ? -1 : firstActiveAfter(h.players, buttonIndex);
    h.blindsPosted = true;
    h.message = `Short Deck: ${money(ante, h.currency)} ante (${money(ante + btnPay, h.currency)} on BTN)`;
    return h;
  }
  const isThreeBlinds = h.anteType === 'three_blinds' && n >= 3;
  const isFourBlinds = h.anteType === 'four_blinds' && n >= 4;
  const sbIndex = n === 2 ? buttonIndex : (buttonIndex + 1) % n;
  const bbIndex = n === 2 ? (buttonIndex + 1) % n : (buttonIndex + 2) % n;
  const tbIndex = (isThreeBlinds || isFourBlinds) ? (buttonIndex + 3) % n : -1;
  const fbIndex = isFourBlinds ? (buttonIndex + 4) % n : -1;

  const curLevelNum = playableLevelNumber(h.blindSchedule, h.blindLevel);
  const isEarlyNoAnte = h.anteType === 'bba' && h.bbaEarlyHalfAnte && curLevelNum <= (Number(h.bbaEarlyHalfAnteLevel) || 2);

  const activeCount = h.players.filter((p) => p.status !== 'eliminated' && p.status !== 'out').length;
  const isShortHandedSB = h.sbHalfAnteShortHanded && activeCount < (Number(h.shortHandedThreshold) || 5);
  let effectiveAnteType = h.anteType;
  if (h.anteType === 'bba' && isEarlyNoAnte) {
    effectiveAnteType = 'none';
  } else if (h.anteType === 'bba' && isShortHandedSB) {
    effectiveAnteType = 'sb_half_ante';
  }
  h.effectiveAnteType = effectiveAnteType;

  const bba = effectiveAnteType === 'bba';
  const isBtnAnte = effectiveAnteType === 'btn_ante';
  const isSBHalfAnte = effectiveAnteType === 'sb_half_ante';
  const ante = isEarlyNoAnte
    ? 0
    : (bba || isBtnAnte)
    ? h.bigBlind
    : isSBHalfAnte
    ? Math.round((Number(h.bigBlind) || 0) * 0.5 * 100) / 100
    : (h.anteAmount || 0);

  if (effectiveAnteType === 'traditional' && ante > 0) {
    h.players.forEach((p) => {
      const a = Math.min(ante, p.stack);
      p.stack -= a;
      p.totalBet += a;
      p.antePaid = (p.antePaid || 0) + a;
    });
  }

  const sb = Math.min(h.smallBlind, h.players[sbIndex].stack);
  h.players[sbIndex].stack -= sb;
  h.players[sbIndex].currentBet = sb;
  h.players[sbIndex].totalBet += sb;
  h.players[sbIndex].lastAction = { type: 'sb', amount: sb };

  const bb = Math.min(h.bigBlind, h.players[bbIndex].stack);
  h.players[bbIndex].stack -= bb;
  h.players[bbIndex].currentBet = bb;
  h.players[bbIndex].totalBet += bb;
  h.players[bbIndex].lastAction = { type: 'bb', amount: bb };

  if (isFourBlinds && tbIndex >= 0 && fbIndex >= 0) {
    const tbTarget = Number(h.thirdBlind) || (h.bigBlind * 2);
    const tb = Math.min(tbTarget, h.players[tbIndex].stack);
    h.players[tbIndex].stack -= tb;
    h.players[tbIndex].currentBet = tb;
    h.players[tbIndex].totalBet += tb;
    h.players[tbIndex].lastAction = { type: '3b', amount: tb };

    const fbTarget = Number(h.fourthBlind) || (h.bigBlind * 4);
    const fb = Math.min(fbTarget, h.players[fbIndex].stack);
    h.players[fbIndex].stack -= fb;
    h.players[fbIndex].currentBet = fb;
    h.players[fbIndex].totalBet += fb;
    h.players[fbIndex].lastAction = { type: '4b', amount: fb };
  } else if (isThreeBlinds && tbIndex >= 0) {
    const tbTarget = Number(h.thirdBlind) || (h.bigBlind * 2);
    const tb = Math.min(tbTarget, h.players[tbIndex].stack);
    h.players[tbIndex].stack -= tb;
    h.players[tbIndex].currentBet = tb;
    h.players[tbIndex].totalBet += tb;
    h.players[tbIndex].lastAction = { type: '3b', amount: tb };
  }

  if (bba && ante > 0) {
    const a = Math.min(ante, h.players[bbIndex].stack);
    h.players[bbIndex].stack -= a;
    h.players[bbIndex].totalBet += a;
    h.players[bbIndex].antePaid = (h.players[bbIndex].antePaid || 0) + a;
  }
  if (isBtnAnte && ante > 0) {
    const a = Math.min(ante, h.players[buttonIndex].stack);
    h.players[buttonIndex].stack -= a;
    h.players[buttonIndex].totalBet += a;
    h.players[buttonIndex].antePaid = (h.players[buttonIndex].antePaid || 0) + a;
  }
  if (isSBHalfAnte && ante > 0) {
    const a = Math.min(ante, h.players[bbIndex].stack);
    h.players[bbIndex].stack -= a;
    h.players[bbIndex].totalBet += a;
    h.players[bbIndex].antePaid = (h.players[bbIndex].antePaid || 0) + a;
  }

  h.players.forEach((p) => { if (p.stack === 0) p.status = 'allin'; });

  if (isFourBlinds && fbIndex >= 0) {
    const fbVal = h.players[fbIndex].currentBet || (Number(h.fourthBlind) || (h.bigBlind * 4));
    h.currentBet = fbVal;
    h.lastRaiseAmount = fbVal;
    h.raiseLevel = 1;
    h.currentPlayer = firstActiveAfter(h.players, fbIndex);
  } else if (isThreeBlinds && tbIndex >= 0) {
    const tbVal = h.players[tbIndex].currentBet || (Number(h.thirdBlind) || (h.bigBlind * 2));
    h.currentBet = tbVal;
    h.lastRaiseAmount = tbVal;
    h.raiseLevel = 1;
    h.currentPlayer = firstActiveAfter(h.players, tbIndex);
  } else {
    h.currentBet = h.players.reduce((m, p) => Math.max(m, p.currentBet || 0), 0) || bb;
    h.lastRaiseAmount = h.bigBlind;
    h.raiseLevel = 1;
    h.currentPlayer = firstActiveAfter(h.players, bbIndex);
  }

  if (bettingFrozen({ players: h.players, currentBet: h.currentBet })) {
    h.currentPlayer = -1;
    h.straddleOpen = false;
  }

  h.blindsPosted = true;
  h.message = null;
  return h;
}

export function endHand(hand) {
  const h = clone(hand);
  h.phase = 'ended';
  h.currentPlayer = -1;
  return h;
}

export function recomputeBlindsForLevel(hand, newSmallBlind, newBigBlind, newAnte) {
  const h = clone(hand);
  if (h.actionHistory && h.actionHistory.length > 0) return h;
  if (isBombPotVariant(h.variant)) {
    if (h.street !== 'preflop' && h.street !== 'flop') return h;
    const anteVal = Number(newAnte) || Number(newBigBlind) || Number(h.anteAmount) || Number(h.bombAmount) || 10;
    h.players.forEach((p) => {
      p.stack = p.initialStack;
      p.currentBet = 0;
      p.totalBet = 0;
      p.antePaid = 0;
      p.lastAction = null;
      p.hasActed = false;
      p.status = 'active';
      p._wasCapped = false;
    });
    if (h.blindsPosted !== false) {
      h.players.forEach((p) => {
        const a = Math.min(anteVal, p.stack);
        p.stack -= a;
        p.totalBet += a;
        p.antePaid = a;
        p.lastAction = { type: 'ante', amount: a };
        if (p.stack === 0) p.status = 'allin';
      });
      h.pots = [{ amount: h.players.reduce((s, p) => s + p.totalBet, 0), eligible: h.players.map((p) => p.id) }];
    }
    h.smallBlind = 0;
    h.bigBlind = 0;
    h.anteAmount = anteVal;
    h.bombAmount = anteVal;
    h.currentBet = 0;
    h.lastRaiseAmount = anteVal;
    h.raiseLevel = 0;
    const anchor = getPostflopButtonAnchor(h);
    h.currentPlayer = (h.blindsPosted === false || bettingFrozen({ players: h.players, currentBet: 0 }))
      ? -1
      : firstActiveAfter(h.players, anchor);
    return h;
  }
  if (h.street !== 'preflop') return h;
  if (h.bombPot) return h;
  const sb = newSmallBlind;
  const bb = newBigBlind;
  const n = h.players.length;
  const buttonIndex = h.players.findIndex((p) => p.seat === h.buttonSeat);
  if (buttonIndex === -1) return h;
  h.players.forEach((p) => {
    p.stack = p.initialStack;
    p.currentBet = 0;
    p.totalBet = 0;
    p.antePaid = 0;
    p.penaltyPaid = 0;
    p.penaltyReceived = 0;
    p.lastAction = null;
    p.hasActed = false;
    p.status = 'active';
    p._wasCapped = false;
  });
  if (h.variant === 'indian_poker') {
    const ipCfg = normalizeIndianPokerConfig(h.indianPokerConfig);
    const anteVal = Math.max(0, Number(newAnte != null ? newAnte : h.anteAmount) || 0);
    const huButtonBlind = !!(ipCfg.headsUpAutoSwitch && h.players.length === 2);
    h.headsUpAutoSwitchActive = huButtonBlind;
    if (h.blindsPosted !== false) {
      if (huButtonBlind) {
        if (anteVal > 0) {
          const bPay = Math.min(anteVal, h.players[buttonIndex].stack);
          h.players[buttonIndex].stack = Math.max(0, Math.round((h.players[buttonIndex].stack - bPay) * 100) / 100);
          h.players[buttonIndex].currentBet = 0;
          h.players[buttonIndex].totalBet = bPay;
          h.players[buttonIndex].antePaid = bPay;
          h.players[buttonIndex].lastAction = { type: 'btn_blind', amount: bPay };
        }
      } else if (anteVal > 0) {
        h.players.forEach((p) => {
          const a = Math.min(anteVal, p.stack);
          p.stack = Math.max(0, Math.round((p.stack - a) * 100) / 100);
          p.totalBet = a;
          p.antePaid = a;
          p.lastAction = { type: 'ante', amount: a };
        });
      }
      h.players.forEach((p) => { if (p.stack === 0) p.status = 'allin'; });
      h.pots = computePots(h.players, { rollOverPot: h.rollOverPot || 0 });
    }
    h.smallBlind = 0;
    h.bigBlind = 0;
    h.anteAmount = anteVal;
    h.currentBet = 0;
    h.lastRaiseAmount = Math.max(1, anteVal || 1);
    h.raiseLevel = 0;
    h.currentPlayer = (h.blindsPosted === false || bettingFrozen({ players: h.players, currentBet: h.currentBet }))
      ? -1
      : firstActiveAfter(h.players, buttonIndex);
    return h;
  }
  if (h.variant === 'short_deck') {
    // The sheet's small blind is the per-player ante; the big blind is the button's total.
    const anteVal = Number(newSmallBlind) > 0
      ? Number(newSmallBlind)
      : (Number(newAnte) > 0 ? Number(newAnte) : (Number(h.anteAmount) || 1));
    const btnTotal = Number(newBigBlind) > 0 ? Number(newBigBlind) : anteVal * 2;
    h.players.forEach((p) => {
      const a = Math.min(anteVal, p.stack);
      p.stack -= a;
      p.totalBet += a;
      p.antePaid = a;
      p.lastAction = { type: 'ante', amount: a };
    });
    const btnPay = Math.min(Math.max(0, btnTotal - anteVal), h.players[buttonIndex].stack);
    h.players[buttonIndex].stack -= btnPay;
    h.players[buttonIndex].totalBet += btnPay;
    h.players[buttonIndex].currentBet = btnPay;
    h.players[buttonIndex].lastAction = { type: 'btn_ante', amount: h.players[buttonIndex].totalBet };
    h.players.forEach((p) => { if (p.stack === 0) p.status = 'allin'; });
    h.pots = [{ amount: h.players.reduce((s, p) => s + p.totalBet, 0), eligible: h.players.map((p) => p.id) }];
    h.smallBlind = anteVal;
    h.bigBlind = btnTotal;
    h.anteAmount = anteVal;
    h.currentBet = btnPay;
    h.lastRaiseAmount = btnPay || anteVal;
    h.raiseLevel = 1;
    h.currentPlayer = firstActiveAfter(h.players, buttonIndex);
    if (bettingFrozen({ players: h.players, currentBet: h.currentBet })) h.currentPlayer = -1;
    return h;
  }
  const isThreeBlinds = h.anteType === 'three_blinds' && n >= 3;
  const isFourBlinds = h.anteType === 'four_blinds' && n >= 4;
  const sbIndex = n === 2 ? buttonIndex : (buttonIndex + 1) % n;
  const bbIndex = n === 2 ? (buttonIndex + 1) % n : (buttonIndex + 2) % n;
  const tbIndex = (isThreeBlinds || isFourBlinds) ? (buttonIndex + 3) % n : -1;
  const fbIndex = isFourBlinds ? (buttonIndex + 4) % n : -1;

  const curLevelNum = playableLevelNumber(h.blindSchedule, h.blindLevel);
  const isEarlyNoAnte = h.anteType === 'bba' && h.bbaEarlyHalfAnte && curLevelNum <= (Number(h.bbaEarlyHalfAnteLevel) || 2);

  const activeCount = h.players.filter((p) => p.status !== 'eliminated' && p.status !== 'out').length;
  const isShortHandedSB = h.sbHalfAnteShortHanded && activeCount < (Number(h.shortHandedThreshold) || 5);
  let effectiveAnteType = h.anteType;
  if (h.anteType === 'bba' && isEarlyNoAnte) {
    effectiveAnteType = 'none';
  } else if (h.anteType === 'bba' && isShortHandedSB) {
    effectiveAnteType = 'sb_half_ante';
  }
  h.effectiveAnteType = effectiveAnteType;

  const bba = effectiveAnteType === 'bba';
  const isBtnAnte = effectiveAnteType === 'btn_ante';
  const isSBHalfAnte = effectiveAnteType === 'sb_half_ante';
  const ante = isEarlyNoAnte
    ? 0
    : (bba || isBtnAnte)
    ? bb
    : isSBHalfAnte
    ? Math.round((Number(bb) || 0) * 0.5 * 100) / 100
    : (newAnte || 0);

  if (effectiveAnteType === 'traditional' && ante > 0) {
    h.players.forEach((p) => {
      const a = Math.min(ante, p.stack);
      p.stack -= a;
      p.totalBet += a;
      p.antePaid = (p.antePaid || 0) + a;
    });
  }

  const sbPay = Math.min(sb, h.players[sbIndex].stack);
  h.players[sbIndex].stack -= sbPay;
  h.players[sbIndex].currentBet = sbPay;
  h.players[sbIndex].totalBet += sbPay;
  h.players[sbIndex].lastAction = { type: 'sb', amount: sbPay };

  const bbPay = Math.min(bb, h.players[bbIndex].stack);
  h.players[bbIndex].stack -= bbPay;
  h.players[bbIndex].currentBet = bbPay;
  h.players[bbIndex].totalBet += bbPay;
  h.players[bbIndex].lastAction = { type: 'bb', amount: bbPay };

  if (isFourBlinds && tbIndex >= 0 && fbIndex >= 0) {
    const tbTarget = Number(h.thirdBlind) || (bb * 2);
    const tbPay = Math.min(tbTarget, h.players[tbIndex].stack);
    h.players[tbIndex].stack -= tbPay;
    h.players[tbIndex].currentBet = tbPay;
    h.players[tbIndex].totalBet += tbPay;
    h.players[tbIndex].lastAction = { type: '3b', amount: tbPay };

    const fbTarget = Number(h.fourthBlind) || (bb * 4);
    const fbPay = Math.min(fbTarget, h.players[fbIndex].stack);
    h.players[fbIndex].stack -= fbPay;
    h.players[fbIndex].currentBet = fbPay;
    h.players[fbIndex].totalBet += fbPay;
    h.players[fbIndex].lastAction = { type: '4b', amount: fbPay };
  } else if (isThreeBlinds && tbIndex >= 0) {
    const tbTarget = Number(h.thirdBlind) || (bb * 2);
    const tbPay = Math.min(tbTarget, h.players[tbIndex].stack);
    h.players[tbIndex].stack -= tbPay;
    h.players[tbIndex].currentBet = tbPay;
    h.players[tbIndex].totalBet += tbPay;
    h.players[tbIndex].lastAction = { type: '3b', amount: tbPay };
  }

  if (bba && ante > 0) {
    const a = Math.min(ante, h.players[bbIndex].stack);
    h.players[bbIndex].stack -= a;
    h.players[bbIndex].totalBet += a;
    h.players[bbIndex].antePaid = (h.players[bbIndex].antePaid || 0) + a;
  }
  if (isBtnAnte && ante > 0) {
    const a = Math.min(ante, h.players[buttonIndex].stack);
    h.players[buttonIndex].stack -= a;
    h.players[buttonIndex].totalBet += a;
    h.players[buttonIndex].antePaid = (h.players[buttonIndex].antePaid || 0) + a;
  }
  if (isSBHalfAnte && ante > 0) {
    const a = Math.min(ante, h.players[bbIndex].stack);
    h.players[bbIndex].stack -= a;
    h.players[bbIndex].totalBet += a;
    h.players[bbIndex].antePaid = (h.players[bbIndex].antePaid || 0) + a;
  }

  h.players.forEach((p) => { if (p.stack === 0) p.status = 'allin'; });
  h.smallBlind = sb;
  h.bigBlind = bb;
  h.anteAmount = ante;

  if (isFourBlinds && fbIndex >= 0) {
    const fbActual = h.players[fbIndex].currentBet || (Number(h.fourthBlind) || (bb * 4));
    h.currentBet = fbActual;
    h.lastRaiseAmount = fbActual;
    h.raiseLevel = 1;
    h.currentPlayer = firstActiveAfter(h.players, fbIndex);
  } else if (isThreeBlinds && tbIndex >= 0) {
    const tbActual = h.players[tbIndex].currentBet || (Number(h.thirdBlind) || (bb * 2));
    h.currentBet = tbActual;
    h.lastRaiseAmount = tbActual;
    h.raiseLevel = 1;
    h.currentPlayer = firstActiveAfter(h.players, tbIndex);
  } else {
    const bbActual = h.players[bbIndex].currentBet || bb;
    h.currentBet = h.players.reduce((m, p) => Math.max(m, p.currentBet || 0), 0) || bbActual;
    h.lastRaiseAmount = bb;
    h.raiseLevel = 1;
    h.currentPlayer = firstActiveAfter(h.players, bbIndex);
  }
  if (bettingFrozen({ players: h.players, currentBet: h.currentBet })) {
    h.currentPlayer = -1;
    h.straddleOpen = false;
  }
  return h;
}

export function bbaPotOpts(hand) {
  if (!hand) return {};
  const rollOverPot = Math.max(0, Number(hand.rollOverPot) || 0);
  const n = hand.players.length;
  const buttonIndex = hand.players.findIndex((p) => p.seat === hand.buttonSeat);
  if (buttonIndex === -1) return rollOverPot > 0 ? { rollOverPot } : {};

  const curLevelNum = playableLevelNumber(hand.blindSchedule, hand.blindLevel);
  const isEarlyNoAnte = hand.anteType === 'bba' && hand.bbaEarlyHalfAnte && curLevelNum <= (Number(hand.bbaEarlyHalfAnteLevel) || 2);
  if (isEarlyNoAnte) return rollOverPot > 0 ? { rollOverPot } : {};

  const activeCount = (hand.players || []).filter((p) => p.status !== 'eliminated' && p.status !== 'out').length;
  const isShortHandedSB = hand.sbHalfAnteShortHanded && activeCount < (Number(hand.shortHandedThreshold) || 5);
  const effectiveAnte = hand.anteType === 'bba' && isShortHandedSB ? 'sb_half_ante' : hand.anteType;

  if (effectiveAnte === 'bba') {
    const bbIndex = n === 2 ? (buttonIndex + 1) % n : (buttonIndex + 2) % n;
    const bbaAmount = Number(hand.bigBlind) || 0;
    return { bbaAmount, bbIndex, bigBlind: Number(hand.bigBlind) || 0, rollOverPot };
  }
  if (effectiveAnte === 'btn_ante') {
    return { bbaAmount: Number(hand.bigBlind) || 0, bbIndex: buttonIndex, bigBlind: Number(hand.bigBlind) || 0, rollOverPot };
  }
  if (effectiveAnte === 'sb_half_ante') {
    const bbIndex = n === 2 ? (buttonIndex + 1) % n : (buttonIndex + 2) % n;
    return { bbaAmount: Math.round((Number(hand.bigBlind) || 0) * 0.5 * 100) / 100, bbIndex, bigBlind: Number(hand.bigBlind) || 0, rollOverPot };
  }
  return rollOverPot > 0 ? { rollOverPot } : {};
}

function getDeadAnte(p, idx, opts = {}) {
  const contrib = Math.max(0, (p.initialStack ?? p.stack ?? 0) - (p.stack ?? 0) - (p.penaltyPaid || 0) + (p.penaltyReceived || 0));
  if (p.antePaid != null) return Math.min(contrib, Math.max(0, Number(p.antePaid) || 0));
  if (opts?.bbaAmount > 0 && idx === opts.bbIndex) {
    const bbCap = Number(opts.bigBlind) || 0;
    return Math.min(opts.bbaAmount, Math.max(0, contrib - bbCap));
  }
  return 0;
}

export function computePots(players, opts = {}) {
  // Side pots are sliced ONLY at non-folded all-in players' live chip caps
  // (never at active players' partial blinds/limps or dead antes). Dead antes
  // (traditional antes, BBA, short deck antes) and roll-over center pots always go
  // straight into the main pot without creating phantom betting layers.
  const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
  const rollOverPot = Math.max(0, r2(opts?.rollOverPot || 0));
  const entries = (players || []).map((p, idx) => {
    const total = Math.max(0, r2((p.initialStack ?? p.stack ?? 0) - (p.stack ?? 0) - (p.penaltyPaid || 0) + (p.penaltyReceived || 0)));
    const deadAnte = Math.min(total, r2(getDeadAnte(p, idx, opts)));
    const live = Math.max(0, r2(total - deadAnte));
    const isAllIn = p.status === 'allin' || (Number(p.stack) || 0) <= 0;
    return {
      id: p.id,
      name: p.name,
      status: p.status,
      isAllIn,
      deadAnte,
      live,
    };
  });

  const nonFolded = entries.filter((e) => e.status !== 'folded');
  const totalDeadAntes = r2(entries.reduce((s, e) => s + e.deadAnte, 0) + rollOverPot);

  if (nonFolded.length === 0) {
    return [{ amount: r2(entries.reduce((s, e) => s + e.deadAnte + e.live, 0) + rollOverPot), eligible: [] }];
  }
  if (nonFolded.length <= 1) {
    return [{ amount: r2(entries.reduce((s, e) => s + e.deadAnte + e.live, 0) + rollOverPot), eligible: nonFolded.map((e) => e.id) }];
  }

  // Strip a live bet no opponent could match. Dead antes stay in the main pot.
  const liveTop = [...nonFolded].sort((a, b) => b.live - a.live)[0];
  if (liveTop && liveTop.live > 0) {
    let secondMaxLive = 0;
    for (const e of entries) {
      if (e.id === liveTop.id) continue;
      const rawPlayer = (players || []).find((p) => p.id === e.id);
      const cap = (nonFolded.length >= 2 && e.status !== 'folded')
        ? e.live + Math.max(0, Number(rawPlayer?.stack) || 0)
        : e.live;
      if (cap > secondMaxLive) secondMaxLive = cap;
    }
    const uncalled = Math.max(0, r2(liveTop.live - secondMaxLive));
    if (uncalled > 0) liveTop.live = Math.max(0, r2(liveTop.live - uncalled));
  }

  const totalLive = r2(entries.reduce((s, e) => s + e.live, 0));
  const totalContestedPot = r2(totalDeadAntes + totalLive);
  const allNonFoldedWithContrib = entries
    .filter((e) => e.status !== 'folded' && (e.live > 0 || e.deadAnte > 0 || rollOverPot > 0 || nonFolded.length === 1))
    .map((e) => e.id);

  const topLive = nonFolded.reduce((m, e) => Math.max(m, e.live), 0);
  const allInCaps = [...new Set(
    nonFolded
      .filter((e) => e.isAllIn && e.live > 0 && e.live < topLive)
      .map((e) => e.live)
  )].sort((a, b) => a - b);

  if (allInCaps.length === 0) {
    return [{ amount: totalContestedPot, eligible: allNonFoldedWithContrib }];
  }

  const levels = [...allInCaps, topLive];
  const pots = [];
  let prev = 0;
  for (const level of levels) {
    let potAmount = 0;
    for (const e of entries) {
      potAmount += Math.max(0, Math.min(e.live, level) - prev);
    }
    potAmount = r2(potAmount);
    const eligible = nonFolded.filter((e) => e.live >= level).map((e) => e.id);
    if (potAmount > 0 && eligible.length >= 2) {
      pots.push({ amount: potAmount, eligible });
    }
    prev = level;
  }

  if (pots.length === 0) {
    return [{ amount: totalContestedPot, eligible: allNonFoldedWithContrib }];
  }

  // Dead antes & roll-over pot always go directly into the Main Pot (never create a side pot).
  if (totalDeadAntes > 0) {
    pots[0].amount = r2(pots[0].amount + totalDeadAntes);
  }

  // Money from folded players above the highest live level stays dead in the top contested pot.
  const foldedExcess = r2(
    entries
      .filter((e) => e.status === 'folded' && e.live > topLive)
      .reduce((s, e) => s + (e.live - topLive), 0)
  );
  if (foldedExcess > 0) {
    pots[pots.length - 1].amount = r2(pots[pots.length - 1].amount + foldedExcess);
  }

  const merged = [];
  for (const pot of pots) {
    const last = merged[merged.length - 1];
    if (last && JSON.stringify(last.eligible) === JSON.stringify(pot.eligible)) {
      last.amount = r2(last.amount + pot.amount);
    } else {
      merged.push({ ...pot });
    }
  }
  return merged.length > 0 ? merged : [{ amount: totalContestedPot, eligible: allNonFoldedWithContrib }];
}

// Returns the part of a live bet no other player matched (whether opponents folded,
// an all-in shoved over shorter stacks, or a covering player posted/bet more than
// a short all-in) to the player who made it. Dead antes stay in the pot.
export function refundUncontestedPots(hand) {
  let h = clone(hand);
  if (h._refundsApplied) return h;
  const nonFoldedPlayers = (h.players || []).filter((p) => p && p.status !== 'folded');
  if (nonFoldedPlayers.length <= 1) {
    h._refundsApplied = true;
    return h;
  }
  const opts = bbaPotOpts(h);
  const entries = h.players.map((p, idx) => {
    const contrib = Math.max(0, (p.initialStack ?? p.stack ?? 0) - (p.stack ?? 0) - (p.penaltyPaid || 0) + (p.penaltyReceived || 0));
    const deadAnte = Math.min(contrib, getDeadAnte(p, idx, opts));
    const live = Math.max(0, Math.round((contrib - deadAnte) * 100) / 100);
    return { p, live };
  });
  const top = entries
    .filter((e) => e.p.status !== 'folded')
    .sort((a, b) => b.live - a.live)[0];
  if (!top) {
    h._refundsApplied = true;
    return h;
  }
  const secondMaxLive = entries
    .filter((e) => e.p.id !== top.p.id)
    .reduce((m, e) => Math.max(m, e.live), 0);
  const uncalled = Math.max(0, Math.round((top.live - secondMaxLive) * 100) / 100);
  if (uncalled <= 0) {
    h._refundsApplied = true;
    return h;
  }

  const excess = Math.round(uncalled * 100) / 100;
  const hadStreetBet = (top.p.currentBet || 0) > 0;
  top.p.stack = Math.round((top.p.stack + excess) * 100) / 100;
  top.p.totalBet = Math.max(0, Math.round(((top.p.totalBet || 0) - excess) * 100) / 100);
  if (hadStreetBet) {
    top.p.currentBet = Math.max(0, Math.round(((top.p.currentBet || 0) - excess) * 100) / 100);
    h.currentBet = Math.max(0, ...h.players.filter((pl) => pl.status !== 'folded').map((pl) => pl.currentBet || 0));
  }
  top.p.refunded = Math.round(((top.p.refunded || 0) + excess) * 100) / 100;
  h.refunds = [{ playerId: top.p.id, amount: excess }];
  h._refundsApplied = true;
  h = normalizeHandActions(h);
  return h;
}

function chopOrder(winners, players, buttonSeat) {
  const buttonIdx = players.findIndex((p) => p.seat === buttonSeat);
  if (buttonIdx === -1) return winners.slice();
  function distFromButton(playerId) {
    const idx = players.findIndex((p) => p.id === playerId);
    if (idx === -1) return 999;
    const d = (idx - buttonIdx + players.length) % players.length;
    return d === 0 ? players.length : d;
  }
  return winners.slice().sort((a, b) => distFromButton(a) - distFromButton(b));
}

function effectiveSplitUnit(amount, unit) {
  const u = Number(unit) || 1;
  if (u > 1 && Math.abs(amount - Math.round(amount / u) * u) < 1e-6) {
    return u;
  }
  const cents = Math.round(amount * 100);
  return cents % 100 === 0 ? 1 : 0.01;
}

function chopSplit(amount, winners, players, buttonSeat, unit) {
  if (winners.length <= 1) {
    return [{ playerId: winners[0], amount }];
  }
  const u = effectiveSplitUnit(amount, unit);
  const totalUnits = Math.round(amount / u);
  const baseUnits = Math.floor(totalUnits / winners.length);
  const extraUnits = totalUnits - baseUnits * winners.length;
  const sorted = chopOrder(winners, players, buttonSeat);
  return sorted.map((wid, i) => ({
    playerId: wid,
    amount: Math.round((baseUnits + (i < extraUnits ? 1 : 0)) * u * 100) / 100,
  }));
}

export function resolveBountyHunter(h, victim) {
  if (!victim || !h.pots || !h.winners) return null;
  const victimInit = victim.initialStack != null ? victim.initialStack : victim.stack;

  // 1. Find the specific pot containing the victim's final chips
  let targetPotIndex = -1;
  for (let i = 0; i < h.pots.length; i++) {
    const pot = h.pots[i];
    if (pot.eligible && pot.eligible.includes(victim.id)) {
      targetPotIndex = i;
    }
  }
  if (targetPotIndex === -1) targetPotIndex = 0;

  // Helper to get unique players who won potIdx and covered victim at start of hand
  const getCoveringWinnersForPot = (potIdx) => {
    const potWinners = h.winners.filter((w) => w.potIndex === potIdx);
    const uniqueIds = [...new Set(potWinners.map((w) => w.playerId))];
    const players = uniqueIds.map((id) => h.players.find((p) => p.id === id)).filter(Boolean);
    return players.filter((p) => (p.initialStack != null ? p.initialStack : p.stack) >= victimInit);
  };

  // Check the specific pot containing the victim's final chips
  const coveringWinners = getCoveringWinnersForPot(targetPotIndex);

  // If a shorter stack wins the main pot and survives, the bounty goes to the player who wins the side pot among the remaining stacks
  if (coveringWinners.length === 0) {
    for (let sideIdx = targetPotIndex + 1; sideIdx < h.pots.length; sideIdx++) {
      const sideWinners = getCoveringWinnersForPot(sideIdx);
      if (sideWinners.length > 0) {
        return { winners: sideWinners, potIndex: sideIdx };
      }
    }
  } else {
    return { winners: coveringWinners, potIndex: targetPotIndex };
  }

  // Fallback: Check any winner across all pots that had victim covered
  const allCovering = h.winners
    .map((w) => h.players.find((p) => p.id === w.playerId))
    .filter((p) => p && (p.initialStack != null ? p.initialStack : p.stack) >= victimInit);
  const uniqueAll = [...new Set(allCovering)];
  if (uniqueAll.length > 0) {
    return { winners: uniqueAll, potIndex: targetPotIndex };
  }

  // Fallback to pot winners
  const fallbackWinners = [...new Set(h.winners.filter((w) => w.potIndex === targetPotIndex).map((w) => h.players.find((p) => p.id === w.playerId)).filter(Boolean))];
  return { winners: fallbackWinners, potIndex: targetPotIndex };
}

export function awardPots(hand, winnersMap, options = {}) {
  let h = clone(hand);
  if (!h._refundsApplied && !(Array.isArray(options.bonuses) && options.bonuses.length > 0 && (!winnersMap || Object.keys(winnersMap).length === 0))) {
    h = refundUncontestedPots(h);
  }
  const pots = computePots(h.players, bbaPotOpts(h));
  h.pots = pots;
  h.winners = [];
  h.nextRollOverPot = 0;
  const ipCfg = h.variant === 'indian_poker' ? normalizeIndianPokerConfig(h.indianPokerConfig) : null;
  const arrOf = (val) => Array.isArray(val) ? val : (val == null ? [] : [val]);
  const denoms = (h.chipDenominations || []).map(Number).filter((d) => d > 0);
  const unit = minChipInPlay(h) || (denoms.length ? Math.min(...denoms) : 1);

  pots.forEach((pot, i) => {
    const aArr = arrOf(winnersMap[i]);
    const bArr = options.winnersB ? arrOf(options.winnersB[i]) : null;
    const cArr = options.winnersC ? arrOf(options.winnersC[i]) : null;
    const lowArr = options.winnersLow ? arrOf(options.winnersLow[i]) : null;

    if (h.variant === 'indian_poker' && aArr.length > 1) {
      const shouldRollover = options.rollOverPots?.[i] !== undefined
        ? !!options.rollOverPots[i]
        : (ipCfg?.tieBreaker === 'rollover');
      if (shouldRollover) {
        h.nextRollOverPot = Math.round(((h.nextRollOverPot || 0) + pot.amount) * 100) / 100;
        h.winners.push({ potIndex: i, rollover: true, amount: pot.amount, tiedPlayerIds: aArr.slice() });
        return;
      }
    }

    if (cArr && cArr.length && bArr && bArr.length) {
      const effUnit = effectiveSplitUnit(pot.amount, unit);
      const totalUnits = Math.round(pot.amount / effUnit);
      const thirdUnits = Math.floor(totalUnits / 3);
      const aAmount = Math.round(thirdUnits * effUnit * 100) / 100;
      const bAmount = Math.round(thirdUnits * effUnit * 100) / 100;
      const cAmount = Math.round((pot.amount - aAmount - bAmount) * 100) / 100;
      const aShares = chopSplit(aAmount, aArr, h.players, h.buttonSeat, effUnit);
      const bShares = chopSplit(bAmount, bArr, h.players, h.buttonSeat, effUnit);
      const cShares = chopSplit(cAmount, cArr, h.players, h.buttonSeat, effUnit);
      aShares.forEach((s) => {
        const w = h.players.find((p) => p.id === s.playerId);
        if (w) w.stack += s.amount;
        h.winners.push({ potIndex: i, board: 'a', playerId: s.playerId, amount: s.amount });
      });
      bShares.forEach((s) => {
        const w = h.players.find((p) => p.id === s.playerId);
        if (w) w.stack += s.amount;
        h.winners.push({ potIndex: i, board: 'b', playerId: s.playerId, amount: s.amount });
      });
      cShares.forEach((s) => {
        const w = h.players.find((p) => p.id === s.playerId);
        if (w) w.stack += s.amount;
        h.winners.push({ potIndex: i, board: 'c', playerId: s.playerId, amount: s.amount });
      });
    } else if (lowArr && lowArr.length && aArr.length
      && !(lowArr.length === aArr.length && aArr.every((id) => lowArr.includes(id)))) {
      // Hi/Lo (PLO8): half the pot to the best high hand, half to the best low,
      // with the odd chip going to the high half.
      const effUnit = effectiveSplitUnit(pot.amount, unit);
      const totalUnits = Math.round(pot.amount / effUnit);
      const lowUnits = Math.floor(totalUnits / 2);
      const lowAmount = Math.round(lowUnits * effUnit * 100) / 100;
      const highAmount = Math.round((pot.amount - lowAmount) * 100) / 100;
      const highShares = chopSplit(highAmount, aArr, h.players, h.buttonSeat, effUnit);
      const lowShares = chopSplit(lowAmount, lowArr, h.players, h.buttonSeat, effUnit);
      highShares.forEach((s) => {
        const w = h.players.find((p) => p.id === s.playerId);
        if (w) w.stack += s.amount;
        h.winners.push({ potIndex: i, playerId: s.playerId, amount: s.amount, part: 'high' });
      });
      lowShares.forEach((s) => {
        const w = h.players.find((p) => p.id === s.playerId);
        if (w) w.stack += s.amount;
        h.winners.push({ potIndex: i, playerId: s.playerId, amount: s.amount, part: 'low' });
      });
    } else if (bArr && bArr.length) {
      const effUnit = effectiveSplitUnit(pot.amount, unit);
      const totalUnits = Math.round(pot.amount / effUnit);
      const halfUnits = Math.floor(totalUnits / 2);
      const aAmount = Math.round(halfUnits * effUnit * 100) / 100;
      const bAmount = Math.round((pot.amount - aAmount) * 100) / 100;
      const aShares = chopSplit(aAmount, aArr, h.players, h.buttonSeat, effUnit);
      const bShares = chopSplit(bAmount, bArr, h.players, h.buttonSeat, effUnit);
      aShares.forEach((s) => {
        const w = h.players.find((p) => p.id === s.playerId);
        if (w) w.stack += s.amount;
        h.winners.push({ potIndex: i, board: 'a', playerId: s.playerId, amount: s.amount });
      });
      bShares.forEach((s) => {
        const w = h.players.find((p) => p.id === s.playerId);
        if (w) w.stack += s.amount;
        h.winners.push({ potIndex: i, board: 'b', playerId: s.playerId, amount: s.amount });
      });
    } else {
      if (aArr.length === 0) return;
      const shares = chopSplit(pot.amount, aArr, h.players, h.buttonSeat, unit);
      shares.forEach((s) => {
        const w = h.players.find((p) => p.id === s.playerId);
        if (w) w.stack += s.amount;
        h.winners.push({ potIndex: i, playerId: s.playerId, amount: s.amount });
      });
    }
  });

  const sg = h.sideGames || {};
  h.sideNotes = [];
  if (h.bombPot) h.sideNotes.push('Bomb pot – flop dealt immediately, no preflop action');
  if (sg.killPot) h.sideNotes.push('Kill pot');
  if (sg.halfKill) h.sideNotes.push('Half-kill pot');
  if (h.variant === 'indian_poker') {
    if (h.nextRollOverPot > 0) {
      h.sideNotes.push(`Tie roll-over: ${money(h.nextRollOverPot, h.currency)} carries into next hand`);
    }
    if (Array.isArray(h.penalties)) {
      h.penalties.forEach((pen) => {
        if (pen.destination === 'direct') {
          h.sideNotes.push(`Top-card fold penalty: ${pen.playerName} paid ${money(pen.amount, h.currency)} directly to ${(pen.recipientNames || []).join(' & ') || 'opponents'}`);
        } else {
          h.sideNotes.push(`Top-card fold penalty: ${pen.playerName} added ${money(pen.amount, h.currency)} to next pot`);
        }
      });
    }
  }

  if (Array.isArray(options.bonuses)) {
    for (const b of options.bonuses) {
      const player = h.players.find((p) => p.id === b.playerId);
      if (!player) continue;
      const amt = Number(b.amount) || 0;
      if (amt <= 0) continue;
      if (b.type === 'sevenTwo') {
        let collected = 0;
        h.players.forEach((p) => {
          if (p.id === player.id) return;
          const pay = Math.min(amt, p.stack);
          p.stack -= pay;
          player.stack += pay;
          collected += pay;
        });
        h.sideNotes.push(`7-2: ${player.name} collected ${money(collected, h.currency)}`);
      } else if (b.type === 'bounty') {
        player.stack += amt;
        h.sideNotes.push(`Bounty: ${player.name} collected ${money(amt, h.currency)}`);
      } else if (b.type === 'mysteryBounty') {
        player.stack += amt;
        h.sideNotes.push(`Mystery bounty: ${player.name} collected ${money(amt, h.currency)}`);
      }
    }
  }

  // Process tournament bounties according to official bounty rules
  const isTournament = h.mode === 'tournament';
  const hasBounty = isTournament && Boolean((sg.bounty || h.bountyConfig?.bounty) && Number(sg.bountyAmount || h.bountyConfig?.bountyAmount) > 0);
  const hasMysteryBounty = isTournament && Boolean(sg.mysteryBounty || h.bountyConfig?.mysteryBounty);

  if (isTournament && (hasBounty || hasMysteryBounty)) {
    h.bountyAwards = h.bountyAwards || [];
    h.pendingMysteryBounties = h.pendingMysteryBounties || [];

    const eliminated = h.players.filter((p) => {
      const init = p.initialStack != null ? p.initialStack : 0;
      return init > 0 && p.stack <= 0;
    });

    for (const victim of eliminated) {
      const outcome = resolveBountyHunter(h, victim);
      if (outcome && outcome.winners.length > 0) {
        if (hasBounty) {
          const totalAmt = Number(sg.bountyAmount || h.bountyConfig?.bountyAmount) || 0;
          const share = totalAmt / outcome.winners.length;
          outcome.winners.forEach((winner) => {
            winner.bountiesCount = (winner.bountiesCount || 0) + 1;
            winner.bountyEarnings = (winner.bountyEarnings || 0) + share;
            h.bountyAwards.push({
              victimId: victim.id,
              victimName: victim.name,
              hunterId: winner.id,
              hunterName: winner.name,
              amount: share,
              potIndex: outcome.potIndex,
            });
          });
          const winnerNames = outcome.winners.map((w) => w.name).join(' & ');
          h.sideNotes.push(`Bounty: ${winnerNames} eliminated ${victim.name} (${money(totalAmt, h.currency)})`);
        }
        if (hasMysteryBounty) {
          h.pendingMysteryBounties.push({
            victimId: victim.id,
            victimName: victim.name,
            hunterIds: outcome.winners.map((w) => w.id),
            hunterNames: outcome.winners.map((w) => w.name),
            potIndex: outcome.potIndex,
          });
        }
      }
    }
  }

  let wonPots = new Set((h.wonPots || []).map((s) => Number(s)));
  h.winners.forEach((w) => {
    const p = h.players.find((pl) => pl.id === w.playerId);
    if (p) wonPots.add(Number(p.seat));
  });

  const mainIds = h.winners.filter((w) => w.potIndex === 0 && w.board !== 'b').map((w) => w.playerId);
  let lastWinnerSeat = h.lastWinnerSeat ?? null;
  let consecWins = h.consecWins || 0;
  if (mainIds.length === 1) {
    const w = h.players.find((pl) => pl.id === mainIds[0]);
    const wSeat = w ? Number(w.seat) : null;
    if (wSeat !== null && wSeat === lastWinnerSeat) consecWins += 1;
    else { lastWinnerSeat = wSeat; consecWins = 1; }
  } else {
    consecWins = 0;
  }
  h.lastWinnerSeat = lastWinnerSeat;
  h.consecWins = consecWins;

  const killOn = !!(sg.killPot || sg.halfKill);
  h.killType = sg.halfKill ? 'half' : 'kill';
  if (killOn) {
    if (consecWins >= 2 && lastWinnerSeat !== null) {
      h.killActive = true;
      h.killSeat = lastWinnerSeat;
    } else if (h.killActive && lastWinnerSeat !== null) {
      h.killActive = true;
      h.killSeat = lastWinnerSeat;
    }
  } else {
    h.killActive = false;
    h.killSeat = null;
  }

  if (sg.standUp) {
    const remaining = h.players.filter((p) => p.stack > 0);
    const nitters = remaining.filter((p) => !wonPots.has(Number(p.seat)));
    if (nitters.length === 1) {
      const nit = nitters[0];
      const penalty = Number(sg.standUpPenalty) || 0;
      if (penalty > 0) {
        const others = remaining.filter((p) => p.id !== nit.id);
        let total = 0;
        others.forEach((o) => {
          const pay = Math.min(penalty, nit.stack);
          nit.stack -= pay;
          o.stack += pay;
          total += pay;
        });
        h.sideNotes.push(`Nit: ${nit.name} paid ${money(total, h.currency)} (${money(penalty, h.currency)} × ${others.length})`);
      }
      h.sideNotes.push('Nit game ended — start it again in Side Games when ready.');
      wonPots = new Set();
      h.sideGames = { ...sg, standUp: false };
    }
  }
  // A player can hold chips after a capped shove is refunded, or when they win a
  // side pot while short; such a player is not all-in any more, and leaving status
  // 'allin' shows a leftover stack next to an all-in badge.
  h.players.forEach((p) => {
    if (p.status === 'allin' && Math.round((p.stack || 0) * 100) / 100 > 0) p.status = 'active';
  });
  h.wonPots = [...wonPots];
  h.phase = 'awarded';
  return h;
}

export function nextHand(hand) {
  const adj = hand.pendingAdjust || {};
  const live = hand.players
    .map((p) => ({
      name: p.name,
      seat: p.seat,
      stack: Math.max(0, p.stack + (adj[p.id] || 0)),
      reentries: p.reentries || 0,
      rebuys: p.rebuys || 0,
      timeBanks: p.timeBanks != null ? p.timeBanks : (hand.clockConfig?.initialTimeBanks ?? 3),
      usedBanks: 0,
    }))
    .filter((p) => p.stack > 0);
  const pending = hand.pendingPlayers || [];
  const remaining = [...live, ...pending].sort((a, b) => a.seat - b.seat);
  const remainingNames = new Set(remaining.map((p) => p.name));
  const newlyBustedRaw = hand.players
    .filter((p) => p.stack + (adj[p.id] || 0) <= 0)
    .map((p) => ({
      name: p.name,
      seat: p.seat,
      reentries: p.reentries || 0,
      stackAtElimination: p.initialStack != null
        ? Number(p.initialStack)
        : (Number(p.stack || 0) + Number(p.totalBet || 0)),
      bustedHandNumber: hand.handNumber,
    }));
  const elimRule = hand.simultaneousEliminationRule || 'equal';
  const finishPlacesStart = remaining.length + 1;
  const ordSuffix = (n) => {
    const s = ['th', 'st', 'nd', 'rd'];
    const v = n % 100;
    return s[(v - 20) % 10] || s[v] || s[0];
  };
  let newlyBusted = newlyBustedRaw;
  if (newlyBustedRaw.length > 0) {
    const count = newlyBustedRaw.length;
    const places = Array.from({ length: count }, (_, idx) => finishPlacesStart + idx);
    if (elimRule === 'stack') {
      const sorted = [...newlyBustedRaw].sort(
        (a, b) => (Number(b.stackAtElimination) || 0) - (Number(a.stackAtElimination) || 0)
      );
      const ranked = [];
      let i = 0;
      while (i < sorted.length) {
        const stk = Number(sorted[i].stackAtElimination) || 0;
        let j = i + 1;
        while (j < sorted.length && (Number(sorted[j].stackAtElimination) || 0) === stk) {
          j++;
        }
        const groupPlaces = places.slice(i, j);
        const assignedPlace = groupPlaces[0];
        const tied = groupPlaces.length > 1;
        const placeLabel = tied
          ? `T-${assignedPlace}${ordSuffix(assignedPlace)}`
          : `${assignedPlace}${ordSuffix(assignedPlace)}`;
        for (let k = i; k < j; k++) {
          ranked.push({
            ...sorted[k],
            place: assignedPlace,
            finishPlaces: groupPlaces,
            placeLabel,
            tied,
          });
        }
        i = j;
      }
      newlyBusted = ranked;
    } else {
      const assignedPlace = places[0];
      const tied = count > 1;
      const placeLabel = tied
        ? `T-${assignedPlace}${ordSuffix(assignedPlace)}`
        : `${assignedPlace}${ordSuffix(assignedPlace)}`;
      newlyBusted = newlyBustedRaw.map((p) => ({
        ...p,
        place: assignedPlace,
        finishPlaces: places,
        placeLabel,
        tied,
      }));
    }
  }
  const stillEliminated = (hand.eliminatedPlayers || []).filter((e) => !remainingNames.has(e.name));
  const eliminatedPlayers = [...stillEliminated, ...newlyBusted].filter((e) => !remainingNames.has(e.name));

  if (remaining.length <= 1) {
    return { gameOver: true, remaining, eliminatedPlayers };
  }

  if (hand.mode === 'cash') {
    remaining.forEach((p, idx) => {
      p.seat = idx + 1;
    });
  }

  let newButtonSeat;
  if (hand.variant === 'win_button' && hand.winners && hand.winners.length > 0) {
    const winnerId = hand.winners[0]?.playerId;
    const winnerPlayer = hand.players.find((p) => p.id === winnerId);
    const inRemaining = winnerPlayer ? remaining.find((p) => p.name === winnerPlayer.name) : null;
    if (inRemaining) {
      newButtonSeat = inRemaining.seat;
    } else {
      const oldButtonIdx = remaining.findIndex((p) => p.seat === hand.buttonSeat);
      const startIdx = oldButtonIdx === -1 ? 0 : (oldButtonIdx + 1) % remaining.length;
      newButtonSeat = remaining[startIdx].seat;
    }
  } else {
    const oldButtonIdx = remaining.findIndex((p) => p.seat === hand.buttonSeat);
    const startIdx = oldButtonIdx === -1 ? 0 : (oldButtonIdx + 1) % remaining.length;
    newButtonSeat = remaining[startIdx].seat;
  }

  const config = {
    players: remaining,
    smallBlind: hand.smallBlind,
    bigBlind: hand.bigBlind,
    thirdBlind: hand.thirdBlind,
    fourthBlind: hand.fourthBlind,
    anteType: hand.anteType,
    anteAmount: hand.anteAmount,
    sbHalfAnteShortHanded: hand.sbHalfAnteShortHanded,
    shortHandedThreshold: hand.shortHandedThreshold,
    bbaEarlyHalfAnte: !!hand.bbaEarlyHalfAnte,
    bbaEarlyHalfAnteLevel: Number(hand.bbaEarlyHalfAnteLevel) || 2,
    mode: hand.mode,
    currency: hand.currency,
    allowStraddle: hand.allowStraddle,
    straddleType: hand.straddleType || normalizeStraddleType(hand),
    allowMultiStraddle: hand.allowMultiStraddle,
    mandatoryStraddle: hand.mandatoryStraddle,
    mandatoryDoubleStraddle: hand.mandatoryDoubleStraddle,
    straddleAmount: hand.straddleAmount,
    mandatoryStraddleAmount: hand.mandatoryStraddleAmount,
    mandatoryDoubleStraddleAmount: hand.mandatoryDoubleStraddleAmount,
    blindSchedule: hand.blindSchedule,
    blindLevel: hand.blindLevel,
    levelConfig: hand.levelConfig,
    levelStartEpoch: hand.levelStartEpoch,
    levelHandsCompleted: hand.levelHandsCompleted,
    levelCount: hand.levelCount,
    tLevel: hand.tLevel,
    inBreak: hand.inBreak,
    pausedMs: hand.pausedMs,
    pauseStart: hand.pauseStart,
    pendingLevelIdx: hand.pendingLevelIdx,
    variant: hand.nextHandBombPot
      ? (hand.nextHandBombPot.variant || 'plo6')
      : isBombPotVariant(hand.variant)
      ? hand.variant
      : hand.bombPot
      ? (hand.baseVariant || 'holdem')
      : hand.variant,
    baseVariant: isBombPotVariant(hand.variant) ? hand.variant : (hand.baseVariant || hand.variant),
    baseDoubleBoard: isBombPotVariant(hand.variant)
      ? (hand.variant === 'double_board_bomb_pot')
      : (hand.baseDoubleBoard !== undefined ? hand.baseDoubleBoard : (hand.doubleBoard ?? false)),
    bombPot: isBombPotVariant(hand.variant) || !!hand.nextHandBombPot,
    bombAmount: hand.nextHandBombPot
      ? (hand.nextHandBombPot.anteAmount || hand.nextHandBombPot.bombAmount || hand.bombAmount || (hand.bigBlind * 5))
      : isBombPotVariant(hand.variant)
      ? (Number(hand.anteAmount) || Number(hand.bombAmount) || 10)
      : hand.bombAmount,
    bombBoards: hand.nextHandBombPot
      ? (hand.nextHandBombPot.boardCount || hand.nextHandBombPot.bombBoards || 2)
      : isBombPotVariant(hand.variant)
      ? (hand.variant === 'double_board_bomb_pot' ? 2 : 1)
      : (hand.baseDoubleBoard ? 2 : 1),
    doubleBoard: hand.nextHandBombPot
      ? ((hand.nextHandBombPot.boardCount || hand.nextHandBombPot.bombBoards || 2) >= 2)
      : isBombPotVariant(hand.variant)
      ? (hand.variant === 'double_board_bomb_pot')
      : (hand.baseDoubleBoard ?? false),
    runTimes: 1,
    boardB: [],
    boardC: [],
    nextHandBombPot: null,
    smallBet: hand.smallBet,
    bigBet: hand.bigBet,
    flMaxRaises: hand.flMaxRaises,
    chipDenominations: hand.chipDenominations,
    tableSize: hand.mode === 'cash' ? remaining.length : hand.tableSize,
    tournamentFormat: hand.tournamentFormat,
    maxReEntries: hand.maxReEntries,
    lateRegLevel: hand.lateRegLevel,
    lateRegEnabled: hand.lateRegEnabled,
    startingStack: hand.startingStack,
    rebuyPrice: hand.rebuyPrice,
    rebuyChips: hand.rebuyChips,
    rebuyRules: hand.rebuyRules || null,
    allowAddOn: hand.allowAddOn,
    addOnPrice: hand.addOnPrice,
    addOnChips: hand.addOnChips,
    eliminatedPlayers,
    simultaneousEliminationRule: hand.simultaneousEliminationRule || 'equal',
    clockConfig: hand.clockConfig,
    shotClockEnabled: hand.shotClockEnabled,
    temporaryGames: hand.temporaryGames || [],
    isTemporaryGame: !!hand.isTemporaryGame,
    temporaryGameTitle: hand.temporaryGameTitle || null,
    gameType: isPotLimitVariant(hand.variant) ? 'pl' : (hand.gameType || hand.baseGameType || 'nl'),
    baseGameType: isPotLimitVariant(hand.variant) ? 'pl' : (hand.baseGameType || hand.gameType || 'nl'),
    baseBombPot: hand.baseBombPot !== undefined ? hand.baseBombPot : !!hand.bombPot,
    baseBombBoards: hand.baseBombBoards || (hand.bombBoards || 1),
    sideGames: hand.sideGames || {},
    wonPots: hand.wonPots || [],
    lastWinnerSeat: hand.lastWinnerSeat ?? null,
    consecWins: hand.consecWins || 0,
    killActive: hand.killActive,
    killSeat: hand.killSeat,
    killType: hand.killType,
    ...(hand.variant === 'indian_poker' ? (() => {
      const ipCfg = normalizeIndianPokerConfig(hand.indianPokerConfig);
      const rollOverPot = Math.round(((Number(hand.nextRollOverPot) || 0) + (Number(hand.pendingPenaltyRollover) || 0)) * 100) / 100;
      let burnedCards = [];
      let indianPokerShuffleCount = Number(hand.indianPokerShuffleCount) || 1;
      let deckReshuffledThisHand = false;
      if (ipCfg.reshuffleTiming === 'every_hand') {
        burnedCards = [];
        indianPokerShuffleCount += 1;
      } else {
        const seen = new Set();
        for (const c of (hand.burnedCards || [])) {
          if (c && c.rank && c.suit) {
            const k = c.rank + c.suit;
            if (!seen.has(k)) { seen.add(k); burnedCards.push({ rank: c.rank, suit: c.suit }); }
          }
        }
        for (const c of (hand.handFoldedCards || [])) {
          if (c && c.rank && c.suit) {
            const k = c.rank + c.suit;
            if (!seen.has(k)) { seen.add(k); burnedCards.push({ rank: c.rank, suit: c.suit }); }
          }
        }
        const deckSize = buildIndianPokerDeck(ipCfg).length;
        if (deckSize - burnedCards.length < remaining.length) {
          burnedCards = [];
          indianPokerShuffleCount += 1;
          deckReshuffledThisHand = true;
        }
      }
      return {
        indianPokerConfig: ipCfg,
        rollOverPot,
        burnedCards,
        indianPokerShuffleCount,
        deckReshuffledThisHand,
      };
    })() : {}),
  };
  return { hand: startHand(config, newButtonSeat, hand.handNumber + 1) };
}

export function fmt(n) {
  const parsed = parseAmount(n);
  const num = parsed != null ? parsed : (Number(n) || 0);
  return num.toLocaleString('en-US');
}

export function money(n, currency = '') {
  const parsed = parseAmount(n);
  const num = parsed != null ? parsed : (Number(n) || 0);
  const absN = Math.abs(num);
  const sign = num < 0 ? '-' : '';
  const sym = currency || '';

  const hasDec = !Number.isInteger(num);
  const str = absN.toLocaleString('en-US', { minimumFractionDigits: hasDec ? 2 : 0, maximumFractionDigits: 2 });
  return `${sign}${sym}${str}`;
}

export function formatPotAmount(n, currency = '', hand = null, displayUnit = 'chips') {
  if (n == null || n === '') return '';
  const parsed = parseAmount(n);
  const num = parsed != null ? parsed : (Number(n) || 0);
  const absN = Math.abs(num);
  const sign = num < 0 ? '-' : '';
  const isTourney = hand?.mode === 'tournament';
  const sym = isTourney ? '' : (currency || '');
  const activeUnit = displayUnit || hand?.displayUnit || 'chips';

  if (activeUnit === 'bb' || activeUnit === 'both') {
    const bbVal = Number(hand?.bigBlind) || 0;
    if (bbVal > 0) {
      const bbs = absN / bbVal;
      const rounded = Math.round(bbs * 10) / 10;
      const str = rounded % 1 === 0 ? rounded.toFixed(0) : rounded.toFixed(1);
      if (activeUnit === 'bb') return `${sign}${str} BB`;
      // 'both' is used at an all-in when players picked different stack units.
      return `${formatPotAmount(n, currency, hand, 'chips')} (${str} BB)`;
    }
  }

  const hasDec = !Number.isInteger(num);
  const str = absN.toLocaleString('en-US', {
    minimumFractionDigits: hasDec ? 2 : 0,
    maximumFractionDigits: 2,
  });
  return `${sign}${sym}${str}`;
}

export function formatSessionName(hand) {
  if (!hand) return "Hold'em - Hand #1";
  if (hand.sessionName) return hand.sessionName;
  if (hand.config?.sessionName) return hand.config.sessionName;
  const num = hand.handNumber || 1;
  const isBomb = !!hand.bombPot;
  const v = (hand.variant || 'nlh').toLowerCase();
  if (v === 'bomb_pot') return `Bomb Pot - Hand #${num}`;
  if (v === 'double_board_bomb_pot') return `Double Board Bomb Pot - Hand #${num}`;

  let label = "Hold'em";
  if (v === 'plo6') label = 'PLO6';
  else if (v === 'plo5') label = 'PLO5';
  else if (v === 'plo' || v === 'plo4') label = 'PLO';
  else if (v === 'short_deck') label = 'Short Deck';
  else if (v === 'pineapple') label = 'Pineapple';
  else if (v === 'lazy_pineapple') label = 'Lazy Pineapple';
  else if (v === 'crazy_pineapple') label = 'Crazy Pineapple';
  else if (v === 'super_holdem') label = "Super Hold'em";
  else if (v === 'dramaha') label = 'Dramaha';
  else if (v === 'plo8') label = 'PLO8 (Hi/Lo)';
  else if (v === 'nlh_aof') label = 'NLH AoF';
  else if (v === 'plo_aof') label = 'PLO AoF';
  else if (v === 'ace_to_five') label = 'A-5 Lowball';
  else if (v === 'deuce_to_seven') label = '2-7 Lowball';
  else if (VARIANTS[v]?.label) label = VARIANTS[v].label;

  if (isBomb) {
    return `${label} Bomb Pot - Hand #${num}`;
  }
  return `${label} - Hand #${num}`;
}

export function formatPotOutcome(pot, potIndex, winners = [], players = [], currency = '') {
  const potLabel = potIndex === 0 ? 'Main pot' : `Side pot ${potIndex}`;
  const potWinners = (winners || []).filter((w) => w.potIndex === potIndex);
  if (!potWinners.length) return null;

  const potFormatted = money(pot.amount, currency);
  if (potWinners.some((w) => w.rollover)) {
    return `${potLabel}: Tie — ${potFormatted} rolls over to next hand`;
  }

  const playerCounts = {};
  potWinners.forEach((w) => {
    playerCounts[w.playerId] = (playerCounts[w.playerId] || 0) + 1;
  });

  const uniquePids = Object.keys(playerCounts);
  const totalShares = potWinners.length;

  const getPlayerName = (pid) => {
    const byId = (players || []).find((p) => String(p.id) === String(pid));
    if (byId) return byId.name;
    const bySeat = (players || []).find((p) => String(p.seat) === String(pid));
    return bySeat?.name || `Player ${pid}`;
  };

  const hiWinners = potWinners.filter((w) => w.part === 'high');
  const loWinners = potWinners.filter((w) => w.part === 'low');
  if (hiWinners.length && loWinners.length) {
    const fmtPart = (part, list) => {
      const amt = list.reduce((sum, w) => sum + (Number(w.amount) || 0), 0);
      const names = [...new Set(list.map((w) => w.playerId))]
        .map((pid) => {
          const n = list.filter((w) => w.playerId === pid).length;
          return n > 1 ? `${getPlayerName(pid)} (${n}/${list.length})` : getPlayerName(pid);
        });
      return `${names.join(' & ')} ${part} ${money(amt, currency)}`;
    };
    return `${potLabel}: ${fmtPart('high', hiWinners)} · ${fmtPart('low', loWinners)}`;
  }

  if (uniquePids.length === 1) {
    const winnerName = getPlayerName(uniquePids[0]);
    return `${potLabel}: ${winnerName} wins ${potFormatted}`;
  }

  // Multiple winners splitting the pot
  const parts = uniquePids.map((pid) => {
    const name = getPlayerName(pid);
    const count = playerCounts[pid];
    if (totalShares > uniquePids.length) {
      return `${name} (${count}/${totalShares})`;
    }
    return name;
  });

  const names = parts.join(' & ');
  return `${potLabel}: ${names} split ${potFormatted}`;
}

export function rankDisplay(r, handOrCfg = null) {
  if (r === 'JK') return 'JKR';
  if (r === 'T') return '10';
  if (r === 'A' && handOrCfg) {
    const cfg = handOrCfg?.indianPokerConfig || handOrCfg;
    if (cfg?.deckType === 'short_20' || handOrCfg === 'short_20') return '1';
  }
  return r;
}

const RV = { 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 7, 8: 8, 9: 9, T: 10, J: 11, Q: 12, K: 13, A: 14 };

function cmpScore(a, b) {
  if (!a && !b) return 0;
  if (!a) return -1;
  if (!b) return 1;
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const av = a[i] || 0;
    const bv = b[i] || 0;
    if (av > bv) return 1;
    if (av < bv) return -1;
  }
  return 0;
}


// --- Fast packed-score 5-card evaluators (numeric scores compare identically
// to cmpScore on the array scores from evaluate7/evaluate5DeucesWild: category
// doubled so 8.5 five-of-a-kind sorts between straight flush (8) and royal (9),
// then up to five base-15 tiebreak digits, zero-padded on the right). ---
function pack5(cat, t1 = 0, t2 = 0, t3 = 0, t4 = 0, t5 = 0) {
  let x = cat * 2;
  x = x * 15 + t1; x = x * 15 + t2; x = x * 15 + t3; x = x * 15 + t4; x = x * 15 + t5;
  return x;
}
const PACK_ROYAL = pack5(9, 14);
const PACK_SF_A = pack5(8, 14);

function evaluate5Num(c1, c2, c3, c4, c5) {
  const vals = [RV[c1.rank], RV[c2.rank], RV[c3.rank], RV[c4.rank], RV[c5.rank]].sort((a, b) => b - a);
  const flush = c1.suit === c2.suit && c2.suit === c3.suit && c3.suit === c4.suit && c4.suit === c5.suit;
  // distinct ranks descending + straight high (mirrors straightHigh in evaluate7)
  let sh = 0;
  {
    const d = [];
    for (const v of vals) if (d[d.length - 1] !== v) d.push(v);
    if (d.length === 5) {
      if (d[0] - d[4] === 4) sh = d[0];
      else if (d[0] === 14 && d[1] === 5 && d[4] === 2) sh = 5;
    }
  }
  if (flush && sh) return pack5(8, sh);
  // rank groups from the sorted values: [rank,count] runs
  const groups = [];
  for (const v of vals) {
    const g = groups[groups.length - 1];
    if (g && g[0] === v) g[1]++;
    else groups.push([v, 1]);
  }
  groups.sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const g0 = groups[0];
  const g1 = groups[1];
  if (g0[1] === 4) {
    const k = vals.find((v) => v !== g0[0]);
    return pack5(7, g0[0], k);
  }
  if (g0[1] === 3 && g1 && g1[1] === 2) return pack5(6, g0[0], g1[0]);
  if (flush) return pack5(5, vals[0], vals[1], vals[2], vals[3], vals[4]);
  if (sh) return pack5(4, sh);
  if (g0[1] === 3) {
    const k = vals.filter((v) => v !== g0[0]);
    return pack5(3, g0[0], k[0], k[1]);
  }
  if (g0[1] === 2 && g1 && g1[1] === 2) {
    const k = vals.find((v) => v !== g0[0] && v !== g1[0]);
    return pack5(2, g0[0], g1[0], k);
  }
  if (g0[1] === 2) {
    const k = vals.filter((v) => v !== g0[0]);
    return pack5(1, g0[0], k[0], k[1], k[2]);
  }
  return pack5(0, vals[0], vals[1], vals[2], vals[3], vals[4]);
}

function evaluateOmahaNum(hole, board) {
  let best = -1;
  for (let i = 0; i < hole.length; i++) {
    for (let j = i + 1; j < hole.length; j++) {
      for (let a = 0; a < board.length; a++) {
        for (let b = a + 1; b < board.length; b++) {
          for (let c = b + 1; c < board.length; c++) {
            const sc = evaluate5Num(hole[i], hole[j], board[a], board[b], board[c]);
            if (sc > best) best = sc;
          }
        }
      }
    }
  }
  return best;
}

// Numeric twin of evaluate5DeucesWild (same ordering, packed score out).
function evaluate5DeucesNum(c1, c2, c3, c4, c5) {
  const all = [c1, c2, c3, c4, c5];
  const nats = all.filter((c) => c && c.rank !== '2');
  const w = 5 - nats.length;
  if (w === 0) {
    const sc = evaluate5Num(c1, c2, c3, c4, c5);
    return sc === PACK_SF_A ? PACK_ROYAL : sc;
  }
  if (w >= 5) return PACK_ROYAL;
  const royalRank = (r) => RV[r] >= 10;
  if (w === 4) {
    const c = nats[0];
    return royalRank(c.rank) ? PACK_ROYAL : pack5(8.5, RV[c.rank]);
  }
  if (w === 3) {
    const [a, b] = nats;
    const v1 = RV[a.rank]; const v2 = RV[b.rank];
    if (v1 === v2) return pack5(8.5, v1);
    if (a.suit === b.suit && royalRank(a.rank) && royalRank(b.rank)) return PACK_ROYAL;
    if (a.suit === b.suit) {
      for (let h = 13; h >= 5; h--) if (fitsStraightWindow([a.rank, b.rank], h)) return pack5(8, h);
    }
    return pack5(7, Math.max(v1, v2), Math.min(v1, v2));
  }
  if (w === 2) {
    const [a, b, c] = nats;
    const v1 = RV[a.rank]; const v2 = RV[b.rank]; const v3 = RV[c.rank];
    if (v1 === v2 && v2 === v3) return pack5(8.5, v1);
    const sameSuit3 = a.suit === b.suit && b.suit === c.suit;
    if (sameSuit3 && royalRank(a.rank) && royalRank(b.rank) && royalRank(c.rank)) return PACK_ROYAL;
    if (sameSuit3) {
      for (let h = 13; h >= 5; h--) if (fitsStraightWindow([a.rank, b.rank, c.rank], h)) return pack5(8, h);
    }
    if (v1 === v2 || v1 === v3 || v2 === v3) {
      const quadRank = (v1 === v2 || v1 === v3) ? v1 : v2;
      const kicker = (v1 === v2) ? v3 : (v1 === v3 ? v2 : v1);
      return pack5(7, quadRank, kicker);
    }
    if (sameSuit3) {
      const naturalVals = [v1, v2, v3];
      const avail = [14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3].filter((val) => !naturalVals.includes(val));
      const fv = [...naturalVals, avail[0], avail[1]].sort((x, y) => y - x);
      return pack5(5, fv[0], fv[1], fv[2], fv[3], fv[4]);
    }
    for (let h = 14; h >= 5; h--) {
      if (fitsStraightWindow([a.rank, b.rank, c.rank], h)) return pack5(4, h);
    }
    const sv = [v1, v2, v3].sort((x, y) => y - x);
    return pack5(3, sv[0], sv[1], sv[2]);
  }
  // w === 1
  const natRanks = nats.map((c) => RV[c.rank]);
  if (natRanks[0] === natRanks[1] && natRanks[1] === natRanks[2] && natRanks[2] === natRanks[3]) {
    return pack5(8.5, natRanks[0]);
  }
  const existing = new Set(nats.map((c) => c.rank + c.suit));
  let best = -1;
  for (const r of ['A', 'K', 'Q', 'J', 'T', '9', '8', '7', '6', '5', '4', '3']) {
    for (const s of SUITS) {
      if (existing.has(r + s)) continue;
      let sc = evaluate5Num(nats[0], nats[1], nats[2], nats[3], { rank: r, suit: s });
      if (sc === PACK_SF_A) sc = PACK_ROYAL;
      if (sc > best) best = sc;
      if (best === PACK_ROYAL) return best;
    }
  }
  return best;
}

function forEachCombo5(cards, fn) {
  const n = cards.length;
  const idx = [0, 1, 2, 3, 4];
  for (;;) {
    if (fn(cards[idx[0]], cards[idx[1]], cards[idx[2]], cards[idx[3]], cards[idx[4]]) === false) return;
    let p = 4;
    while (p >= 0 && idx[p] === n - 5 + p) p--;
    if (p < 0) return;
    idx[p]++;
    for (let q = p + 1; q < 5; q++) idx[q] = idx[q - 1] + 1;
  }
}

function evaluate7DeucesNum(cards) {
  let best = -1;
  forEachCombo5(cards, (a, b, c, d, e) => {
    const sc = evaluate5DeucesNum(a, b, c, d, e);
    if (sc > best) best = sc;
    if (best === PACK_ROYAL) return false;
    return true;
  });
  return best;
}

export function evaluate7(cards, shortDeck = false) {
  const vals = cards.map((c) => RV[c.rank]).sort((a, b) => b - a);
  const suitCount = { s: 0, h: 0, d: 0, c: 0 };
  const suitRanks = { s: [], h: [], d: [], c: [] };
  for (const c of cards) {
    suitCount[c.suit]++;
    suitRanks[c.suit].push(RV[c.rank]);
  }
  let flushSuit = null;
  for (const s of SUITS) if (suitCount[s] >= 5) flushSuit = s;
  const rc = {};
  for (const v of vals) rc[v] = (rc[v] || 0) + 1;
  const groups = Object.entries(rc).map(([r, c]) => [Number(r), c]);
  groups.sort((a, b) => b[1] - a[1] || b[0] - a[0]);

  function straightHigh(rankArr) {
    const u = [...new Set(rankArr)].sort((a, b) => b - a);
    const arr = u.includes(14) ? [...u, shortDeck ? 5 : 1] : u;
    for (let i = 0; i <= arr.length - 5; i++) {
      if (arr[i] - arr[i + 4] === 4) return arr[i];
    }
    return 0;
  }

  if (flushSuit) {
    const sf = straightHigh(suitRanks[flushSuit]);
    if (sf) return [8, sf];
  }
  if (groups[0][1] === 4) {
    const k = vals.find((v) => v !== groups[0][0]);
    return [7, groups[0][0], k];
  }
  if (groups[0][1] === 3 && groups[1] && groups[1][1] >= 2) {
    return [shortDeck ? 5 : 6, groups[0][0], groups[1][0]];
  }
  if (flushSuit) {
    const fv = suitRanks[flushSuit].slice().sort((a, b) => b - a).slice(0, 5);
    return [shortDeck ? 6 : 5, ...fv];
  }
  const sh = straightHigh(vals);
  if (sh) return [4, sh];
  if (groups[0][1] === 3) {
    const k = vals.filter((v) => v !== groups[0][0]).slice(0, 2);
    return [3, groups[0][0], ...k];
  }
  if (groups[0][1] === 2 && groups[1] && groups[1][1] === 2) {
    const k = vals.find((v) => v !== groups[0][0] && v !== groups[1][0]);
    return [2, groups[0][0], groups[1][0], k];
  }
  if (groups[0][1] === 2) {
    const k = vals.filter((v) => v !== groups[0][0]).slice(0, 3);
    return [1, groups[0][0], ...k];
  }
  return [0, ...vals.slice(0, 5)];
}

export function evaluateOmahaStyle(hole, board) {
  let best = null;
  for (let i = 0; i < hole.length; i++) {
    for (let j = i + 1; j < hole.length; j++) {
      for (let a = 0; a < board.length; a++) {
        for (let b = a + 1; b < board.length; b++) {
          for (let c = b + 1; c < board.length; c++) {
            const sc = evaluate7([hole[i], hole[j], board[a], board[b], board[c]]);
            if (!best || cmpScore(sc, best) > 0) best = sc;
          }
        }
      }
    }
  }
  return best;
}

function lowScore5(cards, acesLow, countSF) {
  const vals = cards.map((c) => (c.rank === 'A' ? (acesLow ? 1 : 14) : RV[c.rank])).sort((a, b) => a - b);
  const counts = {};
  vals.forEach((v) => { counts[v] = (counts[v] || 0) + 1; });
  const dup = vals.length - Object.keys(counts).length;
  const distinct = [...new Set(vals)].sort((a, b) => a - b);
  let isStraight = distinct.length === 5 && distinct[4] - distinct[0] === 4;
  if (acesLow && isStraight && distinct[0] === 1) isStraight = false;
  const isFlush = new Set(cards.map((c) => c.suit)).size === 1;
  const penalty = (countSF && (isStraight || isFlush)) ? 1 : 0;
  const desc = [...vals].sort((a, b) => b - a);
  return [penalty, dup, ...desc];
}

export function evaluateLow(cards, acesLow, countSF) {
  const n = cards.length;
  if (n <= 5) return lowScore5(cards, acesLow, countSF);
  let best = null;
  const combo = (start, picked) => {
    if (picked.length === 5) {
      const sc = lowScore5(picked.map((i) => cards[i]), acesLow, countSF);
      if (!best || cmpScore(sc, best) < 0) best = sc;
      return;
    }
    for (let i = start; i < n; i++) {
      picked.push(i);
      combo(i + 1, picked);
      picked.pop();
    }
  };
  combo(0, []);
  return best;
}

const LOW8_RANKS = new Set(['A', '2', '3', '4', '5', '6', '7', '8']);

// Omaha Hi/Lo low half: exactly two hole cards plus three board cards, five
// unpaired ranks of eight or lower (aces low). Returns null when no low qualifies.
export function omahaLowScore(hole, board) {
  if (!hole || !board || hole.length < 2 || board.length < 3) return null;
  let best = null;
  for (let a = 0; a < hole.length - 1; a++) {
    for (let b = a + 1; b < hole.length; b++) {
      for (let x = 0; x < board.length - 2; x++) {
        for (let y = x + 1; y < board.length - 1; y++) {
          for (let z = y + 1; z < board.length; z++) {
            const cards = [hole[a], hole[b], board[x], board[y], board[z]];
            if (!cards.every((c) => c && LOW8_RANKS.has(c.rank))) continue;
            if (new Set(cards.map((c) => c.rank)).size !== 5) continue;
            const sc = evaluateLow(cards, true);
            if (!best || cmpScore(sc, best) < 0) best = sc;
          }
        }
      }
    }
  }
  return best;
}

function fitsStraightWindow(ranks, H) {
  const win = [H, H - 1, H - 2, H - 3, H - 4];
  const used = new Set();
  for (const r of ranks) {
    const v = RV[r];
    let matched = false;
    if (win.includes(v) && !used.has(v)) {
      used.add(v);
      matched = true;
    } else if (v === 14 && win.includes(1) && !used.has(1)) {
      used.add(1);
      matched = true;
    }
    if (!matched) return false;
  }
  return true;
}

export function evaluate5DeucesWild(cards5) {
  const deuces = cards5.filter((c) => c && c.rank === '2');
  const naturals = cards5.filter((c) => c && c.rank !== '2');
  const w = deuces.length;

  if (w === 0) {
    const sc = evaluate7(cards5);
    if (sc[0] === 8 && sc[1] === 14) return [9, 14];
    return sc;
  }

  if (w >= 5) return [9, 14];

  const candidateRanks = ['A', 'K', 'Q', 'J', 'T', '9', '8', '7', '6', '5', '4', '3'];
  const candidateSuits = ['s', 'h', 'd', 'c'];

  if (w === 4) {
    const c1 = naturals[0];
    if (['A', 'K', 'Q', 'J', 'T'].includes(c1.rank)) {
      return [9, 14]; // Royal Flush
    }
    return [8.5, RV[c1.rank]]; // Five of a Kind
  }

  if (w === 3) {
    const [c1, c2] = naturals;
    const v1 = RV[c1.rank];
    const v2 = RV[c2.rank];

    if (v1 === v2) {
      return [8.5, v1]; // Five of a Kind
    }

    if (c1.suit === c2.suit && ['A', 'K', 'Q', 'J', 'T'].includes(c1.rank) && ['A', 'K', 'Q', 'J', 'T'].includes(c2.rank)) {
      return [9, 14]; // Royal Flush
    }

    if (c1.suit === c2.suit) {
      for (let h = 13; h >= 5; h--) {
        if (fitsStraightWindow([c1.rank, c2.rank], h)) {
          return [8, h];
        }
      }
    }

    const rHigh = Math.max(v1, v2);
    const rLow = Math.min(v1, v2);
    return [7, rHigh, rLow];
  }

  if (w === 2) {
    const [c1, c2, c3] = naturals;
    const v1 = RV[c1.rank];
    const v2 = RV[c2.rank];
    const v3 = RV[c3.rank];

    if (v1 === v2 && v2 === v3) {
      return [8.5, v1]; // Five of a Kind
    }

    const sameSuit3 = c1.suit === c2.suit && c2.suit === c3.suit;
    const allRoyal = ['A', 'K', 'Q', 'J', 'T'].includes(c1.rank) &&
                     ['A', 'K', 'Q', 'J', 'T'].includes(c2.rank) &&
                     ['A', 'K', 'Q', 'J', 'T'].includes(c3.rank);
    if (sameSuit3 && allRoyal) {
      return [9, 14]; // Royal Flush
    }

    if (sameSuit3) {
      for (let h = 13; h >= 5; h--) {
        if (fitsStraightWindow([c1.rank, c2.rank, c3.rank], h)) {
          return [8, h];
        }
      }
    }

    if (v1 === v2 || v1 === v3 || v2 === v3) {
      const quadRank = (v1 === v2 || v1 === v3) ? v1 : v2;
      const kicker = (v1 === v2) ? v3 : (v1 === v3 ? v2 : v1);
      return [7, quadRank, kicker];
    }

    if (sameSuit3) {
      const naturalVals = [v1, v2, v3];
      const avail = [14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3].filter((val) => !naturalVals.includes(val));
      const flushVals = [...naturalVals, avail[0], avail[1]].sort((a, b) => b - a);
      return [5, ...flushVals];
    }

    for (let h = 14; h >= 5; h--) {
      if (fitsStraightWindow([c1.rank, c2.rank, c3.rank], h)) {
        return [4, h];
      }
    }

    const sortedVals = [v1, v2, v3].sort((a, b) => b - a);
    return [3, sortedVals[0], sortedVals[1], sortedVals[2]];
  }

  // w === 1
  const natRanks = naturals.map((c) => RV[c.rank]);
  if (natRanks[0] === natRanks[1] && natRanks[1] === natRanks[2] && natRanks[2] === natRanks[3]) {
    return [8.5, natRanks[0]]; // Five of a Kind
  }

  const existingKeys = new Set(naturals.map((c) => c.rank + c.suit));
  let bestScore = null;
  for (const r of candidateRanks) {
    for (const s of candidateSuits) {
      if (existingKeys.has(r + s)) continue;
      const sc = evaluate7([...naturals, { rank: r, suit: s }]);
      const finalSc = (sc[0] === 8 && sc[1] === 14) ? [9, 14] : sc;
      if (!bestScore || cmpScore(finalSc, bestScore) > 0) {
        bestScore = finalSc;
      }
    }
  }
  return bestScore || evaluate7(cards5);
}

export function evaluate7DeucesWild(cards) {
  const n = cards.length;
  if (n < 5) return evaluate7(cards);
  let bestScore = null;
  const combos = [];
  const generateCombos = (start, chosen) => {
    if (chosen.length === 5) {
      combos.push([...chosen]);
      return;
    }
    for (let i = start; i < n; i++) {
      chosen.push(cards[i]);
      generateCombos(i + 1, chosen);
      chosen.pop();
    }
  };
  generateCombos(0, []);

  for (const combo of combos) {
    const score = evaluate5DeucesWild(combo);
    if (!bestScore || cmpScore(score, bestScore) > 0) bestScore = score;
  }
  return bestScore || evaluate7(cards);
}

export function best5OfDeucesWild(cards) {
  const n = cards.length;
  if (n <= 5) return cards;
  let bestScore = null;
  let bestCards = null;
  const combos = [];
  const generateCombos = (start, chosen) => {
    if (chosen.length === 5) {
      combos.push([...chosen]);
      return;
    }
    for (let i = start; i < n; i++) {
      chosen.push(cards[i]);
      generateCombos(i + 1, chosen);
      chosen.pop();
    }
  };
  generateCombos(0, []);

  for (const combo of combos) {
    const score = evaluate5DeucesWild(combo);
    if (!bestScore || cmpScore(score, bestScore) > 0) {
      bestScore = score;
      bestCards = combo;
    }
  }
  return bestCards || cards.slice(0, 5);
}

export function calcEquity(holes, board, iterations = 20000, variant = 'nlh', holeSizeOverride, deadCards = [], indianPokerConfig = null) {
  const meta = variantMeta(variant);
  const holeSize = holeSizeOverride || (variant === 'pineapple' ? 2 : meta.holeSize);
  const numPlayers = holes.length;
  if (variant === 'indian_poker') {
    const ipCfg = normalizeIndianPokerConfig(indianPokerConfig);
    const deck = buildIndianPokerDeck(ipCfg);
    const consumeCard = (c) => {
      if (!c || c.hidden || !c.rank) return;
      let idx = -1;
      if (c.suit) {
        idx = deck.findIndex((d) => d.rank === c.rank && d.suit === c.suit);
      }
      if (idx < 0) {
        idx = deck.findIndex((d) => d.rank === c.rank);
      }
      if (idx >= 0) deck.splice(idx, 1);
    };
    for (const h of holes) if (h) for (const c of h) consumeCard(c);
    if (Array.isArray(deadCards)) {
      for (const c of deadCards) consumeCard(c);
    }
    const unknownIndices = [];
    for (let i = 0; i < numPlayers; i++) if (!holes[i] || holes[i].length < 1) unknownIndices.push(i);
    const wins = new Array(numPlayers).fill(0);
    const ties = new Array(numPlayers).fill(0);
    let splits = 0;
    const scoreSample = (playerCards) => {
      const scores = playerCards.map((c) => indianPokerCardScore(c, ipCfg));
      let best = scores[0];
      for (let i = 1; i < scores.length; i++) {
        if (cmpScore(scores[i], best) > 0) best = scores[i];
      }
      const winners = [];
      for (let i = 0; i < scores.length; i++) if (cmpScore(scores[i], best) === 0) winners.push(i);
      if (winners.length === 1) wins[winners[0]]++;
      else {
        splits++;
        for (const w of winners) ties[w]++;
      }
    };
    if (unknownIndices.length === 0) {
      scoreSample(holes.map((h) => h[0]));
      return {
        results: wins.map((w, i) => ({ win: w * 100, tie: ties[i] * 100 })),
        split: splits * 100,
      };
    }
    if (unknownIndices.length === 1 && deck.length > 0) {
      const uIdx = unknownIndices[0];
      for (const dCard of deck) {
        const sample = holes.map((h, i) => (i === uIdx ? dCard : h[0]));
        scoreSample(sample);
      }
      return {
        results: wins.map((w, i) => ({ win: (w / deck.length) * 100, tie: (ties[i] / deck.length) * 100 })),
        split: (splits / deck.length) * 100,
      };
    }
    const drawCount = unknownIndices.length;
    if (deck.length < drawCount) {
      return { results: holes.map(() => ({ win: 0, tie: 0 })), split: 0 };
    }
    const iters = Math.min(iterations, 6000);
    for (let it = 0; it < iters; it++) {
      for (let i = 0; i < drawCount; i++) {
        const j = i + Math.floor(Math.random() * (deck.length - i));
        const tmp = deck[i]; deck[i] = deck[j]; deck[j] = tmp;
      }
      let di = 0;
      const sample = holes.map((h) => (h && h.length >= 1 ? h[0] : deck[di++]));
      scoreSample(sample);
    }
    return {
      results: wins.map((w, i) => ({ win: (w / iters) * 100, tie: (ties[i] / iters) * 100 })),
      split: (splits / iters) * 100,
    };
  }
  const realBoard = Array.isArray(board) ? board.filter((c) => c && !c.hidden) : [];
  const lowGame = meta.group === 'low';
  let effectiveIters = variant === 'deuces_wild' ? Math.min(iterations, 3000) : iterations;
  if (variant === 'deuces_wild') effectiveIters = Math.min(effectiveIters, 2000);
  // Cost-aware cap: Omaha-style evaluation costs C(holeSize,2)*C(5,3) 5-card
  // evaluations per player per iteration (150 at PLO6), so scale iterations
  // down to keep total work bounded instead of freezing the UI.
  if (meta.group === 'omaha') {
    const combosPerEval = (holeSize * (holeSize - 1)) / 2 * 10;
    const budget = 900000;
    effectiveIters = Math.min(effectiveIters, Math.max(600, Math.floor(budget / Math.max(1, numPlayers) / combosPerEval)));
  }
  const used = new Set();
  for (const h of holes) if (h) for (const c of h) used.add(c.rank + c.suit);
  for (const c of realBoard) used.add(c.rank + c.suit);
  if (Array.isArray(deadCards)) {
    for (const c of deadCards) if (c && !c.hidden) used.add(c.rank + c.suit);
  }
  const deckRanks = meta.deck === 'short' ? ['6', '7', '8', '9', 'T', 'J', 'Q', 'K', 'A'] : RANKS;
  const deck = [];
  for (const r of deckRanks) {
    for (const s of SUITS) {
      const key = r + s;
      if (!used.has(key)) deck.push({ rank: r, suit: s });
    }
  }
  let needBoard;
  if (lowGame) {
    needBoard = 0;
  } else if (variant === 'red_river') {
    if (realBoard.length < 5) {
      needBoard = 5 - realBoard.length;
    } else {
      const lastCard = realBoard[realBoard.length - 1];
      const isRed = lastCard && (lastCard.suit === 'd' || lastCard.suit === 'h' || lastCard.suit === '♦' || lastCard.suit === '♥');
      needBoard = isRed ? 1 : 0;
    }
  } else if (variant === 'three_two_one' || variant === 'ocean') {
    needBoard = Math.max(0, 6 - realBoard.length);
  } else {
    needBoard = Math.max(0, 5 - realBoard.length);
  }
  let unknownHoles = 0;
  for (let i = 0; i < numPlayers; i++) if (!holes[i]) unknownHoles++;
  const totalDraw = needBoard + unknownHoles * holeSize;
  const numericEval = meta.group === 'omaha' || variant === 'deuces_wild';
  const evalFn = variant === 'lazy_pineapple'
    ? (h, b) => evaluateLazyPineapple(h, b, meta.deck === 'short')
    : meta.group === 'omaha'
    ? (h, b) => evaluateOmahaNum(h, b)
    : meta.group === 'low'
    ? (h, b) => evaluateLow([...h, ...b], meta.lowKind === 'a5', meta.lowKind === '27')
    : variant === 'deuces_wild'
    ? (h, b) => evaluate7DeucesNum([...h, ...b])
    : (h, b) => evaluate7([...h, ...b], meta.deck === 'short');
  const cmp = numericEval ? (a, b) => (a < b ? -1 : a > b ? 1 : 0) : cmpScore;
  const isSecondBest = variant === 'second_best';
  const wins = new Array(numPlayers).fill(0);
  const ties = new Array(numPlayers).fill(0);
  let splits = 0;
  for (let it = 0; it < effectiveIters; it++) {
    for (let i = 0; i < totalDraw; i++) {
      const j = i + Math.floor(Math.random() * (deck.length - i));
      const tmp = deck[i]; deck[i] = deck[j]; deck[j] = tmp;
    }
    let di = 0;
    const playerCards = [];
    for (let i = 0; i < numPlayers; i++) {
      if (holes[i]) playerCards.push(holes[i]);
      else {
        const drawn = [];
        for (let k = 0; k < holeSize; k++) drawn.push(deck[di++]);
        playerCards.push(drawn);
      }
    }
    const fullBoard = realBoard.slice();
    for (let i = 0; i < needBoard; i++) fullBoard.push(deck[di++]);
    const scores = playerCards.map((h) => evalFn(h, fullBoard));

    let targetScore;
    if (isSecondBest && numPlayers >= 2) {
      const sorted = [...scores].sort((a, b) => cmp(b, a));
      const topScore = sorted[0];
      const secondScoreObj = sorted.find((s) => cmp(s, topScore) !== 0);
      targetScore = secondScoreObj ? secondScoreObj : topScore;
    } else {
      let best = scores[0];
      for (let i = 1; i < numPlayers; i++) {
        const c = cmp(scores[i], best);
        if (meta.low ? c < 0 : c > 0) best = scores[i];
      }
      targetScore = best;
    }

    const winners = [];
    for (let i = 0; i < numPlayers; i++) if (cmp(scores[i], targetScore) === 0) winners.push(i);
    if (winners.length === 1) wins[winners[0]]++;
    else {
      splits++;
      for (let w = 0; w < winners.length; w++) ties[winners[w]]++;
    }
  }
  const results = [];
  for (let i = 0; i < numPlayers; i++) {
    results.push({
      win: (wins[i] / effectiveIters) * 100,
      tie: (ties[i] / effectiveIters) * 100,
    });
  }
  return { results, split: (splits / effectiveIters) * 100 };
}

/**
 * Effective M-ratio: M × (players / 10), where M = stack / orbit cost and
 * the orbit cost is SB + BB + antes over a full orbit (ante × all players).
 * With a big-blind ante the effective M is stack / (2.5 × BB).
 * Bomb pots have no blinds: the orbit cost is ante × players.
 */
export function calculateEffectiveM(player, hand) {
  if (!hand || !player) return null;
  const stack = Number(player.stack) || 0;
  const sb = Number(hand.smallBlind) || 0;
  const bb = Number(hand.bigBlind) || 0;
  const n = (hand.players || []).length || 1;

  if (isBombPotVariant(hand.variant) || (sb === 0 && bb === 0 && hand.bombPot)) {
    const anteVal = Number(hand.bombAmount || hand.anteAmount) || 0;
    const orbitCost = anteVal * n;
    if (orbitCost <= 0) return null;
    return (stack / orbitCost) * (n / 10);
  }

  if (hand.anteType === 'bba') {
    const cost = 2.5 * bb;
    if (cost <= 0) return null;
    return stack / cost;
  }

  const antes = hand.anteType === 'traditional' ? (Number(hand.anteAmount) || 0) * n : 0;
  const orbitCost = sb + bb + antes;
  if (orbitCost <= 0) return null;
  return (stack / orbitCost) * (n / 10);
}

export function calculateAllInOuts(hand, holeCards) {
  if (!hand || !holeCards) return [];
  const players = hand.players || [];
  const nf = players.filter((p) => p.status !== 'folded');
  if (nf.length < 2) return [];

  // Must be an all-in situation (at least one player is allin or no further action / currentPlayer === -1)
  const hasAllIn = nf.some((p) => p.status === 'allin' || p.stack === 0);
  if (!hasAllIn && hand.currentPlayer !== -1) return [];

  const variant = hand.variant || 'nlh';
  if (isNoBoardVariant(variant)) return [];
  const meta = variantMeta(variant);
  const lowGame = meta.group === 'low';

  // Ensure all active contestants have complete known hole cards
  const contestants = [];
  for (const p of nf) {
    const h = holeCards[p.id];
    if (!h || !holeCardsComplete(hand, h)) return [];
    contestants.push(p);
  }

  const isTripleRun = (Number(hand.bombBoards) >= 3) || (hand.boardC && hand.boardC.length > 0) || (Number(hand.runTimes) >= 3);
  const isMultiRun = (Number(hand.runTimes) >= 2) || hand.doubleBoard || isTripleRun;

  const boardA = (hand.communityCards || []).filter((c) => c && !c.hidden);
  const boardB = (hand.boardB || []).filter((c) => c && !c.hidden);
  const boardC = (hand.boardC || []).filter((c) => c && !c.hidden);

  let board = boardA;
  const targetLen = (variant === 'three_two_one' || variant === 'ocean') ? 6 : 5;
  if (boardA.length >= targetLen && isMultiRun) {
    if (boardB.length < targetLen) {
      board = boardB;
    } else if (isTripleRun && boardC.length < targetLen) {
      board = boardC;
    } else {
      return [];
    }
  }

  // If board is complete: no future outs
  if (board.length >= targetLen) return [];

  // Omaha and Lazy Pineapple require at least 3 community cards
  if ((meta.group === 'omaha' || variant === 'lazy_pineapple') && board.length < 3) return [];

  const evalFn = variant === 'lazy_pineapple'
    ? (h, b) => evaluateLazyPineapple(h, b, meta.deck === 'short')
    : meta.group === 'omaha'
    ? (h, b) => evaluateOmahaStyle(h, b)
    : lowGame
    ? (h, b) => evaluateLow([...h, ...b], meta.lowKind === 'a5', meta.lowKind === '27')
    : variant === 'deuces_wild'
    ? (h, b) => evaluate7DeucesWild([...h, ...b])
    : (h, b) => evaluate7([...h, ...b], meta.deck === 'short');

  const isSecondBest = variant === 'second_best';
  const isHeadsUp = contestants.length === 2;
  const scores = contestants.map((p) => evalFn(holeCards[p.id], board));
  if (scores.some((s) => !s)) return [];

  let currentTargetScore;
  if (isSecondBest && contestants.length >= 2) {
    const sorted = [...scores].sort((a, b) => cmpScore(b, a));
    const topScore = sorted[0];
    currentTargetScore = sorted.find((s) => cmpScore(s, topScore) !== 0) || topScore;
  } else {
    let best = scores[0];
    for (let i = 1; i < contestants.length; i++) {
      const c = cmpScore(scores[i], best);
      if (lowGame ? c < 0 : c > 0) best = scores[i];
    }
    currentTargetScore = best;
  }

  // Identify contestants who are currently trailing or tied for leader
  const candidates = [];
  contestants.forEach((p, idx) => {
    const diff = cmpScore(scores[idx], currentTargetScore);
    if (diff !== 0) {
      candidates.push({ player: p, currentScore: scores[idx], isTied: false });
    } else {
      const tiedCount = contestants.filter((_, oIdx) => cmpScore(scores[oIdx], currentTargetScore) === 0).length;
      if (tiedCount > 1) {
        candidates.push({ player: p, currentScore: scores[idx], isTied: true });
      }
    }
  });

  if (candidates.length === 0) return [];

  // Build remaining unseen cards in deck (excluding all hole cards, folded cards, and board cards)
  const used = new Set();
  for (const p of players) {
    const h = holeCards[p.id];
    if (h) for (const c of h) if (c && !c.hidden) used.add(c.rank + c.suit);
  }
  if (Array.isArray(hand.foldedCards)) {
    for (const c of hand.foldedCards) if (c && !c.hidden) used.add(c.rank + c.suit);
  }
  for (const c of boardA) if (c && !c.hidden) used.add(c.rank + c.suit);
  for (const c of boardB) if (c && !c.hidden) used.add(c.rank + c.suit);
  for (const c of boardC) if (c && !c.hidden) used.add(c.rank + c.suit);

  const deckRanks = meta.deck === 'short' ? ['6', '7', '8', '9', 'T', 'J', 'Q', 'K', 'A'] : RANKS;
  const remainingDeck = [];
  for (const r of deckRanks) {
    for (const s of SUITS) {
      if (!used.has(r + s)) remainingDeck.push({ rank: r, suit: s });
    }
  }

  // Ranking orders: A to 2, then spades, hearts, diamonds, clubs
  const RANK_ORDER = { A: 14, K: 13, Q: 12, J: 11, T: 10, '9': 9, '8': 8, '7': 7, '6': 6, '5': 5, '4': 4, '3': 3, '2': 2 };
  const SUIT_ORDER = { s: 0, h: 1, d: 2, c: 3 };

  const beats = (score1, score2) => {
    const c = cmpScore(score1, score2);
    return lowGame ? c < 0 : c > 0;
  };
  const ties = (score1, score2) => cmpScore(score1, score2) === 0;
  const loses = (score1, score2) => {
    const c = cmpScore(score1, score2);
    return lowGame ? c > 0 : c < 0;
  };

  const results = [];
  for (const item of candidates) {
    const p = item.player;
    const currentScore = item.currentScore;
    const winOuts = [];
    const chopOuts = [];
    const myHole = holeCards[p.id];

    for (const card of remainingDeck) {
      const candidateBoard = [...board, card];
      const myCandidateScore = evalFn(myHole, candidateBoard);

      if (isSecondBest && contestants.length >= 2) {
        const candidateScores = contestants.map((cPlayer) => evalFn(holeCards[cPlayer.id], candidateBoard));
        const sorted = [...candidateScores].sort((a, b) => cmpScore(b, a));
        const top = sorted[0];
        const sec = sorted.find((s) => cmpScore(s, top) !== 0) || top;

        if (cmpScore(myCandidateScore, sec) === 0) {
          winOuts.push({ ...card, isDirty: false, isChop: false });
        }
        continue;
      }

      if (isHeadsUp) {
        const opp = contestants.find((c) => c.id !== p.id);
        const oppId = opp.id;
        const oppCurrentScore = evalFn(holeCards[oppId], board);
        const oppCandidateScore = evalFn(holeCards[oppId], candidateBoard);

        if (item.isTied) {
          // Reminder: if tied at the moment, only show outs for the player who has a chance to win.
          // Do NOT show chop outs if tied at the moment.
          if (beats(myCandidateScore, oppCandidateScore)) {
            winOuts.push({ ...card, isDirty: false, isChop: false });
          }
        } else {
          // Hero is currently behind!
          // Check 1 (The "Actual Out" Test): Does Hero's new hand (with card C) beat Villain's current, static hand (evaluated without card C)?
          // • If NO: Stop immediately. Card C is a Brick / Non-Out.
          // • If YES: Card C is a valid out. Proceed to Check 2.
          if (!beats(myCandidateScore, oppCurrentScore)) {
            continue;
          }

          // Check 2: Classify clean winning outs vs chop outs (dirty outs excluded).
          if (beats(myCandidateScore, oppCandidateScore)) {
            winOuts.push({ ...card, isChop: false });
          } else if (ties(myCandidateScore, oppCandidateScore)) {
            chopOuts.push({ ...card, isChop: true });
          }
        }
      } else {
        // Multi-way (3+ contestants)
        if (item.isTied) {
          // If tied at the moment, only show outs for player who has a chance to win
          let beatsAll = true;
          for (const other of contestants) {
            if (other.id === p.id) continue;
            const otherCandidateScore = evalFn(holeCards[other.id], candidateBoard);
            if (!beats(myCandidateScore, otherCandidateScore)) {
              beatsAll = false;
              break;
            }
          }
          if (beatsAll) {
            winOuts.push({ ...card, isDirty: false, isChop: false });
          }
        } else {
          // Hero is behind:
          // Check 1: Does Hero's new hand beat the current static best hand?
          if (!beats(myCandidateScore, currentTargetScore)) {
            continue;
          }

          // Check 2: Does Hero's new hand also beat all opponents' new hands?
          let beatsAll = true;
          let tiesForWin = true;
          for (const other of contestants) {
            if (other.id === p.id) continue;
            const otherCandidateScore = evalFn(holeCards[other.id], candidateBoard);
            if (!beats(myCandidateScore, otherCandidateScore)) {
              beatsAll = false;
            }
            if (loses(myCandidateScore, otherCandidateScore)) {
              tiesForWin = false;
            }
          }

          if (beatsAll) {
            winOuts.push({ ...card, isDirty: false, isChop: false });
          } else if (tiesForWin) {
            chopOuts.push({ ...card, isDirty: false, isChop: true });
          }
        }
      }
    }

    const sortCards = (arr) => arr.sort((a, b) => {
      const rd = (RANK_ORDER[b.rank] || 0) - (RANK_ORDER[a.rank] || 0);
      if (rd !== 0) return rd;
      return (SUIT_ORDER[a.suit] ?? 99) - (SUIT_ORDER[b.suit] ?? 99);
    });

    sortCards(winOuts);
    sortCards(chopOuts);

    const isChopOnly = !item.isTied && winOuts.length === 0 && chopOuts.length > 0;
    let outs = [];
    if (item.isTied) {
      // If tied at the moment, only show outs for player with a chance to win
      outs = [...winOuts];
    } else if (isChopOnly) {
      outs = [...chopOuts];
    } else {
      outs = [...winOuts, ...chopOuts];
    }

    if (outs.length > 0) {
      results.push({
        player: p,
        outs,
        winOuts,
        chopOuts,
        isChopOnly,
        isHeadsUp,
      });
    }
  }

  return results;
}

export function isAllInSituation(hand, holeCards) {
  if (!hand || !hand.players || hand.phase === 'awarded') return false;
  const nf = hand.players.filter((p) => p.status !== 'folded');
  if (nf.length < 2) return false;
  const hasAllin = nf.some((p) => p.status === 'allin' || p.stack <= 0 || p.lastAction?.type === 'allin');
  if (!hasAllin) return false;
  const inAllin = isAllInShowdown(hand);
  if (!inAllin) return false;
  if (!holeCards) return false;
  return nf.every((p) => holeCards[p.id] && holeCardsComplete(hand, holeCards[p.id]));
}

export function isAllInShowdown(hand) {
  if (!hand || !hand.players || hand.phase === 'awarded') return false;
  const nf = hand.players.filter((p) => p.status !== 'folded');
  if (nf.length < 2) return false;
  const hasAllin = nf.some((p) => p.status === 'allin' || p.stack <= 0 || p.lastAction?.type === 'allin');
  if (!hasAllin) return false;
  return bettingFrozen(hand);
}

function best5Of(cards, shortDeck) {
  let best = null;
  let bestCards = null;
  const n = cards.length;
  const pick = (start, acc) => {
    if (acc.length === 5) {
      const sc = evaluate7(acc, shortDeck);
      if (!best || cmpScore(sc, best) > 0) { best = sc; bestCards = acc.slice(); }
      return;
    }
    for (let i = start; i < n; i++) { acc.push(cards[i]); pick(i + 1, acc); acc.pop(); }
  };
  pick(0, []);
  return bestCards;
}

function bestOmaha5(hole, board, shortDeck) {
  let best = null;
  let bestCards = null;
  for (let i = 0; i < hole.length; i++) {
    for (let j = i + 1; j < hole.length; j++) {
      for (let a = 0; a < board.length; a++) {
        for (let b = a + 1; b < board.length; b++) {
          for (let c = b + 1; c < board.length; c++) {
            const five = [hole[i], hole[j], board[a], board[b], board[c]];
            const sc = evaluate7(five, shortDeck);
            if (!best || cmpScore(sc, best) > 0) { best = sc; bestCards = five; }
          }
        }
      }
    }
  }
  return bestCards;
}

function evaluateLazyPineapple(hole, board, shortDeck) {
  const realBoard = (board || []).filter((c) => !c.hidden);
  if (realBoard.length < 3) return null;
  let best = null;
  const try5 = (cards) => { const sc = evaluate7(cards, shortDeck); if (!best || cmpScore(sc, best) > 0) best = sc; };
  const boardCombos = (k) => {
    const out = [];
    const pick = (start, acc) => {
      if (acc.length === k) { out.push(acc.slice()); return; }
      for (let i = start; i < realBoard.length; i++) { acc.push(realBoard[i]); pick(i + 1, acc); acc.pop(); }
    };
    pick(0, []);
    return out;
  };
  if (realBoard.length >= 5) boardCombos(5).forEach((bc) => try5(bc));
  if (realBoard.length >= 4) {
    const bc4 = boardCombos(4);
    for (const hc of hole) for (const bc of bc4) try5([hc, ...bc]);
  }
  if (realBoard.length >= 3) {
    const bc3 = boardCombos(3);
    for (let i = 0; i < hole.length; i++) {
      for (let j = i + 1; j < hole.length; j++) {
        for (const bc of bc3) try5([hole[i], hole[j], ...bc]);
      }
    }
  }
  return best;
}

export function winningHandCards(hole, board, variant = 'nlh') {
  if (!hole || hole.length === 0) return null;
  const meta = variantMeta(variant);
  if (variant === 'indian_poker') return hole.slice(0, 1);
  if (meta.group === 'low') return hole.slice(0, 5);
  const realBoard = (board || []).filter((c) => !c.hidden);
  if (realBoard.length < 5) return null;
  if (variant === 'lazy_pineapple') return bestLazyPineapple5(hole, realBoard, meta.deck === 'short');
  if (meta.group === 'omaha') return bestOmaha5(hole, realBoard, meta.deck === 'short');
  if (variant === 'deuces_wild') return best5OfDeucesWild([...hole, ...realBoard]);
  return best5Of([...hole, ...realBoard], meta.deck === 'short');
}

function bestLazyPineapple5(hole, board, shortDeck) {
  let best = null;
  let bestCards = null;
  const boardCombos = (k) => {
    const out = [];
    const pick = (start, acc) => {
      if (acc.length === k) { out.push(acc.slice()); return; }
      for (let i = start; i < board.length; i++) { acc.push(board[i]); pick(i + 1, acc); acc.pop(); }
    };
    pick(0, []);
    return out;
  };
  const try5 = (cards) => { const sc = evaluate7(cards, shortDeck); if (!best || cmpScore(sc, best) > 0) { best = sc; bestCards = cards; } };
  if (board.length >= 5) boardCombos(5).forEach((bc) => try5(bc));
  if (board.length >= 4) {
    const bc4 = boardCombos(4);
    for (const hc of hole) for (const bc of bc4) try5([hc, ...bc]);
  }
  if (board.length >= 3) {
    const bc3 = boardCombos(3);
    for (let i = 0; i < hole.length; i++) for (let j = i + 1; j < hole.length; j++) for (const bc of bc3) try5([hole[i], hole[j], ...bc]);
  }
  return bestCards;
}

export function evaluateWinners(eligible, holeCards, board, variant = 'nlh', holeSize, opts = {}) {
  const meta = variantMeta(variant);
  const noBoard = isNoBoardVariant(variant);
  if (variant === 'indian_poker') {
    const ipCfg = normalizeIndianPokerConfig(opts?.indianPokerConfig || opts);
    const scoreable = eligible.filter((pid) => Array.isArray(holeCards[pid]) && holeCards[pid].length === 1);
    if (scoreable.length !== eligible.length) return null;
    const scores = eligible.map((pid) => ({ pid, score: indianPokerCardScore(holeCards[pid][0], ipCfg) }));
    let best = scores[0].score;
    for (const s of scores) {
      if (cmpScore(s.score, best) > 0) best = s.score;
    }
    return scores.filter((s) => cmpScore(s.score, best) === 0).map((s) => s.pid);
  }
  const lowGame = meta.group === 'low';
  const realBoard = noBoard ? [] : (board ? board.filter((c) => !c.hidden) : []);
  const minBoard = (variant === 'three_two_one' || variant === 'ocean') ? 6 : 5;
  if (!noBoard && realBoard.length < minBoard) return null;
  const hs = holeSize || meta.holeSize;
  const accepts = (pid) => {
    const c = holeCards[pid];
    if (!c) return false;
    if (variant === 'lazy_pineapple' && c.length >= 2 && c.length <= 3) return true;
    return c.length === hs;
  };
  const scoreable = eligible.filter((pid) => accepts(pid));
  if (scoreable.length !== eligible.length) return null;
  const evalFn = variant === 'lazy_pineapple'
    ? (h) => evaluateLazyPineapple(h, realBoard, meta.deck === 'short')
    : meta.group === 'omaha'
    ? (h) => evaluateOmahaStyle(h, realBoard)
    : meta.group === 'low'
    ? (h) => evaluateLow([...h, ...realBoard], meta.lowKind === 'a5', meta.lowKind === '27')
    : variant === 'deuces_wild'
    ? (h) => evaluate7DeucesWild([...h, ...realBoard])
    : (h) => evaluate7([...h, ...realBoard], meta.deck === 'short');
  const scores = eligible.map((pid) => ({ pid, score: evalFn(holeCards[pid]) }));
  if (variant === 'second_best' && scores.length >= 2) {
    const sorted = [...scores].sort((a, b) => cmpScore(b.score, a.score));
    const bestScore = sorted[0].score;
    const secondBestObj = sorted.find((s) => cmpScore(s.score, bestScore) !== 0);
    const targetScore = secondBestObj ? secondBestObj.score : bestScore;
    return scores.filter((s) => cmpScore(s.score, targetScore) === 0).map((s) => s.pid);
  }
  let best = scores[0].score;
  for (const s of scores) {
    const c = cmpScore(s.score, best);
    if (meta.low ? c < 0 : c > 0) best = s.score;
  }
  return scores.filter((s) => cmpScore(s.score, best) === 0).map((s) => s.pid);
}

export function tryAutoWinners(hand, holeCards) {
  if (!hand) return null;
  const variant = hand.variant || 'nlh';
  const meta = variantMeta(variant);
  const holeSize = effectiveHoleSize(hand);
  const nonFolded = hand.players.filter((p) => p.status !== 'folded');
  if (nonFolded.length < 2) return null;
  if (['pineapple', 'crazy_pineapple', 'lazy_pineapple'].includes(variant) && hand.cpNeedsDiscard && !hand.cpDiscarded) return null;
  const noBoard = isNoBoardVariant(variant);
  const isTriple = (Number(hand.bombBoards) >= 3) || (hand.boardC && hand.boardC.length > 0) || (Number(hand.runTimes) >= 3);
  const isDouble = hand.doubleBoard || isTriple || (Number(hand.runTimes) >= 2);
  const targetLen = (variant === 'three_two_one' || variant === 'ocean') ? 6 : 5;
  if (!noBoard) {
    const boardComplete = (hand.communityCards || []).length >= targetLen && (hand.communityCards || []).every((c) => !c.hidden);
    if (!boardComplete) return null;
    if (isDouble) {
      const bComplete = (hand.boardB || []).length >= targetLen && (hand.boardB || []).every((c) => !c.hidden);
      if (!bComplete) return null;
    }
    if (isTriple) {
      const cComplete = (hand.boardC || []).length >= targetLen && (hand.boardC || []).every((c) => !c.hidden);
      if (!cComplete) return null;
    }
  }
  if (!nonFolded.every((p) => holeCardsComplete(hand, holeCards[p.id]))) return null;
  const pots = computePots(hand.players, bbaPotOpts(hand));
  const winnersA = {};
  let winnersB = isDouble ? {} : null;
  let winnersC = isTriple ? {} : null;
  const evalOpts = variant === 'indian_poker' ? { indianPokerConfig: hand.indianPokerConfig } : {};
  for (let i = 0; i < pots.length; i++) {
    if (pots[i].eligible.length === 1) {
      winnersA[i] = [pots[i].eligible[0]];
      if (winnersB) winnersB[i] = [pots[i].eligible[0]];
      if (winnersC) winnersC[i] = [pots[i].eligible[0]];
      continue;
    }
    const wa = evaluateWinners(pots[i].eligible, holeCards, hand.communityCards, variant, holeSize, evalOpts);
    if (!wa) return null;
    winnersA[i] = wa;
    if (winnersB) {
      const wb = evaluateWinners(pots[i].eligible, holeCards, hand.boardB, variant, holeSize);
      if (!wb) return null;
      winnersB[i] = wb;
    }
    if (winnersC) {
      const wc = evaluateWinners(pots[i].eligible, holeCards, hand.boardC, variant, holeSize);
      if (!wc) return null;
      winnersC[i] = wc;
    }
  }
  let winnersLow = null;
  if (variant === 'plo8') {
    winnersLow = {};
    for (let i = 0; i < pots.length; i++) {
      const board = (hand.communityCards || []).filter((c) => !c.hidden);
      const scores = pots[i].eligible
        .map((pid) => ({ pid, sc: omahaLowScore(holeCards[pid], board) }))
        .filter((x) => x.sc);
      if (!scores.length) {
        winnersLow[i] = [];
        continue;
      }
      let bestLow = scores[0].sc;
      for (const x of scores) if (cmpScore(x.sc, bestLow) < 0) bestLow = x.sc;
      winnersLow[i] = scores.filter((x) => cmpScore(x.sc, bestLow) === 0).map((x) => x.pid);
    }
  }
  return { winnersA, winnersB, winnersC, winnersLow };
}

export function getMultipleBoardWinPercentages(hand, holeCards) {
  if (!hand) return null;
  const isTriple = (Number(hand.bombBoards) >= 3) || (hand.boardC && hand.boardC.length > 0) || (Number(hand.runTimes) >= 3);
  const isDouble = hand.doubleBoard || isTriple || (Number(hand.runTimes) >= 2);
  if (!isDouble) return null;

  const numBoards = isTriple ? 3 : 2;

  // 1. If hand.winners is already awarded:
  if (hand.winners && hand.winners.length > 0) {
    const boardShares = {};
    for (let potIdx = 0; potIdx < (hand.pots?.length || 1); potIdx++) {
      const potWinners = hand.winners.filter((w) => w.potIndex === potIdx);
      if (potWinners.length === 0) continue;
      const boardsPresent = [...new Set(potWinners.map((w) => w.board || 'a'))];
      boardsPresent.forEach((b) => {
        const bWinners = potWinners.filter((w) => (w.board || 'a') === b);
        const uniquePids = [...new Set(bWinners.map((w) => w.playerId))];
        uniquePids.forEach((pid) => {
          boardShares[pid] = (boardShares[pid] || 0) + (1 / uniquePids.length);
        });
      });
      break;
    }
    const result = {};
    (hand.players || []).forEach((p) => {
      const shares = boardShares[p.id] || 0;
      const pct = (shares / numBoards) * 100;
      result[p.id] = Math.round(pct);
    });
    return result;
  }

  // 2. If auto winners can be determined from complete boards:
  const auto = tryAutoWinners(hand, holeCards);
  if (auto && auto.winnersA) {
    const result = {};
    const wA = auto.winnersA[0] || [];
    const wB = auto.winnersB ? (auto.winnersB[0] || []) : [];
    const wC = auto.winnersC ? (auto.winnersC[0] || []) : [];

    (hand.players || []).forEach((p) => {
      let shares = 0;
      if (wA.includes(p.id)) shares += (1 / wA.length);
      if (wB.includes(p.id)) shares += (1 / wB.length);
      if (isTriple && wC.includes(p.id)) shares += (1 / wC.length);

      const pct = (shares / numBoards) * 100;
      result[p.id] = Math.round(pct);
    });
    return result;
  }

  return null;
}

const RANK_SHORT = { 2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', T: '10', J: 'J', Q: 'Q', K: 'K', A: 'A' };
const VAL_TO_RANK = (() => {
  const m = {};
  for (const [r, v] of Object.entries(RV)) m[v] = r;
  return m;
})();

function preflopLabel(cards) {
  if (!cards || cards.length === 0) return '';
  const counts = {};
  cards.forEach((c) => { counts[c.rank] = (counts[c.rank] || 0) + 1; });
  const entries = Object.entries(counts).sort((a, b) => (b[1] - a[1]) || (RV[b[0]] - RV[a[0]]));
  const sh = (rc) => RANK_SHORT[rc];
  const shp = (rc) => RANK_SHORT[rc] + 's';
  if (entries[0][1] >= 4) return `Quad ${shp(entries[0][0])}`;
  if (entries[0][1] === 3) return `Trips ${shp(entries[0][0])}`;
  if (entries[0][1] === 2 && entries[1] && entries[1][1] === 2) return `${shp(entries[0][0])} and ${shp(entries[1][0])}`;
  if (entries[0][1] === 2) return `Pair of ${shp(entries[0][0])}`;
  const high = cards.slice().sort((a, b) => RV[b.rank] - RV[a.rank])[0];
  return `${sh(high.rank)}-high`;
}

function normCat(score, shortDeck) {
  const c = score[0];
  if (shortDeck) {
    if (c === 5) return 6;
    if (c === 6) return 5;
  }
  return c;
}

function labelFromScore(score, hole, bestCards, shortDeck) {
  const cat = normCat(score, shortDeck);
  const sh = (v) => RANK_SHORT[VAL_TO_RANK[v]];
  const shp = (v) => RANK_SHORT[VAL_TO_RANK[v]] + 's';
  const setOrTrips = (rankV) => {
    const rc = VAL_TO_RANK[rankV];
    const used = (bestCards || []).filter((c) => c.rank === rc && (hole || []).some((h) => h.rank === c.rank && h.suit === c.suit)).length;
    return used >= 2 ? 'Set' : 'Trips';
  };
  if (cat === 9) return 'Royal Flush';
  if (cat === 8.5) return `Five of a Kind (${shp(score[1])})`;
  switch (cat) {
    case 8: return score[1] === 14 ? 'Royal Flush' : `${sh(score[1])}-high SF`;
    case 7: return `Quad ${shp(score[1])}`;
    case 6: return `${shp(score[1])} full of ${shp(score[2])}`;
    case 5: return `${sh(score[1])}-high flush`;
    case 4: return `${sh(score[1])}-high straight`;
    case 3: return `${setOrTrips(score[1])} ${shp(score[1])}`;
    case 2: return `${shp(score[1])} and ${shp(score[2])}`;
    case 1: return `Pair of ${shp(score[1])}`;
    default: return `${sh(score[1])}-high`;
  }
}

function describeLowHand(hole, meta) {
  if (!hole || hole.length < 5) return '';
  const vals = hole.map((c) => (meta.lowKind === 'a5' ? (c.rank === 'A' ? 1 : RV[c.rank]) : RV[c.rank])).sort((a, b) => a - b);
  return vals.map((v) => (v === 1 ? 'A' : RANK_SHORT[VAL_TO_RANK[v]])).join('-');
}

export function describeHandShort(hole) {
  if (!hole || hole.length < 2) return '';
  const r = (c) => c.rank === 'T' ? '10' : c.rank;
  return `${r(hole[0])}${r(hole[1])}`;
}

export function describeHand(hole, board, variant = 'nlh', opts = {}) {
  const meta = variantMeta(variant);
  if (variant === 'indian_poker') {
    if (!hole || !hole.length) return '';
    const card = hole[0];
    if (!card) return '';
    if (card.rank === 'JK') return `Joker ${SUIT_SYMBOL[card.suit] || ''}`.trim();
    const r = indianPokerRankDisplay(card.rank, opts);
    const label = r === 'A' ? 'Ace' : r;
    const cfg = normalizeIndianPokerConfig(opts?.indianPokerConfig || opts);
    if (cfg.deckType === 'short_20') {
      return card.suit ? `${label}-high (${card.suit === 'h' ? 'Set 2' : 'Set 1'})` : `${label}-high`;
    }
    return `${label}${SUIT_SYMBOL[card.suit] || ''} High`;
  }
  if (meta.group === 'low') return describeLowHand(hole, meta);
  const realBoard = (board || []).filter((c) => !c.hidden);
  const all = [...(hole || []), ...realBoard];
  if (all.length < 5) return preflopLabel(all);
  if (variant === 'lazy_pineapple') {
    if (realBoard.length < 3) return preflopLabel(hole);
    const best = bestLazyPineapple5(hole, realBoard, meta.deck === 'short');
    const score = evaluate7(best, meta.deck === 'short');
    return labelFromScore(score, hole, best, meta.deck === 'short');
  }
  if (meta.group === 'omaha') {
    if (realBoard.length < 3) return preflopLabel(hole);
    const best = bestOmaha5(hole, realBoard, meta.deck === 'short');
    const score = evaluate7(best, meta.deck === 'short');
    return labelFromScore(score, hole, best, meta.deck === 'short');
  }
  if (variant === 'deuces_wild') {
    const best = best5OfDeucesWild(all);
    const score = evaluate5DeucesWild(best);
    return labelFromScore(score, hole, best, false);
  }
  const best = best5Of([...(hole || []), ...realBoard], meta.deck === 'short');
  const score = evaluate7(best, meta.deck === 'short');
  return labelFromScore(score, hole, best, meta.deck === 'short');
}

export function evalPlayerHand(hole, board, variant = 'nlh', opts = {}) {
  if (!hole || !hole.length) return null;
  if (variant === 'indian_poker') return indianPokerCardScore(hole[0], opts?.indianPokerConfig || opts);
  const meta = variantMeta(variant);
  const realBoard = (board || []).filter((c) => !c.hidden);
  if (variant === 'lazy_pineapple') {
    if (realBoard.length < 3) return evaluate7(hole, meta.deck === 'short');
    return evaluateLazyPineapple(hole, realBoard, meta.deck === 'short');
  }
  if (meta.group === 'omaha') {
    if (realBoard.length < 3) return evaluate7(hole, meta.deck === 'short');
    return evaluateOmahaStyle(hole, realBoard);
  }
  if (meta.group === 'low') {
    return evaluateLow([...hole, ...realBoard], meta.lowKind === 'a5', meta.lowKind === '27');
  }
  if (variant === 'deuces_wild') {
    return evaluate7DeucesWild([...hole, ...realBoard]);
  }
  return evaluate7([...hole, ...realBoard], meta.deck === 'short');
}

export function calcOuts(playersWithHoles, communityCards, variant = 'nlh') {
  const realBoard = (communityCards || []).filter((c) => !c.hidden);
  if (realBoard.length >= 5) return [];
  if (!playersWithHoles || playersWithHoles.length < 2) return [];

  const meta = variantMeta(variant);
  const isLow = !!meta.low;
  const deckRanks = meta.deck === 'short' ? ['6', '7', '8', '9', 'T', 'J', 'Q', 'K', 'A'] : RANKS;

  const used = new Set();
  playersWithHoles.forEach((p) => {
    (p.hole || []).forEach((c) => used.add(c.rank + c.suit));
  });
  realBoard.forEach((c) => used.add(c.rank + c.suit));

  const deck = [];
  for (const r of deckRanks) {
    for (const s of SUITS) {
      if (!used.has(r + s)) {
        deck.push({ rank: r, suit: s });
      }
    }
  }

  const currentScores = {};
  playersWithHoles.forEach((p) => {
    currentScores[p.id] = evalPlayerHand(p.hole, realBoard, variant);
  });

  let bestScore = null;
  playersWithHoles.forEach((p) => {
    const sc = currentScores[p.id];
    if (!sc) return;
    if (!bestScore) {
      bestScore = sc;
    } else {
      const cmp = cmpScore(sc, bestScore);
      if (isLow ? cmp < 0 : cmp > 0) {
        bestScore = sc;
      }
    }
  });

  const trailingPlayers = playersWithHoles.filter((p) => {
    const sc = currentScores[p.id];
    if (!sc || !bestScore) return false;
    return cmpScore(sc, bestScore) !== 0;
  });

  if (!trailingPlayers.length) return [];

  const RANK_ORDER = { A: 0, K: 1, Q: 2, J: 3, T: 4, '9': 5, '8': 6, '7': 7, '6': 8, '5': 9, '4': 10, '3': 11, '2': 12 };
  const SUIT_ORDER = { s: 0, h: 1, d: 2, c: 3 };

  const results = [];
  trailingPlayers.forEach((tp) => {
    const playerOuts = [];
    deck.forEach((card) => {
      const nextBoard = [...realBoard, card];
      const myScore = evalPlayerHand(tp.hole, nextBoard, variant);
      if (!myScore) return;

      let wins = true;
      for (const op of playersWithHoles) {
        if (op.id === tp.id) continue;
        const otherScore = evalPlayerHand(op.hole, nextBoard, variant);
        if (!otherScore) continue;
        const cmp = cmpScore(myScore, otherScore);
        if (isLow ? cmp >= 0 : cmp <= 0) {
          wins = false;
          break;
        }
      }

      if (wins) {
        playerOuts.push(card);
      }
    });

    playerOuts.sort((a, b) => {
      const rA = RANK_ORDER[a.rank] ?? 99;
      const rB = RANK_ORDER[b.rank] ?? 99;
      if (rA !== rB) return rA - rB;
      const sA = SUIT_ORDER[a.suit] ?? 99;
      const sB = SUIT_ORDER[b.suit] ?? 99;
      return sA - sB;
    });

    results.push({
      player: tp,
      outs: playerOuts,
      count: playerOuts.length,
    });
  });

  return results;
}

export function getLastActionPlayerName(hand) {
  if (!hand) return null;
  if (Array.isArray(hand.actionHistory) && hand.actionHistory.length > 0) {
    const streetActions = hand.actionHistory.filter((a) => a.street === hand.street);
    if (streetActions.length > 0) {
      return streetActions[streetActions.length - 1]?.player || null;
    }
    // If on preflop and no actionHistory entries on preflop yet, check blind posters
    if (hand.street === 'preflop' && Array.isArray(hand.players)) {
      const withAction = hand.players.filter((p) => p.lastAction);
      const straddleOrBB = [...withAction].reverse().find(
        (p) =>
          p.lastAction?.type === 'straddle' ||
          p.lastAction?.type === 'kill' ||
          p.lastAction?.type === 'bb' ||
          p.lastAction?.type === '4b' ||
          p.lastAction?.type === '3b' ||
          p.lastAction?.type === 'sb'
      );
      if (straddleOrBB) return straddleOrBB.name;
    }
    // If action is frozen, ended, or awarded, return the last overall action
    if (bettingFrozen(hand) || hand.phase === 'ended' || hand.phase === 'awarded' || hand.currentPlayer === -1) {
      return hand.actionHistory[hand.actionHistory.length - 1]?.player || null;
    }
    return null;
  }
  if (Array.isArray(hand.players) && hand.players.length > 0) {
    const playersWithAction = hand.players.filter((p) => p.lastAction);
    if (playersWithAction.length > 0) {
      const straddleOrBB = [...playersWithAction].reverse().find(
        (p) =>
          p.lastAction?.type === 'straddle' ||
          p.lastAction?.type === 'kill' ||
          p.lastAction?.type === 'bb' ||
          p.lastAction?.type === '4b' ||
          p.lastAction?.type === '3b' ||
          p.lastAction?.type === 'sb'
      );
      if (straddleOrBB) return straddleOrBB.name;
      return playersWithAction[playersWithAction.length - 1].name;
    }
  }
  return null;
}

export function getLastAggressivePlayerName(hand) {
  if (!hand || !Array.isArray(hand.actionHistory) || hand.actionHistory.length === 0) return null;
  const streetActions = hand.actionHistory.filter((a) => a && a.street === hand.street);
  for (let i = streetActions.length - 1; i >= 0; i--) {
    const a = streetActions[i];
    if (!a || a.displaySuppressed) continue;
    const t = a.displayType || a.effectiveType || a.rawType || a.type;
    if (t === 'bet' || t === 'raise') {
      return a.player || null;
    }
    if (t === 'allin') {
      if (a.rawType === 'call') continue;
      const wentAggressive =
        a.rawType === 'bet' ||
        a.rawType === 'raise' ||
        a.rawDidIncrease === true ||
        (a.rawBetTo != null && a.facingBet != null && Number(a.rawBetTo) > Number(a.facingBet));
      if (wentAggressive) {
        return a.player || null;
      }
      const p = Array.isArray(hand.players)
        ? hand.players.find((pl) => (a.playerId != null && pl.id === a.playerId) || pl.name === a.player)
        : null;
      if (p?.lastAction?.didIncrease) {
        return a.player || null;
      }
    }
  }
  return null;
}


