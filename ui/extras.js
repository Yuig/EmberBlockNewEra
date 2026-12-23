/* Дополнения V13: английский язык, «Что нового», проверка обновлений, закат и погода, секреты */
(()=>{
const EB=window.EB;if(!EB)return;
const {el,btn}=EB;
const $=s=>document.querySelector(s);
const ls={get:k=>{try{return localStorage.getItem(k)}catch{return null}},set:(k,v)=>{try{localStorage.setItem(k,v)}catch{}}};

/* ---------- английский ---------- */
const EN={"на связи":"online","Видит файлы игры, остальное только по вашему разрешению":"Sees game files, anything else only with your permission","на связи · видит файлы игры, остальное — по вашему разрешению":'online · sees your game files, anything else only with your permission',"Ember читает снимок папки игры и прикреплённые логи. Просмотр других файлов, отключение модов и загрузки — только после вашего «Согласиться». Сообщения уходят сервису Vireonix: не отправляйте пароли и токены.":'Ember reads a snapshot of the game folder and attached logs. Viewing other files, disabling mods and downloads happen only after you press Agree. Messages go to the Vireonix service: do not send passwords or tokens.','Главная':'Home','Библиотека':'Library','Каталог':'Catalog','Скины':'Skins','Настройки':'Settings','Ember AI':'Ember AI','Закрыть':'Close','Свернуть':'Minimize','Развернуть':'Maximize','Восстановить':'Restore','Восстановить окно':'Restore window',
'Играть':'Play','Докачать':'Resume download','Отмена':'Cancel','Создать':'Create','Создать сборку':'Create build','+ Создать сборку':'+ Create build','+ Создать первую сборку':'+ Create first build','Сборок пока нет.':'No builds yet.','Пока нет ни одной сборки':'No builds yet',
'Название':'Name','Загрузчик модов':'Mod loader','Версия Minecraft':'Minecraft version','Снапшоты':'Snapshots','Повторить':'Retry','Иконка':'Icon','Последний запуск':'Last played','Дата создания':'Created','Вес':'Size','Ещё не запускалась':'Never played','Миры и серверы':'Worlds and servers','Миры':'Worlds','Серверы':'Servers','Папка':'Folder','Копировать':'Copy','Открыть':'Open','Выбрать…':'Choose…',
'Поиск по сборкам…':'Search builds…','Поиск по сборкам':'Search builds','Ничего не найдено':'Nothing found','Пока пусто':'Empty for now',
'Профиль':'Profile','Сменить скин':'Change skin','Цветовая тема':'Color theme','Фон главной':'Home background','Небо по времени суток':'Sky by time of day','Мои скриншоты':'My screenshots','Небо':'Sky','Низкое, для слабых ПК':'Low, for weak PCs','Среднее':'Medium','Высокое':'High','Время суток на небе':'Time of day in the sky','Авто, по часам':'Auto, by clock','Утро':'Morning','День':'Day','Вечер':'Evening','Ночь':'Night',
'Производительность':'Performance','Работать в трее':'Keep running in tray','Экономить ресурсы в фоне':'Save resources in background','Частота анимаций':'Animation rate','Настройки игры':'Game settings','Язык игры в новых сборках':'Game language in new builds','Язык игры':'Game language','Сохранённые настройки игры':'Settings reference','Общие серверы':'Shared servers','Убрать':'Remove','Добавить':'Add','Папки':'Folders','Папка сборок':'Builds folder','Папка файлов игры':'Game files folder','Стандартная папка игры':'Default game folder','Вернуть стандартную':'Restore default',
'Путь к Java':'Java path','Оперативная память по умолчанию':'Default memory','Память по умолчанию':'Default memory','Режим уборки памяти':'Garbage collector','Дополнительные параметры запуска':'Extra Java arguments','О лаунчере':'About','Версия':'Version','Авторы:':'Authors:','Авто':'Auto',
'Изумруд':'Emerald','Лёд':'Ice','Огонь':'Fire','Имя в игре':'In-game name','Ник для Minecraft':'Minecraft nickname','Ник в игре':'In-game name',
'Новый чат':'New chat','Очистить переписку':'Clear chat','Действия только с согласия':'Actions only with consent','Привет, я Ember':"Hi, I'm Ember",'Напишите Ember…':'Message Ember…','Напишите или нажмите микрофон…':'Type or press the microphone…','Сообщение для Ember':'Message for Ember','Говорить с Ember':'Talk to Ember','Голос':'Voice','Без голоса':'No voice','Слушаю… говорите':'Listening… speak now','Отправить':'Send','Ember думает…':'Ember is thinking…','Ember отвечает…':'Ember is replying…','Ember смотрит на экран…':'Ember is looking at the screen…',
'Ember просит разрешение':'Ember asks for permission','Разрешить':'Allow','Отказаться':'Decline','Согласиться':'Agree','Действия в лаунчере':'Launcher actions','Посмотреть файлы':'View files','Отключить моды':'Disable mods','Скачать файлы':'Download files','Прикрепить лог или изображение':'Attach a log or image','Прикрепить файл или изображение':'Attach a file or image',
'Скины ':'Skins ','Сохранить':'Save','Удалить скин':'Delete skin','+ Добавить скин':'+ Add skin','Назад в комнату':'Back to room','Понятно':'Got it','Отлично':'Great','Дальше':'Next','Первый запуск':'First run','Добро пожаловать в EmberBlock':'Welcome to EmberBlock','Выберите свой цвет':'Pick your color','Осталось выбрать, с чего начать.':'One last thing: pick where to start.','Создать первую сборку':'Create your first build',
'ПРОДОЛЖИТЬ':'CONTINUE','Моя комната':'My room','Игра запускается':'Game is starting','Не удалось запустить':'Could not launch','Проверяю Java и файлы игры…':'Checking Java and game files…','Скачиваю игру':'Downloading the game','Скачиваю библиотеки':'Downloading libraries','Скачиваю ресурсы':'Downloading assets','Устанавливаю Fabric':'Installing Fabric','Загрузка отменена':'Download cancelled','Всё скачано и проверено. Можно играть.':'Everything is downloaded and verified. Ready to play.','Свернуть окно':'Hide window','Спросить Ember':'Ask Ember','Разобраться с Ember':'Debug with Ember','Играли':'Played','играли':'played','загрузка':'loading','память':'memory','провалы':'lag spikes','Поставить':'Set',
'Что нового':'What\'s new','Обновления':'Updates','Скачать':'Download','Позже':'Later','Погода на фоне':'Weather on background','Язык интерфейса':'Interface language','Русский':'Русский','Почему лагает?':'Why is it lagging?','Расскажи про мою сборку':'Tell me about my build','Перенести на новую версию':'Move to a new version','Подобрать моды':'Find mods',
'Я рядом. Можем поговорить, разобраться с Minecraft, найти причину вылета или починить игру — любые изменения и загрузки только после вашего согласия.':'I\'m here. We can chat, sort out Minecraft, find the cause of a crash or fix the game. Any change or download happens only after your consent.',
'Профиль, производительность, папки и Java':'Profile, performance, folders and Java'};
let lang=''; const orig=new WeakMap();
const trText=s=>{const t=s.trim();return t&&EN[t]?s.replace(t,EN[t]):s};
function tr(root){if(lang!=='en')return;const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let n;const list=[];while((n=w.nextNode()))list.push(n);
  for(const n of list){const p=n.parentNode;if(!p||/^(SCRIPT|STYLE|TEXTAREA)$/.test(p.nodeName))continue;const v=trText(n.nodeValue);if(v!==n.nodeValue){if(!orig.has(n))orig.set(n,n.nodeValue);n.nodeValue=v}}
  const els=root.nodeType===1?[root,...root.querySelectorAll('[title],[placeholder],[aria-label]')]:[];
  for(const e of els)for(const a of['title','placeholder','aria-label']){const v=e.getAttribute&&e.getAttribute(a);if(v&&EN[v.trim()])e.setAttribute(a,EN[v.trim()])}}
let busy=false;const mo=new MutationObserver(ms=>{if(lang!=='en'||busy)return;busy=true;try{for(const m of ms){if(m.type==='childList')m.addedNodes.forEach(n=>tr(n.nodeType===3?n.parentNode:n));else if(m.type==='characterData')tr(m.target.parentNode);else if(m.type==='attributes')tr(m.target)}}finally{busy=false}});
function setLang(l){const was=lang;lang=l==='en'?'en':'';document.documentElement.lang=lang||'ru';
  if(lang==='en'){tr(document.body);mo.observe(document.body,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['title','placeholder','aria-label']})}
  else if(was==='en'){mo.disconnect();location.reload()}}

/* ---------- закат и рассвет по часовому поясу ПК ---------- */
const TZ={'Asia/Novosibirsk':[55,82.9],'Asia/Krasnoyarsk':[56,92.9],'Asia/Omsk':[55,73.4],'Asia/Yekaterinburg':[56.8,60.6],'Asia/Irkutsk':[52.3,104.3],'Asia/Yakutsk':[62,129.7],'Asia/Vladivostok':[43.1,131.9],'Asia/Magadan':[59.6,150.8],'Asia/Kamchatka':[53,158.6],'Europe/Moscow':[55.75,37.6],'Europe/Kaliningrad':[54.7,20.5],'Europe/Samara':[53.2,50.1],'Europe/Kiev':[50.4,30.5],'Europe/Kyiv':[50.4,30.5],'Europe/Minsk':[53.9,27.6],'Asia/Almaty':[43.2,76.9],'Asia/Tashkent':[41.3,69.3],'Asia/Tbilisi':[41.7,44.8],'Asia/Yerevan':[40.2,44.5],'Asia/Baku':[40.4,49.9],
'Europe/London':[51.5,-0.1],'Europe/Paris':[48.9,2.35],'Europe/Berlin':[52.5,13.4],'Europe/Madrid':[40.4,-3.7],'Europe/Rome':[41.9,12.5],'Europe/Warsaw':[52.2,21],'Europe/Istanbul':[41,29],'Asia/Dubai':[25.2,55.3],'Asia/Kolkata':[28.6,77.2],'Asia/Shanghai':[31.2,121.5],'Asia/Tokyo':[35.7,139.7],'Asia/Seoul':[37.6,127],'Asia/Singapore':[1.35,103.8],'Australia/Sydney':[-33.9,151.2],'America/New_York':[40.7,-74],'America/Chicago':[41.9,-87.6],'America/Denver':[39.7,-105],'America/Los_Angeles':[34,-118.2],'America/Sao_Paulo':[-23.5,-46.6],'America/Mexico_City':[19.4,-99.1]};
function coords(){let tz='';try{tz=Intl.DateTimeFormat().resolvedOptions().timeZone}catch{}if(TZ[tz])return TZ[tz];const off=-new Date().getTimezoneOffset()/60;return[50,Math.max(-180,Math.min(180,off*15))]}
function sunTimes(d=new Date()){const[lat,lon]=coords(),rad=Math.PI/180;
  const N=Math.floor((d-new Date(d.getFullYear(),0,0))/864e5),B=2*Math.PI*(N-81)/364,eot=9.87*Math.sin(2*B)-7.53*Math.cos(B)-1.5*Math.sin(B);
  const dec=23.44*Math.sin(2*Math.PI*(284+N)/365)*rad,c=-Math.tan(lat*rad)*Math.tan(dec);
  if(c>=1)return null;if(c<=-1)return null; /* полярная ночь или день: оставляем часы */
  const ha=Math.acos(c)/rad/15,tzOff=-d.getTimezoneOffset()/60,noon=12-lon/15-eot/60+tzOff;
  return{rise:noon-ha,set:noon+ha}}
window.EmberSun={times:sunTimes,coords};

/* ---------- погода: снег, дождь, гроза, туман (движок в weather.js) ---------- */
const setWx=(k,o)=>{if(window.EmberWeather)EmberWeather.set(k,o)};
async function weatherTick(){const s=EB.info.settings;
  if(s.weather!=='1'){setWx('');if(typeof Outfit!=='undefined')Outfit.set(null);return}
  try{const[lat,lon]=coords();const r=await EB.api('weather?lat='+lat+'&lon='+lon);
    /* Weather is always source-driven: no calendar/holiday snow fallback. Clear means clear. */
    setWx(r.kind&&r.kind!=='clear'?r.kind:'',{level:r.level,wind:r.wind});
    if(typeof Outfit!=='undefined')Outfit.set(r.temp)
  }catch{setWx('')}}

/* ---------- секреты ---------- */
const KON=['ArrowUp','ArrowUp','ArrowDown','ArrowDown','ArrowLeft','ArrowRight','ArrowLeft','ArrowRight','b','a'];let ki=0;
addEventListener('keydown',e=>{if(/INPUT|TEXTAREA|SELECT/.test(e.target.nodeName))return;ki=e.key===KON[ki]?ki+1:(e.key===KON[0]?1:0);if(ki===KON.length){ki=0;const on=document.documentElement.classList.toggle('rainbow');EB.toast(on?'Секрет найден: режим радуги':'Радуга выключена')}});
let tc=0,tt=0;document.addEventListener('click',e=>{if(!e.target.closest('.play .cube'))return;const n=Date.now();tc=n-tt<1500?tc+1:1;tt=n;if(tc>=7){tc=0;document.body.classList.add('shake');setTimeout(()=>document.body.classList.remove('shake'),600);EB.toast('Ssss… Бум! Шутка, это просто Ember.')}});

/* ---------- Что нового ---------- */
const NEWS=[
['Новогодняя тема везде','Весь лаунчер переоделся к празднику: красно-зелёные цвета в меню, панелях и карточках, новогоднее небо на главной, гирлянда сверху и колпак на слизне, в том числе на экране сна. Тема действует с 1 декабря по 8 января и сама выключается. На это время цветовые темы недоступны, 9 января возвращается Ember. Реальная погода работает как раньше.'],
['Отсчёт до Нового года','На главной появилась плашка с отсчётом до 2027 года: дни, часы, минуты и секунды. С 1 января она поздравляет вас с праздником.'],
['Сезонные скины','Во вкладке «Скины» появился раздел «Сезонные»: Steve в костюме Деда Мороза и Alex в красном колпаке. Обычные Steve и Alex остались без изменений. После 8 января сезонные скины уйдут до следующего года.'],
['Ember знает вас','Если вы вошли в Ember ID, помощник Ember поздоровается по имени и узнает вас по аккаунту. Java теперь скачивается вместе со сборкой, а на экране загрузки видны только нужные шаги.'],
['Подарок в новогоднюю ночь','В 0:00 1 января по вашему времени лаунчер устроит салют на весь экран и подарит фирменный скин «Ember Block 2027». Он сразу появится в «Скины» → «Сезонные» и останется навсегда. Подарок привязан к вашему Ember ID, поэтому вернётся и после переустановки. Если пропустите ночь, забрать его можно до 8 января.'],
['Профиль и Ember ID','Нажмите на аватарку слева: откроется профиль с ником, титулом и значками. Вход в Ember ID идёт через Telegram: можно нажать кнопку или отсканировать QR-код телефоном и нажать «Старт» в боте. Значки, титул и подарок сохраняются на вашем аккаунте и возвращаются на любом компьютере. Бот понимает команды /profile, /title, /logout и /delete.'],
['Вкладка «Друзья»','В меню появился раздел «Друзья». Пока в нём грустный слизень: добавление друзей, статусы «в сети» и приглашения в игру придут в версии 0.4.0.'],
['Стеклянная панель','Левая панель с иконками стала прозрачным стеклом: размытие, светлая кромка и капсула, которая плавно переезжает к выбранному разделу.'],
['Свой установщик','Setup.exe теперь открывается в стиле лаунчера: приветствие, выбор папки, ярлыки и прогресс, без прав администратора. Удаление тоже в стиле лаунчера и показывает, что будет стёрто. Обновления ставятся на месте, и лаунчер сам запускается после них.'],
['Экономия памяти в фоне','Если лаунчер скрыт в трее или свёрнут 5 минут, он засыпает и почти не занимает память, а по клику по значку открывается за секунду. Игра и загрузки при этом не прерываются. Включается в настройках («Освобождать память в фоне»). Погода на фоне теперь включена по умолчанию.'],
['Откат версии на весь экран','В «Настройки» → «О лаунчере» появился откат на прошлую версию: на весь экран идёт скачивание, шкала «перематывается» от 100% к 0%, и лаунчер перезапускается. При откате на 0.2.0 файлы программы 0.3.0 полностью удаляются, а аккаунт, настройки, миры и Minecraft остаются. Это экспериментальная функция.'],
['Новый дизайн Ember Night','Весь лаунчер перерисован: единая тёмная тема, красивые карточки, плавные анимации и четыре цветовые темы: Ember, Изумруд, Лёд и Огонь.'],
['Ember AI, ваш помощник','Спросите Ember про моды, вылеты и настройки. Он видит снимок папки Minecraft и логи, находит причину сбоя и предлагает исправление. Любое действие выполняется только после вашего «Согласиться».'],
['Ember управляет лаунчером','Попросите открыть раздел, выбрать или запустить сборку, сменить тему, ник или настройки, и Ember сделает это после подтверждения. Темы он выбирает только из существующих.'],
['Голос','Говорите с Ember голосом (Ctrl+Shift+E) и слушайте его ответы вслух.'],
['Разбор вылетов и итоги игры','Если игра закрылась с ошибкой, лаунчер предложит «Разобраться с Ember». После игры он покажет загрузку, память и подозрительные моды.'],
['Автообновление и откат версии','Лаунчер сам находит новые версии на GitHub и предлагает обновиться. В Настройках, в разделе «О лаунчере», можно откатиться на предыдущую версию.'],
['Скины','Девять оригинальных скинов из игры с картинками на карточках, свои скины, предпросмотр и кнопка «Сохранить».'],
['Библиотека и сборки','Широкие карточки сборок с временем в игре, весом и последним запуском, закрепление избранных, свои иконки сборок и картинки ваших миров в «Продолжить».'],
['Загрузка и запуск','Экран загрузки сборки с этапами, процентом, скоростью и оставшимся временем, полноэкранный экран запуска игры и свёрнутая полоска загрузки.'],
['Трей и установщик','Крестик прячет лаунчер к часам (это можно выключить). Установщик и деинсталлятор получили фирменный вид и русские тексты.'],
['Небо по вашему времени','Небо на главной меняется по настоящим восходу и закату в вашем часовом поясе: утро, день, закат и ночь.'],
['Погода как за окном','Включите погоду в настройках, и на фоне пойдёт снег или дождь, ударит гроза или опустится туман, как в вашем городе. При ясной погоде осадков нет.'],
['Режим сна','Если вы пять минут не пользуетесь лаунчером, он засыпает: на весь экран дремлет наш лава-слизень, а анимации отключаются. Любая клавиша или движение мыши его разбудит. Режим можно выключить в настройках.'],
['Первый запуск и язык','Мастер первого запуска помогает выбрать ник, тему и первую сборку. Язык интерфейса переключается между русским и английским.']];
function whatsNew(ver){
  const list=el('div',{className:'wn-list'},...NEWS.map(([t,d])=>el('div',{className:'wn-i'},el('b',{textContent:t}),el('span',{textContent:d}))));
  const close=()=>{back.classList.add('out');setTimeout(()=>back.remove(),250)};
  const back=el('div',{className:'wn-back',role:'dialog','aria-modal':'true'},el('div',{className:'wn glass'},el('h3',{textContent:'Что нового'}),el('small',{textContent:'Версия '+ver}),list,btn('Понятно',close,'act gold')));
  document.body.append(back);if(lang==='en')tr(back)}
async function afterBoot(){
  await new Promise(r=>setTimeout(r,3500));
  for(let i=0;i<24&&(!$('#modal').hidden||document.querySelector('.em-consent-back,#dl,#launch,.wiz,.dlg'));i++)await new Promise(r=>setTimeout(r,5000));
  const s=EB.info.settings;if(!s.onboarded&&!EB.bd.builds.length)return;
  try{const u=await EB.api('update');
    if(u.current&&s.seenVersion!==u.current){whatsNew(u.current);await EB.saveSettings({seenVersion:u.current})}
    else if(u.newer&&ls.get('ember.upd')!==u.latest){ls.set('ember.upd',u.latest);
      const c=el('div',{className:'glass upd',role:'status'},el('b',{textContent:'Доступна версия '+u.latest}),el('small',{textContent:'У вас '+u.current}),el('div',{},btn('Скачать',()=>{window.open(u.url,'_blank');c.remove()},'act gold'),btn('Позже',()=>c.remove(),'act')));
      document.body.append(c);if(lang==='en')tr(c)}}catch{}}

/* ---------- строки в настройках ---------- */
function rows(c){
  const opt=(t,x,...ctl)=>el('div',{className:'opt'},el('div',{className:'txt'},el('b',{textContent:t}),x&&el('small',{textContent:x})),...ctl);
  const sel=(key,items)=>{const s=el('select',{ariaLabel:key,onchange:()=>EB.saveSettings({[key]:s.value}).then(()=>{if(key==='uiLang')setLang(s.value);if(key==='weather')weatherTick()})},...items.map(([v,l])=>el('option',{value:v,textContent:l,selected:(c[key]||'')===v})));return s};
  return[
    opt('Язык интерфейса','Русский или English. Ember отвечает на выбранном языке.',sel('uiLang',[['','Русский'],['en','English']])),
    opt('Погода на фоне','На фоне главной идёт дождь или снег, поднимается туман, как в вашем городе. Раз в полчаса лаунчер узнаёт погоду (отправляются только округлённые координаты большого города). Закат считается и без интернета.',sel('weather',[['','Выключена'],['1','Включена']]))]}
window.EmberExtras={rows,whatsNew,setLang,setWx};

const boot=()=>{const s=EB.info&&EB.info.settings;if(!s){setTimeout(boot,300);return}if(s.uiLang==='en')setLang('en');weatherTick();setInterval(weatherTick,30*60e3);afterBoot()};
boot();
})();
