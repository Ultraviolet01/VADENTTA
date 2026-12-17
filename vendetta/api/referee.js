// VENDETTA referee (Vercel serverless function, POST /api/referee {id}).
// Pays out a staked AI fight after the MagicBlock rollup has decided it from the live move
// log and handed the match back to Solana. The referee key lives only in the Vercel env
// (REFEREE_KEY, a JSON secret-key array) and is the only key the program accepts for an
// AI result. A win is approved only if the on-chain fight looks like a real fight.
let W = null;   // @solana/web3.js, loaded on first request

const RPC = process.env.SOLANA_RPC || 'https://api.devnet.solana.com';
const PROGRAM_ID = process.env.PROGRAM_ID || '9YBq4y5hFYWLPG3vJXuLYkDbdAo5ziomfF7w36sd18F7';
let PROGRAM;
const DISC_MATCH = [236, 63, 169, 38, 15, 56, 196, 162];
const DISC_SETTLE_AI = [88, 126, 47, 27, 250, 116, 237, 249];
const STATUS = ['OPEN', 'LOCKED', 'DECIDED', 'DISPUTED', 'EXPIRED'];

// What a genuine best-of-3 against the AI leaves on-chain. A winner must have taken two
// full rounds (200+ damage), and the AI always lands blows and swings in a real fight.
const RULES = { minSeconds: 25, minMovesPlayer: 12, minMovesAi: 8, minAiDamage: 15, minPlayerDamage: 200 };

const le64 = n => { const b = Buffer.alloc(8); b.writeBigUInt64LE(BigInt(n)); return b; };
const pda = seeds => W.PublicKey.findProgramAddressSync(seeds, PROGRAM)[0];

function decode(d) {
  if (!DISC_MATCH.every((x, i) => d[i] === x)) return null;
  let o = 8; const u8 = () => d[o++], u64 = () => { const x = d.readBigUInt64LE(o); o += 8; return x; };
  const i64 = () => { const x = Number(d.readBigInt64LE(o)); o += 8; return x; }, pk = () => { const x = new W.PublicKey(d.subarray(o, o + 32)); o += 32; return x; };
  const m = { id: u64(), playerA: pk(), playerB: pk(), stake: Number(u64()), status: u8(), reportA: u8(), reportB: u8(), winner: u8(), createdAt: i64(), deadline: i64() };
  o += 2; m.firstReportAt = i64();
  m.mode = u8(); m.sessionA = pk(); m.sessionB = pk();
  m.hpA = u8(); m.hpB = u8(); m.roundsA = u8(); m.roundsB = u8();
  m.movesA = d.readUInt16LE(o); m.movesB = d.readUInt16LE(o + 2); o += 4;
  m.dmgA = d.readUInt32LE(o); m.dmgB = d.readUInt32LE(o + 4); o += 8;
  m.decidedAt = i64(); m.statusName = STATUS[m.status];
  return m;
}

function judge(m) {
  if (m.winner !== 1) return { approve: false, outcome: 'loss', reason: 'The AI won the fight' };
  const secs = m.decidedAt - m.createdAt, bad = [];
  if (secs < RULES.minSeconds) bad.push(`fight too short (${secs}s)`);
  if (m.movesA < RULES.minMovesPlayer) bad.push('too few player moves');
  if (m.movesB < RULES.minMovesAi) bad.push('too few AI moves');
  if (m.dmgB < RULES.minAiDamage) bad.push('the AI never landed a blow');
  if (m.dmgA < RULES.minPlayerDamage) bad.push('not enough damage for two rounds');
  return bad.length ? { approve: false, outcome: 'loss', reason: 'Win rejected: ' + bad.join(', ') } : { approve: true, outcome: 'win', reason: 'Clean win' };
}

export default async function handler(req, res) {
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('access-control-allow-headers', 'content-type');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method === 'GET') {   // health check: proves the Solana library loads on this deployment
    try { if (!W) { W = await import('@solana/web3.js'); PROGRAM = new W.PublicKey(PROGRAM_ID); } return res.status(200).json({ ok: true, configured: !!process.env.REFEREE_KEY }); }
    catch (e) { return res.status(500).json({ ok: false, error: e.code || e.message }); }
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST {id}' });
  try {
    if (!W) { W = await import('@solana/web3.js'); PROGRAM = new W.PublicKey(PROGRAM_ID); }
    const { Connection, Keypair, Transaction, TransactionInstruction } = W;
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    if (!/^\d{1,20}$/.test(String(body.id || ''))) return res.status(400).json({ error: 'bad id' });
    const id = BigInt(body.id);
    if (!process.env.REFEREE_KEY) return res.status(500).json({ error: 'referee not configured' });
    const referee = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(process.env.REFEREE_KEY)));
    const conn = new Connection(RPC, 'confirmed');
    const game = pda([Buffer.from('match'), le64(id)]), vault = pda([Buffer.from('vault'), le64(id)]), house = pda([Buffer.from('house')]);

    const info = await conn.getAccountInfo(game);
    if (!info) return res.status(404).json({ error: 'match not found or already settled' });
    if (!info.owner.equals(PROGRAM)) return res.status(409).json({ error: 'match is still on the rollup' });
    const m = decode(info.data);
    if (!m || m.mode !== 1) return res.status(400).json({ error: 'not an AI match' });
    if (m.statusName !== 'DECIDED' && m.statusName !== 'EXPIRED') return res.status(409).json({ error: 'match not finished (' + m.statusName + ')' });

    const v = m.statusName === 'EXPIRED' ? { approve: false, outcome: 'loss', reason: 'Fight abandoned' } : judge(m);
    const ix = new TransactionInstruction({
      programId: PROGRAM,
      keys: [
        { pubkey: m.playerA, isSigner: false, isWritable: true }, { pubkey: house, isSigner: false, isWritable: true },
        { pubkey: game, isSigner: false, isWritable: true }, { pubkey: vault, isSigner: false, isWritable: true },
        { pubkey: referee.publicKey, isSigner: true, isWritable: true },
      ],
      data: Buffer.from([...DISC_SETTLE_AI, v.approve ? 1 : 0]),
    });
    const tx = new Transaction().add(ix);
    tx.feePayer = referee.publicKey; tx.recentBlockhash = (await conn.getLatestBlockhash('confirmed')).blockhash; tx.sign(referee);
    const sig = await conn.sendRawTransaction(tx.serialize());
    await conn.confirmTransaction(sig, 'confirmed');
    const lam = m.stake;
    return res.status(200).json({
      sig, approved: v.approve, outcome: v.outcome, reason: v.reason,
      paidSol: (v.outcome === 'win' ? lam * 1.5 : lam / 2) / 1e9,
      fight: { rounds: [m.roundsA, m.roundsB], moves: [m.movesA, m.movesB], damage: [m.dmgA, m.dmgB], seconds: m.decidedAt - m.createdAt },
    });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: String(e.message || e).slice(0, 300) });
  }
}
