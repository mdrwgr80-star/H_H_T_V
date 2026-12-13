import { EngineSoundProfile } from '../types/game';

export class ProceduralAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private screechGain: GainNode | null = null;
  private screechFilter: BiquadFilterNode | null = null;
  private enabled = true;
  private initialized = false;

  public init(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.enabled ? 0.42 : 0;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Engine harmonic synth
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc2.type = 'triangle';

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 260;
      filter.Q.value = 3.5;

      const engGain = ctx.createGain();
      engGain.gain.value = 0;

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(engGain);
      engGain.connect(master);

      osc1.start();
      osc2.start();

      this.engineOsc1 = osc1;
      this.engineOsc2 = osc2;
      this.engineFilter = filter;
      this.engineGain = engGain;

      // Tire screech noise generator
      const bufferSize = ctx.sampleRate * 2;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        output[i] = Math.random() * 2 - 1;
      }

      const whiteNoise = ctx.createBufferSource();
      whiteNoise.buffer = noiseBuffer;
      whiteNoise.loop = true;

      const screechFilter = ctx.createBiquadFilter();
      screechFilter.type = 'bandpass';
      screechFilter.frequency.value = 1150;
      screechFilter.Q.value = 5.0;

      const screechGain = ctx.createGain();
      screechGain.gain.value = 0;

      whiteNoise.connect(screechFilter);
      screechFilter.connect(screechGain);
      screechGain.connect(master);
      whiteNoise.start();

      this.screechFilter = screechFilter;
      this.screechGain = screechGain;
      this.initialized = true;
    } catch {
      // Ignore Web Audio restriction errors before user gesture
    }
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(enabled ? 0.42 : 0, this.ctx.currentTime, 0.05);
    }
  }

  public updateEngine(
    active: boolean,
    rpm: number,
    throttle: number,
    slipIntensity: number,
    profile: EngineSoundProfile
  ): void {
    if (!this.initialized || !this.ctx || !this.engineOsc1 || !this.engineOsc2 || !this.engineFilter || !this.engineGain || !this.screechGain || !this.screechFilter) {
      return;
    }
    const now = this.ctx.currentTime;
    if (!active || !this.enabled) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      this.screechGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    let baseMult = 1.0;
    let harmonicRatio = 2.0;
    if (profile === 'inline4_economy') {
      baseMult = 0.78;
      harmonicRatio = 2.0;
    } else if (profile === 'inline4_sport' || profile === 'turbo4') {
      baseMult = 0.92;
      harmonicRatio = 1.5;
    } else if (profile === 'v6_muscle') {
      baseMult = 0.72;
      harmonicRatio = 1.5;
    } else if (profile === 'v8_amg') {
      baseMult = 0.65;
      harmonicRatio = 2.0;
    } else if (profile === 'v10_huracan') {
      baseMult = 1.25;
      harmonicRatio = 1.25;
    } else if (profile === 'v12_lambo') {
      baseMult = 1.42;
      harmonicRatio = 1.5;
    }

    const baseFreq = Math.max(32, (rpm / 60) * baseMult * 1.45);
    this.engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.04);
    this.engineOsc2.frequency.setTargetAtTime(baseFreq * harmonicRatio, now, 0.04);

    const cutoff = 180 + (rpm / 8000) * 1400 + throttle * 450;
    this.engineFilter.frequency.setTargetAtTime(cutoff, now, 0.05);

    const vol = 0.14 + throttle * 0.16 + (rpm / 8500) * 0.1;
    this.engineGain.gain.setTargetAtTime(vol, now, 0.05);

    // Tire screech
    const screechVol = Math.min(0.28, slipIntensity * 0.28);
    this.screechGain.gain.setTargetAtTime(screechVol, now, 0.04);
    this.screechFilter.frequency.setTargetAtTime(950 + slipIntensity * 550, now, 0.05);
  }

  public playHorn(isTruck = false): void {
    this.init();
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    const oscA = this.ctx.createOscillator();
    const oscB = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    oscA.type = isTruck ? 'sawtooth' : 'triangle';
    oscB.type = isTruck ? 'sawtooth' : 'triangle';
    oscA.frequency.value = isTruck ? 185 : 410;
    oscB.frequency.value = isTruck ? 235 : 515;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.28, now + 0.03);
    gain.gain.setValueAtTime(0.28, now + 0.22);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

    oscA.connect(gain);
    oscB.connect(gain);
    gain.connect(this.masterGain);
    oscA.start(now);
    oscB.start(now);
    oscA.stop(now + 0.36);
    oscB.stop(now + 0.36);
  }

  public playImpact(strength = 0.5): void {
    this.init();
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.22);
    gain.gain.setValueAtTime(Math.min(0.45, strength * 0.45), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  public playChime(): void {
    this.init();
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, now + i * 0.06);
      gain.gain.linearRampToValueAtTime(0.18, now + i * 0.06 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.25);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + i * 0.06);
      osc.stop(now + i * 0.06 + 0.26);
    });
  }

  public playShift(hasTurbo = false): void {
    if (!this.ctx || !this.masterGain || !this.enabled || !hasTurbo) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(2400, now);
    osc.frequency.exponentialRampToValueAtTime(900, now + 0.14);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  public dispose(): void {
    try {
      this.engineOsc1?.stop();
      this.engineOsc2?.stop();
      this.ctx?.close();
    } catch {
      // Ignore cleanup errors
    }
    this.initialized = false;
  }
}
