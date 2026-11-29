# Variant Settings & Side Games

Cash games can switch variant or limit mid-session, add persistent side games, run bomb pots and schedule temporary games.

## Variant & Side Games (`Advanced → Variant & side games`)
Opens `/variant` during a cash game to switch the active variant or betting limit and configure cash-only side games without resetting the session.

Cash only: in tournaments the link is hidden, and `/variant` shows "Tournaments Are Texas Hold'em Only" with edits disabled.

| Side game | Settings | How it works |
| --- | --- | --- |
| **Kill Pot / Half-Kill** | Disabled, Kill Pot (2× blinds), Half-Kill (1.5× blinds) | After consecutive wins by the same player, the next hand runs at the multiplied blinds with the winner posting the live kill blind. |
| **7-2 Game** | Enable, base reward (default 10 × BB), optional suited bonus | Every other seated player pays the winner when they win with 7-2. |
| **Stand Up / Nit Game** | Enable, penalty amount (default 5 × BB) | Tracks who still needs a pot to sit down; the last player standing pays the penalty. |

**Save changes** applies the variant and side games to the session.

## Bomb pots (`Advanced → Bomb pot`)
Run a one-off bomb pot this hand or next without changing the session variant:
- **Boards**: 1, 2 (default) or 3.
- **Variant**: defaults to PLO6 Double Board.
- **Ante**: per player, default 5 × BB.
- **Timing**: this hand when no action has started, or next hand.

## Temp games (`Advanced → Temp Game`)
Schedule a different variant or limit for a set period:
- **Variant**: Hold'em, Omaha 4/5/6, Crazy Pineapple, Short Deck, Pineapple, Super Hold'em, Dramaha, Omaha Hi/Lo.
- **Limit**: No Limit, Pot Limit or Fixed Limit.
- **Bomb pot / boards**: 1–3 boards, or double board for non-bomb hands.
- **Timing**: this hand, next hand (with a duration), every N hands (interval and start/end), or specific hands (`10, 20, 30`).
- Overlapping plans are flagged, active plans can be deleted, and **Revert to Base Game** restores the original game.
