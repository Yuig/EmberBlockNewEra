const { app, BrowserWindow, protocol, shell, session, net, dialog, ipcMain, Tray, Menu, nativeImage } = require('electron');
const path = require('path');
const { spawn } = require('child_process');
const { createBackend } = require('./backend');
const { createTrayController } = require('./tray');
const { createSleepController } = require('./sleepctl');
const memory = require('./memory');

/* экономия памяти: Chromium не греет запасной процесс интерфейса и не лезёт в сеть без дела;
   V8 интерфейса копит меньше мусора (--js-flags действует на окна, главного процесса это не касается) */
app.commandLine.appendSwitch('disable-features', 'SpareRendererForSitePerProcess,MediaRouter,Translate,OptimizationHints');
app.commandLine.appendSwitch('disable-background-networking');
app.commandLine.appendSwitch('js-flags', '--max-old-space-size=256 --optimize-for-size');

app.setPath('userData', path.join(app.getPath('appData'), 'EmberblockNewEra'));
protocol.registerSchemesAsPrivileged([{ scheme: 'ember', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);

let win = null, trayCtl = null, backend = null, sleeping = false;
const settingsNow = () => { try { return backend ? backend.state().settings || {} : {}; } catch { return {}; } };

/* освободить память: кэш Chromium, мусор в главном процессе, затем (через пару секунд) рабочий набор всех процессов лаунчера */
let trimTimer = null;
function trimMemory(label) {
  try { session.defaultSession.clearCache().catch(() => {}); session.defaultSession.clearCodeCaches({}).catch(() => {}); } catch {}
  memory.collectGarbage();
  clearTimeout(trimTimer);
  trimTimer = setTimeout(async () => {
    memory.collectGarbage();
    try { await memory.trimWorkingSet(app.getAppMetrics().map(m => m.pid)); } catch {}
    try { trayCtl?.setTip(label + ' · ≈' + memory.totalMB(app.getAppMetrics()) + ' МБ'); } catch {}
  }, 3000);
  if (trimTimer.unref) trimTimer.unref();
}

/* глубокий сон: скрыт или свёрнут 5 минут, и окно закрывается совсем, остаются значок и главный процесс */
const sleepCtl = createSleepController({
  enabled: () => settingsNow().ramSleep !== '0',
  hasTray: () => !!trayCtl && settingsNow().tray !== '0',
  onLight: () => trimMemory('EmberBlock в фоне'),
  onDeep: () => {
    sleeping = true;
    const w = win; win = null;
    if (w && !w.isDestroyed()) w.destroy(); /* destroy обходит перехват закрытия, окно действительно исчезает */
    trayCtl?.refresh();
    trimMemory('EmberBlock спит');
  },
  onWake: () => { sleeping = false; trayCtl?.setTip('EmberBlock'); },
  onAwake: () => { trayCtl?.setTip('EmberBlock'); },
});
/* игра живёт отдельно от лаунчера; команду с токеном никуда не записываем */
const startGame = (file, args, cwd, onExit) => new Promise((ok, fail) => {
  const p = spawn(file, args, { cwd, detached: true, stdio: 'ignore', shell: false });
  p.once('error', () => fail(new Error('Не получилось запустить Java')));
  p.once('spawn', () => { p.unref(); ok(); });
  p.once('exit', (code, signal) => { try { onExit?.(signal ? 1 : code); } catch {} });
});
ipcMain.on('window:minimize', () => win?.minimize());
ipcMain.handle('window:is-maximized', () => !!win?.isMaximized());
ipcMain.handle('window:toggle-maximize', () => {
  if (!win) return false;
  if (win.isMaximized()) win.unmaximize(); else win.maximize();
  return win.isMaximized();
});
ipcMain.on('window:close', () => win?.close());
/* «глаза» Ember: снимок окна лаунчера, только по запросу интерфейса после согласия игрока */
ipcMain.handle('window:capture', async () => {
  if (!win || win.isDestroyed()) return '';
  let img = await win.webContents.capturePage();
  if (img.getSize().width > 1280) img = img.resize({ width: 1280 });
  return 'data:image/jpeg;base64,' + img.toJPEG(72).toString('base64');
});


function createWindow() {
  win = new BrowserWindow({
    width: 1200, height: 760, minWidth: 900, minHeight: 600, backgroundColor: '#100e1c',
    title: 'EmberBlock Launcher', icon: path.join(__dirname, '..', 'ui', 'assets', 'logo.png'), frame: false, autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, backgroundThrottling: true },
  });
  win.removeMenu();
  sleepCtl.back(); /* окно создано заново: лаунчер проснулся */
  /* ссылки открываются в обычном браузере, само окно никуда не уходит */
  win.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://')) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('ember://app/')) e.preventDefault(); });
  win.loadURL('ember://app/');
  const sendMaxState = () => win?.webContents.send('window:maximize-state', win.isMaximized());
  win.on('maximize', sendMaxState); win.on('unmaximize', sendMaxState);
  /* скрыт к часам или свёрнут: через 5 минут окно закроется, пока же интерфейс просто стоит */
  win.on('hide', () => sleepCtl.away('hidden'));
  win.on('minimize', () => sleepCtl.away('minimized'));
  win.on('show', () => { if (win && !win.isMinimized()) sleepCtl.back(); });
  win.on('restore', () => sleepCtl.back());
  win.on('close', e => { trayCtl?.onClose(e); });
  const me = win; me.on('closed', () => { if (win === me) win = null; }); /* закрытие старого окна не должно обнулить новое */
  return win;
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (trayCtl) trayCtl.show(); else if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    backend = createBackend({
      dataDir: app.getPath('userData'),
      uiDir: path.join(__dirname, '..', 'ui'),
      openPath: async p => { const err = await shell.openPath(p); if (err) throw new Error(err); },
      trash: p => shell.trashItem(p),
      startGame,
      pickFolder: async () => { const r = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'] }); return r.canceled ? '' : r.filePaths[0] || ''; },
      fetchImpl: (url, opt) => net.fetch(url, opt),
      /* запуск скачанного установщика обновления и выход из лаунчера */
      installUpdate: (file, opts = {}) => {
        const cp = require('child_process');
        /* откат на 0.2.x: чистая замена программы, данные игрока остаются (см. swapScript) */
        if (opts.rollback && process.platform === 'win32' && app.isPackaged && require('./setup/core').needsSwap(opts.version)) {
          try {
            const core = require('./setup/core'), fs = require('fs'), os = require('os');
            const dir = path.dirname(process.execPath), appData = app.getPath('appData'), local = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
            const lnk = n => path.join(n, core.APP_NAME + '.lnk');
            const script = core.swapScript({ installDir: dir, installer: file, exeName: path.basename(process.execPath), dataDir: app.getPath('userData'),
              shortcuts: [lnk(app.getPath('desktop')), lnk(path.join(appData, 'Microsoft', 'Windows', 'Start Menu', 'Programs'))],
              protect: [os.homedir(), appData, local, app.getPath('desktop'), app.getPath('documents'), app.getPath('downloads'), process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.SystemRoot] });
            const bat = path.join(os.tmpdir(), 'emberblock-rollback.cmd'); fs.writeFileSync(bat, script, 'ascii');
            cp.spawn('cmd.exe', ['/d', '/c', bat], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
            setTimeout(() => app.quit(), 300); return;
          } catch { /* не вышло подготовить замену: ниже обычный запуск установщика */ }
        }
        try { cp.spawn(file, ['--update'], { detached: true, stdio: 'ignore' }).unref(); } catch { shell.openPath(file); } setTimeout(() => app.quit(), 300);
      },
      /* согласие на действия Ember показывается карточкой внутри лаунчера; план хранится в backend */
      skinAgentPath: app.isPackaged
        ? path.join(process.resourcesPath, 'app.asar.unpacked', 'src', 'skin-agent.jar')
        : path.join(__dirname, 'skin-agent.jar'),
    });
    protocol.handle('ember', req => backend.handle(req));
    /* микрофон нужен только для голоса Ember и только нашему окну; камеру и экран не разрешаем */
    const micOnly = d => d?.mediaTypes?.length ? d.mediaTypes.every(t => t === 'audio') : true;
    session.defaultSession.setPermissionRequestHandler((_wc, perm, cb, details) => cb(perm === 'clipboard-sanitized-write' || (perm === 'media' && micOnly(details) && String(details?.requestingUrl || '').startsWith('ember://app/'))));
    session.defaultSession.setPermissionCheckHandler((_wc, perm, origin) => perm === 'clipboard-sanitized-write' || (perm === 'media' && String(origin).startsWith('ember://app')));
    createWindow();
    const iconPath = path.join(__dirname, '..', 'ui', 'assets', 'logo.png');
    const api = async (route, method = 'GET') => (await backend.handle(new Request('ember://app/api/' + route, { method, headers: { 'X-Ember': '1' } }))).json();
    trayCtl = createTrayController({
      Tray, Menu, nativeImage, iconPath,
      getWin: () => win, createWin: createWindow,
      getState: () => backend.state(),
      playBuild: async id => { try { await api('play?build=' + encodeURIComponent(id), 'POST'); } catch {} },
      quitApp: () => app.quit(),
    });
    try { trayCtl.create(); } catch { trayCtl = null; }
  });
  app.on('before-quit', () => { sleepCtl.stop(); trayCtl?.markQuitting(); });
  app.on('window-all-closed', () => { if (!sleeping) app.quit(); }); /* во сне окон нет, но лаунчер жив: он в трее */
}
