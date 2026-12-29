import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as dotenv from 'dotenv';
import { hasDatabaseConfig } from './src/db/index.ts';
import { runMigrations } from './src/db/migrate.ts';
import { createApp } from './src/server/app.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  if (hasDatabaseConfig()) {
    try {
      await runMigrations();
      console.log('Database migrations applied.');
    } catch (err) {
      console.error('Failed to apply database migrations on startup:', err);
    }
  } else {
    console.warn('Database configuration not set; skipping startup migrations.');
  }

  const app = createApp();
  const PORT = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.K_SERVICE);
  const httpServer = http.createServer(app);

  if (!isProd) {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: hmrDisabled ? false : { server: httpServer },
        watch: hmrDisabled ? null : undefined,
      },
      appType: 'spa',
    });

    if (hmrDisabled) {
      app.get('/@vite/client', async (_req, res, next) => {
        try {
          const result = await vite.transformRequest('/@vite/client');
          if (!result?.code) {
            next();
            return;
          }
          const patchedCode = result.code
            .replace('await wsTransport.connect(handlers);', 'return;')
            .replace('ws.send(JSON.stringify(data));', 'ws?.send(JSON.stringify(data));');
          res
            .status(200)
            .set('Content-Type', 'application/javascript; charset=utf-8')
            .set('Cache-Control', 'no-cache')
            .send(patchedCode);
        } catch (err) {
          next(err);
        }
      });
    }

    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
