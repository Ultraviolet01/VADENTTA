// Live fight on the MagicBlock Ephemeral Rollup: every swing, hit, block, power and heal
// is sent as a zero-fee rollup transaction (signed by the match's session key) while the
// fight runs. The program keeps HP and rounds from this stream; in an AI match it decides
// the winner itself the moment a side takes 2 rounds and sends the match back to Solana.
import * as chain from './chain.js';

const POWER_IDX = { dustBlind: 0, bladeDash: 1, lightning: 2, stunWave: 3, heal: 4, shield: 5, lastBreath: 6 };

/** @param game  fight.js game object; @param id match id (BigInt/string)
 *  @param opt.ai  true: this client logs both sides; @param opt.mySide 1|2 (PvP: host = 1) */
export function startLive(game, id, { ai = false, mySide = 1 } = {}) {
  const [a, b] = game.fighters;
  const side = i => ai ? i + 1 : (i === 0 ? mySide : 3 - mySide);   // fighters[0] is always this player
  const mine = actor => ai || actor === mySide;
  const send = (actor, kind, value) => { if (mine(actor)) chain.logMove(id, actor, kind, value); };
  const mirror = [100, 100];   // HP as the program sees it
  let syncing = false;

  game.fighters.forEach((f, i) => {
    const prev = f.onAttack;
    f.onAttack = mv => { prev && prev(mv); send(side(i), chain.MV.ATTACK, mv.heavy ? 1 : 0); };
  });
  const prevC = game.combat.onEvent;
  game.combat.onEvent = (type, d) => {
    prevC(type, d);
    if (type === 'block') send(side(game.fighters.indexOf(d.att)), chain.MV.BLOCK, 0);
    else if (type === 'power') send(side(game.fighters.indexOf(d.f)), chain.MV.POWER, POWER_IDX[d.id] ?? 9);
  };

  // HP sync: whatever changed a fighter's HP (strike, chip, lightning, heal) becomes a hit or heal.
  const hit = (victim, amt) => {
    const att = side(1 - victim);
    while (amt > 0) { const v = Math.min(40, amt); send(att, chain.MV.HIT, v); amt -= v; mirror[victim] -= v; }
    if (mirror[victim] <= 0) { mirror[0] = mirror[1] = 100; syncing = false; }   // the program counted the round
  };
  const heal = (i, amt) => { while (amt > 0) { const v = Math.min(25, amt); send(side(i), chain.MV.HEAL, v); amt -= v; mirror[i] += v; } };
  const sim = game.simulate;
  game.simulate = dt => {
    sim(dt);
    if (!syncing) return;
    game.fighters.forEach((f, i) => {
      if (!syncing) return;
      const cur = Math.max(0, Math.ceil(f.hp));
      if (cur < mirror[i]) hit(i, mirror[i] - cur);
      else if (cur > mirror[i]) heal(i, Math.min(cur, 100) - mirror[i]);
    });
  };
  const prevM = game.match.onEvent;
  game.match.onEvent = (type, d) => {
    prevM(type, d);
    if (type === 'fight') {   // new round: line the program's HP back up with the fighters (after a draw)
      game.fighters.forEach((f, i) => { if (mirror[i] < 100) heal(i, 100 - mirror[i]); });
      syncing = true;
    } else if (type === 'ko' || type === 'time') {
      if (syncing && d && d.winner) { const li = 1 - game.fighters.indexOf(d.winner); if (mirror[li] > 0) hit(li, mirror[li]); }
      syncing = false;
    }
  };
  return { stats: chain.moveStats };
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

/** End of a staked AI fight: wait for the rollup to decide and hand the match back to
 *  Solana, then have the referee check it and pay out. Returns {outcome:'win'|'loss', sig}. */
export async function finishAi(id, say = () => {}) {
  for (let i = 0; i < 40 && chain.movesPending(); i++) await sleep(250);
  say('The rollup is sealing the fight…');
  let m = null;
  for (let i = 0; i < 90; i++) {
    m = await chain.fetchMatch(id).catch(() => null);
    if (!m) break;                                   // already settled (closed)
    if (!m.delegated && m.statusName !== 'LOCKED') break;
    await sleep(1000);
  }
  if (m && m.delegated) throw new Error('The rollup has not returned the match yet');
  say('Referee checking the move log and paying out…');
  for (let i = 0; i < 3; i++) {
    try { const r = await chain.refereeSettle(id); localStorage.removeItem('vd.aiPending'); return r; }
    catch (e) { if (i === 2) throw e; await sleep(1500); }
  }
}
