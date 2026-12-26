import { EngineSoundProfile } from './types';

export class MotoAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engOsc1: OscillatorNode | null = null;
  private engOsc2: OscillatorNode | null = null;
  private engSub: OscillatorNode | null = null;
  private whineOsc: OscillatorNode | null = null;
  private engFilter: BiquadFilterNode | null = null;
  private engGain: GainNode | null = null;
  private whineGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private initialized = false;
  private enabled = true;
  private volume = 0.7;
  private activeProfile: EngineSoundProfile = 'single';

  public unlock(): void {
    if (this.initialized) {
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.enabled ? this.volume * 0.5 : 0;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Engine harmonic stack
      const engFilter = ctx.createBiquadFilter();
      engFilter.type = 'lowpass';
      engFilter.frequency.value = 420;
      engFilter.Q.value = 2.6;

      const engGain = ctx.createGain();
      engGain.gain.value = 0;

      const osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.value = 60;

      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.value = 120;

      const sub = ctx.createOscillator();
      sub.type = 'square';
      sub.frequency.value = 30;

      const subGain = ctx.createGain();
      subGain.gain.value = 0.25;

      // Supercharger whine oscillator
      const whine = ctx.createOscillator();
      whine.type = 'sine';
      whine.frequency.value = 900;
      const whineGain = ctx.createGain();
      whineGain.gain.value = 0;

      osc1.connect(engFilter);
      osc2.connect(engFilter);
      sub.connect(subGain);
      subGain.connect(engFilter);
      engFilter.connect(engGain);
      engGain.connect(master);

      whine.connect(whineGain);
      whineGain.connect(master);

      osc1.start();
      osc2.start();
      sub.start();
      whine.start();

      // Pre-generate white noise buffer for wind, near-miss whoosh, and crash
      const len = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;

      // Continuous wind rush noise
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = buf;
      windSrc.loop = true;

      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 350;
      windFilter.Q.value = 0.7;

      const windGain = ctx.createGain();
      windGain.gain.value = 0;

      windSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(master);
      windSrc.start();

      this.engOsc1 = osc1;
      this.engOsc2 = osc2;
      this.engSub = sub;
      this.whineOsc = whine;
      this.engFilter = engFilter;
      this.engGain = engGain;
      this.whineGain = whineGain;
      this.windGain = windGain;
      this.windFilter = windFilter;
      this.initialized = true;
      this.setProfile(this.activeProfile);
    } catch {
      // Web Audio blocked or unavailable.
    }
  }

  public setSettings(enabled: boolean, volume: number): void {
    this.enabled = enabled;
    this.volume = volume;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(enabled ? volume * 0.5 : 0, this.ctx.currentTime, 0.04);
    }
  }

  public setProfile(profile: EngineSoundProfile): void {
    this.activeProfile = profile;
    if (!this.engOsc1 || !this.engOsc2) return;
    switch (profile) {
      case 'single':
        this.engOsc1.type = 'sawtooth';
        this.engOsc2.type = 'square';
        break;
      case 'twin':
        this.engOsc1.type = 'sawtooth';
        this.engOsc2.type = 'triangle';
        break;
      case 'inline4':
      case 'inline4_track':
      case 'v4':
      case 'supercharged':
        this.engOsc1.type = 'sawtooth';
        this.engOsc2.type = 'sawtooth';
        break;
    }
  }

  public update(active: boolean, rpmRatio: number, speedKmh: number, throttle: number): void {
    if (!this.initialized || !this.ctx || !this.engOsc1 || !this.engOsc2 || !this.engSub || !this.engFilter || !this.engGain || !this.windGain || !this.windFilter || !this.whineOsc || !this.whineGain) {
      return;
    }
    const now = this.ctx.currentTime;
    if (!active || !this.enabled) {
      this.engGain.gain.setTargetAtTime(0, now, 0.08);
      this.whineGain.gain.setTargetAtTime(0, now, 0.08);
      this.windGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    let baseHz = 52;
    let spanHz = 128;
    let ratio2 = 1.5;
    let filterMult = 6.5;

    switch (this.activeProfile) {
      case 'single':
        baseHz = 42;
        spanHz = 95;
        ratio2 = 1.02;
        filterMult = 5.2;
        break;
      case 'twin':
        baseHz = 48;
        spanHz = 122;
        ratio2 = 1.5;
        filterMult = 6.0;
        break;
      case 'inline4':
        baseHz = 76;
        spanHz = 195;
        ratio2 = 2.01;
        filterMult = 7.4;
        break;
      case 'inline4_track':
        baseHz = 84;
        spanHz = 235;
        ratio2 = 1.99;
        filterMult = 8.2;
        break;
      case 'v4':
        baseHz = 72;
        spanHz = 225;
        ratio2 = 1.5;
        filterMult = 8.5;
        break;
      case 'supercharged':
        baseHz = 78;
        spanHz = 240;
        ratio2 = 2.0;
        filterMult = 9.0;
        break;
    }

    const clampedRpm = Math.max(0.08, Math.min(1.08, rpmRatio));
    const freq = baseHz + Math.pow(clampedRpm, 1.15) * spanHz;

    this.engOsc1.frequency.setTargetAtTime(freq, now, 0.035);
    this.engOsc2.frequency.setTargetAtTime(freq * ratio2, now, 0.035);
    this.engSub.frequency.setTargetAtTime(freq * 0.5, now, 0.035);
    this.engFilter.frequency.setTargetAtTime(Math.min(2800, 180 + freq * filterMult * (0.55 + throttle * 0.45)), now, 0.04);

    const engVol = 0.09 + clampedRpm * 0.1 + throttle * 0.08;
    this.engGain.gain.setTargetAtTime(engVol, now, 0.04);

    // Supercharger whine only for hyperbike
    if (this.activeProfile === 'supercharged') {
      const whineHz = 680 + clampedRpm * 2400;
      this.whineOsc.frequency.setTargetAtTime(whineHz, now, 0.04);
      this.whineGain.gain.setTargetAtTime(0.015 + clampedRpm * 0.045 * (0.4 + throttle * 0.6), now, 0.04);
    } else {
      this.whineGain.gain.setTargetAtTime(0, now, 0.05);
    }

    // Wind rush rises smoothly with speed
    const spdNorm = Math.min(1, speedKmh / 360);
    this.windFilter.frequency.setTargetAtTime(220 + spdNorm * 950, now, 0.06);
    this.windGain.gain.setTargetAtTime(spdNorm * spdNorm * 0.24, now, 0.06);
  }

  public playShiftPop(): void {
    if (!this.initialized || !this.ctx || !this.masterGain || !this.enabled || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(620, now);
    filter.frequency.exponentialRampToValueAtTime(110, now + 0.08);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.1);
  }

  public playNearMiss(intensity = 1): void {
    if (!this.initialized || !this.ctx || !this.masterGain || !this.enabled || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.8;
    filter.frequency.setValueAtTime(1400 * intensity, now);
    filter.frequency.exponentialRampToValueAtTime(240, now + 0.28);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.28, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.32);
  }

  public playHorn(): void {
    if (!this.initialized || !this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    for (const hz of [410, 515]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = hz;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 950;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.14, now + 0.02);
      gain.gain.setValueAtTime(0.14, now + 0.22);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.3);
    }
  }

  public playCrash(): void {
    if (!this.initialized || !this.ctx || !this.masterGain || !this.enabled || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    // Impact thud
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.35);
    const oGain = this.ctx.createGain();
    oGain.gain.setValueAtTime(0.55, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(oGain);
    oGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.4);

    // Metallic crunch / skid
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2200, now);
    filter.frequency.exponentialRampToValueAtTime(260, now + 0.65);
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.42, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.68);
    src.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.72);
  }

  public playSuccess(): void {
    if (!this.initialized || !this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((hz, i) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = hz;
      const gain = this.ctx!.createGain();
      const t = now + i * 0.09;
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.18, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.45);
    });
  }

  public playUnlock(): void {
    if (!this.initialized || !this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    const notes = [440, 554.37, 659.25, 880, 1108.73];
    notes.forEach((hz, i) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = hz;
      const gain = this.ctx!.createGain();
      const t = now + i * 0.07;
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.2, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.55);
    });
  }

  public dispose(): void {
    try {
      this.ctx?.close();
    } catch {
      // Ignore close errors.
    }
    this.initialized = false;
  }
}
