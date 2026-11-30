# GO Mode Settings

GO Mode separates **table-wide setup** (like Stack Approximation) from **per-player display and privacy settings** so each person at the table can customize their own comfort level.

## Table-Wide Setting: Stack Approximation

Configured in **Structure setup** when starting a GO Mode Cash game:

- **Stack Approximation** controls how opponent chip stacks appear on other players' screens (helping mimic live poker where you estimate chip stacks visually rather than seeing an exact count).
- Options: **Exact**, or round to nearest **`5`**, **`10`**, **`25`**, **`50`**, **`100`**, **`250`**, **`500`**, **`1K`**, **`5K`**, **`10K`**, or **`25K`**.
- Any rounding increment smaller than the **Small Blind** is automatically disabled so rounding stays meaningful for your stakes.

## Per-Player Settings (`Settings`)

When you tap **Settings** during the current player's active turn in GO Mode, the **Player Settings** modal updates preferences **only for that player**—everyone else keeps their own choices:

| Setting | Options | Default | Description |
| --- | --- | --- | --- |
| **Show Stack In** | `Chips` / `Big Blinds` | `Chips` | Single-row inline toggle to switch whether your screen displays chip/money values or Big Blinds (`BB`). |
| **Deck Colors** | `2 Colors` / `4 Colors` | `2 Colors` | Switch between classic red/black suits or a 4-color deck (`♠` black, `♥` red, `♦` blue, `♣` green). |

## Hold-to-Show Privacy Model

GO Mode uses a clean, zero-leak hold-to-show privacy model:

- **Turn Handoff Protection**: Every turn begins behind a `0.5-second` hold-to-open confirmation screen, preventing stray taps during device pass-and-play from opening another player's action.
- **Hold to Show Cards**: Hole cards stay face down by default. Press and hold the **Hold to Show** button (or hold the `S` key on desktop keyboards) to view your cards. The moment you release your finger or key, cards immediately hide.
- **Window Blur & Tab Switch**: If the browser tab loses focus or the device screen sleeps, hole cards hide instantly and the turn re-locks behind the handoff screen.
