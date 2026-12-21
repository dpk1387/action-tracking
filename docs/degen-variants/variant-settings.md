# Variant Settings & Side Games

Cash games can switch variant or limit mid-session, add persistent side games, and run bomb pots. (In All-In or Fold games **Variant & side games** is disabled.)

## Variant & Side Games (`Advanced → Variant & side games`)
Opens `/variant` during a cash game to switch the active variant or betting limit and configure cash-only side games without resetting the session.

Cash only: in tournaments the link is hidden, and `/variant` shows "Tournaments Are Texas Hold'em Only" with edits disabled.

| Side game | Settings | How it works |
| --- | --- | --- |
| **Kill Pot / Half-Kill** | Disabled, Kill Pot (2× blinds), Half-Kill (1.5× blinds) | After consecutive wins by the same player, the next hand runs at the multiplied blinds with the winner posting the live kill blind. |
| **7-2 Game** | Off / Standard / Mixed | Every other seated player pays the winner when they win with 7-2. Standard is the original flat bounty with no suited bonus. Mixed uses a customizable awards table (see below). |
| **Stand Up / Nit Game** | **Start Nit Game** button, penalty amount (default 5 × BB) | Click **Start Nit Game** to begin tracking who still needs a pot to sit down; once one remaining Nit settles with everyone else, the Nit Game automatically ends until started again. |

### 7-2 Mixed awards table
In **Mixed** mode the table has two columns — hand and reward in BB — and any hand can be listed:

| Hand entry | Meaning | Default reward |
| --- | --- | --- |
| `72` (any suits) | Either 7 and 2, any suits | 10 BB |
| `72o` | Offsuit only | 15 BB |
| `72s` | Suited only | 25 BB |
| `7c 2d` | Specific suits | 50 BB |

More generally: bare ranks (`74`) match any suits, `83o` is offsuit only, `T3s` is suited only, and `5c 4d` matches those exact cards. The first matching row wins.

**Save changes** applies the variant and side games to the session.

## Bomb pots (`Advanced → Bomb pot`)
Run a one-off bomb pot this hand or next without changing the session variant:
- **Boards**: 1, 2 (default) or 3.
- **Variant**: defaults to PLO6 Double Board.
- **Ante**: per player, default 5 × BB.
- **Timing**: this hand when no action has started, or next hand.

## Bomb Pot is the only temp game
The old **Temp Game** scheduling option was removed. To run a one-off different game, use a bomb pot (above) — Bomb Pot is the only degen “temp game” left.
