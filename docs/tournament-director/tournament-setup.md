# Tournament Director Setup

Setup has four tabs: **Players**, **Payouts**, **Structure**, **Format**. Each tab shows validation; **Start Tournament** stays disabled until the setup is valid.

## Players
- Tournament name (or auto-generated), field size and the player cards.
- Each card: name, status (active / declined), and **Rebuy**, **Add-on**, **Bounty** controls once running.
- **Automate players** enables automatic seat filling; **Add player** appends one.

Running events also show the level clock, player count, and buttons to pause/resume, advance the level, or open a **TV View**.

## Payouts
- **Paid places**: by number of entries or % of the field.
- **Payout curve**: continuous linear steepness slider from **Balanced / Equal** (0%, all paid spots pay the same) through **Standard** (50%, WSOP-style) to **Top-Heavy / Winner-Heavy** (100%, almost all to 1st).
- A payout table is generated automatically and can be edited per place, with a **Reset** to regenerate.

## Structure
- **Chip denominations** (defaults 5 / 25 / 100 / 500 / 1000) and starting stack.
- **Level types**:
  - **Minutes** (default 20, minimum 2).
  - **Hands** (default 20, minimum 2).
  - **Orbits** (default 2).
- **Speed**: Turbo (12 levels), Balanced (16, default) and Deep (20). These preset schedules are the shipped default structures; choosing one fills the schedule with exactly those levels.
- **Blind schedule**: edit small blind, big blind, ante or duration per level, drag to reorder, add levels, add breaks, or add color-up / chip-race rows.
- **Auto-generate levels**: starting chip, level-time unit, end at level/breaker, then **Generate**; a break can be inserted every N levels.

## Format
- **Run type**: Freezeout, Re-Entry (with max re-entries, 0 = unlimited), Rebuy, Bounty, Mystery Bounty.
- **Rebuy**: rebuy cost, rebuy chips, add-on (cost, chips, one per player).
- **Rebuy rules**: cutoff level, only if stack is at or below, max rebuys per player.
- **Late registration**: ± toggle and the level it closes at.
- **Bounty**: fixed bounty per player, or mystery with a chip amount and count.

## Starting
**Start Tournament** creates the event and starts the clock. If other tournaments are running it asks whether to pause them; starting an already-paused tournament asks whether to resume. The clock keeps running in the background and resumes with the app.
