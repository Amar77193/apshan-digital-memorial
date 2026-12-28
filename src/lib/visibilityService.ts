import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import {
  createDefaultPublicVisibilityConfig,
  createDefaultVisibilityAdminState,
  mergePublicVisibilityConfig,
  mergeVisibilityAdminState,
} from './contentVisibility';
import {
  auth,
  createDocumentId,
  db,
  handleFirestoreError,
  OperationType,
} from './firebase';
import type {
  PublicContentVisibilityConfig,
  VisibilityAdminState,
  VisibilityAuditEntry,
} from '../types/visibility';

const PUBLIC_CONFIG_DOC = 'main_config';
const ADMIN_STATE_DOC = 'main';
const CONFIG_CACHE_TTL_MS = 20_000;

let cachedPublicConfig: { data: PublicContentVisibilityConfig; ts: number } | null = null;
let inFlightPublicConfig: Promise<PublicContentVisibilityConfig> | null = null;

export function invalidatePublicVisibilityConfigCache(): void {
  cachedPublicConfig = null;
}

export async function loadPublicVisibilityConfig(
  options: { forceRefresh?: boolean } = {},
): Promise<PublicContentVisibilityConfig> {
  const now = Date.now();
  if (!options.forceRefresh && cachedPublicConfig && now - cachedPublicConfig.ts < CONFIG_CACHE_TTL_MS) {
    return cachedPublicConfig.data;
  }
  if (!options.forceRefresh && inFlightPublicConfig) {
    return inFlightPublicConfig;
  }

  const task = (async () => {
    try {
      const snap = await getDoc(doc(db, 'contentVisibility', PUBLIC_CONFIG_DOC));
      if (!snap.exists()) {
        const def = createDefaultPublicVisibilityConfig();
        cachedPublicConfig = { data: def, ts: Date.now() };
        return def;
      }
      const raw = snap.data() as {
        configJson?: string;
        updatedAt?: unknown;
        updatedBy?: string;
      };
      let merged: PublicContentVisibilityConfig;
      if (typeof raw.configJson === 'string' && raw.configJson.trim().startsWith('{')) {
        const parsed = JSON.parse(raw.configJson) as Partial<PublicContentVisibilityConfig>;
        merged = mergePublicVisibilityConfig({
          ...parsed,
          updatedAt: raw.updatedAt,
          updatedBy: raw.updatedBy,
        });
      } else {
        merged = mergePublicVisibilityConfig(raw as Partial<PublicContentVisibilityConfig>);
      }
      cachedPublicConfig = { data: merged, ts: Date.now() };
      return merged;
    } catch {
      // Graceful fallback to safe Public Demo defaults if document doesn't exist yet or rules are propagating.
      return createDefaultPublicVisibilityConfig();
    } finally {
      inFlightPublicConfig = null;
    }
  })();

  inFlightPublicConfig = task;
  return task;
}

export async function savePublicVisibilityConfig(
  config: PublicContentVisibilityConfig,
): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('You must be signed in as an administrator to update visibility settings.');

  // Strip any accidental admin-only metadata before serializing the public-safe doc.
  const sanitized: PublicContentVisibilityConfig = {
    siteMode: config.siteMode,
    hideEmptySectionsByDefault: Boolean(config.hideEmptySectionsByDefault),
    keepTopMenuVisible: Boolean(config.keepTopMenuVisible),
    noindexUnfinishedPages: Boolean(config.noindexUnfinishedPages),
    pages: config.pages,
    menuItems: config.menuItems.map((m, idx) => ({
      ...m,
      orderIndex: typeof m.orderIndex === 'number' ? m.orderIndex : idx + 1,
    })),
    demoAllowedIds: config.demoAllowedIds || {},
    strictAllowlistCollections: Array.isArray(config.strictAllowlistCollections)
      ? config.strictAllowlistCollections
      : [],
    publishedAllowedIds: config.publishedAllowedIds || {},
  };

  const configJson = JSON.stringify(sanitized);
  if (configJson.length > 180000) {
    throw new Error('Visibility configuration exceeded maximum size limit.');
  }

  try {
    await setDoc(doc(db, 'contentVisibility', PUBLIC_CONFIG_DOC), {
      configId: PUBLIC_CONFIG_DOC,
      siteMode: sanitized.siteMode,
      configJson,
      publicReadable: true,
      updatedBy: user.uid,
      updatedAt: serverTimestamp(),
    });
    cachedPublicConfig = { data: sanitized, ts: Date.now() };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `contentVisibility/${PUBLIC_CONFIG_DOC}`);
  }
}

export async function loadVisibilityAdminState(): Promise<VisibilityAdminState> {
  try {
    const snap = await getDoc(doc(db, 'visibilityAdminState', ADMIN_STATE_DOC));
    if (!snap.exists()) {
      return createDefaultVisibilityAdminState();
    }
    const raw = snap.data() as {
      stateJson?: string;
      updatedAt?: unknown;
      updatedBy?: string;
    };
    if (typeof raw.stateJson === 'string' && raw.stateJson.trim().startsWith('{')) {
      const parsed = JSON.parse(raw.stateJson) as Partial<VisibilityAdminState>;
      return mergeVisibilityAdminState({
        ...parsed,
        updatedAt: raw.updatedAt,
        updatedBy: raw.updatedBy,
      });
    }
    return createDefaultVisibilityAdminState();
  } catch {
    return createDefaultVisibilityAdminState();
  }
}

export async function saveVisibilityAdminState(
  state: VisibilityAdminState,
): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('You must be signed in as an administrator to save visibility notes.');

  const payload = {
    recordStatuses: state.recordStatuses || {},
    adminNotes: state.adminNotes || {},
    lastReviewedAt: state.lastReviewedAt || {},
  };
  const stateJson = JSON.stringify(payload);
  if (stateJson.length > 180000) {
    throw new Error('Admin visibility state exceeded maximum size limit.');
  }

  try {
    await setDoc(doc(db, 'visibilityAdminState', ADMIN_STATE_DOC), {
      stateId: ADMIN_STATE_DOC,
      stateJson,
      updatedBy: user.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `visibilityAdminState/${ADMIN_STATE_DOC}`);
  }
}

export async function logVisibilityAudit(
  entry: Omit<VisibilityAuditEntry, 'id' | 'actorUid' | 'actorEmail' | 'createdAt'>,
): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const logId = createDocumentId('vislog');
  try {
    await setDoc(doc(db, 'visibilityAuditLog', logId), {
      logId,
      action: entry.action.slice(0, 80),
      targetType: entry.targetType,
      targetKey: entry.targetKey.slice(0, 160),
      previousValue: entry.previousValue.slice(0, 240),
      newValue: entry.newValue.slice(0, 240),
      summary: entry.summary.slice(0, 500),
      actorUid: user.uid,
      actorEmail: (user.email || '').slice(0, 200),
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking audit logging failure should not roll back already-persisted config
  }
}

export async function loadVisibilityAuditLog(maxEntries = 80): Promise<VisibilityAuditEntry[]> {
  try {
    const q = query(
      collection(db, 'visibilityAuditLog'),
      orderBy('createdAt', 'desc'),
      limit(maxEntries),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<VisibilityAuditEntry, 'id'>),
    }));
  } catch {
    return [];
  }
}
