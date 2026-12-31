/**
 * Procedural Web Audio API synthesizer for motorcycle engine, exhaust resonance,
 * gear shift blips, tire skid noise, wind rush, and collision impacts.
 * Zero external audio files required.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private oscPrimary: OscillatorNode | null = null;
  private oscSub: OscillatorNode | null = null;
  private oscHarmonic: OscillatorNode | null = null;

  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;

  private skidGain: GainNode | null = null;
  private skidFilter: BiquadFilterNode | null = null;

  private noiseBuffer: AudioBuffer | null = null;
  private unlocked = false;
  private muted = false;
  private volume = 0.55;
  private lastGear = 1;
  private shiftBlipTimer = 0;

  public unlock(): void {
    if (this.unlocked || typeof window === 'undefined') return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as Window & {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : this.volume;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Engine harmonic stack
      const engFilter = ctx.createBiquadFilter();
      engFilter.type = 'lowpass';
      engFilter.frequency.value = 320;
      engFilter.Q.value = 2.6;

      const engGain = ctx.createGain();
      engGain.gain.value = 0.0;

      const osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.value = 62;

      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.value = 31;

      const osc3 = ctx.createOscillator();
      osc3.type = 'square';
      osc3.frequency.value = 124;

      const osc3Gain = ctx.createGain();
      osc3Gain.gain.value = 0.16;

      osc1.connect(engFilter);
      osc2.connect(engFilter);
      osc3.connect(osc3Gain);
      osc3Gain.connect(engFilter);

      engFilter.connect(engGain);
      engGain.connect(master);

      osc1.start();
      osc2.start();
      osc3.start();

      this.engineFilter = engFilter;
      this.engineGain = engGain;
      this.oscPrimary = osc1;
      this.oscSub = osc2;
      this.oscHarmonic = osc3;

      // Reusable white noise buffer for wind, skid, and crash foley
      const length = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;

      // Wind rush bed
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = buffer;
      windSrc.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 420;
      windFilter.Q.value = 0.8;
      const windGain = ctx.createGain();
      windGain.gain.value = 0;
      windSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(master);
      windSrc.start();
      this.windFilter = windFilter;
      this.windGain = windGain;

      // Tire skid / drift noise bed
      const skidSrc = ctx.createBufferSource();
      skidSrc.buffer = buffer;
      skidSrc.loop = true;
      const skidFilter = ctx.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 1450;
      skidFilter.Q.value = 3.2;
      const skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      skidSrc.connect(skidFilter);
      skidFilter.connect(skidGain);
      skidGain.connect(master);
      skidSrc.start();
      this.skidFilter = skidFilter;
      this.skidGain = skidGain;

      this.unlocked = true;
    } catch (err) {
      console.warn('[SoundEngine] Ses başlatılamadı:', err);
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.volume, this.ctx.currentTime, 0.04);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.ctx && this.masterGain && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.04);
    }
  }

  public getVolume(): number {
    return this.volume;
  }

  public update(
    dt: number,
    speedMs: number,
    rpmNormalized: number,
    throttle: number,
    gear: number,
    skidIntensity: number,
    boosting: boolean,
    paused: boolean,
  ): void {
    if (!this.ctx || !this.unlocked || !this.engineGain || !this.oscPrimary) return;

    if (paused) {
      this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.06);
      this.windGain?.gain.setTargetAtTime(0, this.ctx.currentTime, 0.06);
      this.skidGain?.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
      return;
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }

    const now = this.ctx.currentTime;

    // Trigger subtle pitch blip on gear change
    if (gear !== this.lastGear && gear > 0 && Math.abs(speedMs) > 4) {
      this.shiftBlipTimer = 0.09;
    }
    this.lastGear = gear;
    if (this.shiftBlipTimer > 0) {
      this.shiftBlipTimer = Math.max(0, this.shiftBlipTimer - dt);
    }

    const rpm = Math.max(0.1, Math.min(1.08, rpmNormalized + (boosting ? 0.12 : 0)));
    const shiftDip = this.shiftBlipTimer > 0 ? 0.82 : 1.0;
    const baseFreq = (52 + rpm * 165) * shiftDip;

    this.oscPrimary.frequency.setTargetAtTime(baseFreq, now, 0.03);
    this.oscSub?.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.03);
    this.oscHarmonic?.frequency.setTargetAtTime(baseFreq * 1.98, now, 0.03);

    const filterCutoff = 260 + rpm * 1150 + throttle * 520 + (boosting ? 480 : 0);
    this.engineFilter?.frequency.setTargetAtTime(filterCutoff, now, 0.04);

    const engLevel = 0.09 + throttle * 0.11 + rpm * 0.07 + (boosting ? 0.05 : 0);
    this.engineGain.gain.setTargetAtTime(engLevel, now, 0.04);

    // Wind rush scaling above ~40 km/h
    const absSpeed = Math.abs(speedMs);
    const windRatio = Math.max(0, Math.min(1, (absSpeed - 10) / 42));
    this.windFilter?.frequency.setTargetAtTime(320 + windRatio * 1200, now, 0.06);
    this.windGain?.gain.setTargetAtTime(windRatio * windRatio * 0.16, now, 0.06);

    // Tire skid noise during drift / hard rear lock
    const skid = Math.max(0, Math.min(1, skidIntensity));
    this.skidFilter?.frequency.setTargetAtTime(1150 + skid * 650, now, 0.03);
    this.skidGain?.gain.setTargetAtTime(skid * 0.18, now, 0.025);
  }

  public playImpact(strength = 0.7): void {
    if (!this.ctx || !this.unlocked || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const amp = Math.max(0.15, Math.min(1, strength));

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(280 + amp * 360, now);
    filter.frequency.exponentialRampToValueAtTime(65, now + 0.18);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(amp * 0.42, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.23);
  }

  public dispose(): void {
    try {
      this.oscPrimary?.stop();
      this.oscSub?.stop();
      this.oscHarmonic?.stop();
      void this.ctx?.close();
    } catch {
      // Safe cleanup
    }
    this.ctx = null;
    this.masterGain = null;
    this.unlocked = false;
  }
}
