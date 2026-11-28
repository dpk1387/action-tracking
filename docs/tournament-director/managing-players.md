# Managing Players in Tournament Director

Track eliminations, process late registrations, issue re-entries or rebuys, and enter player names when approaching the money from the **Director Control Dock**.

## Recording Bustouts (`Record Bust` & `Field -`)

- **Record Bust** *(shown in named-roster tournaments and automatically once the money bubble bursts in deferred ITM events)*: Opens the **Record Elimination** dialog:
  - Choose **How many busted on the same hand**: **`1`**, **`2`**, **`3`**, or **`4+`** simultaneous eliminations.
  - When using named rosters, select each busted player using the searchable player dropdown (`Combobox`).
  - For simultaneous bustouts (`2+`), if the **Simultaneous Eliminations** setting is **Rank by Stack**, you can order players by starting stack size (or use **Split Evenly** to split tied ITM payouts automatically).
  - In **Bounty** or **Mystery Bounty** events, select the knockout player (`Killer`) and, once Mystery Bounty phase is active, draw/assign a mystery envelope from the live envelope pool.
- **`Field -`** *(shown in deferred ITM tournaments before the money bubble)*: Quick one-click button to decrement the remaining field count by 1 before individual ITM names are entered.

## Late Registration (`Late Reg`)

Available while **Late Registration** is enabled and the current level has not passed the configured late registration cutoff:

1. Click **Late Reg** in the Director Control Dock.
2. Enter one or more new player names (or increment the field count when using deferred ITM registration).
3. Confirm to add the player(s) to the active field and update the live prize pool and payout brackets automatically.

## Re-Entry (`Re-Entry`)

Available—and displayed in the dock—only in **Re-Entry** tournaments while late registration remains open (hidden when closed or in other tournament formats):

1. Click **Re-Entry**.
2. Select an eliminated player who has remaining re-entry eligibility (within **Max Re-Entries**, or unlimited if set to `0`).
3. Confirm to return them to the active field, increment total entries/prize pool, and recalculate payouts.

## Rebuy & Add-On (`Rebuy`)

Available—and displayed in the dock—only in **Rebuy** tournaments while the rebuy window remains open:

1. Click **Rebuy**.
2. The modal presents a player checklist and automatically enforces configured **Rebuy Rules** (**Cutoff Level**, **Max Stack to Rebuy**, and **Max Rebuys per Player**).
3. Record single rebuys or apply **Add-On** purchases to update total chips in play, average stack, and prize pool.

## Entering Names Near the Money (`Enter Names`)

If you started the event with **Enter when approaching / reaching ITM** registration:

1. Click **Enter Names** in the Director Control Dock whenever players are ready to be tracked individually (such as near the money bubble).
2. Enter the names of the remaining active players matching the live field count.
3. Once saved, the tournament switches smoothly to named-player bust tracking and final payout assignments.

## Note on Table Balancing

The current Tournament Director tracks field totals, player rosters, bustouts, payouts, and the tournament clock across the entire event. Automated multi-table seat assignments, table-balancing prompts, and breaking-table tools are **not** active in the live Tournament Director interface.
