# Managing Players

Handle seating changes, buy-ins, rebuys, cashouts, late registrations, re-entries, add-ons, and bustouts at any point during a live session.

## Cash Game Player Management

### Rebuy / Cash Out

Click **Rebuy / Cash out** in the top toolbar to manage chips for seated cash players:

- **Rebuy / Top up**: Add chips to any active player's stack (or give a busted player a fresh stack). Enter an amount directly or use the **100 BB** / **Match big stack** shortcuts when available. Changes take effect on the next hand (or immediately if between hands).
- **Cash out (Leave Table)**: Removes a player from the table and records their final stack in session results.
  - **No Ratholing Rule**: Cashouts always take the player's **full current stack**. Partial cashouts (ratholing) are not permitted.

### Adding a New Player Mid-Session

1. Open **Advanced → Add player**.
2. Enter the new player's name and starting stack (defaults to `100 × big blind` if left blank).
3. Choose **Seat left of** to insert the player immediately clockwise from an existing seat (up to the table limit of **10** players).
4. The new player joins cleanly on the next hand (or immediately if between hands).

## Tournament Player Management

Tournament player actions are accessed from the **Advanced** menu (and are automatically disabled when eligibility windows close):

### Late Registration

1. Open **Advanced → Late reg** (enabled when **Late registration** is active and the current blind level has not passed the **Late reg level** cutoff).
2. Either fill an existing **Empty** seat or add a new seat (up to **10** seats), enter the player's name and starting stack (defaults to the tournament starting stack), and confirm.

### Re-Entry

1. Open **Advanced → Re-entry** (available in **Re-Entry** tournaments while within the late registration window).
2. Select an eliminated player who has not exceeded **Max re-entries** (`0` = unlimited).
3. Confirm to restore them to a seat with a fresh starting stack.

### Rebuy & Add-On

1. Open **Advanced → Rebuy / Add-on** (available in **Rebuy** tournaments while rebuys or add-ons remain eligible).
2. Review each player's eligibility. The dialog automatically enforces configured rebuy rules:
   - **Cutoff level**: Rebuys close after the configured level ends.
   - **Stack cap**: Players whose stack exceeds the **Max stack to rebuy** threshold cannot rebuy.
   - **Max rebuys**: Blocks rebuys once a player reaches their rebuy limit.
3. Process single/double rebuys or apply a one-time **Add-on** (when **Allow add-on** is enabled).

## Bust Recovery (Single Survivor Check)

If a hand ends with only **one** player holding chips (everyone else busted):

- **In standard Freezeout / Bounty / Mystery Bounty tournaments**: The **Game Over** summary screen appears with final placements, prize pool details, and export tools.
- **In Cash Games, Re-Entry tournaments (while open), or Rebuy tournaments (while eligible)**: The **Bust Recovery** dialog opens so busted players have a chance to rebuy or re-enter before closing the game:
  - Choose **Rebuy / Re-enter** to restore busted players.
  - Choose **Keep playing anyway** to continue the session.
  - Choose **End tournament** (or end the cash session) to finalize results and proceed to the **Game Over** screen.
