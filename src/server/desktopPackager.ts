import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync, execSync } from 'child_process';
import JSZip from 'jszip';
import type { SahlDatabase } from '../types/sahl';
import {
  APP_LOGO_HEX_MAP,
  buildPresetLogoSvg,
  getInstallerFilenames,
  resolveAppBranding,
} from '../utils/appBranding';

const UTF8_BOM = '\uFEFF';
const NSIS_INSTALL_ICON = '/usr/share/nsis/Contrib/Graphics/Icons/modern-install-colorful.ico';
const NSIS_UNINSTALL_ICON = '/usr/share/nsis/Contrib/Graphics/Icons/modern-uninstall-colorful.ico';

function withBomCrlf(content: string): Buffer {
  const normalized = content.replace(/\r?\n/g, '\r\n');
  return Buffer.from(UTF8_BOM + normalized, 'utf8');
}

function toCrlfAscii(content: string): Buffer {
  return Buffer.from(content.replace(/\r?\n/g, '\r\n'), 'utf8');
}

/**
 * Wraps a PNG buffer inside a standard Windows Vista+ .ICO container (22-byte header + PNG payload).
 */
function buildIcoFromPng(pngBuffer: Buffer): Buffer {
  let width = 192;
  let height = 192;
  if (
    pngBuffer.length > 24 &&
    pngBuffer[0] === 0x89 &&
    pngBuffer[1] === 0x50 &&
    pngBuffer[2] === 0x4e &&
    pngBuffer[3] === 0x47
  ) {
    const w = pngBuffer.readUInt32BE(16);
    const h = pngBuffer.readUInt32BE(20);
    if (w > 0 && w <= 256) width = w === 256 ? 0 : w;
    if (h > 0 && h <= 256) height = h === 256 ? 0 : h;
  }

  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(1, 4);

  const entry = Buffer.alloc(16);
  entry.writeUInt8(width & 0xff, 0);
  entry.writeUInt8(height & 0xff, 1);
  entry.writeUInt8(0, 2);
  entry.writeUInt8(0, 3);
  entry.writeUInt16LE(1, 4);
  entry.writeUInt16LE(32, 6);
  entry.writeUInt32LE(pngBuffer.length, 8);
  entry.writeUInt32LE(22, 12);

  return Buffer.concat([header, entry, pngBuffer]);
}

function decodeDataUrlImage(dataUrl: string): { ext: string; buffer: Buffer } | null {
  const match = dataUrl.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;
  const rawType = match[1].toLowerCase();
  const ext = rawType.includes('svg')
    ? 'svg'
    : rawType === 'jpeg'
      ? 'jpg'
      : rawType.replace(/[^a-z0-9]/g, '') || 'png';
  try {
    return { ext, buffer: Buffer.from(match[2], 'base64') };
  } catch {
    return null;
  }
}

function resolveLogoAssets(
  db: SahlDatabase,
  rootDir: string,
  logoPngBase64?: string
): { pngBuffer: Buffer | null; icoBuffer: Buffer | null } {
  let sourceExt = 'png';
  let sourceBuffer: Buffer | null = null;

  if (logoPngBase64 && typeof logoPngBase64 === 'string') {
    const cleaned = logoPngBase64.replace(/^data:image\/png;base64,/, '').trim();
    if (cleaned) {
      try {
        const buf = Buffer.from(cleaned, 'base64');
        if (buf.length > 64) {
          sourceExt = 'png';
          sourceBuffer = buf;
        }
      } catch {
        // Ignore invalid base64
      }
    }
  }

  if (!sourceBuffer && db.settings?.appLogoImage) {
    const decoded = decodeDataUrlImage(db.settings.appLogoImage);
    if (decoded && decoded.buffer.length > 32) {
      sourceExt = decoded.ext;
      sourceBuffer = decoded.buffer;
    }
  }

  if (!sourceBuffer) {
    const s = db.settings;
    const hasCustomBranding = Boolean(
      s?.appName?.trim() ||
        s?.appShortName?.trim() ||
        (s?.appLogoIcon && s.appLogoIcon !== 'default') ||
        (s?.appLogoBgColor && s.appLogoBgColor !== 'emerald')
    );
    if (hasCustomBranding) {
      sourceExt = 'svg';
      sourceBuffer = Buffer.from(buildPresetLogoSvg(s), 'utf8');
    }
  }

  if (!sourceBuffer) {
    const candidates = [
      path.join(rootDir, 'public', 'pwa-192x192.png'),
      path.join(rootDir, 'dist', 'pwa-192x192.png'),
      path.join(rootDir, 'public', 'apple-touch-icon.png'),
    ];
    for (const file of candidates) {
      if (fs.existsSync(file)) {
        sourceExt = 'png';
        sourceBuffer = fs.readFileSync(file);
        break;
      }
    }
  }

  if (!sourceBuffer) {
    return { pngBuffer: null, icoBuffer: null };
  }

  const iconTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sahl-ico-'));
  try {
    const inputPath = path.join(iconTmp, `input.${sourceExt}`);
    const normalizedPngPath = path.join(iconTmp, 'normalized.png');
    const outIcoPath = path.join(iconTmp, 'app.ico');
    fs.writeFileSync(inputPath, sourceBuffer);

    try {
      execFileSync(
        'convert',
        [
          inputPath,
          '-background',
          'none',
          '-resize',
          '256x256',
          '-gravity',
          'center',
          '-extent',
          '256x256',
          normalizedPngPath,
        ],
        { stdio: 'pipe' }
      );
      execFileSync(
        'convert',
        [
          normalizedPngPath,
          '-background',
          'none',
          '-define',
          'icon:auto-resize=256,48,32,16',
          outIcoPath,
        ],
        { stdio: 'pipe' }
      );
      const pngBuffer = fs.existsSync(normalizedPngPath)
        ? fs.readFileSync(normalizedPngPath)
        : sourceExt === 'png'
          ? sourceBuffer
          : null;
      const icoBuffer = fs.existsSync(outIcoPath)
        ? fs.readFileSync(outIcoPath)
        : pngBuffer
          ? buildIcoFromPng(pngBuffer)
          : null;
      return { pngBuffer, icoBuffer };
    } catch {
      const pngFallback = sourceExt === 'png' ? sourceBuffer : null;
      return {
        pngBuffer: pngFallback,
        icoBuffer: pngFallback ? buildIcoFromPng(pngFallback) : null,
      };
    }
  } finally {
    fs.rmSync(iconTmp, { recursive: true, force: true });
  }
}

function buildBrandedHtmlAndManifest(
  indexHtmlRaw: string | null,
  manifestRaw: string | null,
  settings: SahlDatabase['settings']
): { indexHtml: string | null; manifest: string | null } {
  const branding = resolveAppBranding(settings);
  const themeHex = APP_LOGO_HEX_MAP[branding.logoColorKey] || APP_LOGO_HEX_MAP.emerald;

  let indexHtml = indexHtmlRaw;
  if (indexHtml) {
    const safeTitle = `${branding.appName} — إدارة المخازن والمحلات`;
    indexHtml = indexHtml
      .replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`)
      .replace(
        /(<meta[^>]+name=["']apple-mobile-web-app-title["'][^>]+content=["'])[^"']*(["'][^>]*>)/i,
        `$1${branding.appShortName}$2`
      )
      .replace(
        /(<meta[^>]+name=["']theme-color["'][^>]+content=["'])[^"']*(["'][^>]*>)/i,
        `$1${themeHex}$2`
      );
  }

  let manifest = manifestRaw;
  if (manifest) {
    try {
      const parsed = JSON.parse(manifest) as Record<string, unknown>;
      parsed.name = branding.appName;
      parsed.short_name = branding.appShortName;
      parsed.description = branding.appSubtitle;
      parsed.theme_color = themeHex;
      manifest = JSON.stringify(parsed);
    } catch {
      // Keep original manifest if invalid JSON
    }
  }

  return { indexHtml, manifest };
}

function patchDistBranding(
  distTargetDir: string,
  settings: SahlDatabase['settings'],
  pngBuffer: Buffer | null
) {
  if (pngBuffer) {
    for (const iconName of ['pwa-192x192.png', 'pwa-512x512.png', 'apple-touch-icon.png']) {
      const p = path.join(distTargetDir, iconName);
      if (fs.existsSync(p) || iconName === 'pwa-192x192.png') {
        fs.writeFileSync(p, pngBuffer);
      }
    }
  }
  const indexPath = path.join(distTargetDir, 'index.html');
  const manifestPath = path.join(distTargetDir, 'manifest.webmanifest');
  const { indexHtml, manifest } = buildBrandedHtmlAndManifest(
    fs.existsSync(indexPath) ? fs.readFileSync(indexPath, 'utf8') : null,
    fs.existsSync(manifestPath) ? fs.readFileSync(manifestPath, 'utf8') : null,
    settings
  );
  if (indexHtml) fs.writeFileSync(indexPath, indexHtml, 'utf8');
  if (manifest) fs.writeFileSync(manifestPath, manifest, 'utf8');
}

let cachedMakensisAvailable: boolean | null = null;

export function hasNsisCompiler(): boolean {
  if (cachedMakensisAvailable !== null) return cachedMakensisAvailable;
  try {
    execFileSync('makensis', ['-VERSION'], { stdio: 'ignore' });
    cachedMakensisAvailable = true;
  } catch {
    cachedMakensisAvailable = false;
  }
  return cachedMakensisAvailable;
}

function getMaxMtimeMs(targetPath: string): number {
  if (!fs.existsSync(targetPath)) return 0;
  let stat: fs.Stats;
  try {
    stat = fs.statSync(targetPath);
  } catch {
    return 0;
  }
  if (!stat.isDirectory()) {
    return stat.mtimeMs;
  }
  let maxMtime = stat.mtimeMs;
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(targetPath, { withFileTypes: true });
  } catch {
    return maxMtime;
  }
  for (const entry of entries) {
    if (entry.name === 'node_modules' || entry.name === 'aistudio') continue;
    const childMtime = getMaxMtimeMs(path.join(targetPath, entry.name));
    if (childMtime > maxMtime) maxMtime = childMtime;
  }
  return maxMtime;
}

function getLatestSourceMtimeMs(rootDir: string): number {
  const watchedPaths = [
    path.join(rootDir, 'src'),
    path.join(rootDir, 'public'),
    path.join(rootDir, 'electron'),
    path.join(rootDir, 'electron-builder.yml'),
    path.join(rootDir, 'index.html'),
    path.join(rootDir, 'vite.config.ts'),
    path.join(rootDir, 'package.json'),
    path.join(rootDir, 'tsconfig.json'),
  ];
  let maxMtime = 0;
  for (const p of watchedPaths) {
    const m = getMaxMtimeMs(p);
    if (m > maxMtime) maxMtime = m;
  }
  return maxMtime;
}

export function getDesktopArtifactsStatus(rootDir = process.cwd()) {
  const distIndex = path.join(rootDir, 'dist', 'index.html');
  const serverBundle = path.join(rootDir, 'dist-desktop', 'sahl-server.cjs');
  const distExists = fs.existsSync(distIndex);
  const serverExists = fs.existsSync(serverBundle);
  const hasSourceForBuild =
    fs.existsSync(path.join(rootDir, 'src', 'server', 'desktopServer.ts')) &&
    fs.existsSync(path.join(rootDir, 'vite.config.ts'));

  let isStale = false;
  if (hasSourceForBuild) {
    if (!distExists || !serverExists) {
      isStale = true;
    } else {
      const oldestArtifactMtime = Math.min(
        fs.statSync(distIndex).mtimeMs,
        fs.statSync(serverBundle).mtimeMs
      );
      const latestSourceMtime = getLatestSourceMtimeMs(rootDir);
      isStale = latestSourceMtime > oldestArtifactMtime;
    }
  }

  return {
    distReady: distExists && !isStale,
    serverBundleReady: serverExists && !isStale,
    isStale,
    canBuildOnDemand: hasSourceForBuild,
    exeInstallerAvailable: hasNsisCompiler(),
    ready: (distExists && serverExists) || hasSourceForBuild,
  };
}

let activeBuildPromise: Promise<void> | null = null;

export async function ensureDesktopBundleBuilt(rootDir = process.cwd()): Promise<void> {
  const status = getDesktopArtifactsStatus(rootDir);
  if (status.distReady && status.serverBundleReady) {
    return;
  }
  if (!status.canBuildOnDemand) {
    const distExists = fs.existsSync(path.join(rootDir, 'dist', 'index.html'));
    const serverExists = fs.existsSync(path.join(rootDir, 'dist-desktop', 'sahl-server.cjs'));
    if (distExists && serverExists) {
      return;
    }
    throw new Error('ملفات حزمة سطح المكتب غير متوفرة في بيئة الاستضافة الحالية.');
  }
  if (!activeBuildPromise) {
    activeBuildPromise = Promise.resolve()
      .then(() => {
        execSync('npm run build:desktop', {
          cwd: rootDir,
          stdio: 'pipe',
          env: { ...process.env, NODE_ENV: 'production' },
        });
      })
      .finally(() => {
        activeBuildPromise = null;
      });
  }
  await activeBuildPromise;
}

function addDirectoryToZip(
  zip: JSZip,
  diskDir: string,
  zipPrefix: string,
  skipRelativePrefixes: string[] = []
) {
  if (!fs.existsSync(diskDir)) return;
  const entries = fs.readdirSync(diskDir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(diskDir, entry.name);
    const relZipPath = zipPrefix ? `${zipPrefix}/${entry.name}` : entry.name;
    const normalizedRel = relZipPath.replace(/\\/g, '/');
    if (skipRelativePrefixes.some((prefix) => normalizedRel.startsWith(prefix))) {
      continue;
    }
    if (entry.isDirectory()) {
      addDirectoryToZip(zip, fullPath, normalizedRel, skipRelativePrefixes);
    } else if (entry.isFile()) {
      zip.file(normalizedRel, fs.readFileSync(fullPath));
    }
  }
}

function copyDirectoryFiltered(
  srcDir: string,
  destDir: string,
  skipSubpaths: string[] = []
) {
  if (!fs.existsSync(srcDir)) return;
  fs.mkdirSync(destDir, { recursive: true });
  const entries = fs.readdirSync(srcDir, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    const normalizedSrc = srcPath.replace(/\\/g, '/');
    if (skipSubpaths.some((skip) => normalizedSrc.endsWith(skip) || normalizedSrc.includes(`/${skip}/`))) {
      continue;
    }
    if (entry.isDirectory()) {
      copyDirectoryFiltered(srcPath, destPath, skipSubpaths);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function sanitizeShortcutName(name: string): string {
  const cleaned = String(name || 'محلى لإدارة الأعمال')
    .replace(/[<>:"/\\|?*]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || 'محلى لإدارة الأعمال';
}

function createInstallBat(): string {
  return `@echo off
setlocal
title Sahl ERP Desktop Installer
cd /d "%~dp0"
echo Starting Sahl Desktop Installer...
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0_installer\\install.ps1"
if errorlevel 1 (
  echo.
  echo Installation encountered an error. Press any key to close.
  pause >nul
)
endlocal
`;
}

function createUninstallBat(): string {
  return `@echo off
setlocal
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0uninstall.ps1"
endlocal
`;
}

function createBuildExeBat(): string {
  return `@echo off
setlocal
title Build Sahl Setup EXE (Electron)
cd /d "%~dp0app"
echo Installing Electron builder dependencies...
call npm install --no-audit --no-fund
if errorlevel 1 (
  echo Failed to install dependencies. Make sure Node.js and internet are available.
  pause
  exit /b 1
)
call npm run build:exe
if errorlevel 1 (
  echo Failed to build EXE.
  pause
  exit /b 1
)
echo.
echo Done! Check the "release" folder inside %~dp0app\\release
explorer "%~dp0app\\release"
pause
endlocal
`;
}

function createLaunchVbs(): string {
  return `Option Explicit
Dim fso, baseDir, shell, psCmd
Set fso = CreateObject("Scripting.FileSystemObject")
baseDir = fso.GetParentFolderName(WScript.ScriptFullName)
Set shell = CreateObject("WScript.Shell")
psCmd = "powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File """ & baseDir & "\\launch.ps1"""
shell.Run psCmd, 0, False
`;
}

function createLaunchPs1(appDisplayName: string): string {
  const safeTitle = sanitizeShortcutName(appDisplayName).replace(/"/g, '');
  return `$ErrorActionPreference = "Stop"
$BaseDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$AppDir = Join-Path $BaseDir "app"
$DataDir = Join-Path $BaseDir "data"
$RuntimeNode = Join-Path $BaseDir "runtime\\node.exe"
$PortFile = Join-Path $DataDir "runtime-url.txt"
$PidFile = Join-Path $DataDir "server.pid"

New-Item -ItemType Directory -Force -Path $DataDir | Out-Null

function Test-ServerAlive([string]$Url) {
  if ([string]::IsNullOrWhiteSpace($Url)) { return $false }
  try {
    $resp = Invoke-RestMethod -Uri "$Url/api/health" -TimeoutSec 2 -ErrorAction Stop
    return ($resp.ok -eq $true)
  } catch {
    return $false
  }
}

$TargetUrl = ""
if (Test-Path $PortFile) {
  $ExistingUrl = (Get-Content -Path $PortFile -Raw -ErrorAction SilentlyContinue).Trim()
  if (Test-ServerAlive $ExistingUrl) {
    $TargetUrl = $ExistingUrl
  }
}

if ([string]::IsNullOrWhiteSpace($TargetUrl)) {
  if (Test-Path $PortFile) { Remove-Item -Force $PortFile -ErrorAction SilentlyContinue }

  $NodeExe = $null
  if (Test-Path $RuntimeNode) {
    $NodeExe = $RuntimeNode
  } else {
    $cmd = Get-Command node -ErrorAction SilentlyContinue
    if ($cmd) { $NodeExe = $cmd.Source }
  }

  if (-not $NodeExe) {
    Add-Type -AssemblyName PresentationFramework
    [System.Windows.MessageBox]::Show(
      "لم يتم العثور على بيئة تشغيل Node.js المحلية. يرجى إعادة تشغيل ملف التثبيت لإكمال الإعداد.",
      "${safeTitle}",
      "OK",
      "Error"
    ) | Out-Null
    exit 1
  }

  $env:SAHL_DATA_DIR = $DataDir
  $env:SAHL_DIST_DIR = (Join-Path $AppDir "dist")
  $env:SAHL_PORT_FILE = $PortFile
  $env:PORT = "43120"

  $ServerScript = Join-Path $AppDir "sahl-server.cjs"
  $proc = Start-Process -FilePath $NodeExe -ArgumentList """$ServerScript""" -WorkingDirectory $AppDir -WindowStyle Hidden -PassThru
  Set-Content -Path $PidFile -Value $proc.Id -Encoding ASCII

  for ($i = 0; $i < 50; $i++) {
    Start-Sleep -Milliseconds 150
    if (Test-Path $PortFile) {
      $Candidate = (Get-Content -Path $PortFile -Raw -ErrorAction SilentlyContinue).Trim()
      if (Test-ServerAlive $Candidate) {
        $TargetUrl = $Candidate
        break
      }
    }
  }
}

if ([string]::IsNullOrWhiteSpace($TargetUrl)) {
  Add-Type -AssemblyName PresentationFramework
  [System.Windows.MessageBox]::Show(
    "تعذر بدء خادم البرنامج المحلي. يرجى إعادة المحاولة.",
    "${safeTitle}",
    "OK",
    "Error"
  ) | Out-Null
  exit 1
}

$BrowserProfile = Join-Path $BaseDir "browser-profile"
New-Item -ItemType Directory -Force -Path $BrowserProfile | Out-Null

$BrowserCandidates = @(
  "$env:ProgramFiles(x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "$env:ProgramFiles\\Microsoft\\Edge\\Application\\msedge.exe",
  "$env:LOCALAPPDATA\\Microsoft\\Edge\\Application\\msedge.exe",
  "$env:ProgramFiles\\Google\\Chrome\\Application\\chrome.exe",
  "$env:ProgramFiles(x86)\\Google\\Chrome\\Application\\chrome.exe",
  "$env:LOCALAPPDATA\\Google\\Chrome\\Application\\chrome.exe"
)

$AppBrowser = $BrowserCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1
if ($AppBrowser) {
  $args = @(
    "--app=$TargetUrl",
    "--user-data-dir=""$BrowserProfile""",
    "--no-first-run",
    "--no-default-browser-check",
    "--class=SahlERP"
  )
  Start-Process -FilePath $AppBrowser -ArgumentList $args | Out-Null
} else {
  Start-Process $TargetUrl | Out-Null
}
`;
}

function createEnsureRuntimePs1(): string {
  return `$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$SetupDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$InstallDir = Split-Path -Parent $SetupDir
$RuntimeDir = Join-Path $InstallDir "runtime"
$RuntimeNode = Join-Path $RuntimeDir "node.exe"
$DataDir = Join-Path $InstallDir "data"
$PidFile = Join-Path $DataDir "server.pid"

if (Test-Path $PidFile) {
  $oldPid = (Get-Content -Path $PidFile -Raw -ErrorAction SilentlyContinue).Trim()
  if ($oldPid -match '^\\d+$') {
    Stop-Process -Id ([int]$oldPid) -Force -ErrorAction SilentlyContinue
    Start-Sleep -Milliseconds 300
  }
}

New-Item -ItemType Directory -Force -Path $RuntimeDir | Out-Null
New-Item -ItemType Directory -Force -Path $DataDir | Out-Null

if ((Test-Path $RuntimeNode) -or (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Host "Runtime ready."
  exit 0
}

Write-Host "Preparing portable local runtime..."
$Arch = if ([Environment]::Is64BitOperatingSystem) { "x64" } else { "x86" }
$NodeVer = "v22.14.0"
$NodeZipUrl = "https://nodejs.org/dist/$NodeVer/node-$NodeVer-win-$Arch.zip"
$TempZip = Join-Path $env:TEMP "sahl-node-runtime.zip"
$TempExtract = Join-Path $env:TEMP "sahl-node-extract"

try {
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  Invoke-WebRequest -Uri $NodeZipUrl -OutFile $TempZip -UseBasicParsing
  if (Test-Path $TempExtract) { Remove-Item -Recurse -Force $TempExtract }
  Expand-Archive -Path $TempZip -DestinationPath $TempExtract -Force
  $ExtractedNode = Get-ChildItem -Path $TempExtract -Filter "node.exe" -Recurse | Select-Object -First 1
  if ($ExtractedNode) {
    Copy-Item -Path $ExtractedNode.FullName -Destination $RuntimeNode -Force
  }
  Remove-Item -Force $TempZip -ErrorAction SilentlyContinue
  Remove-Item -Recurse -Force $TempExtract -ErrorAction SilentlyContinue
} catch {
  $Winget = Get-Command winget -ErrorAction SilentlyContinue
  if ($Winget) {
    & winget install -e --id OpenJS.NodeJS.LTS --silent --accept-package-agreements --accept-source-agreements
  }
}

if ((Test-Path $RuntimeNode) -or (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Host "Runtime installed successfully."
  exit 0
}
exit 1
`;
}

function createStopServerPs1(): string {
  return `$ErrorActionPreference = "SilentlyContinue"
$SetupDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$InstallDir = Split-Path -Parent $SetupDir
$DataDir = Join-Path $InstallDir "data"
$PidFile = Join-Path $DataDir "server.pid"
$PortFile = Join-Path $DataDir "runtime-url.txt"

if (Test-Path $PidFile) {
  $oldPid = (Get-Content -Path $PidFile -Raw).Trim()
  if ($oldPid -match '^\\d+$') {
    Stop-Process -Id ([int]$oldPid) -Force -ErrorAction SilentlyContinue
  }
  Remove-Item -Force $PidFile -ErrorAction SilentlyContinue
}

try {
  $runningServers = Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue | Where-Object {
    $_.CommandLine -and ($_.CommandLine -like "*sahl-server.cjs*" -or $_.CommandLine -like "*SahlERP*")
  }
  foreach ($proc in $runningServers) {
    Stop-Process -Id $proc.ProcessId -Force -ErrorAction SilentlyContinue
  }
  $runningBrowsers = Get-CimInstance Win32_Process -Filter "Name='msedge.exe' OR Name='chrome.exe'" -ErrorAction SilentlyContinue | Where-Object {
    $_.CommandLine -and ($_.CommandLine -like "*SahlERP*browser-profile*" -or $_.CommandLine -like "*--class=SahlERP*")
  }
  foreach ($bproc in $runningBrowsers) {
    Stop-Process -Id $bproc.ProcessId -Force -ErrorAction SilentlyContinue
  }
} catch {
  # Ignore WMI/CIM errors on older systems
}

if (Test-Path $PortFile) {
  Remove-Item -Force $PortFile -ErrorAction SilentlyContinue
}
Start-Sleep -Milliseconds 400
`;
}

function createInstallPs1(appDisplayName: string): string {
  const safeDisplayName = sanitizeShortcutName(appDisplayName);
  return `$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

$AppName = "${safeDisplayName.replace(/"/g, '')}"
$AppVersion = "1.1.0"
$SourceRoot = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$SourceAppDir = Join-Path $SourceRoot "app"
$InstallDir = Join-Path $env:LOCALAPPDATA "Programs\\SahlERP"
$TargetAppDir = Join-Path $InstallDir "app"
$TargetDataDir = Join-Path $InstallDir "data"
$TargetRuntimeDir = Join-Path $InstallDir "runtime"

Write-Host ""
Write-Host "==========================================================" -ForegroundColor Green
Write-Host "   Desktop Installer - $AppName (v$AppVersion)" -ForegroundColor White
Write-Host "==========================================================" -ForegroundColor Green
Write-Host ""
Write-Host "[1/5] Preparing installation folder: $InstallDir" -ForegroundColor Yellow

$PidFile = Join-Path $TargetDataDir "server.pid"
$PortFile = Join-Path $TargetDataDir "runtime-url.txt"
if (Test-Path $PidFile) {
  $oldPid = (Get-Content -Path $PidFile -Raw -ErrorAction SilentlyContinue).Trim()
  if ($oldPid -match '^\\d+$') {
    Stop-Process -Id ([int]$oldPid) -Force -ErrorAction SilentlyContinue
  }
  Remove-Item -Force $PidFile -ErrorAction SilentlyContinue
}
try {
  $runningServers = Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue | Where-Object {
    $_.CommandLine -and ($_.CommandLine -like "*sahl-server.cjs*" -or $_.CommandLine -like "*SahlERP*")
  }
  foreach ($proc in $runningServers) {
    Stop-Process -Id $proc.ProcessId -Force -ErrorAction SilentlyContinue
  }
  $runningBrowsers = Get-CimInstance Win32_Process -Filter "Name='msedge.exe' OR Name='chrome.exe'" -ErrorAction SilentlyContinue | Where-Object {
    $_.CommandLine -and ($_.CommandLine -like "*SahlERP*browser-profile*" -or $_.CommandLine -like "*--class=SahlERP*")
  }
  foreach ($bproc in $runningBrowsers) {
    Stop-Process -Id $bproc.ProcessId -Force -ErrorAction SilentlyContinue
  }
} catch {
  # Ignore
}
if (Test-Path $PortFile) {
  Remove-Item -Force $PortFile -ErrorAction SilentlyContinue
}
Start-Sleep -Milliseconds 450

New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null
New-Item -ItemType Directory -Force -Path $TargetAppDir | Out-Null
New-Item -ItemType Directory -Force -Path $TargetDataDir | Out-Null
New-Item -ItemType Directory -Force -Path $TargetRuntimeDir | Out-Null

Write-Host "[2/5] Copying program files..." -ForegroundColor Yellow
if (Test-Path (Join-Path $TargetAppDir "dist")) {
  Remove-Item -Recurse -Force (Join-Path $TargetAppDir "dist")
}
foreach ($cacheSub in @("Default\\Service Worker", "Default\\Cache", "Default\\Code Cache")) {
  $cachePath = Join-Path (Join-Path $InstallDir "browser-profile") $cacheSub
  if (Test-Path $cachePath) {
    Remove-Item -Recurse -Force $cachePath -ErrorAction SilentlyContinue
  }
}
Copy-Item -Path (Join-Path $SourceAppDir "dist") -Destination (Join-Path $TargetAppDir "dist") -Recurse -Force
Copy-Item -Path (Join-Path $SourceAppDir "sahl-server.cjs") -Destination (Join-Path $TargetAppDir "sahl-server.cjs") -Force
Copy-Item -Path (Join-Path $SourceAppDir "sahl.ico") -Destination (Join-Path $TargetAppDir "sahl.ico") -Force
if (Test-Path (Join-Path $SourceAppDir "electron")) {
  Copy-Item -Path (Join-Path $SourceAppDir "electron") -Destination (Join-Path $TargetAppDir "electron") -Recurse -Force
}
if (Test-Path (Join-Path $SourceAppDir "package.json")) {
  Copy-Item -Path (Join-Path $SourceAppDir "package.json") -Destination (Join-Path $TargetAppDir "package.json") -Force
}
if (Test-Path (Join-Path $SourceAppDir "electron-builder.yml")) {
  Copy-Item -Path (Join-Path $SourceAppDir "electron-builder.yml") -Destination (Join-Path $TargetAppDir "electron-builder.yml") -Force
}

$SourceDb = Join-Path $SourceAppDir "data\\sahl-db.json"
$TargetDb = Join-Path $TargetDataDir "sahl-db.json"
if (Test-Path $SourceDb) {
  if (-not (Test-Path $TargetDb)) {
    Copy-Item -Path $SourceDb -Destination $TargetDb -Force
  } else {
    Copy-Item -Path $SourceDb -Destination (Join-Path $TargetDataDir "sahl-db.latest-seed.json") -Force
  }
}

Write-Host "[3/5] Checking local Node.js runtime..." -ForegroundColor Yellow
$RuntimeNode = Join-Path $TargetRuntimeDir "node.exe"
$SystemNode = Get-Command node -ErrorAction SilentlyContinue
if (-not (Test-Path $RuntimeNode) -and -not $SystemNode) {
  $Arch = if ([Environment]::Is64BitOperatingSystem) { "x64" } else { "x86" }
  $NodeVer = "v22.14.0"
  $NodeZipUrl = "https://nodejs.org/dist/$NodeVer/node-$NodeVer-win-$Arch.zip"
  $TempZip = Join-Path $env:TEMP "sahl-node-runtime.zip"
  $TempExtract = Join-Path $env:TEMP "sahl-node-extract"
  try {
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    Invoke-WebRequest -Uri $NodeZipUrl -OutFile $TempZip -UseBasicParsing
    if (Test-Path $TempExtract) { Remove-Item -Recurse -Force $TempExtract }
    Expand-Archive -Path $TempZip -DestinationPath $TempExtract -Force
    $ExtractedNode = Get-ChildItem -Path $TempExtract -Filter "node.exe" -Recurse | Select-Object -First 1
    if ($ExtractedNode) {
      Copy-Item -Path $ExtractedNode.FullName -Destination $RuntimeNode -Force
    }
    Remove-Item -Force $TempZip -ErrorAction SilentlyContinue
    Remove-Item -Recurse -Force $TempExtract -ErrorAction SilentlyContinue
  } catch {
    $Winget = Get-Command winget -ErrorAction SilentlyContinue
    if ($Winget) {
      & winget install -e --id OpenJS.NodeJS.LTS --silent --accept-package-agreements --accept-source-agreements
    }
    if (-not (Test-Path $RuntimeNode) -and -not (Get-Command node -ErrorAction SilentlyContinue)) {
      Write-Host "Could not auto-install Node.js. Please install Node.js LTS from https://nodejs.org and re-run." -ForegroundColor Red
      exit 1
    }
  }
}

Write-Host "[4/5] Installing launcher & Windows shortcuts..." -ForegroundColor Yellow
Copy-Item -Path (Join-Path $SourceRoot "_installer\\launch.ps1") -Destination (Join-Path $InstallDir "launch.ps1") -Force
Copy-Item -Path (Join-Path $SourceRoot "_installer\\Launch-Sahl.vbs") -Destination (Join-Path $InstallDir "Launch-Sahl.vbs") -Force
Copy-Item -Path (Join-Path $SourceRoot "_installer\\uninstall.ps1") -Destination (Join-Path $InstallDir "uninstall.ps1") -Force
Copy-Item -Path (Join-Path $SourceRoot "_installer\\Uninstall-Sahl.bat") -Destination (Join-Path $InstallDir "Uninstall-Sahl.bat") -Force

$WshShell = New-Object -ComObject WScript.Shell
$DesktopDir = [Environment]::GetFolderPath("Desktop")
$StartMenuBase = Join-Path ([Environment]::GetFolderPath("Programs")) $AppName
New-Item -ItemType Directory -Force -Path $StartMenuBase | Out-Null

$IconPath = Join-Path $TargetAppDir "sahl.ico"
$VbsPath = Join-Path $InstallDir "Launch-Sahl.vbs"
$UninstallBat = Join-Path $InstallDir "Uninstall-Sahl.bat"

$DesktopShortcut = $WshShell.CreateShortcut((Join-Path $DesktopDir "$AppName.lnk"))
$DesktopShortcut.TargetPath = "$env:SystemRoot\\System32\\wscript.exe"
$DesktopShortcut.Arguments = """$VbsPath"""
$DesktopShortcut.WorkingDirectory = $InstallDir
$DesktopShortcut.IconLocation = "$IconPath,0"
$DesktopShortcut.Description = $AppName
$DesktopShortcut.Save()

$StartShortcut = $WshShell.CreateShortcut((Join-Path $StartMenuBase "$AppName.lnk"))
$StartShortcut.TargetPath = "$env:SystemRoot\\System32\\wscript.exe"
$StartShortcut.Arguments = """$VbsPath"""
$StartShortcut.WorkingDirectory = $InstallDir
$StartShortcut.IconLocation = "$IconPath,0"
$StartShortcut.Description = $AppName
$StartShortcut.Save()

$UninstallShortcut = $WshShell.CreateShortcut((Join-Path $StartMenuBase "Uninstall $AppName.lnk"))
$UninstallShortcut.TargetPath = $UninstallBat
$UninstallShortcut.WorkingDirectory = $InstallDir
$UninstallShortcut.IconLocation = "$IconPath,0"
$UninstallShortcut.Save()

Write-Host "[5/5] Registering in Windows Installed Apps..." -ForegroundColor Yellow
$RegPath = "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\SahlERP"
New-Item -Path $RegPath -Force | Out-Null
Set-ItemProperty -Path $RegPath -Name "DisplayName" -Value $AppName
Set-ItemProperty -Path $RegPath -Name "DisplayVersion" -Value $AppVersion
Set-ItemProperty -Path $RegPath -Name "Publisher" -Value $AppName
Set-ItemProperty -Path $RegPath -Name "DisplayIcon" -Value $IconPath
Set-ItemProperty -Path $RegPath -Name "InstallLocation" -Value $InstallDir
Set-ItemProperty -Path $RegPath -Name "UninstallString" -Value """$UninstallBat"""
Set-ItemProperty -Path $RegPath -Name "NoModify" -Value 1 -Type DWord
Set-ItemProperty -Path $RegPath -Name "NoRepair" -Value 1 -Type DWord

Start-Process -FilePath "$env:SystemRoot\\System32\\wscript.exe" -ArgumentList """$VbsPath"""
Start-Sleep -Seconds 2
`;
}

function createUninstallPs1(appDisplayName: string): string {
  const safeDisplayName = sanitizeShortcutName(appDisplayName);
  return `$ErrorActionPreference = "SilentlyContinue"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$AppName = "${safeDisplayName.replace(/"/g, '')}"
$InstallDir = Join-Path $env:LOCALAPPDATA "Programs\\SahlERP"

Add-Type -AssemblyName PresentationFramework
$confirm = [System.Windows.MessageBox]::Show(
  "هل تريد إلغاء تثبيت برنامج $AppName من الكمبيوتر؟" + [Environment]::NewLine + "(ملاحظة: يمكنك عمل نسخة احتياطية من بياناتك قبل الحذف)",
  "إلغاء تثبيت $AppName",
  "YesNo",
  "Question"
)
if ($confirm -ne "Yes") { exit 0 }

$PidFile = Join-Path $InstallDir "data\\server.pid"
if (Test-Path $PidFile) {
  $oldPid = (Get-Content -Path $PidFile -Raw).Trim()
  if ($oldPid -match '^\\d+$') {
    Stop-Process -Id ([int]$oldPid) -Force -ErrorAction SilentlyContinue
  }
}

$DesktopDir = [Environment]::GetFolderPath("Desktop")
Remove-Item -Force (Join-Path $DesktopDir "$AppName.lnk") -ErrorAction SilentlyContinue

$StartMenuBase = Join-Path ([Environment]::GetFolderPath("Programs")) $AppName
Remove-Item -Recurse -Force $StartMenuBase -ErrorAction SilentlyContinue

Remove-Item -Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\SahlERP" -Recurse -Force -ErrorAction SilentlyContinue

$Cmd = "timeout /t 2 /nobreak >nul & rmdir /s /q ""$InstallDir"""
Start-Process -FilePath "cmd.exe" -ArgumentList "/c $Cmd" -WindowStyle Hidden
`;
}

function createElectronPackageJson(appDisplayName: string): string {
  const safeDisplayName = sanitizeShortcutName(appDisplayName);
  return JSON.stringify(
    {
      name: 'sahl-erp-desktop',
      version: '1.1.0',
      private: true,
      description: safeDisplayName,
      main: 'electron/main.cjs',
      scripts: {
        start: 'electron .',
        'build:exe': 'electron-builder --win nsis portable',
      },
      devDependencies: {
        electron: '^33.2.0',
        'electron-builder': '^25.1.8',
      },
    },
    null,
    2
  );
}

function createReadmeTxt(appDisplayName: string): string {
  return `====================================================================
${appDisplayName} - نسخة سطح المكتب الكاملة للكمبيوتر (Windows)
====================================================================

طريقة التثبيت على جهازك (خطوة واحدة):
1. تأكد من فك ضغط هذا الملف بالكامل (Extract All) داخل أي مجلد.
2. اضغط مرتين على الملف:
   Install-Sahl-Windows.bat
3. سيتولى المعالج تثبيت البرنامج تلقائياً في جهازك، وإنشاء أيقونة على سطح المكتب
   وقائمة ابدأ، وإضافته في قائمة البرامج المثبتة في ويندوز، وتشغيله في نافذة مستقلة.
`;
}

function createNsisInstallerScript(opts: {
  appDisplayName: string;
  stageDir: string;
  outExePath: string;
  hasSeedDb: boolean;
  appIcoPath?: string;
}): string {
  const safeName = sanitizeShortcutName(opts.appDisplayName).replace(/"/g, '');
  const customIco =
    opts.appIcoPath && fs.existsSync(opts.appIcoPath) ? opts.appIcoPath : '';
  const installIcon =
    customIco || (fs.existsSync(NSIS_INSTALL_ICON) ? NSIS_INSTALL_ICON : '');
  const uninstallIcon =
    customIco || (fs.existsSync(NSIS_UNINSTALL_ICON) ? NSIS_UNINSTALL_ICON : installIcon);

  return `Unicode true
SetCompressor /SOLID zlib

!include "MUI2.nsh"
!include "LogicLib.nsh"

Name "${safeName}"
OutFile "${opts.outExePath}"
InstallDir "$LOCALAPPDATA\\Programs\\SahlERP"
InstallDirRegKey HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\SahlERP" "InstallLocation"
RequestExecutionLevel user
ShowInstDetails show
ShowUninstDetails show

VIProductVersion "1.1.0.0"
VIAddVersionKey /LANG=1033 "ProductName" "${safeName}"
VIAddVersionKey /LANG=1033 "CompanyName" "${safeName}"
VIAddVersionKey /LANG=1033 "FileDescription" "${safeName} Setup"
VIAddVersionKey /LANG=1033 "FileVersion" "1.1.0.0"
VIAddVersionKey /LANG=1033 "ProductVersion" "1.1.0.0"

!define MUI_ABORTWARNING
${installIcon ? `!define MUI_ICON "${installIcon}"` : ''}
${uninstallIcon ? `!define MUI_UNICON "${uninstallIcon}"` : ''}
!define MUI_FINISHPAGE_RUN
!define MUI_FINISHPAGE_RUN_FUNCTION "LaunchSahlOnFinish"
!define MUI_FINISHPAGE_RUN_TEXT "تشغيل ${safeName} الآن"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "Arabic"

Function LaunchSahlOnFinish
  ExecShell "open" "$SYSDIR\\wscript.exe" '"$INSTDIR\\Launch-Sahl.vbs"'
FunctionEnd

Section "Install"
  SetOutPath "$INSTDIR"

  ; Stop previously running background instance if updating
  \${If} \${FileExists} "$INSTDIR\\_setup\\stop-server.ps1"
    nsExec::ExecToStack 'powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "$INSTDIR\\_setup\\stop-server.ps1"'
    Pop $0
    Pop $1
  \${EndIf}

  ; Install setup helper scripts and runtime checker
  SetOutPath "$INSTDIR\\_setup"
  File "${path.join(opts.stageDir, '_setup', 'ensure-runtime.ps1')}"
  File "${path.join(opts.stageDir, '_setup', 'stop-server.ps1')}"

  DetailPrint "جاري تجهيز بيئة التشغيل المحلية..."
  nsExec::ExecToLog 'powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "$INSTDIR\\_setup\\ensure-runtime.ps1"'
  Pop $0
  \${If} $0 != 0
    MessageBox MB_ICONEXCLAMATION|MB_OK "لم يتمكن المثبّت من تنزيل بيئة Node.js تلقائياً (قد يكون الجهاز غير متصل بالإنترنت). يرجى تثبيت Node.js LTS من nodejs.org ليتمكن البرنامج من العمل."
  \${EndIf}

  ; Install launcher files
  SetOutPath "$INSTDIR"
  File "${path.join(opts.stageDir, 'launch.ps1')}"
  File "${path.join(opts.stageDir, 'Launch-Sahl.vbs')}"

  ; Clean old frontend dist, server bundle, and browser SW/HTTP cache before copying updated assets
  RMDir /r "$INSTDIR\\app\\dist"
  RMDir /r "$INSTDIR\\app\\electron"
  Delete "$INSTDIR\\app\\sahl-server.cjs"
  Delete "$INSTDIR\\data\\runtime-url.txt"
  Delete "$INSTDIR\\data\\server.pid"
  RMDir /r "$INSTDIR\\browser-profile\\Default\\Service Worker"
  RMDir /r "$INSTDIR\\browser-profile\\Default\\Cache"
  RMDir /r "$INSTDIR\\browser-profile\\Default\\Code Cache"
  SetOutPath "$INSTDIR\\app"
  File /r "${path.join(opts.stageDir, 'app', '*')}"

  ; Seed local database only if not already installed
  CreateDirectory "$INSTDIR\\data"
${
  opts.hasSeedDb
    ? `  \${If} \${FileExists} "$INSTDIR\\data\\sahl-db.json"
    CopyFiles /SILENT "$INSTDIR\\app\\data-seed\\sahl-db.json" "$INSTDIR\\data\\sahl-db.latest-seed.json"
  \${Else}
    CopyFiles /SILENT "$INSTDIR\\app\\data-seed\\sahl-db.json" "$INSTDIR\\data\\sahl-db.json"
  \${EndIf}`
    : ''
}

  ; Create Uninstaller & Windows Shortcuts
  WriteUninstaller "$INSTDIR\\Uninstall.exe"

  SetOutPath "$INSTDIR"
  CreateShortCut "$DESKTOP\\${safeName}.lnk" "$SYSDIR\\wscript.exe" '"$INSTDIR\\Launch-Sahl.vbs"' "$INSTDIR\\app\\sahl.ico" 0
  CreateDirectory "$SMPROGRAMS\\${safeName}"
  CreateShortCut "$SMPROGRAMS\\${safeName}\\${safeName}.lnk" "$SYSDIR\\wscript.exe" '"$INSTDIR\\Launch-Sahl.vbs"' "$INSTDIR\\app\\sahl.ico" 0
  CreateShortCut "$SMPROGRAMS\\${safeName}\\إلغاء تثبيت ${safeName}.lnk" "$INSTDIR\\Uninstall.exe" "" "${uninstallIcon ? '$INSTDIR\\Uninstall.exe' : '$INSTDIR\\app\\sahl.ico'}" 0

  ; Register in Windows Installed Apps (Programs & Features)
  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\SahlERP" "DisplayName" "${safeName}"
  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\SahlERP" "DisplayVersion" "1.1.0"
  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\SahlERP" "Publisher" "${safeName}"
  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\SahlERP" "DisplayIcon" "$INSTDIR\\app\\sahl.ico"
  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\SahlERP" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\SahlERP" "UninstallString" '"$INSTDIR\\Uninstall.exe"'
  WriteRegDWORD HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\SahlERP" "NoModify" 1
  WriteRegDWORD HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\SahlERP" "NoRepair" 1
SectionEnd

Section "Uninstall"
  \${If} \${FileExists} "$INSTDIR\\_setup\\stop-server.ps1"
    nsExec::ExecToStack 'powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "$INSTDIR\\_setup\\stop-server.ps1"'
    Pop $0
    Pop $1
  \${EndIf}

  Delete "$DESKTOP\\${safeName}.lnk"
  RMDir /r "$SMPROGRAMS\\${safeName}"
  DeleteRegKey HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\SahlERP"

  RMDir /r "$INSTDIR\\app"
  RMDir /r "$INSTDIR\\runtime"
  RMDir /r "$INSTDIR\\_setup"
  RMDir /r "$INSTDIR\\browser-profile"
  Delete "$INSTDIR\\launch.ps1"
  Delete "$INSTDIR\\Launch-Sahl.vbs"
  Delete "$INSTDIR\\Uninstall.exe"

  MessageBox MB_ICONQUESTION|MB_YESNO "هل تريد حذف قاعدة البيانات المحلية المحفوظة أيضاً؟ (اختر لا للاحتفاظ ببياناتك)" IDNO skip_data_delete
    RMDir /r "$INSTDIR\\data"
  skip_data_delete:

  RMDir "$INSTDIR"
SectionEnd
`;
}

export async function buildWindowsSetupExe(options: {
  db: SahlDatabase;
  includeCurrentData?: boolean;
  logoPngBase64?: string;
  rootDir?: string;
}): Promise<{ buffer: Buffer; filename: string; asciiFilename: string }> {
  if (!hasNsisCompiler()) {
    throw new Error('أداة بناء ملف التثبيت EXE غير متاحة على هذا الخادم.');
  }

  const rootDir = options.rootDir || process.cwd();
  await ensureDesktopBundleBuilt(rootDir);

  const distDir = path.join(rootDir, 'dist');
  const serverBundlePath = path.join(rootDir, 'dist-desktop', 'sahl-server.cjs');
  const electronMainPath = path.join(rootDir, 'electron', 'main.cjs');
  const electronPreloadPath = path.join(rootDir, 'electron', 'preload.cjs');
  const electronBuilderYmlPath = path.join(rootDir, 'electron-builder.yml');

  if (!fs.existsSync(path.join(distDir, 'index.html')) || !fs.existsSync(serverBundlePath)) {
    throw new Error('تعذر العثور على ملفات البناء لتجهيز ملف التثبيت.');
  }

  const { appName } = resolveAppBranding(options.db.settings);
  const { exeFilename, asciiExeFilename } = getInstallerFilenames(options.db.settings);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sahl-nsis-'));

  try {
    const setupDir = path.join(tmpDir, '_setup');
    const appDir = path.join(tmpDir, 'app');
    fs.mkdirSync(setupDir, { recursive: true });
    fs.mkdirSync(appDir, { recursive: true });

    fs.writeFileSync(path.join(setupDir, 'ensure-runtime.ps1'), withBomCrlf(createEnsureRuntimePs1()));
    fs.writeFileSync(path.join(setupDir, 'stop-server.ps1'), withBomCrlf(createStopServerPs1()));
    fs.writeFileSync(path.join(tmpDir, 'launch.ps1'), withBomCrlf(createLaunchPs1(appName)));
    fs.writeFileSync(path.join(tmpDir, 'Launch-Sahl.vbs'), toCrlfAscii(createLaunchVbs()));

    const { pngBuffer, icoBuffer } = resolveLogoAssets(
      options.db,
      rootDir,
      options.logoPngBase64
    );

    const stagedDistDir = path.join(appDir, 'dist');
    copyDirectoryFiltered(distDir, stagedDistDir, ['assets/aistudio']);
    patchDistBranding(stagedDistDir, options.db.settings, pngBuffer);
    fs.copyFileSync(serverBundlePath, path.join(appDir, 'sahl-server.cjs'));

    const appIcoPath = path.join(appDir, 'sahl.ico');
    if (icoBuffer) {
      fs.writeFileSync(appIcoPath, icoBuffer);
    } else if (fs.existsSync(NSIS_INSTALL_ICON)) {
      fs.copyFileSync(NSIS_INSTALL_ICON, appIcoPath);
    }

    if (fs.existsSync(electronMainPath)) {
      fs.mkdirSync(path.join(appDir, 'electron'), { recursive: true });
      fs.copyFileSync(electronMainPath, path.join(appDir, 'electron', 'main.cjs'));
      if (fs.existsSync(electronPreloadPath)) {
        fs.copyFileSync(electronPreloadPath, path.join(appDir, 'electron', 'preload.cjs'));
      }
    }
    if (fs.existsSync(electronBuilderYmlPath)) {
      fs.copyFileSync(electronBuilderYmlPath, path.join(appDir, 'electron-builder.yml'));
    }
    fs.writeFileSync(path.join(appDir, 'package.json'), createElectronPackageJson(appName), 'utf8');

    const hasSeedDb = options.includeCurrentData !== false;
    if (hasSeedDb) {
      fs.mkdirSync(path.join(appDir, 'data-seed'), { recursive: true });
      fs.writeFileSync(
        path.join(appDir, 'data-seed', 'sahl-db.json'),
        JSON.stringify(options.db, null, 2),
        'utf8'
      );
    }

    const outExePath = path.join(tmpDir, 'Setup.exe');
    const nsiScript = createNsisInstallerScript({
      appDisplayName: appName,
      stageDir: tmpDir,
      outExePath,
      hasSeedDb,
      appIcoPath,
    });
    const nsiPath = path.join(tmpDir, 'installer.nsi');
    fs.writeFileSync(nsiPath, UTF8_BOM + nsiScript, 'utf8');

    execFileSync('makensis', ['-V2', nsiPath], { stdio: 'pipe' });
    const buffer = fs.readFileSync(outExePath);

    return {
      buffer,
      filename: exeFilename,
      asciiFilename: asciiExeFilename,
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

export async function buildWindowsInstallerZip(options: {
  db: SahlDatabase;
  includeCurrentData?: boolean;
  logoPngBase64?: string;
  rootDir?: string;
}): Promise<{ buffer: Buffer; filename: string; asciiFilename: string }> {
  const rootDir = options.rootDir || process.cwd();
  await ensureDesktopBundleBuilt(rootDir);

  const distDir = path.join(rootDir, 'dist');
  const serverBundlePath = path.join(rootDir, 'dist-desktop', 'sahl-server.cjs');
  const electronMainPath = path.join(rootDir, 'electron', 'main.cjs');
  const electronPreloadPath = path.join(rootDir, 'electron', 'preload.cjs');
  const electronBuilderYmlPath = path.join(rootDir, 'electron-builder.yml');

  if (!fs.existsSync(path.join(distDir, 'index.html')) || !fs.existsSync(serverBundlePath)) {
    throw new Error('تعذر العثور على ملفات البناء لتجهيز نسخة الكمبيوتر.');
  }

  const { appName } = resolveAppBranding(options.db.settings);
  const { zipFilename, asciiZipFilename } = getInstallerFilenames(options.db.settings);
  const { pngBuffer, icoBuffer } = resolveLogoAssets(
    options.db,
    rootDir,
    options.logoPngBase64
  );

  const zip = new JSZip();

  zip.file('Install-Sahl-Windows.bat', toCrlfAscii(createInstallBat()));
  zip.file('Build-Setup-EXE.bat', toCrlfAscii(createBuildExeBat()));
  zip.file('README.txt', withBomCrlf(createReadmeTxt(appName)));

  zip.file('_installer/install.ps1', withBomCrlf(createInstallPs1(appName)));
  zip.file('_installer/launch.ps1', withBomCrlf(createLaunchPs1(appName)));
  zip.file('_installer/Launch-Sahl.vbs', toCrlfAscii(createLaunchVbs()));
  zip.file('_installer/uninstall.ps1', withBomCrlf(createUninstallPs1(appName)));
  zip.file('_installer/Uninstall-Sahl.bat', toCrlfAscii(createUninstallBat()));

  addDirectoryToZip(zip, distDir, 'app/dist', ['app/dist/assets/aistudio']);
  if (pngBuffer) {
    zip.file('app/dist/pwa-192x192.png', pngBuffer);
    zip.file('app/dist/pwa-512x512.png', pngBuffer);
    zip.file('app/dist/apple-touch-icon.png', pngBuffer);
  }
  const indexHtmlPath = path.join(distDir, 'index.html');
  const manifestPath = path.join(distDir, 'manifest.webmanifest');
  const { indexHtml, manifest } = buildBrandedHtmlAndManifest(
    fs.existsSync(indexHtmlPath) ? fs.readFileSync(indexHtmlPath, 'utf8') : null,
    fs.existsSync(manifestPath) ? fs.readFileSync(manifestPath, 'utf8') : null,
    options.db.settings
  );
  if (indexHtml) zip.file('app/dist/index.html', indexHtml);
  if (manifest) zip.file('app/dist/manifest.webmanifest', manifest);

  zip.file('app/sahl-server.cjs', fs.readFileSync(serverBundlePath));

  if (icoBuffer) {
    zip.file('app/sahl.ico', icoBuffer);
  }

  if (fs.existsSync(electronMainPath)) {
    zip.file('app/electron/main.cjs', fs.readFileSync(electronMainPath));
  }
  if (fs.existsSync(electronPreloadPath)) {
    zip.file('app/electron/preload.cjs', fs.readFileSync(electronPreloadPath));
  }
  if (fs.existsSync(electronBuilderYmlPath)) {
    zip.file('app/electron-builder.yml', fs.readFileSync(electronBuilderYmlPath));
  }
  zip.file('app/package.json', createElectronPackageJson(appName));

  if (options.includeCurrentData !== false) {
    zip.file('app/data/sahl-db.json', JSON.stringify(options.db, null, 2));
  }

  const buffer = await zip.generateAsync({
    type: 'nodebuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
    platform: 'DOS',
  });

  return {
    buffer,
    filename: zipFilename,
    asciiFilename: asciiZipFilename,
  };
}
