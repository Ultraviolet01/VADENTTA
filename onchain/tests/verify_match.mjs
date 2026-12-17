// Independent check of a staked AI fight: counts the move transactions the MagicBlock rollup
// recorded for a match and lists the Solana (devnet) transactions around it.
//   node tests/verify_match.mjs 1797485541084897
// Uses only public RPC endpoints and no keys.
const MATCH = BigInt(process.argv[2] || '1797485541084897');
const PROGRAM = '9YBq4y5hFYWLPG3vJXuLYkDbdAo5ziomfF7w36sd18F7';
const BASE = 'https://api.devnet.solana.com', ER = 'https://devnet-eu.magicblock.app';
const LOG_MOVE = [194, 106, 64, 200, 245, 17, 106, 200];   // Anchor discriminator of log_move
const KINDS = ['ATTACK', 'HIT', 'BLOCK', 'POWER', 'HEAL'];
import { PublicKey } from '@solana/web3.js';

const rpc = async (url, method, params) => {
  const r = await (await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) })).json();
  if (r.error) throw new Error(method + ': ' + r.error.message); return r.result;
};
const idb = Buffer.alloc(8); idb.writeBigUInt64LE(MATCH);
const [game] = PublicKey.findProgramAddressSync([Buffer.from('match'), idb], new PublicKey(PROGRAM));
console.log('match', String(MATCH), 'account', game.toBase58());

let sigs = [], before;
for (;;) { const s = await rpc(ER, 'getSignaturesForAddress', [game.toBase58(), { before, limit: 1000 }]); if (!s.length) break; sigs = sigs.concat(s); before = s[s.length - 1].signature; }
const counts = {}, payers = new Set(); let moves = 0, ok = 0, other = 0;
for (let i = 0; i < sigs.length; i += 20) {
  const txs = await Promise.all(sigs.slice(i, i + 20).map(s => rpc(ER, 'getTransaction', [s.signature, { maxSupportedTransactionVersion: 1, encoding: 'base64' }])));
  txs.forEach((t, j) => {
    if (!sigs[i + j].err) ok++;
    const raw = Buffer.from(t.transaction[0], 'base64');
    const hit = findMove(raw);
    if (hit) { moves++; counts[KINDS[hit.kind] ?? hit.kind] = (counts[KINDS[hit.kind] ?? hit.kind] || 0) + 1; }
    else other++;
  });
}
function findMove(raw) {   // locate the log_move discriminator inside the serialized transaction
  for (let o = 0; o + 11 <= raw.length; o++) if (LOG_MOVE.every((b, k) => raw[o + k] === b)) return { actor: raw[o + 8], kind: raw[o + 9], value: raw[o + 10] };
  return null;
}
console.log(`rollup transactions: ${sigs.length} (${ok} succeeded)`);
console.log(`  log_move (one per game event): ${moves}`, counts);
console.log(`  other (rollup housekeeping, e.g. delegation lamport patches): ${other}`);
const base = await rpc(BASE, 'getSignaturesForAddress', [game.toBase58(), { limit: 20 }]);
console.log('Solana devnet transactions on this match account:');
for (const s of base) console.log('  ', s.signature);
