# GO Mode Overview

**GO Mode (Deckless Pass & Play)** turns a single phone or tablet into an automated poker dealer and pot tracker for live home games. Instead of shuffling a physical deck or entering cards manually, the app deals private hole cards and community boards digitally while players pass the device around the table.

## How GO Mode Works

1. The app uses a **shuffled deck** each hand and deals private hole cards to every active seat.
2. Between every action, the screen locks behind a **hold-to-open handoff screen** naming the next player to act so nobody sees the previous or next player's cards.
3. On their turn, the acting player unlocks their screen, holds the **Hold to Show** button to privately view their hole cards, chooses Fold / Check / Call / Bet / Raise / All-In, and passes the device to the next player.
4. Once betting closes on a street, the app deals the Flop, Turn, or River automatically and continues the hand.

## Supported Variants (`10`)

You can launch GO Mode with any of these **10** poker variants:

| Variant | Betting Limit | Hole Cards | Special Rule |
| --- | --- | --- | --- |
| **No-Limit Hold’em** (`nlh`) | No Limit | 2 | Standard Texas Hold'em. |
| **Pot-Limit Omaha (4)** (`plo`) | Pot Limit | 4 | Must use exactly 2 hole cards and 3 board cards. |
| **Pot-Limit Omaha (5)** (`plo5`) | Pot Limit | 5 | Must use exactly 2 hole cards and 3 board cards. |
| **Pot-Limit Omaha (6)** (`plo6`) | Pot Limit | 6 | Must use exactly 2 hole cards and 3 board cards. |
| **Omaha Hi/Lo (8-or-better)** (`plo8`) | Pot Limit | 4 | Pot split between best high hand and best qualifying low (`8` or lower). |
| **Short Deck (6+)** (`short_deck`) | No Limit | 2 | 36-card deck (`2–5` removed); Flush beats Full House (`A-6-7-8-9` low straight beats trips). |
| **Pineapple** (`pineapple`) | No Limit | 3 → 2 | Dealt 3 cards; discard 1 card **before the flop**. |
| **Crazy Pineapple** (`crazy_pineapple`) | No Limit | 3 → 2 | Dealt 3 cards; discard 1 card **after the flop betting round**. |
| **Lazy Pineapple** (`lazy_pineapple`) | No Limit | 3 → 2 | Dealt 3 cards; discard 1 card **on the river**. |
| **Super Hold’em** (`super_holdem`) | No Limit | 3 | Keep all 3 hole cards; may use 1, 2, or all 3 with the board at showdown. |

## Key Differences from Action Tracker Mode

- **Deckless auto-dealing**: Cards are shuffled and dealt automatically; manual card entry is not used.
- **Privacy protections**: Includes hold-to-open turn handoffs, hold-to-show hole card peeking, window blur/screen sleep auto-hiding, and optional **Stack Approximation** (opponent stack rounding in cash games).
- **Degen Variants not supported**: Degen Variants (`2nd Best`, `Deuces Wild`, `Red River`, etc.) require Action Tracker Mode and are not available in GO Mode.
- **No Fixed Limit**: If a Fixed-Limit structure is switched into GO Mode, it runs as No Limit (or Pot Limit for Omaha).
- **Tournament breaks & action clock**: In GO Mode tournaments, scheduled break rows and chip-race color-up rows are skipped automatically, and the Action Clock / Shot Clock does not run during pass-and-play handoffs.

## Launching or Switching to GO Mode

- **New Game**: Click **Start Poker → GO Mode (Deckless Pass & Play)** on the home screen, choose a variant, configure setup (**2–10** players, **Cash** or **Tournament**), and click **Save & Start Game**.
- **Switch Mid-Session**: During any supported Action Tracker session, open **Advanced → GO Mode** to switch into pass-and-play (and switch back later if needed).
