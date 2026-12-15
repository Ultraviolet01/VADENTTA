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
}

// ---------------- Room (friend) ----------------
if (page.startsWith('Room_Screen')) {
  let created = null;
  addEventListener('roomCreated', e => { created = e.detail; });
  // Hosting: rooms live on-chain, so the host picks a fighter and locks the stake first;
  // the friend joins with the code on the stake screen. Hosting starts on the first
  // COPY CODE click (the code is on the clipboard by then).
  $('#copy').addEventListener('click', () => {
    if (!created) return;
    setRoom({ code: created, role: 'host' });
    $('#wait').textContent = 'ROOM ' + created + ' READY · CHOOSE YOUR FIGHTER';
    setTimeout(() => VD.go('Character_Select_3D.html?mode=friend'), 1600);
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

  const showWallet = ({ pk, bal }) => {
    chip.textContent = chain.short(pk) + ' · ' + bal.toFixed(2) + ' SOL'; chip.style.borderColor = '#6fd18b';
    youLine.textContent = 'YOU · ' + chain.short(pk);
  };
  const ensureWallet = async () => chain.walletKey() || (showWallet(await connectAndShow(false)), chain.walletKey());
  connectAndShow(true).then(showWallet).catch(() => {});
  chip.style.cursor = 'pointer';
  chip.onclick = () => connectAndShow(false).then(showWallet).catch(e => VD.error(chain.errKind(e)));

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
    $('#each').textContent = sol + ' SOL'; $('#win').textContent = 'WINNER TAKES ' + +(sol * 2).toFixed(3) + ' SOL';
  };

  if (mode !== 'friend' || !r) {
    lock.disabled = true;
    st.textContent = mode === 'online' ? 'Online staking opens when matchmaking goes live.' : 'Create or join a room first.';
  } else {
    const id = chain.codeToId(r.code);
    if (r.role === 'host') {
      st.textContent = 'Room ' + r.code + ' · choose a stake and lock it';
      chain.fetchMatch(id).then(async m => {   // resume after a reload
        if (m && !m.delegated) { lockAmount(m.stakeSol); lock.textContent = 'LOCKED'; busy = true; waitForGuest(id); }
      }).catch(() => {});
    } else {
      lock.disabled = true; st.textContent = 'Room ' + r.code + ' · waiting for the host to lock their stake…';
      (async () => {
        for (;;) {
          const m = await chain.fetchMatch(id).catch(() => null);
          if (m && !m.delegated && m.statusName === 'OPEN') {
            lockAmount(m.stakeSol); lock.disabled = false;
            const f = await chain.fighters(id).catch(() => ({}));
            setOpp(f.A, m.playerA);
            st.textContent = 'Host locked ' + m.stakeSol + ' SOL · match it to enter';
            return;
          }
          if (m && (m.joined || m.delegated)) { st.textContent = 'This room is already full.'; return; }
          await sleep(2500);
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
        if (sol < amount + .01) { busy = false; return window.stakeError('funds'); }
        if (r.role === 'host') {
          st.textContent = 'Approve the stake in your wallet…';
          const sig = await chain.createMatch(id, amount, me);
          VD.toast('STAKE LOCKED', `${amount} SOL is in escrow. <a href="${chain.explorer(sig)}" target="_blank" style="color:#f5c84b">View transaction</a>`, 'ok', 6000);
          waitForGuest(id);
        } else {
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
