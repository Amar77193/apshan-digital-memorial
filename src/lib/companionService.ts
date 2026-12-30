import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import type {
  CompanionCategoryKey,
  CompanionConfig,
  CompanionPerformanceReport,
  CompanionQueryIntent,
  CompanionResponseMode,
  CompanionSource,
  CompanionStatus,
  CompanionTiming,
} from '../types/memorial';

export const ALL_COMPANION_CATEGORIES: { key: CompanionCategoryKey; label: string }[] = [
  { key: 'profile', label: 'Profile & Biography' },
  { key: 'timeline', label: 'Life Timeline & Chapters' },
  { key: 'media', label: 'Photographs & Videos' },
  { key: 'conversations', label: 'Conversations & Messages' },
  { key: 'audio', label: 'Voice & Audio Recordings' },
  { key: 'favorites', label: 'Music & Entertainment' },
  { key: 'social', label: 'Social Media Posts' },
  { key: 'links', label: 'Shared Links' },
  { key: 'documents', label: 'Personal Documents' },
  { key: 'places', label: 'Places & Travel' },
  { key: 'people', label: 'People & Relationships' },
  { key: 'museum', label: 'Museum Rooms & Exhibits' },
  { key: 'memories', label: 'Shared Memories' },
  { key: 'quilt', label: 'Memory Quilt Tiles' },
  { key: 'garden', label: 'Remembrance Garden' },
  { key: 'legacy', label: 'Living Legacy Initiatives' },
  { key: 'table', label: 'Table of Memories' },
  { key: 'reflections', label: 'Reflections & Passages' },
];

export const DEFAULT_COMPANION_CONFIG: CompanionConfig = {
  enabled: true,
  modelName: 'gemini-helium',
  includedCategories: ALL_COMPANION_CATEGORIES.map((c) => c.key),
  excludedKeys: [],
};

export async function loadCompanionConfig(): Promise<CompanionConfig> {
  try {
    const snap = await getDoc(doc(db, 'companionConfig', 'main'));
    if (!snap.exists()) return { ...DEFAULT_COMPANION_CONFIG };
    const data = snap.data() as Partial<CompanionConfig>;
    const validCats = Array.isArray(data.includedCategories)
      ? data.includedCategories.filter((c): c is CompanionCategoryKey =>
          ALL_COMPANION_CATEGORIES.some((item) => item.key === c),
        )
      : DEFAULT_COMPANION_CONFIG.includedCategories;
    return {
      enabled: data.enabled !== false,
      modelName:
        typeof data.modelName === 'string' &&
        /^gemini-[a-z0-9][a-z0-9._-]{0,60}$/i.test(data.modelName.trim())
          ? data.modelName.trim()
          : DEFAULT_COMPANION_CONFIG.modelName,
      includedCategories: validCats.length > 0 ? validCats : DEFAULT_COMPANION_CONFIG.includedCategories,
      excludedKeys: Array.isArray(data.excludedKeys)
        ? data.excludedKeys.filter((k): k is string => typeof k === 'string' && k.trim().length > 0).slice(0, 200)
        : [],
      updatedAt: data.updatedAt,
    };
  } catch {
    return { ...DEFAULT_COMPANION_CONFIG };
  }
}

export async function saveCompanionConfig(cfg: CompanionConfig): Promise<void> {
  const safeModel = cfg.modelName.trim();
  if (!/^gemini-[a-z0-9][a-z0-9._-]{0,60}$/i.test(safeModel)) {
    throw new Error('Please enter a valid Gemini model name (for example, gemini-helium).');
  }
  const safeCats = cfg.includedCategories.filter((c) =>
    ALL_COMPANION_CATEGORIES.some((item) => item.key === c),
  );
  if (safeCats.length === 0) {
    throw new Error('Select at least one archive category for The Memory Companion.');
  }
  const safeExcluded = Array.from(
    new Set(
      cfg.excludedKeys
        .map((k) => k.trim())
        .filter((k) => /^[a-z]+:[a-zA-Z0-9_-]+$/.test(k)),
    ),
  ).slice(0, 200);

  try {
    await setDoc(doc(db, 'companionConfig', 'main'), {
      enabled: Boolean(cfg.enabled),
      modelName: safeModel,
      includedCategories: safeCats,
      excludedKeys: safeExcluded,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'companionConfig/main');
  }
}

export async function fetchCompanionStatus(): Promise<CompanionStatus> {
  const res = await fetch('/api/companion/status');
  if (!res.ok) {
    const err = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(err?.error || 'Could not load companion status.');
  }
  return (await res.json()) as CompanionStatus;
}

export async function sendCompanionMessage(input: {
  message: string;
  history: { role: 'user' | 'assistant'; text: string }[];
  context?: {
    activeSection?: string;
    selectedMemoryKey?: string;
    selectedConversationId?: string;
  };
}): Promise<{
  reply: string;
  sources: CompanionSource[];
  relatedMemories: CompanionSource[];
  responseMode?: CompanionResponseMode;
  confidenceNote?: string;
  toolsUsed: string[];
  modelName: string;
}> {
  const res = await fetch('/api/companion/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = (await res.json().catch(() => null)) as
    | {
        reply?: string;
        sources?: CompanionSource[];
        relatedMemories?: CompanionSource[];
        responseMode?: CompanionResponseMode;
        confidenceNote?: string;
        toolsUsed?: string[];
        modelName?: string;
        error?: string;
      }
    | null;
  if (!res.ok || !data?.reply) {
    throw new Error(data?.error || 'Unable to reach The Memory Companion right now.');
  }
  return {
    reply: data.reply,
    sources: Array.isArray(data.sources) ? data.sources : [],
    relatedMemories: Array.isArray(data.relatedMemories) ? data.relatedMemories : [],
    responseMode: data.responseMode,
    confidenceNote: typeof data.confidenceNote === 'string' ? data.confidenceNote : undefined,
    toolsUsed: Array.isArray(data.toolsUsed) ? data.toolsUsed : [],
    modelName: data.modelName || 'gemini-helium',
  };
}

export interface CompanionStreamCallbacks {
  onStatus?: (payload: {
    stage: string;
    label: string;
    intent: CompanionQueryIntent;
    detail?: string;
    stepStatus?: 'active' | 'done';
    durationMs?: number;
  }) => void;
  onThought?: (text: string) => void;
  onSources?: (payload: {
    sources: CompanionSource[];
    intent: CompanionQueryIntent;
    modelName: string;
    retrievalMs: number;
  }) => void;
  onDelta?: (text: string) => void;
  onDone?: (payload: {
    reply?: string;
    sources: CompanionSource[];
    relatedMemories: CompanionSource[];
    responseMode?: CompanionResponseMode;
    confidenceNote?: string;
    timing: CompanionTiming;
    modelName: string;
    intent: CompanionQueryIntent;
    cacheHit: boolean;
  }) => void;
}

function dispatchSseBlock(
  rawBlock: string,
  callbacks: CompanionStreamCallbacks,
): { errorMessage?: string } {
  const lines = rawBlock.split(/\r?\n/);
  let eventName = 'message';
  const dataLines: string[] = [];

  for (const line of lines) {
    if (line.startsWith('event:')) {
      eventName = line.slice(6).trim();
    } else if (line.startsWith('data:')) {
      dataLines.push(line.slice(5).trim());
    }
  }

  if (dataLines.length === 0) return {};
  const joined = dataLines.join('\n');
  let payload: unknown;
  try {
    payload = JSON.parse(joined);
  } catch {
    return {};
  }

  if (eventName === 'status') {
    const p = payload as {
      stage?: string;
      label?: string;
      intent?: CompanionQueryIntent;
      detail?: string;
      stepStatus?: 'active' | 'done';
      durationMs?: number;
    };
    if (p.label) {
      callbacks.onStatus?.({
        stage: p.stage || 'routing',
        label: p.label,
        intent: p.intent || 'general',
        detail: typeof p.detail === 'string' ? p.detail : undefined,
        stepStatus: p.stepStatus === 'active' || p.stepStatus === 'done' ? p.stepStatus : undefined,
        durationMs: typeof p.durationMs === 'number' ? p.durationMs : undefined,
      });
    }
  } else if (eventName === 'thought') {
    const p = payload as { text?: string };
    if (typeof p.text === 'string' && p.text.length > 0) {
      callbacks.onThought?.(p.text);
    }
  } else if (eventName === 'sources') {
    const p = payload as {
      sources?: CompanionSource[];
      intent?: CompanionQueryIntent;
      modelName?: string;
      retrievalMs?: number;
    };
    callbacks.onSources?.({
      sources: Array.isArray(p.sources) ? p.sources : [],
      intent: p.intent || 'general',
      modelName: p.modelName || 'gemini-helium',
      retrievalMs: typeof p.retrievalMs === 'number' ? p.retrievalMs : 0,
    });
  } else if (eventName === 'delta') {
    const p = payload as { text?: string };
    if (typeof p.text === 'string' && p.text.length > 0) {
      callbacks.onDelta?.(p.text);
    }
  } else if (eventName === 'done') {
    const p = payload as {
      reply?: string;
      sources?: CompanionSource[];
      relatedMemories?: CompanionSource[];
      responseMode?: CompanionResponseMode;
      confidenceNote?: string;
      timing?: CompanionTiming;
      modelName?: string;
      intent?: CompanionQueryIntent;
      cacheHit?: boolean;
    };
    if (p.timing) {
      callbacks.onDone?.({
        reply: typeof p.reply === 'string' ? p.reply : undefined,
        sources: Array.isArray(p.sources) ? p.sources : [],
        relatedMemories: Array.isArray(p.relatedMemories) ? p.relatedMemories : [],
        responseMode: p.responseMode,
        confidenceNote: typeof p.confidenceNote === 'string' ? p.confidenceNote : undefined,
        timing: p.timing,
        modelName: p.modelName || 'gemini-helium',
        intent: p.intent || 'general',
        cacheHit: Boolean(p.cacheHit),
      });
    }
  } else if (eventName === 'error') {
    const p = payload as { error?: string };
    return { errorMessage: p.error || 'Unable to reach The Memory Companion right now.' };
  }

  return {};
}

export async function streamCompanionMessage(
  input: {
    message: string;
    history: { role: 'user' | 'assistant'; text: string }[];
    context?: {
      activeSection?: string;
      selectedMemoryKey?: string;
      selectedConversationId?: string;
    };
  },
  callbacks: CompanionStreamCallbacks,
  signal?: AbortSignal,
): Promise<void> {
  const res = await fetch('/api/companion/chat/stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
    signal,
  });

  if (!res.ok) {
    const err = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(err?.error || 'Unable to reach The Memory Companion right now.');
  }

  if (!res.body) {
    // Fallback for environments without ReadableStream body support
    const fallback = await sendCompanionMessage(input);
    callbacks.onDelta?.(fallback.reply);
    callbacks.onDone?.({
      sources: fallback.sources,
      relatedMemories: fallback.relatedMemories,
      responseMode: fallback.responseMode,
      confidenceNote: fallback.confidenceNote,
      timing: {
        timestamp: new Date().toISOString(),
        intent: 'general',
        modelName: fallback.modelName,
        thinkingLevel: 'low',
        cacheHit: false,
        sourceCount: fallback.sources.length,
        classifyMs: 0,
        dbRetrievalMs: 0,
        searchMs: 0,
        contextPrepMs: 0,
        geminiInitMs: 0,
        ttftMs: 0,
        generationMs: 0,
        totalMs: 0,
      },
      modelName: fallback.modelName,
      intent: 'general',
      cacheHit: false,
    });
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let sepIndex = buffer.indexOf('\n\n');
      while (sepIndex !== -1) {
        const block = buffer.slice(0, sepIndex).trim();
        buffer = buffer.slice(sepIndex + 2);
        if (block) {
          const outcome = dispatchSseBlock(block, callbacks);
          if (outcome.errorMessage) {
            throw new Error(outcome.errorMessage);
          }
        }
        sepIndex = buffer.indexOf('\n\n');
      }
    }

    const trailing = buffer.trim();
    if (trailing) {
      const outcome = dispatchSseBlock(trailing, callbacks);
      if (outcome.errorMessage) {
        throw new Error(outcome.errorMessage);
      }
    }
  } finally {
    reader.releaseLock();
  }
}

async function getAdminAuthHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in as an administrator first.');
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

export async function fetchCompanionPerformance(): Promise<CompanionPerformanceReport> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch('/api/companion/performance', {
    method: 'GET',
    headers,
  });
  const data = (await res.json().catch(() => null)) as
    | (CompanionPerformanceReport & { error?: string })
    | null;
  if (!res.ok || !data) {
    throw new Error(data?.error || 'Could not load performance report.');
  }
  return data;
}

export async function triggerCompanionReindex(): Promise<CompanionStatus> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch('/api/companion/reindex', {
    method: 'POST',
    headers,
  });
  const data = (await res.json().catch(() => null)) as (CompanionStatus & { error?: string }) | null;
  if (!res.ok) {
    throw new Error(data?.error || 'Could not rebuild index.');
  }
  return data as CompanionStatus;
}

export async function runAdminRetrievalTest(query: string): Promise<{
  query: string;
  totalIndexed: number;
  results: {
    key: string;
    typeLabel: string;
    title: string;
    subtitle: string;
    dateLabel: string;
    snippet?: string;
    matchedFields?: string[];
    score: number;
  }[];
}> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch('/api/companion/test-search', {
    method: 'POST',
    headers,
    body: JSON.stringify({ query }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error((data as { error?: string } | null)?.error || 'Could not run retrieval test.');
  }
  return data;
}
