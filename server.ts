import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { CONFIG } from './server/config.ts';
import { getDb } from './server/database/db.ts';
import { createApiRouter } from './server/api/routes.ts';
import { ensureSampleDocumentsSeeded } from './server/services/rag_service.ts';

async function bootstrapServer() {
  getDb();
  await ensureSampleDocumentsSeeded();

  const app = express();
  app.use(express.json({ limit: '8mb' }));

  app.use('/api', createApiRouter());

  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(process.cwd(), 'dist');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(CONFIG.port, '0.0.0.0', () => {
    console.log(`DocuMind Agent server running on http://0.0.0.0:${CONFIG.port}`);
  });
}

bootstrapServer().catch((err) => {
  console.error('Failed to start DocuMind Agent server:', err);
  process.exit(1);
});
