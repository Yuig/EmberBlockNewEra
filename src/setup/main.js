'use strict';
/* Окна установщика и деинсталлятора. Запускается из src/main.js, когда это не обычный запуск лаунчера. */
const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const os = require('os');
const fs = require('fs');
const { spawn } = require('child_process');
const core = require('./core');
const { createWindowsSys, createDrySys } = require('./windows');

const sleep = ms => new Promise(r => setTimeout(r, ms));
const readJSON = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const friendly = e => (e && ['EACCES', 'EPERM'].includes(e.code) ? 'Нет доступа к этой папке. Выберите другую.' : e && e.code === 'ENOSPC' ? 'На диске закончилось место.' : (e && e.message) || 'Неизвестная ошибка');

function run(flags) {
  const { mode, dry } = flags, isWin = process.platform === 'win32';
  /* окна установки живут в отдельном профиле: так они не мешают запущенному лаунчеру и не держат его файлы */
  app.setPath('userData', path.join(os.tmpdir(), 'EmberBlockSetup-' + mode));
  if (!app.requestSingleInstanceLock()) { app.quit(); return; }

  const execDir = path.dirname(process.execPath), exeName = path.basename(process.execPath);
  const appData = app.getPath('appData'), local = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  const dataDir = path.join(appData, 'EmberblockNewEra');
  const installDir = dry ? path.join(os.tmpdir(), 'EmberBlock-preview', 'EmberBlock') : execDir;
  const programs = path.join(appData, 'Microsoft', 'Windows', 'Start Menu', 'Programs');
  const lnks = () => [path.join(app.getPath('desktop'), core.APP_NAME + '.lnk'), path.join(programs, core.APP_NAME + '.lnk')];
  const protect = () => [os.homedir(), appData, local, app.getPath('desktop'), app.getPath('documents'), app.getPath('downloads'), process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.SystemRoot, process.env.SystemDrive && process.env.SystemDrive + '\\Users'];
  let win = null, busy = false, installed = null, cleanup = [], treeCache = null;
  const sys = dry || !isWin ? createDrySys() : createWindowsSys({ shell });
  const send = ev => { try { win && !win.isDestroyed() && win.webContents.send('setup:progress', ev); } catch {} };
  const srcTree = () => (treeCache = treeCache || core.listTree(execDir));

  async function existingInstall() {
    const q = await sys.queryInstall(); if (!q || !q.dir) return null;
    return (await core.inspectTarget(q.dir).catch(() => 'new')) === 'ours' ? q : null;
  }
  async function simulate(label, steps) { for (let i = 1; i <= steps; i++) { send({ stage: 'copy', percent: Math.round(i / steps * 90), label, file: 'resources/app.asar' }); await sleep(90); } }

  ipcMain.handle('setup:init', async () => {
    const base = { mode, dry, version: app.getVersion(), platform: process.platform };
    if (mode === 'uninstall') return { ...base, installDir };
    const existing = dry ? null : await existingInstall();
    const defaultDir = existing ? existing.dir : core.defaultInstallDir(local);
    return { ...base, update: !!flags.update && !!existing, existing, defaultDir, exeName };
  });

  ipcMain.handle('setup:check', async (_e, input) => {
    const dir = core.installDirFor(input), problem = core.pathProblem(dir, { protect: [...protect(), dataDir] });
    const need = dry ? 320 * 1048576 : Math.round((await srcTree()).bytes * 1.05);
    if (problem) return { dir, problem, need };
    const state = await core.inspectTarget(dir).catch(() => 'new');
    return { dir, need, free: await core.freeBytes(dir), state, problem: state === 'foreign' ? 'Папка не пустая. Выберите пустую или новую папку.' : '' };
  });

  ipcMain.handle('setup:pick-dir', async (_e, current) => {
    const r = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'], defaultPath: current && path.isAbsolute(current) ? current : undefined });
    return r.canceled ? '' : r.filePaths[0] || '';
  });

  ipcMain.handle('setup:install', async (_e, opts = {}) => {
    if (busy) throw new Error('Установка уже идёт');
    busy = true;
    try {
      const dir = core.installDirFor(opts.dir), problem = core.pathProblem(dir, { protect: [...protect(), dataDir] });
      if (problem) throw new Error(problem);
      let desktop = opts.desktop !== false, startMenu = opts.startMenu !== false;
      if (opts.update) { const [d, s] = lnks().map(fs.existsSync); desktop = d; startMenu = s; } /* при обновлении не возвращаем ярлыки, которые игрок удалил */
      if (dry) { await simulate('Копирую файлы…', 24); send({ stage: 'shortcuts', percent: 94, label: 'Создаю ярлыки…' }); await sleep(300); send({ stage: 'register', percent: 97, label: 'Добавляю в список программ Windows…' }); await sleep(300); send({ stage: 'done', percent: 100, label: 'Готово' }); installed = { exe: path.join(dir, exeName), dir, bytes: 320 * 1048576 }; }
      else installed = await core.runInstall({ srcDir: execDir, destDir: dir, exeName, version: app.getVersion(), desktop, startMenu, desktopDir: app.getPath('desktop'), programsDir: programs }, sys, send);
      return { ok: true, dir: installed.dir, warnings: installed.warnings || [] };
    } catch (e) { throw new Error(friendly(e)); }
    finally { busy = false; }
  });

  ipcMain.handle('setup:finish', async (_e, opts = {}) => {
    if (opts.launch && installed && !dry) { try { spawn(installed.exe, [], { cwd: installed.dir, detached: true, stdio: 'ignore' }).unref(); } catch {} }
    setTimeout(() => app.quit(), 150);
  });

  /* ----- деинсталлятор ----- */
  const plan = (o = {}) => {
    const settings = readJSON(path.join(dataDir, 'settings.json'), {}), builds = readJSON(path.join(dataDir, 'builds.json'), { builds: [] });
    const gameDir = settings.gameDir || path.join(appData, '.minecraft');
    return { gameDir, items: core.planUninstall({ installDir, dataDir, gameDir, instancesDir: settings.instancesDir || '', buildIds: (builds.builds || []).map(b => b && b.id), keepData: !!o.keepData, removeGame: !!o.removeGame, protect: protect() }) };
  };
  ipcMain.handle('setup:uninstall-info', async () => {
    if (dry) return { app: { path: installDir, bytes: 312 * 1048576 }, data: { path: dataDir, bytes: 1840 * 1048576 }, game: { path: path.join(appData, '.minecraft'), bytes: 960 * 1048576 } };
    const { gameDir, items } = plan({ removeGame: true }), size = async p => (fs.existsSync(p) ? core.sizeOf(p) : 0);
    const dataItems = items.filter(i => i.id === 'data' || i.id === 'instance');
    return {
      app: { path: installDir, bytes: await size(installDir) },
      data: { path: dataDir, bytes: (await Promise.all(dataItems.map(i => size(i.path)))).reduce((a, b) => a + b, 0) },
      game: { path: gameDir, bytes: await size(gameDir), blocked: items.find(i => i.id === 'game')?.blocked || '' }
    };
  });
  ipcMain.handle('setup:uninstall', async (_e, o = {}) => {
    if (busy) throw new Error('Удаление уже идёт');
    busy = true;
    try {
      if (dry) { for (const [stage, label, pct] of [['stop', 'Закрываю запущенный лаунчер…', 8], ['data', 'Удаляю данные лаунчера…', 45], ['shortcuts', 'Удаляю ярлыки…', 75], ['registry', 'Убираю лаунчер из списка программ…', 90], ['finish', 'Готово', 100]]) { send({ stage, percent: pct, label }); await sleep(450); } return { failed: [] }; }
      const { items } = plan(o), res = await core.runUninstall({ items, shortcuts: lnks() }, sys, send);
      cleanup = [...res.later, path.join(os.tmpdir(), 'EmberBlockSetup-uninstall')];
      return { failed: res.failed };
    } catch (e) { throw new Error(friendly(e)); }
    finally { busy = false; }
  });

  ipcMain.on('setup:minimize', () => win && win.minimize());
  ipcMain.on('setup:close', () => { if (!busy) app.quit(); });

  /* сама папка программы удаляется после выхода: пока exe запущен, Windows его не отдаёт */
  app.on('will-quit', () => {
    if (!cleanup.length || dry || !isWin) return;
    try { spawn('cmd.exe', ['/d', '/s', '/c', '"' + core.cleanupCommand(cleanup) + '"'], { detached: true, stdio: 'ignore', windowsHide: true, windowsVerbatimArguments: true }).unref(); } catch {}
    cleanup = [];
  });
  app.on('window-all-closed', () => app.quit());

  app.whenReady().then(() => {
    win = new BrowserWindow({
      width: 820, height: 540, useContentSize: true, resizable: false, maximizable: false, fullscreenable: false, frame: false, transparent: true, backgroundColor: '#00000000',
      show: false, center: true, title: mode === 'install' ? 'Установка EmberBlock' : 'Удаление EmberBlock', icon: path.join(__dirname, '..', '..', 'ui-setup', 'logo.png'),
      webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false }
    });
    win.removeMenu();
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', e => e.preventDefault());
    win.on('close', e => { if (busy) e.preventDefault(); });
    win.once('ready-to-show', () => win.show());
    win.loadFile(path.join(__dirname, '..', '..', 'ui-setup', 'index.html'), { query: { mode } });
  });
}

module.exports = { run };
