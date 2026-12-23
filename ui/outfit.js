/* Одежда Стива по погоде. Только в лаунчере: скин и игра не меняются. */
(()=>{
const tierOf=t=>typeof t!=='number'||!Number.isFinite(t)?'none':t<=-15?'frost':t<=0?'cold':t<=10?'cool':t>=20?'hot':'none';
let tier='none',busy=false,forced=null,last=null,wait=0;
/* Стив реально на экране: окно открыто и его не закрывает другая страница, заставка или окно */
function seen(){
  const st=document.querySelector('#stage'),r=st.getBoundingClientRect();
  return !document.hidden&&r.width>0&&r.height>0&&st.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
}
/* пиксельные текстуры: рисуются один раз и кэшируются, без CSS-фильтров (они тормозят 3D) */
const cache=new Map();
function tex(kind,color,w,h,face){
  const tw=Math.max(2,Math.round(w*2)),th=Math.max(2,Math.round(h*2)),key=[kind,color,tw,th,face].join();
  if(cache.has(key))return cache.get(key);
  const c=document.createElement('canvas');c.width=tw;c.height=th;const g=c.getContext('2d');
  const light=[1,.82,.72,.72,1.12,.55][face];
  const paint=(x,y,rw,rh,col,k=1)=>{const n=parseInt(col.slice(1),16),v=[16,8,0].map(q=>Math.min(255,((n>>q)&255)*light*k|0));g.fillStyle=`rgb(${v})`;g.fillRect(x,y,rw,rh)};
  for(let y=0;y<th;y++)for(let x=0;x<tw;x++){
    let k=1+(((x*73+y*151+x*y*7)%5)-2)*.012;           /* зерно ткани */
    if(x===0||x===tw-1)k*=.86;                          /* тень по краям */
    if(kind==='knit')k*=x%2?.86:1.06;                   /* резинка вязки */
    if(kind==='jeans'&&(x+y)%3===0)k*=1.08;
    paint(x,y,1,1,color,k);
  }
  const front=face===0,side=face<4;
  if(kind==='coat'&&side){
    paint(0,th-2,tw,2,color,.68);
    paint(0,th>>1,tw,1,color,.85);
    if(front){const m=tw>>1;paint(m-1,0,2,th,'#2b2b33');for(let y=0;y<th;y+=2)paint(m-1+(y/2&1),y,1,1,'#d9dde6');
      for(const x of[2,tw-7]){paint(x,th-8,5,1,color,.6);paint(x+4,th-8,1,3,'#d9dde6')}}
  }
  if(kind==='sleeve'&&side){paint(0,th-3,tw,3,color,.65);paint(0,th-3,tw,1,'#e9e4d8');}
  if(kind==='fur')for(let y=0;y<th;y++)for(let x=0;x<tw;x++)if((x*5+y*3)%4<2)paint(x,y,1,1,color,(x+y)%2?1.12:.86);
  if(kind==='knit'&&side&&th>4){const y=(th>>1)-1;for(let x=0;x<tw;x++){paint(x,y+(x%4<2?0:1),1,1,'#fff4d6');paint(x,y-2,1,1,'#c0392b')}}
  if(kind==='scarf'&&side)for(let n=1;n<Math.max(tw,th);n+=4)tw>th?paint(n,0,1,th,'#f4e9c8'):paint(0,n,tw,1,'#f4e9c8');
  if(kind==='jeans'&&side){paint(tw>>1,0,1,th,color,1.22);paint(0,0,tw,1,color,.65)}
  if(kind==='boot'&&side){paint(0,th-1,tw,1,'#1d1714');paint(0,0,tw,1,'#e9e4d8');if(front)for(let y=1;y<th-1;y+=2)paint((tw>>1)-2,y,4,1,'#d9b77a')}
  if(kind==='glass'&&front){paint(1,0,2,1,'#7fa7d9');paint(0,1,1,1,'#7fa7d9')}
  const url=c.toDataURL();cache.set(key,url);return url;
}
function cube(p,x,y,z,w,h,d,color,kind='cloth'){
  const n=node(p,x,y,z);n.className='outfit';
  [[w,h,`translateZ(${px(d/2)})`],[w,h,`rotateY(180deg) translateZ(${px(d/2)})`],[d,h,`rotateY(-90deg) translateZ(${px(w/2)})`],[d,h,`rotateY(90deg) translateZ(${px(w/2)})`],[w,d,`rotateX(90deg) translateZ(${px(h/2)})`],[w,d,`rotateX(-90deg) translateZ(${px(h/2)})`]]
  .forEach(([fw,fh,tr],i)=>{const f=document.createElement('div'),s=f.style;f.className='f';s.width=px(fw);s.height=px(fh);s.left=px(-fw/2);s.top=px(-fh/2);s.transform=tr;s.backgroundImage=`url(${tex(kind,color,fw,fh,i)})`;s.backgroundSize='100% 100%';n.append(f)});
}
function glasses(head){
  const c=document.createElement('canvas');c.width=36;c.height=8;const g=c.getContext('2d'),r=(col,x,y,w,h)=>{g.fillStyle=col;g.fillRect(x,y,w,h)};
  r('#111318',0,0,36,1);for(const x of[3,20]){r('#111318',x,0,13,8);r('#2c3a55',x+1,1,11,6);r('#8fb4e6',x+2,2,3,1);r('#8fb4e6',x+2,3,1,2)}
  g.clearRect(3,7,1,1);g.clearRect(15,7,1,1);g.clearRect(20,7,1,1);g.clearRect(32,7,1,1);r('#111318',16,1,4,1);
  const plate=(x,y,z,w,h,tr,img)=>{const n=node(head,x,y,z);n.className='outfit';const f=document.createElement('div'),s=f.style;f.className='f';
    s.width=px(w);s.height=px(h);s.left=px(-w/2);s.top=px(-h/2);s.transform=tr;s.backfaceVisibility='visible';if(img){s.backgroundImage=`url(${img})`;s.backgroundSize='100% 100%'}else s.background='#111318';n.append(f)};
  plate(0,.6,4.75,9.3,2.07,'',c.toDataURL());
  for(const x of[-4.66,4.66])plate(x,-.2,2.4,4.7,.35,'rotateY(90deg)');
}
function dress(){
  if(typeof rig==='undefined'||!rig)return;
  rig.char.querySelectorAll('.outfit').forEach(n=>n.remove());rig.dressed=tier;
  if(tier==='none')return;
  const head=rig.head.firstChild,body=rig.upper.firstChild,arms=rig.arms.map(a=>a.sh.firstChild),legs=rig.legs;
  if(tier==='hot'){ /* кепка и тёмные очки */
    cube(head,0,-4.2,0,9.7,2,9.7,'#d8343a');cube(head,0,-5.4,0,6,.6,6,'#d8343a');cube(head,0,-3.5,6.2,8,.6,3.2,'#a8232b');cube(head,0,-4.1,4.95,2.4,1.4,.2,'#f4f1ea');
    glasses(head);return;
  }
  const warm=tier!=='cool',coat=tier==='frost'?'#a93226':tier==='cold'?'#2a5f9e':'#56713f';
  cube(body,0,0,0,9.3,12.4,5.2,coat,'coat');
  if(warm)cube(body,0,-5.9,0,9.6,1.4,5.6,'#e6dcc6','fur');
  arms.forEach(a=>cube(a,0,-.9,0,4.9,10.4,4.9,coat,'sleeve'));
  legs.forEach(l=>{cube(l.hip.firstChild,0,.2,0,4.9,6.2,5,'#35466b','jeans');cube(l.knee.firstChild,0,-.4,0,4.85,5.4,4.95,'#35466b','jeans')});
  if(!warm)return;
  cube(head,0,-3.5,0,9.5,1.6,9.5,'#d8cfc0','knit');cube(head,0,-4.9,0,9.3,1.4,9.3,coat,'cloth');cube(head,0,-5.9,0,7,.8,7,coat,'cloth');cube(head,0,-7,0,2.4,1.6,2.4,'#f4ecd8','fur');
  legs.forEach(l=>cube(l.knee.firstChild,0,2.1,.3,5.3,2.4,5.9,'#6b452a','boot'));
  if(tier==='frost'){ /* шарф и варежки */
    cube(body,0,-4.7,0,10.2,1.8,6.8,'#23805a','scarf');cube(body,2.6,-1.8,3.5,2.2,4.8,.6,'#23805a','scarf');
    arms.forEach(a=>cube(a,0,5,0,5.3,3,5.5,'#23805a','knit'));
  }
}
/* пока идёт переодевание, Стив стоит спокойно и не начинает своих анимаций */
function calm(sec){goal=REST;queue=[];left=sec}
/* двигается только фигура (#world), подставка остаётся на месте */
async function run(from,to,face){
  const w=document.querySelector('#world');
  const legs=rig.legs.map((l,i)=>l.hip.animate([{rotate:`1 0 0 ${i?-38:38}deg`},{rotate:`1 0 0 ${i?38:-38}deg`}],{duration:180,iterations:Infinity,direction:'alternate',easing:'ease-in-out'}));
  const turn=w.animate([{rotate:'y 0deg'},{rotate:`y ${face}deg`,offset:.15},{rotate:`y ${face}deg`,offset:.85},{rotate:'y 0deg'}],{duration:1300});
  const move=w.animate([{translate:from},{translate:to}],{duration:1300,easing:'ease-in-out',fill:'forwards'});
  try{await move.finished}finally{legs.forEach(a=>a.cancel());turn.cancel()}
  return move;
}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function set(t){
  last=t;const next=tierOf(forced??t);
  if(busy||(next===tier&&typeof rig!=='undefined'&&rig&&rig.dressed===tier))return;
  const st=document.querySelector('#stage'),change=next!==tier;
  if(!change||!st.animate||matchMedia('(prefers-reduced-motion:reduce)').matches){tier=next;return dress()}
  /* ждём главный экран, заранее не убегаем */
  clearTimeout(wait);wait=0;
  if(!rig||!seen()){wait=setTimeout(()=>set(last),500);return}
  busy=true;
  try{
    calm(999);await sleep(1300);
    if(!seen()){wait=setTimeout(()=>set(last),500);return}
    tier=next;
    const off=`${innerWidth-st.getBoundingClientRect().left}px 0px`; /* за правый край */
    const gone=await run('0px 0px',off,80);
    dress();await sleep(700);
    const back=await run(off,'0px 0px',-80);gone.cancel();back.cancel();
  }finally{busy=false;calm(4);if(!wait||tierOf(forced??last)!==tier)set(last)}
}
/* после смены скина фигура строится заново: одеваем снова */
new MutationObserver(()=>{if(!busy&&typeof rig!=='undefined'&&rig&&rig.dressed!==tier)dress()}).observe(document.querySelector('#world'),{childList:true});
/* проверка без мороза за окном: Ctrl+Shift+Y перебирает -20, -5, +5, +25, настоящую погоду */
const DEMO=[-20,-5,5,25,null];let i=0;
addEventListener('keydown',e=>{if(e.ctrlKey&&e.shiftKey&&e.code==='KeyY'){forced=DEMO[i++%DEMO.length];set(last)}});
window.Outfit={set,tierOf};
})();
