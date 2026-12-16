// End-to-end test of a staked AI match on devnet + the MagicBlock EU rollup:
// create_ai_match + delegate (one tx) -> live log_move stream on the rollup -> the program
// decides the winner and commits back to Solana -> the referee settles.
// Usage: REFEREE_KEY_FILE=referee.json REFEREE_JS=/path/to/api/referee.js node tests/ai_flow.mjs
import { Connection, PublicKey, Keypair, Transaction, TransactionInstruction, SystemProgram, sendAndConfirmTransaction } from '@solana/web3.js';
import fs from 'fs';
const base = new Connection(process.env.BASE || 'https://api.devnet.solana.com', 'confirmed');
const er = new Connection(process.env.ER || 'https://devnet-eu.magicblock.app', 'confirmed');
const P = new PublicKey('9YBq4y5hFYWLPG3vJXuLYkDbdAo5ziomfF7w36sd18F7'), DEL = new PublicKey('DELeGGvXpWV2fqJUhqcF5ZSYMS4JTLjteaAMARRSaeSh');
const VAL = new PublicKey(process.env.VALIDATOR || 'MEUGGrYPxKk17hCr7wpT6s8dtNokZj5U2L57vjYMS8e');
const MP = new PublicKey('Magic11111111111111111111111111111111111111'), MC = new PublicKey('MagicContext1111111111111111111111111111111');
const admin = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(process.env.HOME + '/.config/solana/id.json'))));
const le64 = n => { const b = Buffer.alloc(8); b.writeBigUInt64LE(BigInt(n)); return b; };
const pda = (s, p = P) => PublicKey.findProgramAddressSync(s, p)[0];
const K = (pubkey, s, w) => ({ pubkey, isSigner: !!s, isWritable: !!w });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const house = pda([Buffer.from('house')]);

async function run(stakeSol, playerWins, quick = false) {
  const player = Keypair.generate(), sess = Keypair.generate(), id = BigInt(Date.now()) * 1000n + 7n;
  await sendAndConfirmTransaction(base, new Transaction().add(SystemProgram.transfer({ fromPubkey: admin.publicKey, toPubkey: player.publicKey, lamports: Math.round((stakeSol + .05) * 1e9) })), [admin]);
  const game = pda([Buffer.from('match'), le64(id)]), vault = pda([Buffer.from('vault'), le64(id)]);
  const buffer = pda([Buffer.from('buffer'), game.toBytes()]), rec = pda([Buffer.from('delegation'), game.toBytes()], DEL), meta = pda([Buffer.from('delegation-metadata'), game.toBytes()], DEL);
  const h0 = await base.getBalance(house), p0 = await base.getBalance(player.publicKey);
  const t = new Transaction().add(
    new TransactionInstruction({ programId: P, keys: [K(player.publicKey, 1, 1), K(house, 0, 1), K(game, 0, 1), K(vault, 0, 1), K(SystemProgram.programId)], data: Buffer.from([170, 120, 124, 88, 236, 220, 206, 82, ...le64(id), ...le64(Math.round(stakeSol * 1e9)), ...sess.publicKey.toBytes()]) }),
    SystemProgram.transfer({ fromPubkey: player.publicKey, toPubkey: sess.publicKey, lamports: 2e6 }),
    new TransactionInstruction({ programId: P, keys: [K(player.publicKey, 1, 0), K(buffer, 0, 1), K(rec, 0, 1), K(meta, 0, 1), K(game, 0, 1), K(P), K(DEL), K(SystemProgram.programId), K(VAL)], data: Buffer.from([30, 116, 9, 69, 147, 61, 133, 238, ...le64(id)]) }));
  console.log(`\n== stake ${stakeSol} SOL, player ${playerWins ? 'wins' : 'loses'}${quick ? ' (suspiciously fast)' : ''}`);
  console.log('create+delegate', await sendAndConfirmTransaction(base, t, [player]));
  for (let i = 0; i < 30 && !(await er.getAccountInfo(game)); i++) await sleep(1000);
  const W = playerWins ? 1 : 2, L = 3 - W, moves = [];
  for (let r = 0; r < 2; r++) {
    if (!quick) { for (let i = 0; i < 6; i++) moves.push([W, 0, 0], [L, 0, 0]); moves.push([L, 1, 12], [W, 3, 2], [L, 2, 0], [L, 1, 9]); }
    for (let i = 0; i < 5; i++) moves.push([W, 1, 20]);
  }
  let bh = (await er.getLatestBlockhash()).blockhash; const t0 = Date.now(); let seq = 0;
  for (const [a, k, v] of moves) {
    const tx = new Transaction().add(new TransactionInstruction({ programId: P, keys: [K(sess.publicKey, 1, 1), K(game, 0, 1), K(MP), K(MC, 0, 1)], data: Buffer.from([194, 106, 64, 200, 245, 17, 106, 200, a, k, v, ...(b => (b.writeUInt32LE(seq++), b))(Buffer.alloc(4))]) }));
    tx.feePayer = sess.publicKey; tx.recentBlockhash = bh; tx.sign(sess);
    await er.sendRawTransaction(tx.serialize(), { skipPreflight: true });
    await sleep(quick ? 50 : 600);
  }
  console.log(`${moves.length} moves streamed to the rollup in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  let info; for (let i = 0; i < 60; i++) { info = await base.getAccountInfo(game); if (info && info.owner.equals(P)) break; await sleep(1000); }
  console.log('decided on the rollup and back on Solana:', !!(info && info.owner.equals(P)));
  const ref = await import(process.env.REFEREE_JS);
  process.env.REFEREE_KEY = fs.readFileSync(process.env.REFEREE_KEY_FILE, 'utf8');
  let out; await ref.default({ method: 'POST', body: { id: String(id) } }, { status(c) { this.c = c; return this; }, setHeader() {}, json(j) { out = [this.c, j]; }, end() {} });
  console.log('referee:', JSON.stringify(out));
  const p1 = await base.getBalance(player.publicKey), h1 = await base.getBalance(house);
  console.log(`player ${((p1 - p0) / 1e9).toFixed(4)} SOL net (after staking), house ${((h1 - h0) / 1e9 >= 0 ? '+' : '')}${((h1 - h0) / 1e9).toFixed(4)} SOL`);
}
await run(1, true);
await run(0.1, false);
await run(0.1, true, true);
