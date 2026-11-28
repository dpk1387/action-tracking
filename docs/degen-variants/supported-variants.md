# Supported Variants

All **12 Degen Variants** play as **No-Limit Hold'em** (`2` hole cards per player) with special house rules enforced by the tracker.

## Standalone Variants (`3`)

### 2nd Best (`second_best`)
- **Rule**: The **second-best hand at showdown** wins the pot (not the best hand).
- **Special behavior**: If a pot is won without showdown (everyone else folds), the last remaining player wins as usual. When evaluating ties for best vs. second-best hands, the tracker awards the pot to the second-ranking showdown hand(s).

### Win the Button (`win_button`)
- **Rule**: Instead of rotating clockwise by one seat, the **winner of each hand receives the Dealer Button (`D`)** for the next hand.
- **Ties / Multi-way splits**: If multiple players split the pot, the button is assigned according to table/winner order for the next hand.

### Deuces Wild (`deuces_wild`)
- **Rule**: Every **2** (deuce) in hole cards or on the community board acts as a **wild card** and can substitute for any rank and suit to make the strongest possible hand (including **Five of a Kind**).
- **Pocket Deuces (`22`) Auto-Redeal**: If a player is entered with **pocket deuces (`22`)**, the tracker immediately alerts the table that hole cards must be shown, awards the **blinds and antes** to that player, and advances to a redealt hand.

## More Cards (`3`)

### 3-2-1 (`three_two_one`)
- **Rule**: Changes the community board dealing cadence to **3 cards on the Flop**, **2 cards on the Turn**, and **1 card on the River** (**6 total community cards**).
- **Showdown**: Players make their best 5-card hand using their 2 hole cards and the 6-card board.

### Ocean (`ocean`)
- **Rule**: Plays standard Flop (`3`), Turn (`1`), and River (`1`), followed by an extra **6th Street ("Ocean")** community card (`6` board cards total) and a **final post-river betting round** before showdown.

### Red River (`red_river`)
- **Rule**: Whenever the **River** card is **red** (`♥` or `♦`), another betting round takes place and **another River card** is dealt—repeating until a **black** card (`♠` or `♣`) lands on the river.
- **Note**: Because the number of river cards is open-ended, **Run It 2x / 3x** multi-board runouts are disabled in Red River.

## Bomb Pots (`2`)

### Bomb Pot (`bomb_pot`)
- **Rule**: **Every hand** is a single-board bomb pot. No small blind, big blind, or preflop betting occurs—every player posts the configured **Bomb pot ante** (fixed in cash games; escalating by level in tournaments) and play begins immediately on the **Flop**.

### Double Board Bomb Pot (`double_board_bomb_pot`)
- **Rule**: **Every hand** is a **double-board** bomb pot (`Board A` and `Board B`). Players post the bomb pot ante, see two separate 3-card flops immediately, and split each pot between the winning hand on `Board A` and the winning hand on `Board B` (`1/2` pot each; odd chips handled automatically).

## Extra Information (`2`)

### Naked Hold 'Em (`showtime`)
- **Rule**: All **folded hole cards** stay **exposed face up** on the table for the rest of the hand.
- **Equity impact**: Dead exposed cards are removed from the remaining deck and automatically factored into live all-in **win/chop equity** and **outs** calculations.

### Pirate Poker (`pirate_poker`)
- **Rule**: Before the first preflop action, the **Expose Step** prompts you to enter each active player's 2 hole cards and choose **1 hole card per player** to expose face up to the table for the remainder of the hand.

## Mandatory Action (`2`)

### Mandatory 3-Bet (`mandatory_3bet`)
- **Rule**: Preflop **limping and flat calling are prohibited** until a **3-bet** has already occurred in the hand.
- **Blocked actions**: When facing no 3-bet preflop, the **Call** button is locked; players must **Fold**, **Raise / 3-Bet**, or move **All-in**.

### Mandatory Raise (`mandatory_raise`)
- **Rule**: On **every street** (preflop, flop, turn, and river), players cannot limp or flat call—every action must **Fold**, **Bet / Raise**, or move **All-in** until a raise has occurred on that street.
- **All-in exception**: Calling when another player is **all-in** (where raising is not possible or faces an all-in bet) is permitted.
