import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  getArchiveIndex,
  getCompanionStatusPayload,
  getPerformanceReport,
  runCompanionChat,
  runCompanionChatStream,
  runSearchPreview,
  verifyAdminRequest,
} from './companionEngine.ts';

const MAX_BODY_BYTES = 128 * 1024;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 30;

export type ApiRequest = IncomingMessage & {
  body?: unknown;
  ip?: string;
};

export type ApiResponse = ServerResponse & {
  flushHeaders?: () => void;
};

// Lightweight in-memory rate limiter for visitor chat requests (30 req / 60s per IP)
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

setInterval(() => {
  const now = Date.now();
  for (const [k, v] of rateBuckets.entries()) {
    if (v.resetAt <= now) rateBuckets.delete(k);
  }
}, 5 * 60_000).unref();

function getHeader(req: ApiRequest, name: string): string | undefined {
  const val = req.headers[name.toLowerCase()];
  if (Array.isArray(val)) return val[0];
  return typeof val === 'string' ? val : undefined;
}

function getClientKey(req: ApiRequest): string {
  if (typeof req.ip === 'string' && req.ip) return req.ip;
  const realIp = getHeader(req, 'x-real-ip')?.trim();
  if (realIp) return realIp;
  const forwarded = getHeader(req, 'x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  return req.socket?.remoteAddress || 'unknown';
}

function isRateLimited(req: ApiRequest): boolean {
  const now = Date.now();
  const key = getClientKey(req);
  const entry = rateBuckets.get(key);
  if (!entry || entry.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return false;
  }
  if (entry.count >= RATE_LIMIT_MAX_REQUESTS) {
    return true;
  }
  entry.count += 1;
  return false;
}

function sendJson(
  res: ApiResponse,
  statusCode: number,
  payload: unknown,
  options?: { noStore?: boolean },
): void {
  if (res.writableEnded) return;
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (options?.noStore) {
    res.setHeader('Cache-Control', 'no-store');
  }
  res.end(JSON.stringify(payload));
}

function requireMethod(req: ApiRequest, res: ApiResponse, expected: 'GET' | 'POST'): boolean {
  const method = (req.method || 'GET').toUpperCase();
  if (method !== expected) {
    res.setHeader('Allow', expected);
    sendJson(res, 405, { error: `Method ${method} is not allowed on this endpoint.` });
    return false;
  }
  return true;
}

async function readJsonBody(
  req: ApiRequest,
): Promise<{ ok: true; body: unknown } | { ok: false; status: number; error: string }> {
  // Already parsed by Express or Vercel runtime
  if (req.body !== undefined) {
    if (typeof req.body === 'string') {
      if (Buffer.byteLength(req.body, 'utf-8') > MAX_BODY_BYTES) {
        return { ok: false, status: 413, error: 'Request payload is too large.' };
      }
      try {
        return { ok: true, body: JSON.parse(req.body) as unknown };
      } catch {
        return { ok: false, status: 400, error: 'Invalid JSON request body.' };
      }
    }
    if (Buffer.isBuffer(req.body)) {
      if (req.body.byteLength > MAX_BODY_BYTES) {
        return { ok: false, status: 413, error: 'Request payload is too large.' };
      }
      try {
        return { ok: true, body: JSON.parse(req.body.toString('utf-8')) as unknown };
      } catch {
        return { ok: false, status: 400, error: 'Invalid JSON request body.' };
      }
    }
    return { ok: true, body: req.body };
  }

  // Raw Node HTTP stream (e.g. unparsed serverless request)
  const contentLength = Number(getHeader(req, 'content-length') || '0');
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    return { ok: false, status: 413, error: 'Request payload is too large.' };
  }

  return await new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    let settled = false;

    const finish = (
      result: { ok: true; body: unknown } | { ok: false; status: number; error: string },
    ) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    req.on('data', (chunk: Buffer | string) => {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, 'utf-8');
      totalBytes += buf.byteLength;
      if (totalBytes > MAX_BODY_BYTES) {
        req.destroy();
        finish({ ok: false, status: 413, error: 'Request payload is too large.' });
        return;
      }
      chunks.push(buf);
    });

    req.on('end', () => {
      if (totalBytes === 0) {
        finish({ ok: true, body: {} });
        return;
      }
      try {
        const raw = Buffer.concat(chunks).toString('utf-8');
        finish({ ok: true, body: JSON.parse(raw) as unknown });
      } catch {
        finish({ ok: false, status: 400, error: 'Invalid JSON request body.' });
      }
    });

    req.on('error', () => {
      finish({ ok: false, status: 400, error: 'Unable to read request body.' });
    });
  });
}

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
      message:
        'The configured AI model was not found. An administrator can select a supported model in the dashboard.',
    };
  }
  return {
    status: statusCode >= 400 && statusCode < 600 ? statusCode : 500,
    message: 'Unable to reach The Memory Companion right now. Please try again in a moment.',
  };
}

function parseChatBody(rawBody: unknown): {
  error?: string;
  message: string;
  history: { role: 'user' | 'assistant'; text: string }[];
  context?: {
    activeSection?: string;
    selectedMemoryKey?: string;
    selectedConversationId?: string;
  };
} {
  const body = (rawBody && typeof rawBody === 'object' ? rawBody : {}) as {
    message?: unknown;
    history?: unknown;
    context?: {
      activeSection?: unknown;
      selectedMemoryKey?: unknown;
      selectedConversationId?: unknown;
    };
  };

  const message = typeof body.message === 'string' ? body.message.trim() : '';
  if (!message || message.length > 1500) {
    return {
      error: 'Please enter a question between 1 and 1,500 characters.',
      message: '',
      history: [],
    };
  }

  const history = Array.isArray(body.history)
    ? body.history
        .slice(-6)
        .filter(
          (h): h is { role: 'user' | 'assistant'; text: string } =>
            Boolean(
              h &&
                typeof h === 'object' &&
                ((h as { role?: unknown }).role === 'user' ||
                  (h as { role?: unknown }).role === 'assistant') &&
                typeof (h as { text?: unknown }).text === 'string',
            ),
        )
        .map((h) => ({ role: h.role, text: h.text.slice(0, 1200) }))
    : [];

  const context =
    body.context && typeof body.context === 'object'
      ? {
          activeSection:
            typeof body.context.activeSection === 'string'
              ? body.context.activeSection.slice(0, 40)
              : undefined,
          selectedMemoryKey:
            typeof body.context.selectedMemoryKey === 'string' &&
            /^[a-z]+:[a-zA-Z0-9_-]+$/.test(body.context.selectedMemoryKey)
              ? body.context.selectedMemoryKey
              : undefined,
          selectedConversationId:
            typeof body.context.selectedConversationId === 'string' &&
            /^[a-zA-Z0-9_-]+$/.test(body.context.selectedConversationId)
              ? body.context.selectedConversationId
              : undefined,
        }
      : undefined;

  return { message, history, context };
}

export async function handleCompanionStatus(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!requireMethod(req, res, 'GET')) return;
  try {
    const payload = await getCompanionStatusPayload();
    sendJson(res, 200, payload);
  } catch (err) {
    console.error('Companion status error:', err);
    sendJson(res, 500, { error: 'Unable to load Memory Companion status.' });
  }
}

export async function handleCompanionChatStream(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!requireMethod(req, res, 'POST')) return;
  if (isRateLimited(req)) {
    sendJson(res, 429, {
      error: 'Too many questions sent in a short moment. Please wait a minute and try again.',
    });
    return;
  }

  const bodyResult = await readJsonBody(req);
  if (bodyResult.ok === false) {
    sendJson(res, bodyResult.status, { error: bodyResult.error });
    return;
  }

  const parsed = parseChatBody(bodyResult.body);
  if (parsed.error) {
    sendJson(res, 400, { error: parsed.error });
    return;
  }

  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.setHeader('X-Content-Type-Options', 'nosniff');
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
        onStatus: (stage, label, intent, meta) =>
          sendEvent('status', {
            stage,
            label,
            intent,
            detail: meta?.detail,
            stepStatus: meta?.stepStatus,
            durationMs: meta?.durationMs,
          }),
        onThought: (text) => sendEvent('thought', { text }),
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
}

export async function handleCompanionChat(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!requireMethod(req, res, 'POST')) return;
  if (isRateLimited(req)) {
    sendJson(res, 429, {
      error: 'Too many questions sent in a short moment. Please wait a minute and try again.',
    });
    return;
  }

  const bodyResult = await readJsonBody(req);
  if (bodyResult.ok === false) {
    sendJson(res, bodyResult.status, { error: bodyResult.error });
    return;
  }

  const parsed = parseChatBody(bodyResult.body);
  if (parsed.error) {
    sendJson(res, 400, { error: parsed.error });
    return;
  }

  try {
    const result = await runCompanionChat({
      message: parsed.message,
      history: parsed.history,
      context: parsed.context,
    });
    sendJson(res, 200, result);
  } catch (err) {
    console.error('Companion chat error:', err);
    const { status, message } = formatUpstreamError(err);
    sendJson(res, status, { error: message });
  }
}

export async function handleCompanionPerformance(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!requireMethod(req, res, 'GET')) return;
  const authResult = await verifyAdminRequest(getHeader(req, 'authorization'));
  if (!authResult.ok) {
    sendJson(res, 403, { error: 'Administrator verification required.' }, { noStore: true });
    return;
  }
  sendJson(res, 200, getPerformanceReport(), { noStore: true });
}

export async function handleCompanionReindex(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!requireMethod(req, res, 'POST')) return;
  const authResult = await verifyAdminRequest(getHeader(req, 'authorization'));
  if (!authResult.ok) {
    sendJson(res, 403, { error: 'Administrator verification required.' }, { noStore: true });
    return;
  }
  try {
    await getArchiveIndex(true);
    const payload = await getCompanionStatusPayload();
    sendJson(res, 200, payload, { noStore: true });
  } catch (err) {
    console.error('Companion reindex error:', err);
    sendJson(res, 500, { error: 'Unable to rebuild the public archive index.' }, { noStore: true });
  }
}

export async function handleCompanionTestSearch(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!requireMethod(req, res, 'POST')) return;
  const authResult = await verifyAdminRequest(getHeader(req, 'authorization'));
  if (!authResult.ok) {
    sendJson(res, 403, { error: 'Administrator verification required.' }, { noStore: true });
    return;
  }

  const bodyResult = await readJsonBody(req);
  if (bodyResult.ok === false) {
    sendJson(res, bodyResult.status, { error: bodyResult.error }, { noStore: true });
    return;
  }

  const body = (bodyResult.body && typeof bodyResult.body === 'object' ? bodyResult.body : {}) as {
    query?: unknown;
  };
  const query = typeof body.query === 'string' ? body.query.trim().slice(0, 200) : '';
  if (!query) {
    sendJson(res, 400, { error: 'Enter a search phrase to test retrieval.' }, { noStore: true });
    return;
  }

  try {
    const idx = await getArchiveIndex(false);
    const hits = runSearchPreview(idx, query, { limit: 10 });
    sendJson(
      res,
      200,
      {
        query,
        totalIndexed: idx.records.length,
        results: hits.map(({ record, score, snippet, matchedFields }) => ({
          key: record.key,
          typeLabel: record.typeLabel,
          title: record.title,
          subtitle: record.subtitle,
          dateLabel: record.dateLabel,
          score: Number(score.toFixed(1)),
          snippet,
          matchedFields,
        })),
      },
      { noStore: true },
    );
  } catch (err) {
    console.error('Companion test search error:', err);
    sendJson(res, 500, { error: 'Unable to run retrieval test.' }, { noStore: true });
  }
}
