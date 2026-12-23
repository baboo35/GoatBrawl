// Точка входа GoatBrawl — Phaser 4.3.0, чистые ES-модули, без сборщика.

import Phaser from 'phaser';
import { TavernScene } from './scene.js';
import { SoundEngine } from './audio.js';
import { UIController } from './ui.js';
import { loadSave } from './storage.js';

const save = loadSave();
const sound = new SoundEngine(save.muted);

function chooseRendererType() {
  const forced = new URLSearchParams(location.search).get('renderer');
  if (forced === 'canvas') return Phaser.CANVAS;
  if (forced === 'webgl') return Phaser.WEBGL;
  // На машинах без аппаратного GPU (SwiftShader / llvmpipe) программный WebGL
  // сотен спрайтов заметно медленнее аппаратно-ускоренного Canvas 2D.
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return Phaser.CANVAS;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const rname = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    const lose = gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
    if (/swiftshader|llvmpipe|software|basic render/i.test(rname)) return Phaser.CANVAS;
  } catch (_) { /* оставляем AUTO */ }
  return Phaser.AUTO;
}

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
  audio: { noAudio: true }, // Весь звук синтезирует наш SoundEngine на Web Audio
  scene: [TavernScene],
  banner: false,
});

const ui = new UIController(game, sound);
game.ui = ui;

// Сцена готова -> подключаем UI и показываем титульный экран поверх живого боя
function bindWhenSceneReady() {
  const scene = game.scene.getScene('TavernScene');
  if (scene && scene.scene && scene.scene.isActive() && scene.fighters) {
    ui.attachScene(scene);
    document.getElementById('boot-loader').classList.add('hidden');
    document.getElementById('title-screen').classList.remove('hidden');
    setupHooks(scene, ui);
    return;
  }
  requestAnimationFrame(bindWhenSceneReady);
}
requestAnimationFrame(bindWhenSceneReady);

function setupHooks(scene, ui) {
  window.__gameProbe = () => ({ ...scene.getProbe(), uiScreen: ui.screen });
  window.__goatDebug = {
    scene,
    ui,
    startGame: (charIdx = ui.selectedChar) => {
      if (typeof charIdx === 'number') ui.selectCharacter(charIdx);
      ui.startGame();
    },
    fillRage: (v = 100) => { if (scene.player) scene.player.rage = v; },
    hurtPlayer: (n = 999) => { if (scene.player) { const p = scene.player; p.iframe = 0; if (p.state === 'down' || p.state === 'getup' || p.state === 'launched') p.setState('idle', 0.2); p.takeDamage(n, { dirX: 1, kb: 200, heavy: true, breakArmor: true }); } },
    jumpToZone: (zIndex = 4) => {
      if (scene.mode !== 'playing') ui.startGame();
      // Убираем текущих врагов и переносим игрока на вход в нужную зону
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
        scene.player.vx = 0; scene.player.vy = 0; scene.player.vz = 0;
      }
    },
    damageBoss: (n = 300) => {
      if (scene.bossRef && !scene.bossRef.dead) { const b = scene.bossRef; b.iframe = 0; if (b.state === 'down' || b.state === 'getup') b.setState('idle', 0.2); b.takeDamage(n, { attacker: scene.player, dirX: 1, kb: 50, heavy: false, breakArmor: true, fromSpecial: n > 500 }); }
    },
    clearWave: () => {
      scene.spawnQueue = [];
      for (const f of scene.fighters) if (!f.isPlayer && !f.dead) f.die(1, {});
    },
    giveWeapon: (type = 'bottle') => { if (scene.player) scene.player.giveWeapon(type); },
    rendererInfo: () => {
      const gl = scene.game.renderer.gl;
      if (!gl) return { type: scene.game.renderer.type, gl: null };
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      return { type: scene.game.renderer.type, gl: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) };
    },
  };
}

// Скрываем бут-лоадер даже если что-то пошло не так — чтобы увидеть реальную ошибку
window.addEventListener('error', (e) => {
  const loader = document.getElementById('boot-loader');
  if (loader && !window.__GAME_READY__) {
    loader.innerHTML = `<div>Не удалось открыть таверну</div><small>${String(e.message || e).slice(0, 220)}</small>`;
  }
});
