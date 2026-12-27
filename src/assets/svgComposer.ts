import type Phaser from 'phaser';
import { STYLES, type GoatStyle, type StyleKey } from '../game/config';
import { ASSET_MANIFEST, getRawSvg } from './svgRegistry';

const SVG_NS = 'http://www.w3.org/2000/svg';
const parser = typeof DOMParser !== 'undefined' ? new DOMParser() : null;
const serializer = typeof XMLSerializer !== 'undefined' ? new XMLSerializer() : null;

export type RigPart = 'head' | 'torso' | 'leg' | 'arm';

const BAKED_CANVASES = new Map<string, HTMLCanvasElement>();
const PORTRAIT_CACHE = new Map<string, string>();
let bakePromise: Promise<void> | null = null;

function parseSvgDoc(raw: string): Document {
  if (!parser) throw new Error('DOMParser is unavailable');
  return parser.parseFromString(raw, 'image/svg+xml');
}

function serializeSvg(doc: Document): string {
  if (!serializer) throw new Error('XMLSerializer is unavailable');
  return serializer.serializeToString(doc.documentElement);
}

function importChildrenIntoSlot(targetDoc: Document, slotId: string, fragmentRaw: string): void {
  const slot = targetDoc.getElementById(slotId);
  if (!slot) return;
  const fragDoc = parseSvgDoc(fragmentRaw);
  const children = Array.from(fragDoc.documentElement.childNodes);
  for (const child of children) {
    if (child.nodeType === 1) {
      slot.appendChild(targetDoc.importNode(child, true));
    }
  }
}

function applyTokenColors(doc: Document, style: GoatStyle): void {
  const lookup = style as unknown as Record<string, string | undefined>;
  const root = doc.documentElement;

  const resolveToken = (token: string | null): string | undefined => {
    if (!token) return undefined;
    if (token === 'hatColor') return style.hatColor || style.accent || style.cloth;
    return lookup[token];
  };

  root.querySelectorAll('[data-fill]').forEach((el) => {
    const val = resolveToken(el.getAttribute('data-fill'));
    if (val) el.setAttribute('fill', val);
  });
  root.querySelectorAll('[data-stroke]').forEach((el) => {
    const val = resolveToken(el.getAttribute('data-stroke'));
    if (val) el.setAttribute('stroke', val);
  });
  root.querySelectorAll('[data-stop]').forEach((el) => {
    const val = resolveToken(el.getAttribute('data-stop'));
    if (val) el.setAttribute('stop-color', val);
  });
}

function setPivotScale(el: Element | null, sx: number, sy: number): void {
  if (!el) return;
  const pivotAttr = el.getAttribute('data-pivot');
  if (!pivotAttr) return;
  const [px, py] = pivotAttr.split(',').map(Number);
  if (!Number.isFinite(px) || !Number.isFinite(py)) return;
  if (Math.abs(sx - 1) < 0.001 && Math.abs(sy - 1) < 0.001) return;
  el.setAttribute('transform', `translate(${px} ${py}) scale(${sx} ${sy}) translate(${-px} ${-py})`);
}

export function composeCharacterPartSvg(style: GoatStyle, part: RigPart): string {
  if (part === 'head') {
    const doc = parseSvgDoc(getRawSvg('rig/head-base.svg'));
    if (style.noseRing) importChildrenIntoSlot(doc, 'slot-traits-under-brow', getRawSvg('traits/nose-ring.svg'));
    if (style.drunkBlush) importChildrenIntoSlot(doc, 'slot-traits-under-brow', getRawSvg('traits/drunk-blush.svg'));
    if (style.eyePatch) importChildrenIntoSlot(doc, 'slot-traits-over-brow', getRawSvg('traits/eye-patch.svg'));
    if (style.earring) importChildrenIntoSlot(doc, 'slot-earring', getRawSvg('traits/earring.svg'));
    if (style.hat && style.hat !== 'none' && style.hat !== 'spikes') {
      importChildrenIntoSlot(doc, 'slot-hat', getRawSvg(`hats/${style.hat}.svg`));
    }

    const hs = style.hornScale || 1;
    setPivotScale(doc.getElementById('horn-back-group'), hs, hs);
    setPivotScale(doc.getElementById('horn-front-group'), hs, hs);

    const bs = style.beardSize ?? 1;
    const bsX = 0.86 + 0.14 * bs;
    setPivotScale(doc.getElementById('beard-back-group'), bsX, bs);
    setPivotScale(doc.getElementById('beard-front-group'), bsX, bs);

    applyTokenColors(doc, style);
    return serializeSvg(doc);
  }

  if (part === 'torso') {
    const doc = parseSvgDoc(getRawSvg('rig/torso-base.svg'));
    const outfit = style.outfit || 'bare';
    importChildrenIntoSlot(doc, 'slot-outfit', getRawSvg(`outfits/${outfit}.svg`));
    if (style.hat === 'spikes') {
      importChildrenIntoSlot(doc, 'slot-outfit', getRawSvg('traits/shoulder-spikes.svg'));
    }

    const ms = style.muscle || 1;
    setPivotScale(doc.getElementById('torso-muscle-group'), ms, 1);
    const belt = doc.getElementById('belt-group');
    if (belt && Math.abs(ms - 1) >= 0.001) {
      belt.setAttribute('transform', `translate(70 0) scale(${ms} 1) translate(-70 0)`);
    }

    applyTokenColors(doc, style);
    return serializeSvg(doc);
  }

  if (part === 'arm') {
    const doc = parseSvgDoc(getRawSvg('rig/arm-base.svg'));
    const hasSleeve = style.outfit === 'shirt' || style.outfit === 'apron';
    const hasBracer = style.outfit === 'bare' || style.outfit === 'coat';
    const sleeveBare = doc.getElementById('sleeve-bare');
    const sleeveCloth = doc.getElementById('sleeve-cloth');
    const bracer = doc.getElementById('arm-bracer');
    if (sleeveBare) sleeveBare.setAttribute('display', hasSleeve ? 'none' : 'inline');
    if (sleeveCloth) sleeveCloth.setAttribute('display', hasSleeve ? 'inline' : 'none');
    if (bracer) bracer.setAttribute('display', hasBracer ? 'inline' : 'none');
    applyTokenColors(doc, style);
    return serializeSvg(doc);
  }

  const doc = parseSvgDoc(getRawSvg('rig/leg-base.svg'));
  applyTokenColors(doc, style);
  return serializeSvg(doc);
}

/**
 * Собирает единый SVG-предпросмотр полного персонажа (используется в Студии SVG-ассетов).
 */
export function composeFullGoatPreviewSvg(style: GoatStyle, weaponKey?: string | null): string {
  const wrapDoc = parseSvgDoc('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 280" width="260" height="280"></svg>');
  const root = wrapDoc.documentElement;

  const appendPart = (svgText: string, idPrefix: string, tx: number, ty: number, ox: number, oy: number, rotDeg = 0) => {
    const partDoc = parseSvgDoc(svgText);
    // Уникализируем defs IDs, чтобы градиенты головы/тела/оружия не конфликтовали при вставке в один SVG
    partDoc.querySelectorAll('[id]').forEach((el) => {
      const oldId = el.getAttribute('id');
      if (!oldId) return;
      const newId = `${idPrefix}_${oldId}`;
      el.setAttribute('id', newId);
      partDoc.querySelectorAll(`[fill="url(#${oldId})"]`).forEach((ref) => ref.setAttribute('fill', `url(#${newId})`));
      partDoc.querySelectorAll(`[clip-path="url(#${oldId})"]`).forEach((ref) => ref.setAttribute('clip-path', `url(#${newId})`));
    });

    const g = wrapDoc.createElementNS(SVG_NS, 'g');
    g.setAttribute('transform', `translate(${tx} ${ty}) rotate(${rotDeg}) translate(${-ox} ${-oy})`);
    for (const child of Array.from(partDoc.documentElement.childNodes)) {
      if (child.nodeType === 1) {
        g.appendChild(wrapDoc.importNode(child, true));
      }
    }
    root.appendChild(g);
  };

  // Координаты шарниров соответствуют GoatRig (root примерно в 126, 252)
  const cx = 126;
  const groundY = 256;
  const legSvg = composeCharacterPartSvg(style, 'leg');
  const armSvg = composeCharacterPartSvg(style, 'arm');
  const torsoSvg = composeCharacterPartSvg(style, 'torso');
  const headSvg = composeCharacterPartSvg(style, 'head');

  appendPart(getRawSvg('fx/shadow.svg'), 'sh', cx, groundY + 4, 70, 26, 0);
  appendPart(legSvg, 'lb', cx - 13, groundY - 80, 36, 10, -5);
  appendPart(armSvg, 'ab', cx - 20, groundY - 140, 28, 12, 12);
  appendPart(torsoSvg, 'tr', cx, groundY - 76, 70, 112, 0);
  appendPart(headSvg, 'hd', cx + 6, groundY - 160, 78, 148, 0);
  appendPart(legSvg, 'lf', cx + 14, groundY - 80, 36, 10, 4);
  appendPart(armSvg, 'af', cx + 23, groundY - 140, 28, 12, -10);

  if (weaponKey) {
    const wpnEntry = ASSET_MANIFEST.find((a) => a.key === weaponKey);
    if (wpnEntry) {
      const wpnSvg = getRawSvg(wpnEntry.file);
      appendPart(wpnSvg, 'wpn', cx + 38, groundY - 76, wpnEntry.originX, wpnEntry.originY, -28);
    }
  }

  return serializeSvg(wrapDoc);
}

export function composePortraitSvg(style: GoatStyle): string {
  const headSvg = composeCharacterPartSvg(style, 'head');
  const headDoc = parseSvgDoc(headSvg);
  const doc = parseSvgDoc(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160" width="160" height="160">
    <defs>
      <radialGradient id="pBg" cx="80" cy="72" r="90" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#8a4d26"/>
        <stop offset="1" stop-color="#2a140a"/>
      </radialGradient>
    </defs>
    <rect x="0" y="0" width="160" height="160" fill="url(#pBg)"/>
    <g id="rays" stroke="rgba(240,184,76,0.16)" stroke-width="6" stroke-linecap="round"/>
    <g id="head-slot" transform="translate(-2 -4) scale(0.94)"/>
  </svg>`);

  const rays = doc.getElementById('rays');
  if (rays) {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const line = doc.createElementNS(SVG_NS, 'line');
      line.setAttribute('x1', (80 + Math.cos(a) * 38).toFixed(1));
      line.setAttribute('y1', (80 + Math.sin(a) * 38).toFixed(1));
      line.setAttribute('x2', (80 + Math.cos(a) * 80).toFixed(1));
      line.setAttribute('y2', (80 + Math.sin(a) * 80).toFixed(1));
      rays.appendChild(line);
    }
  }

  const slot = doc.getElementById('head-slot');
  if (slot) {
    const defs = headDoc.documentElement.querySelector('defs');
    if (defs) doc.documentElement.appendChild(doc.importNode(defs, true));
    for (const child of Array.from(headDoc.documentElement.childNodes)) {
      if (child.nodeType === 1 && (child as Element).tagName !== 'defs') {
        slot.appendChild(doc.importNode(child, true));
      }
    }
  }
  return serializeSvg(doc);
}

export function rasterizeSvgToCanvas(svgString: string, width: number, height: number): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, width, height);
      }
      URL.revokeObjectURL(url);
      resolve(canvas);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

function createFlashCanvas(srcCanvas: HTMLCanvasElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = srcCanvas.width;
  canvas.height = srcCanvas.height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.drawImage(srcCanvas, 0, 0);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = '#fff8e8';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  return canvas;
}

export async function bakeAllGameTextures(): Promise<void> {
  if (bakePromise) return bakePromise;
  bakePromise = (async () => {
    const tasks: Array<Promise<void>> = [];

    // 1. Все статичные SVG-ассеты мира, оружия, мебели, пикапов и эффектов
    for (const entry of ASSET_MANIFEST) {
      if (!entry.staticTexture) continue;
      if (BAKED_CANVASES.has(entry.key)) continue;
      const raw = getRawSvg(entry.file);
      tasks.push(
        rasterizeSvgToCanvas(raw, entry.width, entry.height).then((canvas) => {
          BAKED_CANVASES.set(entry.key, canvas);
        })
      );
    }

    // 2. Все 10 стилей козлов (торс, голова, нога, рука) + белые силуэты _flash + портреты
    for (const [styleKey, style] of Object.entries(STYLES) as Array<[StyleKey, GoatStyle]>) {
      const partSpecs: Array<{ part: RigPart; key: string; w: number; h: number }> = [
        { part: 'torso', key: `torso_${styleKey}`, w: 140, h: 132 },
        { part: 'head', key: `head_${styleKey}`, w: 200, h: 184 },
        { part: 'leg', key: `leg_${styleKey}`, w: 72, h: 96 },
        { part: 'arm', key: `arm_${styleKey}`, w: 56, h: 96 },
      ];
      for (const spec of partSpecs) {
        if (!BAKED_CANVASES.has(spec.key)) {
          const svg = composeCharacterPartSvg(style, spec.part);
          tasks.push(
            rasterizeSvgToCanvas(svg, spec.w, spec.h).then((canvas) => {
              BAKED_CANVASES.set(spec.key, canvas);
              BAKED_CANVASES.set(`${spec.key}_flash`, createFlashCanvas(canvas));
            })
          );
        }
      }
      if (!PORTRAIT_CACHE.has(styleKey)) {
        const portraitSvg = composePortraitSvg(style);
        tasks.push(
          rasterizeSvgToCanvas(portraitSvg, 160, 160).then((canvas) => {
            PORTRAIT_CACHE.set(styleKey, canvas.toDataURL('image/png'));
          })
        );
      }
    }

    await Promise.all(tasks);
  })();

  return bakePromise;
}

export function registerBakedTextures(scene: Phaser.Scene): void {
  for (const [key, canvas] of BAKED_CANVASES.entries()) {
    if (!scene.textures.exists(key)) {
      scene.textures.addCanvas(key, canvas);
    }
  }
}

export function makePortraitDataURL(styleKey: StyleKey | string): string {
  const cached = PORTRAIT_CACHE.get(styleKey);
  if (cached) return cached;
  const style = STYLES[styleKey as StyleKey] || STYLES.kuzma;
  const svg = composePortraitSvg(style);
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  PORTRAIT_CACHE.set(styleKey, url);
  return url;
}
