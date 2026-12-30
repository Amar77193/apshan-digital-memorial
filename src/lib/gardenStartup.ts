import type { GardenTextureTier } from './gardenTextures';
import type { ParkQualityPreset } from './parkExpansion3D';

export interface GardenDeviceProfile {
  isMobile: boolean;
  isLowMemory: boolean;
  saveData: boolean;
  isSlowConnection: boolean;
  defaultQuality: ParkQualityPreset;
  textureTier: GardenTextureTier;
  maxPixelRatio: number;
  maxAnisotropy: number;
  terrainSegments: number;
  shadowMapSize: number;
  atmosphereIntervalMs: number;
}

export type GardenPreloadState =
  | 'idle'
  | 'prefetching_chunks'
  | 'warming_textures'
  | 'ready'
  | 'failed';

export type IdleHandle = number;

type NavigatorWithExtras = Navigator & {
  deviceMemory?: number;
  connection?: {
    saveData?: boolean;
    effectiveType?: string;
  };
};

type WindowWithIdle = Window & {
  requestIdleCallback?: (cb: IdleRequestCallback, options?: IdleRequestOptions) => number;
  cancelIdleCallback?: (id: number) => void;
};

let cachedProfile: GardenDeviceProfile | null = null;
let preloadState: GardenPreloadState = 'idle';
let preloadPromise: Promise<void> | null = null;
let idleTriggerHandle: IdleHandle | null = null;
const stateListeners = new Set<(state: GardenPreloadState) => void>();

export function scheduleIdleTask(cb: () => void, timeoutMs = 400): IdleHandle {
  if (typeof window === 'undefined') return 0;
  const win = window as WindowWithIdle;
  if (typeof win.requestIdleCallback === 'function') {
    return win.requestIdleCallback(() => cb(), { timeout: timeoutMs });
  }
  return window.setTimeout(cb, Math.min(timeoutMs, 120));
}

export function cancelIdleTask(handle: IdleHandle | null | undefined): void {
  if (!handle || typeof window === 'undefined') return;
  const win = window as WindowWithIdle;
  if (typeof win.cancelIdleCallback === 'function') {
    try {
      win.cancelIdleCallback(handle);
    } catch {
      // Ignore mismatched handle
    }
    return;
  }
  window.clearTimeout(handle);
}

/** Detect coarse/mobile viewport, memory, CPU, and data-saver hints once per session. */
export function detectGardenDeviceProfile(): GardenDeviceProfile {
  if (cachedProfile) return cachedProfile;
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      isMobile: false,
      isLowMemory: false,
      saveData: false,
      isSlowConnection: false,
      defaultQuality: 'high',
      textureTier: 'desktop',
      maxPixelRatio: 2,
      maxAnisotropy: 8,
      terrainSegments: 128,
      shadowMapSize: 2048,
      atmosphereIntervalMs: 0,
    };
  }

  const nav = navigator as NavigatorWithExtras;
  const isNarrow = window.matchMedia?.('(max-width: 639px)').matches ?? false;
  const isCoarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const isMobile = isNarrow || isCoarse;
  const mem = typeof nav.deviceMemory === 'number' ? nav.deviceMemory : undefined;
  const cores = typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : undefined;
  const isLowMemory =
    (mem !== undefined && mem <= 4) ||
    (cores !== undefined && cores <= 4 && isMobile);
  const saveData = Boolean(nav.connection?.saveData);
  const effType = nav.connection?.effectiveType || '';
  const isSlowConnection = effType === 'slow-2g' || effType === '2g';

  const useBalanced = isMobile || isLowMemory;
  cachedProfile = {
    isMobile,
    isLowMemory,
    saveData,
    isSlowConnection,
    defaultQuality: useBalanced ? 'medium' : 'high',
    textureTier: useBalanced ? 'mobile' : 'desktop',
    maxPixelRatio: useBalanced ? 1.25 : 2,
    maxAnisotropy: useBalanced ? 2 : 8,
    terrainSegments: useBalanced ? 80 : 128,
    shadowMapSize: useBalanced ? 1024 : 2048,
    atmosphereIntervalMs: useBalanced ? 125 : 0, // ~8 Hz on mobile vs every frame on desktop
  };
  return cachedProfile;
}

function setPreloadState(next: GardenPreloadState): void {
  if (preloadState === next) return;
  preloadState = next;
  stateListeners.forEach((fn) => fn(next));
}

export function getGardenPreloadState(): GardenPreloadState {
  return preloadState;
}

export function subscribeGardenPreload(listener: (state: GardenPreloadState) => void): () => void {
  stateListeners.add(listener);
  return () => {
    stateListeners.delete(listener);
  };
}

/**
 * Deduplicated chunk & offscreen procedural texture warmup.
 * Safe to invoke from Home idle callbacks, nav hover/focus, or Garden mount.
 */
export function promoteGardenPreload(): Promise<void> {
  if (preloadState === 'ready') return Promise.resolve();
  if (preloadPromise) return preloadPromise;

  if (idleTriggerHandle !== null) {
    cancelIdleTask(idleTriggerHandle);
    idleTriggerHandle = null;
  }

  const profile = detectGardenDeviceProfile();
  setPreloadState('prefetching_chunks');

  preloadPromise = (async () => {
    try {
      // Prefetch the Garden section chunk (which transitively fetches MemorialGarden3D + three vendor chunk)
      await Promise.all([
        import('../components/GardenSection'),
        import('./gardenTextures'),
      ]);

      setPreloadState('warming_textures');
      await new Promise<void>((resolve) => {
        scheduleIdleTask(() => {
          void import('./gardenTextures')
            .then((mod) => {
              mod.warmGardenTextureCanvases(profile.textureTier);
            })
            .catch(() => {
              // Non-fatal; textures will build on demand inside WebGL mount
            })
            .finally(() => resolve());
        }, 600);
      });

      setPreloadState('ready');
    } catch {
      preloadPromise = null;
      setPreloadState('failed');
    }
  })();

  return preloadPromise;
}

/**
 * Schedules quiet background Garden preloading after Home renders.
 * Respects Save-Data and slow 2G connections by deferring until explicit hover/focus/tap.
 */
export function scheduleGardenIdlePreload(): () => void {
  if (typeof window === 'undefined') return () => {};
  if (preloadState !== 'idle' || preloadPromise) return () => {};

  const profile = detectGardenDeviceProfile();
  if (profile.saveData || profile.isSlowConnection) {
    return () => {};
  }

  // Wait briefly after initial paint so Home interactions settle first
  const bootDelayId = window.setTimeout(() => {
    idleTriggerHandle = scheduleIdleTask(() => {
      idleTriggerHandle = null;
      void promoteGardenPreload();
    }, 2500);
  }, 1600);

  return () => {
    window.clearTimeout(bootDelayId);
    if (idleTriggerHandle !== null) {
      cancelIdleTask(idleTriggerHandle);
      idleTriggerHandle = null;
    }
  };
}
