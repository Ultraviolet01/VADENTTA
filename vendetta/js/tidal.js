// Tidal Shrine: Siren's home stage, assembled at runtime from CC0 Kenney pieces
// (stage_tidal/*.glb, CC0 1.0, kenney.nl) plus a procedural sea and sky.
import * as THREE from 'three';
import { loadGLB } from './assets.js';

const P = n => 'stage_tidal/' + n + '.glb';

function tint(root, col, rough = .85) {
  root.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    o.material = mats.map(m => { m = m.clone(); m.color && m.color.multiply(new THREE.Color(col)); if (m.map) m.map = m.map; m.roughness = rough; m.metalness = 0; return m; });
    if (o.material.length === 1) o.material = o.material[0];
  });
  return root;
}

export function tidalSky() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#0b1a33'); g.addColorStop(.45, '#1f4d6e'); g.addColorStop(.62, '#6fb3c4'); g.addColorStop(.66, '#2a6f86'); g.addColorStop(1, '#0a2a3a');
  x.fillStyle = g; x.fillRect(0, 0, 1024, 512);
  // moon + glow
  const m = x.createRadialGradient(720, 150, 8, 720, 150, 160);
  m.addColorStop(0, 'rgba(230,250,255,1)'); m.addColorStop(.12, 'rgba(200,240,255,.9)'); m.addColorStop(1, 'rgba(120,200,230,0)');
  x.fillStyle = m; x.fillRect(0, 0, 1024, 512);
  // distant sea stacks
  x.fillStyle = '#123247';
  for (const [cx, w, h] of [[90, 70, 120], [210, 40, 70], [880, 90, 150], [980, 50, 90], [470, 30, 40]]) {
    x.beginPath(); x.moveTo(cx - w, 330); x.lineTo(cx - w * .5, 330 - h); x.lineTo(cx + w * .4, 330 - h * .85); x.lineTo(cx + w, 330); x.fill();
  }
  // moon glitter on the horizon sea
  x.fillStyle = 'rgba(200,240,255,.35)';
  for (let i = 0; i < 260; i++) { const y = 335 + Math.random() * 120, sp = (y - 330) * 1.3; x.fillRect(720 + (Math.random() - .5) * sp, y, 6 + Math.random() * 14, 1.5); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function water() {
  const geo = new THREE.PlaneGeometry(80, 30, 160, 60); geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({ color: 0x1a6f8a, roughness: .12, metalness: .1, transparent: true, opacity: .88, emissive: 0x06303c, emissiveIntensity: .6 });
  const w = new THREE.Mesh(geo, mat); w.position.y = -.35; w.receiveShadow = true;
  const base = geo.attributes.position.array.slice();
  w.userData.tick = t => {
    const a = geo.attributes.position.array;
    for (let i = 0; i < a.length; i += 3) { const x = base[i], z = base[i + 2]; a[i + 1] = Math.sin(x * .6 + t * 1.3) * .06 + Math.sin(z * .9 - t * 1.7 + x * .2) * .05; }
    geo.attributes.position.needsUpdate = true; geo.computeVertexNormals();
  };
  return w;
}

export async function buildTidal() {
  const names = ['cliff-large-stone', 'cliff-waterfall-stone', 'cliff-stone', 'rock-largea', 'rock-largec', 'rock-larged', 'rock-smallflata',
    'lily-large', 'lily-small', 'statue-column', 'statue-columndamaged', 'statue-block', 'plant-bushlarge'];
  const src = {}; (await Promise.all(names.map(n => loadGLB(P('nature-' + n))))).forEach((g, i) => src[names[i]] = g.scene);
  const root = new THREE.Group(); root.name = 'TidalShrine';
  const put = (n, x, y, z, s = 1, ry = 0, col = 0x7f9aa8) => { const o = tint(src[n].clone(true), col); o.position.set(x, y, z); o.scale.setScalar(s); o.rotation.y = ry; root.add(o); return o; };

  // fighting floor: worn shrine flagstones
  const floor = new THREE.Mesh(new THREE.BoxGeometry(28, .5, 4.2), new THREE.MeshStandardMaterial({ color: 0x3a4c56, roughness: .55 }));
  floor.position.set(0, -.25, -.2); floor.receiveShadow = true; root.add(floor);
  const lines = new THREE.Group();
  for (let x = -14; x <= 14; x += 1.4) { const l = new THREE.Mesh(new THREE.BoxGeometry(.03, .01, 4.2), new THREE.MeshBasicMaterial({ color: 0x2c3c46 })); l.position.set(x, .002, -.2); lines.add(l); }
  for (const z of [-1.6, -.2, 1.2]) { const l = new THREE.Mesh(new THREE.BoxGeometry(28, .01, .03), new THREE.MeshBasicMaterial({ color: 0x2c3c46 })); l.position.set(0, .002, z); lines.add(l); }
  root.add(lines);
  // tide-worn edge stones along the front
  for (let x = -13; x <= 13; x += 2.2) put('rock-smallflata', x + Math.sin(x) * .4, -.25, 2.1, 1.6, x, 0x4a6170);

  // colonnade behind the fighters
  [-11, -6.5, 6.5, 11].forEach((x, i) => put(i % 3 ? 'statue-column' : 'statue-columndamaged', x, 0, -3.4, 1.9, 0, 0x7d94a0));
  [-9, 9].forEach(x => put('statue-block', x, 0, -4.4, 2.2, 0, 0x62808e));
  put('statue-block', 0, 0, -4.8, 2.6, 0, 0x62808e);
  // lanterns with cold sea-fire
  [-4.5, 4.5].forEach(x => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(.06, .09, 1.1, 8), new THREE.MeshStandardMaterial({ color: 0x3d4f58, roughness: .6 })); post.position.set(x, .55, -2.8); root.add(post);
    const p = new THREE.PointLight(0x6fe6ff, 3, 5, 2); p.userData.vd = 1; p.position.set(x, 1.4, -2.6); root.add(p);
    const glow = new THREE.Mesh(new THREE.SphereGeometry(.09, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x9ff4ff).multiplyScalar(3) })); glow.position.set(x, 1.1, -2.8); root.add(glow);
  });

  // sea cliffs + waterfall framing the back
  put('cliff-waterfall-stone', 0, -1.5, -17, 6, 0, 0x2a3c46);
  for (const [x, s, n] of [[-10, 5, 'cliff-large-stone'], [-17, 6, 'cliff-stone'], [10, 5, 'cliff-large-stone'], [17, 6, 'cliff-stone'], [-5, 4.5, 'cliff-stone'], [5, 4.5, 'cliff-stone']]) put(n, x * 1.4, -1.5, -18 - Math.abs(x) * .1, s * 1.1, x, 0x26363f);
  // rocks, lilies, kelp-ish greenery in the shallows
  for (const [x, z, s, n] of [[-12, -6.5, 2.2, 'rock-largea'], [13, -6.8, 2.5, 'rock-larged'], [-7.5, -7, 1.8, 'rock-largec'], [8, -6.4, 1.6, 'rock-largea'], [-15, 2.5, 2, 'rock-larged'], [15, 2.8, 2, 'rock-largec']]) put(n, x, -.6, z, s, x, 0x3c5562);
  for (const [x, z] of [[-6, 3.2], [-2.5, 3.8], [3, 3.3], [7, 4], [-10, -5.6], [11, -5.4], [1, -6.5]]) put(Math.random() < .5 ? 'lily-large' : 'lily-small', x, -.32, z, 1.5, x * 3, 0x2f7a58);
  [[-13, -3.4], [13, -3.6], [-7.8, -3.8], [7.8, -3.9]].forEach(([x, z]) => put('plant-bushlarge', x, 0, z, 1.2, x, 0x23584a));

  const sea = water(); root.add(sea);
  root.userData.tick = t => sea.userData.tick(t);
  return root;
}
