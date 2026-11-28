# Tournament Setup

Use **Structure setup** in **Tournament** mode to configure a single-table tournament (`2–10` seats) with escalating blind levels, chip denominations, pacing schedules, re-entries or rebuys, bounties, and an optional action clock.

> **Looking to run a multi-table tournament clock without tracking individual hands?** See [Tournament Director Setup](../tournament-director/tournament-setup.md).

## Opening Tournament Setup

1. From the home screen, click **Start Poker → Action Tracker Mode**.
2. At the top of **Structure setup**, select **Tournament**.
3. Optionally enter a **Session Name** and pick your **Variant** (defaults to **NLH**; Omaha variants automatically use Pot Limit).
4. Use **Saved structures** in the top-right to load a previously saved preset, import a `.json` preset file, or save/export your current setup.

The tournament setup screen is organized into four collapsible sections:

## 1. Players & Buy-in

- **Seats (`2–10`)**: Adjust seat count with **- / +**. In tournaments, each seat card also includes an **Occupied / Empty** toggle so you can reserve empty seats for late registration. At least 2 occupied seats are required to start.
- **Stack Entry Unit (`Chips` | `BB`)**: Use the segmented **Chips | BB** toggle (defaults to **Chips**; disabled in always-on Bomb Pot variants) to enter starting stacks in raw chips or Big Blinds (`bb`). Switching units converts entered stacks cleanly.
- **Quick BB Presets & Bulk Set**: Click **`25BB`**, **`50BB`**, **`100BB`**, **`150BB`**, or **`200BB`** to set every seat's stack at once, or enter a custom value and click **Apply to all**. Blank stacks default to **200 × smallest chip** (`100` in BB entry mode, or `100 × BB` at Level 1).
- **Starting button**: Choose **Random** or a specific seat number for Hand #1.
- **Buy-in**: Enter the tournament buy-in amount (`50` default).
- **Tournament Format**:
  - **Standard (Freezeout)** — Single entry; eliminated players are out.
  - **Re-Entry** — Eliminated players can re-enter up to **Max re-entries** (`0` = unlimited). Late registration must still be open if enabled.
  - **Rebuy** — Configure **Rebuy cost**, **Rebuy chips**, optional **Add-on** (**Allow add-on**, **Add-on cost**, **Add-on chips**), and **Rebuy rules** (**Cutoff level**, **Max stack to rebuy** cap, and **Max rebuys per player**).
  - **Bounty** — Configure a fixed **Bounty** amount awarded per knockout.
  - **Mystery Bounty** — Enables Mystery Bounty payouts for knockouts.
- **Late registration**: Toggle **Late registration** on/off and set **Allowed until end of Level X** (`3` default).

## 2. Tournament Structure & Pacing

- **Chip denominations**: Select the physical chips in play (used to auto-generate valid blind levels and validate bets).
- **Level timing**: Choose how levels advance:
  - **Minutes** — Countdown clock per level (minimum `3` minutes; default `15` min).
  - **Hands** — Advance every *N* completed hands (minimum `2`; default `15`).
  - **Orbits** — Advance every *N* dealer-button orbits (minimum `1`; default `2`).
- **Level Pacing & Blind Structure Generator**:
  - Pick a speed preset: **Turbo** (`12` levels), **Balanced** (`16` levels), or **Deep** (`20` levels).
  - Set your **Desired total duration** (minutes, hands, or orbits) and break interval (**Break every X levels**, **Break duration** in minutes, or **Color-up breaks only**).
  - Click **Generate Blind Schedule** to populate the schedule below automatically.

## 3. Blinds, Antes & Schedule

- **Ante structure**:
  - **No ante**
  - **Traditional ante**
  - **Big blind ante (BBA)** (includes optional **0.5 BB ante when fewer than X players**, default `5`, and **No ante (0) for levels 1 through X**, default `2`)
  - **Big blind half ante (0.5 BB)**
  - **Button ante (BTN 1 BB)**
- **Blind Schedule Editor**: Edit any level's small blind, big blind, ante, or custom duration; drag rows to reorder; add new blind levels or **Breaks**; and toggle **Color-up / Chip Race** breaks (specify the retired chip and replacement chip denomination).
- **Note**: In **GO Mode**, scheduled break rows and chip-race color-up rows are automatically skipped so play continues without clock stops.

## 4. Advanced (Action Clock, Shot Clock & Eliminations)

Open **Advanced** to configure tournament tiebreakers and player decision clocks (**Note**: GO Mode does not use the Action Clock):

- **Simultaneous Eliminations**: Choose how players eliminated on the exact same hand finish:
  - **Equal Rank** — Simultaneous eliminations receive the same finishing rank (and split tied payout positions).
  - **Rank by Stack** — The player with the larger chip stack at the start of the hand finishes higher; players tied in starting stack finish with the same rank.
- **Off (No clock)** — No turn timer.
- **Call the clock** — Players or the tracker can manually start a countdown when a player tanks (default **30s**).
- **Time banks (Shot clock)** — Automatic countdown on every turn:
  - **Single timer**: One duration for all streets (default **30s**).
  - **Split (Preflop / Postflop)**: Separate preflop (default **20s**) and postflop (default **40s**) timers, with an option to split **Flop / Turn / River** individually (each defaults to **40s**).
  - **Time bank chips**: Set **Initial time banks per player** (default `3`), **Seconds added per bank** (default `+30s`), and scheduled time bank add-ons (after a specific level or during a specific break).
- **Expiration behavior**: If a player's clock runs out (and no time bank is used), the tracker automatically **Checks** when facing no bet or **Folds** when facing a bet.
- **Timer Freeze on Save**: When you click **End Session → Save Session**, the tournament level clock is completely frozen while you are away from the game, ensuring no time elapses until you re-open and resume play.

## Starting the Tournament

Click **Save & Start Game** to deal Level 1, Hand #1. You can adjust levels, add pre-planned levels, or edit the structure mid-tournament from the **Advanced** menu.
