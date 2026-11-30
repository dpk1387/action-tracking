# Play Bots Overview

**Play Bots** lets you practice No-Limit Hold'em solo against computer-controlled opponents—from heads-up drills to full 10-max freezeout tables—using escalating Big Blind Ante (`BBA`) blind levels.

## Launching Play Bots

1. On the home screen, click **Start Poker → Play Bots** (or resume an active session under the **Bot Sessions** tab).
2. Configure your table settings and click **Start Game**.

## Table Setup Options

### Session Name (Optional)
Enter a custom name (such as `Heads-up Drills`) to identify the session in your saved **Bot Sessions** list and hand history exports.

### Difficulty (`4` Tiers)
Each difficulty level controls bot range accuracy, board-texture awareness, sizing logic, HUD counter-reads, and mistake frequency:

| Difficulty | Behavior |
| --- | --- |
| **Easy** | Ignores position and pot odds, overvalues weak pairs, uses erratic bet sizing, and makes frequent mistakes. |
| **Medium** *(Default)* | Position-aware, uses short-stack shove-or-fold logic, continuation-bets dry boards, respects pot odds, and starts reading extreme Hero HUD leaks after 20 hands. |
| **Hard** | Uses cleaner preflop charts, stack-scaled sizing, texture-aware continuation bets, and core Hero HUD reads after 30 hands. |
| **Pro** | Applies Nash push/fold logic, geometric bet sizing, blocker awareness, and full real-time Hero HUD counter-exploits after 8 hands. |

### Game Type (`Online` vs `Live`)

| Mode | Display & Betting Rules |
| --- | --- |
| **Online** *(Default)* | Shows exact stacks and pot totals, allows chip-accurate betting down to `1`, displays `3-bet`/`4-bet` action labels, and unlocks the **Bot stats** popup. |
| **Live** | Simulates a live casino table: hides the pot total on the table, displays rounded stack estimates for bots based on stack depth and chip denominations (your stack and all-in stacks remain exact), rounds bets to the level's minimum chip, labels multi-raises as `Raise`, and hides **Bot stats**. |

### Seats, Starting Stack & Speed
- **Seats**: Drag the slider from **2 (Heads-up)** to **10 (10-max)** (default `6-max`). You always sit as **You**; all other seats are filled by named bot profiles.
- **Starting Stack**: Choose **10–300 BB** using the slider, number box, or preset buttons (`25`, `50`, `100`, `150`, `200` BB; defaults to `100 BB`).
- **Speed**: Controls how many hands each blind level lasts (scaled by active players; `0.7s` per bot action):
  - **Slow**: `4.5 × players` hands per level
  - **Regular** *(Default)*: `3 × players` hands per level
  - **Turbo**: `1.75 × players` hands per level
  - **Hyper-turbo**: `1 × players` hands per level (also uses an accelerated blind ladder)

### Bot Playstyles
Leave all boxes blank to seat a random mix of opponents, or enter exact counts (`2`) or ranges (`2-3`) for any of the **10 playstyles** (any uncovered seats are filled randomly):

| Style | Short Badge | Tendency |
| --- | --- | --- |
| **Nit** | `NIT` | Extremely tight preflop and postflop. |
| **TAG** | `TAG` | Tight aggressive. |
| **LAG** | `LAG` | Loose aggressive with frequent raises and bluffs. |
| **Shark** | `SHARK` | Balanced, aggressive, and tricky. |
| **Calling station** | `LP` | Loose passive; calls widely and rarely folds. |
| **Rock** | `TP` | Tight passive; waits for strong hands. |
| **Maniac** | `MANIAC` | Constantly raises and re-raises with very wide ranges. |
| **Short stack specialist** | `SSS` | Plays push/fold below 20 BB and avoids tricky postflop spots. |
| **Deep-stack specialist** | `DSS` | Thrives at `120+` BB with concealed-nut hands, single-pair discipline at high SPR, and polarized overbets (`125%–200%`); automatically transitions to **Shark** below `80` BB. |
| **Donkey** | `DNK` | Plays `50%–70%` VPIP, open-limps monsters, min-clicks raises with air, frequently donk-bets with erratic sizing, and refuses to fold any pair or Ace-high. |

Each playstyle draws from `12` distinct named bot profiles (`6` male and `6` female names = `120` unique bots across all `10` archetypes) with slight frequency variations so two bots of the same style do not play identically.

## Next

Learn how to play hands, use shortcuts, inspect HUD stats, and export completed bot games in [Playing a Session](playing-a-session.md).
