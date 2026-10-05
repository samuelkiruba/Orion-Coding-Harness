const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('orionDesktop', {
  isDesktop: true,
  selectWorkspace: currentPath => ipcRenderer.invoke('orion:select-workspace', currentPath)
});
