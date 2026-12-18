/* прямой запуск игры: читает json версии и собирает команду для Java. Рассчитан на Minecraft 1.19 и новее */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');
const { promisify } = require('util');
const execFileAsync = promisify(execFile);
const { safeId } = require('./download');

const OS = { win32: 'windows', darwin: 'osx', linux: 'linux' }[process.platform] || 'linux';
function allowed(rules) {
  if (!rules) return true;
  let ok = false;
  for (const r of rules) {
    if (r.features) continue;   /* демо, своё разрешение и быстрый вход не включаем */
    if (r.os && ((r.os.name && r.os.name !== OS) || (r.os.arch && !(r.os.arch === 'x86' ? process.arch === 'ia32' : r.os.arch === process.arch)))) continue;
    ok = r.action === 'allow';
  }
  return ok;
}

function readVersion(root, id, depth = 0) {
  if (!safeId(id) || depth > 3) throw new Error('Неверная версия сборки');
  let v;
  try { v = JSON.parse(fs.readFileSync(path.join(root, 'versions', id, id + '.json'), 'utf8')); }
  catch { throw new Error('Не хватает файлов игры. Перепроверьте сборку в её настройках'); }
  if (!v.inheritsFrom) return { ...v, jar: id };
  const base = readVersion(root, v.inheritsFrom, depth + 1);
  return { ...base, ...v, jar: base.jar, assetIndex: v.assetIndex || base.assetIndex, javaVersion: v.javaVersion || base.javaVersion,
    libraries: [...(v.libraries || []), ...(base.libraries || [])],
    arguments: { jvm: [...(base.arguments?.jvm || []), ...(v.arguments?.jvm || [])], game: [...(base.arguments?.game || []), ...(v.arguments?.game || [])] } };
}

function libraryPath(l) {
  if (l.downloads?.artifact?.path) return l.downloads.artifact.path;
  const [g, a, v, c] = String(l.name).split(':');
  if (![g, a, v].every(safeId)) return '';
  return `${g.replace(/\./g, '/')}/${a}/${v}/${a}-${v}${c ? '-' + c : ''}.jar`;
}

function classpath(root, v) {
  const seen = new Set(), out = [];
  for (const l of v.libraries || []) {
    if (!allowed(l.rules)) continue;
    const rel = libraryPath(l);
    if (!rel) continue;
    /* у Fabric свои версии некоторых библиотек: берётся первая, то есть из Fabric */
    const parts = String(l.name).split(':'), key = [parts[0], parts[1], parts[3] || ''].join(':');
    if (seen.has(key)) continue;
    seen.add(key);
    const p = path.resolve(root, 'libraries', rel);
    if (!p.startsWith(path.resolve(root, 'libraries') + path.sep) || !fs.existsSync(p)) throw new Error('Не хватает библиотеки ' + path.basename(rel) + '. Перепроверьте сборку в настройках');
    out.push(p);
  }
  const jar = path.join(root, 'versions', v.jar, v.jar + '.jar');
  if (!fs.existsSync(jar)) throw new Error('Не хватает файла игры. Перепроверьте сборку в настройках');
  return [...out, jar];
}


/* Извлекает нативные DLL/SO из classifier JAR. Без этого Java не находит LWJGL и игра падает при старте. */
async function prepareNatives(root, versionId) {
  const v = readVersion(root, versionId);
  const nativesDir = path.join(root, 'versions', v.jar, 'natives');
  fs.mkdirSync(nativesDir, { recursive: true });
  const classifierOS = { win32: 'windows', darwin: 'osx', linux: 'linux' }[process.platform] || 'linux';
  const arch = process.arch === 'ia32' ? '32' : '64';
  const jars = [];
  for (const lib of v.libraries || []) {
    if (!allowed(lib.rules) || !lib.natives?.[classifierOS]) continue;
    const classifier = String(lib.natives[classifierOS]).replace('${arch}', arch);
    const artifact = lib.downloads?.classifiers?.[classifier];
    if (!artifact?.path) continue;
    const jar = path.resolve(root, 'libraries', artifact.path);
    if (!jar.startsWith(path.resolve(root, 'libraries') + path.sep)) throw new Error('Неверный путь нативной библиотеки');
    if (!fs.existsSync(jar)) throw new Error('Не найдена нативная библиотека ' + path.basename(jar) + '. Повторите проверку сборки');
    jars.push(jar);
  }
  if (!jars.length) return nativesDir;
  const os = require('os');
  const fsp = require('fs/promises');
  for (const jar of jars) {
    const temp = await fsp.mkdtemp(path.join(os.tmpdir(), 'emberblock-native-'));
    try {
      let extractor = 'tar';
      try { await execFileAsync(extractor, ['-tf', jar], { windowsHide: true, timeout: 30000 }); }
      catch {
        if (process.platform === 'win32') {
          const ps = `Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::ExtractToDirectory('${jar.replace(/'/g, "''")}', '${temp.replace(/'/g, "''")}')`;
          await execFileAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { windowsHide: true, timeout: 60000 });
          extractor = null;
        } else throw new Error('Не удалось прочитать архив нативной библиотеки');
      }
      if (extractor) {
        const { stdout } = await execFileAsync(extractor, ['-tf', jar], { windowsHide: true, timeout: 30000 });
        const entries = stdout.split(/\r?\n/).filter(Boolean);
        if (entries.some(name => path.isAbsolute(name) || name.split(/[\\/]/).includes('..'))) throw new Error('Небезопасный путь внутри нативной библиотеки');
        await execFileAsync(extractor, ['-xf', jar, '-C', temp], { windowsHide: true, timeout: 60000 });
      }
      async function copyTree(from, rel = '') {
        for (const entry of await fsp.readdir(from, { withFileTypes: true })) {
          const nextRel = path.join(rel, entry.name);
          if (entry.name.toUpperCase() === 'META-INF') continue;
          const src = path.join(from, entry.name), dest = path.join(nativesDir, nextRel);
          if (entry.isDirectory()) { await fsp.mkdir(dest, { recursive: true }); await copyTree(src, nextRel); }
          else if (entry.isFile()) { await fsp.mkdir(path.dirname(dest), { recursive: true }); await fsp.copyFile(src, dest); }
        }
      }
      await copyTree(temp);
    } finally { await fsp.rm(temp, { recursive: true, force: true }); }
  }
  return nativesDir;
}

/* возвращает аргументы для Java; account — офлайн-профиль или профиль авторизации */
function offlineAccount(username) {
  const name = String(username || '').trim();
  if (!/^[A-Za-z0-9_]{3,16}$/.test(name)) throw new Error('Введите игровой ник: от 3 до 16 латинских букв, цифр или символов _');
  const bytes = crypto.createHash('md5').update('OfflinePlayer:' + name, 'utf8').digest();
  bytes[6] = (bytes[6] & 0x0f) | 0x30;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString('hex');
  const uuid = `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
  return { username: name, uuid, accessToken: '0', offline: true };
}

function requiredJava(v, versionId) {
  const declared = Number(v.javaVersion?.majorVersion);
  if (Number.isInteger(declared) && declared >= 8) return declared;
  const text = String(versionId || v.id || '');
  const modern = /^1\.(\d+)(?:\.(\d+))?/.exec(text);
  if (modern) {
    const minor = Number(modern[1]), patch = Number(modern[2] || 0);
    if (minor >= 21) return 21;
    if (minor === 20) return patch >= 5 ? 21 : 17;
    if (minor >= 18) return 17;
    if (minor === 17) return 16;
    return 8;
  }
  const major = /^(\d+)(?:\.|$)/.exec(text);
  if (major && Number(major[1]) >= 26) return 25;
  return 8;
}

function buildArgs({ root, versionId, gameDir, account, memory = 2, extra = '', version = '', skinAgentPath = '', skinUrl = '', skinUuid = '' }) {
  const v = readVersion(root, versionId);
  const legacy = !v.arguments?.jvm?.length && typeof v.minecraftArguments === 'string';
  if (!v.arguments?.jvm?.length && !legacy) throw new Error('В этой версии нет поддерживаемого набора аргументов запуска');
  const natives = path.join(root, 'versions', v.jar, 'natives');
  fs.mkdirSync(natives, { recursive: true });
  const values = {
    auth_player_name: account.username, auth_uuid: account.uuid, auth_access_token: account.accessToken, user_type: account.offline ? 'legacy' : 'msa',
    auth_xuid: '', clientid: '', user_properties: '{}',
    version_name: version || versionId, version_type: v.type || 'release', game_directory: gameDir,
    assets_root: path.join(root, 'assets'), assets_index_name: v.assetIndex?.id || v.assets || '',
    natives_directory: natives, library_directory: path.join(root, 'libraries'), classpath_separator: path.delimiter,
    classpath: classpath(root, v).join(path.delimiter), launcher_name: 'Emberblock', launcher_version: require('../package.json').version,
  };
  const subst = a => a.replace(/\$\{(\w+)\}/g, (all, k) => Object.hasOwn(values, k) ? values[k] : all);
  const fill = list => list.flatMap(a => typeof a === 'string' ? [a] : allowed(a.rules) && !a.rules?.some(r => r.features) ? [].concat(a.value) : []).map(subst);
  const own = String(extra).split(/\s+/).filter(Boolean);
  const javaMajor = requiredJava(v, versionId);
  const skinJvm = skinAgentPath && skinUrl && skinUuid ? (() => {
    if (javaMajor < 17) throw new Error('Свой скин без мода поддерживается в этой сборке только при Java 17 или новее. Выберите Java 17+ в настройках сборки.');
    if (!fs.existsSync(skinAgentPath)) throw new Error('Не найден встроенный модуль загрузки скина EmberBlock. Переустановите лаунчер.');
    return [
      '--add-exports=java.base/jdk.internal.org.objectweb.asm=ALL-UNNAMED',
      `-Demberblock.skin.uuid=${skinUuid}`,
      `-Demberblock.skin.url=${skinUrl}`,
      `-javaagent:${skinAgentPath}`
    ];
  })() : [];
  if (legacy) {
    /* Старые version.json хранят игровые аргументы одной строкой minecraftArguments. */
    const game = v.minecraftArguments.match(/\"[^\"]*\"|[^\s]+/g) || [];
    return { java: javaMajor, args: [`-Xmx${memory}G`, ...own, ...skinJvm, '-Djava.library.path=' + natives, '-cp', values.classpath, v.mainClass, ...game.map(x => subst(x.replace(/^\"|\"$/g, '')))] };
  }
  return { java: javaMajor, args: [`-Xmx${memory}G`, ...own, ...skinJvm, ...fill(v.arguments.jvm), v.mainClass, ...fill(v.arguments.game)] };
}

const javaVersion = file => new Promise(ok => execFile(file, ['-version'], { timeout: 15000, windowsHide: true }, (e, out, err) => {
  const m = !e && /version "(\d+)(?:\.(\d+))?/.exec(String(err) + String(out));
  ok(m ? (m[1] === '1' ? +m[2] : +m[1]) : 0);
}));

/* Автоматически получает JRE нужной major-версии из Eclipse Temurin (Adoptium). */
function runtimeTarget() {
  const os = process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'mac' : process.platform === 'linux' ? 'linux' : '';
  const arch = process.arch === 'arm64' ? 'aarch64' : process.arch === 'x64' ? 'x64' : process.arch === 'ia32' ? 'x86' : '';
  if (!os || !arch) throw new Error('Для этой операционной системы пока нельзя автоматически скачать Java');
  return { os, arch, ext: os === 'windows' ? 'zip' : 'tar.gz' };
}

async function downloadJavaRuntime(major, runtimeDir, fetchImpl = fetch) {
  const fsp = require('fs/promises');
  const osmod = require('os');
  const target = runtimeTarget();
  const platformKey = `${target.os}-${target.arch}`;
  const base = path.join(runtimeDir, `temurin-${major}-${platformKey}`);
  const exeName = process.platform === 'win32' ? 'java.exe' : 'java';
  const find = async (dir, depth = 0) => {
    if (depth > 8) return '';
    let ents = []; try { ents = await fsp.readdir(dir, { withFileTypes: true }); } catch { return ''; }
    if (path.basename(dir).toLowerCase() === 'bin') {
      const p = path.join(dir, exeName); try { await fsp.access(p); return p; } catch {}
    }
    for (const e of ents) if (e.isDirectory() && !e.isSymbolicLink()) { const hit = await find(path.join(dir, e.name), depth + 1); if (hit) return hit; }
    return '';
  };
  const present = await find(base);
  if (present) return present;
  await fsp.mkdir(runtimeDir, { recursive: true });
  const url = `https://api.adoptium.net/v3/binary/latest/${major}/ga/${target.os}/${target.arch}/jre/hotspot/normal/eclipse`;
  const response = await fetchImpl(url, { headers: { accept: 'application/octet-stream' }, redirect: 'follow', signal: AbortSignal.timeout(15 * 60 * 1000) });
  if (!response.ok) throw new Error(`Не удалось скачать Java ${major} (Adoptium: HTTP ${response.status}). Проверьте подключение к интернету и повторите запуск.`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length < 1024 * 1024) throw new Error('Сервер Java вернул неполный архив. Повторите запуск.');
  const archive = path.join(runtimeDir, `temurin-${major}-${platformKey}.${target.ext}`);
  const temp = await fsp.mkdtemp(path.join(osmod.tmpdir(), 'emberblock-java-'));
  try {
    await fsp.writeFile(archive, bytes);
    await fsp.mkdir(base, { recursive: true });
    if (target.ext === 'zip') {
      try { await execFileAsync('tar', ['-xf', archive, '-C', base], { windowsHide: true, timeout: 10 * 60 * 1000, maxBuffer: 16 * 1024 * 1024 }); }
      catch {
        const ps = `Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::ExtractToDirectory('${archive.replace(/'/g, "''")}', '${base.replace(/'/g, "''")}')`;
        await execFileAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { windowsHide: true, timeout: 10 * 60 * 1000, maxBuffer: 16 * 1024 * 1024 });
      }
    } else {
      await execFileAsync('tar', ['-xzf', archive, '-C', base], { windowsHide: true, timeout: 10 * 60 * 1000, maxBuffer: 16 * 1024 * 1024 });
    }
    const java = await find(base);
    if (!java) throw new Error('Архив Java скачан, но исполняемый файл java не найден');
    return java;
  } catch (e) {
    await fsp.rm(base, { recursive: true, force: true });
    throw new Error(`Не удалось подготовить Java ${major}: ${e.message}`);
  } finally { await fsp.rm(temp, { recursive: true, force: true }); }
}

/* Сначала ищет подходящую Java в игровых runtime, JAVA_HOME и PATH; если её нет — скачивает JRE. */
async function findJava(root, need, chosen, probe = javaVersion, options = {}) {
  const exe = process.platform === 'win32' ? 'java.exe' : 'java';
  const candidates = chosen ? [chosen] : [];
  if (!chosen) {
    const runtime = path.join(root, 'runtime');
    const walk = (dir, depth = 0) => {
      if (depth > 7) return;
      let entries = []; try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
      if (path.basename(dir).toLowerCase() === 'bin') { const candidate = path.join(dir, exe); if (fs.existsSync(candidate)) candidates.push(candidate); }
      for (const entry of entries) if (entry.isDirectory() && !entry.isSymbolicLink()) walk(path.join(dir, entry.name), depth + 1);
    };
    walk(runtime);
    if (process.env.JAVA_HOME) candidates.push(path.join(process.env.JAVA_HOME, 'bin', exe));
    candidates.push(exe);
  }
  for (const c of candidates) {
    if (c !== exe && !fs.existsSync(c)) continue;
    if (await probe(c) >= need) {
      const w = c.replace(/java\.exe$/i, 'javaw.exe');
      return w !== c && (w === 'javaw.exe' || fs.existsSync(w)) ? w : c;
    }
  }
  /* Если старый/ручной путь оказался неверным или устаревшим, не блокируем запуск:
     автоматически подготавливаем совместимую Java для выбранной версии Minecraft. */
  const runtimeDir = options.runtimeDir || path.join(path.dirname(root), 'runtimes');
  const downloaded = await (options.downloadRuntime || downloadJavaRuntime)(need, runtimeDir, options.fetchImpl || fetch);
  const actual = await probe(downloaded);
  if (actual < need) throw new Error(`Скачана Java ${actual}, но для этой сборки нужна Java ${need} или новее`);
  if (process.platform === 'win32') {
    const w = downloaded.replace(/java\.exe$/i, 'javaw.exe');
    return fs.existsSync(w) ? w : downloaded;
  }
  return downloaded;
}

module.exports = { buildArgs, findJava, prepareNatives, offlineAccount, requiredJava, downloadJavaRuntime };
