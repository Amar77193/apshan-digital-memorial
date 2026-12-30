import { LIVING_WATER_CONFIG } from './livingWaterConfig';

export type TiltStatus = 'off' | 'active' | 'denied' | 'unsupported';

export function clampTiltOffset(angleDeg: number | null, maxShiftPx = 10): number {
  if (typeof angleDeg !== 'number' || !Number.isFinite(angleDeg)) return 0;
  const clampedAngle = Math.max(-28, Math.min(28, angleDeg));
  return Number(((clampedAngle / 28) * maxShiftPx).toFixed(2));
}

type OrientationPermissionEvent = typeof DeviceOrientationEvent & {
  requestPermission?: () => Promise<'granted' | 'denied'>;
};

let status: TiltStatus = 'off';
let activeListener: ((e: DeviceOrientationEvent) => void) | null = null;
const statusListeners = new Set<(s: TiltStatus) => void>();

function emitStatus(next: TiltStatus) {
  status = next;
  statusListeners.forEach((fn) => fn(status));
}

export function getTiltStatus(): TiltStatus {
  return status;
}

export function subscribeTiltStatus(listener: (s: TiltStatus) => void): () => void {
  statusListeners.add(listener);
  listener(status);
  return () => {
    statusListeners.delete(listener);
  };
}

function clearHeaderTilt(el: HTMLElement | null) {
  if (!el) return;
  el.style.setProperty('--water-tilt-x', '0px');
  el.style.setProperty('--water-tilt-y', '0px');
}

export function disableWaterTilt(targetEl: HTMLElement | null): void {
  if (activeListener && typeof window !== 'undefined') {
    window.removeEventListener('deviceorientation', activeListener);
    activeListener = null;
  }
  clearHeaderTilt(targetEl);
  emitStatus('off');
}

/**
 * Feature 8: Enable optional DeviceOrientation parallax tilt for the water blobs.
 * On iOS Safari, MUST be called directly from a user tap handler so requestPermission succeeds.
 */
export async function enableWaterTilt(targetEl: HTMLElement | null): Promise<TiltStatus> {
  if (!LIVING_WATER_CONFIG.tilt.enabled || typeof window === 'undefined') {
    emitStatus('unsupported');
    return 'unsupported';
  }

  if (typeof DeviceOrientationEvent === 'undefined') {
    emitStatus('unsupported');
    return 'unsupported';
  }

  const eventCtor = DeviceOrientationEvent as OrientationPermissionEvent;
  if (typeof eventCtor.requestPermission === 'function') {
    try {
      const result = await eventCtor.requestPermission();
      if (result !== 'granted') {
        emitStatus('denied');
        return 'denied';
      }
    } catch {
      emitStatus('denied');
      return 'denied';
    }
  }

  if (activeListener) {
    window.removeEventListener('deviceorientation', activeListener);
    activeListener = null;
  }

  const maxShift = Math.round(14 * LIVING_WATER_CONFIG.tilt.intensity);
  activeListener = (event: DeviceOrientationEvent) => {
    if (!targetEl) return;
    const tx = clampTiltOffset(event.gamma, maxShift);
    const ty = clampTiltOffset((event.beta ?? 0) - 35, maxShift * 0.65);
    targetEl.style.setProperty('--water-tilt-x', `${tx}px`);
    targetEl.style.setProperty('--water-tilt-y', `${ty}px`);
  };

  window.addEventListener('deviceorientation', activeListener, { passive: true });
  emitStatus('active');
  return 'active';
}
