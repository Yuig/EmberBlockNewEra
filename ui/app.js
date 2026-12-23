/* настоящие данные и разделы лаунчера */
(()=>{
const el=(tag,props={},...kids)=>{const e=Object.assign(document.createElement(tag),props);e.append(...kids.flat().filter(x=>x!==null&&x!==undefined&&x!==false));return e};
const btn=(text,fn,cls='act')=>el('button',{className:cls,textContent:text,onclick:fn});
async function api(path,opt={}){let r;try{r=await fetch('/api/'+path,{...opt,headers:{'X-Ember':'1'}})}catch{throw new Error('Нет связи с лаунчером. Перезапустите его')}
  const j=await r.json().catch(()=>null);if(!r.ok)throw new Error(j&&j.error||'Ошибка');return j}
const post=async(path,body)=>api(path,{method:'POST',body:body instanceof Blob?await body.arrayBuffer():body});
let info=null,lib=null,current='',skinList=[],query='',draftSkinId=null,skinTab='all',bd={builds:[],selected:'',job:null},form=null,gameVersions=null;
const date=t=>t?new Date(t*1000).toLocaleDateString('ru-RU',{day:'numeric',month:'long',year:'numeric'}):'';
const mb=n=>n>1048576?(n/1048576).toFixed(1)+' МБ':Math.max(1,Math.round(n/1024))+' КБ';
const playtime=s=>{const h=Math.floor(s/3600),m=Math.floor(s%3600/60);return h?`${h} ч ${m} мин`:`${m} мин`};

function toast(text,actions=[],ms=6000){const t=$('#toast');t.replaceChildren(el('div',{textContent:text}),...actions.map(([n,f])=>btn(n,()=>{t.hidden=true;f()})),...(actions.length?[btn('Закрыть',()=>t.hidden=true)]:[]));t.hidden=false;clearTimeout(t._h);if(!actions.length)t._h=setTimeout(()=>t.hidden=true,ms)}
const run=async f=>{try{await f()}catch(e){toast(e.message)}};
const open=(what,name='',build='')=>run(()=>post(`open?what=${what}&name=${encodeURIComponent(name)}&build=${build}`));
const copy=text=>run(async()=>{await navigator.clipboard.writeText(text);toast('Адрес скопирован: '+text)});
const selected=()=>bd.builds.find(b=>b.id===bd.selected)||bd.builds.at(-1);
const play=(id)=>run(async()=>{const b=typeof id==='string'?bd.builds.find(x=>x.id===id):selected();if(!b)return toast('Сначала создай сборку в Библиотеке');const ov=launchScreen(b);try{const r=await post('play?build='+b.id);bd.selected=b.id;await refresh();if(current==='library'||current==='build')redraw();ov.ok(r);watchRun()}catch(e){ov.fail(e.message)}});

const skinUrl=s=>s.file||'/api/skin?id='+encodeURIComponent(s.id);
/* пока ничего не выбрано — Стив */
const chosen=()=>skinList.find(s=>s.id===info.settings.skin)||skinList.find(s=>s.id==='std:steve');
function applyAvatar(url){const [face,hat]=$('#avatar').children;for(const [e,x] of [[face,8],[hat,40]]){e.style.backgroundImage=`url("${url}")`;e.style.backgroundPosition=`${x/56*100}% ${8/56*100}%`}hat.hidden=url==='assets/skin.png'}
function applySkin(s=chosen()){const url=skinUrl(s),key=url+s.slim;if(applySkin.last===key)return;applySkin.last=key;build(url,s.mine,s.slim);applyAvatar(url);window.roomApi.refresh()}
async function loadSkins(){skinList=await api('skins');applySkin()}
function thumb(s){const box_=el('span',{className:'thumb'}),m=el('span',{className:'mini'});box_.append(m);const r=model(m,skinUrl(s),s.mine,s.slim);m.style.transform='rotateX(-8deg) rotateY(-24deg)';return box_}
/* старые скины 64×32 переводим в 64×64: левые руку и ногу получаем отражением правых */
async function toModern(file){let img;try{img=await createImageBitmap(file)}catch{return file}
  if(img.width!==64||img.height!==32)return file;
  const c=el('canvas',{width:64,height:64}),g=c.getContext('2d');g.imageSmoothingEnabled=false;g.drawImage(img,0,0);
  for(const [u,v,x,y] of [[0,16,16,48],[40,16,32,48]])for(const [sx,sy,dx,dy,w,h] of [[4,0,4,0,4,4],[8,0,8,0,4,4],[0,4,8,4,4,12],[8,4,0,4,4,12],[4,4,4,4,4,12],[12,4,12,4,4,12]]){
    g.save();g.translate(x+dx+w,y+dy);g.scale(-1,1);g.drawImage(img,u+sx,v+sy,w,h,0,0,w,h);g.restore()}
  const hat=g.getImageData(32,0,32,16).data;if(hat.every((q,i)=>i%4!==3||q===255))g.clearRect(32,0,32,16);
  return new Promise(ok=>c.toBlob(ok,'image/png'))}
function applySettings(){document.documentElement.dataset.accent=(window.NewYear&&window.NewYear.season())?'':(info.settings.accent||'');if(window.NewYear)window.NewYear.refresh();if(typeof paintTitleSlug==='function')paintTitleSlug();forced=info.settings.theme||'';paint();$('#nick').textContent=info.settings.nick||'Игрок';if(skinList.length)applySkin()}
async function saveSettings(patch){info=await post('settings',JSON.stringify({...info.settings,...patch}));applySettings()}

/* фон главной: ваши последние скриншоты с медленным движением камеры */
const shotsBox=el('div',{id:'shots','aria-hidden':'true'});document.querySelector('main').insertBefore(shotsBox,document.querySelector('.ui'));
let shotsKey='',shotsTimer=0;
function paintShots(){
  /* по умолчанию небо по времени суток; скриншоты ваших миров показываются, только если выбраны в настройках */
  const list=[]; /* фон главной всегда небо по местному времени игрока */
  const key=list.map(s=>s.build+s.name).join('|');
  document.documentElement.dataset.homebg=list.length?'shots':'sky';
  if(key===shotsKey)return;shotsKey=key;clearInterval(shotsTimer);shotsBox.replaceChildren();if(!list.length)return;
  let i=0;const layers=[0,1].map(()=>shotsBox.appendChild(el('div',{className:'shotlayer'})));
  const show=n=>{const L=layers[n%2],O=layers[(n+1)%2],s=list[n%list.length];
    const img=new Image();img.onload=()=>{L.style.backgroundImage=`url("${img.src}")`;const r=()=>Math.round((Math.random()*2-1)*40);L.style.setProperty('--dx',r()+'px');L.style.setProperty('--dy',r()/2+'px');L.classList.remove('sgo');void L.offsetWidth;L.classList.add('sgo','sin');O.classList.remove('sin')};
    img.src='/api/shot?build='+encodeURIComponent(s.build||'')+'&name='+encodeURIComponent(s.name)};
  show(0);if(list.length>1)shotsTimer=setInterval(()=>show(++i),9000)}
function renderHome(){paintShots();
  const items=[...lib.worlds.slice(0,3).map(w=>({c:'95,215,155',d:'M3 19 9 8l4 7 3-4 5 8z',name:w.title,img:'/api/world/icon?name='+encodeURIComponent(w.name)+'&build='+encodeURIComponent(w.build||''),sub:'мир · открыть папку',go:()=>open('saves',w.name,w.build)})),
    ...lib.servers.slice(0,2).map(s=>({c:'143,220,248',d:'M4 5h16v6H4zM4 13h16v6H4zM8 8h.1M8 16h.1',name:s.title||s.name||s.info,sub:'сервер · скопировать адрес',go:()=>copy(s.info)}))];
  $('#recent').replaceChildren(...(items.length?items.map(i=>{const b=el('button',{onclick:i.go}),ic=el('span',{className:'ic'});ic.style.setProperty('--c',i.c);const fallback=()=>{ic.classList.remove('pic');ic.innerHTML=`<svg viewBox="0 0 24 24"><path d="${i.d}"/></svg>`};fallback();
      if(i.img){const im=new Image();im.alt='';im.onload=()=>{ic.classList.add('pic');ic.replaceChildren(im)};im.src=i.img}b.append(ic,el('span',{textContent:i.name},el('small',{textContent:i.sub})));return b}):[el('p',{className:'note',textContent:lib.found?'Миров и серверов пока нет':'Папка игры не найдена',style:'padding:0 8px 8px'})]));
  const b=selected(),busy=bd.job&&bd.job.running&&b&&bd.job.build===b.id;
  {const cube=document.querySelector('.play .cube');if(cube){if(!cube._orig)cube._orig=cube.innerHTML;if(b){cube.classList.add('bic');cube.replaceChildren(Icons.draw(b.icon))}else{cube.classList.remove('bic');cube.innerHTML=cube._orig}}}
  $('#lastKind').textContent=b?'СБОРКА':'MINECRAFT';
  $('#lastName').textContent=b?b.name:'Пока нет ни одной сборки';
  $('#lastInfo').textContent=b?buildInfo(b)+(busy?' · скачивается':b.ready?' · готова к игре':' · не докачана'):'Выберите версию, и лаунчер скачает её';
  $('#playBtn').textContent=!b?'+ Создать сборку':busy?'Скачивается…':b.ready?'Играть':'Докачать';$('#playBtn').classList.toggle('gp',!!(b&&b.ready&&!busy))}
const buildInfo=b=>`${b.version} · ${b.loader==='fabric'?'Fabric'+(b.loaderVersion?' '+b.loaderVersion:''):'Vanilla'}`;
async function refresh(){[lib,bd]=await Promise.all([api('library'),api('builds')]);await loadSkins();renderHome()}

let jobTimer=0,dlMin=true,dlSeen=null;
const jobbar=el('div',{id:'jobbar',className:'glass',hidden:true,title:'Открыть окно загрузки',onclick:e=>{if(e.target.closest('button'))return;dlMin=false;dlSeen=null;showJob(bd.job)}});document.body.append(jobbar);
function showJob(j){dlScreen(j);jobbar.hidden=!(j&&j.running)||!dlMin;if(jobbar.hidden)return;
  const pct=j.total?Math.floor(j.done/j.total*100):0,bar=el('i');bar.style.width=pct+'%';
  jobbar.replaceChildren(el('div',{className:'t'},el('b',{textContent:j.name+': '+j.stage}),el('small',{textContent:(j.total>1?`${j.done} из ${j.total} файлов · `:'')+mb(j.bytes)}),el('span',{className:'prog'},bar)),
    btn('Отмена',()=>run(()=>post('job/cancel'))))}
function watchJob(){if(jobTimer)return;jobTimer=setInterval(async()=>{try{const {job}=await api('job');bd.job=job;showJob(job);
  if(window.roomApi.isOpen()&&job&&job.running&&window.roomState().act!=='load')window.roomApi.start('load');
  if(!job||!job.running){clearInterval(jobTimer);jobTimer=0;await refresh();if(['library','catalog','skins','build'].includes(current)){if(current==='build')await pages.load();redraw()}
    if(job)toast(job.error?`Сборка «${job.name}» не скачалась. ${job.error}`:`Сборка «${job.name}» готова`,[],9000)}}catch{}},600)}
async function startJob(path,body){dlMin=false;dlSeen=null;await post(path,body);await refresh();showJob(bd.job);watchJob()}
function redraw(){if(!current||$('#modal').hidden||current==='find')return;const y=$('#mScroll').scrollTop;draw();$('#mScroll').scrollTop=y}

/* ---------- сборки ---------- */
let dlgTimer=0;
const dlg=el('div',{id:'dlg',className:'overlay',hidden:true});document.body.append(dlg);
const randomIcon=()=>({bg:Math.random()*Icons.backgrounds|0,fig:Icons.figures[Math.random()*Icons.figures.length|0]});
function newBuild(){form={name:'',version:'',loader:'vanilla',snap:false,error:'',icon:randomIcon(),maker:false};panel('library');renderDialog();loadVersions()}
function closeDialog(){form=null;renderDialog()}
function loadVersions(){if(gameVersions)return;api('versions').then(r=>{gameVersions=r.versions;renderDialog()}).catch(e=>{if(form){form.error=e.message;renderDialog()}})}
/* своя картинка уменьшается до 128×128 */
async function customIcon(file){const img=await createImageBitmap(file).catch(()=>{throw new Error('Не получилось открыть картинку')});
  const side=Math.min(img.width,img.height),c=el('canvas',{width:128,height:128});c.getContext('2d').drawImage(img,(img.width-side)/2,(img.height-side)/2,side,side,0,0,128,128);return c.toDataURL('image/png')}
function iconMaker(icon,set,openMaker,toggle){
  const pickImg=filePick('image/png,image/jpeg,image/webp',false,x=>run(async()=>set({img:await customIcon(x[0])})));
  const pickRow=items=>el('div',{className:'picks'},items.map(([node,on,title,fn])=>el('button',{className:on?'on':'',title,ariaLabel:title,ariaPressed:String(on),onclick:fn},node)));
  return[el('div',{className:'iconrow'},Icons.draw(icon),btn('Собрать иконку',toggle,openMaker?'chev up':'chev'),btn('Своя картинка',()=>pickImg.click()),pickImg),
    openMaker&&el('span',{className:'lb',textContent:'Фоны'}),openMaker&&pickRow(Array.from({length:Icons.backgrounds},(_,i)=>[Icons.swatch(i),!icon.img&&icon.bg===i,'Фон '+(i+1),()=>set({bg:i,fig:icon.fig||'ember'})])),
    openMaker&&el('span',{className:'lb',textContent:'Слизняк'}),openMaker&&pickRow(Icons.figures.map((n,i)=>[Icons.figure(n),!icon.img&&icon.fig===n,'Фигурка '+(i+1),()=>set({bg:icon.bg||0,fig:n})]))].filter(Boolean)}
function renderDialog(){const old=dlg.firstElementChild,y=old?old.scrollTop:0,first=dlg.hidden||dlg.classList.contains('out');
  if(!form){if(!dlg.hidden){dlg.classList.add('out');dlgTimer=setTimeout(()=>{dlg.hidden=true;dlg.replaceChildren()},180)}return}
  clearTimeout(dlgTimer);dlg.classList.remove('out');dlg.hidden=false;
  const f=form,shown=(gameVersions||[]).filter(v=>f.snap||v.type==='release');if(!shown.some(v=>v.id===f.version))f.version=shown[0]?shown[0].id:'';
  const label=t=>el('span',{className:'lb',textContent:t});
  const name=el('input',{type:'text',value:f.name,maxLength:32,placeholder:'Моя сборка',ariaLabel:'Название',oninput:()=>f.name=name.value});
  const loader=el('select',{ariaLabel:'Загрузчик модов',onchange:()=>f.loader=loader.value},el('option',{value:'vanilla',textContent:'Vanilla'}),el('option',{value:'fabric',textContent:'Fabric'}));loader.value=f.loader;
  const ver=el('select',{ariaLabel:'Версия Minecraft',disabled:!shown.length,onchange:()=>f.version=ver.value},shown.length?shown.map(v=>el('option',{value:v.id,textContent:v.id+(v.type==='snapshot'?' (снапшот)':'')})):el('option',{textContent:f.error?'Список не загрузился':'Загружаю список версий…'}));if(f.version)ver.value=f.version;
  const snap=el('input',{type:'checkbox',checked:f.snap,onchange:()=>{f.snap=snap.checked;renderDialog()}});
  const create=Object.assign(btn('Создать',()=>{create.disabled=true;run(async()=>{try{await startJob('builds/create',JSON.stringify({name:f.name,version:f.version,loader:f.loader,icon:f.icon}));closeDialog();redraw()}finally{create.disabled=false}})},'act gold'),{disabled:!f.version});
  dlg.replaceChildren(el('div',{className:'dialog'+(first?' popin':''),role:'dialog',ariaModal:'true',ariaLabel:'Создать сборку'},el('h2',{textContent:'Создать сборку'}),
    label('Название'),name,label('Загрузчик модов'),loader,
    el('div',{className:'between'},label('Версия Minecraft'),el('label',{className:'switch lb'},'Снапшоты',snap)),ver,
    f.error&&el('p',{className:'note',textContent:f.error}),f.error&&btn('Повторить',()=>{f.error='';renderDialog();loadVersions()}),
    label('Иконка'),iconMaker(f.icon,icon=>{f.icon=icon;renderDialog()},f.maker,()=>{f.maker=!f.maker;renderDialog()}),
    el('p',{className:'note',style:'margin-top:14px',textContent:'Первая загрузка версии — несколько сотен мегабайт с серверов Mojang и Fabric.'}),
    el('div',{className:'foot'},btn('Отмена',closeDialog),create)));
  dlg.firstElementChild.scrollTop=y}
dlg.addEventListener('pointerdown',e=>{if(e.target===dlg)closeDialog()});

let sortBy='name',sortDir=1,libQuery='';
const SORTS={name:['Название',(a,b)=>a.name.localeCompare(b.name,'ru')],played:['Последний запуск',(a,b)=>(b.lastPlayed||0)-(a.lastPlayed||0)],created:['Дата создания',(a,b)=>b.created-a.created]};
const weight=n=>!n?'0 КБ':n<1048576?Math.max(1,Math.round(n/1024))+' КБ':n<1073741824?(n/1048576).toFixed(1).replace('.',',')+' МБ':(n/1073741824).toFixed(2).replace('.',',')+' ГБ';
function tile(b){const busy=bd.job&&bd.job.running&&bd.job.build===b.id;
  const go=el('button',{className:'quick',title:b.ready?'Играть':'Докачать',ariaLabel:(b.ready?'Играть: ':'Докачать: ')+b.name,disabled:!!busy,onclick:()=>b.ready?play(b.id):run(()=>startJob('builds/retry?id='+b.id).then(redraw))});
  go.innerHTML=`<svg viewBox="0 0 24 24"><path d="${b.ready?'M8 5v14l11-7z':'M11 4h2v10l4-4 1.4 1.4L12 18l-6.4-6.6L7 10l4 4z'}"/></svg>`;
  const pin=el('button',{className:'pin'+(b.pinned?' on':''),title:b.pinned?'Открепить':'Закрепить',ariaLabel:(b.pinned?'Открепить: ':'Закрепить: ')+b.name,ariaPressed:String(!!b.pinned),onclick:()=>run(async()=>{await post('builds/update?build='+b.id,JSON.stringify({pinned:!b.pinned}));await refresh();redraw()})});
  pin.innerHTML='<svg viewBox="0 0 24 24"><path d="M8 3h8l-1.5 6 3.5 4v2h-5v6l-1 1-1-1v-6H6v-2l3.5-4z"/></svg>';
  const last=b.lastPlayed?'Играл: '+new Date(b.lastPlayed).toLocaleDateString('ru-RU',{day:'numeric',month:'long'}):'Ещё не запускалась';
  const chip=(k,v)=>el('span',{className:'chip'},el('i',{textContent:k}),v);
  const t=el('div',{className:'tile'+(selected().id===b.id?' on':'')+(b.pinned?' pinned':'')},el('button',{className:'face',ariaLabel:'Открыть сборку '+b.name,onclick:()=>pages.open(b.id)},Icons.draw(b.icon)),
    el('div',{className:'tmain'},el('b',{textContent:b.name}),el('small',{textContent:buildInfo(b)+(busy?' · скачивается':b.ready?'':' · не докачана')}),
      el('div',{className:'tchips'},chip('В игре',playtime(lib.buildTime[b.id]||0)),chip('Вес',weight(b.size)),chip('',last))),
    el('div',{className:'tact'},go,pin));
  t.dataset.name=b.name.toLowerCase();return t}
function libraryView(){
  const extra=(lib.worlds.length+lib.servers.length)>0&&el('details',{},el('summary',{textContent:'Миры и серверы'}),
    ...(lib.worlds.length?group('Миры',lib.worlds.map(w=>row(w.title,[w.info,date(w.time)].filter(Boolean).join(' · '),btn('Папка',()=>open('saves',w.name,w.build))))):[]),
    ...(lib.servers.length?group('Серверы',lib.servers.map(s=>row(s.name||s.info,s.info,btn('Копировать',()=>copy(s.info))))):[]));
  const head=el('div',{className:'libhead'},btn('+ Создать сборку',newBuild,'act gold big2'));
  if(!bd.builds.length)return[head,empty('Сборок пока нет.',btn('+ Создать первую сборку',newBuild,'act gold big2')),extra];
  const list=bd.builds.slice().sort((a,b)=>(!!b.pinned-!!a.pinned)||SORTS[sortBy][1](a,b)*sortDir);
  const grid=el('div',{className:'tiles'},list.map(tile)),none=el('p',{className:'note',textContent:'Ничего не найдено',hidden:true});
  const filter=()=>{let n=0;for(const c of grid.children){c.hidden=!c.dataset.name.includes(libQuery.trim().toLowerCase());n+=!c.hidden}none.hidden=!!n};
  const search=el('input',{type:'text',value:libQuery,placeholder:'Поиск по сборкам…',ariaLabel:'Поиск по сборкам',oninput:()=>{libQuery=search.value;filter()}});filter();
  const sorts=el('div',{className:'seg'},Object.entries(SORTS).map(([k,[n]])=>el('button',{className:(sortBy===k?'on sortk '+(sortDir>0?'asc':'desc'):''),textContent:n,onclick:()=>{sortDir=sortBy===k?-sortDir:1;sortBy=k;redraw()}})));
  return[head,el('div',{className:'libbar'},search,sorts),grid,none,extra]}

const mascot=()=>{const m=Icons.figure('ember');m.classList.add('mascot');return m};
const empty=(text,...acts)=>el('div',{className:'empty'},mascot(),el('p',{textContent:text}),el('div',{className:'tools2'},...acts));
const row=(title,sub,...acts)=>el('div',{className:'row'},el('div',{className:'t',textContent:title},sub&&el('small',{textContent:sub})),...acts);
const group=(name,rows)=>[el('h3',{textContent:name}),rows.length?el('div',{className:'list'},rows):el('p',{className:'note',textContent:'Пока пусто'})];
const missing=()=>!lib.found&&el('div',{className:'row'},el('div',{className:'t',textContent:'Папка Minecraft не найдена'},el('small',{textContent:lib.dir})),btn('Настройки',()=>panel('settings')));
const filePick=(accept,multiple,fn)=>{const i=el('input',{type:'file',accept,multiple,hidden:true});i.onchange=()=>{fn([...i.files]);i.value=''};return i};

const titleSlug=$('#titleSlug');
/* слизень в шапке; в новогодний сезон в колпаке (холст выше на 4 пикселя, место в шапке то же) */
function paintTitleSlug(){if(!titleSlug||!window.Slug)return;const ny=!!(window.NewYear&&window.NewYear.season());if(paintTitleSlug.k===ny)return;paintTitleSlug.k=ny;
  const canvas=el('canvas',{width:64,height:ny?60:56});if(ny)canvas.className='ny-hat';window.Slug.draw(canvas.getContext('2d'),0,ny?4:0,{t:0,happy:false,hat:ny?'santa':undefined});titleSlug.replaceChildren(canvas)}
paintTitleSlug();
const wc=window.windowControls;
const maxButton=$('#maximizeWindow');
const setMaximizedIcon=maximized=>{
  maxButton.innerHTML=maximized
    ? '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="5" y="2.5" width="8" height="8" rx="1.4"/><path d="M3 5.5v7a1 1 0 0 0 1 1h7"/></svg>'
    : '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="3" width="10" height="10" rx="1.7"/></svg>';
  maxButton.setAttribute('aria-label',maximized?'Восстановить окно':'Развернуть');
  maxButton.title=maximized?'Восстановить':'Развернуть';
};
if(wc){$('#minimizeWindow').onclick=()=>wc.minimize();maxButton.onclick=()=>wc.toggleMaximize();$('#closeWindow').onclick=()=>wc.close();wc.onMaximizedState?.(setMaximizedIcon);wc.isMaximized?.().then(setMaximizedIcon).catch(()=>{})}
const pages=window.BuildPages({current:()=>current,defaults:()=>info.settings,el,btn,api,post,run,toast,filePick,mb,playtime,copy,date,row:(...x)=>row(...x),mascot,iconMaker,play,startJob:(...x)=>startJob(...x),refresh:()=>refresh(),redraw:()=>redraw(),panel:id=>panel(id),show:id=>panel(id),openDir:open,bd:()=>bd,lib:()=>lib,
  gear:()=>{const s=el('span',{className:'svg'});s.innerHTML=$('#tabs [data-tab=settings] svg').outerHTML;return s},scrollTop:()=>$('#mScroll').scrollTo({top:0,behavior:'smooth'})});
/* ---------- настройки ---------- */
let folderInfo=null,commonList=[];
const LANGS=[['','Не менять (как решит игра)'],['ru_ru','Русский'],['en_us','English'],['uk_ua','Українська'],['be_by','Беларуская'],['kk_kz','Қазақша'],['de_de','Deutsch'],['fr_fr','Français'],['es_es','Español'],['pl_pl','Polski'],['zh_cn','简体中文']];
async function loadSettings(){const [i,f,c]=await Promise.all([api('settings'),api('folders'),api('common')]);info=i;folderInfo=f;commonList=c.servers}
const set=patch=>run(async()=>{await saveSettings(patch);if('gameDir'in patch){await loadSettings();await refresh()}sleepCheck();redraw()});
const opt=(title,text,...ctl)=>el('div',{className:'opt'},el('div',{className:'txt'},el('b',{textContent:title}),text&&el('small',{textContent:text})),...ctl);
/* откат на предыдущую версию: скачиваем установщик прошлого релиза с GitHub и ставим поверх, установщик заменяет файлы новой версии файлами старой */
function friendsView(){
  const c=el('canvas',{width:64,height:60,className:'fr-slug',ariaHidden:'true'}),g=c.getContext('2d');g.imageSmoothingEnabled=false;
  const t0=performance.now(),still=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hat=window.NewYear&&window.NewYear.season()?'santa':undefined;
  const frame=now=>{const t=(now-t0)/1000;g.clearRect(0,0,64,60);window.Slug.draw(g,0,4,{t,sad:true,lx:0,ly:.9,blink:t%4>3.85,hat});if(!still&&(c.isConnected||now-t0<600))requestAnimationFrame(frame)};
  requestAnimationFrame(frame);
  const add=btn('+ Добавить друга',()=>toast('Друзья появятся в версии 0.4.0'),'act gold big2');add.disabled=true;add.title='Скоро в 0.4.0';
  return[el('div',{className:'libhead'},add),
    el('div',{className:'empty'},c,el('p',{textContent:'Друзей пока нет.'}),
      el('small',{className:'fr-note',textContent:'Добавление по @юзернейму, статусы «в сети» и приглашения в игру появятся в версии 0.4.0. Ember ID уже работает, ваш профиль и значки будут ждать вас.'}),
      el('span',{className:'fr-soon',textContent:'СКОРО В 0.4.0'}))]}
function rollbackRow(){
  const status=el('small',{textContent:'Проверяю, какие версии доступны…'}),go=btn('Вернуть прошлую версию',()=>{},'act');
  go.disabled=true;let sure=0;
  const row=el('div',{className:'opt'},el('div',{className:'txt'},el('b',{textContent:'Вернуться на прошлую версию'}),el('small',{textContent:'Если после обновления что-то работает не так, можно вернуться на предыдущую версию лаунчера. Ваши миры, сборки и настройки останутся на месте.'}),status),go);
  async function load(){
    try{const r=await api('update/rollback');
      if(!r.available){status.textContent=r.error==='limit'?'GitHub временно отказал в запросе (лимит запросов, это бывает при VPN). Попробуйте через час.':r.error?'Не удалось связаться с GitHub. Проверьте интернет или VPN и откройте настройки заново.':'Сейчас у вас версия '+r.current+'. Более ранней версии пока нет.';go.disabled=true;return}
      const v=r.target.version;
      status.textContent='Сейчас у вас версия '+r.current+'. Можно вернуться на '+v+'.';
      go.disabled=false;go.textContent='Вернуться на '+v;
      go.onclick=()=>{
        if(!sure){sure=setTimeout(()=>{sure=0;go.textContent='Вернуться на '+v},6000);go.textContent='Точно? Нажмите ещё раз';return}
        clearTimeout(sure);sure=0;go.disabled=true;
        run(async()=>{try{await window.RollbackScreen.run({from:r.current,to:v,mascot:mascot(),api,post,mb})}
        catch(e){toast('Не получилось вернуться на прошлую версию: '+e.message);go.disabled=false;go.textContent='Вернуться на '+v}})}
    }catch{status.textContent='Не удалось проверить версии. Проверьте подключение к интернету.'}}
  load();return row}
const section=(title,...kids)=>el('section',{className:'set'},el('h3',{textContent:title}),...kids.filter(Boolean));
const field=(key,placeholder,label)=>{const i=el('input',{type:'text',value:info.settings[key],placeholder,ariaLabel:label,onchange:()=>set({[key]:i.value})});return i};
const toggle=(key,label)=>{const i=el('input',{type:'checkbox',checked:info.settings[key]==='1',ariaLabel:label,onchange:()=>set({[key]:i.checked?'1':'0'})});return el('label',{className:'switch'},i)};
const chips=(key,items,label)=>el('div',{className:'chips',role:'group',ariaLabel:label},items.map(([v,n])=>el('button',{textContent:n,className:info.settings[key]===v?'on':'',ariaPressed:String(info.settings[key]===v),onclick:()=>set({[key]:v})})));
const select=(key,items,label)=>{const s=el('select',{ariaLabel:label,onchange:()=>set({[key]:s.value})},items.map(([v,n])=>el('option',{value:v,textContent:n})));s.value=info.settings[key];return s};
const gb=n=>(n/1073741824).toFixed(0)+' ГБ';
function settingsView(){if(!folderInfo)return[];const c=info.settings,total=info.totalMemory;
  const head=el('span',{className:'head'}),sk=chosen(),url=skinUrl(sk);for(const [x,show] of [[8,true],[40,!sk.mine]]){if(!show)continue;const i=el('i');i.style.cssText='position:absolute;inset:0;image-rendering:pixelated;background-size:800% 800%';i.style.backgroundImage=`url("${url}")`;i.style.backgroundPosition=`${x/56*100}% ${8/56*100}%`;head.append(i)}
  const nick=el('input',{type:'text',value:c.nick,maxLength:16,placeholder:'Ник для Minecraft',ariaLabel:'Имя в игре',onchange:()=>set({nick:nick.value})});
  const mem=el('input',{type:'range',min:0,max:Math.max(2,Math.min(32,total-2)),value:+c.memory||0,ariaLabel:'Память по умолчанию',oninput:()=>memOut.textContent=+mem.value?mem.value+' ГБ':'Авто',onchange:()=>set({memory:+mem.value?mem.value:''})}),memOut=el('b',{textContent:c.memory?c.memory+' ГБ':'Авто'});
  const folder=(title,text,path,free,change,what,key)=>el('div',{className:'opt wide'},el('div',{className:'txt'},el('b',{textContent:title}),el('small',{textContent:text}),el('small',{textContent:path+' · свободно на диске: '+gb(free)})),change,btn('Открыть',()=>run(()=>post('folders/open?what='+what))));
  const moveBtn=btn('Выбрать…',()=>run(async()=>{moveBtn.disabled=true;moveBtn.textContent='Переношу…';try{folderInfo=await post('folders/move')}finally{await refresh();redraw()}}));
  return[
   section('Профиль',el('div',{className:'account'},head,el('div',{className:'txt'},el('b',{textContent:c.nick||'Игрок'}),el('small',{textContent:'Этот ник виден в лаунчере и в самой игре.'})),btn('Сменить скин',()=>panel('skins'))),
     opt('Имя в игре','Так вас зовут в игре. Этот же ник показывается на главном экране лаунчера.',nick),opt('Цветовая тема','Цвет кнопок и подсветки во всём лаунчере.',accentPicker(c.accent||'',v=>run(async()=>{await saveSettings({accent:v});redraw()}))),...(window.EmberExtras?EmberExtras.rows(c):[])),
   ...(window.NewYear?[window.NewYear.section({section,opt,toggle,btn,run,redraw})]:[]),
   section('Производительность',opt('Работать в трее','Крестик прячет лаунчер к часам, а не закрывает. Правый клик по значку открывает меню: играть, показать, выйти.',toggle('tray','Работать в трее')),opt('Экономить ресурсы в фоне','Когда лаунчер свёрнут или вы играете, анимации и 3D-персонаж отключаются, чтобы не грузить компьютер.',toggle('saveBg','Экономить ресурсы в фоне')),opt('Освобождать память в фоне','Если лаунчер скрыт в трее или свёрнут 5 минут, окно полностью закрывается, и остаётся только значок у часов: лаунчер занимает минимум памяти. Клик по значку открывает его за секунду. Игра и скачивания не прерываются. Работает вместе с «Работать в трее».',toggle('ramSleep','Освобождать память в фоне')),opt('Режим сна','Если вы не пользуетесь лаунчером 5 минут, он засыпает: на весь экран дремлет наш питомец, а анимации выключаются. Любая клавиша или движение мыши его разбудит.',toggle('sleep','Режим сна')),
     opt('Частота анимаций','Насколько плавно двигается 3D-персонаж. «Авто» подбирает по вашему монитору, 30 кадров нагружает слабый компьютер меньше.',chips('fps',[['','Авто'],['60','60'],['30','30']],'Частота анимаций'))),
   section('Настройки игры',opt('Копировать мои настройки игры в новые сборки','Новая сборка сразу получит ваши звук, клавиши и графику, и настраивать заново не придётся.',toggle('autoRef','Копировать мои настройки игры в новые сборки')),
     opt('Язык игры в новых сборках','Этот язык будет выбран в новой сборке.',select('lang',LANGS,'Язык игры')),
     opt('Сохранённые настройки игры',info.reference?'Сохранены. Чтобы обновить, откройте настройки любой сборки, вкладка «Игра».':'Пока не сохранены. Запустите сборку, настройте игру и выйдите из неё, затем в настройках сборки нажмите «Запомнить настройки игры».')),
   section('Папки',folder('Папка сборок','Моды, миры и настройки сборок. При смене папки сборки переносятся.',folderInfo.instances,folderInfo.freeInstances,moveBtn,'instances'),
     folder('Папка файлов игры','Здесь лежат файлы самой игры: версии Minecraft, библиотеки и ресурсы. Можно выбрать другой диск, если на этом мало места.',folderInfo.game,folderInfo.freeGame,btn('Выбрать…',()=>run(async()=>{folderInfo=await post('folders/game');await loadSettings();await refresh();redraw()})),'game'),
     c.gameDir&&opt('Стандартная папка игры',info.defaultGameDir,btn('Вернуть стандартную',()=>set({gameDir:''})))),
   section('Java',opt('Путь к Java','Оставьте пустым, и лаунчер сам найдёт или скачает нужную Java.',field('javaPath','Авто','Путь к Java по умолчанию')),
     opt('Оперативная память по умолчанию',`Сколько памяти получает игра, если для сборки не выбрано своё. Всего на компьютере: ${total} ГБ.`,mem,memOut),
     opt('Режим уборки памяти','Технический параметр, влияет на плавность игры. Если не уверены, оставьте «Авто».',chips('gc',[['','Авто'],['g1','G1GC'],['zgc','ZGC']],'Режим уборки памяти')),
     opt('Дополнительные параметры запуска','Для опытных: параметры, которые добавляются к запуску всех сборок. Если не уверены, оставьте пустым.',field('args','Необязательно','Аргументы Java по умолчанию'))),
   section('О лаунчере',opt('Версия','Emberblock Launcher '+info.version),rollbackRow()),
   authors()]}

/* Авторские аватары. Официальные знаки используются как идентификаторы брендов. */
function authors(){
  const mine=el('span',{className:'head'}),face=el('i');
  face.style.backgroundImage='url("assets/kirill.png")';
  face.style.backgroundPosition=`${8/56*100}% ${8/56*100}%`;
  mine.append(face);
  const claudeMark=el('span',{className:'head'});
  const claudeImg=el('img',{src:'assets/claude-mark.svg',alt:'Claude',style:'width:100%;height:100%;object-fit:contain;padding:13px;box-sizing:border-box'});
  claudeMark.append(claudeImg);
  const chatMark=el('span',{className:'head'});
  const chatImg=el('img',{src:'assets/openai-mark.svg',alt:'OpenAI',style:'width:100%;height:100%;object-fit:contain;padding:13px;box-sizing:border-box'});
  chatMark.append(chatImg);
  const make=(icon,label,cls,attrs={})=>{const link=el(attrs.href?'a':'span',{className:'person '+cls,ariaLabel:label,title:label,...attrs},icon);return el('div',{className:'author-item'},link,el('span',{textContent:label}))};
  const me=make(mine,'LXEWUXY','creator-person',{href:'https://t.me/EmberblockOfficial',target:'_blank',rel:'noreferrer'});
  const claude=make(claudeMark,'Claude','claude-person');
  const chatgpt=make(chatMark,'ChatGPT','chatgpt-person');
  return el('div',{className:'authors'},el('b',{textContent:'Авторы:'}),el('div',{className:'people'},me,claude,chatgpt))}

/* ===== Ember AI: чат, карточка согласия и результат действий ===== */
const EI={
 spark:'M12 2v5M12 17v5M2 12h5M17 12h5M5 5l3.5 3.5M15.5 15.5 19 19M19 5l-3.5 3.5M8.5 15.5 5 19M12 8l2 3 3 1-3 2-2 3-2-3-3-2 3-1z',
 shield:'M12 3 20 6v6c0 4.5-3.2 7.8-8 9-4.8-1.2-8-4.5-8-9V6zM9 12l2.2 2.2L15.5 10',
 eye:'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
 down:'M12 3v12M7 11l5 5 5-5M4 20h16',
 power:'M12 3v9M6.5 6.5a8 8 0 1 0 11 0',
 plus:'M12 5v14M5 12h14',
 send:'m4 12 16-8-5 16-3-7-8-1ZM12 13l8-9',
 check:'m5 12.5 4.5 4.5L19 7.5',
 x:'M6 6l12 12M18 6 6 18',
 clip:'M20 11.5 12 19.500a5 5 0 0 1-7-7l8-8a3.500 3.500 0 0 1 5 5l-8 8a2 2 0 0 1-3-3l7-7',
 lock:'M7 11V8a5 5 0 0 1 10 0v3M5 11h14v10H5zM12 15v2.500',
 trash:'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
 file:'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6',
 info:'M12 8v.01M11 12h1v5h1M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z'};
const eico=(n,cls='')=>{const s=document.createElementNS('http://www.w3.org/2000/svg','svg');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('aria-hidden','true');if(cls)s.setAttribute('class',cls);const p=document.createElementNS('http://www.w3.org/2000/svg','path');p.setAttribute('d',EI[n]);s.append(p);return s};
const orb=(size='')=>el('span',{className:'em-orb '+size},eico('spark'));
/* безопасный мини-Markdown: только DOM, без innerHTML */
function emInline(s){const out=[],re=/(\*\*[^*]+\*\*|`[^`]+`)/g;let last=0,m;while((m=re.exec(s))){if(m.index>last)out.push(s.slice(last,m.index));const t=m[0];out.push(t[0]==='*'?el('strong',{textContent:t.slice(2,-2)}):el('code',{className:'em-ic',textContent:t.slice(1,-1)}));last=m.index+t.length}if(last<s.length)out.push(s.slice(last));return out}
function emRich(text){const wrap=el('div',{className:'em-text'}),bullet=/^\s*([•\-*]|\d+[.)])\s+/;
  String(text).split(/```[\w-]*\n?([\s\S]*?)```/g).forEach((part,i)=>{
    if(i%2){wrap.append(el('pre',{className:'em-code'},el('code',{textContent:part.replace(/\n$/,'')})));return}
    for(const block of part.split(/\n{2,}/).map(s=>s.trim()).filter(Boolean)){const lines=block.split('\n');
      if(lines.every(l=>bullet.test(l))){const ul=el(/^\s*\d/.test(lines[0])?'ol':'ul',{className:'em-list'});lines.forEach(l=>ul.append(el('li',{},...emInline(l.replace(bullet,'')))));wrap.append(ul)}
      else wrap.append(el('p',{},...lines.flatMap((l,j)=>j?[document.createElement('br'),...emInline(l)]:emInline(l))))}});
  return wrap}
const emSize=n=>n>1048576?(n/1048576).toFixed(1)+' МБ':Math.max(1,Math.round(n/1024))+' КБ';
const emWhere=b=>b?'сборка '+b:'основная папка Minecraft';
let emberPlan=null,emberBusy=false,emberUi=null; /* ожидающее решение игрока и занятость переживают смену вкладки */

function emberResultCard(r){
  if(r.declined)return el('div',{className:'em-result no'},el('h4',{},eico('shield'),'Вы отказали в разрешении'),el('ul',{},el('li',{},eico('lock'),el('div',{textContent:'Ничего не скачивалось, не просматривалось и не менялось.'}))));
  const rows=[];
  (r.read||[]).forEach(p=>rows.push([ 'eye',p,'Файл прочитан (без изменений)']));
  (r.disabled||[]).forEach(n=>rows.push(['power','Мод отключён: '+n,'Файл стал '+n+'.disabled, вернуть можно переименованием']));
  (r.downloaded||[]).forEach(f=>rows.push(['down','Скачано и проверено: '+f.name,f.path+' · '+emSize(f.bytes)]));
  (r.failedReads||[]).forEach(f=>rows.push(['info','Не удалось прочитать: '+f,'']));
  return el('div',{className:'em-result'},el('h4',{},eico('check'),'Готово, всё выполнено'),el('ul',{},...rows.map(([i,t,s])=>el('li',{},eico(i),el('div',{},t,s&&el('small',{textContent:s}))))))}

function emberView(){
  const historyKey='emberblock.ember.chat.v1';
  let history=[];try{history=JSON.parse(localStorage.getItem(historyKey)||'[]')}catch{}
  if(!Array.isArray(history))history=[];history=history.filter(m=>m&&['user','assistant'].includes(m.role)&&typeof m.content==='string').slice(-30);
  const save=()=>{try{localStorage.setItem(historyKey,JSON.stringify(history.slice(-30)))}catch{}};
  let attached=[];
  const root=el('div',{className:'ember-chat'});
  const messages=el('div',{className:'ember-messages',role:'log','aria-live':'polite'});
  const clear=btn('',()=>{if(emberBusy||emberPlan)return;history=[];save();drawMessages()},'em-btn');clear.append(eico('trash'),'Новый чат');clear.title='Очистить переписку';
  const limitChip=el('span',{className:'em-limit',title:'Лимит бесплатного ИИ: сколько запросов вы потратили и когда лимит сбросится'});
  const fmtIn=sec=>sec>=3600?Math.floor(sec/3600)+' ч '+Math.round(sec%3600/60)+' мин':Math.max(1,Math.round(sec/60))+' мин';
  async function refreshLimit(){if(!limitChip.isConnected&&limitChip._seen)return;limitChip._seen=true;
    try{const u=await api('ai/usage');
      const n=u.used,word=n%10===1&&n!==11?'запрос':[2,3,4].includes(n%10)&&![12,13,14].includes(n)?'запроса':'запросов';
      const wait=u.resetIn?' · сброс через '+fmtIn(u.resetIn):'';
      limitChip.textContent=u.blocked?'Лимит исчерпан'+(' · сброс через '+fmtIn(u.resetIn||60)):
       u.limit!=null?'Осталось '+u.remaining+' из '+u.limit+wait:
       n?'За час: '+n+' '+word+wait:'За час: запросов пока нет';
      limitChip.classList.toggle('bad',!!u.blocked||(u.limit!=null&&u.remaining<=Math.ceil(u.limit*.1)))}catch{}}
  refreshLimit();const limitTimer=setInterval(()=>{if(!limitChip.isConnected)clearInterval(limitTimer);else refreshLimit()},20000);
  const head=el('header',{className:'em-head'},orb(),el('div',{className:'em-who'},el('b',{textContent:'Ember AI'}),el('small',{title:'Видит файлы игры, остальное только по вашему разрешению'},el('i',{className:'em-dot'}),'на связи')),limitChip,el('span',{className:'em-badge'},eico('shield'),'Действия только с согласия'),clear);
  const row=(m)=>{
    if(m.role==='user')return el('div',{className:'em-row user'},el('div',{className:'ember-msg'},emRich(m.content)));
    if(m.result)return el('div',{className:'em-row'},orb('sm'),emberResultCard(m.result));
    return el('div',{className:'em-row'},orb('sm'),el('div',{className:'ember-msg'},emRich(m.content)))};
  const typing=label=>el('div',{className:'em-row',id:'emTyping'},orb('sm'),el('div',{className:'ember-msg'},el('span',{className:'em-typing'},el('i'),el('i'),el('i'),el('span',{textContent:label}))));
  function drawMessages(){messages.replaceChildren();if(typeof refreshLimit==='function')setTimeout(refreshLimit,400);
    if(!history.length&&!emberBusy)messages.append(el('div',{className:'ember-empty'},orb('lg'),el('h2',{textContent:'Привет, я Ember'}),el('p',{textContent:'Я рядом. Можем поговорить, разобраться с Minecraft, найти причину вылета или починить игру — любые изменения и загрузки только после вашего согласия.'}),el('div',{className:'ember-chips'},...[['Почему лагает?','Почему у меня лагает игра? Посмотри мой ПК, итоги последнего запуска и моды и скажи, что поменять.',1],['Расскажи про мою сборку','Расскажи простыми словами, какие моды в моей выбранной сборке и с чего начать.',1],['Перенести на новую версию','Хочу перенести мою выбранную сборку на новую версию Minecraft. Проверь, какие моды уже вышли.',0],['Подобрать моды','Помоги подобрать моды для моей выбранной сборки. Я расскажу, что хочу: ',0]].map(([t,m,s])=>btn(t,()=>{input.value=m;input.focus();if(s){voiceMode=false;sendMessage()}},'ember-chip')))));
    history.forEach(m=>messages.append(row(m)));
    if(emberBusy)messages.append(typing(emberBusy));
    messages.scrollTop=messages.scrollHeight}
  const picker=el('input',{type:'file',accept:'.log,.txt,.json,.crash,.png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp,text/plain,application/json',multiple:true,hidden:true});
  const attach=btn('',()=>picker.click(),'ember-attach');attach.append(eico('clip'));attach.title='Прикрепить лог или изображение';attach.setAttribute('aria-label','Прикрепить файл или изображение');
  const attachInfo=el('div',{className:'ember-attach-info',hidden:true});
  const drawAttached=()=>{attachInfo.hidden=!attached.length;attachInfo.replaceChildren(...attached.map((f,i)=>el('span',{className:'em-chipx'},eico(f.type==='image'?'eye':'file'),el('span',{textContent:f.name}),(()=>{const b=el('button',{type:'button',title:'Убрать','aria-label':'Убрать '+f.name,onclick:()=>{attached.splice(i,1);drawAttached()}});b.append(eico('x'));return b})())))};
  picker.onchange=async()=>{const files=[...picker.files||[]];for(const f of files){if(f.type.startsWith('image/')&&f.size>3*1024*1024){toast('Изображение «'+f.name+'» больше 3 МБ.');continue}if(!f.type.startsWith('image/')&&f.size>250*1024){toast('Файл «'+f.name+'» больше 250 КБ.');continue}try{if(f.type.startsWith('image/')){const data=await new Promise((ok,fail)=>{const r=new FileReader();r.onload=()=>ok(String(r.result));r.onerror=fail;r.readAsDataURL(f)});attached.push({type:'image',name:f.name,data})}else attached.push({type:'text',name:f.name,text:(await f.text()).slice(0,180000)})}catch{toast('Не удалось прочитать '+f.name)}}picker.value='';drawAttached()};
  const input=el('textarea',{placeholder:'Напишите или нажмите микрофон…',rows:1,ariaLabel:'Сообщение для Ember'});
  /* голос: микрофон в поле ввода и переключатель озвучки в шапке, отдельных кнопок на экране нет */
  const V=()=>EB.voice;let listening=false,voiceMode=false;
  const vstat=el('div',{className:'em-vstat',hidden:true,role:'status'});const vbar=el('i');
  const showV=(t,err)=>{vstat.hidden=!t;vstat.classList.toggle('err',!!err);vstat.replaceChildren(...(err?[]:[el('span',{className:'vm'},vbar)]),el('span',{textContent:t||''}))};
  const mic=btn('',()=>voiceToggle(),'ember-mic');mic.innerHTML='<svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';mic.title='Говорить с Ember';mic.setAttribute('aria-label','Говорить с Ember');
  const snd=btn('',()=>{V().setSpeak(!V().speakOn);paintSnd()},'em-btn em-snd');const paintSnd=()=>{snd.replaceChildren(el('span',{className:'gi '+(V().speakOn?'gi-sound':'gi-mute')}),V().speakOn?'Голос':'Без голоса');snd.title=V().speakOn?'Ember отвечает голосом, когда вы говорите (нажмите, чтобы выключить)':'Ответы только текстом'};paintSnd();
  async function voiceToggle(){
    if(listening){V().stopListening();return}
    if(emberBusy||emberPlan||emberUi)return;
    V().stopSpeaking();listening=true;mic.classList.add('on');showV('Слушаю… говорите');
    try{const t=await V().hear({onLevel:l=>{if(l<0){vbar.classList.add('ind');return}vbar.classList.remove('ind');vbar.style.transform='scaleX('+(.08+l*.92)+')'},onStage:s=>showV(s),onText:t=>showV('«'+t+'»')});
      if(t){showV('');voiceMode=true;input.value=t;sendMessage()}else showV('Я не расслышала. Нажмите микрофон и повторите.',true)}
    catch(e){showV(V().explain(e),true)}
    finally{listening=false;mic.classList.remove('on')}}
  /* голосовой ответ и ответ «да/нет» на карточке согласия */
  async function speakReply(text,askConsent){
    if(!voiceMode||!V().speakOn&&!askConsent)return;
    await V().say(text);
    if(!askConsent||!voiceMode)return;
    const card=root.querySelector('.em-consent-back');if(!card)return;
    showV('Скажите «да» или «нет»');
    try{const t=(await V().hear({onLevel:l=>{if(l<0){vbar.classList.add('ind');return}vbar.classList.remove('ind');vbar.style.transform='scaleX('+(.08+l*.92)+')'}})).toLowerCase();showV('');
      if(!root.querySelector('.em-consent-back'))return;
      if(/(^|\s)(нет|не надо|не нужно|отмен|отказ|стоп|не разрешаю)/.test(t))card.querySelector('.em-no')?.click();
      else if(/(^|\s)(да|давай|разреш|соглас|ок|окей|хорошо|конечно|делай|угу|ага)/.test(t))card.querySelector('.em-yes')?.click();
      else showV('Не поняла ответ. Нажмите кнопку на карточке.',true)}catch(e){showV(V().explain(e),true)}}
  input.addEventListener('input',()=>{input.style.height='auto';input.style.height=Math.min(140,input.scrollHeight)+'px'});
  const send=btn('',()=>{voiceMode=false;sendMessage()},'ember-send');send.append(eico('send'));send.title='Отправить';send.setAttribute('aria-label','Отправить');
  const lock=()=>{const off=!!emberBusy||!!emberPlan||!!emberUi;send.disabled=off;attach.disabled=off;clear.disabled=off};
  const compose=el('div',{className:'ember-compose'},attach,mic,input,send);
  const foot=el('div',{className:'ember-foot'},eico('lock'),el('span',{textContent:'Ember читает снимок папки игры и прикреплённые логи. Просмотр других файлов, отключение модов и загрузки — только после вашего «Согласиться». Сообщения уходят сервису Vireonix: не отправляйте пароли и токены.'}));

  /* карточка согласия поверх чата */
  function showConsent(){
    root.querySelector('.em-consent-back')?.remove();
    const plan=emberPlan;if(!plan)return;
    const sec=(icon,title,items,render)=>items.length?el('section',{className:'em-sec'},el('h5',{},eico(icon),title,el('em',{textContent:items.length})),...items.map(render)):null;
    let working=false;
    const decide=async yes=>{if(working)return;working=true;back.querySelectorAll('button').forEach(b=>b.disabled=true);removeEsc();
      const id=plan.id;emberPlan=null;back.remove();lock();
      emberBusy=yes?'Выполняю то, что вы разрешили…':'';drawMessages();lock();
      try{const r=await post(`ai/approve?id=${encodeURIComponent(id)}&decision=${yes?'yes':'no'}`);
        history.push({role:'assistant',content:r.reply,result:r.declined?{declined:true}:r.result});
        if(r.followup)history.push({role:'assistant',content:r.followup})}
      catch(e){history.push({role:'assistant',content:'Не получилось выполнить: '+e.message})}
      finally{emberBusy=false;save();drawMessages();lock();input.focus()}};
    const onKey=e=>{if(!back.isConnected){removeEsc();return}if(e.key==='Escape'){e.preventDefault();e.stopPropagation();decide(false)}};const removeEsc=()=>document.removeEventListener('keydown',onKey,true);document.addEventListener('keydown',onKey,true);
    const no=btn('',()=>decide(false),'em-no');no.append(eico('x'),'Отказаться');
    const yes=btn('',()=>decide(true),'em-yes');yes.append(eico('check'),'Согласиться');
    const back=el('div',{className:'em-consent-back'},el('div',{className:'em-consent',role:'dialog','aria-modal':'true','aria-labelledby':'emCT'},
      el('div',{className:'em-c-head'},el('span',{className:'em-shield'},eico('shield')),el('div',{},el('h3',{id:'emCT',textContent:'Ember просит разрешение'}),el('p',{textContent:'Ничего не произойдёт, пока вы не согласитесь. Вот точный список действий.'}))),
      el('div',{className:'em-c-body'},
        sec('eye','Посмотреть файлы',plan.reads,x=>el('div',{className:'em-item'},el('b',{textContent:x.path}),el('span',{textContent:x.reason}),el('small',{textContent:emWhere(x.build)+' · только чтение, файл не меняется'}))),
        sec('power','Отключить моды',plan.disables,x=>el('div',{className:'em-item'},el('b',{textContent:x.name}),el('span',{textContent:x.reason}),el('small',{},emWhere(x.build)+' · станет ',el('code',{textContent:x.name+'.disabled'}),' — обратимо'))),
        sec('down','Скачать файлы',plan.downloads,x=>el('div',{className:'em-item'},el('b',{textContent:x.name}),el('span',{textContent:x.reason}),el('small',{},x.path+' · источник '+x.host+' · ',el('code',{textContent:x.algo+' '+x.sum.slice(0,16)+'…'}))))),
      el('div',{className:'em-scope'},eico('lock'),el('div',{textContent:'Доступны только папки Minecraft и сборок EmberBlock. Миры, аккаунты, пароли, токены и системные папки Windows закрыты. Загрузки — только с официальных серверов и с проверкой контрольной суммы; программы не запускаются.'})),
      el('div',{className:'em-c-foot'},no,yes)));
    root.append(back);setTimeout(()=>no.focus(),30);lock()}

  /* карточка согласия на управление самим лаунчером (действия ember-ui) */
  async function followUp(content){
    emberBusy='Ember отвечает…';drawMessages();lock();
    try{const r=await post('ai/chat',JSON.stringify({messages:[...history.slice(-24).map(m=>({role:m.role,content:m.content})),{role:'user',content}],screen:EB.screenText(),voice:voiceMode}));
      history.push({role:'assistant',content:r.reply});if(r.plan)emberPlan=r.plan;if(r.ui&&r.ui.actions&&r.ui.actions.length&&!r.plan)emberUi=r.ui}
    catch(e){history.push({role:'assistant',content:'Не получилось ответить: '+e.message})}
    finally{emberBusy=false;history=history.slice(-30);save();drawMessages();lock();if(emberPlan)showConsent();else if(emberUi)showUiConsent();speakReply(history.at(-1)?.content||'',!!(emberPlan||emberUi))}}
  function showUiConsent(){
    root.querySelector('.em-consent-back')?.remove();
    const ui=emberUi;if(!ui)return;let working=false;
    const decide=async yes=>{if(working)return;working=true;back.querySelectorAll('button').forEach(b=>b.disabled=true);removeEsc();emberUi=null;back.remove();
      if(!yes){history.push({role:'assistant',content:'Хорошо, ничего не делаю. Лаунчер ничего не выполнял.'});save();drawMessages();lock();return}
      const done=[];let look=false;
      let moved=false;
      for(const x of ui.actions){if(x.type==='look'){look=true;continue}
        toast('Ember: '+(x.label||'действие'),[],2600);
        try{await EB.runAction(x);done.push(x.label);if(x.type==='panel'||x.type==='open-build')moved=true}catch(e){done.push(x.label+' — не получилось: '+e.message)}
        await new Promise(r=>setTimeout(r,1100))}
      if(look){await new Promise(r=>setTimeout(r,500));const img=await EB.capture();
        if(!img){history.push({role:'assistant',content:'Не получилось сделать снимок окна лаунчера.'});save();drawMessages();lock();return}
        emberBusy='Ember смотрит на экран…';drawMessages();lock();
        try{const r=await post('ai/chat',JSON.stringify({messages:[...history.slice(-24).map(m=>({role:m.role,content:m.content})),{role:'user',content:[{type:'text',text:'[СООБЩЕНИЕ ЛАУНЧЕРА] Игрок разрешил посмотреть на экран'+(done.length?' и лаунчер выполнил: '+done.join('; '):'')+'. Вот скриншот окна лаунчера.'},{type:'image_url',image_url:{url:img}}]}],screen:EB.screenText()}));
          history.push({role:'assistant',content:r.reply});if(r.plan)emberPlan=r.plan;if(r.ui&&r.ui.actions&&r.ui.actions.length&&!r.plan)emberUi=r.ui}
        catch(e){history.push({role:'assistant',content:'Не получилось посмотреть: '+e.message})}
        finally{emberBusy=false;history=history.slice(-30);save();drawMessages();lock();if(emberPlan)showConsent();else if(emberUi)showUiConsent()}return}
      await followUp('[СООБЩЕНИЕ ЛАУНЧЕРА] Игрок разрешил, лаунчер выполнил: '+done.join('; ')+'. Скажи коротко и по-доброму, что готово.');
      /* Ember показала изменения на нужной вкладке — теперь возвращаем игрока в чат */
      if(moved)setTimeout(()=>{try{EB.panel('ember')}catch{}},300)};
    const onKey=e=>{if(!back.isConnected){removeEsc();return}if(e.key==='Escape'){e.preventDefault();e.stopPropagation();decide(false)}};const removeEsc=()=>document.removeEventListener('keydown',onKey,true);document.addEventListener('keydown',onKey,true);
    const no=btn('',()=>decide(false),'em-no');no.append(eico('x'),'Отказаться');
    const yes=btn('',()=>decide(true),'em-yes');yes.append(eico('check'),'Разрешить');
    const back=el('div',{className:'em-consent-back'},el('div',{className:'em-consent',role:'dialog','aria-modal':'true','aria-labelledby':'emUT'},
      el('div',{className:'em-c-head'},el('span',{className:'em-shield'},eico('shield')),el('div',{},el('h3',{id:'emUT',textContent:'Ember просит разрешение'}),el('p',{textContent:'Ничего не произойдёт, пока вы не согласитесь. Вот точный список действий в лаунчере.'}))),
      el('div',{className:'em-c-body'},el('section',{className:'em-sec'},el('h5',{},eico('spark'),'Действия в лаунчере',el('em',{textContent:ui.actions.length})),...ui.actions.map(x=>el('div',{className:'em-item'},el('b',{textContent:x.label}),x.reason?el('span',{textContent:x.reason}):null,x.risky?el('small',{textContent:'Это заметное действие: проверьте, что вы его просили'}):null)))),
      el('div',{className:'em-c-foot'},no,yes)));
    root.append(back);setTimeout(()=>no.focus(),30);lock()}

  async function sendMessage(){const text=input.value.trim();if((!text&&!attached.length)||emberBusy||emberPlan)return;
    const userText=text+(attached.length?'\nПрикреплено: '+attached.map(x=>x.name).join(', '):'');
    history.push({role:'user',content:userText||'Посмотри прикреплённые файлы.'});history=history.slice(-30);save();input.value='';input.style.height='auto';
    emberBusy='Ember думает…';drawMessages();lock();
    try{const outgoing=history.slice(-20).map(m=>({role:m.role,content:m.content}));
      if(attached.length){const parts=[];for(const f of attached){if(f.type==='text')parts.push({type:'text',text:'\n\nПрикреплённый файл '+f.name+':\n'+f.text});else parts.push({type:'image_url',image_url:{url:f.data}})}const last=outgoing.at(-1);last.content=[{type:'text',text:last.content},...parts]}
      const r=await post('ai/chat',JSON.stringify({messages:outgoing,screen:EB.screenText(),voice:voiceMode}));
      history.push({role:'assistant',content:r.reply});attached=[];drawAttached();
      if(r.plan)emberPlan=r.plan;
      if(r.ui&&r.ui.actions&&r.ui.actions.length&&!r.plan)emberUi=r.ui}
    catch(e){history.push({role:'assistant',content:'Не получилось подключиться: '+e.message+'\nПопробуйте ещё раз чуть позже.'})}
    finally{emberBusy=false;history=history.slice(-30);save();drawMessages();lock();if(emberPlan)showConsent();else if(emberUi)showUiConsent();else input.focus();speakReply(history.at(-1)?.content||'',!!(emberPlan||emberUi))}}
  input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();voiceMode=false;sendMessage()}});
  head.querySelector('.em-badge')?.after(snd);
  root.append(head,messages,attachInfo,vstat,compose,picker,foot);drawMessages();lock();if(emberPlan)showConsent();else if(emberUi)showUiConsent();
  if(emberPrefill&&!emberBusy&&!emberPlan){input.value=emberPrefill;emberPrefill='';setTimeout(()=>sendMessage(),250)}
  return [root];
}

const PANELS={
 build:['',()=>pages.view()],
 find:['',()=>pages.findView()],
 library:['Библиотека',()=>libraryView()],
 catalog:['',()=>pages.catalogView(selected()?.id||'')],
 ember:['',()=>emberView()],
 skins:['Скины',()=>{const saved=chosen();if(draftSkinId&&!skinList.some(s=>s.id===draftSkinId))draftSkinId=null;const sel=skinList.find(s=>s.id===draftSkinId)||saved;const dirty=sel.id!==saved.id;if(dirty)applySkin(sel);
   const choose=s=>{draftSkinId=s.id;applySkin(s);const y=$('#mScroll').scrollTop;draw();$('#mScroll').scrollTop=y};
   const saveDraft=()=>run(async()=>{if(!draftSkinId||draftSkinId===saved.id)return;const id=draftSkinId;await saveSettings({skin:id});draftSkinId=null;applySkin.last='';applySkin();const y=$('#mScroll').scrollTop;draw();$('#mScroll').scrollTop=y;toast('Скин «'+(skinList.find(s=>s.id===id)?.name||'')+'» сохранён')});
   const pick=filePick('image/png',true,files=>run(async()=>{let last='';for(const f of files)last=(await post('skins/add?name='+encodeURIComponent(f.name),await toModern(f))).id;await loadSkins();if(last){query='';draftSkinId=last;applySkin(skinList.find(s=>s.id===last))}draw()}));
   const card=s=>{const c=el('div',{className:'skin'+(s.id===sel.id?' on':'')},el('button',{className:'pick',onclick:()=>choose(s),ariaPressed:String(s.id===sel.id)},thumb(s),el('b',{textContent:s.name}),el('span',{className:'badge'+(s.season?' ny':s.reward?' gift':''),textContent:s.season?'ДО 8 ЯНВАРЯ':s.reward?'НАВСЕГДА':s.slim?'SLIM':'CLASSIC'})));
     c.dataset.name=s.name.toLowerCase();
     if(s.added){let sure=false;const d=el('button',{className:'del',title:'Удалить скин',ariaLabel:'Удалить скин '+s.name,onclick:()=>{if(!sure){sure=true;d.textContent='Удалить?';setTimeout(()=>{sure=false;d.textContent='🗑'},3000);return}
       run(async()=>{await post('skins/delete?id='+encodeURIComponent(s.id));if(draftSkinId===s.id)draftSkinId=null;applySkin.last='';await loadSkins();applySkin();draw()})}});c.append(d)}
     return c};
   const seasonal=skinList.filter(x=>x.season||x.reward),NYp=window.NewYear,gift=NYp&&NYp.lockedCard?NYp.lockedCard({el,btn}):null,hasTabs=seasonal.length>0||!!gift;if(!hasTabs)skinTab='all';
   const shown=skinTab==='season'?seasonal:skinList.filter(x=>!x.season&&!x.reward);
   const tabs=hasTabs?el('div',{className:'seg skintabs',role:'tablist',ariaLabel:'Раздел скинов'},[['all','Все скины',skinList.length-seasonal.length],['season','Сезонные',seasonal.length+(gift?1:0)]].map(([k,n,c])=>el('button',{className:skinTab===k?'on':'',role:'tab',ariaSelected:String(skinTab===k),onclick:()=>{skinTab=k;query='';const y=$('#mScroll').scrollTop;draw();$('#mScroll').scrollTop=y}},el('span',{textContent:n}),el('span',{className:'cnt',textContent:String(c)})))):null;
   const grid=el('div',{className:'skins'},shown.map(card),skinTab==='season'&&gift?gift:null),none=el('p',{className:'note',textContent:'Ничего не найдено',hidden:true});
   const filter=()=>{let n=0;for(const c of grid.children){c.hidden=!(c.dataset.name||'ember block новый год подарок').includes(query.trim().toLowerCase());n+=!c.hidden}none.hidden=!!n};
   const search=el('input',{type:'text',value:query,placeholder:`Поиск среди скинов: ${shown.length}`,ariaLabel:'Поиск скина',oninput:()=>{query=search.value;filter()}});filter();
   const action=dirty?btn('Сохранить',saveDraft,'save-skin'):btn('Изменить имя',()=>panel('settings'));
   return[el('div',{className:'wardrobe'},el('div',{className:'side'},el('div',{className:'preview'}),el('b',{textContent:info.settings.nick||'Игрок'}),action),
     el('div',{},tabs,el('div',{className:'skinbar'},btn('+ Добавить скин',()=>pick.click(),'act gold'),search),
     grid,none,skinTab==='season'?el('p',{className:'note ny-note-skins',textContent:'Сезонные скины доступны с 1 декабря по 8 января, потом они сами вернутся в следующем году. Если сезонный скин выбран, после 8 января лаунчер заменит его на Steve. Подарок «Ember Block» остаётся у вас навсегда и хранится на вашем Telegram-аккаунте: после переустановки войдите в профиль, и он вернётся.'}):null,el('p',{className:'note',style:'margin-top:14px',textContent:'Свой скин применяется к вашему персонажу в Minecraft при офлайн-запуске (нужна Java 17+) и виден только вам; другие игроки и серверы его не увидят. Steve и Alex — стандартные скины, они отображаются в лаунчере.'}))),pick]}],
 friends:['Друзья',()=>friendsView()],
 settings:['Настройки',()=>settingsView()],
 profile:['Профиль',()=>window.Profile?window.Profile.view({el,btn,skinUrl,skinList}):[]]};

/* на вкладке «Скины» главный персонаж переезжает в примерочную */
const stageHome=$('#stage').parentNode;
let shown='',modalTimer=0;
function moveStage(to){const s=$('#stage');if(s.parentNode!==to){to===stageHome?stageHome.insertBefore(s,stageHome.querySelector('.tools')):to.append(s);size()}}
const SUBS={friends:'Играйте вместе с друзьями',profile:'Ваш аватар, титул и значки',library:'Ваши сборки Minecraft: моды, миры и настройки в одном месте',skins:'Выберите внешность персонажа — она видна в лаунчере и в игре',settings:'Профиль, производительность, папки и Java'};
function draw(){const [title,body]=PANELS[current];$('#mTitle').textContent=title;$('#mTitle').hidden=!title;$('#mSub').textContent=SUBS[current]||'';$('#mSub').hidden=!title||!SUBS[current];$('#modal').dataset.view=current;moveStage(stageHome);$('#mBody').replaceChildren(...body().flat().filter(Boolean));
  const spot=$('#mBody .preview');if(spot)moveStage(spot);
  /* анимация только при переходе, а не при каждом обновлении */
  const key=current+(current==='build'||current==='find'?pages.currentId():'');if(shown!==key){shown=key;const box=$('.page');box.classList.remove('enter');void box.offsetWidth;box.classList.add('enter');setTimeout(()=>box.classList.remove('enter'),700)}
  const tab=current==='build'||current==='find'?'library':current;document.querySelectorAll('[data-tab]').forEach(b=>{const on=b.dataset.tab===tab;b.classList.toggle('on',on);b.setAttribute('aria-current',on?'page':'false')})}
async function reload(){await refresh();redraw()}
function panel(id){run(async()=>{if(!info)return;const back=$('#room').hidden?'Главная':'Назад в комнату';$('#mClose').title=back;$('#mClose').ariaLabel=back;current=id;await refresh();if(id==='build')await pages.load();if(id==='settings')await loadSettings();if(id==='profile'&&window.Profile)await window.Profile.load();if(current!==id)return;clearTimeout(modalTimer);$('#modal').classList.remove('out');$('#modal').hidden=false;shown='';draw();$('#mScroll').scrollTop=0})}
const closeModal=()=>{current='';shown='';closeDialog();pages.closeSettings();$('#modal').classList.add('out');modalTimer=setTimeout(()=>{moveStage(stageHome);$('#modal').hidden=true},200)};
$('#mClose').onclick=closeModal;document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{closeDialog();panel(b.dataset.tab)});addEventListener('keydown',e=>{if(e.key!=='Escape')return;const t=document.activeElement;if(!form&&t&&t.tagName==='TEXTAREA'&&t.value.trim()){t.blur();return}if(form)closeDialog();else if(pages.isSettingsOpen())pages.closeSettings();else if(!pages.closeMenu()&&current)closeModal()});
$('#avatar').onclick=()=>panel('profile');
document.querySelectorAll('[data-panel]').forEach(b=>b.onclick=()=>{panel(b.dataset.panel)});
$('#gear').onclick=$('#nick').onclick=()=>panel('settings');$('#nick').style.cursor='pointer';
$('#playBtn').onclick=()=>{const b=selected();if(!b)return newBuild();if(bd.job&&bd.job.running&&bd.job.build===b.id)return;
  if(bd.builds.filter(x=>x.ready).length>1)return choosePlay();
  if(!b.ready)return run(()=>startJob('builds/retry?id='+b.id));play(b.id)};
/* окно выбора сборки на весь лаунчер: показывается при нажатии «Играть», если сборок несколько */
function choosePlay(){
  document.querySelector('.pick-back')?.remove();
  const close=()=>{document.removeEventListener('keydown',onKey,true);back.classList.add('out');setTimeout(()=>back.remove(),200)};
  const onKey=e=>{if(e.key==='Escape'){e.preventDefault();close()}};document.addEventListener('keydown',onKey,true);
  const sel=selected();
  const card=b=>{const busy=bd.job&&bd.job.running&&bd.job.build===b.id;
    return el('button',{className:'pick'+(sel&&sel.id===b.id?' on':''),disabled:!b.ready||busy,ariaLabel:'Играть: '+b.name,onclick:()=>{close();play(b.id)}},
      el('span',{className:'pface'},Icons.draw(b.icon)),el('b',{textContent:b.name}),el('small',{textContent:buildInfo(b)+(busy?' · скачивается':!b.ready?' · не докачана':'')}),
      (lib.buildTime&&lib.buildTime[b.id])?el('small',{className:'pt',textContent:'Сыграно: '+playtime(lib.buildTime[b.id])}):null)};
  const back=el('div',{className:'pick-back',role:'dialog','aria-modal':'true','aria-label':'Выбор сборки',onclick:e=>{if(e.target===back)close()}},
    el('div',{className:'pick-win glass'},el('h2',{textContent:'Какую сборку запустить?'}),el('p',{textContent:'Выберите сборку, и игра начнёт запускаться'}),
      el('div',{className:'pick-grid'},...bd.builds.map(card)),btn('Отмена',close,'pick-cancel')));
  document.body.append(back);back.querySelector('.pick.on:not(:disabled), .pick:not(:disabled)')?.focus()}
window.app={play,panel};
/* экономия в фоне: окно свёрнуто или не в фокусе — анимации и 3D стоят */
let away=false;const drawn={};
function sleepCheck(){sleepCheck0();if(window.EmberSleep&&window.EmberSleep.on)document.documentElement.classList.add('asleep')}
function sleepCheck0(){document.documentElement.classList.toggle('asleep',!!info&&info.settings.saveBg!=='0'&&(document.hidden||away))}
addEventListener('blur',()=>{away=true;sleepCheck()});addEventListener('focus',()=>{away=false;sleepCheck()});document.addEventListener('visibilitychange',sleepCheck);
window.frameOk=(key,t)=>{if(document.documentElement.classList.contains('asleep'))return false;const fps=+(info&&info.settings.fps)||0;if(fps&&t-(drawn[key]||0)<1000/fps-3)return false;drawn[key]=t;return true};
addEventListener('focus',()=>{if(info&&$('#modal').hidden)run(refresh)});

const ACCENTS=[['','Ember','#8b5cf6','#e56bd8'],['emerald','Изумруд','#10b981','#06b6d4'],['ice','Лёд','#3b82f6','#22d3ee'],['fire','Огонь','#f97316','#ef4444']];
const accentPicker=(cur,pick)=>{const lock=!!(window.NewYear&&window.NewYear.season());if(lock)cur='__none__';const w=el('div',{className:'swatches'+(lock?' locked':''),role:'radiogroup',ariaLabel:'Цветовая тема'},ACCENTS.map(([v,n,x,y])=>{const s=el('button',{type:'button',className:'swatch'+(cur===v?' on':''),role:'radio',ariaChecked:String(cur===v),title:lock?'Недоступно во время Нового года':n,disabled:lock,onclick:()=>{if(!lock)pick(v)}},el('i'),el('span',{textContent:n}));s.firstChild.style.background=`linear-gradient(135deg,${x},${y})`;return s}));if(!lock)return w;return el('div',{},w,el('div',{className:'ny-lock-note',textContent:'Сейчас действует новогодняя тема. Выбор цвета вернётся 9 января.'}))};

/* ---------- экран загрузки сборки ---------- */
const dlSteps=b=>[['Получаю список','Список файлов'],['Скачиваю игру','Игра'],['Скачиваю библиотеки','Библиотеки'],['Скачиваю ресурсы','Звуки и языки'],...(b&&b.loader==='fabric'?[['Устанавливаю Fabric','Fabric']]:[]),['Скачиваю Java','Java']];
const fmtT=s=>s<60?Math.max(1,Math.round(s))+' с':Math.floor(s/60)+' мин '+(Math.round(s%60)?Math.round(s%60)+' с':'');
function dlScreen(j){
  let root=document.querySelector('#dl');
  if(!j){root?.remove();return}
  if(j.running&&dlMin){if(root)dlClose(true);return}
  if(!j.running&&!root)return;
  const b=bd.builds.find(x=>x.id===j.build);
  if(!root){const card=el('div',{className:'dlcard',role:'status'}),r=el('div',{id:'dl'},card);document.body.append(r);root=r;
    const onKey=e=>{if(e.key==='Escape'&&document.querySelector('#dl')){e.stopPropagation();dlHide()}};document.addEventListener('keydown',onKey,true);r._k=onKey}
  const card=root.firstChild,now=Date.now();
  /* скорость и остаток */
  if(!dlSeen)dlSeen={t:now,b:j.bytes,t0:now,speed:0};
  else if(now-dlSeen.t>=900){const inst=(j.bytes-dlSeen.b)/((now-dlSeen.t)/1000);dlSeen.speed=dlSeen.speed?dlSeen.speed*.6+inst*.4:inst;dlSeen.t=now;dlSeen.b=j.bytes}
  const pct=j.total?Math.min(100,Math.floor(j.done/j.total*100)):0,STEPS=dlSteps(b),idx=Math.max(0,STEPS.findIndex(s=>j.stage.startsWith(s[0])));
  const eta=j.total>8&&j.done>2?fmtT((now-dlSeen.t0)/1000/j.done*(j.total-j.done)):'';
  if(!j.running){
    const ok=!j.error,cancelled=/отменена/.test(j.error);
    card.className='dlcard '+(ok?'ok':cancelled?'warn':'bad');
    card.replaceChildren(el('div',{className:'dlic'},b?Icons.draw(b.icon):el('i')),el('h3',{textContent:ok?'Сборка «'+j.name+'» готова':cancelled?'Загрузка отменена':'Не удалось скачать'}),
      el('p',{textContent:ok?'Всё скачано и проверено. Можно играть.':j.error}),
      el('div',{className:'dlbtns'},ok?btn('Играть',()=>{dlClose();play(j.build)},'act gold'):btn('Понятно',dlClose,'act gold'),ok?btn('Закрыть',dlClose,'act'):null));
    card.querySelector('.gold')?.focus();return}
  if(card.dataset.run!=='1'){card.dataset.run='1';card.className='dlcard';
    card.replaceChildren(el('div',{className:'dlic'},b?Icons.draw(b.icon):el('i')),el('h3'),el('p',{className:'dlsub'}),el('div',{className:'dlsteps'},STEPS.map(s=>el('div',{className:'dls'},el('i'),el('span',{textContent:s[1]})))),
      el('div',{className:'dlbar'},el('b')),el('div',{className:'dlmeta'},el('span',{className:'m1'}),el('span',{className:'m2'})),
      el('div',{className:'dlbtns'},btn('Свернуть',dlHide,'act'),btn('Отмена',()=>run(()=>post('job/cancel')),'act danger')))}
  card.querySelector('h3').textContent='Скачиваю Minecraft '+(b?b.version:j.name);card.querySelector('.dlsub').textContent='Сборка «'+j.name+'»'+(b?' · '+(b.loader==='fabric'?'Fabric':'Vanilla'):'');
  {const box=card.querySelector('.dlsteps');if(box&&box.children.length!==STEPS.length)box.replaceChildren(...STEPS.map(s=>el('div',{className:'dls'},el('i'),el('span',{textContent:s[1]}))))}
  card.querySelectorAll('.dls').forEach((s,i)=>{s.className='dls'+(i<idx?' done':i===idx?' now':'')});
  const bar=card.querySelector('.dlbar b');bar.style.width=(j.total>1?Math.max(pct,2):38)+'%';bar.parentNode.classList.toggle('ind',!(j.total>1));
  card.querySelector('.m1').textContent=(j.total>1?pct+'% · '+j.done+' из '+j.total+' файлов':j.stage)+' · '+mb(j.bytes);
  card.querySelector('.m2').textContent=(dlSeen.speed>1024?mb(dlSeen.speed)+'/с':'')+(eta?' · осталось ≈ '+eta:'')}
function dlHide(){dlMin=true;dlClose(true);showJob(bd.job)}
function dlClose(keepBar){const r=document.querySelector('#dl');if(!r)return;document.removeEventListener('keydown',r._k,true);r.classList.add('out');setTimeout(()=>r.remove(),300);if(!keepBar){dlMin=true;jobbar.hidden=true}}

/* ---------- вылет игры → помощь Ember ---------- */
let runTimer=0,runShown=0,emberPrefill='';
function watchRun(){if(runTimer)return;runTimer=setInterval(async()=>{try{const {run:r}=await api('run');if(!r||r.running)return;clearInterval(runTimer);runTimer=0;if(r.at!==runShown){runShown=r.at;if(r.failed)crashCard(r);else if(r.perf&&(r.perf.advice.length||r.perf.loadSeconds!=null))perfCard(r)}}catch{}},2500)}
function perfCard(r){document.querySelector('#crash')?.remove();
  const p=r.perf,close=()=>{c.classList.add('out');setTimeout(()=>c.remove(),300)};
  const mins=Math.max(1,Math.round(r.seconds/60)),stat=(k,v)=>el('div',{className:'pf-s'},el('b',{textContent:v}),el('small',{textContent:k}));
  const mem=p.advice.find(x=>x.memory);
  const summary='Игра «'+r.name+'» только что закрылась. Итоги: играли ~'+mins+' мин, загрузка '+(p.loadSeconds==null?'неизвестно':Math.round(p.loadSeconds)+' с')+', памяти выдано '+p.memoryGb+' ГБ из '+p.totalGb+', провалов скорости '+p.lagSpikes+(p.oom?', была нехватка памяти':'')+(p.suspects.length?', подозрительные моды: '+p.suspects.map(s=>s.name).join(', '):'')+'. Объясни простыми словами, что можно улучшить для FPS и загрузки.';
  const c=el('div',{id:'crash',className:'glass perf',role:'status'},el('div',{className:'cx-ic'},eico('spark')),el('div',{className:'cx-t'},el('b',{textContent:'Итоги игры «'+r.name+'»'}),
    el('div',{className:'pf-g'},stat('играли',mins+' мин'),stat('загрузка',p.loadSeconds==null?'нет данных':Math.round(p.loadSeconds)+' с'),stat('память',p.memoryGb+' ГБ'),stat('провалы',String(p.lagSpikes))),
    ...p.advice.map(x=>el('small',{textContent:'• '+x.text}))),
    el('div',{className:'cx-b'},mem?btn('Поставить '+mem.memory+' ГБ',()=>run(async()=>{await saveSettings({memory:String(mem.memory)});toast('Память для игры: '+mem.memory+' ГБ');close()}),'act'):null,btn('Спросить Ember',()=>{emberPrefill=summary;close();panel('ember')},'act gold'),btn('Закрыть',close,'act')));
  document.body.append(c)}
function crashCard(r){document.querySelector('#crash')?.remove();
  const close=()=>{c.classList.add('out');setTimeout(()=>c.remove(),300)};
  const why=r.crash?'Найден отчёт о вылете ('+r.crash+').':'Код выхода: '+r.code+(r.seconds<20?'. Игра закрылась почти сразу после запуска.':'.');
  const c=el('div',{id:'crash',className:'glass',role:'alert'},el('div',{className:'cx-ic'},eico('spark')),el('div',{className:'cx-t'},el('b',{textContent:'«'+r.name+'» закрылась с ошибкой'}),el('small',{textContent:why+' Ember может прочитать отчёт и логи, найти причину и предложить исправление.'})),
    el('div',{className:'cx-b'},btn('Разобраться с Ember',()=>{emberPrefill='Игра «'+r.name+'» только что закрылась с ошибкой'+(r.crash?' (отчёт '+r.crash+')':' (код выхода '+r.code+')')+'. Посмотри crash-report и latest.log, объясни простыми словами, что сломалось, и предложи исправление.';close();panel('ember')},'act gold'),btn('Закрыть',close,'act')));
  document.body.append(c);setTimeout(()=>c.querySelector('.gold')?.focus(),50)}

/* ---------- экран запуска игры ---------- */
const TIPS=['Закреплённые сборки всегда стоят первыми в библиотеке.','Ember AI умеет искать причину вылета — спросите его.','Esc закрывает любую панель и окно.','Цветовую тему можно сменить в настройках.','Мод можно временно выключить переключателем, не удаляя.'];
function launchScreen(b){document.querySelector('#launch')?.remove();
  const title=el('h3',{textContent:'Запускаю «'+b.name+'»'}),line=el('p',{textContent:'Проверяю Java и файлы игры…'}),card=el('div',{className:'lcard',role:'status'},el('div',{className:'lic'},Icons.draw(b.icon)),title,line,el('div',{className:'lbar'},el('b')),el('div',{className:'tip',textContent:'Совет: '+TIPS[Math.floor(Math.random()*TIPS.length)]}));
  const root=el('div',{id:'launch'},card);document.body.append(root);let timer=0;
  const onKey=e=>{if(e.key==='Escape'){e.stopPropagation();close()}};document.addEventListener('keydown',onKey,true);
  const close=()=>{document.removeEventListener('keydown',onKey,true);clearTimeout(timer);root.classList.add('out');setTimeout(()=>root.remove(),400)};
  const finish=(cls,t,msg,auto)=>{card.className='lcard '+cls;title.textContent=t;line.textContent=msg;card.querySelector('.tip')?.remove();const cb=btn(cls==='ok'?'Отлично':'Закрыть',close,'act gold');card.append(cb);cb.focus();if(auto)timer=setTimeout(close,auto)};
  return{ok:r=>finish('ok','Игра запускается',(r.username?'Игрок: '+r.username+'\n':'')+(r.note?r.note+'\n':'')+'Окно Minecraft появится через несколько секунд.',4200),fail:m=>finish('bad','Не удалось запустить',m)}}

/* ---------- мастер первого запуска ---------- */
function onboard(){
  if(!info||info.settings.onboarded||info.settings.nick||bd.builds.length||document.querySelector('.wiz'))return;
  let step=0,nick='';const P=window.Profile,needId=()=>!!(P&&P.data&&P.data.available&&!P.data.account);
  if(P)P.load().then(()=>{if(step===1)draw()}).catch(()=>{});
  const root=el('div',{className:'wiz',role:'dialog','aria-modal':'true','aria-label':'Первый запуск'});document.body.append(root);
  const finish=async(then)=>{try{await saveSettings({onboarded:'1',seenVersion:info.version})}catch{}root.classList.add('out');setTimeout(()=>root.remove(),320);document.removeEventListener('keydown',onKey,true);if(then)then()};
  const leave=()=>{if(needId()&&step<2){step=2;draw()}else finish()};const onKey=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();leave()}};document.addEventListener('keydown',onKey,true);
  const valid=v=>/^[A-Za-z0-9_]{3,16}$/.test(v);
  const dots=()=>el('div',{className:'wdots'},[0,1,2,3].map(i=>el('i',{className:i===step?'on':''})));
  function draw(){
    const mas=el('div',{className:'wmas'},mascot());mas.querySelector('.bicon')?.classList.remove('mascot');
    let body;
    if(step===0){
      const input=el('input',{type:'text',maxLength:16,placeholder:'Например, Steve_2026',value:nick,ariaLabel:'Ник в игре',autocomplete:'off'}),err=el('div',{className:'werr'}),next=btn('Дальше',()=>go(),'act gold big2');
      const check=()=>{nick=input.value.trim();next.disabled=!valid(nick);err.textContent=nick&&!valid(nick)?'3–16 латинских букв, цифр или _':''};input.oninput=check;
      const go=async()=>{if(!valid(nick))return;next.disabled=true;try{await saveSettings({nick});step=1;draw()}catch(e){err.textContent=e.message;next.disabled=false}};
      input.onkeydown=e=>{if(e.key==='Enter')go()};check();setTimeout(()=>input.focus(),60);
      body=[mas,el('h2',{textContent:'Добро пожаловать в EmberBlock'}),el('p',{textContent:'Давайте быстро настроим лаунчер. Как вас зовут в игре? Этот ник будет и в лаунчере, и в Minecraft.'}),input,err,el('div',{className:'wfoot'},dots(),next)]}
    else if(step===1){
      body=[mas,el('h2',{textContent:'Выберите свой цвет'}),el('p',{textContent:'Тема меняет акценты и подсветку. Потом её можно сменить в настройках.'}),
        accentPicker(info.settings.accent||'',v=>run(async()=>{await saveSettings({accent:v});draw()})),
        el('div',{className:'wfoot'},dots(),btn('Дальше',()=>{step=needId()?2:3;draw()},'act gold big2'))]}
    else if(step===2){
      if(!P.url&&P.data.authUrl)P.url=P.data.authUrl;
      const link=P.url,failed=P.failed,redo=()=>{if(step===2)draw()};
      if(!link&&!P.starting&&!failed)P.start(redo);
      P.onLinked=()=>{P.onLinked=null;P.onExpired=null;step=3;draw()};
      P.onExpired=()=>{P.url='';P.start(redo)};
      if(link&&!P.timer)P.poll();
      const skip=()=>{P.onLinked=null;P.onExpired=null;P.stop();P.url='';post('account/cancel').catch(()=>{});step=3;draw()};
      const go=btn(failed?'Повторить':'Войти через Telegram',()=>{if(failed){P.failed=false;draw()}else if(link)window.open(link,'_blank')},'act gold big2');go.disabled=!failed&&!link;
      const qr=link?P.qr(link,172,'wqr'):el('div',{className:'wqr wait',textContent:failed?'Нет связи с сервером':'Готовлю QR-код…'});
      body=[mas,el('h2',{textContent:'Ваш Ember ID'}),el('p',{textContent:'Отсканируйте QR-код камерой телефона: откроется наш бот, нажмите в нём «Старт», и вход завершится сам. Это удобно, если Telegram на компьютере не открывается. Если он есть, нажмите кнопку.'}),qr,
        el('div',{className:'werr',textContent:failed?'Не получилось связаться с сервером. Можно продолжить без входа и войти позже в профиле.'+(P.err?' '+P.err:''):''}),
        el('div',{className:'wfoot'},dots(),el('div',{className:'wbtns'},btn('Пропустить',skip,'act'),go))]}
    else{
      const opt=(cls,t,s,fn,ic)=>{const b_=el('button',{className:'wopt '+cls,onclick:fn},el('span',{className:'ic',style:'--c:196,150,255'}),el('div',{},el('b',{textContent:t}),el('small',{textContent:s})));b_.firstChild.innerHTML='<svg viewBox="0 0 24 24"><path d="'+ic+'"/></svg>';return b_};
      body=[mas,el('h2',{textContent:'Всё готово, '+nick+'!'}),el('p',{textContent:'Осталось выбрать, с чего начать.'}),
        el('div',{className:'wopts'},opt('main','Создать первую сборку','Выберите версию Minecraft — лаунчер скачает всё сам',()=>finish(()=>newBuild()),'M12 5v14M5 12h14'),opt('','Осмотреться',"Открою главный экран, сборку можно создать позже в Библиотеке",()=>finish(),'M3 11 12 4l9 7M6 10v10h12V10')),
        el('div',{className:'wfoot'},dots(),el('span'))]}
    root.replaceChildren(el('div',{className:'wcard'},step<2&&btn('Пропустить',()=>leave(),'wskip'),...body));
  }
  draw()}
document.querySelector('#splashSlug').append(mascot());document.querySelector('#splashSlug .bicon').classList.remove('mascot');
/* заставка уходит, когда всё загрузилось, но не раньше чем через 2,2 секунды; дольше 8 секунд не держим */
const opened=Date.now();let splashGone=false;
function hideSplash(){if(splashGone)return;splashGone=true;const s=document.querySelector('#splash');setTimeout(()=>{s.classList.add('out');setTimeout(()=>s.remove(),500)},Math.max(0,2200-(Date.now()-opened)))}
let holdSplash=false;setTimeout(()=>{if(!holdSplash)hideSplash()},8000);
/* автообновление: если на GitHub вышла новая версия, скачиваем установщик прямо на экране загрузки и ставим */
async function autoUpdate(){
  let u;try{u=await Promise.race([api('update'),new Promise((_,r)=>setTimeout(()=>r(new Error('t')),4500))])}catch{return}
  if(!u||!u.newer||!u.installer)return;
  holdSplash=true;const bar=document.querySelector('#splash .load b'),ver=document.querySelector('#splash .ver');
  document.querySelector('#splash').classList.add('updating');bar.style.animation='none';bar.style.width='0%';
  sp('Найдено обновление '+u.latest+'. Скачиваю…');if(ver)ver.textContent='ОБНОВЛЕНИЕ · '+u.current+' → '+u.latest;
  try{await post('update/download');let st;
    for(let i=0;i<1800;i++){await new Promise(r=>setTimeout(r,250));st=await api('update/status');
      bar.style.width=st.pct+'%';sp('Скачиваю обновление '+u.latest+': '+st.pct+'%'+(st.total?' ('+mb(st.got)+' из '+mb(st.total)+')':''));
      if(st.state==='ready'||st.state==='error')break}
    if(!st||st.state!=='ready')throw new Error(st&&st.error||'не удалось скачать');
    bar.style.width='100%';sp('Устанавливаю обновление и перезапускаюсь…');await post('update/install');await new Promise(r=>setTimeout(r,15000))}
  catch(e){sp('Обновить не получилось ('+e.message+'). Запускаю текущую версию.');await new Promise(r=>setTimeout(r,1800))}
  finally{holdSplash=false;document.querySelector('#splash')?.classList.remove('updating');bar.style.animation='';bar.style.width='';if(ver)ver.textContent='NEW ERA · '+u.current}}
const sp=t=>{const e=document.querySelector('#splashStatus');if(e)e.textContent=t};
run(async()=>{try{sp('Загружаю профиль…');info=await api('settings');applySettings();sleepCheck();sp('Проверяю обновления…');await autoUpdate();sp('Читаю библиотеку сборок…');await refresh();sp('Готово!')}finally{hideSplash()}showJob(bd.job);if(bd.job&&bd.job.running)watchJob();setTimeout(()=>run(onboard),2900)});
/* ---------- мост для голоса и управления Ember ---------- */
window.EB={el,btn,post,api,toast,run,panel,play,reload:async()=>{info=await api('settings');applySettings();await refresh()},closeModal:()=>{if(!$('#modal').hidden)closeModal()},openBuild:id=>pages.open(id),saveSettings,refresh,redraw,startJob,open,
  get bd(){return bd},get info(){return info},get current(){return current},setPlan:p=>{emberPlan=p},eico,orb,
  screenText(){const out=[];out.push('Раздел: '+(($('#modal').hidden)?'Главная (3D-персонаж)':(document.querySelector('#mTitle')?.textContent||current)));
    const s=selected();if(s)out.push('Выбранная сборка: '+s.name+' ('+s.version+', '+(s.ready?'готова':'не скачана')+')');
    if(bd.job&&bd.job.running)out.push('Идёт загрузка: '+bd.job.name+' — '+bd.job.stage);
    const seen=new Set();document.querySelectorAll(($('#modal').hidden?'.ui':'#modal')+' h1,h2,h3,button,[role=tab]').forEach(n=>{const t=(n.textContent||n.ariaLabel||'').trim().replace(/\s+/g,' ').slice(0,60);if(t&&!seen.has(t)&&n.offsetParent&&!n.closest('#vo,#vorb'))seen.add(t)});
    out.push('Видимые элементы: '+[...seen].slice(0,50).join(' | '));return out.join('\n')},
  async capture(){try{return window.windowControls&&window.windowControls.capture?await window.windowControls.capture():''}catch{return ''}}};
})();
