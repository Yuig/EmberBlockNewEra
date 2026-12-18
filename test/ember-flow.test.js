const test = require('node:test');
const assert = require('node:assert/strict');
const fsp = require('node:fs/promises');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { createBackend } = require('../src/backend');

const H = { 'X-Ember': '1' };
async function setup(planFor) {
  const dataDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'emberblock-flow-'));
  const game = path.join(dataDir, 'minecraft');
  await fsp.mkdir(path.join(game, 'mods'), { recursive: true });
  await fsp.mkdir(path.join(game, 'config'), { recursive: true });
  await fsp.mkdir(path.join(game, 'saves/W'), { recursive: true });
  await fsp.writeFile(path.join(game, 'mods/bad.jar'), 'x');
  await fsp.writeFile(path.join(game, 'config/a.json'), '{"accessToken":"TOPSECRET","q":1}');
  await fsp.writeFile(path.join(game, 'saves/W/notes.txt'), 'world data');
  const payload = Buffer.from('lib'), sha = crypto.createHash('sha256').update(payload).digest('hex');
  const calls = [];
  const backend = createBackend({ dataDir: path.join(dataDir, 'app'), uiDir: path.join(__dirname, '..', 'ui'), openPath: async () => {}, trash: async () => {}, startGame: async () => {},
    fetchImpl: async (url, opt) => {
      if (url.includes('vireonix')) {
        const last = JSON.parse(opt.body).messages.at(-1).content; calls.push(last);
        const text = typeof last === 'string' && last.includes('[СООБЩЕНИЕ ЛАУНЧЕРА]') ? 'Разбор готов' : 'Нужно\n```ember-repair\n' + JSON.stringify(planFor(sha)) + '\n```';
        return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: text } }] }) };
      }
      return { ok: true, status: 200, arrayBuffer: async () => payload };
    } });
  await backend.handle(new Request('http://e/api/settings', { method: 'POST', headers: H, body: JSON.stringify({ gameDir: game }) }));
  const chat = () => backend.handle(new Request('http://e/api/ai/chat', { method: 'POST', headers: H, body: JSON.stringify({ messages: [{ role: 'user', content: 'помоги' }] }) }));
  const approve = (id, d) => backend.handle(new Request(`http://e/api/ai/approve?id=${id}&decision=${d}`, { method: 'POST', headers: H }));
  return { dataDir, game, calls, chat, approve, payload };
}
const plan = sha => ({ actions: [{ type: 'read-file', build: '', path: 'config/a.json', reason: 'r' }, { type: 'disable-mod', build: '', name: 'bad.jar', reason: 'r' }], files: [{ name: 'Lib', url: 'https://libraries.minecraft.net/l.jar', path: 'libraries/l.jar', sha256: sha, reason: 'r' }] });

test('in-app consent: nothing happens until approve, then download, disable and read work and the AI gets the file', async () => {
  const t = await setup(plan);
  try {
    const r = await (await t.chat()).json();
    assert.ok(r.plan?.id && r.plan.reads.length === 1 && r.plan.disables.length === 1 && r.plan.downloads.length === 1);
    assert.ok(fs.existsSync(path.join(t.game, 'mods/bad.jar')) && !fs.existsSync(path.join(t.game, 'libraries/l.jar')));
    const a = await (await t.approve(r.plan.id, 'yes')).json();
    assert.equal(a.result.read[0], 'config/a.json');
    assert.ok(fs.existsSync(path.join(t.game, 'mods/bad.jar.disabled')));
    assert.deepEqual(fs.readFileSync(path.join(t.game, 'libraries/l.jar')), t.payload);
    assert.equal(a.followup, 'Разбор готов');
    const sent = t.calls.at(-1);
    assert.match(sent, /"q":1/); assert.doesNotMatch(sent, /TOPSECRET/);
    assert.equal((await t.approve(r.plan.id, 'yes')).status, 400, 'plan is single-use');
  } finally { await fsp.rm(t.dataDir, { recursive: true, force: true }); }
});

test('in-app consent: decline changes nothing', async () => {
  const t = await setup(plan);
  try {
    const r = await (await t.chat()).json();
    const a = await (await t.approve(r.plan.id, 'no')).json();
    assert.equal(a.declined, true);
    assert.ok(fs.existsSync(path.join(t.game, 'mods/bad.jar')) && !fs.existsSync(path.join(t.game, 'libraries')));
    assert.equal(t.calls.length, 1);
  } finally { await fsp.rm(t.dataDir, { recursive: true, force: true }); }
});

test('read-file refuses worlds, accounts, traversal and non-text files', async () => {
  for (const p of ['saves/W/notes.txt', 'launcher_profiles.json', '../secret.txt', 'mods/bad.jar', '/etc/passwd', 'config/my_token.json']) {
    const t = await setup(() => ({ actions: [{ type: 'read-file', build: '', path: p, reason: 'r' }] }));
    try { const res = await t.chat(); const j = await res.json(); assert.equal(j.plan, undefined, p); assert.match(j.reply, /не смогла подготовить/, p); } finally { await fsp.rm(t.dataDir, { recursive: true, force: true }); }
  }
});

test('unknown build ids no longer break the chat; "main" resolves to the main folder', async () => {
  let t = await setup(() => ({ actions: [{ type: 'disable-mod', build: 'main', name: 'bad.jar', reason: 'r' }] }));
  try { const j = await (await t.chat()).json(); assert.ok(j.plan?.id); assert.equal(j.plan.disables[0].build, ''); } finally { await fsp.rm(t.dataDir, { recursive: true, force: true }); }
  t = await setup(() => ({ actions: [{ type: 'disable-mod', build: 'нет-такой', name: 'bad.jar', reason: 'r' }] }));
  try { const res = await t.chat(); assert.equal(res.status, 200); const j = await res.json(); assert.equal(j.plan, undefined); assert.match(j.reply, /неизвестная сборка/); } finally { await fsp.rm(t.dataDir, { recursive: true, force: true }); }
});
