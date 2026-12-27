import type Phaser from 'phaser';
import { FONT_DISPLAY, WEAPONS, type WeaponKey } from './config';
import type { TavernScene } from './scene';

export interface ParticleItem {
  active: boolean;
  img: Phaser.GameObjects.Image;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  grav: number;
  bounce: number;
  drag: number;
  life: number;
  maxLife: number;
  s0: number;
  s1: number;
  rot: number;
  vrot: number;
  add: boolean;
  depthBias: number;
}

export interface ParticleEmitOpts {
  tex?: string;
  grav?: number;
  bounce?: number;
  drag?: number;
  life?: number;
  s0?: number;
  s1?: number;
  rot?: number;
  vrot?: number;
  alpha?: number;
  add?: boolean;
  depthBias?: number;
}

export type BurstType =
  | 'hit'
  | 'heavy'
  | 'wood'
  | 'glass'
  | 'foam'
  | 'dust'
  | 'explosion'
  | 'stars'
  | 'confetti';

export class ParticlePool {
  public scene: TavernScene;
  public items: ParticleItem[] = [];
  private cursor = 0;

  constructor(scene: TavernScene, size = 300) {
    this.scene = scene;
    for (let i = 0; i < size; i++) {
      const img = scene.add.image(0, 0, 'fx-dot');
      img.setVisible(false);
      img.setActive(false);
      this.items.push({
        active: false, img, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
        grav: 0, bounce: 0, drag: 0, life: 0, maxLife: 1,
        s0: 1, s1: 0.5, rot: 0, vrot: 0, add: false, depthBias: 5,
      });
    }
  }

  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, opts: ParticleEmitOpts = {}): ParticleItem {
    const p = this.items[this.cursor];
    this.cursor = (this.cursor + 1) % this.items.length;
    p.active = true;
    p.x = x;
    p.y = y;
    p.z = Math.max(0, z);
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.grav = opts.grav ?? 900;
    p.bounce = opts.bounce ?? 0.35;
    p.drag = opts.drag ?? 1.5;
    p.life = p.maxLife = opts.life ?? 0.65;
    p.s0 = opts.s0 ?? 1;
    p.s1 = opts.s1 ?? 0.3;
    p.rot = opts.rot ?? 0;
    p.vrot = opts.vrot ?? 0;
    p.add = Boolean(opts.add);
    p.depthBias = opts.depthBias ?? 4;
    const img = p.img;
    img.setTexture(opts.tex || 'fx-dot');
    img.setVisible(true);
    img.setActive(true);
    img.setPosition(x, y - z);
    img.setScale(p.s0);
    img.setRotation(p.rot);
    img.setAlpha(opts.alpha ?? 1);
    img.setBlendMode(p.add ? 'ADD' : 'NORMAL');
    return p;
  }

  burst(type: BurstType, x: number, y: number, z = 30, count = 10, power = 1): void {
    const r = (a: number, b: number) => a + this.scene.rng.next() * (b - a);
    switch (type) {
      case 'hit':
        for (let i = 0; i < count; i++) {
          const ang = r(-Math.PI, Math.PI);
          const sp = r(140, 420) * power;
          this.emit(x, y, z, Math.cos(ang) * sp, Math.sin(ang) * sp * 0.35, r(40, 240), {
            tex: i % 3 === 0 ? 'fx-star' : 'fx-spark', rot: ang, life: r(0.22, 0.45), grav: 420, s0: i % 3 === 0 ? 0.8 : 0.9, s1: 0.1, add: i % 3 !== 0,
          });
        }
        this.emit(x, y, z, 0, 0, 0, { tex: 'fx-dot', life: 0.14, grav: 0, s0: 2.4 * power, s1: 0.4, add: true });
        break;
      case 'heavy':
        for (let i = 0; i < count; i++) {
          const ang = r(-Math.PI, Math.PI);
          const sp = r(220, 620) * power;
          this.emit(x, y, z, Math.cos(ang) * sp, Math.sin(ang) * sp * 0.4, r(60, 320), {
            tex: i % 4 === 0 ? 'fx-star' : 'fx-spark', rot: ang, life: r(0.3, 0.62), grav: 700, s0: 1.1 * power, s1: 0.2, add: i % 4 !== 0,
          });
        }
        for (let i = 0; i < 5; i++) {
          this.emit(x + r(-20, 20), y + r(-8, 8), z + r(0, 40), r(-80, 80), 0, r(40, 120), {
            tex: 'fx-smoke', life: r(0.4, 0.7), grav: -60, s0: 0.9, s1: 2.2,
          });
        }
        break;
      case 'wood':
        for (let i = 0; i < count; i++) {
          const ang = r(-Math.PI, Math.PI);
          const sp = r(80, 340) * power;
          this.emit(x, y, z, Math.cos(ang) * sp, Math.sin(ang) * sp * 0.3, r(180, 460) * power, {
            tex: 'fx-splinter', life: r(0.8, 1.5), grav: 1250, bounce: 0.3, rot: r(0, 6), vrot: r(-12, 12), s0: r(0.7, 1.3), s1: 0.9,
          });
        }
        for (let i = 0; i < 5; i++) {
          this.emit(x + r(-30, 30), y, r(10, 40), r(-60, 60), r(-20, 20), r(30, 80), {
            tex: 'fx-smoke', life: 0.55, grav: -30, s0: 0.8, s1: 1.9,
          });
        }
        break;
      case 'glass':
        for (let i = 0; i < count; i++) {
          const ang = r(-Math.PI, Math.PI);
          const sp = r(90, 380) * power;
          this.emit(x, y, z, Math.cos(ang) * sp, Math.sin(ang) * sp * 0.35, r(100, 360), {
            tex: 'fx-glass', life: r(0.7, 1.2), grav: 1350, bounce: 0.25, rot: r(0, 6), vrot: r(-16, 16), s0: r(0.7, 1.15), s1: 0.8,
          });
        }
        for (let i = 0; i < Math.ceil(count * 0.7); i++) {
          this.emit(x + r(-16, 16), y + r(-8, 8), z + r(0, 30), r(-140, 140), r(-40, 40), r(80, 260), {
            tex: 'fx-foam', life: r(0.4, 0.7), grav: 700, s0: 0.75, s1: 0.3,
          });
        }
        break;
      case 'foam':
        for (let i = 0; i < count; i++) {
          const ang = r(-Math.PI, Math.PI);
          const sp = r(60, 320) * power;
          this.emit(x, y, z, Math.cos(ang) * sp, Math.sin(ang) * sp * 0.4, r(80, 360), {
            tex: i % 4 === 0 ? 'fx-drop' : 'fx-foam', life: r(0.5, 1.1), grav: 980, s0: r(0.65, 1.15), s1: 0.4,
          });
        }
        break;
      case 'dust':
        for (let i = 0; i < count; i++) {
          this.emit(x + r(-18, 18), y + r(-6, 6), z + r(0, 8), r(-110, 110) * power, r(-30, 30), r(15, 60), {
            tex: 'fx-smoke', life: r(0.3, 0.6), grav: -40, s0: 0.55, s1: 1.4,
          });
        }
        break;
      case 'explosion':
        for (let i = 0; i < count; i++) {
          const ang = r(-Math.PI, Math.PI);
          const sp = r(120, 620);
          this.emit(x, y, z, Math.cos(ang) * sp, Math.sin(ang) * sp * 0.35, r(120, 520), {
            tex: 'fx-flame', life: r(0.45, 0.95), grav: 220, s0: r(1.1, 2.1), s1: 0.3, add: true, vrot: r(-4, 4),
          });
        }
        for (let i = 0; i < 14; i++) {
          this.emit(x + r(-50, 50), y + r(-16, 16), z + r(10, 80), r(-160, 160), r(-50, 50), r(80, 260), {
            tex: 'fx-smoke', life: r(0.8, 1.5), grav: -90, s0: 1.4, s1: 3.4,
          });
        }
        this.emit(x, y, z + 20, 0, 0, 0, { tex: 'fx-dot', life: 0.22, grav: 0, s0: 6, s1: 1, add: true });
        break;
      case 'stars':
        for (let i = 0; i < count; i++) {
          const a = (i / count) * Math.PI * 2;
          this.emit(x + Math.cos(a) * 24, y, z + Math.sin(a) * 10, Math.cos(a) * 35, 0, r(20, 80), {
            tex: 'fx-star', life: r(0.6, 1.0), grav: 0, rot: a, vrot: 4, s0: 0.65, s1: 0.2,
          });
        }
        break;
      case 'confetti':
        for (let i = 0; i < count; i++) {
          this.emit(x + r(-180, 180), y, z + r(220, 420), r(-140, 140), r(-40, 40), r(-20, 80), {
            tex: i % 3 === 0 ? 'fx-star' : i % 3 === 1 ? 'fx-foam' : 'fx-spark',
            life: r(1.4, 2.6), grav: 240, drag: 0.8, vrot: r(-8, 8), s0: 0.9, s1: 0.8,
          });
        }
        break;
    }
  }

  update(dt: number): void {
    for (let i = 0; i < this.items.length; i++) {
      const p = this.items[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.img.setVisible(false);
        p.img.setActive(false);
        continue;
      }
      const damp = Math.exp(-p.drag * dt);
      p.vx *= damp;
      p.vy *= damp;
      p.vz -= p.grav * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.z < 0) {
        p.z = 0;
        if (Math.abs(p.vz) > 45) {
          p.vz = -p.vz * p.bounce;
          p.vx *= 0.6;
        } else {
          p.vz = 0;
          p.vx *= 0.82;
        }
      }
      p.rot += p.vrot * dt;
      const k = 1 - p.life / p.maxLife;
      const s = p.s0 + (p.s1 - p.s0) * k;
      const img = p.img;
      img.setPosition(p.x, p.y - p.z);
      img.setScale(s);
      img.setRotation(p.rot);
      img.setAlpha(Math.min(1, (p.life / p.maxLife) * 2.2));
      img.setDepth(p.y + p.depthBias);
    }
  }

  clear(): void {
    for (const p of this.items) {
      p.active = false;
      p.img.setVisible(false);
      p.img.setActive(false);
    }
  }
}

interface FloatingTextItem {
  active: boolean;
  txt: Phaser.GameObjects.Text;
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  s: number;
  wobble: number;
}

export class FloatingTextPool {
  private items: FloatingTextItem[] = [];
  private cursor = 0;

  constructor(scene: TavernScene, size = 32) {
    for (let i = 0; i < size; i++) {
      const txt = scene.add.text(0, 0, '', {
        fontFamily: FONT_DISPLAY, fontSize: '24px', color: '#ffe27a',
        stroke: '#24140e', strokeThickness: 6,
      });
      txt.setOrigin(0.5);
      txt.setVisible(false);
      this.items.push({ active: false, txt, x: 0, y: 0, vy: -90, life: 0, maxLife: 0.8, s: 1, wobble: 0 });
    }
  }

  show(x: number, y: number, text: string, color = '#ffe27a', scale = 1, life = 0.8): void {
    const it = this.items[this.cursor];
    this.cursor = (this.cursor + 1) % this.items.length;
    it.active = true;
    it.x = x;
    it.y = y;
    it.vy = scale > 1.2 ? -115 : -85;
    it.life = it.maxLife = life;
    it.s = scale;
    it.wobble = (((this.cursor * 37) % 11) - 5) * 0.04;
    const t = it.txt;
    t.setText(text);
    t.setColor(color);
    t.setScale(scale);
    t.setRotation(it.wobble);
    t.setAlpha(1);
    t.setVisible(true);
    t.setDepth(y + 600);
  }

  update(dt: number): void {
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i];
      if (!it.active) continue;
      it.life -= dt;
      if (it.life <= 0) {
        it.active = false;
        it.txt.setVisible(false);
        continue;
      }
      it.y += it.vy * dt;
      it.vy *= Math.exp(-3 * dt);
      const p = 1 - it.life / it.maxLife;
      const pop = p < 0.15 ? 0.7 + (p / 0.15) * 0.45 : 1.15 - (p - 0.15) * 0.2;
      it.txt.setPosition(it.x, it.y);
      it.txt.setScale(it.s * pop);
      it.txt.setAlpha(Math.min(1, (it.life / it.maxLife) * 2.5));
    }
  }

  clear(): void {
    for (const it of this.items) {
      it.active = false;
      it.txt.setVisible(false);
    }
  }
}

export interface ProjectileItem {
  active: boolean;
  img: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Image;
  kind: WeaponKey;
  tex: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  grav: number;
  spin: number;
  dmg: number;
  fromPlayer: boolean;
  life: number;
  hitIds: Set<number>;
  rain: boolean;
  scale: number;
}

export interface ProjectileSpawnCfg {
  kind?: WeaponKey;
  tex?: string;
  x: number;
  y: number;
  z?: number;
  vx?: number;
  vy?: number;
  vz?: number;
  grav?: number;
  spin?: number;
  dmg?: number;
  fromPlayer?: boolean;
  life?: number;
  rain?: boolean;
  scale?: number;
  rot?: number;
}

export class ProjectilePool {
  public scene: TavernScene;
  public items: ProjectileItem[] = [];

  constructor(scene: TavernScene, size = 28) {
    this.scene = scene;
    for (let i = 0; i < size; i++) {
      const shadow = scene.add.image(0, 0, 'shadow').setVisible(false);
      const img = scene.add.image(0, 0, 'wpn-bottle').setVisible(false);
      this.items.push({
        active: false, img, shadow, kind: 'bottle', tex: 'wpn-bottle',
        x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, grav: 1200, spin: 0,
        dmg: 20, fromPlayer: true, life: 0, hitIds: new Set(), rain: false, scale: 1,
      });
    }
  }

  spawn(cfg: ProjectileSpawnCfg): ProjectileItem | null {
    let slot: ProjectileItem | null = null;
    for (let i = 0; i < this.items.length; i++) {
      if (!this.items[i].active) {
        slot = this.items[i];
        break;
      }
    }
    if (!slot) return null;
    slot.active = true;
    slot.kind = cfg.kind || 'bottle';
    slot.tex = WEAPONS[slot.kind]?.texture || cfg.tex || 'wpn-bottle';
    slot.x = cfg.x;
    slot.y = cfg.y;
    slot.z = cfg.z ?? 80;
    slot.vx = cfg.vx || 0;
    slot.vy = cfg.vy || 0;
    slot.vz = cfg.vz || 0;
    slot.grav = cfg.grav ?? 1250;
    slot.spin = cfg.spin ?? 12;
    slot.dmg = cfg.dmg || 20;
    slot.fromPlayer = Boolean(cfg.fromPlayer);
    slot.life = cfg.life ?? 4.0;
    slot.rain = Boolean(cfg.rain);
    slot.scale = cfg.scale || 0.95;
    slot.hitIds.clear();
    slot.img.setTexture(slot.tex);
    slot.img.setScale(slot.scale);
    slot.img.setRotation(cfg.rot || 0);
    slot.img.setVisible(true);
    slot.shadow.setVisible(true);
    return slot;
  }

  deactivate(p: ProjectileItem): void {
    p.active = false;
    p.img.setVisible(false);
    p.shadow.setVisible(false);
  }

  update(dt: number): void {
    for (let i = 0; i < this.items.length; i++) {
      const p = this.items[i];
      if (!p.active) continue;
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (!p.rain) p.vz -= p.grav * dt;
      else p.vz = Math.max(p.vz - 1800 * dt, -980);
      p.z += p.vz * dt;
      p.img.rotation += p.spin * dt;
      p.img.setPosition(p.x, p.y - p.z);
      p.img.setDepth(p.y + 12);
      const shScale = Math.max(0.3, 0.65 - p.z / 800);
      p.shadow.setPosition(p.x, p.y);
      p.shadow.setScale(shScale, shScale * 0.7);
      p.shadow.setDepth(p.y - 2);

      const consumed = this.scene.onProjectileStep(p);
      if (consumed) {
        this.deactivate(p);
        continue;
      }

      if (p.z <= 0 || p.life <= 0 || p.x < 0 || p.x > 4450) {
        this.scene.onProjectileGround(p);
        this.deactivate(p);
      }
    }
  }

  clear(): void {
    for (const p of this.items) this.deactivate(p);
  }

  countActive(): number {
    let n = 0;
    for (const p of this.items) if (p.active) n++;
    return n;
  }
}

export interface ShockwaveItem {
  active: boolean;
  img: Phaser.GameObjects.Image;
  x: number;
  y: number;
  r: number;
  speed: number;
  maxR: number;
  band: number;
  dmg: number;
  fromPlayer: boolean;
  kb: number;
  visualOnly: boolean;
  hitIds: Set<number>;
}

export interface ShockwaveSpawnOpts {
  startR?: number;
  speed?: number;
  maxR?: number;
  band?: number;
  dmg?: number;
  fromPlayer?: boolean;
  kb?: number;
  visualOnly?: boolean;
  fromSpecial?: boolean;
}

export class ShockwavePool {
  public scene: TavernScene;
  public items: ShockwaveItem[] = [];

  constructor(scene: TavernScene, size = 14) {
    this.scene = scene;
    for (let i = 0; i < size; i++) {
      const img = scene.add.image(0, 0, 'ring-shock').setVisible(false);
      this.items.push({
        active: false, img, x: 0, y: 0, r: 20, speed: 500, maxR: 260,
        band: 28, dmg: 16, fromPlayer: false, kb: 320, visualOnly: false, hitIds: new Set(),
      });
    }
  }

  spawn(x: number, y: number, opts: ShockwaveSpawnOpts = {}): void {
    const s = this.items.find((it) => !it.active) || this.items[0];
    s.active = true;
    s.x = x;
    s.y = y;
    s.r = opts.startR || 28;
    s.speed = opts.speed || 500;
    s.maxR = opts.maxR || 260;
    s.band = opts.band || 32;
    s.dmg = opts.dmg ?? 16;
    s.fromPlayer = Boolean(opts.fromPlayer);
    s.kb = opts.kb || 320;
    s.visualOnly = Boolean(opts.visualOnly) || !(s.dmg > 0);
    s.hitIds.clear();
    s.img.setTexture(s.fromPlayer ? 'ring-shock' : 'ring-danger');
    s.img.setPosition(x, y);
    s.img.setVisible(true);
    s.img.setAlpha(1);
    s.img.setDepth(y - 20);
  }

  update(dt: number): void {
    for (let i = 0; i < this.items.length; i++) {
      const s = this.items[i];
      if (!s.active) continue;
      s.r += s.speed * dt;
      if (s.r >= s.maxR) {
        s.active = false;
        s.img.setVisible(false);
        continue;
      }
      const k = 1 - s.r / s.maxR;
      s.img.setScale(s.r / 128, (s.r / 128) * 0.42);
      s.img.setAlpha(Math.min(1, k * 1.6));
      s.img.setDepth(s.y - 10);
      this.scene.onShockwaveStep(s);
    }
  }

  clear(): void {
    for (const s of this.items) {
      s.active = false;
      s.img.setVisible(false);
    }
  }
}

export type PickupType = WeaponKey | 'ale' | 'cheese';

interface PickupItem {
  active: boolean;
  img: Phaser.GameObjects.Image;
  glow: Phaser.GameObjects.Image;
  type: PickupType;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  life: number;
  phase: number;
}

export class PickupManager {
  public scene: TavernScene;
  public items: PickupItem[] = [];
  private cursor = 0;

  constructor(scene: TavernScene, size = 28) {
    this.scene = scene;
    for (let i = 0; i < size; i++) {
      const glow = scene.add.image(0, 0, 'glow-radial').setBlendMode('ADD').setVisible(false);
      const img = scene.add.image(0, 0, 'wpn-bottle').setVisible(false);
      this.items.push({ active: false, img, glow, type: 'bottle', x: 0, y: 0, z: 0, vx: 0, vz: 0, life: 0, phase: i * 1.7 });
    }
  }

  spawn(type: PickupType, x: number, y: number, scatter = true): PickupItem {
    let p: PickupItem | null = null;
    for (let i = 0; i < this.items.length; i++) {
      const idx = (this.cursor + i) % this.items.length;
      if (!this.items[idx].active) {
        p = this.items[idx];
        this.cursor = (idx + 1) % this.items.length;
        break;
      }
    }
    if (!p) {
      p = this.items[this.cursor];
      this.cursor = (this.cursor + 1) % this.items.length;
    }
    const r = this.scene.rng;
    p.active = true;
    p.type = type;
    p.x = x;
    p.y = y;
    p.z = 12;
    p.vx = scatter ? r.range(-110, 110) : 0;
    p.vz = scatter ? r.range(180, 290) : 0;
    p.life = type === 'ale' || type === 'cheese' ? 40 : 32;
    const tex = type === 'ale' ? 'pickup-ale' : type === 'cheese' ? 'pickup-cheese' : WEAPONS[type]?.texture || 'wpn-bottle';
    p.img.setTexture(tex);
    const sc = type === 'cheese' ? 0.85 : type === 'ale' ? 0.8 : 0.85;
    p.img.setScale(sc);
    p.img.setRotation(0);
    p.img.setVisible(true);
    p.glow.setVisible(true);
    return p;
  }

  remove(p: PickupItem): void {
    p.active = false;
    p.img.setVisible(false);
    p.glow.setVisible(false);
  }

  update(dt: number): void {
    const player = this.scene.player;
    const elapsed = this.scene.elapsed;
    for (let i = 0; i < this.items.length; i++) {
      const p = this.items[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        this.remove(p);
        continue;
      }
      if (p.z > 0 || p.vz > 0) {
        p.vz -= 1100 * dt;
        p.z += p.vz * dt;
        p.x += p.vx * dt;
        p.vx *= Math.exp(-4 * dt);
        if (p.z <= 0) {
          p.z = 0;
          p.vz = p.vz < -90 ? -p.vz * 0.35 : 0;
        }
      }
      const isWeapon = p.type !== 'ale' && p.type !== 'cheese';
      const bob = p.z <= 0 ? Math.sin(elapsed * 5 + p.phase) * 5 : 0;
      p.img.setPosition(p.x, p.y - p.z - 18 - bob);
      p.img.setDepth(p.y + 6);
      p.glow.setPosition(p.x, p.y - p.z - 18);
      p.glow.setScale(0.55 + Math.sin(elapsed * 6 + p.phase) * 0.08);
      p.glow.setAlpha(isWeapon ? 0.45 : 0.65);
      p.glow.setDepth(p.y - 1);
      if (p.life < 4) p.img.setAlpha(Math.sin(elapsed * 20) > 0 ? 1 : 0.35);
      else p.img.setAlpha(1);

      if (player && !player.dead && p.z < 25) {
        const dx = player.x - p.x;
        const dy = player.y - p.y;
        if (dx * dx + dy * dy < 38 * 38) {
          if (this.scene.tryApplyPickup(p.type, p.x, p.y)) this.remove(p);
        }
      }
    }
  }

  clear(): void {
    for (const p of this.items) this.remove(p);
  }
}

interface PuddleItem {
  active: boolean;
  img: Phaser.GameObjects.Image;
  x: number;
  y: number;
  rx: number;
  ry: number;
  life: number;
  phase: number;
}

export class PuddleManager {
  public scene: TavernScene;
  public items: PuddleItem[] = [];
  private cursor = 0;

  constructor(scene: TavernScene, size = 12) {
    this.scene = scene;
    for (let i = 0; i < size; i++) {
      const img = scene.add.image(0, 0, 'puddle-ale').setVisible(false);
      this.items.push({ active: false, img, x: 0, y: 0, rx: 80, ry: 24, life: 0, phase: i });
    }
  }

  spawn(x: number, y: number): PuddleItem {
    const p = this.items[this.cursor];
    this.cursor = (this.cursor + 1) % this.items.length;
    p.active = true;
    p.x = x;
    p.y = y;
    p.life = 20;
    p.rx = 80;
    p.ry = 24;
    p.img.setPosition(x, y);
    p.img.setScale(0.3, 0.3);
    p.img.setAlpha(0.95);
    p.img.setVisible(true);
    p.img.setDepth(y - 25);
    return p;
  }

  contains(x: number, y: number): PuddleItem | null {
    for (let i = 0; i < this.items.length; i++) {
      const p = this.items[i];
      if (!p.active) continue;
      const dx = (x - p.x) / p.rx;
      const dy = (y - p.y) / p.ry;
      if (dx * dx + dy * dy <= 1) return p;
    }
    return null;
  }

  update(dt: number): void {
    for (let i = 0; i < this.items.length; i++) {
      const p = this.items[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.img.setVisible(false);
        continue;
      }
      const grow = Math.min(1, (20 - p.life) * 4);
      const s = 0.3 + grow * 0.7;
      p.img.setScale(s, s);
      p.img.setAlpha(p.life < 3 ? (p.life / 3) * 0.9 : 0.9);
    }
  }

  clear(): void {
    for (const p of this.items) {
      p.active = false;
      p.img.setVisible(false);
    }
  }
}
