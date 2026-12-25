import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { warmArchiveIndexInBackground } from './server/companionEngine.ts';
import {
  handleCompanionChat,
  handleCompanionChatStream,
  handleCompanionPerformance,
  handleCompanionReindex,
  handleCompanionStatus,
  handleCompanionTestSearch,
} from './server/companionHandlers.ts';
import { handleVisitorInfo } from './server/visitorHandlers.ts';

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

app.set('trust proxy', 1);
app.use(express.json({ limit: '128kb' }));

// -----------------------------------------------------------------------------
// API Routes — The Memory Companion (shared with Vercel /api/companion/*)
// -----------------------------------------------------------------------------
app.get('/api/companion/status', (req, res) => {
  void handleCompanionStatus(req, res);
});

app.post('/api/companion/chat/stream', (req, res) => {
  void handleCompanionChatStream(req, res);
});

app.post('/api/companion/chat', (req, res) => {
  void handleCompanionChat(req, res);
});

app.get('/api/companion/performance', (req, res) => {
  void handleCompanionPerformance(req, res);
});

app.post('/api/companion/reindex', (req, res) => {
  void handleCompanionReindex(req, res);
});

app.post('/api/companion/test-search', (req, res) => {
  void handleCompanionTestSearch(req, res);
});

// Visitor network & geo info (shared with Vercel /api/visitor/info)
app.get('/api/visitor/info', (req, res) => {
  void handleVisitorInfo(req, res);
});

// -----------------------------------------------------------------------------
// Static Assets / Vite Middleware Integration
// -----------------------------------------------------------------------------
async function start() {
  if (!isProd) {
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
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
    // Warm public archive index eagerly so first visitor query is instant
    warmArchiveIndexInBackground();
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
