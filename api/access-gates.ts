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
} from '../server/accessGateHandlers.ts';
import type { ApiRequest, ApiResponse } from '../server/companionHandlers.ts';

function resolveRoute(req: ApiRequest): string {
  const url = new URL(req.url || '/', 'http://localhost');
  const queryParts = url.searchParams.getAll('__route').filter(Boolean);
  if (queryParts.length > 0) {
    return queryParts.join('/').replace(/^\/+|\/+$/g, '').replace(/\/+/g, '/');
  }
  const pathname = url.pathname.replace(/^\/+|\/+$/g, '');
  const prefix = 'api/access-gates/';
  if (pathname.startsWith(prefix)) {
    return pathname.slice(prefix.length).replace(/^\/+|\/+$/g, '');
  }
  return '';
}

function sendMethodNotAllowed(res: ApiResponse, allowed: 'GET' | 'POST'): void {
  res.statusCode = 405;
  res.setHeader('Allow', allowed);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify({ ok: false, error: `Method not allowed. Use ${allowed}.` }));
}

function requireMethod(req: ApiRequest, res: ApiResponse, expected: 'GET' | 'POST'): boolean {
  const method = (req.method || 'GET').toUpperCase();
  if (method !== expected) {
    sendMethodNotAllowed(res, expected);
    return false;
  }
  return true;
}

/**
 * Single Vercel Serverless Function router for all /api/access-gates/* endpoints
 * (keeps the deployment well within Vercel Hobby's 12-function limit).
 */
export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  const route = resolveRoute(req);

  switch (route) {
    case 'public-meta':
      if (!requireMethod(req, res, 'GET')) return;
      await handlePublicAccessMeta(req, res);
      return;
    case 'verify':
      if (!requireMethod(req, res, 'POST')) return;
      await handleVerifyAccessGate(req, res);
      return;
    case 'payload':
      if (!requireMethod(req, res, 'POST')) return;
      await handleFetchAccessPayload(req, res);
      return;
    case 'admin/list':
      if (!requireMethod(req, res, 'POST')) return;
      await handleAdminListAccess(req, res);
      return;
    case 'admin/save-gate':
      if (!requireMethod(req, res, 'POST')) return;
      await handleAdminSaveGate(req, res);
      return;
    case 'admin/delete-gate':
      if (!requireMethod(req, res, 'POST')) return;
      await handleAdminDeleteGate(req, res);
      return;
    case 'admin/save-payload':
      if (!requireMethod(req, res, 'POST')) return;
      await handleAdminSavePayload(req, res);
      return;
    case 'admin/save-payload-batch':
      if (!requireMethod(req, res, 'POST')) return;
      await handleAdminSavePayloadBatch(req, res);
      return;
    case 'admin/delete-payload':
      if (!requireMethod(req, res, 'POST')) return;
      await handleAdminDeletePayload(req, res);
      return;
    case 'admin/delete-payload-batch':
      if (!requireMethod(req, res, 'POST')) return;
      await handleAdminDeletePayloadBatch(req, res);
      return;
    case 'admin/test-match':
      if (!requireMethod(req, res, 'POST')) return;
      await handleAdminTestMatch(req, res);
      return;
    default:
      res.statusCode = 404;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.end(JSON.stringify({ ok: false, error: 'Access gate endpoint not found.' }));
  }
}
