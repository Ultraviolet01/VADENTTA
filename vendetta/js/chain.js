// Solana + MagicBlock client for the browser: wallet connection and the VENDETTA escrow.
// No bundler: web3.js comes from jsdelivr as an ES module. Instructions are built by hand
// from the program IDL (onchain/idl/vendetta_escrow.json) to keep the page light.
import {
  Connection, PublicKey, Transaction, TransactionInstruction, SystemProgram, LAMPORTS_PER_SOL, Keypair,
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
  referee: '/api/referee',   // Vercel function that signs AI-match results
};
export const base = new Connection(CFG.base, 'confirmed');
export const er = new Connection(CFG.er, 'confirmed');
export { LAMPORTS_PER_SOL };

const DISC = {
  create_match: [107, 2, 184, 145, 70, 142, 17, 165], join_match: [244, 8, 47, 130, 192, 59, 179, 44],
  cancel_match: [142, 136, 247, 45, 92, 112, 180, 83], delegate_match: [30, 116, 9, 69, 147, 61, 133, 238],
  report_result: [195, 187, 161, 107, 75, 154, 102, 183], expire_match: [147, 238, 215, 217, 165, 172, 145, 23],
  settle: [175, 42, 185, 87, 144, 131, 102, 212], claim_forfeit: [42, 69, 137, 86, 190, 158, 173, 17], claim_silence: [110, 242, 67, 137, 228, 77, 29, 91], Match: [236, 63, 169, 38, 15, 56, 196, 162],
  log_move: [194, 106, 64, 200, 245, 17, 106, 200], sync: [4, 219, 40, 164, 21, 157, 189, 88], create_ai_match: [170, 120, 124, 88, 236, 220, 206, 82], settle_ai: [88, 126, 47, 27, 250, 116, 237, 249],
};
export const AI_MAX = 1;   // SOL, must match the program's AI_MAX_STAKE
export const MV = { ATTACK: 0, HIT: 1, BLOCK: 2, POWER: 3, HEAL: 4 };
export const STATUS = ['OPEN', 'LOCKED', 'DECIDED', 'DISPUTED', 'EXPIRED'];

// ---------------- wallet ----------------
function provider(w = window) {
  const p = (w.phantom && w.phantom.solana) || w.solflare || w.backpack || (w.solana && w.solana.isPhantom ? w.solana : w.solana) || null;
  if (p) return p;
  // Running inside play.html: the wallet extension injects into the top page, which is same-origin.
  try { if (w.parent && w.parent !== w) return provider(w.parent); } catch (e) {}
  return null;
}
let wallet = null;
export function walletKey() { return wallet && wallet.publicKey ? new PublicKey(wallet.publicKey.toString()) : null; }

/** Connect the injected wallet. silent=true only reconnects a wallet the user already approved. */
export async function connect(silent = false) {
  const p = provider();
  if (!p) { const e = new Error('No Solana wallet found'); e.kind = 'nowallet'; throw e; }
  // After the player chose DISCONNECT, don't silently reconnect until they connect again.
  if (silent && localStorage.getItem('vd.noauto') === '1') { const e = new Error('disconnected'); e.kind = 'silent'; throw e; }
  try { await p.connect(silent ? { onlyIfTrusted: true } : undefined); }
  catch (e) { e.kind = silent ? 'silent' : 'rejected'; throw e; }
  wallet = p; localStorage.setItem('vd.wallet', p.publicKey.toString()); localStorage.removeItem('vd.noauto');
  return walletKey();
}
/** Disconnect the wallet from this site (and stop auto-reconnecting). */
export async function disconnect() {
  const p = wallet || provider();
  wallet = null; localStorage.removeItem('vd.wallet'); localStorage.setItem('vd.noauto', '1');
  try { p && p.disconnect && await p.disconnect(); } catch (e) {}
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
const le32 = n => { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, n >>> 0, true); return b; };
const le64 = n => { const b = new Uint8Array(8); new DataView(b.buffer).setBigUint64(0, BigInt(n), true); return b; };
const enc = s => new TextEncoder().encode(s);
export const pda = (seeds, prog = CFG.program) => PublicKey.findProgramAddressSync(seeds, prog)[0];
export function matchPdas(id) {
  const game = pda([enc('match'), le64(id)]);
  return { game, vault: pda([enc('vault'), le64(id)]) };
}
// ---------------- public matchmaking ----------------
// Public matches are ordinary escrow matches whose code starts with '0' (friend room codes
// never contain 0). The open ones on-chain ARE the queue: find one at your stake and join it.
const QC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const newPublicCode = () => '0' + Array.from({ length: 4 }, () => QC[Math.random() * QC.length | 0]).join('');
const PUB_LO = codeToId('00000'), PUB_HI = codeToId('0ZZZZ');
export const idToCode = id => { let n = BigInt(id) - 7_000_000_000n, s = ''; for (let i = 0; i < 5; i++) { s = (n % 36n).toString(36).toUpperCase() + s; n /= 36n; } return s; };
/** Open public matches at this stake, oldest first (excluding mine). */
// stakeSol: exact stake, or null for every stake (then filter/sort by the caller)
export async function openPublicMatches(stakeSol, exclude = null) {
  const filters = [{ memcmp: { offset: 0, bytes: bs58(DISC.Match) } }, { memcmp: { offset: 88, bytes: bs58([0]) } }];   // status OPEN
  if (stakeSol != null) filters.push({ memcmp: { offset: 80, bytes: bs58(le64(BigInt(Math.round(stakeSol * LAMPORTS_PER_SOL)))) } });
  const list = await base.getProgramAccounts(CFG.program, { commitment: 'confirmed', filters });
  const now = Date.now() / 1000;
  return list.map(a => decodeMatch(a.account.data)).filter(m => m && m.id >= PUB_LO && m.id <= PUB_HI && m.deadline > now + 60
    && !(exclude && m.playerA.equals(exclude))).sort((a, b) => a.createdAt - b.createdAt);
}
/** Open public matches you can join with at most maxSol: your exact stake first, then the
 *  closest lower stakes; oldest first within a stake. */
export async function joinablePublicMatches(maxSol, exclude = null) {
  const all = await openPublicMatches(null, exclude);
  return all.filter(m => m.stakeSol <= maxSol + 1e-9).sort((a, b) => b.stakeSol - a.stakeSol || a.createdAt - b.createdAt);
}
function bs58(bytes) {
  const A = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'; let n = 0n;
  for (const b of bytes) n = n * 256n + BigInt(b);
  let s = ''; while (n > 0n) { s = A[Number(n % 58n)] + s; n /= 58n; }
  for (const b of bytes) { if (b === 0) s = '1' + s; else break; }
  return s;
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
  if (d.length >= o + 1 + 64 + 4 + 4 + 8 + 8 + 8) {   // v3 live fight fields
    m.mode = u8(); m.sessionA = pk(); m.sessionB = pk();
    m.hpA = u8(); m.hpB = u8(); m.roundsA = u8(); m.roundsB = u8();
    m.movesA = v.getUint16(o, true); m.movesB = v.getUint16(o + 2, true); o += 4;
    m.dmgA = v.getUint32(o, true); m.dmgB = v.getUint32(o + 4, true); o += 8;
    m.decidedAt = Number(i64());
  }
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

/** Same as sendTx but signed by the match's session key (a throwaway key funded when the stake was locked):
 *  no wallet pop-up. Returns null if the session key can't pay, so callers fall back to the wallet. */
async function sendTxSession(conn, id, instructions, minLamports) {
  const kp = session(id);
  if ((await base.getBalance(kp.publicKey).catch(() => 0)) < minLamports) return null;
  const tx = new Transaction().add(...instructions);
  tx.feePayer = kp.publicKey; tx.recentBlockhash = (await conn.getLatestBlockhash('confirmed')).blockhash;
  tx.sign(kp);
  const sig = await conn.sendRawTransaction(tx.serialize(), { skipPreflight: conn === er });
  for (let i = 0; i < 90; i++) {
    const st = (await conn.getSignatureStatuses([sig])).value[0];
    if (st && st.err) { const e = new Error('Transaction failed: ' + JSON.stringify(st.err)); e.sig = sig; throw e; }
    if (st && /confirmed|finalized/.test(st.confirmationStatus || '')) return sig;
    await new Promise(r => setTimeout(r, 700));
  }
  const e = new Error('Not confirmed in time'); e.sig = sig; throw e;
}

const sys = SystemProgram.programId;

// ---------------- session keys ----------------
const SESSION_FUND = 2_000_000;   // AI matches: 0.002 SOL so the rollup sees the session key as a real account
const SESSION_FUND_PVP = 9_000_000;   // duels: also pays for handing the match to the rollup and the final payout (no wallet pop-ups)
const fundSession = (id, me, lamports = SESSION_FUND) => SystemProgram.transfer({ fromPubkey: me, toPubkey: session(id).publicKey, lamports });
// A throwaway key per match signs the fight's moves on the rollup (zero fee), so the
// wallet is asked once to lock the stake and never again during the fight.
export function session(id) {
  const k = 'vd.session.' + id, s = localStorage.getItem(k);
  if (s) return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(s)));
  const kp = Keypair.generate(); localStorage.setItem(k, JSON.stringify([...kp.secretKey])); return kp;
}

/** Host: open the match for a room code and lock the stake. The memo records the fighter. */
export function createMatch(id, stakeSol, fighter) {
  const me = walletKey(), { game, vault } = matchPdas(id);
  const lamports = Math.round(stakeSol * LAMPORTS_PER_SOL);
  return sendTx(base, [ix('create_match', [[me, 1, 1], [game, 0, 1], [vault, 0, 1], [sys, 0, 0]], [le64(id), le64(lamports), session(id).publicKey.toBytes()]), fundSession(id, me, SESSION_FUND_PVP), memoIx(`vendetta:${id}:A:${fighter}`, me)]);
}
/** Guest: join with the same stake. */
export function joinMatch(id, fighter) {
  const me = walletKey(), { game, vault } = matchPdas(id);
  return sendTx(base, [ix('join_match', [[me, 1, 1], [game, 0, 1], [vault, 0, 1], [sys, 0, 0]], [session(id).publicKey.toBytes()]), fundSession(id, me, SESSION_FUND_PVP), memoIx(`vendetta:${id}:B:${fighter}`, me)]);
}

// ---------------- AI matches (house-backed) ----------------
export const housePda = () => pda([enc('house')]);
export function aiMatchId() { return BigInt(Date.now()) * 1000n + BigInt(Math.floor(Math.random() * 1000)); }
/** Lock the stake + the house's half, and hand the match to the rollup: one wallet signature. */
export function createAiMatch(id, stakeSol, fighter, opp) {
  const me = walletKey(), { game, vault } = matchPdas(id);
  const lamports = Math.round(stakeSol * LAMPORTS_PER_SOL);
  return sendTx(base, [
    ix('create_ai_match', [[me, 1, 1], [housePda(), 0, 1], [game, 0, 1], [vault, 0, 1], [sys, 0, 0]], [le64(id), le64(lamports), session(id).publicKey.toBytes()]),
    fundSession(id, me),
    delegateIx(id, me),
    memoIx(`vendetta:${id}:A:${fighter}:${opp}`, me),
  ]);
}
export async function houseBalance() { return (await base.getBalance(housePda())) / LAMPORTS_PER_SOL; }
/** Ask the referee (Vercel) to check the on-chain fight and pay out. */
export async function refereeSettle(id) {
  const r = await fetch(CFG.referee, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: String(id) }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error || 'referee ' + r.status); e.referee = j; throw e; }
  return j;   // { sig, approved, outcome, reason }
}
/** Expired AI match (player left): pay it out as a loss. Anyone may send it. */
export function settleAiExpired(id, m) {
  const { game, vault } = matchPdas(id);
  return sendTx(base, [ix('settle_ai', [[m.playerA, 0, 1], [housePda(), 0, 1], [game, 0, 1], [vault, 0, 1], [CFG.program, 0, 0]], [[0]])]);
}

// ---------------- live move stream (rollup) ----------------
// Fire-and-forget, in order: each event is a tiny zero-fee rollup transaction signed by
// the session key. No confirmation wait, so the fight never stalls on the network.
let erHash = null, erHashAt = 0, moveSeq = 0;
const queue = []; let pumping = false; export const moveStats = { sent: 0, failed: 0 };
async function pump() {
  if (pumping) return; pumping = true;
  while (queue.length) {
    const tx = queue.shift();
    try {
      if (!erHash || Date.now() - erHashAt > 20000) { erHash = (await er.getLatestBlockhash('confirmed')).blockhash; erHashAt = Date.now(); }
      tx.recentBlockhash = erHash; tx.sign(tx._kp);
      await er.sendRawTransaction(tx.serialize(), { skipPreflight: true });
      moveStats.sent++;
    } catch (e) { moveStats.failed++; console.warn('[move]', e.message); }
  }
  pumping = false;
}
export function logMove(id, actor, kind, value = 0) {
  const kp = session(id), { game } = matchPdas(id);
  const tx = new Transaction().add(ix('log_move', [[kp.publicKey, 1, 1], [game, 0, 1], [CFG.magicProgram, 0, 0], [CFG.magicContext, 0, 1]], [[actor], [kind], [Math.max(0, Math.min(255, Math.round(value)))], le32(moveSeq++)]));
  tx.feePayer = kp.publicKey; tx._kp = kp; queue.push(tx); pump();
}
export const movesPending = () => queue.length + (pumping ? 1 : 0);

// ---------------- head-to-head netcode (rollup) ----------------
// Each player writes a 24-byte packet (inputs + own position, host adds HP) into its box on
// the delegated match account; the other player subscribes to the account and reads it.
// Sends are latest-wins: if one is in flight, only the newest packet waits behind it.
const SYNC_OFF = { seqA: 215, seqB: 219, boxA: 223, boxB: 247 };
let syncSeq = 1, syncBusy = false, syncNext = null; export const syncStats = { sent: 0, failed: 0, rtt: 0 };
async function syncPump(id) {
  if (syncBusy) return; syncBusy = true;
  while (syncNext) {
    const data = syncNext; syncNext = null;
    const kp = session(id), { game } = matchPdas(id);
    try {
      if (!erHash || Date.now() - erHashAt > 20000) { erHash = (await er.getLatestBlockhash('confirmed')).blockhash; erHashAt = Date.now(); }
      const tx = new Transaction().add(ix('sync', [[kp.publicKey, 1, 1], [game, 0, 1], [CFG.magicProgram, 0, 0], [CFG.magicContext, 0, 1]], [le32(syncSeq++), data]));
      tx.feePayer = kp.publicKey; tx.recentBlockhash = erHash; tx.sign(kp);
      const t0 = performance.now();
      await er.sendRawTransaction(tx.serialize(), { skipPreflight: true });
      syncStats.rtt = performance.now() - t0; syncStats.sent++;
    } catch (e) { syncStats.failed++; }
  }
  syncBusy = false;
}
export function syncSend(id, bytes24) { syncNext = bytes24; syncPump(id); }
/** Call cb(box, seq) whenever the other side's box changes. side = this player's side (1|2). */
export function syncListen(id, side, cb) {
  const { game } = matchPdas(id); let last = 0, stop = false;
  const read = d => {
    d = d instanceof Uint8Array ? d : new Uint8Array(d); if (d.length < SYNC_OFF.boxB + 24) return;
    const v = new DataView(d.buffer, d.byteOffset);
    const seq = v.getUint32(side === 1 ? SYNC_OFF.seqB : SYNC_OFF.seqA, true);
    if (seq > last) { last = seq; cb(d.slice(side === 1 ? SYNC_OFF.boxB : SYNC_OFF.boxA).subarray(0, 24), seq); }
  };
  let sub = null;
  try { sub = er.onAccountChange(game, info => read(info.data), 'processed'); } catch (e) {}
  (async () => { while (!stop) { try { const i = await er.getAccountInfo(game, 'processed'); if (i) read(i.data); } catch (e) {} await new Promise(r => setTimeout(r, 120)); } })();
  return () => { stop = true; if (sub != null) er.removeAccountChangeListener(sub).catch(() => {}); };
}
export function cancelMatch(id) {
  const me = walletKey(), { game, vault } = matchPdas(id);
  return sendTx(base, [ix('cancel_match', [[me, 1, 1], [game, 0, 1], [vault, 0, 1]])]);
}
/** Hand the locked match to the MagicBlock ER validator. */
function delegateIx(id, me) {
  const { game } = matchPdas(id);
  const buffer = pda([enc('buffer'), game.toBytes()], CFG.program);
  const record = pda([enc('delegation'), game.toBytes()], CFG.delegation);
  const meta = pda([enc('delegation-metadata'), game.toBytes()], CFG.delegation);
  return ix('delegate_match', [[me, 1, 0], [buffer, 0, 1], [record, 0, 1], [meta, 0, 1], [game, 0, 1], [CFG.program, 0, 0], [CFG.delegation, 0, 0], [sys, 0, 0], [CFG.validator, 0, 0]], [le64(id)]);
}
export async function delegateMatch(id) {
  const viaKey = await sendTxSession(base, id, [delegateIx(id, session(id).publicKey)], 6_000_000);
  return viaKey || sendTx(base, [delegateIx(id, walletKey())]);
}
/** On the ER (zero fee): report the winner, 1 = host (A), 2 = guest (B). */
export async function reportResult(id, winner) {
  const mk = me => ix('report_result', [[me, 1, 1], [matchPdas(id).game, 0, 1], [CFG.magicProgram, 0, 0], [CFG.magicContext, 0, 1]], [[winner]]);
  // signed by the match's session key (accepted by the program for its player): no wallet pop-up
  return (await sendTxSession(er, id, [mk(session(id).publicKey)], 100_000)) || sendTx(er, [mk(walletKey())]);
}
export async function expireMatch(id) {
  const mk = me => ix('expire_match', [[me, 1, 1], [matchPdas(id).game, 0, 1], [CFG.magicProgram, 0, 0], [CFG.magicContext, 0, 1]]);
  return (await sendTxSession(er, id, [mk(session(id).publicKey)], 100_000)) || sendTx(er, [mk(walletKey())]);
}
/** On the ER: the opponent left (one report, silent past the forfeit window). Anyone may call. */
export async function claimForfeit(id) {
  const mk = me => ix('claim_forfeit', [[me, 1, 1], [matchPdas(id).game, 0, 1], [CFG.magicProgram, 0, 0], [CFG.magicContext, 0, 1]]);
  return (await sendTxSession(er, id, [mk(session(id).publicKey)], 100_000)) || sendTx(er, [mk(walletKey())]);
}
/** On the ER: the opponent has sent nothing for 15 s mid-fight. The program awards the match to the live side. */
export async function claimSilence(id) {
  const mk = me => ix('claim_silence', [[me, 1, 1], [matchPdas(id).game, 0, 1], [CFG.magicProgram, 0, 0], [CFG.magicContext, 0, 1]]);
  return (await sendTxSession(er, id, [mk(session(id).publicKey)], 100_000)) || sendTx(er, [mk(walletKey())]);
}
export const FORFEIT_WINDOW = 180;   // seconds; must match the program
export async function settle(id, m) {
  const { game, vault } = matchPdas(id);
  const ixs = [ix('settle', [[m.playerA, 0, 1], [m.playerB, 0, 1], [game, 0, 1], [vault, 0, 1]])];
  return (await sendTxSession(base, id, ixs, 100_000)) || sendTx(base, ixs);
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

// ---------------- Fight Card mint (Metaplex Core, CreateV1 built by hand) ----------------
const CORE = new PublicKey('CoREENxT6tW1HoK8ypY1SxRMZTcVPm7R94rH4PZNhX7d');
const bstr = t => { const b = enc(t); const l = new Uint8Array(4); new DataView(l.buffer).setUint32(0, b.length, true); return [...l, ...b]; };
/** Mint a Fight Card into the connected wallet. The wallet pays (~0.005 SOL rent + fee). Returns {sig, asset}. */
export async function mintCard(name, uri, attrs = []) {
  const me = walletKey(); if (!me) { const e = new Error('wallet'); e.kind = 'nowallet'; throw e; }
  const asset = Keypair.generate(), k = (pubkey, w, s) => ({ pubkey, isWritable: w, isSigner: s });
  const u32 = n => { const l = new Uint8Array(4); new DataView(l.buffer).setUint32(0, n, true); return [...l]; };
  // plugins: Some([ { plugin: Attributes(list), authority: None } ]) so the traits live on-chain
  const plugins = attrs.length ? [1, ...u32(1), 6, ...u32(attrs.length), ...attrs.flatMap(([k, v]) => [...bstr(k), ...bstr(String(v))]), 0] : [0];
  const data = Uint8Array.from([0, 0, ...bstr(name.slice(0, 32)), ...bstr(uri), ...plugins]);
  const ix = new TransactionInstruction({ programId: CORE, data, keys: [
    k(asset.publicKey, true, true), k(CORE, false, false), k(CORE, false, false), k(me, true, true),
    k(CORE, false, false), k(CORE, false, false), k(sys, false, false), k(CORE, false, false)] });
  const tx = new Transaction().add(ix);
  tx.feePayer = me; tx.recentBlockhash = (await base.getLatestBlockhash('confirmed')).blockhash;
  tx.partialSign(asset);
  const signed = await wallet.signTransaction(tx);
  const sig = await base.sendRawTransaction(signed.serialize());
  for (let i = 0; i < 60; i++) {
    const st = (await base.getSignatureStatuses([sig])).value[0];
    if (st && st.err) throw new Error('Mint failed: ' + JSON.stringify(st.err));
    if (st && /confirmed|finalized/.test(st.confirmationStatus || '')) return { sig, asset: asset.publicKey.toString() };
    await new Promise(r => setTimeout(r, 700));
  }
  throw new Error('Mint not confirmed in time');
}
