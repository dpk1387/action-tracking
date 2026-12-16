# Playing a Play Bots Session

Hands deal automatically, blinds rotate with dead-button rules as players bust, and every hand is tracked until you win, bust or end the session.

## Your turn
- **Fold**, **Check**, **Call**, **All in**.
- **Bet / Raise to** — type a total, or open the touch keypad on mobile, then submit.
- **Quick sizes**:
  - Preflop: `2x`, `2.2x`, `2.5x`, `3x` opening; `2.2x`–`4x` facing a raise.
  - Postflop: `min`, `1/3`, `1/2`, `3/4`, `pot`, `1.5x`; sizes are clamped to your stack and rounded to the minimum chip in Live mode.
- **Check / Fold** — tick it (or press `F`) while bots act to check or fold as soon as your turn comes. It resets each street and hand.

## Keyboard (desktop)

| Key | Action |
| --- | --- |
| `F` | Fold, or toggle Check/Fold while waiting |
| `C` | Check or Call |
| `R` | Fill a 50% pot raise and focus the bet box |
| `M` | Fill the minimum raise and focus the bet box |
| `+` / `=` | Increase by 0.5 BB |
| `-` | Decrease by 0.5 BB |
| `Shift + A` | All in |

## All-ins and showdowns
Uncalled excess is refunded automatically, and live win equity shows under remaining players as the board runs out. Bots' cards are revealed at showdown or on an all-in runout; uncontested pots stay hidden.

## In-game controls
- **Settings** — rename session, chips or BB stacks, 2- or 4-color deck, show or hide playstyle badges.
- **Bot stats** (Online only) — VPIP, PFR, 3-bet and ATS per opponent.
- **Hand history** — every hand, in chips or BB, with **Export .txt** (PokerStars), **Export CSV**, **Export Excel (.xlsx)** and **Export to Google Sheets**. The spreadsheet exports include **Hands** and **Stats** tabs (player names as columns, stats as rows), plus a **Notes** tab when a player has a profile note. On accounts where Google Sheets export needs OAuth approval (for example school accounts), use the `.xlsx` — it opens in Google Sheets with formatting kept.
- **Structure setup** — view the schedule or change speed mid-session.
- **Set level / Next level** — jump or advance.
- **End session** — finish early and save.

## Saved sessions
Both in-progress and finished games live under **Bot Sessions**:
- **In Progress** — **Resume**.
- **Complete** — **View Stats** for Hero and opponent HUD stats (VPIP, PFR, RFI, limp, 3-bet, fold to 3-bet, ATS, fold to steal, c-bet, fold to c-bet, AF, AFq, WWSF, WTSD, W$SD), every hand, and txt/CSV/Excel/Google Sheets export.
