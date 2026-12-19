# Managing Players

Seats, chips, late registration, re-entries, rebuys and bustouts during a session.

## Cash games
**Rebuy / Cash out** in the toolbar:
- **Rebuy / Top up** — add chips to an active player or give a busted player a fresh stack; 100 BB and match-big-stack shortcuts are offered. Applied immediately between hands.
- **Cash out** — removes the player and records their final stack. Cashouts always take the full stack (no ratholing) — except in All-In or Fold, where after each hand you rathole back down to exactly the starting stack (not more, not less); see [Supported Variants](../degen-variants/supported-variants.md#all-in-or-fold).

**Advanced → Add player**: name, starting stack (default 100 × BB) and **Seat left of**; joins on the next hand. Up to 10 players.

## Tournaments
All under **Advanced**, and disabled once the eligibility window closes.

- **Late reg** — fill an empty seat or add one (up to 10) while late registration is open and the cutoff level has not passed. Default stack is the tournament starting stack.
- **Re-entry** — restore an eliminated player with a fresh stack while late registration is open and they still have re-entries left (0 = unlimited).
- **Rebuy / Add-on** — rebuys are shown per player and blocked by the configured rules: cutoff level passed, stack above the rebuy cap, or rebuy limit reached. Add-ons are one-time when enabled.

## Bust recovery & receipts
When a hand leaves one player with chips and everyone else busted:
- **Freezeout / Bounty / Mystery Bounty**: the tournament ends immediately with the summary screen (no re-entry or continuation is offered).
- **Cash, Re-Entry or Rebuy tournaments still open**: the **Bust Recovery** dialog lets busted players **Rebuy / Re-enter**, keep playing, or end the session.
- **Bust & Re-entry Receipts**: both the **Bust Recovery** and **Re-entry** dialogs show an itemized receipt per busted player (finish place, buy-in, re-entries/rebuys/add-ons, bounties earned, prize, total invested/returned, and net profit/loss) with a **Copy** button.
