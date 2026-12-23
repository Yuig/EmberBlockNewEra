const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const core = require('../src/setup/core');
const { createWindowsSys, createDrySys, STOP_SCRIPT } = require('../src/setup/windows');
const W = path.win32;
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'eb-setup-'));
const write = (f, c = 'x') => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, c); };
const fakeSys = (over = {}) => { const calls = []; const rec = n => async (...a) => { calls.push([n, ...a]); if (over[n]) return over[n](...a); }; return { calls, stopRunning: rec('stop'), forgetLegacy: rec('forgetLegacy'), shortcut: rec('shortcut'), register: rec('register'), unregister: rec('unregister') }; };

test('режим запуска: лаунчер, установщик или деинсталлятор', () => {
  const m = (argv, over = {}) => core.detectMode({ argv, isPackaged: true, execDir: 'C:\\App', exists: () => false, P: W, ...over });
  assert.equal(m([]).mode, 'install');                                           // Setup.exe: рядом нет install.json
  assert.equal(m([], { exists: () => true }).mode, 'launcher');                  // установленная копия
  assert.equal(m(['--uninstall'], { exists: () => true }).mode, 'uninstall');
  assert.equal(m(['--uninstall']).mode, 'install');                              // без установки удалять нечего
  assert.equal(m([], { isPackaged: false }).mode, 'launcher');                   // npm start
  assert.equal(m(['--update']).update, true);
  assert.deepEqual([m(['--setup-preview'], { isPackaged: false }).mode, m(['--setup-preview'], { isPackaged: false }).dry], ['install', true]);
  assert.equal(m(['--uninstall-preview'], { isPackaged: false }).mode, 'uninstall');
});

test('папка установки: корень диска, личные и системные папки запрещены, обычные подходят', () => {
  const protect = ['C:\\Users\\Kolya', 'C:\\Users\\Kolya\\AppData\\Local', 'C:\\Windows', 'C:\\Users'];
  const bad = p => core.pathProblem(p, { P: W, protect });
  assert.ok(bad('C:\\')); assert.ok(bad('D:\\')); assert.ok(bad(''));
  assert.ok(bad('games\\EmberBlock'));                        // не полный путь
  assert.ok(bad('C:\\Users\\Kolya'));                          // сама личная папка
  assert.ok(bad('C:\\Users'));                                 // папка, внутри которой лежат чужие профили
  assert.ok(bad('C:\\Windows'));
  assert.ok(bad('C:\\Games\\a"b')); assert.ok(bad('C:\\Games\\100%')); assert.ok(bad('C:\\Games\\a|b'));
  assert.equal(bad('C:\\Users\\Kolya\\AppData\\Local\\Programs\\EmberBlock'), '');   // обычное место установки
  assert.equal(bad('D:\\Games\\EmberBlock'), '');
  assert.equal(bad('D:\\Игры\\EmberBlock'), '');
});

test('установка всегда в подпапку EmberBlock', () => {
  const f = p => core.installDirFor(p, { P: W });
  assert.equal(f('D:\\Games'), 'D:\\Games\\EmberBlock');
  assert.equal(f('D:\\Games\\EmberBlock'), 'D:\\Games\\EmberBlock');
  assert.equal(f('D:\\Games\\emberblock\\'), 'D:\\Games\\emberblock');
  assert.equal(f('  '), '');
  assert.equal(core.defaultInstallDir('C:\\Users\\K\\AppData\\Local', W), 'C:\\Users\\K\\AppData\\Local\\Programs\\EmberBlock');
});

test('запись в «Приложения и функции»: значения, кавычки в команде удаления, разбор reg query', () => {
  const exe = 'D:\\Games\\EmberBlock\\EmberBlock.exe';
  const e = Object.fromEntries(core.registryEntries({ dir: 'D:\\Games\\EmberBlock', exe, version: '0.3.0', sizeBytes: 320 * 1048576, now: new Date(2027, 0, 1), P: W }).map(([k, t, v]) => [k, [t, v]]));
  assert.deepEqual(e.UninstallString, ['REG_SZ', `"${exe}" --uninstall`]);
  assert.deepEqual(e.DisplayIcon, ['REG_SZ', exe + ',0']);
  assert.deepEqual(e.InstallDate, ['REG_SZ', '20270101']); assert.deepEqual(e.EstimatedSize, ['REG_DWORD', '327680']); assert.equal(e.DisplayName[1], 'EmberBlock New Era');
  assert.deepEqual(core.regAddArgs(['DisplayName', 'REG_SZ', 'X']), ['add', core.UNINSTALL_KEY, '/v', 'DisplayName', '/t', 'REG_SZ', '/d', 'X', '/f']);
  assert.deepEqual(core.regDeleteArgs(), ['delete', core.UNINSTALL_KEY, '/f']); assert.ok(core.UNINSTALL_KEY.startsWith('HKCU\\'));
  const out = '\r\nHKEY_CURRENT_USER\\Software\\...\\EmberBlock\r\n    InstallLocation    REG_SZ    D:\\My Games\\EmberBlock\r\n    DisplayVersion    REG_SZ    0.3.0\r\n';
  assert.deepEqual(core.parseRegQuery(out), { InstallLocation: 'D:\\My Games\\EmberBlock', DisplayVersion: '0.3.0' });
  const sc = core.shortcutSpecs({ exe, dir: 'D:\\Games\\EmberBlock', desktopDir: 'C:\\Users\\K\\Desktop', programsDir: 'C:\\Menu\\Programs', desktop: true, startMenu: false, P: W });
  assert.deepEqual(sc.map(s => s.path), ['C:\\Users\\K\\Desktop\\EmberBlock.lnk']); assert.equal(sc[0].target, exe);
});

test('установка: копирует файлы, пишет install.json, ярлыки и реестр, прогресс растёт до 100', async () => {
  const src = tmp(), dest = path.join(tmp(), 'EmberBlock');
  write(path.join(src, 'EmberBlock.exe'), 'exe'); write(path.join(src, 'resources', 'app.asar'), 'a'.repeat(5000)); write(path.join(src, 'locales', 'ru.pak'), 'ru');
  const sys = fakeSys(), seen = [];
  const r = await core.runInstall({ srcDir: src, destDir: dest, version: '0.3.0', desktopDir: '/d', programsDir: '/p', desktop: true, startMenu: true }, sys, e => seen.push(e));
  assert.equal(fs.readFileSync(path.join(dest, 'resources', 'app.asar'), 'utf8').length, 5000);
  assert.ok(fs.existsSync(path.join(dest, 'locales', 'ru.pak')));
  const mark = JSON.parse(fs.readFileSync(path.join(dest, core.MARKER), 'utf8')); assert.equal(mark.version, '0.3.0'); assert.equal(mark.installDir, dest);
  assert.deepEqual(sys.calls.map(c => c[0]), ['stop', 'shortcut', 'shortcut', 'register']);
  assert.equal(sys.calls[3][1].find(x => x[0] === 'InstallLocation')[2], dest);
  const pct = seen.map(e => e.percent); assert.deepEqual(pct, [...pct].sort((a, b) => a - b)); assert.equal(pct.at(-1), 100); assert.equal(r.exe, path.join(dest, 'EmberBlock.exe'));
  // чужая непустая папка не трогается
  const foreign = tmp(); write(path.join(foreign, 'my-file.txt'), 'important');
  await assert.rejects(core.runInstall({ srcDir: src, destDir: foreign, version: '1' }, fakeSys()), /не пустая/);
  assert.equal(fs.readFileSync(path.join(foreign, 'my-file.txt'), 'utf8'), 'important');
});

const boomFs = (bad, extra = {}) => ({ ...fs.promises, copyFile: async (a, b) => { if (String(a).endsWith(bad)) throw Object.assign(new Error('disk error'), { code: 'EIO' }); return fs.promises.copyFile(a, b); }, ...extra });

test('установка: сбой копирования на чистой установке не оставляет мусор', async () => {
  const src = tmp(); write(path.join(src, 'EmberBlock.exe'), 'new'); write(path.join(src, 'boom.bin'), 'x');
  const dest = path.join(tmp(), 'EmberBlock');
  await assert.rejects(core.runInstall({ srcDir: src, destDir: dest, version: '1', fsx: boomFs('boom.bin') }, fakeSys()), /disk error/);
  assert.equal(fs.existsSync(dest), false);
});

test('обновление: старая версия остаётся целой, пока новая не скопирована; при сбое ничего не потеряно', async () => {
  const src = tmp(); write(path.join(src, 'EmberBlock.exe'), 'NEW'); write(path.join(src, 'resources', 'app.asar'), 'NEW-ASAR'); write(path.join(src, 'boom.bin'), 'x');
  const dest = path.join(tmp(), 'EmberBlock');
  write(path.join(dest, 'EmberBlock.exe'), 'OLD'); write(path.join(dest, 'resources', 'app.asar'), 'OLD-ASAR'); write(path.join(dest, core.MARKER), '{"version":"0.2.0"}');
  await assert.rejects(core.runInstall({ srcDir: src, destDir: dest, version: '0.3.0', fsx: boomFs('boom.bin') }, fakeSys()), /disk error/);
  assert.equal(fs.readFileSync(path.join(dest, 'EmberBlock.exe'), 'utf8'), 'OLD');                       // прежняя установка нетронута
  assert.equal(fs.readFileSync(path.join(dest, 'resources', 'app.asar'), 'utf8'), 'OLD-ASAR');
  assert.equal(fs.existsSync(dest + '.new'), false); assert.equal(fs.existsSync(dest + '.old'), false);  // и временных папок не осталось
  assert.equal(JSON.parse(fs.readFileSync(path.join(dest, core.MARKER), 'utf8')).version, '0.2.0');
});

test('обновление: успех заменяет версию и убирает старые файлы; Проводник держит папку - обновляем на месте', async () => {
  const src = tmp(); write(path.join(src, 'EmberBlock.exe'), 'new'); write(path.join(src, 'resources', 'app.asar'), 'new');
  const mk = () => { const d = path.join(tmp(), 'EmberBlock'); write(path.join(d, 'EmberBlock.exe'), 'old'); write(path.join(d, 'old-dll.dll'), 'stale'); write(path.join(d, core.MARKER), '{"version":"1"}'); return d; };
  const check = (d, v) => { assert.equal(fs.readFileSync(path.join(d, 'EmberBlock.exe'), 'utf8'), 'new'); assert.equal(fs.existsSync(path.join(d, 'old-dll.dll')), false); assert.equal(JSON.parse(fs.readFileSync(path.join(d, core.MARKER), 'utf8')).version, v); assert.equal(fs.existsSync(d + '.new'), false); assert.equal(fs.existsSync(d + '.old'), false); };
  const a = mk(); const sys = fakeSys(); await core.runInstall({ srcDir: src, destDir: a, version: '2', desktop: false, startMenu: false }, sys); check(a, '2');
  assert.equal(sys.calls.some(c => c[0] === 'shortcut'), false);
  const b = mk(); const locked = { ...fs.promises, rename: async (x, y) => { if (x === b) throw Object.assign(new Error('busy'), { code: 'EBUSY' }); return fs.promises.rename(x, y); } };
  await core.runInstall({ srcDir: src, destDir: b, version: '3', fsx: locked, desktop: false, startMenu: false }, fakeSys()); check(b, '3');
});

test('установка: ярлыки и реестр не критичны, старая запись NSIS убирается, места не хватает - понятная ошибка', async () => {
  const src = tmp(); write(path.join(src, 'EmberBlock.exe'), 'x');
  const dest = path.join(tmp(), 'EmberBlock'); write(path.join(dest, core.LEGACY_UNINSTALLER), 'u'); write(path.join(dest, 'EmberBlock.exe'), 'old');
  const sys = fakeSys({ register: () => { throw new Error('reg'); }, shortcut: () => { throw new Error('lnk'); } });
  const r = await core.runInstall({ srcDir: src, destDir: dest, version: '1', desktopDir: '/d', programsDir: '/p' }, sys);
  assert.equal(fs.readFileSync(path.join(dest, 'EmberBlock.exe'), 'utf8'), 'x'); assert.equal(fs.existsSync(path.join(dest, core.LEGACY_UNINSTALLER)), false); // установщик NSIS ушёл вместе со старой версией
  assert.ok(sys.calls.some(c => c[0] === 'forgetLegacy')); assert.equal(sys.calls.some(c => c[0] === 'legacy'), false);
  assert.equal(r.warnings.length, 3); assert.ok(r.warnings.some(w => /Приложения/.test(w))); assert.ok(fs.existsSync(path.join(dest, core.MARKER)));
  const tiny = { ...fs.promises, statfs: async () => ({ bavail: 1, bsize: 1 }) };
  await assert.rejects(core.runInstall({ srcDir: src, destDir: path.join(tmp(), 'EmberBlock'), version: '1', fsx: tiny }, fakeSys()), /мало|Недостаточно места/);
});

test('Electron: копирование идёт через original-fs, иначе app.asar принимается за папку (EISDIR)', () => {
  const Module = require('node:module'), orig = Module._load, marker = { ...fs, promises: fs.promises, isOriginal: true };
  Module._load = function (req, ...r) { return req === 'original-fs' ? marker : orig.call(this, req, ...r); };
  const file = require.resolve('../src/setup/core.js'); const saved = require.cache[file]; delete require.cache[file];
  try { assert.equal(require(file)._fs.isOriginal, true); } finally { Module._load = orig; delete require.cache[file]; if (saved) require.cache[file] = saved; }
  assert.ok(core._fs.promises); // в обычном Node остаётся fs
});

test('удаление: план не трогает лишнего (.minecraft только по галочке, сборки только по списку)', () => {
  const protect = ['C:\\Users\\K', 'C:\\Users\\K\\AppData\\Roaming'];
  const base = { installDir: 'C:\\Users\\K\\AppData\\Local\\Programs\\EmberBlock', dataDir: 'C:\\Users\\K\\AppData\\Roaming\\EmberblockNewEra', gameDir: 'C:\\Users\\K\\AppData\\Roaming\\.minecraft', protect, P: W };
  assert.deepEqual(core.planUninstall(base).map(i => i.id), ['app', 'data']);
  assert.deepEqual(core.planUninstall({ ...base, removeGame: true }).map(i => i.id), ['app', 'data', 'game']);
  assert.deepEqual(core.planUninstall({ ...base, keepData: true }).map(i => i.id), ['app']);
  const inst = core.planUninstall({ ...base, instancesDir: 'D:\\Games\\Builds', buildIds: ['b1', '..\\..\\Windows', 'моя', 'ok.2'] });
  assert.deepEqual(inst.filter(i => i.id === 'instance').map(i => i.path), ['D:\\Games\\Builds\\b1', 'D:\\Games\\Builds\\ok.2']); // чужие и опасные id отброшены
  assert.equal(core.planUninstall({ ...base, instancesDir: 'C:\\Users\\K\\AppData\\Roaming\\EmberblockNewEra\\instances', buildIds: ['b1'] }).some(i => i.id === 'instance'), false); // уже внутри данных
  assert.ok(core.planUninstall({ ...base, gameDir: 'C:\\Users\\K', removeGame: true }).find(i => i.id === 'game').blocked); // личная папка защищена
  assert.equal(core.planUninstall(base)[0].blocked, '');
});

test('удаление: стирает данные, сборки и ярлыки, программу оставляет на после выхода, запрещённое не трогает', async () => {
  const root = tmp(), app = path.join(root, 'EmberBlock'), data = path.join(root, 'data'), inst = path.join(root, 'builds'), lnk = path.join(root, 'EmberBlock.lnk');
  write(path.join(app, 'EmberBlock.exe')); write(path.join(data, 'settings.json')); write(path.join(data, 'instances', 'b1', 'saves', 'w', 'level.dat'));
  write(path.join(inst, 'b2', 'mods', 'm.jar')); write(path.join(inst, 'other-user-file.txt'), 'mine'); write(lnk);
  const items = core.planUninstall({ installDir: app, dataDir: data, instancesDir: inst, buildIds: ['b2'], protect: [] });
  const sys = fakeSys(), seen = [];
  const r = await core.runUninstall({ items, shortcuts: [lnk] }, sys, e => seen.push(e));
  assert.equal(fs.existsSync(data), false); assert.equal(fs.existsSync(path.join(inst, 'b2')), false); assert.equal(fs.existsSync(lnk), false);
  assert.equal(fs.readFileSync(path.join(inst, 'other-user-file.txt'), 'utf8'), 'mine'); // чужое в папке сборок осталось
  assert.ok(fs.existsSync(path.join(app, 'EmberBlock.exe'))); assert.deepEqual(r.later, [app]); assert.deepEqual(r.failed, []);
  assert.deepEqual(sys.calls.map(c => c[0]), ['stop', 'unregister']); assert.equal(sys.calls[0][1], app); assert.equal(seen.at(-1).percent, 100);
  // запрещённая цель попадает в failed и не удаляется
  const keep = tmp(); write(path.join(keep, 'precious.txt'));
  const r2 = await core.runUninstall({ items: core.planUninstall({ installDir: app, dataDir: keep, protect: [keep] }), shortcuts: [] }, fakeSys());
  assert.equal(r2.failed.length, 1); assert.ok(fs.existsSync(path.join(keep, 'precious.txt')));
});

test('команда финального удаления: экранирование и защита от опасных путей', () => {
  const c = core.cleanupCommand(['C:\\Users\\R&D\\EmberBlock', 'C:\\Temp\\EmberBlockSetup-uninstall']);
  assert.equal((c.match(/rmdir \/s \/q/g) || []).length, 4);                 // две попытки для двух папок
  assert.ok(c.startsWith('powershell -NoProfile -Command Start-Sleep 3 & rmdir /s /q "C:\\Users\\R&D\\EmberBlock"'));
  assert.throws(() => core.cleanupCommand(['C:\\a"b'])); assert.throws(() => core.cleanupCommand(['C:\\%TEMP%\\x'])); assert.throws(() => core.cleanupCommand(['']));
});

test('Windows: закрытие процессов, реестр, ярлыки и старый установщик вызывают нужные команды', async () => {
  const calls = [], exec = (file, args, opts, cb) => { calls.push({ file, args, env: opts.env }); cb(null, file === 'reg' && args[0] === 'query' ? '    InstallLocation    REG_SZ    D:\\G\\EmberBlock\r\n    DisplayVersion    REG_SZ    0.3.0\r\n' : '', ''); };
  const made = []; const shell = { writeShortcutLink: (...a) => { made.push(a); return true; } };
  const sys = createWindowsSys({ shell, exec, ownPid: 4242, env: { A: '1' }, wait: async () => {} });
  await sys.stopRunning('D:\\G\\EmberBlock');
  assert.equal(calls[0].file, 'powershell.exe'); assert.equal(calls[0].env.EB_DIR, 'D:\\G\\EmberBlock'); assert.equal(calls[0].env.EB_PID, '4242');
  assert.match(STOP_SCRIPT, /ParentProcessId -ne \$me/); assert.match(STOP_SCRIPT, /StartsWith\(\$d/);
  await sys.register([['DisplayName', 'REG_SZ', 'X']]); assert.deepEqual(calls.at(-1).args, core.regAddArgs(['DisplayName', 'REG_SZ', 'X']));
  await sys.unregister(); assert.deepEqual(calls.at(-1).args, core.regDeleteArgs());
  assert.deepEqual(await sys.queryInstall(), { dir: 'D:\\G\\EmberBlock', version: '0.3.0' });
  await sys.forgetLegacy(); assert.equal(calls.at(-1).file, 'powershell.exe'); assert.match(calls.at(-1).args.join(' '), /Uninstall EmberBlock\.exe/);
  const dir = tmp(); await sys.shortcut({ path: path.join(dir, 'sub', 'EmberBlock.lnk'), target: 'T', cwd: 'C', description: 'D', icon: 'T', iconIndex: 0 });
  assert.equal(made[0][1], 'create'); assert.equal(made[0][2].target, 'T');
  const bad = createWindowsSys({ shell: { writeShortcutLink: () => false }, exec, wait: async () => {} });
  await assert.rejects(bad.shortcut({ path: path.join(dir, 'x.lnk'), target: 'T' }), /ярлык/);
  const noReg = createWindowsSys({ shell, exec: (f, a, o, cb) => cb(new Error('not found')), wait: async () => {} }); assert.equal(await noReg.queryInstall(), null);
  assert.equal(await createDrySys(async () => {}).queryInstall(), null);
});

test('цепочка обновлений: 0.2.0 (NSIS) -> 0.3.0 -> 0.3.1; в конце одна запись, одна папка, без остатков и со старыми данными', async () => {
  const root = tmp(), dest = path.join(root, 'EmberBlock'), data = path.join(root, 'EmberblockNewEra');
  write(path.join(data, 'account.json'), 'acc'); write(path.join(data, 'worlds', 'w1', 'level.dat'), 'w');
  write(path.join(dest, core.LEGACY_UNINSTALLER), 'u'); write(path.join(dest, 'EmberBlock.exe'), 'v020'); write(path.join(dest, 'old-only.dll'), 'gone');
  const reg = new Map([['QuietUninstallString', 'old'], ['DisplayVersion', '0.2.0']]);
  const sys = fakeSys({ unregister: () => reg.clear(), register: entries => { for (const [k, , v] of entries) reg.set(k, v); } });
  for (const [ver, exeBody] of [['0.3.0', 'v030'], ['0.3.1', 'v031']]) {
    const src = tmp(); write(path.join(src, 'EmberBlock.exe'), exeBody); write(path.join(src, 'resources', 'app.asar'), exeBody);
    await core.runInstall({ srcDir: src, destDir: dest, version: ver, desktopDir: path.join(root, 'd'), programsDir: path.join(root, 'p') }, sys);
    assert.equal(fs.readFileSync(path.join(dest, 'EmberBlock.exe'), 'utf8'), exeBody);
    assert.equal(reg.get('DisplayVersion'), ver); assert.equal(reg.has('QuietUninstallString'), false, 'остатки записи NSIS стёрты');
    assert.match(reg.get('UninstallString'), /--uninstall/);
  }
  assert.deepEqual(fs.readdirSync(root).sort(), ['EmberBlock', 'EmberblockNewEra'], 'нет EmberBlock.new / EmberBlock.old');
  assert.equal(fs.existsSync(path.join(dest, core.LEGACY_UNINSTALLER)), false); assert.equal(fs.existsSync(path.join(dest, 'old-only.dll')), false);
  assert.equal(fs.readFileSync(path.join(data, 'account.json'), 'utf8'), 'acc'); assert.ok(fs.existsSync(path.join(data, 'worlds', 'w1', 'level.dat')));
});
