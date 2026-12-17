// Power VFX. Original code; techniques studied from MIT-licensed references:
// achrefelouafi/LinearAbiltyCastingThreeJS + HandCastAbilityThreeJS (gaussian shock ring with flare comb,
// Schlick-fresnel dome, quantised flicker, HDR additive layers feeding bloom), NewKrok/three-particles
// (soft drag particles) and iamtechartist/stained-glass-game-vfx (crescent slash + trail).
import * as THREE from 'three';

const R = Math.random;
const add = THREE.AdditiveBlending;

// Soft round sprite + noisy puff sprite, generated once.
let _glow, _puff;
function glowTex() {
  if (_glow) return _glow;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, '#fff'); r.addColorStop(.3, 'rgba(255,255,255,.5)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64); return (_glow = new THREE.CanvasTexture(c));
}
function puffTex() {
  if (_puff) return _puff;
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  for (let i = 0; i < 26; i++) {           // clumped blobs make an irregular, smoky silhouette
    const a = R() * 6.28, d = R() * S * .22, x = S / 2 + Math.cos(a) * d, y = S / 2 + Math.sin(a) * d, rr = S * (.12 + R() * .16);
    const r = g.createRadialGradient(x, y, 0, x, y, rr); r.addColorStop(0, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, S, S);
  }
  return (_puff = new THREE.CanvasTexture(c));
}
const outCubic = k => 1 - Math.pow(1 - k, 3);

export class VFX {
  constructor(combat) { this.c = combat; }
  get add() { return this.c.add.bind(this.c); }

  // ---------- velocity-stretched spark streaks ----------
  streaks(at, color, n = 30, speed = 7, life = .45, up = 3) {
    const pos = new Float32Array(n * 6), v = [];
    for (let i = 0; i < n; i++) {
      const a = R() * 6.28, s = speed * (.35 + R() * .65);
      v.push(new THREE.Vector3(Math.cos(a) * s, Math.abs(Math.sin(a)) * s * .6 + R() * up, (R() - .5) * s * .5));
      pos.set([at.x, at.y, at.z, at.x, at.y, at.z], i * 6);
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.LineBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2.2), transparent: true, blending: add, depthWrite: false, toneMapped: false });
    const p = Array.from({ length: n }, () => at.clone());
    this.add(new THREE.LineSegments(geo, m), life, (t, dt) => {
      const a = geo.attributes.position;
      for (let i = 0; i < n; i++) {
        v[i].y -= 11 * dt; v[i].multiplyScalar(1 - 2.2 * dt); p[i].addScaledVector(v[i], dt);
        if (p[i].y < .02) { p[i].y = .02; v[i].y *= -.35; }
        a.setXYZ(i * 2, p[i].x, p[i].y, p[i].z);
        a.setXYZ(i * 2 + 1, p[i].x - v[i].x * .035, p[i].y - v[i].y * .035, p[i].z - v[i].z * .035);
      }
      a.needsUpdate = true; m.opacity = Math.pow(1 - t / life, 1.5);
    });
  }

  flare(at, color, size, life) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: new THREE.Color(color).multiplyScalar(2), transparent: true, blending: add, depthWrite: false, toneMapped: false }));
    s.position.copy(at); this.add(s, life, t => { const k = t / life; s.scale.setScalar(size * (.6 + .6 * outCubic(k))); s.material.opacity = Math.pow(1 - k, 2); });
  }

  // ---------- Havoc · Stun Wave: electric shock ring on the floor ----------
  shockwave(at, color, radius) {
    const col = new THREE.Color(color);
    const mk = (delay, rMul, w, str) => {
      const mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: add, side: THREE.DoubleSide, toneMapped: false,
        uniforms: { uR: { value: 0 }, uW: { value: w }, uS: { value: 0 }, uT: { value: 0 }, uSeed: { value: R() * 100 }, uCol: { value: col } },
        vertexShader: 'varying vec2 vP;void main(){vP=(uv-.5)*2.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: `varying vec2 vP;uniform float uR,uW,uS,uT,uSeed;uniform vec3 uCol;
          float h(float x){return fract(sin(x*127.1+uSeed)*43758.5);}
          void main(){float d=length(vP);float w=max(uW,1.5*fwidth(d));
            float ring=exp(-pow((d-uR)/w,2.));
            float wash=smoothstep(uR,uR-6.*w,d)*exp(-4.*(uR-d))*.35*step(d,uR);
            float a=atan(vP.y,vP.x)/6.2832+.5;float k=40.;float slot=floor(a*k);float ph=fract(a*k);
            float amp=h(slot+floor(uT*24.));amp*=amp;           // re-rolled 24x/s: crackling, quantised
            float tooth=pow(1.-abs(2.*ph-1.),2.5);
            float reach=w*(2.+16.*amp);float fl=tooth*smoothstep(uR+reach,uR,d)*step(uR-1.5*w,d);
            float al=(ring*1.2+fl*.8+wash*.6)*uS;
            vec3 c=mix(uCol*1.3,vec3(.85,.92,1.),ring*.35)*1.5;
            gl_FragColor=vec4(c*al,1.);}`,
      });
      const R0 = radius * rMul * 1.25, mesh = new THREE.Mesh(new THREE.PlaneGeometry(R0 * 2, R0 * 2), mat);
      mesh.rotation.x = -Math.PI / 2; mesh.position.set(at.x, at.y + .03 + delay * .01, at.z);
      const life = .55;
      this.c.later(delay, () => this.add(mesh, life, t => {
        const k = t / life, bump = Math.sin(Math.min(1, k * 1.4) * Math.PI) * .12;   // overshoot then settle
        mat.uniforms.uR.value = (outCubic(Math.min(1, k * 1.6)) + bump) * .8; mat.uniforms.uT.value = t;
        mat.uniforms.uS.value = (1 - k * k) * (Math.floor(t * 30) % 2 ? .85 : 1);
      }));
    };
    mk(0, 1, .035, 1); mk(.08, .8, .025, .7); mk(.16, .55, .02, .5);
    this.flare(new THREE.Vector3(at.x, .5, at.z), color, 3.5, .3);
    this.streaks(new THREE.Vector3(at.x, .3, at.z), color, 40, 9, .5, 2);
    // short crawling arcs along the floor
    for (let i = 0; i < 7; i++) this.c.later(R() * .25, () => {
      const a = R() * 6.28, r1 = .3 + R() * .4, r2 = r1 + .6 + R() * radius * .6;
      this.arc(new THREE.Vector3(at.x + Math.cos(a) * r1, .05, Math.sin(a) * r1 * .5), new THREE.Vector3(at.x + Math.cos(a) * r2, .05 + R() * .4, Math.sin(a) * r2 * .5), color, .12);
    });
  }

  arc(p, q, color, life) {
    const pts = [p], n = 8;
    for (let i = 1; i < n; i++) { const m = p.clone().lerp(q, i / n); m.x += (R() - .5) * .25; m.y += (R() - .3) * .2; m.z += (R() - .5) * .2; pts.push(m); }
    pts.push(q);
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const m = new THREE.LineBasicMaterial({ color: new THREE.Color(color).lerp(new THREE.Color(1, 1, 1), .5).multiplyScalar(2.5), transparent: true, blending: add, depthWrite: false, toneMapped: false });
    this.add(new THREE.Line(geo, m), life, t => { m.opacity = Math.floor(t * 40) % 2 ? .3 : 1; });
  }

  // ---------- Siren · Water Shield: fresnel water dome, ripples where hit, shatters ----------
  shield(f, color) {
    const col = new THREE.Color(color);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: add, toneMapped: false,
      uniforms: { uT: { value: 0 }, uBuild: { value: 0 }, uCol: { value: col }, uHit: { value: new THREE.Vector3(0, 0, 1) }, uHitT: { value: 9 }, uFade: { value: 1 } },
      vertexShader: `varying vec3 vN,vV,vL;void main(){vL=position;vec4 w=modelMatrix*vec4(position,1.);vN=normalize(mat3(modelMatrix)*normal);vV=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader: `varying vec3 vN,vV,vL;uniform float uT,uBuild,uHitT,uFade;uniform vec3 uCol,uHit;
        float h3(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5);}
        float cell(vec3 p){vec3 i=floor(p),f=fract(p);float d1=9.,d2=9.;
          for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){vec3 g=vec3(x,y,z);vec3 o=vec3(h3(i+g),h3(i+g+17.),h3(i+g+31.));
            float d=length(g+o-f);if(d<d1){d2=d1;d1=d;}else if(d<d2)d2=d;}return d2-d1;}
        void main(){vec3 n=normalize(vL);
          float y=n.y*.5+.5;if(y>uBuild)discard;                       // rises from the floor
          float F=.04+.96*pow(1.-abs(dot(normalize(vN),vV)),2.6);      // Schlick fresnel
          float flow=sin(n.y*14.-uT*3.+sin(n.x*9.+uT*1.7)*1.4)*.5+.5;  // flowing water bands
          float e=cell(n*4.2+vec3(0,uT*.25,0));float facet=1.-smoothstep(0.,.05,e);
          float hd=acos(clamp(dot(n,normalize(uHit)),-1.,1.));          // ripple from last hit
          float rip=sin((hd-uHitT*2.2)*28.)*exp(-uHitT*3.)*smoothstep(uHitT*2.2+.25,uHitT*2.2,hd);
          float edge=smoothstep(uBuild-.06,uBuild,y)*step(uBuild,.999);
          float a=(.06+F*.9+facet*.18*(.5+.5*flow)+max(rip,0.)*.9+edge*1.5)*uFade;
          vec3 c=mix(uCol,vec3(.85,1.,1.),F*.6+edge+max(rip,0.)*.6)*1.6;
          gl_FragColor=vec4(c*a,1.);}`,
    });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1.08, 48, 32), mat);
    let hp = f.shieldHp, broke = false;
    this.c.add(mesh, f.shieldT + .4, t => {
      mat.uniforms.uT.value = t; mat.uniforms.uBuild.value = Math.min(1, outCubic(Math.min(1, t / .35)) * 1.001);
      mat.uniforms.uHitT.value += 1 / 60;
      mesh.position.set(f.x, f.def.height * .55, 0); mesh.scale.set(1, 1.08, 1);
      if (f.shieldHp < hp - .01) {                       // absorbed a hit: ripple from the attacker's side
        mat.uniforms.uHit.value.set(f.facing, .1, .35); mat.uniforms.uHitT.value = 0;
        this.streaks(mesh.position.clone().add(new THREE.Vector3((f.facing || 1) * .9, 0, 0)), color, 14, 5, .35, 1);
      }
      hp = f.shieldHp;
      if (f.shieldHp <= 0 && !broke) {
        broke = true;
        if (f.shieldT > 0) this.shatter(mesh.position.clone(), color);
        return false;
      }
      if (t > f.shieldT) mat.uniforms.uFade.value = Math.max(0, 1 - (t - f.shieldT) / .4);
    });
  }

  shatter(at, color) {
    const n = 26, g = new THREE.Group(), parts = [];
    const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.8), transparent: true, blending: add, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    for (let i = 0; i < n; i++) {
      const tri = new THREE.Mesh(new THREE.CircleGeometry(.12 + R() * .14, 3), m);
      const dir = new THREE.Vector3(R() - .5, R() - .3, R() - .5).normalize();
      tri.position.copy(at).addScaledVector(dir, 1.05); tri.lookAt(at);
      parts.push({ tri, v: dir.multiplyScalar(2 + R() * 3), w: new THREE.Vector3(R() * 9, R() * 9, R() * 9) }); g.add(tri);
    }
    this.add(g, .7, (t, dt) => {
      for (const p of parts) { p.v.y -= 9 * dt; p.tri.position.addScaledVector(p.v, dt); p.tri.rotation.x += p.w.x * dt; p.tri.rotation.y += p.w.y * dt; }
      m.opacity = 1 - t / .7;
    });
    this.flare(at, color, 3, .25);
    this.c.cloud(at, 0x9feaf0, .8, 1.2);
  }

  // ---------- Siren · Healing Wave: rising water spirals + glyph ring + sparkles ----------
  heal(f, color) {
    const col = new THREE.Color(color), x = f.x;
    // floor sigil: concentric rings + rotating ticks
    const sig = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: add, toneMapped: false, uniforms: { uT: { value: 0 }, uA: { value: 0 }, uCol: { value: col } },
      vertexShader: 'varying vec2 vP;void main(){vP=(uv-.5)*2.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 vP;uniform float uT,uA;uniform vec3 uCol;
        float band(float d,float r,float w){return exp(-pow((d-r)/w,2.));}
        void main(){float d=length(vP);float a=atan(vP.y,vP.x);
          float r=band(d,.92,.02)+band(d,.78,.012)+band(d,.5,.01)*.6;
          float ticks=step(.8,fract(a*6.366+uT*.6))*smoothstep(.9,.86,d)*smoothstep(.8,.84,d);
          float runes=step(.55,fract(a*3.183*4.-uT*.9))*smoothstep(.72,.70,d)*smoothstep(.58,.6,d)*.7;
          float glow=exp(-d*3.)*.25;
          gl_FragColor=vec4(mix(uCol,vec3(.8,1.,.95),r*.5)*2.*(r+ticks+runes+glow)*uA,1.);}`,
    });
    const disk = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), sig);
    disk.rotation.x = -Math.PI / 2; disk.position.set(x, .04, 0);
    this.add(disk, 1.4, t => { sig.uniforms.uT.value = t; sig.uniforms.uA.value = Math.min(1, t / .15) * (1 - Math.max(0, (t - 1) / .4)); disk.rotation.z = t * .8; disk.position.x = f.x; });
    // three helical ribbons rising around her
    for (let s = 0; s < 3; s++) {
      const pts = []; for (let i = 0; i <= 60; i++) { const k = i / 60, a = (k * 2.4 + s / 3) * 6.2832; pts.push(new THREE.Vector3(Math.cos(a) * (.7 - k * .25), k * 2.6, Math.sin(a) * (.7 - k * .25))); }
      const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, .03, 5);
      const m = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: add, toneMapped: false, uniforms: { uK: { value: 0 }, uCol: { value: col } },
        vertexShader: 'varying float vU;void main(){vU=uv.x;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: `varying float vU;uniform float uK;uniform vec3 uCol;void main(){
          float head=uK, tail=uK-.45; if(vU>head||vU<tail)discard;
          float k=(vU-tail)/.45; gl_FragColor=vec4(mix(uCol,vec3(1.),k*k)*2.2*k,1.);}`,
      });
      const tube = new THREE.Mesh(geo, m); tube.position.set(x, 0, 0);
      this.c.later(s * .08, () => this.add(tube, 1.1, t => { m.uniforms.uK.value = t / .8; tube.position.x = f.x; tube.rotation.y = t * 2; }));
    }
    // sparkles drifting up
    const n = 40, pos = new Float32Array(n * 3), v = [];
    for (let i = 0; i < n; i++) { const a = R() * 6.28, r = R() * .8; pos.set([x + Math.cos(a) * r, R() * .5, Math.sin(a) * r], i * 3); v.push(.8 + R() * 1.6); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pm = new THREE.PointsMaterial({ map: glowTex(), color: new THREE.Color(0xb6fff0).multiplyScalar(2), size: .14, transparent: true, blending: add, depthWrite: false, toneMapped: false });
    this.add(new THREE.Points(geo, pm), 1.5, (t, dt) => { const a = geo.attributes.position; for (let i = 0; i < n; i++) a.setY(i, a.getY(i) + v[i] * dt); a.needsUpdate = true; pm.opacity = (Math.floor(t * 20 + 0) % 3 ? 1 : .5) * (1 - t / 1.5); });
    this.flare(new THREE.Vector3(x, 1.2, 0), color, 1.6, .35);
  }

  // ---------- Viper · Dust Blind: billowing sand cloud + fine grit ----------
  dust(at, dir, big = 1) {
    const n = 44 * big, g = new THREE.Group(), ps = [];
    for (let i = 0; i < n; i++) {
      const m = new THREE.SpriteMaterial({ map: puffTex(), color: new THREE.Color().setHSL(.075 + R() * .025, .55, .22 + R() * .12), transparent: true, depthWrite: false, rotation: R() * 6.28 });
      const s = new THREE.Sprite(m); s.position.copy(at);
      const v = new THREE.Vector3(dir * (2 + R() * 5), (R() - .2) * 2, (R() - .5) * 2.2);
      ps.push({ s, v, s0: .25 + R() * .4, g: 1.2 + R() * 1.8, r: (R() - .5) * 1.5 }); g.add(s);
    }
    const life = 1.6 * (big > 1 ? 1.6 : 1);
    this.add(g, life, (t, dt) => {
      for (const p of ps) {
        p.v.multiplyScalar(1 - 2.6 * dt); p.v.y += .25 * dt; p.s.position.addScaledVector(p.v, dt);
        p.s.scale.setScalar(p.s0 * (1 + p.g * outCubic(Math.min(1, t / life * 1.5))));
        p.s.material.rotation += p.r * dt; p.s.material.opacity = .55 * Math.min(1, t / .05) * Math.pow(1 - t / life, 1.4);
      }
    });
    // fine grit: hard little grains thrown faster and falling
    const k = 70, pos = new Float32Array(k * 3), v = [];
    for (let i = 0; i < k; i++) { pos.set([at.x, at.y, at.z], i * 3); v.push(new THREE.Vector3(dir * (3 + R() * 7), R() * 3 - .5, (R() - .5) * 3)); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pm = new THREE.PointsMaterial({ color: 0xe8c07a, size: .035, transparent: true, depthWrite: false });
    this.add(new THREE.Points(geo, pm), .9, (t, dt) => { const a = geo.attributes.position; for (let i = 0; i < k; i++) { v[i].y -= 8 * dt; v[i].multiplyScalar(1 - dt); a.setXYZ(i, a.getX(i) + v[i].x * dt, Math.max(.02, a.getY(i) + v[i].y * dt), a.getZ(i) + v[i].z * dt); } a.needsUpdate = true; pm.opacity = 1 - t / .9; });
  }

  // ---------- Viper · Blade Dash: crescent slash + speed trail ----------
  slash(at, dir, color) {
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: add, side: THREE.DoubleSide, toneMapped: false,
      uniforms: { uK: { value: 0 }, uCol: { value: new THREE.Color(color) } },
      vertexShader: 'varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 vU;uniform float uK;uniform vec3 uCol;void main(){
        float ang=vU.x, rad=vU.y;                         // along the arc / across it
        float head=uK*1.3, tail=head-.7; if(ang>head||ang<tail)discard;
        float k=clamp((ang-tail)/.7,0.,1.);
        float edge=pow(rad,7.)*1.6+pow(rad,2.)*.35;      // razor-bright outer edge, soft inner body
        float a=edge*k*k*(1.-smoothstep(.95,1.3,uK));
        gl_FragColor=vec4(mix(uCol,vec3(1.,.97,.9),pow(rad,6.))*2.4*a,1.);}`,
    });
    const geo = new THREE.RingGeometry(.55, 1.35, 48, 4, -Math.PI * .55, Math.PI * 1.1);
    // RingGeometry uvs are planar; replace with (angle, radius) uvs
    const P = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), a = Math.atan2(y, x); uv.setXY(i, (a + Math.PI * .55) / (Math.PI * 1.1), (Math.hypot(x, y) - .55) / .8); }
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(at); mesh.rotation.set(0, dir > 0 ? 0 : Math.PI, -.5);
    this.add(mesh, .32, t => { mat.uniforms.uK.value = t / .22; });
    this.streaks(at, color, 16, 6, .3, 1);
  }

  speedTrail(f, dir, color, life = .3) {
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.6), transparent: true, blending: add, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    const lines = [];
    const g = new THREE.Group();
    for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, .025 + R() * .03), mat); m.userData.y = .4 + R() * 1.3; g.add(m); lines.push(m); }
    const x0 = f.x;
    this.add(g, life + .25, t => {
      const span = Math.abs(f.x - x0); mat.opacity = t < life ? .45 : .45 * (1 - (t - life) / .25);
      for (const m of lines) { m.scale.x = Math.max(.01, span); m.position.set((f.x + x0) / 2, m.userData.y, -.1); }
    });
  }

  // ---------- 3D confetti: instanced paper pieces in one draw call ----------
  // Two side cannons + a rain from above. Each piece tumbles on its own axis and
  // flutters: drag depends on how flat it faces its fall, so it drifts like real paper.
  confetti(cx, colors, n = 420, life = 5) {
    const geo = new THREE.PlaneGeometry(.1, .16);
    const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .45, metalness: .35, transparent: true });
    const mesh = new THREE.InstancedMesh(geo, mat, n); mesh.frustumCulled = false;
    const P = [], col = new THREE.Color(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), dq = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
    for (let i = 0; i < n; i++) {
      const kind = i % 3, side = i % 2 ? 1 : -1;
      const p = kind < 2   // cannons from the arena edges, aimed up and inward
        ? { pos: new THREE.Vector3(cx + side * 4, .4, -.6 - R()), vel: new THREE.Vector3(-side * (2 + R() * 4), 6 + R() * 4, (R() - .5) * 2), delay: R() * .25 }
        : { pos: new THREE.Vector3(cx + (R() - .5) * 10, 4.5 + R() * 2, (R() - .6) * 2.5), vel: new THREE.Vector3((R() - .5), -R(), 0), delay: .3 + R() * 1.2 };
      p.axis = new THREE.Vector3(R() - .5, R() - .5, R() - .5).normalize(); p.spin = 6 + R() * 12; p.q = new THREE.Quaternion().setFromAxisAngle(p.axis, R() * 6.28);
      p.sway = R() * 6.28; p.scale = .7 + R() * .6;
      P.push(p); mesh.setColorAt(i, col.set(colors[(R() * colors.length) | 0]));
    }
    mesh.instanceColor.needsUpdate = true;
    const nrm = new THREE.Vector3(0, 0, 1);
    this.add(mesh, life, (t, dt) => {
      for (let i = 0; i < n; i++) {
        const p = P[i];
        if (t < p.delay) { m4.makeScale(0, 0, 0); mesh.setMatrixAt(i, m4); continue; }
        dq.setFromAxisAngle(p.axis, p.spin * dt); p.q.multiply(dq);
        // flutter drag: a piece falling flat catches more air
        const face = Math.abs(nrm.clone().applyQuaternion(p.q).y), drag = 1.2 + face * 3.5;
        p.vel.y -= 9.8 * dt; p.vel.multiplyScalar(Math.max(0, 1 - drag * dt));
        p.sway += dt * 3; p.pos.addScaledVector(p.vel, dt); p.pos.x += Math.sin(p.sway) * dt * .4;
        if (p.pos.y < .02) { p.pos.y = .02; p.vel.set(0, 0, 0); p.spin *= .9; }
        m4.compose(p.pos, p.q, one.clone().multiplyScalar(p.scale)); mesh.setMatrixAt(i, m4);
      }
      mesh.instanceMatrix.needsUpdate = true;
      mat.opacity = t > life - .8 ? (life - t) / .8 : 1;
    });
  }
}
