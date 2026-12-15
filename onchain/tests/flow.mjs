// End-to-end flow against a base RPC + an Ephemeral Rollup RPC.
// Local:  BASE=http://localhost:8899 ER=http://localhost:7799 VALIDATOR=mAGicPQYBMvcYveUZA5F5UNNwyHvfYh5xkLS2Fr1mev node tests/flow.mjs
// Covers: win payout, disputed refund, cancel before join.
import anchor from '@coral-xyz/anchor';
import { Connection, Keypair, LAMPORTS_PER_SOL, PublicKey, SystemProgram, Transaction } from '@solana/web3.js';
import fs from 'fs'; import os from 'os';

const BASE = process.env.BASE || 'http://localhost:8899';
const ER = process.env.ER || 'http://localhost:7799';
const VALIDATOR = new PublicKey(process.env.VALIDATOR || 'mAGicPQYBMvcYveUZA5F5UNNwyHvfYh5xkLS2Fr1mev');
const idl = JSON.parse(fs.readFileSync(new URL('../idl/vendetta_escrow.json', import.meta.url)));
const PID = new PublicKey(idl.address);
const DELEGATION = new PublicKey('DELeGGvXpWV2fqJUhqcF5ZSYMS4JTLjteaAMARRSaeSh');
const A = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(os.homedir() + '/.config/solana/id.json'))));
const B = Keypair.generate();
const base = new Connection(BASE, 'confirmed'), er = new Connection(ER, 'confirmed');
const prog = c => new anchor.Program(idl, new anchor.AnchorProvider(c, new anchor.Wallet(A), { commitment: 'confirmed', skipPreflight: true }));
const pb = prog(base), pe = prog(er);
const STAKE = new anchor.BN((+process.env.STAKE_SOL || 0.02) * LAMPORTS_PER_SOL);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const pdas = id => { const le = new anchor.BN(id).toArrayLike(Buffer, 'le', 8); return {
  game: PublicKey.findProgramAddressSync([Buffer.from('match'), le], PID)[0],
  vault: PublicKey.findProgramAddressSync([Buffer.from('vault'), le], PID)[0] }; };
const bal = k => base.getBalance(k);
const ok = (c, m) => { if (!c) { console.error('FAIL', m); process.exit(1); } console.log('  ok', m); };

async function until(fn, what, ms = 60000) { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return; await sleep(500); } throw new Error('timeout: ' + what); }

// Send + confirm by polling (no websocket: works behind HTTP proxies and in browsers alike).
async function sendTx(conn, tx, signers) {
  tx.feePayer = signers[0].publicKey;
  tx.recentBlockhash = (await conn.getLatestBlockhash('confirmed')).blockhash;
  tx.sign(...signers);
  const sig = await conn.sendRawTransaction(tx.serialize(), { skipPreflight: true });
  for (let i = 0; i < 120; i++) {
    const st = (await conn.getSignatureStatuses([sig])).value[0];
    if (st && st.err) throw new Error(`tx ${sig} failed: ${JSON.stringify(st.err)}\n` + ((await conn.getTransaction(sig, { maxSupportedTransactionVersion: 0, commitment: 'confirmed' }))?.meta?.logMessages || []).join('\n'));
    if (st && (st.confirmationStatus === 'confirmed' || st.confirmationStatus === 'finalized')) return sig;
    await sleep(500);
  }
  throw new Error('not confirmed: ' + sig);
}
async function send(p, ix, signers) { return sendTx(p.provider.connection, await ix.transaction(), signers); }

async function fightOnER(id, ra, rb) {
  const { game, vault } = pdas(id);
  await send(pb, pb.methods.createMatch(new anchor.BN(id), STAKE).accountsPartial({ player: A.publicKey, game, vault }), [A]);
  await send(pb, pb.methods.joinMatch().accountsPartial({ player: B.publicKey, game, vault }), [B]);
  ok((await bal(vault)) >= 2 * STAKE.toNumber(), 'both stakes locked in vault');
  await send(pb, pb.methods.delegateMatch(new anchor.BN(id)).accountsPartial({ payer: A.publicKey, game })
    .remainingAccounts([{ pubkey: VALIDATOR, isSigner: false, isWritable: false }]), [A]);
  ok((await base.getAccountInfo(game)).owner.equals(DELEGATION), 'match delegated (owner = delegation program)');
  await until(async () => { try { await pe.account.match.fetch(game); return true; } catch { return false; } }, 'ER clone');
  const t0 = Date.now();
  await send(pe, pe.methods.reportResult(ra).accountsPartial({ payer: A.publicKey, game }), [A]);
  await send(pe, pe.methods.reportResult(rb).accountsPartial({ payer: B.publicKey, game }), [B]);
  console.log(`  both reports on ER in ${Date.now() - t0} ms`);
  await until(async () => { const i = await base.getAccountInfo(game); return i && i.owner.equals(PID); }, 'undelegation back to base');
  const m = await pb.account.match.fetch(game);
  return { game, vault, m };
}

async function main() {
  // fund B on base (ER clones it on first use)
  await sendTx(base, new Transaction().add(SystemProgram.transfer({ fromPubkey: A.publicKey, toPubkey: B.publicKey, lamports: 0.15 * LAMPORTS_PER_SOL })), [A]);
  const id0 = Date.now() % 1e9;

  console.log('1) B wins, both agree → B paid the pot');
  { const { game, vault, m } = await fightOnER(id0, 2, 2);
    ok(m.status === 2 && m.winner === 2, 'status Decided, winner = B');
    const b0 = await bal(B.publicKey);
    await send(pb, pb.methods.settle().accountsPartial({ playerA: A.publicKey, playerB: B.publicKey, game, vault }), [A]);
    ok((await bal(B.publicKey)) - b0 === 2 * STAKE.toNumber(), 'B received exactly 2x stake');
    ok(!(await base.getAccountInfo(vault)), 'vault closed'); }

  console.log('2) reports disagree → both refunded');
  { const { game, vault, m } = await fightOnER(id0 + 1, 1, 2);
    ok(m.status === 3, 'status Disputed');
    const a0 = await bal(A.publicKey), b0 = await bal(B.publicKey);
    await send(pb, pb.methods.settle().accountsPartial({ playerA: A.publicKey, playerB: B.publicKey, game, vault }), [B]);
    ok((await bal(B.publicKey)) - b0 === STAKE.toNumber() - 5000, 'B refunded stake (minus its tx fee)');
    ok((await bal(A.publicKey)) - a0 > STAKE.toNumber(), 'A refunded stake + rent'); }

  if (process.env.FORFEIT) {
    console.log('4) B leaves mid-fight → A claims the forfeit after the window');
    const id = id0 + 3, { game, vault } = pdas(id);
    await send(pb, pb.methods.createMatch(new anchor.BN(id), STAKE).accountsPartial({ player: A.publicKey, game, vault }), [A]);
    await send(pb, pb.methods.joinMatch().accountsPartial({ player: B.publicKey, game, vault }), [B]);
    await send(pb, pb.methods.delegateMatch(new anchor.BN(id)).accountsPartial({ payer: A.publicKey, game }).remainingAccounts([{ pubkey: VALIDATOR, isSigner: false, isWritable: false }]), [A]);
    await until(async () => { try { await pe.account.match.fetch(game); return true; } catch { return false; } }, 'ER clone');
    await send(pe, pe.methods.reportResult(1).accountsPartial({ payer: A.publicKey, game }), [A]);
    let early = false; try { await send(pe, pe.methods.claimForfeit().accountsPartial({ payer: A.publicKey, game }), [A]); } catch { early = true; }
    ok(early, 'forfeit refused before the window ends');
    let exp = false; try { await send(pe, pe.methods.expireMatch().accountsPartial({ payer: A.publicKey, game }), [A]); } catch { exp = true; }
    ok(exp, 'expire (refund) refused once one player has reported');
    console.log('  waiting out the 3-minute forfeit window…'); await sleep(185000);
    await send(pe, pe.methods.claimForfeit().accountsPartial({ payer: A.publicKey, game }), [A]);
    await until(async () => { const i = await base.getAccountInfo(game); return i && i.owner.equals(PID); }, 'undelegation');
    const m = await pb.account.match.fetch(game); ok(m.status === 2 && m.winner === 1, 'Decided by forfeit, winner = A');
    const a0 = await bal(A.publicKey);
    await send(pb, pb.methods.settle().accountsPartial({ playerA: A.publicKey, playerB: B.publicKey, game, vault }), [B]);
    ok((await bal(A.publicKey)) - a0 >= 2 * STAKE.toNumber(), 'A received the whole pot; B lost their stake');
  }

  console.log('3) cancel before anyone joins');
  { const { game, vault } = pdas(id0 + 2);
    await send(pb, pb.methods.createMatch(new anchor.BN(id0 + 2), STAKE).accountsPartial({ player: A.publicKey, game, vault }), [A]);
    let threw = false; try { await send(pb, pb.methods.settle().accountsPartial({ playerA: A.publicKey, playerB: B.publicKey, game, vault }), [B]); } catch { threw = true; }
    ok(threw, 'settle refused on an open match');
    await send(pb, pb.methods.cancelMatch().accountsPartial({ playerA: A.publicKey, game, vault }), [A]);
    ok(!(await base.getAccountInfo(game)), 'match closed, stake returned'); }
  console.log('ALL PASSED');
}
main().catch(e => { console.error(e.logs || e); process.exit(1); });
