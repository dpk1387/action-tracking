# Private Club Tables

**Private Club Tables** lets you host real-time online **Cash Games** and **Tournaments** with friends. Every player joins from their own device using a 6-character room code, invite URL, or the live Lobby table list.

## Persistence & Active Rooms
- Active tables automatically persist on the server (`data/club-rooms.json`) so rooms, stacks, ledgers, and hand histories survive server restarts.
- The **Lobby** displays currently active and rejoinable rooms (`GET /api/club/rooms`) showing format, variant, stakes, seated players, and Bomb Pot status for quick one-click joining.

## Creating a table
1. Under **Multiplayer** on the home screen, select **Multiplayer → Club Tables**.
2. Choose **Cash Game** or **Tournament** at the top of the setup form.
3. Select a poker variant: **No-Limit Hold'em (NLH)**, **PLO4**, **PLO5**, **PLO6**, **PLO8 Hi/Lo**, **Pineapple**, **Crazy Pineapple**, or **Short Deck (6+)**.
4. Configure your stakes, ante structure, felt/runout settings, and table rules.
5. Enter your table name and click **Open Cash Table** or **Open Tournament Table**.
6. Share the 6-character room code or invite link with your players.

Both decimal and whole-number blinds (such as `0.25/0.50`, `1/2`, or `2/5`) are accepted without step restrictions.

## Cash Game settings
- **Custom currency** — Set any currency symbol (or pick quick presets `$`, `€`, `£`, `¥`, `₱`, or `CA$`) for stacks, pots, and the ledger.
- **Blinds & buy-in** — Configure small blind, big blind (or Ante + Button Ante in Short Deck 6+), minimum buy-in (defaults to **50 BB**), and maximum buy-in (defaults to **250 BB**).
- **Ante structure** — Choose **No Ante** (default), **Traditional Ante (All Players)**, or **Big Blind Ante (1 BB)**. Big Blind Ante is always fixed at **1 BB**. Short Deck (6+) uses a 36-card deck with mandatory **Ante + Button Ante** and Flush beating Full House.
- **Straddles** — Choose **No straddle**, **Straddle (UTG)**, or **Mississippi**, plus optional **Allow re-straddles** and live **Auto Straddle** toggles. In **Mississippi** mode, a **3-second window** opens before preflop action asking who wants to straddle from any seat; the straddle is awarded to the highest-priority requester (**BTN → CO → HJ → … → UTG → BB → SB**) and acts last preflop.
- **Cash Bomb Pots** — Defaults to **By Choice (Manual)** timing and **PLO6 Double Board**, or switch to scheduled bomb pots every *N* hands. Via **Run Bomb Pot**, the host freely picks the variant (`PLO6`, `PLO5`, `PLO4`, `NLH`, `PLO8`, `Pineapple`, `Crazy Pineapple`), **Double Board / Single Board**, and ante every time.
- **Cash Side Games (`Side Games` button)** — Configure **Kill Pot / Half-Kill**, **The 7-2 Game** (`Off`, `Standard`, or `Mixed` custom BB rewards), and **Stand Up / Nit Game** (start on demand via **Start Nit Game**; automatically ends once the final Nit settles up).
- **Run It 2× / 3×** — Optional multi-board runouts on all-in pots. No automated turn clocks or timebanks in cash games.

## Tournament settings
Tournament rooms hide cash-only options and add full event controls:
- **Tournament types** — Choose **Freezeout**, **Re-entry** (with custom re-entry cost, chips gained, and max re-entries), **Re-buy** (with re-buy cost and chips gained), **Bounty (KO)**, or **Mystery Bounty**.
- **Late registration** — Enabled by default through **Level 4**, customizable to any cutoff level (or toggled off).
- **Starting stack & ante** — Fixed starting chips for every player; defaults to **Big Blind Ante (1 BB)** with options for **Traditional Ante** or **No Ante**.
- **Blind structure & pacing unit** — Choose **Base Chip** (`1`, `5`, `25`, `100`, `500`), pace (**Balanced** 16 levels, **Turbo** 12 levels, **Deep** 20 levels), and advance levels by **Minutes**, **Hands**, or **Orbits**.
- **Turn Clock & Call Clock** — Optional **Turn Clock** supports **Fixed Time** (default `30s`) or **Pre / Post Split** (default `20s` preflop / `40s` postflop), plus optional **Timebank**. When both Turn Clock and Timebank are disabled, seated players can use **Call Clock** in the Action Bar, which sends a confirmation request to the **Host (Floor)** to start a 30-second countdown.

## Multiplayer Keyboard Shortcuts
- `F` — Fold
- `C` — Check / Call
- `M` — Min Bet / Min Raise
- `S` — Straddle (opts into the 3-second Mississippi window or posts turn straddle)
- `R` — Raise (submits the current amount in the chips box)
- `+` / `-` — Add or subtract **1 BB** from the chips box
- `P` — Pot bet/raise (**Pot-Limit** games only)
- `Shift+A` — All-In (disabled in Pot-Limit when max Pot bet is smaller than your All-In stack)

## WebRTC Voice & Video Chat
Seated players, standing members, and hosts can join a built-in peer-to-peer **Voice & Video** call directly inside the room:
- Toggle **Join Audio** / **Join Video**, **Mute / Unmute Mic**, **Camera On / Off**, **Deafen**, or **Leave Call** from the table media controls.
- Works gracefully with audio-only permissions (if camera access is unavailable or denied, audio still connects without failing the call) and supports browser mic/camera permission recovery prompts.
- Video bubbles attach to seated players around the table while hidden remote audio tracks keep standing peers audible.

## Reactions, Throwables, Sound FX & Felt Themes
- **Table Reactions** — Send instant floating reactions above your seat (`👏`, `🔥`, `😅`, `🤯 Unreal`, `🧊 Ice cold`, `💣 Boom!`, `🏆 Ship it`, `🤝 Nice hand`, `😭 Cooler`, `😎 EZ`, `🫣 Sweat`, `🤡 Bluff!`, `🙏 One time`, `💀 Rekt`, `🎉 GG`).
- **Throwables** — Target any seated opponent (`🍅 Tomato`, `🥚 Egg`, `🧻 TP`, `🐟 Fish`, `🫏 Donk`, `🍾 Champagne`, `💸 Rain`, `💐 Roses`, `☕ Coffee`, `🧨 Boom`) to launch an animated throw across the felt.
- **Felt Color Theme Picker** — Customize the table felt live using **Table Theme** (`Classic Green`, `Casino Blue`, `Midnight Black`, `Emerald`, `Midnight Pine`, `WSOP Teal`, `Royal Navy`, `Burgundy`, `Crimson Red`, `Royal Purple`, `Espresso Gold`, `Obsidian`), with automatic Warm Stone Light Mode pairings when Light Mode is active.
- **Sound effects & mute toggle** — Synthesized Web Audio cues for cards, checks, bets, all-ins, pot wins, emotes, level-ups, and turn alerts with a toolbar mute toggle.

## All-In Runouts, Felt Pots, & Pre-Action Rules
- **Timed or Manual All-In Runout** — Hosts can choose **Timed** runouts (defaults to **4s** per street, configurable **2s–15s**) or **Manual** control (host clicks to reveal each remaining street and finish the hand).
- **Guaranteed Chop Equity (`S`)** — When all-in equities confirm a player is guaranteed a chop with 0% outright win chance, the equity badge displays **`S`** (`Split / Chop`) instead of `0%`.
- **Felt Pot Breakdown** — Real-time Main Pot and Side 1 / Side 2 breakdown displayed directly on the felt (separating dead antes from live all-in caps).
- **Strict Pre-Action Rules** — `Check/Fold` available preflop on the Big Blind only; `Call` available only when facing a bet (clears if a player raises); `Check` available postflop when not facing a bet.

## Joining, Ledger, & Hand History
- Players enter the room code, pick an open room from the Lobby list, or open the invite link and submit a seat, rebuy, or re-entry request (with toggleable host approval).
- **Pause / Resume** — Freezes table action and, in minute-timed tournaments, pauses the remaining level clock time until resumed.
- **Hands sidebar tab** — Review played club hands (with hidden opponent hole cards redacted unless shown at showdown, non-cash replays formatted cleanly without `$` signs), export **PokerStars `.txt`**, **CSV**, or **Excel (`.xlsx`)**, open the animated **Replay** modal, or launch **Leak Finder** on your table hands.
- **Ledger & settlement** — Tracks buy-ins, rebuys/re-entries, cashouts, bounties, and net profit/loss, with minimum-transfer settlement suggestions when wrapping up a cash game.
