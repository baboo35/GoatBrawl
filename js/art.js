// Процедурная графика персонажей и оружия: всё рисуется в Canvas 2D кодом в момент запуска.
// Никаких внешних картинок. Для каждой части тела дополнительно печётся белый силуэт для вспышки попадания.

import { STYLES, WEAPONS, FONT_SERIF } from './config.js';
import { createRng } from './rng.js';
import { generateWorldTextures } from './art-world.js';

const HEAD_CANVASES = Object.create(null);
const PORTRAIT_CACHE = Object.create(null);

export function addCanvasTex(scene, key, w, h, drawFn) {
  if (scene.textures.exists(key)) return scene.textures.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  drawFn(ctx, w, h, canvas);
  return scene.textures.addCanvas(key, canvas);
}

function makeFlashTex(scene, srcKey) {
  const flashKey = `${srcKey}_flash`;
  if (scene.textures.exists(flashKey)) return flashKey;
  const srcTex = scene.textures.get(srcKey);
  const srcCanvas = srcTex.getSourceImage();
  return addCanvasTex(scene, flashKey, srcCanvas.width, srcCanvas.height, (ctx, w, h) => {
    ctx.drawImage(srcCanvas, 0, 0);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = '#fff8e8';
    ctx.fillRect(0, 0, w, h);
  }) && flashKey;
}

function path(ctx, fill, stroke, lw, fn) {
  ctx.beginPath();
  fn(ctx);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 4; ctx.stroke(); }
}

function furGrain(ctx, x, y, w, h, color, seed, count = 28) {
  const rng = createRng(seed);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.6;
  ctx.globalAlpha = 0.45;
  for (let i = 0; i < count; i++) {
    const px = x + rng.next() * w;
    const py = y + rng.next() * h;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.quadraticCurveTo(px - 3, py + 5, px - 5, py + 10);
    ctx.stroke();
  }
  ctx.restore();
}

function woodGrain(ctx, x, y, w, h, dark, light, seed, vertical = false) {
  const rng = createRng(seed);
  ctx.save();
  for (let i = 0; i < Math.max(w, h) * 0.32; i++) {
    ctx.strokeStyle = rng.chance(0.65) ? dark : light;
    ctx.globalAlpha = 0.16 + rng.next() * 0.2;
    ctx.lineWidth = 0.8 + rng.next() * 1.8;
    ctx.beginPath();
    if (vertical) {
      const px = x + rng.next() * w;
      const py = y + rng.next() * h * 0.6;
      const len = 20 + rng.next() * 80;
      ctx.moveTo(px, py);
      ctx.bezierCurveTo(px + 3, py + len * 0.3, px - 3, py + len * 0.7, px + 1, py + len);
    } else {
      const px = x + rng.next() * w * 0.5;
      const py = y + rng.next() * h;
      const len = 30 + rng.next() * 110;
      ctx.moveTo(px, py);
      ctx.bezierCurveTo(px + len * 0.3, py + 2, px + len * 0.7, py - 2, px + len, py + 1);
    }
    ctx.stroke();
  }
  ctx.restore();
}

// ---------------- РОГА ----------------
function drawHorn(ctx, s, baseX, baseY, scaleMul, darkVariant = false) {
  const hs = s.hornScale * scaleMul;
  const ink = s.ink;
  const main = darkVariant ? s.hornDark : s.horn;
  const tip = s.hornTip;
  const len = 86 * hs;
  const spread = 52 * hs;

  ctx.save();
  // Серповидный рог с закруглённым сечением и сегментами
  ctx.beginPath();
  ctx.moveTo(baseX - 12 * hs, baseY + 8);
  ctx.bezierCurveTo(baseX - spread * 0.5, baseY - len * 0.95, baseX - len * 1.05, baseY - len * 1.1, baseX - spread - len * 0.35, baseY - len * 0.92);
  ctx.bezierCurveTo(baseX - len * 0.95, baseY - len * 0.62, baseX - spread * 0.35, baseY - len * 0.5, baseX + 14 * hs, baseY + 10);
  ctx.closePath();
  const grad = ctx.createLinearGradient(baseX, baseY, baseX - len, baseY - len);
  grad.addColorStop(0, main);
  grad.addColorStop(0.68, main);
  grad.addColorStop(1, tip);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 4.5;
  ctx.stroke();

  // Блик по внутренней кромке
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = 'rgba(255,246,214,0.55)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(baseX + 2, baseY + 4);
  ctx.bezierCurveTo(baseX - spread * 0.3, baseY - len * 0.78, baseX - len * 0.85, baseY - len * 0.94, baseX - spread - len * 0.3, baseY - len * 0.88);
  ctx.stroke();

  // Кольцевые бороздки рога
  ctx.strokeStyle = s.hornDark;
  ctx.globalAlpha = 0.8;
  ctx.lineWidth = 2.6;
  for (let i = 1; i <= 6; i++) {
    const t = i / 7;
    const rx = baseX - (spread * 0.4 + len * t * 0.95);
    const ry = baseY - (len * Math.sin(t * 2.3) * 0.72 + t * 12);
    ctx.beginPath();
    ctx.moveTo(rx - 7, ry - 4);
    ctx.quadraticCurveTo(rx + 4, ry + 7, rx + 12, ry + 10);
    ctx.stroke();
  }
  ctx.restore();
  ctx.restore();
}

// ---------------- ГОЛОВА (профиль вправо) ----------------
// Холст 200x184, шея-якорь (78, 148)
function drawHeadCanvas(ctx, s) {
  const ink = s.ink;

  // Задний рог (темнее)
  drawHorn(ctx, s, 68, 66, 0.92, true);

  // Заднее ухо
  path(ctx, s.furDark, ink, 4, (c) => {
    c.moveTo(56, 92);
    c.bezierCurveTo(26, 74, 12, 80, 14, 96);
    c.bezierCurveTo(20, 110, 42, 108, 58, 104);
    c.closePath();
  });
  path(ctx, '#b97d6a', null, 0, (c) => {
    c.moveTo(48, 94); c.quadraticCurveTo(28, 85, 22, 94); c.quadraticCurveTo(30, 101, 48, 99);
  });

  // Шея с клочковатой шерстью
  path(ctx, s.fur, ink, 5, (c) => {
    c.moveTo(52, 106);
    c.lineTo(42, 124); c.lineTo(48, 130); c.lineTo(39, 140); c.lineTo(48, 146);
    c.lineTo(44, 160); c.lineTo(62, 162); c.lineTo(70, 154); c.lineTo(84, 162);
    c.lineTo(98, 146); c.lineTo(106, 118); c.closePath();
  });
  furGrain(ctx, 46, 112, 46, 44, s.furDark, 41, 18);

  // Борода (задняя прядь)
  path(ctx, s.furDark, ink, 4, (c) => {
    c.moveTo(100, 132);
    c.lineTo(98 - 12 * s.beardSize, 164 * 0.5 + 76 * s.beardSize);
    c.lineTo(112, 166 + 14 * s.beardSize);
    c.lineTo(120, 134); c.closePath();
  });

  // Череп + длинная козлиная морда
  path(ctx, s.fur, ink, 5, (c) => {
    c.moveTo(56, 84);
    c.bezierCurveTo(54, 56, 82, 46, 106, 54);
    c.bezierCurveTo(120, 62, 126, 78, 144, 88);
    c.bezierCurveTo(158, 95, 166, 106, 164, 120);
    c.bezierCurveTo(162, 132, 150, 138, 134, 138);
    c.lineTo(110, 140);
    c.bezierCurveTo(92, 144, 72, 136, 64, 122);
    c.closePath();
  });

  // Светлая морда и нос
  path(ctx, s.muzzle, null, 0, (c) => {
    c.moveTo(114, 80);
    c.quadraticCurveTo(140, 90, 157, 104);
    c.quadraticCurveTo(162, 116, 155, 126);
    c.quadraticCurveTo(136, 128, 118, 120);
    c.quadraticCurveTo(110, 100, 114, 80);
  });
  path(ctx, s.furLight, null, 0, (c) => {
    c.moveTo(72, 64); c.quadraticCurveTo(98, 54, 112, 68); c.quadraticCurveTo(92, 74, 74, 80); c.closePath();
  });
  // Тёмный нос и ноздря
  path(ctx, ink, null, 0, (c) => {
    c.moveTo(151, 102); c.quadraticCurveTo(165, 106, 164, 118); c.quadraticCurveTo(154, 118, 148, 111); c.closePath();
  });
  ctx.fillStyle = '#f6e6c8';
  ctx.beginPath(); ctx.ellipse(158, 110, 3.2, 1.8, -0.3, 0, Math.PI * 2); ctx.fill();

  // Ухмылка / оскал
  ctx.strokeStyle = ink; ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.moveTo(116, 126); ctx.quadraticCurveTo(136, 133, 154, 124); ctx.stroke();
  path(ctx, '#fff8ea', ink, 2, (c) => {
    c.moveTo(131, 130); c.lineTo(138, 131); c.lineTo(137, 138); c.lineTo(130, 137); c.closePath();
  });
  if (s.noseRing) {
    ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 3.6;
    ctx.beginPath(); ctx.arc(148, 124, 7.5, 0.2, Math.PI * 1.65); ctx.stroke();
    ctx.strokeStyle = ink; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(148, 124, 7.5, 0.2, Math.PI * 1.65); ctx.stroke();
  }

  // Передняя борода — заострённый клин
  path(ctx, s.beard, ink, 4, (c) => {
    c.moveTo(96, 134);
    c.quadraticCurveTo(98, 156, 88 - 8 * s.beardSize, 174 * 0.45 + 88 * s.beardSize);
    c.lineTo(102, 168 + 12 * s.beardSize);
    c.lineTo(108, 178 * 0.45 + 92 * s.beardSize);
    c.quadraticCurveTo(118, 154, 118, 134);
    c.closePath();
  });
  ctx.strokeStyle = s.furDark; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(105, 142); ctx.lineTo(101, 166); ctx.moveTo(110, 144); ctx.lineTo(107, 170); ctx.stroke();

  // Глаз с горизонтальным прямоугольным зрачком козла!
  path(ctx, '#fff6dc', ink, 3.4, (c) => {
    c.moveTo(92, 88); c.quadraticCurveTo(106, 76, 120, 88); c.quadraticCurveTo(107, 99, 92, 88);
  });
  ctx.fillStyle = '#d89a32';
  ctx.beginPath(); ctx.ellipse(107, 88, 7.5, 6.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#17100b';
  ctx.beginPath(); ctx.roundRect(99, 85.5, 15, 5.5, 2); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(111, 84, 2.2, 0, Math.PI * 2); ctx.fill();
  if (s.drunkBlush) {
    ctx.fillStyle = 'rgba(210,70,60,0.38)';
    ctx.beginPath(); ctx.ellipse(106, 104, 13, 7, 0, 0, Math.PI * 2); ctx.fill();
    // Полуприкрытое пьяное веко
    path(ctx, s.furDark, ink, 2.5, (c) => { c.moveTo(90, 85); c.quadraticCurveTo(106, 88, 122, 89); c.lineTo(120, 81); c.lineTo(92, 78); c.closePath(); });
  }
  // Гневная бровь
  path(ctx, s.furDark, ink, 3, (c) => {
    c.moveTo(87, 79); c.quadraticCurveTo(104, 80, 123, 88); c.lineTo(122, 80); c.quadraticCurveTo(104, 72, 88, 71); c.closePath();
  });

  if (s.eyePatch) {
    ctx.strokeStyle = ink; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(64, 68); ctx.lineTo(122, 92); ctx.stroke();
    path(ctx, '#1f1410', ink, 2, (c) => c.arc(106, 88, 11, 0, Math.PI * 2));
  }

  // Переднее ухо + серьга
  path(ctx, s.fur, ink, 4, (c) => {
    c.moveTo(68, 94); c.quadraticCurveTo(42, 94, 36, 110); c.quadraticCurveTo(54, 118, 72, 104); c.closePath();
  });
  if (s.earring) {
    ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(48, 114, 6, 0, Math.PI * 2); ctx.stroke();
  }

  // Передний рог — самый выразительный силуэт
  drawHorn(ctx, s, 84, 60, 1.0, false);

  // Головные уборы
  if (s.hat === 'bandana') {
    path(ctx, s.hatColor, ink, 4, (c) => {
      c.moveTo(52, 72); c.quadraticCurveTo(86, 52, 124, 68); c.lineTo(124, 57); c.quadraticCurveTo(86, 38, 48, 58); c.closePath();
    });
    path(ctx, s.hatColor, ink, 3.5, (c) => {
      c.moveTo(52, 62); c.lineTo(28, 50); c.lineTo(34, 70); c.lineTo(24, 82); c.lineTo(52, 74); c.closePath();
    });
    ctx.fillStyle = s.accent;
    ctx.beginPath(); ctx.arc(50, 64, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  } else if (s.hat === 'scarf') {
    path(ctx, s.hatColor, ink, 4, (c) => {
      c.moveTo(44, 126); c.quadraticCurveTo(74, 142, 112, 134); c.lineTo(110, 150); c.quadraticCurveTo(74, 158, 42, 144); c.closePath();
    });
    path(ctx, s.hatColor, ink, 3.5, (c) => { c.moveTo(60, 144); c.lineTo(44, 172); c.lineTo(64, 166); c.lineTo(72, 146); c.closePath(); });
    // Лента в роге
    path(ctx, s.hatColor, ink, 3, (c) => { c.moveTo(86, 58); c.lineTo(66, 48); c.lineTo(74, 64); c.lineTo(68, 76); c.lineTo(90, 66); c.closePath(); });
  } else if (s.hat === 'cap') {
    path(ctx, s.hatColor, ink, 4, (c) => {
      c.moveTo(48, 68); c.quadraticCurveTo(56, 34, 96, 36); c.quadraticCurveTo(122, 38, 124, 62); c.quadraticCurveTo(86, 56, 48, 68); c.closePath();
    });
    path(ctx, s.clothDark, ink, 3, (c) => { c.moveTo(90, 56); c.lineTo(132, 60); c.quadraticCurveTo(126, 70, 92, 66); c.closePath(); });
  } else if (s.hat === 'chef') {
    // Поварской колпак
    path(ctx, '#f7f3e8', ink, 4.5, (c) => {
      c.moveTo(56, 62); c.lineTo(56, 42);
      c.bezierCurveTo(38, 36, 44, 14, 62, 16);
      c.bezierCurveTo(68, 2, 100, 2, 106, 14);
      c.bezierCurveTo(126, 10, 132, 34, 116, 42);
      c.lineTo(118, 62); c.closePath();
    });
    path(ctx, '#ffffff', null, 0, (c) => { c.roundRect(60, 36, 54, 22, 5); c.fill(); });
    ctx.strokeStyle = ink; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(56, 48); ctx.lineTo(118, 48); ctx.stroke();
    ctx.strokeStyle = '#cfc5b0'; ctx.lineWidth = 2;
    [72, 86, 100].forEach((x) => { ctx.beginPath(); ctx.moveTo(x, 22); ctx.lineTo(x, 42); ctx.stroke(); });
  } else if (s.hat === 'crown') {
    path(ctx, '#f2c14e', ink, 4.5, (c) => {
      c.moveTo(54, 60); c.lineTo(46, 24); c.lineTo(68, 38); c.lineTo(80, 14); c.lineTo(94, 38); c.lineTo(116, 24); c.lineTo(110, 62); c.closePath();
    });
    ['#d9382c', '#3e8e87', '#d9382c'].forEach((col, i) => {
      ctx.fillStyle = col; ctx.strokeStyle = ink; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(68 + i * 16, 50, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    });
  } else if (s.hat === 'spikes') {
    // Шипованный ошейник/ремень на груди рисуется на торсе
  }
}

// ---------------- ТОРС (140x132, пояс/якорь бёдер (70,112)) ----------------
function drawTorsoCanvas(ctx, s, seed) {
  const ink = s.ink;
  const wMul = s.muscle;

  // Основное брюхо/грудь
  path(ctx, s.fur, ink, 5, (c) => {
    const hw = 38 * wMul;
    c.moveTo(70 - hw * 0.82, 28);
    c.bezierCurveTo(70 - hw * 1.22, 54, 70 - hw * 1.18, 92, 70 - hw * 0.88, 114);
    c.quadraticCurveTo(70, 124, 70 + hw * 0.88, 114);
    c.bezierCurveTo(70 + hw * 1.2, 92, 70 + hw * 1.16, 52, 70 + hw * 0.82, 28);
    c.quadraticCurveTo(70, 18, 70 - hw * 0.82, 28);
    c.closePath();
  });

  // Светлое брюхо
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(70, 78, 28 * wMul, 34, 0, 0, Math.PI * 2);
  ctx.fillStyle = s.furLight;
  ctx.globalAlpha = 0.65;
  ctx.fill();
  ctx.restore();
  furGrain(ctx, 44, 34, 52, 78, s.furDark, seed, 26);

  const drawBelt = (y = 104) => {
    path(ctx, '#3a2317', ink, 3.5, (c) => c.roundRect(70 - 39 * wMul, y - 8, 78 * wMul, 15, 4));
    path(ctx, '#e7b44c', ink, 3, (c) => c.roundRect(60, y - 10, 20, 19, 3));
    ctx.fillStyle = '#3a2317';
    ctx.fillRect(66, y - 4, 8, 8);
  };

  if (s.outfit === 'vest') {
    // Рубашка под жилетом по бокам и открытый жилет
    path(ctx, s.cloth, ink, 4, (c) => {
      c.moveTo(36, 30); c.quadraticCurveTo(46, 24, 58, 28); c.lineTo(56, 104); c.lineTo(32, 106); c.closePath();
      c.moveTo(104, 30); c.quadraticCurveTo(94, 24, 82, 28); c.lineTo(84, 104); c.lineTo(108, 106); c.closePath();
    });
    path(ctx, s.clothDark, null, 0, (c) => { c.roundRect(32, 84, 22, 18, 3); c.roundRect(86, 84, 22, 18, 3); c.fill(); });
    ctx.strokeStyle = s.accent; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(55, 32); ctx.lineTo(54, 102); ctx.moveTo(85, 32); ctx.lineTo(86, 102); ctx.stroke();
    // Подтяжка/шнуровка на животе
    ctx.strokeStyle = s.clothDark; ctx.lineWidth = 2.5;
    for (let y = 48; y < 98; y += 11) {
      ctx.beginPath(); ctx.moveTo(62, y); ctx.lineTo(78, y + 6); ctx.moveTo(78, y); ctx.lineTo(62, y + 6); ctx.stroke();
    }
    drawBelt(108);
  } else if (s.outfit === 'shirt') {
    path(ctx, s.cloth, ink, 4.5, (c) => {
      c.moveTo(40, 28); c.quadraticCurveTo(70, 16, 100, 28);
      c.bezierCurveTo(112, 56, 112, 90, 106, 108);
      c.quadraticCurveTo(70, 116, 34, 108);
      c.bezierCurveTo(28, 88, 28, 56, 40, 28); c.closePath();
    });
    path(ctx, s.clothDark, null, 0, (c) => { c.moveTo(30, 76); c.quadraticCurveTo(70, 88, 110, 76); c.lineTo(108, 108); c.lineTo(32, 108); c.closePath(); });
    // Ворот-глубокий вырез с шерстью
    path(ctx, s.furLight, ink, 3.5, (c) => { c.moveTo(58, 26); c.lineTo(72, 52); c.lineTo(84, 26); c.quadraticCurveTo(70, 20, 58, 26); });
    ctx.fillStyle = s.accent; ctx.strokeStyle = ink; ctx.lineWidth = 2;
    [58, 72, 86].forEach((y) => { ctx.beginPath(); ctx.arc(72, y, 3.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); });
    drawBelt(106);
  } else if (s.outfit === 'apron') {
    // Поварской китель + фартук + красный платок
    path(ctx, '#f2ede2', ink, 4.5, (c) => {
      c.moveTo(38, 28); c.quadraticCurveTo(70, 18, 102, 28); c.lineTo(110, 112); c.lineTo(30, 112); c.closePath();
    });
    ctx.strokeStyle = '#c7beab'; ctx.lineWidth = 2.5;
    for (let y = 44; y < 100; y += 12) { ctx.beginPath(); ctx.moveTo(52, y); ctx.lineTo(88, y); ctx.stroke(); }
    ctx.fillStyle = '#5a4d3d';
    [42, 56, 70, 84].forEach((y) => { ctx.beginPath(); ctx.arc(64, y, 2.5, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(80, y, 2.5, 0, Math.PI * 2); ctx.fill(); });
    path(ctx, '#b93428', ink, 3.5, (c) => { c.moveTo(52, 24); c.lineTo(88, 24); c.lineTo(70, 46); c.closePath(); });
    // Карман фартука
    path(ctx, '#dfd6c3', ink, 2.5, (c) => c.roundRect(52, 78, 36, 24, 4));
  } else if (s.outfit === 'coat') {
    // Бархатный сюртук барона с золотым галуном и меховым воротом
    path(ctx, s.cloth, ink, 5, (c) => {
      c.moveTo(36, 26); c.quadraticCurveTo(70, 14, 104, 26); c.lineTo(114, 120); c.lineTo(78, 120); c.lineTo(70, 68); c.lineTo(62, 120); c.lineTo(26, 120); c.closePath();
    });
    path(ctx, s.clothDark, null, 0, (c) => { c.moveTo(70, 68); c.lineTo(114, 120); c.lineTo(92, 120); c.closePath(); });
    // Бархатные лацканы
    path(ctx, '#e7b44c', ink, 3, (c) => {
      c.moveTo(52, 24); c.lineTo(70, 62); c.lineTo(56, 72); c.lineTo(44, 32); c.closePath();
      c.moveTo(88, 24); c.lineTo(70, 62); c.lineTo(84, 72); c.lineTo(96, 32); c.closePath();
    });
    // Эполеты
    [32, 92].forEach((x) => {
      path(ctx, '#f2c14e', ink, 3, (c) => c.roundRect(x, 24, 18, 10, 4));
    });
    ctx.fillStyle = s.furLight;
    ctx.beginPath(); ctx.ellipse(70, 28, 22, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = ink; ctx.lineWidth = 3; ctx.stroke();
    drawBelt(106);
  } else {
    // bare — шерсть + кожаный ремень-слинг с заклёпками
    path(ctx, '#4a2c1a', ink, 4, (c) => {
      c.moveTo(42, 26); c.lineTo(58, 22); c.lineTo(96, 108); c.lineTo(80, 112); c.closePath();
    });
    ctx.fillStyle = '#d6a34b';
    for (let i = 0; i < 5; i++) {
      ctx.beginPath(); ctx.arc(50 + i * 8.5, 34 + i * 16, 3.2, 0, Math.PI * 2); ctx.fill();
    }
    drawBelt(108);
    if (s.hat === 'spikes') {
      // Шипованный наплечник на дальнем плече
      path(ctx, '#3b2a22', ink, 4, (c) => c.roundRect(24, 24, 34, 20, 8));
      ctx.fillStyle = '#d9c7a7'; ctx.strokeStyle = ink; ctx.lineWidth = 2.5;
      [30, 40, 50].forEach((x) => {
        ctx.beginPath(); ctx.moveTo(x - 5, 28); ctx.lineTo(x, 12); ctx.lineTo(x + 5, 28); ctx.closePath(); ctx.fill(); ctx.stroke();
      });
    }
  }

  // Блик по левому плечу
  ctx.strokeStyle = 'rgba(255,240,205,0.35)'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(40, 36); ctx.quadraticCurveTo(34, 64, 36, 88); ctx.stroke();
}

// ---------------- КОНЕЧНОСТИ ----------------
// Нога 72x96, бедро-якорь (36,10), копыто внизу (~78)
function drawLegCanvas(ctx, s) {
  const ink = s.ink;
  // Шерстяное бедро -> скакательный сустав -> путовица
  path(ctx, s.fur, ink, 4.5, (c) => {
    c.moveTo(20, 10);
    c.bezierCurveTo(12, 30, 16, 48, 26, 58);
    c.lineTo(22, 78); c.lineTo(48, 78); c.lineTo(46, 58);
    c.bezierCurveTo(58, 44, 58, 24, 52, 10);
    c.closePath();
  });
  path(ctx, s.furDark, null, 0, (c) => {
    c.moveTo(20, 30); c.quadraticCurveTo(28, 52, 24, 74); c.lineTo(34, 74); c.lineTo(38, 34); c.closePath();
  });
  // Пушистые «штанишки» козла
  path(ctx, s.furLight, null, 0, (c) => {
    c.moveTo(18, 36); c.lineTo(12, 46); c.lineTo(22, 48); c.lineTo(18, 56); c.lineTo(30, 54); c.lineTo(30, 36); c.closePath();
  });
  // Копыто — раздвоенное!
  path(ctx, s.hoof, ink, 4, (c) => {
    c.moveTo(22, 74); c.lineTo(50, 74); c.lineTo(55, 88); c.quadraticCurveTo(36, 93, 17, 89); c.closePath();
  });
  ctx.strokeStyle = '#140d09'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(37, 78); ctx.lineTo(36, 90); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,235,200,0.25)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(26, 77); ctx.lineTo(22, 86); ctx.stroke();
}

// Рука 56x96, плечо-якорь (28,12), кисть-копыто ~ (28,72)
function drawArmCanvas(ctx, s) {
  const ink = s.ink;
  // Короткий рукав для одетых
  if (s.outfit === 'shirt' || s.outfit === 'apron') {
    path(ctx, s.cloth, ink, 4, (c) => c.roundRect(11, 6, 34, 28, 9));
  } else {
    path(ctx, s.fur, ink, 4, (c) => c.roundRect(12, 8, 32, 26, 10));
  }
  // Предплечье
  path(ctx, s.fur, ink, 4.5, (c) => {
    c.moveTo(17, 26); c.bezierCurveTo(14, 46, 17, 60, 19, 72); c.lineTo(38, 72); c.bezierCurveTo(42, 54, 42, 40, 39, 26); c.closePath();
  });
  path(ctx, s.furDark, null, 0, (c) => { c.moveTo(30, 28); c.lineTo(39, 28); c.quadraticCurveTo(40, 54, 34, 70); c.lineTo(29, 70); c.closePath(); });
  // Запястье/браслет у бойцов
  if (s.outfit === 'bare' || s.outfit === 'coat') {
    path(ctx, '#3b2417', ink, 3, (c) => c.roundRect(17, 62, 23, 10, 3));
  }
  // Копыто-кисть
  path(ctx, s.hoof, ink, 4, (c) => {
    c.moveTo(18, 69); c.lineTo(39, 69); c.quadraticCurveTo(44, 84, 31, 87); c.quadraticCurveTo(15, 86, 18, 69); c.closePath();
  });
  ctx.strokeStyle = '#140d09'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(29, 76); ctx.lineTo(29, 86); ctx.stroke();
}

// ---------------- ОРУЖИЕ ----------------
function drawWeapons(scene) {
  addCanvasTex(scene, 'wpn-bottle', 56, 112, (ctx) => {
    const ink = '#24140e';
    path(ctx, '#2f6d43', ink, 4, (c) => {
      c.moveTo(23, 8); c.lineTo(33, 8); c.lineTo(33, 34);
      c.bezierCurveTo(45, 44, 46, 56, 46, 96); c.quadraticCurveTo(28, 104, 10, 96);
      c.quadraticCurveTo(10, 56, 23, 34); c.closePath();
    });
    ctx.fillStyle = '#1e4c2d';
    ctx.fillRect(14, 62, 30, 32);
    ctx.fillStyle = 'rgba(180,255,200,0.5)';
    ctx.beginPath(); ctx.roundRect(17, 38, 6, 52, 3); ctx.fill();
    path(ctx, '#f2dfb5', ink, 2.5, (c) => c.roundRect(12, 56, 32, 24, 3));
    ctx.fillStyle = '#b93428'; ctx.font = 'bold 11px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('КОЗЁЛ', 28, 72);
    path(ctx, '#b06b28', ink, 3, (c) => c.roundRect(22, 3, 12, 9, 2));
  });

  addCanvasTex(scene, 'wpn-mug', 86, 92, (ctx) => {
    const ink = '#24140e';
    // Ручка
    path(ctx, '#9a622c', ink, 5, (c) => { c.arc(62, 52, 17, -Math.PI * 0.55, Math.PI * 0.55); c.arc(62, 52, 9, Math.PI * 0.55, -Math.PI * 0.55, true); c.closePath(); });
    path(ctx, '#b97c3c', ink, 4.5, (c) => { c.moveTo(16, 24); c.lineTo(64, 24); c.lineTo(60, 82); c.quadraticCurveTo(40, 88, 20, 82); c.closePath(); });
    ctx.strokeStyle = '#7a4b1f'; ctx.lineWidth = 3;
    [28, 40, 52].forEach((x) => { ctx.beginPath(); ctx.moveTo(x, 26); ctx.lineTo(x, 80); ctx.stroke(); });
    // Обручи
    ctx.fillStyle = '#d4a24a'; ctx.strokeStyle = ink; ctx.lineWidth = 3;
    ctx.fillRect(17, 34, 46, 8); ctx.strokeRect(17, 34, 46, 8);
    ctx.fillRect(19, 68, 42, 8); ctx.strokeRect(19, 68, 42, 8);
    // Эль и густая пена
    ctx.fillStyle = '#e8922a';
    ctx.beginPath(); ctx.ellipse(40, 25, 23, 6, 0, 0, Math.PI * 2); ctx.fill();
    path(ctx, '#fff8ea', ink, 3.5, (c) => {
      c.moveTo(14, 26); c.bezierCurveTo(8, 14, 22, 6, 30, 10); c.bezierCurveTo(38, 0, 54, 4, 56, 12); c.bezierCurveTo(70, 10, 72, 26, 60, 28);
      c.lineTo(58, 38); c.quadraticCurveTo(50, 40, 50, 28); c.lineTo(22, 30); c.quadraticCurveTo(16, 34, 14, 26); c.closePath();
    });
  });

  addCanvasTex(scene, 'wpn-stool', 128, 92, (ctx) => {
    const ink = '#24140e';
    // Рисуем табурет боком как дубину, в которую удобно вцепиться
    ctx.save();
    ctx.translate(64, 46); ctx.rotate(-0.35);
    // Ножки
    [[-34, -8, -46, 36], [-8, -6, -12, 38], [28, -8, 40, 36]].forEach(([x1, y1, x2, y2]) => {
      ctx.strokeStyle = ink; ctx.lineWidth = 15; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.strokeStyle = '#9c6331'; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    });
    path(ctx, '#b87a3c', ink, 4.5, (c) => c.roundRect(-52, -22, 104, 22, 8));
    path(ctx, '#d49a58', null, 0, (c) => c.roundRect(-46, -19, 90, 7, 3));
    ctx.restore();
  });

  addCanvasTex(scene, 'wpn-broom', 46, 176, (ctx) => {
    const ink = '#24140e';
    path(ctx, '#9e6a35', ink, 4, (c) => c.roundRect(18, 4, 10, 126, 4));
    ctx.fillStyle = 'rgba(255,230,180,0.35)'; ctx.fillRect(20, 8, 3, 116);
    // Метла из соломы
    path(ctx, '#d9b45b', ink, 4.5, (c) => {
      c.moveTo(14, 120); c.lineTo(32, 120); c.quadraticCurveTo(44, 146, 44, 168); c.quadraticCurveTo(23, 176, 2, 168); c.quadraticCurveTo(2, 146, 14, 120); c.closePath();
    });
    ctx.strokeStyle = '#9e7c2f'; ctx.lineWidth = 2;
    [10, 17, 23, 29, 36].forEach((x) => { ctx.beginPath(); ctx.moveTo(x, 130); ctx.lineTo(x + (x - 23) * 0.3, 168); ctx.stroke(); });
    path(ctx, '#b93628', ink, 3, (c) => c.roundRect(11, 118, 24, 10, 3));
  });

  addCanvasTex(scene, 'wpn-cleaver', 104, 78, (ctx) => {
    const ink = '#24140e';
    // Тесак горизонтально: рукоять слева, лезвие вправо
    path(ctx, '#6b3e20', ink, 4.5, (c) => c.roundRect(6, 34, 32, 13, 5));
    ctx.fillStyle = '#d8a244'; ctx.beginPath(); ctx.arc(14, 40.5, 2.4, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(26, 40.5, 2.4, 0, Math.PI * 2); ctx.fill();
    path(ctx, '#cfd8de', ink, 4.5, (c) => { c.moveTo(34, 26); c.lineTo(92, 22); c.quadraticCurveTo(99, 40, 92, 58); c.lineTo(34, 50); c.closePath(); });
    path(ctx, '#f5fbff', null, 0, (c) => { c.moveTo(40, 30); c.lineTo(88, 27); c.lineTo(88, 35); c.lineTo(40, 38); c.closePath(); });
    ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(82, 33, 3.2, 0, Math.PI * 2); ctx.fill();
  });

  addCanvasTex(scene, 'wpn-rollingpin', 118, 44, (ctx) => {
    const ink = '#24140e';
    path(ctx, '#8e572b', ink, 4, (c) => { c.roundRect(2, 16, 20, 12, 5); c.roundRect(96, 16, 20, 12, 5); });
    path(ctx, '#d5a064', ink, 4.5, (c) => c.roundRect(18, 8, 82, 28, 11));
    ctx.fillStyle = 'rgba(255,238,200,0.45)'; ctx.fillRect(26, 12, 64, 6);
  });
}

export function makePortraitDataURL(styleKey) {
  if (PORTRAIT_CACHE[styleKey]) return PORTRAIT_CACHE[styleKey];
  if (!HEAD_CANVASES[styleKey]) {
    const hc = document.createElement('canvas');
    hc.width = 200; hc.height = 184;
    const hctx = hc.getContext('2d');
    hctx.lineJoin = 'round'; hctx.lineCap = 'round';
    drawHeadCanvas(hctx, STYLES[styleKey] || STYLES.kuzma);
    HEAD_CANVASES[styleKey] = hc;
  }
  const head = HEAD_CANVASES[styleKey];
  const cv = document.createElement('canvas');
  cv.width = 160; cv.height = 160;
  const ctx = cv.getContext('2d');
  const g = ctx.createRadialGradient(80, 72, 12, 80, 80, 90);
  g.addColorStop(0, '#8a4d26'); g.addColorStop(1, '#2a140a');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 160, 160);
  // Декоративные лучи за рогами
  ctx.save(); ctx.translate(80, 80); ctx.strokeStyle = 'rgba(240,184,76,0.16)'; ctx.lineWidth = 6;
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 38, Math.sin(a) * 38); ctx.lineTo(Math.cos(a) * 80, Math.sin(a) * 80); ctx.stroke(); }
  ctx.restore();
  if (head) {
    // Фокус на морде и рогах: вырезаем область головы
    ctx.drawImage(head, 6, 0, 166, 172, 4, -4, 156, 164);
  }
  PORTRAIT_CACHE[styleKey] = cv.toDataURL('image/png');
  return PORTRAIT_CACHE[styleKey];
}

export function generateCharacterAndWeaponTextures(scene) {
  for (const [key, s] of Object.entries(STYLES)) {
    const torsoKey = `torso_${key}`;
    const headKey = `head_${key}`;
    const legKey = `leg_${key}`;
    const armKey = `arm_${key}`;

    if (!scene.textures.exists(torsoKey)) {
      addCanvasTex(scene, torsoKey, 140, 132, (ctx) => drawTorsoCanvas(ctx, s, key.length * 977 + 13));
      makeFlashTex(scene, torsoKey);
    }
    if (!scene.textures.exists(headKey)) {
      addCanvasTex(scene, headKey, 200, 184, (ctx) => drawHeadCanvas(ctx, s));
      makeFlashTex(scene, headKey);
      // Сохраняем холст для портретов
      const tc = scene.textures.get(headKey);
      HEAD_CANVASES[key] = tc.getSourceImage();
    }
    if (!scene.textures.exists(legKey)) {
      addCanvasTex(scene, legKey, 72, 96, (ctx) => drawLegCanvas(ctx, s));
      makeFlashTex(scene, legKey);
    }
    if (!scene.textures.exists(armKey)) {
      addCanvasTex(scene, armKey, 56, 96, (ctx) => drawArmCanvas(ctx, s));
      makeFlashTex(scene, armKey);
    }
  }
  drawWeapons(scene);
  generateWorldTextures(scene, { addCanvasTex, path, woodGrain });
}

// Подзаголовок для вывески с поддержкой кириллицы
export const ART_FONT_SERIF = FONT_SERIF;
