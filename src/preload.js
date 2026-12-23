const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('windowControls', {
  minimize: () => ipcRenderer.send('window:minimize'),
  toggleMaximize: () => ipcRenderer.invoke('window:toggle-maximize'),
  isMaximized: () => ipcRenderer.invoke('window:is-maximized'),
  close: () => ipcRenderer.send('window:close'),
  capture: () => ipcRenderer.invoke('window:capture'),
  onMaximizedState: callback => {
    if (typeof callback !== 'function') return () => {};
    const listener = (_event, maximized) => callback(!!maximized);
    ipcRenderer.on('window:maximize-state', listener);
    return () => ipcRenderer.removeListener('window:maximize-state', listener);
  }
});
