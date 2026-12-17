// Shared GLB / texture loader + cache.
// Every URL is fetched once per page; repeat requests share the same Promise.
// Progress across all pending loads is aggregated and reported to onProgress(0..1).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as skeletonClone } from 'three/addons/utils/SkeletonUtils.js';

const gltfLoader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const texLoader = new THREE.TextureLoader();
const cache = new Map();      // url -> Promise<asset>
const progress = new Map();   // url -> {loaded,total}
const listeners = new Set();

function report() {
  let l = 0, t = 0;
  for (const p of progress.values()) { l += p.loaded; t += p.total || p.loaded || 1; }
  const f = t ? Math.min(1, l / t) : 1;
  listeners.forEach(fn => fn(f));
}

export function onProgress(fn) { listeners.add(fn); return () => listeners.delete(fn); }

function track(url, sizeHint) {
  progress.set(url, { loaded: 0, total: sizeHint || 0 });
  return e => {
    const p = progress.get(url);
    p.loaded = e.loaded; if (e.total) p.total = e.total;
    report();
  };
}
function done(url) { const p = progress.get(url); if (p) { p.total = p.total || 1; p.loaded = p.total; } report(); }

/** Load (once) a GLB. Resolves to the raw gltf; do not add gltf.scene twice — use instance(). */
export function loadGLB(url, sizeHint) {
  if (!cache.has(url)) {
    cache.set(url, new Promise((res, rej) =>
      gltfLoader.load(url, g => { done(url); res(g); }, track(url, sizeHint), rej)));
  }
  return cache.get(url);
}

/** Load (once) a texture. */
export function loadTexture(url) {
  if (!cache.has(url)) {
    cache.set(url, new Promise((res, rej) =>
      texLoader.load(url, t => { t.colorSpace = THREE.SRGBColorSpace; done(url); res(t); }, track(url), rej)));
  }
  return cache.get(url);
}

const used = new WeakSet();
/** A scene instance for a skinned character: first call returns the original,
 *  later calls (e.g. Viper vs Viper) return a skeleton-safe clone. */
export async function instance(url, sizeHint) {
  const g = await loadGLB(url, sizeHint);
  if (!used.has(g)) { used.add(g); return { scene: g.scene, animations: g.animations }; }
  return { scene: skeletonClone(g.scene), animations: g.animations };
}

/** Make clips play in place: pin the Hips X/Z translation to its first key
 *  (keeps the vertical bob). The game moves the root itself. */
const inPlaceDone = new WeakSet();
export function inPlace(clips) {
  for (const c of clips) {
    if (inPlaceDone.has(c)) continue; inPlaceDone.add(c);
    for (const tr of c.tracks) {
      if (!/Hips\.position$/.test(tr.name)) continue;
      const v = tr.values, x0 = v[0], z0 = v[2];
      for (let i = 0; i < v.length; i += 3) { v[i] = x0; v[i + 2] = z0; }
    }
  }
  return clips;
}
