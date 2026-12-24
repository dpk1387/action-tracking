import { computePlayerStats, pct, isAggressiveAction } from '@/lib/botStats';
import { getHandHistories } from '@/lib/handHistoriesStore';
import { getCompletedSessions } from '@/lib/completedSessionsStore';
import { getBotsSessions, formatBotsSessionTitle } from '@/lib/botsSessionsStore';
import {
  positionForSeat,
  VARIANTS,
  variantMeta,
  isBombPotVariant,
  isIndianPokerVariant,
  isNoBoardVariant,
  isPotLimitVariant,
  isAllInOrFoldVariant,
  indianPokerTopCardLabel,
} from '@/lib/poker';

const FORCED_TYPES = new Set(['sb', 'bb', 'bba', '3b', '4b', 'straddle', 'ante', 'btn_ante', 'kill']);

function roundChip(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

const REPLAY_RANK_VAL = { A: 14, K: 13, Q: 12, J: 11, T: 10, '9': 9, '8': 8, '7': 7, '6': 6, '5': 5, '4': 4, '3': 3, '2': 2 };
const REPLAY_SUIT_ORDER = { S: 0, H: 1, D: 2, C: 3 };

export function sortCardsDesc(cards) {
  if (!Array.isArray(cards)) return [];
  return [...cards].sort((a, b) => {
    if (a?.hidden && !b?.hidden) return 1;
    if (!a?.hidden && b?.hidden) return -1;
    const rd = (REPLAY_RANK_VAL[b?.rank] || 0) - (REPLAY_RANK_VAL[a?.rank] || 0);
    if (rd !== 0) return rd;
    return (REPLAY_SUIT_ORDER[a?.suit] ?? 9) - (REPLAY_SUIT_ORDER[b?.suit] ?? 9);
  });
}

export function normalizeCardObj(c) {
  if (!c) return null;
  if (typeof c === 'string') {
    if (c.length < 2) return null;
    return { rank: c[0].toUpperCase(), suit: c[1].toUpperCase(), hidden: c[0] === '?' };
  }
  return {
    rank: String(c.rank || '?').toUpperCase(),
    suit: String(c.suit || 'S').toUpperCase(),
    hidden: Boolean(c.hidden || c.rank === '?'),
  };
}

function getPlayersNormalized(hand) {
  const raw = Array.isArray(hand?.players) ? hand.players : [];
  const sorted = [...raw].sort((a, b) => (Number(a.seat) || 0) - (Number(b.seat) || 0));
  const btnSeat = Number(hand?.buttonSeat ?? hand?.dealerSeat ?? sorted[0]?.seat ?? 1);
  const btnIdx = Math.max(0, sorted.findIndex((p) => Number(p.seat) === btnSeat));
  const posMap = hand?.positions || {};

  return sorted.map((p, idx) => {
    const startStack = Number(
      p.initialStack ?? p.startStack ?? (Number(p.endStack) >= 0 && Number(p.totalBet) >= 0 ? Number(p.endStack) + Number(p.totalBet) : p.stack) ?? 0
    );
    const resolvedPos = p.position || posMap[p.name] || positionForSeat(sorted.length, btnIdx, idx, hand?.variant);
    return {
      id: p.id ?? p.playerId ?? String(p.name || idx),
      name: String(p.name || `Seat ${p.seat ?? idx + 1}`),
      seat: Number(p.seat ?? idx + 1),
      position: resolvedPos || '',
      startStack: roundChip(startStack),
      endStack: p.endStack != null ? roundChip(Number(p.endStack)) : null,
      totalBet: roundChip(Number(p.totalBet) || 0),
    };
  });
}

function resolveWinnersMap(hand, players) {
  const wonByPid = {};
  const labelByPid = {};
  const rawWinners = Array.isArray(hand?.winners) ? hand.winners : [];
  const pots = Array.isArray(hand?.pots) ? hand.pots : [];

  if (rawWinners.length > 0) {
    for (const w of rawWinners) {
      const pMatch = players.find(
        (p) => p.id === w.playerId || p.name === w.name || p.id === w.id
      );
      const pid = pMatch ? pMatch.id : (w.playerId ?? w.name);
      if (!pid) continue;
      wonByPid[pid] = roundChip((wonByPid[pid] || 0) + (Number(w.amount) || 0));
      if (w.handLabel) labelByPid[pid] = w.handLabel;
    }
  } else if (pots.length > 0) {
    for (const pot of pots) {
      const wList = Array.isArray(pot.winners) ? pot.winners : [];
      const share = wList.length > 0 ? (Number(pot.amount) || 0) / wList.length : 0;
      for (const wId of wList) {
        const pid = typeof wId === 'object' ? (wId.playerId || wId.id) : wId;
        const pMatch = players.find((p) => p.id === pid || p.name === pid);
        const key = pMatch ? pMatch.id : pid;
        if (key) wonByPid[key] = roundChip((wonByPid[key] || 0) + share);
      }
    }
  }
  return { wonByPid, labelByPid };
}

/**
 * Convert any saved hand record (Action Tracker, Bots, Completed Session, or Club Table)
 * into deterministic chronological replay frames for HandReplayerModal.
 */
export function normalizeHandForReplay(hand) {
  if (!hand) return null;
  const players = getPlayersNormalized(hand);
  const actions = Array.isArray(hand.actions) ? hand.actions : [];
  const sb = Number(hand.smallBlind) || 0;
  const bb = Number(hand.bigBlind) || 0;
  const mode = hand.mode === 'tournament'
    ? 'tournament'
    : hand.mode === 'cash'
    ? 'cash'
    : (hand.currency && hand.currency !== '' ? 'cash' : 'tournament');
  const currency = mode === 'cash' ? (hand.currency ?? '$') : '';
  const variant = hand.variant || 'nlh';
  const bombPot = Boolean(hand.bombPot);
  const doubleBoard = Boolean(hand.doubleBoard);
  const buttonSeat = Number(hand.buttonSeat ?? hand.dealerSeat ?? players[0]?.seat ?? 1);

  const mainBoard = (hand.communityCards || []).map(normalizeCardObj).filter(Boolean);
  const boardB = (hand.boardB || []).map(normalizeCardObj).filter(Boolean);
  const boardC = (hand.boardC || []).map(normalizeCardObj).filter(Boolean);
  const boards = [mainBoard];
  if (boardB.length) boards.push(boardB);
  if (boardC.length) boards.push(boardC);

  const holeCards = {};
  const rawHoles = hand.holeCards || {};
  for (const p of players) {
    const raw = rawHoles[p.id] || rawHoles[p.name] || [];
    holeCards[p.id] = sortCardsDesc(Array.isArray(raw) ? raw.map(normalizeCardObj).filter(Boolean) : []);
  }

  const { wonByPid, labelByPid } = resolveWinnersMap(hand, players);

  // Build mutable player simulation state
  const stateMap = new Map();
  for (const p of players) {
    stateMap.set(p.id, {
      id: p.id,
      name: p.name,
      seat: p.seat,
      position: p.position,
      stack: p.startStack,
      streetBet: 0,
      totalCommitted: 0,
      folded: false,
      allIn: false,
      lastAction: '',
    });
  }

  let potTotal = 0;
  const snapshot = (meta) => ({
    ...meta,
    potTotal: roundChip(potTotal),
    players: players.map((p) => ({ ...stateMap.get(p.id) })),
  });

  const frames = [];

  // Process opening forced posts if recorded in action stream, otherwise synthesize blinds/antes for initial frame
  const hasExplicitForced = actions.some(
    (a) => (a.street || 'preflop') === 'preflop' && FORCED_TYPES.has(String(a.type || a.action || '').toLowerCase())
  );

  const forcedActions = [];
  const remainingActions = [];
  actions.forEach((a) => {
    const st = String(a.street || 'preflop').toLowerCase();
    const isForcedAct = st === 'preflop' && FORCED_TYPES.has(String(a.type || a.action || '').toLowerCase());
    if (isForcedAct && frames.length === 0) forcedActions.push(a);
    else remainingActions.push({ ...a, street: st });
  });

  if (hasExplicitForced && forcedActions.length > 0) {
    for (const fa of forcedActions) {
      const pObj = players.find((p) => p.id === fa.playerId || p.name === fa.player);
      if (!pObj) continue;
      const st = stateMap.get(pObj.id);
      const amt = Math.min(st.stack, Math.max(0, Number(fa.chips) || 0));
      st.stack = roundChip(st.stack - amt);
      const tLow = String(fa.type || fa.action || '').toLowerCase();
      if (tLow !== 'ante' && tLow !== 'bba') {
        st.streetBet = roundChip(st.streetBet + amt);
      }
      st.totalCommitted = roundChip(st.totalCommitted + amt);
      if (st.stack <= 0.001) st.allIn = true;
      st.lastAction = amt > 0 ? `${fa.action || tLow.toUpperCase()} ${amt}` : String(fa.action || '');
      potTotal = roundChip(potTotal + amt);
    }
  } else if (bombPot && Number(hand.bombAmount) > 0) {
    const bombAmt = Number(hand.bombAmount) || 0;
    for (const p of players) {
      const st = stateMap.get(p.id);
      const amt = Math.min(st.stack, bombAmt);
      st.stack = roundChip(st.stack - amt);
      st.totalCommitted = roundChip(st.totalCommitted + amt);
      st.lastAction = `Bomb Ante ${amt}`;
      potTotal = roundChip(potTotal + amt);
    }
  } else if (players.length >= 2 && (sb > 0 || bb > 0)) {
    const btnIdx = Math.max(0, players.findIndex((p) => p.seat === buttonSeat));
    if (variant === 'short_deck') {
      const anteEach = bb || sb;
      for (let i = 0; i < players.length; i++) {
        const st = stateMap.get(players[i].id);
        const amt = Math.min(st.stack, anteEach);
        st.stack = roundChip(st.stack - amt);
        st.totalCommitted = roundChip(st.totalCommitted + amt);
        st.lastAction = `Ante ${amt}`;
        potTotal = roundChip(potTotal + amt);
      }
      const btnSt = stateMap.get(players[btnIdx].id);
      const btnExtra = Math.min(btnSt.stack, anteEach);
      if (btnExtra > 0) {
        btnSt.stack = roundChip(btnSt.stack - btnExtra);
        btnSt.streetBet = btnExtra;
        btnSt.totalCommitted = roundChip(btnSt.totalCommitted + btnExtra);
        btnSt.lastAction = `BTN Ante ${btnExtra}`;
        potTotal = roundChip(potTotal + btnExtra);
      }
    } else {
      const sbPlayer = players.length === 2 ? players[btnIdx] : players[(btnIdx + 1) % players.length];
      const bbPlayer = players.length === 2 ? players[(btnIdx + 1) % players.length] : players[(btnIdx + 2) % players.length];
      if (sbPlayer && sb > 0) {
        const st = stateMap.get(sbPlayer.id);
        const paid = Math.min(st.stack, sb);
        st.stack = roundChip(st.stack - paid);
        st.streetBet = roundChip(st.streetBet + paid);
        st.totalCommitted = roundChip(st.totalCommitted + paid);
        st.lastAction = `SB ${paid}`;
        potTotal = roundChip(potTotal + paid);
      }
      if (bbPlayer && bb > 0) {
        const st = stateMap.get(bbPlayer.id);
        const paid = Math.min(st.stack, bb);
        st.stack = roundChip(st.stack - paid);
        st.streetBet = roundChip(st.streetBet + paid);
        st.totalCommitted = roundChip(st.totalCommitted + paid);
        st.lastAction = `BB ${paid}`;
        potTotal = roundChip(potTotal + paid);
        if (hand.anteType === 'bba' && st.stack > 0) {
          const bbaAmt = Math.min(st.stack, Number(hand.anteAmount) || bb);
          st.stack = roundChip(st.stack - bbaAmt);
          st.totalCommitted = roundChip(st.totalCommitted + bbaAmt);
          st.lastAction = `BB+Ante ${roundChip(paid + bbaAmt)}`;
          potTotal = roundChip(potTotal + bbaAmt);
        }
      }
      if (hand.anteType === 'traditional' && Number(hand.anteAmount) > 0) {
        const aAmt = Number(hand.anteAmount) || 0;
        for (const p of players) {
          const st = stateMap.get(p.id);
          const paid = Math.min(st.stack, aAmt);
          st.stack = roundChip(st.stack - paid);
          st.totalCommitted = roundChip(st.totalCommitted + paid);
          potTotal = roundChip(potTotal + paid);
        }
      }
    }
  }

  frames.push(
    snapshot({
      id: 'init',
      street: bombPot ? 'flop' : 'preflop',
      visibleCardCount: bombPot ? 3 : 0,
      actorId: null,
      label: bombPot ? 'Bomb Pot Ante Posted & Flop Dealt' : 'Blinds Posted & Hole Cards Dealt',
    })
  );

  let currentStreet = bombPot ? 'flop' : 'preflop';
  let visibleCardCount = bombPot ? Math.min(3, mainBoard.length) : 0;

  const ensureStreetHeader = (nextStreet) => {
    if (nextStreet === currentStreet) return;
    // Reset per-street bets & labels
    for (const p of players) {
      const st = stateMap.get(p.id);
      st.streetBet = 0;
      if (!st.folded && !st.allIn) st.lastAction = '';
    }
    currentStreet = nextStreet;
    if (nextStreet === 'flop') visibleCardCount = Math.min(3, mainBoard.length);
    else if (nextStreet === 'turn') visibleCardCount = Math.min(4, mainBoard.length);
    else if (nextStreet === 'river') visibleCardCount = Math.min(5, mainBoard.length);

    frames.push(
      snapshot({
        id: `deal_${nextStreet}_${frames.length}`,
        street: nextStreet,
        visibleCardCount,
        actorId: null,
        label: `Deal ${nextStreet.charAt(0).toUpperCase() + nextStreet.slice(1)}`,
      })
    );
  };

  for (let i = 0; i < remainingActions.length; i++) {
    const a = remainingActions[i];
    const stName = a.street || 'preflop';
    ensureStreetHeader(stName);

    const pObj = players.find((p) => (a.playerId && p.id === a.playerId) || p.name === a.player);
    if (!pObj) continue;
    const st = stateMap.get(pObj.id);

    const actText = String(a.action || a.type || '').trim();
    const low = actText.toLowerCase();
    const tLow = String(a.type || '').toLowerCase();
    const chips = Math.max(0, Number(a.chips) || 0);

    if (low === 'fold' || tLow === 'fold') {
      st.folded = true;
      st.lastAction = 'Fold';
    } else if (low === 'check' || tLow === 'check') {
      st.lastAction = 'Check';
    } else if (low.startsWith('call') || tLow === 'call') {
      const delta = Math.min(st.stack, chips);
      st.stack = roundChip(st.stack - delta);
      st.streetBet = roundChip(st.streetBet + delta);
      st.totalCommitted = roundChip(st.totalCommitted + delta);
      if (st.stack <= 0.001) st.allIn = true;
      st.lastAction = delta > 0 ? `Call ${delta}` : 'Call';
      potTotal = roundChip(potTotal + delta);
    } else if (FORCED_TYPES.has(tLow) || low === 'straddle') {
      const delta = Math.min(st.stack, chips);
      st.stack = roundChip(st.stack - delta);
      st.streetBet = roundChip(st.streetBet + delta);
      st.totalCommitted = roundChip(st.totalCommitted + delta);
      if (st.stack <= 0.001) st.allIn = true;
      st.lastAction = `${actText || 'Post'} ${delta}`;
      potTotal = roundChip(potTotal + delta);
    } else {
      // Bet / Raise / All-in
      const prevBet = st.streetBet;
      // Heuristic: Action Tracker / Club Engine records either total street bet or delta; detect safely:
      let targetBet = chips;
      if (chips > 0 && chips <= prevBet && low.includes('raise')) {
        targetBet = prevBet + chips;
      }
      const needed = Math.max(0, roundChip(targetBet - prevBet));
      const actualDelta = Math.min(st.stack, needed > 0 ? needed : chips);
      st.stack = roundChip(st.stack - actualDelta);
      st.streetBet = roundChip(prevBet + actualDelta);
      st.totalCommitted = roundChip(st.totalCommitted + actualDelta);
      if (st.stack <= 0.001) st.allIn = true;
      st.lastAction = `${actText || 'Raise'} ${st.streetBet}`;
      potTotal = roundChip(potTotal + actualDelta);
    }

    frames.push(
      snapshot({
        id: `act_${i}`,
        street: stName,
        visibleCardCount,
        actorId: pObj.id,
        label: `${pObj.name}: ${st.lastAction}`,
      })
    );
  }

  // Ensure any remaining runout cards appear if all-in runout occurred without post-flop actions
  if (mainBoard.length >= 3 && visibleCardCount < 3) {
    ensureStreetHeader('flop');
  }
  if (mainBoard.length >= 4 && visibleCardCount < 4) {
    ensureStreetHeader('turn');
  }
  if (mainBoard.length >= 5 && visibleCardCount < 5) {
    ensureStreetHeader('river');
  }

  // Showdown frame
  for (const p of players) {
    const st = stateMap.get(p.id);
    st.streetBet = 0;
    const wonAmt = wonByPid[p.id] || 0;
    if (wonAmt > 0) {
      st.stack = roundChip(p.endStack != null ? p.endStack : st.stack + wonAmt);
      st.lastAction = `Won +${wonAmt}${labelByPid[p.id] ? ` (${labelByPid[p.id]})` : ''}`;
    } else if (p.endStack != null) {
      st.stack = roundChip(p.endStack);
    }
  }

  const finalPot = roundChip(Number(hand.potTotal) > 0 ? Number(hand.potTotal) : potTotal);
  const winnerSummary = Object.entries(wonByPid)
    .filter(([, amt]) => amt > 0)
    .map(([pid, amt]) => {
      const nm = players.find((p) => p.id === pid)?.name || pid;
      return `${nm} (+${amt})`;
    })
    .join(', ');

  frames.push({
    id: 'showdown',
    street: 'showdown',
    visibleCardCount: mainBoard.length,
    actorId: null,
    revealAllShowdown: true,
    label: winnerSummary ? `Showdown · ${winnerSummary}` : 'Hand Complete',
    potTotal: finalPot,
    players: players.map((p) => ({ ...stateMap.get(p.id) })),
  });

  return {
    id: hand.id || `hand_${hand.handNumber || 1}`,
    handNumber: hand.handNumber || 1,
    timestamp: hand.timestamp || null,
    mode,
    variant,
    currency,
    smallBlind: sb,
    bigBlind: bb,
    buttonSeat,
    bombPot,
    doubleBoard,
    holeCards,
    boards,
    wonByPid,
    labelByPid,
    frames,
  };
}

/** Collect all hands across Hand Histories, Completed Sessions, and Play Bots stores with deduplication. */
export function collectSavedHandsFromStores(extraClubHands = []) {
  const buckets = {
    all: [],
    histories: [],
    completed: [],
    bots: [],
    club: Array.isArray(extraClubHands) ? extraClubHands : [],
  };

  try {
    for (const rec of getHandHistories() || []) {
      const title = rec.sessionName || rec.title || 'Saved Session';
      for (const h of rec.hands || []) {
        if (!h || !Array.isArray(h.players)) continue;
        const m = h.mode || rec.mode || 'cash';
        const cur = m === 'cash' ? (h.currency ?? rec.currency ?? '$') : '';
        buckets.histories.push({ ...h, mode: m, currency: cur, _sourceLabel: `History · ${title}`, _sourceType: 'histories' });
      }
    }
  } catch {}

  try {
    for (const sess of getCompletedSessions() || []) {
      const title = sess.sessionName || sess.config?.sessionName || 'Completed Session';
      const list = Array.isArray(sess.hands) ? sess.hands : Array.isArray(sess.history) ? sess.history : [];
      for (const h of list) {
        if (!h || !Array.isArray(h.players)) continue;
        const m = h.mode || sess.mode || sess.config?.mode || 'cash';
        const cur = m === 'cash' ? (h.currency ?? sess.currency ?? sess.config?.currency ?? '$') : '';
        buckets.completed.push({ ...h, mode: m, currency: cur, _sourceLabel: `Session · ${title}`, _sourceType: 'completed' });
      }
    }
  } catch {}

  try {
    for (const bSess of getBotsSessions() || []) {
      const title = formatBotsSessionTitle(bSess);
      const bMode = bSess.setup?.gameFormat === 'cash' ? 'cash' : 'tournament';
      for (const h of bSess.handRecords || []) {
        if (!h || !Array.isArray(h.players)) continue;
        buckets.bots.push({
          ...h,
          mode: h.mode || bMode,
          currency: h.mode === 'cash' || bMode === 'cash' ? (h.currency ?? '') : '',
          _sourceLabel: `Bots · ${title}`,
          _sourceType: 'bots',
        });
      }
    }
  } catch {}

  // Deduplicate across histories + completed by (handNumber + timestamp + board + potTotal)
  const seen = new Set();
  const pushUnique = (h) => {
    const key = h.id
      ? String(h.id)
      : `${h.handNumber || 0}:${h.timestamp || 0}:${h.potTotal || 0}:${(h.players || []).length}`;
    if (seen.has(key)) return;
    seen.add(key);
    buckets.all.push(h);
  };

  buckets.histories.forEach(pushUnique);
  buckets.completed.forEach(pushUnique);
  buckets.bots.forEach(pushUnique);
  buckets.club.forEach((h) => pushUnique({ ...h, _sourceLabel: 'Private Club', _sourceType: 'club' }));

  return buckets;
}

export function extractDistinctPlayerNames(hands) {
  const counts = new Map();
  for (const h of hands || []) {
    for (const p of h?.players || []) {
      const nm = String(p?.name || '').trim();
      if (!nm) continue;
      counts.set(nm, (counts.get(nm) || 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .sort((a, b) => {
      if (a[0] === 'You') return -1;
      if (b[0] === 'You') return 1;
      return b[1] - a[1];
    })
    .map(([name, handCount]) => ({ name, handCount }));
}

function resolveHeroNetInHand(hand, heroName) {
  const p = (hand.players || []).find((pl) => pl.name === heroName);
  if (!p) return null;
  const start = Number(p.initialStack ?? p.startStack ?? p.stack ?? 0);
  if (p.endStack != null && Number.isFinite(Number(p.endStack)) && start > 0) {
    return roundChip(Number(p.endStack) - start);
  }
  const invested = Number(p.totalBet) || 0;
  const won = (hand.winners || [])
    .filter((w) => w.name === heroName || w.playerId === p.id)
    .reduce((s, w) => s + (Number(w.amount) || 0), 0);
  return roundChip(won - invested);
}

export const TABLE_SIZE_BUCKETS = [
  { id: 'full', label: 'Full Ring', shortLabel: 'Full 7–9+', min: 7, max: 99 },
  { id: 'sixmax', label: '6-Max', shortLabel: '6-Max', min: 5, max: 6 },
  { id: 'shorthanded', label: 'Short-Handed', shortLabel: 'Short 3–4', min: 3, max: 4 },
  { id: 'hu', label: 'Heads-Up', shortLabel: 'Heads-Up', min: 2, max: 2 },
];

export const TABLE_SIZE_BENCHMARKS = {
  full: {
    vpipTargetLo: 18, vpipTargetHi: 25, vpipLow: 13, vpipHigh: 31, vpipCrit: 39,
    gapTargetLo: 3, gapTargetHi: 7, gapHigh: 9, gapCrit: 15,
    limpTargetHi: 3, limpHigh: 8, limpCrit: 15,
    threeBetTargetLo: 6, threeBetTargetHi: 10, threeBetLow: 4, threeBetHigh: 14,
    fold3BTargetLo: 48, fold3BTargetHi: 60, fold3BHigh: 69,
    cbetTargetLo: 48, cbetTargetHi: 66, cbetLow: 36, cbetHigh: 76,
    foldCbTargetLo: 38, foldCbTargetHi: 52, foldCbHigh: 60,
    wtsdTargetLo: 24, wtsdTargetHi: 31, wtsdHigh: 36,
  },
  sixmax: {
    vpipTargetLo: 23, vpipTargetHi: 31, vpipLow: 17, vpipHigh: 37, vpipCrit: 45,
    gapTargetLo: 3, gapTargetHi: 7, gapHigh: 10, gapCrit: 16,
    limpTargetHi: 3, limpHigh: 8, limpCrit: 15,
    threeBetTargetLo: 8, threeBetTargetHi: 12, threeBetLow: 5, threeBetHigh: 17,
    fold3BTargetLo: 45, fold3BTargetHi: 56, fold3BHigh: 66,
    cbetTargetLo: 52, cbetTargetHi: 70, cbetLow: 40, cbetHigh: 80,
    foldCbTargetLo: 36, foldCbTargetHi: 49, foldCbHigh: 58,
    wtsdTargetLo: 26, wtsdTargetHi: 33, wtsdHigh: 39,
  },
  shorthanded: {
    vpipTargetLo: 32, vpipTargetHi: 44, vpipLow: 24, vpipHigh: 52, vpipCrit: 60,
    gapTargetLo: 4, gapTargetHi: 9, gapHigh: 12, gapCrit: 18,
    limpTargetHi: 5, limpHigh: 10, limpCrit: 18,
    threeBetTargetLo: 11, threeBetTargetHi: 16, threeBetLow: 7, threeBetHigh: 22,
    fold3BTargetLo: 40, fold3BTargetHi: 52, fold3BHigh: 62,
    cbetTargetLo: 56, cbetTargetHi: 74, cbetLow: 42, cbetHigh: 84,
    foldCbTargetLo: 32, foldCbTargetHi: 46, foldCbHigh: 55,
    wtsdTargetLo: 28, wtsdTargetHi: 36, wtsdHigh: 43,
  },
  hu: {
    vpipTargetLo: 58, vpipTargetHi: 78, vpipLow: 45, vpipHigh: 88, vpipCrit: 94,
    gapTargetLo: 6, gapTargetHi: 14, gapHigh: 18, gapCrit: 26,
    limpTargetHi: 16, limpHigh: 24, limpCrit: 34,
    threeBetTargetLo: 14, threeBetTargetHi: 24, threeBetLow: 9, threeBetHigh: 32,
    fold3BTargetLo: 34, fold3BTargetHi: 48, fold3BHigh: 58,
    cbetTargetLo: 58, cbetTargetHi: 78, cbetLow: 42, cbetHigh: 88,
    foldCbTargetLo: 28, foldCbTargetHi: 44, foldCbHigh: 54,
    wtsdTargetLo: 32, wtsdTargetHi: 44, wtsdHigh: 52,
  },
};

export function getHandTableSize(hand) {
  const n = Math.max(0, Array.isArray(hand?.players) ? hand.players.length : 0);
  if (n <= 2) return 'hu';
  if (n <= 4) return 'shorthanded';
  if (n <= 6) return 'sixmax';
  return 'full';
}

function blendBenchmarks(sizeCounts) {
  const total = Object.values(sizeCounts).reduce((s, c) => s + c, 0);
  if (total <= 0) return { ...TABLE_SIZE_BENCHMARKS.sixmax };
  const keys = Object.keys(TABLE_SIZE_BENCHMARKS.sixmax);
  const out = {};
  for (const k of keys) {
    let weighted = 0;
    for (const b of TABLE_SIZE_BUCKETS) {
      const c = sizeCounts[b.id] || 0;
      if (c > 0) weighted += (TABLE_SIZE_BENCHMARKS[b.id][k] * c) / total;
    }
    out[k] = Math.round(weighted);
  }
  return out;
}

function normalizeVariantKey(handOrVariant) {
  const raw = typeof handOrVariant === 'string' ? handOrVariant : (handOrVariant?.variant || 'nlh');
  if (raw === 'holdem') return 'nlh';
  if (raw === 'plo4') return 'plo';
  return VARIANTS[raw] ? raw : 'nlh';
}

export function getVariantFamily(variantKey, hand = null) {
  const v = normalizeVariantKey(variantKey);
  if (isIndianPokerVariant(v)) return 'indian_poker';
  if (isBombPotVariant(v) || hand?.bombPot) return 'bomb_pot';
  if (isAllInOrFoldVariant(v)) return 'aof';
  if (v === 'short_deck') return 'short_deck';
  const meta = variantMeta(v);
  if (meta.group === 'omaha' || meta.group === 'dramaha') return 'plo';
  if (isNoBoardVariant(v)) return 'no_board';
  if (
    v === 'pineapple' ||
    v === 'lazy_pineapple' ||
    v === 'crazy_pineapple' ||
    v === 'super_holdem' ||
    v === 'showtime' ||
    v === 'pirate_poker' ||
    v === 'mandatory_3bet' ||
    v === 'mandatory_raise' ||
    v === 'second_best' ||
    v === 'three_two_one' ||
    v === 'ocean' ||
    v === 'red_river' ||
    v === 'win_button' ||
    v === 'deuces_wild'
  ) {
    return 'special_board';
  }
  return 'nlh';
}

function getVariantDisplayLabel(variantKey, isBombFlag = false) {
  const v = normalizeVariantKey(variantKey);
  if (isBombFlag && !isBombPotVariant(v)) return `${variantMeta(v).label} Bomb Pot`;
  if (v === 'short_deck') return 'Short Deck (6+)';
  if (v === 'plo') return 'PLO4';
  if (v === 'plo5') return 'PLO5';
  if (v === 'plo6') return 'PLO6';
  if (v === 'plo8') return 'PLO8 Hi/Lo';
  return variantMeta(v).label || "Hold'em";
}

function getVariantRulesSummary(family, variantKey, sampleHand = null) {
  const label = getVariantDisplayLabel(variantKey, Boolean(sampleHand?.bombPot && !isBombPotVariant(variantKey)));
  switch (family) {
    case 'indian_poker': {
      const cfg = sampleHand?.indianPokerConfig || {};
      const topLabel = indianPokerTopCardLabel(cfg);
      const deckNote = cfg.deckType === 'short_20' ? '20-card short deck (1–10)' : 'standard deck';
      const penNote = cfg.foldPenaltyEnabled
        ? ` Folding ${/^[aeiou]/i.test(topLabel) ? 'an' : 'a'} ${topLabel} triggers a fold penalty.`
        : '';
      return `${label}: each player holds 1 outward-facing forehead card they cannot see, NO community board, single betting round (${deckNote}). Never reference preflop/postflop, flop/turn/river, c-bets, 3-bet charts, offsuit aces, broadways, suited connectors, or gappers.${penNote}`;
    }
    case 'bomb_pot': {
      const dbl = variantKey === 'double_board_bomb_pot' || sampleHand?.doubleBoard;
      return `${label}: everyone posts a mandatory ante and action starts directly on the ${dbl ? 'double-board ' : ''}flop with NO preflop betting round. Do not advise on preflop VPIP, PFR, open-limping, or 3-betting; focus on multiway postflop nut advantage, equity realization, and ${dbl ? 'scooping/quartering discipline across both boards' : 'deep-stack pot control'}.`;
    }
    case 'aof':
      return `${label}: short-stack All-In or Fold game where the only preflop actions are shove or fold (no limping, flat-calling, c-betting, turn barrels, or river bluff-catching).`;
    case 'short_deck':
      return `${label}: 36-card deck (2–5 removed), ante-heavy structure, flush beats full house, and trips often play differently than in 52-card Hold'em. Do not apply standard 52-card NLH opening tightness or 2.5 BB open sizing blindly.`;
    case 'plo':
      return `${label}: ${variantMeta(variantKey).holeSize || 4}-card Pot-Limit game where players must use exactly 2 hole cards and 3 board cards (or draw mechanics in Dramaha). Never give 2-card NLH hand examples (e.g., A5s, KJo, 77–TT), NLH 2.5 BB sizing, or NLH overbetting advice; emphasize nuttedness, suit/redraw synergy, wraps, and pot-limit sizing.`;
    case 'no_board':
      return `${label}: non-Hold'em no-community-board game. Avoid NLH flop/turn/river, c-bet, and opening-chart advice.`;
    case 'special_board':
      return `${label}: special community-board poker variant. Tailor advice to the variant's extra cards, wild cards, exposed cards, extra streets, or mandatory-action rules instead of assuming standard 2-card NLH.`;
    default:
      return `${label}: standard 2-card No-Limit Hold'em with 5 community cards (flop, turn, river).`;
  }
}

export function buildVariantInfo(hands, variantFilter = 'all') {
  const counts = {};
  const labelByKey = {};
  const sampleByKey = {};
  for (const h of hands || []) {
    const rawKey = normalizeVariantKey(h);
    const key = h?.bombPot && !isBombPotVariant(rawKey) ? 'bomb_pot' : rawKey;
    counts[key] = (counts[key] || 0) + 1;
    if (!labelByKey[key]) labelByKey[key] = getVariantDisplayLabel(rawKey, Boolean(h?.bombPot));
    if (!sampleByKey[key]) sampleByKey[key] = h;
  }
  const breakdown = Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .map(([id, count]) => ({
      id,
      label: labelByKey[id] || getVariantDisplayLabel(id),
      family: getVariantFamily(id, sampleByKey[id]),
      hands: count,
    }));

  const isFiltered = variantFilter && variantFilter !== 'all' && counts[variantFilter] > 0;
  const activeKey = isFiltered ? variantFilter : (breakdown[0]?.id || 'nlh');
  const activeSample = sampleByKey[activeKey] || null;
  const activeFamily = getVariantFamily(activeKey, activeSample);
  const isMixed = !isFiltered && breakdown.length > 1;
  const familiesPresent = Array.from(new Set(breakdown.map((b) => b.family)));
  const isMixedFamilies = !isFiltered && familiesPresent.length > 1;
  const activeLabel = isMixed
    ? `Mixed (${breakdown.map((b) => `${b.hands} ${b.label}`).join(' · ')})`
    : (labelByKey[activeKey] || getVariantDisplayLabel(activeKey));

  const isIndianPoker = !isMixed && activeFamily === 'indian_poker';
  const isBombPot = !isMixed && activeFamily === 'bomb_pot';
  const isAoF = !isMixed && activeFamily === 'aof';
  const isShortDeck = !isMixed && activeFamily === 'short_deck';
  const isOmahaFamily = !isMixed && activeFamily === 'plo';
  const isNoBoard = !isMixed && (isIndianPoker || activeFamily === 'no_board');
  const isPotLimit = !isMixed && isPotLimitVariant(activeKey);
  const isSpecialBoard = !isMixed && activeFamily === 'special_board';
  const hasCommunityBoard = !isNoBoard;
  const hasPreflop = !isIndianPoker && !isBombPot && activeFamily !== 'no_board';
  const isNlh = !isMixed && activeFamily === 'nlh';
  const supportsNlhTrainer = isNlh;
  const trainerPool = isNlh
    ? 'rfi'
    : isShortDeck
    ? 'short_deck'
    : (isOmahaFamily && (activeKey === 'plo' || activeKey === 'plo4'))
    ? 'plo4'
    : null;

  const ipHandsForCfg = isIndianPoker
    ? (hands || []).filter((h) => isIndianPokerVariant(normalizeVariantKey(h)))
    : [];
  const ipPenaltyHand = ipHandsForCfg.find((h) => h?.indianPokerConfig?.foldPenaltyEnabled);
  const ipCfg = isIndianPoker ? ((ipPenaltyHand || activeSample)?.indianPokerConfig || {}) : null;

  return {
    filter: isFiltered ? variantFilter : 'all',
    primaryVariant: activeKey,
    family: isMixedFamilies ? 'mixed' : activeFamily,
    label: activeLabel,
    shortLabel: isMixed ? 'Mixed Variants' : (labelByKey[activeKey] || getVariantDisplayLabel(activeKey)),
    isMixed,
    isMixedFamilies,
    counts,
    breakdown,
    isIndianPoker,
    isNoBoard,
    isBombPot,
    isShortDeck,
    isPotLimit,
    isAoF,
    isOmahaFamily,
    isSpecialBoard,
    isNlh,
    hasCommunityBoard,
    hasPreflop,
    supportsNlhTrainer,
    trainerPool,
    holeSize: isMixed ? null : (variantMeta(activeKey).holeSize || 2),
    foldPenaltyEnabled: Boolean(ipCfg?.foldPenaltyEnabled),
    topCardLabel: isIndianPoker ? indianPokerTopCardLabel(ipCfg) : null,
    rulesSummary: isMixed
      ? `Mixed-variant sample (${breakdown.map((b) => `${b.hands} ${b.label}`).join(', ')}). Keep coaching mindful of differences between variants and recommend filtering by a single variant for exact benchmarks.`
      : getVariantRulesSummary(activeFamily, activeKey, isIndianPoker ? (ipPenaltyHand || activeSample) : activeSample),
  };
}

function getBenchmarksForVariant(sizeCounts, family) {
  const base = blendBenchmarks(sizeCounts);
  if (family === 'plo') {
    return {
      ...base,
      vpipTargetLo: Math.min(82, base.vpipTargetLo + 6),
      vpipTargetHi: Math.min(90, base.vpipTargetHi + 10),
      vpipLow: Math.max(12, base.vpipLow + 2),
      vpipHigh: Math.min(94, base.vpipHigh + 12),
      vpipCrit: Math.min(98, base.vpipCrit + 12),
      gapTargetLo: base.gapTargetLo + 3,
      gapTargetHi: base.gapTargetHi + 8,
      gapHigh: base.gapHigh + 10,
      gapCrit: base.gapCrit + 12,
      limpTargetHi: base.limpTargetHi + 6,
      limpHigh: base.limpHigh + 10,
      limpCrit: base.limpCrit + 12,
      threeBetTargetLo: Math.max(4, base.threeBetTargetLo - 1),
      threeBetTargetHi: base.threeBetTargetHi + 1,
      threeBetLow: Math.max(2, base.threeBetLow - 1),
      threeBetHigh: base.threeBetHigh + 3,
      cbetTargetLo: Math.max(28, base.cbetTargetLo - 14),
      cbetTargetHi: Math.max(50, base.cbetTargetHi - 10),
      cbetLow: Math.max(20, base.cbetLow - 14),
      cbetHigh: Math.max(60, base.cbetHigh - 10),
      wtsdTargetLo: Math.max(22, base.wtsdTargetLo - 2),
      wtsdTargetHi: base.wtsdTargetHi + 2,
      wtsdHigh: base.wtsdHigh + 3,
    };
  }
  if (family === 'short_deck') {
    return {
      ...base,
      vpipTargetLo: Math.min(86, base.vpipTargetLo + 18),
      vpipTargetHi: Math.min(94, base.vpipTargetHi + 22),
      vpipLow: Math.min(60, base.vpipLow + 14),
      vpipHigh: Math.min(96, base.vpipHigh + 20),
      vpipCrit: Math.min(99, base.vpipCrit + 15),
      gapTargetLo: base.gapTargetLo + 8,
      gapTargetHi: base.gapTargetHi + 16,
      gapHigh: base.gapHigh + 18,
      gapCrit: base.gapCrit + 20,
      limpTargetHi: base.limpTargetHi + 20,
      limpHigh: base.limpHigh + 24,
      limpCrit: base.limpCrit + 26,
      cbetTargetLo: Math.max(32, base.cbetTargetLo - 8),
      cbetTargetHi: Math.max(56, base.cbetTargetHi - 6),
      cbetLow: Math.max(24, base.cbetLow - 8),
      cbetHigh: Math.max(68, base.cbetHigh - 6),
    };
  }
  if (family === 'indian_poker') {
    return {
      ...base,
      entryTargetLo: Math.max(30, Math.min(68, base.vpipTargetLo + 14)),
      entryTargetHi: Math.max(54, Math.min(86, base.vpipTargetHi + 22)),
      entryLow: Math.max(20, Math.min(50, base.vpipLow + 8)),
      entryHigh: Math.max(68, Math.min(94, base.vpipHigh + 22)),
      entryCrit: Math.max(82, Math.min(98, base.vpipCrit + 16)),
      aggRaiseTargetLo: 22,
      aggRaiseTargetHi: 52,
      aggRaiseLow: 14,
      aggRaiseHigh: 66,
      foldTargetLo: 22,
      foldTargetHi: 52,
      foldHigh: 68,
      wtsdTargetLo: 30,
      wtsdTargetHi: 58,
      wtsdHigh: 72,
    };
  }
  if (family === 'aof') {
    return {
      ...base,
      shoveTargetLo: Math.max(22, base.vpipTargetLo + 2),
      shoveTargetHi: Math.min(68, base.vpipTargetHi + 14),
      shoveLow: Math.max(14, base.vpipLow),
      shoveHigh: Math.min(78, base.vpipHigh + 14),
    };
  }
  if (family === 'bomb_pot') {
    return {
      ...base,
      cbetTargetLo: 28, cbetTargetHi: 54, cbetLow: 18, cbetHigh: 68,
      foldCbTargetLo: 36, foldCbTargetHi: 56, foldCbHigh: 66,
      wtsdTargetLo: 22, wtsdTargetHi: 38, wtsdHigh: 46,
    };
  }
  return base;
}

function computeSingleStreetStats(matching, heroName) {
  let hands = 0;
  let voluntaryEntry = 0;
  let aggHands = 0;
  let passiveCallOnly = 0;
  let foldedHands = 0;
  let checkedHands = 0;
  let betRaiseCount = 0;
  let callCount = 0;
  let foldCount = 0;
  let showdownCount = 0;
  let showdownWins = 0;
  let penaltiesPaid = 0;
  let penaltyEvents = 0;

  const samplePassive = [];
  const sampleLoose = [];
  const sampleFolded = [];
  const sampleShowdownLoss = [];
  const samplePenalty = [];

  for (const h of matching) {
    hands += 1;
    const players = Array.isArray(h.players) ? h.players : [];
    const heroObj = players.find((p) => p.name === heroName);
    const heroPid = heroObj?.id;
    const actions = (h.actions || []).filter((a) => !FORCED_TYPES.has(String(a.type || a.action || '').toLowerCase()));

    let hEntered = false;
    let hAgg = false;
    let hCalled = false;
    let hFolded = false;
    let hChecked = false;
    const foldedSet = new Set();

    for (const a of actions) {
      const act = String(a.action || a.type || '').toLowerCase();
      if (/^fold$/i.test(act)) foldedSet.add(a.player);
      if (a.player !== heroName) continue;
      if (/^fold$/i.test(act)) {
        hFolded = true;
        foldCount += 1;
      } else if (/^check$/i.test(act)) {
        hChecked = true;
      } else if (isAggressiveAction(a)) {
        hEntered = true;
        hAgg = true;
        betRaiseCount += 1;
      } else {
        hEntered = true;
        hCalled = true;
        callCount += 1;
      }
    }

    if (hEntered) voluntaryEntry += 1;
    if (hAgg) aggHands += 1;
    if (hCalled && !hAgg) passiveCallOnly += 1;
    if (hFolded) foldedHands += 1;
    if (hChecked && !hEntered && !hFolded) checkedHands += 1;

    const heroPenaltyRecs = (h.penalties || []).filter(
      (pen) => pen?.playerName === heroName || (heroPid != null && pen?.playerId === heroPid)
    );
    const handPenAmt = heroPenaltyRecs.reduce((s, x) => s + (Number(x.amount) || 0), 0) || Number(heroObj?.penaltyPaid || 0);
    if (handPenAmt > 0) {
      penaltiesPaid += handPenAmt;
      penaltyEvents += heroPenaltyRecs.length || 1;
      if (samplePenalty.length < 6) samplePenalty.push(h);
    }

    const nonFoldedCount = players.filter((p) => !foldedSet.has(p.name)).length;
    const heroWon = (h.winners || []).some(
      (w) => (heroPid != null && w.playerId === heroPid) || w.name === heroName
    );
    const wentSD = !hFolded && nonFoldedCount >= 2 && (h.winners || []).length > 0;
    if (wentSD) {
      showdownCount += 1;
      if (heroWon) showdownWins += 1;
      else if (sampleShowdownLoss.length < 6) sampleShowdownLoss.push(h);
    }

    if (hCalled && !hAgg && samplePassive.length < 6) samplePassive.push(h);
    if (hEntered && sampleLoose.length < 6) sampleLoose.push(h);
    if (hFolded && sampleFolded.length < 6) sampleFolded.push(h);
  }

  const af = callCount > 0 ? Math.round((betRaiseCount / callCount) * 10) / 10 : (betRaiseCount > 0 ? Number.POSITIVE_INFINITY : null);
  const afq = pct(betRaiseCount, betRaiseCount + callCount + foldCount);

  return {
    hands,
    entryPct: pct(voluntaryEntry, hands),
    aggRaisePct: pct(aggHands, hands),
    passiveCallPct: pct(passiveCallOnly, hands),
    foldPct: pct(foldedHands, hands),
    checkPct: pct(checkedHands, hands),
    wtsd: pct(showdownCount, hands),
    wsd: pct(showdownWins, showdownCount),
    af,
    afq,
    penaltiesPaid: roundChip(penaltiesPaid),
    penaltyEvents,
    counts: {
      hands,
      voluntaryEntry,
      aggHands,
      passiveCallOnly,
      foldedHands,
      showdownCount,
      showdownWins,
      betRaiseCount,
      callCount,
      foldCount,
    },
    samples: {
      passive: samplePassive,
      loose: sampleLoose,
      folded: sampleFolded,
      showdownLoss: sampleShowdownLoss,
      penalty: samplePenalty,
    },
  };
}

/** Full statistical analysis, variant-aware & table-size-aware GTO benchmarks, positional breakdown, notable hands, and automated leak diagnostics. */
export function analyzePlayerLeaks(hands, heroName = 'You', options = {}) {
  const tableSizeFilter = options?.tableSizeFilter || 'all';
  const variantFilter = options?.variantFilter || 'all';
  const allHeroHands = (hands || []).filter((h) =>
    Array.isArray(h?.players) && h.players.some((p) => p.name === heroName)
  );

  // Build variant breakdown across all hands for this hero before filtering
  const variantInfoAll = buildVariantInfo(allHeroHands, variantFilter);
  const allMatching = variantFilter && variantFilter !== 'all' && variantInfoAll.counts[variantFilter] > 0
    ? allHeroHands.filter((h) => {
        const rawKey = normalizeVariantKey(h);
        const key = h?.bombPot && !isBombPotVariant(rawKey) ? 'bomb_pot' : rawKey;
        return key === variantFilter;
      })
    : allHeroHands;

  // Build table-size summary across all matching hands before filtering
  const sizeCountsAll = { full: 0, sixmax: 0, shorthanded: 0, hu: 0 };
  const sizeBuckets = new Map();
  for (const h of allMatching) {
    const bucketId = getHandTableSize(h);
    const meta = TABLE_SIZE_BUCKETS.find((b) => b.id === bucketId) || TABLE_SIZE_BUCKETS[1];
    sizeCountsAll[bucketId] = (sizeCountsAll[bucketId] || 0) + 1;
    if (!sizeBuckets.has(bucketId)) {
      sizeBuckets.set(bucketId, {
        id: bucketId,
        label: meta.label,
        shortLabel: meta.shortLabel,
        hands: 0,
        totalSeats: 0,
        netBB: 0,
        bbHands: 0,
        vpip: 0,
        pfr: 0,
      });
    }
    const sb = sizeBuckets.get(bucketId);
    sb.hands += 1;
    sb.totalSeats += Array.isArray(h.players) ? h.players.length : 0;
    const bb = Number(h.bigBlind) || 0;
    if (bb > 0) {
      sb.netBB += (resolveHeroNetInHand(h, heroName) || 0) / bb;
      sb.bbHands += 1;
    }
    const preAll = (h.actions || []).filter(
      (a) => (a.street || 'preflop') === 'preflop' && !FORCED_TYPES.has(String(a.type || a.action || '').toLowerCase())
    );
    let hVpip = false;
    let hPfr = false;
    for (const a of preAll) {
      if (a.player === heroName) {
        if (!/^fold$/i.test(a.action || '') && !/^check$/i.test(a.action || '')) hVpip = true;
        if (isAggressiveAction(a)) hPfr = true;
      }
    }
    if (hVpip) sb.vpip += 1;
    if (hPfr) sb.pfr += 1;
  }

  const tableSizeBreakdown = TABLE_SIZE_BUCKETS
    .filter((b) => sizeBuckets.has(b.id))
    .map((b) => {
      const sb = sizeBuckets.get(b.id);
      return {
        id: sb.id,
        label: sb.label,
        shortLabel: sb.shortLabel,
        hands: sb.hands,
        avgPlayers: sb.hands > 0 ? Math.round((sb.totalSeats / sb.hands) * 10) / 10 : 0,
        netBB: roundChip(sb.netBB),
        bb100: sb.bbHands > 0 ? roundChip((sb.netBB / sb.bbHands) * 100) : 0,
        vpipPct: pct(sb.vpip, sb.hands),
        pfrPct: pct(sb.pfr, sb.hands),
      };
    });

  const matching = tableSizeFilter === 'all'
    ? allMatching
    : allMatching.filter((h) => getHandTableSize(h) === tableSizeFilter);

  const activeSizeCounts = { full: 0, sixmax: 0, shorthanded: 0, hu: 0 };
  let totalActiveSeats = 0;
  for (const h of matching) {
    activeSizeCounts[getHandTableSize(h)] += 1;
    totalActiveSeats += Array.isArray(h.players) ? h.players.length : 0;
  }
  const avgPlayers = matching.length > 0 ? Math.round((totalActiveSeats / matching.length) * 10) / 10 : 0;
  const activeSizesPresent = TABLE_SIZE_BUCKETS.filter((b) => activeSizeCounts[b.id] > 0);
  const sizeMixLabel = activeSizesPresent.length === 1
    ? `${activeSizesPresent[0].label} (${avgPlayers} avg players)`
    : activeSizesPresent.length > 1
    ? `Mixed Table · ${activeSizesPresent.map((b) => `${activeSizeCounts[b.id]} ${b.shortLabel}`).join(' · ')} (${avgPlayers} avg)`
    : 'No hands';
  const variantInfo = buildVariantInfo(matching, variantFilter);
  // Keep full breakdown/counts from allHeroHands so the UI filter bar never loses unselected variant pills
  variantInfo.breakdown = variantInfoAll.breakdown;
  variantInfo.counts = variantInfoAll.counts;
  variantInfo.allMatchingCount = allHeroHands.length;

  const bench = getBenchmarksForVariant(activeSizeCounts, variantInfo.family);

  const baseStats = computePlayerStats(matching, heroName);
  const singleStreet = variantInfo.isIndianPoker ? computeSingleStreetStats(matching, heroName) : null;

  // Extended metrics: Turn Barrel %, VPIP-PFR Gap, Positional Net & BB/100, Notable Hands
  let turnBarrelOpps = 0;
  let turnBarrels = 0;
  let netChips = 0;
  let netBB = 0;
  let bbKnownHands = 0;

  const posBuckets = new Map();
  const sampleBuckets = {
    looseCallPre: [],
    passiveLimps: [],
    noThreeBet: [],
    foldTooMuch3Bet: [],
    overCbet: [],
    underCbet: [],
    foldTooMuchCbet: [],
    turnGiveUp: [],
    callingStation: [],
    overfoldSteal: [],
  };

  const handOutcomes = [];

  for (const h of matching) {
    const bb = Math.max(0.01, Number(h.bigBlind) || 0);
    const hasBB = Number(h.bigBlind) > 0;
    const net = resolveHeroNetInHand(h, heroName) || 0;
    const netInBB = hasBB ? net / bb : 0;
    netChips += net;
    if (hasBB) {
      netBB += netInBB;
      bbKnownHands += 1;
    }

    handOutcomes.push({
      hand: h,
      net,
      netBB: roundChip(netInBB),
      handNumber: h.handNumber || 0,
      sourceLabel: h._sourceLabel || '',
    });

    const players = h.players || [];
    const heroObj = players.find((p) => p.name === heroName);
    const sorted = [...players].sort((a, b) => (Number(a.seat) || 0) - (Number(b.seat) || 0));
    const btnSeat = h.buttonSeat ?? sorted[0]?.seat;
    const btnIdx = Math.max(0, sorted.findIndex((p) => p.seat === btnSeat));
    const heroIdx = sorted.findIndex((p) => p.name === heroName);
    let pos = heroObj?.position || (h.positions && h.positions[heroName]) || '';
    if (!pos && heroIdx >= 0) pos = positionForSeat(sorted.length, btnIdx, heroIdx, h.variant);
    if (pos === 'D/SB' || pos === 'D' || pos === 'SB/BTN') pos = 'BTN';
    if (!pos) pos = 'Other';

    if (!posBuckets.has(pos)) {
      posBuckets.set(pos, { position: pos, hands: 0, netChips: 0, netBB: 0, vpip: 0, pfr: 0 });
    }
    const pb = posBuckets.get(pos);
    pb.hands += 1;
    pb.netChips += net;
    pb.netBB += netInBB;

    const actions = h.actions || [];
    const pre = actions.filter((a) => (a.street || 'preflop') === 'preflop' && !FORCED_TYPES.has(String(a.type || a.action || '').toLowerCase()));
    let heroVpip = false;
    let heroPfr = false;
    let heroLimped = false;
    let heroFoldedTo3B = false;
    let pfa = null;

    pre.forEach((a) => {
      const agg = isAggressiveAction(a);
      if (agg) pfa = a.player;
      if (a.player === heroName) {
        if (!/^fold$/i.test(a.action || '') && !/^check$/i.test(a.action || '')) {
          heroVpip = true;
          if (!agg && !heroPfr) heroLimped = true;
        }
        if (agg) heroPfr = true;
        if (/^fold$/i.test(a.action || '') && heroPfr) heroFoldedTo3B = true;
      }
    });
    if (heroVpip) pb.vpip += 1;
    if (heroPfr) pb.pfr += 1;
    if (heroVpip && !heroPfr && sampleBuckets.looseCallPre.length < 6) sampleBuckets.looseCallPre.push(h);
    if (heroLimped && sampleBuckets.passiveLimps.length < 6) sampleBuckets.passiveLimps.push(h);
    if (heroFoldedTo3B && sampleBuckets.foldTooMuch3Bet.length < 6) sampleBuckets.foldTooMuch3Bet.push(h);

    const flop = actions.filter((a) => a.street === 'flop');
    const turn = actions.filter((a) => a.street === 'turn');
    const heroFlopBet = pfa === heroName && flop.some((a) => a.player === heroName && isAggressiveAction(a));
    if (heroFlopBet) {
      if (sampleBuckets.overCbet.length < 6) sampleBuckets.overCbet.push(h);
      const heroActedTurn = turn.some((a) => a.player === heroName);
      if (heroActedTurn) {
        turnBarrelOpps += 1;
        const heroTurnAgg = turn.some((a) => a.player === heroName && isAggressiveAction(a));
        if (heroTurnAgg) turnBarrels += 1;
        else if (sampleBuckets.turnGiveUp.length < 6) sampleBuckets.turnGiveUp.push(h);
      }
    } else if (pfa === heroName && flop.some((a) => a.player === heroName) && sampleBuckets.underCbet.length < 6) {
      sampleBuckets.underCbet.push(h);
    }

    if (flop.some((a) => a.player === heroName && /^fold$/i.test(a.action || ''))) {
      if (sampleBuckets.foldTooMuchCbet.length < 6) sampleBuckets.foldTooMuchCbet.push(h);
    }
    if (actions.some((a) => a.street !== 'preflop' && a.player === heroName && /^call/i.test(a.action || ''))) {
      if (sampleBuckets.callingStation.length < 6) sampleBuckets.callingStation.push(h);
    }
  }

  const vpipPfrGap = !variantInfo.isIndianPoker && !variantInfo.isBombPot && baseStats.vpip != null && baseStats.pfr != null
    ? roundChip(baseStats.vpip - baseStats.pfr)
    : null;
  const turnBarrel = variantInfo.isIndianPoker || variantInfo.isAoF ? null : pct(turnBarrels, turnBarrelOpps);
  const bbPer100 = bbKnownHands > 0 ? roundChip((netBB / bbKnownHands) * 100) : null;

  const posOrder = ['BTN', 'CO', 'HJ', 'LJ', 'UTG+2', 'UTG+1', 'UTG', 'SB', 'BB', 'Other'];
  const positionalBreakdown = Array.from(posBuckets.values())
    .sort((a, b) => posOrder.indexOf(a.position) - posOrder.indexOf(b.position))
    .map((p) => ({
      ...p,
      netChips: roundChip(p.netChips),
      netBB: roundChip(p.netBB),
      bb100: p.hands > 0 ? roundChip((p.netBB / p.hands) * 100) : 0,
      vpipPct: pct(p.vpip, p.hands),
      pfrPct: pct(p.pfr, p.hands),
    }));

  // Automated variant-aware & table-size-aware Leak Rules
  const leaks = [];
  const pushLeak = (leak) => leaks.push(leak);
  const sizeCtx = activeSizesPresent.length === 1
    ? `${activeSizesPresent[0].label} (${avgPlayers} avg)`
    : `${avgPlayers}-handed avg mix`;

  const trainerLink = (pool, label, postflopSub = null) => {
    if (postflopSub) {
      if (!variantInfo.isNlh) return null;
      return { path: `/trainer?mode=postflop&sub=${postflopSub}`, label };
    }
    if (variantInfo.isNlh) return { path: `/trainer?mode=trainer&pool=${pool}`, label };
    if (variantInfo.isShortDeck && pool === 'rfi') {
      return { path: '/trainer?mode=trainer&pool=short_deck', label: 'Short Deck Charts' };
    }
    if (variantInfo.isOmahaFamily && (variantInfo.primaryVariant === 'plo' || variantInfo.primaryVariant === 'plo4') && pool === 'rfi') {
      return { path: '/trainer?mode=trainer&pool=plo4', label: 'PLO4 Tier Guide' };
    }
    return null;
  };

  if (baseStats.hands >= 3) {
    if (variantInfo.isIndianPoker && singleStreet) {
      // Dedicated single-street forehead-card leak diagnostics (no preflop/postflop, no NLH charts or hand names)
      const topLabel = variantInfo.topCardLabel || 'Ace';
      const topArticle = /^[aeiou]/i.test(topLabel) ? 'an' : 'a';
      if (singleStreet.penaltyEvents > 0 && variantInfo.foldPenaltyEnabled) {
        pushLeak({
          id: 'ip_fold_penalty',
          severity: singleStreet.penaltyEvents >= 2 ? 'critical' : 'moderate',
          metric: `${topLabel} Fold Penalty`,
          actual: `${singleStreet.penaltyEvents}x (−${singleStreet.penaltiesPaid})`,
          target: '0 penalties',
          sampleCount: singleStreet.hands,
          headline: `Folding ${topArticle} ${topLabel} triggered costly penalty payouts`,
          explanation: `In Indian Poker with ${topLabel}-fold penalty active, folding your top card forfeits chips directly into the penalty pot or to active players even when facing pressure.`,
          recommendation: `When opponents act suspiciously strong against your unseen card, compare the cost of calling down versus paying the automatic ${topLabel} fold penalty before mucking.`,
          sampleHands: singleStreet.samples.penalty,
          trainerAction: null,
        });
      }

      if (singleStreet.passiveCallPct != null && singleStreet.passiveCallPct >= 35) {
        pushLeak({
          id: 'ip_passive_calling',
          severity: singleStreet.passiveCallPct >= 55 ? 'critical' : 'moderate',
          metric: 'Call-Only %',
          actual: `${singleStreet.passiveCallPct}%`,
          target: '10% – 30%',
          sampleCount: singleStreet.hands,
          headline: 'Calling passively too often instead of betting or folding',
          explanation: `In ${sizeCtx} Indian Poker, there is only one betting round and no board to realize later draws. Flat-calling every spot gives up fold equity when opponents hold weak visible cards and pays off stronger cards with no initiative.`,
          recommendation: 'Bet or raise aggressively when opponents show weak cards you can pressure off equity; fold marginal spots when strong high cards stare back at you.',
          sampleHands: singleStreet.samples.passive,
          trainerAction: null,
        });
      }

      if (singleStreet.entryPct != null && singleStreet.entryPct > bench.entryHigh) {
        pushLeak({
          id: 'ip_entry_high',
          severity: singleStreet.entryPct > bench.entryCrit ? 'critical' : 'moderate',
          metric: 'Voluntary Entry %',
          actual: `${singleStreet.entryPct}%`,
          target: `${bench.entryTargetLo}% – ${bench.entryTargetHi}%`,
          sampleCount: singleStreet.hands,
          headline: 'Continuing in too many Indian Poker pots',
          explanation: `Adjusted for ${sizeCtx}, putting chips in voluntarily this often—especially when multiple opponents hold high visible cards—surrenders value because you cannot see your own card.`,
          recommendation: 'Factor in every visible forehead card before committing chips: fold more often when multiple high cards remain live in the pot.',
          sampleHands: singleStreet.samples.loose,
          trainerAction: null,
        });
      } else if (singleStreet.entryPct != null && singleStreet.entryPct < bench.entryLow) {
        pushLeak({
          id: 'ip_entry_low',
          severity: 'watch',
          metric: 'Voluntary Entry %',
          actual: `${singleStreet.entryPct}%`,
          target: `${bench.entryTargetLo}% – ${bench.entryTargetHi}%`,
          sampleCount: singleStreet.hands,
          headline: 'Playing too timidly in single-street Indian Poker',
          explanation: `For ${sizeCtx}, folding this frequently surrenders antes and lets observant opponents read your hesitation and bluff you off average cards.`,
          recommendation: 'Look up at opponents’ visible cards and bet/raise more often when the table shows low cards or checks back weakness.',
          sampleHands: singleStreet.samples.folded,
          trainerAction: null,
        });
      }

      if (singleStreet.aggRaisePct != null && singleStreet.aggRaisePct < bench.aggRaiseLow) {
        pushLeak({
          id: 'ip_low_aggression',
          severity: 'moderate',
          metric: 'Bet / Raise %',
          actual: `${singleStreet.aggRaisePct}%`,
          target: `${bench.aggRaiseTargetLo}% – ${bench.aggRaiseTargetHi}%`,
          sampleCount: singleStreet.hands,
          headline: 'Under-applying single-street bet & raise pressure',
          explanation: `In ${sizeCtx} Indian Poker, opponents are blind to their own card—making timed bets and raises far stronger against weak visible cards than checking or calling.`,
          recommendation: 'Attack pots containing low visible cards with confident bets so you force opponents to guess on their unseen card.',
          sampleHands: singleStreet.samples.passive.length ? singleStreet.samples.passive : singleStreet.samples.loose,
          trainerAction: null,
        });
      } else if (singleStreet.aggRaisePct != null && singleStreet.aggRaisePct > bench.aggRaiseHigh) {
        pushLeak({
          id: 'ip_over_aggression',
          severity: 'watch',
          metric: 'Bet / Raise %',
          actual: `${singleStreet.aggRaisePct}%`,
          target: `${bench.aggRaiseTargetLo}% – ${bench.aggRaiseTargetHi}%`,
          sampleCount: singleStreet.hands,
          headline: 'Raising too frequently into visible strength',
          explanation: `Even for ${sizeCtx}, firing aggressively at very high frequencies makes it easy for opponents holding low cards—or watching you hold a strong card—to call down lightly.`,
          recommendation: 'Slow down when multiple high cards are visible around the table, since opponents will deduce their card is weaker and may still trap with a strong reaction.',
          sampleHands: singleStreet.samples.showdownLoss,
          trainerAction: null,
        });
      }

      if (singleStreet.wtsd != null && singleStreet.wtsd > bench.wtsdHigh && singleStreet.counts.showdownCount >= 2 && singleStreet.wsd != null && singleStreet.wsd < 45) {
        pushLeak({
          id: 'ip_showdown_high',
          severity: 'moderate',
          metric: 'WTSD %',
          actual: `${singleStreet.wtsd}%`,
          target: `${bench.wtsdTargetLo}% – ${bench.wtsdTargetHi}%`,
          sampleCount: singleStreet.hands,
          headline: 'Reaching showdown too often with losing unseen cards',
          explanation: `With W$SD at ${singleStreet.wsd}% over ${sizeCtx}, calling down large bets when opponents show high cards or sudden strength leaks chips at showdown.`,
          recommendation: 'Use visible opponent cards and betting speed/sizing tells to fold marginal bluff-catches facing heavy raises.',
          sampleHands: singleStreet.samples.showdownLoss,
          trainerAction: null,
        });
      }
    } else if (variantInfo.isAoF) {
      // All-In or Fold: only Push/Fold matters
      const shovePct = baseStats.vpip;
      if (shovePct != null && shovePct > bench.shoveHigh) {
        pushLeak({
          id: 'aof_shove_high',
          severity: 'moderate',
          metric: 'Shove %',
          actual: `${shovePct}%`,
          target: `${bench.shoveTargetLo}% – ${bench.shoveTargetHi}%`,
          sampleCount: baseStats.hands,
          headline: `Shoving too wide in ${variantInfo.shortLabel}`,
          explanation: `For ${sizeCtx} short-stack Push/Fold, jamming weak offsuit/disconnected holdings gets called by dominating hands too frequently.`,
          recommendation: variantInfo.isOmahaFamily
            ? 'Trim weak disconnected 4-card hands and focus shoves on double-suited rundowns, big pairs, and nut-flush Ace blockers.'
            : 'Trim dominated low offsuit hands from early seats and prioritize pairs, Ace-high blockers, and suited broadways.',
          sampleHands: sampleBuckets.looseCallPre,
          trainerAction: null,
        });
      } else if (shovePct != null && shovePct < bench.shoveLow) {
        pushLeak({
          id: 'aof_shove_low',
          severity: 'watch',
          metric: 'Shove %',
          actual: `${shovePct}%`,
          target: `${bench.shoveTargetLo}% – ${bench.shoveTargetHi}%`,
          sampleCount: baseStats.hands,
          headline: `Folding too tightly in ${variantInfo.shortLabel}`,
          explanation: `At shallow All-In or Fold stacks (${sizeCtx}), waiting only for premiums lets blinds and antes erode your stack before you realize fold equity.`,
          recommendation: 'Widen first-in shoves from CO, BTN, and SB where fold equity is highest.',
          sampleHands: sampleBuckets.looseCallPre,
          trainerAction: null,
        });
      }
    } else if (variantInfo.isBombPot) {
      // Bomb Pot: NO preflop round! Only postflop leaks apply
      if (baseStats.foldToCbet != null && baseStats.foldToCbet > bench.foldCbHigh && (baseStats.counts.foldCbetOpps || 0) >= 3) {
        pushLeak({
          id: 'bp_fold_high',
          severity: 'moderate',
          metric: 'Fold to Flop Bet %',
          actual: `${baseStats.foldToCbet}%`,
          target: `${bench.foldCbTargetLo}% – ${bench.foldCbTargetHi}%`,
          sampleCount: baseStats.counts.foldCbetOpps,
          headline: `Over-folding on the flop in ${variantInfo.shortLabel}`,
          explanation: `In multiway bomb pots with everyone’s ante already in the middle, folding too quickly surrenders your share of a bloated pot.`,
          recommendation: 'Continue with strong draws, nut blockers, and two-pair+ equity, while still releasing weak one-pair hands in big multiway action.',
          sampleHands: sampleBuckets.foldTooMuchCbet,
          trainerAction: null,
        });
      }
      if (baseStats.wtsd != null && baseStats.wtsd > bench.wtsdHigh && (baseStats.counts.sawFlop || 0) >= 3) {
        pushLeak({
          id: 'bp_wtsd_high',
          severity: baseStats.wsd != null && baseStats.wsd < 45 ? 'critical' : 'watch',
          metric: 'WTSD %',
          actual: `${baseStats.wtsd}%`,
          target: `${bench.wtsdTargetLo}% – ${bench.wtsdTargetHi}%`,
          sampleCount: baseStats.counts.sawFlop,
          headline: 'Calling down too lightly in multiway Bomb Pots',
          explanation: `Ranges are completely uncapped in ${variantInfo.shortLabel} because everyone saw the flop for an ante. One-pair hands rarely hold up at showdown against heavy turn/river pressure.`,
          recommendation: variantInfo.primaryVariant === 'double_board_bomb_pot'
            ? 'Protect stacks unless you hold strong scoop equity or locked-up nuts on one board with reasonable redraws on the other.'
            : 'Fold weak one-pair bluff-catchers facing multiway aggression and concentrate calls around nutted draws and strong two-pair+.',
          sampleHands: sampleBuckets.callingStation,
          trainerAction: null,
        });
      }
      if (baseStats.af != null && baseStats.af < 1.2 && baseStats.hands >= 4) {
        pushLeak({
          id: 'bp_passive_postflop',
          severity: 'moderate',
          metric: 'Postflop AF',
          actual: `${baseStats.af}`,
          target: '1.8 – 3.5',
          sampleCount: baseStats.hands,
          headline: 'Playing too passively postflop in Bomb Pots',
          explanation: `Checking and calling in multiway ${variantInfo.shortLabel} pots lets opponents realize cheap equity across uncapped ranges.`,
          recommendation: 'Fast-play nutted hands and strong combo draws to charge draws and build pots when you hold board advantage.',
          sampleHands: sampleBuckets.callingStation,
          trainerAction: null,
        });
      }
    } else if (variantInfo.isOmahaFamily) {
      // PLO / Omaha 4-5-6 / PLO8 / Dramaha
      const hSize = variantInfo.holeSize || 4;
      if (baseStats.vpip != null && baseStats.vpip > bench.vpipHigh) {
        pushLeak({
          id: 'plo_vpip_high',
          severity: baseStats.vpip > bench.vpipCrit ? 'critical' : 'moderate',
          metric: 'VPIP',
          actual: `${baseStats.vpip}%`,
          target: `${bench.vpipTargetLo}% – ${bench.vpipTargetHi}%`,
          sampleCount: baseStats.counts.vpipOpps || baseStats.hands,
          headline: `Playing too many disconnected ${hSize}-card starting hands`,
          explanation: `Even for ${sizeCtx} ${variantInfo.shortLabel}, loose entries drag rainbow danglers and dominated low flushes into multiway pots where nut redraws crush equity realization.`,
          recommendation: 'Favor connected double-suited rundowns, nut-flush Ace-suited hands, and high pairs with suited/connected side cards; fold rainbow gapped trash.',
          sampleHands: sampleBuckets.looseCallPre,
          trainerAction: trainerLink('rfi', 'PLO4 Tier Guide'),
        });
      } else if (baseStats.vpip != null && baseStats.vpip < bench.vpipLow) {
        pushLeak({
          id: 'plo_vpip_low',
          severity: 'watch',
          metric: 'VPIP',
          actual: `${baseStats.vpip}%`,
          target: `${bench.vpipTargetLo}% – ${bench.vpipTargetHi}%`,
          sampleCount: baseStats.counts.vpipOpps || baseStats.hands,
          headline: `Too tight preflop for ${variantInfo.shortLabel}`,
          explanation: `For ${sizeCtx}, folding playable suited and connected ${hSize}-card hands leaves profitable late-position pots on the table.`,
          recommendation: 'Open more coordinated rundowns and nut-suited hands in CO/BTN where position multiplies nutted equity.',
          sampleHands: sampleBuckets.looseCallPre,
          trainerAction: trainerLink('rfi', 'PLO4 Tier Guide'),
        });
      }

      if (vpipPfrGap != null && vpipPfrGap > bench.gapHigh) {
        pushLeak({
          id: 'plo_gap_high',
          severity: vpipPfrGap > bench.gapCrit ? 'critical' : 'moderate',
          metric: 'VPIP − PFR Gap',
          actual: `${vpipPfrGap}%`,
          target: `${bench.gapTargetLo}% – ${bench.gapTargetHi}%`,
          sampleCount: baseStats.hands,
          headline: `Over-calling preflop in ${variantInfo.shortLabel} instead of pot-raising`,
          explanation: `Calling is more viable in Pot-Limit ${hSize}-card games than in NLH, but a very wide gap (${vpipPfrGap}%) still forfeits initiative and invites multiway squeezes.`,
          recommendation: 'Pot-raise your premium double-suited pairs, top rundowns, and strong AAxx/KKxx IP while tightening weak flat-calls OOP.',
          sampleHands: sampleBuckets.passiveLimps.length ? sampleBuckets.passiveLimps : sampleBuckets.looseCallPre,
          trainerAction: trainerLink('rfi', 'PLO4 Tier Guide'),
        });
      }

      if (baseStats.cbet != null && baseStats.cbet > bench.cbetHigh && (baseStats.counts.cbetOpps || 0) >= 3) {
        pushLeak({
          id: 'plo_cbet_high',
          severity: 'moderate',
          metric: 'Flop C-Bet %',
          actual: `${baseStats.cbet}%`,
          target: `${bench.cbetTargetLo}% – ${bench.cbetTargetHi}%`,
          sampleCount: baseStats.counts.cbetOpps,
          headline: `C-betting too frequently in multiway ${variantInfo.shortLabel}`,
          explanation: `In ${hSize}-card Pot-Limit games, opponents hit wraps, sets, and flush draws far more often than in Hold'em. High c-bet frequency burns chips without nut redraws.`,
          recommendation: 'Check more unprotected top pairs and weak draws; reserve pot/half-pot c-bets for nut-advantage boards, big wraps, and redraw equity.',
          sampleHands: sampleBuckets.overCbet,
          trainerAction: null,
        });
      }

      if (baseStats.wtsd != null && baseStats.wtsd > bench.wtsdHigh && (baseStats.counts.sawFlop || 0) >= 4) {
        pushLeak({
          id: 'plo_wtsd_high',
          severity: baseStats.wsd != null && baseStats.wsd < 45 ? 'critical' : 'watch',
          metric: 'WTSD %',
          actual: `${baseStats.wtsd}%`,
          target: `${bench.wtsdTargetLo}% – ${bench.wtsdTargetHi}%`,
          sampleCount: baseStats.counts.sawFlop,
          headline: `Calling down too wide without the nuts in ${variantInfo.shortLabel}`,
          explanation: `In ${variantInfo.shortLabel}, non-nut flushes, low straights, and bare two-pair get crushed by heavy pot-sized turn and river bets.`,
          recommendation: 'Demand nut blockers or full-house/nut-flush redraws before paying off pot-sized river bets.',
          sampleHands: sampleBuckets.callingStation,
          trainerAction: null,
        });
      }
    } else if (variantInfo.isShortDeck) {
      // Short Deck (6+)
      if (baseStats.vpip != null && baseStats.vpip > bench.vpipHigh) {
        pushLeak({
          id: 'sd_vpip_high',
          severity: 'moderate',
          metric: 'VPIP',
          actual: `${baseStats.vpip}%`,
          target: `${bench.vpipTargetLo}% – ${bench.vpipTargetHi}%`,
          sampleCount: baseStats.counts.vpipOpps || baseStats.hands,
          headline: 'Over-entering even for ante-heavy Short Deck (6+)',
          explanation: `Although antes justify wider play in 36-card Short Deck, entering near ${baseStats.vpip}% drags dominated offsuit low broadways into bloated multiway pots.`,
          recommendation: 'Prioritize suited connectors, pocket pairs, and suited Ace/King hands; tighten offsuit junk from early seats.',
          sampleHands: sampleBuckets.looseCallPre,
          trainerAction: trainerLink('rfi', 'Short Deck Charts'),
        });
      } else if (baseStats.vpip != null && baseStats.vpip < bench.vpipLow) {
        pushLeak({
          id: 'sd_vpip_low',
          severity: 'watch',
          metric: 'VPIP',
          actual: `${baseStats.vpip}%`,
          target: `${bench.vpipTargetLo}% – ${bench.vpipTargetHi}%`,
          sampleCount: baseStats.counts.vpipOpps || baseStats.hands,
          headline: 'Too tight for Short Deck (6+) ante structure',
          explanation: `With every player posting an ante and no 2–5 cards in the deck, equities run closer together. Folding this often forfeits massive pot-odds value.`,
          recommendation: 'Defend more suited hands and connected pairs (e.g., 87s–JTs, 66+) to contest the dead ante money.',
          sampleHands: sampleBuckets.looseCallPre,
          trainerAction: trainerLink('rfi', 'Short Deck Charts'),
        });
      }
      if (baseStats.cbet != null && baseStats.cbet > bench.cbetHigh && (baseStats.counts.cbetOpps || 0) >= 3) {
        pushLeak({
          id: 'sd_cbet_high',
          severity: 'moderate',
          metric: 'Flop C-Bet %',
          actual: `${baseStats.cbet}%`,
          target: `${bench.cbetTargetLo}% – ${bench.cbetTargetHi}%`,
          sampleCount: baseStats.counts.cbetOpps,
          headline: 'Over-c-betting wet 36-card Short Deck flops',
          explanation: 'In Short Deck, equity runs tight and flushes beat full houses. Range-betting connected flops gets check-raised off equity by draws and trips.',
          recommendation: 'Check back vulnerable pairs more often and remember flush draws carry massive value since flush beats full house.',
          sampleHands: sampleBuckets.overCbet,
          trainerAction: null,
        });
      }
    } else {
      // Standard NLH, mixed-variant fallback, or special community-board Hold'em variants
      const isStrictNlh = variantInfo.isNlh;
      const vLabel = isStrictNlh ? 'preflop' : `in ${variantInfo.shortLabel}`;
      if (baseStats.vpip != null && baseStats.vpip > bench.vpipHigh) {
        pushLeak({
          id: 'vpip_high',
          severity: baseStats.vpip > bench.vpipCrit ? 'critical' : 'moderate',
          metric: 'VPIP',
          actual: `${baseStats.vpip}%`,
          target: `${bench.vpipTargetLo}% – ${bench.vpipTargetHi}%`,
          sampleCount: baseStats.counts.vpipOpps || baseStats.hands,
          headline: isStrictNlh ? 'Playing too many starting hands preflop' : `Entering too many pots ${vLabel}`,
          explanation: isStrictNlh
            ? `Even adjusted for your actual table size (${sizeCtx}), high VPIP drags weak offsuit aces, dominated broadways, and low gappers into pots where equity realization suffers.`
            : `Even adjusted for your actual table size (${sizeCtx}), a high VPIP ${vLabel} drags marginal starting holdings into dominated pots where equity realization suffers.`,
          recommendation: isStrictNlh
            ? 'Tighten early opens and fold dominated offsuit calls against earlier raises.'
            : 'Tighten early entries and avoid calling raises with dominated offsuit holdings.',
          sampleHands: sampleBuckets.looseCallPre,
          trainerAction: trainerLink('rfi', 'Drill Opening Charts'),
        });
      } else if (baseStats.vpip != null && baseStats.vpip < bench.vpipLow) {
        pushLeak({
          id: 'vpip_low',
          severity: 'watch',
          metric: 'VPIP',
          actual: `${baseStats.vpip}%`,
          target: `${bench.vpipTargetLo}% – ${bench.vpipTargetHi}%`,
          sampleCount: baseStats.counts.vpipOpps || baseStats.hands,
          headline: isStrictNlh ? 'Too tight preflop for your table size' : `Playing too tightly ${vLabel}`,
          explanation: `For ${sizeCtx}, folding this often lets opponents steal blinds and antes uncontested and leaves profitable late-position opens on the table.`,
          recommendation: isStrictNlh
            ? 'Widen CO/BTN open-raises and defend suited hands in BB against late-position steals.'
            : 'Widen CO/BTN opening frequencies and contest more late-position pots in position.',
          sampleHands: sampleBuckets.looseCallPre,
          trainerAction: trainerLink('rfi', 'Review BTN/CO Opens'),
        });
      }

      if (vpipPfrGap != null && vpipPfrGap > bench.gapHigh) {
        pushLeak({
          id: 'vpip_pfr_gap',
          severity: vpipPfrGap > bench.gapCrit ? 'critical' : 'moderate',
          metric: 'VPIP − PFR Gap',
          actual: `${vpipPfrGap}%`,
          target: `${bench.gapTargetLo}% – ${bench.gapTargetHi}%`,
          sampleCount: baseStats.hands,
          headline: 'Cold-calling & limping too frequently instead of raising',
          explanation: `Adjusted for ${sizeCtx}, a wide VPIP–PFR gap means entering pots passively without initiative, capping your range and forfeiting fold equity.`,
          recommendation: 'Convert open-limps into open-raises and replace flat-calls with a polarized 3-bet or fold strategy.',
          sampleHands: sampleBuckets.passiveLimps.length ? sampleBuckets.passiveLimps : sampleBuckets.looseCallPre,
          trainerAction: trainerLink('defend', 'Practice 3-Bet Spots'),
        });
      }

      if (baseStats.limp != null && baseStats.limp > bench.limpHigh && (baseStats.counts.limpOpps || 0) >= 3) {
        pushLeak({
          id: 'limping_high',
          severity: baseStats.limp > bench.limpCrit ? 'critical' : 'moderate',
          metric: 'Preflop Limp %',
          actual: `${baseStats.limp}%`,
          target: `0% – ${bench.limpTargetHi}%`,
          sampleCount: baseStats.counts.limpOpps,
          headline: 'Frequent open-limping outside standard completes',
          explanation: `Relative to ${sizeCtx}, over-limping allows Big Blinds to realize free equity and invites isolation raises from skilled players in position.`,
          recommendation: 'Play raise-or-fold first in from early seats through BTN (reserve limp-heavy lines for HU/SB complete spots).',
          sampleHands: sampleBuckets.passiveLimps,
          trainerAction: trainerLink('rfi', 'Open-Raise Charts'),
        });
      }

      if (baseStats.threeBet != null && baseStats.threeBet < bench.threeBetLow && (baseStats.counts.threeBetOpps || 0) >= 4) {
        pushLeak({
          id: 'three_bet_low',
          severity: 'moderate',
          metric: '3-Bet %',
          actual: `${baseStats.threeBet}%`,
          target: `${bench.threeBetTargetLo}% – ${bench.threeBetTargetHi}%`,
          sampleCount: baseStats.counts.threeBetOpps,
          headline: 'Under-3-betting vs open-raises',
          explanation: `For ${sizeCtx}, a low 3-bet rate keeps your preflop range face-up as mostly premiums, letting openers realize cheap equity with marginal hands.`,
          recommendation: isStrictNlh
            ? 'Mix in suited wheel aces (A5s–A3s) and suited broadways (KJs, QJs) as linear/polarized 3-bets.'
            : 'Mix in high-playability hands with strong blockers as polarized 3-bets instead of flat-calling everything.',
          sampleHands: sampleBuckets.looseCallPre,
          trainerAction: trainerLink('defend', 'Drill 3-Bet Ranges'),
        });
      } else if (baseStats.threeBet != null && baseStats.threeBet > bench.threeBetHigh && (baseStats.counts.threeBetOpps || 0) >= 4) {
        pushLeak({
          id: 'three_bet_high',
          severity: 'watch',
          metric: '3-Bet %',
          actual: `${baseStats.threeBet}%`,
          target: `${bench.threeBetTargetLo}% – ${bench.threeBetTargetHi}%`,
          sampleCount: baseStats.counts.threeBetOpps,
          headline: 'Over-3-betting may expose you to 4-bet jams',
          explanation: `Even for ${sizeCtx}, very high 3-bet frequencies inflate bloated pots out of position when opponents adjust by 4-betting wider.`,
          recommendation: isStrictNlh
            ? 'Reserve bluff 3-bets for hands with blocker value (A5s, KQo) rather than low disconnected offsuit cards.'
            : 'Reserve bluff 3-bets for hands with strong blocker or nut-draw potential rather than disconnected junk.',
          sampleHands: sampleBuckets.looseCallPre,
          trainerAction: trainerLink('defend', 'Review 3-Bet Spots'),
        });
      }

      if (baseStats.foldToThreeBet != null && baseStats.foldToThreeBet > bench.fold3BHigh && (baseStats.counts.fold3BetOpps || 0) >= 3) {
        pushLeak({
          id: 'fold_3bet_high',
          severity: 'critical',
          metric: 'Fold to 3-Bet %',
          actual: `${baseStats.foldToThreeBet}%`,
          target: `${bench.fold3BTargetLo}% – ${bench.fold3BTargetHi}%`,
          sampleCount: baseStats.counts.fold3BetOpps,
          headline: 'Over-folding when facing 3-bets',
          explanation: `In ${sizeCtx}, folding above ${bench.fold3BHigh}% after opening lets opponents print automatic profit 3-betting you relentlessly.`,
          recommendation: isStrictNlh
            ? 'Defend suited broadways, mid pocket pairs (77–TT), and strong suited aces IP vs 3-bets.'
            : 'Defend more playable suited and high-equity hands in position against 3-bets instead of automatically folding.',
          sampleHands: sampleBuckets.foldTooMuch3Bet,
          trainerAction: trainerLink('defend', '3-Bet Defense Charts'),
        });
      }

      if (baseStats.cbet != null && (baseStats.counts.cbetOpps || 0) >= 3) {
        if (baseStats.cbet > bench.cbetHigh) {
          pushLeak({
            id: 'cbet_too_high',
            severity: 'moderate',
            metric: 'Flop C-Bet %',
            actual: `${baseStats.cbet}%`,
            target: `${bench.cbetTargetLo}% – ${bench.cbetTargetHi}%`,
            sampleCount: baseStats.counts.cbetOpps,
            headline: 'Auto-C-betting too many flops out of range',
            explanation: `Even for ${sizeCtx}, range-betting wet/connected boards (876, T97) OOP burns chips into caller equity.`,
            recommendation: 'Check back medium pairs and weak air on dynamic low/mid textures when OOP.',
            sampleHands: sampleBuckets.overCbet,
            trainerAction: trainerLink(null, 'Train Board Textures', 'texture'),
          });
        } else if (baseStats.cbet < bench.cbetLow) {
          pushLeak({
            id: 'cbet_too_low',
            severity: 'watch',
            metric: 'Flop C-Bet %',
            actual: `${baseStats.cbet}%`,
            target: `${bench.cbetTargetLo}% – ${bench.cbetTargetHi}%`,
            sampleCount: baseStats.counts.cbetOpps,
            headline: 'Missing high-frequency Flop C-bets as aggressor',
            explanation: `For ${sizeCtx}, checking back too often on dry high-card flops surrenders free turn equity to Big Blind floaters.`,
            recommendation: 'Use small 25%–33% pot range C-bets on dry Ace-high and King-high boards.',
            sampleHands: sampleBuckets.underCbet,
            trainerAction: trainerLink(null, 'Flop C-Bet Quiz', 'quiz&street=flop'),
          });
        }
      }

      if (baseStats.foldToCbet != null && baseStats.foldToCbet > bench.foldCbHigh && (baseStats.counts.foldCbetOpps || 0) >= 3) {
        pushLeak({
          id: 'fold_cbet_high',
          severity: 'moderate',
          metric: 'Fold to Flop C-Bet %',
          actual: `${baseStats.foldToCbet}%`,
          target: `${bench.foldCbTargetLo}% – ${bench.foldCbTargetHi}%`,
          sampleCount: baseStats.counts.foldCbetOpps,
          headline: 'Over-folding to Flop C-bets',
          explanation: `Adjusted for ${sizeCtx}, folding above ${bench.foldCbHigh}% against small C-bets fails Minimum Defense Frequency and lets bettors steal pots effortlessly.`,
          recommendation: 'Continue with backdoor equity, overcards, and weak pairs vs small C-bets.',
          sampleHands: sampleBuckets.foldTooMuchCbet,
          trainerAction: trainerLink(null, 'C-Bet Defense Quiz', 'quiz&street=flop'),
        });
      }

      if (baseStats.wtsd != null && baseStats.wtsd > bench.wtsdHigh && (baseStats.counts.sawFlop || 0) >= 4) {
        pushLeak({
          id: 'wtsd_high',
          severity: baseStats.wsd != null && baseStats.wsd < 45 ? 'critical' : 'watch',
          metric: 'WTSD %',
          actual: `${baseStats.wtsd}%`,
          target: `${bench.wtsdTargetLo}% – ${bench.wtsdTargetHi}%`,
          sampleCount: baseStats.counts.sawFlop,
          headline: 'Calling down too light to Showdown',
          explanation: `Even for ${sizeCtx}, reaching showdown over ${bench.wtsdHigh}% of flops alongside low W$SD indicates paying off river value bets with weak bluff-catchers.`,
          recommendation: 'Fold marginal bluff-catchers without relevant blockers facing large Turn + River double barrels.',
          sampleHands: sampleBuckets.callingStation,
          trainerAction: trainerLink(null, 'River Defense Quiz', 'quiz&street=river'),
        });
      }
    }
  }

  if (leaks.length === 0 && baseStats.hands >= 3) {
    if (variantInfo.isIndianPoker && singleStreet) {
      leaks.push({
        id: 'solid_baseline',
        severity: 'solid',
        metric: 'Indian Poker Profile',
        actual: `${singleStreet.entryPct ?? 0}% Entry / ${singleStreet.aggRaisePct ?? 0}% Raise`,
        target: `Balanced (${sizeCtx})`,
        sampleCount: singleStreet.hands,
        headline: 'Balanced single-street Indian Poker profile so far',
        explanation: `Across ${sizeCtx}, your entry frequency, aggression rate, and showdown discipline fall within reasonable Indian Poker ranges.`,
        recommendation: 'Keep paying close attention to visible opponent forehead cards, pot odds, and betting tells before committing chips.',
        sampleHands: handOutcomes.slice(0, 3).map((x) => x.hand),
        trainerAction: null,
      });
    } else if (variantInfo.isBombPot) {
      leaks.push({
        id: 'solid_baseline',
        severity: 'solid',
        metric: `${variantInfo.shortLabel} Profile`,
        actual: `AF ${baseStats.af ?? '—'} · W$SD ${baseStats.wsd ?? '—'}%`,
        target: `Balanced (${sizeCtx})`,
        sampleCount: baseStats.hands,
        headline: `No major postflop leaks flagged in ${variantInfo.shortLabel}`,
        explanation: `Across ${sizeCtx}, your postflop aggression and showdown frequencies look steady for multiway bomb pot dynamics.`,
        recommendation: 'Keep prioritizing nutted draws and strong multiway hand selection when pots bloat quickly.',
        sampleHands: handOutcomes.slice(0, 3).map((x) => x.hand),
        trainerAction: null,
      });
    } else if (variantInfo.isAoF) {
      leaks.push({
        id: 'solid_baseline',
        severity: 'solid',
        metric: 'Shove / Fold Profile',
        actual: `${baseStats.vpip ?? 0}% Shove`,
        target: `${bench.shoveTargetLo}% – ${bench.shoveTargetHi}%`,
        sampleCount: baseStats.hands,
        headline: `Solid Push/Fold frequency in ${variantInfo.shortLabel}`,
        explanation: `Your jam rate fits cleanly inside the expected window for ${sizeCtx} short-stack play.`,
        recommendation: 'Keep reviewing late-position shove spots and calling ranges against tight vs loose opponents.',
        sampleHands: handOutcomes.slice(0, 3).map((x) => x.hand),
        trainerAction: null,
      });
    } else {
      leaks.push({
        id: 'solid_baseline',
        severity: 'solid',
        metric: 'Overall Profile',
        actual: `${baseStats.vpip ?? 0}/${baseStats.pfr ?? 0}`,
        target: `Balanced (${sizeCtx})`,
        sampleCount: baseStats.hands,
        headline: `No major structural leaks detected in ${variantInfo.shortLabel}`,
        explanation: `Benchmarked against ${sizeCtx}, your entry tightness, aggression ratio, and postflop frequencies fall cleanly within solid theoretical baselines.`,
        recommendation: variantInfo.isOmahaFamily
          ? 'Focus on nut-redraw equity and multiway turn barrel discipline to keep pushing winrate.'
          : 'Focus on board-specific turn barreling and short-handed / ICM edge study to keep pushing winrate.',
        sampleHands: handOutcomes.slice(0, 3).map((x) => x.hand),
        trainerAction: trainerLink(null, 'Explore Postflop Trainer', 'quiz'),
      });
    }
  }

  const biggestWins = [...handOutcomes]
    .filter((x) => x.net > 0)
    .sort((a, b) => b.net - a.net)
    .slice(0, 5);
  const biggestLosses = [...handOutcomes]
    .filter((x) => x.net < 0)
    .sort((a, b) => a.net - b.net)
    .slice(0, 5);

  const mergedStats = singleStreet
    ? {
        ...baseStats,
        vpip: singleStreet.entryPct,
        pfr: singleStreet.aggRaisePct,
        vpipPfrGap: null,
        cbet: null,
        foldToCbet: null,
        threeBet: null,
        foldToThreeBet: null,
        rfi: null,
        limp: singleStreet.passiveCallPct,
        turnBarrel: null,
        turnBarrelOpps: 0,
        af: singleStreet.af,
        afq: singleStreet.afq,
        wtsd: singleStreet.wtsd,
        wsd: singleStreet.wsd,
        wwsf: null,
        ip: singleStreet,
        netChips: roundChip(netChips),
        netBB: roundChip(netBB),
        bbPer100,
      }
    : {
        ...baseStats,
        vpipPfrGap,
        turnBarrel,
        turnBarrelOpps,
        netChips: roundChip(netChips),
        netBB: roundChip(netBB),
        bbPer100,
      };

  return {
    heroName,
    handCount: matching.length,
    variantInfo,
    tableSizeInfo: {
      filter: tableSizeFilter,
      avgPlayers,
      label: sizeMixLabel,
      counts: sizeCountsAll,
      activeCounts: activeSizeCounts,
      breakdown: tableSizeBreakdown,
      allMatchingCount: allMatching.length,
      isMixed: tableSizeBreakdown.length > 1,
    },
    benchmarks: bench,
    stats: mergedStats,
    positionalBreakdown,
    leaks,
    biggestWins,
    biggestLosses,
    recentHands: [...handOutcomes].reverse().slice(0, 25),
  };
}
