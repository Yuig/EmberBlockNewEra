/* снег: рисуется только пока первый экран виден */
(()=>{const c=$('#snow'),x=c.getContext('2d'),still=matchMedia('(prefers-reduced-motion:reduce)').matches;let w,h,P=[],on=true,id=0;
const mk=top=>({x:Math.random()*w,y:top?-6:Math.random()*h,r:Math.random()*2.2+.8,v:Math.random()*.7+.35,d:Math.random()*7,a:Math.random()*.55+.3});
const draw=()=>{x.clearRect(0,0,w,h);x.fillStyle='#f4fbff';for(const p of P){x.globalAlpha=p.a;x.beginPath();x.arc(p.x,p.y,p.r,0,7);x.fill()}x.globalAlpha=1};
const f=()=>{for(const p of P){p.y+=p.v;p.d+=.012;p.x+=Math.sin(p.d)*.35;if(p.y>h+6)Object.assign(p,mk(true))}draw();id=on?requestAnimationFrame(f):0};
const rs=()=>{w=c.width=c.offsetWidth;h=c.height=c.offsetHeight;P=Array.from({length:Math.min(110,w/10|0)},()=>mk(false));draw()};
addEventListener('resize',rs);rs();
if(!still)new IntersectionObserver(e=>{on=e[0].isIntersecting;if(on&&!id)id=requestAnimationFrame(f)}).observe(c)})();

/* гирлянда под шириной экрана */
(()=>{const g=$('#garland'),C=['#ff6b78','#ffd36b','#8fdcf8','#6fdfa4'];
const draw=()=>{const w=g.clientWidth,n=Math.max(2,Math.round(w/210)),s=w/n;let d='M0 8',b='',k=0;
for(let i=0;i<n;i++){d+=` Q${s*i+s/2} 48 ${s*(i+1)} 8`;for(const t of [.2,.5,.8]){const px=s*(i+t),py=8+80*t*(1-t);
b+=`<rect x="${px-3}" y="${py}" width="6" height="6" rx="1"/><circle cx="${px}" cy="${py+11}" r="5.5" style="color:${C[k%4]};animation-delay:-${(k%4)*.6}s"/>`;k++}}
g.innerHTML=`<path d="${d}"/>`+b};
addEventListener('resize',draw);draw()})();

