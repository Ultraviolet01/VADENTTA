// Simple AI opponent. Same interface as KeyboardController: writes fighter.ctrl.
// Decides every `react` seconds: approach, poke, block when attacked, dodge
// lightning, use powers off cooldown. Difficulty = reaction time + block/dodge odds.
// react: seconds between decisions · block/dodge: odds when threatened · aggr: odds to attack when in reach
// punish: odds to strike back the moment the player's attack ends (whiff or recovery)
// chain: odds to follow an attack straight away with another · power: odds to use a ready power
const LEVELS = {
  easy:   { react: .55, block: .15, dodge: .2,  aggr: .35, punish: 0,   chain: 0,   power: .15 },
  normal: { react: .3,  block: .45, dodge: .55, aggr: .6,  punish: .25, chain: .15, power: .35 },
  hard:   { react: .12, block: .78, dodge: .92, aggr: .88, punish: .75, chain: .45, power: .6 },
};

export class AIController {
  constructor(me, opp, combat, level = 'normal') {
    this.me = me; this.opp = opp; this.combat = combat; this.L = LEVELS[level] || LEVELS.normal;
    this.wait = .6; this.plan = {}; this.holdT = 0; this.prevOpp = 'idle';
  }

  consumed() {
    const hadAttack = !!this.plan.attack;
    this.plan.attack = this.plan.power = null; this.plan.dash = false;
    if (hadAttack && Math.random() < this.L.chain) this.wait = Math.min(this.wait, .07);   // chain into the next strike
  }

  update(dt) {
    const me = this.me, opp = this.opp, L = this.L, c = me.ctrl;
    this.wait -= dt; this.holdT -= dt;
    // punish: the player's attack just ended while we are in reach, so answer straight away
    if (this.prevOpp === 'attack' && opp.state !== 'attack' && Math.abs(opp.x - me.x) < 2.6 && Math.random() < L.punish) { this.wait = Math.min(this.wait, .05); this.plan.block = false; this.holdT = 0; this.punish = true; }
    this.prevOpp = opp.state;
    if (this.wait <= 0 && me.canAct()) { this.wait = L.react * (.7 + Math.random() * .6); this.decide(); }
    if (this.holdT <= 0) { this.plan.block = false; this.plan.left = this.plan.right = false; }
    Object.assign(c, { left: !!this.plan.left, right: !!this.plan.right, block: !!this.plan.block,
      attack: this.plan.attack || null, power: this.plan.power || null, dash: !!this.plan.dash });
  }

  hold(p, t) { Object.assign(this.plan, { left: false, right: false, block: false }, p); this.holdT = t; }

  decide() {
    const me = this.me, opp = this.opp, L = this.L, P = me.def.powers;
    const dx = opp.x - me.x, dist = Math.abs(dx), fwd = dx > 0 ? 'right' : 'left', back = dx > 0 ? 'left' : 'right';
    const r = Math.random();
    this.plan.attack = this.plan.power = null; this.plan.dash = false;

    // 1. dodge an incoming lightning strike aimed at us
    const bolt = this.combat.threats.find(t => t.target === me && Math.abs(t.x - me.x) < 1.1);
    if (bolt && r < L.dodge) { if (Math.random() < .5) this.plan.dash = true, this.hold({ [Math.random() < .5 ? fwd : back]: true }, .3); else this.hold({ [back]: true }, .5); return; }

    const want = me.def.range || 0;
    // 1b. zoners (Siren) hold their preferred range: retreat or poke when crowded
    if (want && dist < want - .7 && me.x * Math.sign(-dx) < 12) {
      const poke = Object.entries(me.def.moves).filter(([, m]) => m.ext >= 1 && !m.heavy);
      if (poke.length && Math.random() < .45) { this.plan.attack = poke[Math.floor(Math.random() * poke.length)][0]; return; }
      if (Math.random() < .6) { this.hold({ [back]: true }, .3 + Math.random() * .25); return; }
    }

    // 2. block when the opponent is swinging close by
    if (opp.state === 'attack' && dist < 2.2 && r < L.block) { this.hold({ block: true }, .45 + Math.random() * .3); return; }

    // 2b. Last Breath when nearly beaten and in reach
    if (me.hp < 30 && !me.lbUsed && dist < 4.5 && Math.random() < .5) { this.plan.power = 'r'; return; }

    // 3. powers
    const ready = k => P[k] && me.cd[k] <= 0;
    for (const k of ['q', 'e']) {
      if (!ready(k) || Math.random() > L.power) continue;
      const id = P[k].id;
      if ((id === 'dustBlind' && dist < 3.8) || (id === 'bladeDash' && dist > 1.8 && dist < 5) ||
          (id === 'lightning' && opp.state !== 'dash') || (id === 'stunWave' && dist < 2.1) ||
          (id === 'heal' && me.hp < 65) || (id === 'shield' && dist < 2.5 && me.shieldHp <= 0)) { this.plan.power = k; return; }
    }

    // 4. attack if something reaches, else approach
    const moves = Object.entries(me.def.moves).filter(([, m]) => m.reach + m.lunge * .9 + .3 >= dist);
    if (moves.length && (this.punish || Math.random() < L.aggr)) {
      this.punish = false;
      const heavyOk = opp.state === 'hit' || opp.state === 'stun' || opp.blindT > 0;
      const pool = moves.filter(([, m]) => heavyOk || !m.heavy);
      const [key] = (pool.length ? pool : moves)[Math.floor(Math.random() * (pool.length || moves.length))];
      this.plan.attack = key; return;
    }
    if (dist > (want || 2.2)) {
      if (dist > 5 && Math.random() < .2) { this.plan.dash = true; this.hold({ [fwd]: true }, .2); }
      else this.hold({ [fwd]: true }, .35 + Math.random() * .3);
    } else if (Math.random() < .3) this.hold({ [back]: true }, .3);           // space out
    else if (Math.random() < .3) this.hold({ block: true }, .3);              // turtle briefly
  }
}
