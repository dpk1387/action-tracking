# Recording Actions

The action recorder validates minimum raises, chip denominations, pot-limit and fixed-limit rules, and records out-of-turn actions.

## Betting controls
- **Fold** — folds; if checking is free it first asks **Confirm muck?**.
- **Check / Call** — checks, or calls the current bet; shows **All-in** when the player has less than the amount to call.
- **Bet / Raise** — enter a total amount for the street (`1.5K` and `2M` shorthand accepted) and submit.
- **Min** — bets or raises the legal minimum.
- **Pot** — pot-limit maximum (or all-in if the stack is smaller).
- **All-in** — commits the remaining stack; hidden when no other active player has chips behind.
- **Straddle** — preflop in no-limit cash games when straddles are enabled and the seat is eligible.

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
- Tap the amount to type it directly; on phones an on-screen keypad is used instead of the system keyboard.

## Layout
- **Phone / narrow screens**: table on top, betting controls below, with the level clock and blinds in the betting header so nothing needs scrolling. **Full screen** hides the rest of the browser UI.
- **Desktop**: controls sit beside the table; **All In** takes a full-width row and preflop shortcuts sit left of the chips box. When calling puts a player all-in, only **Fold** and **All In** are shown.

## Out-of-turn actions
Tap the **Out-of-Turn** badge on a seat ahead of the current player to record their intended fold, call or raise; it is applied when action reaches them.

## Keyboard shortcuts (desktop)

| Key | Action |
| --- | --- |
| `F` | Fold (press again to confirm a muck when checking is free) |
| `X` | Check / Call |
| `C` | Check / Call |
| `R` | Focus the bet box, or submit when an amount is entered |
| `M` | Min |
| `S` | Straddle when available |
| `P` | Pot (pot-limit games) |
| `Shift + A` | All-in |
| `U` / `Ctrl+Z` / `Cmd+Z` | Undo |

## Compact Mode
**Advanced → Compact Mode** gives a condensed stack strip, pot/street header, inline card entry, keypad and the same action buttons. The header toggle returns to the full table.

## All-in runouts
- **All-In View** opens only when someone is all-in **and** all betting is complete.
- The view shows win/chop equity, winning outs and chop outs for the exposed hands.
- In cash games, choose **Run It 2x** or **Run It 3x** before the remaining streets are dealt.

## Undo
**Undo** in the toolbar (or `U` / `Ctrl+Z` / `Cmd+Z`) steps back through actions, street changes and card entries in the current hand.
