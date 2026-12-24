# Supported Variants

Most Degen Variants are No-Limit Hold'em with two hole cards and their house rule enforced by the tracker. The All-In or Fold games are the exception: NLH AoF is two hole cards, PLO AoF is pot-limit Omaha with four hole cards.

## Standalone

### 2nd Best
The second-best hand at showdown wins. If everyone folds, the last player standing wins as usual.

### Win the Button
The winner of a hand gets the button for the next hand instead of it rotating. Split pots assign the button by table/winner order.

### Deuces Wild
Every 2, in a hand or on the board, is wild and can become any card, up to five of a kind. A player dealt pocket deuces triggers an immediate redeal: the table is told to show cards, the blinds and antes go to that player, and the hand is redealt.

## More cards

### 3-2-1
Board runs 3 cards on the flop, 2 on the turn, 1 on the river — six community cards, best five with two hole cards.

### Ocean
Normal flop, turn and river, then an extra sixth street (the ocean) with a final betting round before showdown.

### Red River
When the river is red (hearts or diamonds) another river is dealt along with another betting round, repeating until a black river lands. Multi-board runouts are disabled because the number of rivers is open-ended.

## Bomb pots

### Bomb Pot
Every hand is a single-board bomb pot: no blinds or preflop betting; every player posts the bomb ante and play starts on the flop. The ante is fixed in cash and escalates by level in tournaments.

### Double Board Bomb Pot
Every hand is a double-board bomb pot (Board A and Board B). Players post the ante, both flops are dealt, and each pot is split between the winners of A and B, with odd chips handled automatically.

## Extra information

### Naked Hold'em
Folded hands stay exposed for the rest of the hand. Those dead cards are removed from the deck and counted in live all-in equity and outs.

### Pirate Poker
Before the first preflop action you enter each active player's two cards and choose one per player to expose for the rest of the hand.

### Indian Poker
Single-card forehead betting game (no community board) played in **Action Tracker**:
1. **Ante**: Every player posts the agreed ante (`>= 0`). Cash setup collects only the **Ante** amount (blinds, ante structure, and straddle settings are removed); tournament schedules use ante-only levels.
2. **Deal & Forehead Lift**: Each player receives 1 card face down and holds it outward on their forehead (visible to opponents, hidden from themselves).
3. **Betting Round**: Single clockwise betting round (`Check`, `Bet`, `Call`, `Raise`, `Fold`), resolving straight to showdown once betting completes.
4. **Showdown**: Highest card wins the pot (`Split Pot` evenly by default on ties).

Four custom rule mechanics live inside **Advanced Settings**:
- **Deck & Jokers**: **Standard 52-Card** (2–Ace high) vs. **20-Card Short Deck** (two sets of `1–10`, `Ace = 1` low); **Jokers** (`Off`, `Highest Card`, or `Lowest Card (0)`). Card entry uses ranks only (allowing duplicate entries across players) unless **Suit Ranking** is enabled.
- **Top-Card Fold Penalty**: Optional penalty (`Multiplier of Ante` or `Fixed Chip Count`) when folding the top card in play (Ace, 10 in Short 20, or Joker if Jokers = Highest), either **Roll Over to Next Pot** or **Direct to Remaining Players**.
- **Tie-Breaker Resolution**: **Split Pot** (default), **Roll-Over Pot** (carries tied pot into next hand), or **Suit Ranking** (`Spades > Hearts > Diamonds > Clubs`, unavailable in 20-Card Short Deck).
- **Heads-Up Adjustments**: Optional **Heads-Up Auto-Switch** when starting with or dropping to 2 players: switches forced bets to **Button Blind** (dealer posts `1x ante`, non-dealer acts first for free) and switches fold penalty payouts to **Direct to Opponent**.

## Mandatory action

### Mandatory 3-Bet
Preflop calling and limping are blocked until a 3-bet has happened. Facing no 3-bet, players can only fold, raise or move all-in.

### Mandatory Raise
On every street, calling and limping are blocked until a raise happens on that street. Calling an all-in where raising is not possible is allowed.

## All-In or Fold

Everyone starts with a tiny stack. Blinds default to 1/2 and the starting stack defaults to 8 BB (NLH AoF) or 4 BB (PLO AoF), but the stack is whatever the user sets in setup — one starting/rebuy stack size for the table, with no 25/50/100/150/200 BB presets. Preflop, the only legal actions are fold and all-in: the tracker shows only the Fold and All-In buttons (raise controls, chips box, Min and Straddle are hidden and disabled), and shortcuts are limited to `F` (fold), `Shift+A` (all-in), and `Ctrl+Z` (undo). No limping, calling partway, partial raises, checks or straddles. A call that puts you all-in counts as an all-in. Once players are all-in there is no postflop betting — deal the board out to showdown as usual. All-In or Fold is a cash game only (tournament mode is disabled in its setup): there are no antes or straddles to customize, **Variant & Side Games** is disabled, and AoF is not available in GO Mode. After every hand a modal asks who is rebuying — a rebuy adds one starting stack, the amount set at setup (**All busts rebuy** rebuys everyone who busted) — and who is ratholing, which removes chips back down to exactly the starting stack, no more and no less.

### NLH AoF
No-Limit Hold'em, two hole cards, tiny starting stacks.

### PLO AoF
Pot-Limit Omaha, four hole cards (exactly two must be used), tiny starting stacks.
