// Combat: resolves strike events against hurtboxes, damage/block, hit-stop,
// combos, powers and their visual effects.
import * as THREE from 'three';

const HURT_R = .42;         // hurtbox half-width around a fighter's root (m)
const COMBO_WINDOW = .7;    // combo resets after the target is free this long
const C = { hit: 0xffaa33, block: 0x88ccff, sand: 0xc9a15a, bolt: 0x88bbff, water: 0x3fd6e0 };

export class Combat {
  constructor(game) {
    this.g = game; this.scene = game.scene; this.arena = game.arena;
    this.fx = []; this.pending = []; this.hitStop = 0;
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
      this.applyHit(att, def, mv.dmg, { heavy: mv.heavy, stun: mv.stun, push: mv.heavy ? .6 : .3, at: point });
    }
  }

  applyHit(att, def, dmg, o = {}) {
    const dir = Math.sign(def.x - att.x) || 1;
    // combo decay: each extra hit in a string stuns less and pushes further, so no move loops forever
    const n = att.combo;
    if (n > 0 && o.stun) { o = { ...o, stun: o.stun * Math.max(.25, 1 - .2 * n), push: (o.push || .3) + .12 * n }; dmg *= Math.max(.6, 1 - .08 * n); }
    const r = def.takeHit(dmg, { ...o, dir });
    const at = o.at || new THREE.Vector3(def.x, def.def.height * .7, 0);
    if (r === 'blocked') { this.sparks(at, C.block, 14); this.hitStop = Math.max(this.hitStop, .05); this.onEvent('block', { att, def }); }
    else if (r === 'absorbed') { this.sparks(at, C.water, 16); this.onEvent('absorb', { att, def }); }
    else if (r === 'hit' || r === 'ko') {
      this.sparks(at, C.hit, o.heavy ? 30 : 18);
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
          this.cloud(at, C.sand, 1.0);
          if (Math.abs(opp.x - f.x) < 4.2 && !opp.invulnerable) { opp.blindT = 3.5; this.float(new THREE.Vector3(opp.x, 2.2, 0), 'BLINDED'); this.cloud(new THREE.Vector3(opp.x, 1.5, 0), C.sand, 3.5, .5); }
        });
        break;
      case 'bladeDash': {
        f.cast(p.cast, p.castSpeed, .55); f.invulnT = .4;
        const x0 = f.x, target = opp.x - dir * .8, dist = Math.max(0, (target - x0) * dir);
        this.tween(.22, k => { f.x = this.arena.clampX(x0 + dir * Math.min(dist, 5) * k); }, () => {
          if (Math.abs(opp.x - f.x) < 1.25) this.applyHit(f, opp, p.dmg, { heavy: true, stun: .5, push: .5 });
        });
        this.trail(f, C.sand);
        break;
      }
      case 'lightning': {
        f.cast(p.cast, p.castSpeed, .6);
        const x = opp.x, ring = this.ring(new THREE.Vector3(x, .03, 0), C.bolt, .9, .75);
        const threat = { target: opp, x }; this.threats.push(threat);
        this.later(.75, () => {
          this.threats = this.threats.filter(t => t !== threat);
          this.bolt(x); this.arena.flash(); this.arena.shake(.1, .2);
          if (Math.abs(opp.x - x) < .9 && !opp.invulnerable) this.applyHit(f, opp, p.dmg, { heavy: true, stun: .6, push: .2 });
          else this.float(new THREE.Vector3(x, 1.5, 0), 'DODGED');
          void ring;
        });
        break;
      }
      case 'stunWave':
        f.cast(p.cast, p.castSpeed, .6);
        this.later(.25, () => {
          this.wave(new THREE.Vector3(f.x, .05, 0), C.bolt, p.radius);
          if (Math.abs(opp.x - f.x) <= p.radius && !opp.invulnerable) {
            const r = this.applyHit(f, opp, p.dmg, { stun: .3, push: .4 });
            if (r === 'hit') opp.stunFor(p.stun);
          }
        });
        break;
      case 'heal':
        f.cast(p.cast, p.castSpeed, .7);
        f.hp = Math.min(100, f.hp + p.heal);
        this.cloud(new THREE.Vector3(f.x, 1, 0), C.water, 1.2, .6);
        this.float(new THREE.Vector3(f.x, 2.2, 0), '+' + p.heal);
        break;
      case 'shield':
        f.cast(p.cast, p.castSpeed, .45);
        f.shieldHp = p.absorb; f.shieldT = p.time;
        this.bubble(f);
        break;
    }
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
    const pts = []; let px = x;
    for (let y = 9; y >= 0; y -= .6) { pts.push(new THREE.Vector3(px, y, 0)); px = x + (Math.random() - .5) * .5; }
    const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, .06, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    const glow = new THREE.Mesh(tube.geometry, new THREE.MeshBasicMaterial({ color: C.bolt, transparent: true, opacity: .5, blending: THREE.AdditiveBlending }));
    glow.scale.set(1, 1, 1); const g = new THREE.Group(); g.add(tube, glow);
    const light = new THREE.PointLight(C.bolt, 60, 10); light.position.set(x, 2, .5); g.add(light);
    this.add(g, .25, t => { g.visible = Math.random() > .2; light.intensity = 60 * (1 - t / .25); });
    this.sparks(new THREE.Vector3(x, .1, 0), C.bolt, 24);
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
