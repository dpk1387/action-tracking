# Tournament Director Setup

Configure every rule, blind level, player roster, and payout bracket in the **Tournament Director Setup** modal before starting the clock (or edit anytime mid-tournament via **Structure**).

The setup modal contains **4 tabs**:

## 1. General & Rules

- **Tournament Name**: Custom event title shown on the clock and TV View.
- **Format (`5` formats)**:
  - **Freezeout** — Single-entry tournament; no re-entries or rebuys.
  - **Re-Entry** — Eliminated players can buy back in up to **Max Re-Entries** (`0` = unlimited).
  - **Rebuy** — Configure **Rebuy Cost**, **Rebuy Chips**, optional **Add-On** (**Price**, **Chips**), and **Rebuy Rules** (**Cutoff Level**, **Max Stack to Rebuy**, and **Max Rebuys per Player**).
  - **Bounty** — Fixed cash **Bounty Amount** awarded per elimination.
  - **Mystery Bounty** — Configure **Bounty Pool %** (portion of buy-in allocated to mystery envelopes), **Activation Phase** (`In the Money (ITM)` or `Remaining Field Size`), and the **Mystery Bounty Envelopes** tier table (use **Auto-Balance** to distribute envelope values to match the live bounty pool).
- **Buy-In & Starting Stack**: Set entry buy-in (`$`) and starting chip stack (`10,000` default, or `200 × smallest chip`).
- **Late Registration**: Toggle on/off and set **Allowed through Level X**.
- **Registration Method**:
  - **Enter player names now** — Manage named seats on the **Players Roster** tab from the start.
  - **Enter when approaching / reaching ITM** — Run quickly with **Total Players** count at the start and enter final player names once approaching the money (see [Managing Players](managing-players.md)).

## 2. Levels & Chips

- **Ante Format**: Choose **Big Blind Ante (BBA)**, **Button Ante (BTN 1 BB)**, or **No Ante**. Includes BBA modifiers for short-handed 0.5 BB antes (fewer than `X` players) and no antes during early levels (`1` through `X`).
- **Blind Structure Presets & Chip Denominations**: Pick physical chips with the **Chip Denomination Picker**, or apply a quick **Blind Structure** preset (**Balanced (16)**, **Turbo (12)**, or **Deep (20)**).
- **Blind Structure Generator**:
  - Choose **Structure Speed** (**Deep**, **Balanced**, or **Turbo**), desired duration, level minutes, and break frequency (**Break every X levels**, **Break duration**, or **Color-up breaks only**).
  - Click **Generate Schedule** to build the blind and break table.
- **Blind Schedule Editor**: Add, delete, edit, or drag-and-drop reorder levels and breaks; configure **Color-Up / Chip Race** breaks specifying the retired chip and replacement chip.
- **Saved Presets**: Save custom structures locally, load saved templates, or export/import `.json` presets.

## 3. Players Roster

- **Named Roster Mode**: Add players one by one, paste a multi-line player list for bulk entry, or adjust player count.
- **Deferred ITM Roster Mode**: Set the initial **Total Players** field count without typing names up front.

## 4. Payout Structure

- **Auto Payout Engine**:
  - Choose **By # Places Paid** or **By % of Field** (e.g., top `15%`). Generates clean **whole-percentage payouts** for small and medium fields (up to `30` paid places), switching to two-decimal percentages only for larger fields (`> 30` paid spots).
  - Adjust the **Steepness** slider (`1` flat to `5` top-heavy) to tune how prize money concentrates at the top.
- **Custom Bracket Ranges**: Edit individual places or grouped ranges (e.g., `4th–6th`), switch payouts between **`% of Pool`** and **`Fixed $`**, or add/remove payout rows.
- **Simultaneous Eliminations Rule**: Choose how multi-player bustouts on the same hand resolve payout spots:
  - **Split Evenly** — Combines and evenly splits the prize money of the tied payout spots.
  - **Rank by Stack** — Assigns higher finishing rank to the player who started the hand with the larger stack.

Click **Start Tournament** when ready (or **Update Structure** if editing an active tournament).
