export type AssetCategory =
  | 'rig'
  | 'hats'
  | 'outfits'
  | 'traits'
  | 'weapons'
  | 'pickups'
  | 'props'
  | 'world'
  | 'fx';

export interface SvgAssetEntry {
  key: string;
  file: string;
  category: AssetCategory;
  label: string;
  width: number;
  height: number;
  originX: number;
  originY: number;
  description: string;
  staticTexture?: boolean;
}

const rawModules = import.meta.glob('./svg/**/*.svg', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

export const SVG_RAW_BY_FILE: Record<string, string> = {};
for (const [fullPath, content] of Object.entries(rawModules)) {
  const normalized = fullPath.replace(/^\.\/svg\//, '');
  SVG_RAW_BY_FILE[normalized] = content;
}

export const CATEGORY_LABELS: Record<AssetCategory, string> = {
  rig: 'Базовый риг',
  hats: 'Уборы',
  outfits: 'Одежда',
  traits: 'Черты',
  weapons: 'Оружие',
  pickups: 'Трофеи',
  props: 'Мебель и бочки',
  world: 'Таверна',
  fx: 'Эффекты',
};

export const ASSET_MANIFEST: SvgAssetEntry[] = [
  // Риг
  { key: 'head-base', file: 'rig/head-base.svg', category: 'rig', label: 'Голова (база)', width: 200, height: 184, originX: 78, originY: 148, description: 'Базовый шаблон головы в профиль с рогами, бородой и слотами аксессуаров.' },
  { key: 'torso-base', file: 'rig/torso-base.svg', category: 'rig', label: 'Торс (база)', width: 140, height: 132, originX: 70, originY: 112, description: 'Базовый шаблон корпуса с мускулатурой и слотом одежды.' },
  { key: 'arm-base', file: 'rig/arm-base.svg', category: 'rig', label: 'Рука (база)', width: 56, height: 96, originX: 28, originY: 12, description: 'Шарнирная рука с копытом, переключаемыми рукавами и браслетом.' },
  { key: 'leg-base', file: 'rig/leg-base.svg', category: 'rig', label: 'Нога (база)', width: 72, height: 96, originX: 36, originY: 10, description: 'Задняя и передняя нога с раздвоенным копытом.' },

  // Головные уборы
  { key: 'hat-bandana', file: 'hats/bandana.svg', category: 'hats', label: 'Бандана', width: 200, height: 184, originX: 78, originY: 148, description: 'Повязка Кузьмы с узлом на затылке.' },
  { key: 'hat-scarf', file: 'hats/scarf.svg', category: 'hats', label: 'Шарф и лента', width: 200, height: 184, originX: 78, originY: 148, description: 'Бирюзовый шейный шарф и лента в роге Агаты.' },
  { key: 'hat-cap', file: 'hats/cap.svg', category: 'hats', label: 'Кепка-картуз', width: 200, height: 184, originX: 78, originY: 148, description: 'Кожаная кепка Фомы.' },
  { key: 'hat-chef', file: 'hats/chef.svg', category: 'hats', label: 'Колпак повара', width: 200, height: 184, originX: 78, originY: 148, description: 'Высокий белый колпак.' },
  { key: 'hat-crown', file: 'hats/crown.svg', category: 'hats', label: 'Корона барона', width: 200, height: 184, originX: 78, originY: 148, description: 'Золотая корона с самоцветами Барона Рогоносца.' },

  // Одежда
  { key: 'outfit-vest', file: 'outfits/vest.svg', category: 'outfits', label: 'Жилет со шнуровкой', width: 140, height: 132, originX: 70, originY: 112, description: 'Распахнутый жилет и пояс с латунной пряжкой.' },
  { key: 'outfit-shirt', file: 'outfits/shirt.svg', category: 'outfits', label: 'Рубаха с воротом', width: 140, height: 132, originX: 70, originY: 112, description: 'Трактирная рубаха на пуговицах.' },
  { key: 'outfit-apron', file: 'outfits/apron.svg', category: 'outfits', label: 'Китель и фартук', width: 140, height: 132, originX: 70, originY: 112, description: 'Поварской китель с красным платком.' },
  { key: 'outfit-coat', file: 'outfits/coat.svg', category: 'outfits', label: 'Бархатный сюртук', width: 140, height: 132, originX: 70, originY: 112, description: 'Парадный сюртук барона с эполетами и золотыми лацканами.' },
  { key: 'outfit-bare', file: 'outfits/bare.svg', category: 'outfits', label: 'Ремень-слинг', width: 140, height: 132, originX: 70, originY: 112, description: 'Кожаная перевязь с заклёпками поверх голого торса.' },

  // Черты и аксессуары
  { key: 'trait-nose-ring', file: 'traits/nose-ring.svg', category: 'traits', label: 'Кольцо в носу', width: 200, height: 184, originX: 78, originY: 148, description: 'Золотое кольцо в ноздре.' },
  { key: 'trait-earring', file: 'traits/earring.svg', category: 'traits', label: 'Серьга в ухе', width: 200, height: 184, originX: 78, originY: 148, description: 'Золотая серьга-кольцо на переднем ухе.' },
  { key: 'trait-drunk-blush', file: 'traits/drunk-blush.svg', category: 'traits', label: 'Хмельной румянец', width: 200, height: 184, originX: 78, originY: 148, description: 'Полуприкрытое веко и румянец на щеке.' },
  { key: 'trait-eye-patch', file: 'traits/eye-patch.svg', category: 'traits', label: 'Пиратская повязка', width: 200, height: 184, originX: 78, originY: 148, description: 'Опциональная чёрная повязка на глаз.' },
  { key: 'trait-shoulder-spikes', file: 'traits/shoulder-spikes.svg', category: 'traits', label: 'Шипы на плече', width: 140, height: 132, originX: 70, originY: 112, description: 'Шипованный наплечник вышибалы.' },

  // Оружие
  { key: 'wpn-bottle', file: 'weapons/wpn-bottle.svg', category: 'weapons', label: 'Бутылка «КОЗЁЛ»', width: 56, height: 112, originX: 28, originY: 95, description: 'Зелёная стеклянная бутылка для броска.', staticTexture: true },
  { key: 'wpn-mug', file: 'weapons/wpn-mug.svg', category: 'weapons', label: 'Дубовая кружка', width: 86, height: 92, originX: 43, originY: 78, description: 'Трактирная кружка с пенным элем.', staticTexture: true },
  { key: 'wpn-stool', file: 'weapons/wpn-stool.svg', category: 'weapons', label: 'Табурет', width: 128, height: 92, originX: 32, originY: 46, description: 'Тяжёлый деревянный табурет ближнего боя.', staticTexture: true },
  { key: 'wpn-broom', file: 'weapons/wpn-broom.svg', category: 'weapons', label: 'Швабра', width: 46, height: 176, originX: 23, originY: 44, description: 'Длинная соломенная метла с большой дистанцией.', staticTexture: true },
  { key: 'wpn-cleaver', file: 'weapons/wpn-cleaver.svg', category: 'weapons', label: 'Кухонный тесак', width: 104, height: 78, originX: 26, originY: 39, description: 'Стальной поварской тесак.', staticTexture: true },
  { key: 'wpn-rollingpin', file: 'weapons/wpn-rollingpin.svg', category: 'weapons', label: 'Скалка', width: 118, height: 44, originX: 59, originY: 22, description: 'Метательная деревянная скалка.', staticTexture: true },

  // Подбираемые предметы
  { key: 'pickup-ale', file: 'pickups/pickup-ale.svg', category: 'pickups', label: 'Кружка лечения', width: 86, height: 96, originX: 43, originY: 48, description: 'Кружка свежего эля с зелёным знаком здоровья.', staticTexture: true },
  { key: 'pickup-cheese', file: 'pickups/pickup-cheese.svg', category: 'pickups', label: 'Головка сыра', width: 76, height: 64, originX: 38, originY: 32, description: 'Восстанавливает 55 единиц здоровья.', staticTexture: true },

  // Мебель и окружение
  { key: 'barrel', file: 'props/barrel.svg', category: 'props', label: 'Пивная бочка', width: 116, height: 132, originX: 58, originY: 128, description: 'Ломается с разливом лужи скользкого эля.', staticTexture: true },
  { key: 'barrel-red', file: 'props/barrel-red.svg', category: 'props', label: 'Пороховая бочка', width: 116, height: 132, originX: 58, originY: 128, description: 'Красная бочка с фитилём и цепной детонацией.', staticTexture: true },
  { key: 'table', file: 'props/table.svg', category: 'props', label: 'Дубовый стол', width: 196, height: 132, originX: 98, originY: 125, description: 'Накрытый трактирный стол в 2.5D перспективе.', staticTexture: true },
  { key: 'table-broken', file: 'props/table-broken.svg', category: 'props', label: 'Обломки стола', width: 180, height: 52, originX: 90, originY: 26, description: 'Щепки после разрушения стола.', staticTexture: true },
  { key: 'chair', file: 'props/chair.svg', category: 'props', label: 'Стул', width: 88, height: 120, originX: 44, originY: 117, description: 'Лёгкий трактирный стул.', staticTexture: true },
  { key: 'chair-broken', file: 'props/chair-broken.svg', category: 'props', label: 'Обломки стула', width: 108, height: 40, originX: 54, originY: 20, description: 'Сломанные ножки стула на полу.', staticTexture: true },
  { key: 'barrier', file: 'props/barrier.svg', category: 'props', label: 'Козлы-заграждение', width: 96, height: 190, originX: 48, originY: 190, description: 'Ограждение арены во время заварухи.', staticTexture: true },
  { key: 'puddle-ale', file: 'props/puddle-ale.svg', category: 'props', label: 'Лужа эля', width: 200, height: 72, originX: 100, originY: 36, description: 'Скользкая лужа, сбивающая бегущих лобачей.', staticTexture: true },

  // Архитектура и декор таверны
  { key: 'wall-tile', file: 'world/wall-tile.svg', category: 'world', label: 'Стена таверны', width: 768, height: 520, originX: 0, originY: 520, description: 'Штукатурка, копоть и нижняя деревянная вагонка.', staticTexture: true },
  { key: 'beam-vertical', file: 'world/beam-vertical.svg', category: 'world', label: 'Вертикальная балка', width: 72, height: 560, originX: 36, originY: 560, description: 'Опорный брус с коваными скобами.', staticTexture: true },
  { key: 'beam-horizontal', file: 'world/beam-horizontal.svg', category: 'world', label: 'Потолочная балка', width: 1024, height: 90, originX: 0, originY: 0, description: 'Горизонтальная дубовая балка перекрытия.', staticTexture: true },
  { key: 'floor-tile', file: 'world/floor-tile.svg', category: 'world', label: 'Доски пола', width: 512, height: 256, originX: 0, originY: 0, description: 'Тайлящийся деревянный пол с гвоздями и потёртостями.', staticTexture: true },
  { key: 'floor-front', file: 'world/floor-front.svg', category: 'world', label: 'Тёмные доски пола', width: 512, height: 256, originX: 0, originY: 0, description: 'Притенённая вариация досок переднего плана.', staticTexture: true },
  { key: 'shelf-unit', file: 'world/shelf-unit.svg', category: 'world', label: 'Полка с бутылками', width: 380, height: 190, originX: 190, originY: 190, description: 'Двухъярусная барная полка со стеклом.', staticTexture: true },
  { key: 'bar-counter', file: 'world/bar-counter.svg', category: 'world', label: 'Барная стойка', width: 760, height: 190, originX: 0, originY: 190, description: 'Длинная стойка с резными панелями и латунным поручнем.', staticTexture: true },
  { key: 'sign-tavern', file: 'world/sign-tavern.svg', category: 'world', label: 'Вывеска «КОЗЁЛ»', width: 640, height: 230, originX: 320, originY: 0, description: 'Подвесная дубовая вывеска на цепях.', staticTexture: true },
  { key: 'window-arch', file: 'world/window-arch.svg', category: 'world', label: 'Арочное окно', width: 210, height: 300, originX: 105, originY: 300, description: 'Ночное окно с полумесяцем и бордовыми портьерами.', staticTexture: true },
  { key: 'painting-0', file: 'world/painting-0.svg', category: 'world', label: 'Портрет короля', width: 134, height: 164, originX: 67, originY: 82, description: 'Золочёная рама с портретом древнего козла-короля.', staticTexture: true },
  { key: 'painting-1', file: 'world/painting-1.svg', category: 'world', label: 'Морской парусник', width: 134, height: 164, originX: 67, originY: 82, description: 'Картина парусника под луной.', staticTexture: true },
  { key: 'painting-2', file: 'world/painting-2.svg', category: 'world', label: 'Натюрморт', width: 134, height: 164, originX: 67, originY: 82, description: 'Кружка эля и колбаса в раме.', staticTexture: true },
  { key: 'dartboard', file: 'world/dartboard.svg', category: 'world', label: 'Мишень дартса', width: 120, height: 120, originX: 60, originY: 60, description: 'Настенная трактирная мишень.', staticTexture: true },
  { key: 'horns-trophy', file: 'world/horns-trophy.svg', category: 'world', label: 'Охотничьи рога', width: 180, height: 140, originX: 90, originY: 70, description: 'Щит с рогатым трофеем на стене.', staticTexture: true },
  { key: 'chandelier', file: 'world/chandelier.svg', category: 'world', label: 'Люстра-колесо', width: 230, height: 180, originX: 115, originY: 0, description: 'Подвесное дубовое колесо со свечами.', staticTexture: true },
  { key: 'fireplace', file: 'world/fireplace.svg', category: 'world', label: 'Каменный камин', width: 360, height: 340, originX: 180, originY: 340, description: 'Кирпичный очаг с решёткой и дровами.', staticTexture: true },
  { key: 'flame-0', file: 'world/flame-0.svg', category: 'world', label: 'Пламя (кадр 1)', width: 90, height: 130, originX: 45, originY: 130, description: 'Языки огня камина, фаза 1.', staticTexture: true },
  { key: 'flame-1', file: 'world/flame-1.svg', category: 'world', label: 'Пламя (кадр 2)', width: 90, height: 130, originX: 45, originY: 130, description: 'Языки огня камина, фаза 2.', staticTexture: true },
  { key: 'flame-2', file: 'world/flame-2.svg', category: 'world', label: 'Пламя (кадр 3)', width: 90, height: 130, originX: 45, originY: 130, description: 'Языки огня камина, фаза 3.', staticTexture: true },
  { key: 'spec-body-a', file: 'world/spec-body-a.svg', category: 'world', label: 'Зритель (синий)', width: 120, height: 160, originX: 60, originY: 160, description: 'Упрощённый козёл-зритель для фона.', staticTexture: true },
  { key: 'spec-body-b', file: 'world/spec-body-b.svg', category: 'world', label: 'Зритель (красный)', width: 120, height: 160, originX: 60, originY: 160, description: 'Второй вариант фонового зрителя.', staticTexture: true },
  { key: 'spec-arm', file: 'world/spec-arm.svg', category: 'world', label: 'Рука с кружкой', width: 38, height: 92, originX: 19, originY: 80, description: 'Поднимающаяся рука зрителя с элем.', staticTexture: true },

  // Эффекты и индикаторы
  { key: 'glow-radial', file: 'fx/glow-radial.svg', category: 'fx', label: 'Тёплое свечение', width: 256, height: 256, originX: 128, originY: 128, description: 'Аддитивный ореол ламп, каминов и трофеев.', staticTexture: true },
  { key: 'moonbeam', file: 'fx/moonbeam.svg', category: 'fx', label: 'Лунный луч', width: 300, height: 640, originX: 150, originY: 0, description: 'Косой луч света из арочных окон.', staticTexture: true },
  { key: 'shadow', file: 'fx/shadow.svg', category: 'fx', label: 'Тень на полу', width: 140, height: 52, originX: 70, originY: 26, description: 'Мягкая овальная тень под бойцами и снарядами.', staticTexture: true },
  { key: 'ring-shock', file: 'fx/ring-shock.svg', category: 'fx', label: 'Волна игрока', width: 256, height: 256, originX: 128, originY: 128, description: 'Золотистое ударное кольцо спецприёма.', staticTexture: true },
  { key: 'ring-danger', file: 'fx/ring-danger.svg', category: 'fx', label: 'Опасная волна', width: 256, height: 256, originX: 128, originY: 128, description: 'Красная волна вышибалы и барона — перепрыгивается.', staticTexture: true },
  { key: 'aura-ring', file: 'fx/aura-ring.svg', category: 'fx', label: 'Аура ярости', width: 256, height: 256, originX: 128, originY: 128, description: 'Крутящееся кольцо полной Ярости и босса.', staticTexture: true },
  { key: 'warn-circle', file: 'fx/warn-circle.svg', category: 'fx', label: 'Зона падения', width: 256, height: 256, originX: 128, originY: 128, description: 'Красный круг приземления или дождя бутылок.', staticTexture: true },
  { key: 'warn-lane', file: 'fx/warn-lane.svg', category: 'fx', label: 'Полоса тарана', width: 256, height: 76, originX: 0, originY: 38, description: 'Телеграф линии разбега Лобача и Барона.', staticTexture: true },
  { key: 'chevron', file: 'fx/chevron.svg', category: 'fx', label: 'Стрелка «ВПРАВО»', width: 100, height: 76, originX: 50, originY: 38, description: 'Указатель перехода к следующей зоне.', staticTexture: true },
  { key: 'fx-dot', file: 'fx/fx-dot.svg', category: 'fx', label: 'Искра-пыльца', width: 32, height: 32, originX: 16, originY: 16, description: 'Мягкая светящаяся частица.', staticTexture: true },
  { key: 'fx-smoke', file: 'fx/fx-smoke.svg', category: 'fx', label: 'Дым / пыль', width: 56, height: 56, originX: 28, originY: 28, description: 'Клуб пыли от рывка, прыжка и взрыва.', staticTexture: true },
  { key: 'fx-spark', file: 'fx/fx-spark.svg', category: 'fx', label: 'Шлейф удара', width: 56, height: 18, originX: 28, originY: 9, description: 'Быстрая искра попадания.', staticTexture: true },
  { key: 'fx-splinter', file: 'fx/fx-splinter.svg', category: 'fx', label: 'Щепка', width: 46, height: 14, originX: 23, originY: 7, description: 'Обломок дерева при разрушении мебели.', staticTexture: true },
  { key: 'fx-glass', file: 'fx/fx-glass.svg', category: 'fx', label: 'Осколок стекла', width: 26, height: 26, originX: 13, originY: 13, description: 'Осколок разбитой бутылки.', staticTexture: true },
  { key: 'fx-foam', file: 'fx/fx-foam.svg', category: 'fx', label: 'Пена эля', width: 32, height: 32, originX: 16, originY: 16, description: 'Брызги пивной пены.', staticTexture: true },
  { key: 'fx-star', file: 'fx/fx-star.svg', category: 'fx', label: 'Звёздочка удара', width: 44, height: 44, originX: 22, originY: 22, description: 'Оглушение и комиксный блеск.', staticTexture: true },
  { key: 'fx-drop', file: 'fx/fx-drop.svg', category: 'fx', label: 'Капля эля', width: 24, height: 30, originX: 12, originY: 15, description: 'Золотистая капля при разливе.', staticTexture: true },
  { key: 'fx-flame', file: 'fx/fx-flame.svg', category: 'fx', label: 'Частица огня', width: 36, height: 48, originX: 18, originY: 24, description: 'Язычок пламени фитиля и взрыва.', staticTexture: true },
];

export function getRawSvg(file: string): string {
  const raw = SVG_RAW_BY_FILE[file];
  if (!raw) {
    throw new Error(`Missing SVG asset: ${file}`);
  }
  return raw;
}
