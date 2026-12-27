import type { DifficultyKey } from './config';

const KEY = 'goatbrawl.save.v1';

export type TouchMode = 'auto' | 'on' | 'off';

export interface SaveData {
  version: 1;
  bestScore: number;
  bestCombo: number;
  wins: number;
  selectedChar: number;
  difficulty: DifficultyKey;
  muted: boolean;
  touchMode: TouchMode;
}

const DEFAULTS: Readonly<SaveData> = Object.freeze({
  version: 1,
  bestScore: 0,
  bestCombo: 0,
  wins: 0,
  selectedChar: 0,
  difficulty: 'normal',
  muted: false,
  touchMode: 'auto',
});

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULTS };
    const parsed = JSON.parse(raw) as Partial<SaveData> | null;
    if (!parsed || typeof parsed !== 'object' || parsed.version !== 1) return { ...DEFAULTS };
    return {
      version: 1,
      bestScore: Number.isFinite(parsed.bestScore) && (parsed.bestScore ?? 0) >= 0 ? Math.floor(parsed.bestScore!) : 0,
      bestCombo: Number.isFinite(parsed.bestCombo) && (parsed.bestCombo ?? 0) >= 0 ? Math.floor(parsed.bestCombo!) : 0,
      wins: Number.isFinite(parsed.wins) && (parsed.wins ?? 0) >= 0 ? Math.floor(parsed.wins!) : 0,
      selectedChar: Number.isInteger(parsed.selectedChar) && (parsed.selectedChar ?? 0) >= 0 && (parsed.selectedChar ?? 0) <= 2 ? parsed.selectedChar! : 0,
      difficulty: parsed.difficulty === 'hot' ? 'hot' : 'normal',
      muted: Boolean(parsed.muted),
      touchMode: parsed.touchMode === 'on' || parsed.touchMode === 'off' ? parsed.touchMode : 'auto',
    };
  } catch {
    return { ...DEFAULTS };
  }
}

export function writeSave(data: SaveData): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    // Приватный режим / запрет хранилища — игра продолжает работать без сохранения.
  }
}
