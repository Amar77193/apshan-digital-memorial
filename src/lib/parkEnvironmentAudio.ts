/**
 * Optional procedural Web Audio API sound engine for Apshan Thapa Magar Memorial Park.
 *
 * Strictly separate from the page's background music player.
 * Zero external files / 404s. Only initializes after explicit visitor opt-in.
 */

export type FootstepSurface = 'gravel' | 'stone' | 'wood' | 'grass';

export class EnvironmentAudioController {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private waterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private enabled = false;
  private volume = 0.45;
  private muted = false;
  private birdTimer: number | null = null;
  private isNight = false;
  private waterProximity = 0;

  isEnabled(): boolean {
    return this.enabled;
  }

  getVolume(): number {
    return this.volume;
  }

  setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    this.applyGain();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyGain();
  }

  private applyGain(): void {
    if (!this.masterGain || !this.ctx) return;
    const target = this.enabled && !this.muted ? this.volume : 0;
    this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.18);
  }

  async setEnabled(next: boolean): Promise<void> {
    this.enabled = next;
    if (next) {
      await this.ensureInitialized();
      if (this.ctx && this.ctx.state === 'suspended') {
        try {
          await this.ctx.resume();
        } catch {
          // Ignore autoplay rejections
        }
      }
      this.startBirdLoop();
    } else {
      this.stopBirdLoop();
    }
    this.applyGain();
  }

  private async ensureInitialized(): Promise<void> {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    this.masterGain = master;

    // Generate soft 3-second filtered brown/pink noise buffer
    const len = ctx.sampleRate * 3;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i += 1) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04;
      data[i] = last * 2.2;
    }
    this.noiseBuffer = buffer;

    // Gentle wind in trees loop
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = buffer;
    windSrc.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.frequency.value = 340;
    const windGain = ctx.createGain();
    windGain.gain.value = 0.22;
    windSrc.connect(windFilter).connect(windGain).connect(master);
    windSrc.start();
    this.windGain = windGain;

    // Distant gentle water ambience loop (scales up near lake/creek)
    const waterSrc = ctx.createBufferSource();
    waterSrc.buffer = buffer;
    waterSrc.loop = true;
    const waterFilter = ctx.createBiquadFilter();
    waterFilter.type = 'bandpass';
    waterFilter.frequency.value = 920;
    waterFilter.Q.value = 0.8;
    const waterGain = ctx.createGain();
    waterGain.gain.value = 0.02;
    waterSrc.connect(waterFilter).connect(waterGain).connect(master);
    waterSrc.start();
    this.waterGain = waterGain;
  }

  updateAmbience(isNight: boolean, waterProximity: number): void {
    this.isNight = isNight;
    this.waterProximity = Math.max(0, Math.min(1, waterProximity));
    if (!this.ctx || !this.enabled) return;
    if (this.windGain) {
      this.windGain.gain.setTargetAtTime(isNight ? 0.14 : 0.24, this.ctx.currentTime, 0.5);
    }
    if (this.waterGain) {
      this.waterGain.gain.setTargetAtTime(0.015 + this.waterProximity * 0.28, this.ctx.currentTime, 0.4);
    }
  }

  playFootstep(surface: FootstepSurface, fast = false): void {
    if (!this.enabled || this.muted || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    if (this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    if (surface === 'wood') {
      // Soft hollow wooden bridge thump
      filter.type = 'lowpass';
      filter.frequency.value = 260 + Math.random() * 60;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(fast ? 0.22 : 0.16, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    } else if (surface === 'stone') {
      filter.type = 'bandpass';
      filter.frequency.value = 1150 + Math.random() * 250;
      filter.Q.value = 1.6;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(fast ? 0.13 : 0.09, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    } else if (surface === 'gravel') {
      filter.type = 'bandpass';
      filter.frequency.value = 1650 + Math.random() * 550;
      filter.Q.value = 0.7;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(fast ? 0.16 : 0.11, now + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    } else {
      // Soft grass brush
      filter.type = 'lowpass';
      filter.frequency.value = 540 + Math.random() * 140;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(fast ? 0.08 : 0.055, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    }

    src.connect(filter).connect(gain).connect(this.masterGain);
    src.start(now, Math.random() * 1.8, 0.18);
  }

  private startBirdLoop(): void {
    if (this.birdTimer !== null) return;
    const schedule = () => {
      const delay = this.isNight ? 9000 + Math.random() * 12000 : 3800 + Math.random() * 6500;
      this.birdTimer = window.setTimeout(() => {
        if (this.enabled && !this.muted && !this.isNight) {
          this.playGentleBirdChirp();
        }
        if (this.enabled) schedule();
      }, delay);
    };
    schedule();
  }

  private stopBirdLoop(): void {
    if (this.birdTimer !== null) {
      window.clearTimeout(this.birdTimer);
      this.birdTimer = null;
    }
  }

  private playGentleBirdChirp(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    const base = 2100 + Math.random() * 1400;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.24, now + 0.08);
    osc.frequency.exponentialRampToValueAtTime(base * 0.94, now + 0.18);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.028, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  dispose(): void {
    this.stopBirdLoop();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.masterGain = null;
    this.windGain = null;
    this.waterGain = null;
    this.noiseBuffer = null;
  }
}
