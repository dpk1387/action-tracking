export function isSevenTwo(cards) {
  if (!cards || cards.length < 2) return false;
  const ranks = cards.map((c) => c.rank.toUpperCase());
  return ranks.includes('7') && ranks.includes('2');
}

export function isSevenTwoSuited(cards) {
  if (!isSevenTwo(cards)) return false;
  return cards[0].suit === cards[1].suit;
}

// Standard 7-2: flat bounty for any 7-2 winner (no suited bonus).
export function rewardFor(rewardsTable, holeCards, defaultReward = 0, tenBB = 0) {
  if (!holeCards || holeCards.length < 2) {
    return defaultReward || tenBB || 0;
  }
  if (!isSevenTwo(holeCards)) {
    return null;
  }
  if (rewardsTable && rewardsTable.amount != null) {
    return Number(rewardsTable.amount);
  }
  return Number(defaultReward) || Number(tenBB) || 0;
}

const RANK_CHARS = '23456789TJQKA';
const SUIT_CHARS = 'sdhc';

// Parse a mixed-mode hand entry:
//   'T3s'  -> { type: 'ranks', ranks: ['T','3'], suited: true }
//   '83o'  -> { type: 'ranks', ranks: ['8','3'], suited: false }
//   '74'   -> { type: 'ranks', ranks: ['7','4'], suited: null }  (any suits)
//   '5c 4d' / '5c4d' -> { type: 'specific', cards: [{rank:'5',suit:'c'},{rank:'4',suit:'d'}] }
// Returns null for anything unparseable.
// Default Mixed 7-2 payout (BB) by how the hand is written:
// specific suits (5c 4d) 50, suited only (T3s) 25, offsuit only (83o) 15, any (74) 10.
export function defaultMixedRewardBB(hand) {
  const t = String(hand ?? '').trim();
  if (!t) return 10;
  if (/(?:[2-9TJQKA]|10)[shdc]\s*(?:[2-9TJQKA]|10)[shdc]/i.test(t)) return 50;
  if (/s$/i.test(t)) return 25;
  if (/o$/i.test(t)) return 15;
  return 10;
}

export function parseMixedHand(entry) {
  if (!entry || typeof entry !== 'string') return null;
  const t = entry.trim().toUpperCase().replace(/\s+/g, '');
  if (!t) return null;
  // Specific suits: rank+suit, rank+suit (e.g. 5C4D). '10' accepted as T.
  const spec = t.match(/^(10|[2-9TJQKA])([SDHC])(10|[2-9TJQKA])([SDHC])$/);
  if (spec) {
    const norm = (r) => (r === '10' ? 'T' : r);
    return {
      type: 'specific',
      cards: [
        { rank: norm(spec[1]), suit: spec[2].toLowerCase() },
        { rank: norm(spec[3]), suit: spec[4].toLowerCase() },
      ],
    };
  }
  const ranks = t.match(/^(10|[2-9TJQKA])(10|[2-9TJQKA])([SO])?$/);
  if (ranks) {
    const norm = (r) => (r === '10' ? 'T' : r);
    return {
      type: 'ranks',
      ranks: [norm(ranks[1]), norm(ranks[2])],
      suited: ranks[3] ? ranks[3].toUpperCase() === 'S' : null,
    };
  }
  return null;
}

export function mixedHandMatches(parsed, holeCards) {
  if (!parsed || !holeCards || holeCards.length < 2) return false;
  const [c1, c2] = holeCards;
  if (parsed.type === 'specific') {
    const eq = (a, b) => a.rank.toUpperCase() === b.rank && a.suit.toLowerCase() === b.suit;
    return (eq(c1, parsed.cards[0]) && eq(c2, parsed.cards[1]))
      || (eq(c1, parsed.cards[1]) && eq(c2, parsed.cards[0]));
  }
  const holeRanks = [c1.rank.toUpperCase(), c2.rank.toUpperCase()].sort().join('');
  const wantRanks = [...parsed.ranks].sort().join('');
  if (holeRanks !== wantRanks) return false;
  if (parsed.suited == null) return true;
  const suited = c1.suit.toLowerCase() === c2.suit.toLowerCase();
  return suited === parsed.suited;
}

// First matching mixed row wins. rewardBB is in big blinds.
export function mixedRewardFor(rows, holeCards, bigBlind) {
  if (!Array.isArray(rows) || !holeCards || holeCards.length < 2) return null;
  const bb = Number(bigBlind) || 0;
  for (const row of rows) {
    const parsed = parseMixedHand(row?.hand);
    if (parsed && mixedHandMatches(parsed, holeCards)) {
      return (Number(row.rewardBB) || 0) * bb;
    }
  }
  return null;
}
