const test = require('node:test');
const assert = require('node:assert/strict');
const fsp = require('node:fs/promises');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { createBackend } = require('../src/backend');
const { buildUiPlan } = require('../src/uiplan');
const { analyze } = require('../src/perf');
const H = { 'X-Ember': '1' };

test('uiplan: add-mods и memory проходят проверку, лишнее отклоняется', () => {
  const builds = [{ id: 'f1', name: 'Фабрик', ready: true, loader: 'fabric' }, { id: 'v1', name: 'Ваниль', ready: true, loader: 'vanilla' }];
  const p = buildUiPlan({ actions: [{ type: 'add-mods', build: 'f1', mods: ['sodium', 'lithium', 'sodium'] }, { type: 'setting', key: 'memory', value: '4' }] }, { builds, totalGb: 16 });
  assert.deepEqual(p.actions[0].mods, ['sodium', 'lithium']); assert.ok(p.actions[0].risky);
  assert.throws(() => buildUiPlan({ actions: [{ type: 'add-mods', build: 'v1', mods: ['sodium'] }] }, { builds }));
  assert.throws(() => buildUiPlan({ actions: [{ type: 'add-mods', build: 'f1', mods: ['../x'] }] }, { builds }));
  assert.throws(() => buildUiPlan({ actions: [{ type: 'add-mods', build: 'f1', mods: Array.from({ length: 9 }, (_, i) => 'mod' + i) }] }, { builds }));
  assert.throws(() => buildUiPlan({ actions: [{ type: 'setting', key: 'memory', value: '15' }] }, { builds, totalGb: 8 }));
});

test('perf: находит нехватку памяти, провалы и подозрительный мод', () => {
  const lines = ['[10:00:00] [main/INFO]: Loading 90 mods:', '\t- badmod 1.0', ...Array(6).fill('[10:00:06] [main/ERROR]: badmod Exception'),
    '[10:01:30] [Render thread/INFO]: Created: 1024x512x4 minecraft:textures/atlas/blocks.png',
    ...Array(3).fill("[10:02:00] [Server thread/WARN]: Can't keep up! Is the server overloaded? Running 4000ms or 80 ticks behind"), '[10:02:01] [x/ERROR]: java.lang.OutOfMemoryError: Java heap space'];
  const r = analyze({ text: lines.join('\n'), memoryGb: 2, totalGb: 16 });
  assert.equal(r.loadSeconds, 90); assert.equal(r.lagSpikes, 3); assert.ok(r.oom);
  assert.equal(r.suspects[0].name, 'badmod'); assert.equal(r.advice.find(a => a.id === 'oom').memory, 4);
});

test('Ember: поиск Modrinth, проверка совместимости и карточка add-mods', async () => {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'ember-mods-'));
  fs.writeFileSync(path.join(dir, 'builds.json'), JSON.stringify({ selected: 'f1', builds: [{ id: 'f1', name: 'Фабрик', version: '1.21.1', loader: 'fabric', ready: true, versionId: 'x' }] }));
  const aiCalls = []; let step = 0;
  const backend = createBackend({ dataDir: dir, uiDir: path.join(__dirname, '..', 'ui'), openPath: async () => {}, trash: async () => {}, startGame: async () => {},
    fetchImpl: async (url, opt) => {
      if (url.includes('vireonix')) {
        const msgs = JSON.parse(opt.body).messages; aiCalls.push(msgs.at(-1).content);
        const text = step++ === 0 ? 'Поищу.\n```ember-search\n{"build":"f1","queries":["optimization"]}\n```'
          : 'Нашла! Sodium ускорит игру.\n```ember-ui\n{"actions":[{"type":"add-mods","build":"f1","mods":["sodium","nomodforyou"],"reason":"оптимизация"}]}\n```';
        return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: text } }] }) };
      }
      const j = o => ({ ok: true, status: 200, json: async () => o });
      if (url.includes('/search?')) return j({ total_hits: 1, hits: [{ project_id: 'P1', slug: 'sodium', title: 'Sodium', description: 'Рендер', downloads: 99, categories: ['optimization'] }] });
      if (url.includes('/project/P1/version')) return j([{ id: 'v1', version_number: '0.6', version_type: 'release', files: [], dependencies: [] }]);
      if (url.includes('/project/sodium')) return j({ id: 'P1', slug: 'sodium', title: 'Sodium', project_type: 'mod' });
      if (url.includes('/project/P2/version')) return j([]);
      if (url.includes('/project/nomodforyou')) return j({ id: 'P2', slug: 'nomodforyou', title: 'Nope', project_type: 'mod' });
      throw new Error('unexpected ' + url);
    } });
  const r = await (await backend.handle(new Request('http://e/api/ai/chat', { method: 'POST', headers: H, body: JSON.stringify({ messages: [{ role: 'user', content: 'хочу оптимизацию' }] }) }))).json();
  assert.match(aiCalls[1], /sodium \| Sodium/);
  assert.ok(r.ui, r.reply);
  const a = r.ui.actions[0];
  assert.equal(a.type, 'add-mods'); assert.deepEqual(a.mods, ['sodium']);
  assert.match(a.label, /Sodium/); assert.match(r.reply, /nomodforyou: нет версии/);
});
