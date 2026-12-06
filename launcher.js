/* переключатель снимков: сам листает, пока не нажали */
(()=>{const tabs=$$('.shottabs button'),img=$('#shot'),cap=$('#caption'),screen=$('#screen');let i=0,auto=!still;
const show=n=>{i=n;const b=tabs[n];tabs.forEach(x=>x.setAttribute('aria-pressed',x===b));img.classList.add('out');
 setTimeout(()=>{img.src=`assets/shots/${b.dataset.shot}.png`;img.alt='Экран лаунчера: '+b.textContent;cap.textContent=b.dataset.text;const ready=()=>img.classList.remove('out');img.decode().then(ready,ready)},220)};
tabs.forEach((b,n)=>b.onclick=()=>{auto=false;show(n)});for(const b of tabs){new Image().src=`assets/shots/${b.dataset.shot}.png`}
setInterval(()=>{if(auto&&!document.hidden&&!screen.matches(':hover'))show((i+1)%tabs.length)},5000);
screen.addEventListener('pointermove',e=>{if(still||!mouse)return;const r=screen.getBoundingClientRect();screen.style.transform=`perspective(1400px) rotateX(${((.5-(e.clientY-r.top)/r.height)*5).toFixed(2)}deg) rotateY(${(((e.clientX-r.left)/r.width-.5)*6).toFixed(2)}deg)`});
screen.addEventListener('pointerleave',()=>screen.style.transform='')})();
