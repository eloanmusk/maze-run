interface ToneOptions {
  type?: OscillatorType;
  volume?: number;
  slideTo?: number;
  delay?: number;
  attack?: number;
}

/**
 * Small WebAudio synth: no audio files to download. Ambient wind, footsteps,
 * jump/land, landmark chimes and the finish fanfare. Created on the first
 * user gesture to satisfy browser autoplay rules.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private ambience: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private volume = 0.7;

  unlock(): void {
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      const ctx = new Ctor();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(ctx.destination);
      this.noise = this.createNoise(ctx);
      this.startAmbience(ctx);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  setVolume(volume: number): void {
    this.volume = volume;
    if (this.ctx && this.master) this.master.gain.setTargetAtTime(volume, this.ctx.currentTime, 0.05);
  }

  /** Fades the wind in during runs and out in menus. */
  setAmbience(on: boolean): void {
    if (this.ctx && this.ambience)
      this.ambience.gain.setTargetAtTime(on ? 0.05 : 0, this.ctx.currentTime, 0.6);
  }

  footstep(sprinting: boolean): void {
    this.noiseBurst(0.07, sprinting ? 0.13 : 0.08, 900 + Math.random() * 500, 'bandpass');
    this.tone(90 + Math.random() * 20, 0.06, { type: 'sine', volume: sprinting ? 0.08 : 0.05 });
  }

  jump(): void {
    this.noiseBurst(0.18, 0.06, 1800, 'highpass');
  }

  land(): void {
    this.tone(70, 0.12, { type: 'sine', volume: 0.12, slideTo: 45 });
    this.noiseBurst(0.08, 0.08, 600, 'lowpass');
  }

  landmark(): void {
    this.tone(880, 0.5, { type: 'sine', volume: 0.05, attack: 0.02 });
    this.tone(1320, 0.6, { type: 'sine', volume: 0.03, delay: 0.08, attack: 0.02 });
  }

  click(): void {
    this.tone(660, 0.05, { type: 'triangle', volume: 0.05 });
  }

  start(): void {
    this.tone(440, 0.15, { type: 'triangle', volume: 0.08 });
    this.tone(660, 0.22, { type: 'triangle', volume: 0.08, delay: 0.1 });
  }

  finish(): void {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
      this.tone(f, 0.5, { type: 'triangle', volume: 0.1, delay: i * 0.1, attack: 0.01 }),
    );
  }

  private startAmbience(ctx: AudioContext): void {
    if (!this.noise || !this.master) return;
    const source = ctx.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 380;
    // Slow LFO on the filter makes the wind breathe.
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const depth = ctx.createGain();
    depth.gain.value = 160;
    lfo.connect(depth).connect(filter.frequency);
    this.ambience = ctx.createGain();
    this.ambience.gain.value = 0;
    source.connect(filter).connect(this.ambience).connect(this.master);
    source.start();
    lfo.start();
  }

  private tone(frequency: number, duration: number, options: ToneOptions = {}): void {
    const { ctx, master } = this;
    if (!ctx || !master || this.volume <= 0) return;
    const { type = 'sine', volume = 0.1, slideTo, delay = 0, attack = 0.005 } = options;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + duration);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(volume, t0 + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain).connect(master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.05);
  }

  private noiseBurst(duration: number, volume: number, frequency: number, type: BiquadFilterType): void {
    const { ctx, master, noise } = this;
    if (!ctx || !master || !noise || this.volume <= 0) return;
    const t0 = ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    source.connect(filter).connect(gain).connect(master);
    source.start(t0, Math.random() * 0.5);
    source.stop(t0 + duration + 0.02);
  }

  private createNoise(ctx: AudioContext): AudioBuffer {
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }
}
