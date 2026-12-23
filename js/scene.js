import Phaser from 'phaser';
import { VIEW, GROUND, PHYS, CAMERA, ZONES, ENEMY_TYPES, WEAPONS, DIFFICULTY, STYLES } from './config.js';
import { generateWorldTextures, drawShieldBadge } from './art-world.js';
import { generateCharacterTextures, makePortraitDataURL } from './art.js';
import { GoatRig } from './rig.js';
import { Fighter } from './fighter.js';
import { PropManager } from './props.js';
import { ParticlePool, FloatingTextPool, ProjectilePool, ShockwavePool, PickupManager, PuddleManager } from './fx.js';
import { clamp, rand, randi, pick, chance, angleDiff } from './rng.js';
import { saveRecord } from './storage.js';

// Main Phaser scene: 2.5D tavern hall, wave director, combat resolution, FX and HUD glue.

export class TavernScene extends Phaser.Scene {
  constructor() {
    super('TavernScene');
    this.ready = false;
    this.mode = 'boot';
    this.paused = false;
    this.helpOpen = false;
    this.fighters = [];
    this.allFighters = [];
    this.player = null;
    this.boss = null;
    this.props = null;
    this.timeScale = 1;
    this.hitstopTimer = 0;
    this.slowmoTimer = 0;
    this.slowmoScale = 0.3;
    this.slowmoReal = false;
    this.elapsed = 0;
    this.runTime = 0;
    this.score = 0;
    this.kills = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.maxCombo = 0;
    this.breaks = 0;
    this.zoneIndex = -1;
    this.zoneState = 'idle';
    this.spawnQueue = [];
    this.spawnTimer = 0;
    this.spawnIndex = 0;
    this.clearDelay = 0;
    this.travelTarget = null;
    this.arena = null;
    this.difficulty = 'normal';
    this.styleKey = 'kuzma';
    this.hazardTimer = 0;
    this.bottleRain = null;
    this.bellTimer = 0;
    this.shakeTrauma = 0;
    this.camOffsetX = 0;
    this.camOffsetY = 0;
    this.camFocusX = VIEW.width / 2;
    this.camFocusY = 470;
    this.propsFront = [];
    this.endTimer = null;
    this.zoneTitleShown = 0;
    this._fpsAcc = 0;
    this._fpsFrames = 0;
    this.fps = 60;
  }

  create() {
    generateWorldTextures(this);
    generateCharacterTextures(this);

    this.drawScale = VIEW.width / 1280;
    this.hall = this.add.container(0, 0);
    this._buildTavernWorld();

    // Ground shadows / decals layer
    this.decalLayer = this.add.container(0, 0);

    // Entity container (depth-sorted by feet y)
    this.entityLayer = this.add.container(0, 0);

    // Foreground props drawn above fighters (bar edges, front tables)
    this.foreLayer = this.add.container(0, 0);

    // FX layers
    this.particles = new ParticlePool(this, 560);
    this.puddles = new PuddleManager(this, this.decalLayer);
    this.projectiles = new ProjectilePool(this, 48);
    this.shockwaves = new ShockwavePool(this, 24);
    this.pickups = new PickupManager(this, 40);
    this.floatText = new FloatingTextPool(this, 48);
    this.fxLayer = this.add.container(0, 0);
    this.fxLayer.add(this.particles.container);
    this.fxLayer.add(this.projectiles.container);
    this.fxLayer.add(this.shockwaves.container);
    this.fxLayer.add(this.floatText.container);

    // Lighting / vignette / weather overlays
    this.vignette = this.add.image(VIEW.width / 2, VIEW.height / 2, 'vignette')
      .setDepth(9000).setAlpha(0.55).setBlendMode(Phaser.BlendModes.MULTIPLY);
    this.flashOverlay = this.add.rectangle(VIEW.width / 2, VIEW.height / 2, VIEW.width, VIEW.height, 0xffffff, 0)
      .setDepth(9001);

    this.props = new PropManager(this, this.entityLayer);

    this.inputSys = {
      keys: {},
      joyX: 0, joyY: 0, joyActive: false,
      touchHeld: {},
      pressQueue: new Set(),
      prevPad: {},
      padConnected: false,
      lastDevice: 'keyboard',
    };
    this._bindInput();

    this._spectators = [];
    this._fires = [];
    this._lamps = [];
    this._initAmbientLife();

    this.scale.on('resize', this._onResize, this);
    this._onResize(this.scale.gameSize);

    this.ready = true;
    this.startAttract();
    this.events.on('postupdate', () => {
      // clear edge-triggered presses once per rendered frame (fixed steps consume via copy)
      if (this.inputSys) this.inputSys.pressQueue.clear();
    });
  }

  // ---------------------------------------------------------------- setup

  _buildTavernWorld() {
    const W = VIEW.width;
    const bg = this.add.container(0, 0);
    this.hall.add(bg);
    this.bgFar = bg;

    // Far wall with timber framing, windows and shelves
    const wall = this.add.image(0, 0, 'wall-back').setOrigin(0, 0).setDisplaySize(W, 330);
    bg.add(wall);

    this.windows = [];
    for (const wx of [300, 640, 980]) {
      const win = this.add.image(wx, 118, 'window').setDepth(0);
      bg.add(win);
      this.windows.push(win);
    }

    // Timber posts and shelves with bottles (decor)
    for (const px of [110, 470, 810, 1170]) {
      const post = this.add.rectangle(px, 150, 24, 310, 0x2c1a11).setDepth(1);
      bg.add(post);
    }
    for (const sx of [230, 560, 900, 1090]) {
      const shelf = this.add.rectangle(sx, 152, 150, 8, 0x4a2c1b).setDepth(2);
      bg.add(shelf);
      for (let i = 0; i < 5; i++) {
        const bx = sx - 56 + i * 27;
        const col = [0x3f6b35, 0x6e3d1f, 0x4a3f6b, 0x6b5b24][(i + sx) % 4];
        bg.add(this.add.rectangle(bx, 136, 11, 26, col).setDepth(2));
        bg.add(this.add.rectangle(bx, 119, 5, 8, col).setDepth(2));
      }
    }

    // Chandeliers / hanging lamps with glow
    this.lamps = [];
    for (const lx of [200, 640, 1080]) {
      const chain = this.add.rectangle(lx, 18, 4, 46, 0x1c140e);
      bg.add(chain);
      const lamp = this.add.image(lx, 54, 'lamp').setDepth(3);
      bg.add(lamp);
      const glow = this.add.image(lx, 90, 'glow').setScale(2.6, 2.0).setAlpha(0.32).setBlendMode(Phaser.BlendModes.ADD);
      bg.add(glow);
      this.lamps.push({ lamp, glow, phase: rand(0, 6) });
    }

    // Long bar counter on the right side (visual landmark)
    this.barCounter = this.add.container(1090, 300).setDepth(2);
    this.barCounter.add(this.add.image(0, 0, 'bar-front').setOrigin(0.5, 0).setScale(1.2, 1));
    this.barCounter.add(this.add.image(-30, -14, 'keg').setScale(0.85));
    this.barCounter.add(this.add.image(58, -20, 'keg').setScale(0.75));
    bg.add(this.barCounter);

    // Floor
    const floorY = 310;
    this.floor = this.add.image(0, floorY, 'floor-planks').setOrigin(0, 0).setDisplaySize(W, VIEW.height - floorY + 40);
    bg.add(this.floor);
    // Worn rugs in zones
    this.rugs = [];
    for (const rx of [360, 900]) {
      const rug = this.add.image(rx, 540, 'rug').setAlpha(0.9).setScale(1.15);
      this.hall.add(rug);
      this.rugs.push(rug);
    }

    // Barrels & crates along back wall (decor, non-interactive)
    for (const bx of [40, 95, 149, 1180, 1235, 510, 548]) {
      const d = this.add.image(bx, 326 + (bx % 3) * 4, 'keg').setScale(0.85).setOrigin(0.5, 1);
      this.hall.add(d);
    }

    // Door on left edge (entry point marker)
    this.doorGlow = this.add.rectangle(28, 330, 90, 150, 0xffa64d, 0.0).setBlendMode(Phaser.BlendModes.ADD);
    this.hall.add(this.doorGlow);

    // Fire glow sprites list for update
    this._fireGlows = [];
    for (const fx of [140, 640, 1130]) {
      const g = this.add.image(fx, 230, 'glow').setScale(3.2, 2.4).setAlpha(0.14).setBlendMode(Phaser.BlendModes.ADD);
      this.hall.add(g);
      this._fireGlows.push({ img: g, baseX: fx, baseY: 230 });
    }

    // Rain / dust motes container
    this.rainLayer = this.add.container(0, 0).setDepth(8500);

    // Barricade barrier objects (invisible until zone lock)
    this.barrierLeft = this._makeBarrier(0);
    this.barrierRight = this._makeBarrier(1);
    this.hall.add(this.barrierLeft);
    this.hall.add(this.barrierRight);
    this.barriers = [this.barrierLeft, this.barrierRight];
    this._setBarriers(null, null);
  }

  _makeBarrier(idx) {
    const c = this.add.container(0, 430);
    const img = this.add.image(0, 0, 'barrier').setOrigin(0.5, 0.5);
    c.add(img);
    c.setData('idx', idx);
    c.setVisible(false);
    c.setDepth(3000);
    return c;
  }

  _buildBarriers(minX, maxX) {
    this._setBarriers(minX, maxX);
  }

  _setBarriers(minX, maxX) {
    if (minX == null) {
      this.barrierLeft.setVisible(false);
      this.barrierRight.setVisible(false);
      return;
    }
    this.barrierLeft.setPosition(minX - 26, 520).setScale(1, 1.05).setVisible(true);
    this.barrierRight.setPosition(maxX + 26, 520).setScale(-1, 1.05).setVisible(true);
    this.barrierLeft.setDepth(900);
    this.barrierRight.setDepth(900);
  }

  _initAmbientLife() {
    // Spectator goats watching from behind the fight line
    const specs = [
      { x: 150, y: 336, style: 'foma', tint: 0xcabfb0 },
      { x: 760, y: 330, style: 'kuzma', tint: 0xb9a998 },
      { x: 1015, y: 334, style: 'agata', tint: 0xd9cbb8 },
    ];
    for (const s of specs) {
      const rig = new GoatRig(this, { styleKey: s.style, scale: 0.66, coatTint: s.tint, isPlayer: false });
      rig.root.setPosition(s.x, s.y).setDepth(Math.round(s.y));
      rig.setState('cheer');
      this.hall.add(rig.root);
      this._spectators.push({ rig, phase: rand(0, 6), baseX: s.x, baseY: s.y, excited: 0, hurtFlash: 0 });
    }

    // Bartender behind bar polishing mug
    this.bartender = new GoatRig(this, { styleKey: 'chef', scale: 0.72, coatTint: 0xd6c7b2 });
    this.bartender.root.setPosition(1090, 300).setDepth(5);
    this.bartender.setState('idle');
    this.hall.add(this.bartender.root);
    this._spectators.push({ rig: this.bartender, phase: 1.2, baseX: 1090, baseY: 300, excited: 0, isBar: true });

    // Fire sprites near wall torches
    for (const fx of [140, 1130]) {
      const f = this.add.image(fx, 205, 'flame-0').setScale(0.65).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.85);
      this.hall.add(f);
      this._fires.push({ img: f, phase: rand(0, 3), x: fx, y: 205 });
    }
  }

  // ---------------------------------------------------------------- input

  _bindInput() {
    const kb = this.input.keyboard;
    if (kb) {
      kb.addCapture(['UP', 'DOWN', 'LEFT', 'RIGHT', 'SPACE', 'W', 'A', 'S', 'D']);
      kb.on('keydown', (ev) => {
        this.inputSys.lastDevice = 'keyboard';
        const code = ev.code;
        this.inputSys.keys[code] = true;
        if (ev.repeat) return;
        if (code === 'KeyJ' || code === 'KeyZ') this.inputSys.pressQueue.add('light');
        if (code === 'KeyK' || code === 'KeyX') this.inputSys.pressQueue.add('heavy');
        if (code === 'Space') this.inputSys.pressQueue.add('jump');
        if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyL') this.inputSys.pressQueue.add('dash');
        if (code === 'KeyU' || code === 'KeyC' || code === 'KeyE') this.inputSys.pressQueue.add('special');
        if (code === 'KeyI' || code === 'KeyV') this.inputSys.pressQueue.add('pickup');
        if (code === 'KeyQ') this.inputSys.pressQueue.add('throw');
        if (code === 'Escape' || code === 'KeyP') this.pressQueueAdd('pause');
        if (code === 'KeyM') this.pressQueueAdd('mute');
      });
      kb.on('keyup', (ev) => {
        this.inputSys.keys[ev.code] = false;
      });
    }
    window.addEventListener('blur', () => {
      this.inputSys.keys = {};
      this.inputSys.touchHeld = {};
      this.inputSys.joyX = 0;
      this.inputSys.joyY = 0;
      this.inputSys.joyActive = false;
      if (this.mode === 'playing' && !this.paused) this.events.emit('requestpause');
    });
  }

  pressQueueAdd(act) {
    this.inputSys.pressQueue.add(act);
  }

  // API used by UI touch controls
  setJoystick(x, y, active) {
    this.inputSys.joyX = x;
    this.inputSys.joyY = y;
    this.inputSys.joyActive = active;
    if (active) this.inputSys.lastDevice = 'touch';
  }

  setTouchHeld(act, down) {
    this.inputSys.touchHeld[act] = down;
    if (down) this.inputSys.pressQueue.add(act);
    this.inputSys.lastDevice = 'touch';
  }

  pressTouchAction(act) {
    this.inputSys.pressQueue.add(act);
    this.inputSys.lastDevice = 'touch';
  }

  clearInputs() {
    this.inputSys.keys = {};
    this.inputSys.touchHeld = {};
    this.inputSys.pressQueue.clear();
    this.inputSys.joyX = 0;
    this.inputSys.joyY = 0;
  }

  _readInput() {
    const k = this.inputSys.keys;
    const inp = {
      x: 0, y: 0,
      light: false, heavy: false, jump: false, dash: false, special: false, pickup: false, throwW: false,
    };
    if (k['KeyA'] || k['ArrowLeft']) inp.x -= 1;
    if (k['KeyD'] || k['ArrowRight']) inp.x += 1;
    if (k['KeyW'] || k['ArrowUp']) inp.y -= 1;
    if (k['KeyS'] || k['ArrowDown']) inp.y += 1;

    if (this.inputSys.joyActive || Math.abs(this.inputSys.joyX) > 0.01 || Math.abs(this.inputSys.joyY) > 0.01) {
      inp.x += this.inputSys.joyX;
      inp.y += this.inputSys.joyY;
    }

    // Gamepad polling
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let pad = null;
    for (let i = 0; i < pads.length; i++) if (pads[i] && pads[i].connected) { pad = pads[i]; break; }
    const pressed = (idx) => {
      const v = pad && pad.buttons[idx] ? pad.buttons[idx].pressed : false;
      const prev = this.inputSys.prevPad[idx] || false;
      this.inputSys.prevPad[idx] = v;
      return v && !prev;
    };
    const held = (idx) => !!(pad && pad.buttons[idx] && pad.buttons[idx].pressed);

    if (pad) {
      const ax = pad.axes[0] || 0, ay = pad.axes[1] || 0;
      if (Math.abs(ax) > 0.22) inp.x += ax;
      if (Math.abs(ay) > 0.22) inp.y += ay;
      if (pad.buttons[14] && pad.buttons[14].pressed) inp.x -= 1;
      if (pad.buttons[15] && pad.buttons[15].pressed) inp.x += 1;
      if (pad.buttons[12] && pad.buttons[12].pressed) inp.y -= 1;
      if (pad.buttons[13] && pad.buttons[13].pressed) inp.y += 1;
      if (pressed(2) || held(2)) inp.light = inp.light || pressed(2) || this.inputSys.touchHeld.light;
      if (pressed(3) || held(3)) inp.heavy = inp.heavy || pressed(3);
      if (pressed(0) || held(0)) inp.jump = inp.jump || pressed(0);
      if (pressed(1) || held(5)) inp.dash = inp.dash || pressed(1);
      if (pressed(4)) inp.special = true;
      if (pressed(7)) inp.pickup = true;
      if (pressed(6)) inp.throwW = true;
      if (pressed(9)) this.pressQueueAdd('pause');
      inp.light = inp.light || this.inputSys.prevPad[2] && false;
      if (pressed(2)) inp.light = true;
      if (held(2)) inp.light = true;
      if (pressed(3)) inp.heavy = true;
      if (pressed(0)) inp.jump = true;
      if (pressed(1)) inp.dash = true;
    }

    const q = this.inputSys.pressQueue;
    inp.light = inp.light || q.has('light') || this.inputSys.touchHeld.light;
    inp.heavy = inp.heavy || q.has('heavy');
    inp.jump = inp.jump || q.has('jump') || this.inputSys.touchHeld.jump;
    inp.dash = inp.dash || q.has('dash');
    inp.special = inp.special || q.has('special');
    inp.pickup = inp.pickup || q.has('pickup') || this.inputSys.touchHeld.pickup;
    inp.throwW = inp.throwW || q.has('throw');

    const len = Math.hypot(inp.x, inp.y);
    if (len > 1) { inp.x /= len; inp.y /= len; }
    return inp;
  }

  // ---------------------------------------------------------------- run lifecycle

  _clearEntities() {
    for (const f of this.allFighters) f.destroy();
    this.fighters = [];
    this.allFighters = [];
    this.player = null;
    this.boss = null;
    this.props.clear();
    this.projectiles.clear();
    this.shockwaves.clear();
    this.pickups.clear();
    this.puddles.clear();
    this.particles.clear();
    this.floatText.clear();
    this.bottleRain = null;
    this.spawnQueue = [];
    this.arena = null;
    this._setBarriers(null, null);
    if (this.propsFront) {
      for (const p of this.propsFront) if (p && p.destroy) p.destroy();
      this.propsFront = [];
    }
  }

  startAttract() {
    this._clearEntities();
    this.mode = 'attract';
    this.paused = false;
    this.timeScale = 1;
    this.zoneIndex = 0;
    this.zoneState = 'idle';
    this.attractTimer = 0;
    this.attractSpawn = 0;
    // Populate tavern with ambient brawl in the background
    for (let i = 0; i < 4; i++) {
      const styles = ['kuzma', 'agata', 'foma', 'drunk'];
      const f = this.spawnFighter(i === 0 ? 'kuzma' : (i === 3 ? 'drunk' : 'brawler'), {
        x: 360 + i * 160, y: 470 + (i % 2) * 80, isPlayer: false, team: i % 2, attract: true,
        styleKey: styles[i % styles.length],
      });
      f.aiEnabled = true;
    }
  }

  startRun({ styleKey = 'kuzma', difficulty = 'normal' } = {}) {
    this._clearEntities();
    this.mode = 'playing';
    this.paused = false;
    this.helpOpen = false;
    this.timeScale = 1;
    this.hitstopTimer = 0;
    this.slowmoTimer = 0;
    this.score = 0;
    this.kills = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.comboTimer = 0;
    this.breaks = 0;
    this.runTime = 0;
    this.zoneIndex = -1;
    this.zoneState = 'idle';
    this.clearDelay = 0;
    this.travelTarget = null;
    this.arena = null;
    this.hazardTimer = 0;
    this.endTimer = null;
    this.difficulty = DIFFICULTY[difficulty] ? difficulty : 'normal';
    this.styleKey = STYLES[styleKey] ? styleKey : 'kuzma';

    const spawnX = 220;
    this.player = new Fighter(this, {
      type: 'hero', styleKey: this.styleKey, isPlayer: true, team: 0,
      x: spawnX, y: 560, z: 0, facing: 1, hp: STYLES[this.styleKey].hp,
    });
    this.allFighters.push(this.player);
    this.fighters.push(this.player);

    this.props.spawnForZone(0);
    this._triggerZone(0);
    this.camFocusX = spawnX + 120;
    this.events.emit('runstart', { styleKey: this.styleKey, difficulty: this.difficulty });
  }

  reviveOnCurrentZone() {
    if (!this.player || !this.player.dead) return false;
    const p = this.player;
    p.revive(Math.round(p.maxHp * 0.65));
    p.iframe = 2.5;
    p.x = clamp(p.x, (this.arena ? this.arena.minX : 120) + 60, (this.arena ? this.arena.maxX : 1160) - 60);
    // Clear dangerous projectiles and stagger nearby enemies so revive is fair
    this.projectiles.clear();
    for (const f of this.fighters) {
      if (f.team !== 0 && !f.dead && Math.abs(f.x - p.x) < 260) {
        f.takeDamage(12, p, { knockX: 420, knockY: 0, launchZ: 260, dir: f.x >= p.x ? 1 : -1, tag: 'special' });
      }
    }
    this.shockwaves.spawn(p.x, p.y, { color: 0xffc857, maxR: 300, duration: 0.5 });
    this.particles.burst('spark', p.x, p.y, 30, { spread: 260, up: 200 });
    this.soundPlay('special');
    this.bleatSound('goat');
    this.floatText.show(p.x, p.y - 170, 'СНОВА В СТРОЮ!', { color: '#ffd166', size: 30 });
    this.zoneState = 'fighting';
    this.paused = false;
    this.helpOpen = false;
    return true;
  }

  get zoneDef() {
    return ZONES[clamp(this.zoneIndex, 0, ZONES.length - 1)];
  }

  _triggerZone(index) {
    this.zoneIndex = index;
    const z = ZONES[index];
    if (!z) return;
    this.zoneState = 'fighting';
    this.clearDelay = 0;
    this.spawnIndex = 0;
    this.spawnTimer = 0.35;
    this.arena = { minX: z.minX, maxX: z.maxX };

    // Recycle leftover corpses and rebuild arena props
    for (const f of this.allFighters) {
      if (f !== this.player && (f.dead || f.team !== 0)) f.markForRemoval = true;
    }
    this.props.spawnForZone(index);

    // Build spawn queue (list of batches; batch spawns when active enemies thin out)
    this.spawnQueue = z.waves.map((w) => w.slice());
    this.waveIndex = 0;
    this._spawnNextWave();

    this.events.emit('zonestart', { index, name: z.name, subtitle: z.subtitle, boss: !!z.boss });
    this.soundPlay(z.boss ? 'bosshorn' : 'bell');

    if (z.boss) {
      // Boss enters after a short dramatic beat with his retinue
      this.spawnTimer = 1.1;
      this.pendingBoss = z.boss;
    } else {
      this.pendingBoss = null;
    }

    // Position barriers at zone edges (invisible walls shown as bar tables / furniture pile)
    this._setBarriers(z.minX, z.maxX);

    // Ambient excitement for spectators
    for (const s of this._spectators) s.excited = 3.5;
  }

  _spawnNextWave() {
    if (this.waveIndex >= this.spawnQueue.length) return;
    const batch = this.spawnQueue[this.waveIndex];
    this.waveIndex++;
    this._spawnGroup(batch, false);
  }

  _spawnGroup(list, isBossSpawn) {
    const z = this.zoneDef;
    const minX = this.arena ? this.arena.minX : 60;
    const maxX = this.arena ? this.arena.maxX : 1220;
    list.forEach((type, i) => {
      // Spawn from door / right edge / drop-in from above
      const fromLeft = i % 3 === 0;
      const x = isBossSpawn ? (minX + maxX) * 0.5 + 140
        : (fromLeft ? clamp(minX + 30 + i * 36, minX + 20, maxX - 20)
                    : clamp(maxX - 30 - i * 42, minX + 20, maxX - 20));
      const y = rand(GROUND.top + 25, GROUND.bottom - 15);
      const f = this.spawnFighter(type, {
        x, y, z: isBossSpawn ? 0 : (fromLeft ? 0 : 120),
        facing: fromLeft ? 1 : -1,
        isPlayer: false, team: 1,
      });
      if (!isBossSpawn && !fromLeft) {
        f.vz = -40;
        f.landSlam = f.typeDef.weight >= 90 ? 0.4 : 0;
      }
      if (f.isBoss) {
        this.boss = f;
      }
    });
  }

  spawnFighter(type, opts = {}) {
    const f = new Fighter(this, { type, ...opts });
    this.allFighters.push(f);
    if (!f.dead) this.fighters.push(f);
    return f;
  }

  get aliveEnemies() {
    return this.fighters.filter((f) => f.team !== 0 && !f.dead && !f.markForRemoval);
  }

  // ---------------------------------------------------------------- combat resolution

  // Perform a melee sweep attack from `attacker`. Returns list of hit fighters.
  meleeSweep(attacker, spec) {
    const reach = spec.reach || 95;
    const arc = spec.arc || 1.1;
    const hits = [];
    const dmgMult = spec.dmgMult || 1;
    const targets = this.fighters;
    for (const t of targets) {
      if (t === attacker || t.dead || t.markForRemoval) continue;
      if (!spec.friendlyFire && t.team === attacker.team) continue;
      if (attacker.attract && t.team === attacker.team) continue;
      if (t.iframe > 0 && !spec.ignoreIframe) continue;
      // Position: t.x +/- reach relative to attacker facing, y within depth band
      const dx = t.x - attacker.x;
      const dir = attacker.facing || 1;
      const forward = dx * dir;
      const dy = Math.abs(t.y - attacker.y);
      const maxDepth = spec.depth || (attacker.scaleZ || 1) * 42 + (spec.depthBonus || 0);
      if (forward < -(t.halfWidth || 22) * 0.65 || forward > reach + (t.halfWidth || 22)) continue;
      if (dy > maxDepth) continue;
      // Z overlap (attacker's strike height vs target's body height)
      const aZ = attacker.z || 0;
      const strikeLow = aZ - 10;
      const strikeHigh = aZ + (spec.height || 95) + (attacker.zBody || 95);
      if (t.z > strikeHigh || t.z + t.bodyHeight < strikeLow) continue;
      // Wide arcs (spin attacks) can also hit slightly behind
      if (spec.spin) {
        if (Math.hypot(dx, (t.y - attacker.y) * 1.9) > reach + (t.halfWidth || 22)) continue;
      }
      // Boss shield / armor check happens inside takeDamage
      const res = t.takeDamage(spec.damage || 10, attacker, {
        knockX: spec.knockX ?? 180,
        knockY: spec.knockY ?? 40,
        launchZ: spec.launchZ ?? 120,
        dir: spec.knockDir || (dx === 0 ? dir : Math.sign(dx)),
        stun: spec.stun ?? 0.28,
        tag: spec.tag || 'light',
        weapon: spec.weapon || null,
        unblockable: spec.unblockable,
        crit: spec.crit,
      });
      if (res !== false && !res.blocked) {
        hits.push({ target: t, res });
      } else if (res && res.blocked) {
        this.particles.burst('spark', t.x - t.facing * 18, t.y - 90, 6, { spread: 160, up: 60 });
        this.soundPlay('block');
      }
    }

    // Props also take melee hits
    if (spec.hitProps !== false) {
      const propHits = this.props.meleeHit(attacker.x + attacker.facing * reach * 0.55, attacker.y, reach * 0.75, spec.depth || 55, {
        damage: (spec.damage || 10) * (spec.propMult || 1.1),
        dir: attacker.facing,
        byPlayer: attacker.isPlayer || attacker.team === 0,
        attacker,
      });
      for (const ph of propHits) {
        this._onPropDamaged(ph.prop, ph.result, attacker);
      }
    }

    if (hits.length > 0) {
      // Hit resolution feedback: sparks, hitstop, sound
      let first = hits[0];
      const hx = first.target.x - first.target.facing * 12;
      const hy = first.target.y - 88 - first.target.z;
      this.particles.burst('hit', hx, hy, spec.tag === 'heavy' ? 22 : 12, { spread: 220, up: 110 });
      if (spec.tag === 'heavy') {
        this.particles.burst('wood', hx, hy, 6, { spread: 180, up: 160 });
        this.shockwaves.spawn(first.target.x, first.target.y, { color: 0xffd166, maxR: 110, duration: 0.28 });
      }
      const heavy = spec.tag === 'heavy' || spec.tag === 'special';
      this.hitstop(heavy ? 0.075 : 0.038);
      this.addShake(heavy ? 0.55 : 0.22);
      this.soundPlay(spec.tag === 'special' ? 'special' : (heavy ? 'heavy' : 'hit'), { crit: spec.crit });
      if (attacker.isPlayer) {
        this.bleatSound('enemy', 0.7);
        this.registerPlayerHit(first.target, spec);
      } else if (first.target.isPlayer) {
        this.bleatSound('player', 1);
      }
    }

    return hits;
  }

  registerPlayerHit(target, spec) {
    this.combo++;
    this.comboTimer = 2.6;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    const mult = 1 + Math.min(3, this.combo * 0.06);
    this.score += Math.round((spec.score || 20) * mult);
    if (this.combo > 0 && this.combo % 10 === 0) {
      this.floatText.show(this.player.x, this.player.y - 210, `${this.combo} УДАРОВ!`, { color: '#ffd166', size: 30 });
    }
  }

  onPlayerHitLanded(target, damage, tag) {
    this.player.rageGain(tag === 'heavy' ? 4.2 : (tag === 'special' ? 1.2 : 3.0));
  }

  onPlayerDamaged(amount) {
    this.combo = 0;
    this.comboTimer = 0;
    this.addShake(0.45);
    this.damageVignette(0.45);
  }

  damageVignette(strength = 0.5) {
    this.flashOverlay.setFillStyle(0xc92a2a, 1).setAlpha(strength * 0.5);
    this.tweens.add({ targets: this.flashOverlay, alpha: 0, duration: 320, ease: 'Quad.easeOut' });
  }

  flashScreen(color = 0xfff1c2, alpha = 0.28, duration = 200) {
    this.flashOverlay.setFillStyle(color, 1).setAlpha(alpha);
    this.tweens.add({ targets: this.flashOverlay, alpha: 0, duration, ease: 'Quad.easeOut' });
  }

  onFighterKilled(fighter, killer) {
    // Remove from active list, leave corpse for a while
    this.fighters = this.fighters.filter((f) => f !== fighter);
    if (fighter.isPlayer) {
      this.bleatSound('player', 1.2);
      this.soundPlay('ko');
      this.addShake(0.8);
      this.slowmo(0.3, 1.4, true);
      this.zoneState = 'gameover-pending';
      this.endTimer = { t: 1.9, real: true, fn: () => this._finishGameOver() };
      this.events.emit('playerdied', {});
      return;
    }

    const byPlayer = killer && (killer.isPlayer || killer.team === 0);
    if (byPlayer) {
      this.kills++;
      const pts = fighter.typeDef.score || 200;
      const bonus = Math.round(pts * (1 + Math.min(2, this.combo * 0.05)));
      this.score += bonus;
      this.floatText.show(fighter.x, fighter.y - fighter.z - 150, `+${bonus}`, { color: '#ffd166', size: 26 });
      this.player.rageGain(fighter.isBoss ? 35 : 10);
      if (fighter.isBoss || fighter.type === 'bouncer') {
        // Rage drop / food drop from big enemies
        if (fighter.isBoss) {
          this.pickups.spawn(fighter.x, fighter.y, 'ale');
          this.pickups.spawn(fighter.x + 40, fighter.y + 12, 'meat');
          this.pickups.spawn(fighter.x - 40, fighter.y - 10, 'rage');
        } else {
          this.pickups.spawn(fighter.x, fighter.y, chance(0.5) ? 'meat' : 'ale');
        }
      } else if (chance(0.22)) {
        this.pickups.spawn(fighter.x, fighter.y, pick(['ale', 'rage', 'coin']));
      }
    }

    if (fighter.isBoss) {
      this.boss = null;
      this.soundPlay('victory');
      this.bleatSound('boss', 1.5);
      this.addShake(1.0);
      this.flashScreen(0xffd166, 0.5, 450);
      this.particles.burst('confetti', fighter.x, fighter.y - 120, 90, { spread: 380, up: 420 });
      this.slowmo(0.25, 1.6, true);
      // Boss death clears remaining minions (they flee / collapse)
      for (const f of this.aliveEnemies.slice()) {
        if (f !== fighter) f.fleeAndCollapse();
      }
      if (this.zoneIndex >= ZONES.length - 1 && this.zoneState === 'fighting') {
        this.zoneState = 'victory-pending';
        this.endTimer = { t: 2.6, real: true, fn: () => this._finishVictory() };
      }
    } else {
      this.soundPlay('bodyfall');
      this.bleatSound('enemy', 1.1);
    }

    // Drop equipped weapon
    if (fighter.weapon) {
      this.pickups.spawnWeapon(fighter.x, fighter.y, fighter.weapon.key, fighter.weapon.durability);
    }
  }

  _finishGameOver() {
    if (this.mode !== 'playing') return;
    this.mode = 'gameover';
    this.timeScale = 1;
    saveRecord({ score: this.score, zone: this.zoneIndex, zoneName: this.zoneDef.name, victory: false, styleKey: this.styleKey, kills: this.kills });
    this.events.emit('gameover', {
      score: this.score, kills: this.kills, maxCombo: this.maxCombo, breaks: this.breaks,
      zoneIndex: this.zoneIndex, zoneName: this.zoneDef.name, victory: false, runTime: this.runTime,
      canRevive: true,
    });
  }

  _triggerVictory() {
    if (this.zoneState !== 'fighting') return;
    this.zoneState = 'victory-pending';
    this.endTimer = { t: 2.2, real: true, fn: () => this._finishVictory() };
    this.slowmo(0.3, 1.4, true);
  }

  _finishVictory() {
    if (this.mode !== 'playing') return;
    this.mode = 'victory';
    this.timeScale = 1;
    // Clean up any leftover projectiles so victory tableau is calm
    this.projectiles.clear();
    this.bottleRain = null;
    saveRecord({ score: this.score, zone: ZONES.length - 1, zoneName: ZONES[ZONES.length - 1].name, victory: true, styleKey: this.styleKey, kills: this.kills });
    this.events.emit('victory', {
      score: this.score, kills: this.kills, maxCombo: this.maxCombo, breaks: this.breaks,
      zoneIndex: ZONES.length - 1, zoneName: ZONES[ZONES.length - 1].name, victory: true, runTime: this.runTime,
    });
  }

  _onPropDamaged(prop, result, attacker) {
    if (!prop || !result) return;
    if (result.broken) {
      this.breaks++;
      this.addShake(prop.kind === 'barrel' ? 0.5 : 0.28);
      this.soundPlay(prop.kind === 'barrel' || prop.kind === 'powder' ? 'woodbreak' : (prop.kind === 'bottle' || prop.kind === 'mug' ? 'glass' : 'woodbreak'));
      if (prop.kind === 'bottle' || prop.kind === 'mug') this.soundPlay('glass');
      this.particles.burst(prop.kind === 'bottle' || prop.kind === 'mug' ? 'glass' : 'wood', prop.x, prop.y - 30, 18, { spread: 220, up: 220 });
      if (attacker && attacker.isPlayer) this.score += 30;
      if (prop.kind === 'table') this.bleatSound('enemy', 0.5);
      // Chance to drop food or weapon from broken furniture
      if (prop.loot) {
        if (prop.loot === 'weapon') {
          this.pickups.spawnWeapon(prop.x, prop.y, prop.weaponKey || pick(['bottle', 'mug', 'stool', 'pan']), 100);
        } else if (prop.loot === 'food') {
          this.pickups.spawn(prop.x, prop.y, pick(['ale', 'meat']));
        }
      } else if (prop.kind === 'barrel' && chance(0.55)) {
        this.pickups.spawn(prop.x, prop.y, 'ale');
      }
      // Shattering bottles leave glass shards & ale puddle
      if (prop.kind === 'bottle') {
        this.puddles.add(prop.x, prop.y, 'ale', 55);
      }
    } else if (result.hit) {
      this.soundPlay('hitwood');
    }
  }

  onWeaponPicked(prop, by) {
    this.soundPlay('pickup');
    if (by && by.isPlayer) this.floatText.show(by.x, by.y - 170, prop.def.name, { color: '#ffe8a3', size: 22 });
  }

  // Explosion of powder barrel: chain damage + chain-ignition of nearby barrels
  detonateBarrel(prop, source = null) {
    const x = prop.x, y = prop.y;
    const R = 235;
    this.soundPlay('explosion');
    this.bleatSound('goat', 0.9);
    this.addShake(1.0);
    this.flashScreen(0xff9f43, 0.42, 280);
    this.hitstop(0.09);
    this.particles.burst('fire', x, y - 35, 55, { spread: 420, up: 420, life: 0.9 });
    this.particles.burst('smoke', x, y - 40, 26, { spread: 180, up: 170, life: 1.6 });
    this.particles.burst('wood', x, y - 30, 26, { spread: 340, up: 340, life: 1.3 });
    this.shockwaves.spawn(x, y, { color: 0xff922b, maxR: 300, duration: 0.45, ring: true });
    // Scorch mark
    const scorch = this.add.image(x, y, 'scorch').setAlpha(0.65);
    this.decalLayer.add(scorch);
    this.tweens.add({ targets: scorch, alpha: 0, delay: 9000, duration: 4000, onComplete: () => scorch.destroy() });

    // Damage fighters in blast radius (player takes reduced self-damage from own chain)
    const list = this.allFighters.slice();
    for (const f of list) {
      if (f.dead || f.markForRemoval) continue;
      const dx = f.x - x, dy = (f.y - y) * 1.6;
      const dist = Math.hypot(dx, dy);
      if (dist > R) continue;
      const falloff = 1 - (dist / R) * 0.55;
      const dmg = Math.round(68 * falloff * (f.isPlayer ? 0.55 : 1));
      f.takeDamage(dmg, source || prop, {
        knockX: 520 * falloff + 160, launchZ: 430 * falloff + 90,
        dir: dx === 0 ? 1 : Math.sign(dx), stun: 0.9, tag: 'explosion', unblockable: true,
      });
      if (f.isPlayer) this.bleatSound('player', 1.2);
    }

    // Chain other powder barrels and break furniture
    const near = this.props.queryRadius(x, y, 250);
    for (const other of near) {
      if (other === prop || other.dead) continue;
      if (other.kind === 'powder') {
        // Chain ignite with small delay so the chain is visible
        other.igniteChain(rand(0.12, 0.28), source);
      } else {
        other.takeDamage(90, x, source, 'explosion');
        this._onPropDamaged(other, { hit: true, broken: other.dead }, source);
      }
    }
    // Breakable props pushed hard
    this.props.shakeAll(x, y, 240);
  }

  // ---------------------------------------------------------------- hazards

  startBottleRain(duration = 9) {
    this.bottleRain = { time: duration, tick: 0, warn: [] };
    this.floatText.show(this.camFocusX, 250, 'БУТЫЛОЧНЫЙ ДОЖДЬ!', { color: '#ff922b', size: 34, life: 2.2 });
  }

  _updateRain(dt) {
    const br = this.bottleRain;
    if (!br) return;
    br.time -= dt;
    br.tick -= dt;
    if (br.tick <= 0) {
      br.tick = rand(0.42, 0.85);
      const x = this.arena ? rand(this.arena.minX + 30, this.arena.maxX - 30) : rand(100, 1180);
      const y = rand(GROUND.top + 12, GROUND.bottom - 10);
      const warn = this.add.image(x, y, 'shadow').setScale(0.8).setTint(0xff5a36).setAlpha(0.6);
      this.decalLayer.add(warn);
      this.tweens.add({ targets: warn, alpha: 0, duration: 1500, onComplete: () => warn.destroy() });
      this.time.delayedCall(1450, () => {
        if (this.mode !== 'playing' || this.paused) return;
        const proj = this.projectiles.spawnBottleFall(x, y);
      });
    }
    if (br.time <= 0) this.bottleRain = null;
  }

  onProjectileStep(p, dt) {
    // Bottle rain projectiles that hit the floor break and damage nearby fighters
    if (p.kind === 'rain' && p.hitFloor) {
      p.done = true;
      this.soundPlay('glass');
      this.particles.burst('glass', p.x, p.y - 10, 12, { spread: 170, up: 120 });
      this.puddles.add(p.x, p.y, 'glass', 46, 4.5);
      this.shockwaves.spawn(p.x, p.y, { color: 0x74c0fc, maxR: 75, duration: 0.25 });
      for (const f of this.fighters.slice()) {
        if (f.dead) continue;
        if (Math.abs(f.x - p.x) < 72 && Math.abs(f.y - p.y) < 30) {
          f.takeDamage(f.isPlayer ? 9 : 14, null, {
            knockX: 150, launchZ: 80, dir: f.x >= p.x ? 1 : -1, stun: 0.35, tag: 'glass', unblockable: true,
          });
        }
      }
    }
  }

  onShockwaveStep(sw, dt) {
    // Boss shockwaves travel along ground and hit the player
    if (!sw.hits) sw.hits = new Set();
    for (const f of this.fighters.slice()) {
      if (f.dead || sw.hits.has(f.id)) continue;
      if (sw.team === f.team) continue;
      if (f.z > 52) continue; // jump over ground shockwaves!
      if (Math.abs(f.x - sw.x) < sw.r * 0.85 && Math.abs(f.y - sw.y) < 34) {
        sw.hits.add(f.id);
        f.takeDamage(sw.damage || 16, sw.owner || null, {
          knockX: 300, launchZ: 260, dir: f.x >= sw.x ? 1 : -1, stun: 0.5, tag: 'shock', unblockable: true,
        });
      }
    }
  }

  // ---------------------------------------------------------------- update

  hitstop(duration) {
    this.hitstopTimer = Math.max(this.hitstopTimer, duration);
  }

  slowmo(scale, duration, real = false) {
    this.slowmoScale = scale;
    this.slowmoTimer = duration;
    this.slowmoReal = real;
  }

  addShake(amount) {
    this.shakeTrauma = Math.min(1.2, this.shakeTrauma + amount);
  }

  setPaused(flag) {
    if (this.mode !== 'playing') { this.paused = false; return; }
    this.paused = !!flag;
    if (this.paused) this.clearInputs();
  }

  setHelpOpen(flag) {
    this.helpOpen = !!flag;
  }

  update(time, deltaMs) {
    if (!this.ready) return;
    // FPS tracking
    this._fpsAcc += deltaMs;
    this._fpsFrames++;
    if (this._fpsAcc >= 500) {
      this.fps = Math.round((this._fpsFrames * 1000) / this._fpsAcc);
      this._fpsAcc = 0;
      this._fpsFrames = 0;
    }

    // Handle global edge commands (pause/mute) through UI event
    if (this.inputSys.pressQueue.has('pause')) {
      this.events.emit('requestpause');
    }
    if (this.inputSys.pressQueue.has('mute')) {
      this.events.emit('requestmute');
    }

    const realDt = Math.min(0.05, Math.max(0, deltaMs / 1000));

    if (this.paused || this.helpOpen) {
      this.events.emit('frame', this.getProbe());
      return;
    }

    // Slow-motion decay uses real time
    if (this.slowmoTimer > 0) {
      this.slowmoTimer -= realDt;
      this.timeScale = this.slowmoScale;
      if (this.slowmoTimer <= 0) { this.slowmoTimer = 0; this.timeScale = 1; }
    }

    // Hitstop freezes simulation briefly (visuals keep breathing)
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= realDt;
      this._updateCamera(realDt);
      this.events.emit('frame', this.getProbe());
      return;
    }

    const dt = realDt * this.timeScale;
    this.elapsed += dt;

    // Fixed timestep accumulator for deterministic gameplay
    this._acc = (this._acc || 0) + dt;
    const STEP = 1 / 60;
    let steps = 0;
    while (this._acc >= STEP && steps < 4) {
      this._fixedUpdate(STEP);
      this._acc -= STEP;
      steps++;
      if (this.paused || this.hitstopTimer > 0) break;
    }
    if (steps === 4) this._acc = 0;

    this._visualUpdate(dt, realDt);
    this.events.emit('frame', this.getProbe());
  }

  _fixedUpdate(dt) {
    const inp = this.mode === 'playing' && this.player && !this.player.dead ? this._readInput() : null;

    // Update fighters
    for (const f of this.allFighters.slice()) {
      if (f.markForRemoval) { f.destroy(); continue; }
      if (f === this.player && inp) f.setInput(inp);
      else if (f !== this.player) f.setInput(null);
      f.step(dt);
    }

    // Rebuild active list (remove dead & destroyed cleanly)
    this.allFighters = this.allFighters.filter((f) => !f.destroyed);

    // Pairwise soft body separation so fighters do not stack on one spot
    const list = this.fighters;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (a.dead || a.state === 'thrown') continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (b.dead || b.state === 'thrown') continue;
        const dx = b.x - a.x, dy = (b.y - a.y) * 2.1;
        const minD = (a.halfWidth + b.halfWidth) * 0.82;
        const d = Math.hypot(dx, dy);
        if (d < minD && d > 0.001) {
          const push = (minD - d) * 0.5;
          const nx = dx / d, ny = (dy / d) / 2.1;
          const wa = a.isBoss ? 0.3 : 1, wb = b.isBoss ? 0.3 : 1;
          a.x -= nx * push * wa; a.y -= ny * push * wa;
          b.x += nx * push * wb; b.y += ny * push * wb;
        }
      }
    }

    // Arena bounds clamping
    if (this.arena && (this.mode === 'playing')) {
      for (const f of this.fighters) {
        if (f.dead) continue;
        const pad = f.isBoss ? 34 : 20;
        f.x = clamp(f.x, this.arena.minX + pad, this.arena.maxX - pad);
        f.y = clamp(f.y, GROUND.top, GROUND.bottom);
      }
    }

    // Depth sort entity layer by feet position
    this.entityLayer.sort('y');

    // Props physics & hazards
    this.props.update(dt);
    this.puddles.update(dt, this.fighters);
    this.projectiles.update(dt, this);
    this.shockwaves.update(dt, this);
    this.pickups.update(dt, this.player);

    if (this.mode === 'playing') {
      this.runTime += dt;
      if (this.comboTimer > 0) {
        this.comboTimer -= dt;
        if (this.comboTimer <= 0) this.combo = 0;
      }

      // Timers for end transitions run on real time
      if (this.endTimer) {
        this.endTimer.t -= dt / Math.max(0.15, this.timeScale);
        if (this.endTimer.t <= 0) {
          const fn = this.endTimer.fn;
          this.endTimer = null;
          fn();
        }
      }

      if (this.player && !this.player.dead) this._updateDirector(dt);
    } else if (this.mode === 'attract') {
      this._updateAttract(dt);
    }
  }

  _updateAttract(dt) {
    this.attractTimer += dt;
    // Keep background brawl lively: respawn fighters when fewer than 3 active
    this.attractSpawn -= dt;
    const active = this.fighters.filter((f) => !f.dead).length;
    if (active < 3 && this.attractSpawn <= 0) {
      this.attractSpawn = 2.2;
      const types = ['brawler', 'drunk', 'charger', 'brawler'];
      const t = pick(types);
      const side = chance(0.5) ? 1 : -1;
      const x = side < 0 ? 90 : 1190;
      const f = this.spawnFighter(t, { x, y: rand(470, 630), z: 0, facing: -side, team: chance(0.5) ? 0 : 1, attract: true, styleKey: t === 'drunk' ? 'drunk' : undefined });
      f.attract = true;
    }
    // Periodically smash a chair in the background for ambience
    if (chance(dt * 0.4)) {
      this.particles.burst('wood', rand(250, 1000), rand(420, 560), 8, { spread: 150, up: 180 });
    }
  }

  _updateDirector(dt) {
    const z = this.zoneDef;

    // Zone clear & travel flow
    if (this.zoneState === 'fighting') {
      // Boss spawn delay handled here
      if (this.pendingBoss) {
        this.spawnTimer -= dt;
        if (this.spawnTimer <= 0) {
          const bt = this.pendingBoss;
          this.pendingBoss = null;
          const bx = clamp(this.player.x + 330, this.arena.minX + 140, this.arena.maxX - 80);
          const boss = this.spawnFighter(bt, {
            x: bx, y: 548, z: 0, facing: -1, isPlayer: false, team: 1,
          });
          boss.entryRoar = true;
          this.boss = boss;
          this.addShake(0.7);
          this.bleatSound('boss', 1.4);
          this.soundPlay('bosshorn');
          this.floatText.show(boss.x, boss.y - 235, ENEMY_TYPES[bt].title, { color: '#ff8787', size: 32, life: 2.6 });
          // Boss minion wave if defined
          if (z.minions && z.minions.length) this._spawnGroup(z.minions, false);
        }
      }

      // Spawn next wave when current alive count drops low enough
      const alive = this.aliveEnemies.length;
      const pending = this.waveIndex < this.spawnQueue.length || this.pendingBoss;
      if (pending) {
        this.spawnTimer -= dt;
        const threshold = z.boss ? 0 : (this.waveIndex <= 1 ? 2 : 1);
        if ((alive <= threshold && this.spawnTimer <= -0.4) || this.spawnTimer <= -4.5) {
          this.spawnTimer = 1.4;
          if (!this.pendingBoss) this._spawnNextWave();
        }
      } else if (alive === 0 && !this.boss) {
        // Zone cleared!
        this.zoneState = 'cleared';
        this.clearDelay = 0;
        this._setBarriers(null, null);
        const bonus = 500 + this.zoneIndex * 250;
        this.score += bonus;
        this.events.emit('zonecleared', { index: this.zoneIndex, bonus });
        this.soundPlay('zoneclear');
        this.bleatSound('player', 1);

        if (this.zoneIndex >= ZONES.length - 1) {
          this._triggerVictory();
          return;
        }

        // Heal pickup + travel target to next tavern area
        const nextZ = ZONES[this.zoneIndex + 1];
        this.travelTarget = { x: nextZ.startX, y: 545, nextIndex: this.zoneIndex + 1 };
        // Drop some recovery if player hurt
        if (this.player.hp < this.player.maxHp * 0.8) {
          this.pickups.spawn(this.player.x + 90, this.player.y, 'meat');
        }
        this.floatText.show(this.player.x, this.player.y - 195, 'ДАЛЬШЕ ПО ТАВЕРНЕ →', { color: '#8ce99a', size: 26, life: 3.2 });
      }
    } else if (this.zoneState === 'cleared' && this.travelTarget) {
      const tx = this.travelTarget.x;
      // Once player walks past target (or approaches it), trigger next zone
      if (this.player.x >= tx - 40) {
        const nextIdx = this.travelTarget.nextIndex;
        this.travelTarget = null;
        this.player.x = ZONES[nextIdx].minX + 90;
        this._triggerZone(nextIdx);
      }
    }

    // Periodic tavern hazards in certain zones (bottle rain during bar brawls)
    if (z.hazard === 'rain' && this.zoneState === 'fighting') {
      this.hazardTimer -= dt;
      if (this.hazardTimer <= 0) {
        this.hazardTimer = rand(15, 21);
        this.startBottleRain(7.5);
      }
    }
  }

  // ---------------------------------------------------------------- visuals (variable dt)

  _visualUpdate(dt, realDt) {
    // Fighters sync their rig to simulation state
    for (const f of this.allFighters) f.syncVisual(dt);

    // Spectators & ambient animation
    const t = this.elapsed;
    for (const s of this._spectators) {
      s.phase += dt;
      if (s.excited > 0) s.excited -= dt;
      const excited = s.excited > 0 || this.mode === 'playing' && this.combo >= 5;
      s.rig.stepVisual(dt, {
        state: excited ? 'cheer' : 'idle',
        time: s.phase * (excited ? 2.2 : 1),
        facing: s.baseX > 600 ? -1 : 1,
        walkSpeed: 0,
      });
    }

    // Lamp sway + fire flicker
    for (const l of this.lamps) {
      const sw = Math.sin(t * 1.3 + l.phase) * 0.035;
      l.lamp.setRotation(sw);
      l.glow.setAlpha(0.28 + Math.sin(t * 7.3 + l.phase) * 0.03);
    }
    for (const f of this._fires) {
      f.phase += dt;
      const idx = Math.floor(f.phase * 12) % 3;
      f.img.setTexture(`flame-${idx}`);
      f.img.setScale(0.6 + Math.sin(f.phase * 23) * 0.05, 0.62 + Math.cos(f.phase * 17) * 0.07);
    }

    // Particles & floating text step in real-ish time (scaled by slow-mo for drama)
    this.particles.update(dt);
    this.floatText.update(dt);

    // Camera follow + shake
    this._updateCamera(realDt);
  }

  _updateCamera(realDt) {
    let targetX = VIEW.width / 2;
    if (this.player && this.mode !== 'attract') {
      const minX = this.arena ? Math.min(this.arena.minX, 40) : 0;
      const maxX = this.arena ? Math.max(this.arena.maxX, VIEW.width - 40) : VIEW.width;
      targetX = clamp(this.player.x + this.player.facing * 80, minX + 300, maxX - 300);
      // Blend slightly with average enemy position to frame action
      const enemies = this.aliveEnemies;
      if (enemies.length) {
        let sum = 0;
        for (const e of enemies) sum += e.x;
        targetX = targetX * 0.75 + (sum / enemies.length) * 0.25;
      }
      targetX = clamp(targetX, 560, 720);
    } else {
      targetX = 640 + Math.sin(this.elapsed * 0.22) * 90;
    }

    this.camFocusX += (targetX - this.camFocusX) * Math.min(1, realDt * 4.5);

    this.shakeTrauma = Math.max(0, this.shakeTrauma - realDt * 2.4);
    const mag = this.shakeTrauma * this.shakeTrauma * CAMERA.maxShake;
    const sx = rand(-1, 1) * mag;
    const sy = rand(-1, 1) * mag * 0.7;

    const shiftX = (VIEW.width / 2 - this.camFocusX) + sx;
    const shiftY = sy;

    // Parallax: far wall moves less than foreground
    this.hall.x = shiftX * 0.92;
    this.decalLayer.x = shiftX;
    this.entityLayer.x = shiftX;
    this.fxLayer.x = shiftX;
    this.bgFar.x = shiftX * 0.08;
    this.foreLayer.x = shiftX * 1.06;

    for (const s of this._spectators) {
      s.rig.root.setPosition(s.baseX + this.hall.x - shiftX * 0.92 + s.baseX * 0, s.baseY);
    }
    // Keep spectator positions consistent with hall container
    this.entityLayer.sort('y');
  }

  getProbe() {
    const p = this.player;
    return {
      ready: this.ready,
      mode: this.mode,
      paused: this.paused,
      helpOpen: this.helpOpen,
      fps: this.fps,
      renderer: this.game.renderer ? (this.game.renderer.type === Phaser.WEBGL ? 'webgl' : 'canvas') : 'none',
      timeScale: Number(this.timeScale.toFixed(3)),
      zoneIndex: this.zoneIndex,
      zoneName: this.zoneIndex >= 0 && ZONES[this.zoneIndex] ? ZONES[this.zoneIndex].name : '',
      zoneState: this.zoneState,
      waveIndex: this.waveIndex || 0,
      totalWaves: this.spawnQueue.length,
      score: this.score,
      kills: this.kills,
      combo: this.combo,
      maxCombo: this.maxCombo,
      breaks: this.breaks,
      enemiesAlive: this.aliveEnemies.length,
      enemyTypes: this.aliveEnemies.map((e) => ({ type: e.type, hp: Math.round(e.hp), maxHp: e.maxHp, x: Math.round(e.x), y: Math.round(e.y), state: e.state })),
      boss: this.boss && !this.boss.dead ? { type: this.boss.type, name: this.boss.typeDef.name, hp: Math.round(this.boss.hp), maxHp: this.boss.maxHp, phase: this.boss.phase, state: this.boss.state, x: Math.round(this.boss.x) } : null,
      player: p ? {
        x: Math.round(p.x), y: Math.round(p.y), z: Math.round(p.z),
        hp: Math.round(p.hp), maxHp: p.maxHp, rage: Math.round(p.rage), maxRage: p.maxRage,
        state: p.state, weapon: p.weapon ? { key: p.weapon.key, durability: Math.round(p.weapon.durability) } : null,
        dead: p.dead, facing: p.facing,
      } : null,
      propsAlive: this.props.props.filter((pr) => !pr.dead).length,
      projectiles: this.projectiles.items.filter((i) => i.active).length,
      bottleRain: !!this.bottleRain,
      particles: this.particles.activeCount(),
      arena: this.arena,
      travelTarget: this.travelTarget ? { x: this.travelTarget.x, nextIndex: this.travelTarget.nextIndex } : null,
    };
  }
}
