import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  getArchiveIndex,
  getCompanionStatusPayload,
  getPerformanceReport,
  runCompanionChat,
  runCompanionChatStream,
  runSearchPreview,
  verifyAdminRequest,
  warmArchiveIndexInBackground,
} from './server/companionEngine.ts';

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

app.set('trust proxy', 1);
app.use(express.json({ limit: '128kb' }));

// Lightweight in-memory rate limiter for visitor chat requests (30 req / 60s per IP)
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function rateLimitChat(req: Request, res: Response, next: NextFunction) {
  const now = Date.now();
  const key = req.ip || 'unknown';
  const entry = rateBuckets.get(key);
  if (!entry || entry.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + 60_000 });
    next();
    return;
  }
  if (entry.count >= 30) {
    res.status(429).json({
      error: 'Too many questions sent in a short moment. Please wait a minute and try again.',
    });
    return;
  }
  entry.count += 1;
  next();
}

setInterval(() => {
  const now = Date.now();
  for (const [k, v] of rateBuckets.entries()) {
    if (v.resetAt <= now) rateBuckets.delete(k);
  }
}, 5 * 60_000).unref();

function formatUpstreamError(err: unknown): { status: number; message: string } {
  const statusCode =
    typeof (err as { statusCode?: unknown })?.statusCode === 'number'
      ? (err as { statusCode: number }).statusCode
      : typeof (err as { status?: unknown })?.status === 'number'
        ? (err as { status: number }).status
        : 500;
  const rawMsg = err instanceof Error ? err.message : String(err);
  const lower = rawMsg.toLowerCase();

  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || statusCode === 403) {
    return {
      status: 503,
      message: 'The AI service key is missing or needs attention in Settings > Secrets.',
    };
  }
  if (lower.includes('resource_exhausted') || statusCode === 429) {
    return {
      status: 429,
      message: 'The AI service quota is temporarily reached. Please try again shortly.',
    };
  }
  if (statusCode === 503) {
    return { status: 503, message: rawMsg };
  }
  if (statusCode === 404 || lower.includes('not_found')) {
    return {
      status: 404,
      message: 'The configured AI model was not found. An administrator can select a supported model in the dashboard.',
    };
  }
  return {
    status: statusCode >= 400 && statusCode < 600 ? statusCode : 500,
    message: 'Unable to reach The Memory Companion right now. Please try again in a moment.',
  };
}

function parseChatBody(req: Request): {
  error?: string;
  message: string;
  history: { role: 'user' | 'assistant'; text: string }[];
  context?: {
    activeSection?: string;
    selectedMemoryKey?: string;
    selectedConversationId?: string;
  };
} {
  const body = req.body as {
    message?: unknown;
    history?: unknown;
    context?: {
      activeSection?: unknown;
      selectedMemoryKey?: unknown;
      selectedConversationId?: unknown;
    };
  };

  const message = typeof body?.message === 'string' ? body.message.trim() : '';
  if (!message || message.length > 1500) {
    return { error: 'Please enter a question between 1 and 1,500 characters.', message: '', history: [] };
  }

  const history = Array.isArray(body.history)
    ? body.history
        .slice(-6)
        .filter(
          (h): h is { role: 'user' | 'assistant'; text: string } =>
            Boolean(
              h &&
                typeof h === 'object' &&
                ((h as { role?: unknown }).role === 'user' || (h as { role?: unknown }).role === 'assistant') &&
                typeof (h as { text?: unknown }).text === 'string',
            ),
        )
        .map((h) => ({ role: h.role, text: h.text.slice(0, 1200) }))
    : [];

  const context = body.context
    ? {
        activeSection: typeof body.context.activeSection === 'string' ? body.context.activeSection.slice(0, 40) : undefined,
        selectedMemoryKey:
          typeof body.context.selectedMemoryKey === 'string' && /^[a-z]+:[a-zA-Z0-9_-]+$/.test(body.context.selectedMemoryKey)
            ? body.context.selectedMemoryKey
            : undefined,
        selectedConversationId:
          typeof body.context.selectedConversationId === 'string' && /^[a-zA-Z0-9_-]+$/.test(body.context.selectedConversationId)
            ? body.context.selectedConversationId
            : undefined,
      }
    : undefined;

  return { message, history, context };
}

// -----------------------------------------------------------------------------
// API Routes — The Memory Companion
// -----------------------------------------------------------------------------
app.get('/api/companion/status', async (_req, res) => {
  try {
    const payload = await getCompanionStatusPayload();
    res.json(payload);
  } catch (err) {
    console.error('Companion status error:', err);
    res.status(500).json({ error: 'Unable to load Memory Companion status.' });
  }
});

// Real SSE Streaming endpoint
app.post('/api/companion/chat/stream', rateLimitChat, async (req, res) => {
  const parsed = parseChatBody(req);
  if (parsed.error) {
    res.status(400).json({ error: parsed.error });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const controller = new AbortController();
  let closed = false;

  const sendEvent = (event: string, data: unknown) => {
    if (closed || res.writableEnded) return;
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  res.on('close', () => {
    if (!res.writableEnded) {
      closed = true;
      controller.abort();
    }
  });

  try {
    await runCompanionChatStream(
      {
        message: parsed.message,
        history: parsed.history,
        context: parsed.context,
      },
      {
        signal: controller.signal,
        onStatus: (stage, label, intent) => sendEvent('status', { stage, label, intent }),
        onSources: (payload) => sendEvent('sources', payload),
        onDelta: (text) => sendEvent('delta', { text }),
        onDone: (payload) => sendEvent('done', payload),
      },
    );
  } catch (err) {
    if (!controller.signal.aborted) {
      console.error('Companion stream error:', err);
      const { message } = formatUpstreamError(err);
      sendEvent('error', { error: message });
    }
  } finally {
    if (!res.writableEnded) res.end();
  }
});

// Fast single-pass JSON endpoint (kept for compatibility / automated tests)
app.post('/api/companion/chat', rateLimitChat, async (req, res) => {
  const parsed = parseChatBody(req);
  if (parsed.error) {
    res.status(400).json({ error: parsed.error });
    return;
  }
  try {
    const result = await runCompanionChat({
      message: parsed.message,
      history: parsed.history,
      context: parsed.context,
    });
    res.json(result);
  } catch (err) {
    console.error('Companion chat error:', err);
    const { status, message } = formatUpstreamError(err);
    res.status(status).json({ error: message });
  }
});

app.get('/api/companion/performance', async (req, res) => {
  const authResult = await verifyAdminRequest(req.headers.authorization);
  if (!authResult.ok) {
    res.status(403).json({ error: 'Administrator verification required.' });
    return;
  }
  res.json(getPerformanceReport());
});

app.post('/api/companion/reindex', async (req, res) => {
  const authResult = await verifyAdminRequest(req.headers.authorization);
  if (!authResult.ok) {
    res.status(403).json({ error: 'Administrator verification required.' });
    return;
  }
  try {
    await getArchiveIndex(true);
    const payload = await getCompanionStatusPayload();
    res.json(payload);
  } catch (err) {
    console.error('Companion reindex error:', err);
    res.status(500).json({ error: 'Unable to rebuild the public archive index.' });
  }
});

app.post('/api/companion/test-search', async (req, res) => {
  const authResult = await verifyAdminRequest(req.headers.authorization);
  if (!authResult.ok) {
    res.status(403).json({ error: 'Administrator verification required.' });
    return;
  }
  const query = typeof req.body?.query === 'string' ? req.body.query.trim().slice(0, 200) : '';
  if (!query) {
    res.status(400).json({ error: 'Enter a search phrase to test retrieval.' });
    return;
  }
  try {
    const idx = await getArchiveIndex(false);
    const hits = runSearchPreview(idx, query, { limit: 10 });
    res.json({
      query,
      totalIndexed: idx.records.length,
      results: hits.map(({ record, score }) => ({
        key: record.key,
        typeLabel: record.typeLabel,
        title: record.title,
        subtitle: record.subtitle,
        dateLabel: record.dateLabel,
        score: Number(score.toFixed(1)),
      })),
    });
  } catch (err) {
    console.error('Companion test search error:', err);
    res.status(500).json({ error: 'Unable to run retrieval test.' });
  }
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
