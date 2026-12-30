import crypto from 'node:crypto';

const EPHEMERAL_SECRET = crypto.randomBytes(32);

export interface UnlockTokenEntry {
  scope: 'item' | 'group';
  groupKey?: string;
  exp: number;
}

export interface UnlockTokenPayload {
  v: 1;
  unlocks: Record<string, UnlockTokenEntry>;
}

export function isAccessGateSecretConfigured(): boolean {
  const raw = process.env.ACCESS_GATE_SECRET?.trim();
  return Boolean(raw && raw.length >= 16);
}

function getMasterKey(): Buffer {
  const raw = process.env.ACCESS_GATE_SECRET?.trim();
  if (raw && raw.length >= 16) {
    return crypto.createHash('sha256').update(raw, 'utf8').digest();
  }
  return EPHEMERAL_SECRET;
}

function deriveKey(purpose: 'enc' | 'mac'): Buffer {
  return crypto
    .createHmac('sha256', getMasterKey())
    .update(`human-story-access-gate:${purpose}:v1`, 'utf8')
    .digest();
}

export function hashVisitorKey(ip: string, gateId: string): string {
  return crypto
    .createHmac('sha256', deriveKey('mac'))
    .update(`cooldown:${ip}:${gateId}`, 'utf8')
    .digest('hex')
    .slice(0, 32);
}

export function encryptJsonEnvelope(payload: unknown): string {
  const key = deriveKey('enc');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = Buffer.from(JSON.stringify(payload), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1.${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

export function decryptJsonEnvelope<T>(blob: string): T {
  const trimmed = (blob || '').trim();
  const parts = trimmed.split('.');
  if (parts.length !== 4 || parts[0] !== 'v1') {
    throw new Error('Protected access envelope format is invalid.');
  }
  const iv = Buffer.from(parts[1], 'base64url');
  const tag = Buffer.from(parts[2], 'base64url');
  const ciphertext = Buffer.from(parts[3], 'base64url');
  if (iv.length !== 12 || tag.length !== 16) {
    throw new Error('Protected access envelope parameters are invalid.');
  }
  const decipher = crypto.createDecipheriv('aes-256-gcm', deriveKey('enc'), iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return JSON.parse(decrypted.toString('utf8')) as T;
}

export function signUnlockToken(payload: UnlockTokenPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', deriveKey('mac'))
    .update(encoded, 'utf8')
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyUnlockToken(token: string | undefined | null): UnlockTokenPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.trim().split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', deriveKey('mac'))
    .update(encoded, 'utf8')
    .digest();
  let providedSig: Buffer;
  try {
    providedSig = Buffer.from(sig, 'base64url');
  } catch {
    return null;
  }
  if (providedSig.length !== expectedSig.length) return null;
  if (!crypto.timingSafeEqual(providedSig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as UnlockTokenPayload;
    if (!parsed || parsed.v !== 1 || typeof parsed.unlocks !== 'object' || !parsed.unlocks) {
      return null;
    }
    const now = Date.now();
    const fresh: Record<string, UnlockTokenEntry> = {};
    for (const [k, entry] of Object.entries(parsed.unlocks)) {
      if (entry && typeof entry.exp === 'number' && entry.exp > now) {
        fresh[k] = entry;
      }
    }
    return { v: 1, unlocks: fresh };
  } catch {
    return null;
  }
}

export function tokenGrantsGateAccess(
  tokenPayload: UnlockTokenPayload | null,
  gateId: string,
  groupKey?: string,
): boolean {
  if (!tokenPayload) return false;
  const now = Date.now();
  const direct = tokenPayload.unlocks[gateId];
  if (direct && direct.exp > now) return true;
  if (groupKey) {
    for (const entry of Object.values(tokenPayload.unlocks)) {
      if (entry.scope === 'group' && entry.groupKey === groupKey && entry.exp > now) {
        return true;
      }
    }
  }
  return false;
}
