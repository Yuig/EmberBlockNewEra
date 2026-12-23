const test = require('node:test');
const assert = require('node:assert/strict');
const fsp = require('node:fs/promises');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createBackend } = require('../src/backend');
const { buildUiPlan } = require('../src/uiplan');
const H = { 'X-Ember': '1' };

async function mk(aiReplies, extra = {}) {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'ember-v13-'));
  fs.writeFileSync(path.join(dir, 'builds.json'), JSON.stringify({ selected: 'f1', builds: [{ id: 'f1', name: 'Фабрик', version: '1.21.1', loader: 'fabric', ready: true, versionId: 'x', icon: { bg: 1, fig: 'ember' },
    content: { 'mods/sodium.jar': { project: 'P1', title: 'Sodium' }, 'mods/old.jar': { project: 'P2', title: 'OldMod' } } }] }));
  await fsp.mkdir(path.join(dir, 'instances', 'f1', 'mods'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'instances/f1/mods/sodium.jar'), 'x'); fs.writeFileSync(path.join(dir, 'instances/f1/mods/old.jar'), 'x');
  const ai = []; let n = 0;
  const b = createBackend({ dataDir: dir, uiDir: path.join(__dirname, '..', 'ui'), openPath: async () => {}, trash: async () => {}, startGame: async () => {},
    fetchImpl: async (url, opt) => {
      const j = o => ({ ok: true, status: 200, json: async () => o });
      if (url.includes('vireonix')) { const m = JSON.parse(opt.body); ai.push({ sys: m.messages[0].content, last: m.messages.at(-1).content }); return j({ choices: [{ message: { content: aiReplies[Math.min(n++, aiReplies.length - 1)] } }] }); }
      if (url.includes('/project/P1/version')) return j([{ id: 'v', version_number: '1', version_type: 'release', files: [], dependencies: [] }]);
      if (url.includes('/project/P2/version')) return j([]);
      if (url.includes('api.github.com')) return j({ tag_name: 'v0.9.0', html_url: 'https://github.com/o/r/releases/tag/v0.9.0', body: 'новое' });
      if (url.includes('open-meteo')) return j({ current: { weather_code: 73, cloud_cover: 90 } });
      if (extra.fetch) return extra.fetch(url);
      throw new Error('net ' + url);
    } });
  return { b, ai, get: async (p, o = {}) => (await b.handle(new Request('http://e/api/' + p, { headers: H, ...o }))).json(), post: (p, body) => b.handle(new Request('http://e/api/' + p, { method: 'POST', headers: H, body: body && JSON.stringify(body) })).then(r => r.json()) };
}

test('ember-upgrade: лаунчер проверяет моды и возвращает отчёт Ember, затем migrate-build попадает в карточку', async () => {
  const t = await mk(['Проверю.\n```ember-upgrade\n{"build":"f1","version":"1.21.4"}\n```', 'Sodium переедет, OldMod нет.\n```ember-ui\n{"actions":[{"type":"migrate-build","build":"f1","version":"1.21.4"}]}\n```']);
  const r = await t.post('ai/chat', { messages: [{ role: 'user', content: 'перенеси на 1.21.4' }] });
  assert.match(String(t.ai[1].last), /Sodium/); assert.match(String(t.ai[1].last), /OldMod — нет версии/);
  assert.equal(r.ui.actions[0].type, 'migrate-build'); assert.match(r.ui.actions[0].label, /1\.21\.4/);
});
test('гид и лаги: в подсказку Ember попадают моды сборки, ПК и итоги', async () => {
  const t = await mk(['Привет']);
  await t.post('ai/chat', { messages: [{ role: 'user', content: 'расскажи про сборку' }] });
  assert.match(t.ai[0].sys, /МОДЫ ВЫБРАННОЙ СБОРКИ «Фабрик» \(2\): (OldMod, Sodium|Sodium, OldMod)/);
});
test('uiplan: migrate-build проверяется', () => {
  const builds = [{ id: 'f1', name: 'Ф', ready: true, loader: 'fabric' }, { id: 'v1', name: 'В', ready: true, loader: 'vanilla' }];
  assert.equal(buildUiPlan({ actions: [{ type: 'migrate-build', build: 'f1', version: '1.21.4' }] }, { builds }).actions[0].risky, true);
  assert.throws(() => buildUiPlan({ actions: [{ type: 'migrate-build', build: 'v1', version: '1.21.4' }] }, { builds }));
  assert.throws(() => buildUiPlan({ actions: [{ type: 'migrate-build', build: 'f1', version: '1.21; x' }] }, { builds }));
});
test('обновления: репозиторий по умолчанию из package.json, свой можно задать в настройках', async () => {
  const t = await mk(['x']);
  assert.equal((await t.get('update')).repo, 'Yuig/EmberBlockNewEra');
  await t.post('settings', { updateRepo: 'owner/repo' });
  const u = await t.get('update'); assert.equal(u.latest, '0.9.0'); assert.equal(u.newer, true);
});
test('погода: включена по умолчанию — снег по коду 73; выключена — ничего не просим; координаты проверяются', async () => {
  const t = await mk(['x']);
  assert.equal((await t.get('settings')).settings.weather, '1'); // при первом запуске включена
  assert.equal((await t.get('weather?lat=55&lon=82.9')).kind, 'snow');
  await t.post('settings', { weather: '' });
  assert.equal((await t.get('weather?lat=55&lon=82')).kind, '');
  await t.post('settings', { weather: '1' });
  assert.equal((await t.get('weather?lat=55&lon=82.9')).kind, 'snow');
  const bad = await t.b.handle(new Request('http://e/api/weather?lat=999&lon=1', { headers: H })); assert.ok(bad.status >= 400);
});
