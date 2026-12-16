// Result screens: Proof of Fight card (who you fought, where the match lives on-chain, share)
// and Grudge record (your running wins/losses against each opponent, kept in this browser).
(() => {
  const P = new URLSearchParams(location.search), win = !!document.getElementById('perf');
  const mode = P.get('mode') || 'ai', bet = +(P.get('bet') || 0), tx = P.get('tx');
  const me = (win ? P.get('w') : P.get('me')) || '', opp = ((win ? P.get('vs') : P.get('w')) || '').toUpperCase();
  if (!opp) return;
  const human = mode !== 'ai';
  // Vendetta Seal on the victory banner
  const perf = document.getElementById('perf');
  if (perf && P.get('seal') === '1') { perf.style.display = ''; perf.textContent = P.get('perfect') === '1' ? 'UNTOUCHED · VENDETTA SEALED' : 'VENDETTA SEALED'; }

  // Grudge record: key by opponent (room code for friends, fighter for AI / online)
  const key = human ? `${mode}:${opp}` : `ai:${opp}`;
  const all = JSON.parse(localStorage.getItem('vd.grudge') || '{}'), rec = all[key] || { w: 0, l: 0, streak: 0 };
  const once = 'vd.grudge.seen:' + location.search;
  if (!sessionStorage.getItem(once)) {
    sessionStorage.setItem(once, '1');
    if (win) { rec.w++; rec.streak = rec.streak > 0 ? rec.streak + 1 : 1; } else { rec.l++; rec.streak = rec.streak < 0 ? rec.streak - 1 : -1; }
    all[key] = rec; localStorage.setItem('vd.grudge', JSON.stringify(all));
  }
  const streak = rec.streak >= 2 ? ` · ${rec.streak} WIN STREAK` : rec.streak <= -2 ? ` · ${-rec.streak} LOSSES IN A ROW, SETTLE THE GRUDGE` : '';

  const box = document.createElement('div');
  box.style.cssText = 'margin-top:18px;font:600 14px Rajdhani,sans-serif;letter-spacing:.12em;opacity:.85;line-height:1.7';
  const link = tx ? `<a target="_blank" style="color:#88bbff" href="https://explorer.solana.com/tx/${tx}?cluster=devnet">PROOF ON SOLANA</a>` : (bet ? 'SETTLEMENT PENDING' : 'PRACTICE · NOT ON-CHAIN');
  box.innerHTML = `<div>PROOF OF FIGHT · VS ${human ? 'HUMAN' : 'HOUSE AI'} · ${bet ? bet + ' SOL STAKE · MOVES LOGGED ON THE MAGICBLOCK ROLLUP · ' : ''}${link}
     · <a href="#" id="shr" style="color:#f5c84b">SHARE</a></div>
    <div>GRUDGE VS ${opp}${human ? '' : ' (AI)'} · ${rec.w}W – ${rec.l}L${streak}</div>`;
  (document.querySelector('.btns') || document.body).insertAdjacentElement('afterend', box);
  document.getElementById('shr').onclick = e => {
    e.preventDefault();
    const text = `${win ? 'Won' : 'Lost'} a VENDETTA fight: ${me} vs ${opp} (${human ? 'human' : 'house AI'})${bet ? `, ${bet} SOL on the line` : ''}. Every move on a MagicBlock rollup.${tx ? ' Proof: https://explorer.solana.com/tx/' + tx + '?cluster=devnet' : ''} ${location.origin}`;
    navigator.clipboard && navigator.clipboard.writeText(text).catch(() => {});
    open('https://twitter.com/intent/tweet?text=' + encodeURIComponent(text), '_blank');
    VD.toast('COPIED', 'Fight summary copied to your clipboard.', 'ok', 2500);
  };
})();
