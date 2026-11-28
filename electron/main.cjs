const { app, BrowserWindow, dialog, ipcMain, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const CONFIG = path.join(os.homedir(), '.orion-coding-harness');
const SETTINGS = path.join(CONFIG, 'settings.json');
let mainWindow;
let stopServer;

async function chooseInitialWorkspace() {
  try {
    const saved = JSON.parse(fs.readFileSync(SETTINGS, 'utf8'));
    if (saved.workspace && fs.existsSync(saved.workspace)) return saved.workspace;
  } catch {}
  const pick = await dialog.showOpenDialog({
    title: 'Choose your Orion project',
    defaultPath: app.getPath('documents'),
    properties: ['openDirectory', 'createDirectory'],
    buttonLabel: 'Open project'
  });
  if (!pick.canceled && pick.filePaths[0]) return pick.filePaths[0];
  return app.getPath('documents');
}

async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try {
      const response = await fetch('http://127.0.0.1:4177/api/status');
      if (response.ok) return;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  throw new Error('Orion local service did not start.');
}

async function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1480,
    height: 940,
    minWidth: 1024,
    minHeight: 680,
    backgroundColor: '#10100f',
    title: 'Orion',
    icon: path.join(__dirname, '..', app.isPackaged ? 'dist' : 'public', 'orion-logo.svg'),
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });
  if (process.env.ORION_DEV_URL || process.argv.includes('--dev')) await mainWindow.loadURL(process.env.ORION_DEV_URL || 'http://127.0.0.1:5173');
  else await mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
}

app.whenReady().then(async () => {
  app.setAppUserModelId('com.orion.codingharness');
  const workspace = await chooseInitialWorkspace();
  process.env.ORION_WORKSPACE = workspace;
  const { startServer } = await import('../server/index.js');
  stopServer = await startServer({ port: 4177 });
  await waitForServer();
  ipcMain.handle('orion:select-workspace', async (_event, currentPath) => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Choose Orion workspace',
      defaultPath: currentPath || app.getPath('documents'),
      properties: ['openDirectory', 'createDirectory'],
      buttonLabel: 'Use this workspace'
    });
    return result.canceled ? null : result.filePaths[0];
  });
  await createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
}).catch(error => {
  dialog.showErrorBox('Orion could not start', error.stack || String(error));
  app.quit();
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('before-quit', () => { if (stopServer) stopServer(); });
