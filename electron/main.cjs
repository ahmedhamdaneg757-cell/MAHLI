const { app, BrowserWindow, Menu, shell, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');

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


// إعدادات التشغيل (تُحفظ في مجلد بيانات المستخدم/config.json)
//   lan:  true  => يسمح لأجهزة الشبكة (موبايل/تابلت) بالدخول على البرنامج
//         false => الجهاز نفسه فقط
//   port: المنفذ الثابت المستخدم (لو مشغول يتم اختيار منفذ آخر تلقائيا)
function readRuntimeConfig(userDataDir) {
  const defaults = { lan: true, port: 43120 };
  const file = path.join(userDataDir, 'config.json');
  try {
    if (fs.existsSync(file)) {
      return { ...defaults, ...JSON.parse(fs.readFileSync(file, 'utf8')) };
    }
    fs.mkdirSync(userDataDir, { recursive: true });
    fs.writeFileSync(file, JSON.stringify(defaults, null, 2), 'utf8');
  } catch {
    // استخدم الإعدادات الافتراضية
  }
  return defaults;
}

function getLanAddress() {
  const nets = os.networkInterfaces();
  for (const list of Object.values(nets)) {
    for (const net of list || []) {
      if (net.family === 'IPv4' && !net.internal) return net.address;
    }
  }
  return null;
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
  const runtimeConfig = readRuntimeConfig(userDataDir);
  serverHandle = await startDesktopServer({
    port: Number(runtimeConfig.port) || 43120,
    host: runtimeConfig.lan ? '0.0.0.0' : '127.0.0.1',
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

  // العنوان المحلي دائما 127.0.0.1 (0.0.0.0 لا يصلح للفتح من المتصفح)
  const localUrl = `http://127.0.0.1:${serverHandle.port}`;
  const lanIp = runtimeConfig.lan ? getLanAddress() : null;
  if (lanIp) {
    windowTitle = `${windowTitle}  —  عنوان الموبايل: http://${lanIp}:${serverHandle.port}`;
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
    if (url.startsWith(localUrl)) {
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

  await mainWindow.loadURL(localUrl);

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
