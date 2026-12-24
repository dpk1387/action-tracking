# Troubleshooting

## The session lost earlier hands
Resuming a saved session restores its hand history; hands from before the save stay in the list, and save merges by hand number. If a hand is still missing, check you resumed the same session rather than starting a fresh one from the same structure.

## Levels do not change
The clock only runs while the table is active and unpaused. In tournaments check whether **Pause** is on, and use **Next level** or **Set level** to move manually; a saved session's clock resets to the stored time on load.

## Short deck shows no blinds
Short deck has no blinds: player tags show **Ante** and **BTN**, and the small-blind seat acts first preflop. Setup uses **Ante** (per-player ante) and **Button Ante** (button's total commitment) directly instead of small/big blinds. If nothing is posted, check those two columns in the schedule.

## Ante looks doubled for the button
The button's commitment is the per-player ante plus the extra button post. That combined total is the schedule's **Button Ante** column by design; the other players post only **Ante**.

## Bets are rejected by chip denominations
Tournament bets must be payable with the configured chips. Lower the bet or add the missing denomination under **Structure setup → Chip denominations**.

## Calling is not offered
If calling equals or exceeds moving all-in, only **Fold** and **All In** appear so there is no redundant Call button.

## Table chip total does not match
Tap **Verify total** in the Action Tracker toolbar to compare active stacks, pending entries, and any active pot against expected buy-ins/entries, or enter corrected stacks directly if someone's physical chip count is off.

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

## Signed in but data does not sync
Signing in saves your data to your account: the local stores are mirrored to the cloud, owner-scoped to your account, and there is no local-only fallback user. If a signed-in account shows no sessions on another device, the deployment may be missing its security rules: the project's `firestore.rules` (owner-scoped — you can only read and write your own documents) must be deployed by the project owner for account sync to work. This cannot be fixed from the app itself.
- Check you are signed in with the same account on both devices.
- Guests are intentionally local-only: sign in to follow your data across browsers.

## Google Sheets export blocked (school accounts)
**Export to Google Sheets** uses the Google Sheets API, and on some school/managed accounts that needs the app approved by the account admin. If the export fails or hangs on sign-in, use **Export Excel (.xlsx)** instead: it produces the same Hands/Stats (and Notes) tabs, opens natively in Google Sheets with formatting kept, and needs no sign-in or OAuth approval.

## Voice control does nothing — or the wrong thing
Voice control needs microphone permission and works best in Chrome/Edge; check the browser's site permissions if tapping the mic does nothing. Commands apply to the current player only and must be the whole utterance ("I need to call someone" will not register; "call" will). There is no confirmation prompt — undo a mistaken voice action with `Ctrl+Z`. Fraction-of-pot phrasings ("half pot") are not understood.

## Controls look missing in All-In or Fold
That is intentional: in AoF preflop only Fold and All-In are shown and usable, shortcuts are `F`, `Shift+A`, and `Ctrl+Z`, and **Variant & side games** is disabled.

## WebRTC voice or audio fails when camera permission is denied
Club table calls connect audio-only even when camera access is unavailable or blocked. Make sure microphone permission is allowed in browser site settings (and inside any embedded preview frame), then click **Join Audio** or retry voice in the table call bar.
