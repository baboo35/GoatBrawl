// Процедурные текстуры таверны «Козёл», разрушаемых предметов и спецэффектов.

import { FONT_SERIF, FONT_SANS } from './config.js';
import { createRng } from './rng.js';

export function generateWorldTextures(scene, { addCanvasTex, path, woodGrain }) {
  if (scene.textures.exists('wall-tile')) return; // уже сгенерировано (переживает scene.restart)

  const INK = '#24140e';

  // ---------------- СТЕНЫ И ДЕРЕВО ----------------
  addCanvasTex(scene, 'wall-tile', 768, 520, (ctx, w, h) => {
    const rng = createRng(4242);
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#3c2619');
    g.addColorStop(0.35, '#6d4a2f');
    g.addColorStop(0.78, '#7c5638');
    g.addColorStop(1, '#5c3c25');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    // Штукатурные пятна и копоть
    for (let i = 0; i < 220; i++) {
      ctx.fillStyle = rng.chance(0.5) ? 'rgba(30,16,8,0.09)' : 'rgba(255,220,170,0.05)';
      ctx.beginPath();
      ctx.ellipse(rng.next() * w, rng.next() * (h - 110), 12 + rng.next() * 50, 8 + rng.next() * 26, rng.next() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    // Мелкая фактура штукатурки
    for (let i = 0; i < 1600; i++) {
      ctx.fillStyle = rng.chance(0.5) ? 'rgba(0,0,0,0.08)' : 'rgba(255,235,200,0.06)';
      ctx.fillRect(rng.next() * w, rng.next() * (h - 100), 2, 2);
    }
    // Деревянные панели (вагонка) снизу
    const panelY = h - 112;
    ctx.fillStyle = '#4b2c19'; ctx.fillRect(0, panelY, w, 112);
    woodGrain(ctx, 0, panelY, w, 112, '#26150a', '#8b5a32', 77);
    ctx.strokeStyle = INK; ctx.lineWidth = 3;
    for (let x = 0; x < w; x += 64) {
      ctx.beginPath(); ctx.moveTo(x, panelY); ctx.lineTo(x, h); ctx.stroke();
      ctx.fillStyle = '#2a170c';
      ctx.beginPath(); ctx.arc(x + 8, panelY + 16, 2.2, 0, Math.PI * 2); ctx.fill();
    }
    // Молдинг панелей и верхний брус
    ctx.fillStyle = '#2b180d'; ctx.fillRect(0, panelY - 12, w, 16);
    ctx.fillStyle = '#8a5b33'; ctx.fillRect(0, panelY - 11, w, 4);
    ctx.fillStyle = '#2a170c'; ctx.fillRect(0, 0, w, 34);
    ctx.fillStyle = '#6d4628'; ctx.fillRect(0, 34, w, 7);
  });

  addCanvasTex(scene, 'beam-vertical', 72, 560, (ctx, w, h) => {
    ctx.fillStyle = '#3a2214'; ctx.fillRect(0, 0, w, h);
    woodGrain(ctx, 0, 0, w, h, '#1a0d06', '#7b4e2b', 91, true);
    ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.strokeRect(2.5, 0, w - 5, h);
    ctx.fillStyle = 'rgba(255,210,140,0.18)'; ctx.fillRect(6, 0, 6, h);
    // Железные скобы с заклёпками
    [80, 290, 490].forEach((y) => {
      ctx.fillStyle = '#2a2725'; ctx.fillRect(-2, y, w + 4, 22);
      ctx.strokeStyle = '#120e0b'; ctx.lineWidth = 3; ctx.strokeRect(-2, y, w + 4, 22);
      ctx.fillStyle = '#6b635b';
      [12, w - 12].forEach((x) => { ctx.beginPath(); ctx.arc(x, y + 11, 3.5, 0, Math.PI * 2); ctx.fill(); });
    });
  });

  addCanvasTex(scene, 'beam-horizontal', 1024, 90, (ctx, w, h) => {
    ctx.fillStyle = '#2f1b0f'; ctx.fillRect(0, 0, w, h);
    woodGrain(ctx, 0, 0, w, h, '#160b05', '#6c4324', 101);
    ctx.strokeStyle = INK; ctx.lineWidth = 6; ctx.strokeRect(3, 3, w - 6, h - 6);
    ctx.fillStyle = 'rgba(255,205,130,0.14)'; ctx.fillRect(6, 8, w - 12, 8);
  });

  addCanvasTex(scene, 'floor-tile', 512, 256, (ctx, w, h) => {
    const rng = createRng(777);
    ctx.fillStyle = '#5a351d'; ctx.fillRect(0, 0, w, h);
    const rows = 5;
    const rh = h / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * rh;
      const shade = 0.85 + rng.next() * 0.3;
      ctx.fillStyle = r % 2 ? '#633a20' : '#6c4024';
      ctx.fillRect(0, y, w, rh);
      ctx.globalAlpha = 0.25 * (1 - shade + 0.85);
      ctx.fillStyle = shade > 1 ? '#a56838' : '#2b160a';
      ctx.fillRect(0, y, w, rh);
      ctx.globalAlpha = 1;
      woodGrain(ctx, 0, y + 2, w, rh - 4, '#2d170a', '#9a6134', 100 + r * 37);
      // Стыки досок со смещением
      const joint1 = ((r * 173) % 380) + 30;
      const joint2 = (joint1 + 265) % w;
      ctx.fillStyle = '#261409';
      ctx.fillRect(joint1, y, 4, rh);
      ctx.fillRect(joint2, y, 4, rh);
      // Гвозди
      ctx.fillStyle = '#21150e';
      [joint1 + 12, joint2 + 12].forEach((jx) => {
        [y + 10, y + rh - 10].forEach((jy) => { ctx.beginPath(); ctx.arc(jx % w, jy, 2.3, 0, Math.PI * 2); ctx.fill(); });
      });
      ctx.fillStyle = '#1d0f07'; ctx.fillRect(0, y, w, 3.5);
      ctx.fillStyle = 'rgba(255,205,135,0.12)'; ctx.fillRect(0, y + 3.5, w, 2);
    }
    // Пятна пролитого эля и царапины от сапог/копыт
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = 'rgba(28,14,5,0.16)';
      ctx.beginPath(); ctx.ellipse(rng.next() * w, rng.next() * h, 14 + rng.next() * 30, 5 + rng.next() * 10, 0, 0, Math.PI * 2); ctx.fill();
    }
  });

  addCanvasTex(scene, 'floor-front', 512, 256, (ctx, w, h) => {
    ctx.drawImage(scene.textures.get('floor-tile').getSourceImage(), 0, 0);
    ctx.fillStyle = 'rgba(15,7,3,0.36)'; ctx.fillRect(0, 0, w, h);
  });

  // ---------------- БАР, ПОЛКИ, ВЫВЕСКА, ДЕКОР ----------------
  addCanvasTex(scene, 'shelf-unit', 380, 190, (ctx, w, h) => {
    const rng = createRng(555);
    // Задняя стенка шкафа-полки
    path(ctx, 'rgba(36,20,11,0.55)', null, 0, (c) => c.roundRect(8, 6, w - 16, h - 16, 8));
    const bottleColors = ['#2f7045', '#8d4c1e', '#285c78', '#8c2b28', '#5c7c2d', '#c38a2b'];
    [76, 144].forEach((shelfY, row) => {
      // Бутылки на полке
      for (let i = 0; i < 13; i++) {
        const bx = 24 + i * 26 + (rng.next() - 0.5) * 4;
        const bh = 36 + rng.next() * 18;
        const col = bottleColors[(i + row * 3) % bottleColors.length];
        ctx.fillStyle = col; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(bx + 4, shelfY - bh); ctx.lineTo(bx + 12, shelfY - bh); ctx.lineTo(bx + 12, shelfY - bh + 12);
        ctx.quadraticCurveTo(bx + 20, shelfY - bh + 18, bx + 19, shelfY);
        ctx.lineTo(bx - 3, shelfY); ctx.quadraticCurveTo(bx - 4, shelfY - bh + 18, bx + 4, shelfY - bh + 12);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = 'rgba(255,245,215,0.45)';
        ctx.fillRect(bx + 1, shelfY - bh + 16, 3, bh - 20);
      }
      // Доска полки
      path(ctx, '#6e4424', INK, 4, (c) => c.roundRect(0, shelfY, w, 14, 3));
      ctx.fillStyle = '#a06b3c'; ctx.fillRect(4, shelfY + 2, w - 8, 3);
    });
    // Боковые стойки
    path(ctx, '#4f2f19', INK, 4, (c) => { c.roundRect(0, 0, 14, h - 8, 3); c.roundRect(w - 14, 0, 14, h - 8, 3); });
  });

  addCanvasTex(scene, 'bar-counter', 760, 190, (ctx, w, h) => {
    // Основной корпус стойки с резными панелями
    path(ctx, '#4a2a17', INK, 5, (c) => c.roundRect(8, 32, w - 16, h - 38, 6));
    for (let i = 0; i < 7; i++) {
      const px = 22 + i * 104;
      path(ctx, '#5d351e', INK, 3.5, (c) => c.roundRect(px, 54, 88, 104, 8));
      path(ctx, null, '#8b5a33', 2, (c) => c.roundRect(px + 8, 62, 72, 88, 6));
      // Маленький резной рог на каждой панели
      ctx.strokeStyle = 'rgba(220,165,85,0.4)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(px + 44, 110, 20, Math.PI * 0.9, Math.PI * 1.9); ctx.stroke();
    }
    // Латунный поручень снизу
    ctx.fillStyle = '#b88432'; ctx.fillRect(14, 158, w - 28, 8);
    ctx.fillStyle = '#f4cf72'; ctx.fillRect(14, 158, w - 28, 2.5);
    // Столешница с полировкой
    path(ctx, '#7a4827', INK, 5, (c) => c.roundRect(0, 20, w, 34, 10));
    ctx.fillStyle = '#b37a44'; ctx.fillRect(10, 25, w - 20, 7);
    // Кружки, тарелки, свечи на столешнице
    for (let i = 0; i < 6; i++) {
      const mx = 70 + i * 120;
      path(ctx, '#b97c3c', INK, 3, (c) => c.roundRect(mx, 0, 22, 24, 3));
      path(ctx, '#fff6e4', INK, 2, (c) => c.arc(mx + 11, 0, 12, Math.PI, 0));
    }
  });

  addCanvasTex(scene, 'sign-tavern', 640, 230, (ctx, w, h) => {
    // Цепи крепления
    ctx.strokeStyle = '#262220'; ctx.lineWidth = 7;
    [140, 500].forEach((x) => { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 38); ctx.stroke(); });
    ctx.strokeStyle = '#5f5850'; ctx.lineWidth = 2.5;
    [140, 500].forEach((x) => { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 38); ctx.stroke(); });

    // Дубовая вывеска с золотой кромкой
    path(ctx, '#3a2012', INK, 8, (c) => c.roundRect(30, 34, w - 60, 176, 26));
    path(ctx, '#5a331c', '#d9a442', 4, (c) => c.roundRect(44, 47, w - 88, 150, 18));
    woodGrain(ctx, 48, 50, w - 96, 144, '#2a150a', '#8a5630', 313);
    ctx.strokeStyle = '#d9a442'; ctx.lineWidth = 3;
    ctx.strokeRect(52, 54, w - 104, 136);

    // Рога-эмблема слева и справа
    ctx.strokeStyle = '#f0c15c'; ctx.lineWidth = 9;
    ctx.beginPath(); ctx.arc(104, 122, 32, Math.PI * 0.85, Math.PI * 1.95); ctx.stroke();
    ctx.beginPath(); ctx.arc(w - 104, 122, 32, Math.PI * 1.05, Math.PI * 2.15); ctx.stroke();

    ctx.textAlign = 'center';
    ctx.font = `900 20px ${FONT_SANS}`;
    ctx.fillStyle = '#f2c15c';
    ctx.fillText('ТАВЕРНА • ЭЛЬ • РОГА', w / 2, 78);

    ctx.font = `900 76px ${FONT_SERIF}`;
    ctx.lineWidth = 8; ctx.strokeStyle = '#1b0d05';
    ctx.strokeText('«КОЗЁЛ»', w / 2, 154);
    const tg = ctx.createLinearGradient(0, 90, 0, 156);
    tg.addColorStop(0, '#fff0b0'); tg.addColorStop(0.5, '#f0b84c'); tg.addColorStop(1, '#c87c22');
    ctx.fillStyle = tg;
    ctx.fillText('«КОЗЁЛ»', w / 2, 154);

    ctx.font = `700 15px ${FONT_SANS}`;
    ctx.fillStyle = '#e8cda0';
    ctx.fillText('С 1442 ГОДА • ЗАХОДИ, НЕ БОЙСЯ', w / 2, 182);
  });

  addCanvasTex(scene, 'window-arch', 210, 300, (ctx, w, h) => {
    // Каменный наличник арки
    path(ctx, '#4c3a2e', INK, 5, (c) => {
      c.moveTo(8, h); c.lineTo(8, 105); c.arc(w / 2, 105, w / 2 - 8, Math.PI, 0); c.lineTo(w - 8, h); c.closePath();
    });
    // Ночное небо
    path(ctx, '#142a4c', '#1d1410', 5, (c) => {
      c.moveTo(24, h - 14); c.lineTo(24, 108); c.arc(w / 2, 108, w / 2 - 24, Math.PI, 0); c.lineTo(w - 24, h - 14); c.closePath();
    });
    const sky = ctx.createLinearGradient(0, 20, 0, h);
    sky.addColorStop(0, '#102544'); sky.addColorStop(1, '#2f5b86');
    ctx.fillStyle = sky;
    ctx.beginPath(); ctx.moveTo(26, h - 16); ctx.lineTo(26, 108); ctx.arc(w / 2, 108, w / 2 - 26, Math.PI, 0); ctx.lineTo(w - 26, h - 16); ctx.closePath(); ctx.fill();
    // Луна и звёзды
    ctx.fillStyle = '#f8edc2';
    ctx.beginPath(); ctx.arc(74, 78, 24, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#173256';
    ctx.beginPath(); ctx.arc(85, 70, 22, 0, Math.PI * 2); ctx.fill();
    const rng = createRng(606);
    for (let i = 0; i < 22; i++) {
      ctx.fillStyle = `rgba(255,245,210,${0.4 + rng.next() * 0.6})`;
      ctx.fillRect(36 + rng.next() * 136, 36 + rng.next() * 210, 2.5, 2.5);
    }
    // Переплёт
    ctx.fillStyle = '#2d1c11';
    ctx.fillRect(w / 2 - 6, 16, 12, h - 28);
    ctx.fillRect(22, 112, w - 44, 10);
    ctx.fillRect(22, 206, w - 44, 9);
    // Подоконник и бархатные портьеры
    path(ctx, '#6e4323', INK, 4, (c) => c.roundRect(0, h - 20, w, 20, 4));
    path(ctx, '#7a2024', INK, 4, (c) => {
      c.moveTo(4, 0); c.quadraticCurveTo(40, 80, 22, 210); c.lineTo(0, 210); c.closePath();
      c.moveTo(w - 4, 0); c.quadraticCurveTo(w - 40, 80, w - 22, 210); c.lineTo(w, 210); c.closePath();
    });
  });

  for (let idx = 0; idx < 3; idx++) {
    addCanvasTex(scene, `painting-${idx}`, 134, 164, (ctx, w, h) => {
      path(ctx, '#8e5d26', INK, 5, (c) => c.roundRect(4, 4, w - 8, h - 8, 6));
      path(ctx, '#d8ab52', null, 0, (c) => c.roundRect(14, 14, w - 28, h - 28, 3));
      const g = ctx.createLinearGradient(0, 20, 0, h - 20);
      g.addColorStop(0, idx === 1 ? '#31485c' : '#4b3a28'); g.addColorStop(1, '#1e160e');
      path(ctx, g, '#2a1a0e', 3, (c) => c.roundRect(20, 20, w - 40, h - 40, 2));
      if (idx === 0) {
        // Портрет древнего козла-короля
        ctx.fillStyle = '#d8c49a';
        ctx.beginPath(); ctx.ellipse(68, 92, 22, 32, 0.1, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#1b110a'; ctx.lineWidth = 3; ctx.stroke();
        ctx.strokeStyle = '#c9a66b'; ctx.lineWidth = 7;
        ctx.beginPath(); ctx.arc(52, 72, 20, Math.PI, Math.PI * 1.8); ctx.stroke();
        ctx.beginPath(); ctx.arc(84, 72, 20, Math.PI * 1.2, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#f2c14e'; ctx.fillRect(50, 46, 36, 10);
        ctx.fillStyle = '#1b110a'; ctx.fillRect(60, 86, 6, 4); ctx.fillRect(74, 86, 6, 4);
      } else if (idx === 1) {
        // Морской парусник под луной
        ctx.fillStyle = '#f5e6b8'; ctx.beginPath(); ctx.arc(88, 50, 13, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#172b3d'; ctx.fillRect(20, 114, 94, 28);
        ctx.fillStyle = '#e6d5ac'; ctx.beginPath(); ctx.moveTo(64, 50); ctx.lineTo(64, 108); ctx.lineTo(34, 108); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(68, 58); ctx.lineTo(68, 108); ctx.lineTo(94, 108); ctx.closePath(); ctx.fill();
      } else {
        // Натюрморт с кружкой и колбасой
        ctx.fillStyle = '#c98b3c'; ctx.strokeStyle = '#1b110a'; ctx.lineWidth = 3;
        ctx.fillRect(44, 76, 36, 40); ctx.strokeRect(44, 76, 36, 40);
        ctx.fillStyle = '#fff4dc'; ctx.beginPath(); ctx.ellipse(62, 76, 20, 8, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#9e3426'; ctx.beginPath(); ctx.ellipse(84, 124, 26, 10, -0.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
    });
  }

  addCanvasTex(scene, 'dartboard', 120, 120, (ctx, w, h) => {
    const cx = 60, cy = 60;
    const cols = ['#1c1c1c', '#e8dcc0'];
    for (let i = 0; i < 20; i++) {
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, 52, (i / 20) * Math.PI * 2, ((i + 1) / 20) * Math.PI * 2); ctx.closePath();
      ctx.fillStyle = cols[i % 2]; ctx.fill();
    }
    [44, 34, 15, 6].forEach((r, i) => {
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
      if (i < 2) { ctx.strokeStyle = '#3c8c4a'; ctx.lineWidth = 5; ctx.stroke(); }
      else { ctx.fillStyle = i === 2 ? '#c93828' : '#3e8e4e'; ctx.fill(); }
    });
    ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(cx, cy, 54, 0, Math.PI * 2); ctx.stroke();
  });

  addCanvasTex(scene, 'horns-trophy', 180, 140, (ctx) => {
    path(ctx, '#4d2d19', INK, 4, (c) => { c.moveTo(90, 22); c.lineTo(128, 46); c.lineTo(120, 112); c.lineTo(60, 112); c.lineTo(52, 46); c.closePath(); });
    ctx.strokeStyle = '#d9c399'; ctx.lineWidth = 14;
    ctx.beginPath(); ctx.moveTo(78, 74); ctx.bezierCurveTo(28, 70, 22, 22, 48, 10); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(102, 74); ctx.bezierCurveTo(152, 70, 158, 22, 132, 10); ctx.stroke();
    ctx.strokeStyle = INK; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(78, 74); ctx.bezierCurveTo(28, 70, 22, 22, 48, 10); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(102, 74); ctx.bezierCurveTo(152, 70, 158, 22, 132, 10); ctx.stroke();
    ctx.fillStyle = '#e6d5ad'; ctx.beginPath(); ctx.ellipse(90, 84, 22, 26, 0, 0, Math.PI * 2); ctx.fill();
  });

  addCanvasTex(scene, 'chandelier', 230, 180, (ctx, w, h) => {
    // Цепь и цепи к колесу
    ctx.strokeStyle = '#1d1916'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(115, 0); ctx.lineTo(115, 112); ctx.stroke();
    ctx.lineWidth = 4;
    [[28, 118], [202, 118]].forEach(([x, y]) => { ctx.beginPath(); ctx.moveTo(115, 30); ctx.lineTo(x, y); ctx.stroke(); });
    // Дубовое колесо
    path(ctx, '#4c2c17', INK, 5, (c) => { c.ellipse(115, 124, 92, 22, 0, 0, Math.PI * 2); });
    path(ctx, '#1c1008', null, 0, (c) => { c.ellipse(115, 122, 76, 13, 0, 0, Math.PI * 2); });
    // Свечи и огоньки
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const cx = 115 + Math.cos(a) * 80;
      const cy = 122 + Math.sin(a) * 16;
      ctx.fillStyle = '#f3e5c2'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.roundRect(cx - 5, cy - 24, 10, 22, 2); ctx.fill(); ctx.stroke();
      const fg = ctx.createRadialGradient(cx, cy - 30, 1, cx, cy - 30, 12);
      fg.addColorStop(0, '#fff9d0'); fg.addColorStop(0.45, '#ffb32b'); fg.addColorStop(1, 'rgba(255,120,20,0)');
      ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(cx, cy - 30, 12, 0, Math.PI * 2); ctx.fill();
    }
  });

  addCanvasTex(scene, 'glow-radial', 256, 256, (ctx, w, h) => {
    const g = ctx.createRadialGradient(128, 128, 4, 128, 128, 126);
    g.addColorStop(0, 'rgba(255,205,110,0.75)');
    g.addColorStop(0.4, 'rgba(255,155,55,0.28)');
    g.addColorStop(1, 'rgba(255,120,30,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  });

  addCanvasTex(scene, 'moonbeam', 300, 640, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(150,200,255,0.24)');
    g.addColorStop(1, 'rgba(120,180,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(40, 0); ctx.lineTo(220, 0); ctx.lineTo(300, h); ctx.lineTo(0, h); ctx.closePath(); ctx.fill();
  });

  // ---------------- КАМИН ----------------
  addCanvasTex(scene, 'fireplace', 360, 340, (ctx, w, h) => {
    const rng = createRng(818);
    // Кирпичная арка
    path(ctx, '#6a4434', INK, 6, (c) => {
      c.moveTo(10, h - 10); c.lineTo(10, 150); c.arc(w / 2, 150, w / 2 - 10, Math.PI, 0); c.lineTo(w - 10, h - 10); c.closePath();
    });
    // Каменная кладка (швы)
    ctx.strokeStyle = '#2d1b12'; ctx.lineWidth = 3;
    for (let y = 20; y < h - 20; y += 28) {
      ctx.beginPath(); ctx.moveTo(10, y); ctx.lineTo(w - 10, y); ctx.stroke();
      for (let x = (y % 56 ? 30 : 10); x < w - 20; x += 52) {
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 28); ctx.stroke();
      }
    }
    // Тёмный топливный проём
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath(); ctx.moveTo(62, h - 12); ctx.lineTo(62, 166); ctx.arc(w / 2, 166, w / 2 - 62, Math.PI, 0); ctx.lineTo(w - 62, h - 12); ctx.closePath();
    ctx.fill();
    ctx.restore();
    path(ctx, '#160b06', INK, 5, (c) => { c.moveTo(62, h - 12); c.lineTo(62, 166); c.arc(w / 2, 166, w / 2 - 62, Math.PI, 0); c.lineTo(w - 62, h - 12); c.closePath(); });
    // Дрова внутри
    path(ctx, '#3d2212', '#120905', 4, (c) => { c.roundRect(92, 270, 170, 28, 10); });
    path(ctx, '#5a341c', '#120905', 4, (c) => { c.roundRect(112, 250, 150, 26, 10); });
    // Каминная полка и каминная решётка
    path(ctx, '#7a503a', INK, 5, (c) => c.roundRect(0, 0, w, 26, 5));
    ctx.strokeStyle = '#1b1a19'; ctx.lineWidth = 6;
    for (let x = 90; x < 275; x += 24) { ctx.beginPath(); ctx.moveTo(x, 262); ctx.lineTo(x, 302); ctx.stroke(); }
  });

  for (let f = 0; f < 3; f++) {
    addCanvasTex(scene, `flame-${f}`, 90, 130, (ctx, w, h) => {
      // Несколько языков пламени с чётким силуэтом и горячим ядром
      const g = ctx.createLinearGradient(0, 8, 0, 124);
      g.addColorStop(0, '#ff6a1a');
      g.addColorStop(0.45, f === 1 ? '#ff9f24' : '#ff851c');
      g.addColorStop(1, '#d63414');
      ctx.fillStyle = g;
      ctx.strokeStyle = 'rgba(140,32,10,0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(14, 112);
      ctx.bezierCurveTo(4, 88, 12, 68, 24, 52 + f * 6);
      ctx.bezierCurveTo(26, 70, 32, 74, 34, 62);
      ctx.bezierCurveTo(32, 40, 42, 24, 48 + f * 3, 6 + f * 6);
      ctx.bezierCurveTo(62, 28, 68, 42, 62, 62);
      ctx.bezierCurveTo(66, 70, 72, 62, 74, 50 - f * 5);
      ctx.bezierCurveTo(84, 72, 86, 96, 76, 112);
      ctx.quadraticCurveTo(45, 124, 14, 112);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      const gc = ctx.createLinearGradient(0, 48, 0, 122);
      gc.addColorStop(0, '#ffe46b');
      gc.addColorStop(0.6, '#ffd23e');
      gc.addColorStop(1, '#ff9e26');
      ctx.fillStyle = gc;
      ctx.beginPath();
      ctx.moveTo(28, 114);
      ctx.bezierCurveTo(24, 96, 34, 84, 38, 70 - f * 4);
      ctx.bezierCurveTo(40, 58, 44, 52, 46, 44 + f * 6);
      ctx.bezierCurveTo(54, 60, 60, 76, 56, 90);
      ctx.bezierCurveTo(60, 96, 62, 106, 60, 114);
      ctx.quadraticCurveTo(44, 120, 28, 114);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,248,196,0.85)';
      ctx.beginPath(); ctx.ellipse(44, 106, 10, 9, 0, 0, Math.PI * 2); ctx.fill();
    });
  }

  // ---------------- ПРЕДМЕТЫ И БОЧКИ ----------------
  const drawBarrel = (red) => (ctx, w, h) => {
    const wood = red ? '#7d2d22' : '#8a552c';
    const light = red ? '#b54432' : '#b97c42';
    path(ctx, wood, INK, 5, (c) => {
      c.moveTo(24, 10); c.quadraticCurveTo(w / 2, 0, w - 24, 10);
      c.bezierCurveTo(w + 2, 44, w + 2, 88, w - 24, 120);
      c.quadraticCurveTo(w / 2, 128, 24, 120);
      c.bezierCurveTo(-2, 88, -2, 44, 24, 10); c.closePath();
    });
    // Крышка сверху
    path(ctx, red ? '#5f1f17' : '#6d4020', INK, 3.5, (c) => c.ellipse(w / 2, 11, 34, 8, 0, 0, Math.PI * 2));
    ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.globalAlpha = 0.55;
    [40, 58, 76].forEach((x) => { ctx.beginPath(); ctx.moveTo(x, 16); ctx.quadraticCurveTo(x + (x - 58) * 0.25, 66, x, 114); ctx.stroke(); });
    ctx.globalAlpha = 1;
    // Обручи
    [28, 62, 98].forEach((y) => {
      ctx.fillStyle = '#34312f'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
      ctx.fillRect(9, y, w - 18, 12); ctx.strokeRect(9, y, w - 18, 12);
      ctx.fillStyle = 'rgba(255,255,255,0.2)'; ctx.fillRect(12, y + 2, w - 24, 3);
    });
    // Блик
    ctx.fillStyle = light; ctx.globalAlpha = 0.3;
    ctx.beginPath(); ctx.ellipse(32, 66, 8, 38, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    if (red) {
      // Череп/искра пороховой бочки и надпись ПОРОХ
      path(ctx, '#f4d35e', INK, 3, (c) => { c.moveTo(58, 42); c.lineTo(76, 76); c.lineTo(40, 76); c.closePath(); });
      ctx.fillStyle = INK; ctx.font = '900 18px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('!', 58, 71);
      ctx.font = `bold 13px ${FONT_SANS}`; ctx.fillStyle = '#ffe5b4';
      ctx.fillText('ПОРОХ', 58, 90);
    } else {
      // Пробка и пенная капля
      path(ctx, '#d6b37a', INK, 2.5, (c) => c.arc(58, 64, 6, 0, Math.PI * 2));
    }
  };
  addCanvasTex(scene, 'barrel', 116, 132, drawBarrel(false));
  addCanvasTex(scene, 'barrel-red', 116, 132, drawBarrel(true));

  addCanvasTex(scene, 'table', 196, 132, (ctx, w, h) => {
    // Задние ножки
    path(ctx, '#4b2b17', INK, 4, (c) => { c.roundRect(28, 54, 14, 74, 3); c.roundRect(w - 42, 54, 14, 74, 3); });
    // Перекладина
    path(ctx, '#5c341c', INK, 3, (c) => c.roundRect(32, 94, w - 64, 10, 3));
    // Передние ножки
    path(ctx, '#6a3e21', INK, 4.5, (c) => { c.roundRect(20, 58, 18, 72, 4); c.roundRect(w - 38, 58, 18, 72, 4); });
    // Столешница в перспективе 2.5D
    path(ctx, '#8c552d', INK, 5, (c) => {
      c.moveTo(24, 22); c.lineTo(w - 24, 22); c.lineTo(w - 4, 56); c.lineTo(4, 56); c.closePath();
    });
    path(ctx, '#6e3f20', INK, 4, (c) => { c.moveTo(4, 56); c.lineTo(w - 4, 56); c.lineTo(w - 6, 66); c.lineTo(6, 66); c.closePath(); });
    woodGrain(ctx, 16, 26, w - 32, 28, '#4b2813', '#c08448', 202);
    // Тарелки и кружки на столе
    ctx.fillStyle = '#e8dcc2'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(64, 38, 22, 7, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(136, 34, 18, 6, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    path(ctx, '#b97c3c', INK, 3, (c) => c.roundRect(92, 14, 20, 22, 3));
    path(ctx, '#fff5df', INK, 2, (c) => c.arc(102, 14, 11, Math.PI, 0));
    path(ctx, '#2f6d43', INK, 3, (c) => { c.moveTo(150, 20); c.lineTo(158, 20); c.lineTo(162, 38); c.lineTo(146, 38); c.closePath(); });
  });

  addCanvasTex(scene, 'table-broken', 180, 52, (ctx, w, h) => {
    ctx.save(); ctx.translate(90, 26);
    [[-60, -10, -12, 0.2], [-20, 8, 38, -0.3], [22, -8, 64, 0.12], [-45, 12, 20, 0.4]].forEach(([x, y, dx, rot], i) => {
      ctx.save(); ctx.translate(x + 25, y); ctx.rotate(rot);
      path(ctx, i % 2 ? '#8c552d' : '#6e3f20', INK, 3, (c) => { c.moveTo(-28, -6); c.lineTo(28, -6); c.lineTo(34, 0); c.lineTo(26, 6); c.lineTo(-28, 6); c.closePath(); });
      ctx.restore();
    });
    ctx.restore();
  });

  addCanvasTex(scene, 'chair', 88, 120, (ctx, w, h) => {
    // Спинка
    path(ctx, '#8c552d', INK, 4, (c) => { c.roundRect(20, 6, 10, 66, 3); c.roundRect(58, 6, 10, 66, 3); c.roundRect(20, 10, 48, 10, 3); c.roundRect(20, 28, 48, 8, 3); });
    // Ножки
    path(ctx, '#6b3f21', INK, 4, (c) => { c.roundRect(20, 68, 11, 48, 3); c.roundRect(58, 68, 11, 48, 3); c.roundRect(12, 62, 12, 56, 3); });
    // Сиденье
    path(ctx, '#a86b36', INK, 4, (c) => { c.moveTo(12, 54); c.lineTo(72, 54); c.lineTo(82, 68); c.lineTo(6, 68); c.closePath(); });
  });

  addCanvasTex(scene, 'chair-broken', 108, 40, (ctx) => {
    [[10, 24, 44, 10, 0.3], [44, 26, 96, 20, -0.2], [24, 32, 78, 34, 0.05]].forEach(([x1, y1, x2, y2]) => {
      ctx.strokeStyle = INK; ctx.lineWidth = 11; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.strokeStyle = '#8c552d'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    });
  });

  // ---------------- ПИКАПЫ ----------------
  addCanvasTex(scene, 'pickup-ale', 86, 96, (ctx) => {
    ctx.drawImage(scene.textures.get('wpn-mug').getSourceImage(), 0, 4);
    // Зелёный медальон сердечка — знак лечения
    path(ctx, '#4fae4e', INK, 3, (c) => c.arc(38, 54, 13, 0, Math.PI * 2));
    ctx.fillStyle = '#fff8e8';
    ctx.fillRect(34, 46, 8, 16); ctx.fillRect(30, 50, 16, 8);
  });

  addCanvasTex(scene, 'pickup-cheese', 76, 64, (ctx) => {
    path(ctx, '#f2c94c', INK, 4, (c) => { c.moveTo(8, 44); c.lineTo(66, 44); c.lineTo(66, 20); c.quadraticCurveTo(32, 6, 8, 30); c.closePath(); });
    path(ctx, '#d9a528', INK, 2.5, (c) => { c.moveTo(8, 44); c.lineTo(66, 44); c.lineTo(62, 54); c.lineTo(10, 54); c.closePath(); });
    ctx.fillStyle = '#c48f1e';
    [[30, 28, 5], [48, 32, 4], [22, 40, 3.5], [58, 22, 3]].forEach(([x, y, r]) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); });
  });

  // ---------------- FX И ИНДИКАТОРЫ ----------------
  addCanvasTex(scene, 'shadow', 140, 52, (ctx, w, h) => {
    const g = ctx.createRadialGradient(70, 26, 4, 70, 26, 66);
    g.addColorStop(0, 'rgba(10,4,1,0.62)'); g.addColorStop(0.6, 'rgba(10,4,1,0.34)'); g.addColorStop(1, 'rgba(10,4,1,0)');
    ctx.save(); ctx.scale(1, 0.37); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(70, 70, 66, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  });

  const makeRing = (inner, mid, outer) => (ctx, w, h) => {
    const g = ctx.createRadialGradient(128, 128, 72, 128, 128, 126);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.35, inner);
    g.addColorStop(0.62, mid);
    g.addColorStop(1, outer);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(128, 128, 126, 0, Math.PI * 2); ctx.fill();
  };
  addCanvasTex(scene, 'ring-shock', 256, 256, makeRing('rgba(255,214,110,0.15)', 'rgba(255,196,70,0.95)', 'rgba(255,120,30,0)'));
  addCanvasTex(scene, 'ring-danger', 256, 256, makeRing('rgba(220,50,30,0.12)', 'rgba(255,80,50,0.95)', 'rgba(180,20,10,0)'));
  addCanvasTex(scene, 'aura-ring', 256, 256, makeRing('rgba(255,120,40,0.05)', 'rgba(255,140,45,0.75)', 'rgba(180,40,180,0)'));
  addCanvasTex(scene, 'warn-circle', 256, 256, (ctx, w, h) => {
    ctx.fillStyle = 'rgba(210,35,25,0.22)';
    ctx.beginPath(); ctx.arc(128, 128, 118, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,90,60,0.92)'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.arc(128, 128, 116, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,190,120,0.6)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(128, 128, 92, 0, Math.PI * 2); ctx.stroke();
  });

  addCanvasTex(scene, 'warn-lane', 256, 76, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, 'rgba(220,40,25,0.06)'); g.addColorStop(0.3, 'rgba(220,40,25,0.38)'); g.addColorStop(1, 'rgba(255,70,40,0.5)');
    ctx.fillStyle = g; ctx.fillRect(0, 6, w, h - 12);
    ctx.strokeStyle = 'rgba(255,120,80,0.85)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, 6); ctx.lineTo(w, 6); ctx.moveTo(0, h - 6); ctx.lineTo(w, h - 6); ctx.stroke();
    // Стрелки направления
    ctx.strokeStyle = 'rgba(255,215,150,0.75)'; ctx.lineWidth = 4;
    for (let x = 36; x < w - 10; x += 48) {
      ctx.beginPath(); ctx.moveTo(x, 22); ctx.lineTo(x + 14, h / 2); ctx.lineTo(x, h - 22); ctx.stroke();
    }
  });

  addCanvasTex(scene, 'puddle-ale', 200, 72, (ctx, w, h) => {
    path(ctx, 'rgba(198,124,32,0.68)', '#5a3210', 3, (c) => {
      c.moveTo(16, 38); c.bezierCurveTo(6, 18, 48, 8, 78, 12); c.bezierCurveTo(110, 2, 168, 12, 182, 30);
      c.bezierCurveTo(196, 50, 150, 64, 108, 60); c.bezierCurveTo(64, 68, 18, 58, 16, 38); c.closePath();
    });
    ctx.strokeStyle = 'rgba(255,232,170,0.65)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(78, 26, 36, 6, -0.06, Math.PI, Math.PI * 1.85); ctx.stroke();
    ctx.fillStyle = 'rgba(255,250,230,0.7)';
    [[46, 20, 5], [56, 18, 3], [140, 46, 4], [148, 42, 2.5]].forEach(([x, y, r]) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); });
  });

  addCanvasTex(scene, 'barrier', 96, 190, (ctx, w, h) => {
    // Козёл-заграждение (литерально козлы-леса!)
    path(ctx, '#6d4123', INK, 4, (c) => { c.moveTo(28, 76); c.lineTo(14, 184); c.lineTo(28, 184); c.lineTo(44, 76); c.closePath(); });
    path(ctx, '#6d4123', INK, 4, (c) => { c.moveTo(68, 76); c.lineTo(82, 184); c.lineTo(68, 184); c.lineTo(52, 76); c.closePath(); });
    path(ctx, '#5a331b', INK, 4, (c) => c.roundRect(12, 158, 72, 10, 3));
    // Полосатые доски
    [[18, 80], [22, 118]].forEach(([x, y]) => {
      path(ctx, '#e8dcc0', INK, 4, (c) => c.roundRect(2, y, w - 4, 26, 4));
      ctx.save(); ctx.beginPath(); ctx.rect(4, y + 2, w - 8, 22); ctx.clip();
      ctx.fillStyle = '#c93828';
      for (let sx = -20; sx < w + 20; sx += 28) { ctx.beginPath(); ctx.moveTo(sx, y); ctx.lineTo(sx + 14, y); ctx.lineTo(sx - 2, y + 26); ctx.lineTo(sx - 16, y + 26); ctx.closePath(); ctx.fill(); }
      ctx.restore();
    });
  });

  addCanvasTex(scene, 'chevron', 100, 76, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, '#e8922a'); g.addColorStop(1, '#ffe17a');
    ctx.fillStyle = g; ctx.strokeStyle = INK; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(8, 18); ctx.lineTo(46, 18); ctx.lineTo(88, 38); ctx.lineTo(46, 58); ctx.lineTo(8, 58); ctx.lineTo(50, 38); ctx.closePath();
    ctx.fill(); ctx.stroke();
  });

  // Маленькие частицы
  addCanvasTex(scene, 'fx-dot', 32, 32, (ctx) => {
    const g = ctx.createRadialGradient(16, 16, 1, 16, 16, 15);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.55, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(16, 16, 15, 0, Math.PI * 2); ctx.fill();
  });
  addCanvasTex(scene, 'fx-smoke', 56, 56, (ctx) => {
    const g = ctx.createRadialGradient(28, 28, 3, 28, 28, 27);
    g.addColorStop(0, 'rgba(235,220,195,0.85)'); g.addColorStop(0.6, 'rgba(160,135,110,0.5)'); g.addColorStop(1, 'rgba(100,80,60,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(28, 28, 27, 0, Math.PI * 2); ctx.fill();
  });
  addCanvasTex(scene, 'fx-spark', 56, 18, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, 'rgba(255,200,80,0)'); g.addColorStop(0.7, 'rgba(255,230,140,0.95)'); g.addColorStop(1, '#ffffff');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(0, h / 2); ctx.lineTo(w - 10, 1); ctx.lineTo(w, h / 2); ctx.lineTo(w - 10, h - 1); ctx.closePath(); ctx.fill();
  });
  addCanvasTex(scene, 'fx-splinter', 46, 14, (ctx, w, h) => {
    path(ctx, '#b97c42', '#24140e', 2.5, (c) => { c.moveTo(2, 6); c.lineTo(w - 2, 1); c.lineTo(w - 7, 7); c.lineTo(w - 2, 12); c.lineTo(3, 10); c.closePath(); });
  });
  addCanvasTex(scene, 'fx-glass', 26, 26, (ctx) => {
    path(ctx, '#8fe0b0', '#1d4a30', 2.5, (c) => { c.moveTo(4, 22); c.lineTo(10, 3); c.lineTo(22, 9); c.lineTo(19, 22); c.closePath(); });
  });
  addCanvasTex(scene, 'fx-foam', 32, 32, (ctx) => {
    ctx.fillStyle = '#fff7e6'; ctx.strokeStyle = '#c9b48e'; ctx.lineWidth = 1.5;
    [[12, 18, 9], [21, 14, 8], [20, 22, 7]].forEach(([x, y, r]) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); });
  });
  addCanvasTex(scene, 'fx-star', 44, 44, (ctx, w, h) => {
    path(ctx, '#ffd84d', '#5c2d08', 3, (c) => {
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i / 10) * Math.PI * 2;
        const r = i % 2 === 0 ? 20 : 9;
        const x = 22 + Math.cos(a) * r, y = 22 + Math.sin(a) * r;
        if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
      }
      c.closePath();
    });
  });
  addCanvasTex(scene, 'fx-drop', 24, 30, (ctx) => {
    path(ctx, '#e89b2a', '#4a2609', 2.5, (c) => { c.moveTo(12, 2); c.quadraticCurveTo(22, 18, 20, 24); c.quadraticCurveTo(12, 30, 4, 24); c.quadraticCurveTo(2, 18, 12, 2); });
  });
  addCanvasTex(scene, 'fx-flame', 36, 48, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 48);
    g.addColorStop(0, '#fff59c'); g.addColorStop(0.5, '#ff9f2e'); g.addColorStop(1, '#d92f16');
    path(ctx, g, null, 0, (c) => { c.moveTo(18, 2); c.quadraticCurveTo(36, 26, 28, 42); c.quadraticCurveTo(18, 48, 8, 42); c.quadraticCurveTo(0, 26, 18, 2); });
  });

  // Зрители у стойки (задний план)
  const drawSpectator = (shirt, fur) => (ctx) => {
    const ink = '#1b100a';
    path(ctx, shirt, ink, 5, (c) => { c.moveTo(24, 76); c.quadraticCurveTo(60, 62, 96, 76); c.lineTo(104, 156); c.lineTo(16, 156); c.closePath(); });
    // Голова с рогами (проще, в полутени)
    ctx.strokeStyle = '#a88f67'; ctx.lineWidth = 9;
    ctx.beginPath(); ctx.arc(40, 42, 22, Math.PI, Math.PI * 1.8); ctx.stroke();
    ctx.beginPath(); ctx.arc(80, 42, 22, Math.PI * 1.2, Math.PI * 2); ctx.stroke();
    path(ctx, fur, ink, 5, (c) => { c.moveTo(34, 38); c.lineTo(84, 36); c.lineTo(98, 64); c.quadraticCurveTo(94, 86, 68, 86); c.lineTo(44, 86); c.closePath(); });
    path(ctx, '#3b2a1e', null, 0, (c) => { c.moveTo(48, 84); c.lineTo(58, 110); c.lineTo(68, 84); c.closePath(); });
    ctx.fillStyle = ink; ctx.beginPath(); ctx.ellipse(76, 58, 5, 3, 0, 0, Math.PI * 2); ctx.fill();
  };
  addCanvasTex(scene, 'spec-body-a', 120, 160, drawSpectator('#3b5068', '#cbb28c'));
  addCanvasTex(scene, 'spec-body-b', 120, 160, drawSpectator('#6b3a2a', '#9c7b58'));

  addCanvasTex(scene, 'spec-arm', 38, 92, (ctx) => {
    path(ctx, '#cbb28c', '#1b100a', 4, (c) => c.roundRect(8, 22, 20, 64, 8));
    path(ctx, '#b97c3c', '#1b100a', 3.5, (c) => c.roundRect(4, 2, 28, 28, 4));
    path(ctx, '#fff5e0', '#1b100a', 2, (c) => c.arc(18, 2, 14, Math.PI, 0));
  });
}
