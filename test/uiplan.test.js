const test = require('node:test');
const assert = require('node:assert/strict');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { buildUiPlan } = require('../src/uiplan');
const { createBackend } = require('../src/backend');

const builds = [{ id: 'aaa', name: 'Выживание', ready: true }, { id: 'bbb', name: 'Новая', ready: false }];

test('допустимые действия получают понятные подписи', () => {
  const p = buildUiPlan({ actions: [{ type: 'panel', panel: 'library' }, { type: 'play', build: 'aaa' }, { type: 'setting', key: 'accent', value: 'fire' }, { type: 'look' }] }, { builds });
  assert.equal(p.actions[0].label, 'Открыть раздел «Библиотека»');
  assert.match(p.actions[1].label, /Запустить Minecraft: «Выживание»/);
  assert.match(p.actions[2].label, /Огонь/);
  assert.equal(p.actions[3].type, 'look');
});

test('белый список: неизвестное, чужие настройки и неготовые сборки отклоняются', () => {
  const bad = a => assert.throws(() => buildUiPlan({ actions: [a] }, { builds }));
  bad({ type: 'delete-build', build: 'aaa' });
  bad({ type: 'panel', panel: 'admin' });
  bad({ type: 'play', build: 'zzz' });
  bad({ type: 'play', build: 'bbb' });
  bad({ type: 'setting', key: 'javaPath', value: 'C:/evil.exe' });
  bad({ type: 'setting', key: 'args', value: '-Dx' });
  bad({ type: 'setting', key: 'nick', value: 'a b' });
  bad({ type: 'open-folder', what: 'system32' });
  bad({ type: 'create-build', name: 'x', version: '1.21', loader: 'forge' });
  assert.throws(() => buildUiPlan({ actions: Array(7).fill({ type: 'look' }) }, { builds }));
  assert.throws(() => buildUiPlan({ actions: [] }, { builds }));
});

test('ai/chat возвращает ui-план, прячет блок из ответа и передаёт экран и голос ИИ', async () => {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'ember-ui-'));
  let system = '';
  try {
    const backend = createBackend({ dataDir: dir, uiDir: path.join(__dirname, '..', 'ui'), openPath: async () => {}, trash: async () => {}, startGame: async () => {},
      fetchImpl: async (url, opt) => {
        system = JSON.parse(opt.body).messages[0].content;
        const text = 'Конечно, открываю!\n```ember-ui\n{"actions":[{"type":"panel","panel":"settings","reason":"вы просили"},{"type":"hack"}]}\n```';
        const ok = text.replace(',{"type":"hack"}', '');
        return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: ok } }] }) };
      } });
    const r = await (await backend.handle(new Request('http://e/api/ai/chat', { method: 'POST', headers: { 'X-Ember': '1' },
      body: JSON.stringify({ messages: [{ role: 'user', content: 'открой настройки' }], voice: true, screen: 'Раздел: Главная; accessToken=SECRET123' }) }))).json();
    assert.equal(r.reply, 'Конечно, открываю!');
    assert.equal(r.ui.actions[0].panel, 'settings');
    assert.match(system, /РЕЖИМ ГОЛОСА/);
    assert.match(system, /Раздел: Главная/);
    assert.doesNotMatch(system, /SECRET123/);
  } finally { await fsp.rm(dir, { recursive: true, force: true }); }
});

test('запасное распознавание речи отдаёт текст сервиса и не принимает пустую запись', async () => {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'ember-stt-'));
  try {
    let hit = '';
    const backend = createBackend({ dataDir: dir, uiDir: path.join(__dirname, '..', 'ui'), openPath: async () => {}, trash: async () => {}, startGame: async () => {},
      fetchImpl: async url => { hit = url; return { ok: true, status: 200, json: async () => ({ text: ' открой мою сборку ' }) }; } });
    const post = body => backend.handle(new Request('http://e/api/ai/transcribe', { method: 'POST', headers: { 'X-Ember': '1' }, body }));
    const r = await (await post(Buffer.from('abc'))).json();
    assert.equal(r.text, 'открой мою сборку');
    assert.match(hit, /audio\/transcriptions/);
    assert.equal((await post(Buffer.alloc(0))).status, 400);
  } finally { await fsp.rm(dir, { recursive: true, force: true }); }
});
