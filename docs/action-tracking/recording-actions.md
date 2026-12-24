# Recording Actions

The action recorder validates minimum raises, chip denominations, pot-limit and fixed-limit rules, and records out-of-turn actions.

## Betting controls
- **Fold** — folds; if checking is free it first asks **Confirm muck?**.
- **Check / Call** — checks, or calls the current bet; hidden whenever calling equals moving all-in (only **All-in** is shown).
- **Bet / Raise** — enter a total amount for the street (`1.5K` and `2M` shorthand accepted) and submit.
- **Min** — bets or raises the legal minimum.
- **Pot** — pot-limit maximum in PLO4/5/6/8 and Dramaha (shows **All-in** instead when stack is smaller than the pot).
- **All-in** — commits the remaining stack; hidden in pot-limit games when the stack exceeds the pot, and hidden when no other active player has chips behind.
- **Straddle** — preflop in no-limit cash games when straddles are enabled and the seat is eligible. With a Mississippi straddle selected, pressing `S` (or the **Straddle** button) opens a picker listing every player by priority (button first … small blind last), one button per name. On large screens Straddle shares a row with Min and sits next to All-In's row; on small screens it is in the first row, [Fold | Call | Min | Straddle].

Rules the tracker enforces:
- Raise amounts are **totals for the street**: facing a $10 bet, typing 30 raises to $30.
- A **short all-in** does not reopen betting for players who already acted.
- Tournament bets must be makeable with the configured chip denominations.

## Presets
- **Preflop multipliers** (left of the chips box) fill the amount without submitting:
  - Unopened: tournament `2x 2.5x 3x 3.5x`, cash `2.5x 3x 4x 5x`.
  - Facing a raise: `2.5x 3x 3.5x 4x`.
  - Multiplier results round to the nearest multiple of the lowest chip in play (2.5x of 125 fills 325 at 25 chips, never 312.5).
- **Postflop**: `1/3`, `1/2`, `2/3`, `Pot`.
- Tap the amount to type it directly; on phones an on-screen keypad is used instead of the system keyboard. Digits, `.`, `K`, and backspace also work globally from a physical keyboard — typing `8` appends `8` without clicking the chips box. `K` cycles the suffix K → M → B → K. The decimal key is disabled while the amount already contains a `.`.
- Invalid amounts (for example 37 at 25/50 blinds, below the minimum raise, over the stack, or over the pot in pot-limit games) are rejected with no action.

## Layout
- **Phone / narrow screens**: table on top and betting controls below, with the level clock and blinds in the betting header and an on-screen numeric keypad (`7` on the bottom row, `B` removed, and `×1,000` replacing `K`). Any keypad button (`0–9`, `.`, or `×1,000`) is disabled when pressing it would put more than your stack at risk. **Full screen** hides the rest of the browser UI.
- **Large screens**: betting actions, presets, chips input, and **Straddle** / **Min** / **Pot** / **All-in** sit together in a compact action deck. When calling puts a player all-in, **Call** is hidden and only **Fold** and **All-in** are shown.
- **All-In or Fold (preflop)**: only **Fold** and **All-in** are shown; raise controls, chips box, Min, and Straddle are hidden and disabled, and shortcuts are limited to `F`, `Shift+A`, and `Ctrl+Z`.

## Voice control commands

Tap the microphone button once to turn voice control on; it stays active until you tap it off (no push-to-talk, no auto-timeout). You can use both standard single-player actions and powerful time-saving **batch / skipping commands** to advance multiple players at once. Undo any mistaken voice action instantly with `Ctrl+Z` / `Cmd+Z` or the **Undo** button.

### Multiplayer Batch & Skipping Commands (Time Savers)
- **Folds to [Seat # / Position / Name]:** e.g., *“Folds to seat 5”*, *“Folds to button”*, *“Folds to Alice”* — Automatically folds all players in turn up to that player, leaving action on them.
- **Limps to / Checks to [Seat # / Position / Name]:** e.g., *“Checks to seat 3”*, *“Limps to the cutoff”* — Checks (if free) or calls down the line until action reaches the target player.
- **Check around:** *“Check around”* or *“Check it around”* — Checks through all remaining active players to close the betting round when no one has opened.
- **Fold around:** *“Fold around”* — Folds all remaining players around to the big blind / last defender.

### Standard Action Commands
- **Fold:** *“Fold”*, *“I fold”*, *“Muck”*.
- **Check / Call:** *“Check”*, *“I check”*, *“Call”*, *“I call”*.
- **All-in:** *“All in”*, *“I'm all in”*, *“Shove”*, *“Jam”*.
- **Bet / Raise with amounts:** *“Raise to 200”*, *“Raise 200”*, *“Make it 200”*, *“Bet 150”*, *“Raise the minimum”*. Large numbers can be spoken in words (*“two hundred thousand”*), and `K`/`M`/`B` spoken suffixes work too.

### Voice Card Entry
- **Community cards:** Spoken runs work seamlessly (e.g., *“queen ten of diamonds”* → Qd Td; *“ace jack nine of spades”* → As Js 9s).
- **Hole cards:** Tap a player's microphone in the all-in panel or use hole voice dictation to dictate specific hole cards.

## Help mode
The ❓ Help toggle sits inline in the betting layout next to Voice, and the app remembers whether it is on. It shows, for the player to act:
- **effective M**: M × (players/10), where M is stack ÷ (small blind + big blind + antes over a full orbit); under a big-blind ante it is simply stack ÷ 2.5 BB, rounded to 0.1. Every player's tag shows their effective M;
- **effective stack and SPR**: the smallest stack still in the hand (highlighted on the table) and SPR = effective stack ÷ pot;
- **pot odds**, under the board next to SPR, as a ratio and a percent (e.g. 3:1 (25%)) when facing a call — the ratio is pot before the call to the amount to call, to the nearest 0.1.

Help mode is deliberately arithmetic only — it never rates made hands, draws, outs, or equity.

## Card entry
- The card picker shows all 52 cards at once — tap a card directly, with no rank-then-suit steps. Suited sub-decks (Short Deck) show only the cards in play.
- Typing works glued (`AsKd2c`) as well as spaced; several streets can be entered at once, and the next street is offered automatically at street boundaries.
- Voice card entry understands suited runs in the 12 main variants (NLH, PLO/PLO4/5/6/8, Short Deck, Pineapple, Lazy/Crazy Pineapple, Super Hold'em, Dramaha): “queen ten of diamonds” → Qd Td; “ace jack nine of spades” → As Js 9s. A different suit named mid-run stays separate (“jack ten nine of diamonds, eight of spades” → Jd Td 9d 8s), and a lone rank never guesses a suit.
- In the all-in panel, each player's 🎤 button targets that player's hole cards, and spoken hole-card entry works there too.

## Out-of-turn actions
Tap the **Out-of-Turn** badge on a seat ahead of the current player to record their intended fold, call or raise; it is applied when action reaches them.

## Keyboard shortcuts (desktop)

| Key | Action |
| --- | --- |
| `F` | Fold (press again to confirm a muck when checking is free) |
| `X` | Check / Call |
| `C` | Check / Call |
| `R` | Focus/select the chips box when empty; submit bet/raise when an amount is entered (invalid amounts are a no-op) |
| `Enter` | Submit bet/raise |
| `M` | Min |
| `S` | Straddle when available |
| `P` | Pot (pot-limit games) |
| `Shift + A` | All-in |
| `U` / `Ctrl+Z` / `Cmd+Z` | Undo (also undoes a voice action) |

## Compact Mode
**Advanced → Compact Mode** gives a condensed stack strip, pot/street header, inline card entry, keypad and the same action buttons. The header toggle returns to the full table.

## All-in runouts
- **All-In View** opens only when someone is all-in **and** all betting is complete.
- The view shows win/chop equity, winning outs and chop outs for the exposed hands.
- In cash games, choose **Run It 2x** or **Run It 3x** before the remaining streets are dealt.

## Undo
**Undo** in the toolbar (or `U` / `Ctrl+Z` / `Cmd+Z`) steps back through actions, street changes and card entries in the current hand.
