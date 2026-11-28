# Cash Game Setup

Use **Structure setup** in **Cash** mode to configure seats, poker variants, blinds, antes, straddles, bomb pots, and starting stacks before dealing Hand #1.

## Opening Cash Setup

1. From the home screen, click **Start Poker → Action Tracker Mode**.
2. At the top of **Structure setup**, make sure **Cash** is selected (or switch between **Tournament** and **Cash**).
3. Optionally enter a **Session Name** (for example, `Friday Night Game`).

## Variant, Currency & First Button

At the top of **Structure setup**, configure the core table details:

- **Variant**: Choose from `NLH`, `PLO`, `Short Deck`, `Pineapple`, `Crazy Pineapple`, `Lazy Pineapple`, `Super Hold 'Em`, `PLO5`, `PLO6`, or `PLO8` (or a pre-selected Degen Variant).
  - Betting structure defaults automatically: Omaha variants (`PLO`, `PLO5`, `PLO6`, `PLO8`) play as **Pot Limit**; all other variants default to **No Limit**. You can change the betting structure (including **Fixed Limit** schedules or mid-session **Pot Limit** / **No Limit** switches) later via **Advanced → Temp Game** or **Advanced → Variant & side games**.
- **Currency**: Enter the currency symbol shown next to cash amounts (defaults to `$`).
- **Button**: Choose **Random** or assign the starting Dealer Button (`D`) to a specific seat.

## Players & Starting Stacks

- **Table Size**: Add or remove seats using **- / +** (**2–10** active players). Click the trash icon on a seat card to remove an individual player when more than 2 are seated.
- **Stack Entry Unit (`Chips` | `BB`)**: Use the segmented **Chips | BB** toggle above the seats (defaults to **Chips**) to enter stacks in raw currency/chips or Big Blinds (`bb`). Switching units automatically converts any already-entered stack values.
- **Quick BB Presets & Bulk Set**: Click **`25BB`**, **`50BB`**, **`100BB`**, **`150BB`**, or **`200BB`** to apply common stack depths to all seats immediately, or enter a custom amount and click **Apply to all**.
- **Player Names & Stacks**: Enter each player's name (blank names default to `Player 1`, `Player 2`, etc.) and stack amount.
- **Defaults**: Leaving a stack blank gives that player **100 × big blind** (or **100 × ante** in **Short Deck** and always-on Bomb Pot variants).

## Blinds & Antes

Standard cash games default to `$1 / $2` blinds (`$1` Small Blind, `$2` Big Blind). Note that **Short Deck** uses a single forced **Ante** (`$1` default, posted as a Button Ante) instead of small/big blinds, while **Bomb Pot** and **Double Board Bomb Pot** variants collect only the configured **Bomb pot ante** from all players.

### Ante & Blind Structures

| Option | How It Works |
| --- | --- |
| **No ante** | Only the Small Blind and Big Blind are posted. |
| **Traditional ante** | Every active player posts the configured **Ante** amount each hand. |
| **Big blind ante (BBA)** | The Big Blind posts an extra ante equal to **1 × BB** on behalf of the table. Includes an optional short-handed modifier (**0.5 BB ante when fewer than X players remain**, default threshold `5`, so 2–4 players triggers 0.5 BB) and an optional **No ante (0) for levels 1 through X** toggle. |
| **Big blind half ante (0.5 BB)** | The Big Blind posts an extra ante equal to **0.5 × BB** (rounded up/nearest chip, minimum `1`). |
| **Button ante (BTN 1 BB)** | The Dealer Button posts an extra ante equal to **1 × BB**. |
| **3 blinds** | Adds a live **3rd blind** (`4` default at `$1/$2`, customizable) posted left of the Big Blind. |
| **4 blinds** | Adds live **3rd blind** (`4` default) and **4th blind** (`8` default) left of the Big Blind. |

## Straddles & Bomb Pots

For standard non-bomb-pot cash games (excluding Short Deck):

- **Allow straddle**: Enables players in eligible seats to post a live straddle (`2 × highest blind`).
- **Allow multi-straddle (re-straddle)**: Allows consecutive re-straddles after an initial straddle.
- **Every hand is a bomb pot**: Forces every hand in the cash session to skip preflop blinds/betting and deal directly to the flop after every player posts the configured **Bomb pot ante** (default `5 × BB`). You can also trigger one-off or scheduled bomb pots mid-session from **Advanced → Bomb pot** or **Advanced → Temp Game**.

## Starting the Session

Click **Save & Start Game** to launch the table with your cash structure. If you edit the setup mid-session from **Advanced → Structure setup**, your changes apply cleanly to the ongoing session.

## Related Pages

- [Recording Actions](recording-actions.md)
- [Managing Players](managing-players.md)
- [Variant Settings & Side Games](../degen-variants/variant-settings.md)
