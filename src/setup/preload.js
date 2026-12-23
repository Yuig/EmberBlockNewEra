const { contextBridge, ipcRenderer } = require('electron');
const call = name => (...a) => ipcRenderer.invoke('setup:' + name, ...a);
contextBridge.exposeInMainWorld('setup', {
  init: call('init'), check: call('check'), pickDir: call('pick-dir'), install: call('install'), finish: call('finish'),
  uninstallInfo: call('uninstall-info'), uninstall: call('uninstall'),
  minimize: () => ipcRenderer.send('setup:minimize'), close: () => ipcRenderer.send('setup:close'),
  onProgress: cb => { if (typeof cb !== 'function') return () => {}; const l = (_e, ev) => cb(ev); ipcRenderer.on('setup:progress', l); return () => ipcRenderer.removeListener('setup:progress', l); }
});
