// Fight scene entry point: reads URL params, builds renderer + arena + fighters,
// drives the main loop and the HUD.
import * as THREE from 'three';
import { onProgress } from './assets.js';
import { Arena } from './arena.js';
import { FIGHTERS } from './fighters.js';
import { Fighter } from './fighter.js';
import { Combat } from './combat.js';
import { KeyboardController } from './input.js';
import { Match } from './match.js';
import { AIController } from './ai.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const P = new URLSearchParams(location.search);
const ids = [P.get('p1'), P.get('p2')].map((v, i) => (v || ['VIPER', 'HAVOC'][i]).toUpperCase()).map(v => FIGHTERS[v] ? v : 'VIPER');
const mode = P.get('mode') || 'ai';
const stake = +(P.get('stake') || 0);
// Arena: the opponent's home stage (Viper: Sand Temple, Havoc: Stormforge Cliff; Siren has none, so the storm cliff by the sea). ?arena= overrides.
const HOME = { VIPER: 'sandtemple', HAVOC: 'stormforge', SIREN: 'stormforge' };
const arenaId = (P.get('arena') || HOME[ids[1]] || 'sandtemple').toLowerCase();

// --- HUD wiring to the chosen fighters (text/images only, no restyle) ---
const names = document.querySelectorAll('.nm'), ports = document.querySelectorAll('.port');
ids.forEach((id, i) => {
  names[i].textContent = id;
  ports[i].style.cssText = `background:#14110f url(Face_${id[0] + id.slice(1).toLowerCase()}.png) center/cover` + (i ? ';transform:scaleX(-1)' : '');
});
const pot = document.querySelector('.pot'), er = document.querySelector('.er');
if (!stake) { pot.style.display = 'none'; er.style.display = 'none'; }
else if (mode === 'ai') pot.textContent = `STAKE ${stake} SOL · WIN ${+(stake * 1.5).toFixed(3)}`;
else pot.textContent = `POT · ${+(stake * 2).toFixed(3)} SOL`;

HUD.loading(0);
const GLYPH = { dustBlind: '◌', bladeDash: '➶', lightning: 'ϟ', stunWave: '◎', heal: '✚', shield: '⬡' };
ids.forEach((id, i) => HUD.powers && HUD.powers(i + 1, ['q', 'e'].map(k => [k, FIGHTERS[id].powers[k].name, GLYPH[FIGHTERS[id].powers[k].id] || '✦'])));
HUD.health(1, 100); HUD.health(2, 100); ['q1', 'e1', 'q2', 'e2'].forEach(i => HUD.cooldown(i, 0));
onProgress(f => HUD.loading(Math.min(.99, f)));

// --- renderer / scene ---
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .95;
const scene = new THREE.Scene();
const arena = new Arena(arenaId);
const fighters = [new Fighter(FIGHTERS[ids[0]], 1), new Fighter(FIGHTERS[ids[1]], 2)];

// Bloom: only HDR-bright things (lightning, sparks, flames) glow; the lit arena stays under threshold.
// ?fx=low turns it off; it also switches itself off if the frame rate stays low.
let composer = null, bloomPass = null;
if (P.get('fx') !== 'low') {
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, null));
  bloomPass = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), .55, .45, .95);
  composer.addPass(bloomPass); composer.addPass(new OutputPass());
}
let slow = 0;
// Adaptive quality: when frames run slow for a while, first lower the render resolution,
// then turn bloom off, then lower resolution again, so the fight stays fluid. ?fx=high disables this.
const QUALITY = [() => setRatio(1), () => { if (composer) { composer.dispose(); composer = null; } },
  () => setRatio(.8)];
let qStep = 0;
function setRatio(r) { renderer.setPixelRatio(r); resize(); }
function draw(dt) {
  if (composer) { composer.passes[0].camera = arena.camera; composer.render(dt); }
  else renderer.render(scene, arena.camera);
  if (P.get('fx') === 'high' || qStep >= QUALITY.length) return;
  slow = dt > 1 / 40 ? slow + dt : Math.max(0, slow - dt * .5);
  if (slow > .8) { QUALITY[qStep++](); slow = 0; console.info('quality step', qStep); }
}

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  if (composer) composer.setSize(innerWidth, innerHeight);
  if (arena.camera) { arena.camera.aspect = innerWidth / innerHeight; arena.camera.updateProjectionMatrix(); }
}
addEventListener('resize', resize);

export const game = { scene, arena, fighters, mode, stake, ids, renderer, controllers: [], fighting: true };
const combat = game.combat = new Combat(game);
game.controllers[0] = new KeyboardController(fighters[0]);
// P2: the AI. Friend/online opponents will plug in here as a network controller;
// until that exists those modes also fight the AI (and say so).
game.controllers[1] = new AIController(fighters[1], fighters[0], combat, stake > 0 ? 'normal' : (P.get('diff') || sessionStorage.getItem('vd.diff') || 'normal'));
if (P.get('demo')) game.controllers[0] = new AIController(fighters[0], fighters[1], combat, P.get('diff') || sessionStorage.getItem('vd.diff') || 'normal');   // attract/demo mode: AI vs AI
const pvpRoom = (mode === 'friend' || mode === 'online') && stake > 0 ? JSON.parse(sessionStorage.getItem('vd.room') || 'null') : null;
if (mode !== 'ai' && !pvpRoom) setTimeout(() => VD.toast('PRACTICE OPPONENT', 'No room joined — this fight is against the AI.', 'info', 6000), 2500);

let shown = [];
function syncHUD() {
  fighters.forEach((f, i) => {
    const hp = Math.round(f.hp);
    if (shown[i] !== hp) { HUD.health(i + 1, hp); shown[i] = hp; }
    for (const k of ['q', 'e']) HUD.cooldown(k + (i + 1), f.cd[k] / f.def.powers[k].cd);
  });
  // Last Breath: tell the player once per match the moment it unlocks
  const me = fighters[0];
  if (game.fighting && !me.lbUsed && !me.lbTold && me.hp > 0 && me.hp < 30) { me.lbTold = true; game.prompt('H', 'LAST BREATH', 'ONE LUNGING STRIKE · ONCE PER MATCH', 3200); }
}

/** One simulation frame. Controllers → powers → fighters → strikes → HUD. */
game.simulate = (dt) => {
  const [a, b] = fighters;
  if (game.fighting) game.controllers.forEach(c => c && c.update(dt));
  else fighters.forEach(f => f.ctrl = {});
  fighters.forEach((f, i) => {
    const c = game.controllers[i];
    if (f.ctrl.power && combat.cast(f, fighters[1 - i], f.ctrl.power)) c && c.consumed();
  });
  const frozen = combat.update(dt, fighters);
  const ea = a.update(dt, b, arena, frozen), eb = b.update(dt, a, arena, frozen);
  fighters.forEach((f, i) => { if (f.consumed) { f.consumed = false; game.controllers[i] && game.controllers[i].consumed(); } });
  combat.strikes(a, b, ea); combat.strikes(b, a, eb);
  syncHUD();
};
const match = game.match = new Match(game);
// Head-to-head: the round starts only once both players are in the arena (js/net.js).
let netReady = null, netGo;
if (pvpRoom) netReady = new Promise(r => netGo = r);
game.onReady = () => {
  if (!netReady) return match.start();
  HUD.loading(1); VD.toast('WAITING FOR YOUR OPPONENT', 'Connecting through the MagicBlock rollup…', 'info', 5000);
  netReady.then(() => match.start());
};

// ---- Sound (js/audio.js). Missing files are skipped, so this is safe before the sounds exist.
const SND = window.VDAudio || { play() {}, music() {}, preload() {} };
const WEAPON = { VIPER: 'dagger', HAVOC: 'punch', SIREN: 'spear' };
const POWER_SND = { dustBlind: 'viper_dust', bladeDash: 'viper_bladedash', stunWave: 'havoc_stunwave', heal: 'siren_heal', shield: 'siren_shield_up' };
const HIT_SND = { VIPER: 'hit_blade', HAVOC: 'hit_light', SIREN: 'hit_spear' };
const VOICE_FALLBACK = { heavy: 'attack' };   // until a fighter has a heavy yell, the attack grunt stands in
const voice = (f, line, chance = 1) => { const n = f.def.name.toLowerCase() + '_'; if (Math.random() < chance) SND.play(n + line, { vol: .9, fallback: VOICE_FALLBACK[line] && n + VOICE_FALLBACK[line] }); };
fighters.forEach(f => {
  f.onAttack = mv => {
    SND.play(mv.bone === 'RightFoot' ? 'whoosh_kick' : 'whoosh_' + WEAPON[f.def.name], { vol: mv.heavy ? 1 : .75 });
    voice(f, mv.heavy ? 'heavy' : 'attack', mv.heavy ? .9 : .4);
  };
});
combat.onEvent = (type, d) => {
  if (type === 'hit' || type === 'ko') {
    SND.play(d.heavy ? 'hit_heavy' : HIT_SND[d.att.def.name] || 'hit_light', { vol: d.heavy ? 1 : .85, fallback: 'hit_light' });
    if (d.att.combo > 1) SND.play('combo_tick', { vol: .5, rate: 1 + .06 * Math.min(d.att.combo, 8), jitter: 0 });
    // eager taunt ("Come on!") on the 3rd hit of a combo: half the time, at most once per 10 s per fighter
    if (d.att.combo === 3 && type === 'hit' && Math.random() < .5 && (performance.now() - (d.att.tauntAt || -1e9)) > 10000) { d.att.tauntAt = performance.now(); setTimeout(() => voice(d.att, 'taunt'), 250); }
    if (type === 'ko') {
      voice(d.def, 'ko');
      // Viper's blade finish has its own fatal slice + thud; everyone else gets the cinematic slam and a body fall
      if (d.att.def.name === 'VIPER') SND.play('ko_dagger', { fallback: 'ko_slam', jitter: 0 });
      else { SND.play('ko_slam'); setTimeout(() => SND.play('body_fall'), 650); }
    }
    else voice(d.def, 'hurt', d.heavy ? .8 : .35);
  } else if (type === 'block') SND.play(d.def.def.name === 'HAVOC' ? 'block_arm' : 'block_metal', { vol: .8, fallback: 'block_metal' });
  else if (type === 'absorb') { if (d.def.shieldHp > 0) SND.play('siren_shield_hit', { fallback: 'block_metal' }); }
  else if (type === 'shieldBreak') SND.play('siren_shield_break');
  else if (type === 'power') { if (POWER_SND[d.id]) SND.play(POWER_SND[d.id]); }
  else if (type === 'bolt') SND.play('havoc_lightning', { vol: 1, jitter: .05 });   // on impact, not on cast
};
match.onEvent = (type) => {
  if (type === 'round') {
    SND.play('round_bell', { jitter: 0 });
    // final round: the player's fighter calls "Give me everything you got!" (instead of "Let's go!")
    const fin = match.wins[0] === 1 && match.wins[1] === 1;
    const caller = fin && fighters[0];   // the player's fighter calls it (every fighter has the line)
    match.finalCall = !!caller;
    if (caller) setTimeout(() => SND.play(caller.def.name.toLowerCase() + '_final', { jitter: 0 }), 250);
  }
  else if (type === 'fight') { SND.play('fight_stinger', { jitter: 0, vol: .85 }); if (!match.finalCall) SND.play('fight_call', { jitter: 0 }); }   // "Let's go!"
  else if (type === 'end') {
    SND.music(null); const r = match.result; if (!r) return;
    setTimeout(() => SND.play(r.winner.toLowerCase() + '_win'), 400);     // "I win!"
    setTimeout(() => SND.play(r.loser.toLowerCase() + '_lose'), 1900);    // "How did I lose?!" (fighters that have one)
  }
};
if (sessionStorage.getItem('vd.capture') !== '1') SND.music(arenaId === 'stormforge' ? 'fight_stormforge' : 'fight_sandtemple');
game.step = (dt) => match.step(dt);

// ---- Vendetta Seal: after winning the match, press H in the moment after the KO
// to seal it with your fighter's signature strike (shown on the result screen).
const SEAL = { VIPER: 0xffb347, HAVOC: 0x88bbff, SIREN: 0x3fd6e0 };
match.onEvent = (prev => (type, d) => {
  prev(type, d);
  if (type === 'end' && d && d.p1Won && !P.get('demo')) setTimeout(() => { if (match.state === 'done' && !match.left) game.prompt('H', 'SEAL THE VENDETTA', 'PRESS NOW', 2200); }, 600);
})(match.onEvent);
addEventListener('keydown', e => {
  if ((e.code !== 'KeyF' && e.code !== 'KeyH') || match.state !== 'done' || !match.result || !match.result.p1Won || match.result.sealed || match.left) return;
  const [w, l] = fighters, col = SEAL[w.def.name] || 0xff3b2a, dir = Math.sign(l.x - w.x) || 1;
  match.result.sealed = true; match.hold = match.t + 2.6;
  w.attack = null; w.setState('idle'); w.cast(w.def.powers.e.cast, w.def.powers.e.castSpeed, .7);
  const at = new THREE.Vector3(l.x, 1.1, 0);
  combat.vfx.speedTrail(w, dir, col, .2);
  combat.later(.2, () => {
    if (w.def.name === 'HAVOC') combat.bolt(l.x);
    else if (w.def.name === 'SIREN') { combat.cloud(at, col, 1.6, 1.4); combat.vfx.shockwave(new THREE.Vector3(l.x, .02, 0), col, 3.5); }
    else { combat.vfx.slash(at, dir, col); combat.vfx.slash(at.clone().setY(1.5), -dir, col); combat.vfx.dust(at, dir); }
    combat.vfx.flare(at, col, 3, .3); combat.vfx.streaks(at, col, 40, 9, .5, 1.6);
    arena.flash(); arena.shake(.18, .4); SND.play('ko_slam', { jitter: 0 });
    VD.brand('VENDETTA', 'SEALED', 1800);
  });
});

// ---- Live on the MagicBlock rollup: staked fights stream every move (js/live.js).
const aiStake = mode === 'ai' && stake > 0 ? JSON.parse(sessionStorage.getItem('vd.ai') || 'null') : null;
const liveRoom = (mode === 'friend' || mode === 'online') && stake > 0 ? JSON.parse(sessionStorage.getItem('vd.room') || 'null') : null;
if (aiStake || liveRoom) (async () => {
  try {
    const [chain, { startLive }] = await Promise.all([import('./chain.js'), import('./live.js')]);
    if (aiStake) { startLive(game, BigInt(aiStake.id), { ai: true }); return; }
    const id = chain.codeToId(liveRoom.code), side = liveRoom.role === 'host' ? 1 : 2;
    await chain.connect(true).catch(() => {});
    const m = await chain.fetchMatch(id).catch(() => null);
    // the host hands the match to the rollup (one wallet signature); the guest waits for it
    if (side === 1 && m && !m.delegated && m.statusName === 'LOCKED') await chain.delegateMatch(id).catch(e => console.warn('[delegate]', e));
    for (let i = 0; i < 90 && !(await chain.er.getAccountInfo(chain.matchPdas(id).game).catch(() => null)); i++) await new Promise(r => setTimeout(r, 1000));
    const { startNet } = await import('./net.js');
    const net = startNet(game, id, side);
    startLive(game, id, { ai: false, mySide: side });
    net.ready.then(() => netGo && netGo());
  } catch (e) { console.warn('[live]', e); }
})();

/** Leave for Victory / Defeat with the match result (from P1's point of view). */
game.leave = async (r) => {
  const q = new URLSearchParams({ mode, p1: ids[0], p2: ids[1], stake: String(stake), bet: String(stake) });
  if (liveRoom) q.set('room', liveRoom.code);
  if (aiStake) q.set('mid', String(aiStake.id));
  // Staked friend duel: settle on-chain before showing the result screen.
  const room = JSON.parse(sessionStorage.getItem('vd.room') || 'null');
  let chainRes = null;
  if ((mode === 'friend' || mode === 'online') && stake > 0 && room) {
    const { finishMatch } = await import('./settle.js');
    const chain = await import('./chain.js');
    let lastSay = '';
    const say = t => {                                     // one toast per step, not per countdown tick
      const key = t.replace(/\d+s\b/g, ''); if (key === lastSay) return; lastSay = key;
      VD.toast('SETTLING ON-CHAIN', t, 'info', 6000);
    };
    try {
      await chain.connect(true).catch(() => chain.connect(false));
      const iWon = r.p1Won, host = room.role === 'host';
      const winner = iWon === host ? 1 : 2;                // 1 = host (A), 2 = guest (B)
      localStorage.setItem('vd.pending', JSON.stringify({ code: room.code, winner }));
      chainRes = await finishMatch(chain.codeToId(room.code), winner, say);
      if (chainRes.settleSig) q.set('tx', chainRes.settleSig);
      // the chain's decision is final: if it differs from what this screen saw, follow the chain
      const cw = chainRes.status === 'DECIDED' && chainRes.match ? chainRes.match.winner : 0;
      if ((cw === 1 || cw === 2) && (cw === (host ? 1 : 2)) !== r.p1Won) {
        r = { ...r, p1Won: !r.p1Won, winner: r.loser, loser: r.winner };
        VD.toast('THE CHAIN DECIDED', 'The rollup\'s move log settled this match.', 'info', 6000);
      }
      if (chainRes.status === 'DISPUTED' || chainRes.status === 'EXPIRED')
        VD.toast('STAKES REFUNDED', 'The two results did not match, so both stakes were returned.', 'info', 7000);
      sessionStorage.removeItem('vd.room'); localStorage.removeItem('vd.pending');
    } catch (e) {
      console.error(e);
      VD.toast('SETTLEMENT PENDING', 'Your stake is safe in escrow. Go back to the title screen with your wallet connected to retry settling.', 'err', 9000);
      q.set('pending', '1');
    }
  }
  // Staked AI fight: the rollup decided it from the move log; the referee pays out.
  let aiRes = null;
  if (aiStake) {
    const { finishAi } = await import('./live.js');
    let lastSay = '';
    const say = t => { if (t === lastSay) return; lastSay = t; VD.toast('SETTLING ON-CHAIN', t, 'info', 6000); };
    try {
      aiRes = await (game.settleP || finishAi(BigInt(aiStake.id), say));
      if (aiRes.sig) q.set('tx', aiRes.sig);
      sessionStorage.removeItem('vd.ai');
      if (aiRes.outcome === 'win' && !r.p1Won) VD.toast('THE CHAIN SAYS YOU WON', 'The rollup\'s move log decided this one.', 'ok', 6000);
      if (aiRes.outcome === 'loss' && r.p1Won) VD.toast('RESULT REJECTED', aiRes.reason || 'The referee did not accept this win.', 'err', 8000);
    } catch (e) {
      console.error(e);
      VD.toast('SETTLEMENT PENDING', 'Your stake is safe in escrow. Go back to the title screen with your wallet connected to retry.', 'err', 9000);
      q.set('pending', '1');
    }
  }
  const refunded = chainRes && chainRes.status !== 'DECIDED';
  if (refunded) q.set('refund', '1');
  q.set('mode', mode);
  if (r.p1Won) {
    q.set('w', r.winner); q.set('vs', r.loser); q.set('score', r.score);
    q.set('pot', String(aiRes ? (aiRes.outcome === 'win' ? +(stake * 1.5).toFixed(3) : 0) : mode === 'ai' || refunded ? (refunded ? stake : 0) : +(stake * 2).toFixed(3)));
    if (r.perfect) q.set('perfect', '1');
    if (r.sealed) q.set('seal', '1');
    if (fighters[0].lbUsed) q.set('lb', '1');
    q.set('hits', r.stats.hits); q.set('combo', r.stats.bestCombo); q.set('powers', r.stats.powers); q.set('time', r.time);
    VD.go('Victory_Screen.html?' + q);
  } else {
    q.set('me', ids[0]); q.set('w', r.winner); q.set('score', r.scoreP1);
    if (mode === 'ai') q.set('stake', aiRes ? String(+(stake / 2).toFixed(3)) : '0');   // AI loss costs half the stake
    VD.go('Defeat_Screen.html?' + q);
  }
};
window.__vd = game;   // debug handle

async function boot() {
  try {
    await Promise.all([arena.load(scene), ...fighters.map(f => f.load(scene))]);
  } catch (e) {
    console.error(e); VD.toast('LOAD FAILED', 'Could not load the arena or fighters. Refresh to retry.', 'err', 8000); return;
  }
  resize();
  fighters[0].reset(arena.spawn1.x); fighters[1].reset(arena.spawn2.x);
  fighters[0].face(fighters[1]); fighters[1].face(fighters[0]);
  HUD.loading(1);
  // Warm up: compile every shader and run each effect once, far off-screen, so the first
  // real hit / power never stalls the frame (that was the random "hang" mid-fight).
  try {
    const v = combat.vfx, far = new THREE.Vector3(900, 1, 0), w = 0xffffff;
    v.shockwave(far, w, 2); v.slash(far, 1, w); v.dust(far, 1); v.flare(far, w, 2, .1); v.streaks(far, w, 6, 4, .1, 1);
    v.arc(far, far.clone().add(new THREE.Vector3(2, 0, 0)), w, .1); v.shatter(far, w);
    renderer.compile(scene, arena.camera);
    if (composer) { composer.passes[0].camera = arena.camera; composer.render(.016); } else renderer.render(scene, arena.camera);
  } catch (e) { console.warn('[warmup]', e); }
  game.onReady && game.onReady();
  let last = performance.now(), t = 0;
  // Capture mode (sessionStorage vd.capture=1): no real-time loop; a recorder calls __frame()
  // once per video frame, so the game advances exactly 1/30 s per frame and nothing skips.
  if (sessionStorage.getItem('vd.capture') === '1') {
    const cp = sessionStorage.getItem('vd.captureP1');
    if (cp) game.controllers[0] = new AIController(fighters[0], fighters[1], combat, cp === 'ai' ? 'normal' : cp);
    window.__frame = (render = true) => {
      const dt = 1 / 30; t += dt;
      if (game.step) game.step(dt, t); else for (const f of fighters) f.mixer.update(dt);
      arena.update(dt, t, fighters[0].x, fighters[1].x);
      if (render) { if (composer) { composer.passes[0].camera = arena.camera; composer.render(dt); } else renderer.render(scene, arena.camera); }
    };
    window.__ready = true; return;
  }
  renderer.setAnimationLoop(now => {
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    if (game.paused) { draw(0); return; }
    t += dt;
    if (game.step) game.step(dt, t);
    else for (const f of fighters) f.mixer.update(dt);
    arena.update(dt, t, fighters[0].x, fighters[1].x);
    draw(dt);
  });
}
boot();

// ---- Pause (Esc / P / button): fights against the AI only. Never in a duel against a person.
if (mode === 'ai' && !P.get('demo') && sessionStorage.getItem('vd.capture') !== '1') {
  const st = document.createElement('style');
  st.textContent = '.vd-pause{position:fixed;inset:0;z-index:9000;background:#050404d9;display:none;flex-direction:column;align-items:center;justify-content:center;gap:14px;font-family:Rajdhani,sans-serif;color:#f0e6d6}.vd-pause.on{display:flex}.vd-pause h2{font:900 44px Cinzel,serif;letter-spacing:.3em;margin:0 0 14px;padding-left:.3em}.vd-pause button{width:300px;font:700 20px Rajdhani,sans-serif;letter-spacing:.3em;color:#f0e6d6;background:#14110fd9;border:2px solid #a8743a;padding:13px 0;cursor:pointer;transition:.2s}.vd-pause button:hover{background:#ff8a2a;color:#14110f;border-color:#ff8a2a;transform:scale(1.05)}.vd-pause .vol{display:flex;flex-direction:column;gap:10px;margin-top:10px;width:300px}.vd-pause label{display:flex;justify-content:space-between;align-items:center;font:700 13px Rajdhani,sans-serif;letter-spacing:.2em;opacity:.85}.vd-pause input[type=range]{width:160px;accent-color:#ff8a2a;cursor:pointer}.vd-pause small{opacity:.55;letter-spacing:.2em;font-size:13px}.vd-pbtn{position:fixed;bottom:.6vh;left:3vw;z-index:9999;height:28px;padding:0 12px;font:700 13px Rajdhani,sans-serif;letter-spacing:.2em;color:#f0e6d6;background:#14110fcc;border:1px solid #a8743a;cursor:pointer}.vd-pbtn:hover{background:#ff8a2a;color:#14110f}@media(max-width:760px){.vd-pbtn{display:none}}';
  document.head.appendChild(st);
  const ov = document.createElement('div'); ov.className = 'vd-pause';
  ov.innerHTML = '<h2>PAUSED</h2><button data-a="r">RESUME</button><button data-a="q">QUIT FIGHT</button><div class="vol"><label>SOUND FX <input type="range" min="0" max="1" step="0.05" id="vSfx"></label><label>MUSIC <input type="range" min="0" max="1" step="0.05" id="vMus"></label></div><small>ESC / P TO RESUME · M MUTE</small>';
  document.body.appendChild(ov);
  const vs = ov.querySelector('#vSfx'), vm = ov.querySelector('#vMus'), A = window.VDAudio;
  if (A) { vs.value = A.sfx; vm.value = A.musicVol; vs.oninput = () => A.setVolume(+vs.value, null); vm.oninput = () => A.setVolume(null, +vm.value); }
  [vs, vm].forEach(r => r.addEventListener('keydown', e => { if (e.key !== 'Escape' && e.code !== 'KeyP') e.stopPropagation(); }));
  const pb = document.createElement('button'); pb.className = 'vd-pbtn'; pb.textContent = 'II PAUSE'; pb.title = 'Pause (Esc or P)';
  document.body.appendChild(pb);
  const canPause = () => !match.left && match.state !== 'done';
  const setP = on => {
    if (on && !canPause()) return;
    game.paused = on; ov.classList.toggle('on', on); pb.blur();
  };
  game.pause = setP;
  pb.onclick = () => setP(!game.paused);
  ov.onclick = e => { const a = e.target.dataset && e.target.dataset.a; if (a === 'r') setP(false); if (a === 'q') VD.go('Mode_Select.html'); };
  addEventListener('keydown', e => { if (e.code === 'Escape' || e.code === 'KeyP') { e.preventDefault(); setP(!game.paused); } });
  addEventListener('blur', () => { if (!game.paused && game.fighting) setP(true); });
}

// Staked AI fight: start settling the instant the match ends, while the KO / Seal moment plays,
// so the result screen appears as soon as possible instead of waiting for the hold to finish.
match.onEvent = (prev => (type, d) => {
  prev(type, d);
  if (type === 'end' && aiStake && !game.settleP) {
    game.settleP = import('./live.js').then(({ finishAi }) => finishAi(BigInt(aiStake.id), () => {}));
    game.settleP.catch(() => {});
  }
})(match.onEvent);

// Big centre key prompt for short timed actions (Last Breath, Seal).
{ const el = document.createElement('div'); el.className = 'vd-prompt'; document.body.appendChild(el); let t = 0;
  game.prompt = (key, title, sub, ms = 2000) => { el.innerHTML = `<kbd>${key}</kbd><div>${title}<small>${sub}</small></div>`; el.classList.add('show'); clearTimeout(t); t = setTimeout(() => el.classList.remove('show'), ms); };
  addEventListener('keydown', e => { if (e.code === 'KeyH' || e.code === 'KeyF') el.classList.remove('show'); }); }
