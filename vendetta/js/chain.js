// Solana + MagicBlock client for the browser: wallet connection and the VENDETTA escrow.
// No bundler: web3.js comes from jsdelivr as an ES module. Instructions are built by hand
// from the program IDL (onchain/idl/vendetta_escrow.json) to keep the page light.
import {
  Connection, PublicKey, Transaction, TransactionInstruction, SystemProgram, LAMPORTS_PER_SOL,
} from 'https://cdn.jsdelivr.net/npm/@solana/web3.js@1.98.0/+esm';

export const CFG = {
  base: 'https://api.devnet.solana.com',
  er: 'https://devnet-eu.magicblock.app',
  validator: new PublicKey('MEUGGrYPxKk17hCr7wpT6s8dtNokZj5U2L57vjYMS8e'),
  program: new PublicKey('9YBq4y5hFYWLPG3vJXuLYkDbdAo5ziomfF7w36sd18F7'),
  delegation: new PublicKey('DELeGGvXpWV2fqJUhqcF5ZSYMS4JTLjteaAMARRSaeSh'),
  magicProgram: new PublicKey('Magic11111111111111111111111111111111111111'),
  magicContext: new PublicKey('MagicContext1111111111111111111111111111111'),
  memo: new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr'),
  cluster: 'devnet',
};
export const base = new Connection(CFG.base, 'confirmed');
export const er = new Connection(CFG.er, 'confirmed');
export { LAMPORTS_PER_SOL };

const DISC = {
  create_match: [107, 2, 184, 145, 70, 142, 17, 165], join_match: [244, 8, 47, 130, 192, 59, 179, 44],
  cancel_match: [142, 136, 247, 45, 92, 112, 180, 83], delegate_match: [30, 116, 9, 69, 147, 61, 133, 238],
  report_result: [195, 187, 161, 107, 75, 154, 102, 183], expire_match: [147, 238, 215, 217, 165, 172, 145, 23],
  settle: [175, 42, 185, 87, 144, 131, 102, 212], claim_forfeit: [42, 69, 137, 86, 190, 158, 173, 17], Match: [236, 63, 169, 38, 15, 56, 196, 162],
};
export const STATUS = ['OPEN', 'LOCKED', 'DECIDED', 'DISPUTED', 'EXPIRED'];

// ---------------- wallet ----------------
function provider() {
  return (window.phantom && window.phantom.solana) || window.solflare || window.backpack || (window.solana && window.solana.isPhantom ? window.solana : window.solana) || null;
}
let wallet = null;
export function walletKey() { return wallet && wallet.publicKey ? new PublicKey(wallet.publicKey.toString()) : null; }

/** Connect the injected wallet. silent=true only reconnects a wallet the user already approved. */
export async function connect(silent = false) {
  const p = provider();
  if (!p) { const e = new Error('No Solana wallet found'); e.kind = 'nowallet'; throw e; }
  try { await p.connect(silent ? { onlyIfTrusted: true } : undefined); }
  catch (e) { e.kind = silent ? 'silent' : 'rejected'; throw e; }
  wallet = p; localStorage.setItem('vd.wallet', p.publicKey.toString());
  return walletKey();
}
export async function balance(pk = walletKey()) { return pk ? (await base.getBalance(pk)) / LAMPORTS_PER_SOL : 0; }
export const short = pk => { const s = pk.toString(); return s.slice(0, 4) + '…' + s.slice(-4); };

/** Map any error to one of the UI's VD.error keys. */
export function errKind(e) {
  if (!e) return 'failed';
  if (e.kind) return e.kind === 'silent' ? 'nowallet' : e.kind;
  const m = String(e.message || e) + ' ' + JSON.stringify(e.logs || '');
  if (e.code === 4001 || /reject|declin|cancel/i.test(m)) return 'rejected';
  if (/insufficient|0x1\b|Attempt to debit/i.test(m)) return 'funds';
  return 'failed';
}

// ---------------- accounts ----------------
const le64 = n => { const b = new Uint8Array(8); new DataView(b.buffer).setBigUint64(0, BigInt(n), true); return b; };
const enc = s => new TextEncoder().encode(s);
export const pda = (seeds, prog = CFG.program) => PublicKey.findProgramAddressSync(seeds, prog)[0];
export function matchPdas(id) {
  const game = pda([enc('match'), le64(id)]);
  return { game, vault: pda([enc('vault'), le64(id)]) };
}
/** 5-character room code (A–Z, 2–9) → numeric match id. */
export function codeToId(code) {
  let n = 0n; for (const ch of code.toUpperCase()) n = n * 36n + BigInt(parseInt(ch, 36));
  return n + 7_000_000_000n;   // offset keeps room ids away from test ids
}

function decodeMatch(data) {
  const d = data instanceof Uint8Array ? data : new Uint8Array(data);
  for (let i = 0; i < 8; i++) if (d[i] !== DISC.Match[i]) return null;
  const v = new DataView(d.buffer, d.byteOffset); let o = 8;
  const u64 = () => { const x = v.getBigUint64(o, true); o += 8; return x; };
  const i64 = () => { const x = v.getBigInt64(o, true); o += 8; return x; };
  const pk = () => { const x = new PublicKey(d.slice(o, o + 32)); o += 32; return x; };
  const u8 = () => d[o++];
  const m = { id: u64(), playerA: pk(), playerB: pk(), stake: Number(u64()), status: u8(), reportA: u8(), reportB: u8(), winner: u8(), createdAt: Number(i64()), deadline: Number(i64()) };
  o += 2; m.firstReportAt = Number(i64());   // skip bump + vault_bump
  m.statusName = STATUS[m.status]; m.stakeSol = m.stake / LAMPORTS_PER_SOL;
  m.joined = !m.playerB.equals(PublicKey.default);
  return m;
}
/** Read a match from Solana (or the ER with conn=er). Returns null if it doesn't exist. */
export async function fetchMatch(id, conn = base) {
  const info = await conn.getAccountInfo(matchPdas(id).game);
  if (!info) return null;
  const m = info.owner.equals(CFG.program) ? decodeMatch(info.data) : null;
  if (m) m.delegated = false;
  else if (info.owner.equals(CFG.delegation)) return { delegated: true };
  return m;
}

// ---------------- transactions ----------------
const ix = (name, keys, args = []) => new TransactionInstruction({
  programId: CFG.program,
  keys: keys.map(([pubkey, isSigner, isWritable]) => ({ pubkey, isSigner: !!isSigner, isWritable: !!isWritable })),
  data: Uint8Array.from([...DISC[name], ...args.flatMap(a => [...a])]),
});
const memoIx = (text, signer) => new TransactionInstruction({ programId: CFG.memo, keys: [{ pubkey: signer, isSigner: true, isWritable: false }], data: enc(text) });

/** Sign with the wallet, send, and confirm by polling (no websocket needed). */
export async function sendTx(conn, instructions) {
  const me = walletKey(); if (!me) { const e = new Error('wallet'); e.kind = 'nowallet'; throw e; }
  const tx = new Transaction().add(...instructions);
  tx.feePayer = me; tx.recentBlockhash = (await conn.getLatestBlockhash('confirmed')).blockhash;
  const signed = await wallet.signTransaction(tx);
  const sig = await conn.sendRawTransaction(signed.serialize(), { skipPreflight: conn === er });
  for (let i = 0; i < 90; i++) {
    const st = (await conn.getSignatureStatuses([sig])).value[0];
    if (st && st.err) { const e = new Error('Transaction failed: ' + JSON.stringify(st.err)); e.sig = sig; throw e; }
    if (st && /confirmed|finalized/.test(st.confirmationStatus || '')) return sig;
    await new Promise(r => setTimeout(r, 700));
  }
  const e = new Error('Not confirmed in time'); e.sig = sig; throw e;
}

const sys = SystemProgram.programId;

/** Host: open the match for a room code and lock the stake. The memo records the fighter. */
export function createMatch(id, stakeSol, fighter) {
  const me = walletKey(), { game, vault } = matchPdas(id);
  const lamports = Math.round(stakeSol * LAMPORTS_PER_SOL);
  return sendTx(base, [ix('create_match', [[me, 1, 1], [game, 0, 1], [vault, 0, 1], [sys, 0, 0]], [le64(id), le64(lamports)]), memoIx(`vendetta:${id}:A:${fighter}`, me)]);
}
/** Guest: join with the same stake. */
export function joinMatch(id, fighter) {
  const me = walletKey(), { game, vault } = matchPdas(id);
  return sendTx(base, [ix('join_match', [[me, 1, 1], [game, 0, 1], [vault, 0, 1], [sys, 0, 0]]), memoIx(`vendetta:${id}:B:${fighter}`, me)]);
}
export function cancelMatch(id) {
  const me = walletKey(), { game, vault } = matchPdas(id);
  return sendTx(base, [ix('cancel_match', [[me, 1, 1], [game, 0, 1], [vault, 0, 1]])]);
}
/** Hand the locked match to the MagicBlock ER validator. */
export function delegateMatch(id) {
  const me = walletKey(), { game } = matchPdas(id);
  const buffer = pda([enc('buffer'), game.toBytes()], CFG.program);
  const record = pda([enc('delegation'), game.toBytes()], CFG.delegation);
  const meta = pda([enc('delegation-metadata'), game.toBytes()], CFG.delegation);
  return sendTx(base, [ix('delegate_match', [[me, 1, 0], [buffer, 0, 1], [record, 0, 1], [meta, 0, 1], [game, 0, 1], [CFG.program, 0, 0], [CFG.delegation, 0, 0], [sys, 0, 0], [CFG.validator, 0, 0]], [le64(id)])]);
}
/** On the ER (zero fee): report the winner, 1 = host (A), 2 = guest (B). */
export function reportResult(id, winner) {
  const me = walletKey(), { game } = matchPdas(id);
  return sendTx(er, [ix('report_result', [[me, 1, 1], [game, 0, 1], [CFG.magicProgram, 0, 0], [CFG.magicContext, 0, 1]], [[winner]])]);
}
export function expireMatch(id) {
  const me = walletKey(), { game } = matchPdas(id);
  return sendTx(er, [ix('expire_match', [[me, 1, 1], [game, 0, 1], [CFG.magicProgram, 0, 0], [CFG.magicContext, 0, 1]])]);
}
/** On the ER: the opponent left (one report, silent past the forfeit window). Anyone may call. */
export function claimForfeit(id) {
  const me = walletKey(), { game } = matchPdas(id);
  return sendTx(er, [ix('claim_forfeit', [[me, 1, 1], [game, 0, 1], [CFG.magicProgram, 0, 0], [CFG.magicContext, 0, 1]])]);
}
export const FORFEIT_WINDOW = 180;   // seconds; must match the program
export function settle(id, m) {
  const { game, vault } = matchPdas(id);
  return sendTx(base, [ix('settle', [[m.playerA, 0, 1], [m.playerB, 0, 1], [game, 0, 1], [vault, 0, 1]])]);
}

/** Fighter each side picked, read back from the create/join memos. */
export async function fighters(id) {
  const out = {};
  const sigs = await base.getSignaturesForAddress(matchPdas(id).game, { limit: 20 });
  for (const s of sigs) {
    const m = (s.memo || '').match(/vendetta:(\d+):([AB]):([A-Z]+)/);
    if (m && m[1] === String(id) && !out[m[2]]) out[m[2]] = m[3];
  }
  return out;
}

export const explorer = sig => `https://explorer.solana.com/tx/${sig}?cluster=${CFG.cluster}`;
