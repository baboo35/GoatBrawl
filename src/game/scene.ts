// Главная сцена таверны «Козёл» на Phaser 4.3.0.
// Все спрайты мира и персонажей регистрируются из SVG-ассетов (svgComposer).

import Phaser from 'phaser';
import {
  WORLD,
  ZONES,
  DIFFICULTY,
  type DifficultyDef,
  type DifficultyKey,
  type EnemyTypeKey,
  type WeaponKey,
} from './config';
import { createRng, hashSeed, type Rng } from './rng';
import { registerBakedTextures } from '../assets/svgComposer';
import { GoatRig } from './rig';
import { Fighter, type AttackData, type DamageSource, type FighterOptions, type PlayerInputState } from './fighter';
import { Prop, type PropLayoutKind } from './props';
import {
  ParticlePool,
  FloatingTextPool,
  ProjectilePool,
  ShockwavePool,
  PickupManager,
  PuddleManager,
  type PickupType,
  type ProjectileItem,
  type ShockwaveItem,
} from './fx';
import type { PlayOpts, SfxName } from './audio';
import type { UIController } from './ui';

export interface ArenaBounds {
  left: number;
  right: number;
  index: number;
}

export type GameMode = 'title' | 'playing' | 'paused' | 'victory' | 'gameover';
export type ZoneState = 'roam' | 'fight' | 'cleared';

export interface EndStats {
  score: number;
  best: number;
  maxCombo: number;
  kills: number;
  zone: number;
  zonesTotal: number;
  timeSec: number;
  revives: number;
  rank: string;
  difficulty: string;
}

interface TimerJob {
  t: number;
  real: boolean;
  gameOverOnly?: boolean;
  fn: (() => void) | null;
}

interface RainSlot {
  active: boolean;
  timer: number;
  x: number;
  y: number;
  img: Phaser.GameObjects.Image;
  dmg: number;
}

export interface GoatPhaserGame extends Phaser.Game {
  ui?: UIController;
}

export class TavernScene extends Phaser.Scene {
  public urlSeed: string | null = null;
  public rng!: Rng;
  public fixedDt: number = WORLD.fixedStep;
  public elapsed = 0;
  public realElapsed = 0;
  public accum = 0;

  public ui: UIController | null = null;
  public difficultyKey: DifficultyKey = 'normal';
  public difficulty: DifficultyDef = DIFFICULTY.normal;

  public particles!: ParticlePool;
  public ftexts!: FloatingTextPool;
  public projectiles!: ProjectilePool;
  public shockwaves!: ShockwavePool;
  public pickups!: PickupManager;
  public puddles!: PuddleManager;
  public rainSlots: RainSlot[] = [];

  public fighters: Fighter[] = [];
  public props: Prop[] = [];
  public timers: TimerJob[] = [];
  public player: Fighter | null = null;
  public bossRef: Fighter | null = null;
  public arena: ArenaBounds | null = null;
  public mode: GameMode = 'title';
  public zoneState: ZoneState = 'roam';
  public isAttract = true;
  public victoryTriggered = false;
  public defeatTriggered = false;
  public hitstopTimer = 0;
  public timeScale = 1;
  public slowMoTimer = 0;
  public shakeAmt = 0;
  public cheerTimer = 0;
  public toastCooldown = 0;
  public attractRespawnTimer = 2;
  public barCounterTopY = 236;

  public score = 0;
  public combo = 0;
  public comboTimer = 0;
  public maxCombo = 0;
  public kills = 0;
  public damageTaken = 0;
  public runTime = 0;
  public revives = 0;
  public currentZone = -1;
  public zoneIntroTimer = 1.1;
  public reinforceTimer = 0;
  public spawnQueue: EnemyTypeKey[][] = [];

  public cam!: Phaser.Cameras.Scene2D.Camera;
  public camX = 560;
  public camY = 495;
  public camBaseY = 492;
  public isPortraitView = false;

  private windows: Array<{ beam: Phaser.GameObjects.Image; phase: number }> = [];
  private mainSign: Phaser.GameObjects.Image | null = null;
  private fires: Array<{ x: number; glow: Phaser.GameObjects.Image; flames: Phaser.GameObjects.Image[]; phase: number }> = [];
  private chandeliers: Array<{ ch: Phaser.GameObjects.Image; gl: Phaser.GameObjects.Image; phase: number }> = [];
  private spectators: Array<{ rig: GoatRig; x: number; baseY: number; phase: number }> = [];
  private bartenderRig: GoatRig | null = null;
  private goChevron!: Phaser.GameObjects.Image;
  private barrierImgs: Array<{ img: Phaser.GameObjects.Image; side: number; row: number }> = [];

  private pInput!: PlayerInputState;
  private gamepadPrev: boolean[] = [];
  private _onResizeBound?: () => void;
  private _visHandler?: () => void;
  private _flashTO?: ReturnType<typeof setTimeout>;
  private _readyFrames = 0;
  private _fpsFrames = 0;
  private _fpsTime = 0;
  public fps = 60;

  constructor() {
    super({ key: 'TavernScene' });
  }

  create(): void {
    const params = new URLSearchParams(window.location.search);
    this.urlSeed = params.get('seed');
    this.rng = createRng(this.urlSeed !== null ? hashSeed(this.urlSeed) : 1442);
    this.fixedDt = WORLD.fixedStep;
    this.elapsed = 0;
    this.realElapsed = 0;
    this.accum = 0;

    this.ui = (this.game as GoatPhaserGame).ui || null;
    this.difficultyKey = 'normal';
    this.difficulty = DIFFICULTY.normal;

    // Регистрация заранее растеризованных SVG-текстур в Phaser
    registerBakedTextures(this);

    this.particles = new ParticlePool(this, 300);
    this.ftexts = new FloatingTextPool(this, 34);
    this.projectiles = new ProjectilePool(this, 28);
    this.shockwaves = new ShockwavePool(this, 14);
    this.pickups = new PickupManager(this, 28);
    this.puddles = new PuddleManager(this, 12);

    this.rainSlots = [];
    for (let i = 0; i < 14; i++) {
      const img = this.add.image(0, 0, 'warn-circle').setVisible(false);
      img.setDepth(5);
      this.rainSlots.push({ active: false, timer: 0, x: 0, y: 0, img, dmg: 12 });
    }

    this.fighters = [];
    this.props = [];
    this.timers = [];
    this.player = null;
    this.bossRef = null;
    this.arena = null;
    this.mode = 'title';
    this.isAttract = true;
    this.victoryTriggered = false;
    this.defeatTriggered = false;
    this.hitstopTimer = 0;
    this.timeScale = 1;
    this.slowMoTimer = 0;
    this.shakeAmt = 0;
    this.cheerTimer = 0;
    this.toastCooldown = 0;
    this.attractRespawnTimer = 2;

    this._buildTavernWorld();
    this._buildBarriers();
    this._buildInputState();

    this.cam = this.cameras.main;
    this.cam.setBackgroundColor('#1a0e08');
    this.camX = 560;
    this.camY = 495;
    this._onResize();

    this.scale.on('resize', this._onResize, this);
    this._onResizeBound = () => this._onResize();
    window.addEventListener('resize', this._onResizeBound);

    this._visHandler = () => {
      if (document.visibilityState === 'hidden' && this.mode === 'playing' && !this.isAttract) {
        if (this.ui) this.ui.pauseGame(true);
      }
    };
    document.addEventListener('visibilitychange', this._visHandler);
    this.events.once('shutdown', () => {
      if (this._onResizeBound) window.removeEventListener('resize', this._onResizeBound);
      if (this._visHandler) document.removeEventListener('visibilitychange', this._visHandler);
    });

    this._startAttract();

    this._readyFrames = 0;
    this._fpsFrames = 0;
    this._fpsTime = 0;
    this.fps = 60;
  }

  // ================= ПОСТРОЕНИЕ МИРА =================
  private _buildTavernWorld(): void {
    const farS = 0.88;
    const farMaxX = WORLD.width * farS + 1900;
    for (let x = -700; x < farMaxX; x += 768) {
      const t = this.add.image(x, 412, 'wall-tile').setOrigin(0, 1);
      t.setScrollFactor(farS, 1);
      t.setDepth(-800);
    }
    for (let x = -700; x < farMaxX; x += 768) {
      const t = this.add.image(x, -106, 'wall-tile').setOrigin(0, 1);
      t.setScrollFactor(farS, 1);
      t.setDepth(-810);
    }
    for (let x = -700; x < farMaxX; x += 512) {
      const b = this.add.image(x, -102, 'beam-horizontal').setOrigin(0, 0);
      b.setScrollFactor(farS, 1);
      b.setDepth(-760);
    }

    this.windows = [];
    for (let x = 120, i = 0; x < farMaxX - 200; x += 760, i++) {
      const win = this.add.image(x, 306, 'window-arch').setOrigin(0.5, 1);
      win.setScrollFactor(0.9, 1).setDepth(-730);
      const beam = this.add.image(x + 10, 220, 'moonbeam').setOrigin(0.5, 0);
      beam.setScrollFactor(0.9, 1).setDepth(-720).setBlendMode('ADD').setAlpha(0.42);
      beam.setRotation(-0.26).setScale(1.3, 1.15);
      this.windows.push({ beam, phase: i * 1.7 });
      const paint = this.add.image(x + 360, 250, `painting-${i % 3}`).setOrigin(0.5, 0.5);
      paint.setScrollFactor(0.9, 1).setDepth(-730);
      if (i % 2 === 0) {
        const shelf = this.add.image(x + 250, 335, 'shelf-unit').setOrigin(0.5, 1);
        shelf.setScrollFactor(0.9, 1).setDepth(-735).setScale(0.92);
      } else {
        const tr = this.add.image(x + 255, 280, 'horns-trophy').setOrigin(0.5, 0.5);
        tr.setScrollFactor(0.9, 1).setDepth(-730);
        const db = this.add.image(x + 395, 325, 'dartboard').setOrigin(0.5, 0.5);
        db.setScrollFactor(0.9, 1).setDepth(-730);
      }
    }

    for (let x = -600; x < WORLD.width + 800; x += 512) {
      for (let r = 0; r < 5; r++) {
        const y = 405 + r * 256;
        const t = this.add.image(x, y, r === 0 ? 'floor-tile' : (r % 2 ? 'floor-front' : 'floor-tile')).setOrigin(0, 0);
        t.setDepth(-1000).setScrollFactor(1, 1);
        if (r > 1) t.setAlpha(0.88);
      }
    }
    const skirt = this.add.rectangle(WORLD.width / 2, 409, WORLD.width + 1200, 18, 0x261409);
    skirt.setDepth(-990);

    for (let x = 180; x < WORLD.width + 200; x += 520) {
      const pool = this.add.image(x, 548, 'glow-radial').setScale(2.6, 1.35);
      pool.setBlendMode('ADD').setAlpha(0.28).setDepth(-980);
    }

    this.add.image(120, 408, 'bar-counter').setOrigin(0, 1).setDepth(392).setScale(0.92);
    this.add.image(120 + 700 * 0.92, 408, 'bar-counter').setOrigin(0, 1).setDepth(392).setScale(0.92);

    this.mainSign = this.add.image(575, -92, 'sign-tavern').setOrigin(0.5, 0).setDepth(340).setScale(0.86);

    for (let x = 40; x < WORLD.width; x += 265) {
      const b = this.add.image(x, 410, 'beam-vertical').setOrigin(0.5, 1);
      b.setDepth(395).setScale(0.85, 0.93).setAlpha(0.92);
    }
    for (let x = -200; x < WORLD.width + 400; x += 1000) {
      this.add.image(x, -12, 'beam-horizontal').setOrigin(0, 0).setDepth(390).setScale(1.2, 0.85);
    }

    this.fires = [];
    [1285, 2310, 3395].forEach((fx, idx) => {
      this.add.image(fx, 412, 'fireplace').setOrigin(0.5, 1).setDepth(397);
      const glow = this.add.image(fx, 350, 'glow-radial').setScale(2.4).setBlendMode('ADD').setAlpha(0.5).setDepth(396);
      const flames: Phaser.GameObjects.Image[] = [];
      for (let k = 0; k < 3; k++) {
        const fl = this.add.image(fx + (k - 1) * 28, 306, `flame-${k}`).setOrigin(0.5, 1).setDepth(399 + k * 0.1).setScale(0.86, 0.92);
        fl.setAlpha(0.96);
        flames.push(fl);
      }
      this.fires.push({ x: fx, glow, flames, phase: idx * 2.1 });
    });

    [830, 1760, 2760, 3800].forEach((x, i) => {
      this.add.image(x, 350, 'shelf-unit').setOrigin(0.5, 1).setDepth(398).setScale(0.8);
      this.add.image(x + 150, 258, `painting-${(i + 1) % 3}`).setOrigin(0.5, 0.5).setDepth(397);
    });

    this.add.rectangle(3900, 140, 64, 230, 0x6f1d2c).setDepth(391);
    this.add.rectangle(4230, 140, 64, 230, 0x6f1d2c).setDepth(391);
    this.add.image(4065, -70, 'sign-tavern').setOrigin(0.5, 0).setDepth(342).setScale(0.62);

    this.chandeliers = [];
    for (let x = 260; x < WORLD.width + 300; x += 640) {
      const ch = this.add.image(x, -60, 'chandelier').setOrigin(0.5, 0).setScale(0.88).setDepth(1700);
      const gl = this.add.image(x, 45, 'glow-radial').setScale(1.9).setBlendMode('ADD').setAlpha(0.36).setDepth(1701);
      this.chandeliers.push({ ch, gl, phase: x * 0.013 });
    }

    this.spectators = [];
    const specDefs: Array<[number, 'patronA' | 'patronB' | 'drunk', number]> = [
      [1505, 'patronA', 0], [1562, 'patronB', 1], [2030, 'drunk', 2],
      [2485, 'patronB', 3], [2545, 'patronA', 4], [2895, 'patronB', 5],
      [3655, 'patronA', 6], [3715, 'patronB', 7],
    ];
    specDefs.forEach(([sx, st, i]) => {
      const sy = 418 + (i % 2) * 6;
      const rig = new GoatRig(this, st, { scale: 0.82, x: sx, y: sy, facing: i % 2 ? -1 : 1, phase: i * 1.3 });
      rig.setWeapon('mug');
      this.spectators.push({ rig, x: sx, baseY: sy, phase: i * 1.3 });
    });

    this.bartenderRig = new GoatRig(this, 'patronB', { scale: 0.88, x: 365, y: 398, facing: 1 });
    this.bartenderRig.root.setDepth(391);

    this.goChevron = this.add.image(0, 0, 'chevron').setVisible(false).setDepth(1800).setScale(0.9);
  }

  private _buildBarriers(): void {
    this.barrierImgs = [];
    for (let side = 0; side < 2; side++) {
      for (let k = 0; k < 3; k++) {
        const img = this.add.image(0, 0, 'barrier').setVisible(false);
        img.setOrigin(0.5, 1).setScale(0.86);
        this.barrierImgs.push({ img, side, row: k });
      }
    }
  }

  private _setBarriers(arena: ArenaBounds | null): void {
    for (const b of this.barrierImgs) {
      if (!arena) { b.img.setVisible(false); continue; }
      const x = b.side === 0 ? arena.left + 6 : arena.right - 6;
      const y = 456 + b.row * 92;
      b.img.setPosition(x, y);
      b.img.setScale(0.62);
      b.img.setDepth(y + 40);
      b.img.setVisible(true);
      b.img.setAlpha(1);
    }
  }

  // ================= ВВОД =================
  private _buildInputState(): void {
    this.pInput = {
      moveX: 0, moveY: 0, lightPressed: false, heavyPressed: false,
      jumpPressed: false, dashPressed: false, specialPressed: false, dropPressed: false,
    };
    this.gamepadPrev = new Array(18).fill(false);
  }

  private _readInput(): PlayerInputState {
    const inp = this.pInput;
    const ext = this.ui ? this.ui.getInputSnapshot() : { moveX: 0, moveY: 0, presses: {} };
    let mx = ext.moveX || 0;
    let my = ext.moveY || 0;
    const pr = ext.presses as Partial<Record<string, boolean>>;
    let l = Boolean(pr.light);
    let h = Boolean(pr.heavy);
    let j = Boolean(pr.jump);
    let d = Boolean(pr.dash);
    let s = Boolean(pr.special);
    const q = Boolean(pr.drop);

    try {
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      for (let i = 0; i < pads.length; i++) {
        const gp = pads[i];
        if (!gp) continue;
        const dz = (v: number) => (Math.abs(v) < 0.24 ? 0 : v);
        mx += dz(gp.axes[0] || 0) + ((gp.buttons[15]?.pressed ? 1 : 0) - (gp.buttons[14]?.pressed ? 1 : 0));
        my += dz(gp.axes[1] || 0) + ((gp.buttons[13]?.pressed ? 1 : 0) - (gp.buttons[12]?.pressed ? 1 : 0));
        const btn = (idx: number) => Boolean(gp.buttons[idx]?.pressed);
        if (btn(2) && !this.gamepadPrev[2]) l = true;
        if (btn(3) && !this.gamepadPrev[3]) h = true;
        if (btn(0) && !this.gamepadPrev[0]) j = true;
        if ((btn(5) || btn(4)) && !(this.gamepadPrev[5] || this.gamepadPrev[4])) d = true;
        if (btn(1) && !this.gamepadPrev[1]) s = true;
        if (btn(9) && !this.gamepadPrev[9] && this.ui) {
          if (this.mode === 'playing') this.ui.pauseGame();
          else if (this.mode === 'paused') this.ui.resumeGame();
        }
        for (let b = 0; b < 18; b++) this.gamepadPrev[b] = btn(b);
        break;
      }
    } catch {}

    inp.moveX = Math.max(-1, Math.min(1, mx));
    inp.moveY = Math.max(-1, Math.min(1, my));
    inp.lightPressed = l;
    inp.heavyPressed = h;
    inp.jumpPressed = j;
    inp.dashPressed = d;
    inp.specialPressed = s;
    inp.dropPressed = q;
    return inp;
  }

  // ================= СБРОС И ЗАПУСК =================
  private _clearEntities(): void {
    for (const f of this.fighters) f.destroy();
    this.fighters.length = 0;
    for (const p of this.props) p.destroy();
    this.props.length = 0;
    for (const t of this.timers) t.fn = null;
    this.timers.length = 0;
    for (const r of this.rainSlots) { r.active = false; r.img.setVisible(false); }
    this.particles.clear();
    this.ftexts.clear();
    this.projectiles.clear();
    this.shockwaves.clear();
    this.pickups.clear();
    this.puddles.clear();
    this._setBarriers(null);
    this.goChevron.setVisible(false);
    this.arena = null;
    this.bossRef = null;
    this.player = null;
    if (this.ui) this.ui.hideBossBar();
  }

  private _spawnFighter(opts: FighterOptions): Fighter {
    const f = new Fighter(this, opts);
    this.fighters.push(f);
    if (f.isPlayer) this.player = f;
    if (f.boss) {
      this.bossRef = f;
      if (this.ui) this.ui.showBossBar(f);
    }
    return f;
  }

  private _buildRunProps(): void {
    const layouts: Array<[PropLayoutKind, number, number]> = [
      ['table', 340, 610], ['chair', 255, 596], ['chair', 420, 616], ['table', 690, 470],
      ['barrel', 140, 604], ['barrel', 815, 612], ['barrel', 520, 628],
      ['table', 1080, 606], ['chair', 1000, 595], ['barrel', 1210, 466], ['table', 1580, 474],
      ['barrel-red', 1435, 604], ['barrel', 1690, 614], ['chair', 1610, 618], ['barrel', 1280, 622],
      ['table', 1960, 474], ['chair', 1890, 468], ['barrel', 1915, 618], ['table', 2440, 604],
      ['barrel-red', 2235, 612], ['barrel', 2605, 472], ['chair', 2500, 590], ['table', 2230, 478],
      ['table', 2860, 474], ['barrel', 2885, 614], ['barrel-red', 3070, 608], ['barrel-red', 3220, 472],
      ['table', 3350, 608], ['chair', 3290, 622], ['barrel', 3445, 474], ['barrel', 2795, 478],
      ['barrel', 3640, 616], ['barrel', 4295, 614], ['barrel-red', 4310, 464],
    ];
    for (const [kind, x, y] of layouts) this.props.push(new Prop(this, kind, x, y));
    this.pickups.spawn('bottle', 300, 552, false);
    this.pickups.spawn('broom', 1290, 558, false);
    this.pickups.spawn('stool', 2080, 556, false);
    this.pickups.spawn('bottle', 2910, 552, false);
  }

  private _startAttract(): void {
    this._clearEntities();
    this.isAttract = true;
    this.mode = 'title';
    this.rng = createRng(this.urlSeed !== null ? hashSeed(this.urlSeed) + 99 : 90210);
    this.arena = { left: 940, right: 1420, index: 0 };
    this._buildRunProps();
    const charIdx = this.ui ? this.ui.save.selectedChar : 0;
    this._spawnFighter({ isPlayer: true, charIndex: charIdx, x: 1090, y: 556, facing: 1 });
    this._spawnFighter({ enemyType: 'drunk', x: 1230, y: 545, facing: -1, z: 180 });
    this._spawnFighter({ enemyType: 'charger', x: 1300, y: 590, facing: -1, z: 200 });
    this._spawnFighter({ enemyType: 'drunk', x: 1160, y: 625, facing: -1, z: 150 });
    this.camX = 1090;
    this.camY = 495;
    if (this.ui && this.ui.sound) this.ui.sound.setMode('menu');
  }

  startRun(charIndex: number, difficultyKey: DifficultyKey = 'normal'): void {
    this._clearEntities();
    this.difficultyKey = difficultyKey === 'hot' ? 'hot' : 'normal';
    this.difficulty = DIFFICULTY[this.difficultyKey];
    const runSalt = this.urlSeed !== null ? hashSeed(this.urlSeed) : ((performance.now() * 1000) >>> 0);
    this.rng = createRng(runSalt);
    this._buildRunProps();

    this.isAttract = false;
    this.mode = 'playing';
    this.score = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.maxCombo = 0;
    this.kills = 0;
    this.damageTaken = 0;
    this.runTime = 0;
    this.revives = 0;
    this.currentZone = -1;
    this.zoneState = 'roam';
    this.arena = null;
    this.zoneIntroTimer = 1.1;
    this.reinforceTimer = 0;
    this.spawnQueue = [];
    this.victoryTriggered = false;
    this.defeatTriggered = false;
    this.timeScale = 1;
    this.slowMoTimer = 0;
    this.hitstopTimer = 0;
    this.cheerTimer = 0;

    const p = this._spawnFighter({ isPlayer: true, charIndex, x: 205, y: 550, facing: 1 });
    p.iframe = 1.5;
    this.camX = 420;
    this.camY = 495;
    this.accum = 0;

    if (this.ui) {
      this.ui.hideBossBar();
      this.ui.refreshWavePips(-1, 'roam');
      this.ui.hideObjectiveHint();
      this.ui.notify('Добро пожаловать в «Козла»! Подбери бутылку с пола и бей козлов.', 4.2);
    }
    if (this.ui && this.ui.sound) { this.ui.sound.setMode('combat'); this.ui.sound.play('bell'); }
  }

  returnToTitle(): void {
    this._startAttract();
  }

  // ================= ДИРЕКТОР ЗАВАРУХ =================
  private _updateDirector(dt: number): void {
    if (this.victoryTriggered || this.defeatTriggered) return;

    if (this.isAttract) {
      let aliveEnemies = 0;
      for (const f of this.fighters) if (!f.isPlayer && !f.dead) aliveEnemies++;
      if (aliveEnemies === 0) {
        this.attractRespawnTimer -= dt;
        if (this.attractRespawnTimer <= 0) {
          this.attractRespawnTimer = 1.5;
          const types: EnemyTypeKey[] = ['drunk', this.rng.chance(0.5) ? 'charger' : 'chef'];
          for (const tp of types) {
            const side = this.rng.chance(0.5) ? -1 : 1;
            this._spawnFighter({
              enemyType: tp,
              x: 1180 + side * this.rng.range(80, 150),
              y: this.rng.range(460, 625),
              z: 280,
              facing: -side,
            });
          }
          if (this.player && this.player.dead) {
            this.player.destroy();
            const idx = this.fighters.indexOf(this.player);
            if (idx >= 0) this.fighters.splice(idx, 1);
            this.player = null;
            const hero = this._spawnFighter({
              isPlayer: true,
              charIndex: this.ui ? this.ui.save.selectedChar : 0,
              x: 1080,
              y: 555,
              z: 220,
              facing: 1,
            });
            hero.iframe = 1;
          }
        }
      }
      return;
    }

    if (this.zoneState === 'roam') {
      const nextZ = this.currentZone + 1;
      if (nextZ === 0) {
        this.zoneIntroTimer -= dt;
        if (this.zoneIntroTimer <= 0) this._triggerZone(0);
      } else if (nextZ < ZONES.length) {
        if (this.ui) this.ui.showObjectiveHint(nextZ === 4 ? 'К барону в дальний зал →' : 'Иди вправо к следующей заварухе →');
        this.goChevron.setVisible(true);
        const gx = this.arena ? this.arena.right - 70 : ZONES[nextZ].triggerX + 40;
        this.goChevron.setPosition(gx + Math.sin(this.elapsed * 5) * 12, 414 + Math.sin(this.elapsed * 5) * 6);
        if (this.player && this.player.x >= ZONES[nextZ].triggerX) {
          this._triggerZone(nextZ);
        }
      }
      return;
    }

    if (this.zoneState === 'fight') {
      this.goChevron.setVisible(false);
      let aliveEnemies = 0;
      for (let i = 0; i < this.fighters.length; i++) {
        const f = this.fighters[i];
        if (!f.isPlayer && !f.dead) aliveEnemies++;
      }
      if (aliveEnemies === 0) {
        if (this.spawnQueue.length > 0) {
          this.reinforceTimer -= dt;
          if (this.reinforceTimer <= 0) {
            const next = this.spawnQueue.shift();
            if (next) this._spawnGroup(next);
            this.reinforceTimer = 1.35;
            if (this.spawnQueue.length > 0 && this.ui) this.ui.notify('Подкрепление лезет из всех дверей!', 2.2);
          }
        } else if (!this.bossRef) {
          this._zoneCleared();
        }
      } else {
        this.reinforceTimer = 0.85;
      }
    }
  }

  _triggerZone(idx: number): void {
    const zone = ZONES[idx];
    this.currentZone = idx;
    this.zoneState = 'fight';
    this.goChevron.setVisible(false);
    if (this.ui) {
      this.ui.hideObjectiveHint();
      this.ui.showZoneBanner(`ЗАВАРУХА ${idx + 1} / ${ZONES.length}`, zone.title, zone.sub, 3.1);
      this.ui.notify(zone.tip, 6.2);
      this.ui.refreshWavePips(idx, 'fight');
    }
    this.arena = { left: zone.left, right: zone.right, index: idx };
    this._setBarriers(this.arena);
    this.soundPlay('bell');
    this.cheerTimer = 1.5;

    this.spawnQueue = zone.groups.map((g) => g.slice());
    const first = this.spawnQueue.shift();
    if (first) this._spawnGroup(first);
    this.reinforceTimer = 1.2;
    if (idx === 4 && this.ui && this.ui.sound) this.ui.sound.setMode('boss');
  }

  private _spawnGroup(types: EnemyTypeKey[]): void {
    const arena = this.arena || { left: 120, right: 1050, index: 0 };
    const p = this.player;
    for (let i = 0; i < types.length; i++) {
      const type = types[i];
      let x = arena.left + 110 + (i / Math.max(1, types.length - 1 || 1)) * (arena.right - arena.left - 220);
      if (types.length === 1) x = (p && p.x < (arena.left + arena.right) / 2) ? arena.right - 170 : arena.left + 170;
      for (let tries = 0; tries < 6 && p && Math.abs(x - p.x) < 235; tries++) {
        x = arena.left + 90 + this.rng.next() * (arena.right - arena.left - 180);
      }
      x = Math.max(arena.left + 70, Math.min(arena.right - 70, x));
      const y = this.rng.range(WORLD.minY + 14, WORLD.maxY - 12);
      const face = p && p.x < x ? -1 : 1;
      const f = this._spawnFighter({ enemyType: type, x, y, z: 370 + i * 30, facing: face });
      f.setState('spawn', 2);
      f.vz = -60;
    }
    this.soundPlay('bleat', { scale: 0.85, dur: 0.35 });
  }

  private _zoneCleared(): void {
    if (this.zoneState !== 'fight') return;
    const idx = this.currentZone;
    this.zoneState = 'roam';
    this.arena = null;
    this._setBarriers(null);
    this.cheerTimer = 4.5;
    const bonus = Math.round(400 * (idx + 1) * this.difficulty.scoreMult);
    this.addScore(bonus);
    this.soundPlay('bell');
    this.soundPlay('victory');

    const px = this.player ? this.player.x : ZONES[idx].left + 200;
    this.pickups.spawn('ale', Math.min(px + 90, ZONES[idx].right - 80), 560, false);
    if (idx === 1 || idx === 3) this.pickups.spawn('cheese', Math.min(px + 145, ZONES[idx].right - 60), 595, false);
    if (idx === 3) this.pickups.spawn('cleaver', Math.min(px + 60, ZONES[idx].right - 50), 520, false);

    if (this.ui) {
      this.ui.showZoneBanner('ЗАЛ ЧИСТ!', `+${bonus} очков`, idx === 3 ? 'Перед бароном бармен даёт сыр, эль и тесак!' : 'Передохни, подбери угощение и иди дальше →', 2.6);
      this.ui.refreshWavePips(idx, 'cleared');
    }
  }

  // ================= БОЕВАЯ СИСТЕМА =================
  findNearestOpponent(fighter: Fighter, maxDist = 500): Fighter | null {
    let best: Fighter | null = null;
    let bestD = maxDist * maxDist;
    for (let i = 0; i < this.fighters.length; i++) {
      const f = this.fighters[i];
      if (f === fighter || f.dead || f.team === fighter.team || f.state === 'down') continue;
      const dx = f.x - fighter.x;
      const dy = (f.y - fighter.y) * 1.8;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD) { bestD = d2; best = f; }
    }
    return best;
  }

  meleeSweep(attacker: Fighter, a: AttackData): number {
    const cx = a.bothSides ? attacker.x : attacker.x + attacker.facing * (a.reach || 108) * 0.48;
    const cy = attacker.y;
    const rx = a.bothSides ? (a.reach || 160) : (a.rx || (a.reach || 108) * 0.66);
    const ry = a.ry || 44;
    let hits = 0;

    for (let i = 0; i < this.fighters.length; i++) {
      const f = this.fighters[i];
      if (f === attacker || f.dead || f.team === attacker.team) continue;
      if (f.state === 'down' || f.state === 'getup') continue;
      if (attacker.swingHits.has(f.id)) continue;
      const ex = (f.x - cx) / rx;
      const ey = (f.y - cy) / ry;
      if (ex * ex + ey * ey > 1) continue;
      if (Math.abs(f.z - Math.max(0, attacker.z * 0.65)) > 118) continue;

      attacker.swingHits.add(f.id);
      const dirX = a.radial ? (f.x >= attacker.x ? 1 : -1) : attacker.facing;
      const ok = f.takeDamage(a.dmg, {
        attacker,
        dirX,
        kb: a.kb || 180,
        vz: a.vz || 0,
        kd: Boolean(a.kd),
        heavy: Boolean(a.heavy),
        breakArmor: Boolean(a.breakArmor),
        fromSpecial: Boolean(a.fromSpecial),
      });
      if (ok) hits++;
    }

    for (let i = 0; i < this.props.length; i++) {
      const pr = this.props[i];
      if (pr.dead || pr.destroyed) continue;
      if (attacker.swingHits.has(-pr.id)) continue;
      if (attacker.z > 85) continue;
      if (Math.abs(pr.x - cx) < rx + pr.rx * 0.62 && Math.abs(pr.y - cy) < ry + pr.ry) {
        attacker.swingHits.add(-pr.id);
        pr.takeDamage(a.dmg * (a.heavy ? 1.35 : 1.05), attacker.facing);
        hits++;
      }
    }

    if (attacker.team === 0) {
      const projs = this.projectiles.items;
      for (let i = 0; i < projs.length; i++) {
        const p = projs[i];
        if (!p.active || p.fromPlayer) continue;
        if (Math.abs(p.x - cx) < rx + 12 && Math.abs(p.y - cy) < ry + 10 && p.z > attacker.z - 20 && p.z < attacker.z + 190) {
          this.projectiles.deactivate(p);
          this.particles.burst('glass', p.x, p.y, Math.max(30, p.z), 14, 1);
          this.soundPlay('glass');
          this.ftexts.show(p.x, p.y - p.z - 40, 'ОТБИТО!', '#9df5cf', 1.05, 0.85);
          this.addScore(40);
          if (this.player) this.player.rage = Math.min(100, this.player.rage + 5);
          hits++;
        }
      }
    }

    if (hits > 0) {
      this.hitstop(a.heavy ? 0.068 : 0.034);
      this.shake(a.heavy ? 9 : 4.5);
    } else if (a.heavy) {
      this.shake(2.5);
    }
    return hits;
  }

  onPlayerHitLanded(victim: Fighter, dmg: number, _heavy: boolean): void {
    this.combo += 1;
    this.comboTimer = 2.7;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    const mult = 1 + Math.min(this.combo, 40) * 0.05;
    this.addScore(Math.round(dmg * 5 * mult * this.difficulty.scoreMult));
    if (this.combo === 8 || this.combo === 16 || this.combo === 30) {
      this.cheerTimer = 3;
      this.comicWord(victim.x, victim.y - 210, this.combo >= 30 ? 'ЛЕГЕНДА «КОЗЛА»!' : 'ПУБЛИКА РЕВЁТ!', '#ffe27a', 1.15);
      this.soundPlay('bleat', { scale: 1.2, dur: 0.4 });
    }
  }

  onPlayerDamaged(dmg: number, _src: DamageSource): void {
    this.damageTaken += dmg;
    this.combo = 0;
    this.comboTimer = 0;
    this.shake(10);
    this.flashScreen(0.2, '#d92f1d');
    if (this.ui) this.ui.pulseHpDamage();
  }

  onPlayerSpecial(player: Fighter): void {
    this.cheerTimer = 3;
    this.comicWord(player.x, player.y - 215, player.specialName.toUpperCase(), '#ffd34d', 1.15);
  }

  onFighterKilled(fighter: Fighter, _src: DamageSource): void {
    this.particles.burst('foam', fighter.x, fighter.y, 70, 18, 1.2);
    if (fighter.isPlayer) {
      if (this.defeatTriggered) return;
      this.defeatTriggered = true;
      this.slowMoTimer = 1.1;
      this.soundPlay('defeat');
      this.timers.push({ t: 1.45, real: true, gameOverOnly: true, fn: () => this._finishGameOver() });
      return;
    }

    this.kills += 1;
    const pts = Math.round((fighter.scoreValue || 150) * (1 + Math.min(this.combo, 30) * 0.04) * this.difficulty.scoreMult);
    this.addScore(pts);
    this.ftexts.show(fighter.x, fighter.y - 195, `+${pts}`, '#ffe27a', 1.1, 1.0);
    this.soundPlay('bleat', { scale: this.bossScale(fighter), dur: 0.6, vol: 0.22 });
    this.cheerTimer = 3.5;
    this.hitstop(0.09);
    this.shake(11);

    if (fighter.boss && !this.victoryTriggered) {
      this.bossRef = null;
      if (this.ui) this.ui.hideBossBar();
      this._triggerVictory();
    }
  }

  bossScale(f: Fighter): number {
    return f.boss ? 0.55 : 0.9;
  }

  private _triggerVictory(): void {
    this.victoryTriggered = true;
    this.zoneState = 'cleared';
    this.arena = null;
    this._setBarriers(null);
    this.goChevron.setVisible(false);
    this.slowMoTimer = 1.6;
    this.soundPlay('victory');
    this.soundPlay('bell');
    this.cheerTimer = 20;
    this.flashScreen(0.4, '#fff1b8');
    if (this.ui) {
      this.ui.showZoneBanner('БАРОН ПОВЕРЖЕН!', '«Козёл» теперь твой!', 'Публикуй тост и поднимай кружку!', 3.5);
      this.ui.refreshWavePips(4, 'done');
    }
    for (const f of this.fighters) {
      if (!f.isPlayer && !f.dead) f.flee = true;
    }
    if (this.player) {
      this.player.hp = Math.max(1, this.player.hp);
      this.player.setState('cheer', 99);
    }
    for (let i = 0; i < 7; i++) {
      this.timers.push({
        t: 0.15 + i * 0.22,
        real: true,
        fn: () => {
          const cx = this.camX - 380 + this.rng.next() * 760;
          this.particles.burst('confetti', cx, 560, 120, 34, 1.4);
        },
      });
    }
    this.timers.push({ t: 2.05, real: true, fn: () => this._finishVictory() });
  }

  private _finishVictory(): void {
    this.mode = 'victory';
    this.timeScale = 1;
    const save = this.ui ? this.ui.save : null;
    let isRecord = false;
    if (save) {
      if (this.score > save.bestScore) { save.bestScore = this.score; isRecord = true; }
      if (this.maxCombo > save.bestCombo) save.bestCombo = this.maxCombo;
      save.wins = (save.wins || 0) + 1;
      if (this.ui) this.ui.saveNow();
    }
    if (this.ui) {
      if (this.ui.sound) this.ui.sound.setMode('menu');
      this.ui.showEndScreen(true, this._buildEndStats(), isRecord);
    }
  }

  private _finishGameOver(): void {
    this.mode = 'gameover';
    this.timeScale = 1;
    let isRecord = false;
    const save = this.ui ? this.ui.save : null;
    if (save) {
      if (this.score > save.bestScore) { save.bestScore = this.score; isRecord = true; }
      if (this.maxCombo > save.bestCombo) save.bestCombo = this.maxCombo;
      if (this.ui) this.ui.saveNow();
    }
    if (this.ui) {
      if (this.ui.sound) this.ui.sound.setMode('menu');
      this.ui.showEndScreen(false, this._buildEndStats(), isRecord);
    }
  }

  private _buildEndStats(): EndStats {
    return {
      score: Math.round(this.score),
      best: this.ui ? this.ui.save.bestScore : this.score,
      maxCombo: this.maxCombo,
      kills: this.kills,
      zone: this.currentZone + 1,
      zonesTotal: ZONES.length,
      timeSec: Math.round(this.runTime),
      revives: this.revives,
      rank: this._calcRank(),
      difficulty: this.difficulty.label,
    };
  }

  private _calcRank(): string {
    if (this.defeatTriggered && this.mode !== 'victory' && !this.victoryTriggered) return '—';
    if (!this.victoryTriggered) return 'D';
    if (this.revives === 0 && this.damageTaken < 140 && this.runTime < 360) return 'S';
    if (this.revives <= 1 && this.kills >= 20) return 'A';
    return 'B';
  }

  reviveOnCurrentZone(): boolean {
    if (!this.player || !this.defeatTriggered) return false;
    const idx = Math.max(0, this.currentZone);
    for (let i = this.fighters.length - 1; i >= 0; i--) {
      const f = this.fighters[i];
      if (!f.isPlayer) { f.destroy(); this.fighters.splice(i, 1); }
    }
    this.projectiles.clear();
    this.shockwaves.clear();
    this.puddles.clear();
    for (const r of this.rainSlots) { r.active = false; r.img.setVisible(false); }
    this.timers = this.timers.filter((t) => !t.gameOverOnly);

    this.defeatTriggered = false;
    this.victoryTriggered = false;
    this.timeScale = 1;
    this.slowMoTimer = 0;
    this.revives += 1;
    this.score = Math.floor(this.score * 0.85);

    const zone = ZONES[idx];
    const arena: ArenaBounds = { left: zone.left, right: zone.right, index: idx };
    this.arena = arena;
    this._setBarriers(arena);
    this.player.dead = false;
    this.player.flee = false;
    this.player.hp = this.player.maxHp;
    this.player.stamina = 100;
    this.player.rage = Math.max(50, this.player.rage * 0.5);
    this.player.x = arena.left + 150;
    this.player.y = 555;
    this.player.z = 0;
    this.player.vz = 0;
    this.player.kx = 0;
    this.player.ky = 0;
    this.player.iframe = 2.0;
    this.player.facing = 1;
    this.player.setState('idle', 0);
    this.player.rig.setAlpha(1);

    this.zoneState = 'fight';
    this.bossRef = null;
    if (this.ui) this.ui.hideBossBar();
    this.spawnQueue = zone.groups.map((g) => g.slice());
    const first = this.spawnQueue.shift();
    if (first) this._spawnGroup(first);
    this.mode = 'playing';
    this.pickups.spawn('ale', this.player.x + 90, 590, false);
    this.cheerTimer = 2;
    if (idx === 4 && this.ui && this.ui.sound) this.ui.sound.setMode('boss');
    else if (this.ui && this.ui.sound) this.ui.sound.setMode('combat');
    if (this.ui) {
      this.ui.refreshWavePips(idx, 'fight');
      this.ui.notify('Ещё кружка! Зона начинается заново — дерзай!', 3.5);
    }
    return true;
  }

  // ================= СНАРЯДЫ, ВОЛНЫ, ВЗРЫВЫ =================
  onProjectileStep(p: ProjectileItem): boolean {
    for (let i = 0; i < this.fighters.length; i++) {
      const f = this.fighters[i];
      if (f.dead || f.state === 'down' || f.state === 'getup') continue;
      if (p.fromPlayer ? f.team === 0 : f.team !== 0) continue;
      if (Math.abs(f.x - p.x) > 36) continue;
      if (Math.abs(f.y - p.y) > 30) continue;
      const top = f.z + 178 * f.scale;
      const bot = f.z - 8;
      if (p.z < bot || p.z > top) continue;
      const dirX = Math.sign(p.vx) || 1;
      f.takeDamage(p.dmg, {
        attacker: p.fromPlayer ? this.player : null,
        dirX,
        kb: 270,
        vz: 150,
        kd: p.dmg >= 30,
        heavy: true,
      });
      this.particles.burst('glass', p.x, p.y, Math.max(20, p.z), 14, 1);
      this.soundPlay('glass');
      return true;
    }

    if (!p.rain && p.z < 96) {
      for (let i = 0; i < this.props.length; i++) {
        const pr = this.props[i];
        if (pr.dead || pr.destroyed || !pr.solid) continue;
        if (Math.abs(pr.x - p.x) < pr.rx * 0.85 && Math.abs(pr.y - p.y) < pr.ry + 8) {
          pr.takeDamage(p.dmg, Math.sign(p.vx) || 1);
          this.particles.burst('glass', p.x, p.y, Math.max(20, p.z), 12, 0.9);
          this.soundPlay('glass');
          return true;
        }
      }
    }
    return false;
  }

  onProjectileGround(p: ProjectileItem): void {
    this.particles.burst('glass', p.x, p.y, 14, 13, 0.95);
    this.soundPlay('glass');
  }

  onShockwaveStep(s: ShockwaveItem): void {
    if (s.visualOnly || s.dmg <= 0) return;
    for (let i = 0; i < this.fighters.length; i++) {
      const f = this.fighters[i];
      if (f.dead || f.state === 'down' || f.state === 'getup') continue;
      if (s.fromPlayer ? f.team === 0 : f.team !== 0) continue;
      if (s.hitIds.has(f.id)) continue;
      if (f.z > 34) continue;
      const ex = f.x - s.x;
      const ey = (f.y - s.y) / 0.42;
      const d = Math.hypot(ex, ey);
      if (Math.abs(d - s.r) < s.band) {
        s.hitIds.add(f.id);
        const dirX = f.x >= s.x ? 1 : -1;
        f.takeDamage(s.dmg, {
          attacker: s.fromPlayer ? this.player : null,
          dirX,
          kb: s.kb,
          vz: 210,
          kd: true,
          heavy: true,
          breakArmor: true,
          explosion: true,
        });
      }
    }
  }

  detonateBarrel(x: number, y: number): void {
    this.particles.burst('explosion', x, y, 42, 36, 1.45);
    this.particles.burst('wood', x, y, 40, 22, 1.3);
    this.soundPlay('explosion');
    this.shake(20);
    this.flashScreen(0.38, '#ffcf70');
    this.hitstop(0.055);
    this.comicWord(x, y - 175, 'БА-ДЫМ!', '#ffb84d', 1.5);

    for (let i = 0; i < this.fighters.length; i++) {
      const f = this.fighters[i];
      if (f.dead) continue;
      const ex = (f.x - x) / 195;
      const ey = (f.y - y) / 92;
      if (ex * ex + ey * ey <= 1.1) {
        const dirX = f.x >= x ? 1 : -1;
        f.takeDamage(f.isPlayer ? 23 : 70, {
          attacker: null,
          dirX,
          kb: 540,
          vz: 370,
          kd: true,
          heavy: true,
          explosion: true,
          breakArmor: true,
        });
      }
    }
    for (let i = 0; i < this.props.length; i++) {
      const pr = this.props[i];
      if (pr.dead || pr.destroyed || pr.kind !== 'powder') continue;
      if (Math.hypot(pr.x - x, (pr.y - y) * 1.8) < 250) {
        pr.ignite(0.12 + this.rng.next() * 0.14);
      }
    }
    for (let i = 0; i < this.props.length; i++) {
      const pr = this.props[i];
      if (pr.dead || pr.destroyed || pr.kind === 'powder') continue;
      if (Math.hypot(pr.x - x, (pr.y - y) * 1.8) < 215) pr.takeDamage(90, pr.x >= x ? 1 : -1, 'explosion');
    }
    this.shockwaves.spawn(x, y, { fromPlayer: true, maxR: 220, speed: 700, dmg: 0, kb: 0, visualOnly: true });
  }

  startBottleRain(tx: number, ty: number, count: number): void {
    const arena = this.arena || { left: 60, right: WORLD.width - 60, index: 0 };
    let placed = 0;
    for (let i = 0; i < this.rainSlots.length && placed < count; i++) {
      const r = this.rainSlots[i];
      if (r.active) continue;
      r.active = true;
      r.timer = 0.85 + placed * 0.17;
      r.x = placed < 2
        ? tx + (placed === 0 ? 0 : (this.rng.chance(0.5) ? -45 : 45))
        : tx + this.rng.range(-210, 210);
      r.y = placed === 0 ? ty : this.rng.range(Math.max(WORLD.minY, ty - 55), Math.min(WORLD.maxY, ty + 55));
      r.x = Math.max(arena.left + 50, Math.min(arena.right - 50, r.x));
      r.dmg = 12;
      r.img.setPosition(r.x, r.y);
      r.img.setVisible(true);
      placed++;
    }
    this.comicWord(this.bossRef ? this.bossRef.x : tx, (this.bossRef ? this.bossRef.y : ty) - 215, 'БУТЫЛОЧНЫЙ ДОЖДЬ!', '#ffb56b', 1.1);
  }

  private _updateRain(dt: number): void {
    for (let i = 0; i < this.rainSlots.length; i++) {
      const r = this.rainSlots[i];
      if (!r.active) continue;
      r.timer -= dt;
      r.img.setScale(0.58, 0.29);
      r.img.setAlpha(0.4 + Math.sin(this.elapsed * 28 + i) * 0.3);
      if (r.timer <= 0) {
        r.active = false;
        r.img.setVisible(false);
        this.projectiles.spawn({
          kind: 'bottle',
          x: r.x,
          y: r.y,
          z: 330,
          vx: 0,
          vy: 0,
          vz: -880,
          grav: 0,
          dmg: r.dmg,
          fromPlayer: false,
          spin: 10,
          rain: true,
          life: 1.5,
        });
      }
    }
  }

  // ================= КОЛЛИЗИИ БОЙЦОВ И СЕРВИСНЫЕ МЕТОДЫ =================
  private _resolveFighterSeparation(): void {
    const list = this.fighters;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (a.dead) continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (b.dead) continue;
        if (a.state === 'launched' || b.state === 'launched' || a.z > 50 || b.z > 50) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const rx = 44 * (a.scale + b.scale) * 0.5;
        const ry = 18;
        const nx = dx / rx;
        const ny = dy / ry;
        const d2 = nx * nx + ny * ny;
        if (d2 < 1 && d2 > 0.0001) {
          const d = Math.sqrt(d2);
          const push = (1 - d) * 0.5;
          const px = (nx / d) * rx * push;
          const py = (ny / d) * ry * push;
          if (a.state !== 'dash' && a.state !== 'charge') { a.x -= px; a.y -= py * 0.5; }
          if (b.state !== 'dash' && b.state !== 'charge') { b.x += px; b.y += py * 0.5; }
        }
      }
    }
  }

  tryApplyPickup(type: PickupType, _x: number, _y: number): boolean {
    const p = this.player;
    if (!p || p.dead) return false;
    if (type === 'ale' || type === 'cheese') {
      if (p.hp >= p.maxHp) return false;
      const heal = type === 'ale' ? 30 : 55;
      const actual = Math.min(heal, p.maxHp - p.hp);
      p.hp = Math.min(p.maxHp, p.hp + heal);
      this.soundPlay('heal');
      this.particles.burst('foam', p.x, p.y, 80, 14, 1);
      this.ftexts.show(p.x, p.y - 175, `+${actual} ЗДОРОВЬЯ`, '#8ef08a', 0.95, 1.0);
      this.addScore(20);
      return true;
    }
    if (!p.weapon) {
      p.giveWeapon(type);
      this.soundPlay('pickup');
      this.ftexts.show(p.x, p.y - 178, `+ ${typeName(type)}`, '#a8f0e4', 0.88, 0.95);
      return true;
    }
    return false;
  }

  onBossPhase(phase: number, _boss: Fighter): void {
    if (this.ui) {
      this.ui.showZoneBanner(
        `ФАЗА ${phase}`,
        phase === 2 ? 'Барон в ярости!' : 'Последний рев барона!',
        phase === 2 ? 'Он зовёт подмогу и сыплет бутылками!' : 'Держи удар — сейчас самое жарко!',
        2.8
      );
    }
    this.spawnBossMinions(phase);
  }

  spawnBossMinions(phase: number): void {
    if (!this.arena) return;
    let aliveMinions = 0;
    for (const f of this.fighters) if (!f.isPlayer && !f.dead && !f.boss) aliveMinions++;
    const toSpawn = Math.min(2, 4 - aliveMinions);
    const types: EnemyTypeKey[] = phase === 2 ? ['drunk', 'charger'] : ['drunk', 'chef'];
    for (let i = 0; i < toSpawn; i++) {
      const side = i === 0 ? -1 : 1;
      const x = side < 0 ? this.arena.left + 100 : this.arena.right - 100;
      const f = this._spawnFighter({ enemyType: types[i], x, y: this.rng.range(465, 615), z: 340, facing: -side });
      f.setState('spawn', 2);
    }
  }

  countChargingEnemies(): number {
    let n = 0;
    for (let i = 0; i < this.fighters.length; i++) {
      const f = this.fighters[i];
      if (!f.dead && (f.state === 'charge' || f.state === 'chargePrep')) n++;
    }
    return n;
  }

  addScore(n: number): void { this.score = (this.score || 0) + n; }
  shake(amt: number): void { this.shakeAmt = Math.min(28, Math.max(this.shakeAmt, amt)); }
  hitstop(sec: number): void { this.hitstopTimer = Math.max(this.hitstopTimer, sec); }

  flashScreen(alpha: number, color = '#fff2d0'): void {
    const el = document.getElementById('screen-flash');
    if (!el) return;
    el.style.background = color;
    el.style.opacity = String(alpha);
    clearTimeout(this._flashTO);
    this._flashTO = setTimeout(() => { el.style.opacity = '0'; }, 55);
  }

  comicWord(x: number, y: number, word: string, color = '#ffe27a', scale = 1.35): void {
    this.ftexts.show(x, y - 10, word, color, scale, 1.0);
  }

  notifyPlayer(text: string): void {
    if (this.toastCooldown > 0) return;
    this.toastCooldown = 1.6;
    if (this.ui) this.ui.notify(text, 2.0);
  }

  soundPlay(name: SfxName, opts?: PlayOpts): void {
    if (this.ui && this.ui.sound) this.ui.sound.play(name, opts);
  }

  bleatSound(scale = 1, dur = 0.35, vol = 0.16): void {
    if (this.ui && this.ui.sound) this.ui.sound.bleat(scale, dur, vol);
  }

  // ================= ЦИКЛ ОБНОВЛЕНИЯ =================
  update(_time: number, delta: number): void {
    if (!this.cam) return;
    const dtReal = Math.min(0.1, Math.max(0, (delta || 16.67) / 1000));
    this.realElapsed += dtReal;

    this._fpsFrames++;
    this._fpsTime += dtReal;
    if (this._fpsTime >= 0.5) {
      this.fps = Math.round(this._fpsFrames / this._fpsTime);
      this._fpsFrames = 0;
      this._fpsTime = 0;
    }

    if (this.slowMoTimer > 0) {
      this.slowMoTimer -= dtReal;
      this.timeScale = 0.24;
      if (this.slowMoTimer <= 0) this.timeScale = 1;
    }

    if (this.mode !== 'paused') {
      const scale = (this.mode === 'victory' || this.mode === 'gameover') ? 1 : this.timeScale;
      this.accum = Math.min(0.1, this.accum + dtReal * scale);
      let steps = 0;
      while (this.accum >= this.fixedDt && steps < 5) {
        this._fixedUpdate(this.fixedDt, steps === 0);
        this.accum -= this.fixedDt;
        steps++;
      }
      if (steps > 0 && this.ui) this.ui.clearPresses();
      this._updateEnvironment(dtReal * this.timeScale);
      this.particles.update(dtReal * (this.mode === 'victory' ? 1 : this.timeScale));
      this.ftexts.update(dtReal);
    }

    this._updateCamera(dtReal);

    if (this.ui && this.ui.syncHUD) this.ui.syncHUD(this, dtReal);

    if (!window.__GAME_READY__) {
      this._readyFrames++;
      if (this._readyFrames >= 3) window.__GAME_READY__ = true;
    }
  }

  private _fixedUpdate(dt: number, firstStep: boolean): void {
    this.toastCooldown = Math.max(0, this.toastCooldown - dt);

    for (let i = this.timers.length - 1; i >= 0; i--) {
      const t = this.timers[i];
      t.t -= t.real ? dt / Math.max(0.15, this.timeScale) : dt;
      if (t.t <= 0) {
        this.timers.splice(i, 1);
        if (t.fn) t.fn();
      }
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      return;
    }

    if (this.mode === 'playing' || this.mode === 'title') {
      this.elapsed += dt;
      if (this.mode === 'playing' && !this.victoryTriggered && !this.defeatTriggered) this.runTime += dt;
      if (this.comboTimer > 0) {
        this.comboTimer -= dt;
        if (this.comboTimer <= 0) this.combo = 0;
      }
      this.cheerTimer = Math.max(0, this.cheerTimer - dt);

      const input = firstStep ? this._readInput() : this._readNonEdgeInput();
      for (let i = 0; i < this.fighters.length; i++) {
        const f = this.fighters[i];
        if (!f.destroyed) f.update(dt, f.isPlayer ? input : null);
      }

      for (let i = this.fighters.length - 1; i >= 0; i--) {
        const f = this.fighters[i];
        if (f.destroyed || (f.dead && f.deadTimer > 2.4)) {
          f.destroy();
          this.fighters.splice(i, 1);
        }
      }

      this._resolveFighterSeparation();
      this._updateDirector(dt);
      this.projectiles.update(dt);
      this.shockwaves.update(dt);
      this.pickups.update(dt);
      this.puddles.update(dt);
      this._updateRain(dt);

      for (let i = this.props.length - 1; i >= 0; i--) {
        const pr = this.props[i];
        pr.update(dt);
        if (pr.destroyed) { pr.destroy(); this.props.splice(i, 1); }
      }

      if (this.ui && this.ui.sound && this.mode === 'playing') {
        let alive = 0;
        for (const f of this.fighters) if (!f.isPlayer && !f.dead) alive++;
        this.ui.sound.setIntensity(Math.min(1, alive * 0.22 + (this.bossRef ? 0.5 : 0)));
      }
    } else if (this.mode === 'victory' || this.mode === 'gameover') {
      this.elapsed += dt * 0.5;
      if (this.player && !this.player.dead && this.victoryTriggered) this.player._syncVisual(dt);
      if (this.victoryTriggered && this.rng.chance(dt * 2.5)) {
        this.particles.burst('confetti', this.camX + this.rng.range(-400, 400), 540, 80, 18, 1);
      }
    }
  }

  private _readNonEdgeInput(): PlayerInputState {
    const base = this.pInput;
    const ext = this.ui ? this.ui.getAxesOnly() : { moveX: 0, moveY: 0 };
    base.moveX = ext.moveX;
    base.moveY = ext.moveY;
    base.lightPressed = false;
    base.heavyPressed = false;
    base.jumpPressed = false;
    base.dashPressed = false;
    base.specialPressed = false;
    base.dropPressed = false;
    return base;
  }

  // ================= ОКРУЖЕНИЕ И КАМЕРА =================
  private _updateEnvironment(dt: number): void {
    const e = this.elapsed;
    for (const c of this.chandeliers) {
      c.ch.setRotation(Math.sin(e * 0.85 + c.phase) * 0.04);
      c.gl.setAlpha(0.3 + Math.sin(e * 9 + c.phase) * 0.06);
      c.gl.setPosition(c.ch.x + Math.sin(e * 0.85 + c.phase) * 16, c.gl.y);
    }
    if (this.mainSign) this.mainSign.setRotation(Math.sin(e * 0.75) * 0.022);

    for (const w of this.windows) w.beam.setAlpha(0.34 + Math.sin(e * 0.7 + w.phase) * 0.08);

    for (const f of this.fires) {
      const flick = Math.sin(e * 13 + f.phase) * 0.12 + Math.sin(e * 23 + f.phase * 2) * 0.08;
      f.glow.setAlpha(0.42 + flick);
      f.glow.setScale(2.3 + flick * 0.6);
      for (let k = 0; k < f.flames.length; k++) {
        const fl = f.flames[k];
        const s = 0.85 + Math.sin(e * (16 + k * 3) + f.phase + k) * 0.18;
        fl.setScale(0.85 + k * 0.12 + flick * 0.3, s * (k === 1 ? 1.15 : 0.95));
        fl.setRotation(Math.sin(e * 9 + k) * 0.12);
      }
      if (this.rng.chance(dt * 9)) {
        this.particles.emit(f.x + this.rng.range(-55, 55), 405, 55, this.rng.range(-20, 20), 0, this.rng.range(60, 140),
          { tex: 'fx-dot', life: this.rng.range(0.8, 1.5), grav: -90, drag: 0.2, s0: 0.35, s1: 0.05, add: true });
      }
    }

    for (const sp of this.spectators) {
      const cheering = this.cheerTimer > 0 || this.mode === 'victory';
      sp.rig.update(dt, {
        state: cheering ? 'cheer' : 'idle',
        t: e,
        dur: 1,
        speedRatio: 0,
        facing: sp.rig.facing,
        z: 0,
        x: sp.x,
        y: sp.baseY,
        weapon: 'mug',
        comboStep: 0,
        rageFull: false,
        auraLevel: 0,
        elapsed: e,
        landSquash: 0,
        flash: false,
        alert: false,
        alpha: 1,
      });
      sp.rig.root.setDepth(386);
      sp.rig.weaponImg.setScale(0.85);
    }

    if (this.bartenderRig) {
      const hide = Boolean(this.arena && this.player && this.player.x < 850 && !this.isAttract);
      this.bartenderRig.update(dt, {
        state: 'idle',
        t: 0,
        dur: 1,
        speedRatio: 0,
        facing: 1,
        z: 0,
        x: 365,
        y: hide ? 452 : 398,
        weapon: null,
        comboStep: 0,
        rageFull: false,
        auraLevel: 0,
        elapsed: e,
        landSquash: 0,
        flash: false,
        alert: false,
        alpha: 1,
      });
      this.bartenderRig.root.setDepth(391);
      const wi = this.bartenderRig.weaponImg;
      if (!hide) {
        wi.setTexture('wpn-mug');
        wi.setVisible(true);
        wi.setOrigin(0.5, 0.5);
        wi.setScale(0.6);
        wi.setPosition(6, 2);
      } else {
        wi.setVisible(false);
      }
    }

    if (this.rng.chance(dt * 8)) {
      this.particles.emit(
        this.camX + this.rng.range(-500, 500),
        this.rng.range(460, 640),
        this.rng.range(60, 220),
        this.rng.range(-12, 12),
        this.rng.range(-4, 4),
        this.rng.range(-8, 6),
        { tex: 'fx-dot', life: 2.4, grav: 0, drag: 0, s0: 0.22, s1: 0.12, add: true }
      );
    }
  }

  private _onResize(): void {
    const w = this.scale.width;
    const h = this.scale.height;
    if (!w || !h || !this.cam) return;
    this.cam.setSize(w, h);
    const aspect = w / h;
    let zoom: number;
    if (aspect < 0.95 || w < 620) {
      zoom = Math.max(0.36, Math.min(0.85, w / 800));
      this.camBaseY = 548;
    } else {
      zoom = Math.max(0.5, Math.min(1.65, Math.min(w / 1200, h / 670)));
      this.camBaseY = 492;
    }
    this.cam.setZoom(zoom);
    this.isPortraitView = aspect < 0.95 || w < 620;
  }

  private _updateCamera(dtReal: number): void {
    const cam = this.cam;
    const viewW = cam.width / cam.zoom;
    const viewH = cam.height / cam.zoom;

    let targetX: number;
    let targetY = this.camBaseY || 492;
    if (this.isAttract || this.mode === 'title') {
      targetX = viewW > 1050 ? 1130 : 1120;
      targetY = 490;
    } else if (this.player) {
      const p = this.player;
      targetX = p.x + p.facing * Math.min(95, viewW * 0.08);
      targetY = this.camBaseY + (p.y - 540) * 0.16;
      if (p.state === 'special') targetX = (targetX + (this.bossRef ? this.bossRef.x : p.x)) * 0.5;
    } else {
      targetX = 560;
    }

    const minCX = viewW / 2 - 60;
    const maxCX = WORLD.width - viewW / 2 + 60;
    targetX = Math.max(minCX, Math.min(maxCX, targetX));
    if (this.arena && !this.isAttract) {
      const halfSpan = Math.min((this.arena.right - this.arena.left) * 0.5 + 120, viewW * 0.6);
      const mid = (this.arena.left + this.arena.right) * 0.5;
      targetX = Math.max(mid - halfSpan, Math.min(mid + halfSpan, targetX));
    }

    const k = 1 - Math.exp(-6.5 * dtReal);
    this.camX += (targetX - this.camX) * k;
    this.camY += (targetY - this.camY) * k;

    this.shakeAmt = Math.max(0, this.shakeAmt - dtReal * 42);
    const ox = Math.sin(this.realElapsed * 97) * this.shakeAmt;
    const oy = Math.cos(this.realElapsed * 113) * this.shakeAmt * 0.65;
    cam.setScroll(this.camX - viewW / 2 + ox, this.camY - viewH / 2 + oy);
  }

  getProbe() {
    let enemies = 0;
    for (const f of this.fighters) if (!f.isPlayer && !f.dead) enemies++;
    const p = this.player;
    return {
      mode: this.mode,
      isAttract: this.isAttract,
      fps: this.fps,
      renderer: this.game.renderer.type,
      score: Math.round(this.score || 0),
      combo: this.combo || 0,
      maxCombo: this.maxCombo || 0,
      zone: this.currentZone,
      zoneState: this.zoneState,
      enemies,
      props: this.props.filter((pr) => !pr.dead).length,
      projectiles: this.projectiles.countActive(),
      player: p
        ? {
            x: Math.round(p.x),
            y: Math.round(p.y),
            z: Math.round(p.z),
            hp: p.hp,
            maxHp: p.maxHp,
            state: p.state,
            facing: p.facing,
            rage: Math.round(p.rage),
            stamina: Math.round(p.stamina),
            weapon: p.weapon,
          }
        : null,
    };
  }
}

function typeName(type: WeaponKey): string {
  const names: Record<WeaponKey, string> = {
    bottle: 'Бутылка',
    mug: 'Кружка эля',
    stool: 'Табурет',
    broom: 'Швабра',
    cleaver: 'Тесак',
    rollingpin: 'Скалка',
  };
  return names[type] || 'Предмет';
}
