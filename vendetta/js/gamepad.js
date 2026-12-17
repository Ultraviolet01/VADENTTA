// Gamepad support (standard mapping: Xbox / PlayStation / most USB pads). It turns pad input
// into the same keyboard events the game already listens to, so every screen works with it.
// Fight:  stick / d-pad move · A light · B kick · X combo · Y thrust · RB heavy · LB block (hold)
//         LT first power · RT second power · L3 dash · Back/Select Last Breath & Seal · Start pause
// Menus:  stick / d-pad navigate · A select · B back · Start select
(function () {
  if (!('getGamepads' in navigator)) return;
  const fight = /Fight_HUD/.test(location.pathname);
  const K = { J: ['j', 'KeyJ'], K: ['k', 'KeyK'], U: ['u', 'KeyU'], I: ['i', 'KeyI'], O: ['o', 'KeyO'], L: ['l', 'KeyL'], N: ['n', 'KeyN'], Z: ['z', 'KeyZ'], H: ['h', 'KeyH'], A: ['a', 'KeyA'], D: ['d', 'KeyD'], SP: [' ', 'Space'], ESC: ['Escape', 'Escape'], ENT: ['Enter', 'Enter'], LT: ['ArrowLeft', 'ArrowLeft'], RT: ['ArrowRight', 'ArrowRight'], UP: ['ArrowUp', 'ArrowUp'], DN: ['ArrowDown', 'ArrowDown'] };
  const FIGHT = { 0: 'J', 1: 'K', 2: 'U', 3: 'I', 5: 'O', 4: 'L', 6: 'N', 7: 'Z', 10: 'SP', 8: 'H', 9: 'ESC', 14: 'A', 15: 'D' };
  const MENU = { 0: 'ENT', 1: 'ESC', 9: 'ENT', 14: 'LT', 15: 'RT', 12: 'UP', 13: 'DN' };
  const map = fight ? FIGHT : MENU;
  const down = new Set();
  const send = (type, id) => {
    const [key, code] = K[id];
    const t = document.activeElement && document.activeElement !== document.body ? document.activeElement : document;
    t.dispatchEvent(new KeyboardEvent(type, { key, code, bubbles: true, cancelable: true }));
    if (!fight && type === 'keydown' && id === 'ENT' && document.activeElement && document.activeElement.tagName === 'BUTTON') document.activeElement.click();
  };
  const set = (id, on) => { if (on === down.has(id)) return; on ? down.add(id) : down.delete(id); send(on ? 'keydown' : 'keyup', id); };
  let raf = 0, lastNav = 0;
  const poll = () => {
    raf = requestAnimationFrame(poll);
    const pads = [...navigator.getGamepads()].filter(Boolean); if (!pads.length) return;
    const p = pads[0], want = new Set();
    for (const [b, id] of Object.entries(map)) if (p.buttons[b] && p.buttons[b].pressed) want.add(id);
    const x = p.axes[0] || 0, y = p.axes[1] || 0;
    if (fight) { if (x < -.45) want.add('A'); if (x > .45) want.add('D'); }
    else {   // menus: stick repeats like arrow keys
      const now = performance.now();
      const dir = x < -.6 ? 'LT' : x > .6 ? 'RT' : y < -.6 ? 'UP' : y > .6 ? 'DN' : null;
      if (dir && now - lastNav > 260) { lastNav = now; send('keydown', dir); send('keyup', dir); }
    }
    for (const id of Object.keys(K)) if (map && Object.values(map).includes(id) || id === 'A' || id === 'D') set(id, want.has(id));
  };
  addEventListener('gamepadconnected', () => { if (!raf) poll(); if (window.VD && VD.toast) VD.toast('CONTROLLER CONNECTED', fight ? 'A light · B kick · X combo · Y thrust · RB heavy · LB block · LT/RT powers' : 'Stick to move · A select · B back', 'ok', 3000); });
  if ([...navigator.getGamepads()].some(Boolean)) poll();
})();
