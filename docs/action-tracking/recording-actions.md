# Recording Actions

The **Action Recorder** tracks every player decision street by street, validates minimum raises and chip denominations, supports Pot-Limit and Fixed-Limit rules, and lets you record out-of-turn actions or undo mistakes.

## Standard Betting Controls

When a player is on the clock, the Action Recorder displays the valid options for their seat:

- **Fold**: Folds the player out of the hand. If the player can check for free, clicking **Fold** first asks **Confirm muck?** so you do not accidentally fold when checking is available.
- **Check** / **Call**: Checks when facing no bet, or calls the current bet. When a player has fewer chips than the amount to call, the button displays **All-in** for their remaining chips.
- **Bet / Raise**: Enter a total bet/raise-to amount (supports shorthand such as `1.5K` or `2M`) and click **Bet** / **Raise**.
- **Min**: Immediately bets or raises to the legal minimum.
- **Pot** (Pot-Limit games): Bets or raises the maximum legal pot size (or puts the player all-in if their stack is smaller).
- **All-in**: Moves all remaining chips into the pot. (Disabled if no other active player still has chips behind.)
- **Straddle**: Available preflop in No-Limit cash games when **Allow straddle** (and optionally **Allow multi-straddle**) is enabled in setup and the seat is eligible.

> **Important rules enforced automatically:**
> - **Total-to amounts**: Entering a raise amount sets the player's **total commitment on the current street** (for example, facing a `$10` bet, typing `30` raises to `$30` total).
> - **Short all-ins**: If a player goes all-in for less than a full raise, action is not reopened for players who have already acted on the street.
> - **Chip denominations (Tournaments)**: Bets must be makeable using the chip denominations configured for the tournament.

## Quick Bet Presets & Preflop Shortcuts

- **Preflop Sizing Shortcuts**: Small shortcut buttons sit directly to the left of the chips text box in both standard and full-screen views. Tapping a shortcut fills the chips input immediately without submitting the action prematurely:
  - **Unopened / Straddled Pot**:
    - **Tournament**: `2x`, `2.5x`, `3x`, `3.5x`
    - **Cash**: `2.5x`, `3x`, `4x`, `5x`
  - **Opened Pot (Facing a Raise)**:
    - **Tournament**: `2.5x`, `3x`, `3.5x`, `4x`
    - **Cash**: `2.5x`, `3x`, `3.5x`, `4x`
- **Postflop Sizing Presets**: Fractional pot buttons (`1/3`, `1/2`, `2/3`, `Pot`) quickly size postflop bets and raises.
- **Inline Touch Keypad**: On mobile screens, an inline **BetKeypad** (`0–6` on row 1, `7–9`, `.`, `K`, `⌫` on row 2) lets you enter amounts without pulling up the operating system keyboard.

## Mobile Vertical & Desktop Layouts

The action recorder automatically optimizes its layout depending on screen orientation and viewport size:

- **Mobile Vertical Layout (Full Screen / Standard)**:
  - Arranged vertically to eliminate the need to scroll: table view on top, betting layout on the bottom.
  - Strict top-to-bottom layout hierarchy:
    1. **Player to Act**
    2. **[Player Name]**
    3. **[Call X to stay in]** / **[Check is available]** (shows nothing if bet is `0`)
    4. **[Fold] [Call] [Min]**
    5. **(Chips input / Shortcuts) [Raise] [All in]**
    6. **Keypad row 1 (`0–6`)**
    7. **Keypad row 2 (`7–9`, `.`, `K`, `⌫`)**
  - The tournament level clock (displaying level number, blinds, and timer) is embedded directly in the top-right corner of the betting layout.
- **Desktop / Wide-Screen Layout**:
  - When the betting layout sits to the right of the table, **All In** occupies its own full-width row below Raise. If a straddle is available, **Straddle** takes the `Min` position and **Min** shares the row with **All In**.
  - **All-in to call**: When a player is facing an all-in and calling would put them all in, the action bar simplifies strictly to **Fold** and **All In** on a single row.

## Out-of-Turn Actions

If a player acts out of turn at a live table, click the **Out-of-Turn** badge on their seat on the poker table (available in standard Action Tracker Mode for seated players ahead of the current turn). The tracker records their intended fold, check/call, or bet/raise commitment and enforces it cleanly when action reaches their seat.

## Keyboard Shortcuts (Desktop)

On desktop devices, Action Recorder and Compact Mode support single-key shortcuts while not typing inside a text field:

| Shortcut | Standard View (`ActionRecorder`) | Compact Mode (`CompactModeView`) |
| --- | --- | --- |
| `F` | Fold (press twice to confirm muck if check is free) | Fold |
| `X` | Check / Call | Check |
| `C` | Check / Call | Call |
| `R` | Focus the Bet/Raise box, or submit if an amount is entered | Focus / submit Bet or Raise |
| `M` | Min Bet / Min Raise | Min Raise |
| `S` | Straddle (when available) | Straddle (when available) |
| `P` | Pot (Pot-Limit games) | Pot (Pot-Limit games) |
| `Shift + A` | All-in | All-in |
| `U` or `Ctrl/Cmd + Z` | Undo last action | Undo last action |

## Compact Mode

Open **Advanced → Compact Mode** for a streamlined view tailored to one-handed mobile tracking or rapid keyboard entry:

- Displays a compact stack bar across the top, the current pot and street header, inline community card entry, and direct keypad + action buttons.
- You can return to the standard table layout anytime from the header toggle.

## All-In Runouts & All-In View

- **Automatic Transition**: The tracker automatically switches to **All-In View** only when there is an all-in **and all betting action is complete**. If one player is all-in but other players still have active decisions, the table view stays active.
- **Board Dealing Animation**: Community cards deal in smoothly using a staggered drop-in animation (matching Bots Mode) without artificial delays.
- **Outs & Live Equity**: Displays live **win/chop equity percentages**, clean **winning outs**, and **chop outs** (dirty outs are excluded for clarity).
- **Multiple Runouts (Cash Games)**: For eligible cash-game all-ins, choose **Run It 2x** or **Run It 3x** before dealing the remaining streets.

## Undoing Mistakes

Click **Undo** in the top toolbar (or press `U` / `Ctrl+Z` / `Cmd+Z`) to step backward through actions, street transitions, and card entries in the current hand.
