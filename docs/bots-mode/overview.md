# Play Bots Overview

Play Bots is solo practice against computer opponents in **No-Limit Hold'em (NLH)**, **Pot-Limit Omaha (PLO4)**, **Pot-Limit Omaha 5 (PLO5)**, and **Short Deck (6+)** from heads-up to 10-max.

## Launching
Under **Solo & Study** on the home screen, select **Play Bots**, or resume from the **Bot Games** tab.

## Setup
- **Session name** (optional) — saved sessions default to `{Variant} {Table Size} {Difficulty} - {Rank}` (for example `NLH 6-max Medium - 1st/6`).
- **Custom Bots** — Build custom bot opponents or import real player stats from saved Action Tracker, Bot, or Club hands into custom profiles.
- **Difficulty**:
  - **Easy** — wide, position-blind mistakes, overvalued pairs/draws, and loose-passive or erratic sizing.
  - **Medium** (default) — position-aware, respects pot odds, c-bets dry boards, reads extreme HUD leaks after 20 hands.
  - **Hard** — tight preflop charts and range-narrowed postflop equity (NLH & PLO), stack-scaled sizing, texture-aware c-bets, HUD reads after 30 hands.
  - **Pro** — tighter charts, deep range narrowing with blocker & line memory, geometric sizing, stack-commitment discipline, and fast table-wide counter-exploits after 8 hands.
- **Game type**:
  - **Online** (default) — exact stacks and pot, chip-accurate betting, 3-bet/4-bet labels, **Bot stats** available.
  - **Live** — pot hidden, bot stacks rounded by depth and chip denominations (yours and all-in stacks stay exact), bets rounded to the level's minimum chip, bounded per-seat difficulty mixes, realistic timing tells, tanking, tilt, table cues, occasional uncontested card flashes, raises labelled **Raise**, **Bot stats** hidden.
- **Variant**: **No-Limit Hold'em** (2 cards), **Pot-Limit Omaha** (4 cards, pot-limit), **Pot-Limit Omaha 5** (5 cards, pot-limit), or **Short Deck (6+)** (36-card deck, Ante + BTN ante, flush beats full house).
- **Seats**: 2 (heads-up) to 10, default 6-max. You are always **You**.
- **Starting stack**: 10–300 BB via slider, box or 25/50/100/150/200 presets (default 100).
- **Speed**: slow, regular (default), turbo or hyper-turbo — each sets hands per level by player count; hyper-turbo also uses a steeper blind ladder.
- **Playstyles**: leave blank for a random mix, or set counts (`2`) or ranges (`2-3`) per style; spare seats fill randomly.

| Style | Badge | Tendency |
| --- | --- | --- |
| Nit | `NIT` | Very tight. |
| TAG | `TAG` | Tight aggressive. |
| LAG | `LAG` | Loose aggressive, frequent raises and bluffs. |
| Shark | `SHARK` | Balanced and tricky. |
| Calling station | `LP` | Loose passive, rarely folds. |
| Rock | `TP` | Tight passive. |
| Maniac | `MANIAC` | Constant raises with wide ranges. |
| Short stack specialist | `SSS` | Push/fold under 20 BB. |
| Deep stack specialist | `DSS` | Strong at 120+ BB; becomes a Shark under 80 BB. |
| Donkey | `DNK` | Very loose, min-raises with air, never folds a pair or ace-high. |

Each style is shared by 12 named profiles (120 bots total), so two bots of the same style do not play identically.

## Next
[Playing a Session](playing-a-session.md).
