import express from 'express';
import http from 'http';
import net from 'net';
import path from 'path';
import fs from 'fs';
import { createApp } from './createApp';

export interface DesktopServerOptions {
  port?: number;
  host?: string;
  distDir?: string;
  dataDir?: string;
  portFile?: string;
}

export interface DesktopServerHandle {
  url: string;
  port: number;
  close: () => Promise<void>;
}

function resolveExistingDir(candidates: Array<string | undefined>): string {
  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) {
      return path.resolve(candidate);
    }
  }
  return path.resolve(candidates.find(Boolean) || process.cwd());
}

function listenOnAvailablePort(
  httpServer: http.Server,
  preferredPort: number,
  host: string
): Promise<number> {
  return new Promise((resolve, reject) => {
    const onError = (err: NodeJS.ErrnoException) => {
      if (err.code === 'EADDRINUSE' && preferredPort !== 0) {
        httpServer.removeListener('error', onError);
        httpServer.listen(0, host, () => {
          const addr = httpServer.address() as net.AddressInfo | null;
          resolve(addr?.port || 0);
        });
        return;
      }
      reject(err);
    };

    httpServer.once('error', onError);
    httpServer.listen(preferredPort, host, () => {
      httpServer.removeListener('error', onError);
      const addr = httpServer.address() as net.AddressInfo | null;
      resolve(addr?.port || preferredPort);
    });
  });
}

export async function startDesktopServer(
  options: DesktopServerOptions = {}
): Promise<DesktopServerHandle> {
  if (options.dataDir) {
    process.env.SAHL_DATA_DIR = path.resolve(options.dataDir);
  } else if (!process.env.SAHL_DATA_DIR) {
    process.env.SAHL_DATA_DIR = path.resolve(process.cwd(), 'data');
  }

  const distDir = resolveExistingDir([
    options.distDir,
    process.env.SAHL_DIST_DIR,
    path.resolve(__dirname, 'dist'),
    path.resolve(process.cwd(), 'dist'),
  ]);

  const app = createApp();
  const httpServer = http.createServer(app);

  app.get('/api/desktop/ping', (_req, res) => {
    res.json({ ok: true, mode: 'desktop', dataDir: process.env.SAHL_DATA_DIR });
  });

  if (fs.existsSync(distDir)) {
    const noCacheFiles = new Set([
      'index.html',
      'sw.js',
      'registerSW.js',
      'manifest.webmanifest',
    ]);
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          if (noCacheFiles.has(path.basename(filePath))) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
          }
        },
      })
    );
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const preferredPort =
    options.port ?? (process.env.PORT ? Number(process.env.PORT) : 43120);
  const host = options.host || '127.0.0.1';
  const actualPort = await listenOnAvailablePort(httpServer, preferredPort, host);
  const url = `http://${host}:${actualPort}`;

  const portFile = options.portFile || process.env.SAHL_PORT_FILE;
  if (portFile) {
    try {
      fs.mkdirSync(path.dirname(portFile), { recursive: true });
      fs.writeFileSync(portFile, url, 'utf-8');
    } catch {
      // Ignore port file write errors
    }
  }

  return {
    url,
    port: actualPort,
    close: () =>
      new Promise((resolve) => {
        httpServer.close(() => resolve());
      }),
  };
}

const isDirectRun =
  typeof require !== 'undefined' &&
  typeof module !== 'undefined' &&
  require.main === module;

if (isDirectRun) {
  startDesktopServer()
    .then(({ url }) => {
      console.log(`SAHL_DESKTOP_URL=${url}`);
    })
    .catch((err) => {
      console.error('Failed to start Sahl Desktop Server:', err);
      process.exit(1);
    });
}
