/* Один запуск = весь сервер входа: хранилище, секреты, публикация, подключение бота, адрес в лаунчере.
   Запуск: deploy.bat (Windows) или `node deploy.js`. Нужны Node.js 18+ и бесплатный аккаунт Cloudflare. */
const { spawn, spawnSync } = require('child_process');
const fs = require('fs'), path = require('path'), crypto = require('crypto'), readline = require('readline');

const parseKvId = out => { const m = /["']?id["']?\s*[:=]\s*["']([a-f0-9]{32})["']/i.exec(out); return m ? m[1] : ''; };
/* ищет id хранилища по названию в выводе `wrangler kv namespace list` (JSON-массив; запасной вариант - разбор по тексту) */
const findKvByTitle = (out, title = 'AUTH') => {
  const ok = t => t === title || String(t).endsWith('-' + title);
  try {
    const a = out.indexOf('['), b = out.lastIndexOf(']');
    if (a >= 0 && b > a) { const hit = JSON.parse(out.slice(a, b + 1)).find(n => n && ok(n.title) && /^[a-f0-9]{32}$/i.test(n.id)); if (hit) return hit.id; }
  } catch {}
  for (const m of out.matchAll(/\{[^{}]*\}/g)) {
    const t = /[\"']title[\"']\s*:\s*[\"']([^\"']+)[\"']/.exec(m[0]), i = /[\"']id[\"']\s*:\s*[\"']([a-f0-9]{32})[\"']/i.exec(m[0]);
    if (t && i && ok(t[1])) return i[1];
  }
  return '';
};
const parseUrl = out => { const m = /https:\/\/[a-z0-9.-]+\.workers\.dev/i.exec(out); return m ? m[0] : ''; };
const patchBackend = (src, url) => src.replace(/const AUTH_API = '[^']*';/, `const AUTH_API = '${url}';`);
module.exports = { parseKvId, findKvByTitle, parseUrl, patchBackend };
if (require.main !== module) return;

const here = __dirname;
let extraEnv = {};
/* wrangler при первом запуске скачивается (1-2 минуты) и молчит, поэтому каждые 5 секунд пишем точку */
const run = (args, input) => new Promise(resolve => {
  const c = spawn('npx', ['--yes', 'wrangler', ...args], { cwd: here, shell: true, env: { ...process.env, ...extraEnv } });
  let out = ''; c.stdout.on('data', d => { out += d; }); c.stderr.on('data', d => { out += d; });
  const t = setInterval(() => process.stdout.write('.'), 5000);
  c.on('close', code => { clearInterval(t); process.stdout.write('\n'); resolve({ ok: code === 0, out }); });
  if (input) c.stdin.write(input); c.stdin.end();
});
const ask = q => new Promise(res => { const rl = readline.createInterface({ input: process.stdin, output: process.stdout }); rl.question(q, a => { rl.close(); res(a.trim()); }); });
const step = t => console.log('\n== ' + t);
const die = t => { console.error('\nОШИБКА: ' + t); process.exit(1); };
/* api.telegram.org у части провайдеров без VPN не открывается: говорим об этом прямо, а не «fetch failed» */
const tgFetch = async (u, o) => { try { return await fetch(u, o); } catch { die('не удалось связаться с Telegram (api.telegram.org). Включите VPN на этом компьютере и запустите deploy.bat снова: уже сделанные шаги повторятся без вреда. VPN нужен только на время установки.'); } };

(async () => {
  console.log('EmberBlock: установка сервера входа через Telegram');
  step('1/6 Вход в Cloudflare');
  console.log('Сначала скачивается служебная программа wrangler. В первый раз это занимает 1-2 минуты, точки на экране значат, что всё идёт.');
  console.log('Если вы регистрировались в Cloudflare через Google, это не мешает: на странице входа нажмите «Continue with Google».\n');
  const tok = await ask('Нажмите Enter, чтобы войти через браузер, или вставьте API-токен Cloudflare: ');
  if (tok) extraEnv = { CLOUDFLARE_API_TOKEN: tok };
  const who = await run(['whoami']);
  if (!tok && (!/@/.test(who.out) || /not authenticated/i.test(who.out))) {
    console.log('Нужно войти. Сейчас должна открыться страница Cloudflare, на ней нажмите «Allow».');
    console.log('Если браузер не открылся сам, скопируйте в него длинную ссылку, которая появится ниже.');
    console.log('Если не получается, нажмите Ctrl+C, запустите снова и вставьте API-токен вместо входа через браузер.\n');
    const l = spawnSync('npx', ['--yes', 'wrangler', 'login'], { cwd: here, stdio: 'inherit', shell: true });
    if (l.status !== 0) die('не удалось войти в Cloudflare. Запустите скрипт снова и вставьте API-токен (см. server/README.md, раздел «Если вход через браузер не работает»)');
  }

  step('2/6 Токен бота');
  console.log('Откройте Telegram, найдите @BotFather, отправьте /newbot, придумайте имя и логин (на «bot»).\nВам придёт токен вида 123456789:AAH... Вставьте его сюда.');
  const token = await ask('Токен бота: ');
  if (!/^\d+:[\w-]{30,}$/.test(token)) die('это не похоже на токен бота');
  const me = await (await tgFetch(`https://api.telegram.org/bot${token}/getMe`)).json().catch(() => null);
  if (!me || !me.ok) die('Telegram не принял токен. Скопируйте его из BotFather ещё раз.');
  const bot = me.result.username; console.log('Бот найден: @' + bot);

  step('3/6 Хранилище');
  let id = '';
  const toml0 = path.join(here, 'wrangler.toml');
  if (fs.existsSync(toml0)) { const m = /id\s*=\s*"([a-f0-9]{32})"/.exec(fs.readFileSync(toml0, 'utf8')); if (m) id = m[1]; }
  if (!id) {
    const k = await run(['kv', 'namespace', 'create', 'AUTH']);
    id = parseKvId(k.out);
    if (!id && /already exists/i.test(k.out)) {
      console.log('Хранилище AUTH уже есть в вашем аккаунте (осталось от прошлого запуска), использую его.');
      const l = await run(['kv', 'namespace', 'list']);
      id = findKvByTitle(l.out);
    }
    if (!id) die('не получилось создать или найти хранилище. Выполните `npx wrangler kv namespace list`, скопируйте id хранилища AUTH и впишите его в server/wrangler.toml (id = \"...\"), затем запустите скрипт снова.\n' + k.out);
  }
  let devIds = '8575477136,8228493894';
  if (fs.existsSync(toml0)) { const m = /DEV_IDS\s*=\s*"([\d,\s]*)"/.exec(fs.readFileSync(toml0, 'utf8')); if (m && m[1].trim()) devIds = [...new Set((m[1] + ',8575477136,8228493894').split(',').map(x => x.trim()).filter(Boolean))].join(','); }
  fs.writeFileSync(toml0, `name = "emberblock-auth"\nmain = "worker.js"\ncompatibility_date = "2024-11-01"\n\n[vars]\nBOT_USERNAME = "${bot}"\nDEV_IDS = "${devIds}"\n\n[[kv_namespaces]]\nbinding = "AUTH"\nid = "${id}"\n\n[[durable_objects.bindings]]\nname = "PENDING"\nclass_name = "Pending"\n\n[[durable_objects.bindings]]\nname = "PROFILE"\nclass_name = "Profile"\n\n[[migrations]]\ntag = "v1"\nnew_sqlite_classes = ["Pending"]\n\n[[migrations]]\ntag = "v2"\nnew_sqlite_classes = ["Profile"]\n`);

  step('4/6 Публикация сервера');
  let d = await run(['deploy']);
  if (!d.ok && /workers\.dev subdomain/i.test(d.out)) {
    const link = (/https:\/\/dash\.cloudflare\.com\/\S+\/workers\/onboarding/.exec(d.out) || ['https://dash.cloudflare.com/?to=/:account/workers/onboarding'])[0];
    console.log('\nВ новом аккаунте Cloudflare нужно один раз выбрать имя для адреса сервера (это бесплатно).');
    console.log('1) Откройте ссылку: ' + link);
    console.log('2) Придумайте имя (например, emberblock), нажмите Continue/Set up.');
    console.log('3) Вернитесь сюда и нажмите Enter, публикация повторится.');
    await ask('Нажмите Enter, когда имя выбрано: ');
    d = await run(['deploy']);
  }
  let url = parseUrl(d.out);
  if (!d.ok || !url) die('публикация не удалась:\n' + d.out);
  console.log('Адрес сервера: ' + url);

  step('5/6 Секреты и подключение бота');
  const secret = crypto.randomBytes(24).toString('hex');
  if (!(await run(['secret', 'put', 'BOT_TOKEN'], token + '\n')).ok) die('не удалось сохранить токен');
  if (!(await run(['secret', 'put', 'WEBHOOK_SECRET'], secret + '\n')).ok) die('не удалось сохранить секрет');
  const hook = await (await tgFetch(`https://api.telegram.org/bot${token}/setWebhook`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ url: url + '/tg/webhook', secret_token: secret, allowed_updates: ['message', 'callback_query'] }) })).json().catch(() => null);
  if (!hook || !hook.ok) die('Telegram не принял адрес: ' + JSON.stringify(hook));
  await tgFetch(`https://api.telegram.org/bot${token}/setMyCommands`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ commands: [{ command: 'profile', description: 'Мой профиль и достижения' }, { command: 'title', description: 'Выбрать титул' }, { command: 'logout', description: 'Выйти на всех устройствах' }, { command: 'delete', description: 'Удалить данные с сервера' }, { command: 'id', description: 'Мой Telegram ID' }] }) }).catch(() => {});

  step('6/6 Адрес в лаунчере и проверка');
  const be = path.join(here, '..', 'src', 'backend.js');
  if (fs.existsSync(be)) { fs.writeFileSync(be, patchBackend(fs.readFileSync(be, 'utf8'), url)); console.log('Адрес записан в src/backend.js'); }
  else console.log('Папки src рядом нет (скрипт запущен отдельно). Впишите вручную в src/backend.js: const AUTH_API = \'' + url + '\';');
  const chk = await (await fetch(url + '/auth/info')).json().catch(() => null);
  if (!chk || chk.bot !== bot) die('сервер отвечает неверно, подождите минуту и запустите скрипт ещё раз');
  console.log('\nГОТОВО. Адрес сервера: ' + url + '. Пересоберите лаунчер, кнопка входа заработает.');
})().catch(e => die(e.message));
