// End-of-match settlement for staked duels.
// Moves the match onto the MagicBlock Ephemeral Rollup (if nobody has yet), reports this
// player's result there (zero fee), waits for the opponent's report and the automatic
// commit back to Solana, then calls `settle` so the pot (or the refunds) are paid.
import * as chain from './chain.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));

/** Match account already closed by `settle`: report the last status we saw and the settle tx. */
async function closed(id, last) {
  const sigs = await chain.base.getSignaturesForAddress(chain.matchPdas(id).vault, { limit: 1 }).catch(() => []);
  return { status: last ? last.statusName : 'SETTLED', settleSig: sigs[0] && sigs[0].signature, match: last };
}

/** Drive one match from "locked on Solana" to "settled". Safe to call again after a reload:
 *  every step checks the current on-chain state first.
 *  @param id       numeric match id (from the room code)
 *  @param winner   1 = host (player A) won, 2 = guest (player B) won; null = don't report (recovery)
 *  @param status   (text) => void, progress messages for the UI
 *  @returns {status:'DECIDED'|'DISPUTED'|'EXPIRED'|'SETTLED', settleSig, match} */
export async function finishMatch(id, winner, status = () => {}) {
  let m = await chain.fetchMatch(id), last = null;
  if (!m) return closed(id, null);                      // already settled and closed

  // 1. on Solana and still locked → delegate to the ER
  if (!m.delegated && m.statusName === 'LOCKED') {
    status('Sending the match to the MagicBlock rollup…');
    try { await chain.delegateMatch(id); }
    catch (e) {                                           // the opponent may have delegated first
      m = await chain.fetchMatch(id);
      if (!m || !m.delegated) throw e;
    }
  }

  // 2. on the ER: report (once) and wait for both reports + commit back to Solana
  m = await chain.fetchMatch(id);
  if (m && m.delegated) {
    let em = null;
    status('Waiting for the rollup to pick up the match…');
    for (let i = 0; i < 60 && !em; i++) { em = await chain.fetchMatch(id, chain.er).catch(() => null); if (!em) await sleep(1000); }
    if (!em) throw new Error('The rollup did not load the match');
    const me = chain.walletKey();
    const mine = me.equals(em.playerA) ? 'reportA' : me.equals(em.playerB) ? 'reportB' : null;
    // the program decides from the move log: give it a moment before falling back to a report
    for (let i = 0; i < 8; i++) {
      const cur = await chain.fetchMatch(id).catch(() => null);
      if (!cur || !cur.delegated) break;
      const e = await chain.fetchMatch(id, chain.er).catch(() => null);
      if (!e || e.statusName !== 'LOCKED') break;
      status('The rollup is deciding the match…'); await sleep(1500);
    }
    const emNow = await chain.fetchMatch(id, chain.er).catch(() => null);   // gone = the program already decided
    if (emNow) em = emNow;
    if (emNow && winner && mine && !em[mine] && em.statusName === 'LOCKED') {
      status('Signing your result on the rollup (no fee)…');
      await chain.reportResult(id, winner);
    }
    status('Waiting for your opponent to confirm the result…');
    const t0 = Date.now();
    for (;;) {
      m = await chain.fetchMatch(id).catch(() => null);
      if (!m || !m.delegated) break;                      // committed back to Solana
      const e2 = await chain.fetchMatch(id, chain.er).catch(() => null);
      if (e2) last = e2;
      const now = Date.now() / 1000;
      if (e2 && e2.statusName === 'LOCKED') {
        const reports = (e2.reportA ? 1 : 0) + (e2.reportB ? 1 : 0);
        if (reports === 1 && now > e2.firstReportAt + chain.FORFEIT_WINDOW + 2) {
          status('Your opponent left the fight — claiming the forfeit…');
          await chain.claimForfeit(id).catch(() => {});
        } else if (reports === 0 && now > e2.deadline) {
          status('Nobody reported — expiring the match for a refund…');
          await chain.expireMatch(id).catch(() => {});
        } else if (reports === 1) {
          const left = Math.max(0, Math.ceil(e2.firstReportAt + chain.FORFEIT_WINDOW - now));
          status(`Waiting for your opponent to confirm… if they left, you win by forfeit in ${left}s`);
        }
      }
      if (Date.now() - t0 > 15 * 60e3) throw new Error('Timed out waiting for the opponent');
      await sleep(2000);
    }
  }

  // 3. back on Solana with a final status → settle (anyone may call it)
  m = m || await chain.fetchMatch(id);
  if (!m) return closed(id, last);                      // the opponent settled first
  if (['DECIDED', 'DISPUTED', 'EXPIRED'].includes(m.statusName)) {
    status(m.statusName === 'DECIDED' ? 'Paying out the pot…' : 'Refunding both stakes…');
    let settleSig = null;
    try { settleSig = await chain.settle(id, m); }
    catch (e) {                                            // opponent settled first: use their tx
      if (await chain.fetchMatch(id)) throw e;
      const sigs = await chain.base.getSignaturesForAddress(chain.matchPdas(id).vault, { limit: 1 }).catch(() => []);
      settleSig = sigs[0] && sigs[0].signature;
    }
    return { status: m.statusName, settleSig, match: m };
  }
  return { status: m.statusName, match: m };
}
