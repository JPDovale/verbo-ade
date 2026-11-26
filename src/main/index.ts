import { app, BrowserWindow, ipcMain, shell } from 'electron';
import { join } from 'node:path';
import { electronApp, is, optimizer } from '@electron-toolkit/utils';
import icon from '../../resources/icon.png?asset';
import { readEnv } from './shared/config/env';
import { VersionsHandler } from './modules/system/handlers/versions.handler';
import { VersionsService } from './modules/system/services/versions.service';
import { ElectronAdapter } from './shared/providers/ipc/adapters/electron.adapter';
import { ProcessAdapter } from './shared/providers/runtime/adapters/process.adapter';

/** A montagem: o único lugar que cria adapters, services e handlers (IMAGO-S007). */
function serveIpc(): void {
  const runtime = new ProcessAdapter(process.versions);
  const ipc = new ElectronAdapter(ipcMain);
  const served = ipc.serve([new VersionsHandler(new VersionsService(runtime))]);
  if (!served.ok) throw new Error(served.error.message);
}

function createWindow(): void {
  const window = new BrowserWindow({
    width: 900,
    height: 670,
    show: false,
    autoHideMenuBar: true,
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
    },
  });
  window.on('ready-to-show', () => window.show());
  window.webContents.setWindowOpenHandler((details) => {
    void shell.openExternal(details.url);
    return { action: 'deny' };
  });
  const rendererUrl = readEnv().ELECTRON_RENDERER_URL;
  if (is.dev && rendererUrl) void window.loadURL(rendererUrl);
  else void window.loadFile(join(__dirname, '../renderer/index.html'));
}

void app.whenReady().then(() => {
  electronApp.setAppUserModelId('com.jpdovale.imago');
  app.on('browser-window-created', (_, window) => optimizer.watchWindowShortcuts(window));
  serveIpc();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
