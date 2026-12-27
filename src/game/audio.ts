// Музыка и синтез эффектов на Tone.js (оптимизировано для мобильных браузеров / Android):
// аккордеонная джига в ре дорийском/миноре с басом «оом-па», слоями интенсивности
// и формантным «козлиным блеянием» на вибрато.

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
  hit: 0.065,
  swing: 0.08,
  glass: 0.12,
  wood: 0.09,
  bleat: 0.2,
  pickup: 0.08,
  dash: 0.12,
  explosion: 0.15,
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

  // Глобальный троттлинг эффектов, чтобы демо-бой и массовые драки не вешали DSP
  private recentSfxTimestamps: number[] = [];

  // Шины микшера
  private limiter: Tone.Limiter | null = null;
  private comp: Tone.Compressor | null = null;
  private master: Tone.Gain | null = null;
  private sfxGain: Tone.Gain | null = null;
  private musicGain: Tone.Gain | null = null;
  private musicFilter: Tone.Filter | null = null;

  // Музыкальные инструменты
  private accordionSynth: Tone.PolySynth | null = null;
  private bassSynth: Tone.MonoSynth | null = null;
  private kickSynth: Tone.MembraneSynth | null = null;
  private snareFilter: Tone.Filter | null = null;
  private snareSynth: Tone.NoiseSynth | null = null;
  private hatFilter: Tone.Filter | null = null;
  private hatSynth: Tone.NoiseSynth | null = null;
  private jigSeq: Tone.Sequence<number> | null = null;

  // Инструменты SFX (разделены по фильтрам, чтобы не перенастраивать один узел на лету)
  private sfxPoly: Tone.PolySynth | null = null;
  private sfxImpact: Tone.MembraneSynth | null = null;
  private sfxSwipeFilter: Tone.Filter | null = null;
  private sfxSwipeNoise: Tone.NoiseSynth | null = null;
  private sfxBodyFilter: Tone.Filter | null = null;
  private sfxBodyNoise: Tone.NoiseSynth | null = null;
  private sfxExplosionFilter: Tone.Filter | null = null;
  private sfxExplosionNoise: Tone.NoiseSynth | null = null;

  // Голос козла (две форманты + LFO вибрато)
  private bleatOsc: Tone.Oscillator | null = null;
  private bleatLfo: Tone.LFO | null = null;
  private bleatFormant1: Tone.Filter | null = null;
  private bleatFormant2: Tone.Filter | null = null;
  private bleatEnv: Tone.AmplitudeEnvelope | null = null;
  private bleatGain: Tone.Gain | null = null;

  constructor(muted = false) {
    this.muted = Boolean(muted);
  }

  unlock(): void {
    try {
      if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;

      if (!this.initialized) {
        this.initialized = true;
        // Увеличенный lookAhead (50 мс) спасает от хрипов при поворотах экрана и просадках FPS на Android
        try {
          Tone.getContext().lookAhead = 0.05;
        } catch {}
        this._buildGraph();
        this._bindLifecycleRecovery();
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
          transport.start('+0.02');
        }
      }
    } catch {}
  }

  private _bindLifecycleRecovery(): void {
    if (typeof window === 'undefined') return;

    const recover = () => {
      if (!this.initialized) return;
      // Небольшая задержка нужна Android WebView/Chrome, чтобы завершить перестройку экрана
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

  private _buildGraph(): void {
    // Жёсткий лимитер в самом конце цепи полностью убирает цифровой перегруз (хрип) при пиках
    this.limiter = new Tone.Limiter(-1).toDestination();

    this.comp = new Tone.Compressor({
      threshold: -16,
      knee: 16,
      ratio: 4,
      attack: 0.005,
      release: 0.16,
    }).connect(this.limiter);

    this.master = new Tone.Gain(this.muted ? 0 : 0.62).connect(this.comp);
    this.sfxGain = new Tone.Gain(0.8).connect(this.master);
    this.musicGain = new Tone.Gain(0.28).connect(this.master);
    this.musicFilter = new Tone.Filter({
      type: 'lowpass',
      frequency: 5200,
    }).connect(this.musicGain);

    // Обычная sawtooth вместо fatsawtooth: в 2 раза меньше осцилляторов при той же читаемости
    this.accordionSynth = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'sawtooth' },
      envelope: { attack: 0.012, decay: 0.08, sustain: 0.45, release: 0.09 },
    }).connect(this.musicFilter);
    this.accordionSynth.maxPolyphony = 8;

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

    // Секвенсор 64 шестнадцатых долей (4 такта D dorian/minor джиги)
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

    // SFX-синтезаторы
    this.sfxPoly = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'triangle' },
      envelope: { attack: 0.005, decay: 0.16, sustain: 0.04, release: 0.1 },
    }).connect(this.sfxGain);
    this.sfxPoly.maxPolyphony = 10;

    this.sfxImpact = new Tone.MembraneSynth({
      pitchDecay: 0.07,
      octaves: 3.5,
      oscillator: { type: 'sine' },
      envelope: { attack: 0.003, decay: 0.22, sustain: 0, release: 0.07 },
    }).connect(this.sfxGain);

    // Фильтр 1: только bandpass для свистов и стекла (не меняем его type!)
    this.sfxSwipeFilter = new Tone.Filter({ type: 'bandpass', frequency: 1300, Q: 1.4 }).connect(this.sfxGain);
    this.sfxSwipeNoise = new Tone.NoiseSynth({
      noise: { type: 'white' },
      envelope: { attack: 0.004, decay: 0.15, sustain: 0, release: 0.03 },
    }).connect(this.sfxSwipeFilter);

    // Фильтр 2: только lowpass для ударов, приземлений и дерева
    this.sfxBodyFilter = new Tone.Filter({ type: 'lowpass', frequency: 1200, Q: 1.0 }).connect(this.sfxGain);
    this.sfxBodyNoise = new Tone.NoiseSynth({
      noise: { type: 'white' },
      envelope: { attack: 0.004, decay: 0.14, sustain: 0, release: 0.03 },
    }).connect(this.sfxBodyFilter);

    // Фильтр 3: взрывы
    this.sfxExplosionFilter = new Tone.Filter({ type: 'lowpass', frequency: 900, Q: 0.8 }).connect(this.sfxGain);
    this.sfxExplosionNoise = new Tone.NoiseSynth({
      noise: { type: 'brown' },
      envelope: { attack: 0.005, decay: 0.65, sustain: 0, release: 0.08 },
    }).connect(this.sfxExplosionFilter);

    // Формантный синтез «мэ-э-э!»
    this.bleatGain = new Tone.Gain(0.22).connect(this.sfxGain);
    this.bleatEnv = new Tone.AmplitudeEnvelope({
      attack: 0.025,
      decay: 0.14,
      sustain: 0.5,
      release: 0.2,
    }).connect(this.bleatGain);
    this.bleatFormant1 = new Tone.Filter({ type: 'bandpass', frequency: 820, Q: 5 }).connect(this.bleatEnv);
    this.bleatFormant2 = new Tone.Filter({ type: 'bandpass', frequency: 1450, Q: 6 }).connect(this.bleatEnv);
    this.bleatOsc = new Tone.Oscillator({ type: 'sawtooth', frequency: 215 }).start();
    this.bleatOsc.connect(this.bleatFormant1);
    this.bleatOsc.connect(this.bleatFormant2);
    this.bleatLfo = new Tone.LFO({ frequency: 26, min: -24, max: 24 }).start();
    this.bleatLfo.connect(this.bleatOsc.frequency);

    this.setMode(this.mode);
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
      smoothSet(this.master.gain, this.muted ? 0 : 0.62, 0.025);
    }
    if (!this.muted) {
      this._ensureTransportRunning();
    }
  }

  setMode(mode: MusicMode): void {
    const prevMode = this.mode;
    this.mode = mode;

    // Если аудиоконтекст успел уснуть во время паузы или выключения музыки — будим его
    if (mode !== 'off') {
      this._ensureTransportRunning();
    }

    // Меняем BPM только при смене режима, а не внутри шагов секвенсора
    try {
      const targetBpm = mode === 'boss' ? 148 : mode === 'combat' ? 136 : 124;
      const transport = Tone.getTransport();
      if (Math.abs(transport.bpm.value - targetBpm) > 0.5) {
        transport.bpm.value = targetBpm;
      }
      if (mode !== 'off' && prevMode === 'off' && this.ready && !this.muted) {
        if (transport.state !== 'started') {
          transport.start('+0.02');
        }
      }
    } catch {}

    // В меню приглушаем фоновый демо-бой, чтобы эффекты не забивали мелодию
    if (this.sfxGain) {
      smoothSet(this.sfxGain.gain, mode === 'menu' ? 0.26 : 0.8, 0.05);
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

  bleat(scale = 1, dur = 0.42, vol = 0.22): void {
    if (!this.initialized || !this.ready || this.muted) return;
    if (!this.bleatOsc || !this.bleatLfo || !this.bleatFormant1 || !this.bleatFormant2 || !this.bleatEnv || !this.bleatGain) return;
    const t = Tone.now() + 0.015;
    try {
      const base = 215 * scale;
      this.bleatGain.gain.cancelScheduledValues(t);
      this.bleatGain.gain.setValueAtTime(vol * 1.2, t);
      this.bleatOsc.frequency.cancelScheduledValues(t);
      this.bleatOsc.frequency.setValueAtTime(base * 1.28, t);
      this.bleatOsc.frequency.exponentialRampToValueAtTime(Math.max(40, base * 0.92), t + dur);
      this.bleatLfo.min = -24 * scale;
      this.bleatLfo.max = 24 * scale;
      this.bleatFormant1.frequency.setValueAtTime(820 * scale, t);
      this.bleatFormant2.frequency.setValueAtTime(1450 * scale, t);
      this.bleatEnv.triggerAttackRelease(Math.max(0.08, dur * 0.72), t, 1);
    } catch {}
  }

  play(name: SfxName, opts: PlayOpts = {}): void {
    if (!this.initialized || !this.ready || this.muted) return;

    const now = Tone.now();
    const isMenuDemo = this.mode === 'menu';
    const baseGap = MIN_GAPS[name] ?? 0.035;
    const minGap = isMenuDemo ? baseGap * 1.8 : baseGap;

    if (now - (this.lastPlay[name] ?? -99) < minGap) return;

    // Глобальный лимит: не более 4 SFX за 35 мс (в меню — не более 2), защита от аудио-шторма
    const windowSec = 0.035;
    const maxConcurrent = isMenuDemo ? 2 : 4;
    this.recentSfxTimestamps = this.recentSfxTimestamps.filter((ts) => now - ts < windowSec);
    if (this.recentSfxTimestamps.length >= maxConcurrent && name !== 'click' && name !== 'victory' && name !== 'defeat') {
      return;
    }

    this.lastPlay[name] = now;
    this.recentSfxTimestamps.push(now);

    const pitch = opts.pitch || 1;
    // 15 мс запаса на планирование исключают опоздания в Web Audio на мобильных CPU
    const t = now + 0.015;

    try {
      switch (name) {
        case 'swing':
          if (this.sfxSwipeFilter) {
            this.sfxSwipeFilter.Q.setValueAtTime(1.6, t);
            this.sfxSwipeFilter.frequency.cancelScheduledValues(t);
            this.sfxSwipeFilter.frequency.setValueAtTime(1300 * pitch, t);
            this.sfxSwipeFilter.frequency.exponentialRampToValueAtTime(420, t + 0.12);
          }
          this.sfxSwipeNoise?.triggerAttackRelease(0.11, t, 0.32);
          break;

        case 'hit':
          this.sfxImpact?.triggerAttackRelease(150 * pitch, 0.11, t, 0.65);
          if (this.sfxBodyFilter) {
            this.sfxBodyFilter.frequency.cancelScheduledValues(t);
            this.sfxBodyFilter.frequency.setValueAtTime(1800 * pitch, t);
          }
          this.sfxBodyNoise?.triggerAttackRelease(0.08, t, 0.38);
          this.sfxPoly?.triggerAttackRelease(310 * pitch, 0.05, t, 0.28);
          break;

        case 'heavyHit':
          this.sfxImpact?.triggerAttackRelease(82 * pitch, 0.24, t, 0.85);
          if (this.sfxBodyFilter) {
            this.sfxBodyFilter.frequency.cancelScheduledValues(t);
            this.sfxBodyFilter.frequency.setValueAtTime(1200, t);
          }
          this.sfxBodyNoise?.triggerAttackRelease(0.18, t, 0.5);
          this.sfxPoly?.triggerAttackRelease([110 * pitch, 165 * pitch], 0.16, t, 0.3);
          break;

        case 'dash':
          if (this.sfxSwipeFilter) {
            this.sfxSwipeFilter.Q.setValueAtTime(1.4, t);
            this.sfxSwipeFilter.frequency.cancelScheduledValues(t);
            this.sfxSwipeFilter.frequency.setValueAtTime(700, t);
            this.sfxSwipeFilter.frequency.exponentialRampToValueAtTime(2400, t + 0.18);
          }
          this.sfxSwipeNoise?.triggerAttackRelease(0.18, t, 0.38);
          break;

        case 'jump':
          this.sfxPoly?.triggerAttackRelease(240, 0.12, t, 0.26);
          this.sfxPoly?.triggerAttackRelease(420, 0.1, t + 0.03, 0.22);
          break;

        case 'land':
          this.sfxImpact?.triggerAttackRelease(95, 0.1, t, 0.45);
          if (this.sfxBodyFilter) {
            this.sfxBodyFilter.frequency.cancelScheduledValues(t);
            this.sfxBodyFilter.frequency.setValueAtTime(700, t);
          }
          this.sfxBodyNoise?.triggerAttackRelease(0.07, t, 0.22);
          break;

        case 'glass':
          if (this.sfxSwipeFilter) {
            this.sfxSwipeFilter.Q.setValueAtTime(1.2, t);
            this.sfxSwipeFilter.frequency.cancelScheduledValues(t);
            this.sfxSwipeFilter.frequency.setValueAtTime(3600, t);
          }
          this.sfxSwipeNoise?.triggerAttackRelease(0.16, t, 0.36);
          // 3 звонких осколка вместо 5, чтобы не забивать лимит голосов PolySynth
          for (let i = 0; i < 3; i++) {
            this.sfxPoly?.triggerAttackRelease((2500 + i * 780) * pitch, 0.05, t + i * 0.028, 0.2);
          }
          break;

        case 'wood':
          if (this.sfxBodyFilter) {
            this.sfxBodyFilter.frequency.cancelScheduledValues(t);
            this.sfxBodyFilter.frequency.setValueAtTime(620, t);
          }
          this.sfxBodyNoise?.triggerAttackRelease(0.15, t, 0.48);
          this.sfxImpact?.triggerAttackRelease(140 * pitch, 0.13, t, 0.45);
          break;

        case 'explosion':
          if (this.sfxExplosionFilter) {
            this.sfxExplosionFilter.frequency.cancelScheduledValues(t);
            this.sfxExplosionFilter.frequency.setValueAtTime(950, t);
            this.sfxExplosionFilter.frequency.exponentialRampToValueAtTime(90, t + 0.68);
          }
          this.sfxExplosionNoise?.triggerAttackRelease(0.62, t, 0.82);
          this.sfxImpact?.triggerAttackRelease(92, 0.5, t, 0.85);
          break;

        case 'pickup':
          this.sfxPoly?.triggerAttackRelease(523.25, 0.1, t, 0.3);
          this.sfxPoly?.triggerAttackRelease(659.25, 0.12, t + 0.07, 0.3);
          this.sfxPoly?.triggerAttackRelease(783.99, 0.18, t + 0.14, 0.35);
          break;

        case 'heal':
          [440, 554.37, 659.25, 880].forEach((f, i) => {
            this.sfxPoly?.triggerAttackRelease(f, 0.22, t + i * 0.055, 0.26);
          });
          break;

        case 'hurt':
          this.sfxPoly?.triggerAttackRelease(190, 0.14, t, 0.3);
          this.bleat(1.15, 0.32, 0.16);
          break;

        case 'bleat':
          this.bleat(opts.scale || (0.85 + (opts.seed || 0) * 0.3), opts.dur || 0.36, opts.vol || 0.16);
          break;

        case 'slam':
          this.sfxImpact?.triggerAttackRelease(72, 0.32, t, 0.85);
          if (this.sfxExplosionFilter) {
            this.sfxExplosionFilter.frequency.cancelScheduledValues(t);
            this.sfxExplosionFilter.frequency.setValueAtTime(620, t);
            this.sfxExplosionFilter.frequency.exponentialRampToValueAtTime(90, t + 0.32);
          }
          this.sfxExplosionNoise?.triggerAttackRelease(0.28, t, 0.62);
          break;

        case 'bell':
          [880, 1320, 1760].forEach((f, i) => {
            this.sfxPoly?.triggerAttackRelease(f, 0.85, t + i * 0.01, 0.28 / (i + 1));
          });
          this.sfxPoly?.triggerAttackRelease(440, 0.65, t, 0.22);
          break;

        case 'special':
          this.sfxPoly?.triggerAttackRelease(196, 0.22, t, 0.3);
          this.sfxPoly?.triggerAttackRelease(392, 0.32, t + 0.08, 0.35);
          if (this.sfxSwipeFilter) {
            this.sfxSwipeFilter.Q.setValueAtTime(2, t);
            this.sfxSwipeFilter.frequency.cancelScheduledValues(t);
            this.sfxSwipeFilter.frequency.setValueAtTime(800, t);
            this.sfxSwipeFilter.frequency.exponentialRampToValueAtTime(3200, t + 0.48);
          }
          this.sfxSwipeNoise?.triggerAttackRelease(0.48, t, 0.4);
          this.bleat(0.72, 0.7, 0.22);
          break;

        case 'victory':
          [293.66, 369.99, 440, 587.33, 440, 587.33].forEach((f, i) => {
            this.sfxPoly?.triggerAttackRelease([f, f * 2], 0.24, t + i * 0.13, 0.25);
          });
          break;

        case 'defeat':
          [293.66, 277.18, 261.63, 220].forEach((f, i) => {
            this.sfxPoly?.triggerAttackRelease(f, 0.32, t + i * 0.22, 0.26);
          });
          this.bleat(0.7, 0.9, 0.2);
          break;

        case 'click':
          this.sfxPoly?.triggerAttackRelease(620, 0.045, t, 0.22);
          break;

        case 'error':
          this.sfxPoly?.triggerAttackRelease(140, 0.11, t, 0.24);
          break;
      }
    } catch {}
  }
}

