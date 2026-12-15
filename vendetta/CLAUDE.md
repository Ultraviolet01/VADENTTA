# VENDETTA — Blood & Stakes (project brief for Claude Code)

Read this first, then read `ASSET_HANDOFF.md` in this folder (the full asset + flow spec).

## What this is
An original 3D fighting game for the **MagicBlock "Solana Blitz v11" hackathon — deadline December 22, 2026.**
Two players lock a SOL stake in an on-chain escrow, fight live on a **MagicBlock Ephemeral Rollup**, winner gets the pot.
Fighting the AI is free (no wallet, no stake).

## Division of work
- Art, characters, rigs, animations, arenas and all UI screens: DONE (made in a separate design session).
- **Your job (Claude Code):** the real game — fight scene, combat logic, AI opponent, sound, networking,
  Solana/MagicBlock programs and wallet integration, wiring the UI screens to real data.
- Everything must stay ORIGINAL. Do not copy names, screens or text from Mortal Kombat or any other game
  (e.g. we use "UNTOUCHED", never "FLAWLESS").

## Fighters (glTF, Mixamo-style bone names `mixamorig:*`)
| Fighter | File | Style | Powers (Q / E) |
|---|---|---|---|
| Viper — desert assassin, twin curved daggers (forward grip) | Viper_animated.glb | Rushdown, fast & close | Dust Blind / Blade Dash |
| Havoc — lightning brute, bare-handed | Havoc_animated.glb | Brawler, heavy hits | Lightning Strike / Stun Wave |
| Siren — water guardian, spear held two-handed | Siren_animated.glb | Zoner, long reach | Healing Wave / Water Shield |

Siren's spear is baked into her animations (two-hand grip). Clip names are listed in ASSET_HANDOFF.md.

## Arenas
- Arena_SandTemple.glb (bounds empties Bound_L/R at x=±13, spawns SpawnP1/P2 at x=±1.3, GameCamera) + BG_Desert.jpg
- Arena_Stormforge.glb + BG_Storm.png

## Screen flow (all HTML, three.js 0.160 via jsdelivr importmap, shared vendetta.css + vendetta.js)
Title_Screen_3D (PLAY only, HOW TO PLAY → Controls.html)
→ Mode_Select (3 cards: Fight the AI / Challenge a Friend / Find a Match)
   - AI → Character_Select_3D.html?mode=ai → Versus → Fight
   - Friend → Room_Screen (create/join 5-letter code) → Character_Select → Stake_Screen → Versus → Fight
   - Online → Matchmaking → Character_Select → Stake_Screen → Versus → Fight
→ Fight_HUD → Victory_Screen (?w,vs,score,pot,perfect,tx) or Defeat_Screen (?me,w,stake)

Hooks already exposed for you: `setWallet()` (title), `stakeLocked()` / `stakeError()` (stake),
`HUD.*` incl. `HUD.loading`, `HUD.combo` (fight HUD), `VD.toast`, `VD.error(rejected|failed|funds|left|nowallet)`,
`VD.brand(word, sub, ms)` (molten stamp for FIGHT / KO / UNTOUCHED), `VD.go(url)`,
Victory/Defeat fire `rematch` and `newFighter` events. Stake + Victory show a "MOCK · NOT A REAL TRANSACTION"
badge — remove it once real transactions work.

## Controls
A/D walk, SPACE dash roll, L block, J light, U combo, I thrust/cross, K kick, O heavy, Q/E powers. Best of 3 rounds.

## Known issues / TODO
1. **Fight_HUD layout bug:** at ~800x600 the top is cut off (timer half hidden) and the VENDETTA brand mark overlaps
   P1's name. Fix the top offset and hide the brand mark on the HUD.
2. HUD has no scene behind it yet — the fight scene is yours to build.
3. Versus screen: once, names/VS didn't show for Viper vs Havoc at 2.5s — check.
4. Not done yet: sound (list in ASSET_HANDOFF.md), one shared GLB loader/cache, Draco compression
   (Siren GLB ~20 MB), real escrow + payout, matchmaking backend, AI opponent.

## Local dev
Files live in C:\Users\USER\Documents. Serve with `python -m http.server 8765` and open http://127.0.0.1:8765/Title_Screen_3D.html.
Fallback flat pages: Title_Screen_fallback.html, Character_Select_fallback.html.

## About the developer
ULTRAVIOLET — Web3/AI hackathon builder (Solidity, TS/React/Next.js, Python, Solana). Prefers direct, honest audits.
