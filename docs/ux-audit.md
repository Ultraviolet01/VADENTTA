# VENDETTA — UI/UX audit (2026-12-15)

Method: every screen rendered in Chromium at 1280×720 from the current branch (plus 800×600 for the HUD),
compared against the screen conventions of current fighting games (Street Fighter 6, Tekken 8,
Guilty Gear Strive, Mortal Kombat 1, Brawlhalla). Comparisons come from design knowledge of those games;
their screens were not captured side by side in this session (no image access to them from here).

Severity: **P0** = wrong or misleading (money / trust), fix before judging. **P1** = clear usability or
quality problem. **P2** = polish.

## P0 — copy that is false now (judges will notice; it's real money on mainnet later)

| # | Screen | Problem | Fix |
|---|---|---|---|
| 1 | Victory | With no `tx` it shows **both** "MOCK · NOT A REAL TRANSACTION" **and** "✓ Settled on Solana devnet · View transaction" (link goes to `#`). In AI mode it says "+0.00 SOL · payout sent". | Three states: AI → "PRACTICE WIN", no payout panel. Staked + tx → current panel. Refund → "STAKE RETURNED +0.1". Never show "Settled" without a signature. |
| 2 | Defeat | Always "−0.1 SOL · Sent to the winner", even on a refund (disputed / expired) and in AI mode with stake 0 shows "−0 SOL". | Same three states; refund → "STAKE RETURNED", AI → hide panel. |
| 3 | Mode select, Controls, Fight HUD | "Every move lands on-chain", "Every move is recorded live on a MagicBlock Ephemeral Rollup", "LIVE ON MAGICBLOCK EPHEMERAL ROLLUP". Today only the **result** is on the rollup; moves are not. | Say what's true: "Result settled on a MagicBlock Ephemeral Rollup · zero fees". Change back when moves are streamed. |
| 4 | Find a Match card | Leads to a matchmaking screen that can never find anyone (no backend); stake is disabled at the end. | Mark the card "COMING SOON" (dimmed, not selectable) until matchmaking exists. Dead ends kill demos. |
| 5 | Room | "The duel starts when they join", "WAITING FOR OPPONENT…", "Room codes expire after 10 minutes" — none of these are true in the on-chain room flow. | "Share the code, pick your fighter, lock your stake. Your friend joins with the code." Remove the expiry line (or implement it). |
| 6 | Stake | "If the match does not finish, both stakes are refunded automatically." Not automatic, and leaving now forfeits. | "Win: take the pot. Leave mid-fight: you forfeit. Nobody reports in 30 min: both refunded." Show the **number of signatures** to expect (4). |

## P1 — fight screen (the screen players stare at 95% of the time)

| # | Problem | What top games do | Fix |
|---|---|---|---|
| 7 | Power cooldowns sit in the bottom corners, far from the eye line. | SF6 Drive gauge, Tekken Heat, GG Tension all live **directly under the health bar**. | Move the Q/E cooldown pills under each health bar (same component, new position). |
| 8 | Q/E icons are just letters; you can't tell *which* power is ready. | Every meter has a distinct icon + color + "ready" pulse. | Icon per power (sand, dagger, bolt, ring, wave, bubble) in the fighter's effect color; keep the key letter as a small badge. |
| 9 | No sound at all. | Sound is half of hit feedback. | Hit/block/whiff/KO/round bell first (list exists in ASSET_HANDOFF). |
| 10 | No pause, no in-fight move list, no way to quit. | ESC → pause: Resume / Move list / Controls / Quit (forfeit warning if staked). | Add a pause overlay; in staked mode "Quit = forfeit" confirmation. |
| 11 | Braziers render as black funnels with white blown-out flames. | — | Lower flame emissive, light the bowls (lighting fix, not a UI change). |
| 12 | Hit sparks are small vs. the hit-stop; blocked hits read the same as clean hits from a distance. | Clean hit = large warm burst + screen shake; block = small blue flash + "push" sound. | Bigger hit sparks on heavies, distinct block flash, "COUNTER"/"BLOCK" micro-callouts. |
| 13 | Rounds-won diamonds are tiny and far from the timer. | SF6/Tekken put round markers next to the timer. | Enlarge round pips and move them beside the timer. |
| 14 | Round timer shows "∞" in untimed modes — reads as a glitch. | Untimed modes hide the clock entirely. | Hide the timer block when untimed; keep "ROUND n". |

## P1 — flow & input

| # | Problem | Fix |
|---|---|---|
| 15 | No gamepad support. Fighting games are played on pads. | Gamepad API: d-pad/left stick move, face buttons attacks, shoulders powers, start = pause. Show the pad glyphs when a pad is used. |
| 16 | Block is a dedicated key (L) in the middle of the attack cluster. Genre standard is **hold away from the opponent**. | Offer "hold back to block" (default) with L as alternate; remap screen later. |
| 17 | Attack keys J/U/I/K/O don't form a grid; I and O are thrust/heavy, U is combo. | Use a 2×3 grid players know: U I O (light, thrust, heavy) / J K L (combo, kick, block). Update Controls page to draw it as a grid. |
| 18 | Character select at 1280×720: power descriptions are clipped ("most attacks miss" cut off) and the fighter thumbnails overlap the power cards; LOCK IN collides with them. | Move the thumbnail strip to the bottom-left under the 3D model, give the power cards full height. |
| 19 | Controls page: the STAKES section is cut off at 720p; powers are generic ("First power"). | Tabs per fighter showing their real powers; stakes rules in a compact 3-step row that fits without scrolling. |
| 20 | Stake screen: wallet chip says CONNECT WALLET but nothing tells you that's required before LOCK; opponent slot shows a faded Havoc under "???" (looks like your opponent is Havoc). | Inline step list: ① Connect wallet ② Choose stake ③ Lock; empty opponent = neutral silhouette, not a fighter. |
| 21 | Signing four times per staked match (stake, delegate, report, settle) breaks flow. | Session key for the in-fight / end-of-fight signatures (delegate + report), wallet only for money in/out. |

## P2 — polish & accessibility

| # | Problem | Fix |
|---|---|---|
| 22 | Small grey all-caps labels with very wide letter-spacing (hints, sub-labels ~11–13 px, ~45% opacity) fail contrast and are hard to read. | Min 14 px, opacity ≥ 75%, letter-spacing ≤ .2em for body hints. |
| 23 | Versus: the "POT 0.2 SOL" text is crossed by the diagonal divider; the countdown number is tiny in the corner. | Put pot in a pill under VS; big centered countdown or a progress bar. |
| 24 | Victory title wraps to two lines depending on font load ("VIPER / WINS"). | `white-space: nowrap` + clamp font size. |
| 25 | No settings (volume, key remap, reduce effects). | Small settings modal from title/pause. |
| 26 | Back affordance is inconsistent (ESC · BACK on some screens, none on Stake/Versus). | Same top-right back on every pre-fight screen; Stake back warns if a stake is already locked. |

## What's already strong
- Coherent identity: bronze/ember palette, Cinzel + Rajdhani, cut-corner panels, molten brand stamp.
- Title, mode select and versus screens have real hierarchy and character presence (on par with indie fighters).
- HUD basics are right: mirrored bars, delayed damage "lag" bar, low-health pulse, combo counter, portraits.
- Keyboard hints on every screen; reduced-motion respected; desktop-only notice.

## Suggested order
1. P0 copy/state fixes (#1–6) — small, high trust impact.
2. HUD meters under bars + icons + pause (#7, #8, #10, #13, #14).
3. Sound (#9) and gamepad / hold-back block (#15, #16).
4. Character select + Controls layout (#18, #19), then P2.
