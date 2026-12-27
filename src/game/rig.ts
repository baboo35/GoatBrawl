import type Phaser from 'phaser';
import { STYLES, WEAPONS, type GoatStyle, type StyleKey, type WeaponKey } from './config';

export interface RigOptions {
  x?: number;
  y?: number;
  scale?: number;
  facing?: number;
  phase?: number;
  depthBias?: number;
}

export interface RigAnimState {
  state: string;
  t: number;
  dur: number;
  speedRatio: number;
  facing: number;
  z: number;
  x?: number;
  y?: number;
  weapon?: WeaponKey | null;
  comboStep: number;
  rageFull: boolean;
  auraLevel: number;
  elapsed: number;
  landSquash: number;
  flash: boolean;
  alert: boolean;
  alertX?: number;
  alpha: number;
  airAttack?: boolean;
  specialType?: string;
}

export class GoatRig {
  public scene: Phaser.Scene;
  public styleKey: StyleKey;
  public style: GoatStyle;
  public scaleBase = 0.8;
  public flipDepthBias: number;

  public root: Phaser.GameObjects.Container;
  public shadow: Phaser.GameObjects.Image;
  public visual: Phaser.GameObjects.Container;
  public aura: Phaser.GameObjects.Image;
  public legBackPivot: Phaser.GameObjects.Container;
  public legBack: Phaser.GameObjects.Image;
  public torsoGroup: Phaser.GameObjects.Container;
  public armBackPivot: Phaser.GameObjects.Container;
  public armBack: Phaser.GameObjects.Image;
  public torso: Phaser.GameObjects.Image;
  public headPivot: Phaser.GameObjects.Container;
  public head: Phaser.GameObjects.Image;
  public legFrontPivot: Phaser.GameObjects.Container;
  public legFront: Phaser.GameObjects.Image;
  public armFrontPivot: Phaser.GameObjects.Container;
  public armFront: Phaser.GameObjects.Image;
  public handSocket: Phaser.GameObjects.Container;
  public weaponImg: Phaser.GameObjects.Image;
  public alert: Phaser.GameObjects.Text;
  public dropMarker: Phaser.GameObjects.Image;

  private parts: Array<[Phaser.GameObjects.Image, string]>;
  private flashing = false;
  public facing: number;
  public spinAngle = 0;
  public phase: number;
  public rigScale: number;
  public weaponType: WeaponKey | null = null;
  private baseWeaponRot = 0;

  constructor(scene: Phaser.Scene, styleKey: StyleKey, opts: RigOptions = {}) {
    this.scene = scene;
    this.styleKey = styleKey;
    this.style = STYLES[styleKey] || STYLES.kuzma;
    this.flipDepthBias = opts.depthBias || 0;

    this.root = scene.add.container(opts.x || 0, opts.y || 520);
    this.shadow = scene.add.image(0, 4, 'shadow');
    this.shadow.setScale(1.05, 1);
    this.root.add(this.shadow);

    this.visual = scene.add.container(0, 0);
    this.root.add(this.visual);

    // Аура ярости/босса позади тела
    this.aura = scene.add.image(0, -112, 'aura-ring');
    this.aura.setBlendMode('ADD');
    this.aura.setAlpha(0);
    this.aura.setScale(0.95);
    this.visual.add(this.aura);

    // Дальние конечности
    this.legBackPivot = scene.add.container(-13, -80);
    this.legBack = scene.add.image(0, 0, `leg_${styleKey}`);
    this.legBack.setOrigin(0.5, 10 / 96);
    this.legBackPivot.add(this.legBack);
    this.visual.add(this.legBackPivot);

    // Группа торса — качается вместе с плечами и головой
    this.torsoGroup = scene.add.container(0, -76);
    this.visual.add(this.torsoGroup);

    // Дальняя рука крепится к плечу внутри torsoGroup, позади торса
    this.armBackPivot = scene.add.container(-20, -64);
    this.armBack = scene.add.image(0, 0, `arm_${styleKey}`);
    this.armBack.setOrigin(0.5, 12 / 96);
    this.armBackPivot.add(this.armBack);
    this.torsoGroup.add(this.armBackPivot);

    this.torso = scene.add.image(0, 0, `torso_${styleKey}`);
    this.torso.setOrigin(0.5, 112 / 132);
    this.torsoGroup.add(this.torso);

    this.headPivot = scene.add.container(6, -84);
    this.torsoGroup.add(this.headPivot);
    this.head = scene.add.image(0, 0, `head_${styleKey}`);
    this.head.setOrigin(78 / 200, 148 / 184);
    this.headPivot.add(this.head);

    // Передняя нога
    this.legFrontPivot = scene.add.container(14, -80);
    this.legFront = scene.add.image(0, 0, `leg_${styleKey}`);
    this.legFront.setOrigin(0.5, 10 / 96);
    this.legFrontPivot.add(this.legFront);
    this.visual.add(this.legFrontPivot);

    // Передняя рука с сокетом оружия
    this.armFrontPivot = scene.add.container(23, -64);
    this.armFront = scene.add.image(0, 0, `arm_${styleKey}`);
    this.armFront.setOrigin(0.5, 12 / 96);
    this.armFrontPivot.add(this.armFront);
    this.torsoGroup.add(this.armFrontPivot);

    this.handSocket = scene.add.container(0, 66);
    this.armFrontPivot.add(this.handSocket);
    this.weaponImg = scene.add.image(0, 0, 'wpn-bottle');
    this.weaponImg.setVisible(false);
    this.handSocket.add(this.weaponImg);

    // Восклицательный знак телеграфа атаки
    this.alert = scene.add.text(0, -236, '!', {
      fontFamily: "'Russo One', 'DejaVu Sans', sans-serif",
      fontSize: '44px',
      color: '#ff4938',
      stroke: '#24140e',
      strokeThickness: 7,
    });
    this.alert.setOrigin(0.5);
    this.alert.setVisible(false);
    this.root.add(this.alert);

    // Метка цели приземления при выпрыгивании из-за кадра
    this.dropMarker = scene.add.image(0, 0, 'warn-circle');
    this.dropMarker.setVisible(false);
    scene.add.existing(this.dropMarker);

    this.parts = [
      [this.torso, `torso_${styleKey}`],
      [this.head, `head_${styleKey}`],
      [this.legFront, `leg_${styleKey}`],
      [this.legBack, `leg_${styleKey}`],
      [this.armFront, `arm_${styleKey}`],
      [this.armBack, `arm_${styleKey}`],
    ];
    this.facing = opts.facing || 1;
    this.phase = opts.phase || 0;
    this.rigScale = (opts.scale || 1) * this.scaleBase;
    this.setWeapon(null);
  }

  setWeapon(type: WeaponKey | null): void {
    this.weaponType = type || null;
    if (!type || !WEAPONS[type]) {
      this.weaponImg.setVisible(false);
      return;
    }
    const w = WEAPONS[type];
    this.weaponImg.setTexture(w.texture);
    this.weaponImg.setVisible(true);
    if (w.kind === 'throw') {
      this.weaponImg.setOrigin(0.5, 0.85);
      this.weaponImg.setPosition(2, 12);
      this.weaponImg.setScale((w.scale || 1) * 0.9);
      this.weaponImg.setAngle(0);
      this.baseWeaponRot = 0.1;
    } else {
      this.weaponImg.setOrigin(0.25, 0.5);
      this.weaponImg.setPosition(4, 4);
      this.weaponImg.setScale((w.scale || 1) * 0.92);
      this.baseWeaponRot = -0.55;
    }
  }

  setFlash(on: boolean): void {
    if (this.flashing === on) return;
    this.flashing = on;
    for (let i = 0; i < this.parts.length; i++) {
      const [img, baseKey] = this.parts[i];
      img.setTexture(on ? `${baseKey}_flash` : baseKey);
    }
  }

  setAlpha(alpha: number): void {
    this.root.setAlpha(alpha);
  }

  setVisible(v: boolean): void {
    this.root.setVisible(v);
  }

  destroy(): void {
    if (this.dropMarker) this.dropMarker.destroy();
    this.root.destroy(true);
  }

  update(dt: number, anim: RigAnimState): void {
    const t = anim.t || 0;
    const st = anim.state || 'idle';
    const face = anim.facing || 1;
    this.facing = face;
    const z = Math.max(0, anim.z || 0);
    const phase = this.phase;

    const shadowK = Math.max(0.35, 1 - z / 420);
    this.shadow.setScale(1.02 * shadowK * this.rigScale / 0.9, shadowK);
    this.shadow.setAlpha(0.95 * Math.max(0.3, 1 - z / 520));
    this.shadow.setVisible(true);

    let torsoY = -76;
    let torsoRot = 0;
    let headRot = 0;
    let armFRot = -0.15;
    let armBRot = 0.2;
    let legFRot = 0;
    let legBRot = 0;
    let sx = 1;
    let sy = 1;
    let visY = -z;
    let visRot = 0;
    let visX = 0;
    let alpha = 1;

    const speed = anim.speedRatio ?? 0;
    const idleBob = Math.sin(anim.elapsed * 3.2 + phase) * 2.4;

    if (st === 'idle') {
      torsoY += idleBob;
      headRot = Math.sin(anim.elapsed * 2.1 + phase) * 0.05;
      armFRot = -0.2 + Math.sin(anim.elapsed * 3.2 + phase) * 0.08;
      armBRot = 0.25 - Math.sin(anim.elapsed * 3.2 + phase) * 0.08;
      legFRot = 0.06;
      legBRot = -0.08;
      if (anim.rageFull) {
        torsoY -= 1.5 + Math.sin(anim.elapsed * 22) * 1.2;
        headRot -= 0.05;
      }
    } else if (st === 'walk') {
      const w = anim.elapsed * (9 + speed * 7) + phase;
      const sw = Math.sin(w);
      legFRot = sw * 0.62 * Math.min(1.15, 0.45 + speed * 0.7);
      legBRot = -sw * 0.62 * Math.min(1.15, 0.45 + speed * 0.7);
      torsoY += Math.abs(Math.cos(w)) * -4.5;
      torsoRot = 0.08 * face * face + 0.08;
      headRot = -0.06 + Math.sin(w * 2) * 0.04;
      armFRot = -sw * 0.48 - 0.35;
      armBRot = sw * 0.55 + 0.2;
      sx = 1.02;
      sy = 0.99;
    } else if (st === 'air') {
      const spin = anim.t < 0.35 ? Math.sin(anim.t * 9) : 0;
      legFRot = -0.65 + spin * 0.2;
      legBRot = 0.45;
      armFRot = -0.9;
      armBRot = -0.65;
      torsoRot = -0.1;
      headRot = 0.06;
      sy = 1.03;
      sx = 0.98;
    } else if (st === 'attack') {
      const dur = Math.max(0.12, anim.dur || 0.3);
      const p = Math.min(1, t / dur);
      const step = anim.comboStep || 1;
      if (anim.airAttack) {
        legFRot = -1.45;
        legBRot = 0.45;
        armFRot = -1.1;
        armBRot = 1.0;
        torsoRot = -0.28;
        visY -= 6;
      } else if (step === 1) {
        const wind = Math.min(1, t / 0.06);
        const ext = p < 0.2 ? -0.5 * wind : Math.sin(Math.min(1, (p - 0.2) / 0.65) * Math.PI);
        torsoRot = ext * 0.24 - (p < 0.2 ? 0.12 : 0);
        armFRot = p < 0.2 ? 0.6 : -1.65;
        armBRot = 0.5;
        headRot = 0.1;
        visX = ext * 14;
        sx = 1 + ext * 0.08;
        sy = 1 - ext * 0.05;
      } else if (step === 2) {
        const swing = Math.sin(Math.min(1, p * 1.25) * Math.PI);
        torsoRot = -0.18 * (1 - swing) + swing * 0.3;
        armBRot = -1.85 + (1 - swing) * 2.4;
        armFRot = -0.5;
        legFRot = -0.25 * swing;
        legBRot = 0.3 * swing;
        visX = swing * 20;
        sx = 1.06;
        sy = 0.97;
      } else {
        const crouch = p < 0.28 ? Math.sin((p / 0.28) * Math.PI * 0.5) : Math.max(0, 1 - (p - 0.28) * 4);
        const strike = p >= 0.28 ? Math.sin(Math.min(1, (p - 0.28) / 0.72) * Math.PI) : 0;
        torsoY += crouch * 14 - strike * 6;
        torsoRot = crouch * 0.28 - strike * 0.36;
        headRot = -strike * 0.42;
        armFRot = -0.6 - strike * 1.5;
        legFRot = -strike * 0.85;
        sy = 1 - crouch * 0.12 + strike * 0.08;
        sx = 1 + crouch * 0.1;
      }
    } else if (st === 'heavy') {
      const dur = Math.max(0.2, anim.dur || 0.44);
      const p = Math.min(1, t / dur);
      if (p < 0.3) {
        const k = p / 0.3;
        torsoRot = 0.22 * k;
        torsoY += 10 * k;
        headRot = 0.32 * k;
        armFRot = 0.7 * k;
        armBRot = 0.9 * k;
        legFRot = -0.35;
        legBRot = 0.35;
        sx = 1 + k * 0.12;
        sy = 1 - k * 0.1;
      } else {
        const k = Math.min(1, (p - 0.3) / 0.55);
        torsoRot = -0.32 * Math.sin(k * Math.PI * 0.85) + 0.15;
        headRot = -0.35;
        visX = 30 * Math.sin(k * Math.PI);
        armFRot = -1.2;
        armBRot = -1.1;
        legFRot = -0.5;
        legBRot = 0.45;
        sx = 1.14;
        sy = 0.94;
      }
    } else if (st === 'throw') {
      const p = Math.min(1, t / Math.max(0.1, anim.dur || 0.28));
      armFRot = p < 0.4 ? -2.6 * (p / 0.4) : -2.6 + (p - 0.4) * 5.2;
      torsoRot = p < 0.4 ? 0.18 : -0.22 + p * 0.3;
      headRot = -0.08;
    } else if (st === 'dash') {
      torsoRot = -0.34;
      headRot = -0.24;
      legFRot = 0.85;
      legBRot = -0.85;
      armFRot = 0.6;
      armBRot = 0.9;
      torsoY += 8;
      sx = 1.16;
      sy = 0.88;
      visY += 4;
    } else if (st === 'special') {
      if (anim.specialType === 'slam') {
        const p = Math.min(1, t / Math.max(0.2, anim.dur || 1));
        if (p < 0.35) {
          legFRot = -0.7;
          legBRot = 0.7;
          armFRot = -2.4;
          armBRot = -2.2;
          torsoRot = -0.15;
        } else {
          legFRot = 0.2;
          legBRot = -0.2;
          armFRot = 0.8;
          armBRot = 0.8;
          torsoRot = 0.25;
          sy = 0.88;
          sx = 1.15;
        }
      } else {
        this.spinAngle = (this.spinAngle || 0) + dt * 25;
        visRot = this.spinAngle * face;
        legFRot = -0.9;
        legBRot = 0.9;
        armFRot = -1.4;
        armBRot = 1.4;
        visY -= 26 + Math.sin(anim.elapsed * 24) * 10;
      }
    } else if (st === 'chargePrep' || st === 'windup') {
      const pulse = Math.sin(anim.elapsed * 38) * 0.08;
      torsoRot = 0.26;
      headRot = 0.3 + pulse;
      torsoY += 12;
      legFRot = -0.45;
      legBRot = 0.45;
      armFRot = 0.8;
      armBRot = 1.0;
      sx = 1.08;
      sy = 0.92;
    } else if (st === 'charge') {
      torsoRot = -0.38;
      headRot = -0.48;
      torsoY += 12;
      legFRot = Math.sin(anim.elapsed * 38) * 0.9;
      legBRot = -legFRot;
      armFRot = 0.8;
      armBRot = 0.8;
      sx = 1.18;
      sy = 0.92;
      visX = 14;
    } else if (st === 'hurt') {
      torsoRot = 0.34;
      headRot = 0.42;
      armFRot = -1.2;
      armBRot = -0.9;
      legFRot = -0.3;
      legBRot = 0.35;
      sx = 0.94;
      sy = 1.06;
      visX = -8;
    } else if (st === 'launched' || st === 'spawn') {
      legFRot = -0.9;
      legBRot = 0.5;
      armFRot = -2.2;
      armBRot = 1.6;
      torsoRot = -0.4;
      headRot = -0.3;
      visRot = -face * Math.min(1.1, t * 4.5);
    } else if (st === 'down' || st === 'dead') {
      const settle = Math.min(1, t / 0.14);
      visRot = -face * (Math.PI * 0.5) * settle;
      visY = -z - (visRot ? 4 : 0);
      legFRot = 0.22;
      legBRot = -0.15;
      armFRot = -0.5;
      armBRot = 0.35;
      headRot = -0.2;
      if (st === 'dead') alpha = Math.max(0, 1 - Math.max(0, t - 1.2) / 0.9);
    } else if (st === 'slip') {
      visRot = -t * 16 * face;
      torsoY = -88;
      legFRot = -0.8;
      legBRot = 0.8;
      armFRot = -2.4;
      armBRot = 2.2;
      visY += 10;
    } else if (st === 'stunned') {
      torsoRot = Math.sin(anim.elapsed * 12) * 0.14;
      headRot = Math.sin(anim.elapsed * 12) * 0.25 + 0.1;
      armFRot = 0.3;
      armBRot = -0.2;
      legFRot = -0.15;
      legBRot = 0.15;
      torsoY += 6;
    } else if (st === 'getup') {
      const p = Math.min(1, t / Math.max(0.1, anim.dur || 0.25));
      visRot = -face * (1 - p) * 1.3;
      torsoRot = (1 - p) * 0.3;
    } else if (st === 'cheer') {
      torsoY += Math.abs(Math.sin(anim.elapsed * 10 + phase)) * -16;
      armFRot = -2.7 + Math.sin(anim.elapsed * 12) * 0.2;
      armBRot = -2.5 - Math.sin(anim.elapsed * 12) * 0.2;
      headRot = -0.18;
    }

    if (this.weaponType && this.weaponImg.visible) {
      let wrot = this.baseWeaponRot || 0;
      if (st === 'attack') {
        const p = Math.min(1, t / Math.max(0.1, anim.dur || 0.3));
        wrot = p < 0.2 ? -1.2 : -1.2 + Math.sin(Math.min(1, (p - 0.2) / 0.7) * Math.PI) * 2.2;
      } else if (st === 'heavy') {
        wrot = t / Math.max(0.2, anim.dur || 0.44) < 0.3 ? -1.6 : 1.2;
      }
      this.weaponImg.setRotation(wrot);
    }

    if (anim.landSquash > 0) {
      sy *= 1 - anim.landSquash * 0.18;
      sx *= 1 + anim.landSquash * 0.16;
    }

    this.root.setPosition(anim.x ?? this.root.x, anim.y ?? this.root.y);
    this.root.setDepth((anim.y !== undefined ? anim.y : this.root.y) + this.flipDepthBias);
    this.visual.setPosition(visX, visY);
    this.visual.setRotation(visRot);
    this.visual.setScale(face * sx * this.rigScale, sy * this.rigScale);
    this.torsoGroup.setPosition(0, torsoY);
    this.torsoGroup.setRotation(torsoRot);
    this.headPivot.setRotation(headRot);
    this.armFrontPivot.setRotation(armFRot);
    this.armBackPivot.setRotation(armBRot);
    this.legFrontPivot.setRotation(legFRot);
    this.legBackPivot.setRotation(legBRot);
    this.setFlash(Boolean(anim.flash));
    this.root.setAlpha(alpha * (anim.alpha !== undefined ? anim.alpha : 1));

    const auraLevel = anim.auraLevel || 0;
    if (auraLevel > 0) {
      this.aura.setAlpha((0.28 + Math.sin(anim.elapsed * 16) * 0.12) * auraLevel);
      this.aura.setScale(1.05 + Math.sin(anim.elapsed * 14) * 0.08);
      this.aura.setRotation(anim.elapsed * 3);
    } else {
      this.aura.setAlpha(0);
    }

    const showAlert = Boolean(anim.alert);
    this.alert.setVisible(showAlert);
    if (showAlert) {
      this.alert.setPosition(anim.alertX || 0, -246 * this.rigScale + Math.sin(anim.elapsed * 28) * 6);
      this.alert.setScale(1 + Math.sin(anim.elapsed * 32) * 0.18);
    }

    const showDrop = st === 'spawn' && z > 10;
    this.dropMarker.setVisible(showDrop);
    if (showDrop) {
      this.dropMarker.setPosition(this.root.x, this.root.y);
      this.dropMarker.setScale(0.55 * this.rigScale, 0.3 * this.rigScale);
      this.dropMarker.setAlpha(0.45 + Math.sin(anim.elapsed * 25) * 0.25);
      this.dropMarker.setDepth(4);
    }
  }
}
