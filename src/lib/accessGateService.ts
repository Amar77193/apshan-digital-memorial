import { auth } from './firebase';
import type {
  AccessGateAppearance,
  AccessGateCollectionKey,
  AccessGatePayloadResponse,
  AccessGatePublicMetaResponse,
  AccessGateScope,
  AccessGateSensitivity,
  AccessGateTestMatchResponse,
  AccessGateVerifyResponse,
  CloseFriendDecryptedPayload,
  CloseFriendGatePublic,
  CloseFriendPayloadPublic,
} from '../types/accessGate';

export interface AdminGateRecord extends CloseFriendGatePublic {
  secretMeta: {
    hasAnswer: boolean;
    primaryAnswer: string;
    acceptedVariants: string[];
    keywords: string[];
    sensitivity: AccessGateSensitivity;
    aiContextNote: string;
    decryptError?: boolean;
  };
}

export interface AdminPayloadRecord extends CloseFriendPayloadPublic {
  decryptedContent: CloseFriendDecryptedPayload;
  decryptError?: boolean;
}

export interface AdminListAccessResponse {
  ok: boolean;
  configured: boolean;
  gates: AdminGateRecord[];
  payloads: AdminPayloadRecord[];
  error?: string;
}

export interface SaveAdminGateInput {
  id?: string;
  label: string;
  scope: AccessGateScope;
  groupKey: string;
  question: string;
  hint: string;
  noticeTitle: string;
  noticeBody: string;
  cooldownSeconds: number;
  maxAttempts: number;
  allowAiCheck: boolean;
  active: boolean;
  primaryAnswer: string;
  acceptedVariants: string[];
  keywords: string[];
  sensitivity: AccessGateSensitivity;
  aiContextNote: string;
}

export interface SaveAdminPayloadInput {
  collection: AccessGateCollectionKey;
  recordId: string;
  gateId: string;
  appearance: AccessGateAppearance;
  active: boolean;
  content: CloseFriendDecryptedPayload;
}

export interface SaveAdminPayloadBatchInput {
  targets: Array<{ collection: AccessGateCollectionKey; recordId: string }>;
  removePayloadIds?: string[];
  gateId: string;
  appearance: AccessGateAppearance;
  active: boolean;
  batchId?: string;
  batchLabel?: string;
  content: CloseFriendDecryptedPayload;
}

export interface SaveAdminPayloadBatchResult {
  ok: boolean;
  batchId: string;
  batchLabel: string;
  savedIds: string[];
  removedIds: string[];
  count: number;
  teaserSummary: string;
  protectedCount: number;
}

export interface TestMatchInput {
  question: string;
  sampleAnswer: string;
  primaryAnswer: string;
  acceptedVariants: string[];
  keywords: string[];
  sensitivity: AccessGateSensitivity;
  allowAiCheck: boolean;
  aiContextNote: string;
}

async function getAdminAuthHeader(forceRefresh = false): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in as an administrator first.');
  const token = await user.getIdToken(forceRefresh);
  return { Authorization: `Bearer ${token}` };
}

async function adminPostJson<T>(url: string, body: unknown): Promise<T> {
  const send = async (forceRefresh: boolean) => {
    const authHeaders = await getAdminAuthHeader(forceRefresh);
    const res = await fetch(url, {
      method: 'POST',
      headers: { ...authHeaders, 'Content-Type': 'application/json' },
      cache: 'no-store',
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => ({}))) as T & { ok?: boolean; error?: string };
    return { res, data };
  };

  let attempt = await send(false);
  if (
    !attempt.res.ok &&
    (attempt.res.status === 401 ||
      attempt.res.status === 403 ||
      (typeof attempt.data?.error === 'string' && attempt.data.error.includes('(403)')))
  ) {
    attempt = await send(true);
  }
  if (!attempt.res.ok || !attempt.data?.ok) {
    throw new Error(attempt.data?.error || 'Request could not be completed.');
  }
  return attempt.data;
}

export async function fetchPublicAccessMeta(): Promise<AccessGatePublicMetaResponse> {
  const res = await fetch('/api/access-gates/public-meta', {
    method: 'GET',
    headers: { Accept: 'application/json' },
    cache: 'no-store',
  });
  const data = (await res.json().catch(() => ({}))) as Partial<AccessGatePublicMetaResponse>;
  if (!res.ok || !data.ok) {
    return { ok: false, configured: false, gates: [], payloads: [] };
  }
  return {
    ok: true,
    configured: Boolean(data.configured),
    gates: Array.isArray(data.gates) ? data.gates : [],
    payloads: Array.isArray(data.payloads) ? data.payloads : [],
  };
}

export async function verifyAccessGateAnswerClient(params: {
  gateId: string;
  answer: string;
  existingToken?: string | null;
}): Promise<AccessGateVerifyResponse> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (params.existingToken) {
    headers['X-Access-Unlock-Token'] = params.existingToken;
  }
  const res = await fetch('/api/access-gates/verify', {
    method: 'POST',
    headers,
    cache: 'no-store',
    body: JSON.stringify({
      gateId: params.gateId,
      answer: params.answer,
      existingToken: params.existingToken || undefined,
    }),
  });
  const data = (await res.json().catch(() => ({}))) as Partial<AccessGateVerifyResponse>;
  return {
    ok: Boolean(data.ok),
    unlocked: Boolean(data.unlocked),
    gateId: data.gateId || params.gateId,
    groupKey: data.groupKey,
    scope: data.scope,
    matchMethod: data.matchMethod,
    reason:
      typeof data.reason === 'string' && data.reason.trim()
        ? data.reason
        : 'Unable to check your answer right now. Please try again in a moment.',
    token: data.token,
    expiresAt: data.expiresAt,
    cooldownActive: data.cooldownActive,
    retryAfterSeconds: data.retryAfterSeconds,
    remainingAttempts: data.remainingAttempts,
  };
}

export async function fetchProtectedPayloadClient(params: {
  collection: AccessGateCollectionKey;
  recordId: string;
  token: string;
}): Promise<AccessGatePayloadResponse | { ok: false; error: string }> {
  const res = await fetch('/api/access-gates/payload', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Access-Unlock-Token': params.token,
    },
    cache: 'no-store',
    body: JSON.stringify({
      collection: params.collection,
      recordId: params.recordId,
      token: params.token,
    }),
  });
  const data = (await res.json().catch(() => ({}))) as Partial<
    AccessGatePayloadResponse & { error?: string }
  >;
  if (!res.ok || !data.ok || !data.content) {
    return {
      ok: false,
      error: data.error || 'Access is locked. Please verify the question first.',
    };
  }
  return data as AccessGatePayloadResponse;
}

export async function adminListAccessData(): Promise<AdminListAccessResponse> {
  const data = await adminPostJson<Partial<AdminListAccessResponse>>(
    '/api/access-gates/admin/list',
    {},
  );
  return {
    ok: true,
    configured: Boolean(data.configured),
    gates: Array.isArray(data.gates) ? data.gates : [],
    payloads: Array.isArray(data.payloads) ? data.payloads : [],
  };
}

export async function adminSaveGate(
  input: SaveAdminGateInput,
): Promise<{ ok: boolean; id: string; configured: boolean }> {
  const data = await adminPostJson<{ ok: boolean; id?: string; configured?: boolean }>(
    '/api/access-gates/admin/save-gate',
    input,
  );
  if (!data.id) {
    throw new Error('Could not save question gate.');
  }
  return { ok: true, id: data.id, configured: Boolean(data.configured) };
}

export async function adminDeleteGate(id: string): Promise<void> {
  await adminPostJson<{ ok: boolean }>('/api/access-gates/admin/delete-gate', { id });
}

export async function adminSavePayload(
  input: SaveAdminPayloadInput,
): Promise<{ ok: boolean; id: string; teaserSummary: string; protectedCount: number }> {
  const data = await adminPostJson<{
    ok: boolean;
    id?: string;
    teaserSummary?: string;
    protectedCount?: number;
  }>('/api/access-gates/admin/save-payload', input);
  if (!data.id) {
    throw new Error('Could not save close-friends content.');
  }
  return {
    ok: true,
    id: data.id,
    teaserSummary: data.teaserSummary || 'Protected details',
    protectedCount: Number(data.protectedCount) || 0,
  };
}

export async function adminDeletePayload(id: string): Promise<void> {
  await adminPostJson<{ ok: boolean }>('/api/access-gates/admin/delete-payload', { id });
}

export async function adminSavePayloadBatch(
  input: SaveAdminPayloadBatchInput,
): Promise<SaveAdminPayloadBatchResult> {
  const data = await adminPostJson<Partial<SaveAdminPayloadBatchResult>>(
    '/api/access-gates/admin/save-payload-batch',
    input,
  );
  if (!data.batchId) {
    throw new Error('Could not save close-friends event.');
  }
  return {
    ok: true,
    batchId: data.batchId,
    batchLabel: data.batchLabel || '',
    savedIds: Array.isArray(data.savedIds) ? data.savedIds : [],
    removedIds: Array.isArray(data.removedIds) ? data.removedIds : [],
    count: Number(data.count) || 0,
    teaserSummary: data.teaserSummary || 'Protected details',
    protectedCount: Number(data.protectedCount) || 0,
  };
}

export async function adminDeletePayloadBatch(ids: string[]): Promise<number> {
  const data = await adminPostJson<{ ok: boolean; deletedCount?: number }>(
    '/api/access-gates/admin/delete-payload-batch',
    { ids },
  );
  return Number(data.deletedCount) || ids.length;
}

export async function adminTestMatch(input: TestMatchInput): Promise<AccessGateTestMatchResponse> {
  const data = await adminPostJson<Partial<AccessGateTestMatchResponse>>(
    '/api/access-gates/admin/test-match',
    input,
  );
  return {
    ok: true,
    matched: Boolean(data.matched),
    matchMethod: data.matchMethod || 'none',
    score: Number(data.score) || 0,
    reason: data.reason || '',
    usedAi: Boolean(data.usedAi),
  };
}
