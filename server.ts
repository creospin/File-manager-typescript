import cors from 'cors';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { initializeDatabase } from './server/db/index.ts';
import { errorHandler } from './server/middleware/errorHandler.ts';
import { attachWebSocketServer } from './server/realtime/wsHub.ts';
import filesRouter from './server/routes/files.ts';
import foldersRouter from './server/routes/folders.ts';
import sharesRouter from './server/routes/shares.ts';
import trashRouter from './server/routes/trash.ts';
import workspaceRouter from './server/routes/workspace.ts';
import { ensureStorageDirectories } from './server/storage/diskStorage.ts';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer(): Promise<void> {
  ensureStorageDirectories();
  initializeDatabase();

  const app = express();
  app.set('trust proxy', 1);

  const extraOrigins = (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  const allowedOrigins = new Set<string>([
    'capacitor://localhost',
    'http://localhost',
    'https://localhost',
    'http://localhost:3000',
    ...extraOrigins,
  ]);

  if (process.env.APP_URL) {
    try {
      allowedOrigins.add(new URL(process.env.APP_URL).origin);
    } catch {
      // Ignore malformed APP_URL
    }
  }

  app.use(
    cors({
      origin: (origin, callback) => {
        if (
          !origin ||
          allowedOrigins.has(origin) ||
          origin.startsWith('http://10.') ||
          origin.startsWith('http://192.168.') ||
          origin.endsWith('.run.app')
        ) {
          callback(null, true);
        } else {
          callback(null, false);
        }
      },
      credentials: false,
    })
  );

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // REST API routes
  app.use('/api/folders', foldersRouter);
  app.use('/api/files', filesRouter);
  app.use('/api/trash', trashRouter);
  app.use('/api/shares', sharesRouter);
  app.use('/api', workspaceRouter);

  // Error handler for API routes
  app.use('/api', errorHandler);

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  const httpServer = http.createServer(app);
  attachWebSocketServer(httpServer);

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
