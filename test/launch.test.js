const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { buildArgs, prepareNatives, offlineAccount, findJava } = require('../src/launch');
const { createBackend } = require('../src/backend');
const { skinInfo } = require('../src/files');
const { execFileSync } = require('node:child_process');

test('buildArgs creates a valid classpath and substitutes launch placeholders', async () => {
  const root = await fsp.mkdtemp(path.join(os.tmpdir(), 'emberblock-launch-test-'));
  try {
    const vdir = path.join(root, 'versions', '1.20.1');
    const ldir = path.join(root, 'libraries', 'org', 'example', 'test', '1.0');
    await fsp.mkdir(vdir, { recursive: true });
    await fsp.mkdir(ldir, { recursive: true });
    await fsp.writeFile(path.join(vdir, '1.20.1.jar'), 'test');
    await fsp.writeFile(path.join(ldir, 'test-1.0.jar'), 'test');
    await fsp.writeFile(path.join(vdir, '1.20.1.json'), JSON.stringify({
      id: '1.20.1', type: 'release', mainClass: 'net.minecraft.client.main.Main',
      javaVersion: { majorVersion: 17 }, assetIndex: { id: '5' },
      libraries: [{ name: 'org.example:test:1.0', downloads: { artifact: { path: 'org/example/test/1.0/test-1.0.jar' } } }],
      arguments: { jvm: ['-Duser.name=${auth_player_name}', '-Duser.type=${user_type}', '-Djava.library.path=${natives_directory}', '-cp', '${classpath}'], game: ['--username', '${auth_player_name}', '--gameDir', '${game_directory}'] }
    }));
    const result = buildArgs({ root, versionId: '1.20.1', gameDir: path.join(root, 'instance'), account: offlineAccount('Player') });
    assert.equal(result.java, 17);
    assert.ok(result.args.includes('net.minecraft.client.main.Main'));
    assert.ok(result.args.includes('Player'));
    assert.ok(result.args.some(x => x.includes('legacy'))); // offline auth mode
    assert.ok(result.args.some(x => x.includes('test-1.0.jar')));
    const customSkin = buildArgs({ root, versionId: '1.20.1', gameDir: path.join(root, 'instance'),
      account: offlineAccount('Player'), skinAgentPath: path.join(__dirname, '..', 'src', 'skin-agent.jar'),
      skinUrl: 'http://127.0.0.1:4567/skin.png', skinUuid: offlineAccount('Player').uuid });
    assert.ok(customSkin.args.includes('--add-exports=java.base/jdk.internal.org.objectweb.asm=ALL-UNNAMED'));
    assert.ok(customSkin.args.some(x => x.startsWith('-Demberblock.skin.url=')));
    assert.ok(customSkin.args.some(x => x.startsWith('-Demberblock.skin.uuid=')));
    assert.ok(customSkin.args.some(x => x.startsWith('-javaagent:')));
  } finally { await fsp.rm(root, { recursive: true, force: true }); }
});

test('prepareNatives extracts native files and excludes META-INF', async () => {
  const root = await fsp.mkdtemp(path.join(os.tmpdir(), 'emberblock-native-test-'));
  try {
    const versionDir = path.join(root, 'versions', '1.20.1');
    const libDir = path.join(root, 'libraries', 'org', 'example', 'native', '1.0');
    const source = path.join(root, 'source');
    await fsp.mkdir(versionDir, { recursive: true });
    await fsp.mkdir(path.join(source, 'META-INF'), { recursive: true });
    await fsp.mkdir(libDir, { recursive: true });
    await fsp.writeFile(path.join(source, 'example-native.dll'), 'native-binary-test');
    await fsp.writeFile(path.join(source, 'META-INF', 'MANIFEST.MF'), 'manifest');
    const osName = process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'osx' : 'linux';
    const nativeKey = `natives-${osName}-${process.arch === 'ia32' ? '32' : '64'}`;
    const jar = path.join(libDir, `native-1.0-${nativeKey}.jar`);
    execFileSync('tar', ['-cf', jar, '-C', source, '.']);
    await fsp.writeFile(path.join(versionDir, '1.20.1.json'), JSON.stringify({
      id: '1.20.1', libraries: [{ name: 'org.example:native:1.0', natives: { [osName]: `natives-${osName}-${process.arch === 'ia32' ? '32' : '64'}` }, downloads: { classifiers: { [nativeKey]: { path: `org/example/native/1.0/native-1.0-${nativeKey}.jar` } } } }]
    }));
    // Use the platform classifier placeholder exactly as Mojang metadata supplies it.
    const jsonPath = path.join(versionDir, '1.20.1.json');
    const data = JSON.parse(await fsp.readFile(jsonPath, 'utf8'));
    data.libraries[0].natives[osName] = `natives-${osName}-${process.arch === 'ia32' ? '32' : '64'}`;
    data.libraries[0].downloads.classifiers = { [nativeKey]: { path: `org/example/native/1.0/native-1.0-${nativeKey}.jar` } };
    await fsp.writeFile(jsonPath, JSON.stringify(data));
    const natives = await prepareNatives(root, '1.20.1');
    assert.equal(await fsp.readFile(path.join(natives, 'example-native.dll'), 'utf8'), 'native-binary-test');
    await assert.rejects(fsp.access(path.join(natives, 'META-INF', 'MANIFEST.MF')));
  } finally { await fsp.rm(root, { recursive: true, force: true }); }
});


test('offlineAccount creates a stable offline UUID and rejects invalid nicknames', () => {
  const a = offlineAccount('Player_123');
  const b = offlineAccount('Player_123');
  assert.equal(a.username, 'Player_123');
  assert.equal(a.accessToken, '0');
  assert.equal(a.offline, true);
  assert.match(a.uuid, /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/);
  assert.equal(a.uuid, b.uuid);
  assert.throws(() => offlineAccount('Кирилл'), /3 до 16 латинских/);
  assert.throws(() => offlineAccount('ab'), /3 до 16 латинских/);
});


test('backend uses one offline nickname, keeps the skins endpoint, and removes only Doctor and slime house APIs', async () => {
  const dataDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'emberblock-backend-test-'));
  try {
    const backend = createBackend({
      dataDir, uiDir: path.join(__dirname, '..', 'ui'),
      openPath: async () => {}, trash: async () => {}, startGame: async () => {},
      fetchImpl: async () => { throw new Error('unexpected network request'); }
    });
    const save = await backend.handle(new Request('http://ember.local/api/settings', {
      method: 'POST', headers: { 'X-Ember': '1' }, body: JSON.stringify({ nick: 'Player_123', gameNick: 'OldSecondNick', launchPath: 'C:/old/launcher.exe', clientId: 'old-client' })
    }));
    assert.equal(save.status, 200);
    const saved = await save.json();
    assert.equal(saved.settings.nick, 'Player_123');
    assert.equal(Object.hasOwn(saved.settings, 'gameNick'), false);
    assert.equal(Object.hasOwn(saved.settings, 'launchPath'), false);
    assert.equal(Object.hasOwn(saved.settings, 'clientId'), false);
    const removedCrashFolder = await backend.handle(new Request('http://ember.local/api/open?what=crashes', { method: 'POST', headers: { 'X-Ember': '1' } }));
    assert.equal(removedCrashFolder.status, 400);
    const skins = await backend.handle(new Request('http://ember.local/api/skins'));
    assert.equal(skins.status, 200);
    const skinList = await skins.json();
    assert.ok(skinList.some(x => x.id === 'std:steve' && x.name === 'Steve'));
    assert.ok(skinList.some(x => x.id === 'std:alex' && x.name === 'Alex'));
    assert.ok(!skinList.some(x => x.id === 'std:kirill' || x.name.includes('Кирилл')));
    assert.ok(!skinList.some(x => x.name === 'Мой скин'));
    const kirillSkinPath = path.join(__dirname, '..', 'ui', 'assets', 'kirill.png');
    const skinAsset = await backend.handle(new Request('http://ember.local/assets/kirill.png'));
    assert.equal(skinAsset.status, 200);
    assert.match(skinAsset.headers.get('content-type'), /image\/png/);
    const saveSkin = await backend.handle(new Request('http://ember.local/api/settings', {
      method: 'POST', headers: { 'X-Ember': '1' }, body: JSON.stringify({ skin: 'std:kirill' })
    }));
    assert.equal(saveSkin.status, 200);
    assert.equal((await saveSkin.json()).settings.skin, 'std:steve');
    for (const route of ['doctor', 'home', 'account']) {
      const response = await backend.handle(new Request('http://ember.local/api/' + route));
      assert.equal(response.status, 404, route + ' route should be removed');
    }
  } finally { await fsp.rm(dataDir, { recursive: true, force: true }); }
});


test('findJava locates Mojang runtime layout below runtime/component/revision/platform/bin', async () => {
  const root = await fsp.mkdtemp(path.join(os.tmpdir(), 'emberblock-java-test-'));
  try {
    const java = path.join(root, 'runtime', 'java-runtime-delta', 'revision-123', process.platform === 'win32' ? 'windows-x64' : process.platform === 'darwin' ? 'mac-os' : 'linux', 'bin', process.platform === 'win32' ? 'java.exe' : 'java');
    await fsp.mkdir(path.dirname(java), { recursive: true });
    await fsp.writeFile(java, 'fake-java');
    const found = await findJava(root, 21, '', async candidate => candidate === java ? 21 : 0);
    assert.equal(found, java);
  } finally { await fsp.rm(root, { recursive: true, force: true }); }
});


test('requiredJava uses version metadata and Minecraft generation fallback', () => {
  const { requiredJava } = require('../src/launch');
  assert.equal(requiredJava({ javaVersion: { majorVersion: 25 } }, '26.3'), 25);
  assert.equal(requiredJava({}, '26.3'), 25);
  assert.equal(requiredJava({}, '1.20.1'), 17);
  assert.equal(requiredJava({}, '1.20.5'), 21);
  assert.equal(requiredJava({}, '1.21.4'), 21);
  assert.equal(requiredJava({}, '1.18.2'), 17);
  assert.equal(requiredJava({}, '1.17.1'), 16);
  assert.equal(requiredJava({}, '1.16.5'), 8);
});

test('findJava downloads managed JRE when no compatible runtime exists', async () => {
  const root = await fsp.mkdtemp(path.join(os.tmpdir(), 'emberblock-java-download-test-'));
  try {
    const downloaded = path.join(root, 'runtimes', 'java', process.platform === 'win32' ? 'java.exe' : 'java');
    await fsp.mkdir(path.dirname(downloaded), { recursive: true });
    await fsp.writeFile(downloaded, 'mock');
    let requested = 0;
    const found = await findJava(root, 25, '', async candidate => candidate === downloaded ? 25 : 0, {
      runtimeDir: path.join(root, 'runtimes'),
      downloadRuntime: async (major, dir) => { requested = major; return downloaded; }
    });
    assert.equal(requested, 25);
    assert.equal(found, downloaded);
  } finally { await fsp.rm(root, { recursive: true, force: true }); }
});

test('buildArgs supports legacy minecraftArguments manifests too', async () => {
  const root = await fsp.mkdtemp(path.join(os.tmpdir(), 'emberblock-legacy-launch-test-'));
  try {
    const vdir = path.join(root, 'versions', '1.12.2');
    const ldir = path.join(root, 'libraries', 'org', 'legacy', 'example', '1.0');
    await fsp.mkdir(vdir, { recursive: true });
    await fsp.mkdir(ldir, { recursive: true });
    await fsp.writeFile(path.join(vdir, '1.12.2.jar'), 'test');
    await fsp.writeFile(path.join(ldir, 'example-1.0.jar'), 'test');
    await fsp.writeFile(path.join(vdir, '1.12.2.json'), JSON.stringify({
      id: '1.12.2', mainClass: 'net.minecraft.client.main.Main', assets: '1.12',
      minecraftArguments: '--username ${auth_player_name} --uuid ${auth_uuid} --accessToken ${auth_access_token} --gameDir ${game_directory} --assetsDir ${assets_root} --assetIndex ${assets_index_name}',
      libraries: [{ name: 'org.legacy:example:1.0', downloads: { artifact: { path: 'org/legacy/example/1.0/example-1.0.jar' } } }]
    }));
    const result = buildArgs({ root, versionId: '1.12.2', gameDir: path.join(root, 'instance'), account: offlineAccount('Player') });
    assert.equal(result.java, 8);
    assert.ok(result.args.includes('net.minecraft.client.main.Main'));
    assert.ok(result.args.includes('Player'));
    assert.ok(result.args.some(x => x.includes('example-1.0.jar')));
  } finally { await fsp.rm(root, { recursive: true, force: true }); }
});


test('backend serves author SVG logos with the correct image MIME type', async () => {
  const dataDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'emberblock-svg-test-'));
  try {
    const backend = createBackend({ dataDir, uiDir: path.join(__dirname, '..', 'ui'),
      openPath: async () => {}, trash: async () => {}, startGame: async () => {} });
    for (const name of ['claude-mark.svg', 'openai-mark.svg']) {
      const response = await backend.handle(new Request('http://ember.local/assets/' + name));
      assert.equal(response.status, 200);
      assert.match(response.headers.get('content-type'), /image\/svg\+xml/);
      assert.match(await response.text(), /<svg/);
    }
  } finally { await fsp.rm(dataDir, { recursive: true, force: true }); }
});

test('Ember AI route uses Vireonix auto model with the bundled persona prompt', async () => {
  const dataDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'emberblock-ai-test-'));
  try {
    let sent;
    const backend = createBackend({ dataDir, uiDir: path.join(__dirname, '..', 'ui'),
      openPath: async () => {}, trash: async () => {}, startGame: async () => {},
      fetchImpl: async (url, options) => {
        assert.equal(url, 'https://vireonix.ai/v1/chat/completions');
        sent = JSON.parse(options.body);
        return { ok: true, status: 200, json: async () => ({ model: 'auto', choices: [{ message: { content: 'Привет! 🎄' } }] }) };
      }
    });
    const response = await backend.handle(new Request('http://ember.local/api/ai/chat', {
      method: 'POST', headers: { 'X-Ember': '1', 'content-type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'user', content: 'Привет' }] })
    }));
    assert.equal(response.status, 200);
    assert.equal((await response.json()).reply, 'Привет!'); /* эмодзи вырезаются */
    assert.equal(sent.model, 'auto');
    assert.match(sent.messages[0].content, /Тебя зовут Ember/);
    assert.match(sent.messages[0].content, /ремонт/i);
  } finally { await fsp.rm(dataDir, { recursive: true, force: true }); }
});


test('Ember downloads only after explicit approval and verifies the official SHA-256', async () => {
  const dataDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'emberblock-ai-download-test-'));
  try {
    const payload = Buffer.from('trusted-test-artifact');
    const hash = require('node:crypto').createHash('sha256').update(payload).digest('hex');
    const gameDir = path.join(dataDir, 'minecraft');
    let approvals = 0, downloads = 0;
    const backend = createBackend({ dataDir, uiDir: path.join(__dirname, '..', 'ui'),
      openPath: async () => {}, trash: async () => {}, startGame: async () => {},
      requestDownloadApproval: async request => { approvals++; assert.ok(request.detail.includes('libraries/test/artifact.jar')); return true; },
      fetchImpl: async (url, options) => {
        if (url === 'https://vireonix.ai/v1/chat/completions') return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: 'Нужен компонент.\n```ember-downloads\n' + JSON.stringify({ files: [{ name: 'Test artifact', url: 'https://libraries.minecraft.net/test/artifact.jar', path: 'libraries/test/artifact.jar', sha256: hash, reason: 'Тестовый компонент' }] }) + '\n```' } }] }) };
        if (/piston-meta/.test(url)) throw new Error('offline');
        downloads++; assert.equal(url, 'https://libraries.minecraft.net/test/artifact.jar');
        return { ok: true, status: 200, arrayBuffer: async () => payload };
      }
    });
    const settings = await backend.handle(new Request('http://ember.local/api/settings', { method: 'POST', headers: { 'X-Ember': '1' }, body: JSON.stringify({ gameDir }) }));
    assert.equal(settings.status, 200);
    const response = await backend.handle(new Request('http://ember.local/api/ai/chat', { method: 'POST', headers: { 'X-Ember': '1' }, body: JSON.stringify({ messages: [{ role: 'user', content: 'Исправь игру' }] }) }));
    assert.equal(response.status, 200);
    assert.match((await response.json()).reply, /Скачано и проверено файлов: 1/);
    assert.equal(approvals, 1);
    assert.equal(downloads, 1);
    assert.equal(await fsp.readFile(path.join(gameDir, 'libraries/test/artifact.jar'), 'utf8'), payload.toString());
  } finally { await fsp.rm(dataDir, { recursive: true, force: true }); }
});

test('Ember cancellation never starts a download or creates the game folder', async () => {
  const dataDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'emberblock-ai-cancel-test-'));
  try {
    const gameDir = path.join(dataDir, 'not-created-yet');
    let downloads = 0;
    const backend = createBackend({ dataDir, uiDir: path.join(__dirname, '..', 'ui'),
      openPath: async () => {}, trash: async () => {}, startGame: async () => {},
      requestDownloadApproval: async () => false,
      fetchImpl: async url => {
        if (url === 'https://vireonix.ai/v1/chat/completions') return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: 'Потребуется файл.\n```ember-downloads\n' + JSON.stringify({ files: [{ name: 'Test artifact', url: 'https://libraries.minecraft.net/test/artifact.jar', path: 'libraries/test/artifact.jar', sha256: 'a'.repeat(64), reason: 'Тест' }] }) + '\n```' } }] }) };
        if (/piston-meta/.test(url)) throw new Error('offline');
        downloads++; throw new Error('download must not happen');
      }
    });
    await backend.handle(new Request('http://ember.local/api/settings', { method: 'POST', headers: { 'X-Ember': '1' }, body: JSON.stringify({ gameDir }) }));
    const response = await backend.handle(new Request('http://ember.local/api/ai/chat', { method: 'POST', headers: { 'X-Ember': '1' }, body: JSON.stringify({ messages: [{ role: 'user', content: 'Почини игру' }] }) }));
    assert.equal(response.status, 200);
    assert.match((await response.json()).reply, /Загрузка отменена/);
    assert.equal(downloads, 0);
    await assert.rejects(fsp.access(gameDir));
  } finally { await fsp.rm(dataDir, { recursive: true, force: true }); }
});



test('Ember performs a reversible mod repair only after explicit player approval', async () => {
  const dataDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'emberblock-ai-repair-test-'));
  try {
    const gameDir = path.join(dataDir, 'minecraft');
    const modsDir = path.join(gameDir, 'mods');
    await fsp.mkdir(modsDir, { recursive: true });
    await fsp.writeFile(path.join(modsDir, 'broken-mod.jar'), 'test-jar');
    let approvals = 0;
    const backend = createBackend({ dataDir, uiDir: path.join(__dirname, '..', 'ui'),
      openPath: async () => {}, trash: async () => {}, startGame: async () => {},
      requestDownloadApproval: async request => {
        approvals++;
        assert.match(request.title, /исправить Minecraft/i);
        assert.match(request.detail, /broken-mod\.jar/);
        assert.match(request.detail, /\.disabled/);
        return true;
      },
      fetchImpl: async (_url, options) => ({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content: 'Нашла конфликтующий мод.\n```ember-repair\n' + JSON.stringify({ actions: [{ type: 'disable-mod', build: '', name: 'broken-mod.jar', reason: 'Конфликтует с текущей версией Fabric' }] }) + '\n```' } }] }) })
    });
    await backend.handle(new Request('http://ember.local/api/settings', { method: 'POST', headers: { 'X-Ember': '1' }, body: JSON.stringify({ gameDir }) }));
    const response = await backend.handle(new Request('http://ember.local/api/ai/chat', { method: 'POST', headers: { 'X-Ember': '1' }, body: JSON.stringify({ messages: [{ role: 'user', content: 'Почини вылет' }] }) }));
    assert.equal(response.status, 200);
    assert.match((await response.json()).reply, /Мод временно отключён: broken-mod\.jar/);
    assert.equal(approvals, 1);
    await assert.rejects(fsp.access(path.join(modsDir, 'broken-mod.jar')));
    assert.equal(await fsp.readFile(path.join(modsDir, 'broken-mod.jar.disabled'), 'utf8'), 'test-jar');
  } finally { await fsp.rm(dataDir, { recursive: true, force: true }); }
});

test('Ember receives a safe automatic snapshot of Minecraft mods, versions and latest log', async () => {
  const dataDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'emberblock-ai-context-test-'));
  try {
    const gameDir = path.join(dataDir, 'minecraft');
    await fsp.mkdir(path.join(gameDir, 'mods'), { recursive: true });
    await fsp.mkdir(path.join(gameDir, 'versions', '1.20.1'), { recursive: true });
    await fsp.mkdir(path.join(gameDir, 'logs'), { recursive: true });
    await fsp.mkdir(path.join(gameDir, 'saves', 'PrivateWorld'), { recursive: true });
    await fsp.writeFile(path.join(gameDir, 'mods', 'example-mod.jar'), 'jar');
    await fsp.writeFile(path.join(gameDir, 'versions', '1.20.1', '1.20.1.json'), JSON.stringify({ id: '1.20.1', type: 'release' }));
    await fsp.writeFile(path.join(gameDir, 'logs', 'latest.log'), '[ERROR] Example test crash cause');
    await fsp.writeFile(path.join(gameDir, 'saves', 'PrivateWorld', 'level.dat'), 'private world data');
    let sent;
    const backend = createBackend({ dataDir, uiDir: path.join(__dirname, '..', 'ui'), openPath: async () => {}, trash: async () => {}, startGame: async () => {},
      fetchImpl: async (_url, options) => { sent = JSON.parse(options.body); return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: 'Проверила лог.' } }] }) }; }
    });
    await backend.handle(new Request('http://ember.local/api/settings', { method: 'POST', headers: { 'X-Ember': '1' }, body: JSON.stringify({ gameDir }) }));
    const response = await backend.handle(new Request('http://ember.local/api/ai/chat', { method: 'POST', headers: { 'X-Ember': '1' }, body: JSON.stringify({ messages: [{ role: 'user', content: 'Посмотри, почему ошибка' }] }) }));
    assert.equal(response.status, 200);
    const system = sent.messages[0].content;
    assert.match(system, /example-mod\.jar/);
    assert.match(system, /1\.20\.1/);
    assert.match(system, /Example test crash cause/);
    assert.doesNotMatch(system, /private world data/);
  } finally { await fsp.rm(dataDir, { recursive: true, force: true }); }
});
