// Точка входа GoatBrawl — Vite + TypeScript + Phaser 4.3.0 + Tone.js + SVG-графика.

import './styles/game.css';
import Phaser from 'phaser';
import { bakeAllGameTextures } from './assets/svgComposer';
import { TavernScene, type GoatPhaserGame } from './game/scene';
import { SoundEngine } from './game/audio';
import { UIController } from './game/ui';
import { loadSave } from './game/storage';
import type { WeaponKey } from './game/config';

declare global {
  interface Window {
    __GAME_READY__?: boolean;
    __gameProbe?: () => ReturnType<TavernScene['getProbe']> & { uiScreen: string };
    __goatDebug?: {
      scene: TavernScene;
      ui: UIController;
      startGame: (charIdx?: number) => void;
      fillRage: (v?: number) => void;
      hurtPlayer: (n?: number) => void;
      jumpToZone: (zIndex?: number) => void;
      damageBoss: (n?: number) => void;
      clearWave: () => void;
      giveWeapon: (type?: WeaponKey) => void;
      rendererInfo: () => { type: number; gl: string | null };
    };
  }
}

function chooseRendererType(): number {
  const forced = new URLSearchParams(location.search).get('renderer');
  if (forced === 'canvas') return Phaser.CANVAS;
  if (forced === 'webgl') return Phaser.WEBGL;
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return Phaser.CANVAS;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const rname = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    const lose = gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
    if (/swiftshader|llvmpipe|software|basic render/i.test(rname)) return Phaser.CANVAS;
  } catch {
    // Оставляем AUTO
  }
  return Phaser.AUTO;
}

function setupHooks(scene: TavernScene, ui: UIController): void {
  window.__gameProbe = () => ({ ...scene.getProbe(), uiScreen: ui.screen });
  window.__goatDebug = {
    scene,
    ui,
    startGame: (charIdx = ui.selectedChar) => {
      if (typeof charIdx === 'number') ui.selectCharacter(charIdx);
      ui.startGame();
    },
    fillRage: (v = 100) => {
      if (scene.player) scene.player.rage = v;
    },
    hurtPlayer: (n = 999) => {
      if (scene.player) {
        const p = scene.player;
        p.iframe = 0;
        if (p.state === 'down' || p.state === 'getup' || p.state === 'launched') p.setState('idle', 0.2);
        p.takeDamage(n, { dirX: 1, kb: 200, heavy: true, breakArmor: true });
      }
    },
    jumpToZone: (zIndex = 4) => {
      if (scene.mode !== 'playing') ui.startGame();
      for (const f of scene.fighters) if (!f.isPlayer) f.destroy();
      scene.fighters = scene.fighters.filter((f) => f.isPlayer);
      scene.spawnQueue = [];
      scene.zoneState = 'roam';
      scene.currentZone = Math.max(-1, zIndex - 1);
      scene.bossRef = null;
      ui.hideBossBar();
      scene._triggerZone(zIndex);
      if (scene.player && scene.arena) {
        scene.player.x = scene.arena.left + 170;
        scene.player.y = 555;
        scene.player.z = 0;
        scene.player.vx = 0;
        scene.player.vy = 0;
        scene.player.vz = 0;
      }
    },
    damageBoss: (n = 300) => {
      if (scene.bossRef && !scene.bossRef.dead) {
        const b = scene.bossRef;
        b.iframe = 0;
        if (b.state === 'down' || b.state === 'getup') b.setState('idle', 0.2);
        b.takeDamage(n, { attacker: scene.player, dirX: 1, kb: 50, heavy: false, breakArmor: true, fromSpecial: n > 500 });
      }
    },
    clearWave: () => {
      scene.spawnQueue = [];
      for (const f of scene.fighters) if (!f.isPlayer && !f.dead) f.die(1, {});
    },
    giveWeapon: (type: WeaponKey = 'bottle') => {
      if (scene.player) scene.player.giveWeapon(type);
    },
    rendererInfo: () => {
      const renderer = scene.game.renderer as Phaser.Renderer.WebGL.WebGLRenderer | Phaser.Renderer.Canvas.CanvasRenderer;
      const gl = 'gl' in renderer ? renderer.gl : null;
      if (!gl) return { type: renderer.type, gl: null };
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      return {
        type: renderer.type,
        gl: String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)),
      };
    },
  };
}

async function bootstrap(): Promise<void> {
  await bakeAllGameTextures();

  const save = loadSave();
  const sound = new SoundEngine(save.muted);

  const game = new Phaser.Game({
    type: chooseRendererType(),
    parent: 'game-container',
    backgroundColor: '#1a0e08',
    scale: {
      mode: Phaser.Scale.RESIZE,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      width: '100%',
      height: '100%',
    },
    render: {
      antialias: true,
      pixelArt: false,
      roundPixels: false,
      powerPreference: 'high-performance',
    },
    audio: { noAudio: true },
    scene: [TavernScene],
    banner: false,
  }) as GoatPhaserGame;

  const ui = new UIController(game, sound);
  game.ui = ui;

  const bindWhenSceneReady = () => {
    const scene = game.scene.getScene('TavernScene') as TavernScene | null;
    if (scene && scene.scene && scene.scene.isActive() && scene.fighters) {
      ui.attachScene(scene);
      document.getElementById('boot-loader')?.classList.add('hidden');
      document.getElementById('title-screen')?.classList.remove('hidden');
      setupHooks(scene, ui);
      return;
    }
    requestAnimationFrame(bindWhenSceneReady);
  };
  requestAnimationFrame(bindWhenSceneReady);
}

window.addEventListener('error', (e) => {
  const loader = document.getElementById('boot-loader');
  if (loader && !window.__GAME_READY__) {
    loader.innerHTML = `<div>Не удалось открыть таверну</div><small>${String(e.message || e).slice(0, 220)}</small>`;
  }
});

void bootstrap().catch((err) => {
  const loader = document.getElementById('boot-loader');
  if (loader) {
    loader.innerHTML = `<div>Не удалось открыть таверну</div><small>${String(err?.message || err).slice(0, 220)}</small>`;
  }
});
