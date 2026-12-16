// Combat: resolves strike events against hurtboxes, damage/block, hit-stop,
// combos, powers and their visual effects.
import * as THREE from 'three';
import { VFX } from './vfx.js';

const HURT_R = .34;         // hurtbox half-width around a fighter's root (m); tighter so near-misses don't count
const COMBO_WINDOW = .7;    // combo resets after the target is free this long
// Global damage tuning: aims for ~1 min rounds / ~3 min best-of-3 vs the AI. ?dmg= overrides for testing.
const DMG_SCALE = +(new URLSearchParams(location.search).get('dmg') || 1.3);
const LB_HP = 30, LB_DMG = 20;   // Last Breath: usable under 30 HP, ~26 dmg after scaling
const C = { hit: 0xffaa33, block: 0x88ccff, sand: 0xc9a15a, bolt: 0x88bbff, water: 0x3fd6e0 };

export class Combat {
  constructor(game) {
    this.g = game; this.scene = game.scene; this.arena = game.arena;
    this.fx = []; this.pending = []; this.hitStop = 0;
    this.vfx = new VFX(this);
    this.threats = [];          // telegraphed attacks AI can react to: {target, x}
    this.onEvent = () => {};   // hook for sound / stats: (type, data)
  }

  /** Resolve one fighter's strike events against the other. */
  strikes(att, def, events) {
    for (const ev of events) {
      const { mv, point, base } = ev;
      // hitbox = the strike segment (hand/foot → weapon tip) against the target's hurtbox
      const lo = Math.min(base.x, point.x) - HURT_R, hi = Math.max(base.x, point.x) + HURT_R;
      const inside = def.x >= lo && def.x <= hi && point.y > .1 && point.y < def.def.height + .25;
      if (!inside || def.invulnerable) { this.onEvent('whiff', { att, mv }); continue; }
      if (att.blindT > 0 && Math.random() < .75) { this.float(point, 'MISS'); this.onEvent('whiff', { att, mv }); continue; }
      this.applyHit(att, def, mv.dmg, { heavy: mv.heavy, stun: mv.stun, push: mv.push ?? (mv.heavy ? .6 : .3), at: point });
    }
  }

  applyHit(att, def, dmg, o = {}) {
    const dir = Math.sign(def.x - att.x) || 1;
    // combo decay: each extra hit in a string stuns less and pushes further, so no move loops forever
    const n = att.combo;
    if (n > 0 && o.stun) { o = { ...o, stun: o.stun * Math.max(.25, 1 - .2 * n), push: (o.push || .3) + .12 * n }; dmg *= Math.max(.6, 1 - .08 * n); }
    dmg *= DMG_SCALE;
    const hadShield = def.shieldHp > 0;
    const r = def.takeHit(dmg, { ...o, dir });
    if (hadShield && def.shieldHp <= 0) this.onEvent('shieldBreak', { att, def });
    if (att.attack && (r === 'hit' || r === 'blocked' || r === 'absorbed')) att.attack.connected = true;
    const at = o.at || new THREE.Vector3(def.x, def.def.height * .7, 0);
    if (r === 'blocked') { this.vfx.streaks(at, C.block, 12, 4, .25, .5); this.vfx.flare(at, C.block, .9, .12); this.hitStop = Math.max(this.hitStop, .05); this.onEvent('block', { att, def }); }
    else if (r === 'absorbed') { this.vfx.streaks(at, C.water, 14, 4, .3, .5); this.onEvent('absorb', { att, def }); }
    else if (r === 'hit' || r === 'ko') {
      this.vfx.streaks(at, C.hit, o.heavy ? 34 : 16, o.heavy ? 9 : 6, .4, 1.5); this.vfx.flare(at, C.hit, o.heavy ? 2.2 : 1.1, o.heavy ? .18 : .1);
      this.hitStop = Math.max(this.hitStop, r === 'ko' ? .25 : o.heavy ? .11 : .06);
      if (o.heavy || r === 'ko') this.arena.shake(o.heavy ? .12 : .08, .22);
      att.combo++; att.stats.hits++; att.stats.bestCombo = Math.max(att.stats.bestCombo, att.combo);
      HUD.combo(att.side, att.combo);
      this.onEvent(r, { att, def, heavy: o.heavy });
    }
    return r;
  }

  /** Try to cast fighter f's power slot ('q' | 'e'). */
  cast(f, opp, slot) {
    if (slot === 'r') return this.lastBreath(f, opp);
    const p = f.def.powers[slot];
    if (!p || f.cd[slot] > 0 || !f.canAct()) return false;
    f.cd[slot] = p.cd; f.stats.powers++;
    const dir = Math.sign(opp.x - f.x) || 1;
    this.onEvent('power', { f, id: p.id });
    switch (p.id) {
      case 'dustBlind':
        f.cast(p.cast, p.castSpeed, .5);
        this.later(.25, () => {
          const at = new THREE.Vector3(f.x + dir * 1.6, 1.2, 0);
          this.vfx.dust(at, dir);
          if (Math.abs(opp.x - f.x) < 4.2 && !opp.invulnerable) { opp.blindT = 3.5; this.float(new THREE.Vector3(opp.x, 2.2, 0), 'BLINDED'); this.vfx.dust(new THREE.Vector3(opp.x, 1.6, 0), dir * .25); this.cloud(new THREE.Vector3(opp.x, 1.5, 0), C.sand, 3.5, .5); }
        });
        break;
      case 'bladeDash': {
        f.cast(p.cast, p.castSpeed, .55); f.invulnT = .4;
        const x0 = f.x, target = opp.x - dir * .8, dist = Math.max(0, (target - x0) * dir);
        this.vfx.speedTrail(f, dir, 0xffd28a, .22); this.vfx.dust(new THREE.Vector3(x0, .25, 0), -dir * .5);
        this.tween(.22, k => { f.x = this.arena.clampX(x0 + dir * Math.min(dist, 5) * k); }, () => {
          this.vfx.slash(new THREE.Vector3(f.x + dir * .6, 1.2, .2), dir, 0xffb347);
          if (Math.abs(opp.x - f.x) < 1.25) this.applyHit(f, opp, p.dmg, { heavy: true, stun: .5, push: .5 });
        });
        break;
      }
      case 'lightning': {
        f.cast(p.cast, p.castSpeed, .6);
        const x = opp.x, ring = this.ring(new THREE.Vector3(x, .03, 0), C.bolt, .9, .75);
        const threat = { target: opp, x }; this.threats.push(threat);
        this.later(.75, () => {
          this.threats = this.threats.filter(t => t !== threat);
          this.bolt(x); this.arena.flash(); this.arena.shake(.1, .2); this.onEvent('bolt', { f });
          if (Math.abs(opp.x - x) < .9 && !opp.invulnerable) this.applyHit(f, opp, p.dmg, { heavy: true, stun: .6, push: .2 });
          else this.float(new THREE.Vector3(x, 1.5, 0), 'DODGED');
          void ring;
        });
        break;
      }
      case 'stunWave':
        f.cast(p.cast, p.castSpeed, .6);
        this.later(.25, () => {
          this.vfx.shockwave(new THREE.Vector3(f.x, .02, 0), C.bolt, p.radius); this.arena.shake(.06, .15);
          if (Math.abs(opp.x - f.x) <= p.radius && !opp.invulnerable) {
            const r = this.applyHit(f, opp, p.dmg, { stun: .3, push: .4 });
            if (r === 'hit') opp.stunFor(p.stun);
          }
        });
        break;
      case 'heal':
        f.cast(p.cast, p.castSpeed, .7);
        f.hp = Math.min(100, f.hp + p.heal);
        this.vfx.heal(f, C.water);
        this.float(new THREE.Vector3(f.x, 2.2, 0), '+' + p.heal);
        break;
      case 'shield':
        f.cast(p.cast, p.castSpeed, .45);
        f.shieldHp = p.absorb; f.shieldT = p.time;
        this.vfx.shield(f, C.water);
        break;
    }
    return true;
  }

  /** Last Breath: once per match, below 30 HP, a lunging strike. Refunded if it misses. */
  lastBreath(f, opp) {
    if (f.lbUsed || f.hp >= LB_HP || f.hp <= 0 || !f.canAct()) return false;
    f.lbUsed = true;
    const p = f.def.powers.q, dir = Math.sign(opp.x - f.x) || 1;
    f.cast(p.cast, p.castSpeed, .6); f.invulnT = .45;
    this.onEvent('power', { f, id: 'lastBreath' });
    this.float(new THREE.Vector3(f.x, 2.3, 0), 'LAST BREATH');
    this.vfx.flare(new THREE.Vector3(f.x, 1.2, 0), 0xff3b2a, 2.4, .25); this.arena.flash();
    const x0 = f.x, target = opp.x - dir * .8, dist = Math.max(0, (target - x0) * dir);
    this.vfx.speedTrail(f, dir, 0xff4a2a, .25);
    this.tween(.25, k => { f.x = this.arena.clampX(x0 + dir * Math.min(dist, 6) * k); }, () => {
      const at = new THREE.Vector3(f.x + dir * .6, 1.2, .2);
      this.vfx.slash(at, dir, 0xff3b2a);
      if (Math.abs(opp.x - f.x) < 1.4 && !opp.invulnerable) {
        this.applyHit(f, opp, LB_DMG, { heavy: true, stun: .8, push: .7, at });
        this.vfx.shockwave(new THREE.Vector3(opp.x, .02, 0), 0xff3b2a, 2.2); this.arena.shake(.16, .3);
      } else { f.lbUsed = false; this.float(new THREE.Vector3(f.x, 2.3, 0), 'MISSED · REFUNDED'); }
    });
    return true;
  }

  /** Per-frame: timers, effects, combo resets. Returns true while hit-stop freezes the action. */
  update(dt, fighters) {
    for (const f of fighters) {
      const o = fighters[0] === f ? fighters[1] : fighters[0];   // o's combo is counted on f
      if (o.combo && (f.canAct() || f.state === 'cast')) { f._freeT = (f._freeT || 0) + dt; if (f._freeT > COMBO_WINDOW) { o.combo = 0; HUD.combo(o.side, 0); } }
      else f._freeT = 0;
    }
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const p = this.pending[i]; p.t -= dt;
      if (p.tick) p.tick(Math.min(1, 1 - p.t / p.dur));
      if (p.t <= 0) { this.pending.splice(i, 1); p.fn && p.fn(); }
    }
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const e = this.fx[i]; e.t += dt;
      if (e.update(e.t, dt) === false || e.t >= e.life) { this.scene.remove(e.obj); e.obj.traverse(o => { o.geometry && o.geometry.dispose(); o.material && o.material.dispose(); }); this.fx.splice(i, 1); }
    }
    if (this.hitStop > 0) { this.hitStop -= dt; return true; }
    return false;
  }

  clear() { this.threats.length = 0; this.pending.length = 0; for (const e of this.fx) this.scene.remove(e.obj); this.fx.length = 0; this.hitStop = 0; }

  // ---------- scheduling ----------
  later(t, fn) { this.pending.push({ t, dur: t, fn }); }
  tween(t, tick, fn) { this.pending.push({ t, dur: t, tick, fn }); }
  add(obj, life, update = () => {}) { this.scene.add(obj); this.fx.push({ obj, life, t: 0, update }); }

  // ---------- effects ----------
  sparks(at, color, n) {
    const pos = new Float32Array(n * 3), vel = [];
    for (let i = 0; i < n; i++) { pos.set([at.x, at.y, at.z], i * 3); vel.push(new THREE.Vector3((Math.random() - .5) * 6, Math.random() * 4, (Math.random() - .5) * 3)); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.PointsMaterial({ color, size: .07, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    this.add(new THREE.Points(geo, m), .4, (t, dt) => {
      const a = geo.attributes.position;
      for (let i = 0; i < n; i++) { vel[i].y -= 9 * dt; a.setXYZ(i, a.getX(i) + vel[i].x * dt, a.getY(i) + vel[i].y * dt, a.getZ(i) + vel[i].z * dt); }
      a.needsUpdate = true; m.opacity = 1 - t / .4;
    });
  }

  cloud(at, color, life, spread = 1) {
    const n = 60, pos = new Float32Array(n * 3), vel = [];
    for (let i = 0; i < n; i++) { pos.set([at.x + (Math.random() - .5) * .3, at.y + (Math.random() - .5) * .3, at.z], i * 3); vel.push(new THREE.Vector3((Math.random() - .5) * 2 * spread, (Math.random() - .3) * spread, (Math.random() - .5))); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.PointsMaterial({ color, size: .22, transparent: true, opacity: .7, depthWrite: false });
    this.add(new THREE.Points(geo, m), life, (t, dt) => {
      const a = geo.attributes.position;
      for (let i = 0; i < n; i++) { vel[i].multiplyScalar(1 - dt * 1.5); a.setXYZ(i, a.getX(i) + vel[i].x * dt, a.getY(i) + vel[i].y * dt, a.getZ(i) + vel[i].z * dt); }
      a.needsUpdate = true; m.opacity = .7 * (1 - t / life);
    });
  }

  ring(at, color, r, life) {
    const mesh = new THREE.Mesh(new THREE.RingGeometry(r * .8, r, 48), new THREE.MeshBasicMaterial({ color, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    mesh.rotation.x = -Math.PI / 2; mesh.position.copy(at);
    this.add(mesh, life, t => { mesh.material.opacity = .4 + .6 * Math.abs(Math.sin(t * 18)); });
    return mesh;
  }

  wave(at, color, r) {
    const mesh = new THREE.Mesh(new THREE.RingGeometry(.85, 1, 64), new THREE.MeshBasicMaterial({ color, transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    mesh.rotation.x = -Math.PI / 2; mesh.position.copy(at);
    this.add(mesh, .35, t => { const k = t / .35; mesh.scale.setScalar(.2 + k * r); mesh.material.opacity = 1 - k; });
  }

  bolt(x) {
    // Natural lightning: fractal main channel with forks, soft volumetric glow,
    // 2–3 return strokes that re-flash the same channel, ground impact + scorch.
    const glowTex = Combat.glowTex || (Combat.glowTex = (() => {
      const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
      const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.25, 'rgba(190,210,255,.55)'); r.addColorStop(1, 'rgba(120,140,255,0)');
      g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
    })());
    const R = Math.random;
    // midpoint displacement between two points, returns a jagged polyline
    const jag = (a, b, rough, depth) => {
      let pts = [a, b];
      for (let d = 0; d < depth; d++) {
        const out = [pts[0]];
        for (let i = 1; i < pts.length; i++) {
          const p = pts[i - 1], q = pts[i], m = p.clone().lerp(q, .4 + R() * .2), len = p.distanceTo(q);
          m.x += (R() - .5) * len * rough; m.z += (R() - .5) * len * rough * .6;
          out.push(m, q);
        }
        pts = out;
      }
      return pts;
    };
    const top = new THREE.Vector3(x + (R() - .5) * 3, 13, -1.5), ground = new THREE.Vector3(x, 0, 0);
    const channels = [{ pts: jag(top, ground, .55, 7), w: 1, delay: 0 }];
    // forks: split off the main channel and fade out in mid-air
    const main = channels[0].pts;
    for (let i = 0; i < 5; i++) {
      const k = 6 + (R() * (main.length * .7)) | 0, from = main[k];
      const end = from.clone().add(new THREE.Vector3((R() - .5) * 4, -1.5 - R() * 3, (R() - .5) * 1.5));
      const fork = jag(from, end, .6, 5), fd = .05 * k / main.length; channels.push({ pts: fork, w: .45, delay: fd });
      if (R() < .5) { const k2 = (fork.length * .5) | 0, e2 = fork[k2].clone().add(new THREE.Vector3((R() - .5) * 2, -1 - R() * 1.5, 0)); channels.push({ pts: jag(fork[k2], e2, .6, 4), w: .25, delay: fd + .025 }); }
    }
    const reveal = [], g = new THREE.Group(), core = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const halo = new THREE.SpriteMaterial({ map: glowTex, color: 0x9fb6ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    for (const c of channels) {
      // core: thin straight segments (lightning is angular, not smooth)
      for (let i = 1; i < c.pts.length; i++) {
        const p = c.pts[i - 1], q = c.pts[i], len = p.distanceTo(q);
        const seg = new THREE.Mesh(new THREE.CylinderGeometry(.022 * c.w, .022 * c.w, len, 4, 1, true), core);
        seg.position.copy(p).lerp(q, .5); seg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(p).normalize()); g.add(seg);
        seg.userData.at = c.delay + .06 * i / c.pts.length; reveal.push(seg);
      }
      // volumetric glow: soft sprites along the channel
      for (let i = 0; i < c.pts.length; i += 2) {
        const sp = new THREE.Sprite(halo); sp.position.copy(c.pts[i]); sp.userData.at = c.delay + .06 * i / c.pts.length; reveal.push(sp); const s = (.5 + R() * .35) * (c.w > .5 ? 1 : .55); sp.scale.set(s, s, 1); g.add(sp);
      }
    }
    // impact: blinding ground flare + scorch that lingers
    const flare = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xdfe8ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    flare.position.set(x, .3, 0); flare.scale.set(3.2, 2.2, 1); g.add(flare);
    const light = new THREE.PointLight(0xb8c8ff, 0, 16); light.position.set(x, 3, 1); g.add(light);
    const sky = new THREE.PointLight(0x9fb0ff, 0, 40); sky.position.set(x, 10, 4); g.add(sky);
    // stroke pattern: bright, dark, re-strike, dim, re-strike, fade
    const strokes = [[0, .06, .55], [.06, .13, 1], [.13, .17, .05], [.17, .23, .85], [.23, .27, .1], [.27, .32, .7], [.32, .65, 0]];
    this.add(g, .65, t => {
      for (const o of reveal) o.visible = t >= o.userData.at;
      let e = 0; for (const [a, b, v] of strokes) if (t >= a && t < b) e = v;
      if (t >= .32) e = Math.max(0, .35 * (1 - (t - .32) / .33)) * (R() > .4 ? 1 : .3);
      e *= .85 + R() * .3;
      core.opacity = Math.min(1, e * 1.2); halo.opacity = e * .9; flare.material.opacity = t < .06 ? 0 : e;
      light.intensity = 140 * e; sky.intensity = 260 * e;
    });
    const scorch = new THREE.Mesh(new THREE.CircleGeometry(.75, 24), new THREE.MeshBasicMaterial({ color: 0x0a0806, transparent: true, opacity: .55, depthWrite: false }));
    scorch.rotation.x = -Math.PI / 2; scorch.position.set(x, .02, 0);
    const ember = new THREE.Mesh(new THREE.RingGeometry(.25, .7, 24), new THREE.MeshBasicMaterial({ color: 0x8fb0ff, transparent: true, opacity: .6, blending: THREE.AdditiveBlending, depthWrite: false }));
    ember.rotation.x = -Math.PI / 2; ember.position.set(x, .025, 0);
    const sg = new THREE.Group(); sg.add(scorch, ember);
    const crackMat = new THREE.MeshBasicMaterial({ color: 0xa8c0ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    for (let i = 0, n = 6 + (R() * 3 | 0); i < n; i++) {
      const a = i / n * Math.PI * 2 + (R() - .5) * .6, len = .8 + R() * 1.1;
      const path = jag(new THREE.Vector3(x, .03, 0), new THREE.Vector3(x + Math.cos(a) * len, .03, Math.sin(a) * len * .6), .5, 3);
      for (let j = 1; j < path.length; j++) {
        const p = path[j - 1], q = path[j], d = p.distanceTo(q), w = .035 * (1 - j / path.length) + .008;
        const seg = new THREE.Mesh(new THREE.PlaneGeometry(d, w), crackMat);
        seg.rotation.x = -Math.PI / 2; seg.rotation.z = -Math.atan2(q.z - p.z, q.x - p.x); seg.position.copy(p).lerp(q, .5); sg.add(seg);
      }
    }
    this.add(sg, 2.5, t => { scorch.material.opacity = .55 * (1 - t / 2.5); ember.material.opacity = .6 * Math.max(0, 1 - t / .7); crackMat.opacity = t < .06 ? 0 : Math.max(0, 1 - Math.pow(t / 1.6, .6)); });
    this.sparks(new THREE.Vector3(x, .1, 0), 0xcfdcff, 40);
    this.later(.11, () => this.arena.flash());
    this.later(.22, () => this.arena.flash());
  }

  bubble(f) {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1.05, 32, 20), new THREE.MeshBasicMaterial({ color: C.water, transparent: true, opacity: .22, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.add(mesh, f.shieldT + .1, t => { mesh.position.set(f.x, f.def.height * .55, 0); mesh.scale.setScalar(1 + Math.sin(t * 6) * .03); if (f.shieldHp <= 0) return false; });
  }

  trail(f, color) {
    for (let i = 0; i < 5; i++) this.later(i * .045, () => this.cloud(new THREE.Vector3(f.x, .9, 0), color, .5, .4));
  }

  float(at, text) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 64;
    const g = c.getContext('2d'); g.font = '900 40px Cinzel, serif'; g.textAlign = 'center'; g.fillStyle = '#f5c84b'; g.strokeStyle = '#000'; g.lineWidth = 6;
    g.strokeText(text, 128, 46); g.fillText(text, 128, 46);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthTest: false }));
    s.scale.set(1.2, .3, 1); s.position.copy(at);
    this.add(s, .9, (t, dt) => { s.position.y += dt * .8; s.material.opacity = 1 - t / .9; });
  }
}
