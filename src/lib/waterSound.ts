import { LIVING_WATER_CONFIG } from './livingWaterConfig';

let audioCtx: AudioContext | null = null;
let soundEnabled = LIVING_WATER_CONFIG.sound.defaultEnabled;
const listeners = new Set<(enabled: boolean) => void>();

function getOrCreateContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  return audioCtx;
}

export function isWaterSoundEnabled(): boolean {
  return soundEnabled;
}

export function subscribeWaterSound(listener: (enabled: boolean) => void): () => void {
  listeners.add(listener);
  listener(soundEnabled);
  return () => {
    listeners.delete(listener);
  };
}

export function setWaterSoundEnabled(next: boolean): void {
  soundEnabled = next;
  if (next) {
    const ctx = getOrCreateContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    // Gentle confirmation droplet so the visitor hears sound is active
    playWaterDrop(1.08, true);
  }
  listeners.forEach((fn) => fn(soundEnabled));
}

/**
 * Feature 9: Synthesize a soft, calm water-drop plink via Web Audio API.
 * Never plays unless the user has explicitly turned sound ON.
 */
export function playWaterDrop(pitchScale = 1, force = false): void {
  if (!LIVING_WATER_CONFIG.sound.enabled) return;
  if (!soundEnabled && !force) return;

  const ctx = getOrCreateContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }

  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    const startFreq = 460 * pitchScale;
    const peakFreq = 780 * pitchScale;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(peakFreq, now + 0.085);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, now);

    const volume = Math.min(0.18, Math.max(0.02, LIVING_WATER_CONFIG.sound.intensity * 0.55));
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.24);
  } catch {
    // Fail silently if audio graph cannot start
  }
}
