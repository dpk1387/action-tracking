# Session Management

## Display settings
**Settings** in the toolbar:
- **Session name** — rename at any time.
- **Amounts** shown or hidden (hiding also hides the stacks row).
- **Positions** shown or hidden.
- **Stacks row** — the strip of every player's stack under the table.
- **Stack units** — chips or big blinds.
- **Suit colors** — 2-color or 4-color deck.
- **Table Felt Theme** — Choose from 12 felt presets (**Classic Green**, **Casino Blue**, **Midnight Black**, **Emerald**, **Midnight Pine**, **WSOP Teal**, **Royal Navy**, **Burgundy**, **Crimson Red**, **Royal Purple**, **Espresso Gold**, **Obsidian**) plus Warm Stone Light Mode pairings; syncs live to TV View and hand replayers.
- **Action display** — full street history or last action only.

## Saving and resuming
- In-progress sessions save locally as you play, so a refresh does not lose the table.
- Signed in, data saves to your account instead of only this browser: local stores are mirrored to the cloud, owner-scoped to your uid, and pulled back on sign-in, so the same account sees its games on any browser or device. There is no local-only fake-user fallback. If account sync does not work, the project's `firestore.rules` may not be deployed yet — see [Troubleshooting](../reference/troubleshooting.md).
- Finished sessions land in **Complete Sessions**, and their hands in **Hand Histories**.

## Live sharing
**Advanced → Share & TV** shows the session code and the **TV View** link — a read-only full-screen table for a TV or second monitor.

## Hand histories
Open **Hand history** in the toolbar, or a session from **Complete Sessions** / **Hand Histories** / **Bot Sessions**:
- Toggle amounts between chips/money and BB.
- See positions, starting stacks, hole cards, street action, boards (including `Board 1`, `Board 2`, and `Board 3` for Run It 2×/3× and Double Board Bomb Pots), per-board winners, hand descriptions, and net chop results.
- **Replay**: Launch the animated street-by-street **Hand Replayer** from any hand card with Play/Pause, `0.75×`–`2×` playback speed, street jumps, timeline scrubber, Chips/BB toggle, and keyboard shortcuts (`Space`, `←`, `→`).
- **Leak Finder**: Toggle **Leak Finder** directly inside Hand History, Completed Session, Bot Session, or Club Hands views (or open **Calculators & Tools → Tools → Leak Finder & Replay** across all saved sessions) for positional `BB/100` stats and automated GTO leak diagnostics.
- **Export .txt**: PokerStars format (includes Run It 2×/3× board lines, per-board winners, and `Net chop:` summary).
- **Export CSV**.
- **Export Excel (.xlsx)**: a formatted workbook with a **Hands** tab and a **Stats** tab (player names as columns, stats as rows — the same layout as the Bots mode sheet). Opens natively in Google Sheets with formatting kept, with no sign-in — use this on school accounts where the Google Sheets API export needs OAuth approval.
- **Export to Google Sheets**: the same **Hands** and **Stats** tabs, created in your Google account (sign in with Google when prompted).
- When at least one player has a profile note, both spreadsheet exports also include a **Notes** tab: one wide, equal-width column per player (Noto Sans JP 11pt, long text wraps).
- Export rows are 21px high in 11pt type.

## Settle-up (cash games)
Ending a cash session (**End session**, or the game-over screen) shows a settle-up screen: bought-in vs cashed-out per player from the cash ledger (initial buy-ins, rebuys, and cash-outs; posted blinds are tracked so totals balance to zero) and the payments needed to square up. The ledger persists with the session, and players still in are settled at their current stack.

## Stack graph
The hand-history page shows a **Stack graph**: one line per player in their profile color, showing the stack after each hand (busts drop to zero until the player is back in). The legend shows current stack and net from the starting stack, and the graph respects the chips/BB toggle.
