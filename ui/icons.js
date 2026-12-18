/* иконки сборок: фон + своя пиксельная фигурка (сетка 16×16) или картинка пользователя */
(()=>{
const BG=[['#7c4dff','#4a22a8'],['#e056c8','#8f2480'],['#e5484d','#8e1f2b'],['#f0803c','#9a4214'],['#d9a521','#7d5a07'],['#35a95a','#1a6232'],['#25a99a','#0f5f57'],['#3a86d6','#1b4a85'],['#4b52c9','#23276f'],['#7a8294','#3d4352']];
/* магмовый слизняк: тёмное тело с горящими трещинами, глаза на стебельках */
const SLUG=[[1,13,2,1,'#7a2233'],[2,12,3,2,'#7a2233'],[4,11,4,3,'#7a2233'],[7,9,7,5,'#7a2233'],[8,8,5,1,'#7a2233'],
 [4,11,3,1,'#b03a46'],[8,8,5,1,'#b03a46'],[7,9,1,2,'#b03a46'],[5,12,1,2,'#ff7a1a'],[6,13,1,1,'#ffc447'],[8,10,1,2,'#ff7a1a'],[9,12,2,1,'#ff7a1a'],[13,12,1,1,'#ff7a1a'],[3,13,1,1,'#ff7a1a'],
 [1,14,13,1,'#ffc447'],[10,11,3,1,'#2a0d18'],[11,12,1,1,'#ff9db4'],[8,7,2,1,'#b03a46'],[11,7,2,1,'#b03a46'],
 [7,4,3,3,'#ffffff'],[11,4,3,3,'#ffffff'],[8,5,2,2,'#2a0d18'],[12,5,2,2,'#2a0d18'],[8,5,1,1,'#ffffff'],[12,5,1,1,'#ffffff']];
const FIG={
 ember:SLUG,
 santa:[...SLUG,[7,3,7,1,'#ffffff'],[8,2,5,1,'#e5383b'],[9,1,5,1,'#e5383b'],[13,2,2,1,'#e5383b'],[14,3,2,2,'#ffffff']],
 wizard:[...SLUG,[6,3,9,1,'#4527a0'],[8,2,5,1,'#6d45d9'],[9,1,3,1,'#6d45d9'],[10,0,1,1,'#6d45d9'],[10,2,1,1,'#ffe066'],[3,5,1,1,'#ffe066'],[2,8,1,1,'#ffe066']],
 crown:[...SLUG,[8,2,5,2,'#ffd23f'],[8,0,1,2,'#ffd23f'],[10,0,1,2,'#ffd23f'],[12,0,1,2,'#ffd23f'],[10,2,1,1,'#e5383b']],
 glasses:[...SLUG,[6,3,9,1,'#4bbac9'],[6,4,1,3,'#4bbac9'],[14,4,1,3,'#4bbac9'],[10,4,1,3,'#4bbac9'],[6,7,9,1,'#4bbac9'],[15,1,1,8,'#ffc447'],[2,3,2,2,'#bff1ff'],[4,7,1,1,'#bff1ff']],
 tree:[...SLUG,[9,3,3,1,'#35a95a'],[9,2,3,1,'#ffd23f'],[10,1,1,1,'#e056c8'],[10,0,1,1,'#ffffff'],[2,4,1,1,'#7dd3fc'],[4,2,1,1,'#ffd23f'],[3,7,1,1,'#e056c8'],[15,2,1,1,'#35a95a']],
 gift:[...SLUG,[1,8,5,4,'#3a86d6'],[3,8,1,4,'#ffd23f'],[1,9,5,1,'#ffd23f'],[2,7,1,1,'#ffd23f'],[4,7,1,1,'#ffd23f']],
 pickaxe:[...SLUG,[7,2,7,2,'#ffc933'],[6,3,9,1,'#d9a521'],[8,1,5,1,'#ffc933'],[10,1,2,2,'#fff6c2'],[15,0,1,5,'#fff6c2']],
 sword:[...SLUG,[7,2,7,2,'#c3d5ea'],[8,1,5,1,'#e8f4ff'],[10,2,1,2,'#7a8294'],[9,0,3,1,'#e5383b'],[2,3,1,6,'#e8f4ff'],[1,9,3,1,'#ffd23f'],[2,10,1,2,'#8a5a33']],
 heart:[...SLUG,[2,3,2,1,'#ff5c7a'],[5,3,2,1,'#ff5c7a'],[1,4,7,2,'#ff5c7a'],[2,6,5,1,'#e63963'],[3,7,3,1,'#e63963'],[4,8,1,1,'#e63963']],
 star:[...SLUG,[3,1,1,2,'#ffe066'],[1,3,5,1,'#ffe066'],[2,4,3,1,'#ffc933'],[2,5,1,1,'#ffc933'],[4,5,1,1,'#ffc933'],[14,1,1,1,'#ffffff'],[5,8,1,1,'#ffffff']]};
/* тёмный контур, чтобы слизняк читался на любом фоне */
const outline=a=>a.map(([x,y,w,h])=>`<rect x="${x-.45}" y="${y-.45}" width="${w+.9}" height="${h+.9}" fill="#16060d"/>`).join('');
const rects=a=>a.map(([x,y,w,h,c])=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`).join('');
function stripes([a,b]){let s=`<rect width="16" height="16" fill="${b}"/>`;for(let y=0;y<16;y++)for(let x=0;x<16;x++)if((x+y)%8<3)s+=`<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${a}" opacity=".55"/>`;return s}
const svg=inner=>`<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">${inner}</svg>`;
function draw(icon){const e=document.createElement('span');e.className='bicon';
 if(icon&&icon.img){const i=document.createElement('img');i.src=icon.img;i.alt='';e.append(i);return e}
 const bg=BG[icon&&icon.bg]||BG[0],fig=icon&&Object.hasOwn(FIG,icon.fig)?FIG[icon.fig]:FIG.ember;e.innerHTML=svg(stripes(bg)+`<g transform="translate(1.3 1.7) scale(.83)">`+outline(fig)+rects(fig)+`</g>`);return e}
function swatch(i){const e=document.createElement('span');e.className='bicon';e.innerHTML=svg(stripes(BG[i]));return e}
function figure(n){const e=document.createElement('span');e.className='bicon';e.innerHTML=svg(outline(FIG[n])+rects(FIG[n]));return e}
window.Icons={draw,swatch,figure,backgrounds:BG.length,figures:Object.keys(FIG)};
})();
