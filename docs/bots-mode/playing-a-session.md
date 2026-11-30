# Playing a Play Bots Session

Once you click **Start Game**, Play Bots automatically deals hands, rotates blinds using dead-button rules as players bust, and tracks every hand until you win the table, bust out, or end the session early.

## Taking Your Turn

When action reaches **You**, the bottom action bar displays your legal moves:

- **Fold** / **Check** / **Call**: Fold to a bet, check when no bet is facing you, or call the active bet.
- **All in**: Shoves your entire remaining stack.
- **Bet / Raise to**: Type an exact total amount in the bet box (or tap **`123`** on mobile to open the touch **BetKeypad**), then click **Bet** or **Raise to**.
- **Quick Bet Shortcuts**:
  - **Preflop**: `2x`, `2.2x`, `2.5x`, `3x` (opening), or `2.2x`–`4x` (facing a raise).
  - **Postflop**: `min`, `1/3`, `1/2`, `3/4`, `pot`, `1.5x` (automatically clamped to your stack and pre-rounded to the level's minimum chip in **Live** mode before applying to ensure the total stack sum remains perfectly conserved).
- **Check / Fold (Out of Turn)**: While bots are acting, tick the **Check / Fold** checkbox (or press `F`) to automatically check or fold as soon as your turn arrives. Resets at the start of every street and hand.

## Keyboard Shortcuts (Desktop)

| Key | Action |
| --- | --- |
| `F` | Fold (on your turn) or toggle **Check / Fold** (while waiting) |
| `C` | Check or Call |
| `R` | Fill a 50%-pot raise and focus the Bet/Raise box |
| `M` | Fill the minimum legal Bet/Raise and focus the Bet/Raise box |
| `+` / `=` | Increase Bet/Raise amount by `0.5 BB` |
| `-` | Decrease Bet/Raise amount by `0.5 BB` |
| `Shift + A` | Move **All in** |

## All-Ins & Showdowns

- When betting closes with an all-in contender, uncalled excess chips are refunded automatically and **live win equity percentages** appear under each remaining player as the board deals street by street.
- At showdown (or all-in runouts), active bots' hole cards are revealed; uncontested pots won by everyone else folding keep hidden cards face down.

## Top Toolbar & In-Game Controls

- **Settings**: Rename the session, switch **Show stack in** (`Chips` / `Big blinds`), toggle **Deck colors** (`2 color` / `4 color`), and show or hide **Bot playstyles** badges beneath each bot's name.
- **Bot stats** *(Online mode only)*: Inspect each opponent's cumulative **VPIP**, **PFR**, **3-bet**, and **ATS** percentages. Every named profile (`120` total) is seeded asynchronously in the background with **250 simulated baseline hands**, which are gradually pushed out after **600 played hands** (`850`-hand rolling window).
- **Hand history**: View all recorded hands in `Chips` or `BB` and export anytime via **Export .txt** (PokerStars format), **Export CSV**, or **Export to Google Sheets**.
- **Structure setup**: View the full blind schedule or switch **Speed** (`Slow`, `Regular`, `Turbo`, `Hyper-turbo`) mid-session (recalculates hands per level).
- **Set level** / **Next level**: Jump directly to a specific blind level or advance to the next level immediately.
- **End session**: Ends the game early and saves it as a completed session.

## Reviewing Saved Bot Sessions

All in-progress and finished Play Bots games are saved automatically under the **Bot Sessions** tab on the home screen:

- **In Progress**: Click **Resume** to pick up right where you left off.
- **Complete**: Click **View Stats** on any finished session (`You won`, `You busted`, or `Ended early`) to inspect full Hero and opponent HUD statistics (**VPIP**, **PFR**, **RFI**, **Limp**, **3-Bet**, **Fold 3B**, **ATS**, **Fold Steal**, **C-Bet**, **Fold C-Bet**, **AF**, **AFq**, **WWSF**, **WTSD**, **W$SD**), browse every recorded hand, and export to **CSV** or **Google Sheets**.
