import { AudioSettings, EngineSoundProfile } from '@shared/types';

interface ProfileSynthSpec {
  baseHz: number;
  maxHz: number;
  harmonicRatio: number;
  subRatio: number;
  waveform: OscillatorType;
  subWaveform: OscillatorType;
  filterHz: number;
  drive: number;
}

const ENGINE_PROFILES: Record<EngineSoundProfile, ProfileSynthSpec> = {
  v10_f1: {
    baseHz: 95,
    maxHz: 480,
    harmonicRatio: 2.0,
    subRatio: 1.5,
    waveform: 'sawtooth',
    subWaveform: 'square',
    filterHz: 2400,
    drive: 4.5,
  },
  w16_quad: {
    baseHz: 52,
    maxHz: 230,
    harmonicRatio: 2.5,
    subRatio: 0.5,
    waveform: 'sawtooth',
    subWaveform: 'triangle',
    filterHz: 1100,
    drive: 5.5,
  },
  v12_na: {
    baseHz: 70,
    maxHz: 340,
    harmonicRatio: 1.5,
    subRatio: 2.0,
    waveform: 'sawtooth',
    subWaveform: 'sawtooth',
    filterHz: 1850,
    drive: 4.0,
  },
  v12_tt: {
    baseHz: 62,
    maxHz: 290,
    harmonicRatio: 1.5,
    subRatio: 0.5,
    waveform: 'sawtooth',
    subWaveform: 'triangle',
    filterHz: 1500,
    drive: 4.2,
  },
  v8_tt: {
    baseHz: 46,
    maxHz: 225,
    harmonicRatio: 1.33,
    subRatio: 0.5,
    waveform: 'sawtooth',
    subWaveform: 'square',
    filterHz: 1200,
    drive: 5.0,
  },
  v8_fp: {
    baseHz: 58,
    maxHz: 270,
    harmonicRatio: 1.5,
    subRatio: 0.75,
    waveform: 'sawtooth',
    subWaveform: 'sawtooth',
    filterHz: 1550,
    drive: 4.6,
  },
  v8_sc: {
    baseHz: 40,
    maxHz: 205,
    harmonicRatio: 3.2, // subtle supercharger whine harmonic
    subRatio: 0.5,
    waveform: 'sawtooth',
    subWaveform: 'square',
    filterHz: 1350,
    drive: 6.0,
  },
  flat6: {
    baseHz: 56,
    maxHz: 265,
    harmonicRatio: 1.75,
    subRatio: 0.5,
    waveform: 'sawtooth',
    subWaveform: 'triangle',
    filterHz: 1650,
    drive: 3.8,
  },
  i6_turbo: {
    baseHz: 50,
    maxHz: 245,
    harmonicRatio: 2.0,
    subRatio: 0.5,
    waveform: 'triangle',
    subWaveform: 'sawtooth',
    filterHz: 1400,
    drive: 3.6,
  },
};

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;

  private osc1: OscillatorNode | null = null;
  private osc2: OscillatorNode | null = null;
  private osc3: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;

  private screechGain: GainNode | null = null;
  private nitroGain: GainNode | null = null;
  private musicTimer: number | null = null;
  private musicStep = 0;

  private profile: EngineSoundProfile = 'v8_tt';
  private settings: AudioSettings = {
    masterVolume: 0.75,
    engineVolume: 0.75,
    sfxVolume: 0.8,
    musicVolume: 0.4,
    muted: false,
  };
  private lastGear = 1;
  private initialized = false;

  public init(profile: EngineSoundProfile, settings?: AudioSettings): void {
    this.profile = profile;
    if (settings) this.settings = { ...settings };
    if (this.initialized) {
      this.applyProfile();
      this.applySettings();
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.engineGain = this.ctx.createGain();
    this.sfxGain = this.ctx.createGain();
    this.musicGain = this.ctx.createGain();

    this.engineGain.connect(this.masterGain);
    this.sfxGain.connect(this.masterGain);
    this.musicGain.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    // Engine chain
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.Q.value = 2.8;

    const shaper = this.ctx.createWaveShaper();
    shaper.curve = this.makeDistortionCurve(12);

    this.osc1 = this.ctx.createOscillator();
    this.osc2 = this.ctx.createOscillator();
    this.osc3 = this.ctx.createOscillator();

    const g1 = this.ctx.createGain();
    const g2 = this.ctx.createGain();
    const g3 = this.ctx.createGain();
    g1.gain.value = 0.55;
    g2.gain.value = 0.3;
    g3.gain.value = 0.25;

    this.osc1.connect(g1).connect(shaper);
    this.osc2.connect(g2).connect(shaper);
    this.osc3.connect(g3).connect(shaper);
    shaper.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);

    this.osc1.start();
    this.osc2.start();
    this.osc3.start();

    // Continuous noise buffer for tire screech and nitro
    const noiseBuffer = this.createNoiseBuffer(2.0);

    const screechSrc = this.ctx.createBufferSource();
    screechSrc.buffer = noiseBuffer;
    screechSrc.loop = true;
    const screechFilter = this.ctx.createBiquadFilter();
    screechFilter.type = 'bandpass';
    screechFilter.frequency.value = 1450;
    screechFilter.Q.value = 5.5;
    this.screechGain = this.ctx.createGain();
    this.screechGain.gain.value = 0;
    screechSrc.connect(screechFilter).connect(this.screechGain).connect(this.sfxGain);
    screechSrc.start();

    const nitroSrc = this.ctx.createBufferSource();
    nitroSrc.buffer = noiseBuffer;
    nitroSrc.loop = true;
    const nitroFilter = this.ctx.createBiquadFilter();
    nitroFilter.type = 'bandpass';
    nitroFilter.frequency.value = 520;
    nitroFilter.Q.value = 1.4;
    this.nitroGain = this.ctx.createGain();
    this.nitroGain.gain.value = 0;
    nitroSrc.connect(nitroFilter).connect(this.nitroGain).connect(this.sfxGain);
    nitroSrc.start();

    this.initialized = true;
    this.applyProfile();
    this.applySettings();
    this.startMusicLoop();
  }

  public unlock(): void {
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public updateSettings(settings: AudioSettings): void {
    this.settings = { ...settings };
    this.applySettings();
  }

  public setProfile(profile: EngineSoundProfile): void {
    this.profile = profile;
    this.applyProfile();
  }

  private applyProfile(): void {
    if (!this.osc1 || !this.osc2 || !this.osc3) return;
    const spec = ENGINE_PROFILES[this.profile];
    this.osc1.type = spec.waveform;
    this.osc2.type = spec.subWaveform;
    this.osc3.type = 'sine';
  }

  private applySettings(): void {
    if (!this.ctx || !this.masterGain || !this.engineGain || !this.sfxGain || !this.musicGain) return;
    const now = this.ctx.currentTime;
    const master = this.settings.muted ? 0 : this.settings.masterVolume;
    this.masterGain.gain.setTargetAtTime(master, now, 0.04);
    this.engineGain.gain.setTargetAtTime(this.settings.engineVolume * 0.24, now, 0.04);
    this.sfxGain.gain.setTargetAtTime(this.settings.sfxVolume * 0.4, now, 0.04);
    this.musicGain.gain.setTargetAtTime(this.settings.musicVolume * 0.16, now, 0.05);
  }

  public updateTelemetry(params: {
    rpm: number;
    redlineRpm: number;
    throttle: number;
    gear: number;
    slipRatio: number;
    nitroActive: boolean;
    paused: boolean;
  }): void {
    if (!this.ctx || !this.initialized) return;
    const now = this.ctx.currentTime;

    if (params.paused) {
      this.engineGain?.gain.setTargetAtTime(0.01, now, 0.05);
      this.screechGain?.gain.setTargetAtTime(0, now, 0.04);
      this.nitroGain?.gain.setTargetAtTime(0, now, 0.04);
      return;
    }

    this.engineGain?.gain.setTargetAtTime(
      this.settings.engineVolume * (0.14 + params.throttle * 0.14),
      now,
      0.04
    );

    const spec = ENGINE_PROFILES[this.profile];
    const rpmNorm = Math.max(0, Math.min(1.05, params.rpm / params.redlineRpm));
    const freq = spec.baseHz + (spec.maxHz - spec.baseHz) * rpmNorm;

    this.osc1?.frequency.setTargetAtTime(freq, now, 0.02);
    this.osc2?.frequency.setTargetAtTime(freq * spec.subRatio, now, 0.02);
    this.osc3?.frequency.setTargetAtTime(freq * spec.harmonicRatio, now, 0.02);

    if (this.engineFilter) {
      const cutoff = 350 + spec.filterHz * (0.35 + rpmNorm * 0.75) + params.throttle * 400;
      this.engineFilter.frequency.setTargetAtTime(cutoff, now, 0.03);
    }

    // Gear shift crackle pop
    if (params.gear !== this.lastGear && params.gear > 0 && this.lastGear > 0) {
      this.playShiftPop();
    }
    this.lastGear = params.gear;

    // Tire screech
    const screech = Math.max(0, Math.min(1, params.slipRatio));
    this.screechGain?.gain.setTargetAtTime(screech * 0.45, now, 0.04);

    // Nitro jet
    this.nitroGain?.gain.setTargetAtTime(params.nitroActive ? 0.55 : 0, now, 0.05);
  }

  public playShiftPop(): void {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(170, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.09);
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(g).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playCollision(intensity = 0.7): void {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const clamped = Math.max(0.2, Math.min(1, intensity));

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140 * clamped + 45, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.24);
    g.gain.setValueAtTime(0.5 * clamped, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(g).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  public playCountdownBeep(isGo: boolean): void {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isGo ? 880 : 440, now);
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (isGo ? 0.45 : 0.22));
    osc.connect(g).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + (isGo ? 0.48 : 0.24));
  }

  public playFinishStinger(victory: boolean): void {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const notes = victory ? [523.25, 659.25, 783.99, 1046.5] : [392, 349.23, 311.13, 261.63];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const start = this.ctx.currentTime + idx * 0.12;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = victory ? 'triangle' : 'sawtooth';
      osc.frequency.setValueAtTime(freq, start);
      g.gain.setValueAtTime(0.24, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.35);
      osc.connect(g).connect(this.sfxGain);
      osc.start(start);
      osc.stop(start + 0.36);
    });
  }

  private startMusicLoop(): void {
    if (this.musicTimer !== null) return;
    const bassNotes = [55, 55, 65.41, 73.42, 55, 55, 82.41, 73.42];
    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || !this.musicGain || this.settings.muted || this.settings.musicVolume <= 0.01) {
        return;
      }
      if (this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const note = bassNotes[this.musicStep % bassNotes.length];
      this.musicStep++;

      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(note, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(420, now);
      filter.frequency.exponentialRampToValueAtTime(140, now + 0.18);
      g.gain.setValueAtTime(0.22, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

      osc.connect(filter).connect(g).connect(this.musicGain);
      osc.start(now);
      osc.stop(now + 0.21);
    }, 240);
  }

  private createNoiseBuffer(seconds: number): AudioBuffer {
    const ctx = this.ctx!;
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private makeDistortionCurve(amount: number): Float32Array<ArrayBuffer> {
    const samples = 256;
    const curve = new Float32Array(samples);
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = ((3 + amount) * x * 20 * (Math.PI / 180)) / (Math.PI + amount * Math.abs(x));
    }
    return curve;
  }

  public dispose(): void {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    try {
      this.osc1?.stop();
      this.osc2?.stop();
      this.osc3?.stop();
      void this.ctx?.close();
    } catch {
      // Ignore cleanup errors
    }
    this.initialized = false;
    this.ctx = null;
  }
}
