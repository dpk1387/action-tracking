# Private Club Tables

**Private Club Tables** lets you host real-time online **Cash Games** and **Tournaments** with friends. Every player joins from their own device using a 6-character room code, invite URL, or the live Lobby table list.

## Persistence & Active Rooms
- Active tables automatically persist on the server (`data/club-rooms.json`) so rooms, stacks, ledgers, and hand histories survive server restarts.
- The **Lobby** displays currently active and rejoinable rooms (`GET /api/club/rooms`) showing format, variant, stakes, seated players, and Bomb Pot status for quick one-click joining.

## Creating a table
1. Open **Multiplayer → Private Club Tables** from the home screen.
2. Choose **Cash Game** or **Tournament** at the top of the setup form.
3. Select a poker variant: **No-Limit Hold'em (NLH)**, **PLO4**, **PLO5**, **PLO6**, **PLO8 Hi/Lo**, **Pineapple**, **Crazy Pineapple**, or **Short Deck (6+)**.
4. Configure your stakes, ante structure, and table rules.
5. Enter your table name and click **Open Cash Table** or **Open Tournament Table**.
6. Share the 6-character room code or invite link with your players.

Both decimal and whole-number blinds (such as `0.25/0.50`, `1/2`, or `2/5`) are accepted without step restrictions.

## Cash Game settings
- **Custom currency** — Set any currency symbol (or pick quick presets `$`, `€`, `£`, `¥`, `₱`, or `CA$`) for stacks, pots, and the ledger.
- **Blinds & buy-in** — Configure small blind, big blind (or Ante + Button Ante in Short Deck 6+), minimum buy-in (defaults to **50 BB**), and maximum buy-in (defaults to **250 BB**).
- **Ante structure** — Choose **No Ante** (default), **Traditional Ante (All Players)**, or **Big Blind Ante (1 BB)**. Big Blind Ante is always fixed at **1 BB**. Short Deck (6+) uses a 36-card deck with mandatory **Ante + Button Ante** and Flush beating Full House.
- **Straddles (Action Tracking-style)** — Choose **No straddle**, **Straddle (UTG)**, or **Mississippi**, plus optional **Allow re-straddles** and live **Auto Straddle** toggles. In **Mississippi** mode, a **3-second window** opens before preflop action asking who wants to straddle from any seat; the straddle is awarded to the highest-priority requester (**BTN → CO → HJ → … → UTG → BB → SB**) and acts last preflop.
- **Cash Bomb Pots** — Defaults to **By Choice (Manual)** timing and **PLO6 Double Board**, or switch to scheduled bomb pots every *N* hands. Via **Run Bomb Pot**, the host freely picks the variant (`PLO6`, `PLO5`, `PLO4`, `NLH`, `PLO8`, `Pineapple`, `Crazy Pineapple`), **Double Board / Single Board**, and ante every time.
- **Cash Side Games (`Side Games` button)** — Configure **Kill Pot / Half-Kill**, **The 7-2 Game** (`Off`, `Standard`, or `Mixed` custom BB rewards), and **Stand Up / Nit Game** (start on demand via **Start Nit Game**; automatically ends once the final Nit settles up).
- **Run It 2× / 3×** — Optional multi-board runouts on all-in pots. No automated turn clocks or timebanks in cash games.

## Multiplayer Keyboard Shortcuts
- `F` — Fold
- `C` — Check / Call
- `M` — Min Bet / Min Raise
- `S` — Straddle (opts into the 3-second Mississippi window or posts turn straddle)
- `R` — Raise (submits the current amount in the chips box)
- `+` / `-` — Add or subtract **1 BB** from the chips box
- `P` — Pot bet/raise (**Pot-Limit** games only)
- `Shift+A` — All-In (disabled in Pot-Limit when max Pot bet is smaller than your All-In stack)

## Tournament settings
Tournament rooms hide cash-only options and add full event controls:
- **Tournament types** — Choose **Freezeout**, **Re-entry** (with custom re-entry cost, chips gained, and max re-entries), **Re-buy** (with re-buy cost and chips gained), **Bounty (KO)**, or **Mystery Bounty**.
- **Late registration** — Enabled by default through **Level 4**, customizable to any cutoff level (or toggled off).
- **Starting stack & ante** — Fixed starting chips for every player; defaults to **Big Blind Ante (1 BB)** with options for **Traditional Ante** or **No Ante**.
- **Blind structure & pacing unit** — Choose **Base Chip** (`1`, `5`, `25`, `100`, `500`), pace (**Balanced** 16 levels, **Turbo** 12 levels, **Deep** 20 levels), and advance levels by **Minutes**, **Hands**, or **Orbits**.
- **Turn Clock & Call Clock** — Optional **Turn Clock** supports **Fixed Time** (default `30s`) or **Pre / Post Split** (default `20s` preflop / `40s` postflop), plus optional **Timebank**. When both Turn Clock and Timebank are disabled, seated players can use **Call Clock** in the Action Bar, which sends a confirmation request to the **Host (Floor)** to start a 30-second countdown.

## Joining, seats, and approvals
- Players enter the room code, pick an open room from the Lobby list, or open the invite link and submit a seat, rebuy, or re-entry request.
- Host approval can be toggled on/off for seating, rebuys, and re-entries.
- The host can stand up players, adjust stacks, pause/resume, advance blind levels, and confirm Floor clock calls.

## Live table, sound FX, emotes, & hand history
- **Pause / Resume** — Freezes the action and, in minute-timed tournaments, pauses the remaining level clock time until resumed.
- **Pineapple & Crazy Pineapple discards** — Dedicated 1-card discard picker in the Action Bar preflop (Pineapple) or after flop betting (Crazy Pineapple).
- **Sound effects & mute toggle** — Synthesized Web Audio cues for cards, checks, bets, all-ins, pot wins, and turn alerts with a toolbar mute toggle.
- **Floating seat emotes & chat** — Send quick table emotes that float directly above your seat for all connected players, plus synced room chat.
- **Hands sidebar tab** — Review played club hands (with hidden opponent hole cards redacted unless shown at showdown, non-cash replays formatted cleanly without `$` signs), export **PokerStars `.txt`**, **CSV**, or **Excel (`.xlsx`)**, open the animated **Replay** modal, or launch **Leak Finder** on your table hands.
- **Ledger & settlement** — Tracks buy-ins, rebuys/re-entries, cashouts, bounties, and net profit/loss, with minimum-transfer settlement suggestions when wrapping up a cash game.

## All-In Runouts, Felt Pots, & Pre-Action Rules
- **Custom All-In Runout Timing** — Host can configure pacing between **2 seconds and 15 seconds** per street during all-in runouts.
- **Felt Pot Breakdown** — Real-time Main Pot and Side 1 / Side 2 breakdown displayed directly on the felt (powered by precision side-pot logic separating dead antes and all-in live caps).
- **Strict Pre-Action Rules** — `Check/Fold` available preflop on the Big Blind only; `Call` available only when facing a bet (clears if a player raises); `Check` available postflop when not facing a bet.
- **Warm Stone Light Mode** — Fully supported Light Mode theme with warm matte table styling and dark inverted shortcut keycaps, toggled via Settings.
