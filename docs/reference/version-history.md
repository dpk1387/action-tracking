# Version History

Release notes summarizing major updates to Poker Action Tracker & Tournament Director.

## 1.9.0 — 2026-11-28 — Mobile Full-Screen Layout, Preflop Shortcuts, Streamlined GO Mode, and Dealing Animations

- **Added Mobile Vertical Full-Screen Layout**
  - Zero-scroll vertical hierarchy for mobile devices: poker table on top and touch-optimized betting controls on the bottom.
  - Clear top-to-bottom betting flow: Player to Act header, player name, call/check condition, Action Row (`Fold`, `Call`, `Min`), Bet Row (`Chips input`, `Raise`, `All In`), and two-row touch keypad.
  - Embedded tournament level clock (displaying level number, active blinds, and countdown timer) directly in the mobile betting header.
- **Added Preflop Sizing Shortcuts**
  - Integrated quick preflop sizing buttons to the left of the chips text box that pre-fill the chips box without prematurely submitting the action.
  - Sizing presets tuned for unopened/straddled pots (`2x`, `2.5x`, `3x`, `3.5x` in tournaments; `2.5x`, `3x`, `4x`, `5x` in cash) and pots facing a raise (`2.5x`, `3x`, `3.5x`, `4x`).
- **Enhanced Desktop & Large-Screen Betting Layout**
  - Desktop wide-screen view positions **All In** on its own full-width row below Raise. When a straddle is available, **Straddle** takes the `Min` spot and **Min** shares the row with **All In**.
  - Facing an all-in to call automatically simplifies the action bar to a single row containing only **Fold** and **All In**.
- **Streamlined GO Mode (Deckless Pass & Play)**
  - Simplified per-player display settings to an inline single-row **Show Stack In** toggle (`Chips` ↔ `Big Blinds`) and **Deck Colors**.
  - Replaced peek timers and PIN locks with a strict, privacy-first **Hold to Show** model: cards stay face down unless pressing and holding the button (or holding `S` on desktop keyboards), hiding instantly on release, window blur, or screen sleep.
  - Cleaned Fold and All In button styling: non-bold typography and amounts rendered without parentheses (e.g. `All In $500` / `Pot $500`).
  - Moved timer nudges (`<< 1m` / `>> 1m` or `1 hand`), `Switch Mode`, and `Structure` into a collapsible header **Advanced** menu.
- **Unified Board Dealing Animation**
  - Applied the smooth, staggered drop-in board dealing animation (`lcDealIn`) from Bots Mode across both Action Tracking (`PokerTable`, `AllInView`) and GO Mode.
- **Improved All-In View & Outs**
  - The tracker automatically switches to **All-In View** strictly when there is an all-in and all betting action is complete; hands with active action remain on the table view.
  - Cleaned outs display to show winning outs and chop outs while removing dirty outs.
- **Tournament Simultaneous Eliminations Tiebreaker**
  - Added a configurable **Simultaneous Eliminations** setting in tournament setup under Advanced: **Equal Rank** (tied bustouts receive the same finishing rank) vs **Rank by Stack** (the player with more chips at the start of the hand finishes higher).
- **Session Preservation & Timer Freeze**
  - When saving an in-progress session, the tournament level timer freezes completely until resumed so no tournament time elapses while away.
  - Starting a new action tracking session preserves all previous session records and hand histories.
- **Stack Formatting & Rounding Standards**
  - Standardized player tag stack formatting without terminating zeroes (`K`, `M`, `B` formatting with single decimal under 100K/10M/10B and no decimals above; no 1000K/1000M rollovers).
  - Stacks row is now hidden by default in Action Tracking.
- **Bots Mode Bet Sizing Precision**
  - Multiplier and percentage bets in live Bots Mode pre-round before applying to guarantee total table chip sums remain perfectly conserved.

## 1.8.0 — 2026-11-17 — GO Mode and Degen Variants

- **Added GO Mode (Deckless Pass & Play)**
  - Pass-and-play on a single shared device with auto-dealt hole cards, hold-to-open turn transitions, card reveal controls, optional 3-digit Hole Card PINs, idle auto-lock, and opponent **Stack Approximation** rounding.
  - Expanded support across 10 poker variants (`NLH`, `PLO4`, `PLO5`, `PLO6`, `PLO8`, `Short Deck (6+)`, `Pineapple`, `Crazy Pineapple`, `Lazy Pineapple`, and `Super Hold'em`).
- **Added Degen Variants (NLH)**
  - Added special No-Limit Hold'em house-game variants including **2nd Best**, **3-2-1**, **Ocean**, **Naked Hold 'Em** (Showtime), **Pirate Poker**, **Mandatory 3-Bet**, **Mandatory Raise**, **Red River**, **Win the Button**, **Deuces Wild**, **Bomb Pot**, and **Double Board Bomb Pot**.
- **Improved Card Entry**
  - Visual rank-and-suit keypads prevent duplicate cards and support multi-card variants and extra community streets.
- **Improved All-In & Showdown Handling**
  - Clearer win/chop percentages, dirty outs, winning-card highlights, and a dedicated **All-In View** showing players, boards, pots, and payouts.
- **Added Firebase Account Support**
  - Supports Google sign-in, email/password accounts, password resets, sign-out, and cloud-synced saved sessions.
- **Added Completed-Session & Hand-History Archiving**
  - Dedicated home screen tabs for **In Progress**, **Complete Sessions**, **Bot Sessions**, and **Hand Histories**, plus `.txt` (PokerStars), `.csv`, and Google Sheets exports.
- **Expanded Tournament Setup & Display Settings**
  - Blind schedule generator (**Turbo**, **Balanced**, **Deep**), color-up breaks, steepness-based payout generator with bracketed ranges, saved `.json` presets, session naming, Big Blind stack units, 4-color decks, position/amount toggles, and **All Action / Last Action Only** display modes.

## 1.7.0 — 2026-11-05 — Tracker Features and Tournament Improvements

- Added **Compact Mode** for mobile-friendly tracking, inline card entry, and desktop keyboard shortcuts.
- Added **Temporary Game (`Temp Game`)** scheduling in cash games with interval/hand triggers, overlap checks, and one-click revert.
- Added **Big Blinds (`BB`)** display option for stacks and betting amounts.
- Added **Google Sheets** hand-history export.
- Added support for **multiple active tournaments** in Tournament Director, plus deferred ITM roster entry, configurable rebuy rules, searchable bust selection, and **color-up breaks** with chip races.
- Refined multi-board all-in runouts, winner/equity displays, typography, and number formatting.

## 1.6.0 — 2026-10-25 — Director Mode Support and Ante Structures

- Added saving and resuming for **Tournament Director** sessions.
- Improved Mystery Bounty envelope generation and payout configuration.
- Updated preflop minimum-raise calculations for live multi-blind games.
- Added **Run It 2x** and **Run It 3x** for eligible cash-game all-ins.
- Redesigned All-In, **TV View**, and **Spectator View** layouts.

## 1.5.0-beta — 2026-10-23 — Director Mode and Blind Structure Improvements

- Added initial Tournament Director support and session filtering.
- Added **Button Ante** and **Big Blind Half Ante** structures, plus triple-board (`3`-board) handling.

## 1.4.0-beta — 2026-10-20 — Tournament Management and Variant Support

- Added director management tools, variant/side-game configuration, and Mystery Bounty tracking.

## 1.3.0-beta — 2026-10-12 — Poker Logic and Betting Refinement

- Refined betting-state checks, chip racing calculations, and table styling.

## 1.2.0-beta — 2026-10-12 — All-In Animation and Game-State Fixes

- Fixed all-in card animations and resolved table state edge cases.

## 1.1.0-beta — 2026-10-12 — UI and Default-State Refinements

- Updated readability, layout styling, and stack display defaults.

## 1.0.0 — 2026-10-12 — Initial Stable Release

- Launched the initial browser-based poker action tracker core and table interface.
