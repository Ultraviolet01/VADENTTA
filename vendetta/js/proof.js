// Result screens: the Fight Card. A FIGHT CARD button opens a post-match card (the same
// image players share): who you fought (human or house AI), stake and payout, grudge record
// vs this opponent, the Vendetta Seal, fight stats and the on-chain proof.
(() => {
  const P = new URLSearchParams(location.search), win = !!document.getElementById('perf');
  const mode = P.get('mode') || 'ai', bet = +(P.get('bet') || 0), tx = P.get('tx'), sealed = win && P.get('seal') === '1';
  const me = ((win ? P.get('w') : P.get('me')) || '').toUpperCase(), opp = ((win ? P.get('vs') : P.get('w')) || '').toUpperCase();
  if (!opp || !me) return;
  const human = mode !== 'ai', cap = s => s[0] + s.slice(1).toLowerCase();

  // Grudge record (this browser), counted once per result
  const key = human ? `${mode}:${opp}` : `ai:${opp}`;
  const all = JSON.parse(localStorage.getItem('vd.grudge') || '{}'), rec = all[key] || { w: 0, l: 0, streak: 0 };
  const once = 'vd.grudge.seen:' + location.search;
  if (!sessionStorage.getItem(once)) {
    sessionStorage.setItem(once, '1');
    if (win) { rec.w++; rec.streak = rec.streak > 0 ? rec.streak + 1 : 1; } else { rec.l++; rec.streak = rec.streak < 0 ? rec.streak - 1 : -1; }
    all[key] = rec; localStorage.setItem('vd.grudge', JSON.stringify(all));
  }
  const streak = rec.streak > 0 ? `${rec.streak}W` : `${-rec.streak}L`;
  const pot = +(P.get('pot') || 0), lost = +(P.get('stake') || 0);
  const money = !bet ? 'PRACTICE' : win ? `+${pot} SOL` : `−${human ? bet : lost} SOL`;
  // Rarity: Common = win, Rare = staked win, Epic = UNTOUCHED or Last Breath win, Legendary = sealed UNTOUCHED. Shared cards show it too; minting is optional.
  const R4 = { Common: '#c9c1b2', Rare: '#4ea3ff', Epic: '#b36bff', Legendary: '#f5c84b' };
  const sweep = /^2\s*[–-]\s*0$/.test(P.get('score') || ''), perfect = P.get('perfect') === '1', lb = P.get('lb') === '1';
  const rarity = !win ? null : sealed && perfect ? 'Legendary' : perfect || lb ? 'Epic' : bet ? 'Rare' : 'Common';
  const template = !!window.__cardTemplate;   // static art for minted cards: no per-fight numbers
  const ACC = { VIPER: '#e0a040', HAVOC: '#6aa8ff', SIREN: '#3fd6d0' }, acc = ACC[me] || '#f5c84b';
  const gold = win ? '#f5c84b' : '#ff6b57';

  // ---------- the card image (1200×675) ----------
  const load = src => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
  async function render() {
    await document.fonts.ready;
    const W = 1200, H = 675, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    // backdrop: deep vignette + rays in the fighter's colour
    g.fillStyle = '#0b0908'; g.fillRect(0, 0, W, H);
    const bg = g.createRadialGradient(330, 360, 20, 330, 360, 700); bg.addColorStop(0, win ? '#5a3616' : '#4a1210'); bg.addColorStop(1, '#0b0908'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.save(); g.translate(330, 380); g.globalAlpha = .07; g.fillStyle = acc;
    for (let i = 0; i < 24; i++) { g.rotate(Math.PI / 12); g.beginPath(); g.moveTo(0, 0); g.lineTo(900, -40); g.lineTo(900, 40); g.fill(); } g.restore();
    // fighter art
    const img = (win && await load(`Victory_${cap(me)}.png`)) || await load(`Portrait_${cap(me)}.png`);
    if (img) { const h = 640, w = img.width * h / img.height; g.save(); g.shadowColor = acc; g.shadowBlur = 50; if (!win) g.filter = 'grayscale(.7) brightness(.75)'; g.drawImage(img, 330 - w / 2, H - h, w, h); g.restore(); }
    // right panel
    const x = 640, pw = 520;
    const pg = g.createLinearGradient(x, 0, x + pw, 0); pg.addColorStop(0, '#0b0908ee'); pg.addColorStop(1, '#0b0908cc'); g.fillStyle = pg; g.fillRect(x - 30, 0, W - x + 30, H);
    g.fillStyle = gold; g.fillRect(x - 30, 0, 3, H);
    g.textBaseline = 'alphabetic';
    g.fillStyle = gold; g.font = '900 22px Cinzel'; g.letterSpacing = '8px'; g.fillText('VENDETTA · FIGHT CARD', x, 70);
    g.letterSpacing = '2px'; g.fillStyle = '#f3e9dc'; g.font = '900 92px Cinzel'; g.fillText(win ? 'VICTORY' : 'DEFEAT', x - 4, 170);
    if (!template) {
    g.font = '700 26px Rajdhani'; g.letterSpacing = '6px'; g.fillStyle = '#f3e9dccc'; g.fillText(`${me}  VS  ${opp}`, x, 215);
    // badge: human / house AI
    const badge = human ? 'VS HUMAN' : 'VS HOUSE AI', bc = human ? '#6fd18b' : '#88bbff';
    g.font = '700 18px Rajdhani'; g.letterSpacing = '4px'; const bw = g.measureText(badge).width + 28;
    g.strokeStyle = bc; g.lineWidth = 2; g.strokeRect(x, 238, bw, 34); g.fillStyle = bc; g.fillText(badge, x + 14, 262);
    g.fillStyle = '#f3e9dc99'; g.fillText(bet ? 'LIVE ON MAGICBLOCK' : 'PRACTICE', x + bw + 16, 262);
    } else { g.font = '700 26px Rajdhani'; g.letterSpacing = '6px'; g.fillStyle = '#f3e9dccc'; g.fillText(me, x, 215); }
    if (template) { g.font = '900 54px Cinzel'; g.fillStyle = rarity ? R4[rarity] : gold; g.fillText((rarity || '').toUpperCase(), x - 3, 360); g.font = '600 20px Rajdhani'; g.letterSpacing = '3px'; g.fillStyle = '#f3e9dc99'; g.fillText('EARNED IN THE ARENA · VENDETTA', x, 410); g.fillText('VENDETTA-GAME.VERCEL.APP', x, 620); }
    if (!template) {
    // money
    g.letterSpacing = '0px'; g.font = '900 70px Cinzel'; g.fillStyle = gold; g.shadowColor = gold; g.shadowBlur = 24; g.fillText(money, x - 3, 365); g.shadowBlur = 0;
    // tiles
    const tiles = [[P.get('score') ? P.get('score').replace(/\s/g, '') : '—', 'ROUNDS'], [`${rec.w}–${rec.l}`, 'GRUDGE'], [streak, 'STREAK'], [P.get('combo') || '—', 'BEST COMBO']];
    tiles.forEach(([v, l], i) => {
      const tx0 = x + i * 128, ty = 400;
      g.fillStyle = '#ffffff0d'; g.fillRect(tx0, ty, 118, 104); g.strokeStyle = '#ffffff1f'; g.lineWidth = 1; g.strokeRect(tx0 + .5, ty + .5, 117, 103);
      g.fillStyle = '#f3e9dc'; g.font = '900 40px Cinzel'; g.textAlign = 'center'; g.fillText(v, tx0 + 59, ty + 58);
      g.font = '700 14px Rajdhani'; g.letterSpacing = '3px'; g.fillStyle = '#f3e9dc88'; g.fillText(l, tx0 + 59, ty + 86); g.letterSpacing = '0px'; g.textAlign = 'left';
    });
    // proof line
    g.font = '600 18px Rajdhani'; g.letterSpacing = '2px'; g.fillStyle = tx ? '#88bbff' : '#f3e9dc77';
    g.fillText(tx ? `◆ PROOF ON SOLANA · ${tx.slice(0, 8)}…${tx.slice(-6)}` : '◆ EVERY STAKED MOVE IS LOGGED ON A MAGICBLOCK ROLLUP', x, 560);
    g.fillStyle = '#f3e9dc66'; g.fillText(location.host.toUpperCase(), x, 620);
    }
    // wax seal
    if (sealed) {
      g.save(); g.translate(500, 120); g.rotate(-.26);
      const sg = g.createRadialGradient(-18, -20, 5, 0, 0, 70); sg.addColorStop(0, '#e0503f'); sg.addColorStop(1, '#6e120e');
      g.fillStyle = sg; g.shadowColor = '#000'; g.shadowBlur = 18; g.beginPath();
      for (let a = 0; a < 6.3; a += .2) { const r = 66 + Math.sin(a * 7) * 3; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill(); g.shadowBlur = 0;
      g.strokeStyle = '#ffd9c955'; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 50, 0, 7); g.stroke();
      g.fillStyle = '#ffe3d6'; g.textAlign = 'center'; g.font = '900 17px Cinzel'; g.fillText('VENDETTA', 0, -2); g.font = '900 15px Cinzel'; g.fillText('SEALED', 0, 20); g.restore();
    }
    if (rarity) {   // rarity frame: double border + ribbon
      const rc = R4[rarity];
      g.save(); g.strokeStyle = rc; g.lineWidth = 6; g.shadowColor = rc; g.shadowBlur = rarity === 'Common' ? 0 : 22; g.strokeRect(8, 8, W - 16, H - 16); g.restore();
      g.strokeStyle = rc + '88'; g.lineWidth = 1.5; g.strokeRect(20, 20, W - 40, H - 40);
      g.font = '900 24px Cinzel'; g.letterSpacing = '5px'; const rw = g.measureText('◆ ' + rarity.toUpperCase()).width + 60;
      g.fillStyle = rc; g.beginPath(); g.moveTo(8, 40); g.lineTo(rw, 40); g.lineTo(rw - 24, 84); g.lineTo(8, 84); g.fill();
      g.fillStyle = '#0b0908'; g.fillText('◆ ' + rarity.toUpperCase(), 26, 72); g.letterSpacing = '0px';
    } else { g.strokeStyle = gold + '66'; g.lineWidth = 2; g.strokeRect(12, 12, W - 24, H - 24); }
    return c;
  }

  // ---------- button + modal ----------
  const css = document.createElement('style');
  css.textContent = `.fcm{position:fixed;inset:0;z-index:200;background:#000c;backdrop-filter:blur(6px);display:none;align-items:center;justify-content:center;flex-direction:column;gap:22px}
  .fcm.on{display:flex;animation:fcF .25s}@keyframes fcF{from{opacity:0}}
  .fcm canvas{width:min(78vw,1000px);height:auto;box-shadow:0 30px 90px #000,0 0 60px ${gold}33;animation:fcU .45s cubic-bezier(.2,.9,.2,1)}@keyframes fcU{from{transform:translateY(30px) scale(.96);opacity:0}}
  .fcm .row{display:flex;gap:14px}.btns .btn{white-space:nowrap}
  .fcm .btn{font:700 17px Rajdhani,sans-serif;letter-spacing:.2em;color:#f3e9dc;background:#1d1813;border:2px solid #a8743a;padding:13px 28px;cursor:pointer;white-space:nowrap;clip-path:polygon(12px 0,100% 0,100% calc(100% - 12px),calc(100% - 12px) 100%,0 100%,0 12px)}
  .fcm .btn:hover,.fcm .btn.main{border-color:#ff8a2a;color:#ff8a2a}.fcm .x{position:absolute;top:22px;right:30px;font:700 30px Rajdhani;color:#f3e9dc;cursor:pointer;opacity:.7}`;
  document.head.appendChild(css);
  const btns = document.querySelector('.btns'), fb = document.createElement('button');
  fb.className = document.getElementById('nw').className; fb.textContent = 'FIGHT CARD'; btns && btns.appendChild(fb);
  const m = document.createElement('div'); m.className = 'fcm';
  m.innerHTML = `<div class="x">✕</div><div class="slot"></div><div class="row">
    ${tx ? `<a class="btn" target="_blank" href="https://explorer.solana.com/tx/${tx}?cluster=devnet" style="text-decoration:none">◆ PROOF</a>` : ''}
    <button class="btn" id="fcDl">SAVE IMAGE</button>${rarity ? '<button class="btn" id="fcMint">MINT CARD</button>' : ''}<button class="btn main" id="fcX">POST ON X</button></div>`;
  document.body.appendChild(m);
  let canvas = null;
  const close = () => m.classList.remove('on');
  m.querySelector('.x').onclick = close; m.onclick = e => { if (e.target === m) close(); };
  addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  fb.onclick = async () => { canvas = canvas || await render(); const s = m.querySelector('.slot'); s.innerHTML = ''; s.appendChild(canvas); m.classList.add('on'); };
  const save = () => { const a = document.createElement('a'); a.download = `vendetta-${me}-vs-${opp}.png`.toLowerCase(); a.href = canvas.toDataURL('image/png'); a.click(); };
  m.querySelector('#fcDl').onclick = save;
  m.querySelector('#fcX').onclick = () => {
    save();
    const text = `${win ? 'Won' : 'Lost'} a VENDETTA fight: ${me} vs ${opp} (${human ? 'human' : 'house AI'})${bet ? `, ${bet} SOL on the line` : ''}.${tx ? ' Proof: https://explorer.solana.com/tx/' + tx + '?cluster=devnet' : ''} ${location.origin}`;
    open('https://twitter.com/intent/tweet?text=' + encodeURIComponent(text), '_blank');
    VD.toast('CARD SAVED', 'Attach the downloaded image to your post.', 'ok', 3500);
  };
  const mb = m.querySelector('#fcMint'), mkey = 'vd.minted:' + (tx || location.search);
  const done = a => { mb.textContent = 'MINTED ✓'; mb.onclick = () => open(`https://explorer.solana.com/address/${a}?cluster=devnet`, '_blank'); };
  if (mb && localStorage.getItem(mkey)) done(localStorage.getItem(mkey));
  else if (mb) mb.onclick = async () => {
    mb.disabled = true; mb.textContent = 'MINTING…';
    try {
      const chain = await import('./chain.js');
      await chain.connect(true).catch(() => chain.connect(false));
      const uri = `${location.origin}/api/card?` + new URLSearchParams({ f: me, vs: opp, r: rarity, s: String(bet), sc: (P.get('score') || '').replace(/\s/g, ''), m: mode, tx: tx || '' });
      const attrs = [['Rarity', rarity], ['Fighter', me], ['Opponent', opp], ['Opponent type', human ? 'Human' : 'House AI'], ['Stake (SOL)', String(bet)],
        ['Rounds', (P.get('score') || '').replace(/\s/g, '')], ['Untouched', perfect ? 'Yes' : 'No'], ['Sealed', sealed ? 'Yes' : 'No'], ['Last Breath', lb ? 'Yes' : 'No']];
      if (tx) attrs.push(['Settlement tx', tx]);
      const r = await chain.mintCard(`VENDETTA · ${me} · ${rarity}`, uri, attrs);
      localStorage.setItem(mkey, r.asset); done(r.asset);
      VD.toast('CARD MINTED', `Your ${rarity} Fight Card is in your wallet.`, 'ok', 5000);
    } catch (e) {
      console.error(e); mb.disabled = false; mb.textContent = 'MINT CARD';
      VD.toast('MINT CANCELLED', e.kind === 'nowallet' ? 'Connect a Solana wallet to mint.' : 'Nothing was charged. You can try again.', 'err', 5000);
    }
  };
  window.__fightCard = () => fb.onclick();
})();
