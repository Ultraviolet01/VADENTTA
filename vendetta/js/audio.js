// VENDETTA audio: plays files from sound/ when they exist and silently skips missing ones,
// so sounds can be dropped in one at a time. Names follow docs/sound-prompts.md.
// Voice lines may have variants: name_1.mp3, name_2.mp3, name_3.mp3 (one is picked at random).
// Volume: localStorage vd.sfx / vd.music (0..1). M toggles mute.
(function () {
  if (window.VDAudio) return;
  const DIR = (document.currentScript && document.currentScript.src.replace(/js\/audio\.js.*$/, '')) || '';
  const AC = window.AudioContext || window.webkitAudioContext;
  const ctx = AC ? new AC() : null;
  const ls = (k, d) => { const v = parseFloat(localStorage.getItem(k)); return isNaN(v) ? d : v; };
  let sfxVol = ls('vd.sfx', .8), musVol = ls('vd.music', .45), muted = localStorage.getItem('vd.mute') === '1';
  const gain = ctx && ctx.createGain(); if (gain) { gain.gain.value = muted ? 0 : sfxVol; gain.connect(ctx.destination); }
  const cache = {};   // file → Promise<AudioBuffer|null>

  // sound/manifest.json lists the files present (run tools/sound_manifest.py after adding sounds).
  // With it, missing files are never requested, so the console stays clean. Without it, every name is probed.
  const manifest = fetch(DIR + 'sound/manifest.json').then(r => r.ok ? r.json() : null).then(l => l && new Set(l)).catch(() => null);
  function load(file) {
    if (!ctx) return Promise.resolve(null);
    if (!(file in cache)) cache[file] = manifest.then(m => m && !m.has(file) ? null : fetchBuf(file));
    return cache[file];
  }
  function fetchBuf(file) {
    return fetch(DIR + 'sound/' + file)
      .then(r => r.ok ? r.arrayBuffer() : null)
      .then(b => b ? new Promise(res => ctx.decodeAudioData(b, res, () => res(null))) : null)
      .catch(() => null);
  }
  // name → list of loaded buffers (variants _1.._3, else the plain file)
  const sets = {};
  function variants(name) {
    if (!sets[name]) sets[name] = Promise.all([1, 2, 3].map(i => load(`${name}_${i}.mp3`)))
      .then(v => { v = v.filter(Boolean); return v.length ? v : load(name + '.mp3').then(b => b ? [b] : []); });
    return sets[name];
  }

  function play(name, o = {}) {
    if (!ctx || muted) return;
    variants(name).then(list => {
      if (!list.length) { if (o.fallback) play(o.fallback, { ...o, fallback: null }); return; }   // stand-in until the proper sound exists
      const s = ctx.createBufferSource(); s.buffer = list[Math.random() * list.length | 0];
      s.playbackRate.value = (o.rate || 1) * (1 + (Math.random() - .5) * (o.jitter ?? .08));
      const g = ctx.createGain(); g.gain.value = o.vol ?? 1;
      s.connect(g); g.connect(gain); s.start();
    });
  }

  // Music: one looping <audio> at a time, started on the first user input (browser autoplay rules).
  let music = null, wantMusic = null;
  const shellMusic = () => { try { return window.parent !== window && window.parent.__vdMusic; } catch (e) { return null; } };
  function setMusic(name, loop = true) {
    wantMusic = name && { name, loop };
    const shell = shellMusic();
    if (music) { music.pause(); music = null; }
    if (!name) { shell && shell.set(null); return; }
    manifest.then(m => {
      if ((m && !m.has(name + '.mp3')) || !wantMusic || wantMusic.name !== name) { if (shell && wantMusic && wantMusic.name === name) shell.set(null); return; }
      // Inside the game shell (play.html) the shell owns the music, so it keeps playing across screens.
      if (shell) { shell.set(DIR + 'sound/' + name + '.mp3', name, loop, muted ? 0 : musVol); return; }
      const a = new Audio(DIR + 'sound/' + name + '.mp3'); a.loop = loop; a.volume = muted ? 0 : musVol;
      a.onerror = () => { if (music === a) music = null; };
      music = a; a.play().catch(() => {});
    });
  }
  function unlock() {
    if (ctx && ctx.state === 'suspended') ctx.resume();
    if (music && music.paused && wantMusic) music.play().catch(() => {});
    const sh = shellMusic(); if (sh) sh.resume();
  }
  addEventListener('pointerdown', unlock); addEventListener('keydown', unlock);

  function setMute(m) {
    muted = m; localStorage.setItem('vd.mute', m ? '1' : '0');
    if (gain) gain.gain.value = m ? 0 : sfxVol; if (music) music.volume = m ? 0 : musVol; const sh = shellMusic(); if (sh) sh.vol(m ? 0 : musVol);
    if (window.VD && VD.toast) VD.toast(m ? 'SOUND OFF' : 'SOUND ON', 'Press M to toggle', 'info', 1500);
    dispatchEvent(new Event('vd:mute'));
  }
  addEventListener('keydown', e => { if ((e.key === 'm' || e.key === 'M') && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName)) setMute(!muted); });

  function setVolume(sfx, mus) {
    if (sfx != null) { sfxVol = sfx; localStorage.setItem('vd.sfx', sfx); if (gain && !muted) gain.gain.value = sfx; }
    if (mus != null) { musVol = mus; localStorage.setItem('vd.music', mus); if (music && !muted) music.volume = mus; const sh = shellMusic(); if (sh && !muted) sh.vol(mus); }
  }

  // Menu UI sounds on buttons, cards and links (delegated, no screen changes needed).
  const UI = 'button, a, .card, .btn, [data-sfx]';
  let lastHover = null;
  addEventListener('pointerover', e => { const el = e.target.closest && e.target.closest(UI); if (el && el !== lastHover) { lastHover = el; play('ui_hover', { vol: .5, jitter: 0 }); } });
  addEventListener('click', e => { const el = e.target.closest && e.target.closest(UI); if (el) play(el.dataset.sfx || 'ui_confirm', { jitter: 0 }); }, true);

  window.VDAudio = { play, music: setMusic, mute: setMute, setVolume, preload: n => n.forEach(variants), get muted() { return muted; }, get sfx() { return sfxVol; }, get musicVol() { return musVol; } };
  // Visible sound toggle next to the full-screen button (top-right letterbox), on every page.
  const addSnd = () => {
    const st = document.createElement('style');
    st.textContent = '.vd-snd{position:fixed;top:max(4px,.45vh);right:46px;z-index:9999;width:34px;height:28px;display:flex;align-items:center;justify-content:center;background:rgba(11,9,8,.55);border:1px solid rgba(201,161,90,.55);color:#f3e9dc;cursor:pointer;opacity:.7;transition:opacity .2s,background .2s,border-color .2s;padding:0;clip-path:polygon(6px 0,100% 0,100% calc(100% - 6px),calc(100% - 6px) 100%,0 100%,0 6px)}.vd-snd:hover,.vd-snd:focus-visible{opacity:1;background:rgba(245,168,60,.22);border-color:#f5a83c;outline:none}.vd-snd svg{width:16px;height:16px;stroke:currentColor;fill:none;stroke-width:2}@media(max-width:760px){.vd-snd{display:none}}';
    document.head.appendChild(st);
    const b = document.createElement('button'); b.className = 'vd-snd'; b.type = 'button';
    const draw = () => { b.title = muted ? 'Sound off (M)' : 'Sound on (M)'; b.innerHTML = '<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z"/>' + (muted ? '<path d="M16 9l6 6M22 9l-6 6"/>' : '<path d="M16 8.5a5 5 0 010 7M19 6a9 9 0 010 12"/>') + '</svg>'; };
    draw(); b.onclick = () => { setMute(!muted); b.blur(); }; addEventListener('vd:mute', draw);
    document.body.appendChild(b);
  };
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', addSnd); else addSnd();

  // Character select: a swoosh when the shown fighter changes, an impact on lock-in (listens only; no screen changes).
  if (/Character_Select/.test(location.pathname)) {
    addEventListener('keydown', e => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key.toLowerCase() === 'r') play('ui_switch', { vol: .8 }); });
    addEventListener('click', e => { if (e.target.closest && e.target.closest('.pk')) play('ui_switch', { vol: .8 }); });
    addEventListener('fighterSelected', () => play('ui_lockin', { jitter: 0 }));
  }

  // Stake screen: coins when the stake locks (wraps the page's own stakeLocked hook).
  if (/Stake_Screen/.test(location.pathname)) addEventListener('load', () => {
    const orig = window.stakeLocked;
    if (typeof orig === 'function') window.stakeLocked = (...a) => { play('stake_lock', { jitter: 0 }); return orig(...a); };
  });

  // Screen transitions: a fire whoosh during VD.go's 0.4 s fade (wraps the shared kit's navigation).
  addEventListener('load', () => {
    if (window.VD && typeof VD.go === 'function' && !VD.go.__snd) {
      const go = VD.go.bind(VD); VD.go = (...a) => { play('transition_whoosh', { vol: .8 }); return go(...a); }; VD.go.__snd = 1;
    }
  });

  // Versus screen: a fighter's taunt line ("I am unbeatable, fight me!") when their taunt plays (T = player 1, Y = player 2),
  // and once from the opponent shortly after the screen opens. Fighters without a line stay silent.
  if (/Versus_Screen/.test(location.pathname)) {
    const Q = new URLSearchParams(location.search), who = { a: (Q.get('p1') || 'VIPER').toLowerCase(), b: (Q.get('p2') || 'HAVOC').toLowerCase() }, last = {};
    const say = k => { const n = performance.now(); if (n - (last[k] || -1e9) < 3500) return; last[k] = n; play(who[k] + '_versus', { jitter: 0 }); };
    addEventListener('keydown', e => { const k = e.key.toLowerCase(); if (k === 't') say('a'); if (k === 'y') say('b'); });
    addEventListener('vdTaunt', e => say(e.detail));
    setTimeout(() => say('b'), 2200);
  }

  // Page music: the main theme everywhere except the fight (arena music) and the result screens (stings).
  const page = location.pathname.split('/').pop();
  if (/Victory_Screen/.test(page)) setMusic('victory_sting', false);
  else if (/Defeat_Screen/.test(page)) setMusic('defeat_sting', false);
  else if (!/Fight_HUD/.test(page)) setMusic('main_theme');
  else setMusic(null);   // the fight sets its own arena music; this stops the menu theme carried over by the shell
})();
