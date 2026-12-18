// Wires the 2D screens to the wallet + escrow (js/chain.js) through the hooks they expose.
// Title: connectWallet → setWallet(). Room: roomCreated / roomJoin. Stake: stakeRequested →
// stakeLocked() / stakeError(). Room state (code + role) lives in sessionStorage.
import * as chain from './chain.js';

const page = location.pathname.split('/').pop();
const room = () => JSON.parse(sessionStorage.getItem('vd.room') || 'null');
const setRoom = r => sessionStorage.setItem('vd.room', JSON.stringify(r));
const $ = s => document.querySelector(s);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const cap = s => s[0] + s.slice(1).toLowerCase();


// Wallet chip menu: once connected, clicking the address opens COPY ADDRESS / DISCONNECT.
function walletMenu(chip, onConnect, onDisconnected) {
  if (!document.getElementById('vdWm')) {
    const st = document.createElement('style'); st.id = 'vdWm';
    st.textContent = '.vd-wm{position:fixed;z-index:9998;display:none;flex-direction:column;min-width:200px;background:#0d0a08f2;border:1.5px solid #a8743a;box-shadow:0 14px 40px #000c;padding:6px}.vd-wm.on{display:flex}.vd-wm button{font:700 14px Rajdhani,sans-serif;letter-spacing:.18em;color:#f3e9dc;background:none;border:0;text-align:left;padding:11px 14px;cursor:pointer;transition:background .15s,color .15s}.vd-wm button:hover{background:#ff8a2a22;color:#ff8a2a}.vd-wm .dc{color:#ff6a4a}.vd-wm .dc:hover{background:#ff4a2a22;color:#ff8a6a}';
    document.head.appendChild(st);
  }
  const m = document.createElement('div'); m.className = 'vd-wm';
  m.innerHTML = '<button class="cp">COPY ADDRESS</button><button class="dc">DISCONNECT</button>';
  document.body.appendChild(m);
  const close = () => m.classList.remove('on');
  chip.style.cursor = 'pointer';
  chip.onclick = e => {
    e.stopPropagation();
    if (!chain.walletKey()) return onConnect();
    const r = chip.getBoundingClientRect();
    m.style.top = (r.bottom + 6) + 'px'; m.style.right = (innerWidth - r.right) + 'px';
    m.classList.toggle('on');
  };
  m.querySelector('.cp').onclick = () => { navigator.clipboard && navigator.clipboard.writeText(chain.walletKey().toString()); window.VD && VD.toast('ADDRESS COPIED', '', 'ok', 1500); close(); };
  m.querySelector('.dc').onclick = async () => { close(); await chain.disconnect(); onDisconnected(); window.VD && VD.toast('WALLET DISCONNECTED', 'Connect again any time to stake.', 'info', 2500); };
  addEventListener('click', close); addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
}

async function connectAndShow(silent) {
  const pk = await chain.connect(silent);
  const bal = await chain.balance(pk).catch(() => 0);
  return { pk, bal };
}

// ---------------- Title ----------------
if (page.startsWith('Title_Screen')) {
  const show = ({ pk, bal }) => window.setWallet && window.setWallet(pk.toString(), +bal.toFixed(3));
  // Retry any staked match whose settlement didn't finish (closed tab, network error…).
  const resume = async () => {
    const ap = JSON.parse(localStorage.getItem('vd.aiPending') || 'null');
    if (ap) {
      const { finishAi } = await import('./live.js');
      finishAi(BigInt(ap.id)).then(r => VD.toast('AI DUEL SETTLED', r.outcome === 'win' ? 'Your winnings were paid out.' : 'Half your stake was returned.', 'ok', 6000))
        .catch(e => { console.error(e); if (/not.*exist|closed/i.test(e.message)) localStorage.removeItem('vd.aiPending'); });
    }
    const p = JSON.parse(localStorage.getItem('vd.pending') || 'null'); if (!p) return;
    const { finishMatch } = await import('./settle.js');
    VD.toast('FINISHING YOUR DUEL', 'Room ' + p.code + ' still has stakes in escrow — settling now.', 'info', 6000);
    try {
      const r = await finishMatch(chain.codeToId(p.code), p.winner, t => console.log('[settle]', t));
      localStorage.removeItem('vd.pending');
      VD.toast('DUEL SETTLED', r.status === 'DECIDED' ? 'The pot was paid out.' : 'Both stakes were refunded.', 'ok', 6000);
    } catch (e) { console.error(e); VD.toast('SETTLEMENT PENDING', 'Still waiting on the chain. It will retry next time.', 'err', 6000); }
  };
  connectAndShow(true).then(w => { show(w); resume(); }).catch(() => {});
  addEventListener('connectWallet', () => connectAndShow(false).then(w => { show(w); resume(); }).catch(e => VD.error(chain.errKind(e))));
  const wl = document.getElementById('wallet');
  if (wl) walletMenu(wl, () => dispatchEvent(new CustomEvent('connectWallet')), () => {
    wl.classList.remove('ok'); wl.textContent = 'CONNECT WALLET';
    const n = document.getElementById('note'); if (n) n.textContent = 'Connect a wallet to stake SOL. Practice vs the AI is free.';
  });
}

// ---------------- Room (friend) ----------------
if (page.startsWith('Room_Screen')) {
  // The page script makes the code before this module loads, so read it from the page (the event can be missed).
  let created = [...document.querySelectorAll('#code span')].map(x => x.textContent).join('') || null;
  addEventListener('roomCreated', e => { created = e.detail; });
  // Hosting: rooms live on-chain, so the host picks a fighter and locks the stake first;
  // the friend joins with the code on the stake screen. Hosting starts on the first
  // COPY CODE click (the code is on the clipboard by then).
  $('#copy').addEventListener('click', () => {
    if (!created) return;
    setRoom({ code: created, role: 'host' });
    $('#wait').textContent = 'ROOM ' + created + ' CREATED · CHOOSE YOUR FIGHTER';
    setTimeout(() => VD.go('Character_Select_3D.html?mode=friend'), 700);
  });
  addEventListener('roomJoin', async e => {
    const code = e.detail;
    try {
      const m = await chain.fetchMatch(chain.codeToId(code));
      if (m && (m.delegated || m.joined)) return VD.toast('ROOM FULL', 'That duel already has two players.', 'err');
      setRoom({ code, role: 'guest' });
      if (!m) VD.toast('ROOM ' + code, 'Your friend has not locked a stake yet — you can pick a fighter meanwhile.', 'info');
      setTimeout(() => VD.go('Character_Select_3D.html?mode=friend'), 900);
    } catch (err) { console.error(err); VD.error('failed'); }
  });
}

// ---------------- Stake ----------------
if (page.startsWith('Stake_Screen')) {
  const P = new URLSearchParams(location.search), mode = P.get('mode') || 'friend';
  const me = (P.get('p1') || 'VIPER').toUpperCase();
  const st = $('#st'), lock = $('#lock'), chip = $('#wallet');
  const youLine = document.querySelectorAll('.lab .w')[0], oppLine = document.querySelectorAll('.lab .w')[1];
  const oppName = document.querySelectorAll('.lab .n')[1], oppImg = document.querySelectorAll('.f img')[1];
  const r = room();
  let amount = .1, busy = false;

  // real data instead of the mock placeholders
  $('#p1n').textContent = me; document.querySelector('.f img').src = `Portrait_${cap(me)}.png`;
  oppName.textContent = '???'; oppImg.style.opacity = .25; oppLine.textContent = 'OPPONENT · NOT JOINED';
  youLine.textContent = 'YOU · NOT CONNECTED';
  document.querySelectorAll('#amt button').forEach(b => b.addEventListener('click', () => { amount = +b.textContent; }));

  // Custom stake (friend / online): any amount from 0.01 SOL up, limited only by your balance.
  let customIn = null;
  if (mode !== 'ai') {
    customIn = document.createElement('input');
    customIn.id = 'customStake'; customIn.type = 'number'; customIn.min = '0.01'; customIn.step = 'any'; customIn.inputMode = 'decimal';
    customIn.placeholder = 'CUSTOM SOL';
    customIn.style.cssText = 'margin:8px auto 0;display:block;width:150px;box-sizing:border-box;background:#1d1813;color:#f1e6d0;border:1.5px solid #5a4126;padding:9px 12px;font:700 17px Rajdhani,sans-serif;letter-spacing:.08em;text-align:center;outline:none';
    customIn.onfocus = () => customIn.style.borderColor = '#f5c84b'; customIn.onblur = () => { if (!customIn.value) customIn.style.borderColor = '#5a4126'; };
    $('#amt').insertAdjacentElement('afterend', customIn);
    customIn.addEventListener('input', () => {
      const v = parseFloat(customIn.value);
      document.querySelectorAll('#amt button').forEach(x => x.classList.remove('on'));
      customIn.style.borderColor = '#f5c84b';
      if (!(v >= .01)) { $('#win').textContent = 'MINIMUM STAKE 0.01 SOL'; amount = NaN; return; }
      amount = Math.round(v * 1e6) / 1e6;
      $('#each').textContent = amount + ' SOL'; $('#win').textContent = 'WINNER TAKES ' + +(amount * 2).toFixed(6) + ' SOL';
    });
    document.querySelectorAll('#amt button').forEach(b => b.addEventListener('click', () => { customIn.value = ''; customIn.style.borderColor = '#5a4126'; }));
  }

  const showWallet = ({ pk, bal }) => {
    chip.textContent = chain.short(pk) + ' · ' + bal.toFixed(2) + ' SOL'; chip.style.borderColor = '#6fd18b';
    youLine.textContent = 'YOU · ' + chain.short(pk);
    if (/CONNECT/.test(lock.textContent)) lock.textContent = 'LOCK STAKE';
  };
  if (!chain.walletKey()) lock.textContent = 'CONNECT WALLET TO STAKE';
  const ensureWallet = async () => chain.walletKey() || (showWallet(await connectAndShow(false)), chain.walletKey());
  connectAndShow(true).then(showWallet).catch(() => {});
  walletMenu(chip, () => connectAndShow(false).then(showWallet).catch(e => VD.error(chain.errKind(e))), () => {
    chip.textContent = 'CONNECT WALLET'; chip.style.borderColor = ''; youLine.textContent = 'YOU · NOT CONNECTED';
    if (!busy) lock.textContent = 'CONNECT WALLET TO STAKE';
  });

  const fail = (e) => { console.error(e); busy = false; window.stakeError(chain.errKind(e)); };
  const setOpp = (f, pk) => {
    if (f) { oppName.textContent = f; oppImg.src = `Portrait_${cap(f)}.png`; oppImg.style.opacity = 1; }
    if (pk) oppLine.textContent = 'OPPONENT · ' + chain.short(pk);
  };
  const enter = (opp) => {
    window.stakeLocked();
    const q = new URLSearchParams({ p1: me, p2: opp || 'HAVOC', mode, stake: String(amount), room: r.code, role: r.role, next: 'Fight_HUD.html' });
    setTimeout(() => VD.go('Versus_Screen.html?' + q), 1400);
  };
  const lockAmount = sol => {
    amount = sol;
    document.querySelectorAll('#amt button').forEach(b => { b.classList.toggle('on', +b.textContent === sol); b.disabled = true; });
    if (customIn) { customIn.disabled = true; customIn.value = [.05, .1, .25, .5].includes(sol) ? '' : sol; }
    $('#each').textContent = sol + ' SOL'; $('#win').textContent = 'WINNER TAKES ' + +(sol * 2).toFixed(3) + ' SOL';
  };

  if (mode === 'ai') {
    // ---- vs the AI: house-backed stake, max 1 SOL. Win 1.5x, lose half. ----
    const opp = (P.get('p2') || 'HAVOC').toUpperCase();
    setOpp(opp); oppLine.textContent = 'OPPONENT · HOUSE AI';
    const AMTS = [0.1, 0.25, 0.5, chain.AI_MAX];
    const btns = [...document.querySelectorAll('#amt button')];
    const show = v => {
      amount = v; btns.forEach(b => b.classList.toggle('on', +b.textContent === v));
      $('#each').textContent = v + ' SOL';
      $('#win').textContent = `WIN ${+(v * 1.5).toFixed(3)} SOL · LOSE, GET ${+(v / 2).toFixed(3)} BACK`;
    };
    btns.forEach((b, i) => { b.textContent = AMTS[i]; b.onclick = () => show(AMTS[i]); });
    document.querySelector('.pot .s').textContent = 'YOU STAKE';
    document.querySelector('.esc').textContent = 'Locked on-chain · every move on a MagicBlock rollup · paid the moment you win.';
    const free = document.createElement('button'); free.className = 'btn cut vd-free'; free.textContent = 'FIGHT FOR FREE';
    lock.insertAdjacentElement('afterend', free);
    free.onclick = () => VD.go(`Versus_Screen.html?mode=ai&stake=0&p1=${me}&p2=${opp}`);
    show(.1);
    st.textContent = 'Choose a stake · max ' + chain.AI_MAX + ' SOL against the AI';
    chain.houseBalance().then(h => { if (h < .06) { lock.disabled = true; st.textContent = 'The house pool is empty right now. Use FIGHT FOR FREE.'; } }).catch(() => {});
    addEventListener('stakeRequested', async () => {
      if (busy) return; busy = true;
      try {
        await ensureWallet();
        if (amount > chain.AI_MAX) { busy = false; return window.stakeError('failed'); }
        const sol = await chain.balance();
        if (sol < amount + .015) { busy = false; return window.stakeError('funds'); }
        if ((await chain.houseBalance()) < amount / 2 + .002) { busy = false; VD.toast('HOUSE POOL LOW', 'The house cannot cover that stake right now. Try a smaller one.', 'err'); return window.stakeError('failed'); }
        const id = chain.aiMatchId();
        st.textContent = 'Approve the stake in your wallet…';
        const sig = await chain.createAiMatch(id, amount, me, opp);
        sessionStorage.setItem('vd.ai', JSON.stringify({ id: String(id), stake: amount }));
        localStorage.setItem('vd.aiPending', JSON.stringify({ id: String(id) }));
        VD.toast('STAKE LOCKED', `${amount} SOL + the house's ${amount / 2} SOL are in escrow. <a href="${chain.explorer(sig)}" target="_blank" style="color:#f5c84b">View transaction</a>`, 'ok', 6000);
        window.stakeLocked();
        setTimeout(() => VD.go(`Versus_Screen.html?mode=ai&stake=${amount}&p1=${me}&p2=${opp}`), 1400);
      } catch (e) { fail(e); }
    });
  } else if (mode === 'online') {
    // ---- Find a Match: the open public matches on-chain are the queue ----
    oppLine.textContent = 'OPPONENT · SEARCHING';
    st.textContent = 'Choose your max stake · you are paired at that stake or the closest one below it';
    document.querySelector('.esc').textContent = 'Your stake is a maximum: if someone is waiting at a lower stake you fight them at theirs. Stakes are held in an on-chain escrow; the chain decides the winner and they take the pot. Go silent for 15 s mid-fight and you forfeit.';
    const amtBtns = [...document.querySelectorAll('#amt button')], base = amtBtns.map(b => b.textContent);
    const counts = async () => {
      const open = await chain.openPublicMatches(null, chain.walletKey()).catch(() => null); if (!open) return;
      const n = open.length;
      amtBtns.forEach((b, i) => { const c = open.filter(m => Math.abs(m.stakeSol - +base[i]) < 1e-9).length; b.dataset.n = c; b.title = c + ' waiting'; b.style.boxShadow = c ? '0 0 0 1.5px #6fd18b inset' : ''; });
      if (!searching && !busy) st.textContent = n ? `${n} fighter${n > 1 ? 's' : ''} waiting · ` + amtBtns.filter(b => +b.dataset.n).map((b, i) => `${b.dataset.n} at ${b.textContent}`).join(', ') : 'Nobody waiting right now · lock a stake and the next fighter joins you';
    };
    counts(); const cTimer = setInterval(() => { if (busy && !searching) return clearInterval(cTimer); counts(); }, 5000);
    let mine = null, searching = false;
    const enterOnline = async (code, role) => {
      setRoom({ code, role });
      const f = await chain.fighters(chain.codeToId(code)).catch(() => ({}));
      const opp = role === 'host' ? f.B : f.A, m = await chain.fetchMatch(chain.codeToId(code)).catch(() => null);
      setOpp(opp, m && (role === 'host' ? m.playerB : m.playerA));
      const q = new URLSearchParams({ p1: me, p2: opp || 'HAVOC', mode, stake: String(amount), room: code, role, next: 'Fight_HUD.html' });
      window.stakeLocked(); setTimeout(() => VD.go('Versus_Screen.html?' + q), 1400);
    };
    const tryJoin = async (exclude, below = Infinity) => {
      for (const m of await chain.joinablePublicMatches(amount, exclude)) {
        if (m.stakeSol >= below) continue;
        const code = chain.idToCode(m.id);
        try {
          if (m.stakeSol !== amount) { VD.toast('MATCH AT ' + m.stakeSol + ' SOL', `Closest opponent is at ${m.stakeSol} SOL (under your ${amount} max), so you stake ${m.stakeSol}.`, 'info', 5000); amount = m.stakeSol; $('#each').textContent = amount + ' SOL'; $('#win').textContent = 'WINNER TAKES ' + +(amount * 2).toFixed(3) + ' SOL'; }
          st.textContent = 'Opponent found · approve the stake in your wallet…';
          const sig = await chain.joinMatch(m.id, me);
          VD.toast('MATCH FOUND', `Pot is ${+(amount * 2).toFixed(3)} SOL. <a href="${chain.explorer(sig)}" target="_blank" style="color:#f5c84b">View transaction</a>`, 'ok', 6000);
          await enterOnline(code, 'guest'); return true;
        } catch (e) {
          if (chain.errKind(e) === 'rejected') throw e;
          console.warn('[match] taken, trying the next one', e.message);   // someone else joined first
        }
      }
      return false;
    };
    const waitForOpponent = async (code) => {
      const id = chain.codeToId(code); searching = true; const t0 = Date.now();
      lock.textContent = 'CANCEL SEARCH'; lock.disabled = false;
      while (searching) {
        const m = await chain.fetchMatch(id).catch(() => null);
        if (m && m.joined) { searching = false; lock.textContent = 'LOCKED'; lock.disabled = true; return enterOnline(code, 'host'); }
        const s = Math.floor((Date.now() - t0) / 1000);
        st.textContent = `Searching for an opponent at ${amount} SOL… ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
        // two players opened a match at the same moment: the newer one cancels and joins the older
        // someone else is waiting that we can take: an older match at our stake (two players
        // opened at once: the newer one switches), or any match at a lower stake
        const others = await chain.joinablePublicMatches(amount, chain.walletKey()).catch(() => []);
        const better = m && others.find(o => o.stakeSol < amount || o.createdAt < m.createdAt);
        if (better) {
          searching = false; st.textContent = `Opponent waiting at ${better.stakeSol} SOL · switching…`;
          try { await chain.cancelMatch(id); if (await tryJoin(chain.walletKey())) return; } catch (e) { console.warn(e); }
          return fail(new Error('switch failed'));
        }
        await sleep(3000);
      }
    };
    lock.addEventListener('click', async e => {
      if (!searching) return;            // first click is the stake request (handled below)
      e.stopImmediatePropagation(); searching = false;
      st.textContent = 'Cancelling · refunding your stake…';
      try { await chain.cancelMatch(chain.codeToId(mine)); VD.toast('SEARCH CANCELLED', 'Your stake was refunded.', 'info'); } catch (err) { console.error(err); }
      VD.go('Mode_Select.html');
    }, true);
    addEventListener('stakeRequested', async () => {
      if (busy) return; busy = true;
      try {
        await ensureWallet();
        const sol = await chain.balance();
        if (!(amount >= .01)) { busy = false; VD.toast('STAKE TOO LOW', 'Minimum stake is 0.01 SOL.', 'err'); return window.stakeError('failed'); }
        if (sol < amount + .02) { busy = false; return window.stakeError('funds'); }
        lockAmount(amount);
        st.textContent = 'Looking for an open match at ' + amount + ' SOL…';
        if (await tryJoin(chain.walletKey())) return;
        mine = chain.newPublicCode();
        st.textContent = 'No one waiting · approve your stake to open a match…';
        const sig = await chain.createMatch(chain.codeToId(mine), amount, me);
        setRoom({ code: mine, role: 'host' });
        VD.toast('STAKE LOCKED', `${amount} SOL is in escrow while we find you an opponent. <a href="${chain.explorer(sig)}" target="_blank" style="color:#f5c84b">View transaction</a>`, 'ok', 6000);
        waitForOpponent(mine);
      } catch (e) { fail(e); }
    });
  } else if (mode !== 'friend' || !r) {
    lock.disabled = true;
    st.textContent = mode === 'online' ? 'Online staking opens when matchmaking goes live.' : 'Create or join a room first.';
  } else {
    const id = chain.codeToId(r.code);
    if (r.role === 'host') {
      st.textContent = 'Room ' + r.code + ' · choose a stake and lock it';
      if (!document.getElementById('vdCode')) {
        const c = document.createElement('button'); c.id = 'vdCode'; c.className = 'vd-btn'; c.style.cssText = 'position:fixed;top:calc(4.5vh + 78px);left:auto;right:3vw;z-index:60;font-size:14px;padding:8px 16px';
        c.innerHTML = 'ROOM CODE · <b style="color:#f5c84b;letter-spacing:.3em">' + r.code + '</b> · COPY';
        c.onclick = () => { navigator.clipboard && navigator.clipboard.writeText(r.code); c.blur(); window.VD && VD.toast('CODE COPIED', r.code + ' is on your clipboard. Send it to your friend.', 'ok', 2500); };
        document.body.appendChild(c);
      }
      chain.fetchMatch(id).then(async m => {   // resume after a reload
        if (m && !m.delegated) { lockAmount(m.stakeSol); lock.textContent = 'LOCKED'; busy = true; waitForGuest(id); }
      }).catch(() => {});
    } else {
      // The button stays usable: pressing it checks the chain right now and joins if the host's stake is there.
      lock.disabled = false; st.textContent = 'Room ' + r.code + ' · checking for the host\'s stake…';
      let found = false, misses = 0; window.__vdNoticeUntil = 0;
      (async () => {
        for (;;) {
          let m = null, err = null;
          try { m = await chain.fetchMatch(id); } catch (e) { err = e; }
          if (m && !m.delegated && m.statusName === 'OPEN') {
            found = true; lockAmount(m.stakeSol); lock.disabled = false;
            const f = await chain.fighters(id).catch(() => ({}));
            setOpp(f.A, m.playerA);
            st.textContent = 'Host locked ' + m.stakeSol + ' SOL · press LOCK STAKE to match it';
            return;
          }
          if (m && (m.joined || m.delegated)) { st.textContent = 'This room is already full.'; return; }
          misses++;
          if (Date.now() > window.__vdNoticeUntil && !busy) st.textContent = err ? 'Can\'t reach Solana right now, retrying… (you can still press LOCK STAKE)'
            : misses < 4 ? 'Room ' + r.code + ' · checking for the host\'s stake…'
            : 'Room ' + r.code + ' · host\'s stake not on-chain yet. Check the code, or press LOCK STAKE to try now.';
          await sleep(2000);
        }
      })();
    }

    async function waitForGuest(id) {
      st.className = 'st'; st.textContent = 'Stake locked · send code ' + r.code + ' to your friend · waiting…';
      for (;;) {
        const m = await chain.fetchMatch(id).catch(() => null);
        if (m && m.joined) {
          const f = await chain.fighters(id).catch(() => ({}));
          setOpp(f.B, m.playerB); return enter(f.B);
        }
        await sleep(2500);
      }
    }

    addEventListener('stakeRequested', async () => {
      if (busy) return; busy = true;
      try {
        await ensureWallet();
        const sol = await chain.balance();
        if (!(amount >= .01)) { busy = false; VD.toast('STAKE TOO LOW', 'Minimum stake is 0.01 SOL.', 'err'); return window.stakeError('failed'); }
        if (sol < amount + .02) { busy = false; return window.stakeError('funds'); }
        if (r.role === 'host') {
          st.textContent = 'Approve the stake in your wallet…';
          const sig = await chain.createMatch(id, amount, me);
          VD.toast('STAKE LOCKED', `${amount} SOL is in escrow. <a href="${chain.explorer(sig)}" target="_blank" style="color:#f5c84b">View transaction</a>`, 'ok', 6000);
          waitForGuest(id);
        } else {
          const cur = await chain.fetchMatch(id).catch(() => undefined);
          if (cur === null) { busy = false; window.__vdNoticeUntil = Date.now() + 8000; st.className = 'st'; st.textContent = 'Room ' + r.code + ' has no locked stake yet. Ask the host to lock theirs (or check the code).'; return; }
          if (cur && (cur.joined || cur.delegated)) { busy = false; st.textContent = 'This room is already full.'; return; }
          if (cur && cur.stakeSol) lockAmount(cur.stakeSol);
          st.textContent = 'Approve the stake in your wallet…';
          const sig = await chain.joinMatch(id, me);
          const f = await chain.fighters(id).catch(() => ({}));
          VD.toast('STAKE LOCKED', `Pot is ${+(amount * 2).toFixed(3)} SOL. <a href="${chain.explorer(sig)}" target="_blank" style="color:#f5c84b">View transaction</a>`, 'ok', 6000);
          enter(f.A);
        }
      } catch (e) { fail(e); }
    });
  }
}
