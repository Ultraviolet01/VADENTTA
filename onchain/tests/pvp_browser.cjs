// Usage: serve vendetta/ on :8765, then node onchain/tests/pvp_browser.cjs (needs a funded ~/.config/solana/id.json)
// Two browsers, two devnet wallets: room -> stake -> live fight over the rollup -> settle.
const { chromium } = require('playwright');
const { Keypair, Connection, SystemProgram, Transaction, sendAndConfirmTransaction } = require('@solana/web3.js');
const { ed25519 } = require('@noble/curves/ed25519'), fs = require('fs');
const base = new Connection('https://api.devnet.solana.com', 'confirmed');
const admin = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(process.env.HOME + '/.config/solana/id.json'))));
const URL = 'http://127.0.0.1:8765/';
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const A = Keypair.generate(), B = Keypair.generate();
  await sendAndConfirmTransaction(base, new Transaction().add(
    SystemProgram.transfer({ fromPubkey: admin.publicKey, toPubkey: A.publicKey, lamports: 3e8 }),
    SystemProgram.transfer({ fromPubkey: admin.publicKey, toPubkey: B.publicKey, lamports: 3e8 })), [admin]);
  const b0 = { A: await base.getBalance(A.publicKey), B: await base.getBalance(B.publicKey) };
  const browser = await chromium.launch({ proxy: { server: process.env.HTTPS_PROXY, bypass: '127.0.0.1,localhost' }, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const mk = async (kp, name) => {
    const p = await browser.newPage({ viewport: { width: 800, height: 450 } });
    p.on('pageerror', e => console.log(name, 'ERR', e.message));
    p.on('console', m => { const t = m.text(); if (/\[(live|move|delegate|settle)\]|error/i.test(t) && !/404|favicon|GLTF/.test(t)) console.log(name, 'console:', t.slice(0, 200)); });
    await p.exposeFunction('__sign', b64 => Buffer.from(ed25519.sign(Buffer.from(b64, 'base64'), kp.secretKey.slice(0, 32))).toString('base64'));
    await p.addInitScript(pk => {
      const key = { toString: () => pk, toBase58: () => pk };
      window.phantom = { solana: { isPhantom: true, publicKey: key, async connect() { return { publicKey: key }; },
        async signTransaction(tx) { const msg = tx.serializeMessage(); const s = await window.__sign(btoa(String.fromCharCode(...msg))); tx.addSignature(tx.feePayer, Uint8Array.from(atob(s), c => c.charCodeAt(0))); return tx; } } };
      sessionStorage.setItem('vd.capture', '0');
    }, kp.publicKey.toBase58());
    return p;
  };
  const pa = await mk(A, 'HOST'), pb = await mk(B, 'GUEST');
  const code = 'T' + Math.random().toString(36).slice(2, 6).toUpperCase().replace(/[01]/g, '7');
  const ONLINE = process.env.MODE === 'online';
  for (const [p, role, f] of [[pa, 'host', 'HAVOC'], [pb, 'guest', 'VIPER']]) {
    await p.goto(URL + 'Mode_Select.html');
    if (!ONLINE) await p.evaluate(([c, r]) => sessionStorage.setItem('vd.room', JSON.stringify({ code: c, role: r })), [code, role]);
    else await p.evaluate(() => sessionStorage.removeItem('vd.room'));
    await p.goto(URL + `Stake_Screen.html?mode=${ONLINE ? 'online' : 'friend'}&p1=${f}`);
  }
  if (ONLINE) {
    await sleep(3000); await pa.click(`#amt button:nth-child(${process.env.P1_BTN || 2})`); await pb.click('#amt button:nth-child(2)');
    await pa.click('#lock'); console.log('player 1 searching…');
    for (let i = 0; i < 40 && !/Searching/.test(await pa.$eval('#st', e => e.textContent)); i++) await sleep(1000);
    console.log('p1:', await pa.$eval('#st', e => e.textContent));
    await pb.click('#lock'); console.log('player 2 searching…');
  } else {
  console.log('room', code);
  await sleep(4000); await pa.click('#lock'); console.log('host locking stake…');
  for (let i = 0; i < 60 && await pb.$eval('#lock', b => b.disabled); i++) await sleep(1000);
  await pb.click('#lock'); console.log('guest joining…');
  }
  // both go Versus -> Fight on their own
  for (let i = 0; i < 120; i++) { const u = [pa.url(), pb.url()]; if (u.every(x => x.includes('Fight_HUD'))) break; await sleep(1000); }
  if (process.env.PAIR_ONLY) { console.log('paired:', pa.url().split('?')[1], '|', pb.url().split('?')[1]); await browser.close(); return; }
  console.log('in fight:', pa.url().split('/').pop().slice(0, 60), '|', pb.url().split('/').pop().slice(0, 60));
  // wait for the round to start on both, then mash: host attacks hard, guest mostly walks/blocks
  let t0 = Date.now(), started = false;
  while (Date.now() - t0 < 470000) {
    const st = await Promise.all([pa, pb].map(p => p.evaluate(() => window.__vd && { round: __vd.match.round, wins: __vd.match.wins, hp: __vd.fighters.map(f => Math.round(f.hp)), x: __vd.fighters.map(f => +f.x.toFixed(2)), sync: 0 }).catch(() => null)));
    if (!started && st[0] && st[0].round > 0 && st[1] && st[1].round > 0) { started = true; console.log('both rounds started after', ((Date.now() - t0) / 1000).toFixed(0), 's'); }
    if ((Date.now() - t0) % 30000 < 1600) console.log('HOST', JSON.stringify(st[0]), ' GUEST', JSON.stringify(st[1]));
    if (/Victory|Defeat/.test(pa.url()) && /Victory|Defeat/.test(pb.url())) break;
    if (started) {
      await pa.keyboard.down('KeyD'); await sleep(250); await pa.keyboard.up('KeyD');
      for (const k of ['KeyJ', 'KeyO', 'KeyK']) { await pa.keyboard.press(k); await sleep(250); }
      await pb.keyboard.press('KeyJ');
    } else await sleep(1500);
  }
  console.log('end pages:', pa.url().split('/').pop().slice(0, 90), '|', pb.url().split('/').pop().slice(0, 90));
  await sleep(3000);
  const b1 = { A: await base.getBalance(A.publicKey), B: await base.getBalance(B.publicKey) };
  console.log(`balances: host ${((b1.A - b0.A) / 1e9).toFixed(4)} SOL, guest ${((b1.B - b0.B) / 1e9).toFixed(4)} SOL`);
  await browser.close();
})();
