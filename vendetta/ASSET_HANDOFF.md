# Asset Handoff - VENDETTA fighting game (Solana Blitz v11)

All characters, names, arenas and art in this game are original designs made for this project.
Files live in C:\Users\USER\Documents. Load each GLB separately with GLTFLoader (do NOT base64-embed in HTML; that adds ~33% size and slows first load).

## Coordinate conventions (glTF / three.js)
- Y is up, 1 unit = 1 metre. Floor at y = 0.
- Fight lane runs along X. Camera sits at +Z looking toward -Z.
- Characters face +X by default after loading; rotate Y by +PI/2 (left player) or -PI/2 (right player) as in Viper_vs_Havoc.html.

## Characters
All three share one 22-bone skeleton with Mixamo bone names (mixamorig:Hips, Spine, Spine1, Spine2, Neck, Head, Left/Right Shoulder, Arm, ForeArm, Hand, UpLeg, Leg, Foot, ToeBase).
Clips are named after their source and stored as separate animations in each GLB.

### Viper - Viper_animated.glb (12.9 MB), height ~1.8 m
Dust/desert assassin. Two curved daggers (meshes Blade_L, Blade_R) parented to the hand bones, forward grip.
- Idle: "Sword And Shield Idle" (play at 1.25x) | Walk: "Sword And Shield Walk" | Back: "Walking Backwards"
- Attacks: slash "Sword And Shield Slash 2", combo "Two Hand Sword Combo", stab "Stabbing", kick "Mma Kick", heavy "Mma Kick 3"
- Extras: "Sword And Shield Slash", "Stabbing 2", "Mma Kick 2", "Mma Kick 4", "Withdrawing Sword"
- Block: "Sword And Shield Block" | Roll/dash: "Sprinting Forward Roll", "Running Dive Roll"
- Powers: Q Dust Blind (sand cloud, enemy blinded 3.5 s, 75% miss chance, cd 5 s) / E Blade Dash (lunge, 12 dmg, invulnerable mid-dash, cd 4 s)

### Havoc - Havoc_animated.glb (5.2 MB), height ~1.95 m
Lightning brute, bare-fisted. Sword clips removed.
- Idle: "Fighting Idle" (play at 0.78x) | Walk: "Walking" | Back: "Walking Backwards"
- Attacks: jab "Punching", combo "Punch Combo", cross "Cross Punch", heavy "Elbow Punching", kick "Mma Kick" (+ "Combo Punch", "Mma Kick 2-4")
- Block: "Center Block"
- Powers: Lightning Strike (blue warning ring under target, bolt after 0.75 s, 16 dmg, dodgeable) / Stun Shockwave (ring from Havoc, radius 2.3, 7 dmg + 1.3 s stun unless blocking)
- Shoulder plate and gauntlets are weighted rigid.

### Shared clips (both characters)
Hits: "Head Hit", "Head Hit 2", "Hit To Body", big hit "Hit To Head", "Stunned"
KO: "Knocked Down", "Dying", "Dying 2", "Getting Up" | Win: "Victory", "Golf Putt Victory"

### Siren - Siren_animated.glb (11.3 MB), height ~1.75 m, spear attached to RightHand. Clips: Fighting Idle, Staff Idle, Walk, Walking Backwards, Spear Thrust, Spear Thrust 2, Spear Slash, Spear Sweep, Spear Combo, Mma Kick, Mma Kick 3, Center Block, Sprinting Forward Roll + shared hits/KO/Victory. (Spear clips are sword motions renamed; replace with dedicated spear clips later.) [old note follows]
Water guardian, spear fighter. Body model pending (Hunyuan download issue). Spear ready: Siren_spear.glb (0.6 MB), 2.1 m long along local Z, origin at centre - will be attached to mixamorig:RightHand.
Planned powers: Healing Wave, Water Shield.

## Arenas
Both arenas include: GameCamera (pos 0, 1.3, 7.2 in three.js space, ~34 mm lens / ~42 deg vertical FOV), empties Bound_L (x -13), Bound_R (x +13), SpawnP1 (x -1.3), SpawnP2 (x +1.3), and punctual lights.
Keep fighters between the bounds. Do not move the camera behind z < 3 or the curved backdrop shows its edge.

### Sunken Sand Temple - Arena_SandTemple.glb (7.5 MB) - Viper's stage
Sandstone floor, fluted ruins, doorway with amber runes, serpent statue centrepiece, two braziers with point lights, painted desert-sunset backdrop.
Suggested three.js lighting: warm key DirectionalLight 0xffb070 ~2.5 from upper right, cool fill 0x8a8cff ~0.5, purple rim 0xd99aff ~1.0 from behind. Fog 0xc98a5a near 14 far 30.
Animate: flicker the 'Flames' mesh scale + brazier light intensity (random 0.8-1.2 per frame); drifting dust particles.

### Stormforge Cliff - Arena_Stormforge.glb (6.1 MB) - Havoc's stage
Basalt ledge, stone towers with hanging chains, forge with orange furnace glow, blue runes, painted lightning-storm backdrop.
Suggested lighting: cold moon key 0x99b3ff ~1.5, blue rim 0x8cbfff ~1.5 from behind, keep the orange ForgeLight point light. Fog 0x141a2e near 12 far 28.
Animate: when Havoc casts a lightning power, flash all blue lights to 3x for ~120 ms; slow swing on the chains (rotate 'Iron' group a few degrees).

## Effects colour key
Viper sand/dust 0xc9a15a, Havoc lightning 0x88bbff / white core, Siren water 0x3fd6e0, hit sparks orange 0xffaa33, block sparks 0x88ccff.

## Known limits (honest)
- Rigs use distance-based weights, no twist/finger bones: avoid extreme close-ups.
- Mixamo motions are shared; a slow-motion close-up of knees and shoulders will show pinching.
- Backdrops are 1493 px wide; replace with higher-res versions when available.

## Reference build
Viper_vs_Havoc.html shows working move tables, attack timing curve (slow startup, 2.1x strike, 0.5x recovery), lunge-to-connect, hit-stop, camera shake, powers and simple AI.


## UI screens (HTML, same folder, original design)
Flow: Title_Screen.html (fires 'modeSelected' ai|friend|online and 'connectWallet') -> Character_Select.html -> Stake_Screen.html -> fight + Fight_HUD.html overlay -> Victory_Screen.html
Shared style: Cinzel (titles) + Rajdhani (UI) from Google Fonts; colours panel #14110F, bronze #A8743A, ember #FF8A2A, gold #F5C84B, text #F3E9DC; cut-corner panels.
- Character_Select.html: arrows/hover choose, ENTER/click locks in, ESC back, R random. Fires window event 'fighterSelected' (detail = "VIPER"|"HAVOC"|"SIREN"). Siren shows COMING SOON until Portrait_Siren.png exists.
- Stake_Screen.html: stake buttons 0.05/0.1/0.25/0.5 SOL; LOCK STAKE fires 'stakeRequested' {amount}. The "locked" confirmation is a mock - replace with the real Anchor escrow tx result.
- Fight_HUD.html: API window.HUD.health(player 1|2, 0-100), HUD.cooldown('q1'|'e1'|'q2'|'e2', 0..1 remaining), HUD.timer(sec), HUD.round(n), HUD.wins(player, n), HUD.call(text, subtext). Remove the "// demo" block at the end of the script.
- Victory_Screen.html: URL params ?w=VIPER&vs=HAVOC&score=2 – 0&pot=0.2&perfect=1&tx=<signature> (perfect=1 shows UNTOUCHED; passing tx also removes the MOCK badge) (tx links to Solana explorer devnet). Buttons fire 'rematch' and 'newFighter'. Stats row is placeholder - fill from match data.
Portraits: Portrait_Viper.png, Portrait_Havoc.png (900x1350, transparent). Portrait_Siren.png pending.

- Victory_Viper.png / Victory_Havoc.png: victory-pose portraits used by Victory_Screen.html. Face_Viper.png / Face_Havoc.png: 270px face crops used by the HUD.
- MOCK badges on Stake_Screen.html and Victory_Screen.html must be removed when real transactions are wired.
- Fight_HUD.html has HUD.loading(0..1) for the asset loading overlay; call it while GLBs load.
- All pages show a 'Best played on desktop' notice under 760px width and respect prefers-reduced-motion.


## Title screen extras
- Call window.setWallet(address, balanceSOL) after the wallet connects: the button turns green and shows the address + balance, and the hint text updates.
- FIGHT THE AI is labelled FREE (no stake). Friend and online modes require a connected wallet.

## Sound list (UI + combat) - source from royalty-free packs, keep originals of our own
UI: hover tick, menu confirm, fighter switch whoosh, lock-in impact + low boom, stake lock (coin clink + chain), payout count-up (rising coin ticks), victory sting.
Combat: light hit, heavy hit, blocked hit (metal), dagger swipe, spear whoosh, punch whoosh, body fall, KO slam, round bell, "FIGHT" voice-free stinger.
Powers: sand burst (Viper Q), blade dash zip (Viper E), thunder crack (Havoc Q), shockwave thump (Havoc E), water swell (Siren Q), bubble shield hum (Siren E).
Music: one tense title/menu loop, one fight loop per arena (desert percussion, storm/forge industrial).
Transitions between screens: 0.4s ember wipe (orange gradient sweeping left to right) with the whoosh sound.


## FINAL FLOW (use this)
Title_Screen_3D.html (single PLAY button, fires 'playPressed') -> Mode_Select.html (3 cards: ai | friend | online, fires 'modeSelected', then opens Character_Select_3D.html?mode=...) -> Character_Select_3D.html (fires 'fighterSelected' {fighter, mode}; ESC goes back to Mode_Select) -> Stake_Screen.html (skip for mode=ai, it is free) -> fight with Fight_HUD.html -> Victory_Screen.html.
For mode=friend show a room-code step (create/join) before staking; for mode=online show a matchmaking/searching step.


## Siren update (two-handed spear)
- Siren_animated.glb (20 MB, constraints baked) now holds the spear two-handed: a SpearBone follows the right hand and aims through the left hand every frame.
- Real polearm clips: "Spear Thrust" (main poke, longest reach ~2.2), "Spear Rising Thrust" (anti-air / heavy), "Spear Thrust Slash" (combo). Old sword-based placeholder clips were removed.
- Suggested moves: slash=Spear Thrust (reach 2.2), heavy=Spear Rising Thrust (reach 2.0), combo=Spear Thrust Slash (reach 2.1), kick=Mma Kick, block=Center Block, idle=Staff Idle.
- Compress with Draco/meshopt before shipping; the baked sampling made the file larger.


## COMPLETE FLOW v2 (supersedes earlier flow notes)
Title_Screen_3D.html -> (HOW TO PLAY -> Controls.html) -> PLAY -> Mode_Select.html
  ai     -> Character_Select_3D.html?mode=ai -> fight (no stake)
  friend -> Room_Screen.html (5-char code; events roomCreated{code}, roomJoin{code}; call window.opponentJoined(name)) -> Character_Select_3D.html?mode=friend -> Stake_Screen.html
  online -> Matchmaking.html (events matchSearchStart, matchSearchCancel; call window.setOnline(n), window.matchFound(name)) -> Character_Select_3D.html?mode=online -> Stake_Screen.html
Stake_Screen.html: call window.stakeLocked() on success or window.stakeError('rejected'|'failed'|'funds'|'nowallet').
Fight_HUD.html adds HUD.combo(player, hits) and auto power-ready flash + low-health pulse. Remove the demo block.
End: winner -> Victory_Screen.html?w=..&vs=..&pot=..&tx=..  loser -> Defeat_Screen.html?me=VIPER&w=HAVOC&score=0 – 2&stake=0.1 (stake=0 for practice).
Shared kit: vendetta.css + vendetta.js on every 2D screen (cinema bars, VENDETTA mark, embers, VD.toast(title,msg,kind), VD.error(key), VD.go(url) fade navigation). Error keys: rejected, failed, funds, left, nowallet.
Fallbacks renamed: Title_Screen_fallback.html, Character_Select_fallback.html (lightweight, no WebGL). Use the 3D versions.
Siren images re-rendered with the two-handed grip: Hero_Siren.png (side-on lunge), Portrait_Siren.png, Victory_Siren.png, Face_Siren.png.


## Versus + signature (new)
- Versus_Screen.html?p1=SIREN&p2=HAVOC&mode=friend&stake=0.1&next=Fight_HUD.html : live 3D face-off, split stage, fighter quotes, P1 taunt key T / P2 taunt key Y (or dispatch 'vdTaunt' with 'a'|'b' for online), 7s countdown then VD.brand('FIGHT') and go to next. Use this screen to hide arena loading.
- Flow now: Select (lock) -> AI: Versus directly | Friend/Online: Stake -> Versus -> Fight.
- VD.brand(word, sub, ms): VENDETTA signature molten stamp with sparks + shake. Use for ROUND 1 / FIGHT, KO, VICTORY, DEFEAT, transitions.
- Select now shows play-style tag (Rushdown / Brawler / Zoner) and each fighter's signature line.
- HUD combo counter is smaller and anchored under each bar; bars have heavier frames for contrast on bright stages.
