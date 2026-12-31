import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import {
  handleCompanionChat,
  handleCompanionChatStream,
  handleCompanionPerformance,
  handleCompanionReindex,
  handleCompanionStatus,
  handleCompanionTestSearch,
} from './server/companionHandlers.ts';
import { handleVisitorInfo } from './server/visitorHandlers.ts';
import {
  handleAdminDeleteGate,
  handleAdminDeletePayload,
  handleAdminDeletePayloadBatch,
  handleAdminListAccess,
  handleAdminSaveGate,
  handleAdminSavePayload,
  handleAdminSavePayloadBatch,
  handleAdminTestMatch,
  handleFetchAccessPayload,
  handlePublicAccessMeta,
  handleVerifyAccessGate,
} from './server/accessGateHandlers.ts';

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

app.set('trust proxy', 1);
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
});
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
// API Routes — Close Friends & Relatives Access Gates
// -----------------------------------------------------------------------------
app.get('/api/access-gates/public-meta', (req, res) => {
  void handlePublicAccessMeta(req, res);
});

app.post('/api/access-gates/verify', (req, res) => {
  void handleVerifyAccessGate(req, res);
});

app.post('/api/access-gates/payload', (req, res) => {
  void handleFetchAccessPayload(req, res);
});

app.post('/api/access-gates/admin/list', (req, res) => {
  void handleAdminListAccess(req, res);
});

app.post('/api/access-gates/admin/save-gate', (req, res) => {
  void handleAdminSaveGate(req, res);
});

app.post('/api/access-gates/admin/delete-gate', (req, res) => {
  void handleAdminDeleteGate(req, res);
});

app.post('/api/access-gates/admin/save-payload', (req, res) => {
  void handleAdminSavePayload(req, res);
});

app.post('/api/access-gates/admin/save-payload-batch', (req, res) => {
  void handleAdminSavePayloadBatch(req, res);
});

app.post('/api/access-gates/admin/delete-payload', (req, res) => {
  void handleAdminDeletePayload(req, res);
});

app.post('/api/access-gates/admin/delete-payload-batch', (req, res) => {
  void handleAdminDeletePayloadBatch(req, res);
});

app.post('/api/access-gates/admin/test-match', (req, res) => {
  void handleAdminTestMatch(req, res);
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
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
