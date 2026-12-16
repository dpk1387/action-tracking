// Spoken card names -> card strings, for hands-free board entry while dealing.
//
// Accepts what people actually say at a table:
//   "ace of spades", "king diamonds", "ten of hearts", "7 of clubs",
//   "two spades, seven hearts", and typed notation "As Kd 2c" / "10h".
// Only rank+suit PAIRS are returned — a lone rank or lone suit is never
// guessed into a card. Suit symbols (♠♥♦♣) typed/spoken as text also work.

const RANK_WORDS = {
  ace: 'A', aces: 'A', king: 'K', kings: 'K', queen: 'Q', queens: 'Q',
  jack: 'J', jacks: 'J', ten: 'T', tens: 'T',
  nine: '9', nines: '9', eight: '8', eights: '8', seven: '7', sevens: '7',
  six: '6', sixes: '6', five: '5', fives: '5',
  four: '4', fours: '4', three: '3', threes: '3', two: '2', twos: '2',
};

// The 12 main variants support the suited-run shortcut ("queen ten of
// diamonds" -> Qd Td). Other variants keep the strict rank+suit pairing.
export const SUITED_RUN_VARIANTS = [
  'nlh', 'plo', 'short_deck', 'pineapple', 'lazy_pineapple',
  'crazy_pineapple', 'super_holdem', 'plo5', 'plo6', 'plo4',
  'dramaha', 'plo8',
];
export function supportsSuitedRuns(variant) {
  return SUITED_RUN_VARIANTS.includes(String(variant || 'nlh'));
}
const SUIT_WORDS = {
  spade: 's', spades: 's',
  heart: 'h', hearts: 'h',
  diamond: 'd', diamonds: 'd',
  club: 'c', clubs: 'c',
};
const SUIT_GLYPHS = { '♠': 's', '♥': 'h', '♦': 'd', '♣': 'c' };
const RANK_LETTERS = { a: 'A', k: 'K', q: 'Q', j: 'J', t: 'T' };

function cardFromToken(tok) {
  // "as", "kd", "10h", "a♠", "t♦" as a single token.
  const m = tok.match(/^([2-9]|10|[akqjt])([shdc]|♠|♥|♦|♣)$/);
  if (!m) return null;
  const rank = m[1] === '10' ? 'T' : (RANK_LETTERS[m[1]] || m[1]);
  return rank + (SUIT_GLYPHS[m[2]] || m[2]);
}

// Parse an utterance into cards. Returns { cards: ['As', ...], leftover }:
// leftover is the words that did not form a card (for the UI to surface
// instead of silently dropping them).
//
// With { allowSuitRun: true } (12 main variants only), a run of ranks
// followed by one suit applies that suit to every rank in the run:
//   "queen ten of diamonds"                    -> Qd Td
//   "ace jack nine of spades"                  -> As Js 9s
//   "jack ten nine of diamonds, eight of spades" -> Jd Td 9d 8s
// A run with NO suit after it is still never guessed.
export function parseSpokenCards(text, { allowSuitRun = false } = {}) {
  const tokens = String(text || '')
    .toLowerCase()
    .replace(/[.,!?;:'"]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  const rankOf = (tok) => {
    if (!tok) return null;
    if (RANK_WORDS[tok]) return RANK_WORDS[tok];
    if (/^[2-9]$/.test(tok)) return tok;
    if (tok === '10') return 'T';
    return null;
  };
  const suitOf = (tok) => (tok ? (SUIT_WORDS[tok] || SUIT_GLYPHS[tok] || null) : null);
  const cards = [];
  const leftover = [];
  let i = 0;
  while (i < tokens.length) {
    const tok = tokens[i];
    const glued = cardFromToken(tok);
    if (glued) { cards.push(glued); i += 1; continue; }

    const rank = rankOf(tok);
    if (!rank) { leftover.push(tok); i += 1; continue; }

    if (allowSuitRun) {
      // Gather a run of consecutive ranks (optional "and" between them).
      const run = [rank];
      const runToks = [tok];
      let j = i + 1;
      for (;;) {
        let k = j;
        if (tokens[k] === 'and' && rankOf(tokens[k + 1])) k += 1;
        const next = rankOf(tokens[k]);
        if (!next) break;
        run.push(next);
        runToks.push(tokens[k]);
        j = k + 1;
      }
      // One suit after the run ("of diamonds" or bare "diamonds") covers all.
      let m = j;
      if (tokens[m] === 'of') m += 1;
      const suit = suitOf(tokens[m]);
      if (!suit) {
        // No suit anywhere after the run — never guess it.
        leftover.push(...runToks);
        i = j;
        continue;
      }
      run.forEach((r) => cards.push(r + suit));
      i = m + 1;
      continue;
    }

    // Strict pairing: rank, optional "of", then a suit.
    let j = i + 1;
    if (tokens[j] === 'of') j += 1;
    const suit = suitOf(tokens[j]);
    if (!suit) {
      leftover.push(tok);
      i += 1;
      continue;
    }
    cards.push(rank + suit);
    i = j + 1;
  }
  return { cards, leftover };
}
