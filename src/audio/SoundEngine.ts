/**
 * Realistic procedural Web Audio synthesizer modeled after a parallel-twin
 * sportbike (Yamaha YZF-R25 character):
 * - Warm combustion wave-shaped pulse oscillators (no harsh square/saw buzz)
 * - Dual Helmholtz exhaust formant filters (deep chesty bass + smooth midrange growl)
 * - Throttle-reactive airbox intake roar
 * - Authentic quickshifter ignition-cut shift barks & deceleration overrun pops
 * - Master dynamics compressor so audio stays rich and clean on mobile speakers
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private engineGain: GainNode | null = null;

  private bodyFilter: BiquadFilterNode | null = null;
  private raspFilter: BiquadFilterNode | null = null;
  private airboxFilter: BiquadFilterNode | null = null;
  private airboxGain: GainNode | null = null;
  private subGain: GainNode | null = null;

  private oscCrank: OscillatorNode | null = null; // 0.5x deep firing thump
  private oscFire: OscillatorNode | null = null; // 1.0x primary combustion pulse
  private oscTwin: OscillatorNode | null = null; // 1.5x twin harmonic richness
  private oscHowl: OscillatorNode | null = null; // 2.0x upper RPM exhaust sing
  private howlGain: GainNode | null = null;

  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;

  private skidGain: GainNode | null = null;
  private skidFilter: BiquadFilterNode | null = null;

  private noiseBuffer: AudioBuffer | null = null;
  private unlocked = false;
  private muted = false;
  private volume = 0.58;

  private lastGear = 1;
  private shiftCutTimer = 0;
  private decelPopCooldown = 0;
  private jitterPhase = 0;
  private lastThrottle = 0;

  private createCombustionCurve(): Float32Array<ArrayBuffer> {
    const samples = 512;
    const buffer = new ArrayBuffer(samples * 4);
    const curve = new Float32Array(buffer);
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      // Asymmetric soft-clip mimics sharp exhaust pulse open + gentle valve close
      const shaped = Math.tanh(x * 2.15) * 0.78 + 0.16 * Math.sin(x * Math.PI * 1.5);
      curve[i] = Math.max(-1, Math.min(1, shaped));
    }
    return curve;
  }

  private createPeriodicCombustionWave(ctx: AudioContext): PeriodicWave {
    // Rich warm 4-stroke pulse spectrum (strong fundamental + 2nd/3rd, gently rolled top)
    const real = new Float32Array([0, 0.9, 0.55, 0.34, 0.22, 0.14, 0.09, 0.05, 0.03]);
    const imag = new Float32Array([0, 0.2, 0.32, 0.12, 0.15, 0.06, 0.04, 0.02, 0.01]);
    return ctx.createPeriodicWave(real, imag, {disableNormalization: false});
  }

  public unlock(): void {
    if (this.unlocked || typeof window === 'undefined') return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as Window & {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      this.ctx = ctx;

      // Soft master limiter keeps bass warm & eliminates harsh clipping
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 18;
      compressor.ratio.value = 4.5;
      compressor.attack.value = 0.008;
      compressor.release.value = 0.14;
      this.compressor = compressor;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : this.volume;
      compressor.connect(master);
      master.connect(ctx.destination);
      this.masterGain = master;

      // Soft waveshaper gives authentic organic exhaust saturation
      const shaper = ctx.createWaveShaper();
      shaper.curve = this.createCombustionCurve();
      shaper.oversample = '2x';

      // Smooth low-pass ceiling removes fizzy harsh high harmonics
      const warmCeiling = ctx.createBiquadFilter();
      warmCeiling.type = 'lowpass';
      warmCeiling.frequency.value = 2400;
      warmCeiling.Q.value = 0.7;

      // Deep Helmholtz muffler resonance body
      const bodyFilter = ctx.createBiquadFilter();
      bodyFilter.type = 'peaking';
      bodyFilter.frequency.value = 195;
      bodyFilter.Q.value = 1.6;
      bodyFilter.gain.value = 7.5;

      // Tuned exhaust midrange bark formant
      const raspFilter = ctx.createBiquadFilter();
      raspFilter.type = 'bandpass';
      raspFilter.frequency.value = 540;
      raspFilter.Q.value = 1.35;

      const raspGain = ctx.createGain();
      raspGain.gain.value = 0.48;

      const engineGain = ctx.createGain();
      engineGain.gain.value = 0;

      const combustionWave = this.createPeriodicCombustionWave(ctx);

      const oscCrank = ctx.createOscillator();
      oscCrank.type = 'sine';
      oscCrank.frequency.value = 34;

      const subGain = ctx.createGain();
      subGain.gain.value = 0.58;

      const oscFire = ctx.createOscillator();
      oscFire.setPeriodicWave(combustionWave);
      oscFire.frequency.value = 68;

      const oscTwin = ctx.createOscillator();
      oscTwin.setPeriodicWave(combustionWave);
      oscTwin.frequency.value = 102;
      const twinGain = ctx.createGain();
      twinGain.gain.value = 0.28;

      const oscHowl = ctx.createOscillator();
      oscHowl.type = 'triangle';
      oscHowl.frequency.value = 136;
      const howlGain = ctx.createGain();
      howlGain.gain.value = 0.06;

      // Route oscillators through parallel warm body + exhaust formant
      oscCrank.connect(subGain);
      subGain.connect(bodyFilter);

      oscFire.connect(shaper);
      oscTwin.connect(twinGain);
      twinGain.connect(shaper);
      oscHowl.connect(howlGain);
      howlGain.connect(shaper);

      shaper.connect(bodyFilter);
      shaper.connect(raspFilter);
      raspFilter.connect(raspGain);
      raspGain.connect(warmCeiling);

      bodyFilter.connect(warmCeiling);
      warmCeiling.connect(engineGain);
      engineGain.connect(compressor);

      oscCrank.start();
      oscFire.start();
      oscTwin.start();
      oscHowl.start();

      this.bodyFilter = bodyFilter;
      this.raspFilter = raspFilter;
      this.engineGain = engineGain;
      this.subGain = subGain;
      this.howlGain = howlGain;
      this.oscCrank = oscCrank;
      this.oscFire = oscFire;
      this.oscTwin = oscTwin;
      this.oscHowl = oscHowl;

      // Reusable pink-ish noise buffer (warmer than white noise for airbox/wind)
      const length = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let b0 = 0,
        b1 = 0,
        b2 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.18) * 1.45));
      }
      this.noiseBuffer = buffer;

      // Throttle-coupled intake airbox induction roar
      const airSrc = ctx.createBufferSource();
      airSrc.buffer = buffer;
      airSrc.loop = true;
      const airFilter = ctx.createBiquadFilter();
      airFilter.type = 'bandpass';
      airFilter.frequency.value = 380;
      airFilter.Q.value = 1.1;
      const airGain = ctx.createGain();
      airGain.gain.value = 0;
      airSrc.connect(airFilter);
      airFilter.connect(airGain);
      airGain.connect(compressor);
      airSrc.start();
      this.airboxFilter = airFilter;
      this.airboxGain = airGain;

      // Wind rush bed
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = buffer;
      windSrc.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 360;
      windFilter.Q.value = 0.7;
      const windGain = ctx.createGain();
      windGain.gain.value = 0;
      windSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(compressor);
      windSrc.start();
      this.windFilter = windFilter;
      this.windGain = windGain;

      // Tire skid / drift friction noise
      const skidSrc = ctx.createBufferSource();
      skidSrc.buffer = buffer;
      skidSrc.loop = true;
      const skidFilter = ctx.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 1320;
      skidFilter.Q.value = 3.0;
      const skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      skidSrc.connect(skidFilter);
      skidFilter.connect(skidGain);
      skidGain.connect(compressor);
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

  private playExhaustPop(intensity = 0.6): void {
    if (!this.ctx || !this.compressor || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const amp = Math.max(0.15, Math.min(1, intensity));

    // Short sharp exhaust crackle burst
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(340 + Math.random() * 260, now);
    bp.Q.value = 1.4;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(amp * 0.28, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.075 + Math.random() * 0.045);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.compressor);
    src.start(now, Math.random() * 1.2, 0.14);

    // Subtle deep chesty exhaust thump
    const popOsc = this.ctx.createOscillator();
    popOsc.type = 'sine';
    popOsc.frequency.setValueAtTime(115 + Math.random() * 28, now);
    popOsc.frequency.exponentialRampToValueAtTime(42, now + 0.085);

    const popGain = this.ctx.createGain();
    popGain.gain.setValueAtTime(amp * 0.2, now);
    popGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

    popOsc.connect(popGain);
    popGain.connect(this.compressor);
    popOsc.start(now);
    popOsc.stop(now + 0.1);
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
    shiftPop = 0,
  ): void {
    if (!this.ctx || !this.unlocked || !this.engineGain || !this.oscFire) return;

    if (paused) {
      this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.06);
      this.airboxGain?.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      this.windGain?.gain.setTargetAtTime(0, this.ctx.currentTime, 0.06);
      this.skidGain?.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
      return;
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }

    const now = this.ctx.currentTime;

    // Trigger crisp quickshifter bark & brief ignition cut on real gear shifts
    if (gear !== this.lastGear && gear > 0 && Math.abs(speedMs) > 4.5) {
      const isUpshift = gear > this.lastGear;
      this.shiftCutTimer = isUpshift ? 0.105 : 0.085;
      this.playExhaustPop(isUpshift ? 0.85 : 0.62);
    }
    this.lastGear = gear;

    if (shiftPop > 0.72 && this.shiftCutTimer <= 0.01) {
      this.shiftCutTimer = 0.075;
      this.playExhaustPop(0.75);
    }

    if (this.shiftCutTimer > 0) {
      this.shiftCutTimer = Math.max(0, this.shiftCutTimer - dt);
    }

    // Overrun exhaust burble pops when chopping throttle at mid/high RPM
    this.decelPopCooldown = Math.max(0, this.decelPopCooldown - dt);
    const choppedThrottle = this.lastThrottle > 0.45 && throttle < 0.12 && rpmNormalized > 0.56;
    if (choppedThrottle && this.decelPopCooldown <= 0) {
      this.playExhaustPop(0.45 + rpmNormalized * 0.35);
      this.decelPopCooldown = 0.19 + Math.random() * 0.22;
    } else if (throttle < 0.08 && rpmNormalized > 0.6 && this.decelPopCooldown <= 0 && Math.random() < dt * 2.2) {
      this.playExhaustPop(0.32 + Math.random() * 0.22);
      this.decelPopCooldown = 0.28 + Math.random() * 0.35;
    }
    this.lastThrottle = throttle;

    // Organic idle pulse lope (makes parked motorcycle feel genuinely alive!)
    this.jitterPhase += dt * (rpmNormalized < 0.22 ? 15.5 : 4.2);
    const idleLope = rpmNormalized < 0.22 ? Math.sin(this.jitterPhase) * 1.9 : Math.sin(this.jitterPhase) * 0.7;

    const rpm = Math.max(0.12, Math.min(1.08, rpmNormalized + (boosting ? 0.09 : 0)));
    const cutActive = this.shiftCutTimer > 0;
    const cutPitch = cutActive ? 0.92 : 1.0;

    // Parallel-twin firing frequency (~1,400 RPM idle -> ~13,500 RPM scream)
    const fireHz = (32 + Math.pow(rpm, 1.06) * 188 + idleLope) * cutPitch;

    this.oscCrank?.frequency.setTargetAtTime(fireHz * 0.5, now, 0.025);
    this.oscFire.frequency.setTargetAtTime(fireHz, now, 0.022);
    this.oscTwin?.frequency.setTargetAtTime(fireHz * 1.503, now, 0.024);
    this.oscHowl?.frequency.setTargetAtTime(fireHz * 2.005, now, 0.024);

    // Sweeping muffler formant filters
    this.bodyFilter?.frequency.setTargetAtTime(140 + rpm * 240, now, 0.035);
    this.raspFilter?.frequency.setTargetAtTime(
      360 + rpm * 980 + throttle * 260 + (boosting ? 280 : 0),
      now,
      0.03,
    );

    this.subGain?.gain.setTargetAtTime(0.68 - rpm * 0.24, now, 0.04);
    this.howlGain?.gain.setTargetAtTime(0.04 + rpm * rpm * 0.24 + (boosting ? 0.08 : 0), now, 0.04);

    // Brief ignition-cut volume duck during quickshifter change
    const cutGainMul = cutActive ? 0.28 : 1.0;
    const engLevel = (0.14 + throttle * 0.14 + rpm * 0.08 + (boosting ? 0.06 : 0)) * cutGainMul;
    this.engineGain.gain.setTargetAtTime(engLevel, now, cutActive ? 0.012 : 0.035);

    // Airbox induction suck under acceleration
    this.airboxFilter?.frequency.setTargetAtTime(280 + rpm * 1050, now, 0.04);
    this.airboxGain?.gain.setTargetAtTime(
      (0.02 + throttle * (0.09 + rpm * 0.08)) * cutGainMul,
      now,
      0.04,
    );

    // Wind rush scaling above ~40 km/h
    const absSpeed = Math.abs(speedMs);
    const windRatio = Math.max(0, Math.min(1, (absSpeed - 11) / 42));
    this.windFilter?.frequency.setTargetAtTime(290 + windRatio * 1080, now, 0.06);
    this.windGain?.gain.setTargetAtTime(windRatio * windRatio * 0.14, now, 0.06);

    // Tire skid noise during drift / hard lock
    const skid = Math.max(0, Math.min(1, skidIntensity));
    this.skidFilter?.frequency.setTargetAtTime(1120 + skid * 620, now, 0.03);
    this.skidGain?.gain.setTargetAtTime(skid * 0.15, now, 0.025);
  }

  public playImpact(strength = 0.7): void {
    if (!this.ctx || !this.compressor || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const amp = Math.max(0.15, Math.min(1, strength));

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(260 + amp * 340, now);
    filter.frequency.exponentialRampToValueAtTime(60, now + 0.18);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(amp * 0.38, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.compressor);
    src.start(now);
    src.stop(now + 0.23);
  }

  public dispose(): void {
    try {
      this.oscCrank?.stop();
      this.oscFire?.stop();
      this.oscTwin?.stop();
      this.oscHowl?.stop();
      void this.ctx?.close();
    } catch {
      // Safe cleanup
    }
    this.ctx = null;
    this.masterGain = null;
    this.compressor = null;
    this.unlocked = false;
  }
}
