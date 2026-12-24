# Version History

## 1.18.0 — 2026-12-24 — AI Photo Scanner, Voice Batch Controls, Command Center & Club MTT Custom Payouts
- **AI Board & Hand Photo Scanner**:
  - Snap or upload a table photo (`/api/scan-board` powered by Gemini `gemini-helium`) to automatically detect community board cards and visible player hole cards with player seat assignment and live in-app camera viewfinder support.
- **Voice Batch & Skipping Commands**:
  - Expanded voice control with time-saving multi-player skipping commands (*"Folds to [seat/position/name]"*, *"Limps to / Checks to [seat/position/name]"*, *"Check around"*, and *"Fold around"*).
- **Session Persistence & Felt Chip Polish**:
  - Added recursive `undefined` sanitization for Firestore completed session saves and ensured high-visibility golden felt bet chips remain visible through showdown and all-in awards.
- **Four-Lane Home Command Center**:
  - Organized home into four lanes: **Live Table Host** (**Action Tracker**, standalone **Degen Variants**, and **Director**), **Multiplayer** (**Multiplayer** opening **Club Tables**, **MTTs**, and **Leagues**, paired with **GO Mode** 1-device pass & play), **Solo & Study** (**Play Bots** and **Range Trainer**), and **Bankroll & Tools** (**Bankroll & ROI** and **Calculators**).
- **Private Club Tables, MTTs & Leagues**:
  - **Club MTT Custom Payout Ladders**: Create or live-edit per-place payout percentages (with quick presets Top 2/3/4/5, Winner Take All, live dollar previews, and automatic 100% normalization) before any ITM cash-out.
  - **All-In Runout Mode**: Hosts can switch between **Timed** (default `4s` per street, adjustable `2s–15s`) and **Manual** street-by-street control.
  - **WebRTC Audio Resilience & Reactions**: Resilient audio-first WebRTC voice/video calls plus expanded floating table reactions and animated seat throwables (`🍅`, `🥚`, `🧻`, `🐟`, `🫏`, `🍾`, `💸`, `💐`, `☕`, `🧨`).
  - **Club Leagues**: Season Elo ratings, Points + Elo / Pure Elo / Cash Profit scoring, automated MTT/room result imports, and season trophies.
- **Table Felt Theme Picker**:
  - Added 12 shared felt presets (**Classic Green**, **Casino Blue**, **Midnight Black**, **Emerald**, **Midnight Pine**, **WSOP Teal**, **Royal Navy**, **Burgundy**, **Crimson Red**, **Royal Purple**, **Espresso Gold**, **Obsidian**) with Warm Stone Light Mode pairings across Action Tracker, Club Tables, Bots, TV View, and Hand Replayers.
- **GTO Range Trainer, Leak Finder & Equity**:
  - **Built-in GTO Library**: Added **Heads-Up** and **9-Max** ranges alongside **6-Max**, with scenario and stack depth filters (**100 BB**, **50 BB**, **25 BB**).
  - **Table-Size-Aware Leak Finder**: Benchmarks VPIP/PFR/3-Bet/ATS/C-Bet stats dynamically by actual active players dealt in (**HU**, **6-Max**, **9-Max**), and fixed deep-link navigation from automated leaks into **Range Trainer** review/quiz drills.
  - **Guaranteed Chop Equity (`S`)**: Shows `S` instead of `0%` when an all-in hand is guaranteed to split the pot.
- **Bankroll & ROI Profile**:
  - Added unified `/bankroll` equity curve, alias matching, and cross-device sync across Live Games, Bot Sessions, Club MTTs, and manual entries.

## 1.17.0 — 2026-12-21 — Advanced Side Pot Logic, Cash Buy-In Defaults, Mississippi Straddle & Hotkeys
- **Precision Side Pot & Dead Ante Engine**:
  - Completely overhauled `computePots` and Club Multiplayer side-pot calculations. Dead antes (traditional ante, BBA, short-deck ante, bomb ante) are now tracked and placed directly into the Main Pot without creating phantom layers.
  - Side pots now slice strictly at non-folded all-in players' live chip caps (ignoring active partial blinds/limps from non-all-in players). Uncontested 1-player top slices are excluded from live display while still conserving chips at showdown.
- **Deepest-Stack All-In Raise Tag Colors**:
  - All-in raises now appear yellow/amber **if and only if** the shover is the sole deepest stack still in the hand (ignoring folded players). If a covered or tied stack goes all-in over a raise, it correctly displays as red/rose.
- **Warm Stone & Charcoal Ink Light Mode**:
  - Added a complete Light Mode theme (`.light` DOM sync, `#dad6cc` theme color) with warm matte table themes, high-contrast text, dark inverted `<kbd>` keyboard shortcut keycaps, and an Appearance toggle in Settings.
- **Private Club Cash Defaults, Priority Mississippi Straddle & Hotkeys**:
  - **Cash Buy-In & Bomb Pot Defaults**: Cash tables now default minimum buy-in to **50 BB** and maximum buy-in to **250 BB** (scaling automatically with Big Blind edits). Cash Bomb Pots default to **By Choice (Manual)** timing and **PLO6 Double Board**.
  - **Priority Mississippi Straddle**: 3-second preflop priority window awarded automatically by position priority (`BTN → CO → HJ → … → UTG → BB → SB`).
  - **Multiplayer Keyboard Shortcuts**: Full live-table hotkeys (`F`, `C`, `M`, `S`, `R`, `+`/`-`, `P`, `Shift+A`).
  - **Custom All-In Runout Timing**: Host can configure all-in runout speed between **2 seconds and 15 seconds** per street.

## 1.16.0 — 2026-12-21 — Home & GTO Navigation, Replayer Polish, Nit Start Game, & Expanded Club Formats
- **Home Screen & Navigation**:
  - Renamed the primary session launcher from **Start Poker** to **Action Tracking** with a refreshed high-contrast card design, and promoted **Multiplayer** and **Play Bots** directly onto the home screen.
  - Moved **Side Pots** back into **Calculators**, and promoted **GTO Range Trainer** and **Push/Fold Nash** into their own **GTO** section in **Calculators & Tools**.
- **Hand Replayer & Nit Game Lifecycle**:
  - **Hand Replayer** sorts hole cards in descending rank (`A..2`) then suit priority (`♠, ♥, ♦, ♣`), and suppresses `$` signs in tournament and non-cash replays.
  - **Stand Up (Nit Game)** across both Action Tracking and Private Club Tables now uses a **Start Nit Game** action button and automatically resets back to `Not Running` after settling so it can be restarted on demand.
- **Private Club Tables — Cash Upgrades**:
  - **Bomb Pot Variants & Manual Runs**: Choose any bomb pot variant (`PLO6`, `PLO5`, `PLO4`, `NLH`, `PLO8`, `Pineapple`, `Crazy Pineapple`), pick scheduled interval or **By Choice (Manual)** timing, and trigger bomb pots anytime via the live **Run Bomb Pot** modal.
  - **Straddles & Side Games**: Matched Action Tracking's straddle setup (**No straddle**, **Straddle (UTG)**, **Mississippi** + re-straddles & auto-straddle toggles) and added a live **Side Games** setup modal (**Kill / Half-Kill**, **7-2 Standard / Mixed**, and **Stand Up / Nit Game**).
- **Private Club Tables — Tournament Upgrades**:
  - **Tournament Types & Late Registration**: Support for **Freezeout**, **Re-entry** (cost, chips gained, max re-entries), **Re-buy** (cost, chips gained), **Bounty (KO)**, and **Mystery Bounty**, plus configurable **Late Registration** (defaults to ON through Level 4).
  - **Pacing, Split Clocks & Call Clock**: Advance levels by **Minutes**, **Hands**, or **Orbits**; toggle **Fixed** (`30s`) or **Preflop / Postflop Split** (`20s` / `40s`) turn clocks; and when both turn clock and timebank are disabled, seated players can click **Call Clock** for **Host (Floor)** confirmation.

## 1.15.0 — 2026-12-20 — Persistent Club Tables & Bomb Pots, Hand Replayer & Leak Finder, GTO Postflop Lab
- **Private Club Tables**:
  - **Persistent rooms & Lobby browser**: Active cash and tournament rooms persist across server restarts (`data/club-rooms.json`) and appear in the live Lobby room list (`GET /api/club/rooms`).
  - **Variants & Bomb Pots**: Added **Cash Bomb Pots** (configurable every *N* hands, custom bomb ante, and **Single / Double Board Bomb Pot**) alongside **PLO4**, **PLO5**, and **Short Deck (6+)** (36-card deck with Ante + Button Ante).
  - **Audio, Emotes & Hand Export**: Added synthesized Web Audio table sound effects with a mute toggle, floating live seat emotes over WebSockets, and an in-room **Hands** tab (with opponent unshown card redaction) supporting **PokerStars `.txt`**, **CSV**, **Excel (`.xlsx`)**, animated **Replay**, and **Leak Finder**.
- **Hand History Replayer & Automated Leak Analytics**:
  - **Animated Hand Replayer**: Street-by-street table replayer supporting Action Tracking, Bots, Completed Sessions, and Private Club Tables (including Run It 2×/3× and Double Board Bomb Pots), with Play/Pause, `0.75×`–`2×` speed, street jumps, timeline scrubber, Chips/BB toggle, and keyboard shortcuts (`Space`, `←`, `→`).
  - **Automated Leak Finder**: Evaluates `VPIP`, `PFR`, `3-Bet`, `Fold to 3-Bet`, `ATS`, `Flop C-Bet`, `Fold to C-Bet`, and `WTSD` against GTO benchmarks, displays positional `Net BB` and `BB/100` tables, surfaces biggest winning/losing hands with one-click Replay, and is accessible inside every Hand History modal as well as **Calculators & Tools → Tools → Leak Finder & Replay**.
- **Expanded GTO Range Trainer**:
  - Added **MTT / ICM stack-depth charts** (`40bb LJ`, `20bb FT ICM`, `15bb BB vs BTN Shove`, `Stone Bubble BTN`), **Short Deck (6+)** charts on a masked `9×9` 630-combo grid, and a **PLO4 Starting Hand Tier Guide** & interactive 4-card quiz.
  - Added **Postflop & Board Lab** featuring a **Range vs Range Board Texture** analyzer (Monte Carlo equity, range edge, nut advantage, 12-bucket hand distribution, solver C-Bet frequency/sizing guidance) and a **Flop / Turn / River C-Bet & Defense** quiz with MDF and pot-odds explanations.

## 1.14.0 — 2026-12-20 — Private Club Tables (Cash & Tournament), Multiplayer Menu, Calculators & Tools, GTO Range Trainer
- **Multiplayer menu**:
  - Grouped **GO Mode (Deckless Pass & Play)** and **Private Club Tables** under **Start Poker → Multiplayer**.
  - Restored the clean 3-button home layout: **Start Poker**, **Tournament Director**, and **Calculators & Tools**.
- **Private Club Tables**:
  - Choose between **Cash Game** and **Tournament** rooms when creating a table, shared via a 6-character code or invite link over real-time WebSockets.
  - **Big Blind Ante (BBA)** is now fixed at **1 BB** across both modes.
  - **Cash Game**: customizable currency symbol (with quick presets `$`, `€`, `£`, `¥`, `₱`, `CA$`), ante selector (**No Ante** default, **Traditional Ante**, **Big Blind Ante**), optional straddles/re-straddles and **Run It 2× / 3×**, and no turn clocks or timebanks.
  - **Tournament**: removed straddle and Run It Multiple Times options, defaulted ante to **Big Blind Ante (1 BB)**, made **Turn Clock** and **Timebank** opt-in toggles before configuring durations, and added Action Tracking-style blind structure setup (base chip, **Balanced** / **Turbo** / **Deep** pace, default level length, editable levels, breaks, and color-ups). Server pauses/resumes the level clock cleanly and supports host **Next Level** / **End Break Early** controls.
  - Fixed numeric step validation so blinds like `1/2`, `0.25/0.50`, and `2/5` submit without errors.
- **Calculators & Tools + GTO Range Trainer**:
  - Moved **GTO Range Trainer** into **Calculators & Tools → Tools** alongside **Hand Equity**, **Push/Fold Nash**, **Rake & Tip**, **Starting Stack**, **Side Pots**, **Settlement**, **Payouts**, and **Blind Structure**.
  - **Calculators** tab holds **Pot Odds**, **ICM**, **EV & MDF**, **SPR & Sizing**, and **Bankroll & RoR**.
- **Action Tracking & Home Screen**:
  - Small-screen betting keypad moved `7` to the bottom row, removed `B`, renamed `K` to `×1,000`, and disables `0–9`, `.`, and `×1,000` when pressing them would put more than the player's stack at risk.
  - Home greeting displays the signed-in user's first name and fixes a hook-ordering error on the start screen.

## 1.13.0 — 2026-12-19 — Bots Realism & Variants, Run It 2x/3x in GO Mode, Verify Total & Receipts
- **Play Bots**:
  - Added **Pot-Limit Omaha 5 (PLO5)** (5 hole cards, pot-limit, dedicated 5-card preflop hand ranking) and **Short Deck (6+)** (36-card deck, Ante + BTN ante, flush over full house, limp-heavy preflop strategy with trap-limps and selective iso-raises) alongside NLH and PLO4.
  - Real **Pot Limit** enforcement in PLO/PLO5 (**Pot** button raises exact pot and only shows **All in** when stack is smaller than pot).
  - Wider Easy → Medium → Hard → Pro skill separation, preflop charts and postflop range narrowing (NLH, PLO, & Short Deck), exploitative Pro adjustments, and stack-commitment shove snapping (eliminating awkward 45–80% stack bets that leave a tiny sliver behind).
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
- **Tournament Director**:
  - Starting a new tournament shows a pure black background instead of rendering the clock view behind the setup dialog.
  - Replaced the 5-stop payout steepness slider with a continuous linear 0–100% slider spanning equal payouts at 0%, standard WSOP-style presets at 50%, and winner-heavy payouts (nearly everything to 1st) at 100%, with clean whole-unit cash rounding for standard prize pools and automatic cents when needed for super low or fractional prize pools.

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
