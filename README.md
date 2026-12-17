# VENDETTA — Blood & Stakes

An original 3D fighting game that runs in the browser. Two players lock SOL in an on-chain escrow, fight live on a **MagicBlock Ephemeral Rollup**, and the winner takes the pot. Fighting the house AI works two ways: free practice, or stake up to 1 SOL (win 1.5x, lose half back).

Built for the **MagicBlock "Solana Blitz v11" hackathon** (deadline December 22, 2026).

**Play:** https://vendetta-game.vercel.app (desktop browser, keyboard) · **Network:** Solana devnet (test SOL)

## What it does

| Mode | Stake | How it settles |
|---|---|---|
| Fight the AI | Free, or up to 1 SOL against the house | Staked: the rollup decides the win from the move log, a referee pays 1.5x. A loss returns half. |
| Challenge a friend | Equal stakes, room code | Both players report the result; the winner takes the pot. |
| Find a match | Equal stakes, open queue | Same escrow as a friend match. |

Staked fights stream **every swing, hit, block, power and heal** to the rollup as its own zero-fee transaction (signed by a throwaway per-match session key, so no wallet pop-ups mid-fight). The program on the rollup tracks HP and rounds itself. Free fights do not touch the chain.

### Fighters
| Fighter | Style | Powers (Q / E) |
|---|---|---|
| Viper — desert assassin, twin daggers | Rushdown | Dust Blind / Blade Dash |
| Havoc — lightning brute | Brawler | Lightning Strike / Stun Wave |
| Siren — water guardian, spear | Zoner | Healing Wave / Water Shield |

### Extra mechanics
- **Last Breath** (F): once per match, under 30 HP, one invulnerable lunge.
- **Seal the Vendetta** (F after an untouched win): a finishing flourish that upgrades the card.
- **Grudge record** per opponent and a win streak.
- **Fight Cards** (optional): a shareable card image after every win. Mint it as a **Metaplex Core** asset with its traits (rarity, fighter, opponent, stake, rounds, untouched, sealed, Last Breath, settlement tx) stored on-chain.

| Rarity | How you get it |
|---|---|
| Common | Win |
| Rare | Win a staked match |
| Epic | Win UNTOUCHED, or win with Last Breath |
| Legendary | Seal the Vendetta after an UNTOUCHED win |

### Controls
A/D walk · Space dash roll · L block · J light · U combo · I thrust/cross · K kick · O heavy · Q/E powers · F Last Breath / Seal. Best of 3 rounds. Full list in the in-game **How to Play** page.

## On-chain addresses (devnet)

| What | Address |
|---|---|
| Escrow program (`vendetta_escrow`) | `9YBq4y5hFYWLPG3vJXuLYkDbdAo5ziomfF7w36sd18F7` |
| House pool (PDA, pays AI rewards) | `XqvhVhjNF4Gs3WeUhTSAoGcGACxcTpyAzEtb24X4eXc` |
| Referee (signs AI results) | `HKqnsJ2votVoWYWqUoZx85ThHQ83ZvsVHGa7To9SBt1W` |
| MagicBlock rollup endpoint | `https://devnet-eu.magicblock.app` |

### Verify a fight yourself
A real staked AI fight recorded for the demo (match `1797485541084897`):
- Stake locked: `5gxnRMg7donez43MboeD2xSkU7VRU5uS5pBF8FkHHWCdNJVh3xYTunZrcaXAYdiyuEhKMfhkbCKebjwJrvXoDtWA`
- **325 move transactions on the rollup**, all successful (match account `2PTGzjmGFxcSwFH8vQELgyrCzZLJ7zZhZ3WAdPjvThcH`). In Solana Explorer choose *Custom RPC* with the rollup endpoint above and open that address.
- Payout of 0.15 SOL: `3TDZUugXtbtXfDvkZsfHCX4s6bQ2zJ3mAK23cy2vnq8ULJQTwf7SsmtVBMbmHXPkW1nGxpfgc1jYYMefvW4YW7AJ`
- Minted Fight Card: `J32TT3Dzecxh8i6uhJQfmLgcRb23D4gx7Ao42WaCP48o` ([Metaplex Core explorer](https://core.metaplex.com/explorer/J32TT3Dzecxh8i6uhJQfmLgcRb23D4gx7Ao42WaCP48o?env=devnet))

## Architecture

```
Browser (three.js game, no bundler)
   │  wallet (Phantom) signs: stake, optional card mint
   ├─► Solana devnet ── vendetta_escrow (Anchor): vault PDAs, house PDA, settle
   │        ▲ delegate / commit+undelegate
   └─► MagicBlock Ephemeral Rollup: log_move, sync (live fight state)
Vercel functions:  /api/referee (pays staked AI wins)   /api/card (Fight Card metadata)
```

## Repository layout

| Path | Contents |
|---|---|
| `vendetta/` | The game: HTML screens, `js/` (combat, AI, rendering, chain, live rollup stream), sounds, card art, Vercel API functions |
| `onchain/` | Anchor program `vendetta_escrow`, IDL and tests. See [onchain/README.md](onchain/README.md) for instructions and build notes |
| `docs/` | MagicBlock reference notes, UX audit |
| `media/` | Gameplay clips |

## Run locally

```bash
cd vendetta
python3 -m http.server 8765          # then open http://127.0.0.1:8765/Title_Screen_3D.html
```
No build step. three.js 0.160 loads from jsDelivr through an import map. Free fights and the whole UI work offline from devnet. Staked fights need a Phantom wallet with devnet SOL and the deployed program; the referee function needs a `REFEREE_KEY` environment variable (a JSON secret-key array) when self-hosted.

### Tests
```bash
cd onchain
npm install
REFEREE_KEY_FILE=referee.json REFEREE_JS=../vendetta/api/referee.js node tests/ai_flow.mjs
```

## Trust model and limits
- **AI matches:** the rollup program decides the winner from the logged moves, and the referee only approves it if the fight looks real (minimum rounds, damage and move counts). A rejected win is paid as a loss.
- **PvP matches:** the fight runs client-side and the result is the two players' agreement. A lying player can only force a refund, never take the pot. Leaving mid-fight forfeits your stake.
- Devnet only. The program is a hackathon build and has not been audited.
- This uses the public MagicBlock rollup, not the private (TEE) one.

## Credits
All characters, arenas, art, sound and UI are original to this project. Built with three.js, Anchor, MagicBlock Ephemeral Rollups, and Metaplex Core.
