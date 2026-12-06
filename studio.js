/* мастерская скинов: чтение скина, свои костюмы, объёмная фигурка, тотем */
window.Studio=(()=>{
const cv=(w,h=w)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
/* приводит любой скин к квадрату; старые 64×32 дополняет левыми рукой и ногой */
function normalize(img){const W=img.naturalWidth||img.width,H=img.naturalHeight||img.height;
 if(W%64||!W||!(H===W||H*2===W))throw new Error('Нужен PNG-скин 64×64 или 64×32 (или в несколько раз крупнее)');
 if(W>1024)throw new Error('Слишком большой скин: максимум 1024×1024');
 const k=W/64,c=cv(W),g=c.getContext('2d');g.imageSmoothingEnabled=false;g.drawImage(img,0,0);
 if(H!==W){const d=g.getImageData(32*k,0,32*k,16*k).data;let solid=true;for(let i=3;i<d.length;i+=4)if(d[i]<255){solid=false;break}if(solid)g.clearRect(32*k,0,32*k,16*k);
  const flip=(sx,sy,w,h,dx,dy)=>{g.save();g.translate((dx+w)*k,dy*k);g.scale(-1,1);g.drawImage(c,sx*k,sy*k,w*k,h*k,0,0,w*k,h*k);g.restore()};
  for(const [u,du,dv] of [[0,16,48],[40,32,48]]){flip(u+4,16,4,4,du+4,dv);flip(u+8,16,4,4,du+8,dv);flip(u+8,20,4,12,du,dv+4);flip(u+4,20,4,12,du+4,dv+4);flip(u,20,4,12,du+8,dv+4);flip(u+12,20,4,12,du+12,dv+4)}}
 const slim=H===W&&g.getImageData(54*k+(k>>1),20*k+(k>>1),1,1).data[3]===0;return{canvas:c,k,slim}}

/* зерно, чтобы ткань не была плоской */
const noise=(x,y)=>((x*73856093^y*19349663)>>>0)%13-6;
const shade=(hex,d)=>{const n=parseInt(hex.slice(1),16);return `rgb(${[16,8,0].map(s=>Math.max(0,Math.min(255,(n>>s&255)+d))).join(',')})`};
/* t(строка 0..11, колонка) — торс, a — руки (строки 0..9, кисти остаются свои), l — ноги, hat(грань,x,y) — убор */
const COSTUMES=[
 {id:'santa',name:'Санта',c:'255,90,95',
  t:(y,x,f)=>f&&(x===3||x===4)?(y===3||y===6?'#ffd23f':'#f4f4ff'):y===8?(f&&(x===3||x===4)?'#ffd23f':'#24141c'):y===0||y===11?'#f4f4ff':'#d92f3c',
  a:y=>y>7?'#f4f4ff':'#d92f3c',l:y=>y>8?'#24141c':y===8?'#f4f4ff':'#b8222f',
  hat:(f,x,y)=>f==='top'?(x>1&&x<6&&y>1&&y<6?'#f4f4ff':'#d92f3c'):y<2?'#d92f3c':y===2?'#f4f4ff':null},
 {id:'elf',name:'Эльф',c:'94,224,138',
  t:(y,x,f)=>y===8?(f&&(x===3||x===4)?'#ffd23f':'#5a3418'):y<3&&f&&Math.abs(x-3.5)<3-y?'#e5383b':y===11&&x%2?'#e5383b':'#2f9e56',
  a:y=>y>7?'#e5383b':'#2f9e56',l:y=>y>8?'#5a3418':y%3===1?'#f4f4ff':'#c92f3c',
  hat:(f,x,y)=>f==='top'?'#2f9e56':y<2?'#2f9e56':y===2?(x%2?'#ffd23f':'#e5383b'):null},
 {id:'space',name:'Космонавт',c:'110,200,255',
  t:(y,x,f)=>f&&y>1&&y<6&&x>1&&x<6?(y===3&&x===3?'#ff5c70':y===3&&x===4?'#5ee08a':y===4?'#6fe3ff':'#46566e'):y===0||y===8?'#ff8a2e':'#e8eef7',
  a:y=>y===2?'#ff8a2e':y>7?'#8a98ad':'#e8eef7',l:y=>y>8?'#5c6a80':y===5?'#ff8a2e':'#d6dee9',
  hat:(f,x,y)=>f==='front'?(y===0||x===0||x===7?'#e8eef7':null):f==='top'?(x===3||x===4?'#ff8a2e':'#e8eef7'):'#e8eef7'},
 {id:'knight',name:'Рыцарь аметиста',c:'170,120,255',
  t:(y,x,f)=>y===8?'#3a2a52':f&&x>1&&x<6&&y>0?(Math.abs(x-3.5)+Math.abs(y-4)<2.200?'#e9d6ff':'#7c4ddb'):y%4===3?'#7d8799':'#b7c0d0',
  a:y=>y<3?'#7c4ddb':y%3===2?'#7d8799':'#b7c0d0',l:y=>y>8?'#5a6272':y===4?'#7c4ddb':'#98a2b4',
  hat:(f,x,y)=>f==='front'?(y<2||((x===0||x===7)&&y<6)?'#b7c0d0':null):f==='top'?(x===3||x===4?'#7c4ddb':'#b7c0d0'):y<5?(y===2?'#7d8799':'#b7c0d0'):null},
 {id:'magma',name:'Магмовый слизень',c:'255,122,26',
  t:(y,x)=>y>9?'#ffc447':(x*3+y*5)%11===0||(x+y*2)%13===0?'#ff7a1a':y<2?'#b03a46':'#7a2233',
  a:(y,x)=>(x*5+y*3)%12===0?'#ff9a2e':y<2?'#b03a46':'#7a2233',l:(y,x)=>y>9?'#ffc447':(x*7+y*3)%11===0?'#ff7a1a':'#681b2c',
  hat:(f,x,y)=>f==='front'?(y===0?'#7a2233':y===1&&x%3===0?'#ff7a1a':null):f==='top'?((x===1||x===6)&&y>3&&y<7?'#ffffff':(x*3+y)%7===0?'#ff7a1a':'#7a2233'):y<3?'#7a2233':null},
 {id:'wizard',name:'Звездочёт',c:'110,130,255',
  t:(y,x,f)=>y===8?'#ffd23f':(x*5+y*7)%17===0?'#ffe066':f&&(x===3||x===4)?'#7c55e8':'#4527a0',
  a:(y,x)=>y===9?'#ffd23f':(x*3+y*7)%19===0?'#ffe066':'#4527a0',l:(y,x)=>y>9?'#241248':(x*7+y*5)%19===0?'#ffe066':'#39208a',
  hat:(f,x,y)=>f==='top'?((x+y*3)%7===0?'#ffe066':'#4527a0'):y<2?'#4527a0':y===2?'#ffd23f':null}];

/* надевает костюм на копию скина: голова и кисти остаются своими */
function dress(skin,cos){const{canvas,k}=skin,c=cv(canvas.width),g=c.getContext('2d');g.drawImage(canvas,0,0);
 const px=(x,y,color,d=0)=>{if(!color)return;g.fillStyle=shade(color,d+noise(x,y));g.fillRect(x*k,y*k,k,k)};
 for(const [x,y,w,h] of [[16,32,24,16],[40,32,16,16],[0,32,16,16],[48,48,16,16],[0,48,16,16]])g.clearRect(x*k,y*k,w*k,h*k);
 for(let y=0;y<12;y++)for(let x=16;x<40;x++){const front=x>=20&&x<28,i=front?x-20:x%8;px(x,20+y,cos.t(y,i,front),front?0:x>=32?-14:-24)}
 for(let x=20;x<36;x++)for(let y=16;y<20;y++)px(x,y,cos.t(x<28?0:11,x%8,false),x<28?10:-24);
 for(const [u,v] of [[40,20],[32,52]]){for(let y=0;y<10;y++)for(let i=0;i<16;i++)px(u+i,v+y,cos.a(y,i%4),i>=4&&i<8?0:-18);for(let x=4;x<8;x++)for(let y=0;y<4;y++)px(u+x,v-4+y,cos.a(0,x%4),10)}
 for(const [u,v] of [[0,20],[16,52]]){for(let y=0;y<12;y++)for(let i=0;i<16;i++)px(u+i,v+y,cos.l(y,i%4),i>=4&&i<8?0:-18);for(let x=4;x<8;x++)for(let y=0;y<4;y++){px(u+x,v-4+y,cos.l(0,x%4),10);px(u+x+4,v-4+y,cos.l(11,x%4),-20)}}
 /* убор ложится на верхний слой головы; выше линии убора старые волосы остаются */
 if(cos.hat)for(const [face,u,v,d] of [['top',40,0,10],['right',32,8,-18],['front',40,8,0],['left',48,8,-18],['back',56,8,-24]])for(let y=0;y<8;y++)for(let x=0;x<8;x++){const color=cos.hat(face,x,y);if(color)px(u+x,v+y,color,d)}
 return{canvas:c,k,slim:skin.slim}}

/* объёмная фигурка из кубиков */
const U=7;
function model(host,skin){host.textContent='';const{canvas,k,slim}=skin,aw=slim?3:4,body=document.createElement('div');body.className='doll';host.append(body);
 const cube=(w,h,d,u,v,x,y,grow=1)=>{const box=document.createElement('div');box.className='cube';box.style.transform=`translate3d(${x*U}px,${y*U}px,0) scale3d(${grow},${grow},${grow})`;
  for(const [sx,sy,fw,fh,tr] of [[u+d,v+d,w,h,`translateZ(${d*U/2}px)`],[u+2*d+w,v+d,w,h,`rotateY(180deg) translateZ(${d*U/2}px)`],[u,v+d,d,h,`rotateY(-90deg) translateZ(${w*U/2}px)`],[u+d+w,v+d,d,h,`rotateY(90deg) translateZ(${w*U/2}px)`],[u+d,v,w,d,`rotateX(90deg) translateZ(${h*U/2}px)`],[u+d+w,v,w,d,`rotateX(-90deg) translateZ(${h*U/2}px)`]]){
   const f=cv(fw*k,fh*k);f.getContext('2d').drawImage(canvas,sx*k,sy*k,fw*k,fh*k,0,0,fw*k,fh*k);f.style.cssText=`width:${fw*U}px;height:${fh*U}px;left:${-fw*U/2}px;top:${-fh*U/2}px;transform:${tr}`;box.append(f)}
  body.append(box)};
 const part=(w,h,d,base,over,x,y,grow)=>{cube(w,h,d,...base,x,y);cube(w,h,d,...over,x,y,grow)};
 part(8,8,8,[0,0],[32,0],0,-12,1.12);part(8,12,4,[16,16],[16,32],0,-2,1.06);
 part(aw,12,4,[40,16],[40,32],-(4+aw/2),-2,1.07);part(aw,12,4,[32,48],[48,48],4+aw/2,-2,1.07);
 part(4,12,4,[0,16],[0,32],-2,10,1.06);part(4,12,4,[16,48],[0,48],2,10,1.06)}
/* крутится сама; мышью можно повернуть */
function spin(stage){let angle=-25,drag=null,idle=0;stage.addEventListener('pointerdown',e=>{drag=e.clientX;stage.setPointerCapture(e.pointerId)});
 stage.addEventListener('pointermove',e=>{if(drag===null)return;angle+=(e.clientX-drag)*.8;drag=e.clientX;apply()});for(const ev of ['pointerup','pointercancel'])stage.addEventListener(ev,()=>{drag=null;idle=1.5});
 stage.tabIndex=0;stage.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){angle+=e.key==='ArrowLeft'?-20:20;idle=3;apply()}});
 const apply=()=>{const d=stage.querySelector('.doll');if(d)d.style.transform=`rotateX(-8deg) rotateY(${angle}deg)`};
 let phase=0;(function f(){requestAnimationFrame(f);if(idle>0)idle-=1/60;else if(drag===null&&!still){phase+=.014;angle+=(Math.sin(phase)*42-angle)*.04}apply()})();return apply}

/* ---------- тотемы: свои рисунки 16×16, в середине лицо игрока ---------- */
const BODY={
 gold:['................','...yyyyyyyyyy...','...y........y...','...y........y...','...y........y...','...y........y...','y..y........y..y','yy.y........y.yy','yyyy........yyyy','.yyyyyyyyyyyyyy.','..oyyyggggyyyo..','....yyyggyyy....','....oyyyyyyo....','.....yyooyy.....','.....yy..yy.....','....ooo..ooo....'],
 amethyst:['.......ww.......','...vvvppppvvv...','...v........v...','..pv........vp..','.ppv........vpp.','.wpv........vpw.','..pv........vp..','...v........v...','...v........v...','..vvvvvvvvvvvv..','.vv.vvpwwpvv.vv.','.p...vvppvv...p.','.....vvvvvv.....','......vvvv......','.......vv.......','.......pp.......'],
 magma:['...ww......ww...','...wk......kw...','....m......m....','...mmmmmmmmmm...','...m........m...','...m........m...','...m........m...','...m........m...','...m........m...','...m........m...','..mmm........mm.','.mmlmmmmmmmmmmm.','mmmmmlmmmmlmmmmm','mlmmmmmmlmmmmlmm','yyyyyyyyyyyyyyyy','.oooooooooooooo.'],
 angel:['.....yyyyyy.....','................','....kkkkkkkk....','w...k......k...w','ww..k......k..ww','www.k......k.www','wwwwk......kwwww','wswsk......kswsw','.swsk......ksws.','..s.kkkkkkkk.s..','....vvvwwvvv....','...v.vvwwvv.v...','.....vvvvvv.....','.....vvvvvv.....','......k..k......','.....kk..kk.....']};
const TOTEMS=[{id:'gold',name:'Золотой идол',c:'255,196,71',face:[4,2]},{id:'amethyst',name:'Аметистовый кристалл',c:'170,120,255',face:[4,2]},{id:'magma',name:'Верхом на слизне',c:'255,122,26',face:[4,3]},{id:'angel',name:'С крыльями',c:'110,200,255',face:[5,3]}];
const INKS={y:'#ffcf3f',o:'#c98a12',g:'#3fd07a',w:'#ffffff',v:'#7c4ddb',p:'#c79bff',k:'#241338',m:'#8e2c3b',l:'#ff7a1a',s:'#c3d5ea'};
function totem(skin,type){const c=cv(16),g=c.getContext('2d'),t=TOTEMS.find(x=>x.id===type);
 BODY[type].forEach((row,y)=>[...row].forEach((ch,x)=>{if(INKS[ch]){g.fillStyle=INKS[ch];g.fillRect(x,y,1,1)}}));
 const [fx,fy]=t.face,w=type==='angel'?6:8,h=w===6?6:8,{canvas,k}=skin;g.imageSmoothingEnabled=false;
 g.drawImage(canvas,8*k,8*k,8*k,8*k,fx,fy,w,h);g.drawImage(canvas,40*k,8*k,8*k,8*k,fx,fy,w,h);return c}
const png=c=>new Promise(r=>c.toBlob(async b=>r(new Uint8Array(await b.arrayBuffer())),'image/png'));
return{cv,normalize,dress,model,spin,COSTUMES,TOTEMS,totem,png}})();
