// Fighter: model + animation mixer + state machine for one player.
// Controllers (keyboard, AI, later the network) only write to fighter.ctrl;
// the fighter turns intents into movement, animations and attack timing.
import * as THREE from 'three';
import { instance, inPlace } from './assets.js';

const FADE = .12;
const MIN_GAP = .75;          // fighters cannot overlap closer than this (m)
const BODY = .22;             // strike lands this far past the target's root (front of the torso)
const STRIKE = 2.1;           // playback multiplier through the strike frames
const RECOVER = 1.6;          // playback multiplier after the last strike
const _v = new THREE.Vector3(), _h = new THREE.Vector3();

export class Fighter {
  constructor(def, side) {
    this.def = def; this.side = side;
    this.root = new THREE.Group();
    this.hp = 100; this.state = 'idle'; this.t = 0;
    this.ctrl = {}; this.cd = { q: 0, e: 0 };
    this.blindT = 0; this.shieldHp = 0; this.shieldT = 0; this.invulnT = 0;
    this.combo = 0; this.stats = { hits: 0, bestCombo: 0, powers: 0, dmgTaken: 0 };
    this.hitIdx = 0;
    this.vx = 0;          // smoothed walk velocity
    this.slide = 0;       // knockback still to travel (m), eased out over a few frames
    this.faceDir = side === 1 ? 1 : -1; this.turnT = 0;
  }

  async load(scene) {
    const { scene: model, animations } = await instance(this.def.file, this.def.size);
    this.model = model;
    model.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    this.root.add(model); scene.add(this.root);
    this.mixer = new THREE.AnimationMixer(model);
    this.clips = {}; inPlace(animations).forEach(c => this.clips[c.name] = c);
    this.bones = {};
    model.traverse(o => { const m = o.name.match(/^mixamorig:?(\w+)$/); if (m) this.bones[m[1]] = o; });
    this.calibrate();
    this.play(this.def.clips.idle, { speed: this.def.idleSpeed });
    return this;
  }

  get x() { return this.root.position.x; }
  set x(v) { this.root.position.x = v; }
  get facing() { return this.faceDir; }   // +1 faces +X (logical; the model turns smoothly toward it)

  /** Find each attack's strike frames by sampling the clip: the moments the strike
   *  bone reaches furthest forward of the hips. Also measures natural reach. */
  calibrate() {
    const tmp = new THREE.AnimationMixer(this.model);
    this.root.rotation.y = Math.PI / 2; this.faceDir = 1; this.root.updateMatrixWorld(true);
    for (const [key, mv] of Object.entries(this.def.moves)) {
      const clip = this.clips[mv.clip], bone = this.bones[mv.bone], hips = this.bones.Hips;
      if (!clip || !bone) { console.warn('missing', mv.clip, mv.bone); continue; }
      const a = tmp.clipAction(clip); a.play();
      const end = clip.duration * mv.end, N = 60, ext = [];
      for (let i = 0; i <= N; i++) {
        a.time = end * i / N; tmp.update(0); this.model.updateMatrixWorld(true);
        bone.getWorldPosition(_v); hips.getWorldPosition(_h);
        ext.push(_v.x - this.root.position.x);   // forward is +X while facing right
      }
      a.stop();
      const max = Math.max(...ext), hits = [];
      for (let i = 1; i < N; i++) {
        if (ext[i] >= ext[i - 1] && ext[i] >= ext[i + 1] && ext[i] >= max * .7) {
          const t = end * i / N;
          if (!hits.length || t - hits[hits.length - 1] > .25) hits.push(t);
        }
      }
      if (!hits.length) hits.push(end * .45);
      hits.sort((p, q) => ext[Math.round(q / end * N)] - ext[Math.round(p / end * N)]);
      mv.hits = hits.slice(0, mv.multi || 1).sort((p, q) => p - q);
      mv.reach = max + mv.ext;   // distance from own root to strike point at full extension
    }
    tmp.stopAllAction(); tmp.uncacheRoot(this.model);
    this.model.updateMatrixWorld(true);
  }

  play(name, { loop = true, speed = 1, fade = FADE, clamp = false, restart = false } = {}) {
    const clip = this.clips[name]; if (!clip) return null;
    const a = this.mixer.clipAction(clip);
    if (this.action === a && !restart) { a.timeScale = speed; return a; }
    a.reset(); a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
    a.clampWhenFinished = clamp || !loop; a.timeScale = speed; a.enabled = true;
    if (this.action && this.action !== a) a.crossFadeFrom(this.action, fade, false);
    a.play(); this.action = a; return a;
  }

  face(opp) { this.faceDir = opp.x >= this.x ? 1 : -1; }
  turn(dt) {   // ease the model's yaw toward the logical facing (~0.08 s turn)
    const want = this.faceDir * Math.PI / 2, r = this.root.rotation;
    r.y += (want - r.y) * (1 - Math.exp(-dt * 45));
    if (Math.abs(want - r.y) < .01) r.y = want;
  }

  canAct() { return ['idle', 'walk', 'back', 'block'].includes(this.state); }

  setState(s) { this.state = s; this.t = 0; }

  reset(x) {
    this.vx = 0; this.slide = 0;
    this.faceDir = this.side === 1 ? 1 : -1; this.root.rotation.y = this.faceDir * Math.PI / 2;
    this.hp = 100; this.x = x; this.cd.q = this.cd.e = 0; this.blindT = this.shieldT = this.shieldHp = this.invulnT = 0;
    this.combo = 0; this.attack = null; this.ctrl = {}; this.setState('idle');
    this.play(this.def.clips.idle, { speed: this.def.idleSpeed, restart: true, fade: 0 });
  }

  startAttack(key) {
    const mv = this.def.moves[key]; if (!mv || !mv.hits) return false;
    this.attack = { key, mv, next: 0, lunge: mv.lunge + .35, back: mv.ext > .5 ? .45 : .2 };
    this.setState('attack');
    this.play(mv.clip, { loop: false, speed: mv.speed, restart: true, fade: .08 });
    if (this.onAttack) this.onAttack(mv);
    return true;
  }

  /** Per-frame. Returns strike events [{mv, point}] for combat to resolve. */
  update(dt, opp, arena, frozen) {
    const D = this.def, C = this.ctrl, events = [];
    this.t += dt;
    for (const k of ['q', 'e']) this.cd[k] = Math.max(0, this.cd[k] - dt);
    this.blindT = Math.max(0, this.blindT - dt); this.invulnT = Math.max(0, this.invulnT - dt);
    if (this.shieldT > 0) { this.shieldT -= dt; if (this.shieldT <= 0) this.shieldHp = 0; }
    if (frozen) { this.mixer.update(0); return events; }

    const toOpp = Math.sign(opp.x - this.x) || (this.side === 1 ? 1 : -1);
    if (!['attack', 'dash', 'cast'].includes(this.state)) this.face(opp);

    switch (this.state) {
      case 'idle': case 'walk': case 'back': case 'block': {
        if (C.block) {
          if (this.state !== 'block') { this.setState('block'); this.play(D.clips.block, { loop: false, speed: 1.6 }); }
          // hold the guard pose once the arms are up
          if (this.action && this.action.time > this.action.getClip().duration * .4) this.action.timeScale = 0;
          break;
        }
        if (C.dash) { this.consumed = true; this.startDash(C.right ? 1 : C.left ? -1 : toOpp); break; }
        if (C.attack && this.startAttack(C.attack)) { this.consumed = true; break; }
        const dir = (C.right ? 1 : 0) - (C.left ? 1 : 0);
        const fwd = dir === toOpp;
        const target = dir * D.walk * (fwd || D.range ? 1 : .8);   // zoners back-pedal at full speed
        this.vx += (target - this.vx) * (1 - Math.exp(-dt * 26));   // ease in/out instead of instant start/stop
        this.x += this.vx * dt;
        if (dir) {
          const s = fwd ? 'walk' : 'back';
          if (this.state !== s) { this.setState(s); this.play(fwd ? D.clips.walk : D.clips.back, { speed: 1.15, fade: .16 }); }
          if (this.action) this.action.timeScale = 1.15 * Math.max(.35, Math.abs(this.vx) / D.walk);   // feet match the speed
        } else if (this.state !== 'idle') { this.setState('idle'); this.play(D.clips.idle, { speed: D.idleSpeed, fade: .2 }); }
        break;
      }
      case 'attack': {
        const a = this.attack, mv = a.mv, act = this.action, tt = act.time;
        const first = mv.hits[0], last = mv.hits[mv.hits.length - 1];
        // timing curve: normal startup, fast through the strike, quick recovery
        const inStrike = mv.hits.some(h => tt > h - .12 && tt < h + .05);
        act.timeScale = mv.speed * (inStrike ? STRIKE : tt > last ? RECOVER : 1);
        // spacing: before each strike, step in (or back off) so the fist / blade / spear tip lands on the body
        // instead of short in the air or deep through it. The step budget is the move's lunge (+ a little extra).
        if (a.next < mv.hits.length && tt < mv.hits[a.next] && !opp.invulnerable) {
          const ideal = mv.reach - BODY;                       // root-to-root distance where the tip meets the body surface
          const gap = Math.abs(opp.x - this.x) - ideal;
          if (gap > .05 && a.lunge > 0) { const s = Math.min(gap, a.lunge, 10 * dt); this.x += toOpp * s; a.lunge -= s; }
          else if (gap < -.25 && a.back > 0) {
            const s = Math.min(-gap - .15, a.back, 9 * dt), nx = arena.clampX(this.x - toOpp * s), moved = Math.abs(nx - this.x);
            this.x = nx; a.back -= s;
          }
        }
        while (a.next < mv.hits.length && tt >= mv.hits[a.next]) {
          a.next++; this.model.updateMatrixWorld(true);
          a.lunge = Math.max(a.lunge, .45); a.back = Math.max(a.back, mv.ext > .5 ? .25 : 0);   // fresh step budget for the next hit of a string
          const p = this.bones[mv.bone].getWorldPosition(new THREE.Vector3());
          const base = p.clone(); p.x += this.facing * mv.ext;
          events.push({ mv, point: p, base });   // weapon = segment base → point
        }
        // recovery cancel: if the attack made contact (hit or blocked), a new attack or a roll can cut its recovery short;
        // whiffs keep their full recovery so missing stays punishable
        if (a.connected && a.next >= mv.hits.length && tt > last + .1) {
          if (C.dash) { this.consumed = true; this.startDash(C.right ? 1 : C.left ? -1 : toOpp); break; }
          if (C.attack && C.attack !== a.key && this.startAttack(C.attack)) { this.consumed = true; break; }
        }
        if (tt >= act.getClip().duration * mv.end || !act.isRunning()) this.toIdle();
        break;
      }
      case 'dash': {
        const d = this.dash; d.t += dt;
        const k = Math.min(1, d.t / d.dur);
        this.x = d.x0 + d.dir * 2.6 * (1 - (1 - k) * (1 - k));
        if (k >= 1) this.toIdle();
        break;
      }
      case 'cast': if (this.t >= this.castDur) this.toIdle(); break;
      case 'hit': case 'stun': if (this.t >= this.stunDur) this.toIdle(); break;
    }

    if (this.state !== 'idle' && this.state !== 'walk' && this.state !== 'back') this.vx = 0;
    // knockback: travel the queued push over ~0.15 s instead of jumping there in one frame
    if (this.slide) { const s = this.slide * (1 - Math.exp(-dt * 20)); this.x += s; this.slide -= s; if (Math.abs(this.slide) < .002) this.slide = 0; }
    this.turn(dt);
    // stay in the arena and out of the other fighter (rolls may pass through)
    if (this.state !== 'dash' && opp.state !== 'dash' && Math.abs(opp.x - this.x) < MIN_GAP) {
      const push = (MIN_GAP - Math.abs(opp.x - this.x)) / 2, s = Math.sign(this.x - opp.x) || -toOpp;
      this.x += s * push; opp.x -= s * push;
    }
    this.x = arena.clampX(this.x);
    this.mixer.update(dt);
    return events;
  }

  toIdle() { this.attack = null; this.setState('idle'); this.play(this.def.clips.idle, { speed: this.def.idleSpeed, fade: .18 }); }

  startDash(dir) {
    this.dash = { dir, x0: this.x, t: 0, dur: .75 };
    this.faceDir = dir > 0 ? 1 : -1;
    this.invulnT = .55; this.setState('dash');
    this.play(this.def.clips.dash, { loop: false, speed: this.clips[this.def.clips.dash].duration / .75, restart: true, fade: .06 });
  }

  cast(clip, speed, dur) {
    this.setState('cast'); this.castDur = dur;
    this.play(clip, { loop: false, speed, restart: true, fade: .06 });
  }

  get blocking() { return this.state === 'block'; }
  get invulnerable() { return this.invulnT > 0 || this.state === 'ko'; }

  /** Apply a hit. Returns 'blocked' | 'hit' | 'ko' | 'absorbed'. */
  takeHit(dmg, { heavy = false, stun = .35, unblockable = false, push = .35, dir = 1 } = {}) {
    if (this.state === 'ko') return 'none';
    if (this.blocking && !unblockable) {
      this.hp = Math.max(1, this.hp - dmg * .15); this.slide += dir * push * .6;
      return 'blocked';
    }
    if (this.shieldHp > 0) {
      const a = Math.min(this.shieldHp, dmg); this.shieldHp -= a; dmg -= a;
      if (this.shieldHp <= 0) this.shieldT = 0;
      if (dmg <= 0) return 'absorbed';
    }
    this.hp = Math.max(0, this.hp - dmg); this.stats.dmgTaken += dmg; this.slide += dir * push;
    this.attack = null;
    if (this.hp <= 0) { this.setState('ko'); this.play(this.def.clips.ko, { loop: false, fade: .08, restart: true }); return 'ko'; }
    this.setState('hit'); this.stunDur = stun + (heavy ? .25 : 0);
    const c = this.def.clips, clip = heavy ? c.bigHit : c.hit[this.hitIdx++ % c.hit.length];
    const a = this.play(clip, { loop: false, fade: .05, restart: true });
    if (a) a.timeScale = a.getClip().duration * .55 / this.stunDur;   // show the reaction's first half
    return 'hit';
  }

  stunFor(sec) {
    if (this.state === 'ko') return;
    this.attack = null; this.setState('stun'); this.stunDur = sec;
    this.play(this.def.clips.stunned, { loop: true, speed: 1.2, restart: true, fade: .08 });
  }

  win() { this.setState('win'); this.play(this.def.clips.win, { loop: false, fade: .3, restart: true }); }
}
