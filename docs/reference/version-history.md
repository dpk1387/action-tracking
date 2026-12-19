# Version History

## 1.13.0 — 2026-12-19 — Bots Realism & Variants, Run It 2x/3x in GO Mode, Verify Total & Receipts
- **Play Bots**:
  - Added **Pot-Limit Omaha 5 (PLO5)** (5 hole cards, pot-limit) and **Short Deck (6+)** (36-card deck, Ante + BTN ante, flush over full house) alongside NLH and PLO4.
  - Real **Pot Limit** enforcement in PLO/PLO5 (**Pot** button raises exact pot and only shows **All in** when stack is smaller than pot).
  - Wider Easy → Medium → Hard → Pro skill separation, preflop charts and postflop range narrowing (NLH & PLO), exploitative Pro adjustments, and stack-commitment shove snapping (eliminating awkward 45–80% stack bets that leave a tiny sliver behind).
  - **Live Mode** realism: timing tells and tanking, archetype-appropriate tilt and table cues, occasional uncontested card flashes, and bounded per-seat difficulty mixes.
  - Highlights the exact **5 cards** forming the winning hand at showdown; keeps the full pot displayed on uncontested fold wins instead of switching to profit.
  - **End session** offers **Save as in-progress & exit** to resume later alongside completing the session; default session titles format as `{Variant} {Table Size} {Difficulty} - {Rank}` (e.g. `NLH 6-max Medium - 1st/6`).
  - Flattened bot profile stat rows for Firestore and restricted cloud pushes to profiles with real played hands, eliminating console error floods.
- **GO Mode**:
  - Added **Run it 1× / 2× / 3×** on cash-game all-ins (disabled in tournaments).
  - Private turn-by-turn handoffs before each player's **Pineapple / Crazy Pineapple** discard modal so hole cards are never exposed together on the flop.
  - **Freezeout** tournaments end automatically after the final bust without offering re-entries or continuation.
- **Action Tracking**:
  - **Verify total** modal reconciles active stacks + pending + active pot against buy-ins/rebuys/add-ons/cash-outs, accepts a manual chip count, and lets you enter corrected stacks directly if a count is wrong.
  - **Re-entry / Bust Receipt** card with finish place, entries/rebuys/add-ons, bounties, prize, and net profit/loss (with copy-to-clipboard) in Bust Recovery and Re-entry dialogs.
  - **Run It 2× / 3×** board summaries (`Board 1/2/3`, per-board winners, hand descriptions, and net chop) in PokerStars `.txt`, CSV/Excel/Sheets exports, and hand history cards.
  - Enforced real **Pot Limit** across PLO4, PLO5, PLO6, PLO8, and Dramaha (`PLO AoF` remains Fold/All-In); hid redundant **Call** when Call equals **All in**.
  - Fixed Pineapple all-in card entry (`2` hole cards requested before preflop discard, starting grid shown for NLH, Short Deck, Pineapple, and Crazy Pineapple post-preflop).
- **Short Deck & Blind Structures**:
  - Structure setup replaces Small Blind / Big Blind with **Ante** and **Button Ante** (removing the ante-structure selector and top ante box); table tags show **Ante** / **BTN** while SB acts first preflop; fixed `A-6-7-8-9` low straight evaluation and exact 12/16/20-level default schedules.

## 1.12.0 — 2026-12-15 — AoF, Mississippi Straddle, Voice & Card Entry, Exports, Saved Cash Structures
- **All-In or Fold**: NLH AoF and PLO AoF degen variants (cash only; Fold/All-In only, `F` / `Shift+A` / `Ctrl+Z`, post-hand rebuy/rathole modal, **All busts rebuy**); Bomb Pot is now the only degen temp game.
- **Straddles**: Mississippi straddle (button priority, straddler acts last preflop) alongside UTG; straddle settings order and Straddle button placement updated.
- **Voice control**: toggle mic with whole-utterance grammar (fold/check/call/all-in/bet/raise amounts, spoken numbers, K/M/B); fraction-of-pot voice sizing removed. **Card entry**: all 52 cards at once, glued typing, suited-run voice entry in the 12 main variants, per-player 🎤 in the all-in panel.
- **Keypad**: digits/`.`/`K`/backspace work globally; `K` cycles K→M→B; `R` focuses or submits; new phone/large-screen layouts; cash keypad drops `K`.
- **Setup & structures**: ×1,000 scaling with K/M display; blind presets for chip bases 1/5/25/100/500 (100-base Balanced colors up 500→1,000 between levels 12–13); saved cash structures (blinds/variant/roster); player profiles with usual buy-in, notes, and automatic color dots.
- **Accounts**: sign-in saves data to your account via an owner-scoped cloud mirror; the local-only fallback user was removed. Note: `firestore.rules` must be deployed by the project owner for sync to work.
- **Exports**: hand history now offers .txt, CSV, Excel (.xlsx), and Google Sheets; spreadsheet exports include Hands + Stats tabs and a Notes tab when profiles have notes (21px rows, 11pt).
- **End of cash games**: settle-up screen from the cash ledger; hand-history **Stack graph** per player.
- **Help mode** (❓, remembered): effective M, effective stack, and SPR — arithmetic only, no hand advice.
- **GO Mode**: menu labels PLO4/PLO5/PLO6/PLO8 (Hi/Lo); K/M bet display when the smallest chip is ≥100 (M-only from 100K).
- **Keypad**: `M` means million when the amount box has something in it and min-raise when empty; `B` is billion.
- **Recorder**: Voice and Help toggles now sit inline in the betting layout; the Hand Histories home tab was removed (histories still export from a session).
- **Help mode (continued)**: every player's tag shows their effective M; pot odds under the board as a ratio plus percent (e.g. 3:1 (25%)) next to SPR; the lowest live stack is highlighted. Effective M = M × (players/10), or stack ÷ 2.5 BB under a big-blind ante.
- **Play Bots**: choose No-Limit Hold'em or Pot-Limit Omaha in setup.
- **Equity**: packed fast evaluators and a cost-aware iteration cap — PLO6 and Deuces Wild all-ins no longer stall the runout.

## 1.11.0 — PokerStars Export, Sheet Structures and Short Deck
- **PokerStars `.txt` export** for every mode (Action Tracker, GO, Degen, Bots), alongside CSV and Google Sheets.
- **Hand history** restores on resume and merges by hand number.
- **Sheet-driven tournament structures**: Turbo (12 levels), Balanced (16) and Deep (20) come from the shipped sheets.
- **Short deck**: the sheet's small blind column is the per-player ante and the big blind column is the button's total; the table shows only the dealer badge.
- **GO Mode**: last raise shown before the current pot, rebuy button whenever the structure offers rebuys or an add-on, re-entry offered after every bust, phone full-screen vertical layout.
- **Action Tracker**: Min placed before the amount field, eight-column on-screen keypad, multiplier shortcuts rounded to the lowest chip in play.
- Docs site rebuilt around task pages.
- Fixes: all-in-to-call handling, exact stack numbers in Play Bots.

## 1.10.0 — Play Bots, Degen Variants and the GO Variant Picker
- **Play Bots**: 2–10 seats, four difficulties, ten playstyles, Online/Live tables, bot HUD stats, saved bot sessions, realistic ranges and a faster bot pace.
- **Degen variants**: Pirate Poker, Naked Hold'em, Mandatory 3-Bet and Mandatory Raise; degen variants stay out of GO Mode.
- **GO Mode**: variant picker covering all Hold'em and Omaha variants, per-player display settings, busted-player buy-backs, PIN and hold-to-reveal privacy.
- **Bomb pots**, custom numeric keypad for bet sizing, chip-denomination rounding, and an installable offline app.

## 1.9.0 — GO Mode Hand-Off Fixes and Naked Hold'em
- GO Mode hand-off and betting fixes.
- **Naked Hold'em** replaces the earlier Showtime name.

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
