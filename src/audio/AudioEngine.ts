import { AudioSettings, GameMode } from '../types/game';

interface ChordBar {
  bass: number;
  pad: number[];
  arp: number[];
  lead: number[];
}

const PROGRESSION: ChordBar[] = [
  // Dm9
  {
    bass: 73.42,
    pad: [146.83, 174.61, 220.0, 261.63, 329.63],
    arp: [293.66, 349.23, 440.0, 523.25, 659.25, 523.25, 440.0, 349.23],
    lead: [587.33, 659.25, 523.25, 440.0],
  },
  // Bbmaj7
  {
    bass: 58.27,
    pad: [116.54, 174.61, 220.0, 261.63, 293.66],
    arp: [233.08, 293.66, 349.23, 440.0, 523.25, 440.0, 349.23, 293.66],
    lead: [523.25, 587.33, 440.0, 349.23],
  },
  // Fmaj7
  {
    bass: 87.31,
    pad: [174.61, 220.0, 261.63, 329.63, 392.0],
    arp: [261.63, 329.63, 392.0, 440.0, 523.25, 440.0, 392.0, 329.63],
    lead: [659.25, 587.33, 523.25, 440.0],
  },
  // C6 -> Asus4 flavor
  {
    bass: 65.41,
    pad: [130.81, 196.0, 220.0, 261.63, 329.63],
    arp: [261.63, 329.63, 392.0, 440.0, 587.33, 440.0, 392.0, 329.63],
    lead: [587.33, 523.25, 440.0, 392.0],
  },
  // Gm9
  {
    bass: 98.0,
    pad: [196.0, 233.08, 293.66, 349.23, 440.0],
    arp: [293.66, 349.23, 440.0, 466.16, 587.33, 466.16, 440.0, 349.23],
    lead: [587.33, 698.46, 659.25, 587.33],
  },
  // Bbmaj7 (open voicing)
  {
    bass: 58.27,
    pad: [116.54, 174.61, 233.08, 293.66, 349.23],
    arp: [293.66, 349.23, 440.0, 523.25, 587.33, 523.25, 440.0, 349.23],
    lead: [698.46, 659.25, 587.33, 523.25],
  },
  // F/A
  {
    bass: 55.0,
    pad: [110.0, 174.61, 220.0, 261.63, 392.0],
    arp: [261.63, 349.23, 392.0, 440.0, 523.25, 440.0, 392.0, 349.23],
    lead: [523.25, 587.33, 659.25, 783.99],
  },
  // Asus4 -> A7 lift
  {
    bass: 55.0,
    pad: [110.0, 164.81, 196.0, 277.18, 329.63],
    arp: [220.0, 277.18, 329.63, 392.0, 554.37, 440.0, 329.63, 277.18],
    lead: [659.25, 554.37, 440.0, 523.25],
  },
];

class SoundEngine {
  private ctx: AudioContext | null = null;

  // Mastering chain & buses
  private masterGain: GainNode | null = null;
  private masterLimiter: DynamicsCompressorNode | null = null;
  private masterWarmth: BiquadFilterNode | null = null;
  private masterAir: BiquadFilterNode | null = null;

  private musicGain: GainNode | null = null;
  private musicDuckGain: GainNode | null = null;
  private musicPumpGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;

  // Spatial FX sends (post musicGain / sfxGain so user volume sliders affect wet tails accurately)
  private reverbInput: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbWetGain: GainNode | null = null;

  private delayInputL: GainNode | null = null;
  private delayInputR: GainNode | null = null;

  // Continuous racing & ambient loop nodes
  private tireGain: GainNode | null = null;
  private tireFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private brakeGain: GainNode | null = null;
  private brakeFilter: BiquadFilterNode | null = null;
  private draftGain: GainNode | null = null;
  private draftFilter: BiquadFilterNode | null = null;

  // Ocean ambient bed (for speedboat mode)
  private oceanSurfGain: GainNode | null = null;
  private oceanSurfFilter: BiquadFilterNode | null = null;
  private oceanPhase = 0;

  // Storm rainfall ambient bed (for midnight storm environment)
  private rainLoopGain: GainNode | null = null;
  private rainLoopFilter: BiquadFilterNode | null = null;
  private isStormActive = false;

  // Custom wrong-answer sound state
  private customWrongAudioDataUrl: string | null = null;
  private customWrongBuffer: AudioBuffer | null = null;
  private customWrongDecodeSeq = 0;

  // Cycling acceleration drivetrain hum
  private accelOsc: OscillatorNode | null = null;
  private accelSubOsc: OscillatorNode | null = null;
  private accelGain: GainNode | null = null;

  // Multi-harmonic F1 / Speedboat engine bank
  private engineOsc1: OscillatorNode | null = null; // 1.0x sawtooth fundamental
  private engineOsc2: OscillatorNode | null = null; // 0.5x triangle sub-octave
  private engineOsc3: OscillatorNode | null = null; // 1.5x fifth growl
  private engineOsc4: OscillatorNode | null = null; // 2.0x upper harmonic
  private engineWhineOsc: OscillatorNode | null = null; // MGU-K / hydro-jet turbine whine
  private engineWhineGain: GainNode | null = null;
  private engineDrive: WaveShaperNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;

  // Reusable audio buffers
  private pinkNoiseBuffer: AudioBuffer | null = null;
  private whiteNoiseBuffer: AudioBuffer | null = null;
  private reverbImpulse: AudioBuffer | null = null;

  private settings: AudioSettings = {
    musicVolume: 0.45,
    sfxVolume: 0.75,
    muted: false,
    customWrongAudioDataUrl: null,
    customWrongAudioLabel: null,
  };

  private gameMode: GameMode = 'cycling';
  private isRacingActive = false;
  private isMenuMusicActive = false;
  private chainAccumulator = 0;
  private pedalAccumulator = 0;
  private waveSplashAccumulator = 0;
  private lastGearIdx = 0;
  private gearShiftDipTimer = 0;

  // Sequencer state
  private musicTimerId: number | null = null;
  private nextNoteTime = 0;
  private currentStep = 0;

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      // Mastering chain: Warmth shelf -> Air shelf -> Soft-knee Limiter -> MasterGain -> Destination
      this.masterWarmth = this.ctx.createBiquadFilter();
      this.masterWarmth.type = 'lowshelf';
      this.masterWarmth.frequency.value = 95;
      this.masterWarmth.gain.value = 2.0;

      this.masterAir = this.ctx.createBiquadFilter();
      this.masterAir.type = 'highshelf';
      this.masterAir.frequency.value = 8800;
      this.masterAir.gain.value = 1.4;

      this.masterLimiter = this.ctx.createDynamicsCompressor();
      this.masterLimiter.threshold.value = -7;
      this.masterLimiter.knee.value = 14;
      this.masterLimiter.ratio.value = 6;
      this.masterLimiter.attack.value = 0.004;
      this.masterLimiter.release.value = 0.16;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 1;

      this.masterWarmth.connect(this.masterAir);
      this.masterAir.connect(this.masterLimiter);
      this.masterLimiter.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      // Mix buses
      this.musicPumpGain = this.ctx.createGain();
      this.musicPumpGain.gain.value = 1;
      this.musicDuckGain = this.ctx.createGain();
      this.musicDuckGain.gain.value = 1;
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();

      this.musicPumpGain.connect(this.musicDuckGain);
      this.musicDuckGain.connect(this.musicGain);
      this.musicGain.connect(this.masterWarmth);
      this.sfxGain.connect(this.masterWarmth);

      // Generate procedural buffers
      this.pinkNoiseBuffer = this.createPinkNoiseBuffer(2.5);
      this.whiteNoiseBuffer = this.createWhiteNoiseBuffer(2.0);
      this.reverbImpulse = this.createStereoReverbImpulse(2.1, 2.7);

      this.initSpatialBuses();
      this.initContinuousLoops();
      this.applySettings();

      if (this.customWrongAudioDataUrl && !this.customWrongBuffer) {
        this.decodeCustomWrongAudio(this.customWrongAudioDataUrl);
      }
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private createPinkNoiseBuffer(durationSec: number): AudioBuffer {
    const ctx = this.ctx!;
    const length = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      let b3 = 0;
      let b4 = 0;
      let b5 = 0;
      let b6 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.969 * b2 + white * 0.153852;
        b3 = 0.8665 * b3 + white * 0.3104856;
        b4 = 0.55 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.016898;
        const pink = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
        b6 = white * 0.115926;
        data[i] = Math.max(-1, Math.min(1, pink * 0.11));
      }
    }
    return buffer;
  }

  private createWhiteNoiseBuffer(durationSec: number): AudioBuffer {
    const ctx = this.ctx!;
    const length = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    }
    return buffer;
  }

  private createStereoReverbImpulse(durationSec: number, decay: number): AudioBuffer {
    const ctx = this.ctx!;
    const rate = ctx.sampleRate;
    const length = Math.floor(rate * durationSec);
    const impulse = ctx.createBuffer(2, length, rate);
    const preDelaySamples = Math.floor(rate * 0.012);

    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i++) {
        if (i < preDelaySamples) {
          data[i] = 0;
          continue;
        }
        const n = i - preDelaySamples;
        const t = n / Math.max(1, length - preDelaySamples);
        const env = Math.pow(1 - t, decay) * (1 - Math.exp(-n / (rate * 0.006)));
        const raw = (Math.random() * 2 - 1) * env;
        // High-frequency damping so tail sounds warm and silky
        lp = lp * 0.62 + raw * 0.38;
        data[i] = lp;
      }
    }
    return impulse;
  }

  private createSoftDriveCurve(drive: number): Float32Array<ArrayBuffer> {
    const samples = 512;
    const buffer = new ArrayBuffer(samples * 4);
    const curve = new Float32Array(buffer);
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = Math.tanh(x * drive) / Math.tanh(drive);
    }
    return curve;
  }

  private initSpatialBuses(): void {
    if (!this.ctx || !this.masterWarmth || !this.reverbImpulse) return;

    // 1. Stereo Convolution Reverb Bus
    this.reverbInput = this.ctx.createGain();
    this.reverbInput.gain.value = 1.0;

    this.reverbNode = this.ctx.createConvolver();
    this.reverbNode.buffer = this.reverbImpulse;

    this.reverbWetGain = this.ctx.createGain();
    this.reverbWetGain.gain.value = 0.28;

    this.reverbInput.connect(this.reverbNode);
    this.reverbNode.connect(this.reverbWetGain);
    this.reverbWetGain.connect(this.masterWarmth);

    // 2. Stereo Ping-Pong Delay Bus (for lush Rhodes, arps, chimes & fanfare)
    this.delayInputL = this.ctx.createGain();
    this.delayInputR = this.ctx.createGain();

    const delayL = this.ctx.createDelay(1.0);
    const delayR = this.ctx.createDelay(1.0);
    delayL.delayTime.value = 0.21;
    delayR.delayTime.value = 0.315;

    const fbL = this.ctx.createGain();
    const fbR = this.ctx.createGain();
    fbL.gain.value = 0.28;
    fbR.gain.value = 0.28;

    const dampFilter = this.ctx.createBiquadFilter();
    dampFilter.type = 'lowpass';
    dampFilter.frequency.value = 2600;

    const panL = this.ctx.createStereoPanner();
    const panR = this.ctx.createStereoPanner();
    panL.pan.value = -0.58;
    panR.pan.value = 0.58;

    const delayReturn = this.ctx.createGain();
    delayReturn.gain.value = 0.26;

    this.delayInputL.connect(delayL);
    this.delayInputR.connect(delayR);

    delayL.connect(fbL);
    fbL.connect(delayR);
    delayR.connect(fbR);
    fbR.connect(dampFilter);
    dampFilter.connect(delayL);

    delayL.connect(panL);
    delayR.connect(panR);
    panL.connect(delayReturn);
    panR.connect(delayReturn);
    delayReturn.connect(this.masterWarmth);
    delayReturn.connect(this.reverbInput);
  }

  private initContinuousLoops(): void {
    if (!this.ctx || !this.sfxGain || !this.pinkNoiseBuffer) return;

    // 1. Tire rolling / water hull-planing noise
    const tireSrc = this.ctx.createBufferSource();
    tireSrc.buffer = this.pinkNoiseBuffer;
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

    // 2. Aerodynamic wind rush
    const windSrc = this.ctx.createBufferSource();
    windSrc.buffer = this.pinkNoiseBuffer;
    windSrc.loop = true;
    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 420;
    this.windFilter.Q.value = 0.9;
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0;
    windSrc.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.sfxGain);
    windSrc.start();

    // 3. Brake / reverse thrust scrub
    const brakeSrc = this.ctx.createBufferSource();
    brakeSrc.buffer = this.pinkNoiseBuffer;
    brakeSrc.loop = true;
    this.brakeFilter = this.ctx.createBiquadFilter();
    this.brakeFilter.type = 'bandpass';
    this.brakeFilter.frequency.value = 1750;
    this.brakeFilter.Q.value = 4.2;
    this.brakeGain = this.ctx.createGain();
    this.brakeGain.gain.value = 0;
    brakeSrc.connect(this.brakeFilter);
    this.brakeFilter.connect(this.brakeGain);
    this.brakeGain.connect(this.sfxGain);
    brakeSrc.start();

    // 4. Slipstream / drafting airflow shimmer
    const draftSrc = this.ctx.createBufferSource();
    draftSrc.buffer = this.pinkNoiseBuffer;
    draftSrc.loop = true;
    this.draftFilter = this.ctx.createBiquadFilter();
    this.draftFilter.type = 'bandpass';
    this.draftFilter.frequency.value = 950;
    this.draftFilter.Q.value = 2.6;
    this.draftGain = this.ctx.createGain();
    this.draftGain.gain.value = 0;
    draftSrc.connect(this.draftFilter);
    this.draftFilter.connect(this.draftGain);
    this.draftGain.connect(this.sfxGain);
    draftSrc.start();

    // 5. Ambient ocean wave bed (Speedboat mode)
    const oceanSrc = this.ctx.createBufferSource();
    oceanSrc.buffer = this.pinkNoiseBuffer;
    oceanSrc.loop = true;
    this.oceanSurfFilter = this.ctx.createBiquadFilter();
    this.oceanSurfFilter.type = 'lowpass';
    this.oceanSurfFilter.frequency.value = 420;
    this.oceanSurfFilter.Q.value = 0.65;
    this.oceanSurfGain = this.ctx.createGain();
    this.oceanSurfGain.gain.value = 0;
    oceanSrc.connect(this.oceanSurfFilter);
    this.oceanSurfFilter.connect(this.oceanSurfGain);
    this.oceanSurfGain.connect(this.sfxGain);
    oceanSrc.start();

    // 5b. Ambient steady storm downpour rain bed (Midnight Storm environment)
    const rainSrc = this.ctx.createBufferSource();
    rainSrc.buffer = this.pinkNoiseBuffer;
    rainSrc.loop = true;
    this.rainLoopFilter = this.ctx.createBiquadFilter();
    this.rainLoopFilter.type = 'bandpass';
    this.rainLoopFilter.frequency.value = 1450;
    this.rainLoopFilter.Q.value = 0.55;
    this.rainLoopGain = this.ctx.createGain();
    this.rainLoopGain.gain.value = 0;
    rainSrc.connect(this.rainLoopFilter);
    this.rainLoopFilter.connect(this.rainLoopGain);
    this.rainLoopGain.connect(this.sfxGain);
    rainSrc.start();

    // 6. Cycling drivetrain hum (layered triangle + warm sub)
    this.accelOsc = this.ctx.createOscillator();
    this.accelOsc.type = 'triangle';
    this.accelOsc.frequency.value = 95;
    this.accelSubOsc = this.ctx.createOscillator();
    this.accelSubOsc.type = 'sine';
    this.accelSubOsc.frequency.value = 47.5;
    this.accelGain = this.ctx.createGain();
    this.accelGain.gain.value = 0;
    this.accelOsc.connect(this.accelGain);
    this.accelSubOsc.connect(this.accelGain);
    this.accelGain.connect(this.sfxGain);
    this.accelOsc.start();
    this.accelSubOsc.start();

    // 7. Multi-Harmonic F1 / Speedboat Engine Bank
    this.engineOsc1 = this.ctx.createOscillator();
    this.engineOsc1.type = 'sawtooth';
    this.engineOsc1.frequency.value = 110;

    this.engineOsc2 = this.ctx.createOscillator();
    this.engineOsc2.type = 'triangle';
    this.engineOsc2.frequency.value = 55;

    this.engineOsc3 = this.ctx.createOscillator();
    this.engineOsc3.type = 'sawtooth';
    this.engineOsc3.frequency.value = 165;

    this.engineOsc4 = this.ctx.createOscillator();
    this.engineOsc4.type = 'triangle';
    this.engineOsc4.frequency.value = 220;

    const osc1Mix = this.ctx.createGain();
    osc1Mix.gain.value = 0.48;
    const osc2Mix = this.ctx.createGain();
    osc2Mix.gain.value = 0.44;
    const osc3Mix = this.ctx.createGain();
    osc3Mix.gain.value = 0.24;
    const osc4Mix = this.ctx.createGain();
    osc4Mix.gain.value = 0.16;

    this.engineDrive = this.ctx.createWaveShaper();
    this.engineDrive.curve = this.createSoftDriveCurve(1.85);
    this.engineDrive.oversample = '2x';

    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 720;
    this.engineFilter.Q.value = 2.2;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;

    this.engineOsc1.connect(osc1Mix);
    this.engineOsc2.connect(osc2Mix);
    this.engineOsc3.connect(osc3Mix);
    this.engineOsc4.connect(osc4Mix);

    osc1Mix.connect(this.engineDrive);
    osc2Mix.connect(this.engineDrive);
    osc3Mix.connect(this.engineDrive);
    osc4Mix.connect(this.engineDrive);

    this.engineDrive.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.sfxGain);

    // MGU-K electric / hydro-jet turbine whine
    this.engineWhineOsc = this.ctx.createOscillator();
    this.engineWhineOsc.type = 'sine';
    this.engineWhineOsc.frequency.value = 440;
    this.engineWhineGain = this.ctx.createGain();
    this.engineWhineGain.gain.value = 0;
    this.engineWhineOsc.connect(this.engineWhineGain);
    this.engineWhineGain.connect(this.sfxGain);

    this.engineOsc1.start();
    this.engineOsc2.start();
    this.engineOsc3.start();
    this.engineOsc4.start();
    this.engineWhineOsc.start();
  }

  public setGameMode(mode: GameMode): void {
    this.gameMode = mode;
    if (this.ctx && this.oceanSurfGain && mode !== 'speedboat') {
      this.oceanSurfGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.25);
    }
  }

  public setStormActive(active: boolean): void {
    this.isStormActive = active;
    if (this.ctx && this.rainLoopGain) {
      const target = active ? (this.isRacingActive ? 0.125 : 0.085) : 0;
      this.rainLoopGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.25);
    }
  }

  public updateSettings(next: AudioSettings): void {
    const prevCustomUrl = this.customWrongAudioDataUrl;
    this.settings = { ...next };
    if (next.customWrongAudioDataUrl !== undefined) {
      this.customWrongAudioDataUrl = next.customWrongAudioDataUrl ?? null;
      if (this.customWrongAudioDataUrl !== prevCustomUrl) {
        if (this.customWrongAudioDataUrl) {
          this.decodeCustomWrongAudio(this.customWrongAudioDataUrl);
        } else {
          this.customWrongDecodeSeq++;
          this.customWrongBuffer = null;
        }
      }
    }
    this.applySettings();
  }

  private async decodeCustomWrongAudio(dataUrl: string): Promise<void> {
    const seq = ++this.customWrongDecodeSeq;
    try {
      if (!this.ctx) return;
      const res = await fetch(dataUrl);
      const arr = await res.arrayBuffer();
      const decoded = await this.ctx.decodeAudioData(arr.slice(0));
      if (seq === this.customWrongDecodeSeq) {
        this.customWrongBuffer = decoded;
      }
    } catch {
      if (seq === this.customWrongDecodeSeq) {
        this.customWrongBuffer = null;
      }
    }
  }

  public async encodeCustomAudioBlobToDataUrl(blob: Blob): Promise<string> {
    this.unlock();
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const decodeCtx = this.ctx ?? (AudioCtx ? new AudioCtx() : null);
    if (!decodeCtx) {
      throw new Error('Web Audio is not supported in this browser.');
    }

    const rawBytes = await blob.arrayBuffer();
    const decoded = await decodeCtx.decodeAudioData(rawBytes.slice(0));
    if (!decoded || decoded.length === 0 || decoded.duration < 0.03) {
      throw new Error('The audio clip is empty or too short.');
    }

    // Trim cleanly to max 4.5s and normalize/resample to compact 24kHz 16-bit WAV (~215 KB max)
    const targetRate = 24000;
    const maxDuration = Math.min(4.5, decoded.duration);
    const outSamples = Math.max(1, Math.floor(maxDuration * targetRate));
    const channels = decoded.numberOfChannels;
    const mono = new Float32Array(outSamples);

    let peak = 0.001;
    const ratio = decoded.sampleRate / targetRate;
    for (let i = 0; i < outSamples; i++) {
      const srcPos = Math.min(decoded.length - 1, i * ratio);
      const idx0 = Math.floor(srcPos);
      const idx1 = Math.min(decoded.length - 1, idx0 + 1);
      const frac = srcPos - idx0;
      let sum = 0;
      for (let ch = 0; ch < channels; ch++) {
        const chData = decoded.getChannelData(ch);
        sum += chData[idx0] * (1 - frac) + chData[idx1] * frac;
      }
      const val = sum / channels;
      mono[i] = val;
      const abs = Math.abs(val);
      if (abs > peak) peak = abs;
    }

    // Normalize gently & apply smooth 12ms fade-in + 60ms fade-out
    const gain = Math.min(3.5, 0.92 / peak);
    const fadeInSamples = Math.min(outSamples, Math.floor(targetRate * 0.012));
    const fadeOutSamples = Math.min(outSamples, Math.floor(targetRate * 0.06));
    for (let i = 0; i < outSamples; i++) {
      let s = mono[i] * gain;
      if (i < fadeInSamples) s *= i / fadeInSamples;
      if (i >= outSamples - fadeOutSamples) {
        s *= Math.max(0, (outSamples - 1 - i) / Math.max(1, fadeOutSamples));
      }
      mono[i] = Math.max(-1, Math.min(1, s));
    }

    const wavBuffer = new ArrayBuffer(44 + outSamples * 2);
    const view = new DataView(wavBuffer);
    const writeStr = (offset: number, str: string) => {
      for (let i = 0; i < str.length; i++) {
        view.setUint8(offset + i, str.charCodeAt(i));
      }
    };
    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + outSamples * 2, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true); // PCM chunk size
    view.setUint16(20, 1, true); // PCM format
    view.setUint16(22, 1, true); // Mono
    view.setUint32(24, targetRate, true);
    view.setUint32(28, targetRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, outSamples * 2, true);

    let offset = 44;
    for (let i = 0; i < outSamples; i++) {
      const sample = Math.max(-1, Math.min(1, mono[i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }

    const wavBlob = new Blob([wavBuffer], { type: 'audio/wav' });
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          resolve(reader.result);
        } else {
          reject(new Error('Failed to encode custom audio.'));
        }
      };
      reader.onerror = () => reject(new Error('Failed to read custom audio buffer.'));
      reader.readAsDataURL(wavBlob);
    });
  }

  public getSettings(): AudioSettings {
    return { ...this.settings };
  }

  private applySettings(): void {
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.settings.muted ? 0 : 1, now, 0.03);
    this.musicGain.gain.setTargetAtTime(this.settings.musicVolume * 0.56, now, 0.05);
    this.sfxGain.gain.setTargetAtTime(this.settings.sfxVolume * 0.86, now, 0.04);
  }

  private duckMusic(depth = 0.62, holdSec = 0.45): void {
    if (!this.ctx || !this.musicDuckGain) return;
    const now = this.ctx.currentTime;
    const g = this.musicDuckGain.gain;
    g.cancelScheduledValues(now);
    g.setTargetAtTime(depth, now, 0.025);
    g.setTargetAtTime(1.0, now + holdSec, 0.28);
  }

  private connectWithFx(
    node: AudioNode,
    bus: 'music' | 'musicPump' | 'sfx',
    pan = 0,
    reverbAmt = 0,
    delayAmt = 0
  ): void {
    if (!this.ctx) return;
    const target =
      bus === 'musicPump'
        ? this.musicPumpGain ?? this.musicGain
        : bus === 'music'
          ? this.musicGain
          : this.sfxGain;
    if (!target) return;

    let outputNode: AudioNode = node;
    if (Math.abs(pan) > 0.01 && typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      node.connect(panner);
      outputNode = panner;
    }

    outputNode.connect(target);

    // Send post-bus-scaling amounts using lightweight gain nodes scaled by current music/sfx volume
    const busWeight =
      bus === 'sfx' ? this.settings.sfxVolume * 0.86 : this.settings.musicVolume * 0.56;

    if (reverbAmt > 0 && this.reverbInput && busWeight > 0.001) {
      const rSend = this.ctx.createGain();
      rSend.gain.value = reverbAmt * busWeight;
      outputNode.connect(rSend);
      rSend.connect(this.reverbInput);
    }

    if (delayAmt > 0 && this.delayInputL && this.delayInputR && busWeight > 0.001) {
      const dSend = this.ctx.createGain();
      dSend.gain.value = delayAmt * busWeight;
      outputNode.connect(dSend);
      if (pan >= 0) {
        dSend.connect(this.delayInputL);
      } else {
        dSend.connect(this.delayInputR);
      }
    }
  }

  public setRacingLoopActive(active: boolean): void {
    this.isRacingActive = active;
    if (!active && this.ctx) {
      const now = this.ctx.currentTime;
      this.tireGain?.gain.setTargetAtTime(0, now, 0.08);
      this.windGain?.gain.setTargetAtTime(0, now, 0.08);
      this.brakeGain?.gain.setTargetAtTime(0, now, 0.05);
      this.draftGain?.gain.setTargetAtTime(0, now, 0.08);
      this.oceanSurfGain?.gain.setTargetAtTime(0, now, 0.16);
      this.accelGain?.gain.setTargetAtTime(0, now, 0.08);
      this.engineGain?.gain.setTargetAtTime(0, now, 0.08);
      this.engineWhineGain?.gain.setTargetAtTime(0, now, 0.08);
      this.lastGearIdx = 0;
    }
  }

  public startMusic(): void {
    this.unlock();
    if (!this.ctx || this.musicTimerId !== null) return;
    this.isMenuMusicActive = true;
    this.nextNoteTime = this.ctx.currentTime + 0.05;
    this.musicTimerId = window.setInterval(() => this.scheduleMusicSteps(), 35);
  }

  public stopMusic(): void {
    this.isMenuMusicActive = false;
    if (this.musicTimerId !== null) {
      window.clearInterval(this.musicTimerId);
      this.musicTimerId = null;
    }
  }

  // =========================================================================
  // ADAPTIVE ELECTRONIC-ORCHESTRAL SOUNDTRACK SEQUENCER
  // =========================================================================

  private scheduleMusicSteps(): void {
    if (!this.ctx || !this.musicGain || !this.isMenuMusicActive) return;
    if (this.ctx.state !== 'running') return;

    const tempo = this.isRacingActive ? 128 : 106;
    const stepDuration = 60 / tempo / 4; // 16th note

    // Gently modulate ambient ocean surf & midnight rain even on the menu
    if (!this.isRacingActive && this.oceanSurfGain && this.oceanSurfFilter) {
      this.oceanPhase += 0.035;
      if (this.gameMode === 'speedboat') {
        const swell = 0.5 + 0.5 * Math.sin(this.oceanPhase * 0.45);
        this.oceanSurfGain.gain.setTargetAtTime(0.03 + swell * 0.035, this.ctx.currentTime, 0.25);
        this.oceanSurfFilter.frequency.setTargetAtTime(240 + swell * 320, this.ctx.currentTime, 0.25);
      } else {
        this.oceanSurfGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.25);
      }
    }
    if (this.rainLoopGain && this.rainLoopFilter) {
      const rainTarget = this.isStormActive ? (this.isRacingActive ? 0.125 : 0.085) : 0;
      this.rainLoopGain.gain.setTargetAtTime(rainTarget, this.ctx.currentTime, 0.22);
      if (this.isStormActive) {
        const gust = 0.5 + 0.5 * Math.sin(this.oceanPhase * 0.65);
        this.rainLoopFilter.frequency.setTargetAtTime(1280 + gust * 520, this.ctx.currentTime, 0.25);
      }
    }

    while (this.nextNoteTime < this.ctx.currentTime + 0.16) {
      const step = this.currentStep % 16;
      const bar = Math.floor(this.currentStep / 16) % PROGRESSION.length;
      const chord = PROGRESSION[bar];
      const t = this.nextNoteTime;
      const barDur = stepDuration * 16;

      // 1. Lush warm stereo pad swells at the start of every bar
      if (step === 0) {
        this.triggerWarmPad(t, chord.pad, barDur * 1.02, this.isRacingActive ? 0.085 : 0.1);
      }

      // 2. Velvety electric-piano / Rhodes chord stabs (calm & rich in menu, syncopated in race)
      if (step === 0 || (!this.isRacingActive && step === 6) || (this.isRacingActive && step === 10)) {
        const rhodesVol = this.isRacingActive ? 0.055 : 0.075;
        this.triggerRhodesChord(t, chord.pad.slice(1), stepDuration * (step === 0 ? 5.5 : 4), rhodesVol);
      }

      // 3. Kick + sidechain pump
      if (step % 4 === 0) {
        this.triggerKick(t, this.isRacingActive ? 0.4 : 0.16);
        if (this.isRacingActive && this.musicPumpGain) {
          const pump = this.musicPumpGain.gain;
          pump.setValueAtTime(1.0, t);
          pump.linearRampToValueAtTime(0.62, t + 0.015);
          pump.exponentialRampToValueAtTime(1.0, t + stepDuration * 2.3);
        }
      }

      // 4. Crisp stereo clap / brush snare on beats 2 & 4
      if (step === 4 || step === 12) {
        this.triggerClapSnare(t, this.isRacingActive ? 0.12 : 0.032);
      }

      // 5. Shimmering hats & shaker groove
      if (step % 2 === 0 || this.isRacingActive) {
        const isOffBeat = step % 4 === 2;
        const hatVol = this.isRacingActive
          ? isOffBeat
            ? 0.085
            : step % 2 === 0
              ? 0.035
              : 0.022
          : isOffBeat
            ? 0.03
            : 0.012;
        const pan = (step % 4 === 1 ? -0.35 : step % 4 === 3 ? 0.35 : 0.12);
        this.triggerHat(t, hatVol, isOffBeat && this.isRacingActive, pan);
      }

      // 6. Rolling bassline
      if (this.isRacingActive) {
        // Energetic octave & fifth groove
        if (step % 2 === 0 || step === 15) {
          const oct = step % 4 === 2 || step === 15 ? 2 : 1;
          this.triggerBass(t, chord.bass * oct, stepDuration * 1.45, 0.15, true);
        }
      } else {
        // Deep warm sub pulse on beats 1 & 3
        if (step === 0 || step === 8) {
          this.triggerBass(t, chord.bass, stepDuration * 5.2, 0.095, false);
        }
      }

      // 7. Shimmering stereo arpeggio (racing = crisp 16th energy, menu = gentle sparse bell droplets)
      if (this.isRacingActive) {
        if (step % 2 === 0 || step === 7 || step === 11 || step === 15) {
          const note = chord.arp[step % chord.arp.length];
          const pan = Math.sin(step * 0.8) * 0.45;
          this.triggerPluckArp(t, note, stepDuration * 1.7, 0.068, pan);
        }
        // Soaring emotional lead melody on bar peaks
        if (step === 0 || step === 6 || step === 10 || step === 14) {
          const leadIdx = step === 0 ? 0 : step === 6 ? 1 : step === 10 ? 2 : 3;
          const leadNote = chord.lead[leadIdx % chord.lead.length];
          this.triggerSupersawLead(t, leadNote, stepDuration * 3.4, 0.048);
        }
      } else if (step === 3 || step === 9 || step === 14) {
        const note = chord.arp[(step + bar) % chord.arp.length] * (step === 14 ? 2 : 1);
        const pan = step === 3 ? -0.42 : step === 9 ? 0.42 : 0;
        this.triggerBellNote(t, note, stepDuration * 3.8, 0.036, pan);
      }

      this.nextNoteTime += stepDuration;
      this.currentStep++;
    }
  }

  private triggerWarmPad(time: number, notes: number[], dur: number, vol: number): void {
    if (!this.ctx || !this.musicGain) return;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(520, time);
    filter.frequency.linearRampToValueAtTime(this.isRacingActive ? 1350 : 980, time + dur * 0.45);
    filter.frequency.linearRampToValueAtTime(480, time + dur);
    filter.Q.value = 0.7;

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(vol, time + Math.min(0.45, dur * 0.25));
    env.gain.setValueAtTime(vol * 0.9, time + dur * 0.75);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur + 0.18);

    filter.connect(env);
    this.connectWithFx(env, 'musicPump', 0, 0.42, 0);

    const perVoice = 1 / Math.max(1, notes.length);
    notes.forEach((freq, idx) => {
      const detunes = [-7, 7];
      detunes.forEach((det, dIdx) => {
        const osc = this.ctx!.createOscillator();
        osc.type = idx === 0 ? 'triangle' : 'sawtooth';
        osc.frequency.setValueAtTime(freq, time);
        osc.detune.setValueAtTime(det, time);

        const g = this.ctx!.createGain();
        g.gain.value = perVoice * (dIdx === 0 ? 0.5 : 0.5) * 0.65;
        osc.connect(g);
        g.connect(filter);
        osc.start(time);
        osc.stop(time + dur + 0.22);
      });
    });
  }

  private triggerRhodesChord(time: number, notes: number[], dur: number, vol: number): void {
    if (!this.ctx || !this.musicGain) return;
    const perNote = vol / Math.max(1, notes.length);
    notes.forEach((freq, idx) => {
      const strum = idx * 0.016;
      const t = time + strum;
      const pan = ((idx / Math.max(1, notes.length - 1)) - 0.5) * 0.55;

      // Warm electric-piano tine: pure fundamental + gentle 3x harmonic attack
      const oscFund = this.ctx!.createOscillator();
      oscFund.type = 'sine';
      oscFund.frequency.setValueAtTime(freq, t);

      const oscTine = this.ctx!.createOscillator();
      oscTine.type = 'triangle';
      oscTine.frequency.setValueAtTime(freq * 3, t);

      const gFund = this.ctx!.createGain();
      gFund.gain.setValueAtTime(0.0001, t);
      gFund.gain.linearRampToValueAtTime(perNote, t + 0.012);
      gFund.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      const gTine = this.ctx!.createGain();
      gTine.gain.setValueAtTime(0.0001, t);
      gTine.gain.linearRampToValueAtTime(perNote * 0.22, t + 0.006);
      gTine.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);

      oscFund.connect(gFund);
      oscTine.connect(gTine);
      this.connectWithFx(gFund, 'musicPump', pan, 0.32, 0.22);
      this.connectWithFx(gTine, 'musicPump', pan, 0.25, 0.18);

      oscFund.start(t);
      oscFund.stop(t + dur + 0.05);
      oscTine.start(t);
      oscTine.stop(t + 0.16);
    });
  }

  private triggerKick(time: number, vol: number): void {
    if (!this.ctx || !this.musicGain) return;
    // Sub body
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, time);
    osc.frequency.exponentialRampToValueAtTime(44, time + 0.095);
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0008, time + 0.18);
    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(time);
    osc.stop(time + 0.2);

    // Subtle transient click for punch on laptop/phone speakers
    const click = this.ctx.createOscillator();
    const clickGain = this.ctx.createGain();
    click.type = 'triangle';
    click.frequency.setValueAtTime(950, time);
    click.frequency.exponentialRampToValueAtTime(160, time + 0.018);
    clickGain.gain.setValueAtTime(vol * 0.22, time);
    clickGain.gain.exponentialRampToValueAtTime(0.0008, time + 0.02);
    click.connect(clickGain);
    clickGain.connect(this.musicGain);
    click.start(time);
    click.stop(time + 0.024);
  }

  private triggerClapSnare(time: number, vol: number): void {
    if (!this.ctx || !this.musicGain || !this.whiteNoiseBuffer) return;

    // Noise burst
    const src = this.ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1850, time);
    filter.Q.value = 0.85;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0005, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0005, time + 0.14);

    src.connect(filter);
    filter.connect(gain);
    this.connectWithFx(gain, 'music', 0.06, 0.28, 0);
    src.start(time);
    src.stop(time + 0.16);

    // Snare body thump
    const body = this.ctx.createOscillator();
    const bGain = this.ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(195, time);
    body.frequency.exponentialRampToValueAtTime(115, time + 0.07);
    bGain.gain.setValueAtTime(vol * 0.45, time);
    bGain.gain.exponentialRampToValueAtTime(0.0005, time + 0.085);
    body.connect(bGain);
    bGain.connect(this.musicGain);
    body.start(time);
    body.stop(time + 0.095);
  }

  private triggerHat(time: number, vol: number, open: boolean, pan: number): void {
    if (!this.ctx || !this.musicGain || !this.whiteNoiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = open ? 6200 : 7800;
    const dur = open ? 0.095 : 0.036;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.0005, time + dur);
    src.connect(filter);
    filter.connect(gain);
    this.connectWithFx(gain, 'music', pan, 0.08, 0);
    src.start(time);
    src.stop(time + dur + 0.01);
  }

  private triggerBass(
    time: number,
    freq: number,
    dur: number,
    vol: number,
    punchy: boolean
  ): void {
    if (!this.ctx || !this.musicGain) return;
    // Sub sine + warm filtered sawtooth
    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(freq, time);

    const saw = this.ctx.createOscillator();
    saw.type = 'sawtooth';
    saw.frequency.setValueAtTime(freq, time);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = punchy ? 2.8 : 1.0;
    filter.frequency.setValueAtTime(punchy ? 720 : 280, time);
    filter.frequency.exponentialRampToValueAtTime(punchy ? 220 : 180, time + dur);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0005, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0005, time + dur);

    const subGain = this.ctx.createGain();
    subGain.gain.value = 0.65;
    const sawGain = this.ctx.createGain();
    sawGain.gain.value = punchy ? 0.55 : 0.35;

    sub.connect(subGain);
    saw.connect(sawGain);
    subGain.connect(gain);
    sawGain.connect(filter);
    filter.connect(gain);

    this.connectWithFx(gain, 'musicPump', 0, 0, 0);
    sub.start(time);
    saw.start(time);
    sub.stop(time + dur + 0.03);
    saw.stop(time + dur + 0.03);
  }

  private triggerPluckArp(
    time: number,
    freq: number,
    dur: number,
    vol: number,
    pan: number
  ): void {
    if (!this.ctx || !this.musicGain) return;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    osc1.type = 'triangle';
    osc2.type = 'sawtooth';
    osc1.frequency.setValueAtTime(freq, time);
    osc2.frequency.setValueAtTime(freq, time);
    osc2.detune.setValueAtTime(6, time);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(3400, time);
    filter.frequency.exponentialRampToValueAtTime(750, time + dur);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0005, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0005, time + dur);

    const g1 = this.ctx.createGain();
    g1.gain.value = 0.65;
    const g2 = this.ctx.createGain();
    g2.gain.value = 0.38;

    osc1.connect(g1);
    osc2.connect(g2);
    g1.connect(filter);
    g2.connect(filter);
    filter.connect(gain);

    this.connectWithFx(gain, 'musicPump', pan, 0.24, 0.26);
    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + dur + 0.03);
    osc2.stop(time + dur + 0.03);
  }

  private triggerSupersawLead(time: number, freq: number, dur: number, vol: number): void {
    if (!this.ctx || !this.musicGain) return;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1600, time);
    filter.frequency.linearRampToValueAtTime(2900, time + dur * 0.3);
    filter.frequency.exponentialRampToValueAtTime(950, time + dur);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0005, time);
    env.gain.linearRampToValueAtTime(vol, time + 0.03);
    env.gain.exponentialRampToValueAtTime(0.0005, time + dur);

    filter.connect(env);
    this.connectWithFx(env, 'musicPump', 0.1, 0.35, 0.32);

    [-8, 0, 8].forEach((det) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, time);
      osc.detune.setValueAtTime(det, time);
      const g = this.ctx!.createGain();
      g.gain.value = 0.33;
      osc.connect(g);
      g.connect(filter);
      osc.start(time);
      osc.stop(time + dur + 0.04);
    });
  }

  private triggerBellNote(
    time: number,
    freq: number,
    dur: number,
    vol: number,
    pan: number
  ): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const harm = this.ctx.createOscillator();
    osc.type = 'sine';
    harm.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);
    harm.frequency.setValueAtTime(freq * 2, time);

    const g1 = this.ctx.createGain();
    g1.gain.setValueAtTime(0.0005, time);
    g1.gain.linearRampToValueAtTime(vol, time + 0.01);
    g1.gain.exponentialRampToValueAtTime(0.0005, time + dur);

    const g2 = this.ctx.createGain();
    g2.gain.setValueAtTime(0.0005, time);
    g2.gain.linearRampToValueAtTime(vol * 0.25, time + 0.008);
    g2.gain.exponentialRampToValueAtTime(0.0005, time + dur * 0.45);

    osc.connect(g1);
    harm.connect(g2);
    this.connectWithFx(g1, 'music', pan, 0.42, 0.34);
    this.connectWithFx(g2, 'music', pan, 0.35, 0.25);
    osc.start(time);
    harm.start(time);
    osc.stop(time + dur + 0.04);
    harm.stop(time + dur * 0.5 + 0.04);
  }

  // =========================================================================
  // REAL-TIME VEHICLE, OCEAN, SLIPSTREAM & SURFACE PHYSICS AUDIO
  // =========================================================================

  public updateRacingAudio(params: {
    dt: number;
    speedMps: number;
    isAccelerating: boolean;
    isBraking: boolean;
    isBoosted: boolean;
    isAirborne?: boolean;
    isF1?: boolean;
    isSpeedboat?: boolean;
    isDrafting?: boolean;
    isPaused: boolean;
  }): void {
    if (!this.ctx || !this.isRacingActive || params.isPaused) {
      if (this.ctx && params.isPaused) {
        const now = this.ctx.currentTime;
        this.tireGain?.gain.setTargetAtTime(0, now, 0.05);
        this.windGain?.gain.setTargetAtTime(0, now, 0.05);
        this.brakeGain?.gain.setTargetAtTime(0, now, 0.05);
        this.draftGain?.gain.setTargetAtTime(0, now, 0.05);
        this.oceanSurfGain?.gain.setTargetAtTime(0, now, 0.08);
        this.rainLoopGain?.gain.setTargetAtTime(0, now, 0.08);
        this.accelGain?.gain.setTargetAtTime(0, now, 0.05);
        this.engineGain?.gain.setTargetAtTime(0, now, 0.05);
        this.engineWhineGain?.gain.setTargetAtTime(0, now, 0.05);
      }
      return;
    }

    const now = this.ctx.currentTime;
    const isF1 = Boolean(params.isF1);
    const isSpeedboat = Boolean(params.isSpeedboat);
    const isHighSpeed = isF1 || isSpeedboat;
    const speedRatio = Math.min(params.speedMps / (isHighSpeed ? 72 : 22), 1.65);
    const airborne = Boolean(params.isAirborne);

    // 1. Tire rolling / hull water planing spray (drops when airborne)
    if (this.tireGain && this.tireFilter) {
      this.tireGain.gain.setTargetAtTime(
        airborne ? 0 : speedRatio * (isSpeedboat ? 0.22 : isF1 ? 0.14 : 0.13),
        now,
        0.055
      );
      this.tireFilter.frequency.setTargetAtTime(
        isSpeedboat ? 380 + speedRatio * 1250 : 190 + speedRatio * (isF1 ? 820 : 540),
        now,
        0.06
      );
    }

    // 2. Aerodynamic wind rush (opens dramatically with boost or jump air)
    if (this.windGain && this.windFilter) {
      const boostFactor = params.isBoosted ? 1.85 : airborne ? 1.45 : 1.0;
      const windLevel = Math.max(0, speedRatio - 0.08) * (isHighSpeed ? 0.18 : 0.16) * boostFactor;
      this.windGain.gain.setTargetAtTime(windLevel, now, 0.08);
      this.windFilter.frequency.setTargetAtTime(320 + speedRatio * 760 * boostFactor, now, 0.08);
    }

    // 3. Slipstream / drafting whoosh
    if (this.draftGain && this.draftFilter) {
      const draftVol = params.isDrafting && !airborne ? 0.08 + speedRatio * 0.06 : 0;
      this.draftGain.gain.setTargetAtTime(draftVol, now, 0.09);
      this.draftFilter.frequency.setTargetAtTime(920 + speedRatio * 480, now, 0.09);
    }

    // 4. Braking / reverse wake scrub
    if (this.brakeGain && this.brakeFilter) {
      const brakingIntensity =
        !airborne && params.isBraking && params.speedMps > 1.5
          ? Math.min(speedRatio * 0.13, 0.15)
          : 0;
      this.brakeGain.gain.setTargetAtTime(brakingIntensity, now, 0.03);
      this.brakeFilter.frequency.setTargetAtTime(
        isSpeedboat ? 780 + speedRatio * 520 : 1380 + speedRatio * 880,
        now,
        0.04
      );
    }

    // 5. Speedboat Ocean Surf + Twin Offshore V8 + Hydro-Turbine + Wave Crest Spray
    if (isSpeedboat) {
      this.accelGain?.gain.setTargetAtTime(0, now, 0.05);
      this.oceanPhase += params.dt * (1.2 + speedRatio * 1.4);
      if (this.oceanSurfGain && this.oceanSurfFilter) {
        const swell = 0.5 + 0.5 * Math.sin(this.oceanPhase);
        const surfVol = airborne ? 0.025 : 0.065 + swell * 0.055 + speedRatio * 0.04;
        this.oceanSurfGain.gain.setTargetAtTime(surfVol, now, 0.08);
        this.oceanSurfFilter.frequency.setTargetAtTime(
          280 + swell * 420 + speedRatio * 340,
          now,
          0.08
        );
      }

      if (
        this.engineOsc1 &&
        this.engineOsc2 &&
        this.engineOsc3 &&
        this.engineOsc4 &&
        this.engineWhineOsc &&
        this.engineWhineGain &&
        this.engineFilter &&
        this.engineGain
      ) {
        const rpmRatio = Math.min(1.28, 0.28 + (Math.max(0, params.speedMps) / 111.12) * 0.94);
        const baseFreq =
          54 + rpmRatio * 138 + (params.isBoosted ? 48 : 0) + (params.isAccelerating ? 14 : 0);

        this.engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.05);
        this.engineOsc2.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.05);
        this.engineOsc3.frequency.setTargetAtTime(baseFreq * 1.498, now, 0.05);
        this.engineOsc4.frequency.setTargetAtTime(baseFreq * 2.004, now, 0.05);

        this.engineFilter.frequency.setTargetAtTime(
          320 + rpmRatio * 960 + (params.isBoosted ? 620 : 0),
          now,
          0.05
        );
        const boatVol =
          (params.isAccelerating || params.isBoosted ? 0.13 : 0.07) *
          (0.62 + Math.min(speedRatio, 1) * 0.42);
        this.engineGain.gain.setTargetAtTime(boatVol, now, 0.05);

        // Hydro-jet turbine whine at high speeds / turbo boost
        this.engineWhineOsc.frequency.setTargetAtTime(baseFreq * 4.5, now, 0.05);
        const whineVol =
          params.isBoosted ? 0.042 : Math.max(0, rpmRatio - 0.55) * 0.032;
        this.engineWhineGain.gain.setTargetAtTime(whineVol, now, 0.06);
      }

      // Dynamic crisp wave-crest splashes while skimming waves at high speed
      if (!airborne && params.speedMps > 24) {
        this.waveSplashAccumulator += params.dt * (1.2 + speedRatio * 2.1);
        if (this.waveSplashAccumulator >= 1) {
          this.waveSplashAccumulator = 0;
          this.playWaveCrestSpray(0.038 + Math.min(0.04, speedRatio * 0.025));
        }
      }
      return;
    }

    // Silence ocean surf in land modes
    this.oceanSurfGain?.gain.setTargetAtTime(0, now, 0.12);

    // 6. Formula 1 Multi-Harmonic Hybrid V10 + Gearshift Pops + MGU-K Whine
    if (isF1) {
      this.accelGain?.gain.setTargetAtTime(0, now, 0.05);
      if (
        this.engineOsc1 &&
        this.engineOsc2 &&
        this.engineOsc3 &&
        this.engineOsc4 &&
        this.engineWhineOsc &&
        this.engineWhineGain &&
        this.engineFilter &&
        this.engineGain
      ) {
        const gearSpan = 13.6;
        const speed = Math.max(0, params.speedMps);
        const gearIdx = Math.min(7, Math.floor(speed / gearSpan));

        if (gearIdx !== this.lastGearIdx && speed > 5) {
          const upshift = gearIdx > this.lastGearIdx;
          this.lastGearIdx = gearIdx;
          this.gearShiftDipTimer = 0.055;
          this.playGearShiftPop(upshift);
        } else {
          this.lastGearIdx = gearIdx;
        }

        if (this.gearShiftDipTimer > 0) {
          this.gearShiftDipTimer = Math.max(0, this.gearShiftDipTimer - params.dt);
        }

        const gearFrac = (speed - gearIdx * gearSpan) / gearSpan;
        const rpmRatio = Math.min(1.22, 0.36 + gearFrac * 0.64 + gearIdx * 0.042);
        const baseFreq =
          84 + rpmRatio * 238 + (params.isBoosted ? 65 : 0) + (params.isAccelerating ? 16 : 0);

        this.engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.04);
        this.engineOsc2.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.04);
        this.engineOsc3.frequency.setTargetAtTime(baseFreq * 1.5, now, 0.04);
        this.engineOsc4.frequency.setTargetAtTime(baseFreq * 2.0, now, 0.04);

        this.engineFilter.frequency.setTargetAtTime(
          460 + rpmRatio * 1650 + (params.isBoosted ? 750 : 0),
          now,
          0.045
        );

        const shiftCut = this.gearShiftDipTimer > 0 ? 0.35 : 1.0;
        const engineVol =
          (params.isAccelerating || params.isBoosted ? 0.115 : 0.064) *
          (0.65 + Math.min(speedRatio, 1) * 0.42) *
          shiftCut;
        this.engineGain.gain.setTargetAtTime(engineVol, now, 0.035);

        // High-pitched hybrid MGU-K electric whine
        this.engineWhineOsc.frequency.setTargetAtTime(620 + rpmRatio * 1150, now, 0.05);
        const mgukVol =
          params.isBoosted ? 0.045 : params.isAccelerating ? 0.015 + rpmRatio * 0.016 : 0.008;
        this.engineWhineGain.gain.setTargetAtTime(mgukVol, now, 0.05);
      }
      return;
    }

    // 7. Cycling Drivetrain, Freewheel Ratchet & Pedal Cadence
    this.engineGain?.gain.setTargetAtTime(0, now, 0.05);
    this.engineWhineGain?.gain.setTargetAtTime(0, now, 0.05);

    if (this.accelGain && this.accelOsc && this.accelSubOsc) {
      const accelLevel = params.isAccelerating ? (params.isBoosted ? 0.08 : 0.042) : 0;
      this.accelGain.gain.setTargetAtTime(accelLevel, now, 0.06);
      const f = 82 + speedRatio * 135 + (params.isBoosted ? 55 : 0);
      this.accelOsc.frequency.setTargetAtTime(f, now, 0.06);
      this.accelSubOsc.frequency.setTargetAtTime(f * 0.5, now, 0.06);
    }

    if (params.speedMps > 0.8 && !airborne) {
      if (params.isAccelerating || params.isBoosted) {
        this.chainAccumulator += params.dt * (4.2 + speedRatio * 14);
        if (this.chainAccumulator >= 1) {
          this.chainAccumulator = 0;
          this.playChainTick(0.022, false);
        }
        this.pedalAccumulator += params.dt * (1.2 + speedRatio * 2.2);
        if (this.pedalAccumulator >= 1) {
          this.pedalAccumulator = 0;
          this.playPedalStroke();
        }
      } else {
        // Crisp precision ceramic-hub freewheel ratchet when coasting
        this.chainAccumulator += params.dt * (7 + speedRatio * 18);
        if (this.chainAccumulator >= 1) {
          this.chainAccumulator = 0;
          this.playChainTick(0.036, true);
        }
      }
    }
  }

  private playGearShiftPop(upshift: boolean): void {
    if (!this.ctx || !this.sfxGain || !this.pinkNoiseBuffer) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.pinkNoiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(upshift ? 360 : 520, t);
    filter.Q.value = 1.4;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(upshift ? 0.14 : 0.1, t);
    gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.065);
    src.connect(filter);
    filter.connect(gain);
    this.connectWithFx(gain, 'sfx', 0, 0.18, 0);
    src.start(t);
    src.stop(t + 0.075);
  }

  private playWaveCrestSpray(volume: number): void {
    if (!this.ctx || !this.sfxGain || !this.whiteNoiseBuffer) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1250 + Math.random() * 750, t);
    filter.Q.value = 0.85;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0005, t + 0.18);
    src.connect(filter);
    filter.connect(gain);
    const pan = (Math.random() - 0.5) * 0.7;
    this.connectWithFx(gain, 'sfx', pan, 0.16, 0);
    src.start(t);
    src.stop(t + 0.2);
  }

  private playChainTick(volume: number, isFreewheel: boolean): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = isFreewheel ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime((isFreewheel ? 3200 : 2100) + Math.random() * 450, t);
    osc.frequency.exponentialRampToValueAtTime(1100, t + 0.012);
    filter.type = 'highpass';
    filter.frequency.value = 1400;
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.015);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.018);
  }

  private playPedalStroke(): void {
    if (!this.ctx || !this.sfxGain || !this.pinkNoiseBuffer) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.pinkNoiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(460, t);
    filter.Q.value = 2.1;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.038, t + 0.035);
    gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.14);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(t);
    src.stop(t + 0.16);
  }

  // =========================================================================
  // CINEMATIC & MUSICAL ONE-SHOT SFX
  // =========================================================================

  public playClick(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;

    // Warm tactile crystal-wood studio tap
    const fund = this.ctx.createOscillator();
    const harm = this.ctx.createOscillator();
    const g1 = this.ctx.createGain();
    const g2 = this.ctx.createGain();

    fund.type = 'sine';
    fund.frequency.setValueAtTime(760, t);
    fund.frequency.exponentialRampToValueAtTime(510, t + 0.036);

    harm.type = 'triangle';
    harm.frequency.setValueAtTime(1920, t);
    harm.frequency.exponentialRampToValueAtTime(1180, t + 0.02);

    g1.gain.setValueAtTime(0.001, t);
    g1.gain.linearRampToValueAtTime(0.11, t + 0.004);
    g1.gain.exponentialRampToValueAtTime(0.0008, t + 0.048);

    g2.gain.setValueAtTime(0.055, t);
    g2.gain.exponentialRampToValueAtTime(0.0008, t + 0.022);

    fund.connect(g1);
    harm.connect(g2);
    this.connectWithFx(g1, 'sfx', 0, 0.1, 0);
    g2.connect(this.sfxGain);

    fund.start(t);
    harm.start(t);
    fund.stop(t + 0.055);
    harm.stop(t + 0.028);
  }

  public playCorrectAnswer(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    this.duckMusic(0.7, 0.45);

    // Warm sub confirmation thump
    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(130.81, t);
    subGain.gain.setValueAtTime(0.18, t);
    subGain.gain.exponentialRampToValueAtTime(0.0008, t + 0.34);
    sub.connect(subGain);
    subGain.connect(this.sfxGain);
    sub.start(t);
    sub.stop(t + 0.36);

    // Shimmering Cmaj9 crystal harp arpeggio
    const notes = [523.25, 659.25, 783.99, 987.77, 1174.66];
    notes.forEach((freq, idx) => {
      const start = t + idx * 0.052;
      const pan = ((idx / (notes.length - 1)) - 0.5) * 0.72;

      const osc = this.ctx!.createOscillator();
      const overtone = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      const oGain = this.ctx!.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      overtone.type = 'sine';
      overtone.frequency.setValueAtTime(freq * 2, start);

      gain.gain.setValueAtTime(0.0005, start);
      gain.gain.linearRampToValueAtTime(0.16, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0005, start + 0.42);

      oGain.gain.setValueAtTime(0.0005, start);
      oGain.gain.linearRampToValueAtTime(0.075, start + 0.008);
      oGain.gain.exponentialRampToValueAtTime(0.0005, start + 0.28);

      osc.connect(gain);
      overtone.connect(oGain);
      this.connectWithFx(gain, 'sfx', pan, 0.35, 0.28);
      this.connectWithFx(oGain, 'sfx', pan, 0.42, 0.3);

      osc.start(start);
      overtone.start(start);
      osc.stop(start + 0.45);
      overtone.stop(start + 0.32);
    });
  }

  public playWrongAnswer(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;

    if (this.customWrongBuffer) {
      const dur = Math.min(4.5, this.customWrongBuffer.duration);
      this.duckMusic(0.5, Math.min(dur, 2.2));
      const src = this.ctx.createBufferSource();
      src.buffer = this.customWrongBuffer;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.92, t + 0.015);
      if (dur > 0.12) {
        gain.gain.setValueAtTime(0.92, t + dur - 0.06);
      }
      gain.gain.exponentialRampToValueAtTime(0.0008, t + dur);
      src.connect(gain);
      this.connectWithFx(gain, 'sfx', 0, 0.16, 0);
      src.start(t);
      src.stop(t + dur + 0.04);
      return;
    } else if (this.customWrongAudioDataUrl) {
      this.decodeCustomWrongAudio(this.customWrongAudioDataUrl);
    }

    // Gentle muted low wood-synth double-tone (warm, never harsh buzz)
    const freqs = [246.94, 185.0];
    freqs.forEach((freq, idx) => {
      const start = t + idx * 0.135;
      const osc1 = this.ctx!.createOscillator();
      const osc2 = this.ctx!.createOscillator();
      const filter = this.ctx!.createBiquadFilter();
      const gain = this.ctx!.createGain();

      osc1.type = 'triangle';
      osc2.type = 'sine';
      osc1.frequency.setValueAtTime(freq, start);
      osc1.frequency.exponentialRampToValueAtTime(freq * 0.86, start + 0.16);
      osc2.frequency.setValueAtTime(freq * 0.5, start);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(680, start);

      gain.gain.setValueAtTime(0.0008, start);
      gain.gain.linearRampToValueAtTime(0.17, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.22);

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      this.connectWithFx(gain, 'sfx', 0, 0.18, 0);

      osc1.start(start);
      osc2.start(start);
      osc1.stop(start + 0.25);
      osc2.stop(start + 0.25);
    });
  }

  public playLightningThunder(intensity = 1): void {
    if (!this.ctx || !this.sfxGain || !this.pinkNoiseBuffer) return;
    if (this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const scale = Math.max(0.45, Math.min(1.2, intensity));

    // 1. Sharp sky crack transient
    if (this.whiteNoiseBuffer) {
      const crack = this.ctx.createBufferSource();
      crack.buffer = this.whiteNoiseBuffer;
      const cFilter = this.ctx.createBiquadFilter();
      cFilter.type = 'bandpass';
      cFilter.frequency.setValueAtTime(2400, t);
      cFilter.frequency.exponentialRampToValueAtTime(420, t + 0.28);
      cFilter.Q.value = 0.7;
      const cGain = this.ctx.createGain();
      cGain.gain.setValueAtTime(0.001, t);
      cGain.gain.linearRampToValueAtTime(0.18 * scale, t + 0.01);
      cGain.gain.exponentialRampToValueAtTime(0.0008, t + 0.34);
      crack.connect(cFilter);
      cFilter.connect(cGain);
      this.connectWithFx(cGain, 'sfx', (Math.random() - 0.5) * 0.7, 0.52, 0.12);
      crack.start(t);
      crack.stop(t + 0.36);
    }

    // 2. Deep rolling storm thunder rumble
    const rumble = this.ctx.createBufferSource();
    rumble.buffer = this.pinkNoiseBuffer;
    const rFilter = this.ctx.createBiquadFilter();
    rFilter.type = 'lowpass';
    rFilter.frequency.setValueAtTime(280, t);
    rFilter.frequency.linearRampToValueAtTime(160, t + 0.75);
    rFilter.frequency.exponentialRampToValueAtTime(58, t + 2.35);

    const rGain = this.ctx.createGain();
    rGain.gain.setValueAtTime(0.001, t + 0.04);
    rGain.gain.linearRampToValueAtTime(0.36 * scale, t + 0.18);
    rGain.gain.setValueAtTime(0.24 * scale, t + 0.75);
    rGain.gain.exponentialRampToValueAtTime(0.0008, t + 2.45);

    rumble.connect(rFilter);
    rFilter.connect(rGain);
    this.connectWithFx(rGain, 'sfx', (Math.random() - 0.5) * 0.4, 0.55, 0);
    rumble.start(t);
    rumble.stop(t + 2.5);
  }

  public playTurboBoost(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    this.duckMusic(0.6, 0.65);

    // 1. Deep chest-thumping nitro ignition sub drop
    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(145, t);
    sub.frequency.exponentialRampToValueAtTime(42, t + 0.36);
    subGain.gain.setValueAtTime(0.001, t);
    subGain.gain.linearRampToValueAtTime(0.32, t + 0.02);
    subGain.gain.exponentialRampToValueAtTime(0.0008, t + 0.42);
    sub.connect(subGain);
    subGain.connect(this.sfxGain);
    sub.start(t);
    sub.stop(t + 0.45);

    // 2. Stereo dual-voice rising turbine + shimmering power fifth
    [-0.35, 0.35].forEach((pan, i) => {
      const osc = this.ctx!.createOscillator();
      const filter = this.ctx!.createBiquadFilter();
      const gain = this.ctx!.createGain();

      osc.type = 'sawtooth';
      const mult = i === 0 ? 1 : 1.498;
      osc.frequency.setValueAtTime(160 * mult, t);
      osc.frequency.exponentialRampToValueAtTime(760 * mult, t + 0.48);

      filter.type = 'lowpass';
      filter.Q.value = 2.6;
      filter.frequency.setValueAtTime(520, t);
      filter.frequency.exponentialRampToValueAtTime(3800, t + 0.45);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.14, t + 0.11);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.78);

      osc.connect(filter);
      filter.connect(gain);
      this.connectWithFx(gain, 'sfx', pan, 0.32, 0.18);
      osc.start(t);
      osc.stop(t + 0.82);
    });

    // 3. Sweeping jet air burst
    if (this.whiteNoiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.whiteNoiseBuffer;
      const nFilter = this.ctx.createBiquadFilter();
      nFilter.type = 'bandpass';
      nFilter.Q.value = 1.1;
      nFilter.frequency.setValueAtTime(850, t);
      nFilter.frequency.exponentialRampToValueAtTime(3200, t + 0.48);
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.001, t);
      nGain.gain.linearRampToValueAtTime(0.22, t + 0.08);
      nGain.gain.exponentialRampToValueAtTime(0.0008, t + 0.72);
      src.connect(nFilter);
      nFilter.connect(nGain);
      this.connectWithFx(nGain, 'sfx', 0, 0.25, 0);
      src.start(t);
      src.stop(t + 0.75);
    }
  }

  public playFinishCelebration(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    this.duckMusic(0.32, 2.2);

    // 1. Grand Heroic Brass + Harmonic Fanfare (F major -> C/G -> Fmaj9 triumph)
    const fanfare = [
      { f: 523.25, start: 0, dur: 0.19, pan: -0.25 },
      { f: 659.25, start: 0.13, dur: 0.19, pan: 0.25 },
      { f: 783.99, start: 0.26, dur: 0.22, pan: -0.15 },
      { f: 1046.5, start: 0.44, dur: 1.25, pan: 0 },
      { f: 783.99, start: 0.44, dur: 1.25, pan: -0.45 },
      { f: 659.25, start: 0.44, dur: 1.25, pan: 0.45 },
      { f: 523.25, start: 0.44, dur: 1.25, pan: -0.2 },
      { f: 261.63, start: 0.44, dur: 1.35, pan: 0 },
    ];
    fanfare.forEach((n) => {
      const s = t + n.start;
      const osc1 = this.ctx!.createOscillator();
      const osc2 = this.ctx!.createOscillator();
      const filter = this.ctx!.createBiquadFilter();
      const gain = this.ctx!.createGain();

      osc1.type = 'sawtooth';
      osc2.type = 'triangle';
      osc1.frequency.setValueAtTime(n.f, s);
      osc2.frequency.setValueAtTime(n.f, s);
      osc1.detune.setValueAtTime(5, s);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1400, s);
      filter.frequency.linearRampToValueAtTime(3200, s + 0.12);
      filter.frequency.exponentialRampToValueAtTime(1350, s + n.dur);

      gain.gain.setValueAtTime(0.0005, s);
      gain.gain.linearRampToValueAtTime(0.12, s + 0.025);
      gain.gain.setValueAtTime(0.105, s + n.dur * 0.65);
      gain.gain.exponentialRampToValueAtTime(0.0005, s + n.dur);

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      this.connectWithFx(gain, 'sfx', n.pan, 0.45, 0.24);

      osc1.start(s);
      osc2.start(s);
      osc1.stop(s + n.dur + 0.05);
      osc2.stop(s + n.dur + 0.05);
    });

    // 2. Sparkling celebration harp flourish
    const sparkles = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98, 2093.0];
    sparkles.forEach((freq, idx) => {
      const s = t + 0.46 + idx * 0.048;
      const pan = ((idx / (sparkles.length - 1)) - 0.5) * 0.85;
      const bell = this.ctx!.createOscillator();
      const bGain = this.ctx!.createGain();
      bell.type = 'sine';
      bell.frequency.setValueAtTime(freq, s);
      bGain.gain.setValueAtTime(0.0005, s);
      bGain.gain.linearRampToValueAtTime(0.085, s + 0.008);
      bGain.gain.exponentialRampToValueAtTime(0.0005, s + 0.55);
      bell.connect(bGain);
      this.connectWithFx(bGain, 'sfx', pan, 0.48, 0.34);
      bell.start(s);
      bell.stop(s + 0.58);
    });

    // 3. Wide stereo stadium crowd cheering & applause roar
    if (this.pinkNoiseBuffer) {
      [-0.48, 0.48].forEach((pan, i) => {
        const crowdSrc = this.ctx!.createBufferSource();
        crowdSrc.buffer = this.pinkNoiseBuffer!;
        crowdSrc.loop = true;

        const crowdFilter = this.ctx!.createBiquadFilter();
        crowdFilter.type = 'bandpass';
        crowdFilter.frequency.setValueAtTime(i === 0 ? 1050 : 1280, t);
        crowdFilter.Q.value = 0.65;

        const crowdGain = this.ctx!.createGain();
        crowdGain.gain.setValueAtTime(0.001, t);
        crowdGain.gain.linearRampToValueAtTime(0.22, t + 0.38);
        crowdGain.gain.setValueAtTime(0.2, t + 2.0);
        crowdGain.gain.exponentialRampToValueAtTime(0.0008, t + 3.9);

        crowdSrc.connect(crowdFilter);
        crowdFilter.connect(crowdGain);
        this.connectWithFx(crowdGain, 'sfx', pan, 0.45, 0);
        crowdSrc.start(t);
        crowdSrc.stop(t + 4.0);
      });
    }
  }

  public playObstacleHit(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    this.duckMusic(0.55, 0.4);

    // 1. Punchy sub impact
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(155, t);
    osc.frequency.exponentialRampToValueAtTime(36, t + 0.22);
    gain.gain.setValueAtTime(0.36, t);
    gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.25);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.28);

    // 2. Hull / carbon scatter clatter
    if (this.pinkNoiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.pinkNoiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(980, t);
      filter.Q.value = 1.4;
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.26, t);
      nGain.gain.exponentialRampToValueAtTime(0.0008, t + 0.2);
      src.connect(filter);
      filter.connect(nGain);
      this.connectWithFx(nGain, 'sfx', 0, 0.22, 0);
      src.start(t);
      src.stop(t + 0.22);
    }

    // 3. Kinetic knockback sweep
    const flickOsc = this.ctx.createOscillator();
    const flickGain = this.ctx.createGain();
    flickOsc.type = 'sine';
    flickOsc.frequency.setValueAtTime(210, t + 0.015);
    flickOsc.frequency.exponentialRampToValueAtTime(640, t + 0.26);
    flickGain.gain.setValueAtTime(0.14, t + 0.015);
    flickGain.gain.exponentialRampToValueAtTime(0.0008, t + 0.29);
    flickOsc.connect(flickGain);
    this.connectWithFx(flickGain, 'sfx', 0, 0.16, 0);
    flickOsc.start(t + 0.015);
    flickOsc.stop(t + 0.31);
  }

  public playRampJump(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;

    // Clean spring lift + upward wind lift
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(210, t);
    osc.frequency.exponentialRampToValueAtTime(580, t + 0.19);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.13, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.23);
    osc.connect(gain);
    this.connectWithFx(gain, 'sfx', 0, 0.22, 0);
    osc.start(t);
    osc.stop(t + 0.25);

    if (this.whiteNoiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.whiteNoiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(650, t);
      filter.frequency.exponentialRampToValueAtTime(2100, t + 0.2);
      filter.Q.value = 1.6;
      const wGain = this.ctx.createGain();
      wGain.gain.setValueAtTime(0.001, t);
      wGain.gain.linearRampToValueAtTime(0.09, t + 0.04);
      wGain.gain.exponentialRampToValueAtTime(0.0008, t + 0.22);
      src.connect(filter);
      filter.connect(wGain);
      this.connectWithFx(wGain, 'sfx', 0, 0.18, 0);
      src.start(t);
      src.stop(t + 0.24);
    }
  }

  public playSplash(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || !this.whiteNoiseBuffer) return;
    const t = this.ctx.currentTime;

    // 1. Deep hull slap
    const thump = this.ctx.createOscillator();
    const tGain = this.ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(115, t);
    thump.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    tGain.gain.setValueAtTime(0.22, t);
    tGain.gain.exponentialRampToValueAtTime(0.0008, t + 0.14);
    thump.connect(tGain);
    tGain.connect(this.sfxGain);
    thump.start(t);
    thump.stop(t + 0.16);

    // 2. Stereo ocean spray burst
    [-0.38, 0.38].forEach((pan, i) => {
      const src = this.ctx!.createBufferSource();
      src.buffer = this.whiteNoiseBuffer!;
      const filter = this.ctx!.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(i === 0 ? 1350 : 2100, t);
      filter.frequency.exponentialRampToValueAtTime(680, t + 0.28);
      filter.Q.value = 0.85;
      const gain = this.ctx!.createGain();
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.28);
      src.connect(filter);
      filter.connect(gain);
      this.connectWithFx(gain, 'sfx', pan, 0.24, 0);
      src.start(t);
      src.stop(t + 0.3);
    });
  }

  public playCountdownBeep(isF1: boolean, stepIndex: number): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    this.duckMusic(0.68, 0.22);

    const baseFreq = isF1 ? 493.88 + stepIndex * 22 : 523.25 + stepIndex * 14;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc1.type = isF1 ? 'sawtooth' : 'triangle';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(baseFreq, t);
    osc2.frequency.setValueAtTime(baseFreq * 2, t);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(isF1 ? 2100 : 2800, t);

    const g2 = this.ctx.createGain();
    g2.gain.value = 0.22;

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(isF1 ? 0.14 : 0.16, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.18);

    osc1.connect(filter);
    osc2.connect(g2);
    g2.connect(filter);
    filter.connect(gain);
    this.connectWithFx(gain, 'sfx', 0, 0.28, 0.12);

    osc1.start(t);
    osc2.start(t);
    osc1.stop(t + 0.2);
    osc2.stop(t + 0.2);
  }

  public playRaceStart(isF1: boolean): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    this.duckMusic(0.55, 0.55);

    const chord = isF1 ? [440, 554.37, 659.25, 880] : [523.25, 659.25, 783.99, 1046.5];
    chord.forEach((freq, idx) => {
      const pan = ((idx / (chord.length - 1)) - 0.5) * 0.55;
      const osc = this.ctx!.createOscillator();
      const filter = this.ctx!.createBiquadFilter();
      const gain = this.ctx!.createGain();

      osc.type = isF1 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freq, t);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2600, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(isF1 ? 0.11 : 0.13, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.48);

      osc.connect(filter);
      filter.connect(gain);
      this.connectWithFx(gain, 'sfx', pan, 0.35, 0.2);
      osc.start(t);
      osc.stop(t + 0.52);
    });
  }

  public playMeteorWarning(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    this.duckMusic(0.62, 0.55);

    for (let i = 0; i < 3; i++) {
      const start = t + i * 0.16;
      const osc = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc.type = 'sawtooth';
      osc2.type = 'triangle';
      osc.frequency.setValueAtTime(780, start);
      osc.frequency.exponentialRampToValueAtTime(420, start + 0.12);
      osc2.frequency.setValueAtTime(390, start);
      osc2.frequency.exponentialRampToValueAtTime(210, start + 0.12);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1750, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.11, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.145);

      osc.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      this.connectWithFx(gain, 'sfx', i % 2 === 0 ? -0.25 : 0.25, 0.28, 0.18);

      osc.start(start);
      osc2.start(start);
      osc.stop(start + 0.16);
      osc2.stop(start + 0.16);
    }
  }

  public playMeteorImpact(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    this.duckMusic(0.45, 0.75);

    // Massive cinematic sub slam
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(135, t);
    osc.frequency.exponentialRampToValueAtTime(30, t + 0.52);
    gain.gain.setValueAtTime(0.42, t);
    gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.6);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.64);

    if (this.pinkNoiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.pinkNoiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2200, t);
      filter.frequency.exponentialRampToValueAtTime(200, t + 0.58);
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.32, t);
      nGain.gain.exponentialRampToValueAtTime(0.0008, t + 0.64);
      src.connect(filter);
      filter.connect(nGain);
      this.connectWithFx(nGain, 'sfx', 0, 0.34, 0);
      src.start(t);
      src.stop(t + 0.68);
    }
  }

  public playMeteorCancel(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;

    // Radiant protective Lydian shield deflection chime
    const notes = [587.33, 783.99, 1046.5, 1318.51, 1567.98];
    notes.forEach((freq, idx) => {
      const start = t + idx * 0.045;
      const pan = ((idx / (notes.length - 1)) - 0.5) * 0.7;
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0005, start);
      gain.gain.linearRampToValueAtTime(0.15, start + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0005, start + 0.34);
      osc.connect(gain);
      this.connectWithFx(gain, 'sfx', pan, 0.4, 0.28);
      osc.start(start);
      osc.stop(start + 0.36);
    });
  }

  public playTsunamiWarning(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    this.duckMusic(0.58, 0.6);

    // Cinematic deep maritime brass horn chord pulses
    for (let i = 0; i < 2; i++) {
      const start = t + i * 0.26;
      [146.83, 220.0].forEach((freq, vIdx) => {
        const osc = this.ctx!.createOscillator();
        const filter = this.ctx!.createBiquadFilter();
        const gain = this.ctx!.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq * 1.12, start);
        osc.frequency.linearRampToValueAtTime(freq * 0.96, start + 0.22);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(680, start);

        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(vIdx === 0 ? 0.13 : 0.08, start + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.24);

        osc.connect(filter);
        filter.connect(gain);
        this.connectWithFx(gain, 'sfx', vIdx === 0 ? -0.22 : 0.22, 0.38, 0);
        osc.start(start);
        osc.stop(start + 0.26);
      });
    }
  }

  public playTsunamiImpact(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    this.duckMusic(0.45, 0.8);

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(108, t);
    osc.frequency.exponentialRampToValueAtTime(32, t + 0.56);
    gain.gain.setValueAtTime(0.38, t);
    gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.64);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.68);

    if (this.pinkNoiseBuffer) {
      [-0.45, 0.45].forEach((pan, i) => {
        const src = this.ctx!.createBufferSource();
        src.buffer = this.pinkNoiseBuffer!;
        const filter = this.ctx!.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(i === 0 ? 950 : 1450, t);
        filter.frequency.exponentialRampToValueAtTime(340, t + 0.68);
        filter.Q.value = 0.65;
        const nGain = this.ctx!.createGain();
        nGain.gain.setValueAtTime(0.001, t);
        nGain.gain.linearRampToValueAtTime(0.24, t + 0.04);
        nGain.gain.exponentialRampToValueAtTime(0.0008, t + 0.72);
        src.connect(filter);
        filter.connect(nGain);
        this.connectWithFx(nGain, 'sfx', pan, 0.38, 0);
        src.start(t);
        src.stop(t + 0.75);
      });
    }
  }

  public playTsunamiCancel(): void {
    this.playMeteorCancel();
  }
}

export const soundEngine = new SoundEngine();
