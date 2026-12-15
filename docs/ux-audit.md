# VENDETTA — UI/UX audit, v2 (2026-12-15)

Method: every VENDETTA screen rendered in Chromium at 1280×720 (HUD also at 800×600), compared side by side
with **official 1920×1080 Steam store screenshots** pulled from the Steam API: Street Fighter 6 (10),
Tekken 8 (10), Guilty Gear Strive (24), Mortal Kombat 1 (16), Granblue Fantasy Versus: Rising (8),
Fatal Fury: City of the Wolves (10). Each fight-screen claim cites the shot it comes from.
Caveat: store shots are mostly marketing; only SF6 #09, Tekken 8 #00/#01/#05, GG Strive #00–#16 and
GBVS:R #01/#04/#05 show the real in-fight HUD. MK1 and Fatal Fury shots have the HUD stripped, so no
HUD claims are made from them. No store shot shows a character-select or results screen, so the flow
findings below stay design-judgement, not evidence.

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

## P1 — fight screen, compared with real HUDs

_Applied 2026-12-15: F1–F5, F7, F8 (∞ framed), F9. Open: F6 combo anchor, F10 effects, F11 sound/pause._

Measured on VENDETTA `Fight_HUD` (1280×720) vs the reference shots at 1920×1080, as % of screen width.

| # | VENDETTA now | Evidence from real games | Fix |
|---|---|---|---|
| F1 | Health bars are ~32% wide each, thin, with a big gap around the timer. | Tekken 8 #00: each bar ~36–45% wide, ending right at the timer. GG Strive #00 and GBVS:R #01: bars run from the portrait to the timer emblem. | Widen the bars to meet the timer block (~42% each) and make them thicker. |
| F2 | Both bars are the same flat gold, so P1 and P2 read the same. | SF6 #09: P1 pink, P2 blue, used on the bar, gauge and super meter. Tekken 8 #00: red vs blue sub-bar. | Give each side its own accent on the bar edge, the name plate and the power slots. Keep the gold fill if it's part of the brand. |
| F3 | No damage trail; HP just drops. | Tekken 8 #00 (right bar): the recoverable chunk stays a lighter colour. GBVS:R #01: a red trail behind the green bar. | Add a red "ghost" bar that drains about 0.4 s after a hit. |
| F4 | Q/E powers are dark squares with a letter, in the bottom corners. | GBVS:R #01/#04: a row of skill icons **directly under the health bar**, each with its input arrow, greyed while cooling down. GG Strive #00: Burst sits under the bar. | Move Q/E under each health bar, give each power an icon in its effect colour with a radial cooldown fill, and keep Q/E as a small badge. |
| F5 | Round pips (small hollow diamonds) sit under the names, far from the timer. | Tekken 8 #00: three round dots sit just above each bar, next to the timer. SF6 #09: round markers by the timer. GG Strive #00: hearts above the timer emblem. | Move bigger pips beside the timer. |
| F6 | Timer "44" plus "ROUND 1" floats with no frame. | GG Strive #00: framed emblem labelled ROUND TIME. GBVS:R #01: framed diamond. Tekken 8 #00: large numerals overlapping both bars. | Put the timer and round number in a small framed plate (sandstone/bronze to fit the arena). |
| F7 | ∞ in untimed modes. (v1 said hide it; **retracted**.) | GBVS:R #01 shows a large ∞ in the timer slot in a real mode. | Keep ∞; just give it the same frame as #12. |
| F8 | Combo counter, if shown, is off to the side. | GBVS:R #01: the hit count "13" sits by the **defender's** bar. GG Strive #09/#13: big "COUNTER" / "TWO" callouts on the attacker's side. | Anchor the combo count under the bar of the player being hit. |
| F9 | Letterbox black bars top and bottom at 16:9 (s6 capture). | No reference shot has letterboxing; the HUD sits over the scene. | Fit the canvas to the full viewport and keep the HUD safe area inside it. |
| F10 | Lightning power is a flat white ribbon; hits have small sparks. | Every in-fight shot (SF6 #09, T8 #05, GG Strive #01–#07) layers its effects: a bright core, coloured glow, particles and a screen tint. | Add an additive glow + bloom pass on power effects, plus bigger heavy-hit sparks and a distinct blue block flash. |
| F11 | No sound, no pause or quit, braziers blown out. | (Not visible in screenshots; kept from v1 as judgement.) | Add sound, an ESC pause with "Quit = forfeit" when staked, and fix the flame emissive. |

What already matches the references: corner portraits with the names (all four HUD games do this), a big
centred timer, and the scene left clear in the middle third.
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
2. HUD to reference standard: F1–F5 layout/colour/trail/powers/pips, F9 full-bleed canvas, then F10 effects.
3. Sound + pause (F11) and gamepad / hold-back block (#15, #16).
4. Character select + Controls layout (#18, #19), then P2.
