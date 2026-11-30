# Troubleshooting

## The session lost earlier hands
Resuming a saved session restores its hand history; hands from before the save stay in the list, and save merges by hand number. If a hand is still missing, check you resumed the same session rather than starting a fresh one from the same structure.

## Levels do not change
The clock only runs while the table is active and unpaused. In tournaments check whether **Pause** is on, and use **Next level** or **Set level** to move manually; a saved session's clock resets to the stored time on load.

## Short deck shows no big blind
Short deck has no blinds: only the dealer badge (**D**) is shown, and everyone posts the per-player ante from the blind schedule. If nothing is posted, the active level's small blind (ante) or big blind (button total) is zero — fix the level in the blind schedule.

## Ante looks doubled for the button
The button's commitment is the ante plus the extra button post. That total is the schedule's big blind column by design; the other players post only the small blind column.

## Bets are rejected by chip denominations
Tournament bets must be payable with the configured chips. Lower the bet or add the missing denomination under **Structure setup → Chip denominations**.

## Calling is not offered
If the call would put the player all-in, only **Fold** and **All In** appear.

## The raise button will not accept the amount
Raise amounts are totals for the street and must reach the legal minimum (the current bet plus the last raise). Use **Min** for the exact minimum.

## Cards will not reveal in GO Mode
Hold the unlock button for the full 0.5 seconds. Cards hide again on release, on losing focus, or when the device locks. A PIN, if set, must be entered first.

## The tournament clock kept running while away
Clock time only advances while the app is open; it freezes when the session is saved and is restored on resume.

## Export is missing hands
Only completed hands export. The PokerStars file needs at least one hand to be valid; export again after the next hand if the file seems empty.

## Choices are greyed out
The reason appears under the disabled control — for example late registration closed, the rebuy cap exceeded, or a freezeout format.
