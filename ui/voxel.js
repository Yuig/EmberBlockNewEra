/* Объёмный второй слой скина: текстура выносится наружу, у краёв пикселей строятся стенки */
(()=>{
const cache=new Map();
function load(src,done){let img=cache.get(src);
  if(!img){img=new Image();img.src=src;cache.set(src,img);img.addEventListener('error',()=>cache.delete(src))}
  if(img.complete&&img.naturalWidth)done(img);else img.addEventListener('load',()=>done(img),{once:true})}
/* face — грань; (sx,sy,tw,th) — участок развёртки; fw,fh — размер грани; depth — толщина */
window.voxelFace=(face,src,sx,sy,tw,th,fw,fh,depth,light,px)=>load(src,img=>{
  const c=document.createElement('canvas');c.width=tw;c.height=th;
  const g=c.getContext('2d',{willReadFrequently:true});
  g.drawImage(img,sx,sy,tw,th,0,0,tw,th);
  const data=g.getImageData(0,0,tw,th),d=data.data,shade=(i,k)=>[0,1,2].map(n=>Math.min(255,Math.round(d[i+n]*k)));
  const solid=(x,y)=>x>=0&&y>=0&&x<tw&&y<th&&d[(y*tw+x)*4+3]>0;
  const kx=fw/tw,ky=fh/th,walls=document.createDocumentFragment();
  /* очень «шумные» текстуры дали бы тысячи стенок и тормоза: тогда оставляем плоский слой */
  let edges=0;for(let y=0;y<th;y++)for(let x=0;x<tw;x++){if(!solid(x,y))continue;edges+=!solid(x-1,y)+!solid(x+1,y)+!solid(x,y-1)+!solid(x,y+1)}
  const flat=edges>900;
  const wall=(x,y,w,h,origin,turn,color)=>{const e=document.createElement('div'),s=e.style;
    s.left=px(x);s.top=px(y);s.width=px(w);s.height=px(h);s.transformOrigin=origin;s.transform=turn;s.background=`rgb(${color})`;walls.append(e)};
  for(let y=0;y<th&&!flat;y++)for(let x=0;x<tw;x++){if(!solid(x,y))continue;
    const i=(y*tw+x)*4,side=shade(i,light*.72);
    if(!solid(x-1,y))wall(x*kx,y*ky,depth,ky,'left center','rotateY(90deg)',side);
    if(!solid(x+1,y))wall((x+1)*kx,y*ky,depth,ky,'left center','rotateY(90deg)',side);
    if(!solid(x,y-1))wall(x*kx,y*ky,kx,depth,'center top','rotateX(-90deg)',shade(i,light*1.05));
    if(!solid(x,y+1))wall(x*kx,(y+1)*ky,kx,depth,'center top','rotateX(-90deg)',shade(i,light*.55))}
  for(let i=0;i<d.length;i+=4){const v=shade(i,light);d[i]=v[0];d[i+1]=v[1];d[i+2]=v[2]}
  g.putImageData(data,0,0);
  face.style.backgroundImage=`url("${c.toDataURL()}")`;face.style.backgroundSize='100% 100%';face.style.backgroundPosition='0 0';
  face.append(walls)});
})();
