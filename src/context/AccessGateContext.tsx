import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  fetchProtectedPayloadClient,
  fetchPublicAccessMeta,
  verifyAccessGateAnswerClient,
} from '../lib/accessGateService';
import {
  makeAccessPayloadKey,
  type AccessGateCollectionKey,
  type AccessGateVerifyResponse,
  type CloseFriendDecryptedPayload,
  type CloseFriendGatePublic,
  type CloseFriendPayloadPublic,
} from '../types/accessGate';

interface AccessGateContextValue {
  loaded: boolean;
  configured: boolean;
  gates: CloseFriendGatePublic[];
  payloads: CloseFriendPayloadPublic[];
  getPayloadForItem: (
    collection: AccessGateCollectionKey,
    recordId: string,
  ) => CloseFriendPayloadPublic | null;
  getGateById: (gateId: string) => CloseFriendGatePublic | null;
  isGateUnlocked: (gateId: string) => boolean;
  getCooldownRemaining: (gateId: string) => number;
  getCachedContent: (
    collection: AccessGateCollectionKey,
    recordId: string,
  ) => CloseFriendDecryptedPayload | null;
  verifyAnswer: (gateId: string, answer: string) => Promise<AccessGateVerifyResponse>;
  fetchPayload: (
    collection: AccessGateCollectionKey,
    recordId: string,
  ) => Promise<{ ok: true; content: CloseFriendDecryptedPayload } | { ok: false; error: string }>;
  lockGate: (gateId: string) => void;
  lockAll: () => void;
  refreshMeta: () => Promise<void>;
}

const AccessGateContext = createContext<AccessGateContextValue | null>(null);

export const AccessGateProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [loaded, setLoaded] = useState(false);
  const [configured, setConfigured] = useState(true);
  const [gates, setGates] = useState<CloseFriendGatePublic[]>([]);
  const [payloads, setPayloads] = useState<CloseFriendPayloadPublic[]>([]);

  // Strictly in-memory session state (never written to localStorage or sessionStorage).
  const [unlockToken, setUnlockToken] = useState<string | null>(null);
  const [tokenExpiresAt, setTokenExpiresAt] = useState<number>(0);
  const [unlockedGateIds, setUnlockedGateIds] = useState<Set<string>>(() => new Set());
  const [unlockedGroupKeys, setUnlockedGroupKeys] = useState<Set<string>>(() => new Set());
  const [cooldowns, setCooldowns] = useState<Record<string, number>>({});
  const [contentCache, setContentCache] = useState<Record<string, CloseFriendDecryptedPayload>>({});
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const refreshMeta = useCallback(async () => {
    try {
      const meta = await fetchPublicAccessMeta();
      if (meta.ok) {
        setConfigured(meta.configured);
        setGates(meta.gates);
        setPayloads(meta.payloads);
      }
    } catch {
      // Quietly fail closed: public archive remains fully visible.
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    void refreshMeta();
  }, [refreshMeta]);

  // Tick every second only while a cooldown timer is active.
  useEffect(() => {
    const hasActiveCooldown = Object.values(cooldowns).some((until) => until > Date.now());
    if (!hasActiveCooldown) return;
    const timer = window.setInterval(() => {
      const now = Date.now();
      setNowMs(now);
      setCooldowns((prev) => {
        let changed = false;
        const next: Record<string, number> = {};
        for (const [k, v] of Object.entries(prev)) {
          if (v > now) next[k] = v;
          else changed = true;
        }
        return changed ? next : prev;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldowns]);

  // Auto-clear expired session token.
  useEffect(() => {
    if (!unlockToken || !tokenExpiresAt) return;
    const remaining = tokenExpiresAt - Date.now();
    if (remaining <= 0) {
      setUnlockToken(null);
      setTokenExpiresAt(0);
      setUnlockedGateIds(new Set());
      setUnlockedGroupKeys(new Set());
      setContentCache({});
      return;
    }
    const timeout = window.setTimeout(() => {
      setUnlockToken(null);
      setTokenExpiresAt(0);
      setUnlockedGateIds(new Set());
      setUnlockedGroupKeys(new Set());
      setContentCache({});
    }, Math.min(remaining, 2147483640));
    return () => window.clearTimeout(timeout);
  }, [unlockToken, tokenExpiresAt]);

  const gateMap = useMemo(() => {
    const m = new Map<string, CloseFriendGatePublic>();
    for (const g of gates) m.set(g.id, g);
    return m;
  }, [gates]);

  const payloadMap = useMemo(() => {
    const m = new Map<string, CloseFriendPayloadPublic>();
    for (const p of payloads) {
      if (p.active) m.set(makeAccessPayloadKey(p.collection, p.recordId), p);
    }
    return m;
  }, [payloads]);

  const getPayloadForItem = useCallback(
    (collection: AccessGateCollectionKey, recordId: string) => {
      return payloadMap.get(makeAccessPayloadKey(collection, recordId)) || null;
    },
    [payloadMap],
  );

  const getGateById = useCallback(
    (gateId: string) => gateMap.get(gateId) || null,
    [gateMap],
  );

  const isGateUnlocked = useCallback(
    (gateId: string) => {
      if (!unlockToken || (tokenExpiresAt && tokenExpiresAt <= Date.now())) return false;
      if (unlockedGateIds.has(gateId)) return true;
      const gate = gateMap.get(gateId);
      if (gate && gate.scope === 'group' && gate.groupKey && unlockedGroupKeys.has(gate.groupKey)) {
        return true;
      }
      return false;
    },
    [unlockToken, tokenExpiresAt, unlockedGateIds, unlockedGroupKeys, gateMap],
  );

  const getCooldownRemaining = useCallback(
    (gateId: string) => {
      const until = cooldowns[gateId] || 0;
      if (!until || until <= nowMs) return 0;
      return Math.ceil((until - nowMs) / 1000);
    },
    [cooldowns, nowMs],
  );

  const getCachedContent = useCallback(
    (collection: AccessGateCollectionKey, recordId: string) => {
      return contentCache[makeAccessPayloadKey(collection, recordId)] || null;
    },
    [contentCache],
  );

  const verifyAnswer = useCallback(
    async (gateId: string, answer: string): Promise<AccessGateVerifyResponse> => {
      const res = await verifyAccessGateAnswerClient({
        gateId,
        answer,
        existingToken: unlockToken,
      });

      if (res.cooldownActive && res.retryAfterSeconds && res.retryAfterSeconds > 0) {
        const until = Date.now() + res.retryAfterSeconds * 1000;
        setNowMs(Date.now());
        setCooldowns((prev) => ({ ...prev, [gateId]: until }));
      }

      if (res.unlocked && res.token) {
        setUnlockToken(res.token);
        if (res.expiresAt) setTokenExpiresAt(res.expiresAt);
        setUnlockedGateIds((prev) => {
          const next = new Set(prev);
          next.add(gateId);
          return next;
        });
        if (res.scope === 'group' && res.groupKey) {
          setUnlockedGroupKeys((prev) => {
            const next = new Set(prev);
            next.add(res.groupKey!);
            return next;
          });
        }
        setCooldowns((prev) => {
          if (!(gateId in prev)) return prev;
          const next = { ...prev };
          delete next[gateId];
          return next;
        });
      }

      return res;
    },
    [unlockToken],
  );

  const fetchPayload = useCallback(
    async (
      collection: AccessGateCollectionKey,
      recordId: string,
    ): Promise<
      { ok: true; content: CloseFriendDecryptedPayload } | { ok: false; error: string }
    > => {
      const key = makeAccessPayloadKey(collection, recordId);
      const cached = contentCache[key];
      if (cached) return { ok: true, content: cached };
      if (!unlockToken) {
        return {
          ok: false,
          error: 'Please answer the close-friends question first to unlock these details.',
        };
      }
      const res = await fetchProtectedPayloadClient({
        collection,
        recordId,
        token: unlockToken,
      });
      if (!res.ok) {
        return {
          ok: false,
          error: 'error' in res ? res.error : 'Access is locked. Please verify the question first.',
        };
      }
      setContentCache((prev) => ({ ...prev, [key]: res.content }));
      return { ok: true, content: res.content };
    },
    [contentCache, unlockToken],
  );

  const lockGate = useCallback(
    (gateId: string) => {
      const targetGate = gateMap.get(gateId);
      setUnlockedGateIds((prev) => {
        const next = new Set(prev);
        next.delete(gateId);
        return next;
      });
      if (targetGate && targetGate.scope === 'group' && targetGate.groupKey) {
        setUnlockedGroupKeys((prev) => {
          const next = new Set(prev);
          next.delete(targetGate.groupKey);
          return next;
        });
      }
      setContentCache((prev) => {
        const next: Record<string, CloseFriendDecryptedPayload> = {};
        for (const [k, v] of Object.entries(prev)) {
          const p = payloadMap.get(k);
          if (!p) continue;
          const pg = gateMap.get(p.gateId);
          const sameGroup =
            targetGate?.scope === 'group' &&
            targetGate.groupKey &&
            pg?.scope === 'group' &&
            pg.groupKey === targetGate.groupKey;
          if (p.gateId !== gateId && !sameGroup) {
            next[k] = v;
          }
        }
        return next;
      });
    },
    [gateMap, payloadMap],
  );

  const lockAll = useCallback(() => {
    setUnlockToken(null);
    setTokenExpiresAt(0);
    setUnlockedGateIds(new Set());
    setUnlockedGroupKeys(new Set());
    setContentCache({});
  }, []);

  const value = useMemo<AccessGateContextValue>(
    () => ({
      loaded,
      configured,
      gates,
      payloads,
      getPayloadForItem,
      getGateById,
      isGateUnlocked,
      getCooldownRemaining,
      getCachedContent,
      verifyAnswer,
      fetchPayload,
      lockGate,
      lockAll,
      refreshMeta,
    }),
    [
      loaded,
      configured,
      gates,
      payloads,
      getPayloadForItem,
      getGateById,
      isGateUnlocked,
      getCooldownRemaining,
      getCachedContent,
      verifyAnswer,
      fetchPayload,
      lockGate,
      lockAll,
      refreshMeta,
    ],
  );

  return <AccessGateContext.Provider value={value}>{children}</AccessGateContext.Provider>;
};

export function useAccessGate(): AccessGateContextValue {
  const ctx = useContext(AccessGateContext);
  if (!ctx) {
    throw new Error('useAccessGate must be used inside AccessGateProvider.');
  }
  return ctx;
}
