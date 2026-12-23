/* «Живой лаунчер»: интерактивная комната — это второе меню лаунчера. */
(()=>{const room=$('#room'),view=$('#rview'),W=$('#rworld'),say=t=>$('#say').textContent=t,still=matchMedia('(prefers-reduced-motion:reduce)').matches;
const U=n=>`calc(var(--u)*${n})`;
const mv=(e,x,y,z,r='')=>{e.style.transform=`translate3d(${U(x)},${U(y)},${U(z)}) ${r}`};
const node=(p,x=0,y=0,z=0,r='')=>{const d=document.createElement('div');mv(d,x,y,z,r);p.append(d);return d};
const face=(p,w,h,tr,bg,light=1)=>{const e=document.createElement('div'),s=e.style;e.className='f';s.width=U(w);s.height=U(h);s.left=U(-w/2);s.top=U(-h/2);s.transform=tr;s.background=bg;s.filter=`brightness(${light})`;p.append(e);return e};
const SIDES=(w,h,d)=>[[w,h,`translateZ(${U(d/2)})`,1],[w,h,`rotateY(180deg) translateZ(${U(d/2)})`,.8],[d,h,`rotateY(-90deg) translateZ(${U(w/2)})`,.72],[d,h,`rotateY(90deg) translateZ(${U(w/2)})`,.72],[w,d,`rotateX(90deg) translateZ(${U(h/2)})`,1.14],[w,d,`rotateX(-90deg) translateZ(${U(h/2)})`,.55]];
const box=(p,w,h,d,c)=>SIDES(w,h,d).map(([a,b,t,l])=>face(p,a,b,t,c,l));
const cube=(p,x,y,z,w,h,d,c)=>{const n=node(p,x,y,z);box(n,w,h,d,c);return n};
/* коробка со скином; off — сдвиг по развёртке для нижней половины ноги */
let SKIN='assets/skin.png';
function skinBox(p,w,h,d,[u,v],size,off=0,grow=0){const [tw,th,td]=size||[w,h,d],T=[[u+td,v+td,tw,th],[u+2*td+tw,v+td,tw,th],[u,v+td,td,th],[u+td+tw,v+td,td,th],[u+td,v,tw,td],[u+td+tw,v,tw,td]];
 return SIDES(w+grow,h+grow,d+grow).map(([a,b,t,l],i)=>{const e=face(p,a,b,t,'',1),s=e.style,[x,y,fw,fh]=T[i],kx=a/fw,ky=b/fh;e.dataset.skin=1;s.backgroundImage=`url("${SKIN}")`;if(!grow)s.filter=`brightness(${l})`;s.backgroundSize=`${U(64*kx)} ${U(64*ky)}`;s.backgroundPosition=`${U(-x*kx)} ${U(-(y+(i<4?off:0))*ky)}`;return e})}

/* ---------- комната ---------- */
const FL=16;
face(W,76,36,`translate3d(0,${U(FL)},0) rotateX(90deg)`,`repeating-linear-gradient(90deg,#6b4630 0 ${U(6)},#5c3b28 ${U(6)} ${U(12)})`);
face(W,76,38,`translate3d(0,${U(-3)},${U(-18)})`,`repeating-linear-gradient(90deg,#3d3466 0 ${U(4)},#362e5a ${U(4)} ${U(8)})`);
face(W,36,38,`translate3d(${U(-38)},${U(-3)},0) rotateY(90deg)`,'#2c254a');
face(W,36,38,`translate3d(${U(38)},${U(-3)},0) rotateY(-90deg)`,'#2c254a');
face(W,76,1.4,`translate3d(0,${U(15.3)},${U(-17.8)})`,'#3a2418');
face(W,34,17,`translate3d(0,${U(FL-.12)},${U(2)}) rotateX(90deg)`,'repeating-linear-gradient(90deg,#8c3544 0 14%,#a34252 14% 18%,#8c3544 18% 25%)');
/* окно: небо меняется по времени */
const win=face(W,15,12,`translate3d(${U(-13)},${U(-8)},${U(-17.7)})`,'#123');
[[-13,-14.3,16.4,.9],[-13,-1.7,17.6,1.3],[-13,-8,.5,12],[-20.8,-8,.9,12.6],[-5.2,-8,.9,12.6]].forEach(([x,y,w,h])=>cube(W,x,y,-17.2,w,h,.8,'#e9dcc4'));
/* гирлянда */
const bulbs=[];for(let i=0;i<22;i++){const x=-34+i*3.25,y=-19.5+Math.abs(Math.sin(i*.9))*1.8;bulbs.push(cube(W,x,y,-17.2,.9,1.2,.9,['#ff5f6d','#e9a6f0','#5ecbff','#6be39a'][i%4]))}

/* предметы: группа с data-id нажимается */
const thing=(id,label,x,z,top)=>{const g=node(W,x,FL,z);g.dataset.id=id;const t=node(g,0,top,3.5);t.className='tag';t.textContent=label;return{g,t}};
const tags=[];const mk=(...a)=>{const o=thing(...a);tags.push(o.t);return o.g};
const ward=mk('skins','Скины',-30,-13,-29.5);
cube(ward,0,-13,0,12,26,7,'#7a4e2c');cube(ward,0,-26.4,0,13,1,8,'#8f5f38');cube(ward,0,-13,3.4,10.6,23.4,.3,'#2a1b12');
[[-3,'#e0414f'],[0,'#3fa9f5'],[3,'#e9eef5']].forEach(([x,c])=>cube(ward,x,-15,3.8,2.6,9,.4,c));
const doors=[[-5.4,1],[5.4,-1]].map(([x,k])=>{const h=node(ward,x,-13,4.2);cube(h,k*2.65,0,0,5.3,23.4,.6,'#94633a');cube(h,k*4.4,0,.5,.6,2.4,.5,'#e9a6f0');return{h,x,k}});
const lib=mk('lib','Библиотека',14,-17.2,-31);
[[-4.5,-24,'#4da36a','#8fd0ff'],[4.5,-24,'#7a5a9c','#ffb08a'],[0,-17,'#2f7d8c','#cfe9ff']].forEach(([x,y,a,b])=>{cube(lib,x,y,0,7.4,5.6,.7,'#d7a95c');face(lib,6.2,4.4,`translate3d(${U(x)},${U(y)},${U(.42)})`,`linear-gradient(${b} 0 55%,${a} 55%)`)});
const desk=mk('pc','Играть',24,-12,-23);
cube(desk,0,-8,0,15,1.2,7,'#a8713f');[[-6.6,-2],[6.6,-2],[-6.6,2.6],[6.6,2.6]].forEach(([x,z])=>cube(desk,x,-3.7,z,1,7.4,1,'#6e4727'));
cube(desk,1,-13.4,-1.4,10,7,.8,'#161b24');const screen=face(desk,9,6,`translate3d(${U(1)},${U(-13.4)},${U(-.9)})`,'#332a5a');cube(desk,1,-9.3,-1.4,1.2,1.4,1,'#161b24');cube(desk,0,-9,1.6,8,.6,2.6,'#2b3342');
cube(desk,-4,-5,6,5,1,5,'#8c3544');cube(desk,-4,-2.3,6,1,4.6,1,'#333c4c');
const bench=mk('settings','Настройки',-29,8,-13);
cube(bench,0,-8,0,10,2,8,'#b47b43');cube(bench,0,-3.5,0,9,7,7,'#80532d');cube(bench,0,-9.15,0,8,.3,6,'#d3a064');
cube(bench,-2,-9.8,1,3.6,.8,.8,'#8a5a33');cube(bench,.2,-9.9,1,1.4,1.4,2.6,'#aeb8c4');cube(bench,2.6,-9.8,-1.6,2.4,1,2.4,'#4b5668');
const crates=mk('mods','Моды',29,9,-15);
const mkCrate=(p,x,y,z,s=6)=>{const g=node(p,x,y,z);box(g,s,s,s,'#b9854c');cube(g,0,0,0,s+.12,s*.18,s+.12,'#7a4f2b');cube(g,0,0,0,s*.18,s+.12,s+.12,'#7a4f2b');return g};
mkCrate(crates,-2,-3,0);mkCrate(crates,4.4,-3,-1);mkCrate(crates,.8,-9,-.5,5.4);
/* ёлка */
const TX=2,TZ=-11,tree=mk('tree','Ёлка',TX,TZ,-31);
const crown=node(tree);cube(crown,0,-1.2,0,2.4,2.4,2.4,'#6b432a');
const TW=[13,11,9,7,5,3];TW.forEach((w,i)=>{const y=-4.2-i*3.6;cube(crown,0,y,0,w,3,w,i%2?'#1f7a4e':'#1a6b46');cube(crown,0,y-1.65,0,w*.92,.55,w*.92,'#eef8ff')});
const star=node(crown,0,-26.4);box(star,1,3,1,'#c9a24a');box(star,3,1,1,'#c9a24a');
const COL=['#e0414f','#ffc83d','#3fa9f5','#a45be8','#3fce7a','#ff8a3d'];
const SL=[[1,-3],[2,2],[0,-2],[3,-1],[1,3],[2,-2.4]].map(([i,x])=>({x,y:-3.8-i*3.6,z:TW[i]/2+.9}));
const ornBox=node(tree,-9.5,0,5);cube(ornBox,0,-1.6,0,5.4,3.2,4.4,'#b47b43');[[-1.4,0],[.6,3],[1.6,2],[-.2,1]].forEach(([x,c],i)=>cube(ornBox,x,-3.6,(i%2)-.5,1.5,1.5,1.5,COL[c]));
const hung=[];

/* ---------- персонаж ---------- */
const hero=node(W),body=node(hero);hero.dataset.id='me';
const legs=[[-2,[0,16]],[2,[16,48]]].map(([x,t])=>{const hip=node(body,x,4);skinBox(node(hip,0,3),4,6,4,t,[4,6,4]);const knee=node(hip,0,6);skinBox(node(knee,0,3),3.96,6,3.96,t,[4,6,4],6);return{x,hip,knee}});
const torso=node(body,0,4);skinBox(node(torso,0,-6),8,12,4,[16,16]);
const head=node(torso,0,-12);skinBox(node(head,0,-4),8,8,8,[0,0]);const hat=node(head,0,-4);skinBox(hat,8,8,8,[32,0],null,0,.7);
const arms=[[-6,[40,16]],[6,[32,48]]].map(([x,t])=>{const sh=node(torso,x,-10);const part=node(sh,0,4),f=skinBox(part,4,12,4,t);return{x,sh,part,t,palm:f[5]}});
const held=node(arms[0].sh,1,10.8,1.4);
const brows=node(head);[[-2,22],[2,-22]].forEach(([x,r])=>box(node(brows,x,-4.35,4.2,`rotateZ(${r}deg)`),2.9,.8,.3,'#1b0d0a'));
const mark=node(hero,0,-24);mark.className='tag emo';
function useSkin(img){SKIN=img;const aw=window.heroSlim?3:4;arms.forEach(a=>{a.part.replaceChildren();a.palm=skinBox(a.part,aw,12,4,a.t)[5];a.x=Math.sign(a.x)*(window.heroSlim?5.5:6)});hat.style.display=window.heroOwn?'none':'';hat.querySelectorAll('.f').forEach(f=>f.style.visibility=window.heroOwn?'hidden':'visible');hero.querySelectorAll('[data-skin]').forEach(e=>e.style.backgroundImage=`url("${img}")`);arms.forEach(a=>{if(window.heroOwn){a.palm.style.backgroundImage='none';a.palm.style.backgroundColor='#e9bca4'}})}

/* ---------- позы и действия ---------- */
const HOME={x:-12,z:5},SC=.82;
const P={x:HOME.x,z:HOME.z,yaw:0,sit:0,lean:0,ra:0,la:0,rz:0,lz:0,hp:0,hy:0,up:0,fall:0,door:0};
const REST={sit:0,lean:0,ra:0,la:0,rz:0,lz:0,hp:0,hy:0,up:0,door:0};
const S=(d,to={},o={})=>({d,to,...o});
const emote=t=>{mark.textContent=t||'';mark.style.display=t?'':'none'};emote('');
let holding=null,typing=0,hammer=0,mad=false,walk=0,idleN=0,busy='';
const grab=(make)=>{drop();holding=make()};const drop=()=>{holding&&holding.remove();holding=null};
const ball=(p,c)=>cube(p,0,0,0,1.8,1.8,1.8,c);
const clearTree=()=>{hung.splice(0).forEach(e=>e.remove());star.querySelectorAll('.f').forEach(f=>f.style.background='#c9a24a')};
function* go(x,z,face){const dx=x-P.x,dz=z-P.z,d=Math.hypot(dx,dz);if(d>1)yield S(Math.max(.35,d/24),{...REST,x,z,yaw:Math.atan2(dx,dz)*180/Math.PI},{walk:1});
 yield S(.3,{...REST,yaw:face===undefined?0:face})}
const toward=(x,z,tx,tz)=>Math.atan2(tx-x,tz-z)*180/Math.PI;
function* home(){emote('');yield* go(HOME.x,HOME.z,0)}
const ACT={
 *pc(){say('Сажусь за компьютер…');screen.style.background='#332a5a';yield* go(18,-3,toward(18,-3,25,-13));
  screen.style.background='linear-gradient(#8fd0ff 0 60%,#4da36a 60%)';typing=1;yield S(.4,{ra:70,la:70,sit:.35,hp:6});window.app.play();yield S(2.6);typing=0;screen.style.background='#332a5a';yield* home()},
 *mods(){say('Открываю ящики с модами');yield* go(20,10,toward(20,10,30,9));
  yield S(.5,{sit:.8,lean:28,ra:55,la:55},{end:()=>window.app.panel('mods')});yield S(.6,{sit:0,lean:0,ra:0,la:0});yield* home()},
 *skins(){say('Открываю шкаф');yield* go(-23,-4,toward(-23,-4,-30,-12));
  yield S(.6,{ra:85,door:1},{end:()=>window.app.panel('skins')});yield S(.7,{ra:0,hp:-8});yield S(.8,{rz:70,lz:-70,hp:0});yield S(.5,{rz:0,lz:0,door:0});yield* home()},
 *lib(){say('Открываю библиотеку');yield* go(11,-5,180);
  yield S(.5,{hp:-24},{end:()=>window.app.panel('library')});yield S(.7,{hy:28});yield S(.9,{hy:-28});yield S(.5,{hy:0});yield* home()},
 *settings(){say('Открываю настройки');yield* go(-21,9,toward(-21,9,-30,8));
  grab(()=>{const g=node(held);cube(g,0,0,1,.7,.7,3.6,'#8a5a33');cube(g,0,0,2.8,2.4,1.5,1.3,'#aeb8c4');return g});yield S(.4,{lean:14,hp:14,ra:60,la:35},{end:()=>window.app.panel('settings')});hammer=1;yield S(2);hammer=0;drop();yield* home()},
 *tree(){if(hung.length>=6)clearTree();say(`Наряжаю ёлку: ${hung.length} из 6`);
  yield* go(-12,0,toward(-12,0,-7.5,-6));yield S(.65,{sit:1,lean:20,ra:46,la:38,hp:6});const c=COL[hung.length];yield S(.25,{},{end:()=>grab(()=>ball(held,c))});yield S(.5,{sit:0,lean:0,ra:75,la:0});
  yield* go(-3.5,-3,toward(-3.5,-3,TX,TZ));yield S(.65,{ra:132,hp:-16,lean:6});
  if(Math.random()<.3){say('Ой! Ёлка падает…');yield S(.5,{fall:.08});yield* fallen();return}
  yield S(.35,{lean:10},{end:()=>{const q=SL[hung.length],b=node(tree,q.x,q.y,q.z);ball(b,c);hung.push(b);drop()}});say(`Игрушек на ёлке: ${hung.length} из 6`);yield S(.5,{ra:0,lean:0,hp:0});
  if(hung.length===6){star.querySelectorAll('.f').forEach(f=>f.style.background='#fff3a8');say('Ёлка наряжена!');yield S(.4,{yaw:0});for(let i=0;i<3;i++){yield S(.28,{rz:150,lz:-150,up:3});yield S(.28,{rz:120,lz:-120,up:0})}yield* home()}},
 *load(){say('Раскладываю новые моды');
  for(let i=0;i<2;i++){yield* go(20,10,toward(20,10,30,9));yield S(.45,{sit:.8,lean:26,ra:55,la:55});grab(()=>cube(held,2.6,0,1.5,4,4,4,'#c8955a'));yield S(.35,{sit:0,lean:0,ra:80,la:80});
   const dx=-16-P.x;yield S(1.5,{x:-16,z:10,yaw:Math.sign(dx)*90},{walk:1});yield S(.45,{sit:.8,lean:26,ra:50,la:50},{end:drop})}
  say('Готово');yield* home()},
 *sleep(){say('Персонаж отдыхает. Нажмите на него…');yield* go(-10,8,20);yield S(1,{sit:1,lean:-6,hp:26,ra:20,la:20});emote('');yield S(9);emote('');yield S(.6,{sit:0,hp:0,rz:150,lz:-150});yield S(.7,{rz:0,lz:0})},
 *crash(){yield* scare('Игра вылетела'+(window.crashReason?': '+window.crashReason:''))},
 *me(){say('Ай! Не пугай так!');yield* scare('Ну вот, из-за тебя ёлка упала!')}};
function* fallen(){drop();yield S(.7,{fall:1,ra:160,la:160,rz:-22,lz:22,hp:-18},{ease:'in',end:clearTree});yield S(1.2,{ra:0,la:0,rz:0,lz:0,hp:26,lean:10});yield* raise()}
function* raise(){say('Поднимаю ёлку и начинаю заново…');yield* go(-3.5,-3,toward(-3.5,-3,TX,TZ));yield S(.5,{sit:.8,lean:28,ra:75,la:75});yield S(1.1,{sit:0,lean:0,ra:130,la:130,fall:0});yield S(.4,{ra:0,la:0});yield* home()}
function* scare(text){drop();typing=hammer=0;screen.style.background='#332a5a';emote('!');
 yield S(.22,{...REST,sit:0,lean:-14,rz:60,lz:-60,ra:120,la:120,up:5,fall:P.fall},{ease:'out'});yield S(.6,{up:0,fall:1,door:0},{ease:'in',end:clearTree});
 yield S(.7,{...REST,x:HOME.x,z:HOME.z+3,yaw:0,fall:1},{walk:1,face:1});mad=true;emote('!!');say(text);
 yield S(.3,{ra:-20,la:-20,rz:14,lz:-14,lean:9,hp:8},{face:1});yield S(1.9,{},{face:1});yield S(.25,{ra:110},{face:1});for(let i=0;i<3;i++){yield S(.14,{ra:94},{face:1});yield S(.14,{ra:120},{face:1})}yield S(.5,{ra:0},{face:1});
 mad=false;emote('');yield* raise()}

/* ---------- движок ---------- */
let script=null,cur=null,from=null,t0=0,wait=2.5,cam=0,camT=0;
function start(id){if(mad)return;busy=id;script=ACT[id]();cur=null;wait=0}
function step(dt){if(!script){wait+=dt;if(wait>4){wait=0;idleN++;busy='idle';script=ACT[idleN%4===0?'sleep':'tree']();cur=null}return}
 let n=0;while(n++<12){if(!cur){const r=script.next();if(r.done){script=null;busy='';wait=0;say('Нажимайте на предметы или на персонажа');return}cur=r.value;from={...P};t0=0}
  t0+=dt;dt=0;const k=Math.min(1,t0/cur.d),e=cur.ease==='in'?k**3:cur.ease==='out'?1-(1-k)**3:k<.5?4*k**3:1-(-2*k+2)**3/2;
  const to=cur.face?{...cur.to,yaw:-cam}:cur.to;for(const key in to){let g=to[key];if(key==='yaw'&&Math.abs(g-from.yaw)!==359)g=from.yaw+((g-from.yaw+540)%360-180);P[key]=from[key]+(g-from[key])*e}
  walk=cur.walk&&k<1?1:0;if(k<1)return;const d=cur;cur=null;d.end&&d.end()}}
function draw(t){const sw=walk*Math.sin(t/85),th=P.sit*72,low=12-12*Math.cos(th*Math.PI/180),shake=mad?Math.sin(t/28)*.18:0;
 mv(hero,P.x+shake,FL*(1-SC)-P.up-Math.abs(sw)*.5,P.z,`rotateY(${P.yaw}deg) scale3d(${SC},${SC},${SC})`);mv(body,0,low,0);
 legs.forEach((l,i)=>{const s=sw*32*(i?-1:1);mv(l.hip,l.x,4,0,`rotateX(${th+s}deg)`);mv(l.knee,0,6,0,`rotateX(${-2*th-Math.max(0,-s)*.6}deg)`)});
 mv(torso,0,4,0,`rotateX(${-P.lean}deg)`);
 arms.forEach((a,i)=>{const extra=sw*24*(i?1:-1)*(holding?0:1)+(typing?Math.sin(t/60+i*3)*9:0)+(hammer&&!i?Math.sin(t/95)*38:0)+Math.sin(t/700)*1.5;mv(a.sh,a.x,-10,0,`rotateX(${(i?P.la:P.ra)+extra}deg) rotateZ(${i?P.lz:P.rz}deg)`)});
 mv(head,0,-12,0,`rotateY(${P.hy+(mad?Math.sin(t/60)*7:0)}deg) rotateX(${-P.hp}deg)`);brows.style.display=mad?'':'none';brows.querySelectorAll('.f').forEach(f=>f.style.visibility=mad?'visible':'hidden');
 mv(mark,9,-15,0,`rotateY(${-P.yaw-cam}deg)`);
 mv(crown,-P.fall*3,-P.fall*3,P.fall*6,`rotateZ(${P.fall*80}deg)`);
 doors.forEach(d=>mv(d.h,d.x,-13,4.2,`rotateY(${-d.k*P.door*105}deg)`));
 bulbs.forEach((b,i)=>b.style.opacity=still?1:.55+.45*Math.max(0,Math.sin(t/420+i*1.6)));
 tags.forEach(e=>{const base=e.dataset.base||(e.dataset.base=e.style.transform);e.style.transform=`${base} rotateY(${-cam}deg)`});
 W.style.transform=`rotateX(-13deg) rotateY(${cam}deg)`}
let prev=0,open=false,raf=0;
const loop=t=>{if(!open)return;if(window.frameOk&&!window.frameOk('room',t)){raf=requestAnimationFrame(loop);return}const dt=Math.min(.05,Math.max(0,(t-prev)/1000));prev=t;cam+=(camT-cam)*.1;step(dt);draw(t);raf=requestAnimationFrame(loop)};
function look(){const T={morning:'linear-gradient(#8a7fb5,#f3b49a)',day:'linear-gradient(#4f9ee0,#cdeaff)',evening:'linear-gradient(#2a2358,#e07a58)',night:'radial-gradient(circle at 72% 28%,#fff3d0 0 6%,transparent 7%),linear-gradient(#040813,#172a4a)'},m=forced||auto();
 win.style.background=T[m];win.style.filter='none';view.style.filter=m==='night'?'brightness(.82) saturate(.9)':m==='evening'?'brightness(.93) sepia(.12)':'none'}
const size=()=>view.style.setProperty('--u',Math.max(3.6,Math.min(view.clientWidth/84,view.clientHeight/50))+'px');addEventListener('resize',()=>open&&size());
$('#openRoom').onclick=()=>{room.hidden=false;open=true;size();look();useSkin(window.heroSkin||'assets/skin.png');prev=performance.now();raf=requestAnimationFrame(loop)};
$('#closeRoom').onclick=()=>{room.hidden=true;open=false;cancelAnimationFrame(raf);0};
document.querySelectorAll('[data-ev]').forEach(b=>b.onclick=()=>start(b.dataset.ev));
window.roomApi={start,isOpen:()=>open,refresh(){if(open){useSkin(window.heroSkin);look()}}};
/* нажатие на предмет или поворот комнаты */
let down=null,hit=null,moved=false;const find=e=>e.target.closest&&e.target.closest('[data-id]');
view.onpointerdown=e=>{down=e.clientX;hit=find(e);moved=false;view.setPointerCapture(e.pointerId);view.dataset.cam=camT};
view.onpointermove=e=>{if(down===null){view.classList.toggle('poke',!!find(e));return}if(Math.abs(e.clientX-down)>7)moved=true;if(moved)camT=Math.max(-24,Math.min(24,+view.dataset.cam+(e.clientX-down)*.15))};
view.onpointerup=()=>{if(!moved&&hit)start(hit.dataset.id);down=hit=null};view.onpointercancel=()=>down=hit=null;
window.roomState=()=>({busy,mad,hung:hung.length,fall:P.fall});
})();
