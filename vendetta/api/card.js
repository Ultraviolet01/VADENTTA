// Metadata for minted Fight Cards (Metaplex Core asset URI). Everything is in the query string,
// so no storage is needed: /api/card?f=SIREN&vs=HAVOC&r=Epic&s=0.5&sc=2-1&m=ai&tx=...
const RARITY = ['Common', 'Rare', 'Epic', 'Legendary'];
const FIGHTERS = ['VIPER', 'HAVOC', 'SIREN'];
export default function handler(req, res) {
  const q = req.query || {}, host = `https://${req.headers.host}`;
  const f = FIGHTERS.includes(String(q.f).toUpperCase()) ? String(q.f).toUpperCase() : 'VIPER';
  const vs = FIGHTERS.includes(String(q.vs).toUpperCase()) ? String(q.vs).toUpperCase() : 'HAVOC';
  const r = RARITY.includes(q.r) ? q.r : 'Common';
  const stake = String(+q.s || 0), score = String(q.sc || '').replace(/[^0-9–-]/g, '').slice(0, 5);
  const mode = q.m === 'ai' ? 'House AI' : 'Human';
  const tx = /^[1-9A-HJ-NP-Za-km-z]{60,100}$/.test(q.tx || '') ? q.tx : '';
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.json({
    name: `VENDETTA · ${f} · ${r}`,
    symbol: 'VDTA',
    description: `${f} beat ${vs} (${mode})${+stake ? ` for ${stake} SOL` : ' in a practice fight'} in VENDETTA, a fighting game where every move is logged live on a MagicBlock Ephemeral Rollup.${tx ? ' Settlement: https://explorer.solana.com/tx/' + tx + '?cluster=devnet' : ''}`,
    image: `${host}/cards/${f.toLowerCase()}_${r.toLowerCase()}.png`,
    external_url: tx ? `https://explorer.solana.com/tx/${tx}?cluster=devnet` : host,
    attributes: [
      { trait_type: 'Rarity', value: r }, { trait_type: 'Fighter', value: f }, { trait_type: 'Opponent', value: vs },
      { trait_type: 'Opponent type', value: mode }, { trait_type: 'Stake (SOL)', value: stake }, { trait_type: 'Rounds', value: score || '—' },
    ],
    properties: { category: 'image', files: [{ uri: `${host}/cards/${f.toLowerCase()}_${r.toLowerCase()}.png`, type: 'image/png' }] },
  });
}
