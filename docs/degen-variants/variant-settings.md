# Variant Settings & Side Games

Beyond the 12 Degen Variants, Action Tracker Mode lets cash games enable persistent side games, change variants or limits mid-session, trigger one-off bomb pots, or schedule temporary game rotations.

## Variant & Side Games Setup (`Advanced → Variant & side games`)

The **Variant & Side Games Setup** page (`/variant`, opened via **Advanced → Variant & side games** during a **Cash** game) lets you switch the table's active variant or betting structure (**No Limit** or **Pot Limit**) mid-session and configure persistent cash-only side games without resetting the session.

> **Cash-only restriction**: **Variant & side games** (`/variant`) cannot be accessed in **Tournament** mode—the link is hidden from tournament menus, and navigating directly to `/variant` during a tournament displays `"Tournaments Are Texas Hold'em Only"` with variant and side-game edits disabled.

### Supported Cash Side Games

| Side Game | Settings | How It Works |
| --- | --- | --- |
| **Kill Pot / Half-Kill** | `Disabled`, `Kill Pot (2x Blinds)`, `Half-Kill (1.5x Blinds)` | Tracks consecutive pot wins. When a player wins consecutive pots, the next hand activates a Kill/Half-Kill at `2x` or `1.5x` blinds with that winner posting the forced live kill blind. |
| **7-2 Game** | **Enable**, **Base Reward** (`10 × BB` default), optional **Suited Bonus** | Awards a table bounty from every other seated player whenever someone wins a hand with `7-2` (or an elevated payout if configured for `7-2` suited). |
| **Stand Up / Nit Game** | **Enable**, **Penalty Amount** (`5 × BB` default) | Tracks which players still need to win a pot to "sit down." The last player left standing pays the configured penalty. |

Click **Save changes** to apply the updated variant or side games to the session.

## One-Off & Recurring Bomb Pots (`Advanced → Bomb pot`)

During any cash game, open **Advanced → Bomb pot** to run an immediate or next-hand Bomb Pot without permanently switching your session variant:

- **Board Count**: Choose `1`, `2` (default **Double Board**), or `3` boards.
- **Default Variant**: Defaults to **PLO6 Double Board** (`plo6`) or your selected bomb-pot setup.
- **Ante Amount**: Set the per-player bomb pot ante (`5 × BB` default).
- **Timing**: Apply **This Hand** (when no action has started yet) or schedule for **Next Hand**.

## Temporary Game Scheduling (`Advanced → Temp Game`)

Open **Advanced → Temp Game** during a cash session to schedule temporary variant rotations (such as dealer's choice orbits or periodic PLO6 Double Board Bomb Pots):

- **Game Variant**: Select from `Texas Hold'em`, `Omaha 4`, `Omaha 5`, `Omaha 6`, `Crazy Pineapple`, `Short Deck (6+)`, `Pineapple`, `Super Hold'em`, `Dramaha`, and `Omaha Hi/Lo (8 or Better)`.
- **Limit Type**: Choose **No Limit**, **Pot Limit**, or **Fixed Limit**.
- **Bomb Pot & Board Options**: Toggle **Bomb Pot** (`1–3` boards) or **Double Board** (for non-bomb-pot hands), and customize blinds or antes for the temporary game.
- **Schedule Timing**:
  - **This Hand**
  - **Next Hand** (and choose duration in hands)
  - **Every N Hands** (recurring interval with optional start/end hand)
  - **Specific Hands** (comma-separated hand numbers, e.g. `10, 20, 30`)
- **Overlap Checking & Revert**: Warns if a new plan overlaps an existing scheduled plan, lists active plans for deletion, and provides a one-click **Revert to Base Game** action.
