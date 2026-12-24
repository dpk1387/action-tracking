import { calcEquity, calcOuts, potTotal as getContestedPotTotal, effectiveHoleSize, variantMeta, isIndianPokerVariant, isNoBoardVariant } from '@/lib/poker';

function cleanCards(cards) {
  if (!Array.isArray(cards)) return [];
  return cards.filter((c) => c && !c.hidden && c.rank);
}

/**
 * Compute real-time broadcast equity, chop %, and outs for TV / Spectator views.
 * Works whether equity came from liveState.equity or must be derived locally from
 * revealed hole cards and board cards.
 */
export function computeBroadcastEquity({ hand, holeCards = {}, incomingEquity = null, iterations = 3500 } = {}) {
  if (!hand || !Array.isArray(hand.players)) return null;
  const variant = hand.variant || 'nlh';
  const meta = variantMeta(variant);
  const minHoleSize = effectiveHoleSize ? Math.min(2, effectiveHoleSize(variant)) : 2;
  const board = cleanCards(hand.communityCards);
  const nonFolded = hand.players.filter((p) => p && p.status !== 'folded' && p.status !== 'eliminated' && p.status !== 'out');
  if (nonFolded.length < 2) return null;

  const playersWithHoles = nonFolded
    .map((p) => {
      const raw = holeCards?.[p.id] ?? holeCards?.[String(p.id)] ?? [];
      const cards = cleanCards(raw);
      return { ...p, hole: cards };
    })
    .filter((p) => p.hole.length >= minHoleSize);

  const byId = {};
  const tieById = {};
  let splitPct = null;
  let computed = false;

  // Prefer live broadcast equity if provided and covers active players
  if (incomingEquity && typeof incomingEquity === 'object') {
    const srcMap = incomingEquity.byId || incomingEquity;
    const srcTie = incomingEquity.tieById || null;
    nonFolded.forEach((p) => {
      const val = srcMap[p.id] ?? srcMap[String(p.id)] ?? srcMap[p.seat];
      if (val != null && !Number.isNaN(Number(val))) {
        const num = Number(val);
        byId[p.id] = num <= 1 && num > 0 ? num * 100 : num;
      }
      if (srcTie) {
        const tVal = srcTie[p.id] ?? srcTie[String(p.id)] ?? srcTie[p.seat];
        if (tVal != null && !Number.isNaN(Number(tVal))) {
          const tn = Number(tVal);
          tieById[p.id] = tn <= 1 && tn > 0 ? tn * 100 : tn;
        }
      }
    });
    if (incomingEquity.split != null && !Number.isNaN(Number(incomingEquity.split))) {
      const s = Number(incomingEquity.split);
      splitPct = s <= 1 && s > 0 ? s * 100 : s;
    }
  }

  // If we have at least 2 players with known cards, compute accurate equity & outs locally
  if (playersWithHoles.length >= 2) {
    try {
      const isOmaha = meta.group === 'omaha';
      const iters = isOmaha ? Math.min(iterations, 1200) : iterations;
      const isIp = isIndianPokerVariant(variant);
      const ipDead = undefined;
      const ipOptCfg = isIp ? hand.indianPokerConfig : undefined;
      const eqRes = calcEquity(
        playersWithHoles.map((p) => p.hole),
        board,
        iters,
        variant,
        effectiveHoleSize ? effectiveHoleSize(hand) : undefined,
        ipDead,
        ipOptCfg
      );
      if (eqRes && Array.isArray(eqRes.results)) {
        playersWithHoles.forEach((p, idx) => {
          const w = Number(eqRes.results[idx]?.win);
          if (!Number.isNaN(w)) {
            byId[p.id] = w;
          }
          const t = Number(eqRes.results[idx]?.tie);
          if (!Number.isNaN(t)) {
            tieById[p.id] = t;
          }
        });
        splitPct = Number.isFinite(Number(eqRes.split)) ? Number(eqRes.split) : 0;
        computed = true;
      }
    } catch {
      // Keep incomingEquity values if calcEquity fails for an exotic variant
    }
  }

  // Calculate next-street outs when board is still developing (flop/turn or preflop with <5 cards)
  const outsById = {};
  if (playersWithHoles.length >= 2 && board.length < 5 && !isNoBoardVariant(variant)) {
    try {
      const outsRes = calcOuts(playersWithHoles, board, variant);
      (outsRes || []).forEach((entry) => {
        if (entry?.player?.id != null) {
          outsById[entry.player.id] = {
            outs: entry.outs || [],
            count: Number(entry.count) || 0,
          };
        }
      });
    } catch {
      // Outs unavailable for this variant
    }
  }

  // Pot odds readout if someone is currently facing a bet
  let potOdds = null;
  if (hand.phase === 'playing' && hand.currentPlayer >= 0 && hand.players[hand.currentPlayer]) {
    const actor = hand.players[hand.currentPlayer];
    const toCall = Math.max(0, (Number(hand.currentBet) || 0) - (Number(actor.currentBet) || 0));
    const pot = Math.max(0, getContestedPotTotal(hand) || 0);
    if (toCall > 0 && pot > 0) {
      const pct = (toCall / (pot + toCall)) * 100;
      const ratio = pot / toCall;
      potOdds = {
        playerId: actor.id,
        playerName: actor.name,
        toCall,
        pot,
        requiredPct: Math.round(pct * 10) / 10,
        ratioLabel: `${ratio >= 10 ? ratio.toFixed(0) : ratio.toFixed(1)}:1`,
      };
    }
  }

  const hasAnyEquity = Object.keys(byId).length >= 2 || Object.keys(outsById).length > 0;
  if (!hasAnyEquity && !potOdds) return null;

  // Build ordered summary rows for broadcast overlay bars
  const rows = nonFolded
    .filter((p) => byId[p.id] != null || outsById[p.id] != null)
    .map((p) => {
      const winPct = byId[p.id] != null ? Math.max(0, Math.min(100, byId[p.id])) : null;
      const tiePct = tieById[p.id] != null ? Math.max(0, Math.min(100, tieById[p.id])) : null;
      const outsInfo = outsById[p.id] || null;
      const isGuaranteedChop = Boolean(
        winPct != null &&
          winPct <= 0.05 &&
          ((tiePct != null && tiePct >= 99.9) || (splitPct != null && splitPct >= 99.9))
      );
      const drawingDead = Boolean(
        !isGuaranteedChop &&
          computed &&
          board.length >= 3 &&
          board.length < 5 &&
          winPct != null &&
          winPct <= 0.05 &&
          (!outsInfo || outsInfo.count === 0)
      );
      return {
        id: p.id,
        name: p.name,
        seat: p.seat,
        hole: holeCards?.[p.id] ?? holeCards?.[String(p.id)] ?? [],
        winPct,
        tiePct,
        isGuaranteedChop,
        outs: outsInfo?.outs || [],
        outsCount: outsInfo ? outsInfo.count : null,
        drawingDead,
        isAllIn: p.status === 'allin' || Number(p.stack) <= 0,
      };
    })
    .sort((a, b) => (b.winPct ?? -1) - (a.winPct ?? -1));

  return {
    byId,
    tieById,
    outsById,
    splitPct: splitPct != null ? Math.max(0, Math.round(splitPct * 10) / 10) : null,
    rows,
    potOdds,
    boardCount: board.length,
    isFinalBoard: board.length >= 5,
    computed,
    hasOuts: rows.some((r) => r.outsCount != null),
    signature: `${board.length}:${playersWithHoles.length}:${rows.map((r) => r.id).join(',')}`,
  };
}
