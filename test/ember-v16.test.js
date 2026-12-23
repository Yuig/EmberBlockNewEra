const test = require('node:test'), assert = require('node:assert'), fsp = require('node:fs/promises'), os = require('node:os'), path = require('node:path');
const { createBackend } = require('../src/backend');
const { buildUiPlan, themeFromText, normalizeThemeValue } = require('../src/uiplan');
const mk = async fetchImpl => { const dataDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'eb16-')); return { dataDir, b: createBackend({ dataDir, uiDir: path.join(__dirname, '..', 'ui'), openPath: async () => {}, trash: async () => {}, startGame: async () => {}, aiRetryMs: 1, fetchImpl }) }; };
const chat = (b, text) => b.handle(new Request('http://ember.local/api/ai/chat', { method: 'POST', headers: { 'X-Ember': '1' }, body: JSON.stringify({ messages: [{ role: 'user', content: text }] }) }));
const ok = c => ({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content: c } }] }) });
const block = actions => '\n```ember-ui\n' + JSON.stringify({ actions }) + '\n```';
const settingOf = j => j.ui?.actions?.find(a => a.type === 'setting');

test('V16: разбор просьбы про тему выбирает только существующие', () => {
  assert.deepEqual(themeFromText('поставь тему лёд', {}).value, 'ice');
  assert.equal(themeFromText('сделай зелёную тему', {}).value, 'emerald');
  assert.equal(themeFromText('поменяй цвет на красный', {}).value, 'fire');
  assert.equal(themeFromText('сделай тему ночь', {}), null);
  assert.equal(themeFromText('расскажи про моды', {}), null);
  /* «другую» не случайно: следующая по кругу */
  assert.equal(themeFromText('смени тему на другую', { accent: '' }).value, 'emerald');
  assert.equal(themeFromText('смени тему на другую', { accent: 'fire' }).value, '');
  assert.equal(normalizeThemeValue('accent', 'Изумруд'), 'emerald');
  assert.throws(() => buildUiPlan({ actions: [{ type: 'setting', key: 'accent', value: 'розовый' }] }), /такой темы нет/);
});

test('V16: просьба про тему всегда даёт существующее значение, даже если ИИ ошибся', async () => {
  for (const [ask, aiBlock, key, value] of [
    ['поставь тему лёд', block([{ type: 'setting', key: 'accent', value: 'pink' }]), 'accent', 'ice'],
    ['сделай тему огонь', '', 'accent', 'fire'],
  ]) {
    const { dataDir, b } = await mk(async url => { if (!/vireonix/.test(url)) throw new Error('offline'); return ok('Сделаю' + aiBlock); });
    try { const j = await (await chat(b, ask)).json(); const s = settingOf(j); assert.ok(s, ask); assert.equal(s.key, key); assert.equal(s.value, value); } finally { await fsp.rm(dataDir, { recursive: true, force: true }); }
  }
});

test('V16: несуществующий цвет не применяется, лаунчер перечисляет доступные', async () => {
  const { dataDir, b } = await mk(async url => { if (!/vireonix/.test(url)) throw new Error('offline'); return ok('Ставлю!' + block([{ type: 'setting', key: 'accent', value: 'pink' }])); });
  try { const j = await (await chat(b, 'поставь розовую тему')).json(); assert.equal(j.ui, undefined); assert.match(j.reply, /Такой темы в лаунчере нет/); assert.match(j.reply, /Изумруд/); } finally { await fsp.rm(dataDir, { recursive: true, force: true }); }
});

test('V16: в CSS есть исправления превью скинов и иконки сборки', async () => {
  const css = await fsp.readFile(path.join(__dirname, '..', 'ui', 'theme.css'), 'utf8');
  assert.match(css, /\.skin>\.pick \.thumb\{[^}]*width:100%/);
  assert.match(css, /\.play \.cube\.bic svg\{[^}]*stroke:none/);
});

/* ---------- откат версии ---------- */
const exe = (tag, size = 5) => ({ tag_name: tag, draft: false, html_url: 'https://github.com/o/r/releases/tag/' + tag, body: 'notes', assets: [{ name: `Setup-${tag}.exe`, size, browser_download_url: `https://github.com/o/r/releases/download/${tag}/Setup-${tag}.exe` }] });
const mkRb = async (releases, installed = [], appVersion = '0.2.4', min = '0.2.0') => {
  const dataDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'eb16rb-'));
  const fetchImpl = async url => {
    if (/releases\?per_page/.test(url)) return { ok: true, status: 200, json: async () => releases };
    if (/releases\/latest/.test(url)) return { ok: true, status: 200, json: async () => releases[0] };
    if (/releases\/download/.test(url)) return { ok: true, status: 200, headers: { get: () => '5' }, arrayBuffer: async () => Buffer.from('hello') };
    throw new Error('offline');
  };
  const b = createBackend({ dataDir, uiDir: path.join(__dirname, '..', 'ui'), openPath: async () => {}, trash: async () => {}, startGame: async () => {}, aiRetryMs: 1, fetchImpl, installUpdate: f => installed.push(f), appVersion, minRollback: min === 'default' ? undefined : min });
  const get = async p => (await b.handle(new Request('http://e/api/' + p, { headers: { 'X-Ember': '1' } }))).json();
  const post = async (p, body) => (await b.handle(new Request('http://e/api/' + p, { method: 'POST', headers: { 'X-Ember': '1' }, body: body ? JSON.stringify(body) : undefined }))).json();
  return { dataDir, b, get, post };
};

test('откат: берётся ближайшая версия ниже текущей, черновики и новые версии пропускаются', async () => {
  const { dataDir, get } = await mkRb([exe('V0.2.5'), { ...exe('V0.2.3-draft'), draft: true }, exe('V0.2.3'), exe('V0.2.2'), exe('V0.2.1'), exe('V0.2.0')]);
  try {
    const r = await get('update/rollback');
    assert.equal(r.current, '0.2.4'); assert.equal(r.available, true); assert.equal(r.target.version, '0.2.3');
  } finally { await fsp.rm(dataDir, { recursive: true, force: true }); }
});

test('откат: нет версий ниже текущей — откатываться некуда', async () => {
  const { dataDir, get } = await mkRb([exe('V0.2.5'), exe('V0.2.4')]);
  try { const r = await get('update/rollback'); assert.equal(r.available, false); assert.equal(r.target, null); } finally { await fsp.rm(dataDir, { recursive: true, force: true }); }
});

test('откат: скачивает установщик старой версии, запускает его и запоминает версию, от которой ушли', async () => {
  const installed = [];
  const { dataDir, get, post } = await mkRb([exe('V0.2.3'), exe('V0.2.2')], installed, '0.2.3');
  try {
    await get('update/rollback');
    await post('update/download?target=rollback');
    let st; for (let i = 0; i < 50; i++) { st = await get('update/status'); if (st.state === 'ready' || st.state === 'error') break; await new Promise(r => setTimeout(r, 20)); }
    assert.equal(st.state, 'ready'); assert.equal(st.rollback, true); assert.equal(st.version, '0.2.2');
    await post('update/install'); await new Promise(r => setTimeout(r, 600));
    assert.equal(installed.length, 1); assert.match(installed[0], /Setup-V0\.2\.2\.exe$/);
    assert.equal(await fsp.readFile(installed[0], 'utf8'), 'hello');
    const s = await get('settings'); assert.equal(s.settings.rolledBack, '0.2.3');
  } finally { await fsp.rm(dataDir, { recursive: true, force: true }); }
});

test('откат: после отката автообновление не возвращает ту же версию, но предлагает более новую', async () => {
  const a = await mkRb([exe('V0.2.3')], [], '0.2.2');
  try {
    await a.post('settings', { rolledBack: '0.2.3', updateRepo: 'o/r' });
    const u = await a.get('update'); assert.equal(u.latest, '0.2.3'); assert.equal(u.newer, false);
  } finally { await fsp.rm(a.dataDir, { recursive: true, force: true }); }
  const b = await mkRb([exe('V0.2.4')], [], '0.2.2');
  try {
    await b.post('settings', { rolledBack: '0.2.3', updateRepo: 'o/r' });
    const u = await b.get('update'); assert.equal(u.newer, true);
  } finally { await fsp.rm(b.dataDir, { recursive: true, force: true }); }
});

test('фон главной всегда небо по местному времени, маршрутов 3D-мира нет', async () => {
  const dataDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'eb16bg-'));
  const b = createBackend({ dataDir, uiDir: path.join(__dirname, '..', 'ui'), openPath: async () => {}, trash: async () => {}, startGame: async () => {}, fetchImpl: async () => { throw new Error('offline'); } });
  const post = async body => (await b.handle(new Request('http://e/api/settings', { method: 'POST', headers: { 'X-Ember': '1' }, body: JSON.stringify(body) }))).json();
  try {
    assert.equal((await post({})).settings.homeBg, '');
    assert.equal((await post({ homeBg: 'sky' })).settings.homeBg, '');
    assert.equal((await post({ homeBg: 'shots', theme: 'night' })).settings.homeBg, '');
    assert.equal((await post({ theme: 'night' })).settings.theme, '');
    assert.equal((await post({ homeBg: 'world' })).settings.homeBg, '');
    assert.equal((await b.handle(new Request('http://e/api/world/data'))).status, 404);
    assert.equal((await b.handle(new Request('http://e/api/world/tex?name=block/stone'))).status, 404);
  } finally { await fsp.rm(dataDir, { recursive: true, force: true }); }
});

test('погода: бэкенд отдаёт силу осадков и ветер', async () => {
  const dataDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'eb16wx-'));
  const code = { v: 65 };
  const b = createBackend({ dataDir, uiDir: path.join(__dirname, '..', 'ui'), openPath: async () => {}, trash: async () => {}, startGame: async () => {},
    fetchImpl: async url => { if (/open-meteo/.test(url)) return { ok: true, status: 200, json: async () => ({ current: { weather_code: code.v, cloud_cover: 80, wind_speed_10m: 31.4 } }) }; throw new Error('offline'); } });
  const get = async p => (await b.handle(new Request('http://e/api/' + p, { headers: { 'X-Ember': '1' } }))).json();
  try {
    await b.handle(new Request('http://e/api/settings', { method: 'POST', headers: { 'X-Ember': '1' }, body: JSON.stringify({ weather: '1' }) }));
    const r = await get('weather?lat=55&lon=37');
    assert.equal(r.kind, 'rain'); assert.equal(r.level, 3); assert.equal(r.wind, 31);
  } finally { await fsp.rm(dataDir, { recursive: true, force: true }); }
});


test('Ember: просьба про время суток или светлую тему не применяется, лаунчер перечисляет цвета', async () => {
  const { dataDir, b } = await mk(async url => { if (!/vireonix/.test(url)) throw new Error('offline'); return ok('Ставлю!' + block([{ type: 'setting', key: 'theme', value: 'night' }])); });
  try { const j = await (await chat(b, 'поставь ночную тему')).json(); assert.equal(j.ui, undefined); assert.match(j.reply, /Такой темы в лаунчере нет/); assert.doesNotMatch(j.reply, /ночь/i); } finally { await fsp.rm(dataDir, { recursive: true, force: true }); }
});


test('откат: из версии 0.2.0 вернуться некуда, даже если в старом релизе есть установщик', async () => {
  const { dataDir, get } = await mkRb([exe('V0.2.0'), exe('V0.2.0'), exe('V0.1.1'), exe('V0.1.0')], [], '0.2.0');
  try { const r = await get('update/rollback'); assert.equal(r.available, false); assert.equal(r.target, null); } finally { await fsp.rm(dataDir, { recursive: true, force: true }); }
});
test('откат: по умолчанию с 0.3.0 доступен 0.2.0 (чистая замена), но не 0.1.x', async () => {
  const { dataDir, get } = await mkRb([exe('V0.3.0'), exe('V0.2.0'), exe('V0.1.1')], [], '0.3.0', 'default');
  try { const r = await get('update/rollback'); assert.equal(r.available, true); assert.equal(r.target.version, '0.2.0'); } finally { await fsp.rm(dataDir, { recursive: true, force: true }); }
});
