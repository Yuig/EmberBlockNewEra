const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path');
const { createBackend } = require('../src/backend');
test('после отказа 400 запрос повторяется короче', async () => {
  const sizes = [];
  const b = createBackend({ dataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'e-')), uiDir: '.', openPath: async () => {}, trash: async () => {}, aiRetryMs: 1,
    fetchImpl: async (url, o) => {
      if (!/chat\/completions/.test(url)) throw new Error('offline');
      sizes.push(o.body.length);
      const ok = sizes.length > 2;
      return { ok, status: ok ? 200 : 400, headers: { get: () => null }, json: async () => ok ? { choices: [{ message: { content: 'Привет' } }] } : { error: { message: 'rejected' } } };
    } });
  const r = await b.handle(new Request('http://ember.local/api/ai/chat', { method: 'POST', headers: { 'X-Ember': '1' }, body: JSON.stringify({ messages: [{ role: 'user', content: 'привет '.repeat(2000) }] }) }));
  assert.equal(r.status, 200);
  assert.equal(sizes.length, 3);
  assert.ok(sizes[2] < sizes[0]);
});
