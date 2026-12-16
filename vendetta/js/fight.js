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
if (mode === 'ai' || !stake) { pot.style.display = 'none'; er.style.display = 'none'; }
else pot.textContent = `POT · ${+(stake * 2).toFixed(3)} SOL`;

HUD.loading(0);
const GLYPH = { dustBlind: '◌', bladeDash: '➶', lightning: 'ϟ', stunWave: '◎', heal: '✚', shield: '⬡' };
ids.forEach((id, i) => HUD.powers && HUD.powers(i + 1, ['q', 'e'].map(k => [k, FIGHTERS[id].powers[k].name, GLYPH[FIGHTERS[id].powers[k].id] || '✦'])));
HUD.health(1, 100); HUD.health(2, 100); ['q1', 'e1', 'q2', 'e2'].forEach(i => HUD.cooldown(i, 0));
onProgress(f => HUD.loading(Math.min(.99, f)));

// --- renderer / scene ---
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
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
function draw(dt) {
  if (composer) {
    composer.passes[0].camera = arena.camera; composer.render(dt);
    slow = dt > 1 / 38 ? slow + dt : Math.max(0, slow - dt * .5);
    if (slow > 4 && P.get('fx') !== 'high') { composer.dispose(); composer = null; console.info('bloom off: low frame rate'); }
  } else renderer.render(scene, arena.camera);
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
game.controllers[1] = new AIController(fighters[1], fighters[0], combat, P.get('diff') || 'normal');
if (P.get('demo')) game.controllers[0] = new AIController(fighters[0], fighters[1], combat, P.get('diff') || 'normal');   // attract/demo mode: AI vs AI
if (mode !== 'ai') setTimeout(() => VD.toast('PRACTICE OPPONENT', 'Live opponents are not connected yet — this fight is against the AI.', 'info', 6000), 2500);

let shown = [];
function syncHUD() {
  fighters.forEach((f, i) => {
    const hp = Math.round(f.hp);
    if (shown[i] !== hp) { HUD.health(i + 1, hp); shown[i] = hp; }
    for (const k of ['q', 'e']) HUD.cooldown(k + (i + 1), f.cd[k] / f.def.powers[k].cd);
  });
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
game.onReady = () => match.start();
game.step = (dt) => match.step(dt);

/** Leave for Victory / Defeat with the match result (from P1's point of view). */
game.leave = async (r) => {
  const q = new URLSearchParams({ mode, p1: ids[0], p2: ids[1], stake: String(stake) });
  // Staked friend duel: settle on-chain before showing the result screen.
  const room = JSON.parse(sessionStorage.getItem('vd.room') || 'null');
  let chainRes = null;
  if (mode === 'friend' && stake > 0 && room) {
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
      if (chainRes.status === 'DISPUTED' || chainRes.status === 'EXPIRED')
        VD.toast('STAKES REFUNDED', 'The two results did not match, so both stakes were returned.', 'info', 7000);
      sessionStorage.removeItem('vd.room'); localStorage.removeItem('vd.pending');
    } catch (e) {
      console.error(e);
      VD.toast('SETTLEMENT PENDING', 'Your stake is safe in escrow. Go back to the title screen with your wallet connected to retry settling.', 'err', 9000);
      return;
    }
  }
  const refunded = chainRes && chainRes.status !== 'DECIDED';
  if (refunded) q.set('refund', '1');
  q.set('mode', mode);
  if (r.p1Won) {
    q.set('w', r.winner); q.set('vs', r.loser); q.set('score', r.score);
    q.set('pot', String(mode === 'ai' || refunded ? (refunded ? stake : 0) : +(stake * 2).toFixed(3)));
    if (r.perfect) q.set('perfect', '1');
    q.set('hits', r.stats.hits); q.set('combo', r.stats.bestCombo); q.set('powers', r.stats.powers); q.set('time', r.time);
    VD.go('Victory_Screen.html?' + q);
  } else {
    q.set('me', ids[0]); q.set('w', r.winner); q.set('score', r.scoreP1);
    if (mode === 'ai') q.set('stake', '0');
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
    const dt = Math.min(.05, (now - last) / 1000); last = now; t += dt;
    if (game.step) game.step(dt, t);
    else for (const f of fighters) f.mixer.update(dt);
    arena.update(dt, t, fighters[0].x, fighters[1].x);
    draw(dt);
  });
}
boot();
