import { computePlayerStats, pct, isAggressiveAction } from '@/lib/botStats';
import { getHandHistories } from '@/lib/handHistoriesStore';
import { getCompletedSessions } from '@/lib/completedSessionsStore';
import { getBotsSessions, formatBotsSessionTitle } from '@/lib/botsSessionsStore';
import { positionForSeat } from '@/lib/poker';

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

/** Full statistical analysis, positional breakdown, notable hands, and automated leak diagnostics. */
export function analyzePlayerLeaks(hands, heroName = 'You') {
  const matching = (hands || []).filter((h) =>
    Array.isArray(h?.players) && h.players.some((p) => p.name === heroName)
  );
  const baseStats = computePlayerStats(matching, heroName);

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
    if (pos === 'D/SB' || pos === 'D') pos = 'BTN';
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

  const vpipPfrGap = baseStats.vpip != null && baseStats.pfr != null
    ? roundChip(baseStats.vpip - baseStats.pfr)
    : null;
  const turnBarrel = pct(turnBarrels, turnBarrelOpps);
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

  // Automated GTO-benchmarked Leak Rules
  const leaks = [];
  const pushLeak = (leak) => leaks.push(leak);

  if (baseStats.hands >= 3) {
    if (baseStats.vpip != null && baseStats.vpip > 34) {
      pushLeak({
        id: 'vpip_high',
        severity: baseStats.vpip > 42 ? 'critical' : 'moderate',
        metric: 'VPIP',
        actual: `${baseStats.vpip}%`,
        target: '19% – 27%',
        sampleCount: baseStats.counts.vpipOpps || baseStats.hands,
        headline: 'Playing too many starting hands preflop',
        explanation: 'High VPIP drags weak offsuit aces, dominated broadways, and low gappers into multiway or out-of-position pots where equity realization suffers.',
        recommendation: 'Tighten UTG/MP opens and fold dominated offsuit calls against early opens.',
        sampleHands: sampleBuckets.looseCallPre,
        trainerAction: { path: '/range-trainer', label: 'Drill Opening Charts' },
      });
    } else if (baseStats.vpip != null && baseStats.vpip < 14) {
      pushLeak({
        id: 'vpip_low',
        severity: 'watch',
        metric: 'VPIP',
        actual: `${baseStats.vpip}%`,
        target: '19% – 27%',
        sampleCount: baseStats.counts.vpipOpps || baseStats.hands,
        headline: 'Too tight preflop (missing profitable spots)',
        explanation: 'Tight folding lets opponents steal your blinds uncontested and reduces value from suited connectors on the Button and Cutoff.',
        recommendation: 'Widen CO/BTN open-raises and defend suited hands in BB against late-position steals.',
        sampleHands: sampleBuckets.looseCallPre,
        trainerAction: { path: '/range-trainer', label: 'Review BTN/CO Opens' },
      });
    }

    if (vpipPfrGap != null && vpipPfrGap > 10) {
      pushLeak({
        id: 'vpip_pfr_gap',
        severity: vpipPfrGap > 16 ? 'critical' : 'moderate',
        metric: 'VPIP − PFR Gap',
        actual: `${vpipPfrGap}%`,
        target: '3% – 7%',
        sampleCount: baseStats.hands,
        headline: 'Cold-calling & limping too frequently instead of raising',
        explanation: 'A wide gap between VPIP and PFR means entering pots passively without initiative, capping your range and forfeiting fold equity.',
        recommendation: 'Convert open-limps into open-raises and replace flat-calls from SB/CO with a polarized 3-bet or fold strategy.',
        sampleHands: sampleBuckets.passiveLimps.length ? sampleBuckets.passiveLimps : sampleBuckets.looseCallPre,
        trainerAction: { path: '/range-trainer', label: 'Practice 3-Bet Spots' },
      });
    }

    if (baseStats.limp != null && baseStats.limp > 8 && (baseStats.counts.limpOpps || 0) >= 3) {
      pushLeak({
        id: 'limping_high',
        severity: baseStats.limp > 15 ? 'critical' : 'moderate',
        metric: 'Preflop Limp %',
        actual: `${baseStats.limp}%`,
        target: '0% – 3%',
        sampleCount: baseStats.counts.limpOpps,
        headline: 'Frequent open-limping outside SB complete',
        explanation: 'Open-limping allows Big Blinds to realize free equity and invites isolation raises from skilled players in position.',
        recommendation: 'Play raise-or-fold first in from LJ through BTN.',
        sampleHands: sampleBuckets.passiveLimps,
        trainerAction: { path: '/range-trainer', label: 'Open-Raise Charts' },
      });
    }

    if (baseStats.threeBet != null && baseStats.threeBet < 5 && (baseStats.counts.threeBetOpps || 0) >= 4) {
      pushLeak({
        id: 'three_bet_low',
        severity: 'moderate',
        metric: '3-Bet %',
        actual: `${baseStats.threeBet}%`,
        target: '7% – 11%',
        sampleCount: baseStats.counts.threeBetOpps,
        headline: 'Under-3-betting vs open-raises',
        explanation: 'A low 3-bet rate keeps your preflop range face-up as only AA/KK/AK, letting openers realize cheap equity with marginal hands.',
        recommendation: 'Mix in suited wheel aces (A5s–A3s) and suited broadways (KJs, QJs) as linear/polarized 3-bets.',
        sampleHands: sampleBuckets.looseCallPre,
        trainerAction: { path: '/range-trainer', label: 'Drill 3-Bet Ranges' },
      });
    } else if (baseStats.threeBet != null && baseStats.threeBet > 15 && (baseStats.counts.threeBetOpps || 0) >= 4) {
      pushLeak({
        id: 'three_bet_high',
        severity: 'watch',
        metric: '3-Bet %',
        actual: `${baseStats.threeBet}%`,
        target: '7% – 11%',
        sampleCount: baseStats.counts.threeBetOpps,
        headline: 'Over-3-betting may expose you to 4-bet jams',
        explanation: 'Very high 3-bet frequencies inflate bloated pots out of position when opponents adjust by 4-betting wider.',
        recommendation: 'Reserve bluff 3-bets for hands with blocker value (A5s, KQo) rather than low disconnected offsuit cards.',
        sampleHands: sampleBuckets.looseCallPre,
        trainerAction: { path: '/range-trainer', label: 'Review 3-Bet Spots' },
      });
    }

    if (baseStats.foldToThreeBet != null && baseStats.foldToThreeBet > 68 && (baseStats.counts.fold3BetOpps || 0) >= 3) {
      pushLeak({
        id: 'fold_3bet_high',
        severity: 'critical',
        metric: 'Fold to 3-Bet %',
        actual: `${baseStats.foldToThreeBet}%`,
        target: '48% – 58%',
        sampleCount: baseStats.counts.fold3BetOpps,
        headline: 'Over-folding when facing 3-bets',
        explanation: 'Folding >68% after opening lets opponents print automatic profit 3-betting you with any two cards.',
        recommendation: 'Defend suited broadways, mid pocket pairs (77–TT), and strong suited aces IP vs 3-bets.',
        sampleHands: sampleBuckets.foldTooMuch3Bet,
        trainerAction: { path: '/range-trainer', label: '3-Bet Defense Charts' },
      });
    }

    if (baseStats.cbet != null && (baseStats.counts.cbetOpps || 0) >= 3) {
      if (baseStats.cbet > 78) {
        pushLeak({
          id: 'cbet_too_high',
          severity: 'moderate',
          metric: 'Flop C-Bet %',
          actual: `${baseStats.cbet}%`,
          target: '50% – 68%',
          sampleCount: baseStats.counts.cbetOpps,
          headline: 'Auto-C-betting too many flops out of range',
          explanation: 'Range-betting dry boards works well IP, but auto-betting wet/connected boards (876, T97) OOP burns chips into caller equity.',
          recommendation: 'Check back medium pairs and weak air on dynamic low/mid textures when OOP.',
          sampleHands: sampleBuckets.overCbet,
          trainerAction: { path: '/range-trainer?mode=postflop', label: 'Train Board Textures' },
        });
      } else if (baseStats.cbet < 38) {
        pushLeak({
          id: 'cbet_too_low',
          severity: 'watch',
          metric: 'Flop C-Bet %',
          actual: `${baseStats.cbet}%`,
          target: '50% – 68%',
          sampleCount: baseStats.counts.cbetOpps,
          headline: 'Missing high-frequency Flop C-bets as aggressor',
          explanation: 'Checking back too often on Ace/King-high dry flops surrenders free turn equity to Big Blind floaters.',
          recommendation: 'Use small 25%–33% pot range C-bets on dry Ace-high and King-high boards.',
          sampleHands: sampleBuckets.underCbet,
          trainerAction: { path: '/range-trainer?mode=postflop', label: 'Flop C-Bet Quiz' },
        });
      }
    }

    if (baseStats.foldToCbet != null && baseStats.foldToCbet > 58 && (baseStats.counts.foldCbetOpps || 0) >= 3) {
      pushLeak({
        id: 'fold_cbet_high',
        severity: 'moderate',
        metric: 'Fold to Flop C-Bet %',
        actual: `${baseStats.foldToCbet}%`,
        target: '38% – 50%',
        sampleCount: baseStats.counts.foldCbetOpps,
        headline: 'Over-folding to Flop C-bets',
        explanation: 'Folding above ~55% against small 1/3-pot C-bets fails Minimum Defense Frequency (75%) and lets bettors steal the pot effortlessly.',
        recommendation: 'Continue with backdoor flush + overcard combos and weak pairs vs small C-bets.',
        sampleHands: sampleBuckets.foldTooMuchCbet,
        trainerAction: { path: '/range-trainer?mode=postflop', label: 'C-Bet Defense Quiz' },
      });
    }

    if (baseStats.wtsd != null && baseStats.wtsd > 38 && (baseStats.counts.sawFlop || 0) >= 4) {
      pushLeak({
        id: 'wtsd_high',
        severity: baseStats.wsd != null && baseStats.wsd < 45 ? 'critical' : 'watch',
        metric: 'WTSD %',
        actual: `${baseStats.wtsd}%`,
        target: '25% – 32%',
        sampleCount: baseStats.counts.sawFlop,
        headline: 'Calling down too light to Showdown',
        explanation: 'Reaching showdown over 38% of flops alongside low W$SD indicates paying off river value bets with weak bluff-catchers.',
        recommendation: 'Fold one-pair hands without relevant blockers facing large Turn + River double barrels.',
        sampleHands: sampleBuckets.callingStation,
        trainerAction: { path: '/range-trainer?mode=postflop', label: 'River Defense Quiz' },
      });
    }
  }

  if (leaks.length === 0 && baseStats.hands >= 3) {
    leaks.push({
      id: 'solid_baseline',
      severity: 'solid',
      metric: 'Overall Profile',
      actual: `${baseStats.vpip ?? 0}/${baseStats.pfr ?? 0}`,
      target: 'Balanced TAG',
      sampleCount: baseStats.hands,
      headline: 'No major structural leaks detected in current sample',
      explanation: 'Your preflop tightness, aggression ratio, and C-bet frequencies fall cleanly within solid theoretical baselines.',
      recommendation: 'Focus on board-specific turn barreling and Short Deck / ICM edge study to keep pushing winrate.',
      sampleHands: handOutcomes.slice(0, 3).map((x) => x.hand),
      trainerAction: { path: '/range-trainer?mode=postflop', label: 'Explore Postflop Trainer' },
    });
  }

  const biggestWins = [...handOutcomes]
    .filter((x) => x.net > 0)
    .sort((a, b) => b.net - a.net)
    .slice(0, 5);
  const biggestLosses = [...handOutcomes]
    .filter((x) => x.net < 0)
    .sort((a, b) => a.net - b.net)
    .slice(0, 5);

  return {
    heroName,
    handCount: matching.length,
    stats: {
      ...baseStats,
      vpipPfrGap,
      turnBarrel,
      turnBarrelOpps,
      netChips: roundChip(netChips),
      netBB: roundChip(netBB),
      bbPer100,
    },
    positionalBreakdown,
    leaks,
    biggestWins,
    biggestLosses,
    recentHands: [...handOutcomes].reverse().slice(0, 25),
  };
}
