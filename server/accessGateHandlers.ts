import type { ApiRequest, ApiResponse } from './companionHandlers.ts';
import {
  deleteAdminGate,
  deleteAdminPayload,
  deleteAdminPayloadBatch,
  fetchDecryptedPayload,
  getPublicAccessGateMeta,
  listAdminAccessData,
  runAdminTestMatch,
  saveAdminGate,
  saveAdminPayload,
  saveAdminPayloadBatch,
  verifyAccessGateAnswer,
} from './accessGateEngine.ts';

function getHeader(req: ApiRequest, name: string): string | undefined {
  const val = req.headers[name.toLowerCase()];
  if (Array.isArray(val)) return val[0];
  return typeof val === 'string' ? val : undefined;
}

function getClientIp(req: ApiRequest): string {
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

function sendJson(res: ApiResponse, statusCode: number, payload: unknown): void {
  if (res.writableEnded) return;
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

function getBodyObject(req: ApiRequest): Record<string, unknown> {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return req.body as Record<string, unknown>;
  }
  return {};
}

export async function handlePublicAccessMeta(_req: ApiRequest, res: ApiResponse): Promise<void> {
  try {
    const data = await getPublicAccessGateMeta();
    sendJson(res, 200, data);
  } catch (err) {
    sendJson(res, 500, {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to load access gate metadata.',
    });
  }
}

export async function handleVerifyAccessGate(req: ApiRequest, res: ApiResponse): Promise<void> {
  try {
    const body = getBodyObject(req);
    const unlockHeader = getHeader(req, 'x-access-unlock-token');
    const result = await verifyAccessGateAnswer({
      gateId: typeof body.gateId === 'string' ? body.gateId : '',
      answer: typeof body.answer === 'string' ? body.answer : '',
      clientIp: getClientIp(req),
      existingToken:
        typeof body.existingToken === 'string' ? body.existingToken : unlockHeader,
    });
    sendJson(res, result.status, result.body);
  } catch (err) {
    sendJson(res, 500, {
      ok: false,
      unlocked: false,
      reason: err instanceof Error ? err.message : 'Verification could not be completed.',
    });
  }
}

export async function handleFetchAccessPayload(req: ApiRequest, res: ApiResponse): Promise<void> {
  try {
    const body = getBodyObject(req);
    const unlockHeader = getHeader(req, 'x-access-unlock-token');
    const result = await fetchDecryptedPayload({
      collection: typeof body.collection === 'string' ? body.collection : '',
      recordId: typeof body.recordId === 'string' ? body.recordId : '',
      unlockToken: typeof body.token === 'string' ? body.token : unlockHeader,
    });
    sendJson(res, result.status, result.body);
  } catch (err) {
    sendJson(res, 500, {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to load protected details.',
    });
  }
}

export async function handleAdminListAccess(req: ApiRequest, res: ApiResponse): Promise<void> {
  try {
    const result = await listAdminAccessData(getHeader(req, 'authorization'));
    sendJson(res, result.status, result.body);
  } catch (err) {
    sendJson(res, 500, {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to load admin access configuration.',
    });
  }
}

export async function handleAdminSaveGate(req: ApiRequest, res: ApiResponse): Promise<void> {
  try {
    const result = await saveAdminGate(getHeader(req, 'authorization'), getBodyObject(req));
    sendJson(res, result.status, result.body);
  } catch (err) {
    sendJson(res, 500, {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to save access gate.',
    });
  }
}

export async function handleAdminDeleteGate(req: ApiRequest, res: ApiResponse): Promise<void> {
  try {
    const body = getBodyObject(req);
    const result = await deleteAdminGate(
      getHeader(req, 'authorization'),
      typeof body.id === 'string' ? body.id : '',
    );
    sendJson(res, result.status, result.body);
  } catch (err) {
    sendJson(res, 500, {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to delete access gate.',
    });
  }
}

export async function handleAdminSavePayload(req: ApiRequest, res: ApiResponse): Promise<void> {
  try {
    const result = await saveAdminPayload(getHeader(req, 'authorization'), getBodyObject(req));
    sendJson(res, result.status, result.body);
  } catch (err) {
    sendJson(res, 500, {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to save close-friends content.',
    });
  }
}

export async function handleAdminDeletePayload(req: ApiRequest, res: ApiResponse): Promise<void> {
  try {
    const body = getBodyObject(req);
    const result = await deleteAdminPayload(
      getHeader(req, 'authorization'),
      typeof body.id === 'string' ? body.id : '',
    );
    sendJson(res, result.status, result.body);
  } catch (err) {
    sendJson(res, 500, {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to remove close-friends link.',
    });
  }
}

export async function handleAdminSavePayloadBatch(req: ApiRequest, res: ApiResponse): Promise<void> {
  try {
    const result = await saveAdminPayloadBatch(getHeader(req, 'authorization'), getBodyObject(req));
    sendJson(res, result.status, result.body);
  } catch (err) {
    sendJson(res, 500, {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to save close-friends event atomically.',
    });
  }
}

export async function handleAdminDeletePayloadBatch(req: ApiRequest, res: ApiResponse): Promise<void> {
  try {
    const body = getBodyObject(req);
    const result = await deleteAdminPayloadBatch(getHeader(req, 'authorization'), body.ids);
    sendJson(res, result.status, result.body);
  } catch (err) {
    sendJson(res, 500, {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to remove close-friends event.',
    });
  }
}

export async function handleAdminTestMatch(req: ApiRequest, res: ApiResponse): Promise<void> {
  try {
    const result = await runAdminTestMatch(getHeader(req, 'authorization'), getBodyObject(req));
    sendJson(res, result.status, result.body);
  } catch (err) {
    sendJson(res, 500, {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to test answer matching.',
    });
  }
}
