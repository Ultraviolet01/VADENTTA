# VENDETTA — Blood & Stakes

An 3D fighting game that runs in the browser. Two players lock SOL in an on-chain escrow, fight live on a **MagicBlock Ephemeral Rollup**, and the winner takes the pot. Fighting the house AI works two ways: free practice, or stake up to 1 SOL (win 1.5x, lose half back). Head-to-head stakes have no preset cap beyond your wallet balance (custom amount, at least 0.01 SOL).

Built for the **MagicBlock "Solana Blitz v11" hackathon** (deadline December 22, 2026).

**Play:** https://vendetta-game.vercel.app (desktop browser, keyboard) · **Network:** Solana devnet (test SOL)

> **The MagicBlock Ephemeral Rollup decides who wins every staked fight, with no result reports from the players.** In every staked fight, every game event (swing, hit, block, power, heal) is sent as its own transaction to a MagicBlock Ephemeral Rollup, and the program on the rollup decides the result.** Free fights are practice and send nothing to the chain. The proof for a real fight is below, with a script anyone can run: [Evidence](#evidence).

## What it does

| Mode | Stake | How it settles |
|---|---|---|
| Fight the AI | Free, or up to 1 SOL against the house | Staked: the MagicBlock rollup decides the win from the move log, a referee pays 1.5x. A loss returns half. |
| Challenge a friend | Equal stakes (0.05 / 0.1 / 0.25 / 0.5 SOL, or any custom amount from 0.01 SOL), room code | The MagicBlock rollup decides the winner (the program runs there and counts every logged move); the pot is paid on Solana. |
| Find a match | Equal stakes, open queue, timed rounds | Same escrow; the MagicBlock rollup decides the winner, as in a friend match. |

Staked fights stream **every swing, hit, block, power and heal** to the rollup as its own zero-fee transaction (signed by a throwaway per-match session key, so no wallet pop-ups mid-fight: **one wallet signature per match, the stake**, and delegation, moves, result and payout are all signed by the session key). The program on the rollup tracks HP and rounds itself. Free fights do not touch the chain.

### Fighters
| Fighter | Style | Powers (N / Z) |
|---|---|---|
| Viper — desert assassin, twin daggers | Rushdown | Dust Blind / Blade Dash |
| Havoc — lightning brute | Brawler | Lightning Strike / Stun Wave |
| Siren — water guardian, spear | Zoner | Healing Wave / Water Shield |

### Extra mechanics
- **Last Breath** (H, F also works): once per match, under 30 HP, one invulnerable lunge.
- **Seal the Vendetta** (H after an untouched win): a finishing flourish that upgrades the card.
- **Grudge record** per opponent and a win streak.
- **Fight Cards** (optional): a shareable card image after every win. Mint it as a **Metaplex Core** asset with its traits (rarity, fighter, opponent, stake, rounds, untouched, sealed, Last Breath, settlement tx) stored on-chain.

| Rarity | How you get it |
|---|---|
| Common | Win |
| Rare | Win a staked match |
| Epic | Win UNTOUCHED, or win with Last Breath |
| Legendary | Seal the Vendetta after an UNTOUCHED win |

### Controls
A/D walk · Space dash roll · L block · J light · U combo · I thrust/cross · K kick · O heavy · N/Z powers · H Last Breath / Seal · M mute · Esc / P pause (AI fights only). Best of 3 rounds. A gamepad (standard layout) also works in menus and fights. The in-game **How to Play** page is a 6-slide walkthrough.

### Play and interface notes
- The game runs inside a shell page (`/play`) so full screen survives moving between screens (hold Esc to leave full screen). Menu music is owned by the shell and plays straight through screen changes.
- **AI difficulty** (free fights): Easy / Normal / Hard on the fighter-select screen; staked fights always use Normal. Measured bot-vs-bot, Hard beats Normal about 11 of 12 and Easy loses almost every game.
- **Pause** in AI fights (Esc / P): resume, quit, and sound / music sliders.
- **Wallet chip**: click it to copy the address or disconnect. Staking needs a connected wallet; free play never does.
- **Performance**: render cost is capped and adapts down within about a second if frames run slow, and effect shaders are warmed up before the fight starts.
- **Friend rooms**: the host creates a room and goes straight to fighter select; the room code (with a copy button) is for the friend to enter.

## On-chain addresses (devnet)

| What | Address |
|---|---|
| Escrow program (`vendetta_escrow`) | `9YBq4y5hFYWLPG3vJXuLYkDbdAo5ziomfF7w36sd18F7` |
| House pool (PDA, pays AI rewards) | `XqvhVhjNF4Gs3WeUhTSAoGcGACxcTpyAzEtb24X4eXc` |
| Referee (signs AI results) | `HKqnsJ2votVoWYWqUoZx85ThHQ83ZvsVHGa7To9SBt1W` |
| MagicBlock rollup endpoint | `https://devnet-eu.magicblock.app` |

## Evidence

Everything below was checked against devnet on December 17, 2026 using a real staked fight: match `1797485541084897`, 0.1 SOL against the house, Siren beat Viper 2–0 (match account `2PTGzjmGFxcSwFH8vQELgyrCzZLJ7zZhZ3WAdPjvThcH`). It is the fight shown in the demo video.

### Reproduce the rollup move count yourself
```bash
cd onchain && npm install
node tests/verify_match.mjs 1797485541084897     # public RPCs only, no keys
```
Output when I ran it:
```
rollup transactions: 325 (325 succeeded)
  log_move (one per game event): 322 { HIT: 84, ATTACK: 137, POWER: 46, BLOCK: 47, HEAL: 8 }
  other (rollup housekeeping, e.g. delegation lamport patches): 3
Solana devnet transactions on this match account:
   3TDZUugX…YW7AJ   (settle_ai: payout)
   2j4qqWb3…3KFN    (undelegation: the rollup hands the match back to Solana)
   5gxnRMg7…oDtWA   (create_ai_match + delegate_match: stake locked, match sent to the rollup)
```
The 322 `log_move` transactions equal the 185 (Siren) + 137 (Viper) moves the referee read back from the match account when it approved the win. The other 3 are rollup housekeeping, not moves.

### Each claim and where it is proven

| Claim | Evidence | Status |
|---|---|---|
| Every game event in a staked fight is a transaction on the MagicBlock rollup | Code: [`vendetta/js/live.js`](vendetta/js/live.js) hooks attacks, blocks, powers and HP changes and calls `logMove` in [`js/chain.js`](vendetta/js/chain.js) (`log_move`, sent to `devnet-eu.magicblock.app`). Chain: the script above found 322 `log_move` transactions for the fight, all succeeded. | Verified on devnet |
| Moves are signed by a throwaway session key, so no wallet pop-ups mid-fight | The two fee payers on the rollup are the session key and the rollup validator; during the fight the player wallet signs nothing; it signs only the stake transaction (and the optional card mint). Code: `session(id)` in `js/chain.js`. | Verified on devnet |
| The program on the rollup tracks HP and rounds and decides the AI match | Code: `log_move` in [`onchain/programs/vendetta_escrow/src/lib.rs`](onchain/programs/vendetta_escrow/src/lib.rs) (decides at 2 rounds, then commits and undelegates). Chain: the match went DECIDED on the rollup and was undelegated in `2j4qqWb3…` before the referee acted. | Verified on devnet |
| Stake and the house's half go into escrow in one wallet signature | `5gxnRMg7…` (CreateAiMatch + DelegateMatch in one transaction). | Verified on devnet |
| A staked AI win pays 1.5x | `3TDZUugX…` moved 0.15 SOL from the vault to the player (balance change +0.151378 SOL including returned account rent). Rule in `lib.rs` `settle_ai`. | Verified on devnet (one win) |
| The referee only approves a win that looks like a real fight | Code: `RULES` and `judge()` in [`vendetta/api/referee.js`](vendetta/api/referee.js): minimum 25 s, 12 player moves, 8 AI moves and 200 damage dealt. For this fight the referee returned `{"approved":true,"reason":"Clean win","fight":{"rounds":[2,0],"moves":[185,137],"damage":[200,272],"seconds":2131}}`. | In code, and one approval verified. The rejection path was exercised by `onchain/tests/ai_flow.mjs` earlier (see [onchain/README.md](onchain/README.md)); I did not re-run it for this README |
| Free fights send nothing to the chain | Code: [`js/fight.js:206-208`](vendetta/js/fight.js): the live stream only starts when `aiStake` or `liveRoom` exists, which requires `stake > 0`. | In code |
| House pool `Xqvh…X4eXc` is a program-controlled account with no private key | Derived as the PDA of seed `house` under the program; its on-chain owner is the escrow program. Balance 2.85 SOL when checked. | Verified on devnet |
| Referee address `HKqn…Bt1W` | Matches the public key of the signing key used by `/api/referee` (checked locally). It is the fee payer on the payout transaction `3TDZUugX…`. | Verified on devnet |
| Fight Cards are Metaplex Core assets with traits stored on-chain | Card `J32TT3Dz…CP48o` is owned by the Core program `CoREENxT6tW1HoK8ypY1SxRMZTcVPm7R94rH4PZNhX7d`; its Attributes plugin lists the traits ([Metaplex Core explorer](https://core.metaplex.com/explorer/J32TT3Dzecxh8i6uhJQfmLgcRb23D4gx7Ao42WaCP48o?env=devnet)). | Verified on devnet |
| Rarity tiers (Common / Rare / Epic / Legendary) | One line of code: `rarity = !win ? null : sealed && perfect ? 'Legendary' : perfect \|\| lb ? 'Epic' : bet ? 'Rare' : 'Common'` in [`js/proof.js:26`](vendetta/js/proof.js). The Epic card above came from a Last Breath + sealed win. | In code |
| Last Breath: once per match, under 30 HP | Code: `LB_HP = 30` and the `lbUsed` check in [`js/combat.js`](vendetta/js/combat.js). Seen in the demo fight. | In code |
| PvP: a lying player can only force a refund; leaving forfeits | Code: `report_result` (mismatch sets Disputed, then refund) and `claim_forfeit` in `lib.rs`. Not exercised in the demo; `onchain/tests/flow.mjs` and `pvp_browser.cjs` cover it. I did not re-run these for this README. | In code, not re-verified today |

### Transactions for the demo fight
- Stake locked: `5gxnRMg7donez43MboeD2xSkU7VRU5uS5pBF8FkHHWCdNJVh3xYTunZrcaXAYdiyuEhKMfhkbCKebjwJrvXoDtWA`
- Rollup hands the match back to Solana: `2j4qqWb3fEvBh2AAB2tBFgzCzto2nTqugNFuPsRMDQKMnemoXFnUAMvN4aMAZiwqVW2PokmojK3LcW856fmQ3KFN`
- Payout: `3TDZUugXtbtXfDvkZsfHCX4s6bQ2zJ3mAK23cy2vnq8ULJQTwf7SsmtVBMbmHXPkW1nGxpfgc1jYYMefvW4YW7AJ`
- Example rollup move transactions (open in Solana Explorer with *Custom RPC* `https://devnet-eu.magicblock.app`, or fetch with `getTransaction` on that endpoint):
  - `2vKkB4u1QzeYmZ15xCY5hxvDd7YkXk1KCJsVZyN3GVe7Aecgth97j63xLaqySeJ3wuGTV5smxAQcinKGtm4QZAku`
  - the script prints a count; `getSignaturesForAddress` on the match account on that endpoint lists all 325
- Minted card: `J32TT3Dzecxh8i6uhJQfmLgcRb23D4gx7Ao42WaCP48o`

### What is not claimed
- Only staked fights run on the rollup. Free practice fights never leave the browser.
- Moves are sent fire and forget so the fight never stalls. If a send fails it is counted in the client (`moveStats.failed`) but not retried. In the demo fight none failed, but the code does not guarantee that for every fight, so the referee judges the log that actually reached the chain.
- Hits are sent as reconciled HP changes (up to 40 per transaction), not one transaction per animation frame.

## Architecture

**The pieces**

```mermaid
flowchart TB
    P["Player<br/>browser and Phantom wallet"] --> G["Game<br/>vendetta-game.vercel.app"]
    G -- "1. lock the stake" --> S["Solana devnet<br/>escrow program<br/>holds the stake and pays the winner"]
    S -- "2. match handed over" --> R["MagicBlock rollup<br/>logs every move<br/>decides the result"]
    G -- "3. every move" --> R
    R -- "4. result returns" --> S
    F["Referee<br/>/api/referee"] -- "5. approves the payout" --> S
```

**One staked fight, step by step**

```mermaid
sequenceDiagram
    actor You
    participant Game
    participant Solana
    participant Rollup as MagicBlock rollup
    participant Referee

    You->>Game: Pick a fighter and a stake
    Game->>Solana: Lock stake, one wallet signature
    Solana->>Rollup: Match handed to the rollup
    loop Every swing, hit, block, power and heal
        Game->>Rollup: One zero-fee transaction
    end
    Rollup->>Rollup: Program counts HP and rounds
    Rollup->>Solana: First to 2 rounds, result returns to Solana
    Game->>Referee: Settle this match
    Referee->>Solana: Approve if the fight looks real
    Solana->>You: Winner is paid
```

Also in the system: `/api/card` serves the metadata for optional Fight Card mints (Metaplex Core, signed by your wallet).

## Repository layout

| Path | Contents |
|---|---|
| `vendetta/` | The game: HTML screens, `js/` (combat, AI, rendering, chain, live rollup stream), sounds, card art, Vercel API functions |
| `onchain/` | Anchor program `vendetta_escrow` (PvP stake cap 1,000,000 SOL, AI stake cap 1 SOL), IDL and tests (including `tests/verify_match.mjs`). See [onchain/README.md](onchain/README.md) for instructions and build notes |
| `docs/` | MagicBlock reference notes, UX audit |
| `media/` | Gameplay clips |

## Run locally

```bash
cd vendetta
python3 -m http.server 8765          # then open http://127.0.0.1:8765/Title_Screen_3D.html
```
No build step. three.js 0.160 loads from jsDelivr through an import map. Staked fights need a Phantom wallet with devnet SOL and the deployed program; the referee function needs a `REFEREE_KEY` environment variable (a JSON secret-key array) when self-hosted.

### Tests
```bash
cd onchain && npm install
node tests/verify_match.mjs <matchId>    # count a fight's rollup moves, no keys needed
REFEREE_KEY_FILE=referee.json REFEREE_JS=../vendetta/api/referee.js node tests/ai_flow.mjs   # full AI flow, spends devnet SOL
```

## Trust model and limits
- **AI matches:** the rollup program decides the winner from the logged moves, and the referee only approves it if the fight looks real (minimum rounds, damage and move counts). A rejected win is paid as a loss.
- **PvP matches (friend and matchmaking):** the MagicBlock rollup decides the winner: the escrow program running on the rollup counts the rollup's own move log, exactly like AI matches (first to 2 rounds). No result reports are needed, so there is nothing to lie about. Each side's logged damage is capped at 40 per second of fight, so a client cannot forge a win by spamming hits.
- **Disconnects and leaving:** if a side sends no sync packet for 15 seconds mid-fight, `claim_silence` (anyone may call it) awards the match to the live side, which takes the pot. A dropped connection, a closed tab and a switched-away tab all look the same to the program, and the player who goes silent loses their stake. There is no reconnect window by design: it would let a losing player stall or dodge a loss. In AI matches, leaving counts as a loss (half back).
- **Fallback path:** the older two-report flow (`report_result`, `claim_forfeit` after 3 minutes, `expire_match` refund after 30 minutes) still exists. The client only uses it if the move log has not decided the match within about 12 seconds. Reports are signed by the match's session key as well.
- **Known limit:** the chain trusts each attacker's own client for the hits it logs, bounded by the damage-rate cap. A modified client could still log up to the cap. If the two clients' simulations drift apart, the chain's decision wins and the result screen follows it.
- Devnet only. The program is a hackathon build and has not been audited.
- This uses the public MagicBlock rollup.

## Credits
All characters, arenas, art, sound and UI are original to this project. Built with three.js, blender, Anchor, MagicBlock Ephemeral Rollups, and Metaplex Core.
