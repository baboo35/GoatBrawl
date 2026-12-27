import express from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const IS_PROD = process.env.NODE_ENV === 'production';

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });

    app.use(vite.middlewares);

    app.get(['/', '/index.html'], async (req, res, next) => {
      try {
        const raw = await fs.readFile(path.join(__dirname, 'index.html'), 'utf-8');
        const html = await vite.transformIndexHtml(req.originalUrl, raw);
        res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(html);
      } catch (err) {
        next(err);
      }
    });

    app.get(['/assets', '/assets.html'], async (req, res, next) => {
      try {
        const raw = await fs.readFile(path.join(__dirname, 'assets.html'), 'utf-8');
        const html = await vite.transformIndexHtml(req.originalUrl, raw);
        res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(html);
      } catch (err) {
        next(err);
      }
    });

    app.use(async (req, res, next) => {
      if (req.method === 'GET' && !path.extname(req.path)) {
        try {
          const raw = await fs.readFile(path.join(__dirname, 'index.html'), 'utf-8');
          const html = await vite.transformIndexHtml(req.originalUrl, raw);
          res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(html);
        } catch (err) {
          next(err);
        }
        return;
      }
      res.status(404).send('Not Found');
    });
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir, { index: false }));

    app.get(['/', '/index.html'], (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });

    app.get(['/assets', '/assets.html'], (_req, res) => {
      res.sendFile(path.join(distDir, 'assets.html'));
    });

    app.use((req, res) => {
      if (req.method === 'GET' && !path.extname(req.path)) {
        res.sendFile(path.join(distDir, 'index.html'));
        return;
      }
      res.status(404).send('Not Found');
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`GoatBrawl server listening on http://${HOST}:${PORT}`);
  });
}

void startServer();
