// Fight scene entry point: reads URL params, builds renderer + arena + fighters,
// drives the main loop and the HUD.
import * as THREE from 'three';
import { onProgress } from './assets.js';
import { Arena } from './arena.js';
import { FIGHTERS } from './fighters.js';
import { Fighter } from './fighter.js';

const P = new URLSearchParams(location.search);
const ids = [P.get('p1'), P.get('p2')].map((v, i) => (v || ['VIPER', 'HAVOC'][i]).toUpperCase()).map(v => FIGHTERS[v] ? v : 'VIPER');
const mode = P.get('mode') || 'ai';
const stake = +(P.get('stake') || 0);
const arenaId = (P.get('arena') || 'sandtemple').toLowerCase();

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

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  if (arena.camera) { arena.camera.aspect = innerWidth / innerHeight; arena.camera.updateProjectionMatrix(); }
}
addEventListener('resize', resize);

export const game = { scene, arena, fighters, mode, stake, ids, renderer };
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
  renderer.setAnimationLoop(now => {
    const dt = Math.min(.05, (now - last) / 1000); last = now; t += dt;
    if (game.step) game.step(dt, t);
    else for (const f of fighters) f.mixer.update(dt);
    arena.update(dt, t, fighters[0].x, fighters[1].x);
    renderer.render(scene, arena.camera);
  });
}
boot();
