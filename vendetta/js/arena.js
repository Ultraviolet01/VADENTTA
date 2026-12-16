// Arena: loads the stage GLB + painted backdrop, builds the game camera from the
// GLB's GameCamera, adds lights/fog, ambient effects, and exposes bounds/spawns.
import * as THREE from 'three';
import { loadGLB, loadTexture } from './assets.js';
import { buildTidal, tidalSky } from './tidal.js';

export const ARENAS = {
  sandtemple: {
    glb: 'Arena_SandTemple.glb', size: 7453980, bg: 'BG_Desert.jpg',
    key: [0xffb070, 2.5], fill: [0x8a8cff, 0.5], rim: [0xd99aff, 1.0],
    fog: [0xc98a5a, 14, 30], dust: 0xc9a15a,
  },
  stormforge: {
    glb: 'Arena_Stormforge.glb', size: 6101660, bg: 'BG_Storm.png',
    key: [0xb8c8ff, 2.6], fill: [0x7088b8, 0.9], hemi: [0xaabbee, 0x223044, 1.1], front: [0xfff0e0, 1.8], rim: [0x9fd0ff, 3.2],
    fog: [0x141a2e, 12, 28], dust: 0x8899bb,
  },
  tidal: { // Tidal Shrine (Siren): built from CC0 Kenney pieces, see tidal.js
    build: true,
    key: [0xcfe8ff, 1.6], fill: [0x5fa8c8, .6], hemi: [0x9fd8f0, 0x14303c, .6], front: [0xfff4e8, 1.3], rim: [0x7fe8ff, 2.6],
    fog: [0x0f2e3e, 10, 30], dust: 0xbfefff,
  },
};

const MIN_CAM_Z = 3; // closer than this shows the backdrop edge

export class Arena {
  constructor(id = 'sandtemple') { this.def = ARENAS[id] || ARENAS.sandtemple; }

  async load(scene) {
    const d = this.def;
    const [g, bg] = d.build ? [{ scene: await buildTidal() }, tidalSky()] : await Promise.all([loadGLB(d.glb, d.size), loadTexture(d.bg)]);
    this.tick = g.scene.userData.tick;
    this.scene = scene;
    scene.add(g.scene);
    scene.background = bg;
    scene.fog = new THREE.Fog(...d.fog);
    g.scene.updateMatrixWorld(true);

    const wp = name => { const o = g.scene.getObjectByName(name); return o ? o.getWorldPosition(new THREE.Vector3()) : null; };
    this.boundL = (wp('Bound_L') || { x: -13 }).x;
    this.boundR = (wp('Bound_R') || { x: 13 }).x;
    this.spawn1 = wp('SpawnP1') || new THREE.Vector3(-1.3, 0, 0);
    this.spawn2 = wp('SpawnP2') || new THREE.Vector3(1.3, 0, 0);

    // Camera from the GLB's GameCamera node (position, rotation, vertical FOV).
    let camNode = null;
    g.scene.traverse(o => { if (o.isCamera && !camNode) camNode = o; });
    const cam = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.1, 200);
    if (camNode) {
      camNode.getWorldPosition(cam.position);
      camNode.getWorldQuaternion(cam.quaternion);
      if (camNode.fov) cam.fov = camNode.fov;
    } else cam.position.set(0, 1.3, 7.2);
    cam.position.z = Math.max(MIN_CAM_Z, cam.position.z);
    cam.updateProjectionMatrix();
    this.camera = cam;
    this.camBase = cam.position.clone();
    this.camX = 0; this.camZoom = 0; this.shakeT = 0; this.shakeAmp = 0;

    // Suggested lighting on top of the GLB's punctual lights.
    const key = new THREE.DirectionalLight(...d.key); key.position.set(6, 9, 6);
    const fill = new THREE.DirectionalLight(...d.fill); fill.position.set(-6, 4, 5);
    const rim = new THREE.DirectionalLight(...d.rim); rim.position.set(0, 5, -8);
    [key, fill, rim].forEach(l => l.userData.vd = 1);
    if (d.front) { // face light from the camera side so fighters read against a dark stage
      const front = new THREE.DirectionalLight(...d.front); front.position.set(0, 3, 10); front.userData.vd = 1; scene.add(front);
    }
    scene.add(key, fill, rim, new THREE.HemisphereLight(...(d.hemi || [0xffffff, 0x332211, 0.35])));
    this.blueLights = [];

    // Flicker targets: flame meshes and point lights near them.
    // The GLB's punctual lights were exported in Blender watts (thousands) and blow out
    // three.js' physical lights: drop its suns (replaced by the lights above) and
    // rescale its point lights to a sane candela value.
    this.flames = []; this.fireLights = [];
    g.scene.traverse(o => {
      if (o.isDirectionalLight && !o.userData.vd) o.intensity = 0;
      if (o.isPointLight && !o.userData.vd) { o.intensity = 14; o.distance = 12; o.decay = 2; }
      if (o.material && o.material.name === 'ForgeGlow' && !o.material.userData.vdDim) {
        // forge mouth: a deep ember, not a flat yellow card
        o.material.emissiveIntensity = .35; o.material.userData.vdDim = 1;
      }
      if (/^Flames/i.test(o.name)) {
        this.flames.push({ o, s: o.scale.clone() });
        // brazier fire: visible flame, dimmed so it doesn't wash the scene (user request)
        o.traverse(m => { if (m.material) { m.material = m.material.clone(); if (m.material.emissive) m.material.emissiveIntensity *= .15; } });
      }
      if (o.isPointLight && !o.userData.vd) {
        const blue = new THREE.Color(o.color).b > new THREE.Color(o.color).r;
        if (blue) this.blueLights.push({ o, i: o.intensity }); else { o.intensity = 1; o.distance = 3; this.fireLights.push({ o, i: 1 }); }   // soft local firelight
      }
    });

    this.chains = g.scene.getObjectByName('Iron');
    this._dust(scene, d.dust);
    return this;
  }

  _dust(scene, color) {
    const N = 220, pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      pos[i * 3] = (Math.random() - .5) * 26; pos[i * 3 + 1] = Math.random() * 6; pos[i * 3 + 2] = (Math.random() - .5) * 8 - 1;
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.dust = new THREE.Points(geo, new THREE.PointsMaterial({ color, size: .045, transparent: true, opacity: .55, depthWrite: false }));
    scene.add(this.dust);
  }

  /** Keep an x inside the arena bounds (with a body-width margin). */
  clampX(x, margin = 0.5) { return Math.min(this.boundR - margin, Math.max(this.boundL + margin, x)); }

  shake(amp = .08, t = .18) { this.shakeAmp = Math.max(this.shakeAmp, amp); this.shakeT = Math.max(this.shakeT, t); this.shakeDur = this.shakeT; }

  /** Lightning flash for Stormforge's blue lights (3x for ~120 ms). */
  flash() { this.flashT = .12; }

  /** Camera tracks the fighters' midpoint and pulls back when they separate. */
  update(dt, t, xA, xB) {
    const mid = (xA + xB) / 2, gap = Math.abs(xA - xB);
    this.camX += (mid - this.camX) * Math.min(1, dt * 4);
    const zoom = Math.max(0, gap - 3.5) * .45;
    this.camZoom += (Math.min(zoom, 4) - this.camZoom) * Math.min(1, dt * 3);
    const c = this.camera, b = this.camBase;
    c.position.set(b.x + this.camX, b.y + this.camZoom * .08, Math.max(MIN_CAM_Z, b.z + this.camZoom));
    if (this.shakeT > 0) {
      this.shakeT -= dt;
      // smooth, decaying shake (layered sines) instead of a random jump every frame
      const k = Math.max(0, this.shakeT / (this.shakeDur || .2)), A = this.shakeAmp * k * k * .6;
      c.position.x += Math.sin(t * 73) * A + Math.sin(t * 41) * A * .5; c.position.y += Math.sin(t * 59 + 1) * A;
      if (this.shakeT <= 0) this.shakeAmp = 0;
    }

    for (const f of this.flames) { const k = .8 + Math.random() * .4; f.o.scale.set(f.s.x * (0.9 + k * .1), f.s.y * k, f.s.z * (0.9 + k * .1)); }
    for (const l of this.fireLights) l.o.intensity = l.i * (.8 + Math.random() * .4);
    if (this.flashT > 0) this.flashT -= dt;
    for (const l of this.blueLights) l.o.intensity = l.i * (this.flashT > 0 ? 3 : 1);
    if (this.tick) this.tick(t);
    if (this.chains) this.chains.rotation.z = Math.sin(t * .7) * .04;

    const p = this.dust.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i) + dt * .25, y = p.getY(i) + Math.sin(t + i) * dt * .05;
      if (x > 13) x = -13; p.setXY(i, x, y);
    }
    p.needsUpdate = true;
  }
}
