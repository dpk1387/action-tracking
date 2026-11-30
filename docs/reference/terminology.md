# Terminology

Quick reference for poker terms, table badges, blind structures, and app-specific modes.

## Table Positions

Positions rotate clockwise from the Dealer Button (`D` / `BTN`). Up to 10 active seats are supported per tracked table:

- **`BTN` (Button / Dealer)**: Acts last on all postflop streets; posts the Button Ante when enabled. In heads-up (2-player) hands, the Button posts the Small Blind and acts first preflop.
- **`SB` (Small Blind)**: Seat directly left of the Button (in 3+ handed games).
- **`BB` (Big Blind)**: Seat left of the Small Blind; posts the Big Blind (and Big Blind Ante when BBA is enabled).
- **`UTG` / `+1` / `+2` / `+3` (Under the Gun)**: Earliest preflop positions to act left of the blinds.
- **`LJ` (Lojack)**: Middle-late position before the Hijack at 7+ handed tables.
- **`HJ` (Hijack)**: Two seats right of the Button.
- **`CO` (Cutoff)**: One seat right of the Button.

## Blinds, Antes & Betting Structures

- **Ante**: Forced contribution before hole cards are dealt. Action Tracker supports **Traditional** (paid by every player), **Big Blind Ante (`BBA`)** (`1 × BB` paid by the BB), **Big Blind Half Ante (`0.5 BB`)**, and **Button Ante (`BTN 1 BB`)**; Tournament Director supports **Big Blind Ante (`BBA`)**, **Button Ante (`BTN 1 BB`)**, and **No Ante**.
- **3 Blinds / 4 Blinds**: Cash structures with an extra forced live `3rd` (and optional `4th`) blind left of the Big Blind.
- **Straddle**: Optional (or multi-level) voluntary live preflop blind equal to `2 ×` the highest blind in No-Limit cash games.
- **No Limit (`NL`)**: Bet or raise any amount from the legal minimum up to your entire stack.
- **Pot Limit (`PL`)**: Maximum bet or raise is limited to the current pot size (standard for `PLO`, `PLO5`, `PLO6`, and `PLO8`).
- **Fixed Limit (`FL`)**: Bets and raises occur in fixed increments (Small Bet preflop/flop; Big Bet turn/river) up to a per-street raise cap. Available through **Temp Game** scheduling or saved structures.

## Tournament & Side-Game Terms

- **Chip Race / Color-Up**: Removing smaller chip denominations during a tournament break and racing odd chips fairly.
- **Hand for Hand**: Tournament bubble procedure where all tables finish one hand simultaneously before moving to the next.
- **ITM (In the Money)**: Finishing spots that earn a share of the tournament prize pool.
- **Mystery Bounty**: Tournament format where eliminating a player (once the Mystery Bounty phase starts) awards a randomized prize envelope.
- **No Ratholing**: Cashout rule requiring a departing cash player to cash out their **entire** stack rather than taking partial chips off the table.
- **Dirty Outs**: Cards that improve one player's hand on the surface but simultaneously give another player an even better hand (shown in All-In Equity views).

## App Modes & Views

- **Action Tracker Mode**: Full street-by-street live table tracking with manual card entry, side pots, equity, and hand history exports.
- **GO Mode**: Single-device pass-and-play mode with automated digital dealing and per-player privacy protections.
- **Compact Mode**: Condensed tracker layout for smaller screens and quick touch/keyboard entry.
- **Degen Variants**: 12 No-Limit Hold'em house-game variants with special rules (such as `2nd Best`, `Red River`, `Deuces Wild`, or `Pirate Poker`).
- **Tournament Director**: Event-level clock, field, bustout, bounty, and payout manager for multi-table or single-table tournaments.
- **TV View**: Read-only live broadcast display for venue screens and second monitors.
