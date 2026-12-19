# Playing a Hand in GO Mode

## Handoff and unlocking
1. Between turns the device shows the next player's name and position.
2. Hand it over; that player **holds the unlock button for 0.5 seconds** to open their turn, so an accidental tap cannot reveal a screen.
3. Losing focus, switching tabs or locking the phone re-hides the cards and locks the turn again.

## Peeking at cards
- Cards start face down each turn.
- **Hold to Show** (or hold `S` on desktop) reveals them; releasing hides them immediately.

## Taking action
- **Fold** — asks to confirm when checking is free.
- **Check / Call** — checks or calls; hidden when calling puts the player all-in (only **All in** is shown).
- **Min** — minimum legal bet or raise.
- **Bet / Raise** — type an amount or use the − / + steppers (0.5 BB), then submit. With a smallest chip of 100 or more, the bet box and Min label show compact K/M amounts (1,000+ as K, 1M+ as M; exclusively M when the smallest chip is 100K+).
- **Pot** (pot-limit variants, showing **All in** when stack is smaller than pot), **All In**.
- **Show Stacks** reveals opponents' stacks, rounded per the session's stack approximation.
- **Advanced** in the header: timer nudges and structure setup.

## Pineapple discards
Each remaining player unlocks the device privately in turn (one handoff at a time) before their discard modal opens, so no other player's cards are ever exposed:
- **Pineapple** — private pass-around discard before the flop.
- **Crazy Pineapple** — after the flop is dealt, each remaining player unlocks in turn to view the flop and discard.
- **Lazy Pineapple** — on the river before showdown.

## All-ins and showdown
- When everyone remaining is all-in the **All-In View** shows all hands with live win/chop equity.
- In **cash games**, choose **1×**, **2×**, or **3×** (`Run it`) before dealing remaining streets to run multiple non-overlapping boards (tournaments always run 1×).
- Deal the remaining streets, then each board's winner is paid automatically.
- At a normal showdown the same evaluation runs and you tap to deal the next hand (freezeout tournaments end automatically once one player holds all chips).

## Keyboard shortcuts (desktop)

| Key | Action |
| --- | --- |
| `S` (hold) | Show hole cards |
| `F` | Fold |
| `X` | Check |
| `C` | Check / Call |
| `R` | Focus/submit bet or raise |
| `M` | Min |
| `+` / `=` | Raise the amount by 0.5 BB |
| `-` | Lower the amount by 0.5 BB |
| `Shift + A` | All-in (Pot in pot-limit variants) |
