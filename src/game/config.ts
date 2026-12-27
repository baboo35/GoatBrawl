export const FONT_DISPLAY = "'Russo One', 'Arial Black', 'DejaVu Sans', sans-serif";
export const FONT_SERIF = "'Cormorant Unicase', 'Liberation Serif', 'DejaVu Serif', Georgia, serif";
export const FONT_SANS = "'Trebuchet MS', 'DejaVu Sans', system-ui, sans-serif";

export const WORLD = {
  width: 4400,
  minY: 430,
  maxY: 646,
  gravity: 1380,
  fixedStep: 1 / 60,
} as const;

export type OutfitKind = 'vest' | 'shirt' | 'apron' | 'coat' | 'bare';
export type HatKind = 'bandana' | 'scarf' | 'cap' | 'chef' | 'crown' | 'spikes' | 'none';

export interface GoatStyle {
  fur: string;
  furLight: string;
  furDark: string;
  muzzle: string;
  beard: string;
  horn: string;
  hornDark: string;
  hornTip: string;
  hoof: string;
  ink: string;
  outfit: OutfitKind;
  cloth: string;
  clothDark: string;
  accent: string;
  hat: HatKind;
  hatColor?: string;
  noseRing: boolean;
  earring: boolean;
  hornScale: number;
  muscle: number;
  beardSize: number;
  drunkBlush?: boolean;
  eyePatch?: boolean;
}

export type StyleKey =
  | 'kuzma'
  | 'agata'
  | 'foma'
  | 'drunk'
  | 'charger'
  | 'chef'
  | 'bruiser'
  | 'boss'
  | 'patronA'
  | 'patronB';

// Палитры SVG-козлов: шерсть, рога, одежда и аксессуары.
export const STYLES: Record<StyleKey, GoatStyle> = {
  kuzma: {
    fur: '#e8d3a7', furLight: '#f8ecd0', furDark: '#b99868', muzzle: '#ead7b4', beard: '#f2e4c4',
    horn: '#d9c399', hornDark: '#8f744d', hornTip: '#5d4528', hoof: '#3a281d', ink: '#24140e',
    outfit: 'vest', cloth: '#a83226', clothDark: '#6e1d14', accent: '#f0b84c',
    hat: 'bandana', hatColor: '#c93828', noseRing: false, earring: true, hornScale: 1.05, muscle: 1.0, beardSize: 1.0,
  },
  agata: {
    fur: '#d8b98c', furLight: '#f1dab6', furDark: '#a07a50', muzzle: '#ecd2ab', beard: '#c59d6b',
    horn: '#e5cfa4', hornDark: '#9b7b4f', hornTip: '#5d4528', hoof: '#38251b', ink: '#24140e',
    outfit: 'shirt', cloth: '#2e7d76', clothDark: '#1d524d', accent: '#f0b84c',
    hat: 'scarf', hatColor: '#2f8f86', noseRing: true, earring: true, hornScale: 0.92, muscle: 0.88, beardSize: 0.55,
  },
  foma: {
    fur: '#9c7854', furLight: '#c5a07a', furDark: '#6b4c31', muzzle: '#c7a886', beard: '#6d4b2f',
    horn: '#bfa77d', hornDark: '#77603d', hornTip: '#3f2f1c', hoof: '#261a13', ink: '#24140e',
    outfit: 'bare', cloth: '#5a3d26', clothDark: '#3a2516', accent: '#d49a3a',
    hat: 'cap', hatColor: '#4f3420', noseRing: true, earring: false, hornScale: 1.18, muscle: 1.24, beardSize: 1.35,
  },
  drunk: {
    fur: '#b98f68', furLight: '#dab694', furDark: '#835d3d', muzzle: '#dfbca0', beard: '#8a5d38',
    horn: '#cbb28a', hornDark: '#826946', hornTip: '#4b3720', hoof: '#2e1f17', ink: '#24140e',
    outfit: 'shirt', cloth: '#667b46', clothDark: '#3f512b', accent: '#c9a24b',
    hat: 'none', noseRing: false, earring: false, hornScale: 0.95, muscle: 1.02, beardSize: 1.05, drunkBlush: true,
  },
  charger: {
    fur: '#8f7564', furLight: '#b69a86', furDark: '#5e483b', muzzle: '#b99b86', beard: '#4e3b2e',
    horn: '#d9c18e', hornDark: '#8a6e3f', hornTip: '#3e2c14', hoof: '#221811', ink: '#24140e',
    outfit: 'vest', cloth: '#7a2c22', clothDark: '#4d1912', accent: '#d6a044',
    hat: 'none', noseRing: true, earring: false, hornScale: 1.45, muscle: 1.12, beardSize: 1.0,
  },
  chef: {
    fur: '#efe6d5', furLight: '#fffaf0', furDark: '#bfae96', muzzle: '#f2d8c6', beard: '#d6c7ae',
    horn: '#c6b18c', hornDark: '#7d6848', hornTip: '#4a3822', hoof: '#34251c', ink: '#24140e',
    outfit: 'apron', cloth: '#e8e2d4', clothDark: '#b5ab98', accent: '#b93428',
    hat: 'chef', hatColor: '#f6f2e8', noseRing: false, earring: false, hornScale: 0.85, muscle: 1.04, beardSize: 0.8,
  },
  bruiser: {
    fur: '#4f3b31', furLight: '#765c4d', furDark: '#2e211b', muzzle: '#8d7261', beard: '#261b16',
    horn: '#8f7a5d', hornDark: '#52422e', hornTip: '#241b11', hoof: '#17110d', ink: '#1d110b',
    outfit: 'bare', cloth: '#33221b', clothDark: '#211611', accent: '#d0492f',
    hat: 'spikes', hatColor: '#4a2a20', noseRing: true, earring: false, hornScale: 1.25, muscle: 1.28, beardSize: 1.2,
  },
  boss: {
    fur: '#5d3324', furLight: '#8c5239', furDark: '#351b12', muzzle: '#b07e63', beard: '#2b150d',
    horn: '#f0c664', hornDark: '#a87523', hornTip: '#5e3c0e', hoof: '#22150e', ink: '#1d0f08',
    outfit: 'coat', cloth: '#6f1d2c', clothDark: '#44101c', accent: '#f2c14e',
    hat: 'crown', hatColor: '#f2c14e', noseRing: true, earring: true, hornScale: 1.42, muscle: 1.22, beardSize: 1.3,
  },
  patronA: {
    fur: '#d6be98', furLight: '#efe0c2', furDark: '#a38762', muzzle: '#ecd8b8', beard: '#b79b74',
    horn: '#d4be92', hornDark: '#8c7249', hornTip: '#524027', hoof: '#332218', ink: '#24140e',
    outfit: 'shirt', cloth: '#4a647d', clothDark: '#2f4154', accent: '#d8ab4e',
    hat: 'none', noseRing: false, earring: false, hornScale: 1, muscle: 1, beardSize: 0.9,
  },
  patronB: {
    fur: '#8b6a4e', furLight: '#b39070', furDark: '#5c422d', muzzle: '#b9987a', beard: '#543a24',
    horn: '#bfa77e', hornDark: '#765f3d', hornTip: '#3e2d1a', hoof: '#261911', ink: '#24140e',
    outfit: 'vest', cloth: '#7d4c28', clothDark: '#4f2d15', accent: '#d6a34b',
    hat: 'none', noseRing: false, earring: false, hornScale: 1.1, muscle: 1, beardSize: 1.1,
  },
};

export interface CharacterDef {
  id: string;
  name: string;
  role: string;
  style: StyleKey;
  maxHp: number;
  speed: number;
  power: number;
  attackSpeed: number;
  scale: number;
  specialType: 'spin' | 'slam';
  specialName: string;
  specialDesc: string;
  stats: { hp: number; pow: number; spd: number };
}

export const CHARACTERS: CharacterDef[] = [
  {
    id: 'kuzma', name: 'Кузьма Рыжий', role: 'Ровный завсегдатай',
    style: 'kuzma', maxHp: 130, speed: 285, power: 1.0, attackSpeed: 1.0, scale: 1.0,
    specialType: 'spin', specialName: '«Роговой вихрь»',
    specialDesc: 'Крутится как бешеная юла на копытах, снося всех вокруг на радиусе трёх столов.',
    stats: { hp: 0.75, pow: 0.75, spd: 0.75 },
  },
  {
    id: 'agata', name: 'Агата Метёлка', role: 'Быстрая и вёрткая',
    style: 'agata', maxHp: 110, speed: 335, power: 0.88, attackSpeed: 1.2, scale: 0.96,
    specialType: 'spin', specialName: '«Карусель пенная»',
    specialDesc: 'Молниеносный вихрь длиннее обычного: быстро входит, крутится и выходит без царапины.',
    stats: { hp: 0.58, pow: 0.62, spd: 0.98 },
  },
  {
    id: 'foma', name: 'Фома Бочка', role: 'Тяжёлый копытный',
    style: 'foma', maxHp: 165, speed: 245, power: 1.26, attackSpeed: 0.88, scale: 1.08,
    specialType: 'slam', specialName: '«Рогатый гром»',
    specialDesc: 'Подпрыгивает и бьёт копытами об пол — расходящиеся ударные волны сшибают всю залу.',
    stats: { hp: 1.0, pow: 1.0, spd: 0.55 },
  },
];

export type EnemyTypeKey = 'drunk' | 'charger' | 'chef' | 'bruiser' | 'boss';

export interface EnemyDef {
  name: string;
  style: StyleKey;
  maxHp: number;
  speed: number;
  power: number;
  attackSpeed: number;
  scale: number;
  score: number;
  ai: EnemyTypeKey;
  boss?: boolean;
}

export const ENEMY_TYPES: Record<EnemyTypeKey, EnemyDef> = {
  drunk: { name: 'Пьяный козёл', style: 'drunk', maxHp: 56, speed: 175, power: 1.0, attackSpeed: 1.0, scale: 1.0, score: 180, ai: 'drunk' },
  charger: { name: 'Лобач', style: 'charger', maxHp: 78, speed: 165, power: 1.15, attackSpeed: 1.0, scale: 1.1, score: 300, ai: 'charger' },
  chef: { name: 'Повар с тесаком', style: 'chef', maxHp: 92, speed: 195, power: 1.2, attackSpeed: 0.95, scale: 1.04, score: 360, ai: 'chef' },
  bruiser: { name: 'Вышибала', style: 'bruiser', maxHp: 130, speed: 140, power: 1.3, attackSpeed: 0.9, scale: 1.22, score: 500, ai: 'bruiser' },
  boss: { name: 'Барон Рогоносец', style: 'boss', maxHp: 760, speed: 205, power: 1.35, attackSpeed: 1.05, scale: 1.36, score: 3000, ai: 'boss', boss: true },
};

export type WeaponKey = 'bottle' | 'mug' | 'stool' | 'broom' | 'cleaver' | 'rollingpin';

export interface WeaponDef {
  name: string;
  kind: 'throw' | 'melee';
  dmg: number;
  durability: number;
  range: number;
  projSpeed?: number;
  texture: string;
  scale: number;
}

export const WEAPONS: Record<WeaponKey, WeaponDef> = {
  bottle: { name: 'Бутылка', kind: 'throw', dmg: 32, durability: 1, range: 110, projSpeed: 860, texture: 'wpn-bottle', scale: 0.95 },
  mug: { name: 'Кружка эля', kind: 'throw', dmg: 26, durability: 1, range: 106, projSpeed: 780, texture: 'wpn-mug', scale: 1.0 },
  stool: { name: 'Табурет', kind: 'melee', dmg: 25, durability: 8, range: 144, texture: 'wpn-stool', scale: 1.0 },
  broom: { name: 'Швабра', kind: 'melee', dmg: 19, durability: 10, range: 162, texture: 'wpn-broom', scale: 1.0 },
  cleaver: { name: 'Кухонный тесак', kind: 'melee', dmg: 31, durability: 10, range: 124, texture: 'wpn-cleaver', scale: 1.0 },
  rollingpin: { name: 'Скалка', kind: 'throw', dmg: 28, durability: 1, range: 110, projSpeed: 820, texture: 'wpn-rollingpin', scale: 1.0 },
};

export interface ZoneDef {
  left: number;
  right: number;
  triggerX: number;
  title: string;
  sub: string;
  tip: string;
  groups: EnemyTypeKey[][];
}

export const ZONES: ZoneDef[] = [
  {
    left: 60, right: 880, triggerX: 0, title: 'Заваруха у стойки', sub: 'Помни: бутылка в руке летает дальше, чем кулак!',
    tip: 'J — серия из трёх ударов. Третий бьёт на вылет!',
    groups: [['drunk', 'drunk'], ['drunk', 'charger'], ['drunk']],
  },
  {
    left: 930, right: 1780, triggerX: 960, title: 'Жар у камина', sub: 'Разогрей публику и не подходи к красным бочкам вплотную',
    tip: 'Лобач замахивается с красной полосой. Замани его в лужу пива или подставь стол!',
    groups: [['charger', 'drunk'], ['chef', 'drunk'], ['charger']],
  },
  {
    left: 1830, right: 2680, triggerX: 1860, title: 'Банкетный разгром', sub: 'Повар с тесаком хочет подать тебя к столу',
    tip: 'Space — прыжок. Красные кольца ударной волны перепрыгиваются на лету.',
    groups: [['chef', 'drunk', 'drunk'], ['bruiser'], ['charger', 'drunk']],
  },
  {
    left: 2730, right: 3520, triggerX: 2760, title: 'Последний круг', sub: 'Перед бароном ещё немного пошуметь',
    tip: 'Полная шкала Ярости (E) — твой шанс выйти из окружения без потерь.',
    groups: [['bruiser', 'charger'], ['chef', 'drunk', 'drunk'], ['bruiser', 'drunk']],
  },
  {
    left: 3580, right: 4340, triggerX: 3610, title: 'Барон Рогоносец', sub: 'Хозяин зала не любит, когда бьют посуду. Особенно его',
    tip: 'Прыгай через кольцевые волны барона, бей бутылки в полёте и держись подальше от полосы тарана!',
    groups: [['boss']],
  },
];

export type DifficultyKey = 'normal' | 'hot';

export interface DifficultyDef {
  label: string;
  enemyHp: number;
  enemyDmg: number;
  scoreMult: number;
}

export const DIFFICULTY: Record<DifficultyKey, DifficultyDef> = {
  normal: { label: 'Обычная кружка', enemyHp: 1.0, enemyDmg: 1.0, scoreMult: 1.0 },
  hot: { label: 'Кипяток', enemyHp: 1.2, enemyDmg: 1.25, scoreMult: 1.35 },
};
