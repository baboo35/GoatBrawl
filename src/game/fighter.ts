// Боец (игрок или ИИ): физика в плоскости 2.5D (x, глубина y, высота прыжка z),
// конечный автомат состояний, комбо, оружие, таран, ярость и архетипы ИИ.

import type Phaser from 'phaser';
import {
  ENEMY_TYPES,
  CHARACTERS,
  WEAPONS,
  WORLD,
  type CharacterDef,
  type EnemyDef,
  type EnemyTypeKey,
  type StyleKey,
  type WeaponKey,
} from './config';
import { GoatRig, type RigAnimState } from './rig';
import type { TavernScene } from './scene';

let NEXT_FIGHTER_ID = 1;
const COMIC_WORDS = ['ХРЯСЬ!', 'БАМ!', 'РОГАМИ!', 'МЕ-Е!', 'ДЫНЬ!', 'В ЩИ!'] as const;

export type FighterState =
  | 'idle'
  | 'walk'
  | 'air'
  | 'attack'
  | 'heavy'
  | 'throw'
  | 'dash'
  | 'special'
  | 'windup'
  | 'chargePrep'
  | 'charge'
  | 'hurt'
  | 'launched'
  | 'spawn'
  | 'down'
  | 'getup'
  | 'stunned'
  | 'slip'
  | 'cheer'
  | 'dead';

export type WindupKind =
  | 'melee'
  | 'chefCombo'
  | 'bossCombo'
  | 'bottleThrow'
  | 'slam'
  | 'bossSlam'
  | 'bottleRain';

export interface PlayerInputState {
  moveX: number;
  moveY: number;
  lightPressed: boolean;
  heavyPressed: boolean;
  jumpPressed: boolean;
  dashPressed: boolean;
  specialPressed: boolean;
  dropPressed: boolean;
}

export interface FighterOptions {
  isPlayer?: boolean;
  charIndex?: number;
  enemyType?: EnemyTypeKey;
  x?: number;
  y?: number;
  z?: number;
  facing?: number;
}

export interface AttackData {
  reach: number;
  dmg: number;
  kb: number;
  vz: number;
  kd: boolean;
  heavy: boolean;
  ry: number;
  rx?: number;
  breakArmor?: boolean;
  bothSides?: boolean;
  radial?: boolean;
  fromSpecial?: boolean;
  enemySwing?: boolean;
}

export interface DamageSource {
  attacker?: Fighter | null;
  dirX?: number;
  dirY?: number;
  kb?: number;
  vz?: number;
  kd?: boolean;
  heavy?: boolean;
  breakArmor?: boolean;
  explosion?: boolean;
  fromSpecial?: boolean;
  self?: boolean;
  kbCharge?: boolean;
  noDrop?: boolean;
}

interface AiMemory {
  cool: number;
  thinkT: number;
  throwCd: number;
  bottleRainCd: number;
  slotY: number;
  phase: number;
  phase66: boolean;
  phase33: boolean;
  comboLeft: number;
  chainStep?: number;
  chargeDir: number;
  chargeStartX: number;
  rainWarn: number;
  swaySeed: number;
}

export class Fighter {
  public scene: TavernScene;
  public id: number;
  public isPlayer: boolean;
  public team: number;
  public charId?: string;
  public enemyType?: EnemyTypeKey;
  public aiKind?: EnemyTypeKey;
  public name: string;
  public styleKey: StyleKey;
  public power: number;
  public baseSpeed: number;
  public attackSpeed: number;
  public maxHp: number;
  public hp: number;
  public boss = false;
  public scoreValue = 0;
  public specialType?: 'spin' | 'slam';
  public specialName = '';
  public cfg: CharacterDef | EnemyDef;

  public scale: number;
  public x: number;
  public y: number;
  public z: number;
  public vx = 0;
  public vy = 0;
  public vz = 0;
  public kx = 0;
  public ky = 0;
  public facing: number;
  public stamina = 100;
  public staminaDelay = 0;
  public rage = 0;
  public weapon: WeaponKey | null = null;
  public weaponDur = 0;
  public cosmeticWeapon: WeaponKey | null;

  public state: FighterState = 'idle';
  public t = 0;
  public dur = 0;
  public dead = false;
  public deadTimer = 0;
  public destroyed = false;
  public flee = false;
  public fleeDir = 0;
  public iframe = 0;
  public flashTimer = 0;
  public landSquash = 0;
  public dashCd = 0;
  public dashDx = 1;
  public dashDy = 0;
  public comboStep = 0;
  public comboCarry = 0;
  public queuedLight = false;
  public airAttack = false;
  public swingHits = new Set<number>();
  public swingCounted = false;
  public didAction = false;
  public armored = false;
  public superArmor = false;
  public specialTypeCur: 'spin' | 'slam';
  public specialTick = 0;
  public specialSecondWave = -1;
  public slammed = false;
  public landedSpecial = false;
  public slamRelease = false;
  public wave2Timer = -1;
  public alertFlag = false;
  public windupKind: WindupKind = 'melee';
  public aiTargetWeaponSwing = false;
  public attackData: AttackData = { reach: 108, dmg: 12, kb: 180, vz: 0, kd: false, heavy: false, ry: 44 };

  public ai: AiMemory;
  public rig: GoatRig;
  public laneImg: Phaser.GameObjects.Image;
  public circleImg: Phaser.GameObjects.Image;
  public anim: RigAnimState;

  constructor(scene: TavernScene, opts: FighterOptions) {
    this.scene = scene;
    this.id = NEXT_FIGHTER_ID++;
    this.isPlayer = Boolean(opts.isPlayer);
    this.team = this.isPlayer ? 0 : 1;

    if (this.isPlayer) {
      const cfg = CHARACTERS[opts.charIndex || 0] || CHARACTERS[0];
      this.cfg = cfg;
      this.charId = cfg.id;
      this.name = cfg.name;
      this.styleKey = cfg.style;
      this.power = cfg.power;
      this.baseSpeed = cfg.speed;
      this.attackSpeed = cfg.attackSpeed;
      this.maxHp = cfg.maxHp;
      this.specialType = cfg.specialType;
      this.specialName = cfg.specialName;
    } else {
      const et: EnemyTypeKey = opts.enemyType || 'drunk';
      const cfg = ENEMY_TYPES[et] || ENEMY_TYPES.drunk;
      this.cfg = cfg;
      this.enemyType = et;
      this.aiKind = cfg.ai;
      this.name = cfg.name;
      this.styleKey = cfg.style;
      this.power = cfg.power;
      this.baseSpeed = cfg.speed;
      this.attackSpeed = cfg.attackSpeed || 1;
      this.maxHp = Math.round(cfg.maxHp * scene.difficulty.enemyHp);
      this.boss = Boolean(cfg.boss);
      this.scoreValue = cfg.score;
      if (this.boss) this.specialType = 'slam';
    }

    this.hp = this.maxHp;
    this.scale = this.cfg.scale || 1;
    this.x = opts.x ?? 300;
    this.y = opts.y ?? 535;
    this.z = opts.z || 0;
    this.facing = opts.facing || 1;
    this.cosmeticWeapon = this.aiKind === 'chef' ? 'cleaver' : null;
    this.specialTypeCur = this.specialType || 'spin';

    this.ai = {
      cool: 0.5 + scene.rng.next() * 0.6,
      thinkT: 0,
      throwCd: 2.5 + scene.rng.next() * 3,
      bottleRainCd: 5,
      slotY: scene.rng.pick([-38, -22, 18, 36, 48]),
      phase: 1,
      phase66: false,
      phase33: false,
      comboLeft: 0,
      chargeDir: 1,
      chargeStartX: 0,
      rainWarn: 0,
      swaySeed: scene.rng.range(0, 10),
    };

    this.rig = new GoatRig(scene, this.styleKey, {
      scale: this.scale,
      x: this.x,
      y: this.y,
      facing: this.facing,
      phase: scene.rng.range(0, 6.28),
    });
    if (this.cosmeticWeapon) this.rig.setWeapon(this.cosmeticWeapon);

    // Переиспользуемые спрайты телеграфов (ноль созданий объектов в бою)
    this.laneImg = scene.add.image(0, 0, 'warn-lane').setVisible(false).setOrigin(0, 0.5);
    this.laneImg.setDepth(6);
    this.circleImg = scene.add.image(0, 0, 'warn-circle').setVisible(false);
    this.circleImg.setDepth(6);

    // Переиспользуемый объект анимации
    this.anim = {
      state: 'idle', t: 0, dur: 0, speedRatio: 0, facing: 1, z: 0, x: 0, y: 0,
      weapon: null, comboStep: 0, rageFull: false, auraLevel: 0, elapsed: 0,
      landSquash: 0, flash: false, alert: false, alpha: 1, airAttack: false, specialType: 'spin',
    };
  }

  setState(st: FighterState, dur = 0): void {
    this.state = st;
    this.t = 0;
    this.dur = dur;
    if (st !== 'chargePrep' && st !== 'charge') this.laneImg.setVisible(false);
    if (st !== 'windup' && st !== 'chargePrep') this.circleImg.setVisible(false);
  }

  isActionable(): boolean {
    return !this.dead && (this.state === 'idle' || this.state === 'walk' || this.state === 'air');
  }

  // ---------------- ДЕЙСТВИЯ ИГРОКА ----------------
  tryLight(): boolean {
    if (this.dead || this.flee) return false;
    if (this.state === 'air' && this.z > 14) {
      this._beginAttack(true);
      return true;
    }
    if (this.state === 'attack') {
      if (this.t > 0.06) this.queuedLight = true;
      return true;
    }
    if (this.state === 'air' && this.z > 1) {
      this.queuedLight = true;
      return true;
    }
    if (this.state !== 'idle' && this.state !== 'walk') return false;
    if (this.comboCarry > 0 && this.comboStep > 0 && this.comboStep < 3) this.comboStep += 1;
    else this.comboStep = 1;
    this._beginAttack(false);
    return true;
  }

  private _beginAttack(air: boolean): void {
    const speedK = this.attackSpeed;
    this.airAttack = Boolean(air);
    const hasWpn = Boolean(this.weapon);
    const baseDurs = [0.27, 0.29, 0.44];
    const dur = (air ? 0.34 : baseDurs[this.comboStep - 1] || 0.3) / speedK;
    this.setState('attack', dur);
    this.swingHits.clear();
    this.swingCounted = false;
    this.queuedLight = false;
    this.comboCarry = 0;
    const wpnDef = this.weapon ? WEAPONS[this.weapon] : null;
    this.attackData = {
      reach: wpnDef ? wpnDef.range : (air ? 116 : (this.comboStep === 3 ? 126 : 108)),
      dmg: wpnDef
        ? wpnDef.dmg * this.power * (this.comboStep === 3 ? 1.2 : 1)
        : (air ? 18 : (this.comboStep === 3 ? 22 : this.comboStep === 2 ? 14 : 12)) * this.power,
      kb: air ? 300 : (this.comboStep === 3 ? 430 : 175),
      vz: air ? 60 : (this.comboStep === 3 ? 290 : 0),
      kd: air ? true : this.comboStep === 3,
      heavy: this.comboStep === 3 || air,
      ry: 44,
    };
    const target = this.scene.findNearestOpponent(this, 165);
    if (target) {
      if (Math.abs(target.x - this.x) < this.attackData.reach + 70) this.facing = target.x >= this.x ? 1 : -1;
      const dy = target.y - this.y;
      if (Math.abs(dy) < 58) this.ky = Math.sign(dy) * 70;
    }
    this.vx = this.facing * (air ? 150 : (this.comboStep === 3 ? 230 : 135));
    this.scene.soundPlay('swing', { pitch: this.comboStep === 3 ? 0.75 : 1.05 });
  }

  tryHeavy(): boolean {
    if (this.dead || this.flee) return false;
    if (!this.isActionable()) return false;

    if (this.weapon && WEAPONS[this.weapon].kind === 'throw') {
      this.setState('throw', 0.27 / this.attackSpeed);
      this.didAction = false;
      this.iframe = Math.max(this.iframe, 0.12);
      return true;
    }

    if (this.isPlayer) {
      if (this.stamina < 22) {
        this.scene.notifyPlayer('Мало сил! Дай лёгким секунду отдохнуть.');
        this.scene.soundPlay('error');
        return false;
      }
      this.stamina -= 22;
      this.staminaDelay = 0.55;
    }
    const wpn = this.weapon ? WEAPONS[this.weapon] : null;
    const dur = (wpn ? 0.5 : 0.46) / this.attackSpeed;
    this.setState('heavy', dur);
    this.swingHits.clear();
    this.swingCounted = false;
    this.attackData = {
      reach: wpn ? wpn.range + 20 : 122,
      dmg: (wpn ? wpn.dmg * 1.3 : 27) * this.power,
      kb: 470,
      vz: 270,
      kd: true,
      heavy: true,
      breakArmor: true,
      ry: 48,
    };
    const target = this.scene.findNearestOpponent(this, 210);
    if (target) {
      this.facing = target.x >= this.x ? 1 : -1;
      const dy = target.y - this.y;
      if (Math.abs(dy) < 56) this.ky = Math.sign(dy) * 80;
    }
    this.scene.soundPlay('swing', { pitch: 0.68 });
    return true;
  }

  private _throwWeapon(): void {
    if (!this.weapon) return;
    const w = WEAPONS[this.weapon];
    const target = this.scene.findNearestOpponent(this, 520);
    let dx = this.facing;
    let dy = 0;
    if (target) {
      const tx = target.x - this.x;
      const ty = target.y - this.y;
      const len = Math.hypot(tx, ty) || 1;
      dx = tx / len;
      dy = ty / len;
      if (Math.abs(tx) > 10) this.facing = tx > 0 ? 1 : -1;
    }
    const spd = w.projSpeed || 820;
    this.scene.projectiles.spawn({
      kind: this.weapon,
      x: this.x + dx * 30,
      y: this.y + dy * 18,
      z: this.z + 84,
      vx: dx * spd,
      vy: dy * spd * 0.55,
      vz: 185,
      grav: 980,
      dmg: w.dmg * 1.25 * this.power,
      fromPlayer: true,
      spin: 18 * (this.facing || 1),
    });
    this.scene.soundPlay('swing', { pitch: 1.3 });
    this.scene.particles.burst('dust', this.x, this.y, this.z + 70, 3, 0.6);
    this.weapon = null;
    this.weaponDur = 0;
    this.rig.setWeapon(this.cosmeticWeapon || null);
  }

  tryJump(): boolean {
    if (this.dead || this.flee) return false;
    if (this.state === 'air' || this.z > 2) return false;
    if (this.state !== 'idle' && this.state !== 'walk' && !(this.state === 'attack' && this.t > this.dur * 0.65)) return false;
    this.vz = 515;
    this.z = 2;
    this.setState('air', 0);
    this.comboCarry = 0;
    this.scene.soundPlay('jump');
    this.scene.particles.burst('dust', this.x, this.y, 2, 5, 0.9);
    return true;
  }

  tryDash(inputX = 0, inputY = 0): boolean {
    if (this.dead || this.flee) return false;
    if (!(this.state === 'idle' || this.state === 'walk' || this.state === 'air' ||
      (this.state === 'attack' && this.t > this.dur * 0.5) ||
      (this.state === 'heavy' && this.t > this.dur * 0.62))) return false;
    if (this.dashCd > 0) return false;
    if (this.isPlayer) {
      if (this.stamina < 20) {
        this.scene.notifyPlayer('Мало сил для рывка!');
        this.scene.soundPlay('error');
        return false;
      }
      this.stamina -= 20;
      this.staminaDelay = 0.5;
    }
    let dx = inputX;
    let dy = inputY;
    if (Math.abs(dx) < 0.05 && Math.abs(dy) < 0.05) { dx = this.facing; dy = 0; }
    const len = Math.hypot(dx, dy) || 1;
    this.dashDx = dx / len;
    this.dashDy = dy / len;
    if (Math.abs(this.dashDx) > 0.1) this.facing = this.dashDx > 0 ? 1 : -1;
    this.dashCd = 0.34;
    this.iframe = Math.max(this.iframe, 0.26);
    this.queuedLight = false;
    this.setState('dash', 0.22);
    this.scene.soundPlay('dash');
    this.scene.particles.burst('dust', this.x, this.y, 6, 8, 1.1);
    return true;
  }

  trySpecial(): boolean {
    if (!this.isPlayer || this.dead) return false;
    if (this.rage < 100) {
      this.scene.notifyPlayer('Шкала ЯРОСТИ ещё не полна — бей козлов!');
      this.scene.soundPlay('error');
      return false;
    }
    if (!(this.state === 'idle' || this.state === 'walk' || this.state === 'attack' || this.state === 'air' || this.state === 'heavy' || this.state === 'hurt')) return false;
    this.rage = 0;
    this.specialTypeCur = this.specialType || 'spin';
    this.comboCarry = 0;
    this.queuedLight = false;
    const dur = this.specialTypeCur === 'slam' ? 1.05 : (this.charId === 'agata' ? 1.42 : 1.22);
    this.iframe = dur + 0.25;
    this.swingHits.clear();
    this.specialTick = 0;
    this.specialSecondWave = -1;
    this.slammed = false;
    this.landedSpecial = false;
    this.z = Math.max(this.z, 0);
    this.vz = 0;
    this.setState('special', dur);
    this.scene.soundPlay('special');
    this.scene.flashScreen(0.32);
    this.scene.shake(8);
    this.scene.onPlayerSpecial(this);
    return true;
  }

  dropWeapon(): void {
    if (!this.weapon || this.dead) return;
    this.scene.pickups.spawn(this.weapon, this.x + this.facing * 36, this.y + 4, false);
    this.weapon = null;
    this.weaponDur = 0;
    this.rig.setWeapon(this.cosmeticWeapon || null);
    this.scene.soundPlay('click');
  }

  giveWeapon(type: WeaponKey): void {
    this.weapon = type;
    this.weaponDur = WEAPONS[type]?.durability || 5;
    this.rig.setWeapon(this.weapon);
  }

  // ---------------- УРОН И СМЕРТЬ ----------------
  takeDamage(rawDmg: number, src: DamageSource = {}): boolean {
    if (this.dead || this.state === 'down' || this.state === 'getup') return false;
    if (this.iframe > 0 && !src.self) return false;
    if (this.scene.isAttract && this.isPlayer && this.hp - rawDmg < 45) rawDmg = Math.max(0, this.hp - 45);

    let dmg = rawDmg;
    if (src.attacker && !src.attacker.isPlayer && !src.self) dmg *= this.scene.difficulty.enemyDmg;
    if (this.state === 'stunned' || this.state === 'slip') dmg *= 1.35;

    const breakArmor = Boolean(src.breakArmor || src.explosion || src.fromSpecial || (src.heavy && src.kd));
    const armoredNow = (this.armored && !src.self) || (this.superArmor && !breakArmor);
    const armoredLight = this.armored && (src.kb ?? 0) < 400 && !src.heavy && !src.self;
    const skipInterrupt = armoredLight || armoredNow;
    if (armoredNow && !src.self) dmg *= 0.5;
    dmg = Math.max(1, Math.round(dmg));

    this.hp -= dmg;
    this.flashTimer = 0.085;
    const dirX = src.dirX || Math.sign(this.x - (src.attacker ? src.attacker.x : this.x - 1)) || 1;
    const kbScale = skipInterrupt ? 0.22 : 1;
    const kb = (src.kb ?? 180) * kbScale;

    this.kx = dirX * kb;
    this.ky = (src.dirY || 0) * kb * 0.4;
    this.landSquash = 0.8;

    const hitZ = this.z + 95 * this.scale;
    this.scene.particles.burst(
      src.heavy || src.explosion ? 'heavy' : 'hit',
      (this.x + (src.attacker ? src.attacker.x : this.x)) * 0.5,
      this.y,
      hitZ,
      src.heavy ? 16 : 10,
      src.heavy ? 1.2 : 0.95
    );
    const col = this.isPlayer ? '#ff8b78' : (src.heavy ? '#ffd34d' : '#fff1cf');
    this.scene.ftexts.show(this.x + this.scene.rng.range(-12, 12), this.y - hitZ - 18, String(dmg), col, src.heavy ? 1.2 : 0.95, 0.7);

    if (src.attacker && src.attacker.isPlayer && !this.isPlayer) {
      this.scene.onPlayerHitLanded(this, dmg, Boolean(src.heavy));
      src.attacker.rage = Math.min(100, src.attacker.rage + (src.heavy ? 9 : 6));
    }
    if (this.isPlayer && !src.self) {
      this.rage = Math.min(100, this.rage + 8);
      this.scene.onPlayerDamaged(dmg, src);
    }

    this.scene.soundPlay(src.explosion || src.heavy || src.kd ? 'heavyHit' : 'hit', { pitch: this.scale > 1.15 ? 0.8 : 1.05 });
    if (this.isPlayer && !src.self) this.scene.soundPlay('hurt');
    else if (src.kd || src.explosion || this.scene.rng.chance(0.22)) {
      this.scene.bleatSound(
        this.boss ? 0.62 : (this.aiKind === 'bruiser' ? 0.75 : 1.0 + this.scene.rng.range(-0.12, 0.15)),
        src.kd ? 0.48 : 0.3,
        0.17
      );
    }

    if (this.hp <= 0 && !this.scene.isAttract) {
      this.die(dirX, src);
      return true;
    }

    if (skipInterrupt) return true;

    if (src.vz && src.vz > 0) {
      this.vz = src.vz;
      this.z = Math.max(this.z, 2);
    }
    if (src.kd || (src.vz && src.vz >= 230)) {
      if (this.boss && !src.explosion && !src.fromSpecial) {
        this.setState('hurt', 0.16);
        this.iframe = 0.08;
      } else {
        this.setState('launched', 2.0);
        this.vz = Math.max(this.vz, src.vz || 270);
        this.z = Math.max(this.z, 2);
      }
      if (src.attacker && src.attacker.isPlayer) {
        this.scene.comicWord(this.x, this.y - this.z - 170, this.scene.rng.pick(COMIC_WORDS));
      }
    } else {
      this.setState('hurt', src.heavy ? 0.33 : 0.25);
      if (this.isPlayer) this.iframe = Math.max(this.iframe, 0.34);
    }
    return true;
  }

  die(dirX: number, src: DamageSource = {}): void {
    this.hp = 0;
    this.dead = true;
    this.deadTimer = 0;
    this.laneImg.setVisible(false);
    this.circleImg.setVisible(false);
    this.setState('dead', 3);
    this.dead = true;
    this.kx = dirX * (src.explosion ? 520 : 380);
    this.vz = src.explosion ? 360 : 265;
    this.z = Math.max(this.z, 2);
    this.iframe = 1.0;

    if (this.cosmeticWeapon === 'cleaver' && !src.noDrop) {
      this.scene.pickups.spawn('cleaver', this.x, this.y);
    } else if (!this.boss && this.scene.rng.chance(0.3)) {
      this.scene.pickups.spawn('bottle', this.x, this.y);
    }
    this.rig.setWeapon(null);
    this.scene.onFighterKilled(this, src);
  }

  // ---------------- ОСНОВНОЙ ШАГ ----------------
  update(dt: number, input: PlayerInputState | null): void {
    if (this.destroyed) return;
    const s = this.scene;

    this.iframe = Math.max(0, this.iframe - dt);
    this.flashTimer = Math.max(0, this.flashTimer - dt);
    this.landSquash = Math.max(0, this.landSquash - dt * 5);
    this.dashCd = Math.max(0, this.dashCd - dt);
    this.comboCarry = Math.max(0, this.comboCarry - dt);
    if (this.wave2Timer >= 0) {
      this.wave2Timer -= dt;
      if (this.wave2Timer < 0) {
        s.shockwaves.spawn(this.x, this.y, {
          fromPlayer: this.isPlayer && !this.aiKind,
          maxR: this.isPlayer ? 315 : 255,
          speed: 540,
          dmg: (this.isPlayer ? 26 : 20) * this.power,
          kb: 400,
          fromSpecial: true,
        });
        s.soundPlay('slam');
        s.shake(8);
      }
    }

    this.t += dt;
    if (this.dead) {
      this.deadTimer += dt;
      this._physicsStep(dt);
      this._syncVisual(dt);
      return;
    }

    if (this.flee) {
      this._fleeStep(dt);
      return;
    }

    if (this.isPlayer) {
      if (this.staminaDelay > 0) this.staminaDelay -= dt;
      else this.stamina = Math.min(100, this.stamina + 32 * dt);
    }

    this.armored = false;
    this.superArmor = false;
    this.alertFlag = false;

    switch (this.state) {
      case 'idle':
      case 'walk':
        if (this.isPlayer && !s.isAttract) this._playerStep(input);
        else this._aiStep();
        break;
      case 'air':
        this.vy = 0;
        if (this.isPlayer && !s.isAttract && input) {
          const targetVx = input.moveX * this.baseSpeed * 0.85;
          this.vx += (targetVx - this.vx) * Math.min(1, dt * 6);
          if (input.moveY) this.vy = input.moveY * this.baseSpeed * 0.55;
          if (Math.abs(input.moveX) > 0.2) this.facing = input.moveX > 0 ? 1 : -1;
          if (input.lightPressed) { this.tryLight(); break; }
          if (input.dashPressed) { this.tryDash(input.moveX, input.moveY); break; }
        } else {
          this._aiAirStep(dt);
        }
        break;
      case 'attack':
        this._attackStep(dt, input);
        break;
      case 'heavy':
        this._heavyStep(dt);
        break;
      case 'throw':
        this.vx *= Math.exp(-12 * dt);
        if (!this.didAction && this.t >= this.dur * 0.36) {
          this.didAction = true;
          this._throwWeapon();
        }
        if (this.t >= this.dur) this.setState('idle', 0);
        break;
      case 'dash':
        this.vx = this.dashDx * 740;
        this.vy = this.dashDy * 560;
        if (s.rng.chance(dt * 28)) s.particles.burst('dust', this.x, this.y, 4, 1, 0.7);
        if (this.t >= this.dur) {
          this.vx *= 0.25;
          this.vy *= 0.25;
          this.setState('idle', 0);
        }
        break;
      case 'special':
        this._specialStep(dt, input);
        break;
      case 'windup': {
        this.vx *= Math.exp(-14 * dt);
        this.vy *= Math.exp(-14 * dt);
        this.alertFlag = true;
        if (this.windupKind === 'slam') {
          this.superArmor = true;
          const p = Math.min(1, this.t / Math.max(0.1, this.dur));
          this.circleImg.setVisible(true);
          this.circleImg.setPosition(this.x, this.y);
          this.circleImg.setScale((0.65 + p * 1.25) * this.scale, (0.65 + p * 1.25) * this.scale * 0.44);
          this.circleImg.setAlpha(0.45 + Math.sin(s.elapsed * 26) * 0.25);
        }
        if (this.t >= this.dur) this._releaseWindup();
        break;
      }
      case 'chargePrep': {
        this.alertFlag = true;
        this.vx *= Math.exp(-14 * dt);
        this.vy *= Math.exp(-14 * dt);
        const len = this.boss ? 640 : 560;
        this.laneImg.setVisible(true);
        this.laneImg.setOrigin(this.ai.chargeDir > 0 ? 0 : 1, 0.5);
        this.laneImg.setFlipX(this.ai.chargeDir < 0);
        this.laneImg.setPosition(this.x, this.y);
        this.laneImg.setScale(len / 256, (this.boss ? 1.15 : 0.92) + Math.sin(s.elapsed * 30) * 0.06);
        this.laneImg.setAlpha(0.65 + Math.sin(s.elapsed * 32) * 0.25);
        if (this.t >= this.dur) this._startCharge(this.ai.chargeDir);
        break;
      }
      case 'charge':
        this._chargeStep(dt);
        break;
      case 'hurt':
        this.vx *= Math.exp(-10 * dt);
        this.vy *= Math.exp(-10 * dt);
        if (this.t >= this.dur) this.setState('idle', 0);
        break;
      case 'launched':
      case 'spawn':
        this.vx *= Math.exp(-2.4 * dt);
        this.vy *= Math.exp(-2.4 * dt);
        break;
      case 'down':
        this.vx *= Math.exp(-9 * dt);
        this.vy *= Math.exp(-9 * dt);
        if (this.t >= this.dur) {
          this.setState('getup', 0.26);
          this.iframe = Math.max(this.iframe, 0.72);
        }
        break;
      case 'getup':
        this.vx = 0;
        this.vy = 0;
        if (this.t >= this.dur) this.setState('idle', 0);
        break;
      case 'stunned':
        this.vx *= Math.exp(-8 * dt);
        this.vy *= Math.exp(-8 * dt);
        if (s.rng.chance(dt * 14)) {
          s.particles.emit(this.x + s.rng.range(-26, 26), this.y, 205 * this.scale, s.rng.range(-40, 40), 0, 30,
            { tex: 'fx-star', life: 0.55, grav: 0, s0: 0.65, s1: 0.3, vrot: 6 });
        }
        if (this.t >= this.dur) {
          this.iframe = Math.max(this.iframe, 0.3);
          this.setState('idle', 0);
        }
        break;
      case 'slip':
        this.vx *= Math.exp(-1.6 * dt);
        this.vy *= Math.exp(-1.6 * dt);
        if (this.t >= this.dur) this.setState('down', 0.45);
        break;
    }

    this._physicsStep(dt);
    this._syncVisual(dt);
  }

  private _playerStep(input: PlayerInputState | null): void {
    if (!input) return;
    if (input.specialPressed) { this.trySpecial(); return; }
    if (input.dashPressed) { if (this.tryDash(input.moveX, input.moveY)) return; }
    if (input.jumpPressed) { if (this.tryJump()) return; }
    if (input.lightPressed) { if (this.tryLight()) return; }
    if (input.heavyPressed) { if (this.tryHeavy()) return; }
    if (input.dropPressed) this.dropWeapon();

    const mx = input.moveX;
    const my = input.moveY;
    const mag = Math.min(1, Math.hypot(mx, my));
    const spd = this.baseSpeed;
    const targetVx = mag > 0.08 ? (mx / (mag || 1)) * spd * mag : 0;
    const targetVy = mag > 0.08 ? (my / (mag || 1)) * spd * 0.72 * mag : 0;
    const k = Math.min(1, dtOr(this.scene) * 16);
    this.vx += (targetVx - this.vx) * k;
    this.vy += (targetVy - this.vy) * k;
    if (Math.abs(mx) > 0.18) this.facing = mx > 0 ? 1 : -1;
    this.state = mag > 0.08 ? 'walk' : 'idle';
  }

  private _attackStep(dt: number, input: PlayerInputState | null): void {
    const p = this.t / Math.max(0.05, this.dur);
    if (p < 0.3) this.vx *= Math.exp(-8 * dt);
    else this.vx *= Math.exp(-14 * dt);
    this.vy *= Math.exp(-10 * dt);

    if (this.airAttack) {
      this.vx = this.facing * 180 * (1 - p * 0.6);
      if (input && this.isPlayer && !this.scene.isAttract && input.moveY) this.vy = input.moveY * 110;
    }

    const a = this.attackData;
    const startK = this.airAttack ? 0.12 : (this.comboStep === 3 ? 0.3 : 0.24);
    const endK = this.airAttack ? 0.8 : 0.68;
    if (p >= startK && p <= endK) {
      const n = this.scene.meleeSweep(this, a);
      if (n > 0 && !this.swingCounted) {
        this.swingCounted = true;
        if (this.weapon) {
          this.weaponDur -= 1;
          if (this.weaponDur <= 0) {
            const wt = this.weapon;
            this.weapon = null;
            this.rig.setWeapon(this.cosmeticWeapon || null);
            this.scene.particles.burst(WEAPONS[wt]?.kind === 'throw' ? 'glass' : 'wood', this.x + this.facing * 40, this.y, this.z + 80, 14, 0.9);
            this.scene.soundPlay(WEAPONS[wt]?.kind === 'throw' ? 'glass' : 'wood');
            this.scene.ftexts.show(this.x, this.y - this.z - 175, 'СЛОМАЛОСЬ!', '#ffb08a', 0.9, 0.8);
          }
        }
      }
    }

    if (this.isPlayer && !this.scene.isAttract && input) {
      if (input.lightPressed && this.t > 0.07) this.queuedLight = true;
      if (input.dashPressed && p > 0.5) { this.tryDash(input.moveX, input.moveY); return; }
      if (input.jumpPressed && p > 0.6) { this.setState('idle'); this.tryJump(); return; }
    }

    if (this.t >= this.dur) {
      this.comboCarry = 0.36;
      this.setState('idle', 0);
      if (this.queuedLight && !this.airAttack) {
        this.queuedLight = false;
        if (this.comboStep < 3) {
          this.comboStep += 1;
          this._beginAttack(false);
        } else {
          this.comboStep = 0;
          this.comboCarry = 0;
        }
      } else if (!this.isPlayer && this.aiKind && this.ai.comboLeft > 1) {
        this.queuedLight = false;
        this.ai.comboLeft -= 1;
        this.ai.chainStep = (this.ai.chainStep || 1) + 1;
        this.setState('windup', this.windupKind === 'bossCombo' ? 0.22 : 0.24);
      } else {
        this.queuedLight = false;
        if (this.airAttack && this.z > 2) this.setState('air', 0);
      }
    }
  }

  private _heavyStep(dt: number): void {
    const p = this.t / Math.max(0.1, this.dur);
    if (p >= 0.2 && p <= 0.78) {
      this.armored = true;
      this.vx = this.facing * (this.weapon ? 240 : 520) * (1 - (p - 0.2) * 0.7);
      this.vy *= Math.exp(-8 * dt);
      const n = this.scene.meleeSweep(this, this.attackData);
      if (n > 0 && !this.swingCounted) {
        this.swingCounted = true;
        if (this.weapon) {
          this.weaponDur -= 2;
          if (this.weaponDur <= 0) {
            this.scene.particles.burst('wood', this.x + this.facing * 50, this.y, 60, 14, 1);
            this.weapon = null;
            this.rig.setWeapon(this.cosmeticWeapon || null);
          }
        }
      }
    } else {
      this.vx *= Math.exp(-12 * dt);
      this.vy *= Math.exp(-12 * dt);
    }
    if (this.t >= this.dur) this.setState('idle', 0);
  }

  private _specialStep(dt: number, input: PlayerInputState | null): void {
    if (this.specialTypeCur === 'slam') {
      if (this.t < 0.36) {
        const k = this.t / 0.36;
        this.z = Math.sin(k * Math.PI * 0.5) * 165;
        this.vx = (input ? input.moveX : 0) * 150;
      } else if (this.t < 0.5) {
        const k = (this.t - 0.36) / 0.14;
        this.z = Math.max(0, 165 * (1 - k));
        this.vx *= 0.8;
      } else {
        this.z = 0;
        if (!this.slammed) {
          this.slammed = true;
          this.landSquash = 1;
          this.scene.soundPlay('slam');
          this.scene.shake(15);
          this.scene.flashScreen(0.2);
          this.scene.particles.burst('heavy', this.x, this.y, 20, 24, 1.4);
          this.scene.particles.burst('dust', this.x, this.y, 4, 12, 1.5);
          this.scene.meleeSweep(this, { reach: 175, dmg: 36 * this.power, kb: 480, vz: 290, kd: true, heavy: true, bothSides: true, ry: 60, breakArmor: true });
          this.scene.shockwaves.spawn(this.x, this.y, { fromPlayer: true, maxR: 330, speed: 580, dmg: 34 * this.power, kb: 480 });
          this.wave2Timer = 0.24;
        }
        this.vx *= Math.exp(-12 * dt);
      }
    } else {
      let mx = input && this.isPlayer && !this.scene.isAttract ? input.moveX : 0;
      let my = input && this.isPlayer && !this.scene.isAttract ? input.moveY : 0;
      if (this.scene.isAttract || (!mx && !my)) {
        const near = this.scene.findNearestOpponent(this, 500);
        if (near) {
          const dx = near.x - this.x;
          const dy = near.y - this.y;
          const d = Math.hypot(dx, dy) || 1;
          mx = (dx / d) * 0.8;
          my = (dy / d) * 0.8;
        }
      }
      this.vx = mx * 220;
      this.vy = my * 160;
      this.specialTick -= dt;
      if (this.specialTick <= 0) {
        this.specialTick = 0.22;
        this.swingHits.clear();
        this.scene.meleeSweep(this, {
          reach: 180, dmg: 21 * this.power, kb: 370, vz: 190, kd: true, heavy: true,
          bothSides: true, radial: true, ry: 62, fromSpecial: true, breakArmor: true,
        });
        this.scene.particles.burst('foam', this.x, this.y, this.z + 60, 8, 1.1);
        this.scene.shockwaves.spawn(this.x, this.y, { fromPlayer: true, maxR: 175, speed: 650, dmg: 0, kb: 120, visualOnly: true });
      }
    }
    if (this.t >= this.dur) {
      this.z = 0;
      this.setState('idle', 0);
      this.iframe = Math.max(this.iframe, 0.25);
    }
  }

  // ---------------- ИИ ----------------
  private _aiStep(): void {
    const s = this.scene;
    this.ai.cool = Math.max(0, this.ai.cool - dtOr(s));
    this.ai.throwCd = Math.max(0, this.ai.throwCd - dtOr(s));
    this.ai.bottleRainCd = Math.max(0, this.ai.bottleRainCd - dtOr(s));

    if (this.isPlayer && s.isAttract) { this._heroAttractStep(); return; }

    const player = s.player;
    if (!player || player.dead) {
      this.vx *= 0.85;
      this.vy *= 0.85;
      this.setStateKeep('idle');
      return;
    }

    const dx = player.x - this.x;
    const dy = player.y - this.y;
    const adx = Math.abs(dx);
    const ady = Math.abs(dy);

    if (this.aiKind === 'charger') { this._chargerAI(dx, adx, ady); return; }
    if (this.aiKind === 'bruiser') { this._bruiserAI(dx, adx, ady); return; }
    if (this.aiKind === 'boss') { this._bossAI(dx, adx, ady); return; }
    if (this.aiKind === 'chef') { this._chefAI(dx, adx, ady); return; }
    this._drunkAI(dx, adx, ady);
  }

  private _aiDt(): number { return WORLD.fixedStep; }

  private _moveToward(tx: number, ty: number, dt: number, speedMul = 1): void {
    const dx = tx - this.x;
    const dy = ty - this.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 8) {
      this.vx *= 0.8;
      this.vy *= 0.8;
      this.state = this.state === 'walk' ? 'idle' : this.state;
      return;
    }
    const spd = this.baseSpeed * speedMul;
    const stepX = (dx / dist) * spd;
    const stepY = (dy / dist) * spd * 0.85;
    this.vx += (stepX - this.vx) * Math.min(1, dt * 10);
    this.vy += (stepY - this.vy) * Math.min(1, dt * 10);
    if (Math.abs(dx) > 14) this.facing = dx > 0 ? 1 : -1;
    if (this.state === 'idle' || this.state === 'walk') this.state = 'walk';
  }

  setStateKeep(st: FighterState): void {
    if (this.state !== st) this.state = st;
  }

  private _drunkAI(dx: number, adx: number, ady: number): void {
    const s = this.scene;
    const p = s.player!;
    const dt = this._aiDt();
    const slotY = this.ai.slotY;

    if (adx > 300 && adx < 680 && ady < 75 && this.ai.throwCd <= 0 && s.projectiles.countActive() < 5) {
      this.ai.throwCd = s.rng.range(5.5, 8.5);
      this.facing = dx > 0 ? 1 : -1;
      this.setState('windup', 0.55);
      this.windupKind = 'bottleThrow';
      this.vx = 0;
      this.vy = 0;
      return;
    }

    if (adx < 86 && ady < 34 && this.ai.cool <= 0) {
      this.facing = dx >= 0 ? 1 : -1;
      this.ai.cool = s.rng.range(1.1, 1.8);
      this.setState('windup', 0.4);
      this.windupKind = 'melee';
      return;
    }

    const targetX = adx > 76 ? p.x - Math.sign(dx || 1) * 64 : this.x + Math.sin(s.elapsed * 2 + this.ai.swaySeed) * 45;
    const targetY = p.y + slotY * 0.75;
    this._moveToward(targetX, targetY, dt, 1);
    this.vy += Math.sin(s.elapsed * 5.5 + this.ai.swaySeed) * 55;
    this.vx += Math.cos(s.elapsed * 4.3 + this.ai.swaySeed) * 28;
  }

  private _chefAI(dx: number, adx: number, ady: number): void {
    const s = this.scene;
    const p = s.player!;
    const dt = this._aiDt();
    if (adx < 108 && ady < 34 && this.ai.cool <= 0) {
      this.facing = dx >= 0 ? 1 : -1;
      this.ai.cool = s.rng.range(1.6, 2.3);
      this.setState('windup', 0.46);
      this.windupKind = 'chefCombo';
      this.ai.comboLeft = 2;
      this.ai.chainStep = 1;
      return;
    }
    if (adx > 280 && adx < 620 && ady < 60 && this.ai.throwCd <= 0 && s.projectiles.countActive() < 5) {
      this.ai.throwCd = s.rng.range(7, 10);
      this.facing = dx > 0 ? 1 : -1;
      this.setState('windup', 0.5);
      this.windupKind = 'bottleThrow';
      return;
    }
    this._moveToward(adx > 92 ? p.x - Math.sign(dx || 1) * 84 : this.x, p.y + this.ai.slotY * 0.35, dt, 1);
  }

  private _chargerAI(dx: number, adx: number, ady: number): void {
    const s = this.scene;
    const p = s.player!;
    const dt = this._aiDt();
    if (this.ai.cool <= 0 && ady < 28 && adx > 210 && adx < 540 && s.countChargingEnemies() < 2) {
      this.facing = dx > 0 ? 1 : -1;
      this.ai.chargeDir = this.facing;
      this.setState('chargePrep', 0.88);
      return;
    }
    let tx: number;
    let ty: number;
    if (ady > 24) {
      tx = this.x + (adx > 420 ? Math.sign(dx) * 30 : -Math.sign(dx) * 40);
      ty = p.y + 4;
    } else {
      tx = adx > 340 ? p.x - Math.sign(dx) * 310 : (adx < 230 ? this.x - Math.sign(dx) * 90 : this.x);
      ty = p.y;
    }
    this._moveToward(tx, ty, dt, 0.95);
  }

  private _bruiserAI(dx: number, adx: number, ady: number): void {
    const s = this.scene;
    const p = s.player!;
    const dt = this._aiDt();
    if (adx < 125 && ady < 44 && this.ai.cool <= 0) {
      this.facing = dx >= 0 ? 1 : -1;
      this.ai.cool = s.rng.range(2.4, 3.2);
      this.windupKind = 'slam';
      this.setState('windup', 0.8);
      return;
    }
    this._moveToward(p.x - Math.sign(dx || 1) * 84, p.y + this.ai.slotY * 0.4, dt, 1);
  }

  private _bossAI(dx: number, adx: number, ady: number): void {
    const s = this.scene;
    const p = s.player!;
    const dt = this._aiDt();
    if (!this.ai.phase66 && this.hp <= this.maxHp * 0.66) {
      this.ai.phase66 = true;
      this.ai.phase = 2;
      this._bossEnrage(2);
      return;
    }
    if (!this.ai.phase33 && this.hp <= this.maxHp * 0.33) {
      this.ai.phase33 = true;
      this.ai.phase = 3;
      this._bossEnrage(3);
      return;
    }
    if (this.state !== 'idle' && this.state !== 'walk') return;
    const rageMul = 1 + (this.ai.phase - 1) * 0.14;

    if (this.ai.cool <= 0) {
      if (adx < 155 && ady < 48) {
        const roll = s.rng.next();
        if (roll < 0.5) {
          this.facing = dx >= 0 ? 1 : -1;
          this.windupKind = 'bossCombo';
          this.setState('windup', 0.42 / rageMul);
          this.ai.comboLeft = 3;
          this.ai.chainStep = 1;
          this.ai.cool = 2.1 / rageMul;
          return;
        }
        this.facing = dx >= 0 ? 1 : -1;
        this.windupKind = 'bossSlam';
        this.setState('windup', 0.78 / rageMul);
        this.ai.cool = 2.5 / rageMul;
        return;
      }
      if (this.ai.phase >= 2 && this.ai.bottleRainCd <= 0 && adx > 200 && s.rng.chance(0.48)) {
        this.ai.bottleRainCd = 7.5 / rageMul;
        this.windupKind = 'bottleRain';
        this.setState('windup', 0.85);
        this.vx = 0;
        this.vy = 0;
        return;
      }
      if (ady < 30 && adx > 240 && adx < 650 && s.rng.chance(0.6)) {
        this.facing = dx > 0 ? 1 : -1;
        this.ai.chargeDir = this.facing;
        this.setState('chargePrep', 0.9 / rageMul);
        this.ai.cool = 2.8 / rageMul;
        return;
      }
    }

    this._moveToward(p.x - Math.sign(dx || 1) * 105, p.y + (ady < 22 ? 0 : this.ai.slotY * 0.4), dt, rageMul);
  }

  private _bossEnrage(phase: number): void {
    const s = this.scene;
    this.vx = 0;
    this.vy = 0;
    this.iframe = 0.6;
    this.setState('idle', 0);
    s.soundPlay('special');
    s.bleatSound(0.58, 0.85, 0.3);
    s.shake(14);
    s.flashScreen(0.25);
    s.particles.burst('heavy', this.x, this.y, 90, 26, 1.4);
    s.shockwaves.spawn(this.x, this.y, { fromPlayer: false, maxR: 230, speed: 480, dmg: 14, kb: 420 });
    s.onBossPhase(phase, this);
  }

  private _heroAttractStep(): void {
    const s = this.scene;
    const dt = this._aiDt();
    const near = s.findNearestOpponent(this, 900);
    if (!near) {
      this.vx *= 0.85;
      this.vy *= 0.85;
      this.setStateKeep('idle');
      return;
    }
    const dx = near.x - this.x;
    const dy = near.y - this.y;
    if (Math.abs(dx) < 96 && Math.abs(dy) < 38) {
      if (this.rage >= 100) this.trySpecial();
      else if (this.ai.cool <= 0) { this.tryLight(); this.ai.cool = 0.16; }
      else if (s.rng.chance(dt * 0.6)) this.tryHeavy();
    } else {
      this._moveToward(near.x - Math.sign(dx || 1) * 70, near.y + this.ai.slotY * 0.4, dt, 1.05);
    }
  }

  private _aiAirStep(dt: number): void {
    const near = this.scene.findNearestOpponent(this, 240);
    if (near) {
      this.vx += (Math.sign(near.x - this.x) * 140 - this.vx) * Math.min(1, dt * 4);
      this.vy += (Math.sign(near.y - this.y) * 90 - this.vy) * Math.min(1, dt * 4);
      if (Math.abs(near.x - this.x) < 110 && Math.abs(near.y - this.y) < 42 && this.t > 0.15) this.tryLight();
    }
  }

  private _releaseWindup(): void {
    const s = this.scene;
    const p = s.player;
    const k = this.attackSpeed;
    this.circleImg.setVisible(false);
    switch (this.windupKind) {
      case 'melee': {
        const reach = 104 * this.scale;
        const dur = 0.32 / k;
        this.setState('attack', dur);
        this.airAttack = false;
        this.comboStep = 1;
        this.swingHits.clear();
        this.swingCounted = true;
        this.attackData = { reach, dmg: (this.aiKind === 'drunk' ? 11 : 14) * this.power, kb: 210, vz: 0, kd: false, heavy: false, ry: 38, enemySwing: true };
        this.vx = this.facing * 150;
        s.soundPlay('swing', { pitch: 0.85 });
        break;
      }
      case 'chefCombo':
      case 'bossCombo': {
        const isBoss = this.windupKind === 'bossCombo';
        const chain = this.ai.chainStep || 1;
        const step = isBoss ? Math.min(3, chain) : (chain >= 2 ? 2 : 1);
        this.comboStep = step;
        const dur = (isBoss ? 0.3 : 0.34) / k;
        this.setState('attack', dur);
        this.airAttack = false;
        this.swingHits.clear();
        this.swingCounted = true;
        this.attackData = {
          reach: isBoss ? 138 : 120,
          dmg: (isBoss ? 14 + step * 3 : 15) * this.power,
          kb: isBoss && step === 3 ? 390 : 180,
          vz: isBoss && step === 3 ? 250 : 0,
          kd: isBoss && step === 3,
          heavy: isBoss && step === 3,
          ry: 44,
        };
        if (p && !p.dead && Math.abs(p.y - this.y) < 70 && Math.abs(p.x - this.x) < 190) {
          this.facing = p.x >= this.x ? 1 : -1;
        }
        this.vx = this.facing * (isBoss ? 250 : 180);
        s.soundPlay('swing', { pitch: isBoss ? 0.68 : 0.8 });
        break;
      }
      case 'bottleThrow': {
        this.setState('throw', 0.3);
        if (p) {
          const tx = p.x - this.x;
          const ty = p.y - this.y;
          const dist = Math.hypot(tx, ty) || 1;
          const spd = 560;
          const flight = dist / spd;
          s.projectiles.spawn({
            kind: 'bottle',
            x: this.x + this.facing * 24,
            y: this.y,
            z: 86,
            vx: (tx / dist) * spd,
            vy: (ty / dist) * spd * 0.8,
            vz: WORLD.gravity * flight * 0.46,
            grav: WORLD.gravity,
            dmg: 11,
            fromPlayer: false,
            spin: 15 * this.facing,
          });
          s.soundPlay('swing', { pitch: 1.15 });
        }
        this.didAction = true;
        break;
      }
      case 'slam':
      case 'bossSlam': {
        const isBoss = this.windupKind === 'bossSlam';
        const dur = isBoss ? 0.75 : 0.62;
        this.setState('heavy', dur);
        this.attackData = {
          reach: isBoss ? 168 : 136,
          dmg: (isBoss ? 24 : 20) * this.power,
          kb: 420,
          vz: 280,
          kd: true,
          heavy: true,
          ry: 52,
        };
        this.swingHits.clear();
        this.swingCounted = true;
        this.slamRelease = true;
        s.soundPlay('slam');
        s.shake(isBoss ? 14 : 10);
        s.particles.burst('dust', this.x, this.y, 4, 14, 1.4);
        s.particles.burst('heavy', this.x + this.facing * 20, this.y, 20, 10, 1);
        s.shockwaves.spawn(this.x, this.y, {
          fromPlayer: false,
          maxR: isBoss ? 255 : 225,
          speed: isBoss ? 490 : 455,
          dmg: isBoss ? 18 : 15,
          kb: 380,
        });
        if (isBoss) this.wave2Timer = 0.28;
        this.ai.cool = isBoss ? 2.2 : 2.5;
        break;
      }
      case 'bottleRain': {
        this.setState('idle', 0);
        s.startBottleRain(p ? p.x : this.x + this.facing * 200, p ? p.y : this.y, 5 + this.ai.phase);
        this.ai.cool = 2.4;
        break;
      }
    }
  }

  private _startCharge(dir: number): void {
    this.ai.chargeDir = dir;
    this.facing = dir;
    this.setState('charge', this.boss ? 0.98 : 1.05);
    this.ai.chargeStartX = this.x;
    this.swingHits.clear();
    this.vx = dir * (this.boss ? 780 : 650);
    this.laneImg.setVisible(false);
    this.scene.soundPlay('bleat', { scale: 0.8, dur: 0.4, vol: 0.16 });
    this.scene.soundPlay('dash');
  }

  private _chargeStep(dt: number): void {
    const s = this.scene;
    const speed = this.boss ? 780 : 650;
    this.vx = this.ai.chargeDir * speed;
    this.vy *= 0.85;
    this.armored = true;
    if (s.rng.chance(dt * 30)) s.particles.burst('dust', this.x - this.facing * 24, this.y, 3, 2, 0.9);

    const targets = s.fighters;
    for (let i = 0; i < targets.length; i++) {
      const t = targets[i];
      if (t === this || t.dead || t.team === this.team || t.state === 'down') continue;
      if (this.swingHits.has(t.id)) continue;
      if (Math.abs(t.x - this.x) < 62 * this.scale && Math.abs(t.y - this.y) < 40 && t.z < 58) {
        this.swingHits.add(t.id);
        t.takeDamage(this.boss ? 25 : 20, {
          attacker: this,
          dirX: this.ai.chargeDir,
          kb: 420,
          vz: 290,
          kd: true,
          heavy: true,
          kbCharge: true,
        });
        s.hitstop(0.06);
        s.shake(10);
      }
    }

    const props = s.props;
    for (let i = 0; i < props.length; i++) {
      const pr = props[i];
      if (pr.dead || pr.destroyed) continue;
      if (Math.abs(pr.x - this.x) < pr.rx + 38 && Math.abs(pr.y - this.y) < pr.ry + 22) {
        pr.takeDamage(70, this.ai.chargeDir, 'charge');
        s.shake(7);
        s.soundPlay('wood');
      }
    }

    if (s.puddles.contains(this.x, this.y)) {
      this.crash('slip');
      return;
    }

    const minX = s.arena ? s.arena.left + 26 : 55;
    const maxX = s.arena ? s.arena.right - 26 : WORLD.width - 55;
    if (this.x <= minX + 6 || this.x >= maxX - 6) {
      this.x = Math.max(minX + 8, Math.min(maxX - 8, this.x));
      this.crash('wall');
      return;
    }

    if (this.t >= this.dur) {
      this.vx *= 0.2;
      this.setState('idle', 0);
      this.ai.cool = s.rng.range(1.6, 2.4);
      this.circleImg.setVisible(false);
    }
  }

  crash(kind: 'slip' | 'wall'): void {
    const s = this.scene;
    this.laneImg.setVisible(false);
    this.vx *= 0.25;
    this.vy *= 0.25;
    s.soundPlay('heavyHit');
    s.bleatSound(0.72, 0.55, 0.24);
    s.shake(12);
    s.particles.burst('dust', this.x, this.y, 20, 12, 1.3);
    s.particles.burst('heavy', this.x, this.y, 90, 10, 1);
    if (kind === 'slip') {
      s.ftexts.show(this.x, this.y - 200, 'В ПИВЕ! ЮХУ!', '#8fe8ff', 1.05, 1.0);
      s.particles.burst('foam', this.x, this.y, 30, 20, 1.2);
      this.hp = Math.max(1, this.hp - 16);
      this.flashTimer = 0.1;
      this.setState('slip', 0.85);
      this.kx = this.facing * 300;
    } else {
      s.ftexts.show(this.x, this.y - 205, 'В СТЕНУ!', '#ffd34d', 1.2, 1.05);
      this.hp = Math.max(1, this.hp - 18);
      this.setState('stunned', this.boss ? 1.25 : 1.75);
      this.ai.cool = 2.4;
    }
  }

  private _fleeStep(dt: number): void {
    const px = this.scene.player?.x ?? 0;
    this.fleeDir = this.fleeDir || (this.x > px ? 1 : -1);
    this.facing = this.fleeDir;
    this.vx = this.fleeDir * this.baseSpeed * 1.45;
    this.vy = Math.sin(this.scene.elapsed * 4 + this.id) * 40;
    this._physicsStep(dt);
    this._syncVisual(dt);
    if (Math.abs(this.x - px) > 1050) {
      this.destroy();
    }
  }

  // ---------------- ФИЗИКА И КОЛЛИЗИИ ----------------
  private _physicsStep(dt: number): void {
    const s = this.scene;

    if (this.z > 0 || this.vz !== 0) {
      if (this.state !== 'special' || this.specialTypeCur !== 'slam') {
        this.vz -= WORLD.gravity * dt;
        this.z += this.vz * dt;
      }
      if (this.z <= 0) {
        this.z = 0;
        const impact = -this.vz;
        this.vz = 0;
        if (this.state === 'launched' || this.state === 'spawn') {
          s.particles.burst('dust', this.x, this.y, 2, 9, 1.2);
          s.soundPlay('land');
          this.landSquash = 1;
          if (this.state === 'launched') {
            this.setState('down', this.isPlayer ? 0.72 : (this.boss ? 0.6 : 0.95));
            this.kx *= 0.45;
          } else {
            s.particles.burst('heavy', this.x, this.y, 20, 8, 0.8);
            s.shake(5);
            this.setState('idle', 0);
            this.ai.cool = Math.max(this.ai.cool, 0.45);
          }
        } else if (this.state === 'air') {
          this.setState('idle', 0);
          this.landSquash = 0.9;
          s.soundPlay('land');
          s.particles.burst('dust', this.x, this.y, 2, 5, 0.9);
        } else if (impact > 200) {
          this.landSquash = 0.8;
        }
      }
    }

    let totalVx = this.vx + this.kx;
    let totalVy = this.vy + this.ky;
    if (this.state === 'dash') {
      totalVx = this.dashDx * 740;
      totalVy = this.dashDy * 560;
    }
    if (this.state === 'charge') {
      totalVx = this.ai.chargeDir * (this.boss ? 780 : 650);
      totalVy *= 0.2;
    }

    this.x += totalVx * dt;
    this.y += totalVy * dt;

    const decay = Math.exp(-7.5 * dt);
    this.kx *= decay;
    this.ky *= decay;

    const minX = s.arena ? s.arena.left + 32 : 62;
    const maxX = s.arena ? s.arena.right - 32 : WORLD.width - 62;
    if (this.x < minX) { this.x = minX; if (this.kx < 0) this.kx = 0; }
    if (this.x > maxX) { this.x = maxX; if (this.kx > 0) this.kx = 0; }
    if (this.y < WORLD.minY) { this.y = WORLD.minY; this.vy = Math.max(0, this.vy); }
    if (this.y > WORLD.maxY) { this.y = WORLD.maxY; this.vy = Math.min(0, this.vy); }

    if (this.state !== 'dash' && this.state !== 'charge' && this.state !== 'launched') {
      this._collideProps();
    }

    if (this.isPlayer && s.isAttract && this.hp < 60) this.hp = Math.min(this.maxHp, this.hp + dt * 25);
  }

  private _collideProps(): void {
    const props = this.scene.props;
    for (let i = 0; i < props.length; i++) {
      const pr = props[i];
      if (!pr.solid || pr.dead || pr.destroyed) continue;
      if (this.z > 70) continue;
      const dx = this.x - pr.x;
      const dy = this.y - pr.y;
      const rx = pr.rx + 22 * this.scale;
      const ry = pr.ry + 15;
      const nx = dx / rx;
      const ny = dy / ry;
      const d2 = nx * nx + ny * ny;
      if (d2 < 1 && d2 > 0.00001) {
        const d = Math.sqrt(d2);
        const push = 1 - d;
        this.x += (nx / d) * rx * push;
        this.y += (ny / d) * ry * push;
      }
    }
  }

  _syncVisual(dt: number): void {
    const speedRatio = Math.min(1, Math.hypot(this.vx, this.vy) / Math.max(1, this.baseSpeed));
    const a = this.anim;
    a.state = this.state;
    a.t = this.t;
    a.dur = this.dur;
    a.speedRatio = speedRatio;
    a.facing = this.facing;
    a.z = this.z;
    a.x = this.x;
    a.y = this.y;
    a.comboStep = this.comboStep;
    a.rageFull = this.isPlayer && this.rage >= 100 && !this.dead;
    a.auraLevel = this.state === 'special'
      ? 1.2
      : (this.boss && this.ai.phase >= 2 ? 0.55 * (this.ai.phase - 1) : (a.rageFull ? 0.45 : 0));
    a.elapsed = this.scene.elapsed;
    a.landSquash = this.landSquash;
    a.flash = !this.dead && (
      this.flashTimer > 0 ||
      (this.iframe > 0.1 && this.iframe < 50 && this.state !== 'dash' && this.state !== 'special' && Math.sin(this.scene.elapsed * 50) > 0.6)
    );
    a.alert = this.alertFlag || this.state === 'windup' || this.state === 'chargePrep';
    a.airAttack = this.airAttack;
    a.specialType = this.specialTypeCur;
    a.alpha = 1;
    this.rig.update(dt, a);
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.rig.destroy();
    this.laneImg.destroy();
    this.circleImg.destroy();
  }
}

function dtOr(s: TavernScene): number {
  return s.fixedDt || WORLD.fixedStep;
}
