import './assets.css';
import {
  STYLES,
  WEAPONS,
  type GoatStyle,
  type HatKind,
  type OutfitKind,
  type StyleKey,
} from '../game/config';
import {
  ASSET_MANIFEST,
  CATEGORY_LABELS,
  getRawSvg,
  type AssetCategory,
  type SvgAssetEntry,
} from '../assets/svgRegistry';
import {
  composeCharacterPartSvg,
  composeFullGoatPreviewSvg,
  composePortraitSvg,
} from '../assets/svgComposer';

const STYLE_LABELS: Record<StyleKey, string> = {
  kuzma: 'Кузьма Рыжий (Герой)',
  agata: 'Агата Метёлка (Герой)',
  foma: 'Фома Бочка (Герой)',
  drunk: 'Пьяный козёл',
  charger: 'Лобач',
  chef: 'Повар с тесаком',
  bruiser: 'Вышибала',
  boss: 'Барон Рогоносец (Босс)',
  patronA: 'Посетитель А',
  patronB: 'Посетитель Б / Бармен',
};

const COLOR_TOKENS: Array<{ key: keyof GoatStyle; label: string }> = [
  { key: 'fur', label: 'Шерсть' },
  { key: 'furLight', label: 'Шерсть (свет)' },
  { key: 'furDark', label: 'Шерсть (тень)' },
  { key: 'muzzle', label: 'Морда' },
  { key: 'beard', label: 'Борода' },
  { key: 'horn', label: 'Рога' },
  { key: 'hornDark', label: 'Рога (тень)' },
  { key: 'hornTip', label: 'Кончики рогов' },
  { key: 'hoof', label: 'Копыта' },
  { key: 'ink', label: 'Контур' },
  { key: 'cloth', label: 'Одежда' },
  { key: 'clothDark', label: 'Одежда (тень)' },
  { key: 'accent', label: 'Акцент / латунь' },
  { key: 'hatColor', label: 'Головной убор' },
];

type BackdropMode = 'tavern' | 'checker' | 'light' | 'ale';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el as T;
};

let currentStyleKey: StyleKey = 'kuzma';
let workingStyle: GoatStyle = { ...STYLES.kuzma };
let selectedWeapon = 'bottle';
let stageBackdrop: BackdropMode = 'tavern';
let showFlash = false;
let showRigOrigins = true;

let activeCategory: AssetCategory | 'all' = 'all';
let searchQuery = '';
let showGridOrigins = true;
let inspectedAsset: SvgAssetEntry | null = null;
let toastTimeout: ReturnType<typeof setTimeout> | undefined;

function notify(msg: string): void {
  const el = $('studio-toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => el.classList.add('hidden'), 2400);
}

function downloadSvg(filename: string, svgContent: string): void {
  const blob = new Blob([svgContent], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  notify(`Скачано: ${filename}`);
}

async function copyText(text: string, message: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    notify(message);
  } catch {
    notify('Буфер обмена недоступен в этом контексте.');
  }
}

function cloneStyle(key: StyleKey): GoatStyle {
  const base = STYLES[key];
  return {
    ...base,
    hatColor: base.hatColor || base.accent || base.cloth,
    drunkBlush: Boolean(base.drunkBlush),
    eyePatch: Boolean(base.eyePatch),
  };
}

function renderRigStage(): void {
  const stage = $('rig-preview-stage');
  const wrap = $('rig-preview-wrap');
  wrap.className = `stage-canvas-wrap bg-${stageBackdrop}`;
  stage.classList.toggle('flash-on', showFlash);

  const weaponKey = selectedWeapon === 'none' ? null : `wpn-${selectedWeapon}`;
  const fullSvg = composeFullGoatPreviewSvg(workingStyle, weaponKey);
  stage.innerHTML = `<div class="svg-stage-box">${fullSvg}${
    showRigOrigins ? '<span class="origin-marker" style="left:48.46%;top:91.43%" title="Опора на пол (root)"></span>' : ''
  }</div>`;

  const strip = $('rig-parts-strip');
  const parts: Array<{ label: string; svg: string }> = [
    { label: 'Голова', svg: composeCharacterPartSvg(workingStyle, 'head') },
    { label: 'Торс', svg: composeCharacterPartSvg(workingStyle, 'torso') },
    { label: 'Рука', svg: composeCharacterPartSvg(workingStyle, 'arm') },
    { label: 'Нога', svg: composeCharacterPartSvg(workingStyle, 'leg') },
    { label: 'Портрет', svg: composePortraitSvg(workingStyle) },
  ];
  strip.innerHTML = parts
    .map(
      (p) => `<div class="part-mini"><div class="part-mini-svg">${p.svg}</div><span>${p.label}</span></div>`
    )
    .join('');
}

function syncControlsFromStyle(): void {
  $<HTMLSelectElement>('ctrl-hat').value = workingStyle.hat;
  $<HTMLSelectElement>('ctrl-outfit').value = workingStyle.outfit;
  $<HTMLInputElement>('ctrl-hornScale').value = String(workingStyle.hornScale);
  $('val-hornScale').textContent = workingStyle.hornScale.toFixed(2);
  $<HTMLInputElement>('ctrl-muscle').value = String(workingStyle.muscle);
  $('val-muscle').textContent = workingStyle.muscle.toFixed(2);
  $<HTMLInputElement>('ctrl-beardSize').value = String(workingStyle.beardSize);
  $('val-beardSize').textContent = workingStyle.beardSize.toFixed(2);

  $<HTMLInputElement>('ctrl-noseRing').checked = Boolean(workingStyle.noseRing);
  $<HTMLInputElement>('ctrl-earring').checked = Boolean(workingStyle.earring);
  $<HTMLInputElement>('ctrl-drunkBlush').checked = Boolean(workingStyle.drunkBlush);
  $<HTMLInputElement>('ctrl-eyePatch').checked = Boolean(workingStyle.eyePatch);

  for (const { key } of COLOR_TOKENS) {
    const inp = document.getElementById(`color-${key}`) as HTMLInputElement | null;
    const code = document.getElementById(`code-${key}`);
    const val = (workingStyle[key] as string | undefined) || workingStyle.accent;
    if (inp && /^#[0-9a-f]{6}$/i.test(val)) inp.value = val;
    if (code) code.textContent = val;
  }
}

function buildRigControls(): void {
  const styleSelect = $<HTMLSelectElement>('rig-style-select');
  styleSelect.innerHTML = (Object.keys(STYLES) as StyleKey[])
    .map((k) => `<option value="${k}">${STYLE_LABELS[k]}</option>`)
    .join('');
  styleSelect.value = currentStyleKey;
  styleSelect.addEventListener('change', () => {
    currentStyleKey = styleSelect.value as StyleKey;
    workingStyle = cloneStyle(currentStyleKey);
    syncControlsFromStyle();
    renderRigStage();
  });

  const weaponSelect = $<HTMLSelectElement>('rig-weapon-select');
  weaponSelect.innerHTML = `<option value="none">Без оружия</option>` + Object.entries(WEAPONS)
    .map(([k, w]) => `<option value="${k}">${w.name}</option>`)
    .join('');
  weaponSelect.value = selectedWeapon;
  weaponSelect.addEventListener('change', () => {
    selectedWeapon = weaponSelect.value;
    renderRigStage();
  });

  document.querySelectorAll<HTMLButtonElement>('#stage-backdrop-group button').forEach((btn) => {
    btn.addEventListener('click', () => {
      stageBackdrop = (btn.dataset.bg as BackdropMode) || 'tavern';
      document.querySelectorAll('#stage-backdrop-group button').forEach((b) => b.classList.toggle('active', b === btn));
      renderRigStage();
      renderAssetGrid();
      if (inspectedAsset) renderInspectorStage();
    });
  });

  $<HTMLInputElement>('toggle-flash').addEventListener('change', (e) => {
    showFlash = (e.target as HTMLInputElement).checked;
    renderRigStage();
  });
  $<HTMLInputElement>('toggle-rig-origins').addEventListener('change', (e) => {
    showRigOrigins = (e.target as HTMLInputElement).checked;
    renderRigStage();
  });

  $<HTMLSelectElement>('ctrl-hat').addEventListener('change', (e) => {
    workingStyle.hat = (e.target as HTMLSelectElement).value as HatKind;
    renderRigStage();
  });
  $<HTMLSelectElement>('ctrl-outfit').addEventListener('change', (e) => {
    workingStyle.outfit = (e.target as HTMLSelectElement).value as OutfitKind;
    renderRigStage();
  });

  const bindRange = (id: string, prop: 'hornScale' | 'muscle' | 'beardSize', labelId: string) => {
    $<HTMLInputElement>(id).addEventListener('input', (e) => {
      const v = Number((e.target as HTMLInputElement).value);
      workingStyle[prop] = v;
      $(labelId).textContent = v.toFixed(2);
      renderRigStage();
    });
  };
  bindRange('ctrl-hornScale', 'hornScale', 'val-hornScale');
  bindRange('ctrl-muscle', 'muscle', 'val-muscle');
  bindRange('ctrl-beardSize', 'beardSize', 'val-beardSize');

  const bindCheck = (id: string, prop: 'noseRing' | 'earring' | 'drunkBlush' | 'eyePatch') => {
    $<HTMLInputElement>(id).addEventListener('change', (e) => {
      workingStyle[prop] = (e.target as HTMLInputElement).checked;
      renderRigStage();
    });
  };
  bindCheck('ctrl-noseRing', 'noseRing');
  bindCheck('ctrl-earring', 'earring');
  bindCheck('ctrl-drunkBlush', 'drunkBlush');
  bindCheck('ctrl-eyePatch', 'eyePatch');

  const colorGrid = $('color-grid');
  colorGrid.innerHTML = COLOR_TOKENS.map(
    ({ key, label }) => `
      <label class="color-chip">
        <input type="color" id="color-${key}" />
        <div>
          <span>${label}</span>
          <code id="code-${key}">#000000</code>
        </div>
      </label>`
  ).join('');

  for (const { key } of COLOR_TOKENS) {
    $<HTMLInputElement>(`color-${key}`).addEventListener('input', (e) => {
      const val = (e.target as HTMLInputElement).value;
      (workingStyle as unknown as Record<string, string>)[key] = val;
      $(`code-${key}`).textContent = val;
      renderRigStage();
    });
  }

  $('btn-reset-style').addEventListener('click', () => {
    workingStyle = cloneStyle(currentStyleKey);
    syncControlsFromStyle();
    renderRigStage();
    notify('Палитра сброшена к исходной');
  });
  $('btn-copy-palette').addEventListener('click', () => {
    void copyText(JSON.stringify(workingStyle, null, 2), 'JSON палитры скопирован');
  });
  $('btn-dl-full').addEventListener('click', () => {
    const weaponKey = selectedWeapon === 'none' ? null : `wpn-${selectedWeapon}`;
    downloadSvg(`goat-${currentStyleKey}.svg`, composeFullGoatPreviewSvg(workingStyle, weaponKey));
  });
  $('btn-dl-head').addEventListener('click', () => {
    downloadSvg(`head-${currentStyleKey}.svg`, composeCharacterPartSvg(workingStyle, 'head'));
  });
  $('btn-dl-torso').addEventListener('click', () => {
    downloadSvg(`torso-${currentStyleKey}.svg`, composeCharacterPartSvg(workingStyle, 'torso'));
  });

  syncControlsFromStyle();
  renderRigStage();
}

function buildCategoryTabs(): void {
  const counts: Partial<Record<AssetCategory, number>> = {};
  for (const item of ASSET_MANIFEST) {
    counts[item.category] = (counts[item.category] || 0) + 1;
  }
  $('nav-total-count').textContent = String(ASSET_MANIFEST.length);

  const tabs = $('category-tabs');
  const entries: Array<{ id: AssetCategory | 'all'; label: string; count: number }> = [
    { id: 'all', label: 'Все', count: ASSET_MANIFEST.length },
    ...(Object.keys(CATEGORY_LABELS) as AssetCategory[]).map((cat) => ({
      id: cat,
      label: CATEGORY_LABELS[cat],
      count: counts[cat] || 0,
    })),
  ];

  tabs.innerHTML = entries
    .map(
      (e) =>
        `<button type="button" class="cat-tab${e.id === activeCategory ? ' active' : ''}" data-cat="${e.id}">${e.label} (${e.count})</button>`
    )
    .join('');

  tabs.querySelectorAll<HTMLButtonElement>('.cat-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeCategory = (btn.dataset.cat as AssetCategory | 'all') || 'all';
      tabs.querySelectorAll('.cat-tab').forEach((b) => b.classList.toggle('active', b === btn));
      renderAssetGrid();
    });
  });
}

function renderOriginMarker(entry: SvgAssetEntry, visible: boolean): string {
  if (!visible) return '';
  const leftPct = ((entry.originX / Math.max(1, entry.width)) * 100).toFixed(2);
  const topPct = ((entry.originY / Math.max(1, entry.height)) * 100).toFixed(2);
  return `<span class="origin-marker" style="left:${leftPct}%;top:${topPct}%" title="Якорь: ${entry.originX}, ${entry.originY}"></span>`;
}

function renderAssetGrid(): void {
  const q = searchQuery.trim().toLowerCase();
  const filtered = ASSET_MANIFEST.filter((a) => {
    if (activeCategory !== 'all' && a.category !== activeCategory) return false;
    if (!q) return true;
    return (
      a.key.toLowerCase().includes(q) ||
      a.label.toLowerCase().includes(q) ||
      a.file.toLowerCase().includes(q) ||
      a.description.toLowerCase().includes(q)
    );
  });

  const grid = $('asset-grid');
  grid.innerHTML = filtered
    .map((entry) => {
      const raw = getRawSvg(entry.file);
      return `
        <button type="button" class="asset-card" data-key="${entry.key}">
          <div class="asset-thumb bg-${stageBackdrop}">
            <div class="svg-stage-box">
              ${raw}
              ${renderOriginMarker(entry, showGridOrigins)}
            </div>
          </div>
          <div class="asset-card-body">
            <div class="asset-card-title">${entry.label}</div>
            <div class="asset-card-meta">${entry.file} · ${entry.width}×${entry.height}</div>
          </div>
        </button>`;
    })
    .join('');

  grid.querySelectorAll<HTMLButtonElement>('.asset-card').forEach((card) => {
    card.addEventListener('click', () => {
      const entry = ASSET_MANIFEST.find((a) => a.key === card.dataset.key);
      if (entry) openInspector(entry);
    });
  });
}

function renderInspectorStage(): void {
  if (!inspectedAsset) return;
  const stage = $('insp-stage');
  stage.className = `inspector-stage bg-${stageBackdrop}`;
  const showMarker = $<HTMLInputElement>('insp-origin-toggle').checked;
  stage.innerHTML = `<div class="svg-stage-box">${getRawSvg(inspectedAsset.file)}${renderOriginMarker(inspectedAsset, showMarker)}</div>`;
}

function openInspector(entry: SvgAssetEntry): void {
  inspectedAsset = entry;
  $('insp-cat').textContent = CATEGORY_LABELS[entry.category];
  $('insp-title').textContent = entry.label;
  $('insp-file-path').textContent = `src/assets/svg/${entry.file}`;
  $('insp-meta').innerHTML = `
    <div><strong>Размер viewBox:</strong> ${entry.width} × ${entry.height} px · <strong>Якорь:</strong> (${entry.originX}, ${entry.originY})</div>
    <div>${entry.description}</div>`;
  $('insp-xml').textContent = getRawSvg(entry.file);
  renderInspectorStage();
  $('inspector-modal').classList.remove('hidden');
}

function closeInspector(): void {
  inspectedAsset = null;
  $('inspector-modal').classList.add('hidden');
}

function initStudio(): void {
  buildRigControls();
  buildCategoryTabs();
  renderAssetGrid();

  $<HTMLInputElement>('asset-search').addEventListener('input', (e) => {
    searchQuery = (e.target as HTMLInputElement).value;
    renderAssetGrid();
  });
  $<HTMLInputElement>('toggle-grid-origins').addEventListener('change', (e) => {
    showGridOrigins = (e.target as HTMLInputElement).checked;
    renderAssetGrid();
  });

  $('insp-close').addEventListener('click', closeInspector);
  $('inspector-modal').addEventListener('click', (e) => {
    if ((e.target as HTMLElement | null)?.id === 'inspector-modal') closeInspector();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && inspectedAsset) closeInspector();
  });
  $<HTMLInputElement>('insp-origin-toggle').addEventListener('change', renderInspectorStage);
  $('insp-copy-xml').addEventListener('click', () => {
    if (inspectedAsset) void copyText(getRawSvg(inspectedAsset.file), 'SVG XML скопирован');
  });
  $('insp-download').addEventListener('click', () => {
    if (inspectedAsset) downloadSvg(`${inspectedAsset.key}.svg`, getRawSvg(inspectedAsset.file));
  });
}

initStudio();
