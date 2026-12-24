# Tournament Setup

**Structure setup → Tournament** configures a single-table tournament (2–10 seats): levels, chips, pacing, re-entries or rebuys, bounties and an optional action clock.

> For a multi-table clock without hand tracking, see [Tournament Director Setup](../tournament-director/tournament-setup.md).

1. Under **Live Table Host** on the home screen, select **Action Tracker**.
2. Select **Tournament**.
3. Optional: **Saved structures** (top right) loads, imports or exports a `.json` preset.

## 1. Players and buy-in
- **Seats (2–10)**: each seat card has an **Occupied / Empty** toggle for late registration; at least two occupied seats are needed to start.
- **Stack unit**: **Chips** or **BB**. Blank stacks default to 200 × smallest chip (100 BB in BB mode).
- **Quick presets**: 25 / 50 / 100 / 150 / 200 BB, or a custom value with **Apply to all**.
- **Starting button**: **Random** or a seat.
- **Buy-in**: entry amount (default 50).
- **Format**:
  - **Freezeout** — no re-entries or rebuys.
  - **Re-Entry** — busted players may re-enter up to **Max re-entries** (0 = unlimited) while late registration is open.
  - **Rebuy** — **Rebuy cost**, **Rebuy chips**, optional **Add-on**, and **Rebuy rules** (cutoff level, max stack to rebuy, max rebuys per player).
  - **Bounty / Mystery Bounty** — per-knockout bounty, or mystery envelopes.
- **Late registration**: on/off, **Allowed until end of Level X** (default 3).

## 2. Structure and pacing
- **Chip denominations**: the chips in play; used to build valid levels and validate bets.
- **Level timing**: **Minutes** (default 15, minimum 3), **Hands** (default 15, minimum 2), or **Orbits** (default 2).
- **Speed presets**: **Turbo (12 levels)**, **Balanced (16)**, **Deep (20)**. These preset schedules are the shipped default structures; picking one fills the schedule with those exact levels. Presets are built for chip bases 1, 5, 25, 100, and 500 (the smallest chip in play), so the same structure is available at any chip scale. The 100-chip-base Balanced preset includes a 500 → 1,000 chip color-up between levels 12 and 13.
- **×1,000**: multiplies blinds, antes, and chip stacks by 1,000 for display and entry, shown as K/M instead of long zero strings. BB-denominated stacks are unaffected.
- Set a desired total duration and break interval, or generate from the preset directly.

## 3. Blinds, antes and schedule
- **Ante structure**: none, traditional, big blind ante (with optional short-handed and early-level rules), big blind half ante, or button ante.
- **Short deck** is the exception: it uses only the Short Deck ante structure. The schedule replaces Small Blind / Big Blind with **Ante** (per-player ante) and **Button Ante** (button's total commitment), with no ante-structure selector or top ante box.
- **Blind schedule editor**: edit small blind, big blind, ante (or Ante / Button Ante in Short Deck), or duration per level; drag to reorder; add levels or breaks; add color-up / chip-race rows (retired chip and replacement). **Saved structures** also cover cash games: a cash structure saves the name, blinds/antes/straddle settings, variant, and player roster (names, stacks, usual buy-ins).
- In **GO Mode**, scheduled breaks and color-ups are skipped so play keeps moving.

## 4. Advanced (clock and eliminations)
- **Simultaneous eliminations**: **Equal Rank** (same finish, split tied payouts) or **Rank by Stack** (larger starting stack finishes higher).
- **Action clock**: off, or **Call the clock** (default 30s), or **Time banks** with one duration for all streets or split preflop/postflop (and per-street if wanted), plus time-bank chips (default 3 banks, +30s each) and scheduled add-ons.
- **Expiry**: a player who times out checks when facing no bet and folds when facing a bet.
- The level clock freezes when you save the session.

## Start
**Save & Start Game** deals level 1, hand 1. Levels, pre-planned levels and the structure can all be edited later from **Advanced**.
