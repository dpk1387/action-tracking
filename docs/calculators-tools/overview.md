# Calculators, Tools & Bankroll Overview

Open **Calculators & Tools** from **Bankroll & Tools → Calculators** (or jump directly to **Range Trainer** or **Bankroll & ROI** from the home screen) and switch between **Calculators**, **Tools**, and **GTO**.

## Bankroll & ROI (`/bankroll`)
Open **Bankroll & ROI** from **Bankroll & Tools** or the top header **Bankroll** button:
- **Unified Profit Curve** — Interactive SVG equity curve combining Live Games, Play Bots sessions, saved Club MTT finishes, and manually logged live/online entries.
- **Alias Matching** — Configure your live table player names so completed Action Tracker sessions automatically roll into your bankroll history.
- **Cross-Device Cloud Sync** — Signed-in accounts sync bankroll entries and player aliases across devices.

## Calculators
- **Pot Odds** — Compute exact draw equity, required price, call EV, and implied odds.
- **ICM** — Three-column Malmuth-Harville ICM table (payouts, remaining chip stacks, and ICM value with difference vs. payout across up to 10 rows).
- **EV & MDF** — Calculate bluff break-even fold equity, minimum defense frequency (MDF), and combined play EV.
- **SPR & Sizing** — Evaluate stack-to-pot ratio, M-ratio depth, and geometric all-in bet sizing.
- **Side Pots** — Calculate multi-way all-in side pots, player eligibility, and winner splits.
- **Bankroll & RoR** — Estimate risk of ruin, hourly EV, variance bands, and recommended buy-in depth.

## Tools
- **Hand Equity** — Run exact hand-vs-hand and range-vs-range equity calculations with custom board and dead cards. Guaranteed-chop hands (`0%` outright win, `100%` tie equity) display **`S`** (`Split`) instead of `0%`.
- **Leak Finder & Replay** — Aggregate saved hands across Action Tracker, Bots, Completed Sessions, and Private Club Tables with **table-size-aware GTO benchmarks** (weighting **Heads-Up**, **6-Max**, and **9-Max** dynamically by active players dealt into each hand rather than assuming one fixed table size for an entire game). Includes automated leak diagnostics (`VPIP`, `PFR`, `3-Bet`, `Fold to 3-Bet`, `ATS`, `Flop C-Bet`, `Fold to C-Bet`, `WTSD`), direct links into targeted **Range Trainer** review/quiz spots, positional `Net BB` and `BB/100` breakdowns, biggest winning/losing hands, and the animated street-by-street **Hand Replayer**.
- **Rake & Tip** — Measure the hourly and BB/100 impact of pot rake, caps, time rake, and dealer tips.
- **Starting Stack** — Generate balanced per-player chip distributions using either explicit chip **Denominations** (with total set counts) or **Blank** chip colors (assigns standard values using starting blinds and avoids inefficient `10`, `50`, `10k`, and `50k` denominations unless required).
- **Settlement** — Enter cash-game buy-ins and cashouts to generate minimum-transfer payout instructions.
- **Payouts** — Design tournament prize pool payouts with a continuous steepness curve.
- **Blind Structure** — Build **Deep**, **Balanced**, or **Turbo** tournament blind schedules with configurable breaks and color-ups.

## GTO (`/trainer`)
- **GTO Range Trainer** — Study preflop and postflop GTO concepts across three workspaces:
  - **Built-in Library & Preflop Trainer**: Filter and study built-in preflop charts by **Table Size** (**Heads-Up**, **6-Max**, **9-Max**), **Scenario** (`RFI`, `Facing Open`, `BB Defense`, `Facing 3-Bet`, plus **MTT / ICM**, **Short Deck (6+)** on a `9×9` grid, and **PLO4** tiers), and **Stack Depth** (**100 BB**, **50 BB**, **25 BB**), with RNG grading and direct leak-linked review/quiz URLs.
  - **Custom Range Builder**: Paint mixed frequencies across the 13×13 grid, import/export standard notation, and sync custom charts to your account.
  - **Postflop & Board Lab**: Run **Range vs Range Board Texture** analysis (Monte Carlo equity, range edge, nut advantage, 12-bucket hand class breakdown, and solver C-Bet frequency/sizing guidance) and practice **Flop / Turn / River C-Bet & Defense** quiz scenarios with MDF and pot-odds explanations.
- **Push/Fold Nash** — Browse 13×13 Nash push and call-vs-jam charts by effective BB depth and position.
