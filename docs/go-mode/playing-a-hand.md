# Playing a Hand in GO Mode

Every hand in GO Mode follows a privacy-first turn loop designed for passing one shared device around the table.

## 1. Handoff & Unlocking Your Turn

1. Between turns, the screen shows the **next player's name** and position on a privacy lock screen.
2. Hand the device to that player.
3. The player **presses and holds** the turn unlock button for **0.5 seconds** to open their turn.
   - Because a quick accidental tap will not open the screen, passing the phone cannot expose anyone's cards.
   - If the device loses focus (for example, switching browser tabs or minimizing), the turn automatically hides cards and re-locks.

## 2. Peeking at Your Hole Cards

- Hole cards start **face down** at the start of every turn.
- **Hold to Show**: Press and hold the **Hold to Show** button (or press and hold the `S` key on desktop keyboards) to reveal your cards.
- **Instant Hide**: The moment you release your finger or key, cards immediately hide.
- **Loss of Focus**: If the app window loses focus, the browser tab switches, or the screen locks, your cards hide immediately and the turn re-locks behind the handoff screen.

## 3. Taking Action

Use the action bar at the bottom of your turn screen:

- **Fold** / **Check** / **Call**: Fold your hand (prompts to confirm if you can check for free), check, or call the active bet. Both Fold and All In use clean, regular-weight button styling.
- **Min**: Immediately bets or raises to the minimum legal amount.
- **Bet / Raise & Steppers**: Adjust your bet size using custom input or the **- / +** steppers (steps in `0.5 BB`), then tap **Bet** / **Raise**.
- **Pot** (Pot-Limit Omaha variants): Bets or raises the maximum legal pot size without parentheses (e.g., `Pot $500`).
- **All In**: Puts all remaining chips into the pot without parentheses (e.g., `All In $1,000`).
- **Opponent Stacks**: Tap **Show Stacks** to view other players' stacks formatted according to the session's **Stack Approximation** setting (exact or rounded).
- **Advanced Menu**: Tap **Advanced** in the top control bar to access timer nudges (`<< 1m` / `>> 1m` or `1 hand`), **Switch Mode** (to switch between GO Mode and Action Tracking), or **Structure** setup.

## 4. Pineapple Discard Steps

When playing one of the three Pineapple variants, GO Mode prompts every remaining player (one private turn at a time) to tap the **1 card** they want to discard:

- **Pineapple**: Discard 1 card **before the flop** is dealt.
- **Crazy Pineapple**: Discard 1 card **after the flop betting round** closes.
- **Lazy Pineapple**: Discard 1 card **on the river** before showdown.

## 5. All-In Runouts & Showdown

- When all remaining players are all-in, the app switches to the **All-In View** showing all exposed hands and live win/chop equity percentages.
- Tap **Deal Flop**, **Deal Turn**, and **Deal River** street by street to reveal the community cards with smooth staggered drop-in animations and watch live equities update until the winner(s) are awarded automatically.
- At normal showdowns, winning hands and pot payouts are calculated and displayed automatically, and you tap to deal the next hand.

## Keyboard Shortcuts (Desktop Testing / Play)

| Key | Action |
| --- | --- |
| `S` (hold) | Hold to show hole cards (release to hide) |
| `F` | Fold |
| `X` | Check |
| `C` | Check / Call |
| `R` | Focus Bet/Raise input (or submit if focused with an amount) |
| `M` | Min Bet / Min Raise |
| `+` / `=` | Increase bet size by `0.5 BB` |
| `-` | Decrease bet size by `0.5 BB` |
| `Shift + A` | All In (or **Pot** in Pot-Limit variants) |
