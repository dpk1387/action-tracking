# Cash Game Setup

**Structure setup → Cash** configures seats, variants, blinds, antes, straddles, bomb pots and starting stacks.

1. **Start Poker → Action Tracker Mode**.
2. Select **Cash** at the top of **Structure setup**.
3. Optionally name the session.

## Variant, currency and button
- **Variant**: NLH, PLO, PLO5, PLO6, PLO8, Short Deck, Pineapple, Crazy Pineapple, Lazy Pineapple, Super Hold'em.
  - Betting limit defaults per variant: Omaha games are Pot Limit, everything else No Limit. Fixed Limit is available through a saved structure.
- All-In or Fold variants (NLH AoF, PLO AoF) are cash only; see [Supported Variants](../degen-variants/supported-variants.md).
- **Currency**: symbol shown on cash amounts (default `$`).
- **Button**: **Random** or a chosen starting seat.

## Players and stacks
- **Table size**: 2–10 seats; remove a seat with its trash icon.
- **Stack unit**: **Chips** or **BB**; switching converts entered values using the current big blind (blank stacks stay blank).
- **Quick presets**: 25 / 50 / 100 / 150 / 200 BB, or a custom value with **Apply to all**. These presets are removed for All-In or Fold, where you set the one starting/rebuy stack yourself.
- **×1,000**: multiplies blinds, antes, straddles, and chip stacks by 1,000 for display and entry, shown as K/M instead of long zero strings. BB-denominated stacks are unaffected (they scale with the blinds).
- **Player profiles**: each player has a profile of name, usual buy-in, and notes. Typing a known name auto-fills the usual buy-in and notes; cash setup shows a notes box per player. Each player also gets an automatic cosmetic color dot (hashed from the name; not editable).
- Blank names default to `Player 1`, `Player 2`, …; blank stacks default to 100 × BB.

## Blinds and antes
Standard cash defaults to `$1 / $2`.

| Option | How it works |
| --- | --- |
| **No ante** | Only the small and big blind post. |
| **Traditional ante** | Every active player posts the ante each hand. |
| **Big blind ante (BBA)** | The big blind posts 1 BB for the table; optional 0.5 BB short-handed rule and a no-ante window for the first levels. |
| **Big blind half ante** | The big blind posts 0.5 BB. |
| **Button ante** | The button posts 1 BB. |
| **3 blinds / 4 blinds** | Adds live third (and fourth) blinds left of the big blind. |

### Short deck (6+)
Short deck uses the ante structure only; there are no small/big blinds in play.

- The blind schedule's **small blind** column is the **per-player ante**.
- The **big blind** column is the **button's total commitment** (ante plus the extra the button posts).
- Big blind antes are ignored for short deck, and the setup screen has no ante type or ante amount to choose: the schedule drives everything.

## Straddles and bomb pots
For non-bomb-pot cash games (not short deck, not All-In or Fold):
- **Straddle type** — **No straddle**, **Straddle (UTG)**, or **Mississippi**. The straddle posts 2 BB before cards are dealt. UTG straddle is posted by the player left of the big blind. In a Mississippi straddle the button has priority, then counter-clockwise (CO, HJ, …); preflop action starts left of the straddler and moves clockwise with the straddler acting last, keeping their check/raise option, and postflop order returns to normal.
- **Allow re-straddle** — consecutive re-straddles; disabled when the straddle type is **No straddle**.
- **Every hand is a bomb pot** — every hand skips preflop and deals straight to the flop after each player posts the bomb ante (default 5 × BB). One-off bomb pots are also under **Advanced → Bomb pot**; Bomb Pot is the only remaining degen "temp game".

All-In or Fold setup has no ante or straddle controls: blinds default to 1/2, and the starting stack defaults to 8 BB (NLH AoF) or 4 BB (PLO AoF), both changeable.

## Saved structures
**Saved structures** can load, import, or export a setup. Tournaments save the blind schedule as before; a **cash** structure also saves the name, blinds/antes/straddle settings, variant, and the player roster (names, stacks, and usual buy-ins).

## Start
**Save & Start Game**. Editing the structure mid-session from **Advanced → Structure setup** applies from the next hand.

## Related
- [Recording Actions](recording-actions.md)
- [Managing Players](managing-players.md)
- [Variant Settings & Side Games](../degen-variants/variant-settings.md)
