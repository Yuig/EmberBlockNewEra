const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');
const { createDownloader } = require('../src/download');
const sha1 = b => crypto.createHash('sha1').update(b).digest('hex');

/* крошечная «Mojang»: версия без библиотек и ресурсов, чтобы проверить порядок шагов и Java */
function fake() {
  const client = Buffer.from('client-jar'), meta = Buffer.from(JSON.stringify({ downloads: { client: { url: 'https://piston-data.mojang.com/c.jar', sha1: sha1(client) } }, libraries: [], javaVersion: { majorVersion: 21 } }));
  const manifest = JSON.stringify({ latest: {}, versions: [{ id: '1.21.4', url: 'https://piston-meta.mojang.com/v.json', sha1: sha1(meta) }] });
  const fabricLoaders = JSON.stringify([{ loader: { stable: true, version: '0.16.9' } }]);
  const profile = JSON.stringify({ id: 'fabric-loader-0.16.9-1.21.4', libraries: [] });
  const routes = { 'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json': manifest, 'https://piston-meta.mojang.com/v.json': meta, 'https://piston-data.mojang.com/c.jar': client,
    'https://meta.fabricmc.net/v2/versions/loader/1.21.4': fabricLoaders, 'https://meta.fabricmc.net/v2/versions/loader/1.21.4/0.16.9/profile/json': profile };
  return async url => (routes[url] !== undefined ? { ok: true, arrayBuffer: async () => Buffer.from(routes[url]) } : { ok: false, status: 404 });
}

for (const loader of ['vanilla', 'fabric']) test(`скачивание ${loader}: Java готовится в конце самой загрузки, а не при запуске`, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eb-dl-')), stages = []; let asked = 0;
  const job = { stage: '', done: 0, total: 0, bytes: 0 };
  const watch = new Proxy(job, { set(t, k, v) { if (k === 'stage') stages.push(v); t[k] = v; return true; } });
  const r = await createDownloader(fake()).install(dir, '1.21.4', loader, watch, new AbortController().signal, { ensureJava: async meta => { asked = meta.javaVersion.majorVersion; } });
  assert.equal(asked, 21);
  assert.equal(stages.at(-1), 'Скачиваю Java');
  assert.equal(stages.includes('Устанавливаю Fabric'), loader === 'fabric');
  if (loader === 'fabric') assert.ok(stages.indexOf('Устанавливаю Fabric') < stages.indexOf('Скачиваю Java'));
  assert.equal(r.versionId, loader === 'fabric' ? 'fabric-loader-0.16.9-1.21.4' : '1.21.4');
});

test('скачивание: сбой загрузки Java не ломает сборку, а отмена прерывает', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eb-dl-')), job = { stage: '', done: 0, total: 0, bytes: 0 };
  const r = await createDownloader(fake()).install(dir, '1.21.4', 'vanilla', job, new AbortController().signal, { ensureJava: async () => { throw new Error('нет сети'); } });
  assert.equal(r.versionId, '1.21.4');
  const ac = new AbortController(); ac.abort();
  await assert.rejects(createDownloader(fake()).install(fs.mkdtempSync(path.join(os.tmpdir(), 'eb-dl-')), '1.21.4', 'vanilla', { ...job }, ac.signal, { ensureJava: async () => { throw new Error('x'); } }));
});
