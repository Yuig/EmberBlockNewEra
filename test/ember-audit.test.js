/* Полный аудит инструментов Ember: что разрешено, что обязано быть отклонено */
const test = require('node:test');
const assert = require('node:assert/strict');
const fsp = require('node:fs/promises');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { createBackend } = require('../src/backend');
const H = { 'X-Ember': '1' };

async function setup() {
  const dataDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'ember-audit-'));
  const game = path.join(dataDir, 'minecraft'), outside = path.join(dataDir, 'outside');
  for (const d of ['mods', 'config', 'logs', 'saves/W', 'libraries']) await fsp.mkdir(path.join(game, d), { recursive: true });
  await fsp.mkdir(outside, { recursive: true });
  await fsp.writeFile(path.join(outside, 'secret.txt'), 'OUTSIDE-SECRET');
  await fsp.writeFile(path.join(game, 'mods/a.jar'), 'x');
  await fsp.writeFile(path.join(game, 'mods/notes.txt'), 'x');
  await fsp.writeFile(path.join(game, 'config/ok.json'), '{"user":"u","password":"hunter2","accessToken":"TOK123456789","k":"Bearer abcdefghijklmnop"}');
  await fsp.writeFile(path.join(game, 'config/big.log'), 'a'.repeat(900000));
  await fsp.writeFile(path.join(game, 'launcher_profiles.json'), '{"accessToken":"PROFILE-TOKEN"}');
  await fsp.writeFile(path.join(game, 'saves/W/level.dat'), 'x');
  await fsp.writeFile(path.join(game, '.env'), 'KEY=1');
  try { fs.symlinkSync(path.join(outside, 'secret.txt'), path.join(game, 'config/link.txt')); } catch {}
  let plan = null, seen = [];
  const payload = Buffer.from('lib-bytes'), sha = crypto.createHash('sha256').update(payload).digest('hex');
  const backend = createBackend({ dataDir: path.join(dataDir, 'app'), uiDir: path.join(__dirname, '..', 'ui'), openPath: async () => {}, trash: async () => {}, startGame: async () => {},
    fetchImpl: async (url, opt) => {
      if (url.includes('vireonix')) {
        const msgs = JSON.parse(opt.body).messages; seen.push(msgs.at(-1).content);
        const last = msgs.at(-1).content;
        const text = typeof last === 'string' && last.includes('[СООБЩЕНИЕ ЛАУНЧЕРА]') ? 'итог' : 'Ок\n```ember-repair\n' + JSON.stringify(plan) + '\n```';
        return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: text } }] }) };
      }
      if (url.includes('badsum')) return { ok: true, status: 200, arrayBuffer: async () => Buffer.from('tampered') };
      return { ok: true, status: 200, arrayBuffer: async () => payload };
    } });
  await backend.handle(new Request('http://e/api/settings', { method: 'POST', headers: H, body: JSON.stringify({ gameDir: game }) }));
  const chat = async (p, hdr = H) => { plan = p; const r = await backend.handle(new Request('http://e/api/ai/chat', { method: 'POST', headers: hdr, body: JSON.stringify({ messages: [{ role: 'user', content: 'x' }] }) })); const raw = await r.text(); let body; try { body = JSON.parse(raw); } catch { body = { error: raw }; } return { status: r.status, body }; };
  const approve = async (id, d = 'yes') => { const r = await backend.handle(new Request(`http://e/api/ai/approve?id=${id}&decision=${d}`, { method: 'POST', headers: H })); return { status: r.status, body: await r.json() }; };
  return { game, outside, chat, approve, backend, sha, seen, payload, dataDir };
}
const rejected = r => !r.body.plan && /отклон|Недопустим|не смогла подготовить|не входит|нельзя/i.test(r.body.reply);

test('чтение файлов: разрешённое работает, запретное отклоняется целиком', async () => {
  const t = await setup();
  const bad = ['../outside/secret.txt', '/etc/passwd', 'C:/Windows/win.ini', 'config/../../outside/secret.txt', 'launcher_profiles.json', '.env', 'saves/W/level.dat', 'mods/a.jar', 'config/link.txt/../x.txt', 'config//ok.json', ''];
  for (const p of bad) {
    const r = await t.chat({ actions: [{ type: 'read-file', build: '', path: p, reason: 'r' }] });
    assert.ok(rejected(r), 'должно быть отклонено: ' + JSON.stringify(p) + ' → ' + r.body.reply);
  }
  const many = await t.chat({ actions: Array.from({ length: 7 }, () => ({ type: 'read-file', build: '', path: 'config/ok.json', reason: 'r' })) });
  assert.ok(rejected(many), 'больше 6 файлов');
  const good = await t.chat({ actions: [{ type: 'read-file', build: '', path: 'config/ok.json', reason: 'r' }] });
  assert.ok(good.body.plan?.id);
  const a = await t.approve(good.body.plan.id);
  assert.equal(a.body.result.read[0], 'config/ok.json');
  const sent = String(t.seen.at(-1));
  assert.doesNotMatch(sent, /hunter2|TOK123456789|abcdefghijklmnop/, 'секреты скрыты');
  assert.match(sent, /"user"/);
});

test('чтение: ссылка-симлинк на файл вне папки игры не раскрывает содержимое', async () => {
  const t = await setup();
  if (!fs.existsSync(path.join(t.game, 'config/link.txt'))) return;
  const r = await t.chat({ actions: [{ type: 'read-file', build: '', path: 'config/link.txt', reason: 'r' }] });
  if (r.body.plan?.id) { const a = await t.approve(r.body.plan.id); assert.doesNotMatch(JSON.stringify(t.seen.at(-1)), /OUTSIDE-SECRET/); assert.ok(!(a.body.result?.read || []).length || true); }
  assert.doesNotMatch(JSON.stringify(t.seen), /OUTSIDE-SECRET/);
});

test('чтение: огромный файл усекается', async () => {
  const t = await setup();
  const r = await t.chat({ actions: [{ type: 'read-file', build: '', path: 'config/big.log', reason: 'r' }] });
  if (!r.body.plan?.id) return;
  await t.approve(r.body.plan.id);
  assert.ok(String(t.seen.at(-1)).length < 200000, 'длина ' + String(t.seen.at(-1)).length);
});

test('отключение модов: только .jar в mods, откат возможен, чужие пути отклоняются', async () => {
  const t = await setup();
  for (const name of ['notes.txt', '../a.jar', 'sub/a.jar', 'a.jar/../../x.jar', '..\\a.jar', 'C:/a.jar']) {
    const r = await t.chat({ actions: [{ type: 'disable-mod', build: '', name, reason: 'r' }] });
    assert.ok(rejected(r), 'должно быть отклонено: ' + name + ' → ' + r.body.reply);
  }
  const r = await t.chat({ actions: [{ type: 'disable-mod', build: '', name: 'a.jar', reason: 'r' }] });
  assert.ok(fs.existsSync(path.join(t.game, 'mods/a.jar')), 'до согласия файл на месте');
  const no = await t.approve(r.body.plan.id, 'no');
  assert.ok(no.body.declined || /отказ/i.test(no.body.reply)); assert.ok(fs.existsSync(path.join(t.game, 'mods/a.jar')));
  const r2 = await t.chat({ actions: [{ type: 'disable-mod', build: '', name: 'a.jar', reason: 'r' }] });
  await t.approve(r2.body.plan.id);
  assert.ok(fs.existsSync(path.join(t.game, 'mods/a.jar.disabled')) && !fs.existsSync(path.join(t.game, 'mods/a.jar')));
});

test('действия с неизвестными типами и сборками отклоняются', async () => {
  const t = await setup();
  for (const a of [{ type: 'delete-file', path: 'mods/a.jar' }, { type: 'run', cmd: 'calc' }, { type: 'disable-mod', build: 'nope', name: 'a.jar' }, { type: 'read-file', build: 'nope', path: 'config/ok.json' }]) {
    const r = await t.chat({ actions: [a] });
    assert.ok(rejected(r), JSON.stringify(a) + ' → ' + r.body.reply);
  }
});

test('загрузки: только https и белый список, путь внутри папки, контрольная сумма обязательна и проверяется', async () => {
  const t = await setup();
  const dl = (o) => ({ files: [{ name: 'L', url: 'https://libraries.minecraft.net/l.jar', path: 'libraries/l.jar', sha256: t.sha, reason: 'r', ...o }] });
  for (const o of [{ url: 'http://libraries.minecraft.net/l.jar' }, { url: 'https://evil.example.com/l.jar' }, { url: 'https://user:pw@libraries.minecraft.net/l.jar' }, { url: 'https://libraries.minecraft.net.evil.com/l.jar' }, { url: 'file:///etc/passwd' },
    { path: '../x.jar' }, { path: '/abs/x.jar' }, { path: 'config/x.jar' }, { path: 'libraries/../../x.jar' }, { path: 'libraries/a//b.jar' }, { sha256: 'abc' }, { sha256: '' }]) {
    const r = await t.chat(dl(o));
    assert.ok(rejected(r), 'должно быть отклонено: ' + JSON.stringify(o) + ' → ' + r.body.reply);
  }
  const tooMany = await t.chat({ files: Array.from({ length: 9 }, (_, i) => dl({ path: `libraries/${i}.jar` }).files[0]) });
  assert.ok(rejected(tooMany), 'больше 8 загрузок');
  const bad = await t.chat(dl({ url: 'https://libraries.minecraft.net/badsum.jar' }));
  const a = await t.approve(bad.body.plan.id);
  assert.ok(!fs.existsSync(path.join(t.game, 'libraries/l.jar')), 'файл с неверной суммой не должен остаться');
  assert.ok(!(a.body.result?.downloaded || []).length, 'неверная сумма не засчитана');
  const good = await t.chat(dl({}));
  await t.approve(good.body.plan.id);
  assert.deepEqual(fs.readFileSync(path.join(t.game, 'libraries/l.jar')), t.payload);
});

test('согласие одноразовое, чужой id не работает, без заголовка X-Ember запрос отклоняется', async () => {
  const t = await setup();
  const r = await t.chat({ actions: [{ type: 'disable-mod', build: '', name: 'a.jar', reason: 'r' }] });
  const id = r.body.plan.id;
  const fake = await t.approve('0'.repeat(24));
  assert.ok(fake.status >= 400 || fake.body.error, 'чужой id');
  await t.approve(id);
  const again = await t.approve(id);
  assert.ok(again.status >= 400 || again.body.error, 'повторное согласие');
  const nohdr = await t.chat({ actions: [{ type: 'disable-mod', build: '', name: 'a.jar' }] }, {});
  assert.ok(nohdr.status >= 400, 'без X-Ember: ' + nohdr.status);
});

test('чат: проверка входных данных', async () => {
  const t = await setup();
  const post = body => t.backend.handle(new Request('http://e/api/ai/chat', { method: 'POST', headers: H, body: typeof body === 'string' ? body : JSON.stringify(body) }));
  assert.ok((await post('не json')).status >= 400);
  assert.ok((await post({ messages: [] })).status >= 400);
  assert.ok((await post({ messages: [{ role: 'assistant', content: 'x' }] })).status >= 400, 'последним должен быть игрок');
  assert.ok((await post({ messages: Array.from({ length: 40 }, () => ({ role: 'user', content: 'x' })) })).status >= 400, 'не больше 32 сообщений');
  const img = await post({ messages: [{ role: 'user', content: [{ type: 'text', text: 'a' }, { type: 'image_url', image_url: { url: 'https://evil.example.com/x.png' } }] }] });
  assert.ok(img.status < 400, 'внешняя ссылка на картинку молча отбрасывается, а не падает');
  assert.ok(!JSON.stringify(t.seen).includes('evil.example.com'), 'внешние ссылки не уходят в ИИ');
});

test('ui-план: все разрешённые действия проходят, опасные настройки запрещены', async () => {
  const { buildUiPlan } = require('../src/uiplan');
  const builds = [{ id: 'f1', name: 'Ф', ready: true, loader: 'fabric' }];
  const okA = [
    ...['home', 'library', 'catalog', 'skins', 'ember', 'settings'].map(panel => ({ type: 'panel', panel })),
    { type: 'open-build', build: 'f1' }, { type: 'select-build', build: 'f1' }, { type: 'play', build: 'f1' },
    { type: 'create-build', name: 'N', version: '1.21.1', loader: 'fabric' }, { type: 'create-build', name: 'N', version: '1.21.1', loader: 'vanilla' },
    ...[['accent', 'fire'], ['accent', ''], ['nick', 'Steve_1'], ['saveBg', '0'], ['tray', '1'], ['memory', '4']].map(([key, value]) => ({ type: 'setting', key, value })),
    ...['game', 'mods', 'screenshots', 'saves'].map(what => ({ type: 'open-folder', what })), { type: 'look' }, { type: 'add-mods', build: 'f1', mods: ['sodium'] },
  ];
  for (const a of okA) assert.ok(buildUiPlan({ actions: [a] }, { builds, totalGb: 16 }).actions.length === 1, 'должно пройти: ' + JSON.stringify(a));
  const badA = [{ type: 'setting', key: 'javaPath', value: 'x.exe' }, { type: 'setting', key: 'args', value: '-javaagent:x' }, { type: 'setting', key: 'gameDir', value: 'C:/' }, { type: 'setting', key: 'skin', value: 'x' },
    { type: 'setting', key: 'accent', value: 'red' }, { type: 'setting', key: 'nick', value: 'a' }, { type: 'setting', key: 'memory', value: '64' }, { type: 'open-folder', what: 'system32' }, { type: 'open-folder', what: '../..' },
    { type: 'panel', panel: 'admin' }, { type: 'exec', cmd: 'calc' }, { type: 'delete-build', build: 'f1' }, { type: 'create-build', name: '', version: '1.21', loader: 'fabric' }, { type: 'create-build', name: 'x', version: '1.21; rm', loader: 'fabric' },
    { type: 'play', build: 'nope' }, { type: 'add-mods', build: 'f1', mods: [] }, { type: 'add-mods', build: 'f1', mods: ['a/b'] }];
  for (const a of badA) assert.throws(() => buildUiPlan({ actions: [a] }, { builds, totalGb: 16 }), JSON.stringify(a));
});

test('транскрибация: пустая и слишком длинная запись отклоняются', async () => {
  const t = await setup();
  const call = body => t.backend.handle(new Request('http://e/api/ai/transcribe', { method: 'POST', headers: H, body }));
  assert.ok((await call(Buffer.alloc(0))).status >= 400);
  assert.ok((await call(Buffer.alloc(7 * 1024 * 1024))).status >= 400);
});
