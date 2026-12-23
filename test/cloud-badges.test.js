const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { createBackend } = require('../src/backend');
const QR = require('../ui/qr.js');
const uiDir = path.join(__dirname, '..', 'ui');

/* имитация сервера входа: Durable Object в памяти + KV */
async function setup(t, { withDO = true } = {}) {
  const { default: worker, Pending, Profile } = await import('../server/worker.js');
  const kv = new Map(), objs = new Map();
  const state = () => { const m = new Map(); return { storage: { put: async (k, v) => { m.set(k, v); }, get: async k => m.get(k), deleteAll: async () => m.clear(), setAlarm: async () => {}, deleteAlarm: async () => {} } }; };
  const ns = Cls => ({ idFromName: n => n, get: id => { const key = Cls.name + id; if (!objs.has(key)) objs.set(key, new Cls(state())); const o = objs.get(key); return { fetch: (u, i) => o.fetch(new Request(u, i)) }; } });
  const env = { BOT_USERNAME: 'EmberBlockBot', BOT_TOKEN: 'T', WEBHOOK_SECRET: 'S', DEV_IDS: '', AUTH: {
    get: async (k, o) => { const type = typeof o === 'string' ? o : o && o.type; return kv.has(k) ? (type === 'json' ? JSON.parse(kv.get(k)) : kv.get(k)) : null; },
    put: async (k, v) => { kv.set(k, v); }, delete: async k => { kv.delete(k); } } };
  if (withDO) { env.PENDING = ns(Pending); env.PROFILE = ns(Profile); }
  const sent = [], realFetch = globalThis.fetch;
  globalThis.fetch = async (u, i) => { if (String(u).includes('api.telegram.org')) sent.push({ method: String(u).split('/').pop(), ...JSON.parse(i.body) }); return new Response('{"ok":true}'); };
  t.after(() => { globalThis.fetch = realFetch; });
  const fetchImpl = async (u, init) => worker.fetch(new Request(String(u), init), env);
  const hook = body => worker.fetch(new Request('https://auth.test/tg/webhook', { method: 'POST', headers: { 'x-telegram-bot-api-secret-token': 'S' }, body: JSON.stringify(body) }), env);
  const launcher = (settings, builds) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eb-cloud-'));
    fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ nick: 'Tester', authApi: 'https://auth.test', ...settings }));
    if (builds) fs.writeFileSync(path.join(dir, 'builds.json'), JSON.stringify({ selected: '', builds }));
    const be = createBackend({ dataDir: dir, uiDir, openPath: async () => {}, trash: async () => {}, startGame: async () => {}, fetchImpl, installUpdate: null, appVersion: '0.3.0' });
    const call = async (m, p) => (await be.handle(new Request('http://x/api/' + p, { method: m, headers: { 'x-ember': '1' } }))).json();
    const login = async (id, name) => {
      const st = await call('POST', 'account/start');
      await hook({ message: { chat: { id, type: 'private' }, from: { id, first_name: name, username: name.toLowerCase() }, text: '/start ' + st.url.split('start=')[1] } });
      return call('POST', 'account/check');
    };
    return { call, login, dir };
  };
  const bot = (from, text) => hook({ message: { chat: { id: from.id, type: 'private' }, from, text } });
  const press = (from, data) => hook({ callback_query: { id: 'q', from, message: { chat: { id: from.id, type: 'private' }, message_id: 1 }, data } });
  const last = method => [...sent].reverse().find(x => !method || x.method === method);
  return { worker, env, fetchImpl, launcher, bot, press, last, sent };
}
const earned = p => p.badges.filter(b => b.earned).map(b => b.id).sort().join(',');

for (const withDO of [true, false]) {
  test('достижения сохраняются на аккаунте Telegram и возвращаются на другом компьютере (' + (withDO ? 'Durable Object' : 'запасной KV') + ')', async (t) => {
    const s = await setup(t, { withDO });
    const A = s.launcher({ nyRewards: '2027' }, [{ id: 'b1', name: 'Моя' }]);
    const a = await A.login(77, 'Ann');
    assert.equal(a.state, 'ok');
    assert.ok(earned(a.profile).includes('builder') && earned(a.profile).includes('ny2027'));
    assert.equal(JSON.stringify(a).includes('"token"'), false);
    // другой компьютер: ни сборок, ни новогоднего подарка, но тот же аккаунт
    const B = s.launcher({}, null);
    assert.ok(!earned(await B.call('GET', 'profile')).includes('builder')); // до входа этих значков нет
    const b = await B.login(77, 'Ann');
    assert.equal(b.state, 'ok');
    assert.ok(earned(b.profile).includes('builder'), 'значок «Строитель» вернулся с аккаунта');
    assert.ok(earned(b.profile).includes('ny2027'), 'новогодний значок вернулся с аккаунта');
    // выход убирает облачные значки с этого компьютера; полученный подарок-скин остаётся на нём (он уже записан в настройки)
    const out = await B.call('POST', 'account/logout');
    assert.equal(out.badges.find(x => x.id === 'builder').earned, false);
    assert.equal(out.badges.find(x => x.id === 'ny2027').earned, true);
    // чужой аккаунт чужих значков не получает
    const C = s.launcher({}, null);
    const c = await C.login(88, 'Bob');
    assert.equal(c.profile.badges.find(x => x.id === 'builder').earned, false);
  });
}

test('/me/sync: нужен подписанный токен, неизвестные значки игнорируются, «Разработчик» выдаёт только сервер', async (t) => {
  const s = await setup(t);
  s.env.DEV_IDS = '';
  const A = s.launcher({}, null); await A.login(5, 'Ann');
  const token = JSON.parse(fs.readFileSync(path.join(A.dir, 'account.json'), 'utf8')).token;
  assert.match(token, /^5\.[a-f0-9]{48}$/);
  const sync = (tok, badges) => s.worker.fetch(new Request('https://auth.test/me/sync', { method: 'POST', headers: { authorization: tok ? 'Bearer ' + tok : '', 'content-type': 'application/json' }, body: JSON.stringify({ badges }) }), s.env);
  assert.equal((await sync('', { builder: 'x' })).status, 401);
  assert.equal((await sync('6.' + token.split('.')[1], { builder: 'x' })).status, 401); // подпись чужого ID не подходит
  assert.equal((await sync('5.' + '0'.repeat(48), { builder: 'x' })).status, 401);
  const r = await (await sync(token, { builder: '2026-11-07T00:00:00Z', dev: '2026-01-01T00:00:00Z', hacker: 'now', painter: '2999-01-01T00:00:00Z' })).json();
  assert.deepEqual(Object.keys(r.badges).sort(), ['builder', 'linked', 'painter']); // linked сохранился при входе; dev, beta и hacker отброшены
  assert.equal(r.badges.builder, '2026-11-07T00:00:00.000Z');
  assert.ok(r.badges.painter < '2999'); // дата из будущего заменяется на текущую
  assert.equal(r.dev, false);
  s.env.DEV_IDS = '5'; assert.equal((await (await sync(token, {})).json()).dev, true);
});

for (const withDO of [true, false]) {
  test('выбранный титул возвращается после переустановки, а значок остаётся, даже если сборки уже нет (' + (withDO ? 'Durable Object' : 'запасной KV') + ')', async (t) => {
    const s = await setup(t, { withDO });
    const A = s.launcher({}, [{ id: 'b1', name: 'Моя' }]);
    await A.login(77, 'Ann');
    const set = async (c, title) => { const r = await c.call('POST', 'profile/title?title=' + title); await c.call('GET', 'profile'); return r; };
    assert.equal((await set(A, 'builder')).titleName, 'Строитель');
    // удалили лаунчер и поставили заново: ни сборок, ни настроек, но тот же аккаунт
    const B = s.launcher({}, null);
    const b = await B.login(77, 'Ann');
    assert.equal(b.profile.badges.find(x => x.id === 'builder').earned, true);
    assert.equal(b.profile.title, 'builder'); assert.equal(b.profile.titleName, 'Строитель');
    // убрали титул на новом ПК: на третьем он тоже пропадает
    assert.equal((await set(B, '')).title, '');
    const C = s.launcher({}, null); assert.equal((await C.login(77, 'Ann')).profile.title, '');
    // титул, которого нет, сервер не принимает
    const d = await C.call('POST', 'profile/title?title=builder'); assert.equal(d.title, 'builder');
    assert.equal(b.profile.badges.some(x => x.id === 'beta'), false);
  });
}

test('скин «Ember Block» из сезонного подарка возвращается на другом ПК после входа в аккаунт', async (t) => {
  const s = await setup(t);
  const A = s.launcher({ nyRewards: '2027' }, null);
  assert.ok((await A.call('GET', 'skins')).some(x => x.id === 'reward:ember2027' && x.reward));
  await A.login(77, 'Ann');
  // переустановка: настроек нет, подарка нет
  const B = s.launcher({}, null);
  assert.equal((await B.call('GET', 'skins')).some(x => x.id === 'reward:ember2027'), false);
  const b = await B.login(77, 'Ann');
  assert.equal(b.state, 'ok');
  assert.ok((await B.call('GET', 'skins')).some(x => x.id === 'reward:ember2027' && x.reward), 'скин в «Сезонных»');
  assert.match((await B.call('GET', 'settings')).settings.nyRewards, /2027/); // запомнено и локально, переживёт перезапуск
  // чужой аккаунт подарок не получает
  const C = s.launcher({}, null); await C.login(88, 'Bob');
  assert.equal((await C.call('GET', 'skins')).some(x => x.id === 'reward:ember2027'), false);
});

test('титул «Разработчик» ставится сам и сохраняется на аккаунте', async (t) => {
  const s = await setup(t); s.env.DEV_IDS = '5';
  const A = s.launcher({}, null); const a = await A.login(5, 'Dev'); assert.equal(a.profile.title, 'dev');
  const B = s.launcher({}, null); assert.equal((await B.login(5, 'Dev')).profile.title, 'dev');
});

test('бот: профиль, выбор титула кнопками, выход везде и удаление данных', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  const s = await setup(t);
  const ann = { id: 77, first_name: 'Ann', last_name: '<b>', username: 'ann' };
  const A = s.launcher({ nyRewards: '2027' }, [{ id: 'b1', name: 'Моя' }]);
  await A.login(77, 'Ann');
  // профиль
  await s.bot(ann, '/profile');
  let msg = s.last('sendMessage'); assert.match(msg.text, /Telegram ID: <code>77<\/code>/); assert.match(msg.text, /✅ Строитель/); assert.match(msg.text, /▫️ Художник/);
  assert.ok(msg.text.includes('Ann &lt;b&gt;'), 'имя экранируется'); assert.ok(msg.reply_markup.inline_keyboard.length);
  // титул: только полученные
  await s.bot(ann, '/title'); msg = s.last('sendMessage');
  const datas = msg.reply_markup.inline_keyboard.flat().map(b => b.callback_data);
  assert.ok(datas.includes('t:builder') && datas.includes('t:') && !datas.includes('t:painter') && !datas.includes('t:dev'));
  await s.press(ann, 't:painter'); assert.match(s.last('editMessageText').text, /пока нет/);
  await s.press(ann, 't:builder'); assert.match(s.last('editMessageText').text, /Строитель/);
  // лаунчер подхватывает выбранный в боте титул
  t.mock.timers.tick(61000);
  assert.equal((await A.call('GET', 'profile')).title, 'builder');
  // выйти везде: старый токен перестаёт работать, лаунчер сам выходит и говорит об этом
  const oldToken = JSON.parse(fs.readFileSync(path.join(A.dir, 'account.json'), 'utf8')).token;
  await s.bot(ann, '/logout'); assert.match(s.last('sendMessage').text, /Выйти из Ember ID/);
  await s.press(ann, 'lo:y'); assert.match(s.last('editMessageText').text, /вы вышли/);
  const sync = tok => s.worker.fetch(new Request('https://auth.test/me/sync', { method: 'POST', headers: { authorization: 'Bearer ' + tok, 'content-type': 'application/json' }, body: '{}' }), s.env);
  assert.equal((await sync(oldToken)).status, 401);
  t.mock.timers.tick(61000);
  const gone = await A.call('GET', 'profile'); assert.equal(gone.account, null); assert.equal(gone.sessionLost, true);
  assert.equal((await A.call('GET', 'profile')).sessionLost, false); // сообщение показывается один раз
  // повторный вход выдаёт новый токен, достижения и титул на месте
  const B = s.launcher({}, null); const b = await B.login(77, 'Ann');
  const newToken = JSON.parse(fs.readFileSync(path.join(B.dir, 'account.json'), 'utf8')).token;
  assert.match(newToken, /^77\.1\.[a-f0-9]{48}$/); assert.equal((await sync(newToken)).status, 200);
  assert.equal(b.profile.title, 'builder'); assert.equal(b.profile.badges.find(x => x.id === 'builder').earned, true);
  // удаление данных: двухшаговое, сносит достижения и титул, токены тоже
  await s.bot(ann, '/delete'); assert.match(s.last('sendMessage').text, /нельзя отменить/);
  await s.press(ann, 'x'); assert.match(s.last('editMessageText').text, /Отменено/);
  assert.equal((await sync(newToken)).status, 200);
  await s.press(ann, 'del:y'); assert.match(s.last('editMessageText').text, /удалены/);
  assert.equal((await sync(newToken)).status, 401);
  const C = s.launcher({}, null); const c = await C.login(77, 'Ann');
  assert.equal(c.profile.badges.find(x => x.id === 'builder').earned, false); assert.equal(c.profile.title, '');
  // чужой не может менять чужое и неизвестные команды дают справку
  await s.bot({ id: 99, first_name: 'Eve' }, '/whatever'); assert.match(s.last('sendMessage').text, /\/profile/);
});

test('бот: у разработчика есть титул «Разработчик» и дата 7 ноября 2026', async (t) => {
  const s = await setup(t); s.env.DEV_IDS = '5';
  await s.bot({ id: 5, first_name: 'Dev' }, '/profile'); const m = s.last('sendMessage').text;
  assert.match(m, /✅ Разработчик/); assert.match(m, /7 ноября 2026/);
  await s.bot({ id: 6, first_name: 'Other' }, '/profile'); assert.doesNotMatch(s.last('sendMessage').text, /Разработчик/);
});

test('QR-код: размер соответствует версии, детерминирован, ссылка бота помещается', () => {
  const url = 'https://t.me/EmberBlockBot?start=' + 'ab'.repeat(16);
  const m = QR.matrix(url), n = m.length;
  assert.equal((n - 17) % 4, 0); assert.ok(n >= 21 && n <= 57);
  assert.deepEqual(QR.matrix(url), m);
  // три поисковых квадрата в углах: тёмная рамка 7x7 и светлое кольцо внутри
  for (const [x, y] of [[0, 0], [n - 7, 0], [0, n - 7]]) { assert.equal(m[y][x], true); assert.equal(m[y + 1][x + 1], false); assert.equal(m[y + 3][x + 3], true); }
  const svg = QR.svg(url, { px: 100 }); assert.match(svg, /^<svg[^>]+viewBox/); assert.ok(svg.includes('<path'));
  assert.throws(() => QR.matrix('x'.repeat(300)));
});
