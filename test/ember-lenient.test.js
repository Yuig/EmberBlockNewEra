const test = require('node:test');
const assert = require('node:assert/strict');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createBackend } = require('../src/backend');
const H = { 'X-Ember': '1' };
async function mk(replies) {
  const dataDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'emberblock-len-'));
  const game = path.join(dataDir, 'minecraft');
  await fsp.mkdir(path.join(game, 'mods'), { recursive: true });
  await fsp.writeFile(path.join(game, 'mods/bad.jar'), 'x');
  let n = 0;
  const b = createBackend({ dataDir: path.join(dataDir, 'app'), uiDir: path.join(__dirname, '..', 'ui'), openPath: async () => {}, trash: async () => {}, startGame: async () => {},
    fetchImpl: async () => ({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content: replies[Math.min(n++, replies.length - 1)] } }] }) }) });
  await b.handle(new Request('http://e/api/settings', { method: 'POST', headers: H, body: JSON.stringify({ gameDir: game }) }));
  const chat = () => b.handle(new Request('http://e/api/ai/chat', { method: 'POST', headers: H, body: JSON.stringify({ messages: [{ role: 'user', content: 'отключи bad' }] }) })).then(r => r.json());
  return { chat, count: () => n };
}
const P = '{"actions":[{"type":"disable-mod","build":"","name":"bad.jar","reason":"r"}]}';
test('json fence and unclosed fence still give a consent plan', async () => {
  for (const text of ['Отключу\n```json\n' + P + '\n```', 'Отключу\n```ember-repair\n' + P]) {
    const r = await (await mk([text])).chat();
    assert.ok(r.plan?.id, text);
    assert.doesNotMatch(r.reply, /```/);
  }
});
test('claim of success without a block: retries once and gets a plan', async () => {
  const t = await mk(['Готово, я отключила мод.', 'Сейчас подготовлю.\n```ember-repair\n' + P + '\n```']);
  const r = await t.chat();
  assert.ok(r.plan?.id); assert.equal(t.count(), 2);
});
test('claim persists: honest notice, no plan', async () => {
  const r = await (await mk(['Я отключила мод.'])).chat();
  assert.ok(!r.plan); assert.match(r.reply, /ничего не выполнял/);
});
