# Troubleshooting

Answers to common questions and issues across Action Tracker Mode, GO Mode, Degen Variants, and Tournament Director.

## Setup & Rules

### Why can't I select Fixed Limit in Structure setup?
In **Structure setup**, betting limits are chosen automatically by variant (`Pot Limit` for `PLO`, `PLO5`, `PLO6`, `PLO8`; `No Limit` for all other variants). To run **Fixed Limit** hands during a cash game, open **Advanced → Temp Game** and set **Limit Type** to **Fixed Limit** (or load a saved `.json` Fixed-Limit structure).

### Why can't I open Variant & Side Games during a tournament?
**Variant & side games** (`/variant`)—along with cash side games (**Kill Pot**, **7-2 Game**, **Stand Up / Nit Game**) and mid-session **Temp Game** rotations—cannot be accessed in **Tournament** mode and is restricted strictly to **Cash** games.

### Why are some Degen Variants missing in GO Mode?
Degen Variants (`2nd Best`, `Win the Button`, `Deuces Wild`, `3-2-1`, `Ocean`, `Red River`, `Bomb Pot`, `Double Board Bomb Pot`, `Naked Hold 'Em`, `Pirate Poker`, `Mandatory 3-Bet`, and `Mandatory Raise`) require live table tracking and are **not supported in GO Mode**. Start them from **Start Poker → Degen Variants (NLH)** instead.

### Why didn't my tournament breaks appear in GO Mode?
GO Mode automatically skips scheduled break rows and chip-race color-up rows so pass-and-play hands flow without stopping the game.

## Gameplay & Action Recording

### Why is the Call button disabled or greyed out?
Check whether you are playing **Mandatory 3-Bet** (preflop limping/calling is blocked until a 3-bet occurs) or **Mandatory Raise** (calling/limping is blocked on every street until a raise happens, unless facing an all-in). Also verify that the player is not attempting a short call when **All-in** is required instead.

### Why can't a player re-raise after someone went all-in?
If an all-in bet was a **short all-in** (smaller than a full minimum raise), players who have **already acted** on the current street cannot reopen the betting—only players who have not acted yet can raise.

### Why won't the Fold button fold immediately?
When a player faces no bet (`toCall === 0`), clicking **Fold** (or pressing `F` once) arms **Confirm muck?** to prevent accidental folds when checking is free. Click/press again to confirm the muck, or click **Check**.

### Why can't a player cash out part of their chips?
Cash games enforce a **No Ratholing** rule—cashing out always removes the player's **full current stack**.

### Why aren't Run It 2x / Run It 3x options showing on an all-in?
Multi-board runouts (**Run It 2x** / **Run It 3x**) are available only on eligible **Cash** all-ins before the river and are disabled in tournaments and variants like **Red River**.

## GO Mode Privacy & PINs

### A player forgot or got locked out of their 3-digit PIN
Entering **3 incorrect PINs** locks the keypad for **30 seconds** and reshuffles the keypad buttons. Wait 30 seconds and try again, or have the player open **Settings** during their unlocked turn to change or turn off their PIN.

### Why did the screen re-lock in the middle of a turn?
GO Mode automatically locks the turn back to the hold-to-open screen if the **Auto-Lock Turn** idle timer expires (default `60 sec`) or if the device switches browser tabs / loses window focus.

## Tournament Director & Exports

### Why is Re-Entry, Rebuy, or Late Reg unavailable or hidden in Tournament Director?
- **Late Reg** closes automatically once the current blind level exceeds the configured **Allowed through Level X** cutoff.
- **Re-Entry** is displayed in the dock only for **Re-Entry** tournaments while late registration remains open.
- **Rebuy** is displayed in the dock only for **Rebuy** tournaments while the rebuy level cutoff has not passed.

### Why don't I see table balancing or breaking table tools?
Tournament Director tracks field size, named rosters, busts, rebuys, bounties, clocks, and payouts at the event level; seat-by-seat table balancing and breaking-table modals are not wired into the live director dock.

### Why didn't my in-progress sessions appear on another device?
Local browser storage saves sessions only on the current device. Click **Sign in to access cloud saved sessions** on the home screen to sync in-progress tracker and director sessions to your account.
