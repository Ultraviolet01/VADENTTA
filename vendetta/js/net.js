// Head-to-head netcode over the MagicBlock Ephemeral Rollup.
// Both players see themselves on the left, so everything the other side sends is mirrored.
// Each frame this client packs its inputs + its fighter's position into a 24-byte packet and
// writes it to its box on the delegated match account (a zero-fee rollup tx, latest-wins);
// the opponent's packets arrive through an account subscription and drive a RemoteController.
// The host (room creator) is the HP authority: the guest follows the host's HP numbers,
// including the KO, so both screens agree on who won each round.
import * as chain from './chain.js';

const ATTACKS = ['light', 'combo', 'thrust', 'kick', 'heavy'];
const BUFFER = .2;

export class RemoteController {
  constructor(fighter) { this.f = fighter; this.held = { left: false, right: false, block: false }; this.buf = null; this.bufT = 0; this.dash = false; }
  input(left, right, block) { this.held = { left, right, block }; }
  event(code) {
    if (code >= 1 && code <= 5) this.buf = { attack: ATTACKS[code - 1] };
    else if (code === 6 || code === 7) this.buf = { power: code === 6 ? 'q' : 'e' };
    else if (code === 8) this.dash = true;
    else if (code === 9) this.buf = { power: 'r' };
    this.bufT = BUFFER;
  }
  update(dt) {
    const c = this.f.ctrl; c.left = this.held.left; c.right = this.held.right; c.block = this.held.block;
    this.bufT -= dt; if (this.bufT <= 0) { this.buf = null; this.dash = false; }
    c.attack = this.buf && this.buf.attack; c.power = this.buf && this.buf.power; c.dash = this.dash;
  }
  consumed() { this.buf = null; this.dash = false; }
}

/** @returns {{ready:Promise<void>, stats}} ready resolves when both players are in the arena. */
export function startNet(game, id, side) {
  const [me, opp] = game.fighters, local = game.controllers[0], remote = new RemoteController(opp);
  game.controllers[1] = remote;
  const host = side === 1;
  let lastClaim = 0, evSeq = 0, evCode = 0, lastBuf = null, lastDash = false, started = false, lastSent = '', lastAt = 0, seen = null, oppSeen = 0;
  // capture this player's discrete intents (attacks, powers, dash) as numbered events
  const upd = local.update.bind(local);
  local.update = dt => {
    upd(dt);
    if (local.buf && local.buf !== lastBuf) { evSeq = (evSeq + 1) & 255; evCode = local.buf.attack ? ATTACKS.indexOf(local.buf.attack) + 1 : local.buf.power === 'q' ? 6 : local.buf.power === 'r' ? 9 : 7; }
    if (local.dash && !lastDash) { evSeq = (evSeq + 1) & 255; evCode = 8; }
    lastBuf = local.buf; lastDash = local.dash;
  };

  const packet = () => {
    const b = new Uint8Array(24), v = new DataView(b.buffer), c = me.ctrl || {};
    b[0] = (c.left ? 1 : 0) | (c.right ? 2 : 0) | (c.block ? 4 : 0) | 8 /* in arena */ | (started ? 16 : 0);
    b[1] = evSeq; b[2] = evCode;
    v.setInt16(3, Math.round(me.x * 100), true);
    b[5] = Math.max(0, Math.ceil(me.hp)); b[6] = Math.max(0, Math.ceil(opp.hp));   // host: authoritative HP (own, other)
    b[7] = game.match.round & 255; b[8] = game.match.wins[0]; b[9] = game.match.wins[1];
    return b;
  };
  const send = (force) => {
    const p = packet(), key = p.join(',');
    const now = performance.now();
    if (!force && key === lastSent && now - lastAt < 250) return;
    lastSent = key; lastAt = now; chain.syncSend(id, p);
  };

  const koNow = f => { if (f.state === 'ko') return; f.hp = 0; f.attack = null; f.setState('ko'); f.play(f.def.clips.ko, { loop: false, fade: .08, restart: true }); };
  let lastEv = null, readyRes; const ready = new Promise(r => readyRes = r);
  const stop = chain.syncListen(id, side, (b) => {
    const v = new DataView(b.buffer, b.byteOffset); oppSeen = performance.now();
    seen = { inArena: !!(b[0] & 8), started: !!(b[0] & 16) };
    // mirror: their left is our right
    remote.input(!!(b[0] & 2), !!(b[0] & 1), !!(b[0] & 4));
    if (lastEv !== null && b[1] !== lastEv && b[2]) remote.event(b[2]);
    lastEv = b[1];
    opp.netX = -v.getInt16(3, true) / 100;
    if (!host && started) {   // follow the host's HP (their "other" is us)
      const myHp = b[6], theirHp = b[5];
      if (myHp === 0 && me.state !== 'ko' && game.fighting) koNow(me);
      else if (Math.abs(me.hp - myHp) > 2 && myHp > 0) me.hp = myHp;
      if (theirHp === 0 && opp.state !== 'ko' && game.fighting) koNow(opp);
      else if (Math.abs(opp.hp - theirHp) > 2 && theirHp > 0) opp.hp = theirHp;
    }
    if (!started && seen.inArena && (host || seen.started)) { started = true; send(true); readyRes(); }
  });

  // per frame: send our packet, ease the opponent toward where they say they are
  const sim = game.simulate;
  game.simulate = dt => {
    sim(dt);
    if (opp.netX != null) {
      const d = opp.netX - opp.x;
      if (Math.abs(d) > 1.5) opp.x = opp.netX; else if (Math.abs(d) > .04) opp.x += d * Math.min(1, dt * 8);
    }
    send(false);
    if (game.fighting && oppSeen && performance.now() - oppSeen > 8000 && !game.netLost) { game.netLost = true; VD.toast('OPPONENT CONNECTION', 'No signal from your opponent for 8 s. After 15 s without a signal they forfeit the match.', 'err', 8000); }
    // 15 s of silence: ask the program to award the match to the side that is still here
    if (game.fighting && oppSeen && performance.now() - oppSeen > 17000 && performance.now() - lastClaim > 4000) { lastClaim = performance.now(); chain.claimSilence(id).catch(() => {}); }
  };
  // before the match starts, keep announcing "in arena"
  const hello = setInterval(() => { if (started) return clearInterval(hello); send(true); }, 400);
  // The program decides the match from the move log (or from a side going silent). When it
  // does, the match leaves the rollup: watch for that and end the fight in the chain's favour.
  let over = false;
  const watch = setInterval(async () => {
    if (over || !started || game.match.state === 'done') return;
    const em = await chain.fetchMatch(id, chain.er).catch(() => undefined);
    if (em && em.statusName === 'LOCKED') return;
    const bm = await chain.fetchMatch(id).catch(() => null);
    if (!bm || bm.statusName !== 'DECIDED' || !(bm.winner === 1 || bm.winner === 2)) return;
    over = true; clearInterval(watch);
    game.match.forceEnd(bm.winner === side);
  }, 2500);
  return { ready, stop: () => { clearInterval(watch); stop(); }, stats: chain.syncStats };
}
