(function(){
document.body.classList.add('vd-bars');
const b=document.createElement('div');b.className='vd-brand';b.textContent='VENDETTA';document.body.appendChild(b);
const dk=document.createElement('div');dk.id='vd-desk';dk.textContent='BEST PLAYED ON DESKTOP';document.body.appendChild(dk);if(innerWidth<760)dk.style.display='flex';
const cv=document.createElement('canvas');cv.id='vd-embers';document.body.prepend(cv);const g=cv.getContext('2d');let W,H;const fit=()=>{W=cv.width=innerWidth;H=cv.height=innerHeight};fit();addEventListener('resize',fit);
const col=document.body.dataset.ember||'#ff8a2a';const E=Array.from({length:80},()=>({x:Math.random(),y:Math.random(),v:.4+Math.random(),s:Math.random()}));let t=0;
(function L(){t+=.016;g.clearRect(0,0,W,H);for(const p of E){p.y-=.001*p.v;p.x+=Math.sin(t+p.s*9)*.0005;if(p.y<0){p.y=1;p.x=Math.random()}g.globalAlpha=.2+.5*Math.abs(Math.sin(t*2+p.s*20));g.fillStyle=col;g.beginPath();g.arc(p.x*W,p.y*H,1+p.s*1.8,0,7);g.fill()}g.globalAlpha=1;requestAnimationFrame(L)})();
const box=document.createElement('div');box.className='vd-toasts';document.body.appendChild(box);
const ICON={err:'✕',ok:'✓',info:'◆'};
window.VD={toast(title,msg,kind='info',ms=4200){const e=document.createElement('div');e.className='vd-toast '+kind;e.innerHTML=`<i>${ICON[kind]||'◆'}</i><div><b>${title}</b><span>${msg||''}</span></div>`;box.appendChild(e);setTimeout(()=>{e.classList.add('out');setTimeout(()=>e.remove(),300)},ms)},
 ERR:{rejected:['TRANSACTION REJECTED','You declined the signature in your wallet. Nothing was charged.'],failed:['TRANSACTION FAILED','The network did not confirm it. Your SOL is safe; try again.'],funds:['NOT ENOUGH SOL','Add devnet SOL to your wallet or pick a smaller stake.'],left:['OPPONENT DISCONNECTED','The match was cancelled. Both stakes are being refunded.'],nowallet:['WALLET NOT CONNECTED','Connect a wallet to stake. Fighting the AI is free.']},
 error(k){const e=this.ERR[k];if(e)this.toast(e[0],e[1],'err',5200)},
 go(url){document.body.style.transition='opacity .4s';document.body.style.opacity=0;setTimeout(()=>location.href=url,400)}};
})();
window.VD=window.VD||{};VD.brand=function(word,sub,ms=1600){const e=document.createElement('div');e.className='vd-brandstamp';e.innerHTML=`<div class="w">${word}</div>${sub?`<div class="s">${sub}</div>`:''}`;document.body.appendChild(e);
 for(let i=0;i<46;i++){const s=document.createElement('div');s.className='vd-spark';const cx=innerWidth/2,cy=innerHeight/2,a=Math.random()*6.28,v=200+Math.random()*520;s.style.left=cx+'px';s.style.top=cy+'px';document.body.appendChild(s);
  s.animate([{transform:'translate(0,0)',opacity:1},{transform:`translate(${Math.cos(a)*v}px,${Math.sin(a)*v*.55+120}px)`,opacity:0}],{duration:700+Math.random()*600,easing:'cubic-bezier(.2,.8,.3,1)',delay:120}).onfinish=()=>s.remove()}
 document.body.animate([{transform:'translate(0,0)'},{transform:'translate(-6px,4px)'},{transform:'translate(5px,-3px)'},{transform:'translate(0,0)'}],{duration:260,delay:120});
 setTimeout(()=>{e.classList.add('out');setTimeout(()=>e.remove(),450)},ms)};