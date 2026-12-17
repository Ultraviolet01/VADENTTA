// Fullscreen button, top-right corner of every screen (in the cinematic bar, clear of the HUD).
// Browsers drop fullscreen on every page change, so the choice is remembered for the tab and
// restored on the first click or key press of the next screen (the API requires a user gesture).
(function () {
  if (window.__vdFs) return; window.__vdFs = 1;
  // Inside the play.html shell, full screen belongs to the shell and survives screen changes.
  let shell = null; try { if (parent !== window && parent.__vdShell) shell = parent; } catch (e) {}
  const root = document.documentElement;
  if (!shell && !(root.requestFullscreen || root.webkitRequestFullscreen)) return;
  const D = shell ? shell.document : document;
  const isFs = () => !!(D.fullscreenElement || D.webkitFullscreenElement);
  const enter = () => (shell ? shell.__vdFsToggle() : (root.requestFullscreen ? root.requestFullscreen({ navigationUI: 'hide' }) : root.webkitRequestFullscreen()));
  const exit = () => (shell ? shell.__vdFsToggle() : (document.exitFullscreen ? document.exitFullscreen() : document.webkitExitFullscreen()));
  const st = document.createElement('style');
  st.textContent = '.vd-fs{position:fixed;top:max(4px,.45vh);right:6px;z-index:9999;width:34px;height:28px;display:flex;align-items:center;justify-content:center;background:rgba(11,9,8,.55);border:1px solid rgba(201,161,90,.55);color:#f3e9dc;cursor:pointer;opacity:.7;transition:opacity .2s,background .2s,border-color .2s;padding:0;clip-path:polygon(6px 0,100% 0,100% calc(100% - 6px),calc(100% - 6px) 100%,0 100%,0 6px)}.vd-fs:hover,.vd-fs:focus-visible{opacity:1;background:rgba(245,168,60,.22);border-color:#f5a83c;outline:none}.vd-fs svg{width:16px;height:16px;stroke:currentColor;fill:none;stroke-width:2;stroke-linecap:square}@media(max-width:760px){.vd-fs{display:none}}';
  const b = document.createElement('button');
  b.className = 'vd-fs'; b.type = 'button';
  const IN = '<svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
  const OUT = '<svg viewBox="0 0 24 24"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>';
  const sync = () => { const f = isFs(); b.innerHTML = f ? OUT : IN; b.title = b.ariaLabel = f ? 'Exit full screen' : 'Full screen'; };
  b.addEventListener('click', e => {
    e.stopPropagation(); b.blur();
    if (isFs()) { sessionStorage.removeItem('vd.fs'); Promise.resolve(exit()).catch(() => {}); } else { sessionStorage.setItem('vd.fs', '1'); Promise.resolve(enter()).catch(() => {}); }
  });
  const sw = () => { sync(); if (!isFs() && !document.hidden) { /* user pressed Esc: keep the preference only if we navigated */ } };
  D.addEventListener('fullscreenchange', sw); D.addEventListener('webkitfullscreenchange', sw);
  addEventListener('pagehide', () => { D.removeEventListener('fullscreenchange', sw); D.removeEventListener('webkitfullscreenchange', sw); });
  if (!shell) {   // standalone page: Esc leaves full screen and must not auto-restore on the next screen
    document.addEventListener('fullscreenchange', () => { if (!isFs() && document.visibilityState === 'visible' && !window.__vdLeaving) sessionStorage.removeItem('vd.fs'); });
    addEventListener('pagehide', () => { window.__vdLeaving = 1; });
    addEventListener('beforeunload', () => { window.__vdLeaving = 1; });
  }
  const mount = () => { document.head.appendChild(st); document.body.appendChild(b); sync(); };
  if (document.body) mount(); else addEventListener('DOMContentLoaded', mount);
  // Restore after navigation on the first gesture.
  if (!shell && sessionStorage.getItem('vd.fs') === '1') {
    const again = () => { removeEventListener('pointerdown', again, true); removeEventListener('keydown', again, true); if (!isFs()) enter().catch(() => {}); };
    addEventListener('pointerdown', again, true); addEventListener('keydown', again, true);
  }
})();
