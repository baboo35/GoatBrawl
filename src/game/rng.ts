// Детерминированный PRNG (mulberry32) — никакого Math.random() в игровом цикле.

export interface Rng {
  readonly seed: number;
  next(): number;
  range(min: number, max: number): number;
  int(min: number, max: number): number;
  sign(): -1 | 1;
  pick<T>(arr: readonly T[]): T;
  chance(p: number): boolean;
}

export function hashSeed(value: unknown): number {
  const str = String(value ?? 'goatbrawl');
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function createRng(seed: number | string = 1337): Rng {
  let a = (typeof seed === 'number' ? seed : hashSeed(seed)) >>> 0;
  const next = (): number => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    get seed() { return a >>> 0; },
    next,
    range(min: number, max: number) { return min + (max - min) * next(); },
    int(min: number, max: number) { return Math.floor(min + (max - min + 1) * next()); },
    sign() { return next() < 0.5 ? -1 : 1; },
    pick<T>(arr: readonly T[]): T { return arr[Math.floor(next() * arr.length) % arr.length]; },
    chance(p: number) { return next() < p; },
  };
}
