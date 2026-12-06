/* Пакер: шесть шагов, сводка справа, данные Modrinth */
(()=>{
/* свои пиксельные значки: строки сетки, буква — цвет */
const PAL={y:'#ffd23f',o:'#ff9a2e',w:'#fff',c:'#6fe3ff',b:'#3a86d6',p:'#e56bd8',v:'#8b5cf6',g:'#5ee08a',G:'#2c9a5c',r:'#ff5c70',R:'#a82338',s:'#c3d5ea',n:'#a9703d',N:'#7a4c28',k:'#2a1430'};
const ART={
 speed:['......yyy.','.....yyy..','....yyy...','...yyy....','..yyyyyyo.','.....yyo..','....yyo...','...yo.....','..yo......','..o.......'],
 comfort:['.cc....cc.','cwwc..cwwc','cwwccccwwc','.cccwwccc.','..cwwwwc..','..cwwwwc..','.cccwwccc.','cbbccccbbc','cbbc..cbbc','.cc....cc.'],
 visual:['....pp....','...pwpp...','..pwwppp..','.pwwpppvv.','ppppppvvvv','.pppppvvv.','..pppvvv..','...pvvv...','....vv....','..........'],
 map:['gg.....GG.','ggggGGGGGG','ggggGGrGGG','gbbgGrrrGG','gbbbGGrGGG','ggbbGGGGGG','ggggbbGGGG','ggggGbbGGG','gg..GG..GG','..........'],
 build:['.sssss....','sssssss...','s...nsss..','....nn.ss.','...nn...s.','..nn....s.','.Nn.......','Nn........','N.........','..........']};
const pxArt=id=>`<svg viewBox="0 0 10 10" shape-rendering="crispEdges" aria-hidden="true">${ART[id].map((row,y)=>[...row].map((c,x)=>PAL[c]?`<rect x="${x}" y="${y}" width="1.05" height="1.05" fill="${PAL[c]}"/>`:'').join('')).join('')}</svg>`;
const svg=d=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const CATS=[
 {id:'speed',name:'Оптимизация',c:'255,190,60',text:'Больше FPS и меньше фризов без потери картинки.'},
 {id:'comfort',name:'Удобство',c:'90,205,255',text:'Рецепты, подсказки к блокам и удобный инвентарь.'},
 {id:'visual',name:'Визуал',c:'229,107,216',text:'Шейдеры, связанные текстуры и динамический свет.'},
 {id:'map',name:'Карты',c:'94,224,138',text:'Миникарта и карта мира с метками.'},
 {id:'build',name:'Строительство',c:'255,100,115',text:'Схемы построек и быстрое редактирование мира.'}];
const LOADERS=[
 {id:'fabric',name:'Fabric',text:'Лёгкий и быстрый загрузчик. Под него есть много модов на оптимизацию. Если не знаешь, что взять, начни с него.',ic:'<path d="M5 5h14v14H5zM5 10h14M10 5v14"/>'},
 {id:'quilt',name:'Quilt',text:'Ответвление Fabric. Запускает большинство модов для Fabric, но отдельных модов под него меньше.',ic:'<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM16.500 13l3.500 3.500-3.500 3.500-3.500-3.500z"/>'},
 {id:'neoforge',name:'NeoForge',text:'Активно развивающееся ответвление Forge. Многие крупные моды уже поддерживают его.',ic:'<path d="m12 3 8 5v8l-8 5-8-5V8zM9 15V9l6 6V9"/>'},
 {id:'forge',name:'Forge',text:'Старый загрузчик с большой базой модов. Модов на оптимизацию под него меньше.',ic:'<path d="M3 7h13c3 0 5 1 5 1s-2 4-7 4v3l3 4H7l3-4v-3C6 12 3 10 3 7z"/>'}];
const CORES=[
 {id:'sodium',name:'Sodium',text:'Популярное ядро для заметного прироста FPS.'},
 {id:'embeddium',name:'Embeddium',text:'Альтернатива на основе Sodium, чаще для Forge и NeoForge.'},
 {id:'rubidium',name:'Rubidium',text:'Вариант Sodium для Forge на части версий.'},
 {id:'vulkanmod',name:'VulkanMod',text:'Переводит отрисовку на Vulkan. Совместим не со всеми модами.'},
 {id:'none',name:'Без ядра',text:'Оставить стандартную отрисовку игры.'}];
/* [slug, название, описание, 1 = основа] */
const MODS={
 speed:[['lithium','Lithium','Ускоряет игровую логику и тики мира.',1],['ferrite-core','FerriteCore','Снижает расход оперативной памяти.',1],['entityculling','Entity Culling','Не рисует то, что скрыто за стенами.',1],['immediatelyfast','ImmediatelyFast','Ускоряет отрисовку интерфейса и текста.',1],['dynamic-fps','Dynamic FPS','Снижает нагрузку, когда окно свёрнуто.'],['moreculling','More Culling','Отсекает ещё больше невидимой геометрии.'],['krypton','Krypton','Оптимизирует сетевую часть игры.'],['badoptimizations','BadOptimizations','Набор мелких оптимизаций.'],['c2me-fabric','C2ME','Многопоточная генерация чанков.']],
 comfort:[['modmenu','Mod Menu','Список модов и их настройки в игре.',1],['jei','Just Enough Items','Рецепты и поиск предметов.',1],['appleskin','AppleSkin','Показывает сытность еды.',1],['mouse-tweaks','Mouse Tweaks','Удобное перемещение предметов мышью.',1],['jade','Jade','Подсказка о блоке, на который смотришь.',1],['zoomify','Zoomify','Приближение камеры.'],['shulkerboxtooltip','ShulkerBoxTooltip','Содержимое шалкера в подсказке.'],['betterf3','BetterF3','Более читаемый экран отладки.']],
 visual:[['iris','Iris Shaders','Поддержка шейдерпаков.',1],['continuity','Continuity','Связанные текстуры.',1],['lambdynamiclights','LambDynamicLights','Свет от факела в руке.',1],['entitytexturefeatures','Entity Texture Features','Случайные и особые текстуры существ.'],['entity-model-features','Entity Model Features','Новые модели существ из ресурспаков.'],['visuality','Visuality','Дополнительные частицы и эффекты.']],
 map:[['xaeros-minimap',"Xaero's Minimap",'Миникарта с метками.',1],['xaeros-world-map',"Xaero's World Map",'Полная карта мира.',1],['journeymap','JourneyMap','Другой вариант карты.']],
 build:[['litematica','Litematica','Схемы и голограммы построек.',1],['worldedit','WorldEdit','Быстрое редактирование мира.',1],['minihud','MiniHUD','Информация и разметка на экране.']]};
const FORGE={iris:'oculus'};
const NAMES=['Что качаем','Загрузчик','Версия игры','Ядро рендера','Моды','Готово'];
const S={step:0,max:0,cats:new Set(),loader:'',mc:'',core:'',format:'zip',own:[]};
let versions=[],cores=null,items=null,msg='',run=0,busy=false;
const pane=$('#pane');
const h=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e};
const ico=(d,c)=>{const e=h('span','pic');e.innerHTML=svg(d);if(c)e.style.setProperty('--c',c);return e};
const pic=url=>{if(url&&url.startsWith('https://')){const i=h('img','pic');i.src=url;i.alt='';i.loading='lazy';return i}return ico('<path d="M12 3 20 7.500v9L12 21l-8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9"/>')};
const size=n=>n<1048576?Math.max(1,Math.round(n/1024))+' КБ':(n/1048576).toFixed(1)+' МБ';
const file=v=>v.files.find(f=>f.primary)||v.files[0];
const plural=(n,a,b,c)=>{const d=n%10,e=n%100;return d===1&&e!==11?a:d>=2&&d<=4&&(e<12||e>14)?b:c};

/* ---------- Modrinth ---------- */
let cache=new Map();
const cached=(key,fn)=>{if(!cache.has(key)){const p=fn();cache.set(key,p);p.catch(()=>cache.delete(key))}return cache.get(key)};
const soft=e=>{if(/404/.test(e.message))return null;throw e};
async function best(id,versionId){const{loader,mc}=S;
  if(versionId){const v=await cached('v'+versionId,()=>get('/version/'+versionId).catch(soft));return v&&v.game_versions.includes(mc)?v:null}
  for(const l of loader==='quilt'?['quilt','fabric']:[loader]){
    const list=await cached(`p${id}|${l}|${mc}`,()=>get(`/project/${encodeURIComponent(id)}/version?`+new URLSearchParams({loaders:JSON.stringify([l]),game_versions:JSON.stringify([mc])})).catch(soft));
    if(list&&list.length)return list.find(v=>v.version_type==='release')||list[0]}
  return null}
/* мод вместе с обязательными зависимостями или null */
async function resolve(slug){const bag=new Map();
  async function walk(id,vid){const v=await best(id,vid);if(!v)return false;if(bag.has(v.project_id))return true;bag.set(v.project_id,v);
    for(const d of v.dependencies)if(d.dependency_type==='required'){if(!d.project_id&&!d.version_id)return false;if(!await walk(d.project_id,d.version_id))return false}
    return true}
  return await walk(slug,null)?bag:null}
const pool=async(list,n,fn)=>{let i=0;await Promise.all(Array.from({length:n},async()=>{while(i<list.length){const k=i++;await fn(list[k],k)}}))};

/* набор: объединение выбранных модов */
const union=list=>{const m=new Map();list.forEach(it=>it.bag.forEach((v,k)=>{if(!m.has(k))m.set(k,v)}));return m};
function problem(list){const all=union(list);
  for(const v of all.values())for(const d of v.dependencies)if(d.dependency_type==='incompatible'&&d.project_id&&all.has(d.project_id))return'несовместим с выбранными модами';
  const used=cores.filter(c=>c.pid&&all.has(c.pid));
  if(used.length>1||(S.core!=='none'&&used.some(c=>c.id!==S.core)))return'требует другое ядро рендера';
  return''}
const chosen=()=>items?items.filter(i=>i.on):[];
const files=()=>[...union(chosen()).values()].map(file);

/* ---------- сброс при изменении выбора ---------- */
const invalidate=from=>{run++;busy=false;msg='';S.max=Math.min(S.max,from);if(from<=2)cores=null,S.core='';items=null;S.format='zip'};

/* ---------- отрисовка ---------- */
const value=i=>[S.cats.size?S.cats.size+' выбрано':'',LOADERS.find(l=>l.id===S.loader)?.name||'',S.mc,CORES.find(c=>c.id===S.core)?.name||'',items?chosen().length+' '+plural(chosen().length,'мод','мода','модов'):'',''][i];
function side(){const ol=$('#steps6');ol.replaceChildren(...NAMES.map((n,i)=>{const li=h('li',i===S.step?'cur':i<S.max?'done':''),b=h('button');b.type='button';b.disabled=i>S.max||busy;
    if(i===S.step)b.setAttribute('aria-current','step');
    const t=h('span','txt');t.append(h('b','',n),h('small','',value(i)||(i>S.max?'впереди':'')));b.append(h('span','num',i<S.max&&i!==S.step?'✓':String(i+1)),t);b.onclick=()=>go(i);li.append(b);return li}));
  $('#pfill').style.width=(S.step+1)/NAMES.length*100+'%';
  const rows=[['Категории',CATS.filter(c=>S.cats.has(c.id)).map(c=>c.name)],['Загрузчик',[value(1)]],['Версия',[S.mc]],['Ядро',[value(3)]]];
  $('#sum').replaceChildren(...rows.map(([k,v])=>{const d=h('div','srow');d.append(h('p','plabel',k));const w=v.filter(Boolean);
    if(w.length)w.forEach(x=>d.append(h('span','tagv',x)));else d.append(h('span','empty','не выбрано'));return d}));
  const f=items?files():[],extra=f.length-chosen().length;
  $('#count').textContent=items?value(4):'';
  const a=$('#sumact');a.replaceChildren();
  if(items&&f.length){a.append(h('p','weight',`${f.length} ${plural(f.length,'файл','файла','файлов')} · ${size(f.reduce((s,x)=>s+x.size,0))}`+(extra>0?` (зависимостей: ${extra})`:'')));
    if(S.step===4){const b=h('button','pbtn wide','К скачиванию →');b.type='button';b.onclick=()=>go(5);a.append(b)}}}
const cheer=what=>dispatchEvent(new CustomEvent('cheer',{detail:what}));
function go(i){if(busy)return;cheer('step-'+i);S.step=i;S.max=Math.max(S.max,i);render();
  const top=$('#pkgrid').getBoundingClientRect().top;if(top<0||top>innerHeight*.55)$('#pkgrid').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth',block:'start'})}
function render(){side();pane.replaceChildren();[sCats,sLoader,sVersion,sCore,sMods,sDone][S.step]();pane.classList.remove('swap');void pane.offsetWidth;pane.classList.add('swap')}
const title=(t,sub)=>{pane.append(h('h2','ptitle',t));if(sub)pane.append(h('p','psub',sub))};
function nav(ok,label,action,id){const row=h('div','pnav');
  if(S.step){const b=h('button','pbtn ghost','Назад');b.type='button';b.id='prev';b.disabled=busy;b.onclick=()=>go(S.step-1);row.append(b)}
  if(label){const b=h('button','pbtn next',label);b.type='button';b.id=id||'next';b.disabled=!ok||busy;b.onclick=action||(()=>go(S.step+1));row.append(b)}
  pane.append(row)}
const status=t=>{const p=h('p','pstatus',t);p.id='st';p.setAttribute('role','status');pane.append(p);return p};
const TINT={fabric:'219,190,140',quilt:'170,120,255',neoforge:'255,140,70',forge:'120,160,255'};
function card(opt,on,pick,icon){const b=h('button','pcard'+(on?' on':''));b.type='button';b.dataset.id=opt.id;if(TINT[opt.id])b.style.setProperty('--c',TINT[opt.id]);b.setAttribute('aria-pressed',on);
  const head=h('span','chead');if(icon)head.append(icon);head.append(h('b','',opt.name));b.append(head,h('small','',opt.off||opt.text));
  if(opt.off){b.disabled=true;b.classList.add('off')}b.onclick=pick;return b}
const focus=sel=>{const e=pane.querySelector(sel);if(e)e.focus({preventScroll:true})};

function sCats(){title('Что качаем?','Можно выбрать один вариант или сразу несколько — всё пойдёт в одну сборку.');
  const g=h('div','pcards cats');CATS.forEach(c=>{const art=h('span','pic art');art.innerHTML=pxArt(c.id);const b=card(c,S.cats.has(c.id),()=>{S.cats.has(c.id)?S.cats.delete(c.id):S.cats.add(c.id);invalidate(0);render();focus(`[data-id="${c.id}"]`);if(S.cats.has(c.id))cheer('cat-'+c.id)},art);b.style.setProperty('--c',c.c);g.append(b)});
  pane.append(g);nav(S.cats.size,'Далее')}
function sLoader(){title('Загрузчик модов');const g=h('div','pcards two');
  LOADERS.forEach(l=>g.append(card(l,S.loader===l.id,()=>{if(S.loader!==l.id){S.loader=l.id;invalidate(1)}render();focus(`[data-id="${l.id}"]`)},(()=>{const i=ico(l.ic);i.classList.add('l-'+l.id);return i})())));
  pane.append(g);nav(S.loader,'Далее')}
function sVersion(){title('Версия Minecraft');
  if(!versions.length){status('Загружаю список версий…');nav(false,'Далее');return}
  const pickV=v=>{if(S.mc!==v){S.mc=v;invalidate(2)}render()};
  pane.append(h('p','pline','Свежие'));const c=h('div','vchips');
  versions.slice(0,8).forEach(v=>{const b=h('button',S.mc===v?'on':'',v);b.type='button';b.setAttribute('aria-pressed',S.mc===v);b.onclick=()=>pickV(v);c.append(b)});pane.append(c);
  pane.append(h('p','pline','Другая версия'));const s=h('select','pselect');s.id='mc';s.setAttribute('aria-label','Версия Minecraft');s.add(new Option('Выберите версию',''));versions.forEach(v=>s.add(new Option(v,v)));s.value=S.mc;s.onchange=()=>{if(s.value)pickV(s.value)};pane.append(s);
  nav(S.mc,'Далее')}

async function loadCores(){const my=run;msg='';
  try{const res=await Promise.all(CORES.map(async c=>{if(c.id==='none')return{...c};const bag=await resolve(c.id);
      return bag?{...c,bag,pid:[...bag.values()][0].project_id}:{...c,off:`Нет сборки под ${S.loader} ${S.mc}`}}));
    if(my!==run)return;cores=res;
    const ok=id=>res.find(c=>c.id===id&&!c.off);
    S.core=S.cats.has('speed')?(['sodium','embeddium','rubidium'].find(ok)||'none'):'none'}
  catch(e){if(my!==run)return;msg='Не удалось получить данные Modrinth. Проверьте интернет.'}
  if(S.step===3)render();else side()}
function sCore(){title('Ядро рендера','Это основа графической части сборки: ставится только одно ядро, остальные моды подбираются под него.');
  if(!cores){if(msg){status(msg);nav(true,'Повторить',()=>{msg='';render()},'retry')}else{const g=h('div','pcards two');for(let i=0;i<4;i++)g.append(h('div','skel'));pane.append(g);status('Проверяю, что есть под вашу версию…');nav(false,'Подобрать моды',null,'find');loadCores()}return}
  const g=h('div','pcards two');cores.forEach(c=>{const b=card(c,S.core===c.id,()=>{if(S.core!==c.id){S.core=c.id;invalidate(3)}render();focus(`[data-id="${c.id}"]`)});if(S.core===c.id)b.append(h('span','badge','Выбрано'));g.append(b)});pane.append(g);
  nav(S.core,busy?'Подбираю…':'Подобрать моды',()=>items?go(4):findMods(),'find');status(msg)}

async function findMods(){const my=++run;busy=true;msg='';render();
  const want=[];CATS.filter(c=>S.cats.has(c.id)).forEach(c=>MODS[c.id].forEach(([slug,name,text,base])=>want.push({slug:S.loader==='forge'&&FORGE[slug]||slug,name,text,base:!!base,cat:c.id})));
  try{let done=0;await pool(want,4,async m=>{if(my!==run)return;m.bag=await resolve(m.slug);done++;const st=$('#st');if(my===run&&st)st.textContent=`Проверено ${done} из ${want.length}…`});
    if(my!==run)return;
    const list=[],core=cores.find(c=>c.id===S.core);
    if(core.bag)list.push({slug:core.id,name:core.name,text:core.text,core:true,bag:core.bag,on:true});
    want.forEach(m=>{if(!m.bag){list.push({...m,why:`нет сборки под ${S.loader} ${S.mc}`});return}
      const pid=[...m.bag.values()][0].project_id;if(list.some(x=>x.pid===pid||(x.core&&[...x.bag.keys()][0]===pid)))return;
      const it={...m,pid};const why=problem([...list.filter(x=>x.on),it]);
      if(why)it.why=why;else it.on=it.base;list.push(it)});
    const ids=[...new Set(list.filter(x=>x.bag).map(x=>[...x.bag.keys()][0]))];
    const info=ids.length?await get('/projects?ids='+encodeURIComponent(JSON.stringify(ids))).catch(()=>[]):[];if(my!==run)return;
    const P=new Map(info.map(p=>[p.id,p]));list.forEach(x=>{const p=x.bag&&P.get([...x.bag.keys()][0]);if(p){x.icon=p.icon_url;x.url=p.slug&&'https://modrinth.com/mod/'+p.slug}});
    items=list;busy=false;const ok=list.filter(x=>x.bag).length;msg=`Готово: найдено ${ok} из ${list.length}.`;go(4)}
  catch(e){if(my!==run)return;run++;busy=false;msg='Не удалось получить данные Modrinth. Проверьте интернет и попробуйте ещё раз.';render()}}

function sMods(){title('Моды','Основа уже отмечена. Остальное добавляй по желанию.');
  if(!items){status('Сначала подберите моды на шаге «Ядро рендера».');nav(false,'Далее');return}
  const note=status(msg);
  const groups=[['Ядро рендера',x=>x.core],['Основа',x=>!x.core&&x.bag&&!x.why&&x.base],['По желанию',x=>!x.core&&x.bag&&!x.why&&!x.base],['Недоступно',x=>x.why]];
  groups.forEach(([name,f])=>{const list=items.filter(f);if(!list.length)return;pane.append(h('p','pline',name));const g=h('div','mgrid'+(name==='Ядро рендера'?' one':''));
    list.forEach(it=>{const l=h('label','mcard'+(it.on?' on':'')+(it.why?' off':'')),t=h('span','mt'),box=h('input');box.type='checkbox';box.checked=!!it.on;box.disabled=!!it.why||!!it.core;box.dataset.slug=it.slug;
      t.append(h('b','',it.name),h('small','',it.why?'Не добавить: '+it.why:`${it.text} · ${size(file([...it.bag.values()][0]).size)}`));
      if(it.url){const a=h('a','','Modrinth ↗');a.href=it.url;a.target='_blank';a.rel='noopener';t.append(a)}
      box.onchange=()=>{if(box.checked){const why=problem([...chosen(),it]);if(why){box.checked=false;note.textContent=`${it.name} ${why}.`;note.scrollIntoView({block:'nearest'});return}}
        it.on=box.checked;l.classList.toggle('on',it.on);S.max=4;note.textContent='';side();const n=$('#next');n.disabled=!files().length};
      l.append(pic(it.icon),t,box,h('i','tick'));g.append(l)});pane.append(g)});
  nav(files().length,'К скачиванию')}

const FORMATS=[
 {id:'zip',name:'ZIP-архив',text:'Моды в папке mods. Распаковать в папку профиля.',ic:'<path d="M5 4h14v16H5zM12 4v8M10 6h2M12 8h2M10 10h2M10 13h4v3h-4z"/>'},
 {id:'mrpack',name:'Modrinth App / Prism',text:'Файл .mrpack: лаунчер сам скачает моды по списку.',ic:'<path d="M12 3 20 7.500v9L12 21l-8-4.500v-9zM12 8v8M8.500 12.500 12 16l3.500-3.500"/>'},
 {id:'curse',name:'CurseForge',text:'Архив для импорта профиля, моды лежат внутри.',ic:'<path d="M4 8h16v11H4zM8 8V5h8v3M4 12h16"/>'}];
const HELP={zip:'Распакуйте архив в папку профиля Minecraft (.minecraft), чтобы файлы оказались в mods. Загрузчик нужно установить заранее.',mrpack:'Откройте Modrinth App или Prism Launcher и импортируйте скачанный .mrpack.',curse:'В приложении CurseForge выберите импорт профиля и укажите скачанный ZIP.'};
function sDone(){const f=items?files():[];
  if(!f.length){title('Пока пусто');status('Сначала выберите моды.');nav(false);return}
  const top=h('div','ready');top.innerHTML='<span class="ready-slug" aria-hidden="true"></span>';top.append(h('h2','','Сборка готова!'),h('p','psub','Осталось скачать и закинуть в игру.'));pane.append(top);{const c=h('canvas');c.width=Slug.W;c.height=Slug.H+8;top.firstChild.append(c);const g=c.getContext('2d');animate(c,t=>{const jump=Math.abs(Math.sin(t*3.2))*5;g.clearRect(0,0,c.width,c.height);Slug.draw(g,0,8-jump,{t,happy:true,hat:'crown'})})}
  const packable=['fabric','quilt'].includes(S.loader),g=h('div','formats');
  FORMATS.forEach(x=>{const o={...x,off:x.id!=='zip'&&!packable?'Пока только для Fabric и Quilt.':''},b=card(o,S.format===x.id,()=>{S.format=x.id;render();focus(`[data-id="${x.id}"]`)},ico(x.ic));b.append(h('i','radio'));g.append(b)});pane.append(g);
  pane.append(h('p','psub help',HELP[S.format]));
  const act=h('div','dlrow'),dl=h('button','pbtn',`↓ Скачать (${f.length+S.own.length})`),bar=h('div','pbar dlbar');dl.type='button';dl.id='zip';dl.disabled=busy;bar.append(h('i'));act.append(dl,bar);pane.append(act);
  const add=h('label','pbtn ghost addown','+ Добавить свои моды'),inp=h('input');inp.type='file';inp.accept='.jar';inp.multiple=true;inp.id='own';add.append(inp);pane.append(add);
  inp.onchange=()=>{for(const x of inp.files)if(/\.jar$/i.test(x.name)&&!S.own.some(o=>o.name===x.name))S.own.push(x);render()};
  if(S.own.length){const w=h('div','ownlist');S.own.forEach((o,i)=>{const b=h('button','tagv',o.name+' ✕');b.type='button';b.setAttribute('aria-label','Убрать '+o.name);b.onclick=()=>{S.own.splice(i,1);render()};w.append(b)});pane.append(w,h('p','psub','Свои файлы добавляются как есть: их совместимость Пакер не проверяет.'))}
  const st=status('');st.textContent=msg;
  const term=h('div','term');term.innerHTML='<div class="thead"><span>Сборка · что внутри</span><i></i><i></i><i></i></div>';const log=h('pre');term.append(log);pane.append(term);
  const lines=[`packer> install --loader ${S.loader} --mc ${S.mc}`,...f.map(x=>`  + ${x.filename}  (${size(x.size)})`),...S.own.map(o=>`  + ${o.name}  (свой файл)`),`packer> файлов: ${f.length+S.own.length}`];
  const my=run;let k=0;(function type(){if(my!==run||!log.isConnected||k>=lines.length)return;log.textContent+=lines[k++]+'\n';log.scrollTop=log.scrollHeight;setTimeout(type,matchMedia('(prefers-reduced-motion:reduce)').matches?0:90)})();
  nav(false);
  dl.onclick=()=>download(f,st,bar.firstChild)}

/* ---------- сборка файла ---------- */
const hex=async(alg,d)=>[...new Uint8Array(await crypto.subtle.digest(alg,d))].map(b=>b.toString(16).padStart(2,'0')).join('');
async function loaderVersion(){const base=S.loader==='quilt'?'https://meta.quiltmc.org/v3':'https://meta.fabricmc.net/v2';
  const r=await fetch(`${base}/versions/loader/${encodeURIComponent(S.mc)}`);if(!r.ok)throw new Error('не удалось узнать версию загрузчика');
  const list=await r.json(),x=list.find(v=>v.loader.stable)||list.find(v=>!/beta|alpha|pre/i.test(v.loader.version))||list[0];
  if(!x)throw new Error('для этой версии нет загрузчика');return x.loader.version}
async function download(list,st,fill){const format=S.format,own=[...S.own],base=`emberblock-${S.loader}-${S.mc}`;
  busy=true;side();$$('button,input',pane).forEach(e=>e.disabled=true);msg='';
  try{const ver=format==='zip'?'':await loaderVersion(),out=[],index=[],seen=new Set();
    const dir=format==='zip'?'mods/':'overrides/mods/';
    const unique=n=>{n=n.replace(/[\\/]/g,'_');while(seen.has(n.toLowerCase()))n='_'+n;seen.add(n.toLowerCase());return n};
    for(let i=0;i<list.length;i++){const f=list[i];st.textContent=`Скачиваю ${i+1} из ${list.length}: ${f.filename}`;fill.style.width=i/list.length*100+'%';
      if(!f.url.startsWith('https://cdn.modrinth.com/'))throw new Error('посторонний адрес файла');
      const r=await fetch(f.url);if(!r.ok)throw new Error('ошибка загрузки');const data=new Uint8Array(await r.arrayBuffer());
      if(await hex('SHA-1',data)!==f.hashes.sha1)throw new Error('контрольная сумма не совпала');
      const name=unique(f.filename);
      if(format==='mrpack')index.push({path:'mods/'+name,hashes:{sha1:f.hashes.sha1,sha512:await hex('SHA-512',data)},downloads:[f.url],fileSize:data.length});
      else out.push(stored(dir+name,data))}
    for(const o of own)out.push(stored(dir+unique(o.name),new Uint8Array(await o.arrayBuffer())));
    const json=(n,o)=>out.push(stored(n,new TextEncoder().encode(JSON.stringify(o,null,2))));
    if(format==='mrpack')json('modrinth.index.json',{formatVersion:1,game:'minecraft',versionId:'1.0.0',name:`Emberblock ${S.loader} ${S.mc}`,files:index,dependencies:{minecraft:S.mc,[S.loader+'-loader']:ver}});
    if(format==='curse')json('manifest.json',{minecraft:{version:S.mc,modLoaders:[{id:`${S.loader}-${ver}`,primary:true}]},manifestType:'minecraftModpack',manifestVersion:1,name:`Emberblock ${S.loader} ${S.mc}`,version:'1.0.0',author:'Emberblock',files:[],overrides:'overrides'});
    save(makeZip(out),base+(format==='mrpack'?'.mrpack':format==='curse'?'-curseforge.zip':'.zip'));fill.style.width='100%';msg='Готово! Файл скачивается.';burst(innerWidth/2,innerHeight*.6,60)}
  catch(e){msg='Не получилось собрать файл: '+(e.message==='Failed to fetch'?'нет связи с сервером':e.message)+'.'}
  busy=false;render()}

/* ---------- витрина значков модов ---------- */
const wall=$('#wall'),SLUGS=['sodium','iris','lithium','modmenu','jei','continuity','appleskin','jade','entityculling','ferrite-core','litematica','worldedit','xaeros-minimap','lambdynamiclights','mouse-tweaks','immediatelyfast'];
const tiles=SLUGS.map((s,i)=>{const e=h('i');e.style.setProperty('--h',(i*47)%360);return e});
for(let c=0;c<4;c++){const col=h('div'),track=h('div');const part=tiles.slice(c*4,c*4+4);track.append(...part,...part.map(x=>x.cloneNode()));col.append(track);wall.append(col)}
get('/projects?ids='+encodeURIComponent(JSON.stringify(SLUGS))).then(list=>{const all=$$('i',wall);list.filter(p=>p.icon_url&&p.icon_url.startsWith('https://')).forEach((p,k)=>{const n=SLUGS.indexOf(p.slug),i=n<0?k:n,c=Math.floor(i/4),j=i%4;
  [wall.children[c].firstChild.children[j],wall.children[c].firstChild.children[j+4]].forEach(e=>{if(!e)return;const im=new Image();im.src=p.icon_url;im.alt='';e.append(im)})})}).catch(()=>{});

get('/tag/game_version').then(v=>v.filter(x=>x.version_type==='release').map(x=>x.version)).catch(()=>['1.21.8','1.21.4','1.21.1','1.20.6','1.20.4','1.20.1']).then(v=>{versions=v;if(S.step===2)render()});
const q=new URLSearchParams(location.search).get('cat');if(CATS.some(c=>c.id===q))S.cats.add(q);
render()})();


/* ---------- слизняк в сундуке ---------- */
(()=>{const c=$('#chest');c.width=96;c.height=92;const g=c.getContext('2d'),say=$('#say');let jump=0,joy=0,timer=0,hat=null;
const LINES={'cat-speed':'Больше FPS! Ползу быстрее!','cat-comfort':'Удобно — это по мне','cat-visual':'Ой, красиво будет','cat-map':'Теперь не заблужусь','cat-build':'Построим мне домик?','step-1':'Какой загрузчик берём?','step-2':'А версия?','step-3':'Выбери ядро','step-4':'Смотри, что нашлось','step-5':'Ура, почти готово!'};
const CLICK=['Буль!','Щекотно!','Я тёплый, не обожгись','Собери мне сборку','Хочу новую шапку'];
const talk=(text,wait=2600)=>{say.textContent=text;say.classList.add('on');clearTimeout(timer);timer=setTimeout(()=>say.classList.remove('on'),wait)};
const box=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h)};
const draw=animate(c,(t,dt)=>{jump=Math.max(0,jump-dt*1.8);joy=Math.max(0,joy-dt);const[lx,ly]=lookAt(c,.62,.25),up=Math.sin(Math.min(1,jump)*Math.PI)*17;g.clearRect(0,0,96,92);
 /* крышка */
 box(8,22,80,20,'#16060d');box(10,24,76,16,'#3a2470');box(10,24,76,3,'#6b45c4');box(10,37,76,3,'#2a1854');
 box(12,40,72,16,'#0b0614');
 Slug.draw(g,16,Math.round(16-up+Math.sin(t*1.6)*1.5),{t,lx,ly,blink:blinking(t),happy:joy>0,hat});
 /* передняя стенка */
 box(6,56,84,34,'#16060d');box(8,58,80,30,'#4b2f8f');for(const y of [66,76])box(8,y,80,2,'#3a2470');box(8,58,80,3,'#7c55d8');for(const x of [8,22,70,84]){box(x,58,4,30,'#ffc447');box(x,58,1,30,'#fff0a8')}
 box(41,54,14,14,'#16060d');box(43,56,10,10,'#ffd23f');box(47,59,2,4,'#7a4a00')});
c.addEventListener('pointerdown',e=>{jump=1;joy=1.4;hat=Slug.hats[(Slug.hats.indexOf(hat)+1)%Slug.hats.length];talk(CLICK[Math.random()*CLICK.length|0]);burst(e.clientX,e.clientY,22);draw()});
addEventListener('cheer',e=>{if(LINES[e.detail]){joy=1.2;jump=1;talk(LINES[e.detail]);draw()}});
setTimeout(()=>talk('Привет! Нажми на меня',3500),900)})();
