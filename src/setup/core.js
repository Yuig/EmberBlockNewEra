'use strict';
/* Установщик и деинсталлятор EmberBlock: вся логика без привязки к Electron и к Windows,
   чтобы её можно было проверить тестами. Системные действия (реестр, ярлыки, закрытие процессов)
   приходят снаружи через объект sys, см. windows.js. */
/* В Electron обычный fs принимает app.asar за папку, и копирование падает с EISDIR. original-fs видит его обычным файлом. */
let fs; try { fs = require('original-fs'); } catch { fs = require('fs'); }
const nodePath = require('path');

const APP_NAME = 'EmberBlock', PRODUCT = 'EmberBlock New Era', MARKER = 'install.json', LEGACY_UNINSTALLER = 'Uninstall EmberBlock.exe';
const UNINSTALL_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\EmberBlock';
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* Что запускать: лаунчер, установщик или деинсталлятор.
   Установленная копия узнаётся по файлу install.json рядом с exe; Setup.exe такого файла не имеет. */
function detectMode({ argv = [], isPackaged = false, execDir = '', exists = fs.existsSync, P = nodePath } = {}) {
  const has = f => argv.includes(f), installed = !!execDir && exists(P.join(execDir, MARKER)), base = { dry: false, update: has('--update') };
  if (has('--uninstall-preview')) return { ...base, mode: 'uninstall', dry: true };
  if (has('--setup-preview')) return { ...base, mode: 'install', dry: true };
  if (has('--uninstall') && installed) return { ...base, mode: 'uninstall' };
  if (!isPackaged || installed) return { ...base, mode: 'launcher' };
  return { ...base, mode: 'install' };
}

/* ---------- пути и безопасность ---------- */
const BAD_CHARS = /["%<>|*?^\r\n\t]/;
const trimSep = s => s.replace(/[\\/]+$/, '');

/* пустая строка = путь годится; иначе причина по-русски. protect: личные и системные папки, которые нельзя ни занять, ни удалить целиком */
function pathProblem(p, { P = nodePath, protect = [] } = {}) {
  if (typeof p !== 'string' || !p.trim()) return 'Укажите папку';
  if (!P.isAbsolute(p)) return 'Нужен полный путь, например C:\\Games\\EmberBlock';
  if (BAD_CHARS.test(p)) return 'В пути есть недопустимые символы';
  const r = P.resolve(p);
  if (trimSep(r) === trimSep(P.parse(r).root)) return 'Нельзя использовать корень диска';
  const low = s => trimSep(P.resolve(s)).toLowerCase(), me = low(r);
  for (const q of protect.filter(Boolean)) { const x = low(q); if (me === x || x.startsWith(me + P.sep.toLowerCase())) return 'Эта папка содержит личные или системные данные, выберите другую'; }
  return '';
}
/* установка всегда идёт в подпапку EmberBlock: выбрать «C:\Games» безопасно, ничего чужого не затронем */
function installDirFor(input, { P = nodePath } = {}) {
  const d = trimSep(String(input || '').trim());
  if (!d) return '';
  return P.basename(d).toLowerCase() === APP_NAME.toLowerCase() ? d : P.join(d, APP_NAME);
}
const defaultInstallDir = (localAppData, P = nodePath) => P.join(localAppData, 'Programs', APP_NAME);

/* что лежит в целевой папке: new (нет), empty, ours (наша установка), legacy (старый установщик NSIS), foreign (чужие файлы) */
async function inspectTarget(dir, { fsx = fs.promises, P = nodePath } = {}) {
  let names; try { names = await fsx.readdir(dir); } catch (e) { if (e.code === 'ENOENT' || e.code === 'ENOTDIR') return 'new'; throw e; }
  if (!names.length) return 'empty';
  if (names.includes(MARKER)) return 'ours';
  if (names.includes(LEGACY_UNINSTALLER)) return 'legacy';
  return 'foreign';
}

/* ---------- файлы ---------- */
async function listTree(root, { fsx = fs.promises, P = nodePath } = {}) {
  const files = [], dirs = [];
  const walk = async (dir, rel) => {
    for (const e of await fsx.readdir(dir, { withFileTypes: true })) {
      const r = rel ? rel + '/' + e.name : e.name, a = P.join(dir, e.name);
      if (e.isDirectory()) { dirs.push(r); await walk(a, r); } else if (e.isFile()) files.push({ rel: r, size: (await fsx.stat(a)).size });
    }
  };
  await walk(root, '');
  return { files, dirs, bytes: files.reduce((s, f) => s + f.size, 0) };
}
async function sizeOf(dir, { fsx = fs.promises, P = nodePath } = {}) {
  let sum = 0; const stack = [dir];
  while (stack.length) {
    const d = stack.pop(); let list;
    try { list = await fsx.readdir(d, { withFileTypes: true }); } catch { continue; }
    for (const e of list) {
      const a = P.join(d, e.name);
      if (e.isDirectory()) stack.push(a); else if (e.isFile()) { try { sum += (await fsx.stat(a)).size; } catch {} }
    }
  }
  return sum;
}
async function freeBytes(dir, { fsx = fs.promises, P = nodePath } = {}) {
  let d = dir;
  for (let i = 0; i < 64; i++) {
    try { await fsx.access(d); const s = await fsx.statfs(d); return Number(s.bavail) * Number(s.bsize); }
    catch { const up = P.dirname(d); if (up === d) return Infinity; d = up; }
  }
  return Infinity;
}
const toPath = (base, rel, P) => P.join(base, ...rel.split('/'));
async function copyOne(from, to, fsx) {
  try { await fsx.copyFile(from, to); }
  catch (e) { if (!['EBUSY', 'EPERM', 'EACCES'].includes(e.code)) throw e; try { await fsx.rm(to, { force: true }); } catch {} await sleep(150); await fsx.copyFile(from, to); }
}
async function copyTree(src, dest, tree, onBytes, { fsx = fs.promises, P = nodePath, concurrency = 6 } = {}) {
  await fsx.mkdir(dest, { recursive: true });
  for (const d of tree.dirs) await fsx.mkdir(toPath(dest, d, P), { recursive: true });
  let i = 0, done = 0;
  const worker = async () => {
    while (i < tree.files.length) {
      const f = tree.files[i++];
      await copyOne(toPath(src, f.rel, P), toPath(dest, f.rel, P), fsx);
      done += f.size; onBytes(done, tree.bytes, f.rel);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(concurrency, tree.files.length)) }, worker));
}
/* при обновлении убираем файлы старой версии, которых в новой нет */
async function pruneStale(dest, keep, { fsx = fs.promises, P = nodePath } = {}) {
  const set = new Set(keep.map(k => k.toLowerCase())); let removed = 0;
  const walk = async (dir, rel) => {
    for (const e of await fsx.readdir(dir, { withFileTypes: true })) {
      const r = rel ? rel + '/' + e.name : e.name, a = P.join(dir, e.name);
      if (e.isDirectory()) await walk(a, r);
      else if (e.isFile() && r !== MARKER && !set.has(r.toLowerCase())) { await fsx.rm(a, { force: true }); removed++; }
    }
  };
  await walk(dest, ''); return removed;
}

/* ---------- запись в систему ---------- */
function registryEntries({ dir, exe, version, sizeBytes = 0, now = new Date(), P = nodePath }) {
  const pad = n => String(n).padStart(2, '0');
  return [
    ['DisplayName', 'REG_SZ', PRODUCT], ['DisplayVersion', 'REG_SZ', String(version)], ['Publisher', 'REG_SZ', APP_NAME],
    ['InstallLocation', 'REG_SZ', dir], ['DisplayIcon', 'REG_SZ', exe + ',0'], ['UninstallString', 'REG_SZ', `"${exe}" --uninstall`],
    ['InstallDate', 'REG_SZ', `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`],
    ['EstimatedSize', 'REG_DWORD', String(Math.max(1, Math.round(sizeBytes / 1024)))], ['NoModify', 'REG_DWORD', '1'], ['NoRepair', 'REG_DWORD', '1']
  ];
}
const regAddArgs = ([name, type, data]) => ['add', UNINSTALL_KEY, '/v', name, '/t', type, '/d', data, '/f'];
const regDeleteArgs = () => ['delete', UNINSTALL_KEY, '/f'];
const regQueryArgs = () => ['query', UNINSTALL_KEY];
/* разбор вывода reg query: имя   REG_SZ   значение */
function parseRegQuery(text) {
  const out = {};
  for (const line of String(text || '').split(/\r?\n/)) { const m = /^\s+(\S+)\s+REG_\w+\s+(.*?)\s*$/.exec(line); if (m) out[m[1]] = m[2]; }
  return out;
}
function shortcutSpecs({ exe, dir, desktopDir, programsDir, desktop, startMenu, P = nodePath }) {
  const base = { target: exe, cwd: dir, description: PRODUCT, icon: exe, iconIndex: 0 }, list = [];
  if (desktop && desktopDir) list.push({ path: P.join(desktopDir, APP_NAME + '.lnk'), ...base });
  if (startMenu && programsDir) list.push({ path: P.join(programsDir, APP_NAME + '.lnk'), ...base });
  return list;
}

/* ---------- установка ---------- */
/* Порядок важен: старая версия не трогается, пока новая не скопирована целиком (в папку рядом).
   Любая ошибка копирования оставляет прежнюю установку рабочей. Ярлыки и запись в реестре не критичны:
   если они не получились, лаунчер всё равно установлен, а причина попадает в warnings. */
async function runInstall(o, sys, emit = () => {}) {
  const { srcDir, destDir, exeName = APP_NAME + '.exe', version, desktop = true, startMenu = true, desktopDir = '', programsDir = '', P = nodePath, fsx = fs.promises, now = () => new Date() } = o;
  const step = (stage, percent, label, extra = {}) => emit({ stage, percent: Math.min(100, Math.round(percent)), label, ...extra });
  const rmAll = p => fsx.rm(p, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  step('prepare', 1, 'Готовлюсь к установке…');
  const state = await inspectTarget(destDir, { fsx, P });
  if (state === 'foreign') throw new Error('Папка не пустая. Выберите пустую или новую папку.');
  const replacing = state === 'ours' || state === 'legacy', fresh = !replacing;
  const tree = await listTree(srcDir, { fsx, P });
  tree.files = tree.files.filter(f => f.rel !== MARKER);
  tree.bytes = tree.files.reduce((s, f) => s + f.size, 0);
  const need = tree.bytes * (replacing ? 2.1 : 1.05), free = await freeBytes(destDir, { fsx, P });
  if (free < need) throw new Error('Недостаточно места на диске: нужно около ' + Math.ceil(need / 1048576) + ' МБ.');
  const stage = destDir + '.new', old = destDir + '.old', target = replacing ? stage : destDir, warnings = [];
  const exe = P.join(destDir, exeName);
  try {
    step('stop', 3, 'Закрываю запущенный лаунчер…');
    await sys.stopRunning(destDir);
    if (replacing) { await rmAll(stage); await rmAll(old); }
    await copyTree(srcDir, target, tree, (d, t, rel) => step('copy', 5 + (t ? d / t : 1) * 83, 'Копирую файлы…', { file: rel }), { fsx, P });
    await fsx.writeFile(P.join(target, MARKER), JSON.stringify({ app: APP_NAME, version, installDir: destDir, installedAt: now().toISOString() }, null, 2));
    if (replacing) {
      step('swap', 90, 'Заменяю старую версию…');
      try { await fsx.rename(destDir, old); await fsx.rename(stage, destDir); }
      catch (e) {
        /* папку нельзя переименовать (её, например, держит открытой Проводник): обновляем файлы на месте из готовой копии */
        try { await fsx.rename(old, destDir); } catch {}
        const done = await inspectTarget(destDir, { fsx, P });
        if (done === 'new' || done === 'empty') throw e;
        await copyTree(stage, destDir, await listTree(stage, { fsx, P }), () => {}, { fsx, P });
        await pruneStale(destDir, tree.files.map(f => f.rel), { fsx, P });
        await rmAll(stage);
      }
      try { await rmAll(old); } catch { warnings.push('Остатки старой версии лежат в ' + old + ', их можно удалить вручную.'); }
    }
  } catch (e) {
    try { await rmAll(stage); } catch {}
    if (fresh) { try { await rmAll(destDir); } catch {} } /* неудачная чистая установка не оставляет мусора */
    throw e;
  }
  step('shortcuts', 94, 'Создаю ярлыки…');
  for (const s of shortcutSpecs({ exe, dir: destDir, desktopDir, programsDir, desktop, startMenu, P })) { try { await sys.shortcut(s); } catch (e) { warnings.push('Не получилось создать ярлык: ' + (e && e.message || e)); } }
  step('register', 97, 'Добавляю в список программ Windows…');
  if (state === 'legacy') { try { await sys.unregister(); } catch {} } /* в общем ключе остаются значения NSIS (например, тихое удаление): стираем ключ целиком и пишем свой */
  try { await sys.register(registryEntries({ dir: destDir, exe, version, sizeBytes: tree.bytes, now: now(), P })); } catch { warnings.push('Лаунчер не появился в списке «Приложения»: удалить его можно через EmberBlock.exe --uninstall.'); }
  if (state === 'legacy') { try { await sys.forgetLegacy(); } catch {} } /* убираем запись старого установщика, чтобы в «Приложениях» не было двух EmberBlock */
  step('done', 100, 'Готово');
  return { exe, dir: destDir, bytes: tree.bytes, warnings };
}

/* ---------- удаление ---------- */
const isInside = (child, parent, P) => { const c = trimSep(P.resolve(child)).toLowerCase(), p = trimSep(P.resolve(parent)).toLowerCase(); return c === p || c.startsWith(p + P.sep.toLowerCase()); };
const SAFE_ID = /^[\w.-]{1,128}$/;

/* что именно будет стёрто. Лишнее не трогаем: «.minecraft» общая с другими лаунчерами и удаляется только по явной галочке,
   а в собственной папке сборок удаляем только папки, созданные лаунчером (по списку сборок). */
function planUninstall({ installDir, dataDir, gameDir = '', instancesDir = '', buildIds = [], keepData = false, removeGame = false, protect = [], P = nodePath }) {
  const items = [], add = (id, label, p, extra = {}) => items.push({ id, label, path: p, blocked: pathProblem(p, { P, protect }), ...extra });
  add('app', 'Программа', installDir);
  if (!keepData) {
    add('data', 'Настройки, аккаунт, сборки, миры, Java', dataDir);
    if (instancesDir && !isInside(instancesDir, dataDir, P)) {
      for (const id of buildIds.filter(x => SAFE_ID.test(String(x)))) add('instance', 'Сборка ' + id, P.join(instancesDir, String(id)), { group: 'instances' });
    }
  }
  if (removeGame && gameDir) add('game', 'Общая папка Minecraft', gameDir);
  return items;
}

/* команда, которая удалит папки уже после выхода деинсталлятора (запущенный exe удалить нельзя) */
function cleanupCommand(paths) {
  for (const p of paths) if (typeof p !== 'string' || /["%\r\n]/.test(p) || !p.trim()) throw new Error('Недопустимый путь для удаления');
  const rm = paths.map(p => `rmdir /s /q "${p}"`).join(' & ');
  const w = n => `powershell -NoProfile -Command Start-Sleep ${n}`;
  return `${w(3)} & ${rm} & ${w(7)} & ${rm}`;
}

async function runUninstall({ items, shortcuts = [] }, sys, emit = () => {}, { fsx = fs.promises } = {}) {
  const step = (stage, percent, label) => emit({ stage, percent: Math.round(percent), label });
  const failed = [], later = [];
  step('stop', 3, 'Закрываю запущенный лаунчер…');
  await sys.stopRunning(items.find(i => i.id === 'app').path);
  const work = items.filter(i => i.id !== 'app');
  for (let k = 0; k < work.length; k++) {
    const it = work[k];
    step(it.id === 'game' ? 'game' : 'data', 10 + (k / Math.max(1, work.length)) * 60, it.id === 'game' ? 'Удаляю папку Minecraft…' : 'Удаляю данные лаунчера…');
    if (it.blocked) { failed.push({ path: it.path, reason: it.blocked }); continue; }
    try { await fsx.rm(it.path, { recursive: true, force: true, maxRetries: 6, retryDelay: 250 }); }
    catch (e) { failed.push({ path: it.path, reason: e.message }); }
  }
  step('shortcuts', 75, 'Удаляю ярлыки…');
  for (const s of shortcuts) { try { await fsx.rm(s, { force: true }); } catch {} }
  step('registry', 88, 'Убираю лаунчер из списка программ…');
  try { await sys.unregister(); } catch {}
  const app = items.find(i => i.id === 'app');
  if (app.blocked) failed.push({ path: app.path, reason: app.blocked }); else later.push(app.path);
  step('finish', 100, 'Готово');
  return { failed, later };
}

/* ---------- откат на старый установщик (NSIS, до 0.3.0) ---------- */
/* Старый и новый установщики пишут в одну папку и один ключ реестра, поэтому ставить 0.2.x поверх нельзя:
   остаётся запись без деинсталлятора. Чистая замена: стереть программные файлы 0.3.0, ярлыки и запись в реестре,
   потом тихо поставить старую версию. Папка данных (аккаунт, настройки, сборки, миры) и .minecraft не трогаются. */
const needsSwap = version => { const m = /^v?(\d+)\.(\d+)/.exec(String(version || '')); return !!m && (+m[1] === 0 && +m[2] < 3); };
function swapScript({ installDir, installer, exeName = APP_NAME + '.exe', shortcuts = [], protect = [], dataDir = '', P = nodePath }) {
  const bad = pathProblem(installDir, { P, protect });
  if (bad) throw new Error(bad);
  if (dataDir && (isInside(dataDir, installDir, P) || isInside(installDir, dataDir, P))) throw new Error('Папка программы пересекается с папкой данных');
  for (const p of [installer, exeName, ...shortcuts]) if (typeof p !== 'string' || !p.trim() || /["%\r\n]/.test(p)) throw new Error('Недопустимый путь');
  if (isInside(installer, installDir, P)) throw new Error('Установщик лежит внутри папки программы');
  const rm = `rmdir /s /q "${installDir}"`, wait = n => `powershell -NoProfile -Command Start-Sleep ${n}`;
  return ['@echo off', wait(2), `taskkill /f /im "${exeName}" >nul 2>&1`, wait(3), rm, `if exist "${installDir}" ( ${wait(3)} & ${rm} )`,
    ...shortcuts.map(s => `del /f /q "${s}" >nul 2>&1`), `reg ${regDeleteArgs().map(a => `"${a}"`).join(' ')} >nul 2>&1`,
    `start "" /wait "${installer}" /S --force-run`, '(goto) 2>nul & del "%~f0"', ''].join('\r\n');
}

module.exports = { needsSwap, swapScript, APP_NAME, PRODUCT, MARKER, LEGACY_UNINSTALLER, UNINSTALL_KEY, detectMode, pathProblem, installDirFor, defaultInstallDir, inspectTarget, listTree, sizeOf, freeBytes, copyTree, pruneStale,
  _fs: fs, registryEntries, regAddArgs, regDeleteArgs, regQueryArgs, parseRegQuery, shortcutSpecs, runInstall, planUninstall, cleanupCommand, runUninstall, isInside };
