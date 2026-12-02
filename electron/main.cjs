const { app, BrowserWindow, Menu, shell, dialog } = require('electron');
const path = require('path');
const fs = require('fs');

let mainWindow = null;
let serverHandle = null;

function resolveAssetPath(...segments) {
  const candidates = [
    path.join(__dirname, ...segments),
    path.join(__dirname, '..', ...segments),
    path.join(process.resourcesPath || '', 'app-bundle', ...segments),
    path.join(process.cwd(), ...segments),
  ];
  return candidates.find((p) => fs.existsSync(p)) || candidates[0];
}

function seedUserDataIfNeeded(userDataDir) {
  const targetDb = path.join(userDataDir, 'data', 'sahl-db.json');
  if (fs.existsSync(targetDb)) return;
  const seedCandidates = [
    path.join(__dirname, 'data', 'sahl-db.json'),
    path.join(process.resourcesPath || '', 'app-bundle', 'data', 'sahl-db.json'),
    path.join(process.cwd(), 'data', 'sahl-db.json'),
  ];
  const seedSource = seedCandidates.find((p) => fs.existsSync(p));
  if (seedSource) {
    fs.mkdirSync(path.dirname(targetDb), { recursive: true });
    fs.copyFileSync(seedSource, targetDb);
  }
}

async function bootDesktopApp() {
  const userDataDir = app.getPath('userData');
  const dataDir = path.join(userDataDir, 'data');
  seedUserDataIfNeeded(userDataDir);

  process.env.SAHL_DATA_DIR = dataDir;
  process.env.SAHL_DIST_DIR = resolveAssetPath('dist');

  const serverBundlePath = resolveAssetPath('dist-desktop', 'sahl-server.cjs');
  const altBundlePath = resolveAssetPath('sahl-server.cjs');
  const bundleToLoad = fs.existsSync(serverBundlePath) ? serverBundlePath : altBundlePath;

  const { startDesktopServer } = require(bundleToLoad);
  serverHandle = await startDesktopServer({
    port: 0,
    host: '127.0.0.1',
    distDir: process.env.SAHL_DIST_DIR,
    dataDir,
  });

  const iconCandidate = resolveAssetPath('sahl.ico');
  const pngCandidate = resolveAssetPath('dist', 'pwa-512x512.png');
  const windowIcon = fs.existsSync(iconCandidate)
    ? iconCandidate
    : fs.existsSync(pngCandidate)
      ? pngCandidate
      : undefined;

  let windowTitle = 'ابو عمر لإدارة الأعمال';
  try {
    const pkgPath = resolveAssetPath('package.json');
    if (fs.existsSync(pkgPath)) {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
      if (pkg && typeof pkg.description === 'string' && pkg.description.trim()) {
        windowTitle = pkg.description.trim();
      }
    }
  } catch {
    // Keep default title
  }

  Menu.setApplicationMenu(null);

  mainWindow = new BrowserWindow({
    width: 1320,
    height: 840,
    minWidth: 1024,
    minHeight: 680,
    title: windowTitle,
    icon: windowIcon,
    backgroundColor: '#F3F4F6',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith(serverHandle.url)) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 960,
          height: 760,
          autoHideMenuBar: true,
          icon: windowIcon,
        },
      };
    }
    shell.openExternal(url);
    return { action: 'deny' };
  });

  await mainWindow.loadURL(serverHandle.url);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    try {
      await bootDesktopApp();
    } catch (err) {
      dialog.showErrorBox(
        'تعذر تشغيل البرنامج',
        err instanceof Error ? err.message : String(err)
      );
      app.quit();
    }
  });

  app.on('window-all-closed', async () => {
    if (serverHandle) {
      try {
        await serverHandle.close();
      } catch {
        // Ignore shutdown errors
      }
    }
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
