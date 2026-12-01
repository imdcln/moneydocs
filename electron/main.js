'use strict';

const { app, BrowserWindow, shell, Menu } = require('electron');
const { spawn } = require('child_process');
const path = require('path');
const waitOn = require('wait-on');

// ─── Config ──────────────────────────────────────────────────────────────────
const PORT = 3000;
const APP_URL = `http://localhost:${PORT}`;
const IS_DEV = process.env.NODE_ENV === 'development';
const IS_PACKAGED = app.isPackaged;

let mainWindow = null;
let nextServer = null;

// ─── Next.js server ──────────────────────────────────────────────────────────
function startNextServer() {
  return new Promise((resolve, reject) => {
    // In packaged mode: use bundled standalone server
    // In dev mode:      use `next start` from project root
    let serverScript, serverArgs, serverCwd;

    if (IS_PACKAGED) {
      // electron-builder copies the standalone output next to the app
      const resourcesPath = process.resourcesPath;
      serverCwd = path.join(resourcesPath, 'app');
      serverScript = process.execPath; // node is not available; use next's server.js
      // standalone output has server.js at root
      const serverJs = path.join(resourcesPath, 'app', 'server.js');
      nextServer = spawn(process.execPath, [serverJs], {
        cwd: serverCwd,
        env: {
          ...process.env,
          PORT: String(PORT),
          NODE_ENV: 'production',
          ELECTRON: '1',
        },
        stdio: 'pipe',
      });
    } else {
      // Dev mode — run `next start` from project root
      const projectRoot = path.join(__dirname, '..');
      const nextBin = path.join(projectRoot, 'node_modules', '.bin', 'next');
      nextServer = spawn('node', [nextBin, 'start', '--port', String(PORT)], {
        cwd: projectRoot,
        env: {
          ...process.env,
          PORT: String(PORT),
          NODE_ENV: 'production',
          ELECTRON: '1',
        },
        stdio: 'pipe',
        shell: process.platform === 'win32',
      });
    }

    if (nextServer.stdout) {
      nextServer.stdout.on('data', (data) => {
        console.log('[next]', data.toString().trim());
      });
    }
    if (nextServer.stderr) {
      nextServer.stderr.on('data', (data) => {
        console.error('[next:err]', data.toString().trim());
      });
    }

    nextServer.on('error', reject);

    // Wait until server is accepting connections
    waitOn({ resources: [APP_URL], timeout: 60000 })
      .then(resolve)
      .catch(reject);
  });
}

// ─── Main window ─────────────────────────────────────────────────────────────
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    title: 'Money Docs',
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
    backgroundColor: '#0f172a', // dark slate — matches your app's dark bg
    show: false, // reveal only when ready
  });

  // Remove default menu bar (optional — keep for Dev Tools access in dev)
  if (!IS_DEV) {
    Menu.setApplicationMenu(null);
  }

  mainWindow.loadURL(APP_URL);

  // Show window once page has loaded (avoids white flash)
  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  // Open external links in the system browser, not in the app
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (!url.startsWith(APP_URL)) {
      shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// ─── Splash / loading screen ─────────────────────────────────────────────────
function createSplash() {
  const splash = new BrowserWindow({
    width: 420,
    height: 280,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    resizable: false,
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: { nodeIntegration: false },
  });
  splash.loadFile(path.join(__dirname, 'splash.html'));
  return splash;
}

// ─── App lifecycle ────────────────────────────────────────────────────────────
app.whenReady().then(async () => {
  const splash = createSplash();

  try {
    await startNextServer();
    createWindow();
  } catch (err) {
    console.error('Failed to start Next.js server:', err);
    const { dialog } = require('electron');
    dialog.showErrorBox(
      'Money Docs — Startup Error',
      `Could not start the application server.\n\n${err.message}`
    );
    app.quit();
    return;
  } finally {
    splash.destroy();
  }
});

app.on('window-all-closed', () => {
  if (nextServer) {
    nextServer.kill();
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

app.on('before-quit', () => {
  if (nextServer) {
    nextServer.kill();
  }
});
