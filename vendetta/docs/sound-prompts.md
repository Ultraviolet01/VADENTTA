# VENDETTA — sound generation prompts

Paste each prompt into a generator. Save the result in `vendetta/sound/` with the given file name, and the game code will pick it up.

- **Music:** a text-to-music tool (Suno, Udio, Stable Audio).
- **Sound effects and voices:** a text-to-sound-effects tool (ElevenLabs Sound Effects, Stable Audio).

**Rules for every sound:**
- Everything must be original.
- No lyrics.
- No announcer words. The fight call is a sound, not a voice saying "fight".
- Don't name other games or artists in the prompts.

Formats:
- Music: `.mp3` at 192 kbps or better, cut so it loops cleanly.
- Sound effects: short `.mp3` or `.ogg`, trimmed so the sound starts at 0 ms with no leading silence.

---

## 1. Music

### main_theme.mp3 — title / menus (loop, 90–120 s)
> Dark cinematic fighting-game main theme, instrumental, no vocals. Slow, menacing build at 80 BPM: deep taiko drums, low brass stabs, distorted cello ostinato, metallic anvil hits on the off-beat, distant thunder rumble, a lone desert reed flute melody over the top. Mid-section rises with choir pads (wordless "ah"), war drums double up, then drops back to the cello riff so it loops seamlessly. Gritty, epic, blood-and-honour mood, high stakes, modern trailer mix, punchy low end.

### fight_sandtemple.mp3 — Sand Temple arena (loop, 90 s)
> Intense instrumental fight music, 140 BPM, desert temple setting. Driving frame drums, darbuka and taiko groove, distorted bass riff, oud and ney flute phrases in a Phrygian dominant scale, sharp string staccatos, occasional sword-ring metal hits. Relentless energy, no vocals, no slow intro, loopable ending that flows back into the start.

### fight_stormforge.mp3 — Stormforge Cliff arena (loop, 90 s)
> Intense instrumental fight music, 150 BPM, storm-battered forge on a sea cliff. Industrial percussion — hammer on anvil, clanking chains, heavy kick drum — with a crunchy distorted synth bass, aggressive low strings, brass hits, rolling thunder and rain textures underneath. Dark, electric, relentless, no vocals, no slow intro, seamless loop.

### victory_sting.mp3 (4–6 s)
> Short triumphant victory sting for a dark fighting game: big taiko hit, rising brass fanfare in a minor-to-major lift, cymbal swell, ends on one powerful sustained chord. No vocals.

### defeat_sting.mp3 (4–6 s)
> Short somber defeat sting: low cello and brass descending minor phrase, single slow drum hit, fading wind. No vocals.

---

## 2. Combat sound effects

| File | Prompt |
|---|---|
| `whoosh_punch.mp3` | Fast heavy fist swinging through air, short whoosh, close mic, 0.3 s |
| `whoosh_dagger.mp3` | Quick thin blade slicing air, sharp metallic swish, 0.25 s |
| `whoosh_spear.mp3` | Long wooden spear thrust whooshing through air, deep swoosh with a slight whistle, 0.4 s |
| `whoosh_kick.mp3` | Leg kick swinging through air, cloth flap and whoosh, 0.3 s |
| `hit_light.mp3` | Punch landing on body, tight meaty thud, fighting game impact, 0.25 s |
| `hit_heavy.mp3` | Brutal heavy punch impact on body, deep bassy crunch with a bone-snap layer, 0.5 s |
| `hit_blade.mp3` | Dagger slash connecting with leather armour and flesh, sharp cut plus thud, 0.35 s |
| `hit_spear.mp3` | Spear tip striking armoured body, wooden knock plus metal clank and thud, 0.4 s |
| `block_metal.mp3` | Strike blocked by metal bracer, bright clang with short ring-out, 0.4 s |
| `block_arm.mp3` | Punch blocked by forearm, dull padded thump, 0.25 s |
| `dash_roll.mp3` | Fighter rolling on stone floor, quick cloth rustle and body tumble, 0.5 s |
| `footstep_stone.mp3` | Single boot footstep on dusty stone, 0.15 s |
| `body_fall.mp3` | Heavy body collapsing onto stone floor, thud with dust, 0.8 s |
| `ko_slam.mp3` | Huge cinematic knockout impact, deep sub boom, crunch, reverb tail, 1.5 s |
| `round_bell.mp3` | Single deep bronze gong strike, long ringing tail, 2 s |
| `fight_stinger.mp3` | Aggressive start-of-round hit: taiko slam + metal clang + reverse cymbal rise, no voice, 1.2 s |
| `combo_tick.mp3` | Short punchy metallic ping for a combo counter, 0.1 s |

## 3. Power sound effects

| File | Prompt |
|---|---|
| `viper_dust.mp3` | Burst of sand thrown into the air, gritty hiss and scatter, wind gust, 1 s |
| `viper_bladedash.mp3` | Assassin zipping forward at blinding speed, sharp air tear plus blade ring, 0.6 s |
| `havoc_lightning.mp3` | Real lightning bolt striking ground very close, crackling build then violent thunder crack and rumble, 2 s |
| `havoc_stunwave.mp3` | Fist slams the ground, deep shockwave thump, electric crackle spreading outward, 1.2 s |
| `siren_heal.mp3` | Gentle magical water swell rising, shimmering chimes, soft wave wash, 1.5 s |
| `siren_shield_up.mp3` | Water bubble shield forming, rising liquid whoosh and glassy hum, 1 s |
| `siren_shield_hit.mp3` | Strike hitting a water shield, splashy ripple with glassy ping, 0.4 s |
| `siren_shield_break.mp3` | Water shield shattering, glass-like burst and splash, 0.8 s |

---

## 4. Fighter voices (grunts and efforts — no words)

Generate each line **3 times** and keep the variants (e.g. `viper_attack_1/2/3.mp3`). The game plays a random one, so it doesn't sound repetitive.

**Viper** — male desert assassin, lean and quick: a sharp, lighter male voice (not as deep as Havoc), early 30s
| File | Prompt |
|---|---|
| `viper_attack` | Lean male fighter short sharp exhale "hah!" while slashing, quick and fierce, 0.3 s, no words |
| `viper_heavy` | Lean male fighter powerful effort yell "hyaaah!" on a heavy kick, 0.6 s, no words |
| `viper_hurt` | Male fighter pained grunt after being punched, short "ugh", 0.4 s |
| `viper_ko` | Male fighter knocked out, long pained cry fading, 1.2 s, no words |
| `viper_win` | Male assassin low confident laugh, short, 1 s |

**Havoc** — huge male brute, deep, gravelly, roaring
| File | Prompt |
|---|---|
| `havoc_attack` | Large muscular man short deep grunt "hrrh!" throwing a punch, 0.3 s, no words |
| `havoc_heavy` | Large man massive roaring effort yell "RAAH!" on a heavy elbow strike, 0.7 s, no words |
| `havoc_hurt` | Large man deep pained grunt after a hit, 0.4 s |
| `havoc_ko` | Large man knocked out, deep groan and collapse breath, 1.2 s, no words |
| `havoc_win` | Large brute deep triumphant roar, 1.2 s, no words |

**Siren** — female water guardian, calm, strong, clear
| File | Prompt |
|---|---|
| `siren_attack` | Female warrior focused short exhale "hup!" thrusting a spear, 0.3 s, no words |
| `siren_heavy` | Female warrior strong rising effort cry "haaa!" on a big spear strike, 0.6 s, no words |
| `siren_hurt` | Female warrior short pained gasp after a hit, 0.4 s |
| `siren_ko` | Female warrior knocked out, long fading cry, 1.2 s, no words |
| `siren_win` | Female warrior calm proud exhale and light laugh, 1 s, no words |

---

## 5. UI sounds

| File | Prompt |
|---|---|
| `ui_hover.mp3` | Tiny soft metallic tick, UI hover, 0.05 s |
| `ui_confirm.mp3` | Solid UI confirm: short metal clank with low thump, 0.3 s |
| `ui_switch.mp3` | Quick whoosh for switching fighters, 0.3 s |
| `ui_lockin.mp3` | Fighter lock-in: heavy impact plus low boom, 0.8 s |
| `stake_lock.mp3` | Coins clinking then a heavy chain locking, 1 s |
| `payout_tick.mp3` | Single bright coin tick for a count-up, 0.08 s |
| `transition_whoosh.mp3` | Fiery ember whoosh sweeping left to right, 0.4 s |
