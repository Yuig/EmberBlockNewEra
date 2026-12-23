/* Магмовый слизняк: рисуется по пикселям, поэтому может моргать, следить за мышью, ползать и держать кисть */
window.Slug=(()=>{
const W=64,H=56,INK='#16060d';
function buffer(){return Array(W*H).fill(null)}
const put=(b,x,y,c)=>{x=Math.round(x);y=Math.round(y);if(x>=0&&y>=0&&x<W&&y<H)b[y*W+x]=c};
const rect=(b,x,y,w,h,c)=>{x=Math.round(x);y=Math.round(y);for(let j=0;j<h;j++)for(let i=0;i<w;i++)put(b,x+i,y+j,c)};
const oval=(b,cx,cy,rx,ry,c,test)=>{for(let y=Math.floor(cy-ry);y<=cy+ry;y++)for(let x=Math.floor(cx-rx);x<=cx+rx;x++)if(((x-cx)/rx)**2+((y-cy)/ry)**2<=1&&(!test||test(x,y)))put(b,x,y,c)};
/* тёмный контур вокруг всего нарисованного */
function outline(b){const add=[];for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(!b[y*W+x]&&[[1,0],[-1,0],[0,1],[0,-1]].some(([a,c])=>{const i=x+a,j=y+c;return i>=0&&j>=0&&i<W&&j<H&&b[j*W+i]&&b[j*W+i]!==INK}))add.push(y*W+x);for(const i of add)b[i]=INK}
function paint(g,b,ox,oy){for(let y=0;y<H;y++)for(let x=0;x<W;x++){const c=b[y*W+x];if(c){g.fillStyle=c;g.fillRect(ox+x,oy+y,1,1)}}}

const HATS={
 beret(b,x,y){oval(b,x+1,y-2,13,4.5,'#8b5cf6');oval(b,x-1,y-3.5,8,2.2,'#a98bff');rect(b,x-9,y+1,19,2,'#5b34b0');rect(b,x+2,y-9,2,3,'#5b34b0')},
 santa(b,x,y){for(let i=0;i<10;i++)rect(b,x-9+i*.9,y-i,18-i*1.5,1,i>6?'#ff5c60':'#e5383b');oval(b,x+10,y-7,3,3,'#fff');rect(b,x-10,y,21,3,'#fff');rect(b,x+4,y-9,6,2,'#e5383b');rect(b,x-9,y+3,19,1,'#a3202b')},
 wizard(b,x,y){for(let i=0;i<12;i++)rect(b,x-7+i*.6,y-i,15-i*1.15,1,i%5===2?'#ffe066':'#5a35c0');rect(b,x-11,y,23,2,'#4527a0');rect(b,x-1,y-6,2,2,'#ffe066')},
 crown(b,x,y){rect(b,x-8,y-3,17,5,'#ffd23f');for(const i of [-8,-1,6])rect(b,x+i,y-8,3,5,'#ffd23f');rect(b,x-7,y-1,2,2,'#e5383b');rect(b,x,y-1,2,2,'#3a86d6');rect(b,x+6,y-1,2,2,'#e5383b')},
 miner(b,x,y){oval(b,x,y+1,11,7,'#ffc933',(i,j)=>j<=y+1);rect(b,x-12,y+1,25,2,'#d9a521');rect(b,x+4,y-4,5,4,'#fff6c2')}};

/* o: t время, lx,ly куда смотрит (-1..1), blink, hat, hatDrop смещение шапки, happy, brush угол кисти или null */
function draw(g,ox,oy,o={}){
 const t=o.t||0,breath=Math.sin(t*2.4),b=buffer(),S=Math.round(breath);
 /* хвост из трёх колец, голова */
 oval(b,12,46-S*.5,8,5.5+breath*.4,'#7a2233');oval(b,21,43+breath*.7,9,8,'#7a2233');oval(b,31,41-breath*.7,9.5,10,'#7a2233');
 oval(b,43,36+S,11,15,'#7a2233');rect(b,34,44,20,7,'#7a2233');rect(b,5,48,46,3,'#7a2233');
 /* блик сверху */
 for(const [cx,cy,rx,ry] of [[12,43,5,2],[21,38,5,2],[31,34,5,2],[42,25+S,6,3]])oval(b,cx,cy,rx,ry,'#b03a46');
 /* трещины с лавой, мерцают */
 const hot=Math.sin(t*5)>0?'#ff7a1a':'#ff9a2e';
 for(const [x,y,w,h] of [[10,45,2,4],[12,46,3,1],[19,41,2,5],[17,45,2,2],[28,38,2,4],[30,42,4,2],[33,44,2,4],[39,42,6,2],[51,38,2,5],[24,47,3,2],[44,45,2,4]])rect(b,x,y,w,h,hot);
 for(const [x,y] of [[11,47],[20,43],[31,43],[40,43],[52,40]])put(b,x,y,'#ffd970');
 rect(b,4,50,51,3,'#ffc447');rect(b,8,50,10,1,'#ffe08a');rect(b,30,50,14,1,'#ffe08a');
 /* рот и румянец */
 if(o.sad){rect(b,45,39+S,6,1,'#2a0d18');put(b,44,40+S,'#2a0d18');put(b,51,40+S,'#2a0d18')}else if(o.happy){oval(b,47,37+S,4,3.2,'#2a0d18',(i,j)=>j>=37+S);rect(b,46,39+S,3,1,'#ff6b8a')}else{rect(b,45,38+S,6,1,'#2a0d18');put(b,44,37+S,'#2a0d18');put(b,51,37+S,'#2a0d18')}
 rect(b,39,35+S,3,2,'#ff9db4');rect(b,52,35+S,2,2,'#ff9db4');
 /* глаза на стебельках */
 const sway=Math.round(Math.sin(t*1.7)*.8);
 for(const [bx,ex,k] of [[38,36,1],[47,50,-1]]){const x=ex+sway*k,y=13+S+(k>0?0:Math.round(Math.sin(t*2.1)*.7));
  for(let i=0;i<=8;i++)rect(b,bx+(x-bx)*i/8,25+S-(25+S-y-3)*i/8,3,2,'#8e2c3b');
  oval(b,x+1,y,5.6,6,'#ffffff');
  if(o.blink){oval(b,x+1,y,5.6,6,'#8e2c3b');rect(b,x-3,y+1,9,1,INK)}else if(o.happy){oval(b,x+1,y,5.6,6,'#ffffff');for(const [i,j] of [[-2,1],[-1,0],[0,-1],[1,-1],[2,0],[3,1]])rect(b,x+i,y+j,1,2,'#2a0d18')}
  else{const px=Math.round(x+1+(o.lx||0)*2.2),py=Math.round(y+(o.ly||0)*2.4);rect(b,px-1,py-2,4,5,'#2a0d18');rect(b,px-1,py-2,2,2,'#fff')}}
 if(o.sad){for(const [tx,ph] of [[36,0],[51,.5]]){const p=((t*.9+ph)%1);rect(b,tx,Math.round(20+p*15),2,2,'#7dd3fc');if(p<.15)put(b,tx+1,20,'#e8f8ff')}}
 if(o.hat&&HATS[o.hat])HATS[o.hat](b,44+sway*.3,Math.round(7+S+(o.hatDrop||0)));
 outline(b);paint(g,b,ox,oy);
 /* кисть в щупальце: рисуется поверх, чтобы тянуться к холсту */
 if(o.brush){const a=buffer(),[tx,ty]=o.brush,hx=57,hy=39+S;
  const line=(x0,y0,x1,y1,w,c)=>{const n=Math.max(Math.abs(x1-x0),Math.abs(y1-y0))|0||1;for(let i=0;i<=n;i++)rect(a,x0+(x1-x0)*i/n,y0+(y1-y0)*i/n,w,w,c)};
  line(50,42+S,hx,hy,3,'#8e2c3b');line(hx,hy,tx-3,ty,2,'#c98a4b');rect(a,tx-3,ty-1,3,4,'#cfd6e6');rect(a,tx,ty-1,3,3,o.paint||'#e56bd8');outline(a);paint(g,a,ox,oy)}}
return{draw,W,H,hats:Object.keys(HATS),hat:HATS}})();
