// PC-only notice: VENDETTA needs a keyboard and a browser wallet extension, so phones and
// tablets get a full-screen card asking them to open the game on a computer (with a copy-link button).
(function () {
  const ua = navigator.userAgent || '';
  const touchOnly = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
  const ipad = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
  if (!(/Android|iPhone|iPad|iPod|Mobile|Silk|Kindle/i.test(ua) || ipad || touchOnly || innerWidth < 760)) return;
  const url = location.origin + '/';
  const d = document.createElement('div');
  d.id = 'vd-pconly';
  d.innerHTML = `<div style="font:900 clamp(34px,11vw,64px) Cinzel,serif;letter-spacing:.08em;background:linear-gradient(180deg,#fff4e0,#f5c84b 45%,#a8743a 65%,#5a3416);-webkit-background-clip:text;color:transparent">VENDETTA</div>
    <div style="margin-top:6px;letter-spacing:.5em;color:#ff8a2a;font-weight:700;font-size:13px">BLOOD &amp; STAKES</div>
    <div style="margin:34px 0 10px;font-weight:700;letter-spacing:.22em;font-size:20px">PC ONLY</div>
    <div style="max-width:340px;opacity:.8;line-height:1.45;font-size:16px;letter-spacing:.04em">This is a keyboard fighting game with a Solana wallet extension, so it runs on a laptop or desktop. Open this link on your computer:</div>
    <div style="margin:20px 0 14px;padding:10px 16px;border:1.5px solid #a8743a;font-weight:700;letter-spacing:.06em;word-break:break-all">${url.replace(/^https?:\/\//, '')}</div>
    <button id="vd-pccopy" style="font:700 16px Rajdhani,sans-serif;letter-spacing:.25em;color:#14110f;background:#ff8a2a;border:0;padding:12px 26px;cursor:pointer">COPY LINK</button>`;
  d.style.cssText = 'position:fixed;inset:0;z-index:100000;background:radial-gradient(ellipse at 50% 35%,#3a2416,#0b0908 70%);color:#f3e9dc;font-family:Rajdhani,sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:28px';
  const show = () => {
    document.body.appendChild(d); document.documentElement.style.overflow = 'hidden';
    const b = document.getElementById('vd-pccopy');
    b.onclick = () => (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(() => { b.textContent = 'LINK COPIED'; }, () => { b.textContent = url; });
  };
  document.body ? show() : addEventListener('DOMContentLoaded', show);
  window.VD_PC_BLOCKED = true;
})();
