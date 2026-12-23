const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), fsp = fs.promises, os = require('node:os'), path = require('node:path'), { execFileSync } = require('node:child_process');
const { createBackend } = require('../src/backend');
const png = fs.readFileSync(path.join(__dirname, '..', 'ui', 'assets', 'steve.png'));

/* jar = zip с текстурами игроков; в реальной игре девять скинов есть только в новых версиях (1.19.3+) */
function jar(gameDir, ver, names) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'eb-jar-')), tex = path.join(root, 'assets', 'minecraft', 'textures', 'entity');
  for (const n of names) { const d = path.join(tex, 'player', n === 'alex' ? 'slim' : 'wide'); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, n + '.png'), png); }
  const out = path.join(gameDir, 'versions', ver); fs.mkdirSync(out, { recursive: true });
  execFileSync('zip', ['-qr', path.join(out, ver + '.jar'), 'assets'], { cwd: root });
}
const NINE = ['steve', 'alex', 'ari', 'efe', 'kai', 'makena', 'noor', 'sunny', 'zuri'];

test('скины игры: девять скинов собираются со всех версий, старая 1.8.9 не прячет новые', async () => {
  const dataDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'eb-gs-')), gameDir = path.join(dataDir, 'mc');
  jar(gameDir, '1.8.9', ['steve', 'alex']); jar(gameDir, '1.21.4', NINE);
  await fsp.writeFile(path.join(dataDir, 'settings.json'), JSON.stringify({ gameDir }));
  const b = createBackend({ dataDir, uiDir: path.join(__dirname, '..', 'ui'), openPath: async () => {}, trash: async () => {}, fetchImpl: async () => { throw new Error('offline'); } });
  try {
    const list = await (await b.handle(new Request('http://ember.local/api/skins', { headers: { 'X-Ember': '1' } }))).json();
    const ids = list.map(s => s.id);
    for (const n of NINE.slice(2)) assert.ok(ids.includes('game:' + n), 'нет скина ' + n);
    assert.ok(ids.includes('std:steve') && ids.includes('std:alex'));
  } finally { await fsp.rm(dataDir, { recursive: true, force: true }); }
});
