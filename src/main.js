const { app, BrowserWindow, protocol, shell, session, net, dialog, ipcMain, Tray, Menu, nativeImage } = require('electron');
const path = require('path');
const { spawn } = require('child_process');
const { createBackend } = require('./backend');
const { createTrayController } = require('./tray');

app.setPath('userData', path.join(app.getPath('appData'), 'EmberblockNewEra'));
protocol.registerSchemesAsPrivileged([{ scheme: 'ember', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);

let win = null, trayCtl = null, backend = null;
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
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  win.removeMenu();
  /* ссылки открываются в обычном браузере, само окно никуда не уходит */
  win.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://')) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('ember://app/')) e.preventDefault(); });
  win.loadURL('ember://app/');
  const sendMaxState = () => win?.webContents.send('window:maximize-state', win.isMaximized());
  win.on('maximize', sendMaxState); win.on('unmaximize', sendMaxState);
  win.on('close', e => { trayCtl?.onClose(e); });
  win.on('closed', () => { win = null; });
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
      installUpdate: file => { try { require('child_process').spawn(file, [], { detached: true, stdio: 'ignore' }).unref(); } catch { shell.openPath(file); } setTimeout(() => app.quit(), 300); },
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
  app.on('before-quit', () => { trayCtl?.markQuitting(); });
  app.on('window-all-closed', () => app.quit());
}
