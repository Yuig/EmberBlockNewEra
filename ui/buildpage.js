/* страница сборки, настройки и единый каталог контента */
window.BuildPages=c=>{
const {el,btn,api,post,run,toast,filePick,mb,playtime,copy}=c;
const svg=d=>{const s=el('span',{className:'svg'});s.innerHTML=`<svg viewBox="0 0 24 24"><path d="${d}"/></svg>`;return s};
const TYPE={mod:'Мод',shader:'Шейдер',resourcepack:'Набор ресурсов',datapack:'Датапак',modpack:'Сборка модов'};
let page={id:'',tab:'content',filter:'all',query:'',dir:'',items:[],info:null,updates:null,menu:false};
const B=()=>c.bd().builds.find(b=>b.id===page.id);
const q=()=>'build='+page.id;
const busy=b=>{const j=c.bd().job;return !!(j&&j.running&&j.build===b.id)};
function when(ms){if(!ms)return'ещё не было';const day=t=>new Date(t).setHours(0,0,0,0),d=Math.round((day(Date.now())-day(ms))/864e5);return d===0?'сегодня':d===1?'вчера':new Date(ms).toLocaleDateString('ru-RU',{day:'numeric',month:'long'})}
/* плавная смена содержимого */
const enter=e=>{e.classList.remove('enter');void e.offsetWidth;e.classList.add('enter')};
const slug=(text,...acts)=>el('div',{className:'empty'},c.mascot(),el('p',{textContent:text}),el('div',{className:'tools2'},...acts));
/* кнопка с подтверждением вторым нажатием */
function danger(text,sure,fn,cls='act'){let armed=false;const b=btn(text,()=>{if(!armed){armed=true;b.textContent=sure;setTimeout(()=>{armed=false;b.textContent=text},3500);return}fn()},cls+' danger');return b}
/* долгое действие: кнопка занята, пока оно идёт */
const slow=(b,label,fn)=>run(async()=>{const old=b.textContent;b.disabled=true;b.textContent=label;b.classList.add('wait');try{await fn()}finally{b.disabled=false;b.textContent=old;b.classList.remove('wait')}});

async function open(id,tab){if(page.id!==id)page={id,tab:'content',filter:'all',query:'',dir:'',items:[],info:null,updates:null,menu:false};if(tab)page.tab=tab;page.menu=false;c.show('build')}
async function load(){const id=page.id;const [info,list]=await Promise.all([api('build?'+q()),api('content?'+q())]);if(id===page.id){page.info=info;page.items=list.content}}
const reload=async()=>{await c.refresh();await load();c.redraw()};

/* ---------- содержимое вкладок ---------- */
function contentTab(box){const b=B();
  const list=el('div',{className:'list'});
  const fill=()=>{const s=page.query.trim().toLowerCase(),show=page.items.filter(x=>(page.filter==='all'||x.type===page.filter)&&x.title.toLowerCase().includes(s));
    list.replaceChildren(...(show.length?show.map(x=>{const args=`${q()}&type=${x.type}&name=${encodeURIComponent(x.name)}`;
      const sw=el('input',{type:'checkbox',checked:!x.off,title:x.off?'Включить':'Выключить',ariaLabel:'Включён: '+x.title,onchange:()=>run(async()=>{try{await post('content/toggle?'+args)}finally{await load();fill()}})});
      const pic=x.icon?el('img',{className:'pic',src:x.icon,alt:''}):el('span',{className:'pic letter',textContent:x.title[0].toUpperCase()});
      return el('div',{className:'row'+(x.off?' off':'')},pic,el('div',{className:'t',textContent:x.title},el('small',{textContent:`${TYPE[x.type]} · ${mb(x.size)}`+(x.off?' · выключен':'')})),el('label',{className:'switch'},sw),
        danger('Удалить','Точно?',()=>run(async()=>{await post('content/delete?'+args);await load();fill()})))})
      :[slug(page.items.length?'Ничего не найдено':'Здесь пока пусто. Добавьте файлы или найдите проекты на Modrinth.')]))};
  const search=el('input',{type:'text',value:page.query,placeholder:`Поиск (проектов: ${page.items.length})…`,ariaLabel:'Поиск по содержимому',oninput:()=>{page.query=search.value;fill()}});
  const pick=filePick('.jar,.zip,.mrpack',true,files=>run(async()=>{try{for(const f of files)await post(`content/add?${q()}&type=${page.filter}&name=${encodeURIComponent(f.name)}`,f)}finally{await reload()}}));
  const fabric=b.loader==='fabric';
  const opt=btn('Оптимизация',()=>slow(opt,'Ставлю моды…',async()=>{const r=await post('modrinth/optimize?'+q());await reload();toast((r.done.length?'Установлено: '+r.done.join(', '):'Всё уже стоит')+(r.skipped.length?'. Пропущено: '+r.skipped.join('; '):''),[],9000)}));
  opt.disabled=!fabric;opt.title=fabric?'Моды для повышения FPS: Sodium, Lithium, FerriteCore':'Работает только в сборке Fabric';
  const upd=btn(page.updates?.length?`Обновить (${page.updates.length})`:'Проверить обновления',()=>slow(upd,'Проверяю…',async()=>{const apply=page.updates?.length?'1':'0',r=await post(`modrinth/updates?${q()}&apply=${apply}`);page.updates=apply==='1'?null:r.found;
    toast(apply==='1'?'Обновлено: '+r.found.length:r.found.length?'Есть обновления: '+r.found.join(', '):'Обновлений нет');await reload()}),'link');
  upd.disabled=!page.items.some(x=>x.project);
  const seg=el('div',{className:'seg'},[['all','Всё'],['mod','Моды'],['resourcepack','Паки'],['shader','Шейдеры'],['datapack','Датапаки'],['modpack','Модпаки']].map(([k,n])=>el('button',{textContent:n,className:page.filter===k?'on':'',onclick:e=>{page.filter=k;[...seg.children].forEach(x=>x.classList.toggle('on',x===e.currentTarget));fill();enter(list)}})));
  box.append(el('div',{className:'libbar'},search,btn('Открыть каталог',()=>c.panel('catalog'),'act gold big2'),pick),
    el('div',{className:'between sub'},seg,el('div',{},upd,btn('↻ Перезагрузить',()=>run(reload),'link'))),list);fill()}
function filesTab(box){const list=el('div',{className:'list'}),path=el('b',{});
  const go=()=>run(async()=>{const dir=page.dir,r=await api(`files?${q()}&dir=${encodeURIComponent(dir)}`);if(dir!==page.dir)return;path.textContent='/ '+dir.split('/').join(' / ');
    list.replaceChildren(...(dir?[el('button',{className:'row file',textContent:'..',onclick:()=>{page.dir=dir.split('/').slice(0,-1).join('/');go()}})]:[]),
      ...r.files.map(f=>f.dir?el('button',{className:'row file',onclick:()=>{page.dir=(dir?dir+'/':'')+f.name;go()}},el('div',{className:'t',textContent:f.name})):el('div',{className:'row file'},el('div',{className:'t',textContent:f.name},el('small',{textContent:mb(f.size)})))));
    if(!r.files.length&&!dir)list.replaceChildren(slug('Папка сборки пока пустая'));enter(list)});
  box.append(el('div',{className:'between sub'},path,btn('Открыть в проводнике',()=>c.openDir('game','',page.id))),list);go()}
function worldsTab(box){const w=c.lib().worlds.filter(x=>x.build===page.id);
  box.append(w.length?el('div',{className:'list'},w.map(x=>c.row(x.title,[x.info,c.date(x.time)].filter(Boolean).join(' · '),btn('Папка',()=>c.openDir('saves',x.name,page.id))))):slug('Миров пока нет. Они появятся после игры в этой сборке.'))}
function serversTab(box){const s=page.info.servers;
  box.append(s.length?el('div',{className:'list'},s.map(x=>c.row(x.name||x.ip,x.ip,btn('Копировать адрес',()=>copy(x.ip))))):slug('Серверов пока нет. Добавьте их в самой игре.'))}
function logTab(box){const pre=el('pre',{className:'log'});
  const go=()=>run(async()=>{const r=await api('log?'+q());pre.textContent=r.text||'Журнал появится после первого запуска этой сборки.';pre.scrollTop=pre.scrollHeight});
  box.append(el('div',{className:'tools2'},btn('↻ Обновить',go),btn('Скопировать',()=>run(async()=>{await navigator.clipboard.writeText(pre.textContent);toast('Журнал скопирован')}))),pre);go()}
const TABS={content:['Контент',contentTab],files:['Файлы',filesTab],worlds:['Миры',worldsTab],servers:['Серверы',serversTab],log:['Журнал',logTab]};

function view(){const b=B();if(!b||!page.info)return[slug('Сборка не найдена',btn('В библиотеку',()=>c.panel('library'),'backb'))];
  const box=el('div',{className:'tabbox'});
  const show=()=>{box.replaceChildren();TABS[page.tab][1](box)};
  const seg=el('div',{className:'seg tabs2'},Object.entries(TABS).map(([k,[n]])=>el('button',{textContent:n,className:page.tab===k?'on':'',onclick:e=>{if(page.tab===k)return;page.tab=k;[...seg.children].forEach(x=>x.classList.toggle('on',x===e.currentTarget));show();enter(box)}})));
  const main=btn(busy(b)?'Скачивается…':b.ready?'Играть':'Докачать',()=>b.ready?c.play(b.id):run(()=>c.startJob('builds/retry?id='+b.id).then(c.redraw)),'act gold big2'+(b.ready&&!busy(b)?' gp':''));main.disabled=busy(b);
  const pop=page.menu&&el('div',{className:'pop'},btn('Открыть папку',()=>c.openDir('game','',b.id)),btn('На главный экран',()=>run(async()=>{await post('builds/select?id='+b.id);page.menu=false;await reload();toast('Теперь эта сборка на главном экране')})),
    b.ready&&btn('Создать копию',()=>duplicate(b)),!busy(b)&&danger('Удалить','Точно? В корзину',()=>remove(b)));
  const gear=el('button',{className:'round',title:'Настройки сборки',ariaLabel:'Настройки сборки',onclick:()=>settings(b.id)},c.gear());
  const head=el('div',{className:'hero'},Icons.draw(b.icon),el('div',{className:'t'},el('h1',{textContent:b.name}),
    el('div',{className:'tchips big'},...[['',(b.loader==='fabric'?'Fabric ':'Vanilla ')+b.version],['В игре',playtime(c.lib().buildTime[b.id]||0)],['Запуск',when(b.lastPlayed)],['Вес',mb(page.info.size)+(b.ready?'':' · не докачана')]].map(([k,v])=>el('span',{className:'chip'},el('i',{textContent:k}),v)))),
    main,gear,el('div',{className:'menuwrap'},el('button',{className:'round',textContent:'⋮',title:'Ещё',ariaLabel:'Ещё',onclick:()=>{page.menu=!page.menu;c.redraw()}}),pop));
  show();return[head,seg,box]}
const duplicate=b=>run(async()=>{toast('Копирую сборку…');const n=await post('builds/copy?build='+b.id);closeSettings();await c.refresh();toast('Копия готова');open(n.id)});
const remove=b=>run(async()=>{page.menu=false;await post('builds/delete?id='+b.id);closeSettings();await c.refresh();c.panel('library')});

/* ---------- настройки сборки ---------- */
const win=el('div',{id:'cfg',className:'overlay',hidden:true});document.body.append(win);
let cfg=null,hideTimer=0;
async function settings(id){await run(async()=>{const info=await api('build?build='+id);cfg={id,tab:'main',info,maker:false,change:false,snap:false,versions:null};clearTimeout(hideTimer);win.classList.remove('out');win.hidden=false;win.replaceChildren();renderSettings(true)})}
function closeSettings(){if(!cfg)return;cfg=null;win.classList.add('out');hideTimer=setTimeout(()=>{win.hidden=true;win.replaceChildren()},180)}
win.addEventListener('pointerdown',e=>{if(e.target===win)closeSettings()});
const save=patch=>run(async()=>{await post('builds/update?build='+cfg.id,JSON.stringify(patch));await c.refresh();renderSettings();c.redraw()});
const label=t=>el('span',{className:'lb',textContent:t});
const note=t=>el('p',{className:'note',textContent:t});
const choices=(items,value,pick)=>el('div',{className:'chips'},items.map(([v,n,off])=>el('button',{textContent:n,disabled:!!off,className:v===value?'on':'',onclick:()=>pick(v)})));
const modern=v=>{const m=/^(\d+)\.(\d+)/.exec(v);return !m||+m[1]>1||+m[2]>=18};

function mainSettings(b){const total=cfg.info.totalMemory,max=Math.max(2,Math.min(32,total-2)),presets=[[2,'Слабый ПК'],[Math.min(4,max),'Баланс'],[Math.max(2,Math.min(8,Math.floor(total/2))),'Максимум']];
  const name=el('input',{type:'text',value:b.name,maxLength:32,ariaLabel:'Название',onchange:()=>save({name:name.value})});
  const own=el('input',{type:'checkbox',checked:!!b.memory,onchange:()=>save({memory:own.checked?presets[1][0]:0})});
  const range=el('input',{type:'range',min:1,max,value:b.memory||presets[1][0],ariaLabel:'Память в гигабайтах',oninput:()=>out.textContent=range.value+' ГБ',onchange:()=>save({memory:+range.value})}),out=el('b',{textContent:(b.memory||presets[1][0])+' ГБ'});
  const args=el('input',{type:'text',value:b.args||'',placeholder:'Свои аргументы Java (необязательно)',ariaLabel:'Аргументы Java',onchange:()=>save({args:args.value})});
  return[label('Название'),name,label('Иконка'),...c.iconMaker(b.icon||{},icon=>save({icon}),cfg.maker,()=>{cfg.maker=!cfg.maker;renderSettings()}),
    el('div',{className:'between'},label('Оперативная память'),el('label',{className:'switch lb'},'Своё значение',own)),
    el('div',{className:'chips'},presets.map(([gb,n])=>el('button',{textContent:`${n} · ${gb} ГБ`,className:b.memory===gb?'on':'',onclick:()=>save({memory:gb})}))),
    b.memory?el('div',{className:'rangerow'},range,out):note(c.defaults().memory?`Сейчас действует общее значение: ${c.defaults().memory} ГБ.`:'Если оставить пусто, память выберет сама игра.'),note(`Всего на компьютере: ${total} ГБ.`),
    label('Сборщик мусора'),choices([['','Авто'],['g1','G1GC'],['zgc','ZGC',!modern(b.version)]],b.gc||'',gc=>save({gc})),note('«Авто» подходит почти всем. ZGC уменьшает микрофризы, если памяти много; он доступен для Minecraft 1.18 и новее.'),args,
    b.ready&&label('Копия сборки'),b.ready&&btn('Создать копию',()=>duplicate(b)),b.ready&&note('Копируются миры, настройки и моды.'),
    label('Удаление'),danger('Удалить сборку','Точно удалить? Папка уйдёт в корзину',()=>remove(b)),note('Вместе со сборкой уберутся её миры, настройки и моды.')]}
function installSettings(b){const rows=el('div',{className:'facts'},[['Платформа',b.loader==='fabric'?'Fabric '+(b.loaderVersion||''):'Vanilla'],['Версия игры',b.version]].map(([k,v])=>el('div',{},el('span',{textContent:k}),el('b',{textContent:v}))));
  let change=[btn('Изменить',()=>{cfg.change=true;renderSettings();if(!cfg.versions)run(async()=>{const r=await api('versions');if(cfg){cfg.versions=r.versions;renderSettings()}})})];
  if(cfg.change){const loader=el('select',{ariaLabel:'Новый загрузчик'},el('option',{value:'vanilla',textContent:'Vanilla'}),el('option',{value:'fabric',textContent:'Fabric'}));loader.value=cfg.loader||b.loader;loader.onchange=()=>cfg.loader=loader.value;
    const ver=el('select',{ariaLabel:'Новая версия',disabled:!cfg.versions},(cfg.versions||[]).filter(v=>cfg.snap||v.type==='release'||v.id===b.version).map(v=>el('option',{value:v.id,textContent:v.id})));if(cfg.versions)ver.value=cfg.version||b.version;ver.onchange=()=>cfg.version=ver.value;
    const snap=el('input',{type:'checkbox',checked:cfg.snap,onchange:()=>{cfg.snap=snap.checked;renderSettings()}});
    change=[label('Загрузчик модов'),loader,el('div',{className:'between'},label('Версия'),el('label',{className:'switch lb'},'Снапшоты',snap)),ver,note('Если в сборке уже есть моды и миры, смена версии может их сломать. Сначала сделайте копию.'),
      btn('Применить и скачать',()=>run(async()=>{if(!cfg.versions)return;const u=`builds/retry?id=${b.id}&loader=${loader.value}&version=${encodeURIComponent(ver.value)}`;closeSettings();await c.startJob(u);c.redraw()}),'act gold')]}
  const java=el('input',{type:'text',value:b.javaPath||'',placeholder:'Пусто — автоматически (рекомендуется)',ariaLabel:'Путь к Java',onchange:()=>save({javaPath:java.value})});
  return[label('Сведения об установке'),rows,...change,label('Java для этой сборки'),java,note('Если оставить пусто, EmberBlock ищет совместимую Java в папке игры, JAVA_HOME и PATH. Если Java не найдена, её нужно установить или указать путь здесь.'),
    label('Исправление сборки'),btn('Исправить',()=>run(async()=>{const u='builds/retry?id='+b.id;closeSettings();await c.startJob(u);c.redraw()})),note('Проверяет файлы игры и заново скачивает повреждённые. Миры и моды не трогаются.')]}
function gameSettings(b){const done=(path,text)=>run(async()=>{await post(path+'?build='+b.id);cfg.info=await api('build?build='+b.id);renderSettings();toast(text)});
  const apply=btn('Применить эталон',()=>done('reference/apply','Настройки применены'));apply.disabled=!cfg.info.reference;
  const keep=btn('Запомнить настройки игры',()=>done('reference/save','Эталон сохранён'),'act gold');keep.disabled=!cfg.info.options;
  return[label('Настройки игры (эталон)'),el('div',{className:'chips'},keep,apply),el('ol',{},['Запустите сборку, настройте язык, звук, клавиши и графику, затем выйдите из игры.','Нажмите «Запомнить настройки игры».','Новые сборки получат эти настройки сами, а в старых нажмите «Применить эталон».'].map(t=>el('li',{textContent:t}))),note('Нажимайте, когда игра закрыта. Прежние настройки сохраняются рядом с пометкой .ember-backup.'),
    label('Общие серверы'),btn('Добавить общие серверы',()=>run(async()=>{const r=await post('common/apply?build='+b.id);toast(r.added?'Добавлено серверов: '+r.added:'Добавлять нечего: список пуст или серверы уже есть')})),note('Список ведётся в настройках лаунчера. Эта кнопка возвращает и те серверы, которые вы удалили в игре.')]}
const CFG={main:['Основные',mainSettings],install:['Установка',installSettings],game:['Игра',gameSettings]};
function renderSettings(first){if(!cfg)return;const b=c.bd().builds.find(x=>x.id===cfg.id);if(!b)return closeSettings();
  const old=win.querySelector('.cfgbody'),y=old?old.scrollTop:0;
  const body=el('div',{className:'cfgbody'},CFG[cfg.tab][1](b).filter(Boolean));
  const nav=el('nav',{},Object.entries(CFG).map(([k,[n]])=>el('button',{textContent:n,className:cfg.tab===k?'on':'',onclick:()=>{if(cfg.tab===k)return;cfg.tab=k;win.querySelector('.cfgbody').scrollTop=0;renderSettings();enter(win.querySelector('.cfgbody'));win.querySelector('.cfgbody').scrollTop=0}})));
  win.replaceChildren(el('div',{className:'cfgwin'+(first?' popin':''),role:'dialog',ariaModal:'true',ariaLabel:'Настройки сборки'},el('header',{},Icons.draw(b.icon),el('h2',{textContent:b.name+' › Настройки'}),el('button',{className:'round',textContent:'✕',ariaLabel:'Закрыть',onclick:closeSettings})),nav,body));
  body.scrollTop=y}

/* ---------- каталог проектов ---------- */
const CATS={mod:{adventure:'Приключения',decoration:'Декор',equipment:'Снаряжение',food:'Еда','game-mechanics':'Механики игры',library:'Библиотеки',magic:'Магия',management:'Управление',mobs:'Мобы',optimization:'Оптимизация',storage:'Хранение',technology:'Технологии',transportation:'Транспорт',utility:'Утилиты',worldgen:'Генерация мира',cursed:'Проклятые'},
  resourcepack:{'vanilla-like':'Как в оригинале',realistic:'Реализм',simplistic:'Простые',themed:'Тематические',decoration:'Декор',combat:'Бой',tweaks:'Мелкие правки',audio:'Звуки',fonts:'Шрифты',gui:'Интерфейс'},
  shader:{'vanilla-like':'Как в оригинале',realistic:'Реализм','semi-realistic':'Полуреализм',fantasy:'Фэнтези',cartoon:'Мультяшные',cursed:'Проклятые'},
  datapack:{adventure:'Приключения',decoration:'Декор','game-mechanics':'Механики игры',magic:'Магия',mobs:'Мобы',technology:'Технологии',worldgen:'Генерация мира'},
  modpack:{adventure:'Приключения',optimization:'Оптимизация',magic:'Магия',technology:'Технологии',vanilla:'Близко к оригиналу'}};
let fs_=null,seq=0,typing=0;
const short=n=>n>=1e6?(n/1e6).toFixed(1)+'M':n>=1e3?(n/1e3).toFixed(1)+'K':String(n);
function findView(){const b=fs_&&c.bd().builds.find(x=>x.id===fs_.id);if(!b)return[slug('Сборка не найдена',btn('В библиотеку',()=>c.panel('library'),'backb'))];
  const results=el('div',{className:'results'}),pages=el('div',{className:'pages'}),filters=el('aside',{className:'filters'});
  const load=()=>{const my=++seq,s=fs_;results.classList.add('loading');pages.replaceChildren();
    if(s.type==='mod'&&b.loader!=='fabric'){results.classList.remove('loading');results.replaceChildren(slug('Это Vanilla-сборка, моды в ней не работают.',btn('Сменить на Fabric и скачать',()=>run(async()=>{await c.startJob(`builds/retry?id=${b.id}&loader=fabric`);open(b.id)}),'act gold')));return}
    if(!results.children.length)results.replaceChildren(...Array.from({length:4},()=>el('div',{className:'proj skeleton'})));
    run(async()=>{let r;try{r=await api(`modrinth/search?build=${s.id}&type=${s.type}&query=${encodeURIComponent(s.query)}&sort=${s.sort}&limit=${s.limit}&offset=${s.page*s.limit}&categories=${s.cats.join(',')}`)}catch(e){if(my===seq){results.classList.remove('loading');results.replaceChildren(slug(e.message,btn('Повторить',load)))}return}
      if(my!==seq)return;results.classList.remove('loading');
      results.replaceChildren(...(r.hits.length?r.hits.map(h=>{const have=r.installed.includes(h.id);
        const get=btn(have?'Скачано':(s.type==='modpack'||s.type==='datapack'?'+ Скачать':'+ Установить'),()=>slow(get,'Устанавливаю…',async()=>{const x=await post(`modrinth/install?build=${s.id}&type=${s.type}&project=${h.id}`);setTimeout(()=>{get.textContent='Установлено';get.disabled=true});toast(x.storedOnly?(s.type==='modpack'?'Архив модпака скачан в папку modpacks. Автоматический импорт пока не выполняется.':'Датапак скачан в папку datapacks этой сборки. Перенесите ZIP в datapacks нужного мира.'):(x.done.length?'Установлено: '+x.done.join(', '):'Уже установлено'))}),'act gold');get.disabled=have;
        return el('div',{className:'proj'},h.icon?el('img',{className:'pic',src:h.icon,alt:'',loading:'lazy'}):el('span',{className:'pic letter',textContent:h.title[0]}),
          el('div',{className:'t'},el('b',{textContent:h.title},el('small',{textContent:' '+h.author})),el('p',{textContent:h.description}),el('div',{className:'tags'},h.tags.map(t=>el('span',{textContent:CATS[s.type][t]||t})))),
          el('div',{className:'get'},get,el('small',{textContent:`⤓ ${short(h.downloads)}   ♡ ${short(h.follows)}`})))}):[slug('По этому запросу ничего нет')]));enter(results);
      const last=Math.max(0,Math.ceil(r.total/r.limit)-1),go=n=>{s.page=n;load();c.scrollTop()};
      if(last)pages.replaceChildren(...[...new Set([0,s.page-1,s.page,s.page+1,last])].filter(n=>n>=0&&n<=last).sort((a,z)=>a-z).map(n=>el('button',{textContent:n+1,className:n===s.page?'on':'',onclick:()=>go(n)})))})};
  const drawFilters=()=>filters.replaceChildren(el('b',{textContent:'Фильтры'}),...Object.entries(CATS[fs_.type]).map(([k,n])=>{const box=el('input',{type:'checkbox',checked:fs_.cats.includes(k),onchange:()=>{fs_.cats=box.checked?[...fs_.cats,k]:fs_.cats.filter(x=>x!==k);fs_.page=0;load()}});return el('label',{},box,n)}));
  const types=el('div',{className:'seg tabs2'},[['mod','Моды'],['resourcepack','Паки ресурсов'],['shader','Шейдеры'],['datapack','Датапаки'],['modpack','Модпаки']].map(([k,n])=>el('button',{textContent:n,className:fs_.type===k?'on':'',onclick:e=>{fs_={...fs_,type:k,page:0,cats:[]};[...types.children].forEach(x=>x.classList.toggle('on',x===e.currentTarget));drawFilters();enter(filters);shaderNote.hidden=k!=='shader';typeNote.hidden=!(k==='datapack'||k==='modpack');results.replaceChildren();load()}})));
  const search=el('input',{type:'text',value:fs_.query,placeholder:'Искать на Modrinth…',ariaLabel:'Поиск на Modrinth',oninput:()=>{fs_.query=search.value;fs_.page=0;clearTimeout(typing);typing=setTimeout(load,350)}});
  const sel=(name,opts,value,fn)=>{const s=el('select',{ariaLabel:name,onchange:()=>{fn(s.value);fs_.page=0;load()}},opts.map(([v,n])=>el('option',{value:v,textContent:n})));s.value=value;return s};
  const shaderNote=el('p',{className:'note',hidden:fs_.type!=='shader',textContent:b.loader==='fabric'?'Для запуска шейдеров в Fabric обычно нужен Iris.':'Для шейдеров может потребоваться Fabric и Iris.'});
  const typeNote=el('p',{className:'note',hidden:!['datapack','modpack'].includes(fs_.type),textContent:'Датапаки и модпаки сохраняются в папки этой сборки. Датапак нужно перенести в папку datapacks нужного мира. Файл .mrpack модпака пока скачивается отдельно — автоматический импорт архива не выполняется.'});
  drawFilters();load();
  return[el('div',{className:'findhead'},el('button',{className:'round',textContent:'‹',ariaLabel:'Назад к сборке',onclick:()=>open(b.id)}),Icons.draw(b.icon),el('div',{},el('h1',{textContent:'Каталог · '+b.name}),el('p',{className:'note',textContent:'Моды, паки, шейдеры, датапаки и модпаки • Minecraft '+b.version}))),types,
    el('div',{className:'findgrid'},filters,el('div',{className:'findmain'},el('div',{className:'libbar'},search),el('div',{className:'between sub'},el('div',{className:'tools2'},sel('Сортировка',[['relevance','По релевантности'],['downloads','По загрузкам'],['follows','По подписчикам'],['newest','Новые'],['updated','Недавно обновлённые']],fs_.sort,v=>fs_.sort=v),sel('Сколько показывать',[[10,'По 10'],[20,'По 20'],[50,'По 50']],fs_.limit,v=>fs_.limit=+v),el('span',{className:'badge',textContent:'Minecraft '+b.version})),pages),shaderNote,typeNote,results))]}
function catalogView(id){const b=c.bd().builds.find(x=>x.id===id);if(!b)return[slug('Сначала создайте или выберите сборку в Библиотеке — каталог подберёт совместимые проекты.',btn('Открыть библиотеку',()=>c.panel('library'),'act gold'))];if(!fs_||fs_.id!==id){fs_={id,type:b.loader==='fabric'?'mod':'resourcepack',query:'',sort:'relevance',limit:10,page:0,cats:[]};page.id=id;}return findView()}

return{open,load,view,findView,catalogView,settings,closeSettings,isSettingsOpen:()=>!!cfg,closeMenu:()=>{if(!page.menu||c.current()!=='build')return false;page.menu=false;c.redraw();return true},currentId:()=>page.id};
};
