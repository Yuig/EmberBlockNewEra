/* общее: помощники, Modrinth, ZIP, живые кнопки и фон */
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const still=matchMedia('(prefers-reduced-motion:reduce)').matches,mouse=matchMedia('(hover:hover)').matches;
const API='https://api.modrinth.com/v2';
const get=async u=>{const r=await fetch(API+u);if(!r.ok)throw new Error('Modrinth ответил с ошибкой '+r.status);return r.json()};
const CRC=Uint32Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0});
const crc32=b=>{let c=~0;for(let i=0;i<b.length;i++)c=CRC[(c^b[i])&255]^(c>>>8);return ~c>>>0};
/* entries: {name:Uint8Array, data:Uint8Array (уже сжатые, если method=8), method, crc, size} */
function makeZip(entries){const out=[],cen=[];let off=0,clen=0;
  for(const e of entries){const h=new DataView(new ArrayBuffer(30));h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x800,true);h.setUint16(8,e.method,true);h.setUint16(12,33,true);
    h.setUint32(14,e.crc,true);h.setUint32(18,e.data.length,true);h.setUint32(22,e.size,true);h.setUint16(26,e.name.length,true);out.push(h,e.name,e.data);
    const c=new DataView(new ArrayBuffer(46));c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);new Uint8Array(c.buffer).set(new Uint8Array(h.buffer,4,26),6);c.setUint32(42,off,true);cen.push(c,e.name);
    off+=30+e.name.length+e.data.length;clen+=46+e.name.length}
  const z=new DataView(new ArrayBuffer(22));z.setUint32(0,0x06054b50,true);z.setUint16(8,entries.length,true);z.setUint16(10,entries.length,true);z.setUint32(12,clen,true);z.setUint32(16,off,true);
  return new Blob([...out,...cen,z],{type:'application/zip'})}
const stored=(name,data)=>({name:new TextEncoder().encode(name),data,method:0,crc:crc32(data),size:data.length});
const save=(blob,name)=>{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)};
/* ---------- меню: подсветка плавно переезжает между пунктами ---------- */
(()=>{const nav=$('.nav'),pill=$('.nav i'),cur=$('.nav a[aria-current]');
const to=a=>{if(!a)return;pill.style.width=a.offsetWidth+'px';pill.style.transform=`translateX(${a.offsetLeft}px)`};
requestAnimationFrame(()=>to(cur));document.fonts&&document.fonts.ready.then(()=>to(cur));addEventListener('resize',()=>to(cur));
$$('.nav a').forEach(a=>a.addEventListener('pointerenter',()=>to(a)));nav.addEventListener('pointerleave',()=>to(cur))})();

/* ---------- живые кнопки и карточки ---------- */
const LIVE='.pcard:not(.off),.mcard:not(.off),.tile,.cos,.feat';
const BTN='.btn,.pbtn,.vchips button,.chip,.nav a';
let hot=null;
document.addEventListener('pointermove',e=>{
  const c=e.target.closest&&e.target.closest(LIVE+',.pbox,.glass');
  if(hot&&hot!==c){hot.style.removeProperty('--rx');hot.style.removeProperty('--ry')}
  hot=c;if(!c)return;const r=c.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;
  c.style.setProperty('--mx',e.clientX-r.left+'px');c.style.setProperty('--my',e.clientY-r.top+'px');
  if(!still&&mouse&&c.matches(LIVE)){c.style.setProperty('--rx',((.5-y)*9).toFixed(2)+'deg');c.style.setProperty('--ry',((x-.5)*11).toFixed(2)+'deg')}
  const b=e.target.closest(BTN);if(b){const q=b.getBoundingClientRect();b.style.setProperty('--bx',e.clientX-q.left+'px');b.style.setProperty('--by',e.clientY-q.top+'px')}},{passive:true});
/* искры внутри карточки, пока на неё наведена мышь */
const sparking=new WeakMap();
function sparks(c){if(still||sparking.has(c))return;const layer=document.createElement('span');layer.className='sparks';layer.setAttribute('aria-hidden','true');c.append(layer);
  const add=()=>{const s=document.createElement('i'),z=2+Math.random()*4|0;s.style.cssText=`left:${6+Math.random()*88}%;width:${z}px;height:${z}px;--dx:${(Math.random()-.5)*30|0}px;animation-duration:${1+Math.random()*1.3}s`;layer.append(s);setTimeout(()=>s.remove(),2400)};
  for(let i=0;i<5;i++)setTimeout(add,i*70);const id=setInterval(add,150);sparking.set(c,id);
  const stop=()=>{clearInterval(id);sparking.delete(c);setTimeout(()=>layer.remove(),700);c.removeEventListener('pointerleave',stop)};c.addEventListener('pointerleave',stop)}
document.addEventListener('pointerover',e=>{const c=e.target.closest&&e.target.closest(LIVE);if(c&&mouse)sparks(c)});
/* волна и разлёт искр при нажатии */
function burst(x,y,n=14,colors=['#8b5cf6','#e56bd8','#ffc447','#fff']){if(still)return;for(let i=0;i<n;i++){const p=document.createElement('i');p.className='pop';const a=Math.PI*2*i/n+Math.random(),d=30+Math.random()*60;
  p.style.cssText=`left:${x}px;top:${y}px;background:${colors[i%colors.length]};--x:${Math.cos(a)*d|0}px;--y:${Math.sin(a)*d|0}px`;document.body.append(p);setTimeout(()=>p.remove(),750)}}
document.addEventListener('pointerdown',e=>{const b=e.target.closest&&e.target.closest(LIVE+','+BTN);if(b&&!b.disabled)burst(e.clientX,e.clientY,b.matches(BTN)?9:16)});
/* фон: медленно поднимающиеся пиксельные искры */
(()=>{if(still)return;const c=document.createElement('canvas');c.id='embers';c.setAttribute('aria-hidden','true');document.body.prepend(c);const g=c.getContext('2d');let W,H,P;
const mk=low=>({x:Math.random()*W,y:low?H+8:Math.random()*H,s:Math.random()<.2?4:Math.random()<.5?3:2,v:.15+Math.random()*.45,d:Math.random()*7,c:['#8b5cf6','#e56bd8','#ffc447','#ff7a1a'][Math.random()*4|0]});
const size=()=>{W=c.width=innerWidth;H=c.height=innerHeight;P=Array.from({length:Math.min(70,W/22|0)},()=>mk(false))};addEventListener('resize',size);size();
(function f(){requestAnimationFrame(f);g.clearRect(0,0,W,H);for(const p of P){p.y-=p.v;p.d+=.015;p.x+=Math.sin(p.d)*.3;if(p.y<-8)Object.assign(p,mk(true));g.globalAlpha=.25+.3*Math.abs(Math.sin(p.d*2));g.fillStyle=p.c;g.fillRect(p.x|0,p.y|0,p.s,p.s)}g.globalAlpha=1})()})();
/* появление блоков при прокрутке */
(()=>{const io=new IntersectionObserver(list=>list.forEach(x=>{if(x.isIntersecting){x.target.classList.add('seen');io.unobserve(x.target)}}),{threshold:.12});$$('.reveal').forEach(e=>io.observe(e))})();
/* слизняк на холсте: следит за мышью и моргает */
const pointer={x:innerWidth/2,y:innerHeight/2};addEventListener('pointermove',e=>{pointer.x=e.clientX;pointer.y=e.clientY},{passive:true});
function lookAt(canvas,ex,ey){const r=canvas.getBoundingClientRect(),x=r.left+r.width*ex,y=r.top+r.height*ey,dx=pointer.x-x,dy=pointer.y-y,d=Math.hypot(dx,dy)||1,k=Math.min(1,d/140);return[dx/d*k,dy/d*k]}
const blinking=t=>(t%3.7)<.13||(t%11.3)<.12;
/* цикл только пока холст виден */
function animate(canvas,frame){let seen=true,id=0,last=performance.now(),t=0;const loop=now=>{const dt=Math.min(.05,(now-last)/1000);last=now;t+=dt;frame(still?0:t,still?0:dt);id=seen&&!still?requestAnimationFrame(loop):0};
  new IntersectionObserver(e=>{seen=e[0].isIntersecting;if(seen&&!id){last=performance.now();id=requestAnimationFrame(loop)}}).observe(canvas);id=requestAnimationFrame(loop);return()=>{if(still)frame(0,0)}}
/* маленький слизняк в шапке и других местах */
$$('canvas[data-slug]').forEach(c=>{c.width=Slug.W;c.height=Slug.H+4;const g=c.getContext('2d');let joy=0;const redraw=animate(c,(t,dt)=>{joy=Math.max(0,joy-dt);const[lx,ly]=lookAt(c,.7,.3);g.clearRect(0,0,c.width,c.height);Slug.draw(g,0,4,{t,lx,ly,blink:blinking(t),happy:joy>0,hat:c.dataset.slug||null})});
  c.addEventListener('pointerdown',()=>{joy=1.6;redraw()})});
