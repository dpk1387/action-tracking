# Play Bots Overview

Play Bots is solo No-Limit Hold'em practice against computer opponents, from heads-up to 10-max, with big blind ante levels.

## Launching
**Start Poker → Play Bots**, or resume from the **Bot Sessions** tab.

## Setup
- **Session name** (optional) — shown in saved sessions and exports.
- **Difficulty**:
  - **Easy** — wide, position-blind mistakes and erratic sizing.
  - **Medium** (default) — position-aware, respects pot odds, c-bets dry boards, reads extreme HUD leaks after 20 hands.
  - **Hard** — tighter preflop charts, stack-scaled sizing, texture-aware c-bets, HUD reads after 30 hands.
  - **Pro** — push/fold and geometric sizing, blocker awareness, full HUD counter-exploits after 8 hands.
- **Game type**:
  - **Online** (default) — exact stacks and pot, chip-accurate betting, 3-bet/4-bet labels, **Bot stats** available.
  - **Live** — pot hidden, bot stacks rounded by depth and chip denominations (yours and all-in stacks stay exact), bets rounded to the level's minimum chip, raises labelled **Raise**, **Bot stats** hidden.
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

Each style is shared by 12 named profiles, so two bots of the same style do not play identically.

## Next
[Playing a Session](playing-a-session.md).
