# GO Mode Overview

**GO Mode** turns a phone or tablet into a dealer and pot tracker for pass-and-play home games: the app shuffles, deals private hole cards and runs the board while players pass the device.

## How it works
1. A shuffled deck is dealt to every active seat.
2. Between turns the screen locks on a handoff screen naming the next player.
3. That player holds to open their turn, holds to peek at their cards, then folds, checks, calls, bets, raises or moves all-in.
4. When betting closes the app deals the next street automatically.

## Supported variants
| Variant | Betting | Cards | Rule |
| --- | --- | --- | --- |
| NLH (No-Limit Hold'em) | NL | 2 | Standard. The badge reads NLH. |
| PLO4 / PLO5 / PLO6 | PL | 4 / 5 / 6 | Use exactly 2 hole cards with 3 board cards. |
| PLO8 (Hi/Lo) | PL | 4 | Split between best high and best qualifying low. |
| Short Deck (6+) | NL | 2 | 36-card deck; flush beats full house. |
| Pineapple | NL | 3 → 2 | Discard before the flop. |
| Crazy Pineapple | NL | 3 → 2 | Discard after the flop betting round. |
| Lazy Pineapple | NL | 3 → 2 | Discard on the river. |
| Super Hold'em | NL | 3 | Keep all three; use one, two or all three with the board. |

## Differences from Action Tracker
- Cards are dealt and shown by the app; there is no manual card entry.
- Privacy: hold-to-open handoffs, hold-to-show cards, hide on window blur or screen lock, optional PIN, optional stack approximation in cash games, and private turn-by-turn discards in Pineapple / Crazy Pineapple.
- **Run It 2× / 3×** is available on cash-game all-ins (disabled in tournaments).
- **Freezeout** tournaments end automatically when one player has all the chips, with no re-entries or continuation offered.
- Degen Variants are not available, including All-In or Fold (NLH AoF / PLO AoF).
- Bet amounts in the bet box and the Min label use compact K/M display when the smallest chip is at least 100: amounts of 1,000+ show as K and 1M+ as M. If the smallest chip is 100K or more, everything is shown in M only (for example 0.1M, 1.5M). Below a 100 chip, amounts show as plain digits with commas.
- Fixed Limit runs as No Limit (Pot Limit for Omaha).
- Tournament breaks and color-ups are skipped, and the action clock does not run during handoffs.

## Launching
- Under **Multiplayer** on the home screen, select **GO Mode**, pick a variant, set seats (2–10) and cash or tournament, then **Save & Start Game**.
- A session stays in the mode it was started in; start a new GO Mode session from **Multiplayer → GO Mode**.
