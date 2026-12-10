import { AudioSettings } from '../types/game';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;

  // Continuous loop nodes
  private tireGain: GainNode | null = null;
  private tireFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private brakeGain: GainNode | null = null;
  private brakeFilter: BiquadFilterNode | null = null;
  private accelOsc: OscillatorNode | null = null;
  private accelGain: GainNode | null = null;
  private f1Osc1: OscillatorNode | null = null;
  private f1Osc2: OscillatorNode | null = null;
  private f1Filter: BiquadFilterNode | null = null;
  private f1Gain: GainNode | null = null;

  private noiseBuffer: AudioBuffer | null = null;

  private settings: AudioSettings = {
    musicVolume: 0.45,
    sfxVolume: 0.75,
    muted: false,
  };

  private isRacingActive = false;
  private isMenuMusicActive = false;
  private chainAccumulator = 0;
  private pedalAccumulator = 0;

  // Sequencer state
  private musicTimerId: number | null = null;
  private nextNoteTime = 0;
  private currentStep = 0;

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();

      this.musicGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.noiseBuffer = this.createNoiseBuffer(2.0);
      this.initContinuousLoops();
      this.applySettings();
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private createNoiseBuffer(durationSec: number): AudioBuffer {
    const ctx = this.ctx!;
    const length = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      // Soft pink/brownish blend for natural road & wind texture
      lastOut = (lastOut + 0.08 * white) / 1.08;
      data[i] = white * 0.45 + lastOut * 1.4;
    }
    return buffer;
  }

  private initContinuousLoops(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;

    // 1. Tire rolling noise
    const tireSrc = this.ctx.createBufferSource();
    tireSrc.buffer = this.noiseBuffer;
    tireSrc.loop = true;
    this.tireFilter = this.ctx.createBiquadFilter();
    this.tireFilter.type = 'lowpass';
    this.tireFilter.frequency.value = 320;
    this.tireGain = this.ctx.createGain();
    this.tireGain.gain.value = 0;
    tireSrc.connect(this.tireFilter);
    this.tireFilter.connect(this.tireGain);
    this.tireGain.connect(this.sfxGain);
    tireSrc.start();

    // 2. Wind rush noise
    const windSrc = this.ctx.createBufferSource();
    windSrc.buffer = this.noiseBuffer;
    windSrc.loop = true;
    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 450;
    this.windFilter.Q.value = 1.1;
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0;
    windSrc.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.sfxGain);
    windSrc.start();

    // 3. Brake scrub / rim squeal
    const brakeSrc = this.ctx.createBufferSource();
    brakeSrc.buffer = this.noiseBuffer;
    brakeSrc.loop = true;
    this.brakeFilter = this.ctx.createBiquadFilter();
    this.brakeFilter.type = 'bandpass';
    this.brakeFilter.frequency.value = 1850;
    this.brakeFilter.Q.value = 6.0;
    this.brakeGain = this.ctx.createGain();
    this.brakeGain.gain.value = 0;
    brakeSrc.connect(this.brakeFilter);
    this.brakeFilter.connect(this.brakeGain);
    this.brakeGain.connect(this.sfxGain);
    brakeSrc.start();

    // 4. Subtle acceleration drivetrain hum
    this.accelOsc = this.ctx.createOscillator();
    this.accelOsc.type = 'triangle';
    this.accelOsc.frequency.value = 95;
    this.accelGain = this.ctx.createGain();
    this.accelGain.gain.value = 0;
    this.accelOsc.connect(this.accelGain);
    this.accelGain.connect(this.sfxGain);
    this.accelOsc.start();

    // 5. F1 Hybrid V6/V10 engine synth (sawtooth + harmonic sub through warm lowpass)
    this.f1Osc1 = this.ctx.createOscillator();
    this.f1Osc1.type = 'sawtooth';
    this.f1Osc1.frequency.value = 110;
    this.f1Osc2 = this.ctx.createOscillator();
    this.f1Osc2.type = 'triangle';
    this.f1Osc2.frequency.value = 55;
    this.f1Filter = this.ctx.createBiquadFilter();
    this.f1Filter.type = 'lowpass';
    this.f1Filter.frequency.value = 650;
    this.f1Filter.Q.value = 2.4;
    this.f1Gain = this.ctx.createGain();
    this.f1Gain.gain.value = 0;
    this.f1Osc1.connect(this.f1Filter);
    this.f1Osc2.connect(this.f1Filter);
    this.f1Filter.connect(this.f1Gain);
    this.f1Gain.connect(this.sfxGain);
    this.f1Osc1.start();
    this.f1Osc2.start();
  }

  public updateSettings(next: AudioSettings): void {
    this.settings = { ...next };
    this.applySettings();
  }

  public getSettings(): AudioSettings {
    return { ...this.settings };
  }

  private applySettings(): void {
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.settings.muted ? 0 : 1, now, 0.03);
    this.musicGain.gain.setTargetAtTime(this.settings.musicVolume * 0.55, now, 0.04);
    this.sfxGain.gain.setTargetAtTime(this.settings.sfxVolume * 0.85, now, 0.04);
  }

  public setRacingLoopActive(active: boolean): void {
    this.isRacingActive = active;
    if (!active && this.ctx) {
      const now = this.ctx.currentTime;
      this.tireGain?.gain.setTargetAtTime(0, now, 0.08);
      this.windGain?.gain.setTargetAtTime(0, now, 0.08);
      this.brakeGain?.gain.setTargetAtTime(0, now, 0.05);
      this.accelGain?.gain.setTargetAtTime(0, now, 0.08);
      this.f1Gain?.gain.setTargetAtTime(0, now, 0.08);
    }
  }

  public startMusic(): void {
    this.unlock();
    if (!this.ctx || this.musicTimerId !== null) return;
    this.isMenuMusicActive = true;
    this.nextNoteTime = this.ctx.currentTime + 0.05;
    this.musicTimerId = window.setInterval(() => this.scheduleMusicSteps(), 40);
  }

  public stopMusic(): void {
    this.isMenuMusicActive = false;
    if (this.musicTimerId !== null) {
      window.clearInterval(this.musicTimerId);
      this.musicTimerId = null;
    }
  }

  private scheduleMusicSteps(): void {
    if (!this.ctx || !this.musicGain || !this.isMenuMusicActive) return;
    if (this.ctx.state !== 'running') return;

    const tempo = this.isRacingActive ? 134 : 118;
    const stepDuration = 60 / tempo / 4; // 16th note

    // Bass & lead progression (energetic sports broadcast feel in D minor / F major)
    const bassNotes = [73.42, 73.42, 87.31, 87.31, 65.41, 65.41, 82.41, 98.0]; // D2, F2, C2, E2/G2
    const arpNotes = [293.66, 349.23, 440.0, 523.25, 440.0, 349.23, 587.33, 440.0];

    while (this.nextNoteTime < this.ctx.currentTime + 0.14) {
      const step = this.currentStep % 16;
      const bar = Math.floor(this.currentStep / 16) % 4;
      const t = this.nextNoteTime;

      // Kick on 0, 4, 8, 12
      if (step % 4 === 0) {
        this.triggerKick(t, this.isRacingActive ? 0.36 : 0.2);
      }

      // Off-beat hi-hat on 2, 6, 10, 14
      if (step % 4 === 2 || (this.isRacingActive && step % 2 === 1)) {
        this.triggerHat(t, step % 4 === 2 ? 0.08 : 0.035);
      }

      // Driving bass pulse
      if (step % 2 === 0) {
        const freq = bassNotes[(bar * 2 + Math.floor(step / 8)) % bassNotes.length];
        this.triggerBass(t, freq, stepDuration * 1.4, this.isRacingActive ? 0.14 : 0.09);
      }

      // Uplifting sports synth arpeggio during racing
      if (this.isRacingActive && (step % 2 === 0 || step === 7 || step === 15)) {
        const note = arpNotes[(step + bar * 2) % arpNotes.length];
        this.triggerLead(t, note, stepDuration * 1.5, 0.055);
      }

      this.nextNoteTime += stepDuration;
      this.currentStep++;
    }
  }

  private triggerKick(time: number, vol: number): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(125, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.11);
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.14);
    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(time);
    osc.stop(time + 0.15);
  }

  private triggerHat(time: number, vol: number): void {
    if (!this.ctx || !this.musicGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 6500;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.045);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    src.start(time);
    src.stop(time + 0.05);
  }

  private triggerBass(time: number, freq: number, dur: number, vol: number): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(340, time);
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  private triggerLead(time: number, freq: number, dur: number, vol: number): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  public updateRacingAudio(params: {
    dt: number;
    speedMps: number;
    isAccelerating: boolean;
    isBraking: boolean;
    isBoosted: boolean;
    isAirborne?: boolean;
    isF1?: boolean;
    isSpeedboat?: boolean;
    isPaused: boolean;
  }): void {
    if (!this.ctx || !this.isRacingActive || params.isPaused) {
      if (this.ctx && params.isPaused) {
        const now = this.ctx.currentTime;
        this.tireGain?.gain.setTargetAtTime(0, now, 0.05);
        this.windGain?.gain.setTargetAtTime(0, now, 0.05);
        this.brakeGain?.gain.setTargetAtTime(0, now, 0.05);
        this.accelGain?.gain.setTargetAtTime(0, now, 0.05);
        this.f1Gain?.gain.setTargetAtTime(0, now, 0.05);
      }
      return;
    }

    const now = this.ctx.currentTime;
    const isF1 = Boolean(params.isF1);
    const isSpeedboat = Boolean(params.isSpeedboat);
    const speedRatio = Math.min(params.speedMps / (isF1 || isSpeedboat ? 70 : 22), 1.45);
    const airborne = Boolean(params.isAirborne);

    // Tire rolling / hull water-plane noise (silent while airborne)
    if (this.tireGain && this.tireFilter) {
      const surfaceVol = isSpeedboat ? 0.19 : isF1 ? 0.16 : 0.14;
      const surfaceFreq = isSpeedboat ? 480 + speedRatio * 980 : 180 + speedRatio * (isF1 ? 760 : 560);
      this.tireGain.gain.setTargetAtTime(airborne ? 0 : speedRatio * surfaceVol, now, 0.06);
      this.tireFilter.frequency.setTargetAtTime(surfaceFreq, now, 0.06);
    }

    // Wind & ocean spray rush (surges on boost)
    if (this.windGain && this.windFilter) {
      const boostFactor = params.isBoosted ? 1.85 : airborne ? 1.45 : 1.0;
      const windLevel =
        Math.max(0, speedRatio - 0.1) * (isSpeedboat ? 0.24 : isF1 ? 0.22 : 0.18) * boostFactor;
      this.windGain.gain.setTargetAtTime(windLevel, now, 0.08);
      this.windFilter.frequency.setTargetAtTime(
        (isSpeedboat ? 460 : 320) + speedRatio * 740 * boostFactor,
        now,
        0.08
      );
    }

    // Braking / reverse thrust scrub
    if (this.brakeGain && this.brakeFilter) {
      const brakingIntensity =
        !airborne && params.isBraking && params.speedMps > 1.5
          ? Math.min(speedRatio * (isSpeedboat ? 0.12 : 0.14), 0.16)
          : 0;
      this.brakeGain.gain.setTargetAtTime(brakingIntensity, now, 0.03);
      this.brakeFilter.frequency.setTargetAtTime((isSpeedboat ? 950 : 1400) + speedRatio * 900, now, 0.04);
    }

    if (isSpeedboat) {
      // Twin-engine offshore speedboat growl up to 400 km/h (111.12 m/s)
      this.accelGain?.gain.setTargetAtTime(0, now, 0.05);
      if (this.f1Osc1 && this.f1Osc2 && this.f1Filter && this.f1Gain) {
        const speed = Math.max(0, params.speedMps);
        const norm = Math.min(1.15, speed / 100);
        const baseFreq =
          58 + norm * 165 + (params.isBoosted ? 52 : 0) + (params.isAccelerating ? 14 : 0);
        this.f1Osc1.frequency.setTargetAtTime(baseFreq, now, 0.05);
        this.f1Osc2.frequency.setTargetAtTime(baseFreq * 1.498, now, 0.05);
        this.f1Filter.frequency.setTargetAtTime(
          340 + norm * 1120 + (params.isBoosted ? 580 : 0),
          now,
          0.05
        );
        const engineVol =
          (params.isAccelerating || params.isBoosted ? 0.125 : 0.072) *
          (0.6 + Math.min(speedRatio, 1) * 0.45);
        this.f1Gain.gain.setTargetAtTime(engineVol, now, 0.05);
      }
      return;
    }

    if (isF1) {
      // Silence bicycle hum & drive F1 multi-gear engine pitch up to 390 km/h (108.34 m/s)
      this.accelGain?.gain.setTargetAtTime(0, now, 0.05);
      if (this.f1Osc1 && this.f1Osc2 && this.f1Filter && this.f1Gain) {
        const gearSpan = 13.6;
        const speed = Math.max(0, params.speedMps);
        const gearIdx = Math.min(7, Math.floor(speed / gearSpan));
        const gearFrac = (speed - gearIdx * gearSpan) / gearSpan;
        const rpmRatio = Math.min(1.18, 0.36 + gearFrac * 0.64 + gearIdx * 0.04);
        const baseFreq =
          82 + rpmRatio * 245 + (params.isBoosted ? 72 : 0) + (params.isAccelerating ? 18 : 0);
        this.f1Osc1.frequency.setTargetAtTime(baseFreq, now, 0.045);
        this.f1Osc2.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.045);
        this.f1Filter.frequency.setTargetAtTime(
          440 + rpmRatio * 1550 + (params.isBoosted ? 700 : 0),
          now,
          0.05
        );
        const engineVol =
          (params.isAccelerating || params.isBoosted ? 0.115 : 0.068) *
          (0.65 + Math.min(speedRatio, 1) * 0.45);
        this.f1Gain.gain.setTargetAtTime(engineVol, now, 0.05);
      }
      return;
    }

    this.f1Gain?.gain.setTargetAtTime(0, now, 0.05);

    // Acceleration hum (Cycling)
    if (this.accelGain && this.accelOsc) {
      const accelLevel = params.isAccelerating ? (params.isBoosted ? 0.09 : 0.045) : 0;
      this.accelGain.gain.setTargetAtTime(accelLevel, now, 0.06);
      this.accelOsc.frequency.setTargetAtTime(85 + speedRatio * 140 + (params.isBoosted ? 60 : 0), now, 0.06);
    }

    // Bicycle chain & pedaling sounds
    if (params.speedMps > 0.8 && !airborne) {
      if (params.isAccelerating || params.isBoosted) {
        // Chain link drive clicks + rhythmic pedal stroke whoosh
        this.chainAccumulator += params.dt * (4 + speedRatio * 14);
        if (this.chainAccumulator >= 1) {
          this.chainAccumulator = 0;
          this.playChainTick(0.028);
        }
        this.pedalAccumulator += params.dt * (1.2 + speedRatio * 2.2);
        if (this.pedalAccumulator >= 1) {
          this.pedalAccumulator = 0;
          this.playPedalStroke();
        }
      } else {
        // Freewheel ratchet clicking when coasting!
        this.chainAccumulator += params.dt * (6 + speedRatio * 16);
        if (this.chainAccumulator >= 1) {
          this.chainAccumulator = 0;
          this.playChainTick(0.04);
        }
      }
    }
  }

  private playChainTick(volume: number): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(2400 + Math.random() * 500, t);
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.014);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.016);
  }

  private playPedalStroke(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(520, t);
    filter.Q.value = 2.5;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.045, t + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(t);
    src.stop(t + 0.16);
  }

  public playClick(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(680, t);
    osc.frequency.exponentialRampToValueAtTime(420, t + 0.045);
    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.06);
  }

  public playCorrectAnswer(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + idx * 0.065);
      gain.gain.setValueAtTime(0.22, t + idx * 0.065);
      gain.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.065 + 0.25);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(t + idx * 0.065);
      osc.stop(t + idx * 0.065 + 0.27);
    });
  }

  public playTurboBoost(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;

    // Rising turbine sweep
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, t);
    osc.frequency.exponentialRampToValueAtTime(880, t + 0.45);
    gain.gain.setValueAtTime(0.01, t);
    gain.gain.linearRampToValueAtTime(0.22, t + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.75);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(500, t);
    filter.frequency.exponentialRampToValueAtTime(3400, t + 0.45);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.8);

    // Air burst
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const nFilter = this.ctx.createBiquadFilter();
      nFilter.type = 'bandpass';
      nFilter.frequency.setValueAtTime(900, t);
      nFilter.frequency.exponentialRampToValueAtTime(2600, t + 0.5);
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.25, t);
      nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.65);
      src.connect(nFilter);
      nFilter.connect(nGain);
      nGain.connect(this.sfxGain);
      src.start(t);
      src.stop(t + 0.7);
    }
  }

  public playWrongAnswer(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const freqs = [240, 175];
    freqs.forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t + idx * 0.14);
      osc.frequency.linearRampToValueAtTime(freq * 0.82, t + idx * 0.14 + 0.16);
      gain.gain.setValueAtTime(0.18, t + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.14 + 0.22);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(t + idx * 0.14);
      osc.stop(t + idx * 0.14 + 0.24);
    });
  }

  public playFinishCelebration(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;

    // 1. Victory brass-like chord fanfare
    const fanfare = [
      { f: 523.25, start: 0, dur: 0.18 },
      { f: 659.25, start: 0.14, dur: 0.18 },
      { f: 783.99, start: 0.28, dur: 0.18 },
      { f: 1046.5, start: 0.44, dur: 0.85 },
      { f: 783.99, start: 0.44, dur: 0.85 },
      { f: 523.25, start: 0.44, dur: 0.85 },
    ];
    fanfare.forEach((n) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n.f, t + n.start);
      gain.gain.setValueAtTime(0.2, t + n.start);
      gain.gain.exponentialRampToValueAtTime(0.001, t + n.start + n.dur);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(t + n.start);
      osc.stop(t + n.start + n.dur + 0.04);
    });

    // 2. Synthesized crowd cheering & applause roar
    if (this.noiseBuffer) {
      const crowdSrc = this.ctx.createBufferSource();
      crowdSrc.buffer = this.noiseBuffer;
      crowdSrc.loop = true;

      const crowdFilter = this.ctx.createBiquadFilter();
      crowdFilter.type = 'bandpass';
      crowdFilter.frequency.setValueAtTime(1150, t);
      crowdFilter.Q.value = 0.7;

      const crowdGain = this.ctx.createGain();
      crowdGain.gain.setValueAtTime(0.01, t);
      crowdGain.gain.linearRampToValueAtTime(0.32, t + 0.35);
      crowdGain.gain.setValueAtTime(0.3, t + 1.8);
      crowdGain.gain.exponentialRampToValueAtTime(0.001, t + 3.6);

      crowdSrc.connect(crowdFilter);
      crowdFilter.connect(crowdGain);
      crowdGain.connect(this.sfxGain);
      crowdSrc.start(t);
      crowdSrc.stop(t + 3.7);
    }
  }

  public playObstacleHit(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;

    // Impact thud
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(145, t);
    osc.frequency.exponentialRampToValueAtTime(38, t + 0.18);
    gain.gain.setValueAtTime(0.32, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.24);

    // Frame / plastic clatter burst
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(950, t);
      filter.Q.value = 1.5;
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.24, t);
      nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      src.connect(filter);
      filter.connect(nGain);
      nGain.connect(this.sfxGain);
      src.start(t);
      src.stop(t + 0.2);
    }

    // Upward flick launch sweep
    const flickOsc = this.ctx.createOscillator();
    const flickGain = this.ctx.createGain();
    flickOsc.type = 'sine';
    flickOsc.frequency.setValueAtTime(190, t + 0.02);
    flickOsc.frequency.exponentialRampToValueAtTime(720, t + 0.28);
    flickGain.gain.setValueAtTime(0.16, t + 0.02);
    flickGain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
    flickOsc.connect(flickGain);
    flickGain.connect(this.sfxGain);
    flickOsc.start(t + 0.02);
    flickOsc.stop(t + 0.34);
  }

  public playRampJump(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, t);
    osc.frequency.exponentialRampToValueAtTime(520, t + 0.18);
    gain.gain.setValueAtTime(0.14, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.24);
  }

  public playSplash(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1600, t);
    filter.Q.value = 0.9;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(t);
    src.stop(t + 0.18);
  }

  public playCountdownBeep(isF1: boolean, stepIndex: number): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = isF1 ? 'sawtooth' : 'triangle';
    const freq = isF1 ? 490 + stepIndex * 18 : 520;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(isF1 ? 0.14 : 0.18, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);

    if (isF1) {
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1600, t);
      osc.connect(filter);
      filter.connect(gain);
    } else {
      osc.connect(gain);
    }
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.18);
  }

  public playRaceStart(isF1: boolean): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;

    const notes = isF1 ? [440, 587.33, 880] : [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = isF1 ? 'sawtooth' : 'triangle';
      const start = t + idx * 0.085;
      const dur = idx === notes.length - 1 ? 0.34 : 0.11;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(isF1 ? 0.14 : 0.2, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);

      if (isF1) {
        const filter = this.ctx!.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1800, start);
        osc.connect(filter);
        filter.connect(gain);
      } else {
        osc.connect(gain);
      }
      gain.connect(this.sfxGain!);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    });
  }

  public playMeteorWarning(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      const start = t + i * 0.16;
      osc.frequency.setValueAtTime(760, start);
      osc.frequency.exponentialRampToValueAtTime(420, start + 0.12);
      gain.gain.setValueAtTime(0.14, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.14);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1600, start);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(start);
      osc.stop(start + 0.15);
    }
  }

  public playMeteorImpact(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;

    // Deep sub-bass meteor slam
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(130, t);
    osc.frequency.exponentialRampToValueAtTime(32, t + 0.48);
    gain.gain.setValueAtTime(0.38, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.58);

    // Explosive debris roar + backward whoosh
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1900, t);
      filter.frequency.exponentialRampToValueAtTime(220, t + 0.55);
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.34, t);
      nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
      src.connect(filter);
      filter.connect(nGain);
      nGain.connect(this.sfxGain);
      src.start(t);
      src.stop(t + 0.62);
    }
  }

  public playMeteorCancel(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const notes = [587.33, 783.99, 1046.5, 1318.51];
    notes.forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'triangle';
      const start = t + idx * 0.05;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.18, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.28);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(start);
      osc.stop(start + 0.3);
    });
  }

  public playTsunamiWarning(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const start = t + i * 0.24;
      osc.frequency.setValueAtTime(420, start);
      osc.frequency.exponentialRampToValueAtTime(860, start + 0.14);
      osc.frequency.exponentialRampToValueAtTime(520, start + 0.22);
      gain.gain.setValueAtTime(0.16, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.23);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(start);
      osc.stop(start + 0.25);
    }

    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(340, t);
      filter.frequency.linearRampToValueAtTime(780, t + 0.45);
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.04, t);
      nGain.gain.linearRampToValueAtTime(0.24, t + 0.25);
      nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
      src.connect(filter);
      filter.connect(nGain);
      nGain.connect(this.sfxGain);
      src.start(t);
      src.stop(t + 0.58);
    }
  }

  public playTsunamiImpact(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(105, t);
    osc.frequency.exponentialRampToValueAtTime(28, t + 0.55);
    gain.gain.setValueAtTime(0.36, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.62);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.64);

    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1450, t);
      filter.frequency.exponentialRampToValueAtTime(280, t + 0.72);
      filter.Q.value = 0.75;
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.4, t);
      nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.76);
      src.connect(filter);
      filter.connect(nGain);
      nGain.connect(this.sfxGain);
      src.start(t);
      src.stop(t + 0.78);
    }
  }

  public playTsunamiCancel(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'triangle';
      const start = t + idx * 0.05;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.18, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.28);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(start);
      osc.stop(start + 0.3);
    });
  }
}

export const soundEngine = new SoundEngine();
