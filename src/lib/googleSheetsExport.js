import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, signInWithPopup, GoogleAuthProvider, onAuthStateChanged } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  money,
  formatBlinds,
  positionForSeat,
  POS,
  shortDeckPositions,
  normalizeActionsForDisplay,
  potTotal,
} from '@/lib/poker';
import { sortGoHoleCards } from '@/lib/goMode';
import { computePlayerStats } from '@/lib/botStats';
import { listProfiles } from '@/lib/playerProfilesStore';

// Initialize Firebase App
const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
provider.addScope('https://www.googleapis.com/auth/spreadsheets');
provider.setCustomParameters({ prompt: 'select_account' });

let cachedAccessToken = null;

onAuthStateChanged(auth, (user) => {
  if (!user) {
    cachedAccessToken = null;
  }
});

export async function getGoogleAccessToken() {
  if (cachedAccessToken) return cachedAccessToken;

  const result = await signInWithPopup(auth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error('Failed to obtain Google Sheets access token');
  }
  cachedAccessToken = credential.accessToken;
  return cachedAccessToken;
}

const SUIT_UNICODE = {
  s: '♠',
  h: '♥',
  d: '♦',
  c: '♣',
  S: '♠',
  H: '♥',
  D: '♦',
  C: '♣',
  '♠': '♠',
  '♥': '♥',
  '♦': '♦',
  '♣': '♣',
};

const STYLE_NAME_MAP = {
  tag: 'TAG',
  lag: 'LAG',
  calling_station: 'Calling Station',
  rock: 'Rock',
  nit: 'Nit',
  shark: 'Shark',
  maniac: 'Maniac',
  sss: 'Short Stack Specialist',
  random: 'Random',
};

export function formatSingleCard(c) {
  if (!c) return '';
  if (typeof c === 'string') {
    const trimmed = c.trim();
    if (!trimmed || trimmed === '?') return trimmed;
    const s = trimmed.slice(-1);
    const r = trimmed.slice(0, -1);
    const rDisp = (r === 'T' || r === 't') ? '10' : r;
    return `${rDisp}${SUIT_UNICODE[s] || s}`;
  }
  if (c.hidden) return '?';
  const s = SUIT_UNICODE[c.suit] || c.suit || '';
  const rDisp = (c.rank === 'T' || c.rank === 't') ? '10' : (c.rank || '');
  return `${rDisp}${s}`;
}

export function formatCards(cards) {
  if (!Array.isArray(cards) || cards.length === 0) return '';
  return cards
    .map(formatSingleCard)
    .filter(Boolean)
    .join(' ');
}

export function shouldResolveEffectiveActions(hand, options = {}) {
  const amountsHidden = options.hideAmounts === true || hand?.hideAmounts === true;
  if (amountsHidden) return false;
  return true;
}

export function resolveEffectiveOnlineActions(hand, rawHistory, seatedPlayers, options = {}) {
  if (!Array.isArray(rawHistory) || rawHistory.length === 0) return rawHistory;
  const isLive = Boolean(options.live ?? (options.gameType === 'live' || hand?.gameType === 'live' || hand?.isLive === true));
  const hideAmounts = Boolean(options.hideAmounts ?? hand?.hideAmounts === true);
  const { actions } = normalizeActionsForDisplay(hand, rawHistory, seatedPlayers, {
    live: isLive,
    hideAmounts,
  });
  return actions;
}

export function buildHandRows(hand, options = {}) {
  const isBB = options.unit === 'bb' || options.displayUnit === 'bb';
  const bb = Number(hand.bigBlind) || 1;
  const fmtVal = (num) => {
    if (num == null || num === '') return '';
    const val = Number(num) / bb;
    return Number.isInteger(val) ? `${val}` : val.toFixed(2).replace(/\.00$/, '').replace(/(\.[0-9])0$/, '$1');
  };

  const isTourney = Boolean(
    hand.mode === 'tournament' ||
    hand.tournament ||
    hand.isTourney ||
    hand.tournamentId ||
    (Array.isArray(hand.blindSchedule) && hand.blindSchedule.length > 0)
  );
  const cur = (isTourney || isBB) ? '' : (hand.currency !== undefined ? hand.currency : '$');
  const players = hand.players || [];

  const hasSeats = players.some((p) => p && p.seat != null);
  const seatedPlayers = hasSeats
    ? players.filter((p) => p && p.seat != null).sort((a, b) => a.seat - b.seat)
    : players.filter(Boolean);

  const n = seatedPlayers.length;

  const blindsText = formatBlinds(hand);
  const potVal = (hand.pots || []).reduce((sum, pt) => sum + (pt.amount || 0), 0)
    || potTotal(hand);
  const potText = isBB ? `Pot ${fmtVal(potVal)}` : `Pot ${money(potVal, cur)}`;
  const headerRow = [`Hand #${hand.handNumber}   ·   ${blindsText}   ·   ${potText}`];

  const bCards = formatCards(hand.communityCards);
  const bCardsB = Array.isArray(hand.boardB) && hand.boardB.length > 0 ? formatCards(hand.boardB) : '';
  const bCardsC = Array.isArray(hand.boardC) && hand.boardC.length > 0 ? formatCards(hand.boardC) : '';
  const boardVal = bCardsB
    ? (bCardsC ? `Board 1: ${bCards}   |   Board 2: ${bCardsB}   |   Board 3: ${bCardsC}` : `Board 1: ${bCards}   |   Board 2: ${bCardsB}`)
    : bCards;
  const boardRow = ['Board', boardVal];

  const biSeated = hand.buttonSeat != null
    ? seatedPlayers.findIndex((p) => Number(p.seat) === Number(hand.buttonSeat))
    : -1;
  const resolveSeatPos = (p, sIdx) => {
    if (biSeated >= 0) return positionForSeat(n, biSeated, sIdx, hand.variant);
    if (hand.sbSeat != null) {
      const sbIdx = seatedPlayers.findIndex((pl) => Number(pl.seat) === Number(hand.sbSeat));
      if (sbIdx >= 0) {
        if (n === 2) return sIdx === sbIdx ? 'D/SB' : 'BB';
        const posList = (hand.variant === 'short_deck'
          ? shortDeckPositions(n + 1)
          : (POS[n + 1] || POS[10])
        ).filter((x) => x !== 'BTN');
        const offset = (sIdx - sbIdx + n) % n;
        return posList[offset] || '';
      }
    }
    if (hand.bbSeat != null) {
      const bbIdx = seatedPlayers.findIndex((pl) => Number(pl.seat) === Number(hand.bbSeat));
      if (bbIdx >= 0) {
        if (n === 2) return sIdx === bbIdx ? 'BB' : 'D/SB';
        const posList = (hand.variant === 'short_deck'
          ? shortDeckPositions(n + 1)
          : (POS[n + 1] || POS[10])
        ).filter((x) => x !== 'BTN' && x !== 'SB');
        const offset = (sIdx - bbIdx + n) % n;
        return posList[offset] || '';
      }
    }
    return p.position || '';
  };

  const seatHeaderRow = [''];
  seatedPlayers.forEach((p, sIdx) => {
    let pos = resolveSeatPos(p, sIdx);
    if (/^UTG\+\d+$/.test(pos)) pos = pos.slice(3);
    if (pos === 'BTN' || pos === 'D' || pos === 'D/SB') pos = n === 2 ? 'D/SB' : 'BTN';
    const label = pos ? `${p.name} · ${pos}` : p.name;
    seatHeaderRow.push(label);
  });

  const stackRow = ['Stack'];
  seatedPlayers.forEach((p) => {
    const st = p.initialStack != null ? p.initialStack : p.stack;
    stackRow.push(st != null ? (isBB ? fmtVal(st) : money(st, cur)) : '');
  });

  const holeCardsMap = hand.holeCards || hand._holeCards || {};
  const handRow = ['Hand'];
  seatedPlayers.forEach((p) => {
    const hc = holeCardsMap[p.id] ?? holeCardsMap[String(p.id)] ?? [];
    handRow.push(formatCards(sortGoHoleCards(hc)));
  });

  const rawActions = Array.isArray(hand.actions) && hand.actions.length > 0
    ? hand.actions
    : Array.isArray(hand.actionHistory)
    ? hand.actionHistory
    : [];

  const rawHistory = shouldResolveEffectiveActions(hand, options)
    ? resolveEffectiveOnlineActions(hand, rawActions, seatedPlayers, options)
    : rawActions;

  const streetOrder = ['preflop', 'flop', 'turn', 'river', 'ocean'];
  const actionsByStreet = {
    preflop: [],
    flop: [],
    turn: [],
    river: [],
    ocean: [],
  };

  rawHistory.forEach((act) => {
    const st = (act.street || 'preflop').toLowerCase();
    if (actionsByStreet[st]) {
      actionsByStreet[st].push(act);
    } else {
      actionsByStreet.preflop.push(act);
    }
  });

  const makeEmptyRow = (label = '') => {
    const row = [label];
    for (let i = 0; i < seatedPlayers.length; i++) row.push('');
    return row;
  };

  const getColForPlayer = (act) => {
    if (act.playerId != null) {
      const idx = seatedPlayers.findIndex((pl) => pl.id === act.playerId);
      if (idx >= 0) return idx + 1;
    }
    if (act.player) {
      const idx = seatedPlayers.findIndex((pl) => pl.name === act.player);
      if (idx >= 0) return idx + 1;
    }
    if (act.seat != null) {
      const idx = seatedPlayers.findIndex((pl) => pl.seat === Number(act.seat));
      if (idx >= 0) return idx + 1;
    }
    return -1;
  };

  const formatActionText = (act, fallbackRaiseLevel = 0) => {
    let actName = act.action || act.type || '';
    if (/^raise$/i.test(actName)) {
      const lvl = Number(act.raiseLevel) || fallbackRaiseLevel || 2;
      if (lvl >= 3) actName = `${lvl}-bet`;
    }
    const hasChips = act.chips != null || act.amount != null || act.callAmount != null;
    const chipsVal = act.chips != null ? act.chips : (act.callAmount != null ? act.callAmount : act.amount);
    let amtStr = '';
    if (hasChips && chipsVal > 0) {
      amtStr = isBB ? ` ${fmtVal(chipsVal)}` : ` ${money(chipsVal, cur)}`;
    }
    return `${actName}${amtStr}`.trim();
  };

  const nextStreetRaiseLevel = (act, currentLevel, isPreflop) => {
    if (act.raiseLevel != null && Number(act.raiseLevel) > 0) {
      return Math.max(currentLevel, Number(act.raiseLevel));
    }
    const raw = String(act.action || act.type || '');
    const m = raw.match(/^(\d+)-bet$/i);
    if (m) return Math.max(currentLevel, Number(m[1]));
    if (/^bet$/i.test(raw)) return Math.max(currentLevel, 1);
    if (/^raise$/i.test(raw)) return Math.max(currentLevel + 1, isPreflop ? 2 : 2);
    if (/^all[- ]?in$/i.test(raw) && act.isAggressive) return currentLevel + 1;
    return currentLevel;
  };

  const actionRows = [];
  const streetEndRowIndices = [];

  streetOrder.forEach((st) => {
    const acts = actionsByStreet[st];
    if (acts.length === 0 && st !== 'preflop') return;

    const streetLabel = st.charAt(0).toUpperCase() + st.slice(1);

    if (st === 'preflop') {
      const blinds = acts.filter((a) =>
        ['sb', 'bb', 'bba', '3b', '4b', 'straddle', 'ante', 'btn_ante', 'kill'].includes(String(a.type || a.action || '').toLowerCase())
      );
      const regular = acts.filter((a) => !blinds.includes(a));

      if (blinds.length > 0) {
        const blindRow = makeEmptyRow(streetLabel);
        blinds.forEach((b) => {
          const col = getColForPlayer(b);
          if (col > 0) {
            const txt = formatActionText(b);
            blindRow[col] = blindRow[col] ? `${blindRow[col]}, ${txt}` : txt;
          }
        });
        actionRows.push(blindRow);
      }

      let currentRow = blinds.length > 0 ? makeEmptyRow('') : makeEmptyRow(streetLabel);
      let lastColumnIndex = -1;
      let hasActionsInRow = false;
      let streetRaiseLevel = 1;

      regular.forEach((act) => {
        streetRaiseLevel = nextStreetRaiseLevel(act, streetRaiseLevel, true);
        const colIdx = getColForPlayer(act);
        if (colIdx <= 0) return;

        if (colIdx <= lastColumnIndex) {
          actionRows.push(currentRow);
          currentRow = makeEmptyRow('');
          hasActionsInRow = false;
        }

        currentRow[colIdx] = formatActionText(act, streetRaiseLevel);
        hasActionsInRow = true;
        lastColumnIndex = colIdx;
      });

      if (hasActionsInRow || (blinds.length === 0 && actionRows.length === 0)) {
        actionRows.push(currentRow);
      }
      streetEndRowIndices.push(actionRows.length - 1);
    } else {
      let currentRow = makeEmptyRow(streetLabel);
      let lastColumnIndex = -1;
      let hasActionsInRow = false;
      let streetRaiseLevel = 0;

      acts.forEach((act) => {
        streetRaiseLevel = nextStreetRaiseLevel(act, streetRaiseLevel, false);
        const colIdx = getColForPlayer(act);
        if (colIdx <= 0) return;

        if (colIdx <= lastColumnIndex) {
          actionRows.push(currentRow);
          currentRow = makeEmptyRow('');
          hasActionsInRow = false;
        }

        currentRow[colIdx] = formatActionText(act, streetRaiseLevel);
        hasActionsInRow = true;
        lastColumnIndex = colIdx;
      });

      if (hasActionsInRow) {
        actionRows.push(currentRow);
      }
      streetEndRowIndices.push(actionRows.length - 1);
    }
  });

  const winCellCoords = [];
  const winners = Array.isArray(hand.winners) ? hand.winners : [];
  if (winners.length > 0) {
    const winRow = makeEmptyRow('');
    const winRowOffset = actionRows.length;
    const wonByIdx = {};
    winners.forEach((w) => {
      const pid = typeof w === 'object' ? w.playerId : w;
      const amt = typeof w === 'object' ? (w.amount ?? potVal) : potVal;
      const idx = seatedPlayers.findIndex((pl) => pl.id === pid);
      if (idx >= 0) {
        wonByIdx[idx] = (wonByIdx[idx] || 0) + (Number(amt) || 0);
      }
    });
    seatedPlayers.forEach((pl, idx) => {
      const col = idx + 1;
      const wonAmt = wonByIdx[idx] || 0;
      const hasDistinctEnd = pl.endStack != null && pl.initialStack != null && pl.endStack !== pl.initialStack;
      const netProfit = hasDistinctEnd
        ? (pl.endStack - pl.initialStack)
        : (wonAmt - (Number(pl.totalBet) || 0));
      const startStack = pl.initialStack != null ? Number(pl.initialStack) : (pl.stack != null ? Number(pl.stack) : 0);
      const finalStack = pl.endStack != null ? Number(pl.endStack) : (startStack + netProfit);
      const isEliminated = startStack > 0 && finalStack <= 0;

      if (wonByIdx[idx] != null && netProfit >= 0) {
        // Show the profit with a sign so it reads next to the loser's -amount
        // instead of looking like the whole pot was this small.
        winRow[col] = isBB ? `+${fmtVal(netProfit)}` : `+${money(netProfit, cur)}`;
        winCellCoords.push({ rowOffset: winRowOffset, colIndex: col });
      } else if (isEliminated) {
        winRow[col] = 'Eliminated';
        winCellCoords.push({ rowOffset: winRowOffset, colIndex: col });
      } else if (netProfit < 0) {
        const loss = Math.abs(netProfit);
        winRow[col] = isBB ? `-${fmtVal(loss)}` : money(-loss, cur);
      }
    });
    actionRows.push(winRow);
    streetEndRowIndices.push(actionRows.length - 1);
  }

  // Per-board summary row for Run it 2x/3x or double/triple-board hands.
  if (bCardsB && winners.length > 0) {
    const runKeys = bCardsC ? ['a', 'b', 'c'] : ['a', 'b'];
    const labels = { a: 'Board 1', b: 'Board 2', c: 'Board 3' };
    const summaryParts = runKeys.map((bk) => {
      const bw = winners.filter((w) => (w.board || 'a') === bk);
      if (!bw.length) return `${labels[bk]}: —`;
      const byPid = new Map();
      bw.forEach((w) => {
        const pid = typeof w === 'object' ? w.playerId : w;
        const amt = typeof w === 'object' ? (Number(w.amount) || 0) : 0;
        byPid.set(pid, (byPid.get(pid) || 0) + amt);
      });
      const txt = [...byPid.entries()].map(([pid, amt]) => {
        const pl = seatedPlayers.find((p) => p.id === pid);
        const name = pl?.name || `P${pid}`;
        return `${name} (${isBB ? fmtVal(amt) : money(amt, cur)})`;
      }).join(', ');
      return `${labels[bk]}: ${txt}`;
    });
    const runRow = makeEmptyRow('Runout Summary');
    runRow[1] = summaryParts.join('  |  ');
    actionRows.push(runRow);
    streetEndRowIndices.push(actionRows.length - 1);
  }

  const rows = [
    headerRow,      // index 0
    boardRow,       // index 1
    seatHeaderRow,  // index 2
    stackRow,       // index 3
    handRow,        // index 4
    ...actionRows,
    [],             // Blank separator row
  ];

  const borderBottomOffsets = [
    0, // below headerRow
    1, // below boardRow
    4, // below handRow
    ...streetEndRowIndices.map((idx) => 5 + idx),
  ];

  const winCells = winCellCoords.map((c) => ({
    rowOffset: 5 + c.rowOffset,
    colIndex: c.colIndex,
  }));

  const numCols = Math.max(1, seatedPlayers.length + 1);

  return {
    rows,
    borderBottomOffsets,
    winCells,
    numCols,
  };
}

export function exportHandsToCSV(hands, options = {}) {
  if (!Array.isArray(hands) || hands.length === 0) {
    throw new Error('No hands played to export.');
  }

  const exportForUnit = (isBB) => {
    const sortedHands = [...hands].sort((a, b) => (a.handNumber || 0) - (b.handNumber || 0));
    const csvLines = [];

    sortedHands.forEach((h) => {
      const { rows } = buildHandRows(h, {
        ...options,
        unit: isBB ? 'bb' : 'chips',
        displayUnit: isBB ? 'bb' : 'chips',
      });
      rows.forEach((row) => {
        if (!row || row.length === 0) {
          csvLines.push('');
        } else {
          const escaped = row.map((cell) => {
            if (cell == null) return '';
            const str = String(cell);
            if (str.includes(',') || str.includes('"') || str.includes('\n')) {
              return `"${str.replace(/"/g, '""')}"`;
            }
            return str;
          });
          csvLines.push(escaped.join(','));
        }
      });
    });

    const csvString = csvLines.join('\n');
    const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateStr = new Date().toISOString().split('T')[0];
    const prefix = options.filenamePrefix || 'Poker_Hand_History';
    link.setAttribute('href', url);
    link.setAttribute('download', `${prefix}_${isBB ? 'BB' : 'Chips'}_${dateStr}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  if (options.singleUnit) {
    exportForUnit(options.unit === 'bb');
  } else {
    exportForUnit(false);
    setTimeout(() => exportForUnit(true), 250);
  }
}

export const STATS_SHEET_COLUMNS = [
  { key: 'player', label: 'Player' },
  { key: 'rank', label: 'Rank' },
  { key: 'playstyle', label: 'Playstyle' },
  { key: 'hands', label: 'Hands' },
  { key: 'vpip', label: 'VPIP%' },
  { key: 'pfr', label: 'PFR%' },
  { key: 'rfi', label: 'RFI%' },
  { key: 'limp', label: 'Limp%' },
  { key: 'threeBet', label: '3-Bet%' },
  { key: 'foldToThreeBet', label: 'Fold to 3-Bet%' },
  { key: 'ats', label: 'ATS%' },
  { key: 'foldToSteal', label: 'Fold to Steal%' },
  { key: 'cbet', label: 'C-Bet%' },
  { key: 'foldToCbet', label: 'Fold to C-Bet%' },
  { key: 'af', label: 'AF' },
  { key: 'afq', label: 'AFq%' },
  { key: 'wwsf', label: 'WWSF%' },
  { key: 'wtsd', label: 'WTSD%' },
  { key: 'wsd', label: 'W$SD%' },
];

export function buildStatsRows(hands, options = {}) {
  const heroName = options.heroName || 'You';
  const orderedNames = [];
  const seen = new Set();
  const addName = (name) => {
    if (!name || seen.has(name)) return;
    seen.add(name);
    orderedNames.push(name);
  };

  if (Array.isArray(options.seats) && options.seats.length > 0) {
    const heroSeat = options.seats.find((s) => s?.isHero || s?.name === heroName);
    if (heroSeat?.name) addName(heroSeat.name);
    options.seats.forEach((s) => {
      if (s?.name && !s.isHero && s.name !== heroName) addName(s.name);
    });
  }

  // Ensure Hero ('You') appears first if present in recorded hands
  const allFoundNames = [];
  (hands || []).forEach((h) => {
    (h.players || []).forEach((p) => {
      if (p?.name) allFoundNames.push(p.name);
    });
  });
  if (allFoundNames.includes(heroName)) addName(heroName);
  allFoundNames.forEach(addName);

  const resolvePlaystyle = (name) => {
    if (name === heroName || name === 'You') return 'Hero';
    const seatObj = Array.isArray(options.seats)
      ? options.seats.find((s) => s?.name === name)
      : null;
    if (seatObj?.isHero) return 'Hero';
    let raw = seatObj?.playstyle || seatObj?.style || seatObj?.styleId || options.styles?.[name];
    if (!raw) {
      for (let i = (hands || []).length - 1; i >= 0; i--) {
        const pl = (hands[i]?.players || []).find((p) => p.name === name);
        if (pl) {
          raw = pl.playstyle || pl.style || pl.styleId;
          if (raw) break;
        }
      }
    }
    if (raw) {
      const lower = String(raw).toLowerCase().replace(/-/g, '_');
      return STYLE_NAME_MAP[lower] || raw;
    }
    return '—';
  };

  const sortedHands = [...(hands || [])].sort((a, b) => (a.handNumber || 0) - (b.handNumber || 0));
  const lastHand = sortedHands[sortedHands.length - 1];

  const getPlayerFinalStatus = (name) => {
    const seatObj = Array.isArray(options.seats)
      ? options.seats.find((s) => s?.name === name)
      : null;
    if (seatObj?.rank != null && seatObj.rank !== '') {
      return { explicitRank: Number(seatObj.rank) };
    }
    if (lastHand) {
      const pl = (lastHand.players || []).find((p) => p.name === name);
      if (pl?.rank != null && pl.rank !== '') {
        return { explicitRank: Number(pl.rank) };
      }
      if (pl) {
        const stackVal = pl.endStack != null ? pl.endStack : (pl.stack != null ? pl.stack : (pl.initialStack || 0));
        return { lastHandNumber: lastHand.handNumber || 1, finalStack: stackVal };
      }
    }
    for (let i = sortedHands.length - 1; i >= 0; i--) {
      const h = sortedHands[i];
      const pl = (h.players || []).find((p) => p.name === name);
      if (pl) {
        const stackVal = pl.endStack != null ? pl.endStack : (pl.stack != null ? pl.stack : (pl.initialStack || 0));
        return { lastHandNumber: h.handNumber || (i + 1), finalStack: stackVal };
      }
    }
    return { lastHandNumber: 0, finalStack: 0 };
  };

  const activePlayers = orderedNames
    .map((name) => {
      const stats = computePlayerStats(hands, name);
      const playstyle = resolvePlaystyle(name);
      const status = getPlayerFinalStatus(name);
      return { name, stats, playstyle, status, rank: null };
    })
    .filter((entry) => entry.stats && entry.stats.hands > 0);

  const allExplicit = activePlayers.length > 0 && activePlayers.every((p) => p.status.explicitRank != null);
  if (allExplicit) {
    activePlayers.forEach((p) => { p.rank = p.status.explicitRank; });
  } else {
    const rankedList = [...activePlayers].sort((a, b) => {
      if (a.status.explicitRank != null && b.status.explicitRank != null) {
        return a.status.explicitRank - b.status.explicitRank;
      }
      const aAlive = (a.status.finalStack || 0) > 0 && a.status.lastHandNumber === (lastHand?.handNumber || 1);
      const bAlive = (b.status.finalStack || 0) > 0 && b.status.lastHandNumber === (lastHand?.handNumber || 1);
      if (aAlive && bAlive) {
        return (b.status.finalStack || 0) - (a.status.finalStack || 0);
      }
      if (aAlive && !bAlive) return -1;
      if (!aAlive && bAlive) return 1;
      if (a.status.lastHandNumber !== b.status.lastHandNumber) {
        return b.status.lastHandNumber - a.status.lastHandNumber;
      }
      return (b.status.finalStack || 0) - (a.status.finalStack || 0);
    });

    rankedList.forEach((p, idx) => {
      p.rank = p.status.explicitRank != null ? p.status.explicitRank : (idx + 1);
    });
  }

  const fmtNum1 = (n) => {
    const r = Math.round(Number(n) * 10) / 10;
    return Number.isInteger(r) ? String(r) : r.toFixed(1);
  };

  const fmtStatCell = (key, p) => {
    if (key === 'rank') return p.rank ?? '—';
    if (key === 'playstyle') return p.playstyle ?? '—';
    if (key === 'hands') return p.stats.hands;
    const val = p.stats[key];
    if (val == null) return '—';
    if (key === 'af') return Number.isFinite(val) ? fmtNum1(val) : '∞';
    return `${fmtNum1(val)}%`;
  };

  const headerRow = ['Stat', ...activePlayers.map((p) => p.name)];
  const statRows = STATS_SHEET_COLUMNS
    .filter((c) => c.key !== 'player')
    .map((col) => [
      col.label,
      ...activePlayers.map((p) => fmtStatCell(col.key, p)),
    ]);

  return [headerRow, ...statRows];
}

// "Notes" sheet rows: columns are player names (same order as Stats), with one
// "Notes" row holding each player's saved profile note. Player columns are all
// the same long width and the text wraps (see formatting below). Only included
// in an export when at least one player actually has a note.
export function buildNotesRows(hands, options = {}) {
  const heroName = options.heroName || 'You';
  const orderedNames = [];
  const seen = new Set();
  const addName = (name) => {
    if (!name || seen.has(name)) return;
    seen.add(name);
    orderedNames.push(name);
  };
  if (Array.isArray(options.seats)) options.seats.forEach((st) => { if (st?.name) addName(st.name); });
  const allNames = [];
  (hands || []).forEach((h) => { (h.players || []).forEach((pl) => { if (pl?.name) allNames.push(pl.name); }); });
  if (allNames.includes(heroName)) addName(heroName);
  allNames.forEach(addName);

  const profileByLower = new Map();
  try { listProfiles().forEach((pr) => { if (pr?.name) profileByLower.set(String(pr.name).toLowerCase(), pr); }); } catch (_) {}
  const noteFor = (name) => {
    const fromOpts = options.notesByName?.[name];
    if (fromOpts != null) return String(fromOpts);
    return String(profileByLower.get(String(name).toLowerCase())?.notes || '');
  };
  const notes = orderedNames.map(noteFor);
  return {
    rows: [
      ['Player', ...orderedNames],
      ['Notes', ...notes],
    ],
    hasAnyNote: notes.some((n) => n && n.trim()),
  };
}

export async function exportHandsToGoogleSheet(hands, options = {}) {
  if (!Array.isArray(hands) || hands.length === 0) {
    throw new Error('No hands played to export.');
  }

  const token = await getGoogleAccessToken();

  const sortedHands = [...hands].sort((a, b) => (a.handNumber || 0) - (b.handNumber || 0));

  // Build rows for Hands (Chips)
  const chipsRows = [];
  const chipsBorderRowIndices = [];
  const chipsInfoHeaderRowIndices = [];
  const chipsBoardRowIndices = [];
  const chipsWinCells = [];
  let chipsMaxCols = 2;

  sortedHands.forEach((h) => {
    const startRowIdx = chipsRows.length;
    chipsInfoHeaderRowIndices.push(startRowIdx);
    chipsBoardRowIndices.push(startRowIdx + 1);
    const { rows, borderBottomOffsets, winCells, numCols } = buildHandRows(h, {
      ...options,
      unit: 'chips',
      displayUnit: 'chips',
    });
    chipsRows.push(...rows);
    borderBottomOffsets.forEach((offset) => chipsBorderRowIndices.push(startRowIdx + offset));
    winCells.forEach((wc) => chipsWinCells.push({ rowIndex: startRowIdx + wc.rowOffset, colIndex: wc.colIndex }));
    if (numCols > chipsMaxCols) chipsMaxCols = numCols;
  });

  // Build rows for Hands (BB)
  const bbRows = [];
  const bbBorderRowIndices = [];
  const bbInfoHeaderRowIndices = [];
  const bbBoardRowIndices = [];
  const bbWinCells = [];
  let bbMaxCols = 2;

  sortedHands.forEach((h) => {
    const startRowIdx = bbRows.length;
    bbInfoHeaderRowIndices.push(startRowIdx);
    bbBoardRowIndices.push(startRowIdx + 1);
    const { rows, borderBottomOffsets, winCells, numCols } = buildHandRows(h, {
      ...options,
      unit: 'bb',
      displayUnit: 'bb',
    });
    bbRows.push(...rows);
    borderBottomOffsets.forEach((offset) => bbBorderRowIndices.push(startRowIdx + offset));
    winCells.forEach((wc) => bbWinCells.push({ rowIndex: startRowIdx + wc.rowOffset, colIndex: wc.colIndex }));
    if (numCols > bbMaxCols) bbMaxCols = numCols;
  });

  const statsRows = buildStatsRows(sortedHands, options);
  const statsNumCols = statsRows[0]?.length || 1;
  const notesData = buildNotesRows(sortedHands, options);
  const includeNotes = notesData.hasAnyNote;
  const notesRows = notesData.rows;
  const notesNumCols = notesRows[0]?.length || 1;

  const dateStr = new Date().toISOString().split('T')[0];
  const customName = (options.sessionName || options.titleName || '').trim();
  const defaultTitle = customName
    ? `${customName} - ${dateStr}`
    : `Poker Session Hand History - ${dateStr}`;
  const title = options.title || defaultTitle;

  // Hand-history downloads pass a unit ('chips' | 'bb'): those get exactly two
  // tabs — "Hands" (in the chosen unit) and "Stats" — matching the layout the
  // bots-mode sheet uses for its Stats tab. Callers without a unit (bots mode,
  // session-end screens) keep the existing Hands (Chips) / Hands (BB) / Stats.
  const singleTab = options.unit === 'chips' || options.unit === 'bb';

  const createRes = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: {
        title,
      },
      sheets: [
        ...(singleTab
          ? [{ properties: { title: 'Hands' } }]
          : [{ properties: { title: 'Hands (Chips)' } }, { properties: { title: 'Hands (BB)' } }]),
        { properties: { title: 'Stats' } },
        ...(includeNotes ? [{ properties: { title: 'Notes' } }] : []),
      ],
    }),
  });

  if (!createRes.ok) {
    const errJson = await createRes.json().catch(() => ({}));
    throw new Error(errJson?.error?.message || `Failed to create Google Sheet (${createRes.status})`);
  }

  const sheetData = await createRes.json();
  const spreadsheetId = sheetData.spreadsheetId;
  const spreadsheetUrl = sheetData.spreadsheetUrl;

  const chipsSheet = sheetData.sheets?.[0];
  const chipsSheetId = chipsSheet?.properties?.sheetId ?? 0;
  const chipsSheetTitle = chipsSheet?.properties?.title || (singleTab ? 'Hands' : 'Hands (Chips)');

  const bbSheet = singleTab ? null : sheetData.sheets?.[1];
  const bbSheetId = bbSheet?.properties?.sheetId ?? 1;
  const bbSheetTitle = bbSheet?.properties?.title || 'Hands (BB)';

  const statsSheet = sheetData.sheets?.[singleTab ? 1 : 2];
  const statsSheetId = statsSheet?.properties?.sheetId;
  const statsSheetTitle = statsSheet?.properties?.title || 'Stats';
  const notesSheet = includeNotes ? sheetData.sheets?.[singleTab ? 2 : 3] : null;
  const notesSheetId = notesSheet?.properties?.sheetId;
  const notesSheetTitle = notesSheet?.properties?.title || 'Notes';

  const batchData = singleTab
    ? [
        {
          range: `'${chipsSheetTitle}'!A1`,
          majorDimension: 'ROWS',
          values: options.unit === 'bb' ? bbRows : chipsRows,
        },
      ]
    : [
        {
          range: `'${chipsSheetTitle}'!A1`,
          majorDimension: 'ROWS',
          values: chipsRows,
        },
        {
          range: `'${bbSheetTitle}'!A1`,
          majorDimension: 'ROWS',
          values: bbRows,
        },
      ];
  if (statsRows.length > 0 && statsSheetId != null) {
    batchData.push({
      range: `'${statsSheetTitle}'!A1`,
      majorDimension: 'ROWS',
      values: statsRows,
    });
  }
  if (includeNotes && notesSheetId != null) {
    batchData.push({
      range: `'${notesSheetTitle}'!A1`,
      majorDimension: 'ROWS',
      values: notesRows,
    });
  }

  const writeRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: batchData,
      }),
    }
  );

  if (!writeRes.ok) {
    const errJson = await writeRes.json().catch(() => ({}));
    throw new Error(errJson?.error?.message || `Failed to populate Google Sheet (${writeRes.status})`);
  }

  // Construct formatting requests for Hands (Chips) and Hands (BB) sheets
  function buildHandsFormatRequests(sheetId, numRows, maxCols, infoHeaders, boardRows, borders, wins) {
    const reqs = [
      {
        repeatCell: {
          range: {
            sheetId,
            startRowIndex: 0,
            endRowIndex: numRows,
            startColumnIndex: 0,
            endColumnIndex: maxCols,
          },
          cell: {
            userEnteredFormat: {
              textFormat: {
                fontFamily: 'Noto Sans JP',
              },
              horizontalAlignment: 'CENTER',
              verticalAlignment: 'MIDDLE',
            },
          },
          fields: 'userEnteredFormat.textFormat.fontFamily,userEnteredFormat.horizontalAlignment,userEnteredFormat.verticalAlignment',
        },
      },
    ];

    infoHeaders.forEach((rowIdx) => {
      reqs.push({
        repeatCell: {
          range: {
            sheetId,
            startRowIndex: rowIdx,
            endRowIndex: rowIdx + 1,
            startColumnIndex: 0,
            endColumnIndex: maxCols,
          },
          cell: {
            userEnteredFormat: {
              horizontalAlignment: 'LEFT',
              verticalAlignment: 'MIDDLE',
            },
          },
          fields: 'userEnteredFormat.horizontalAlignment,userEnteredFormat.verticalAlignment',
        },
      });
    });

    boardRows.forEach((rowIdx) => {
      reqs.push({
        repeatCell: {
          range: {
            sheetId,
            startRowIndex: rowIdx,
            endRowIndex: rowIdx + 1,
            startColumnIndex: 1,
            endColumnIndex: 2,
          },
          cell: {
            userEnteredFormat: {
              horizontalAlignment: 'LEFT',
              verticalAlignment: 'MIDDLE',
            },
          },
          fields: 'userEnteredFormat.horizontalAlignment,userEnteredFormat.verticalAlignment',
        },
      });
    });

    borders.forEach((rowIdx) => {
      reqs.push({
        updateBorders: {
          range: {
            sheetId,
            startRowIndex: rowIdx,
            endRowIndex: rowIdx + 1,
            startColumnIndex: 0,
            endColumnIndex: maxCols,
          },
          bottom: {
            style: 'SOLID',
            width: 1,
            color: { red: 0.75, green: 0.75, blue: 0.75 },
          },
        },
      });
    });

    wins.forEach((wc) => {
      reqs.push({
        repeatCell: {
          range: {
            sheetId,
            startRowIndex: wc.rowIndex,
            endRowIndex: wc.rowIndex + 1,
            startColumnIndex: wc.colIndex,
            endColumnIndex: wc.colIndex + 1,
          },
          cell: {
            userEnteredFormat: {
              textFormat: {
                fontFamily: 'Noto Sans JP',
                bold: true,
              },
              horizontalAlignment: 'CENTER',
              verticalAlignment: 'MIDDLE',
            },
          },
          fields: 'userEnteredFormat.textFormat.fontFamily,userEnteredFormat.textFormat.bold,userEnteredFormat.verticalAlignment',
        },
      });
    });

    return reqs;
  }

  const handsFormatArgs = options.unit === 'bb'
    ? [chipsSheetId, bbRows.length, bbMaxCols, bbInfoHeaderRowIndices, bbBoardRowIndices, bbBorderRowIndices, bbWinCells]
    : [chipsSheetId, chipsRows.length, chipsMaxCols, chipsInfoHeaderRowIndices, chipsBoardRowIndices, chipsBorderRowIndices, chipsWinCells];
  const requests = singleTab
    ? [...buildHandsFormatRequests(...handsFormatArgs)]
    : [
        ...buildHandsFormatRequests(
          chipsSheetId,
          chipsRows.length,
          chipsMaxCols,
          chipsInfoHeaderRowIndices,
          chipsBoardRowIndices,
          chipsBorderRowIndices,
          chipsWinCells
        ),
        ...buildHandsFormatRequests(
          bbSheetId,
          bbRows.length,
          bbMaxCols,
          bbInfoHeaderRowIndices,
          bbBoardRowIndices,
          bbBorderRowIndices,
          bbWinCells
        ),
      ];

  // Style the "Stats" sheet
  if (statsSheetId != null && statsRows.length > 0) {
    requests.push(
      {
        repeatCell: {
          range: {
            sheetId: statsSheetId,
            startRowIndex: 0,
            endRowIndex: statsRows.length,
            startColumnIndex: 0,
            endColumnIndex: statsNumCols,
          },
          cell: {
            userEnteredFormat: {
              textFormat: {
                fontFamily: 'Noto Sans JP',
              },
              horizontalAlignment: 'CENTER',
              verticalAlignment: 'MIDDLE',
            },
          },
          fields: 'userEnteredFormat.textFormat.fontFamily,userEnteredFormat.horizontalAlignment,userEnteredFormat.verticalAlignment',
        },
      },
      {
        repeatCell: {
          range: {
            sheetId: statsSheetId,
            startRowIndex: 0,
            endRowIndex: statsRows.length,
            startColumnIndex: 0,
            endColumnIndex: 1,
          },
          cell: {
            userEnteredFormat: {
              horizontalAlignment: 'LEFT',
              verticalAlignment: 'MIDDLE',
            },
          },
          fields: 'userEnteredFormat.horizontalAlignment,userEnteredFormat.verticalAlignment',
        },
      },
      {
        repeatCell: {
          range: {
            sheetId: statsSheetId,
            startRowIndex: 0,
            endRowIndex: 1,
            startColumnIndex: 0,
            endColumnIndex: statsNumCols,
          },
          cell: {
            userEnteredFormat: {
              backgroundColor: { red: 0.94, green: 0.95, blue: 0.97 },
              textFormat: {
                fontFamily: 'Noto Sans JP',
                bold: true,
              },
              verticalAlignment: 'MIDDLE',
            },
          },
          fields: 'userEnteredFormat.backgroundColor,userEnteredFormat.textFormat.fontFamily,userEnteredFormat.textFormat.bold,userEnteredFormat.verticalAlignment',
        },
      },
      {
        updateBorders: {
          range: {
            sheetId: statsSheetId,
            startRowIndex: 0,
            endRowIndex: 1,
            startColumnIndex: 0,
            endColumnIndex: statsNumCols,
          },
          bottom: {
            style: 'SOLID',
            width: 1,
            color: { red: 0.7, green: 0.72, blue: 0.76 },
          },
        },
      },
      {
        repeatCell: {
          range: {
            sheetId: statsSheetId,
            startRowIndex: 0,
            endRowIndex: statsRows.length,
            startColumnIndex: 0,
            endColumnIndex: 1,
          },
          cell: {
            userEnteredFormat: {
              textFormat: {
                fontFamily: 'Noto Sans JP',
                bold: true,
              },
            },
          },
          fields: 'userEnteredFormat.textFormat.fontFamily,userEnteredFormat.textFormat.bold',
        },
      },
      {
        updateSheetProperties: {
          properties: {
            sheetId: statsSheetId,
            gridProperties: {
              frozenRowCount: 1,
              frozenColumnCount: 1,
            },
          },
          fields: 'gridProperties.frozenRowCount,gridProperties.frozenColumnCount',
        },
      }
    );

    if (statsNumCols > 1) {
      const statDefs = STATS_SHEET_COLUMNS.filter((c) => c.key !== 'player');
      statDefs.forEach((col, idx) => {
        const rowIdx = 1 + idx;
        if (col.key === 'playstyle') return;
        if (col.key === 'hands' || col.key === 'rank') {
          requests.push({
            repeatCell: {
              range: {
                sheetId: statsSheetId,
                startRowIndex: rowIdx,
                endRowIndex: rowIdx + 1,
                startColumnIndex: 1,
                endColumnIndex: statsNumCols,
              },
              cell: {
                userEnteredFormat: {
                  numberFormat: { type: 'NUMBER', pattern: '#,##0' },
                },
              },
              fields: 'userEnteredFormat.numberFormat',
            },
          });
          return;
        }
        const rowValues = statsRows[rowIdx] || [];
        for (let colIdx = 1; colIdx < statsNumCols; colIdx++) {
          const rawCell = String(rowValues[colIdx] ?? '');
          if (!rawCell || rawCell === '—' || rawCell === '∞') continue;
          let numberFormat;
          if (col.key === 'af') {
            numberFormat = rawCell.includes('.')
              ? { type: 'NUMBER', pattern: '0.0' }
              : { type: 'NUMBER', pattern: '0' };
          } else {
            numberFormat = /\.\d+%$/.test(rawCell) && !/\.0%$/.test(rawCell)
              ? { type: 'PERCENT', pattern: '0.0%' }
              : { type: 'PERCENT', pattern: '0%' };
          }
          requests.push({
            repeatCell: {
              range: {
                sheetId: statsSheetId,
                startRowIndex: rowIdx,
                endRowIndex: rowIdx + 1,
                startColumnIndex: colIdx,
                endColumnIndex: colIdx + 1,
              },
              cell: {
                userEnteredFormat: {
                  numberFormat,
                },
              },
              fields: 'userEnteredFormat.numberFormat',
            },
          });
        }
      });
    }
  }

  // Style the "Notes" sheet: same font as Stats, every player column long and
  // equal-width (400px), text wraps inside the cell, label column narrower.
  if (includeNotes && notesSheetId != null) {
    requests.push(
      {
        updateDimensionProperties: {
          range: { sheetId: notesSheetId, dimension: 'COLUMNS', startIndex: 1, endIndex: notesNumCols },
          properties: { pixelSize: 400 },
          fields: 'pixelSize',
        },
      },
      {
        updateDimensionProperties: {
          range: { sheetId: notesSheetId, dimension: 'COLUMNS', startIndex: 0, endIndex: 1 },
          properties: { pixelSize: 120 },
          fields: 'pixelSize',
        },
      },
      {
        repeatCell: {
          range: { sheetId: notesSheetId, startRowIndex: 0, endRowIndex: notesRows.length, startColumnIndex: 0, endColumnIndex: notesNumCols },
          cell: {
            userEnteredFormat: {
              textFormat: { fontFamily: 'Noto Sans JP' },
              wrapStrategy: 'WRAP',
              verticalAlignment: 'TOP',
              horizontalAlignment: 'LEFT',
            },
          },
          fields: 'userEnteredFormat.textFormat.fontFamily,userEnteredFormat.wrapStrategy,userEnteredFormat.verticalAlignment,userEnteredFormat.horizontalAlignment',
        },
      },
      {
        repeatCell: {
          range: { sheetId: notesSheetId, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: notesNumCols },
          cell: {
            userEnteredFormat: {
              backgroundColor: { red: 0.94, green: 0.95, blue: 0.97 },
              textFormat: { fontFamily: 'Noto Sans JP', bold: true },
            },
          },
          fields: 'userEnteredFormat.backgroundColor,userEnteredFormat.textFormat.fontFamily,userEnteredFormat.textFormat.bold',
        },
      },
      {
        updateBorders: {
          range: { sheetId: notesSheetId, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: notesNumCols },
          bottom: { style: 'SOLID', width: 1, color: { red: 0.7, green: 0.72, blue: 0.76 } },
        },
      },
      {
        repeatCell: {
          range: { sheetId: notesSheetId, startRowIndex: 1, endRowIndex: 2, startColumnIndex: 0, endColumnIndex: 1 },
          cell: { userEnteredFormat: { textFormat: { fontFamily: 'Noto Sans JP', bold: true } } },
          fields: 'userEnteredFormat.textFormat.fontFamily,userEnteredFormat.textFormat.bold',
        },
      },
      {
        updateSheetProperties: {
          properties: { sheetId: notesSheetId, gridProperties: { frozenRowCount: 1, frozenColumnCount: 1 } },
          fields: 'gridProperties.frozenRowCount,gridProperties.frozenColumnCount',
        },
      }
    );
  }

  try {
    await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        requests,
      }),
    });
  } catch (_) {}

  return {
    spreadsheetId,
    spreadsheetUrl,
    title,
  };
}

// ---------------------------------------------------------------------------
// Excel (.xlsx) download — same sheets/formatting as the Google export, but
// generated locally so it needs no Google sign-in or Sheets API approval.
// Open the file in Google Sheets (Drive → Open with) and the formatting
// (multiple tabs, bold winners, header fill, freeze panes, number formats)
// carries over.
// ---------------------------------------------------------------------------
export async function exportHandsToXlsx(hands, options = {}) {
  if (!Array.isArray(hands) || hands.length === 0) {
    throw new Error('No hands played to export.');
  }

  const { default: ExcelJS } = await import('exceljs');

  const sortedHands = [...hands].sort((a, b) => (a.handNumber || 0) - (b.handNumber || 0));
  const singleTab = options.unit === 'chips' || options.unit === 'bb';

  const buildUnit = (unit) => {
    const rows = [];
    const borderRows = [];
    const infoRows = [];
    const boardRows = [];
    const winCells = [];
    let maxCols = 2;
    sortedHands.forEach((h) => {
      const start = rows.length;
      infoRows.push(start);
      boardRows.push(start + 1);
      const built = buildHandRows(h, { ...options, unit, displayUnit: unit });
      rows.push(...built.rows);
      (built.borderBottomOffsets || []).forEach((o) => borderRows.push(start + o));
      (built.winCells || []).forEach((wc) => winCells.push({ row: start + wc.rowOffset, col: wc.colIndex }));
      if (built.numCols > maxCols) maxCols = built.numCols;
    });
    return { rows, borderRows, infoRows, boardRows, winCells, maxCols };
  };

  // Match the Google Sheets export: it sets only the font family
  // (Noto Sans JP) and inherits Sheets defaults — 21px rows (15.75pt in
  // Excel units) and 105px columns (~15 Excel width units). Font size is
  // 11pt per the sheet template these exports are compared against.
  const FONT = { name: 'Noto Sans JP', size: 11 };
  const ROW_HEIGHT_PT = 15.75; // 21px at 96dpi
  const COL_WIDTH = 15; // ~105px
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Poker Action Tracker';

  const addHandsSheet = (title, data) => {
    const ws = workbook.addWorksheet(title);
    ws.columns = Array.from({ length: Math.max(data.maxCols, 2) }, () => ({
      width: COL_WIDTH,
    }));
    ws.addRows(data.rows.map((r) => (r || []).map((c) => (c == null ? '' : String(c)))));
    for (let r = 1; r <= data.rows.length; r++) {
      ws.getRow(r).height = ROW_HEIGHT_PT;
    }
    const infoSet = new Set(data.infoRows);
    const boardSet = new Set(data.boardRows);
    const borderSet = new Set(data.borderRows);
    for (let r = 1; r <= data.rows.length; r++) {
      for (let c = 1; c <= data.maxCols; c++) {
        const cell = ws.getCell(r, c);
        cell.font = FONT;
        cell.alignment = {
          horizontal: infoSet.has(r - 1) || (boardSet.has(r - 1) && c === 2) ? 'left' : 'center',
          vertical: 'middle',
        };
        if (borderSet.has(r - 1)) {
          cell.border = {
            ...(cell.border || {}),
            bottom: { style: 'thin', color: { argb: 'FFBFBFBF' } },
          };
        }
      }
    }
    data.winCells.forEach(({ row, col }) => {
      const cell = ws.getCell(row + 1, col + 1);
      cell.font = { ...FONT, bold: true };
    });
    return ws;
  };

  if (singleTab) {
    addHandsSheet('Hands', buildUnit(options.unit));
  } else {
    addHandsSheet('Hands (Chips)', buildUnit('chips'));
    addHandsSheet('Hands (BB)', buildUnit('bb'));
  }

  // Stats sheet — identical layout/formatting to the Google export.
  const statsRows = buildStatsRows(sortedHands, options);
  if (statsRows.length > 0) {
    const ws = workbook.addWorksheet('Stats');
    const numCols = statsRows[0]?.length || 1;
    ws.columns = Array.from({ length: numCols }, () => ({ width: COL_WIDTH }));
    ws.views = [{ state: 'frozen', xSplit: 1, ySplit: 1, topLeftCell: 'B2', activeCell: 'B2' }];
    const statDefs = STATS_SHEET_COLUMNS.filter((c) => c.key !== 'player');

    statsRows.forEach((rowValues, rIdx) => {
      const row = ws.addRow([]);
      row.height = ROW_HEIGHT_PT;
      for (let cIdx = 0; cIdx < numCols; cIdx++) {
        const cell = row.getCell(cIdx + 1);
        let value = rowValues?.[cIdx] ?? '';
        let numFmt = null;
        if (rIdx > 0 && cIdx > 0) {
          const key = statDefs[rIdx - 1]?.key;
          const raw = String(value ?? '');
          if (key === 'hands' || key === 'rank') {
            const n = Number(raw);
            if (Number.isFinite(n)) { value = n; numFmt = '#,##0'; }
          } else if (key === 'af') {
            const n = Number(raw);
            if (Number.isFinite(n)) { value = n; numFmt = raw.includes('.') ? '0.0' : '0'; }
          } else if (key && key !== 'playstyle' && raw && raw !== '—' && raw !== '∞') {
            const n = Number(raw.replace('%', ''));
            if (Number.isFinite(n)) {
              value = n / 100;
              numFmt = /\.\d+%$/.test(raw) && !/\.0%$/.test(raw) ? '0.0%' : '0%';
            }
          }
        }
        cell.value = value === '' || value == null ? null : value;
        cell.font = FONT;
        if (numFmt) cell.numFmt = numFmt;
        cell.alignment = {
          horizontal: cIdx === 0 ? 'left' : 'center',
          vertical: 'middle',
        };
      }
    });

    // Header row: fill + bold + bottom border; first column bold.
    for (let c = 1; c <= numCols; c++) {
      const cell = ws.getCell(1, c);
      cell.font = { ...FONT, bold: true };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF0F3F7' } };
      cell.border = {
        ...(cell.border || {}),
        bottom: { style: 'thin', color: { argb: 'FFB3B8C2' } },
      };
    }
    for (let r = 2; r <= statsRows.length; r++) {
      const cell = ws.getCell(r, 1);
      cell.font = { ...FONT, bold: true };
    }
  }

  // Notes sheet (only when someone has a note): same 11pt font as every other
  // tab, every player column long (width 55) and equal, long text wraps.
  const notesDataX = buildNotesRows(sortedHands, options);
  if (notesDataX.hasAnyNote) {
    const ws = workbook.addWorksheet('Notes');
    const nCols = notesDataX.rows[0]?.length || 1;
    ws.columns = Array.from({ length: nCols }, (_, i) => ({ width: i === 0 ? 15 : 55 }));
    ws.views = [{ state: 'frozen', xSplit: 1, ySplit: 1, topLeftCell: 'B2', activeCell: 'B2' }];
    notesDataX.rows.forEach((rowValues, rIdx) => {
      const row = ws.addRow([]);
      // Wrap-aware height: ~55 chars per line in a width-55 column.
      let lines = 1;
      rowValues.forEach((v, cIdx) => {
        if (cIdx === 0) return;
        const text = String(v ?? '');
        text.split('\n').forEach((seg) => { lines = Math.max(lines, Math.ceil(Math.max(1, seg.length) / 52)); });
      });
      row.height = rIdx === 0 ? ROW_HEIGHT_PT : Math.min(409, Math.max(ROW_HEIGHT_PT, lines * ROW_HEIGHT_PT));
      for (let cIdx = 0; cIdx < nCols; cIdx++) {
        const cell = row.getCell(cIdx + 1);
        cell.value = rowValues?.[cIdx] ?? null;
        cell.font = rIdx === 0 || cIdx === 0 ? { ...FONT, bold: true } : FONT;
        if (rIdx === 0) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF0F3F7' } };
        cell.alignment = { horizontal: 'left', vertical: 'top', wrapText: true };
      }
      if (rIdx === 0) {
        for (let c = 1; c <= nCols; c++) {
          ws.getCell(1, c).border = { bottom: { style: 'thin', color: { argb: 'FFB3B8C2' } } };
        }
      }
    });
  }

  const dateStr = new Date().toISOString().split('T')[0];
  const rawPrefix = options.filenamePrefix || options.sessionName || options.titleName || 'Poker_Hand_History';
  const prefix = String(rawPrefix).replace(/[\\/:*?"<>|]/g, '').trim() || 'Poker_Hand_History';
  const filename = `${prefix}_${dateStr}.xlsx`;

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  return { filename };
}

