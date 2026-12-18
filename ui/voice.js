/* Голос Ember: распознавание речи и озвучка. Интерфейс живёт во вкладке Ember AI (кнопка микрофона),
   отдельных плавающих кнопок нет. Сам разговор и согласия обрабатывает вкладка. */
(()=>{
const EB=window.EB;if(!EB)return;
const {post}=EB;
const PREF='emberblock.voice.speak';
const store={get:k=>{try{return localStorage.getItem(k)}catch{return null}},set:(k,v)=>{try{localStorage.setItem(k,v)}catch{}}};
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
const inElectron=/Electron\//.test(navigator.userAgent); /* в Electron встроенное распознавание Chrome не работает (нет ключей Google) */
let localBroken=false,speakOn=store.get(PREF)!=='0',srBroken=inElectron,cancel=null,session=0;

const clean=t=>String(t||'').replace(/```[\s\S]*?```/g,' ').replace(/https?:\/\/\S+/g,' ').replace(/[*_`#>~|]/g,'').replace(/\p{Extended_Pictographic}|️/gu,'').replace(/\s+/g,' ').trim();
function pickVoice(){const v=speechSynthesis.getVoices().filter(x=>/^ru/i.test(x.lang));
  return v.find(x=>/(irina|svetlana|milena|katya|alena|female|женск)/i.test(x.name))||v.find(x=>/google/i.test(x.name))||v[0]||null}
function say(text){return new Promise(ok=>{const t=clean(text);if(!speakOn||!t||!window.speechSynthesis)return ok();
  const my=session;speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(t.slice(0,700));const v=pickVoice();if(v){u.voice=v;u.lang=v.lang}else u.lang='ru-RU';u.rate=1.02;u.pitch=1.12;
  u.onend=u.onerror=()=>ok();speechSynthesis.speak(u);void my})}

function listenSR(ms,onText){return new Promise((ok,fail)=>{const r=new SR();r.lang='ru-RU';r.interimResults=true;let final='',done=false;
  const end=v=>{if(done)return;done=true;clearTimeout(tm);cancel=null;try{r.stop()}catch{}v instanceof Error?fail(v):ok(v)};
  const tm=setTimeout(()=>end(final.trim()),ms);cancel=()=>end('');
  r.onresult=e=>{let t='';for(const x of e.results){t+=x[0].transcript;if(x.isFinal)final=t}onText?.(t)};
  r.onerror=e=>end(e.error==='no-speech'||e.error==='aborted'?'':new Error(e.error||'speech'));r.onend=()=>end(final.trim());
  try{r.start()}catch(e){end(e)}})}

/* запись с микрофона: тишина-порог подстраивается под шум комнаты, наверху показывается уровень */
async function listenRec(onLevel,onStage){
  let stream;try{stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}})}catch(e){throw new Error(e.name==='NotAllowedError'||e.name==='SecurityError'?'not-allowed':e.name==='NotFoundError'?'no-mic':e.message)}
  return new Promise((ok,fail)=>{const rec=new MediaRecorder(stream),chunks=[];const ctx=new AudioContext(),an=ctx.createAnalyser();ctx.createMediaStreamSource(stream).connect(an);an.fftSize=1024;const buf=new Uint8Array(an.fftSize);
    let spoke=false,quiet=0,peak=0,floor=null,n=0,stopped=false;const t0=Date.now();
    const stop=()=>{if(stopped)return;stopped=true;clearInterval(iv);cancel=null;try{rec.stop()}catch{}};cancel=()=>{chunks.length=0;stop()};
    const iv=setInterval(()=>{an.getByteTimeDomainData(buf);let m=0;for(const b of buf)m=Math.max(m,Math.abs(b-128));peak=Math.max(peak,m);onLevel?.(Math.min(1,m/60));
      if(n<6){floor=floor==null?m:Math.min(floor,m);n++;if(m<=22)return}
      const th=Math.min(22,Math.max(3,(floor||0)*2+2));
      if(m>th){spoke=true;quiet=0}else if(spoke)quiet+=100;
      if((spoke&&quiet>1400)||Date.now()-t0>(spoke?15000:8000))stop()},100);
    rec.ondataavailable=e=>e.data.size&&chunks.push(e.data);
    rec.onstop=async()=>{stream.getTracks().forEach(t=>t.stop());ctx.close().catch(()=>{});
      if(!chunks.length||peak<3)return fail(new Error('silent-mic'));/* тихий микрофон всё равно отправляем на распознавание: решает сервис, а не наш порог */
      onStage?.('Распознаю…');
      try{const blob=new Blob(chunks,{type:rec.mimeType||'audio/webm'});const r=await fetch('/api/ai/transcribe',{method:'POST',headers:{'X-Ember':'1'},body:blob});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error('service:'+(j.error||r.status));if(!j.text)throw new Error('no-speech');ok(j.text)}catch(e){fail(e)}};
    rec.start()})}

const explain=e=>{const m=String(e&&e.message||e);
  if(e&&e.local)return m;
  if(m==='not-allowed')return 'Нет доступа к микрофону. Разрешите его в настройках Windows (Конфиденциальность → Микрофон) и в лаунчере.';
  if(m==='no-mic')return 'Микрофон не найден. Подключите его и попробуйте снова.';
  if(m==='silent-mic')return 'Микрофон ничего не слышит (тишина). Проверьте, что в Windows выбран нужный микрофон и он не выключен.';
  if(m==='no-speech')return 'Я не расслышала речь. Говорите ближе к микрофону сразу после нажатия.';
  if(m.startsWith('service:'))return 'Сервис распознавания речи не ответил ('+m.slice(8)+'). Голосовой ввод сейчас недоступен, напишите текстом.';
  return 'Голосовой ввод не сработал: '+m+'. Напишите текстом.'};

/* локальное распознавание Windows: микрофон слушает сама система, звук никуда не уходит */
async function listenLocal(onLevel){onLevel?.(-1);const r=await fetch('/api/voice/listen',{method:'POST',headers:{'X-Ember':'1'}});const j=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error(j.error||('HTTP '+r.status)),{local:true});if(!j.text)throw Object.assign(new Error('Я не расслышала речь. Говорите ближе к микрофону сразу после нажатия.'),{local:true});return j.text}

/* слушает один раз; onLevel(0..1), onStage(текст), onText(промежуточный текст) */
async function hear({onLevel,onStage,onText}={}){
  speechSynthesis?.cancel();
  if(inElectron&&!localBroken){try{return await listenLocal(onLevel)}catch(e){if(/только в Windows/.test(e.message))localBroken=true;else throw e}}
  if(SR&&!srBroken){try{return await listenSR(9000,onText)}catch(e){if(/network|not-allowed|service|audio|speech/.test(e.message))srBroken=true;else throw e}}
  if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)throw new Error('Этот способ ввода не поддерживается');
  return listenRec(onLevel,onStage)}

EB.voice={hear,say,explain,stopListening:()=>cancel?.(),stopSpeaking:()=>{session++;try{speechSynthesis?.cancel()}catch{}},
  get speakOn(){return speakOn},setSpeak(v){speakOn=!!v;store.set(PREF,v?'1':'0');if(!v)try{speechSynthesis?.cancel()}catch{}},supported:!!(navigator.mediaDevices?.getUserMedia&&window.MediaRecorder)||!!SR};

/* выполнение разрешённых действий лаунчера (используют карточки согласия вкладки Ember) */
const post2=EB.post;
EB.runAction=async a=>{
  switch(a.type){
    case 'panel':if(a.panel==='home')EB.closeModal();else EB.panel(a.panel);break;
    case 'open-build':EB.openBuild(a.build);break;
    case 'select-build':await post2('builds/select?id='+encodeURIComponent(a.build));await EB.refresh();EB.redraw();break;
    case 'play':EB.play(a.build);break;
    case 'create-build':await EB.startJob('builds/create',JSON.stringify({name:a.name,version:a.version,loader:a.loader,icon:{bg:Math.floor(Math.random()*20),fig:'ember'}}));break;
    case 'setting':await EB.saveSettings({[a.key]:a.value});EB.redraw();break;
    case 'open-folder':await EB.open(a.what,'',a.build);break;
    case 'migrate-build':await EB.startJob('builds/migrate?build='+encodeURIComponent(a.build)+'&version='+encodeURIComponent(a.version),undefined);break;
    case 'add-mods':{const got=[];for(const m of a.mods){const r=await post2('modrinth/install?build='+encodeURIComponent(a.build)+'&project='+encodeURIComponent(m)+'&type=mod',undefined);got.push(...(r.done||[]))}await EB.refresh();EB.redraw();if(!got.length)throw new Error('всё уже установлено');break}
    default:throw new Error('неизвестное действие')}
  await new Promise(r=>setTimeout(r,350))};
void post;
})();
