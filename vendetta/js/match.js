// Match flow: best of 3 rounds, 60 s timer, KO / time-out, UNTOUCHED,
// then hand the result to Victory_Screen / Defeat_Screen.
const ROUND_TIME = 60, WINS_NEEDED = 2;

export class Match {
  constructor(game) {
    this.g = game; this.round = 0; this.wins = [0, 0]; this.state = 'intro'; this.t = 0; this.fightTime = 0;
    // Only matchmaking (online) rounds are timed; AI and friend rounds last until a KO.
    this.timed = game.mode === 'online';
    this.onEvent = () => {};   // (type, data) for sound: 'round' | 'fight' | 'ko' | 'time' | 'end'
  }

  start() { this.begun = true; this.nextRound(); }

  nextRound() {
    const g = this.g, [a, b] = g.fighters;
    this.round++; this.timer = ROUND_TIME; this.state = 'intro'; this.t = 0;
    g.combat.clear(); g.fighting = false;
    a.reset(g.arena.spawn1.x); b.reset(g.arena.spawn2.x); a.face(b); b.face(a); a.turn(1); b.turn(1);
    HUD.round(this.round); HUD.timer(this.timed ? ROUND_TIME : '∞'); HUD.combo(1, 0); HUD.combo(2, 0);
    const last = this.wins[0] === 1 && this.wins[1] === 1;
    VD.brand(last ? 'FINAL ROUND' : 'ROUND ' + this.round, 'FIGHT', 1300);
    this.onEvent('round', { n: this.round });
  }

  step(dt) {
    const g = this.g, [a, b] = g.fighters;
    if (!this.begun) { g.simulate(dt); return; }   // still waiting for the opponent: don't run the intro / fight early
    this.t += dt;
    if (this.state === 'intro' && this.t > 1.5) { this.state = 'fight'; this.t = 0; g.fighting = true; this.onEvent('fight'); }
    g.simulate(dt);
    if (this.state === 'fight') {
      this.fightTime += dt;
      if (this.timed) { this.timer = Math.max(0, this.timer - dt); HUD.timer(Math.ceil(this.timer)); }
      if (a.state === 'ko' || b.state === 'ko') this.endRound('ko');
      else if (this.timer <= 0) this.endRound('time');
    } else if (this.state === 'over' && this.t > 3) {
      if (Math.max(...this.wins) >= WINS_NEEDED) this.finish();
      else this.nextRound();
    } else if (this.state === 'done' && this.t > (this.hold || 3.2) && !this.left) { this.left = true; g.leave(this.result); }
  }

  /** The chain decided the match (or the opponent went silent): end it now, in that side's favour. */
  forceEnd(p1Won) {
    if (this.state === 'done') return;
    const g = this.g, i = p1Won ? 0 : 1;
    g.fighting = false; this.wins[i] = Math.max(this.wins[i], WINS_NEEDED); this.finish();
  }

  endRound(how) {
    const g = this.g, [a, b] = g.fighters;
    this.state = 'over'; this.t = 0; g.fighting = false;
    let w = null;
    if (how === 'ko') w = a.state === 'ko' ? (b.state === 'ko' ? null : b) : a;
    else w = a.hp === b.hp ? null : (a.hp > b.hp ? a : b);
    if (w) {
      const i = w.side - 1; this.wins[i]++; HUD.wins(w.side, this.wins[i]);
      const untouched = w.hp >= 100;
      if (how === 'ko') VD.brand('KO', untouched ? 'UNTOUCHED' : w.def.name + ' WINS THE ROUND', 1800);
      else VD.brand('TIME', untouched ? 'UNTOUCHED' : w.def.name + ' WINS THE ROUND', 1800);
      if (w.state !== 'ko') { w.ctrl = {}; }
    } else VD.brand(how === 'ko' ? 'DOUBLE KO' : 'TIME', 'DRAW — NO POINT', 1800);
    this.onEvent(how, { winner: w });
  }

  finish() {
    const g = this.g, [a, b] = g.fighters;
    const wi = this.wins[0] > this.wins[1] ? 0 : 1, w = g.fighters[wi], l = g.fighters[1 - wi];
    this.state = 'done'; this.t = 0;
    w.win();
    VD.brand(w.def.name, wi === 0 ? 'VICTORY' : 'DEFEAT', 2200);
    this.result = {
      winner: w.def.name, loser: l.def.name, p1Won: wi === 0,
      score: `${this.wins[wi]} – ${this.wins[1 - wi]}`, scoreP1: `${this.wins[0]} – ${this.wins[1]}`,
      perfect: w.stats.dmgTaken === 0, stats: a.stats, time: Math.round(this.fightTime),
    };
    this.onEvent('end', this.result);
  }
}
