# Managing Hands

Hole cards, boards, side pots, showdowns and manual awards.

## Cards
- **Hole cards**: click a seat's card slots at any time to open the card picker. All 52 cards are shown at once — tap one directly (no rank-then-suit steps). Glued typing (`AsKd2c`), entering several streets at once, and voice card entry (including suited runs such as “queen ten of diamonds”) also work; see [Recording Actions](recording-actions.md#card-entry). Cards already on the table cannot be picked twice.
- **Board**: when a betting round ends with two or more players active, enter the next street: 3 cards on the flop, then 1 for the turn and river (more for Ocean, Red River and 3-2-1).
- **Showdown**: enter cards for any remaining player who has not shown yet; the tracker evaluates the result.
- **All-in hands**: **All-In View** opens once all betting is complete, not while players are still deciding.

## Showdowns and winners
- **Showdowns and winners**: When every remaining player's cards and the full board are known, the tracker picks the winner automatically, splits chops, evaluates PLO8 high and qualifying low, highlights the winning five cards and pays main and side pots.
- **Hand Replayer**: Replay hands display hole cards sorted in descending rank (`A` down to `2`) and suit order (`♠, ♥, ♦, ♣`), with `$` currency symbols shown only in cash games.
- **Side pots** are built automatically from uneven all-in stacks, and each pot lists the seats eligible for it.
- If a player mucks and you never saw their cards, use **Muck** on that seat or award the pot manually from the **Award Pot** controls.

## Run It 2x / Run It 3x
Cash-game all-ins before the river can run it once, twice or three times. Each board is dealt and paid separately (`Board 1`, `Board 2`, `Board 3`), and hand history views/exports (`.txt`, CSV, Excel, Sheets) include per-board winners, hand descriptions, and the net chop summary. Disabled in tournaments and in red river.

## Pineapple discards
- **Pineapple**: discards happen before the flop; all-in equity asks for 2 hole cards per player.
- **Crazy Pineapple**: after the flop betting round, the discard prompt asks which card each remaining player throws away (the starting grid appears on flop/turn/river all-ins).
- **Lazy Pineapple**: discards happen on the river before showdown.

## Bomb pots
- **Advanced → Bomb pot** — run a bomb pot this hand or next, with 1–3 boards and a custom ante. Bomb Pot is the only remaining degen “temp game”; the old Temp Game scheduling option was removed.
- In All-In or Fold games, after every hand a modal asks who is rebuying (a rebuy adds one starting stack) and who is ratholing back down to exactly the starting stack; **All busts rebuy** covers everyone who busted. See [Supported Variants](../degen-variants/supported-variants.md#all-in-or-fold).

## Ending a hand or moving levels
- **Advanced → End hand** settles the current pot manually or starts the next hand.
- In tournaments: pause/resume, nudge the clock, **Next level**, **Pre-plan next** at the end of the schedule, **Set level**, or open **Structure setup**.

## Ending a session & verifying chips
- **Verify total** in the toolbar compares active player stacks, pending buy-ins, and any un-awarded pot against total cash buy-ins/rebuys/cash-outs (or tournament entries, re-entries, rebuys, and add-ons), with an optional manual chip count field and inline stack editing if any stack count is off.
- **Advanced → End session** (in cash games, **End session** opens the settle-up screen first):
  - **Settle up** — bought-in (initial buy-ins + rebuys) vs cashed-out per player from the cash ledger, plus the list of payments that square everyone up. The ledger persists with the session, so totals should balance to zero; see [Session Management](session-management.md).
  - **Save for later** — archive the session (cloud too when signed in); the tournament clock freezes while away.
  - **Discard session** — end without keeping it active.
  - **Continue playing** — back to the table.
