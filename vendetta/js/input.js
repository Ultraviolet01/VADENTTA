// Keyboard controller for player 1. Writes intents into fighter.ctrl each frame.
// A/D walk, SPACE dash roll. Right hand: J light, K kick, L block (hold), U combo, I thrust/cross, O heavy; N/M powers (under J/K/L); H Last Breath. Q/E/F still work as aliases.
const ATTACK = { KeyJ: 'light', KeyU: 'combo', KeyI: 'thrust', KeyK: 'kick', KeyO: 'heavy' };
const POWER = { KeyN: 'q', KeyM: 'e', KeyH: 'r', KeyQ: 'q', KeyE: 'e', KeyF: 'r' };   // F: Last Breath (once per match, under 30 HP)
const BUFFER = .2;   // seconds a pressed attack/power waits for the fighter to be free

export class KeyboardController {
  constructor(fighter) {
    this.f = fighter; this.held = new Set(); this.buf = null; this.bufT = 0; this.dash = false;
    addEventListener('keydown', e => {
      if (e.repeat) return;
      if (['Space', 'KeyA', 'KeyD', 'KeyL', ...Object.keys(ATTACK), ...Object.keys(POWER)].includes(e.code)) e.preventDefault();
      this.held.add(e.code);
      if (ATTACK[e.code]) { this.buf = { attack: ATTACK[e.code] }; this.bufT = BUFFER; }
      if (POWER[e.code]) { this.buf = { power: POWER[e.code] }; this.bufT = BUFFER; }
      if (e.code === 'Space') { this.dash = true; this.bufT = BUFFER; }
    });
    addEventListener('keyup', e => this.held.delete(e.code));
    addEventListener('blur', () => this.held.clear());
  }

  update(dt) {
    const c = this.f.ctrl, h = this.held;
    c.left = h.has('KeyA'); c.right = h.has('KeyD'); c.block = h.has('KeyL');
    this.bufT -= dt;
    if (this.bufT <= 0) { this.buf = null; this.dash = false; }
    c.attack = this.buf && this.buf.attack; c.power = this.buf && this.buf.power; c.dash = this.dash;
  }

  /** Called by the game when an intent was consumed. */
  consumed() { this.buf = null; this.dash = false; }
}
