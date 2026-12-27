import type Phaser from 'phaser';
import type { TavernScene } from './scene';

export type PropLayoutKind = 'table' | 'chair' | 'barrel' | 'barrel-red';
export type PropKind = 'table' | 'chair' | 'barrel' | 'powder';

export class Prop {
  private static _nextId = 1;

  public scene: TavernScene;
  public kind: PropKind;
  public x: number;
  public y: number;
  public dead = false;
  public destroyed = false;
  public hitShake = 0;
  public fuse = -1;
  public fadeTimer = -1;
  public id: number;
  public hp: number;
  public maxHp: number;
  public solid: boolean;
  public rx: number;
  public ry: number;
  public img: Phaser.GameObjects.Image;
  public baseY: number;
  private brokenVisual = false;

  constructor(scene: TavernScene, kind: PropLayoutKind, x: number, y: number) {
    this.scene = scene;
    this.kind = kind === 'barrel-red' ? 'powder' : kind;
    this.x = x;
    this.y = y;
    this.id = Prop._nextId++;

    if (kind === 'table') {
      this.hp = this.maxHp = 44;
      this.solid = true;
      this.rx = 74;
      this.ry = 24;
      this.img = scene.add.image(x, y + 4, 'table');
      this.img.setOrigin(0.5, 0.95);
    } else if (kind === 'chair') {
      this.hp = this.maxHp = 16;
      this.solid = false;
      this.rx = 24;
      this.ry = 16;
      this.img = scene.add.image(x, y + 2, 'chair');
      this.img.setOrigin(0.5, 0.98);
    } else if (kind === 'barrel') {
      this.hp = this.maxHp = 32;
      this.solid = true;
      this.rx = 38;
      this.ry = 23;
      this.img = scene.add.image(x, y + 3, 'barrel');
      this.img.setOrigin(0.5, 0.97);
    } else {
      this.hp = this.maxHp = 24;
      this.solid = true;
      this.rx = 38;
      this.ry = 23;
      this.img = scene.add.image(x, y + 3, 'barrel-red');
      this.img.setOrigin(0.5, 0.97);
    }
    this.img.setDepth(y - 4);
    this.baseY = this.img.y;
  }

  takeDamage(amount: number, _dirX = 1, cause = 'hit'): boolean {
    if (this.dead || this.destroyed) return false;
    if (this.kind === 'powder') {
      this.hitShake = 0.24;
      this.ignite(cause === 'explosion' ? 0.18 : 0.34);
      return true;
    }
    this.hp -= amount;
    this.hitShake = 0.22;
    if (this.hp <= 0) {
      this.breakApart(cause);
      return false;
    }
    return true;
  }

  ignite(delay: number): void {
    if (this.dead || this.destroyed) return;
    if (this.fuse >= 0 && this.fuse <= delay) return;
    this.fuse = delay;
  }

  breakApart(_cause = 'hit'): void {
    if (this.dead) return;
    this.dead = true;
    this.solid = false;
    const s = this.scene;
    s.particles.burst('wood', this.x, this.y, 38, this.kind === 'chair' ? 12 : 24, 1);
    s.soundPlay('wood');
    s.shake(4);
    s.addScore(25);

    if (this.kind === 'table') {
      this.img.setTexture('table-broken');
      this.img.setOrigin(0.5, 0.5);
      this.img.setPosition(this.x, this.y + 2);
      this.img.setAngle(0);
      this.img.setDepth(this.y - 30);
      this.fadeTimer = 24;
      this.brokenVisual = true;
    } else if (this.kind === 'chair') {
      this.img.setTexture('chair-broken');
      this.img.setOrigin(0.5, 0.5);
      this.img.setPosition(this.x, this.y);
      this.img.setAngle(0);
      this.img.setDepth(this.y - 30);
      this.fadeTimer = 18;
      this.brokenVisual = true;
    } else {
      this.img.setVisible(false);
    }

    if (this.kind === 'barrel') {
      s.puddles.spawn(this.x + s.rng.range(-12, 12), this.y + 4);
      s.particles.burst('foam', this.x, this.y, 45, 22, 1.2);
      const roll = s.rng.next();
      if (roll < 0.42) s.pickups.spawn('ale', this.x, this.y);
      else if (roll < 0.72) s.pickups.spawn('bottle', this.x, this.y);
      else if (roll < 0.88) s.pickups.spawn('cheese', this.x, this.y);
    } else if (this.kind === 'table') {
      const roll = s.rng.next();
      if (roll < 0.34) s.pickups.spawn('ale', this.x, this.y);
      else if (roll < 0.54) s.pickups.spawn('bottle', this.x, this.y);
      else if (roll < 0.7) s.pickups.spawn(s.rng.chance(0.5) ? 'stool' : 'broom', this.x, this.y);
      else if (roll < 0.82) s.pickups.spawn('cheese', this.x, this.y);
    } else if (this.kind === 'chair' && s.rng.chance(0.22)) {
      s.pickups.spawn('bottle', this.x, this.y);
    }
  }

  update(dt: number): void {
    if (this.destroyed) return;
    if (this.fuse >= 0 && !this.dead) {
      this.fuse -= dt;
      this.hitShake = Math.max(this.hitShake, 0.06);
      if (this.scene.rng.chance(dt * 28)) {
        this.scene.particles.emit(this.x, this.y, 105, this.scene.rng.range(-30, 30), 0, 70, {
          tex: 'fx-flame', life: 0.28, grav: -100, s0: 0.55, s1: 0.1, add: true,
        });
      }
      if (this.fuse <= 0) {
        this.dead = true;
        this.img.setVisible(false);
        this.scene.detonateBarrel(this.x, this.y);
        this.destroyed = true;
        return;
      }
    }

    if (this.hitShake > 0) {
      this.hitShake -= dt;
      const k = Math.max(0, this.hitShake);
      this.img.setPosition(this.x + Math.sin(this.scene.elapsed * 90) * k * 26, this.baseY);
      this.img.setAngle(Math.sin(this.scene.elapsed * 70) * k * 30);
    } else if (!this.brokenVisual) {
      this.img.setPosition(this.x, this.baseY);
      this.img.setAngle(0);
    }

    if (this.fadeTimer > 0) {
      this.fadeTimer -= dt;
      if (this.fadeTimer < 4) this.img.setAlpha(Math.max(0, this.fadeTimer / 4));
      if (this.fadeTimer <= 0) {
        this.destroy();
      }
    }
  }

  destroy(): void {
    this.destroyed = true;
    if (this.img) this.img.destroy();
  }
}
