import express from 'express';
import http from 'http';
import path from 'path';
import { createApp } from './src/server/createApp';

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  const app = createApp();
  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const disableHmrWsPlugin = {
      name: 'sahl-disable-hmr-client-ws',
      enforce: 'post' as const,
      transform(code: string, id: string) {
        const cleanId = id.split('?')[0].replace(/\\/g, '/');
        if (cleanId.endsWith('/vite/dist/client/client.mjs')) {
          const patched = code.replace(
            /const transport = normalizeModuleRunnerTransport\(\(\(\) => \{[\s\S]*?\}\)\(\)\);/,
            'const transport = normalizeModuleRunnerTransport({ async connect() {}, async disconnect() {}, async send() {} });'
          );
          if (patched !== code) {
            return { code: patched, map: null };
          }
        }
      },
    };
    const vite = await createViteServer({
      plugins: hmrDisabled ? [disableHmrWsPlugin] : [],
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: hmrDisabled ? false : true,
        ws: hmrDisabled ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Sahl ERP server running at http://localhost:${PORT}`);
  });
}

startServer();
