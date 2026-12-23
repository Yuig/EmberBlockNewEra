const test = require('node:test'), assert = require('node:assert'), fsp = require('node:fs/promises'), os = require('node:os'), path = require('node:path');
const { createBackend } = require('../src/backend');
const mk = async (fetchImpl) => { const dataDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'eb14-')); return { dataDir, b: createBackend({ dataDir, uiDir: path.join(__dirname, '..', 'ui'), openPath: async () => {}, trash: async () => {}, startGame: async () => {}, aiRetryMs: 1, fetchImpl }) }; };
const chat = (b, text = 'Привет') => b.handle(new Request('http://ember.local/api/ai/chat', { method: 'POST', headers: { 'X-Ember': '1' }, body: JSON.stringify({ messages: [{ role: 'user', content: text }] }) }));
const ok = c => ({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content: c } }] }) });

test('V14: временный сбой Vireonix повторяется и потом проходит', async () => {
  let n = 0;
  const { dataDir, b } = await mk(async url => { if (!/vireonix/.test(url)) throw new Error('offline'); n++; return n < 3 ? { ok: false, status: 503, json: async () => ({ error: { message: 'Vireonix is temporarily unavailable' } }) } : ok('Готово'); });
  try { const r = await chat(b); assert.equal(r.status, 200); assert.equal((await r.json()).reply, 'Готово'); assert.equal(n, 3); } finally { await fsp.rm(dataDir, { recursive: true, force: true }); }
});

test('V14: постоянный сбой даёт понятное сообщение', async () => {
  const { dataDir, b } = await mk(async url => { if (!/vireonix/.test(url)) throw new Error('offline'); return { ok: false, status: 503, json: async () => ({ error: { message: 'Vireonix is temporarily unavailable. Please try again shortly' } }) }; });
  try { const r = await chat(b); assert.notEqual(r.status, 200); assert.match(JSON.stringify(await r.json()), /временно недоступен/); } finally { await fsp.rm(dataDir, { recursive: true, force: true }); }
});

test('V14: в промпте есть дата игрока и свежие версии Minecraft/Java', async () => {
  let sys = '';
  const manifest = { latest: { release: '26.3', snapshot: '26.4-snapshot-1' }, versions: [{ id: '26.3', type: 'release', url: 'https://piston-meta.mojang.com/v1/packages/a/26.3.json' }, { id: '26.4-snapshot-1', type: 'snapshot', url: 'https://piston-meta.mojang.com/v1/packages/b/s.json' }] };
  const { dataDir, b } = await mk(async (url, o) => {
    if (/vireonix/.test(url)) { sys = JSON.parse(o.body).messages[0].content; return ok('Привет 🔥'); }
    const body = /version_manifest/.test(url) ? manifest : { javaVersion: { majorVersion: 25 } };
    return { ok: true, status: 200, arrayBuffer: async () => Buffer.from(JSON.stringify(body)) };
  });
  try { await chat(b); assert.match(sys, /СЕЙЧАС У ИГРОКА/); assert.match(sys, /26\.3/); assert.match(sys, /Java 25/); } finally { await fsp.rm(dataDir, { recursive: true, force: true }); }
});

test('V14: автообновление скачивает установщик, проверяет SHA-256 и вызывает установку', async () => {
  const exe = Buffer.from('fake-installer-bytes'), digest = require('node:crypto').createHash('sha256').update(exe).digest('hex');
  let installed = null;
  const dataDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'eb14u-'));
  const mkb = (sha) => createBackend({ dataDir, uiDir: path.join(__dirname, '..', 'ui'), openPath: async () => {}, trash: async () => {}, startGame: async () => {}, installUpdate: f => { installed = f; },
    fetchImpl: async url => /api\.github\.com/.test(url)
      ? { ok: true, status: 200, json: async () => ({ tag_name: 'v9.0.0', html_url: 'https://github.com/o/r/releases/tag/v9.0.0', assets: [{ name: 'Setup.exe', size: exe.length, digest: 'sha256:' + sha, browser_download_url: 'https://github.com/o/r/releases/download/v9.0.0/Setup.exe' }] }) }
      : { ok: true, status: 200, headers: { get: () => String(exe.length) }, arrayBuffer: async () => exe }
  });
  const call = (b, m, p, body) => b.handle(new Request('http://e/api/' + p, { method: m, headers: { 'X-Ember': '1' }, body }));
  try {
    await fsp.writeFile(path.join(dataDir, 'settings.json'), JSON.stringify({ updateRepo: 'o/r' }));
    const ok = mkb(digest);
    const u = await (await call(ok, 'GET', 'update')).json();
    assert.equal(u.newer, true); assert.equal(u.installer, true);
    await call(ok, 'POST', 'update/download');
    let st; for (let i = 0; i < 50; i++) { st = await (await call(ok, 'GET', 'update/status')).json(); if (st.state !== 'downloading') break; await new Promise(r => setTimeout(r, 20)); }
    assert.equal(st.state, 'ready');
    await call(ok, 'POST', 'update/install'); await new Promise(r => setTimeout(r, 600));
    assert.match(installed, /Setup\.exe$/);
    installed = null;
    const bad = mkb('0'.repeat(64)); await call(bad, 'GET', 'update'); await call(bad, 'POST', 'update/download');
    for (let i = 0; i < 50; i++) { st = await (await call(bad, 'GET', 'update/status')).json(); if (st.state !== 'downloading') break; await new Promise(r => setTimeout(r, 20)); }
    assert.equal(st.state, 'error'); assert.match(st.error, /контрольная сумма/);
    assert.equal((await call(bad, 'POST', 'update/install')).status === 200, false); assert.equal(installed, null);
  } finally { await fsp.rm(dataDir, { recursive: true, force: true }); }
});

test('V14: картинка мира отдаётся только из папки мира', async () => {
  const dataDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'eb14w-')), game = path.join(dataDir, 'mc');
  try {
    await fsp.mkdir(path.join(game, 'saves', 'W'), { recursive: true }); await fsp.writeFile(path.join(game, 'saves', 'W', 'icon.png'), Buffer.from([137, 80, 78, 71]));
    await fsp.writeFile(path.join(dataDir, 'settings.json'), JSON.stringify({ gameDir: game }));
    const b = createBackend({ dataDir, uiDir: path.join(__dirname, '..', 'ui'), openPath: async () => {}, trash: async () => {}, startGame: async () => {}, fetchImpl: async () => { throw new Error('x'); } });
    assert.equal((await b.handle(new Request('http://e/api/world/icon?name=W'))).status, 200);
    assert.equal((await b.handle(new Request('http://e/api/world/icon?name=' + encodeURIComponent('../W')))).status, 404);
    assert.equal((await b.handle(new Request('http://e/api/world/icon?name=Nope'))).status, 404);
  } finally { await fsp.rm(dataDir, { recursive: true, force: true }); }
});

test('V14: если модель обещает действие без блока, лаунчер сам собирает карточку темы', async () => {
  for (const [text, key, value] of [['Открой настройки и поставь тему изумруд', 'accent', 'emerald'], ['Поменяй тему на лёд', 'accent', 'ice']]) {
    const { dataDir, b } = await mk(async url => { if (!/vireonix/.test(url)) throw new Error('offline'); return ok('Хорошо, открываю настройки и меняю тему.'); });
    try {
      const r = await chat(b, text), j = await r.json();
      assert.equal(r.status, 200);
      assert.ok(j.ui && j.ui.actions.some(a => a.type === 'panel' && a.panel === 'settings'), 'нет панели настроек');
      assert.ok(j.ui.actions.some(a => a.type === 'setting' && a.key === key && a.value === value), 'нет настройки ' + key);
    } finally { await fsp.rm(dataDir, { recursive: true, force: true }); }
  }
});

test('V14: счётчик лимита ИИ показывает запросы и время до сброса', async () => {
  let n = 0;
  const { dataDir, b } = await mk(async url => { if (!/vireonix/.test(url)) throw new Error('offline'); n++; return { ok: true, status: 200, headers: { get: h => ({ 'x-ratelimit-limit-requests': '50', 'x-ratelimit-remaining-requests': String(50 - n), 'x-ratelimit-reset-requests': '1800' })[h] ?? null }, json: async () => ({ usage: { total_tokens: 120 }, choices: [{ message: { content: 'Привет' } }] }) }; });
  try {
    await chat(b); await chat(b);
    const u = await (await b.handle(new Request('http://e/api/ai/usage'))).json();
    assert.equal(u.used, 2); assert.equal(u.tokens, 240); assert.equal(u.limit, 50); assert.equal(u.remaining, 48); assert.ok(u.resetIn > 1700 && u.resetIn <= 1800);
  } finally { await fsp.rm(dataDir, { recursive: true, force: true }); }
});

test('V14: при 429 показывается, через сколько сбросится лимит', async () => {
  const { dataDir, b } = await mk(async url => { if (!/vireonix/.test(url)) throw new Error('offline'); return { ok: false, status: 429, headers: { get: h => (h === 'retry-after' ? '600' : null) }, json: async () => ({ error: { message: 'rate limit' } }) }; });
  try { const r = await chat(b); assert.notEqual(r.status, 200); assert.match(JSON.stringify(await r.json()), /через примерно 10 мин|примерно через 10 мин/); } finally { await fsp.rm(dataDir, { recursive: true, force: true }); }
});

test('V14: Ember знает, сколько лимита потрачено', async () => {
  let sys = '';
  const { dataDir, b } = await mk(async (url, o) => { if (!/vireonix/.test(url)) throw new Error('offline'); sys = JSON.parse(o.body).messages[0].content; return ok('Ок'); });
  try { await chat(b); await chat(b, 'Сколько у меня потрачено лимита?'); assert.match(sys, /ЛИМИТ ИИ ИГРОКА/); assert.match(sys, /запросов за последний час 1/); } finally { await fsp.rm(dataDir, { recursive: true, force: true }); }
});
