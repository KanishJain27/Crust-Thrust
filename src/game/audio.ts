/**
 * Procedural Web Audio synthesizer for CRUST CONTROL.
 * Zero external audio files required; unlocks gracefully on first user gesture.
 */
export class GameAudio {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;

  // Continuous jetpack exhaust chain.
  private jetSource: AudioBufferSourceNode | null = null;
  private jetFilter: BiquadFilterNode | null = null;
  private jetGain: GainNode | null = null;

  // Continuous pizza sizzle chain.
  private sizzleSource: AudioBufferSourceNode | null = null;
  private sizzleFilter: BiquadFilterNode | null = null;
  private sizzleGain: GainNode | null = null;

  // Subtle drone hum.
  private droneOsc: OscillatorNode | null = null;
  private droneGain: GainNode | null = null;

  private activeLoops = false;

  constructor(initialMuted = false) {
    this.muted = initialMuted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.silenceLoops();
    }
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
      this.setupLoops();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private setupLoops(): void {
    if (!this.ctx || !this.noiseBuffer || this.activeLoops) return;
    this.activeLoops = true;

    // Jetpack roar: filtered white noise.
    this.jetSource = this.ctx.createBufferSource();
    this.jetSource.buffer = this.noiseBuffer;
    this.jetSource.loop = true;

    this.jetFilter = this.ctx.createBiquadFilter();
    this.jetFilter.type = 'bandpass';
    this.jetFilter.frequency.value = 320;
    this.jetFilter.Q.value = 1.1;

    this.jetGain = this.ctx.createGain();
    this.jetGain.gain.value = 0;

    this.jetSource.connect(this.jetFilter);
    this.jetFilter.connect(this.jetGain);
    this.jetGain.connect(this.ctx.destination);
    this.jetSource.start();

    // Pizza sizzle: highpass crisp noise.
    this.sizzleSource = this.ctx.createBufferSource();
    this.sizzleSource.buffer = this.noiseBuffer;
    this.sizzleSource.loop = true;

    this.sizzleFilter = this.ctx.createBiquadFilter();
    this.sizzleFilter.type = 'highpass';
    this.sizzleFilter.frequency.value = 3400;

    this.sizzleGain = this.ctx.createGain();
    this.sizzleGain.gain.value = 0;

    this.sizzleSource.connect(this.sizzleFilter);
    this.sizzleFilter.connect(this.sizzleGain);
    this.sizzleGain.connect(this.ctx.destination);
    this.sizzleSource.start();

    // Subtle nearby drone pulse.
    this.droneOsc = this.ctx.createOscillator();
    this.droneOsc.type = 'sawtooth';
    this.droneOsc.frequency.value = 108;

    const droneFilter = this.ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 260;

    this.droneGain = this.ctx.createGain();
    this.droneGain.gain.value = 0;

    this.droneOsc.connect(droneFilter);
    droneFilter.connect(this.droneGain);
    this.droneGain.connect(this.ctx.destination);
    this.droneOsc.start();
  }

  public updateContinuous(
    thrustPower: number,
    heatExposure: number,
    nearestDroneDist: number,
    playing: boolean
  ): void {
    if (!this.ctx || !this.jetGain || !this.jetFilter || !this.sizzleGain || !this.droneGain || !this.droneOsc) {
      return;
    }
    const now = this.ctx.currentTime;
    if (this.muted || !playing) {
      this.jetGain.gain.setTargetAtTime(0, now, 0.04);
      this.sizzleGain.gain.setTargetAtTime(0, now, 0.04);
      this.droneGain.gain.setTargetAtTime(0, now, 0.05);
      return;
    }

    const jetTarget = thrustPower > 0.04 ? Math.min(0.2, 0.045 + thrustPower * 0.15) : 0;
    const freqTarget = 220 + thrustPower * 680;
    this.jetGain.gain.setTargetAtTime(jetTarget, now, 0.04);
    this.jetFilter.frequency.setTargetAtTime(freqTarget, now, 0.045);

    const sizzleTarget = heatExposure > 0.08 ? Math.min(0.12, heatExposure * 0.095) : 0;
    this.sizzleGain.gain.setTargetAtTime(sizzleTarget, now, 0.035);

    const droneProx = Math.max(0, 1 - nearestDroneDist / 340);
    this.droneGain.gain.setTargetAtTime(droneProx * droneProx * 0.045, now, 0.08);
    this.droneOsc.frequency.setTargetAtTime(98 + droneProx * 48, now, 0.08);
  }

  public silenceLoops(): void {
    if (!this.ctx || !this.jetGain || !this.sizzleGain || !this.droneGain) return;
    const now = this.ctx.currentTime;
    this.jetGain.gain.setTargetAtTime(0, now, 0.02);
    this.sizzleGain.gain.setTargetAtTime(0, now, 0.02);
    this.droneGain.gain.setTargetAtTime(0, now, 0.02);
  }

  public playIgnition(): void {
    if (this.muted || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    const pitchJitter = 0.94 + Math.random() * 0.12;
    osc.frequency.setValueAtTime(180 * pitchJitter, now);
    osc.frequency.exponentialRampToValueAtTime(55 * pitchJitter, now + 0.12);
    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playPerfectPing(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [587.33, 880];
    notes.forEach((freq, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.06);
      gain.gain.setValueAtTime(0.11, now + i * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.24);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + i * 0.06);
      osc.stop(now + i * 0.06 + 0.25);
    });
  }

  public playBurnWarning(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(740, now);
    osc.frequency.setValueAtTime(580, now + 0.07);
    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public playCollision(heavy = false): void {
    if (this.muted || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const jitter = 0.9 + Math.random() * 0.2;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = heavy ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime((heavy ? 180 : 140) * jitter, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + (heavy ? 0.26 : 0.16));
    gain.gain.setValueAtTime(heavy ? 0.22 : 0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.28 : 0.18));
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.3);

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(heavy ? 1400 : 900, now);
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(heavy ? 0.18 : 0.1, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.ctx.destination);
    noise.start(now);
    noise.stop(now + 0.15);
  }

  public playZap(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.linearRampToValueAtTime(220, now + 0.09);
    osc.frequency.linearRampToValueAtTime(780, now + 0.14);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.24);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  public playLand(soft = true): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(soft ? 120 : 95, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.12);
    gain.gain.setValueAtTime(soft ? 0.11 : 0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playDeliverySuccess(highRank: boolean): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const chord = highRank ? [523.25, 659.25, 783.99, 1046.5] : [440, 554.37, 659.25];
    chord.forEach((freq, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.085;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.44);
    });
  }

  public playGameOver(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [330, 293.66, 246.94, 196];
    notes.forEach((freq, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      const t = now + i * 0.12;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.075, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  public playSeekerTelegraph(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(360, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.34);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.38);
  }

  public playClick(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(280, now + 0.055);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.065);
  }
}
