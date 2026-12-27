// Гибридный звуковой движок:
// 1. Музыка (аккордеонная джига в D dorian/minor) играет в реальном времени через Tone.Sequence.
// 2. Все звуковые эффекты (SFX) и блеяние один раз предрендерятся через Tone.Offline в AudioBuffer
//    и в бою проигрываются нативными AudioBufferSourceNode с нулевой нагрузкой на CPU.

import * as Tone from 'tone';

export type MusicMode = 'menu' | 'combat' | 'boss' | 'pause' | 'off';

export type SfxName =
  | 'swing'
  | 'hit'
  | 'heavyHit'
  | 'dash'
  | 'jump'
  | 'land'
  | 'glass'
  | 'wood'
  | 'explosion'
  | 'pickup'
  | 'heal'
  | 'hurt'
  | 'bleat'
  | 'slam'
  | 'bell'
  | 'special'
  | 'victory'
  | 'defeat'
  | 'click'
  | 'error';

export interface PlayOpts {
  pitch?: number;
  scale?: number;
  seed?: number;
  dur?: number;
  vol?: number;
}

const JIG_ROOTS = [38, 34, 36, 38] as const; // D2, Bb1, C2, D2
const JIG_MELODY = [
  62, 0, 65, 69, 0, 67, 65, 64, 62, 0, 64, 65, 67, 0, 64, 0,
  62, 0, 65, 69, 72, 0, 70, 69, 67, 0, 65, 67, 64, 0, 0, 0,
  60, 0, 64, 67, 69, 0, 67, 65, 64, 0, 62, 64, 65, 67, 69, 0,
  62, 65, 69, 0, 73, 72, 69, 0, 67, 64, 61, 64, 62, 0, 0, 0,
] as const;

const MIN_GAPS: Partial<Record<SfxName, number>> = {
  hit: 0.055,
  swing: 0.07,
  glass: 0.1,
  wood: 0.08,
  bleat: 0.18,
  pickup: 0.07,
  dash: 0.1,
  explosion: 0.14,
};

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// Безопасное плавное изменение AudioParam без конфликтов очередей в Web Audio
function smoothSet(param: Tone.Param<any> | AudioParam | undefined | null, value: number, timeConstant = 0.03): void {
  if (!param) return;
  try {
    const raw = 'value' in param && 'setTargetAtTime' in param ? param : null;
    if (!raw) return;
    const now = Tone.now();
    raw.cancelScheduledValues(now);
    raw.setTargetAtTime(value, now, timeConstant);
  } catch {}
}

export class SoundEngine {
  public muted: boolean;
  private initialized = false;
  private unlocking = false;
  private ready = false;
  private mode: MusicMode = 'menu';
  private intensity = 0.2;
  private lastPlay: Record<string, number> = Object.create(null);
  private recentSfxTimestamps: number[] = [];

  // Кэш предрендеренных SFX в памяти (AudioBuffer)
  private sfxBuffers: Map<SfxName, AudioBuffer> = new Map();
  private buffersReady = false;

  // Шины микшера
  private limiter: Tone.Limiter | null = null;
  private comp: Tone.Compressor | null = null;
  private master: Tone.Gain | null = null;
  private sfxGain: Tone.Gain | null = null;
  private musicGain: Tone.Gain | null = null;
  private musicFilter: Tone.Filter | null = null;

  // Музыкальные инструменты (только 5 лёгких узлов для музыки)
  private accordionSynth: Tone.PolySynth | null = null;
  private bassSynth: Tone.MonoSynth | null = null;
  private kickSynth: Tone.MembraneSynth | null = null;
  private snareFilter: Tone.Filter | null = null;
  private snareSynth: Tone.NoiseSynth | null = null;
  private hatFilter: Tone.Filter | null = null;
  private hatSynth: Tone.NoiseSynth | null = null;
  private jigSeq: Tone.Sequence<number> | null = null;

  constructor(muted = false) {
    this.muted = Boolean(muted);
  }

  unlock(): void {
    try {
      if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;

      if (!this.initialized) {
        this.initialized = true;
        try {
          // 60 мс lookAhead полностью защищает музыку от лагов рендера на Android
          Tone.getContext().lookAhead = 0.06;
        } catch {}
        this._buildMusicGraph();
        this._bindLifecycleRecovery();
        // Запускаем фоновый предрендер всех SFX в AudioBuffer
        void this._prerenderAllSfx();
      }

      if (this.unlocking) return;
      this.unlocking = true;

      void Tone.start()
        .then(() => {
          this.ready = true;
          this.unlocking = false;
          this._ensureTransportRunning();
          this.setMode(this.mode);
          this.setMuted(this.muted);
        })
        .catch(() => {
          this.unlocking = false;
        });
    } catch {
      this.unlocking = false;
    }
  }

  private _ensureTransportRunning(): void {
    if (!this.initialized || !this.ready) return;
    try {
      const ctx = Tone.getContext();
      if (ctx.state !== 'running') {
        void ctx.resume();
      }
      const transport = Tone.getTransport();
      if (this.mode !== 'off' && !this.muted) {
        if (transport.state !== 'started') {
          transport.start('+0.03');
        }
      }
    } catch {}
  }

  private _bindLifecycleRecovery(): void {
    if (typeof window === 'undefined') return;

    const recover = () => {
      if (!this.initialized) return;
      window.setTimeout(() => {
        try {
          const ctx = Tone.getContext();
          if (ctx.state !== 'running') {
            void ctx.resume().then(() => {
              this.ready = true;
              this._ensureTransportRunning();
              this.setMode(this.mode);
            });
          } else {
            this._ensureTransportRunning();
          }
        } catch {}
      }, 120);
    };

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        recover();
      }
    });

    window.addEventListener('orientationchange', recover);
    window.addEventListener('focus', recover);

    try {
      const raw = Tone.getContext().rawContext as AudioContext | undefined;
      if (raw && 'addEventListener' in raw) {
        raw.addEventListener('statechange', () => {
          if ((raw.state as string) === 'interrupted' || raw.state === 'suspended') {
            recover();
          }
        });
      }
    } catch {}
  }

  private _buildMusicGraph(): void {
    this.limiter = new Tone.Limiter(-1).toDestination();

    this.comp = new Tone.Compressor({
      threshold: -16,
      knee: 16,
      ratio: 4,
      attack: 0.005,
      release: 0.16,
    }).connect(this.limiter);

    this.master = new Tone.Gain(this.muted ? 0 : 0.65).connect(this.comp);
    this.sfxGain = new Tone.Gain(0.85).connect(this.master);
    this.musicGain = new Tone.Gain(0.28).connect(this.master);
    this.musicFilter = new Tone.Filter({
      type: 'lowpass',
      frequency: 5200,
    }).connect(this.musicGain);

    this.accordionSynth = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'sawtooth' },
      envelope: { attack: 0.012, decay: 0.08, sustain: 0.45, release: 0.09 },
    }).connect(this.musicFilter);
    this.accordionSynth.maxPolyphony = 6;

    this.bassSynth = new Tone.MonoSynth({
      oscillator: { type: 'triangle' },
      envelope: { attack: 0.008, decay: 0.14, sustain: 0.25, release: 0.08 },
      filter: { type: 'lowpass', frequency: 900 },
      filterEnvelope: {
        attack: 0.004,
        decay: 0.1,
        sustain: 0.4,
        release: 0.05,
        baseFrequency: 180,
        octaves: 1.8,
      },
    }).connect(this.musicFilter);

    this.kickSynth = new Tone.MembraneSynth({
      pitchDecay: 0.045,
      octaves: 2.8,
      oscillator: { type: 'sine' },
      envelope: { attack: 0.003, decay: 0.11, sustain: 0, release: 0.02 },
    }).connect(this.musicFilter);

    this.snareFilter = new Tone.Filter({ type: 'bandpass', frequency: 2400, Q: 1.2 }).connect(this.musicFilter);
    this.snareSynth = new Tone.NoiseSynth({
      noise: { type: 'white' },
      envelope: { attack: 0.003, decay: 0.07, sustain: 0, release: 0.015 },
    }).connect(this.snareFilter);

    this.hatFilter = new Tone.Filter({ type: 'highpass', frequency: 7200 }).connect(this.musicFilter);
    this.hatSynth = new Tone.NoiseSynth({
      noise: { type: 'white' },
      envelope: { attack: 0.002, decay: 0.03, sustain: 0, release: 0.01 },
    }).connect(this.hatFilter);

    const steps = Array.from({ length: 64 }, (_, i) => i);
    this.jigSeq = new Tone.Sequence(
      (time, step) => {
        if (this.mode === 'off' || this.muted) return;
        this._playMusicStep(step, time);
      },
      steps,
      '16n'
    );
    this.jigSeq.start(0);

    this.setMode(this.mode);
  }

  // Предрендер одного SFX в AudioBuffer с помощью Tone.Offline
  private async _renderOneSfx(name: SfxName, duration: number, build: () => void): Promise<void> {
    try {
      const toneBuffer = await Tone.Offline(() => {
        build();
      }, duration);
      const raw = toneBuffer.get();
      if (raw) {
        this.sfxBuffers.set(name, raw);
      }
    } catch {}
  }

  // Офлайн-синтез всех 20 звуковых эффектов при запуске игры (занимает ~60-100 мс один раз)
  private async _prerenderAllSfx(): Promise<void> {
    const tasks: Promise<void>[] = [
      this._renderOneSfx('swing', 0.25, () => {
        const f = new Tone.Filter({ type: 'bandpass', frequency: 1300, Q: 1.6 }).toDestination();
        const n = new Tone.NoiseSynth({
          noise: { type: 'white' },
          envelope: { attack: 0.004, decay: 0.15, sustain: 0, release: 0.03 },
        }).connect(f);
        f.frequency.setValueAtTime(1300, 0);
        f.frequency.exponentialRampToValueAtTime(420, 0.14);
        n.triggerAttackRelease(0.12, 0, 0.45);
      }),

      this._renderOneSfx('hit', 0.25, () => {
        const imp = new Tone.MembraneSynth({
          pitchDecay: 0.07,
          octaves: 3.5,
          oscillator: { type: 'sine' },
          envelope: { attack: 0.003, decay: 0.16, sustain: 0, release: 0.05 },
        }).toDestination();
        const f = new Tone.Filter({ type: 'lowpass', frequency: 1800, Q: 0.8 }).toDestination();
        const n = new Tone.NoiseSynth({
          noise: { type: 'white' },
          envelope: { attack: 0.004, decay: 0.09, sustain: 0, release: 0.02 },
        }).connect(f);
        const s = new Tone.Synth({
          oscillator: { type: 'triangle' },
          envelope: { attack: 0.003, decay: 0.07, sustain: 0, release: 0.03 },
        }).toDestination();
        imp.triggerAttackRelease(150, 0.11, 0, 0.75);
        n.triggerAttackRelease(0.08, 0, 0.45);
        s.triggerAttackRelease(310, 0.05, 0, 0.35);
      }),

      this._renderOneSfx('heavyHit', 0.4, () => {
        const imp = new Tone.MembraneSynth({
          pitchDecay: 0.08,
          octaves: 3.5,
          oscillator: { type: 'sine' },
          envelope: { attack: 0.003, decay: 0.25, sustain: 0, release: 0.08 },
        }).toDestination();
        const f = new Tone.Filter({ type: 'lowpass', frequency: 1200, Q: 1.2 }).toDestination();
        const n = new Tone.NoiseSynth({
          noise: { type: 'white' },
          envelope: { attack: 0.004, decay: 0.18, sustain: 0, release: 0.04 },
        }).connect(f);
        const poly = new Tone.PolySynth(Tone.Synth, {
          oscillator: { type: 'triangle' },
          envelope: { attack: 0.005, decay: 0.16, sustain: 0, release: 0.08 },
        }).toDestination();
        imp.triggerAttackRelease(82, 0.25, 0, 0.9);
        n.triggerAttackRelease(0.18, 0, 0.55);
        poly.triggerAttackRelease([110, 165], 0.16, 0, 0.35);
      }),

      this._renderOneSfx('dash', 0.3, () => {
        const f = new Tone.Filter({ type: 'bandpass', frequency: 700, Q: 1.4 }).toDestination();
        const n = new Tone.NoiseSynth({
          noise: { type: 'white' },
          envelope: { attack: 0.005, decay: 0.18, sustain: 0, release: 0.04 },
        }).connect(f);
        f.frequency.setValueAtTime(700, 0);
        f.frequency.exponentialRampToValueAtTime(2400, 0.18);
        n.triggerAttackRelease(0.18, 0, 0.45);
      }),

      this._renderOneSfx('jump', 0.25, () => {
        const poly = new Tone.PolySynth(Tone.Synth, {
          oscillator: { type: 'triangle' },
          envelope: { attack: 0.005, decay: 0.12, sustain: 0, release: 0.06 },
        }).toDestination();
        poly.triggerAttackRelease(240, 0.12, 0, 0.32);
        poly.triggerAttackRelease(420, 0.1, 0.03, 0.28);
      }),

      this._renderOneSfx('land', 0.22, () => {
        const imp = new Tone.MembraneSynth({
          pitchDecay: 0.06,
          octaves: 3,
          oscillator: { type: 'sine' },
          envelope: { attack: 0.003, decay: 0.12, sustain: 0, release: 0.04 },
        }).toDestination();
        const f = new Tone.Filter({ type: 'lowpass', frequency: 700, Q: 1 }).toDestination();
        const n = new Tone.NoiseSynth({
          noise: { type: 'white' },
          envelope: { attack: 0.004, decay: 0.08, sustain: 0, release: 0.02 },
        }).connect(f);
        imp.triggerAttackRelease(95, 0.1, 0, 0.55);
        n.triggerAttackRelease(0.07, 0, 0.28);
      }),

      this._renderOneSfx('glass', 0.35, () => {
        const f = new Tone.Filter({ type: 'highpass', frequency: 3400, Q: 1.2 }).toDestination();
        const n = new Tone.NoiseSynth({
          noise: { type: 'white' },
          envelope: { attack: 0.003, decay: 0.18, sustain: 0, release: 0.04 },
        }).connect(f);
        const poly = new Tone.PolySynth(Tone.Synth, {
          oscillator: { type: 'triangle' },
          envelope: { attack: 0.002, decay: 0.07, sustain: 0, release: 0.04 },
        }).toDestination();
        n.triggerAttackRelease(0.18, 0, 0.42);
        for (let i = 0; i < 5; i++) {
          poly.triggerAttackRelease(2400 + i * 530, 0.05, i * 0.022, 0.24);
        }
      }),

      this._renderOneSfx('wood', 0.3, () => {
        const f = new Tone.Filter({ type: 'bandpass', frequency: 520, Q: 2.2 }).toDestination();
        const n = new Tone.NoiseSynth({
          noise: { type: 'white' },
          envelope: { attack: 0.004, decay: 0.16, sustain: 0, release: 0.04 },
        }).connect(f);
        const imp = new Tone.MembraneSynth({
          pitchDecay: 0.05,
          octaves: 2.5,
          oscillator: { type: 'sine' },
          envelope: { attack: 0.003, decay: 0.13, sustain: 0, release: 0.04 },
        }).toDestination();
        n.triggerAttackRelease(0.16, 0, 0.58);
        imp.triggerAttackRelease(140, 0.13, 0, 0.52);
      }),

      this._renderOneSfx('explosion', 0.9, () => {
        const f = new Tone.Filter({ type: 'lowpass', frequency: 950, Q: 0.8 }).toDestination();
        const n = new Tone.NoiseSynth({
          noise: { type: 'brown' },
          envelope: { attack: 0.005, decay: 0.68, sustain: 0, release: 0.12 },
        }).connect(f);
        const imp = new Tone.MembraneSynth({
          pitchDecay: 0.12,
          octaves: 3.5,
          oscillator: { type: 'sine' },
          envelope: { attack: 0.004, decay: 0.55, sustain: 0, release: 0.15 },
        }).toDestination();
        f.frequency.setValueAtTime(950, 0);
        f.frequency.exponentialRampToValueAtTime(90, 0.7);
        n.triggerAttackRelease(0.65, 0, 0.88);
        imp.triggerAttackRelease(92, 0.55, 0, 0.9);
      }),

      this._renderOneSfx('pickup', 0.4, () => {
        const poly = new Tone.PolySynth(Tone.Synth, {
          oscillator: { type: 'triangle' },
          envelope: { attack: 0.005, decay: 0.15, sustain: 0.05, release: 0.1 },
        }).toDestination();
        poly.triggerAttackRelease(523.25, 0.1, 0, 0.35);
        poly.triggerAttackRelease(659.25, 0.12, 0.07, 0.35);
        poly.triggerAttackRelease(783.99, 0.18, 0.14, 0.4);
      }),

      this._renderOneSfx('heal', 0.55, () => {
        const poly = new Tone.PolySynth(Tone.Synth, {
          oscillator: { type: 'triangle' },
          envelope: { attack: 0.008, decay: 0.2, sustain: 0.05, release: 0.12 },
        }).toDestination();
        [440, 554.37, 659.25, 880].forEach((freq, i) => {
          poly.triggerAttackRelease(freq, 0.22, i * 0.055, 0.3);
        });
      }),

      this._renderOneSfx('bleat', 0.55, () => {
        const gain = new Tone.Gain(0.32).toDestination();
        const env = new Tone.AmplitudeEnvelope({
          attack: 0.025,
          decay: 0.14,
          sustain: 0.5,
          release: 0.16,
        }).connect(gain);
        const f1 = new Tone.Filter({ type: 'bandpass', frequency: 820, Q: 5 }).connect(env);
        const f2 = new Tone.Filter({ type: 'bandpass', frequency: 1450, Q: 6 }).connect(env);
        const osc = new Tone.Oscillator({ type: 'sawtooth', frequency: 275 }).start(0);
        osc.connect(f1);
        osc.connect(f2);
        osc.frequency.setValueAtTime(275, 0);
        osc.frequency.exponentialRampToValueAtTime(198, 0.42);
        const lfo = new Tone.LFO({ frequency: 26, min: -24, max: 24 }).start(0);
        lfo.connect(osc.frequency);
        env.triggerAttackRelease(0.3, 0, 1);
      }),

      this._renderOneSfx('hurt', 0.45, () => {
        const s = new Tone.Synth({
          oscillator: { type: 'triangle' },
          envelope: { attack: 0.005, decay: 0.14, sustain: 0, release: 0.06 },
        }).toDestination();
        s.triggerAttackRelease(190, 0.14, 0, 0.38);

        const gain = new Tone.Gain(0.24).toDestination();
        const env = new Tone.AmplitudeEnvelope({
          attack: 0.02,
          decay: 0.1,
          sustain: 0.45,
          release: 0.12,
        }).connect(gain);
        const f1 = new Tone.Filter({ type: 'bandpass', frequency: 940, Q: 5 }).connect(env);
        const f2 = new Tone.Filter({ type: 'bandpass', frequency: 1660, Q: 6 }).connect(env);
        const osc = new Tone.Oscillator({ type: 'sawtooth', frequency: 315 }).start(0);
        osc.connect(f1);
        osc.connect(f2);
        osc.frequency.exponentialRampToValueAtTime(225, 0.32);
        const lfo = new Tone.LFO({ frequency: 26, min: -28, max: 28 }).start(0);
        lfo.connect(osc.frequency);
        env.triggerAttackRelease(0.23, 0, 1);
      }),

      this._renderOneSfx('slam', 0.55, () => {
        const imp = new Tone.MembraneSynth({
          pitchDecay: 0.09,
          octaves: 3.5,
          oscillator: { type: 'sine' },
          envelope: { attack: 0.003, decay: 0.34, sustain: 0, release: 0.1 },
        }).toDestination();
        const f = new Tone.Filter({ type: 'lowpass', frequency: 620, Q: 0.9 }).toDestination();
        const n = new Tone.NoiseSynth({
          noise: { type: 'brown' },
          envelope: { attack: 0.005, decay: 0.3, sustain: 0, release: 0.08 },
        }).connect(f);
        f.frequency.setValueAtTime(620, 0);
        f.frequency.exponentialRampToValueAtTime(90, 0.32);
        imp.triggerAttackRelease(72, 0.34, 0, 0.92);
        n.triggerAttackRelease(0.28, 0, 0.68);
      }),

      this._renderOneSfx('bell', 1.1, () => {
        const poly = new Tone.PolySynth(Tone.Synth, {
          oscillator: { type: 'triangle' },
          envelope: { attack: 0.005, decay: 0.65, sustain: 0.05, release: 0.3 },
        }).toDestination();
        [880, 1320, 1760].forEach((freq, i) => {
          poly.triggerAttackRelease(freq, 0.85, i * 0.01, 0.32 / (i + 1));
        });
        poly.triggerAttackRelease(440, 0.65, 0, 0.26);
      }),

      this._renderOneSfx('special', 0.85, () => {
        const poly = new Tone.PolySynth(Tone.Synth, {
          oscillator: { type: 'triangle' },
          envelope: { attack: 0.005, decay: 0.25, sustain: 0.05, release: 0.12 },
        }).toDestination();
        const f = new Tone.Filter({ type: 'bandpass', frequency: 800, Q: 2 }).toDestination();
        const n = new Tone.NoiseSynth({
          noise: { type: 'white' },
          envelope: { attack: 0.01, decay: 0.48, sustain: 0, release: 0.08 },
        }).connect(f);
        poly.triggerAttackRelease(196, 0.22, 0, 0.35);
        poly.triggerAttackRelease(392, 0.32, 0.08, 0.4);
        f.frequency.setValueAtTime(800, 0);
        f.frequency.exponentialRampToValueAtTime(3200, 0.48);
        n.triggerAttackRelease(0.5, 0, 0.45);
      }),

      this._renderOneSfx('victory', 1.2, () => {
        const poly = new Tone.PolySynth(Tone.Synth, {
          oscillator: { type: 'triangle' },
          envelope: { attack: 0.005, decay: 0.2, sustain: 0.05, release: 0.15 },
        }).toDestination();
        [293.66, 369.99, 440, 587.33, 440, 587.33].forEach((freq, i) => {
          poly.triggerAttackRelease([freq, freq * 2], 0.24, i * 0.13, 0.28);
        });
      }),

      this._renderOneSfx('defeat', 1.2, () => {
        const poly = new Tone.PolySynth(Tone.Synth, {
          oscillator: { type: 'triangle' },
          envelope: { attack: 0.008, decay: 0.28, sustain: 0.05, release: 0.2 },
        }).toDestination();
        [293.66, 277.18, 261.63, 220].forEach((freq, i) => {
          poly.triggerAttackRelease(freq, 0.32, i * 0.22, 0.3);
        });
      }),

      this._renderOneSfx('click', 0.1, () => {
        const s = new Tone.Synth({
          oscillator: { type: 'triangle' },
          envelope: { attack: 0.002, decay: 0.04, sustain: 0, release: 0.02 },
        }).toDestination();
        s.triggerAttackRelease(620, 0.045, 0, 0.26);
      }),

      this._renderOneSfx('error', 0.2, () => {
        const s = new Tone.Synth({
          oscillator: { type: 'triangle' },
          envelope: { attack: 0.004, decay: 0.1, sustain: 0, release: 0.04 },
        }).toDestination();
        s.triggerAttackRelease(140, 0.11, 0, 0.28);
      }),
    ];

    await Promise.all(tasks);
    this.buffersReady = true;
  }

  private _playMusicStep(step: number, time: number): void {
    const barStep = step % 16;
    const bar = Math.floor(step / 16);
    const root = JIG_ROOTS[bar];
    const combat = this.mode === 'combat' || this.mode === 'boss';
    const boss = this.mode === 'boss';

    if (barStep % 4 === 0) {
      this.kickSynth?.triggerAttackRelease(118, '16n', time, combat ? 0.42 : 0.26);
      this.bassSynth?.triggerAttackRelease(
        midiToHz(root + (barStep === 8 ? 7 : 0)),
        0.18,
        time,
        combat ? 0.48 : 0.34
      );
    }

    if (barStep % 4 === 2) {
      this.bassSynth?.triggerAttackRelease(midiToHz(root + 12), 0.14, time, 0.26);
      if (combat) {
        this.snareSynth?.triggerAttackRelease(0.06, time, 0.22 + this.intensity * 0.1);
      }
    }

    if (combat && barStep % 2 === 1) {
      this.hatSynth?.triggerAttackRelease(0.025, time, 0.08 + this.intensity * 0.05);
    }

    if (barStep === 4 || barStep === 12) {
      const chord = [midiToHz(root + 24), midiToHz(root + 27), midiToHz(root + 31)];
      this.accordionSynth?.triggerAttackRelease(chord, 0.13, time, 0.13);
    }

    const mel = JIG_MELODY[step];
    const playMelody = this.mode !== 'menu' || barStep % 2 === 0;
    if (mel && playMelody) {
      const vel = this.mode === 'menu' ? 0.17 : 0.22 + this.intensity * 0.09;
      this.accordionSynth?.triggerAttackRelease(midiToHz(mel), 0.15, time, vel);
      if (boss && barStep % 4 === 0) {
        this.accordionSynth?.triggerAttackRelease(midiToHz(mel - 12), 0.16, time, 0.16);
      }
    }
  }

  setMuted(flag: boolean): void {
    this.muted = Boolean(flag);
    if (this.master) {
      smoothSet(this.master.gain, this.muted ? 0 : 0.65, 0.025);
    }
    if (!this.muted) {
      this._ensureTransportRunning();
    }
  }

  setMode(mode: MusicMode): void {
    const prevMode = this.mode;
    this.mode = mode;

    if (mode !== 'off') {
      this._ensureTransportRunning();
    }

    try {
      const targetBpm = mode === 'boss' ? 148 : mode === 'combat' ? 136 : 124;
      const transport = Tone.getTransport();
      if (Math.abs(transport.bpm.value - targetBpm) > 0.5) {
        transport.bpm.value = targetBpm;
      }
      if (mode !== 'off' && prevMode === 'off' && this.ready && !this.muted) {
        if (transport.state !== 'started') {
          transport.start('+0.03');
        }
      }
    } catch {}

    if (this.sfxGain) {
      smoothSet(this.sfxGain.gain, mode === 'menu' ? 0.28 : 0.85, 0.05);
    }

    if (!this.musicGain || !this.musicFilter) return;

    if (mode === 'pause') {
      smoothSet(this.musicGain.gain, 0.12, 0.05);
      smoothSet(this.musicFilter.frequency, 750, 0.06);
    } else if (mode === 'menu') {
      smoothSet(this.musicGain.gain, 0.24, 0.06);
      smoothSet(this.musicFilter.frequency, 3200, 0.08);
    } else if (mode === 'off') {
      smoothSet(this.musicGain.gain, 0, 0.05);
    } else {
      smoothSet(this.musicGain.gain, mode === 'boss' ? 0.3 : 0.27, 0.06);
      smoothSet(this.musicFilter.frequency, 6200, 0.08);
    }
  }

  setIntensity(v: number): void {
    this.intensity = Math.max(0, Math.min(1, v));
  }

  // Нативное воспроизведение предрендеренного AudioBuffer (почти 0% нагрузки на CPU)
  private _playBuffer(name: SfxName, playbackRate = 1, volume = 1): void {
    if (!this.buffersReady || !this.sfxGain) return;
    const buffer = this.sfxBuffers.get(name);
    if (!buffer) return;

    try {
      const rawCtx = Tone.getContext().rawContext as AudioContext;
      const destNode = (this.sfxGain as unknown as { input: AudioNode }).input || rawCtx.destination;

      const source = rawCtx.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = Math.max(0.4, Math.min(2.5, playbackRate));

      if (Math.abs(volume - 1) > 0.02) {
        const gainNode = rawCtx.createGain();
        gainNode.gain.value = Math.max(0, Math.min(1.5, volume));
        source.connect(gainNode);
        gainNode.connect(destNode);
      } else {
        source.connect(destNode);
      }

      source.start(0);
    } catch {}
  }

  bleat(scale = 1, dur = 0.42, vol = 0.22): void {
    if (!this.initialized || !this.ready || this.muted) return;
    const rate = scale * (0.42 / Math.max(0.2, dur));
    this._playBuffer('bleat', rate, vol * 4.2);
  }

  play(name: SfxName, opts: PlayOpts = {}): void {
    if (!this.initialized || !this.ready || this.muted) return;

    const now = Tone.now();
    const isMenuDemo = this.mode === 'menu';
    const baseGap = MIN_GAPS[name] ?? 0.03;
    const minGap = isMenuDemo ? baseGap * 1.6 : baseGap;

    if (now - (this.lastPlay[name] ?? -99) < minGap) return;

    // Не более 6 одновременных звуков за 30 мс (для AudioBuffer это копейки по CPU, но бережёт микс от каши)
    const windowSec = 0.03;
    const maxConcurrent = isMenuDemo ? 3 : 6;
    this.recentSfxTimestamps = this.recentSfxTimestamps.filter((ts) => now - ts < windowSec);
    if (this.recentSfxTimestamps.length >= maxConcurrent && name !== 'click' && name !== 'victory' && name !== 'defeat') {
      return;
    }

    this.lastPlay[name] = now;
    this.recentSfxTimestamps.push(now);

    if (name === 'bleat') {
      const scale = opts.scale || (0.85 + (opts.seed || 0) * 0.3);
      const dur = opts.dur || 0.36;
      const vol = opts.vol || 0.18;
      this.bleat(scale, dur, vol);
      return;
    }

    const pitch = opts.pitch || 1;
    const vol = opts.vol ?? 1;
    this._playBuffer(name, pitch, vol);
  }
}
