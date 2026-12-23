// DOM-оболочка, ввод (клавиатура, сенсор, геймпад через сцену), меню, HUD и сохранения.

import { CHARACTERS, WEAPONS, ZONES } from './config.js';
import { loadSave, writeSave } from './storage.js';
import { makePortraitDataURL } from './art.js';
import { SoundEngine } from './audio.js';

const $ = (id) => document.getElementById(id);

const ACTION_KEYS = {
  KeyJ: 'light', KeyZ: 'light',
  KeyK: 'heavy', KeyX: 'heavy',
  Space: 'jump',
  ShiftLeft: 'dash', ShiftRight: 'dash', KeyL: 'dash',
  KeyE: 'special', KeyC: 'special',
  KeyQ: 'drop',
};

const GAME_CODES = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  ...Object.keys(ACTION_KEYS), 'Escape', 'KeyP', 'KeyM',
]);

export class UIController {
  constructor(gameRef, sound) {
    this.game = gameRef;
    this.scene = null;
    this.sound = sound || new SoundEngine(false);
    this.save = loadSave();
    if (!sound) this.sound.muted = this.save.muted;

    this.screen = 'boot'; // title | playing | paused | end
    this.keysDown = new Set();
    this.presses = { light: 0, heavy: 0, jump: 0, dash: 0, special: 0, drop: 0 };
    this.joyX = 0; this.joyY = 0;
    this.joyPointerId = null;
    this.touchHolds = { light: 0, heavy: 0, dash: 0 };
    this.holdTimers = { light: 0 };
    this.touchVisible = false;
    this.modeOverride = this.save.touchMode;
    this.selectedChar = this.save.selectedChar;
    this.helpOpen = false;
    this.confirmResetUntil = 0;

    this.bannerTimer = null;
    this.toastTimer = null;
    this.hudAccum = 0;
    this.lastHud = {};
    this.ghostHp = 1;
    this.prevCombo = 0;

    this._buildCharCards();
    this._buildWavePips();
    this._bindButtons();
    this._bindKeyboard();
    this._bindTouch();
    this._bindResize();

    this.updateSoundLabels();
    this._syncDifficultyButtons();
  }

  attachScene(scene) {
    this.scene = scene;
    this.showTitle();
  }

  saveNow() { writeSave(this.save); }

  // ================= ПОСТРОЕНИЕ МЕНЮ =================
  _buildCharCards() {
    const wrap = $('char-cards');
    wrap.innerHTML = '';
    this.charCardEls = [];
    CHARACTERS.forEach((ch, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'char-card';
      btn.dataset.index = String(idx);
      const portrait = makePortraitDataURL(ch.style);
      btn.innerHTML = `
        <img src="${portrait}" alt="${ch.name}" />
        <div class="cc-name">${ch.name}</div>
        <div class="cc-role">${ch.role}</div>
        <div class="cc-bars">
          <div class="cc-bar-row"><span>Здор.</span><div class="cc-mini-track"><div class="cc-mini-fill" style="width:${Math.round(ch.stats.hp * 100)}%"></div></div></div>
          <div class="cc-bar-row"><span>Сила</span><div class="cc-mini-track"><div class="cc-mini-fill" style="width:${Math.round(ch.stats.pow * 100)}%"></div></div></div>
          <div class="cc-bar-row"><span>Ход</span><div class="cc-mini-track"><div class="cc-mini-fill" style="width:${Math.round(ch.stats.spd * 100)}%"></div></div></div>
        </div>`;
      btn.addEventListener('click', () => { this.sound.unlock(); this.sound.play('click'); this.selectCharacter(idx); });
      wrap.appendChild(btn);
      this.charCardEls.push(btn);
    });
    this.selectCharacter(this.selectedChar, false);
    this._updateBestLabels();
  }

  _buildWavePips() {
    const pips = $('wave-pips');
    pips.innerHTML = '';
    this.pipEls = [];
    for (let i = 0; i < ZONES.length; i++) {
      const s = document.createElement('span');
      s.className = 'wave-pip';
      pips.appendChild(s);
      this.pipEls.push(s);
    }
  }

  refreshWavePips(current, state) {
    if (!this.pipEls) return;
    this.pipEls.forEach((el, i) => {
      el.className = 'wave-pip';
      if (state === 'done' || i < current || (i === current && state === 'cleared')) el.classList.add('done');
      else if (i === current && (state === 'fight' || state === 'roam')) el.classList.add('active');
    });
  }

  selectCharacter(idx, save = true) {
    this.selectedChar = Math.max(0, Math.min(CHARACTERS.length - 1, idx));
    this.charCardEls.forEach((el, i) => el.classList.toggle('selected', i === this.selectedChar));
    const ch = CHARACTERS[this.selectedChar];
    $('char-special-note').innerHTML = `<b>Супер (E): ${ch.specialName}</b> — ${ch.specialDesc}`;
    if (save) { this.save.selectedChar = this.selectedChar; this.saveNow(); }
    // В аттракте на фоне показываем выбранного козла
    if (this.scene && this.scene.isAttract && this.scene.player && !this.scene.player.dead) {
      // Мягко не пересоздаём, просто портрет в HUD обновится на старте
    }
  }

  _syncDifficultyButtons() {
    document.querySelectorAll('#difficulty-group [data-diff]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.diff === this.save.difficulty);
    });
  }

  _updateBestLabels() {
    $('title-best').textContent = `Рекорд таверны: ${this.save.bestScore} · Макс. комбо: ${this.save.bestCombo} · Побед: ${this.save.wins}`;
    $('best-val').textContent = String(this.save.bestScore);
  }

  _bindButtons() {
    $('btn-start').addEventListener('click', () => this.startGame());
    $('btn-help-title').addEventListener('click', () => this.openHelp());
    $('btn-help-pause').addEventListener('click', () => this.openHelp());
    $('btn-help-hud').addEventListener('click', () => this.openHelp(true));
    $('btn-help-close').addEventListener('click', () => this.closeHelp());
    $('help-modal').addEventListener('click', (e) => { if (e.target.id === 'help-modal') this.closeHelp(); });

    $('btn-sound-title').addEventListener('click', () => this.toggleSound());
    $('btn-sound-hud').addEventListener('click', () => this.toggleSound());
    $('btn-sound-pause').addEventListener('click', () => this.toggleSound());
    $('btn-pause-hud').addEventListener('click', () => this.pauseGame());

    $('btn-resume').addEventListener('click', () => this.resumeGame());
    $('btn-restart-pause').addEventListener('click', () => this.startGame());
    $('btn-quit-pause').addEventListener('click', () => this.showTitle());
    $('btn-touch-pause').addEventListener('click', () => this.cycleTouchMode());
    $('btn-reset-save').addEventListener('click', () => this._handleResetSave());

    $('btn-retry').addEventListener('click', () => this.startGame());
    $('btn-revive').addEventListener('click', () => {
      if (!this.scene) return;
      this.sound.unlock();
      $('end-screen').classList.add('hidden');
      $('hud').classList.remove('hidden');
      this.screen = 'playing';
      this.clearPresses();
      this._applyTouchVisibility();
      this.scene.reviveOnCurrentZone();
      if (this.scene) this.scene.accum = 0;
    });
    $('btn-end-title').addEventListener('click', () => this.showTitle());

    document.querySelectorAll('#difficulty-group [data-diff]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.sound.unlock();
        this.sound.play('click');
        this.save.difficulty = btn.dataset.diff === 'hot' ? 'hot' : 'normal';
        this.saveNow();
        this._syncDifficultyButtons();
      });
    });

    // Глобальная разблокировка звука первым жестом
    const unlockOnce = () => this.sound.unlock();
    window.addEventListener('pointerdown', unlockOnce, { passive: true });
    window.addEventListener('keydown', unlockOnce, { passive: true });
  }

  _bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      const code = e.code;
      if (GAME_CODES.has(code) || (this.screen === 'title' && code === 'Space')) e.preventDefault();

      if (code === 'KeyM' && !e.repeat) { this.toggleSound(); return; }

      if (code === 'Escape' || code === 'KeyP') {
        if (e.repeat) return;
        if (this.helpOpen) { this.closeHelp(); return; }
        if (this.screen === 'playing') this.pauseGame();
        else if (this.screen === 'paused') this.resumeGame();
        return;
      }

      if (this.helpOpen) {
        if (code === 'Enter') this.closeHelp();
        return;
      }

      // На титуле: Space / Enter начинают драку, стрелки переключают бойца
      if (this.screen === 'title') {
        if (!e.repeat && (code === 'Space' || code === 'Enter')) {
          this.startGame();
          return;
        }
        if (!e.repeat && (code === 'ArrowLeft' || code === 'KeyA')) { this.selectCharacter((this.selectedChar + 2) % 3); return; }
        if (!e.repeat && (code === 'ArrowRight' || code === 'KeyD')) { this.selectCharacter((this.selectedChar + 1) % 3); return; }
      } else if (this.screen === 'end') {
        if (!e.repeat && (code === 'Enter' || code === 'Space')) { this.startGame(); return; }
      }

      if (!this.keysDown.has(code)) {
        const act = ACTION_KEYS[code];
        if (act && this.screen === 'playing') this.presses[act] += 1;
      }
      this.keysDown.add(code);
    });

    window.addEventListener('keyup', (e) => {
      this.keysDown.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keysDown.clear();
      this._resetJoystick();
      this._clearTouchButtonVisuals();
    });
  }

  _bindTouch() {
    const zone = $('joy-zone');
    const knob = $('joy-knob');
    const base = $('joy-base');

    const updateJoy = (clientX, clientY) => {
      const r = base.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const maxR = r.width * 0.36;
      let dx = clientX - cx, dy = clientY - cy;
      const d = Math.hypot(dx, dy);
      if (d > maxR) { dx = (dx / d) * maxR; dy = (dy / d) * maxR; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.joyX = Math.abs(dx / maxR) < 0.12 ? 0 : dx / maxR;
      this.joyY = Math.abs(dy / maxR) < 0.12 ? 0 : dy / maxR;
    };

    zone.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.sound.unlock();
      if (this.joyPointerId !== null) return;
      this.joyPointerId = e.pointerId;
      try { zone.setPointerCapture(e.pointerId); } catch {}
      updateJoy(e.clientX, e.clientY);
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.joyPointerId) return;
      e.preventDefault();
      updateJoy(e.clientX, e.clientY);
    });
    const endJoy = (e) => {
      if (e.pointerId !== this.joyPointerId) return;
      this._resetJoystick();
    };
    zone.addEventListener('pointerup', endJoy);
    zone.addEventListener('pointercancel', endJoy);
    zone.addEventListener('lostpointercapture', endJoy);

    // Кнопки действий
    this.tBtns = Array.from(document.querySelectorAll('.t-btn[data-act]'));
    this.tBtnActive = new Map();
    for (const btn of this.tBtns) {
      const act = btn.dataset.act;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.sound.unlock();
        this.tBtnActive.set(e.pointerId, { btn, act });
        try { btn.setPointerCapture(e.pointerId); } catch {}
        btn.classList.add('pressed');
        if (this.screen === 'playing') this.presses[act] += 1;
        if (act === 'light') this.holdTimers.light = 0;
      });
      const release = (e) => {
        const rec = this.tBtnActive.get(e.pointerId);
        if (!rec) return;
        this.tBtnActive.delete(e.pointerId);
        rec.btn.classList.remove('pressed');
      };
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('lostpointercapture', release);
      btn.addEventListener('contextmenu', (e) => e.preventDefault());
    }
  }

  _bindResize() {
    window.addEventListener('resize', () => this._applyTouchVisibility());
    window.addEventListener('orientationchange', () => setTimeout(() => this._applyTouchVisibility(), 80));
  }

  _resetJoystick() {
    this.joyPointerId = null;
    this.joyX = 0; this.joyY = 0;
    const knob = $('joy-knob');
    if (knob) knob.style.transform = 'translate(0px, 0px)';
  }

  _clearTouchButtonVisuals() {
    if (this.tBtns) this.tBtns.forEach((b) => b.classList.remove('pressed'));
    if (this.tBtnActive) this.tBtnActive.clear();
  }

  _shouldShowTouch() {
    if (this.modeOverride === 'on') return true;
    if (this.modeOverride === 'off') return false;
    const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    return Boolean(coarse || (navigator.maxTouchPoints || 0) > 0 || window.innerWidth < 760 && 'ontouchstart' in window);
  }

  _applyTouchVisibility() {
    const show = this.screen === 'playing' && this._shouldShowTouch();
    this.touchVisible = show;
    const portrait = window.innerHeight >= window.innerWidth * 0.95;
    document.body.classList.toggle('touch-ui', show);
    document.body.classList.toggle('portrait-mode', portrait);
    document.body.classList.toggle('landscape-mode', !portrait);
    $('touch-controls').classList.toggle('hidden', !show);
    // Обновить размер canvas Phaser под новую высоту сцены
    if (this.scene && this.scene.scale) {
      requestAnimationFrame(() => {
        try { this.scene.scale.refresh(); } catch {}
      });
    }
  }

  cycleTouchMode() {
    const order = ['auto', 'on', 'off'];
    this.modeOverride = order[(order.indexOf(this.modeOverride) + 1) % order.length];
    this.save.touchMode = this.modeOverride;
    this.saveNow();
    this._updatePauseLabels();
    this._applyTouchVisibility();
    if (this.modeOverride !== 'off' && this.screen !== 'playing') {
      // Вне игры панель скрыта, подпись честно показывает режим
    }
  }

  // ================= СНАПШОТЫ ВВОДА ДЛЯ СЦЕНЫ =================
  getInputSnapshot() {
    let mx = this.joyX, my = this.joyY;
    if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) mx -= 1;
    if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) mx += 1;
    if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) my -= 1;
    if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) my += 1;

    const mag = Math.hypot(mx, my);
    if (mag > 1) { mx /= mag; my /= mag; }

    return {
      moveX: mx, moveY: my,
      presses: {
        light: this.presses.light > 0,
        heavy: this.presses.heavy > 0,
        jump: this.presses.jump > 0,
        dash: this.presses.dash > 0,
        special: this.presses.special > 0,
        drop: this.presses.drop > 0,
      },
    };
  }

  getAxesOnly() {
    let mx = this.joyX, my = this.joyY;
    if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) mx -= 1;
    if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) mx += 1;
    if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) my -= 1;
    if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) my += 1;
    const mag = Math.hypot(mx, my);
    if (mag > 1) { mx /= mag; my /= mag; }
    return { moveX: mx, moveY: my };
  }

  clearPresses() {
    for (const k of Object.keys(this.presses)) this.presses[k] = 0;
  }

  // ================= ПЕРЕХОДЫ ЭКРАНОВ =================
  _hideAllScreens() {
    for (const id of ['title-screen', 'pause-screen', 'end-screen', 'help-modal']) $(id).classList.add('hidden');
    this.helpOpen = false;
  }

  showTitle() {
    this._hideAllScreens();
    this._clearTimers();
    this.screen = 'title';
    $('hud').classList.add('hidden');
    $('title-screen').classList.remove('hidden');
    this.selectCharacter(this.selectedChar, false);
    this._updateBestLabels();
    this._updateSoundButtons();
    this._applyTouchVisibility();
    this.sound.unlock();
    this.sound.setMode('menu');
    if (this.scene) {
      this.scene.accum = 0;
      this.scene.returnToTitle();
    }
  }

  startGame() {
    this.sound.unlock();
    this._hideAllScreens();
    this._clearTimers();
    this.clearPresses();
    this._resetJoystick();
    this._clearTouchButtonVisuals();
    this.screen = 'playing';
    $('hud').classList.remove('hidden');

    const ch = CHARACTERS[this.selectedChar];
    this.save.selectedChar = this.selectedChar;
    this.saveNow();

    $('hud-portrait').src = makePortraitDataURL(ch.style);
    $('hud-name').textContent = ch.name;
    $('boss-bar').classList.add('hidden');
    $('zone-label').textContent = 'Таверна «Козёл»';
    $('enemies-left').classList.add('hidden');
    this.ghostHp = 1;
    this.prevCombo = 0;
    this.lastHud = {};

    this._applyTouchVisibility();
    if (this.scene) {
      this.scene.startRun(this.selectedChar, this.save.difficulty);
      this.scene.accum = 0;
    }
  }

  pauseGame(fromBlur = false) {
    if (!this.scene || this.scene.mode !== 'playing') return;
    this.screen = 'paused';
    this.scene.mode = 'paused';
    this.scene.accum = 0;
    this.keysDown.clear();
    this.clearPresses();
    this._resetJoystick();
    this._clearTouchButtonVisuals();
    $('pause-screen').classList.remove('hidden');
    $('touch-controls').classList.add('hidden');
    this._updatePauseLabels();
    this.sound.setMode('pause');
  }

  resumeGame() {
    if (!this.scene || this.scene.mode !== 'paused') return;
    this._hideAllScreens();
    this.screen = 'playing';
    this.scene.mode = 'playing';
    this.scene.accum = 0;
    this.clearPresses();
    this._resetJoystick();
    this._applyTouchVisibility();
    this.sound.setMode(this.scene.bossRef ? 'boss' : 'combat');
  }

  openHelp(fromHUD = false) {
    this.sound.unlock();
    this.sound.play('click');
    this._helpResume = false;
    if (this.screen === 'playing' && this.scene && this.scene.mode === 'playing') {
      this.pauseGame();
      this._helpResume = true;
    }
    $('help-modal').classList.remove('hidden');
    this.helpOpen = true;
  }

  closeHelp() {
    $('help-modal').classList.add('hidden');
    this.helpOpen = false;
    this.clearPresses();
    if (this._helpResume && this.screen === 'paused') {
      this._helpResume = false;
      this.resumeGame();
    }
  }

  toggleSound() {
    this.sound.unlock();
    this.save.muted = !this.save.muted;
    this.sound.setMuted(this.save.muted);
    this.saveNow();
    this._updateSoundButtons();
  }

  _updateSoundButtons() {
    const muted = this.save.muted;
    $('btn-sound-title').textContent = `Звук: ${muted ? 'выкл' : 'вкл'}`;
    $('btn-sound-pause').textContent = `Звук: ${muted ? 'выкл' : 'вкл'}`;
    $('btn-sound-hud').textContent = muted ? '🔇' : '🔊';
  }
  updateSoundLabels() { this._updateSoundButtons(); }

  _updatePauseLabels() {
    const labels = { auto: 'авто', on: 'вкл', off: 'выкл' };
    $('btn-touch-pause').textContent = `Сенсорные: ${labels[this.modeOverride] || 'авто'}`;
  }

  _handleResetSave() {
    const now = performance.now();
    if (now > this.confirmResetUntil) {
      this.confirmResetUntil = now + 3200;
      $('btn-reset-save').textContent = 'Точно сбросить? Нажми ещё раз';
      setTimeout(() => { $('btn-reset-save').textContent = 'Сбросить рекорды и настройки'; }, 3300);
      return;
    }
    this.save = {
      version: 1, bestScore: 0, bestCombo: 0, wins: 0,
      selectedChar: 0, difficulty: 'normal', muted: this.save.muted,
      touchMode: 'auto',
    };
    this.modeOverride = 'auto';
    this.saveNow();
    this.selectCharacter(0, false);
    this._syncDifficultyButtons();
    this._updateBestLabels();
    $('btn-reset-save').textContent = 'Сброшено!';
    setTimeout(() => { $('btn-reset-save').textContent = 'Сбросить рекорды и настройки'; }, 1800);
  }

  // ================= БАННЕРЫ И HUD =================
  showZoneBanner(kicker, title, sub, seconds = 3) {
    clearTimeout(this.bannerTimer);
    const el = $('zone-banner');
    $('zone-kicker').textContent = kicker;
    $('zone-title').textContent = title;
    $('zone-sub').textContent = sub;
    el.classList.remove('hidden');
    // Перезапуск CSS-анимации
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = '';
    this.bannerTimer = setTimeout(() => el.classList.add('hidden'), seconds * 1000);
  }

  notify(text, seconds = 3) {
    clearTimeout(this.toastTimer);
    const el = $('toast');
    el.textContent = text;
    el.classList.remove('hidden');
    this.toastTimer = setTimeout(() => el.classList.add('hidden'), seconds * 1000);
  }

  showObjectiveHint(text) {
    const el = $('objective-hint');
    if (el.textContent !== text) el.textContent = text;
    el.classList.remove('hidden');
  }
  hideObjectiveHint() { $('objective-hint').classList.add('hidden'); }

  showBossBar(boss) {
    this.bossRef = boss;
    $('boss-bar').classList.remove('hidden');
    $('boss-name').textContent = boss.name;
  }
  hideBossBar() {
    this.bossRef = null;
    $('boss-bar').classList.add('hidden');
  }

  pulseHpDamage() {
    $('hp-fill').style.filter = 'brightness(1.8)';
    clearTimeout(this._hpFlashT);
    this._hpFlashT = setTimeout(() => { $('hp-fill').style.filter = ''; }, 110);
  }

  _clearTimers() {
    clearTimeout(this.bannerTimer);
    clearTimeout(this.toastTimer);
    $('zone-banner').classList.add('hidden');
    $('toast').classList.add('hidden');
  }

  syncHUD(scene, dtReal) {
    if (this.screen !== 'playing' && this.screen !== 'paused') return;
    this.hudAccum += dtReal;
    if (this.hudAccum < 0.03) return;
    this.hudAccum = 0;

    const p = scene.player;
    if (!p) return;
    const L = this.lastHud;
    const setW = (id, val) => {
      const pct = Math.max(0, Math.min(100, Math.round(val * 10) / 10));
      if (L[id] !== pct) { $(id).style.width = `${pct}%`; L[id] = pct; }
    };

    const hpPct = (p.hp / p.maxHp) * 100;
    if (hpPct > this.ghostHp * 100 || this.ghostHp < 0.05) this.ghostHp = hpPct / 100;
    else this.ghostHp += (hpPct / 100 - this.ghostHp) * 0.12;
    setW('hp-fill', hpPct);
    setW('hp-ghost', this.ghostHp * 100);
    const hpTxt = `${Math.max(0, Math.ceil(p.hp))}/${p.maxHp}`;
    if (L.hpTxt !== hpTxt) { $('hp-text').textContent = hpTxt; L.hpTxt = hpTxt; }
    setW('stamina-fill', p.stamina);
    setW('rage-fill', p.rage);
    const rageFull = p.rage >= 100;
    if (L.rageFull !== rageFull) {
      $('rage-box').classList.toggle('full', rageFull);
      $('touch-special').classList.toggle('ready', rageFull);
      L.rageFull = rageFull;
    }

    if (L.weapon !== p.weapon || L.weaponDur !== p.weaponDur) {
      L.weapon = p.weapon; L.weaponDur = p.weaponDur;
      if (p.weapon) {
        $('weapon-badge').classList.remove('hidden');
        $('weapon-name').textContent = WEAPONS[p.weapon]?.name || 'Оружие';
        $('weapon-dur').textContent = String(Math.max(1, p.weaponDur));
      } else {
        $('weapon-badge').classList.add('hidden');
      }
    }

    const score = Math.round(scene.score || 0);
    if (L.score !== score) { $('score-val').textContent = String(score); L.score = score; }
    const best = Math.max(this.save.bestScore, score);
    if (L.best !== best) { $('best-val').textContent = String(best); L.best = best; }

    const combo = scene.combo || 0;
    if (combo >= 2) {
      $('combo-box').classList.remove('hidden');
      if (L.combo !== combo) {
        $('combo-num').textContent = String(combo);
        const box = $('combo-box');
        box.classList.remove('pop'); void box.offsetWidth; box.classList.add('pop');
        L.combo = combo;
      }
    } else if (L.combo !== 0) {
      $('combo-box').classList.add('hidden');
      L.combo = 0;
    }

    // Зона и оставшиеся враги
    const z = scene.currentZone;
    const zoneText = z < 0 ? 'Таверна «Козёл»' : `${z + 1}/5 · ${ZONES[z].title}`;
    if (L.zoneText !== zoneText) { $('zone-label').textContent = zoneText; L.zoneText = zoneText; }

    let remaining = 0;
    if (scene.zoneState === 'fight') {
      for (const f of scene.fighters) if (!f.isPlayer && !f.dead) remaining++;
      for (const g of scene.spawnQueue || []) remaining += g.length;
    }
    if (L.remaining !== remaining || L.zs !== scene.zoneState) {
      L.remaining = remaining; L.zs = scene.zoneState;
      if (scene.zoneState === 'fight') {
        $('enemies-left').classList.remove('hidden');
        $('enemies-left').innerHTML = `Козлов осталось: <b>${remaining}</b>`;
      } else {
        $('enemies-left').classList.add('hidden');
      }
    }

    // Босс
    if (scene.bossRef && !scene.bossRef.dead) {
      $('boss-bar').classList.remove('hidden');
      setW('boss-fill', (scene.bossRef.hp / scene.bossRef.maxHp) * 100);
    } else if (!this._bossBarHidden) {
      $('boss-bar').classList.add('hidden');
    }
  }

  showEndScreen(won, stats, isRecord) {
    this.screen = 'end';
    this._hideAllScreens();
    $('zone-banner').classList.add('hidden');
    $('toast').classList.add('hidden');
    $('objective-hint').classList.add('hidden');
    $('end-screen').classList.remove('hidden');
    this._applyTouchVisibility();

    $('end-kicker').textContent = won ? `ТАВЕРНА ПОКОРЕНА · ${stats.difficulty.toUpperCase()}` : `ПАЛ В ЗОНЕ ${stats.zone} ИЗ ${stats.zonesTotal}`;
    $('end-title').textContent = won ? '«Козёл» — твой!' : 'Козла уронили!';
    const rb = $('end-rank');
    rb.textContent = won ? stats.rank : '✕';
    rb.classList.toggle('defeat', !won);

    const mins = Math.floor(stats.timeSec / 60), secs = String(stats.timeSec % 60).padStart(2, '0');
    const rows = [
      ['Итоговый счёт', String(stats.score)],
      ['Рекорд таверны', String(Math.max(stats.best, stats.score))],
      ['Максимальное комбо', `x${stats.maxCombo}`],
      ['Козлов уложено', String(stats.kills)],
      ['Время драки', `${mins}:${secs}`],
      ['Подъёмов после нокаута', String(stats.revives)],
    ];
    if (won) rows.unshift(['Ранг драки', stats.rank]);
    $('end-stats').innerHTML = rows.map(([k, v]) => `<div>${k}</div><b>${v}</b>`).join('');
    $('end-new-record').classList.toggle('hidden', !isRecord);
    $('btn-revive').classList.toggle('hidden', won);
    $('btn-retry').textContent = won ? 'Ещё кружку! (с начала)' : 'Начать забег заново';
    this._updateBestLabels();
  }
}
