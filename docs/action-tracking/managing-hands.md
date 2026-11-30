# Managing Hands

Learn how hole cards, community boards, side pots, showdowns, multiple runouts, and manual hand awards work in Action Tracker Mode.

## Entering Hole Cards & Community Cards

- **Hole Cards**: Click any player's card slots on the table at any time during the hand to open the **Card Picker**. Select cards by rank and suit (already-used cards on the table are locked so duplicates cannot be selected).
- **Community Board**: When a betting round completes and at least two players remain active, the tracker prompts you to enter the next street's cards (**Flop** = 3 cards, **Turn** = 1 card, **River** = 1 card, or **Ocean** / extra cards in applicable variants). Community cards appear with a smooth staggered drop-in animation matching Bots Mode.
- **Showdown Card Entry**: If a hand reaches showdown and some active players do not yet have hole cards entered, enter their cards to let the tracker evaluate the winning hand(s) automatically.
- **All-In View Transition**: In all-in hands, the app switches into **All-In View** only once all betting action is completed/frozen. If players are still acting, the standard table view remains visible.

## Showdowns & Automatic Winners

- **Automatic Evaluation**: Whenever all remaining non-folded players have hole cards entered and the final board is complete, the tracker automatically determines the winning hand(s), splits ties (chops) accurately, handles Omaha Hi/Lo (`PLO8`) high and qualifying 8-or-better low halves, highlights the best 5-card winning hand cards, and awards every main pot and side pot.
- **Side Pots**: When players go all-in with uneven stack sizes, the tracker automatically builds separate main and side pots and displays which seats are eligible for each pot.
- **Showdown Without All Hole Cards**: If a player mucks at showdown and you do not know their cards, click **Muck / Fold** on that seat or manually select the winner in the **Award Pot** controls.

## Run It 2x / Run It 3x (Cash Games)

When a standard cash-game hand goes all-in before the river (excluding single-hand Red River or variants that disable multi-board runouts):

- Choose **Run It Once**, **Run It 2x**, or **Run It 3x**.
- When running it multiple times, each board is dealt and evaluated separately, splitting each eligible pot across the boards (`Board 1`, `Board 2`, and `Board 3` when applicable).

## Pineapple Discard Step (Crazy Pineapple)

When playing **Crazy Pineapple** in Action Tracker Mode with 3 hole cards entered for remaining players:

- After the flop betting round finishes, the **Discard** prompt appears before the turn is dealt so you can select which 1 card each remaining player discarded, reducing their hand to 2 hole cards for the rest of the hand.
- *(Note: Standard **Pineapple** preflop discards and **Lazy Pineapple** river discards are enforced automatically in **GO Mode**.)*

## Bomb Pots & Temporary Games Mid-Session

- **Bomb Pot (`Advanced → Bomb pot`)**: In cash games, trigger an immediate or next-hand Bomb Pot with `1`, `2`, or `3` boards (defaults to **PLO6 Double Board**) and a custom per-player ante.
- **Temporary Game (`Advanced → Temp Game`)**: Schedule temporary variant or limit changes (**No Limit**, **Pot Limit**, or **Fixed Limit**) for **This Hand**, **Next Hand**, **Every N Hands**, or **Specific Hands**, and revert to your base game whenever needed. See [Variant Settings & Side Games](../degen-variants/variant-settings.md) for details.

## Ending a Hand or Advancing Levels Early

- **End hand (`Advanced → End hand`)**: Opens the End Hand dialog if you need to settle the current pot manually (for example, awarding pots directly to selected winners without finishing card entry) or start the next hand immediately.
- **Tournament Level & Clock Controls (`Advanced`)**: In tournaments, you can pause/resume the countdown, nudge the timer (`-1m` / `+1m` or `-1 hand` / `+1 hand`), advance to **Next level**, **Pre-plan next** level when reaching the end of your schedule, jump with **Set level**, or open **Structure setup**.

## Ending a Session

Open **Advanced → End session** at any time:

- **Save for later**: Archives the in-progress session so you can resume later from the home screen (or saves cloud state when signed in). The level timer is frozen so no tournament time elapses while away, and starting a new tracking session preserves prior saved sessions.
- **Discard session**: Ends the session without keeping it active.
- **Continue playing**: Returns to the table without ending the session.
