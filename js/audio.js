// 100% процедурный звук и музыка на Web Audio API — ни одного аудиофайла.
// Аккордеонная джига в ре миноре с басом «оом-па», ударными, слоями интенсивности
// и синтезированные эффекты + формантный «козлиный блеян» на вибрато.

export class SoundEngine {
  constructor(muted = false) {
    this.ctx = null;
    this.muted = Boolean(muted);
    this.master = null;
    this.sfxGain = null;
    this.musicGain = null;
    this.musicFilter = null;
    this.noiseBuf = null;
    this.brownBuf = null;
    this.lastPlay = Object.create(null);
    this.mode = 'menu'; // menu | combat | boss | pause | off
    this.intensity = 0.2;
    this.timer = null;
    this.nextNoteTime = 0;
    this.step16 = 0;
    this.bpm = 132;
  }

  unlock() {
    try {
      if (!this.ctx && navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        const ctx = this.ctx;
        this.master = ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.78;
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -14;
        comp.knee.value = 18;
        comp.ratio.value = 5;
        comp.attack.value = 0.004;
        comp.release.value = 0.16;
        this.master.connect(comp);
        comp.connect(ctx.destination);

        this.sfxGain = ctx.createGain();
        this.sfxGain.gain.value = 0.85;
        this.sfxGain.connect(this.master);

        this.musicFilter = ctx.createBiquadFilter();
        this.musicFilter.type = 'lowpass';
        this.musicFilter.frequency.value = 5200;
        this.musicGain = ctx.createGain();
        this.musicGain.gain.value = 0.26;
        this.musicFilter.connect(this.musicGain);
        this.musicGain.connect(this.master);

        // Белый и коричневый шум заранее
        const len = ctx.sampleRate;
        this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
        const nd = this.noiseBuf.getChannelData(0);
        let seed = 987654321;
        for (let i = 0; i < len; i++) {
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
          nd[i] = (seed / 4294967296) * 2 - 1;
        }
        this.brownBuf = ctx.createBuffer(1, len, ctx.sampleRate);
        const bd = this.brownBuf.getChannelData(0);
        let last = 0;
        for (let i = 0; i < len; i++) {
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
          const w = (seed / 4294967296) * 2 - 1;
          last = (last + 0.02 * w) / 1.02;
          bd[i] = last * 3.5;
        }
        this.nextNoteTime = ctx.currentTime + 0.1;
        this.timer = setInterval(() => this._schedule(), 55);
      }
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    } catch {
      // Web Audio недоступен — тихо продолжаем без звука.
    }
  }

  setMuted(flag) {
    this.muted = Boolean(flag);
    if (this.master && this.ctx) {
      try {
        this.master.gain.cancelScheduledValues(this.ctx.currentTime);
        this.master.gain.setTargetAtTime(this.muted ? 0 : 0.78, this.ctx.currentTime, 0.03);
      } catch {}
    }
  }

  setMode(mode) {
    this.mode = mode;
    if (!this.ctx || !this.musicGain || !this.musicFilter) return;
    const t = this.ctx.currentTime;
    try {
      if (mode === 'pause') {
        this.musicGain.gain.setTargetAtTime(0.11, t, 0.08);
        this.musicFilter.frequency.setTargetAtTime(700, t, 0.1);
      } else if (mode === 'menu') {
        this.musicGain.gain.setTargetAtTime(0.2, t, 0.2);
        this.musicFilter.frequency.setTargetAtTime(3000, t, 0.2);
      } else if (mode === 'off') {
        this.musicGain.gain.setTargetAtTime(0.0, t, 0.15);
      } else {
        this.musicGain.gain.setTargetAtTime(mode === 'boss' ? 0.3 : 0.26, t, 0.2);
        this.musicFilter.frequency.setTargetAtTime(6200, t, 0.2);
      }
    } catch {}
  }

  setIntensity(v) {
    this.intensity = Math.max(0, Math.min(1, v));
  }

  _env(gainNode, t, peak, attack, decay) {
    const g = gainNode.gain;
    g.setValueAtTime(0.0001, t);
    g.linearRampToValueAtTime(peak, t + attack);
    g.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }

  _osc(type, freq, t, dur, peak, dest, freqEnd = null) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (freqEnd !== null) o.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t + dur);
    this._env(g, t, peak, 0.005, dur);
    o.connect(g);
    g.connect(dest || this.sfxGain);
    o.start(t);
    o.stop(t + dur + 0.03);
  }

  _noise(t, dur, peak, filterType, freq, q = 1, dest = null, endFreq = null) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = filterType === 'brown' ? this.brownBuf : this.noiseBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = filterType === 'brown' ? 'lowpass' : filterType;
    f.frequency.setValueAtTime(freq, t);
    if (endFreq !== null) f.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), t + dur);
    f.Q.value = q;
    const g = ctx.createGain();
    this._env(g, t, peak, 0.004, dur);
    src.connect(f);
    f.connect(g);
    g.connect(dest || this.sfxGain);
    src.start(t, (t * 7.13) % 0.8);
    src.stop(t + dur + 0.03);
  }

  // Голос козла: две форманты + вибрация и спад высоты («мэ-э-э!»)
  bleat(scale = 1, dur = 0.42, vol = 0.22) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const ctx = this.ctx;
    try {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      const base = 215 * scale;
      o.frequency.setValueAtTime(base * 1.28, t);
      o.frequency.exponentialRampToValueAtTime(base * 0.92, t + dur);
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 26;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 24 * scale;
      lfo.connect(lfoGain);
      lfoGain.connect(o.frequency);

      const f1 = ctx.createBiquadFilter();
      f1.type = 'bandpass'; f1.frequency.value = 820 * scale; f1.Q.value = 5;
      const f2 = ctx.createBiquadFilter();
      f2.type = 'bandpass'; f2.frequency.value = 1450 * scale; f2.Q.value = 6;
      const g = ctx.createGain();
      this._env(g, t, vol, 0.025, dur);
      o.connect(f1); o.connect(f2);
      f1.connect(g); f2.connect(g);
      g.connect(this.sfxGain);
      o.start(t); lfo.start(t);
      o.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05);
    } catch {}
  }

  play(name, opts = {}) {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const minGap = {
      hit: 0.045, swing: 0.06, step: 0.11, glass: 0.06, wood: 0.07,
      bleat: 0.16, pickup: 0.06, dash: 0.1, explosion: 0.12,
    }[name] ?? 0.03;
    if (now - (this.lastPlay[name] || -99) < minGap) return;
    this.lastPlay[name] = now;
    const t = now;
    const pitch = opts.pitch || 1;

    switch (name) {
      case 'swing':
        this._noise(t, 0.13, 0.16, 'bandpass', 1300 * pitch, 1.6, null, 420);
        break;
      case 'hit':
        this._osc('sine', 150 * pitch, t, 0.13, 0.48, null, 46);
        this._noise(t, 0.09, 0.32, 'lowpass', 1800 * pitch, 0.8, null, 320);
        this._osc('triangle', 310 * pitch, t, 0.06, 0.18, null, 90);
        break;
      case 'heavyHit':
        this._osc('sawtooth', 110 * pitch, t, 0.24, 0.32, null, 32);
        this._osc('sine', 78 * pitch, t, 0.3, 0.58, null, 28);
        this._noise(t, 0.22, 0.4, 'lowpass', 1200, 1.2, null, 160);
        break;
      case 'dash':
        this._noise(t, 0.2, 0.2, 'bandpass', 700, 1.4, null, 2400);
        break;
      case 'jump':
        this._osc('sine', 220, t, 0.14, 0.16, null, 480);
        break;
      case 'land':
        this._osc('sine', 95, t, 0.11, 0.25, null, 42);
        this._noise(t, 0.08, 0.14, 'lowpass', 700);
        break;
      case 'glass':
        this._noise(t, 0.2, 0.26, 'highpass', 3400, 1.2);
        for (let i = 0; i < 5; i++) {
          this._osc('sine', (2400 + i * 530) * pitch, t + i * 0.022, 0.06, 0.09, null, 1800 + i * 400);
        }
        break;
      case 'wood':
        this._noise(t, 0.18, 0.36, 'bandpass', 520, 2.2, null, 180);
        this._osc('triangle', 140 * pitch, t, 0.15, 0.3, null, 58);
        this._noise(t + 0.03, 0.12, 0.22, 'bandpass', 900, 3);
        break;
      case 'explosion':
        this._noise(t, 0.75, 0.65, 'brown', 900, 0.7, null, 90);
        this._osc('sine', 92, t, 0.65, 0.72, null, 24);
        this._noise(t, 0.3, 0.32, 'lowpass', 2600, 0.8, null, 300);
        break;
      case 'pickup':
        this._osc('triangle', 523.25, t, 0.12, 0.18);
        this._osc('triangle', 659.25, t + 0.07, 0.14, 0.18);
        this._osc('triangle', 783.99, t + 0.14, 0.2, 0.2);
        break;
      case 'heal':
        [440, 554.37, 659.25, 880].forEach((f, i) => this._osc('sine', f, t + i * 0.055, 0.28, 0.16));
        break;
      case 'hurt':
        this._osc('sawtooth', 190, t, 0.16, 0.18, null, 95);
        this.bleat(1.15, 0.32, 0.16);
        break;
      case 'bleat':
        this.bleat(opts.scale || (0.85 + (opts.seed || 0) * 0.3), opts.dur || 0.36, opts.vol || 0.18);
        break;
      case 'slam':
        this._osc('sine', 72, t, 0.38, 0.55, null, 26);
        this._noise(t, 0.32, 0.4, 'lowpass', 620, 1, null, 90);
        break;
      case 'bell':
        [880, 1320, 1760].forEach((f, i) => this._osc('sine', f, t + i * 0.01, 1.1, 0.16 / (i + 1)));
        this._osc('triangle', 440, t, 0.8, 0.14);
        break;
      case 'special':
        this._osc('sawtooth', 130, t, 0.55, 0.26, null, 520);
        this._noise(t, 0.6, 0.26, 'bandpass', 600, 2, null, 3200);
        this.bleat(0.72, 0.7, 0.24);
        break;
      case 'victory':
        [293.66, 369.99, 440, 587.33, 440, 587.33].forEach((f, i) => {
          this._osc('sawtooth', f, t + i * 0.13, 0.28, 0.12);
          this._osc('triangle', f * 2, t + i * 0.13, 0.24, 0.08);
        });
        break;
      case 'defeat':
        [293.66, 277.18, 261.63, 220].forEach((f, i) => this._osc('sawtooth', f, t + i * 0.22, 0.36, 0.14));
        this.bleat(0.7, 0.9, 0.2);
        break;
      case 'click':
        this._osc('triangle', 620, t, 0.05, 0.1, null, 440);
        break;
      case 'error':
        this._osc('square', 150, t, 0.12, 0.09, null, 110);
        break;
    }
  }

  // ----- Музыкальный планировщик (16-е доли джиги / польки в D dorian/minor) -----
  _schedule() {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const lookahead = 0.16;
    while (this.nextNoteTime < this.ctx.currentTime + lookahead) {
      if (this.mode !== 'off') this._playStep(this.step16, this.nextNoteTime);
      const stepDur = 60 / this.bpm / 4;
      this.nextNoteTime += stepDur;
      this.step16 = (this.step16 + 1) % 64;
    }
  }

  _mNote(midi, t, dur, peak, type = 'sawtooth') {
    const freq = 440 * Math.pow(2, (midi - 69) / 12);
    const ctx = this.ctx;
    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    o1.type = type; o2.type = type;
    o1.frequency.value = freq;
    o2.frequency.value = freq * 1.006; // лёгкий расстрой для «гармошечного» звука
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o1.connect(g); o2.connect(g); g.connect(this.musicFilter);
    o1.start(t); o2.start(t);
    o1.stop(t + dur + 0.02); o2.stop(t + dur + 0.02);
  }

  _playStep(step, t) {
    const barStep = step % 16;
    const bar = Math.floor(step / 16); // 0..3
    const roots = [38, 34, 36, 38];   // D2, Bb1, C2, D2
    const root = roots[bar];
    const dest = this.musicFilter;
    const combat = this.mode === 'combat' || this.mode === 'boss';
    const boss = this.mode === 'boss';
    const tempoScale = boss ? 1 : 1;
    if (tempoScale) this.bpm = boss ? 148 : combat ? 136 : 124;

    // Бочка на сильные доли и снейр/бубен на слабые (в бою)
    if (barStep % 4 === 0) {
      this._osc('sine', 118, t, 0.11, combat ? 0.32 : 0.2, dest, 42);
      // Бас оом
      this._mNote(root + (barStep === 8 ? 7 : 0), t, 0.2, combat ? 0.22 : 0.17, 'triangle');
    }
    if (barStep % 4 === 2) {
      this._mNote(root + 12, t, 0.15, 0.11, 'triangle');
      if (combat) this._noise(t, 0.07, 0.12 + this.intensity * 0.06, 'bandpass', 2400, 1.2, dest);
    }
    if (combat && barStep % 2 === 1) {
      this._noise(t, 0.03, 0.04 + this.intensity * 0.03, 'highpass', 7200, 1, dest);
    }

    // Гармонический фон («па» аккордами гармошки)
    if (barStep === 4 || barStep === 12) {
      [root + 24, root + 27, root + 31].forEach((m) => this._mNote(m, t, 0.14, 0.045, 'sawtooth'));
    }

    // Мелодия: D dorian / минор с подъёмом на фа-диезе в конце оборота
    const melodyA = [
      62, 0, 65, 69, 0, 67, 65, 64, 62, 0, 64, 65, 67, 0, 64, 0,
      62, 0, 65, 69, 72, 0, 70, 69, 67, 0, 65, 67, 64, 0, 0, 0,
      60, 0, 64, 67, 69, 0, 67, 65, 64, 0, 62, 64, 65, 67, 69, 0,
      62, 65, 69, 0, 73, 72, 69, 0, 67, 64, 61, 64, 62, 0, 0, 0,
    ];
    const m = melodyA[step];
    const playMelody = this.mode !== 'menu' || barStep % 2 === 0;
    if (m && playMelody) {
      this._mNote(m, t, 0.16, this.mode === 'menu' ? 0.06 : 0.085 + this.intensity * 0.035, 'sawtooth');
      if (boss && barStep % 4 === 0) this._mNote(m - 12, t, 0.18, 0.06, 'square');
    }
  }
}
