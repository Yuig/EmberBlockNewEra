const test = require('node:test'), assert = require('node:assert'), fsp = require('node:fs/promises'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), vm = require('node:vm');
const { createBackend } = require('../src/backend');
const { skinInfo } = require('../src/files');

const uiDir = path.join(__dirname, '..', 'ui');
async function mk() {
  const dataDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'eb-ny-'));
  const b = createBackend({ dataDir, uiDir, openPath: async () => {}, trash: async () => {}, startGame: async () => {}, fetchImpl: async () => { throw new Error('offline'); } });
  const call = async (method, route, body) => {
    const r = await b.handle(new Request('http://ember.local/api/' + route, { method, headers: { 'X-Ember': '1' }, body: body === undefined ? undefined : JSON.stringify(body) }));
    const j = await r.json().catch(() => null); return { status: r.status, j };
  };
  return { dataDir, b, call, clean: () => fsp.rm(dataDir, { recursive: true, force: true }) };
}
const atDate = (iso, fn) => async () => { test.mock.timers.enable({ apis: ['Date'], now: new Date(iso) }); try { await fn(); } finally { test.mock.timers.reset(); } };

test('новогодние текстуры: три PNG 64×64, принимаются проверкой скинов', () => {
  for (const f of ['season_steve_santa.png', 'season_alex_hat.png', 'reward_ember2027.png']) {
    const buf = fs.readFileSync(path.join(uiDir, 'assets', f));
    assert.doesNotThrow(() => skinInfo(buf), f);
  }
});

test('сезонные скины есть с 1 декабря по 8 января и пропадают 9 января', async () => {
  const { call, clean } = await mk();
  try {
    for (const [iso, want] of [['2026-12-01T12:00:00', true], ['2026-12-31T23:59:59', true], ['2027-01-01T00:00:00', true], ['2027-01-08T23:59:00', true], ['2027-01-09T00:00:00', false], ['2027-07-15T12:00:00', false], ['2027-11-30T12:00:00', false], ['2027-12-20T12:00:00', true]]) {
      test.mock.timers.enable({ apis: ['Date'], now: new Date(iso) });
      try {
        const ids = (await call('GET', 'skins')).j.map(s => s.id);
        assert.equal(ids.includes('season:santa') && ids.includes('season:alexhat'), want, iso);
        assert.ok(ids.includes('std:steve') && ids.includes('std:alex'), 'обычные Steve и Alex остаются всегда: ' + iso);
      } finally { test.mock.timers.reset(); }
    }
  } finally { await clean(); }
});

test('выбранный сезонный скин после 8 января сам становится Steve', atDate('2026-12-25T12:00:00', async () => {
  const { call, clean, dataDir } = await mk();
  try {
    await call('POST', 'settings', { skin: 'season:santa' });
    assert.equal((await call('GET', 'settings')).j.settings.skin, 'season:santa');
    test.mock.timers.reset(); test.mock.timers.enable({ apis: ['Date'], now: new Date('2027-01-10T12:00:00') });
    assert.equal((await call('GET', 'settings')).j.settings.skin, 'std:steve');
    assert.equal(JSON.parse(fs.readFileSync(path.join(dataDir, 'settings.json'), 'utf8')).skin, 'std:steve');
  } finally { await clean(); }
}));

test('награда: до 1 января не выдаётся, 1–8 января выдаётся, остаётся навсегда и сохраняется как PNG 64×64', async () => {
  const { call, clean } = await mk();
  const home = await fsp.mkdtemp(path.join(os.tmpdir(), 'eb-home-')), prevHome = process.env.HOME, prevProfile = process.env.USERPROFILE;
  process.env.HOME = home; process.env.USERPROFILE = home; fs.mkdirSync(path.join(home, 'Downloads'));
  try {
    test.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-31T23:59:00') });
    assert.equal((await call('POST', 'ny/claim')).status, 400, 'до полуночи награду выдать нельзя');
    test.mock.timers.reset(); test.mock.timers.enable({ apis: ['Date'], now: new Date('2027-01-01T00:00:05') });
    assert.ok(!(await call('GET', 'skins')).j.some(s => s.reward), 'до получения награды в каталоге нет');
    const r = await call('POST', 'ny/claim');
    assert.equal(r.status, 200); assert.equal(r.j.id, 'reward:ember2027');
    assert.equal(r.j.saved, undefined, 'PNG на компьютер больше не сохраняется');
    assert.ok(!fs.existsSync(path.join(home, 'Downloads', 'EmberBlock-Ember-Block-2027-skin.png')));
    assert.ok((await call('GET', 'skins')).j.some(x => x.reward), 'награда сразу в скинах');
    /* после сезона сезонные скины ушли, а награда осталась */
    test.mock.timers.reset(); test.mock.timers.enable({ apis: ['Date'], now: new Date('2027-03-01T12:00:00') });
    const ids = (await call('GET', 'skins')).j.map(s => s.id);
    assert.ok(ids.includes('reward:ember2027')); assert.ok(!ids.includes('season:santa'));
    assert.equal((await call('POST', 'ny/claim')).status, 400, 'после 8 января новую награду получить нельзя');
    /* скин отдаётся как картинка */
    const png = await b64(call, 'reward:ember2027'); assert.ok(png.length > 100);
  } finally { test.mock.timers.reset(); process.env.HOME = prevHome; if (prevProfile === undefined) delete process.env.USERPROFILE; else process.env.USERPROFILE = prevProfile; await clean(); await fsp.rm(home, { recursive: true, force: true }); }
});
async function b64(call, id) { const r = await call('GET', 'skins'); return JSON.stringify(r.j.find(s => s.id === id)); }

test('игрок не может сам записать себе награду через общие настройки', atDate('2026-12-20T12:00:00', async () => {
  const { call, clean } = await mk();
  try {
    await call('POST', 'settings', { nyRewards: '2027' });
    const s = (await call('GET', 'settings')).j.settings; assert.equal(s.nyRewards, '');
    assert.ok(!(await call('GET', 'skins')).j.some(x => x.reward));
    assert.equal((await call('POST', 'ny/claim?test=1')).status, 400, 'тестовой выдачи больше нет');
  } finally { await clean(); }
}));

test('интерфейс: даты сезона и окна награды считаются по местному времени', () => {
  const win = { addEventListener() {}, matchMedia: () => ({ matches: false }), innerWidth: 1200 };
  const ctx = vm.createContext({ window: win, document: { querySelector: () => null, addEventListener() {}, documentElement: { dataset: {}, classList: { contains: () => false } } }, addEventListener() {}, matchMedia: win.matchMedia, setInterval() {}, innerWidth: 1200 });
  vm.runInContext(fs.readFileSync(path.join(uiDir, 'newyear.js'), 'utf8'), ctx);
  const NY = win.NewYear;
  for (const [d, season, reward] of [[new Date(2026, 11, 1), true, false], [new Date(2026, 11, 31, 23, 59, 59), true, false], [new Date(2027, 0, 1, 0, 0, 0), true, true], [new Date(2027, 0, 8, 23, 59, 59), true, true], [new Date(2027, 0, 9), false, false], [new Date(2027, 5, 1), false, false], [new Date(2028, 0, 3), true, false]])
    assert.deepEqual([NY.inSeason(d), NY.rewardWindow(d)], [season, reward], String(d));
});

test('вкладка «Сезонные» и салют подключены в интерфейс', () => {
  const html = fs.readFileSync(path.join(uiDir, 'index.html'), 'utf8'), app = fs.readFileSync(path.join(uiDir, 'app.js'), 'utf8');
  assert.match(html, /newyear\.js/); assert.match(html, /newyear\.css/);
  assert.ok(html.indexOf('newyear.js') < html.indexOf('app.js'), 'newyear.js грузится раньше app.js');
  assert.match(app, /Сезонные/); assert.match(app, /NewYear\.section/);
});

test('в сезон цветовые темы заблокированы, тема не выключается', () => {
  const fs = require('fs'), path = require('path');
  const app = fs.readFileSync(path.join(__dirname, '../ui/app.js'), 'utf8');
  const ny = fs.readFileSync(path.join(__dirname, '../ui/newyear.js'), 'utf8');
  const be = fs.readFileSync(path.join(__dirname, '../src/backend.js'), 'utf8');
  assert.match(app, /dataset\.accent=\(window\.NewYear&&window\.NewYear\.season\(\)\)\?'':/);
  assert.match(app, /disabled:lock/);
  assert.match(ny, /NY\.enabled = \(\) => true/);
  assert.doesNotMatch(be, /nyTheme/);
});

test('после 8 января цветовая тема сбрасывается на Ember', async (t) => {
  const os = require('os');
  const mk = async (now) => {
    t.mock.timers.enable({ apis: ['Date'], now: new Date(now) });
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eb-acc-'));
    return dir;
  };
  const dir = await mk('2026-12-20T12:00:00');
  fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ accent: 'fire' }));
  const mkBe = () => createBackend({ dataDir: dir, uiDir, openPath: async () => {}, trash: async () => {}, startGame: async () => {}, fetchImpl: async () => { throw new Error('x'); }, installUpdate: null, appVersion: '0.3.0' });
  const get = async (be) => (await (await be.handle(new Request('http://x/api/settings'))).json()).settings.accent;
  assert.equal(await get(mkBe()), 'fire'); // в сезон значение хранится, но UI его не применяет
  t.mock.timers.reset(); t.mock.timers.enable({ apis: ['Date'], now: new Date('2027-01-09T12:00:00') });
  assert.equal(await get(mkBe()), '');
  t.mock.timers.reset();
});

test('профиль: значки, титул, вход через Telegram (имитация сервера)', async (t) => {
  const os = require('os');
  const worker = (await import('../server/worker.js')).default;
  const kv = new Map();
  const env = { BOT_USERNAME: 'EmberBlockBot', BOT_TOKEN: 'T', WEBHOOK_SECRET: 'S', DEV_IDS: '5', AUTH: {
    get: async (k, o) => { const type = typeof o === 'string' ? o : o && o.type; return kv.has(k) ? (type === 'json' ? JSON.parse(kv.get(k)) : kv.get(k)) : null; },
    put: async (k, v) => { kv.set(k, v); }, delete: async k => { kv.delete(k); } } };
  const sent = [];
  const fetchImpl = async (u, init) => {
    u = String(u);
    if (u.startsWith('https://api.telegram.org/')) { sent.push(JSON.parse(init.body)); return new Response('{}'); }
    return worker.fetch(new Request(u, init), env);
  };
  const realFetch = globalThis.fetch; globalThis.fetch = async (u, init) => { sent.push(JSON.parse(init.body)); return new Response('{}'); }; t.after(() => { globalThis.fetch = realFetch; });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eb-prof-'));
  fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ nick: 'Tester', authApi: 'https://auth.test' }));
  const be = createBackend({ dataDir: dir, uiDir, openPath: async () => {}, trash: async () => {}, startGame: async () => {}, fetchImpl, installUpdate: null, appVersion: '0.3.0' });
  const call = async (m, p) => (await be.handle(new Request('http://x/api/' + p, { method: m, headers: { 'x-ember': '1' } }))).json();
  let p = await call('GET', 'profile');
  assert.equal(p.nick, 'Tester'); assert.equal(p.titleName, 'Игрок'); assert.equal(p.available, true);
  assert.equal(p.badges.some(b => b.id === 'beta'), false); // «Бета-тестера» нет: релиз только 0.3.0
  assert.equal(p.badges.find(b => b.id === 'linked').earned, false);
  assert.equal(p.badges.some(b => b.id === 'dev'), false); // эксклюзивный титул скрыт у всех, кроме разработчика
  // чужой титул выбрать нельзя
  const bad = await be.handle(new Request('http://x/api/profile/title?title=linked', { method: 'POST', headers: { 'x-ember': '1' } }));
  assert.ok(bad.status >= 400);
  // вход
  const st = await call('POST', 'account/start');
  assert.match(st.url, /^https:\/\/t\.me\/EmberBlockBot\?start=[a-f0-9]{32}$/);
  assert.equal((await call('POST', 'account/check')).state, 'pending');
  const code = st.url.split('start=')[1];
  const hook = body => worker.fetch(new Request('https://auth.test/tg/webhook', { method: 'POST', headers: { 'x-telegram-bot-api-secret-token': 'S' }, body: JSON.stringify(body) }), env);
  assert.equal((await worker.fetch(new Request('https://auth.test/tg/webhook', { method: 'POST', body: '{}' }), env)).status, 403);
  await hook({ message: { chat: { id: 5, type: 'private' }, from: { id: 5, first_name: 'Ann', username: 'ann' }, text: '/start ' + code } });
  const ok = await call('POST', 'account/check');
  assert.equal(ok.state, 'ok'); assert.equal(ok.profile.account.username, 'ann'); assert.equal(ok.profile.badges.find(b => b.id === 'linked').earned, true);
  assert.equal(JSON.stringify(ok).includes('token'), false); // токен не уходит в интерфейс
  assert.equal(ok.profile.badges.find(b => b.id === 'dev').earned, true); // ID 5 указан в DEV_IDS
  assert.equal(ok.profile.title, 'dev'); assert.equal(ok.profile.titleName, 'Разработчик');
  assert.ok(ok.profile.since.startsWith('2026-11-07'));
  assert.equal(ok.profile.nick, 'Tester'); // уже заданный ник не перезаписывается
  assert.equal((await call('POST', 'account/check')).state, 'idle');
  const t2 = await call('POST', 'profile/title?title=linked'); assert.equal(t2.titleName, 'На связи');
  const out = await call('POST', 'account/logout'); assert.equal(out.account, null); assert.equal(out.titleName, 'Игрок');
});

test('deploy.js: разбор вывода wrangler и правка адреса', () => {
  const d = require('../server/deploy.js');
  assert.equal(d.parseKvId('{ binding = "AUTH", id = "0123456789abcdef0123456789abcdef" }'), '0123456789abcdef0123456789abcdef');
  assert.equal(d.parseKvId('"id": "0123456789abcdef0123456789abcdef"'), '0123456789abcdef0123456789abcdef');
  assert.equal(d.parseUrl('Published emberblock-auth\n  https://emberblock-auth.ann.workers.dev\n'), 'https://emberblock-auth.ann.workers.dev');
  assert.equal(d.patchBackend("a\n  const AUTH_API = '';\nb", 'https://x.workers.dev'), "a\n  const AUTH_API = 'https://x.workers.dev';\nb");
});
