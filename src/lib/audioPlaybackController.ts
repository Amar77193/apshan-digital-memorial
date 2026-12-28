/**
 * Centralized singleton background audio playback controller.
 *
 * Guarantees:
 * - Strictly ONE HTMLAudioElement instance exists across the entire app.
 * - Navigating between pages immediately stops the previous track, clears fade timers
 *   and loop monitors, and loads only the destination page's independent segment config.
 * - Segment-based looping repeatedly plays [startTime, endTime] without restarting at 00:00
 *   or leaking beyond endTime.
 * - Independent fade-in/fade-out envelopes reset cleanly on every loop cycle so volume
 *   never attenuates permanently across repetitions.
 * - Never bypasses browser autoplay rules: attempts immediate playback when allowed,
 *   and gracefully arms a one-time gesture retry if the browser blocks initial autoplay.
 */

export interface ActiveAudioTrackConfig {
  pageKey: string;
  assetId: string;
  title: string;
  src: string;
  startTime: number;
  endTime: number;
  loopEnabled: boolean;
  volume: number;
  fadeInDuration: number;
  fadeOutDuration: number;
}

export interface PlaybackSnapshot {
  musicEnabled: boolean;
  isPlaying: boolean;
  isMuted: boolean;
  autoplayBlocked: boolean;
  volume: number;
  currentTime: number;
  segmentStart: number;
  segmentEnd: number;
  activePageKey: string | null;
  activeTrackId: string | null;
  activeTrackTitle: string;
  loopEnabled: boolean;
  error: string;
}

type Listener = (snapshot: PlaybackSnapshot) => void;

const SESSION_MUTED_KEY = 'memorial_music_muted_v1';
const SESSION_VOLUME_KEY = 'memorial_music_volume_v1';
const SESSION_ENABLED_KEY = 'memorial_music_enabled_v1';

class MemorialAudioController {
  private audio: HTMLAudioElement | null = null;
  private listeners = new Set<Listener>();
  private activeConfig: ActiveAudioTrackConfig | null = null;
  private rafId: number | null = null;
  private fadingOutForLoop = false;
  private musicEnabled = true;
  private isPlaying = false;
  private isMuted = false;
  private autoplayBlocked = false;
  private pendingAutoStart = false;
  private gestureListenersAttached = false;
  private userVolume = 0.35;
  private hasUserVolumeOverride = false;
  private loadSeq = 0;
  private error = '';
  private boundTimeUpdate: (() => void) | null = null;
  private boundEnded: (() => void) | null = null;
  private boundError: (() => void) | null = null;
  private boundPause: (() => void) | null = null;
  private boundPlay: (() => void) | null = null;
  private boundPageHide: (() => void) | null = null;
  private boundGestureUnlock: ((e: Event) => void) | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        this.isMuted = window.sessionStorage.getItem(SESSION_MUTED_KEY) === '1';
        // Auto-start by default on a fresh visit unless the visitor explicitly turned music off ('0').
        const savedEnabled = window.sessionStorage.getItem(SESSION_ENABLED_KEY);
        this.musicEnabled = savedEnabled !== '0';
        const savedVol = window.sessionStorage.getItem(SESSION_VOLUME_KEY);
        if (savedVol !== null) {
          const parsed = Number(savedVol);
          if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 1) {
            this.userVolume = parsed;
            this.hasUserVolumeOverride = true;
          }
        }
      } catch {
        // ignore storage errors
      }
      this.boundPageHide = () => {
        this.detachGestureUnlock();
        this.stop();
      };
      window.addEventListener('pagehide', this.boundPageHide);
    }
  }

  private ensureAudioElement(): HTMLAudioElement | null {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
    if (this.audio) return this.audio;

    const el = new Audio();
    el.preload = 'auto';

    this.boundTimeUpdate = () => this.handleSegmentBoundary();
    this.boundEnded = () => this.handleEnded();
    this.boundPlay = () => {
      this.isPlaying = true;
      this.autoplayBlocked = false;
      this.pendingAutoStart = false;
      this.detachGestureUnlock();
      this.error = '';
      this.startMonitor();
      this.emit();
    };
    this.boundPause = () => {
      this.isPlaying = false;
      this.stopMonitor();
      this.emit();
    };
    this.boundError = () => {
      this.isPlaying = false;
      this.stopMonitor();
      if (this.activeConfig) {
        this.error = 'Unable to play this audio file. Please try again or pick another track.';
        this.emit();
      }
    };

    el.addEventListener('timeupdate', this.boundTimeUpdate);
    el.addEventListener('ended', this.boundEnded);
    el.addEventListener('play', this.boundPlay);
    el.addEventListener('pause', this.boundPause);
    el.addEventListener('error', this.boundError);
    this.audio = el;
    return el;
  }

  private attachGestureUnlock(): void {
    if (typeof window === 'undefined' || this.gestureListenersAttached) return;
    if (!this.boundGestureUnlock) {
      this.boundGestureUnlock = (e: Event) => {
        if (!this.pendingAutoStart || !this.musicEnabled || this.isMuted || !this.activeConfig) {
          this.detachGestureUnlock();
          return;
        }
        // Let clicks inside the music control bar be handled directly by those buttons.
        const target = e.target;
        if (target instanceof Element && target.closest('[aria-label="Page music controls"]')) {
          return;
        }
        this.detachGestureUnlock();
        void this.attemptAutoPlay();
      };
    }
    this.gestureListenersAttached = true;
    window.addEventListener('pointerdown', this.boundGestureUnlock, { passive: true });
    window.addEventListener('keydown', this.boundGestureUnlock, { passive: true });
    window.addEventListener('touchstart', this.boundGestureUnlock, { passive: true });
  }

  private detachGestureUnlock(): void {
    if (typeof window === 'undefined' || !this.gestureListenersAttached || !this.boundGestureUnlock) {
      return;
    }
    this.gestureListenersAttached = false;
    window.removeEventListener('pointerdown', this.boundGestureUnlock);
    window.removeEventListener('keydown', this.boundGestureUnlock);
    window.removeEventListener('touchstart', this.boundGestureUnlock);
  }

  private shouldUseNativeLoop(cfg: ActiveAudioTrackConfig | null): boolean {
    if (!cfg || !cfg.loopEnabled) return false;
    // Use native HTMLAudioElement looping for untrimmed full-song loops so it keeps
    // repeating smoothly even in throttled background tabs. Trimmed segments loop via
    // timeupdate + rAF + ended handlers to honor [startTime, endTime] exactly.
    return cfg.startTime <= 0 && cfg.endTime <= 0;
  }

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getSnapshot(): PlaybackSnapshot {
    const start = this.activeConfig?.startTime ?? 0;
    const end = this.resolveEndTime();
    return {
      musicEnabled: this.musicEnabled,
      isPlaying: this.isPlaying,
      isMuted: this.isMuted,
      autoplayBlocked: this.autoplayBlocked,
      volume: this.getEffectiveTargetVolume(),
      currentTime: this.audio ? this.audio.currentTime : start,
      segmentStart: start,
      segmentEnd: end,
      activePageKey: this.activeConfig?.pageKey ?? null,
      activeTrackId: this.activeConfig?.assetId ?? null,
      activeTrackTitle: this.activeConfig?.title ?? '',
      loopEnabled: this.activeConfig?.loopEnabled ?? false,
      error: this.error,
    };
  }

  private getEffectiveTargetVolume(): number {
    if (this.hasUserVolumeOverride) return this.userVolume;
    return this.activeConfig ? Math.max(0, Math.min(1, this.activeConfig.volume)) : this.userVolume;
  }

  private resolveEndTime(): number {
    if (!this.activeConfig) return 0;
    const configuredEnd = this.activeConfig.endTime;
    const mediaDur = this.audio && Number.isFinite(this.audio.duration) ? this.audio.duration : 0;
    if (configuredEnd > this.activeConfig.startTime) {
      return mediaDur > 0 ? Math.min(configuredEnd, mediaDur) : configuredEnd;
    }
    return mediaDur;
  }

  private emit(): void {
    const snap = this.getSnapshot();
    for (const l of this.listeners) {
      try {
        l(snap);
      } catch {
        // never let a subscriber throw break playback lifecycle
      }
    }
  }

  private stopMonitor(): void {
    if (this.rafId !== null && typeof window !== 'undefined') {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private startMonitor(): void {
    this.stopMonitor();
    if (typeof window === 'undefined') return;
    const tick = () => {
      if (!this.audio || !this.isPlaying || !this.activeConfig) {
        this.rafId = null;
        return;
      }
      this.handleSegmentBoundary();
      this.applyEnvelopeVolume();
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  private applyEnvelopeVolume(): void {
    if (!this.audio || !this.activeConfig) return;
    const baseVol = this.isMuted ? 0 : this.getEffectiveTargetVolume();
    if (baseVol <= 0) {
      this.audio.volume = 0;
      return;
    }
    const start = this.activeConfig.startTime;
    const end = this.resolveEndTime();
    const pos = this.audio.currentTime;
    const elapsed = Math.max(0, pos - start);
    const fadeIn = Math.max(0, Math.min(15, this.activeConfig.fadeInDuration));
    const fadeOut = Math.max(0, Math.min(15, this.activeConfig.fadeOutDuration));

    let gain = 1;
    if (fadeIn > 0 && elapsed < fadeIn) {
      gain = Math.min(gain, elapsed / fadeIn);
    }
    if (end > start && fadeOut > 0) {
      const remaining = Math.max(0, end - pos);
      if (remaining < fadeOut) {
        gain = Math.min(gain, remaining / fadeOut);
      }
    }
    this.audio.volume = Math.max(0, Math.min(1, baseVol * gain));
  }

  private handleSegmentBoundary(): void {
    if (!this.audio || !this.activeConfig || this.fadingOutForLoop) return;
    const start = this.activeConfig.startTime;
    const end = this.resolveEndTime();

    if (end > start && this.audio.currentTime >= end - 0.04) {
      if (this.activeConfig.loopEnabled) {
        this.fadingOutForLoop = true;
        this.audio.currentTime = start;
        this.applyEnvelopeVolume();
        if (this.audio.paused) {
          this.audio.play().catch(() => {
            this.isPlaying = false;
            this.emit();
          });
        }
        this.fadingOutForLoop = false;
      } else {
        this.audio.pause();
        this.audio.currentTime = start;
        this.isPlaying = false;
        this.stopMonitor();
        this.emit();
      }
    }
  }

  private handleEnded(): void {
    if (!this.audio || !this.activeConfig) return;
    if (this.activeConfig.loopEnabled) {
      try {
        this.audio.currentTime = Math.max(0, this.activeConfig.startTime);
      } catch {
        // ignore seek timing
      }
      this.applyEnvelopeVolume();
      this.audio.play().catch(() => {
        this.isPlaying = false;
        this.emit();
      });
    } else {
      this.audio.currentTime = this.activeConfig.startTime;
      this.isPlaying = false;
      this.stopMonitor();
      this.emit();
    }
  }

  private async attemptAutoPlay(): Promise<void> {
    if (!this.activeConfig || !this.musicEnabled || this.isMuted) return;
    const el = this.ensureAudioElement();
    if (!el) return;
    const seq = this.loadSeq;
    const targetCfg = this.activeConfig;

    this.error = '';
    if (el.src !== targetCfg.src) {
      el.src = targetCfg.src;
    }
    el.loop = this.shouldUseNativeLoop(targetCfg);
    const end = this.resolveEndTime();
    if (
      el.currentTime < targetCfg.startTime ||
      (end > targetCfg.startTime && el.currentTime >= end - 0.05)
    ) {
      try {
        el.currentTime = Math.max(0, targetCfg.startTime);
      } catch {
        // ignore before metadata load
      }
    }
    this.applyEnvelopeVolume();

    try {
      await el.play();
      if (seq !== this.loadSeq || this.activeConfig !== targetCfg) return;
      this.isPlaying = true;
      this.autoplayBlocked = false;
      this.pendingAutoStart = false;
      this.detachGestureUnlock();
      this.startMonitor();
      this.emit();
    } catch {
      if (seq !== this.loadSeq || this.activeConfig !== targetCfg) return;
      this.isPlaying = false;
      this.stopMonitor();
      if (this.musicEnabled && !this.isMuted) {
        this.autoplayBlocked = true;
        this.pendingAutoStart = true;
        this.attachGestureUnlock();
      }
      this.emit();
    }
  }

  /**
   * Called strictly on every page transition or config change.
   * Immediately halts previous page audio before configuring the new page's track.
   */
  public loadPageTrack(next: ActiveAudioTrackConfig | null, autoStart = true): void {
    const prev = this.activeConfig;
    const sameTrackOnSamePage =
      prev &&
      next &&
      prev.pageKey === next.pageKey &&
      prev.assetId === next.assetId &&
      prev.src === next.src &&
      prev.startTime === next.startTime &&
      prev.endTime === next.endTime &&
      prev.loopEnabled === next.loopEnabled &&
      prev.fadeInDuration === next.fadeInDuration &&
      prev.fadeOutDuration === next.fadeOutDuration;

    if (sameTrackOnSamePage) {
      this.activeConfig = next;
      if (this.audio) {
        this.audio.loop = this.shouldUseNativeLoop(next);
      }
      this.applyEnvelopeVolume();
      this.emit();
      return;
    }

    // Immediately stop previous page's soundtrack & release listeners/monitor
    this.loadSeq += 1;
    this.stopMonitor();
    this.detachGestureUnlock();
    this.pendingAutoStart = false;
    this.autoplayBlocked = false;
    this.error = '';
    if (this.audio) {
      this.audio.pause();
      this.isPlaying = false;
    }

    this.activeConfig = next;

    if (!next) {
      if (this.audio) {
        this.audio.loop = false;
        this.audio.removeAttribute('src');
        this.audio.load();
      }
      this.emit();
      return;
    }

    const el = this.ensureAudioElement();
    if (!el) {
      this.emit();
      return;
    }

    el.loop = this.shouldUseNativeLoop(next);
    if (el.src !== next.src) {
      el.src = next.src;
    }
    const seekToStart = () => {
      if (this.activeConfig !== next) return;
      try {
        el.currentTime = Math.max(0, next.startTime);
      } catch {
        // metadata may not be ready yet; handled on loadedmetadata
      }
    };
    if (el.readyState >= 1) {
      seekToStart();
    } else {
      el.addEventListener('loadedmetadata', seekToStart, { once: true });
    }
    this.applyEnvelopeVolume();
    this.emit();

    if (autoStart && this.musicEnabled && !this.isMuted) {
      void this.attemptAutoPlay();
    }
  }

  public async play(): Promise<void> {
    if (!this.activeConfig) return;
    const el = this.ensureAudioElement();
    if (!el) return;
    const seq = this.loadSeq;
    const targetCfg = this.activeConfig;

    this.error = '';
    this.autoplayBlocked = false;
    this.pendingAutoStart = false;
    this.detachGestureUnlock();
    this.musicEnabled = true;
    this.saveSessionFlag(SESSION_ENABLED_KEY, '1');

    el.loop = this.shouldUseNativeLoop(targetCfg);
    if (el.src !== targetCfg.src) {
      el.src = targetCfg.src;
    }
    const end = this.resolveEndTime();
    if (
      el.currentTime < targetCfg.startTime ||
      (end > targetCfg.startTime && el.currentTime >= end - 0.05)
    ) {
      try {
        el.currentTime = Math.max(0, targetCfg.startTime);
      } catch {
        // ignore before metadata load
      }
    }
    this.applyEnvelopeVolume();

    try {
      await el.play();
      if (seq !== this.loadSeq || this.activeConfig !== targetCfg) return;
      this.isPlaying = true;
      this.startMonitor();
      this.emit();
    } catch {
      if (seq !== this.loadSeq || this.activeConfig !== targetCfg) return;
      this.isPlaying = false;
      this.stopMonitor();
      this.autoplayBlocked = true;
      this.error = 'Click Play to enable audio playback in your browser.';
      this.emit();
    }
  }

  public pause(): void {
    this.pendingAutoStart = false;
    this.autoplayBlocked = false;
    this.detachGestureUnlock();
    this.stopMonitor();
    if (this.audio) {
      this.audio.pause();
    }
    this.isPlaying = false;
    this.emit();
  }

  public stop(): void {
    this.pendingAutoStart = false;
    this.autoplayBlocked = false;
    this.detachGestureUnlock();
    this.stopMonitor();
    if (this.audio) {
      this.audio.pause();
      if (this.activeConfig) {
        try {
          this.audio.currentTime = Math.max(0, this.activeConfig.startTime);
        } catch {
          // ignore
        }
      }
    }
    this.isPlaying = false;
    this.emit();
  }

  public setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
    this.saveSessionFlag(SESSION_ENABLED_KEY, enabled ? '1' : '0');
    if (!enabled) {
      this.stop();
    } else if (this.activeConfig) {
      void this.play();
    } else {
      this.emit();
    }
  }

  public setMuted(muted: boolean): void {
    this.isMuted = muted;
    this.saveSessionFlag(SESSION_MUTED_KEY, muted ? '1' : '0');
    if (muted) {
      this.pendingAutoStart = false;
      this.autoplayBlocked = false;
      this.detachGestureUnlock();
    }
    this.applyEnvelopeVolume();
    this.emit();
  }

  public setVolume(vol: number): void {
    const safe = Math.max(0, Math.min(1, Number(vol) || 0));
    this.userVolume = safe;
    this.hasUserVolumeOverride = true;
    this.saveSessionFlag(SESSION_VOLUME_KEY, String(safe));
    if (safe > 0 && this.isMuted) {
      this.isMuted = false;
      this.saveSessionFlag(SESSION_MUTED_KEY, '0');
    }
    this.applyEnvelopeVolume();
    this.emit();
  }

  private saveSessionFlag(key: string, value: string): void {
    if (typeof window === 'undefined') return;
    try {
      window.sessionStorage.setItem(key, value);
    } catch {
      // ignore storage errors
    }
  }
}

export const audioPlaybackController = new MemorialAudioController();
