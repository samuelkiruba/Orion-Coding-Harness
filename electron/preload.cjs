const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('orionDesktop', {
  isDesktop: true,
  selectWorkspace: currentPath => ipcRenderer.invoke('orion:select-workspace', currentPath),
  getDroppedPath: file => webUtils.getPathForFile(file)
});
