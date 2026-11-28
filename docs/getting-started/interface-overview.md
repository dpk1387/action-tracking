# Interface Overview

This page walks through the main screens you will see across the application.

## Home Screen

The home screen (`StartScreen`) is your starting point for creating, resuming, and reviewing games:

- **Primary Actions**:
  - **Start Poker** — Opens the **Choose Session Mode** modal (**Action Tracker Mode**, **GO Mode**, **Degen Variants**, and **Play Bots**).
  - **Tournament Director** — Opens the multi-table tournament clock or a switcher modal if active tournaments already exist.
- **Sign In / Sign Out**:
  - Guests see **Sign in to access cloud saved sessions**.
  - Signed-in users see **Sign out** in the top-right corner.
- **Saved Sessions Tabs**:
  - **In Progress** — Lists active Tournament Director events, any local guest session, and cloud-saved tracker or director sessions (for signed-in users).
  - **Complete Sessions** — Lists finished tracker sessions saved for review. Click **View History** on any session to open its summary and hands.
  - **Bot Sessions** — Lists in-progress and completed **Play Bots** games, along with win/loss outcomes and bot stats.
  - **Hand Histories** — Archives hand logs from saved in-progress and completed sessions so you can inspect or export them anytime.

## Action Tracker Table View
 
When you start **Action Tracker Mode** or a **Degen Variant**, the main table screen includes:

- **Top Toolbar**:
  - **Undo** — Reverts the most recent action or card entry.
  - **Header Level & Blinds Clock** — In tournaments, displays the current Level number, active blinds, and timer countdown together.
  - **Rebuy / Cash out** (Cash) or **Pause / Resume timer** (Tournaments) — Quick access to player stack changes or the level clock.
  - **Hand history** — Opens the full hand-by-hand log for the current session.
  - **Settings** — Opens **Display Settings** (session name, show/hide amounts, show/hide positions, Chips vs Big Blinds, 2-color vs 4-color deck, and All Action vs Last Action Only). Stacks row is hidden by default.
  - **Full screen** — Toggles immersive view:
    - **Mobile Vertical**: Stacks the table view neatly on top and the betting layout on the bottom to eliminate scrolling. Embeds the blinds and level clock directly into the betting layout header.
    - **Desktop Wide Screens**: Places the action layout beside the table with **All In** on its own full-width row, preflop sizing shortcuts left of the chips box, and an automated single-row **Fold / All In** layout when facing an all-in to call.
  - **Advanced** dropdown — Opens table switches (**GO Mode**, **Compact Mode**), **Share & TV**, **Variant & side games**, **Temp Game**, **Add player**, **Bomb pot**, tournament controls (**Late reg**, **Re-entry**, **Rebuy / Add-on**, **Structure setup**, simultaneous eliminations tiebreaker, clock controls, level adjustments), **End hand**, and **End session**.
- **Poker Table & Stacks**:
  - Displays the session title, game variant, dealer button (`D`), player seats, positions, current stacks, pot size, street actions, and community cards (with smooth staggered drop-in dealing animations).
  - **Stack Display Rounding**: Player chip counts format cleanly without trailing zeroes (`< 1,000` exact, `1K–99.9K` with 1 decimal, `100K–999K` whole numbers, `1M–9.9M` with 1 decimal, `10M+` whole numbers, avoiding awkward `1000K` or `1000M` labels).
  - Clicking empty hole-card slots or community card slots opens the visual rank-and-suit card picker.
  - Starting hand range chart is streamlined and displayed exclusively on desktop viewports.
- **Action Recorder**:
  - Appears when a player is on the clock with betting controls (**Fold**, **Check**, **Call**, **Min**, **Raise**, **All In**, and **Straddle**), preflop multiplier shortcuts (`2x`, `2.5x`, `3x`, `3.5x`, `4x`, `5x`) that pre-fill the chips box, and touch-friendly number pads on mobile.

## Compact Mode

Switch to **Compact Mode** from **Advanced → Compact Mode** for a condensed layout optimized for smaller screens or fast one-handed tracking:

- Shows a compact player stack strip, current pot and street header, inline community card slots, and a touch-friendly **BetKeypad** (`0–9`, `.`, `K`, `M`, `⌫`) alongside quick action buttons and keyboard shortcuts.
- Return to the full table view anytime via **Full view** or the menu.

## GO Mode View

In **GO Mode**, the interface turns into a single-device pass-and-play table:

- **Hold-to-open Handoff Screen** — Protects the next player's turn until they press and hold (`0.5` seconds) to unlock.
- **Active Turn Screen** — Shows the pot, community board (with Bots Mode drop-in animation), optional rounded opponent stacks, and clean, regular-weight action buttons displaying amounts without parentheses.
- **Hold to Show Cards** — Hole cards stay face down unless pressing and holding **Hold to Show** (or holding `S` on desktop keyboards). Cards hide immediately upon release or window blur.
- **Advanced Menu** — Top header **Advanced** button provides access to timer nudges (`<< 1m` / `>> 1m` or `1 hand`), **Switch Mode**, and **Structure Setup**.
- See [Playing a Hand in GO Mode](../go-mode/playing-a-hand.md) for the full turn flow.

## Tournament Director Clock & Control Dock

In **Tournament Director** mode:

- **Main Clock Display** — Shows the current level, countdown timer, blinds and antes, next level preview, players remaining, prize pool, average stack, break countdowns, and payouts.
- **Director Control Dock** — Provides quick controls to pause/resume the clock, process late registrations, record busts or adjust field count, process re-entries or rebuys, toggle **Hand for Hand**, open **Structure Setup**, reveal advanced clock/level tools (**Rewind 1m**, **Forward 1m**, **Set Level**, **Next Level** / **Pre-Plan Lvl**), and manage concurrent tournaments.

## Live Broadcast View (`TV View`)

Both Action Tracker sessions (via **Advanced → Share & TV**) and Tournament Director events provide a shareable session code and **TV View** link:

- **TV View (`/tv`)** — A clean, broadcast-style display meant for a second monitor, projector, or television (shows the tournament clock or live table state, cards, pots, and player badges without organizer controls).
