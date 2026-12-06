/* 3D-персонаж из assets/skin.png: сценка «наряжаю ёлку» */
(()=>{const view=$('#view'),world=$('#world'),still=matchMedia('(prefers-reduced-motion:reduce)').matches;
const U=n=>`calc(var(--u)*${n})`;
const node=(parent,x=0,y=0,z=0)=>{const d=document.createElement('div');d.style.transform=`translate3d(${U(x)},${U(y)},${U(z)})`;parent.append(d);return d};
/* коробка w×h×d с центром в (0,0,0); tex — начало на развёртке, size — размер на развёртке */
function box(parent,w,h,d,tex,size,color,off=0){const [tw,th,td]=size||[w,h,d];
  const F=[['front',w,h,tex&&[tex[0]+td,tex[1]+td,tw,th],`translateZ(${U(d/2)})`,1],
   ['back',w,h,tex&&[tex[0]+2*td+tw,tex[1]+td,tw,th],`rotateY(180deg) translateZ(${U(d/2)})`,.9],
   ['right',d,h,tex&&[tex[0],tex[1]+td,td,th],`rotateY(-90deg) translateZ(${U(w/2)})`,.8],
   ['left',d,h,tex&&[tex[0]+td+tw,tex[1]+td,td,th],`rotateY(90deg) translateZ(${U(w/2)})`,.8],
   ['top',w,d,tex&&[tex[0]+td,tex[1],tw,td],`rotateX(90deg) translateZ(${U(h/2)})`,1.15],
   ['bottom',w,d,tex&&[tex[0]+td+tw,tex[1],tw,td],`rotateX(-90deg) translateZ(${U(h/2)})`,.65]];
  for(const [,fw,fh,t,tr,light] of F){const e=document.createElement('div');e.className='f';const s=e.style,L=light*(t?1.04:1),c=L<1?`rgba(0,0,0,${(1-L).toFixed(2)})`:`rgba(255,255,255,${((L-1)*.45).toFixed(2)})`,veil=`linear-gradient(${c},${c})`;
    s.width=U(fw);s.height=U(fh);s.left=U(-fw/2);s.top=U(-fh/2);s.transform=tr;
    if(t){const oy=off&&!['top','bottom'].includes(F.find(f=>f[4]===tr)[0])?off:0;const kx=fw/t[2],ky=fh/t[3];s.backgroundImage=veil+',url(assets/skin.png)';s.backgroundSize=`100% 100%,${U(64*kx)} ${U(64*ky)}`;s.backgroundPosition=`0 0,${U(-t[0]*kx)} ${U(-(t[1]+oy)*ky)}`}
    else s.background=veil+','+color;parent.append(e)}}
const trim=(parent,cx,cy,w,h,u,v,z0,depth,n)=>{for(let i=1;i<=n;i++){const e=document.createElement('div'),s=e.style,z=z0+depth*i/n;
  e.className='f';s.width=U(w);s.height=U(h);s.left=U(-w/2);s.top=U(-h/2);s.transform=`translate3d(${U(cx)},${U(cy)},${U(z)})`;
  s.backgroundImage='url(assets/skin-trim.png)';s.backgroundSize=`${U(64*w/(u[1]))} ${U(64*h/(v[1]))}`;s.backgroundPosition=`${U(-u[0]*w/u[1])} ${U(-v[0]*h/v[1])}`;
  parent.append(e)}};

const FLOOR=16,SLOTS=24,CHANCE=.3,COLORS=['#e0414f','#ffc83d','#3fa9f5','#a45be8','#3fce7a','#ff8a3d'];
const mv=(e,x,y,z,r='')=>{const v=`translate3d(${U(+x.toFixed(3))},${U(+y.toFixed(3))},${U(+z.toFixed(3))}) ${r}`;if(e._t!==v)e.style.transform=e._t=v};
/* игрушка: кубик с блестящей крышкой */
const ball=(parent,color,s=1.7)=>{const g=node(parent);box(g,s,s,s,null,null,color);
  for(const [w,h,x,y,c] of [[s*.4,.55,0,-s/2-.25,'#f5e7b8'],[s*.24,s*.24,-s*.22,-s*.2,'#ffffff']]){const e=document.createElement('div');e.className='f';const t=e.style;t.width=U(w);t.height=U(h);t.left=U(-w/2);t.top=U(-h/2);t.background=c;t.transform=`translate3d(${U(x)},${U(y)},${U(s/2+.07)})`;g.append(e)}return g};

/* ---------- персонаж ---------- */
const hero=node(world),body=node(hero);hero.classList.add('hero3d');
const legs=[[-2,[0,16]],[2,[16,48]]].map(([x,t])=>{const hip=node(body,x,4);box(node(hip,0,3),4,6,4,t,[4,6,4]);const knee=node(hip,0,6);box(node(knee,0,3),3.96,6,3.96,t,[4,6,4],null,6);return{x,hip,knee}});
const torso=node(body,0,4);
box(node(torso,0,-6),8,12,4,[16,16]);trim(torso,0,-6,8,12,[20,8],[20,12],2,.35,3);
const neck=node(torso,0,-12),head=node(neck);
box(node(head,0,-4),8,8,8,[0,0]);trim(head,0,-4,8.5,8.5,[8,8],[8,8],4,.75,5);
const arms=[[-6,[40,16]],[6,[32,48]]].map(([x,t])=>{const sh=node(torso,x,-10);const a=node(sh,0,4);box(a,4,12,4,t);const palm=a.lastChild.style;palm.background='#e9bca4';if(x>0)trim(sh,0,4,4,12,[36,4],[52,12],2,.3,3);return{x,sh}});
const held=node(arms[0].sh,1.2,10.6,1.6);
/* злые брови и значок злости */
const angry=node(head);angry.classList.add('angry');
[[-2,22],[2,-22]].forEach(([x,r])=>{const g=node(angry,x,-4.35,5.05);g.style.transform+=` rotateZ(${r}deg)`;box(g,2.9,.8,.3,null,null,'#1b0d0a')});
const vein=node(angry,5.2,-9.6,4);[[-1,-1],[1,-1],[-1,1],[1,1]].forEach(([x,y])=>{box(node(vein,x*1.15,y*.55),1.5,.55,.55,null,null,'#ff3344');box(node(vein,x*.55,y*1.15),.55,1.5,.55,null,null,'#ff3344')});
/* восклицательный знак при испуге */
const shock=node(neck,7,-8,0);shock.classList.add('shock');box(node(shock,0,-1.2),1.3,3.4,1.3,null,null,'#ffd36b');box(node(shock,0,1.8),1.3,1.3,1.3,null,null,'#ffd36b');

/* ---------- большая ёлка ---------- */
const TX=10,TZ=6.5,W=[17,14.5,12,9.8,7.4,5,2.8],TH=4.4;
const tree=node(world,TX,FLOOR,TZ);
box(node(tree,0,-1.5),3,3,3,null,null,'#6b432a');
box(node(tree,0,-.35),7,.7,7,null,null,'#8a2433');
const tierY=i=>-3-TH*i-TH/2;
W.forEach((w,i)=>{box(node(tree,0,tierY(i)+.35),w,TH-.7,w,null,null,i%2?'#1f7a4e':'#1a6b46');box(node(tree,0,tierY(i)-TH/2+.4),w*.9,.8,w*.9,null,null,'#2f9a63');
  [[-1,1],[1,1],[-1,-1],[1,-1]].forEach(([a,b])=>box(node(tree,a*(w/2-.7),tierY(i)-TH/2+.15,b*(w/2-.7)),1.9,.65,1.9,null,null,'#eef8ff'))});
const star=node(tree,0,-3-TH*W.length-1.6);star.classList.add('star3d');
box(star,1.3,3.8,1.3,null,null,'#ffd36b');box(star,3.8,1.3,1.3,null,null,'#ffd36b');box(star,2.2,2.2,1.5,null,null,'#fff0b0');
const SPOT=[{x:TX-13.5,z:TZ},{x:TX-13,z:TZ+5.5},{x:TX-10.5,z:TZ+8}];
const slots=[
 [0,'l',.18,0],[2,'l',-.2,0],[4,'l',.1,0],[1,'l',-.05,0],
 [3,'l',-.12,0],[0,'l',-.3,0],[5,'l',0,0],[2,'l',.24,0],
 [0,'f',-.36,1],[2,'f',-.28,1],[4,'f',-.2,1],[1,'f',-.14,1],
 [3,'f',-.18,1],[5,'f',-.15,1],[0,'f',-.08,1],[1,'f',-.38,1],
 [0,'f',.22,2],[2,'f',.1,2],[4,'f',.22,2],[1,'f',.24,2],
 [6,'f',0,2],[3,'f',.24,2],[0,'r',.1,2],[2,'r',.15,2]
].map(([t,side,k,at])=>{const w=W[t],o=w/2+.9,y=tierY(t)+.7+((t+at)%2?-.5:.4);
  return{y,at,x:side=='f'?w*k:side=='l'?-o:o,z:side=='f'?o:w*k}});
const hung=[];

/* ---------- коробка с игрушками ---------- */
const BX=-14.4,BZ=4.6;
const crate=node(world,BX,FLOOR,BZ);
box(node(crate,0,-.3),7.4,.6,6.4,null,null,'#8c5c30');
[[0,3,7.4,.5],[0,-3,7.4,.5],[3.5,0,.5,6],[-3.5,0,.5,6]].forEach(([x,z,w,d])=>box(node(crate,x,-2.1,z),w,3.6,d,null,null,'#b47b43'));
box(node(crate,0,-2.2,3.32),7.45,.8,.1,null,null,'#e0414f');
[[-5.1,32],[5.1,-32]].forEach(([x,r])=>{const f=node(crate,x,-3.1);f.style.transform+=` rotateZ(${r}deg)`;box(f,3.2,.35,6,null,null,'#c28a50')});
[[-1.9,-1.3,0],[.5,.9,1],[2,-.9,2],[-.9,1.3,3],[1,-1.5,4],[-2.2,1,5]].forEach(([x,z,c],i)=>mv(ball(crate,COLORS[c],1.9),x,-3.3-(i%3)*.35,z,`rotateY(${i*27}deg)`));

/* ---------- позы и сценарий ---------- */
const yawTo=(x,z)=>Math.atan2(x,z)*180/Math.PI;
const HOME={x:-5,z:0},NEAR={x:-1.4,z:1.5};
const toBox=yawTo(BX-HOME.x,BZ-HOME.z),toTree=yawTo(TX-NEAR.x,TZ-NEAR.z);
/* ra — рука с игрушкой, la — вторая; 0 вниз, 90 вперёд, 180 вверх */
const P={x:HOME.x,z:HOME.z,yaw:20,sit:0,lean:0,ra:0,la:0,rz:0,lz:0,hp:0,hy:0,up:0,fall:0};
let front=0,shake=0,stomp=0,walk=0,mad=false,ry=-6;
const caption=document.createElement('p');caption.className='score';view.append(caption);
const score=()=>caption.textContent=`🎄 Игрушек на ёлке: ${hung.length} из ${SLOTS}`;
const state=s=>view.dataset.state=s;
const S=(d,to={},o={})=>({d,to,...o});
const REST={sit:0,lean:0,ra:0,la:0,rz:0,lz:0,hp:0,hy:0,up:0};

let holding=null,junk=[];
const take=()=>{holding=ball(held,COLORS[hung.length%COLORS.length])};
const drop=()=>{if(holding){holding.remove();holding=null}};
let flying=[];
function handPos(){const r=P.ra*Math.PI/180,l=P.lean*Math.PI/180,a=P.yaw*Math.PI/180,lx=-4.8,lz=10.6*Math.sin(r)+14*Math.sin(l)+1.6;
  return{x:P.x+lx*Math.cos(a)+lz*Math.sin(a),y:-6+12-12*Math.cos(P.sit*72*Math.PI/180)+14*(1-Math.cos(l))-P.up+10.6*Math.cos(r),z:P.z-lx*Math.sin(a)+lz*Math.cos(a)}}
const hang=()=>{if(!holding)return;const c=COLORS[hung.length%COLORS.length],q=slots[hung.length],b=ball(tree,c),h=handPos();drop();
  const a={x:h.x-TX,y:h.y-FLOOR,z:h.z-TZ};mv(b,a.x,a.y,a.z);flying.push({b,a,q,t:0});hung.push({el:b,q,c});score()};
function fly(dt){flying=flying.filter(f=>{if(!f.b.isConnected)return false;f.t=Math.min(1,f.t+dt/.4);const k=f.t*f.t*(3-2*f.t),m=n=>f.a[n]+(f.q[n]-f.a[n])*k;mv(f.b,m('x'),m('y')-Math.sin(Math.PI*k)*2.2,m('z'));return f.t<1})}
/* в левой руке запас игрушек на этот подход */
const bunch=node(arms[1].sh,-.6,11.4,1.4);let spare=[];
const stock=n=>{spare.splice(0).forEach(e=>e.remove());for(let i=0;i<n;i++){const b=ball(bunch,COLORS[(hung.length+1+i)%COLORS.length],1.4);mv(b,(i-1)*.9,i%2*-1,i*.35);spare.push(b)}};
/* поза руки под высоту ветки */
function reach(sy){const sit=Math.max(0,Math.min(1,(sy-1)/9)),lean=sit*26+6,low=12-12*Math.cos(sit*72*Math.PI/180),sh=-6+low+14*(1-Math.cos(lean*Math.PI/180)),up=Math.max(0,Math.min(3,-15-sy));
  const ra=Math.max(25,Math.min(172,Math.acos(Math.max(-1,Math.min(1,(sy-(sh-up))/10.6)))*180/Math.PI));
  return{sit,lean,up,ra,hp:Math.max(-24,Math.min(18,(sy+8)*1.4))}}
/* игрушки разлетаются по полу */
function scatter(){flying=[];stock(0);const loose=hung.map(o=>({c:o.c,x:TX+o.q.x,y:FLOOR+o.q.y,z:TZ+o.q.z}));
  if(holding)loose.push({c:COLORS[hung.length%COLORS.length],x:P.x+6,y:-6,z:P.z+4});
  hung.splice(0).forEach(o=>o.el.remove());drop();score();
  loose.forEach(o=>{const el=ball(world,o.c);junk.push({el,...o,vx:(Math.random()-.4)*22,vy:-6-Math.random()*14,vz:Math.random()*9,r:0,vr:(Math.random()-.5)*500});mv(el,o.x,o.y,o.z)})}
const clean=()=>{junk.splice(0).forEach(o=>o.el.remove())};
function physics(dt){for(const o of junk){if(o.rest)continue;o.vy+=55*dt;o.x+=o.vx*dt;o.y+=o.vy*dt;o.z+=o.vz*dt;o.r+=o.vr*dt;
  if(o.y>FLOOR-1.1){o.y=FLOOR-1.1;o.vy*=-.42;o.vx*=.68;o.vz*=.68;o.vr*=.6;if(Math.abs(o.vy)<3)o.rest=true}
  o.x=Math.max(-22,Math.min(24,o.x));mv(o.el,o.x,o.y,o.z,`rotateZ(${o.rest?0:o.r}deg)`)}}

function* standUp(){state('restore');mad=false;front=0;
  yield S(.7,{...REST,x:NEAR.x,z:NEAR.z,yaw:toTree},{walk:1});
  yield S(.55,{sit:.85,lean:30,ra:75,la:75,hp:10});
  yield S(1.15,{sit:0,lean:0,ra:128,la:128,hp:-8,fall:0});
  clean();yield S(.45,{ra:0,la:0,hp:0});yield S(.7)}
const PER=4;let doom=-1,fresh=true;
function* walkTo(p,o={}){const dx=p.x-P.x,dz=p.z-P.z,d=Math.hypot(dx,dz);if(d<.8)return;
  yield S(Math.max(.45,d/15),{...REST,...o,x:p.x,z:p.z,yaw:yawTo(dx,dz)},{walk:1})}
function* decorate(){
  while(true){
    while(hung.length<SLOTS){
      if(fresh){fresh=false;doom=Math.random()<CHANCE?Math.floor(Math.random()*SLOTS):-1}
      const left=Math.min(PER-hung.length%PER,SLOTS-hung.length);
      state('toBox');stock(0);drop();yield* walkTo(HOME);
      yield S(.35,{...REST,yaw:toBox});
      state('take');yield S(.55,{sit:1,lean:22,ra:46,la:40,hp:8});
      yield S(.2,{ra:30,la:26},{end:()=>{take();stock(left-1)}});yield S(.25,{ra:46,la:34});
      yield S(.45,{sit:0,lean:0,ra:55,la:42,hp:0});
      let fell=false;
      for(let i=0;i<left;i++){const q=slots[hung.length],at=SPOT[q.at],tx=TX+q.x,tz=TZ+q.z;
        if(!holding){const b=spare.pop();b&&b.remove();take()}
        state('toTree');yield* walkTo(at,{ra:62,la:42});
        const bear=yawTo(tx-at.x,tz-at.z)+Math.atan(4.8/Math.hypot(tx-at.x,tz-at.z))*180/Math.PI;
        state('hang');yield S(.5,{...REST,...reach(FLOOR+q.y),la:42,yaw:bear});
        if(hung.length===doom){doom=-1;fell=true;yield* accident();break}
        yield S(.22,{lean:reach(FLOOR+q.y).lean+4},{end:hang});yield S(.2)}
      if(fell)fresh=true}
    state('done');stock(0);star.classList.add('lit');
    yield* walkTo(HOME);yield S(.5,{...REST,yaw:front},{face:true});
    for(let i=0;i<3;i++){yield S(.3,{ra:0,la:0,rz:152,lz:-152,up:3.2,hp:-10});yield S(.3,{rz:122,lz:-122,up:0,hp:0})}
    yield S(3.5,{ra:0,la:0,rz:0,lz:0});
    star.classList.remove('lit');hung.splice(0).forEach(o=>o.el.remove());fresh=true;score()}}
/* неудачная попытка: 30% */
function* accident(){state('accident');
  yield S(.18,{lean:16,ra:152},{end:()=>{shake=1}});
  yield S(.7,{lean:-4,ra:120,la:90,hp:-20});
  yield S(.75,{fall:1,x:NEAR.x-2.4,lean:-14,ra:165,la:165,hp:-24,up:1.4},{ease:'in',start:()=>{shake=0},end:scatter});
  yield S(.22,{up:0,sit:.25});
  yield S(.9,{ra:158,la:158,rz:-24,lz:24,hp:-6,sit:.1,lean:0});
  yield S(1.1,{ra:0,la:0,rz:0,lz:0,hp:26,lean:12,sit:0});
  yield* standUp()}
/* нажали на персонажа */
function* scared(){state('scared');fresh=true;shock.classList.add('on');shake=0;
  if(P.fall<.5)scatter();
  yield S(.2,{sit:0,lean:-16,ra:150,la:150,rz:34,lz:-34,up:5,hp:-26,hy:0},{ease:'out'});
  yield S(.65,{up:0,fall:1,x:Math.min(P.x,NEAR.x-2.4),sit:.3},{ease:'in',end:scatter});
  yield S(.55,{sit:.1,lean:-6});
  shock.classList.remove('on');state('turn');
  yield S(.8,{...REST,x:HOME.x+1,z:2.5,yaw:front,fall:1},{face:true,walk:1});
  state('angry');mad=true;stomp=1;
  yield S(.25,{lean:9,ra:-22,la:-22,rz:14,lz:-14,hp:8},{face:true});
  yield S(2.1,{},{face:true});
  yield S(.3,{ra:112,lean:12},{face:true,start:()=>{stomp=0}});
  for(let i=0;i<3;i++){yield S(.15,{ra:96},{face:true});yield S(.15,{ra:122},{face:true})}
  stomp=1;yield S(1.3,{ra:-22,lean:9},{face:true});stomp=0;
  mad=false;yield S(.8,{...REST,hp:24});
  yield* standUp()}
function* run(first){yield* first;yield* decorate()}

let script=run(decorate()),cur=null,from=null,t0=0;
const EASE={in:k=>k*k*k,out:k=>1-(1-k)**3,io:k=>k<.5?4*k*k*k:1-(-2*k+2)**3/2};
function advance(dt){let guard=0;
  while(guard++<20){if(!cur){cur=script.next().value;from={...P};t0=0;cur.start&&cur.start()}
    t0+=dt;dt=0;const k=Math.min(1,t0/cur.d),e=EASE[cur.ease||'io'](k),to=cur.face?{...cur.to,yaw:front}:cur.to;
    for(const key in to){let target=to[key];if(key==='yaw')target=from.yaw+((target-from.yaw+540)%360-180);P[key]=from[key]+(target-from[key])*e}
    if(cur.face&&!('yaw' in cur.to))P.yaw=front;
    if(k<1)return;const done=cur;cur=null;done.end&&done.end()}}

const D={...P};let phase=0,amp=0,carry=0,lastX=P.x,lastZ=P.z,sdt=0;
function smooth(dt){const k=still?1:1-Math.exp(-dt*14);
  for(const n in D){let d=P[n]-D[n];if(n==='yaw')d=((d+540)%360+360)%360-180;D[n]+=d*k}
  const moved=Math.hypot(D.x-lastX,D.z-lastZ);lastX=D.x;lastZ=D.z;phase+=moved*.42;
  const goal=dt?Math.min(1,moved/dt/9):0;amp+=(goal-amp)*(1-Math.exp(-dt*10));carry+=((holding?1:0)-carry)*(1-Math.exp(-dt*10))}
function draw(t){smooth(sdt);const P2=D;const w=Math.sin(t/75),breathe=Math.sin(t/700);walk=amp;
  const shiver=view.dataset.state==='scared'?Math.sin(t/22)*.35:mad?Math.sin(t/28)*.18:0;
  const sit=D.sit,th=sit*72,low=12-12*Math.cos(th*Math.PI/180);
  mv(hero,D.x+shiver,-D.up-(Math.abs(Math.sin(phase))*.65*walk),D.z,`rotateY(${D.yaw}deg)`);
  mv(body,0,low,0);
  legs.forEach((l,i)=>{const side=i?-1:1,step=walk*Math.sin(phase)*34*side,st=stomp&&!i?Math.max(0,Math.sin(t/95)):0;
    mv(l.hip,l.x,4,0,`rotateX(${th+step+st*46}deg)`);mv(l.knee,0,6,0,`rotateX(${-2*th-Math.max(0,-step)*.7-st*70}deg)`)});
  mv(torso,0,4,0,`rotateX(${-D.lean}deg)`);
  arms.forEach((a,i)=>{const swing=walk*Math.sin(phase)*24*(i?1:-1)*(1-carry*.8),fist=mad&&D.ra<0?w*5:0;
    mv(a.sh,a.x,-10,0,`rotateX(${(i?D.la:D.ra)+swing+fist+breathe*1.5}deg) rotateZ(${i?D.lz:D.rz}deg)`)});
  mv(head,0,0,0,`rotateY(${D.hy+(mad?Math.sin(t/60)*7:0)}deg) rotateX(${-D.hp}deg)`);
  const wob=shake?Math.sin(t/55)*5:0,f=D.fall;
  mv(tree,TX-5*f,FLOOR-3.5*f,TZ-2*f,`rotateY(17deg) rotateZ(${f*80+wob}deg) rotateY(-17deg)`);
  angry.classList.toggle('on',mad);if(mad){const s=1+Math.abs(Math.sin(t/130))*.35;vein.style.transform=`translate3d(${U(5.2)},${U(-9.6)},${U(4)}) scale3d(${s},${s},${s})`}
  if(shock.classList.contains('on'))mv(shock,7,-8,0,`rotateY(${-D.yaw-ry}deg)`);
  world.style.transform=`rotateX(-9deg) rotateY(${ry}deg)`}

/* ---------- управление ---------- */
let v=0,drag=false,lx=0,sx=0,last=-1e9,onHero=false;
const scare=()=>{if(['scared','turn','angry'].includes(view.dataset.state))return;script=run(scared());cur=null;if(still)playOnce()};
view.addEventListener('pointerdown',e=>{drag=true;lx=sx=e.clientX;v=0;onHero=!!(e.target.closest&&e.target.closest('.hero3d'));view.setPointerCapture(e.pointerId)});
view.addEventListener('pointermove',e=>{if(!drag){view.classList.toggle('poke',!!(e.target.closest&&e.target.closest('.hero3d')));return}v=(e.clientX-lx)*.5;lx=e.clientX;ry+=v;if(still)draw(0)});
view.addEventListener('pointerup',e=>{drag=false;last=performance.now();if(onHero&&Math.abs(e.clientX-sx)<8){v=0;scare()}onHero=false});
view.addEventListener('pointercancel',()=>{drag=false;onHero=false;last=performance.now()});
view.addEventListener('keydown',e=>{const k={ArrowLeft:-15,ArrowRight:15}[e.key];if(k){ry+=k;v=0;last=performance.now();e.preventDefault();if(still)draw(0)}
  if(e.key==='Enter'||e.key===' '){e.preventDefault();scare()}});
score();
if(still){
  /* без анимации: спокойная картинка, а по нажатию — злая поза на несколько секунд */
  Object.assign(P,{yaw:toTree,x:NEAR.x,z:NEAR.z,ra:115,la:20});for(let i=0;i<SLOTS;i++){const q=slots[i],b=ball(tree,COLORS[i%6]);mv(b,q.x,q.y,q.z);hung.push({el:b,q,c:COLORS[i%6]})}score();take();state('idle');draw(0);
  var playOnce=()=>{clean();scatter();Object.assign(P,REST,{fall:1,yaw:-ry,x:HOME.x+1,z:2.5,ra:112,la:-22,lean:10});front=-ry;mad=true;state('angry');draw(0);
    setTimeout(()=>{mad=false;clean();Object.assign(P,REST,{fall:0,yaw:20,x:HOME.x,z:HOME.z});state('idle');draw(0)},3500)};
}else{let prev=performance.now();
  const tick=t=>{const dt=Math.max(0,Math.min(.05,(t-prev)/1000));prev=t;
    if(!drag){ry+=v;v*=.93;if(t-last>3500){const goal=360*Math.round(ry/360)-6+Math.sin(t/3000)*5;ry+=(goal-ry)*.04}}
    front=-ry;advance(dt);physics(dt);fly(dt);sdt=dt;draw(t);requestAnimationFrame(tick)};
  requestAnimationFrame(tick)}
})();
