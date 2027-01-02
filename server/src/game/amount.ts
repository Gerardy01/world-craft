/**
 * How many of something there are, which is different every time. For example `{ min: 2, max: 15 }` is always some,
 * from 2 to 15.
 */
export interface Amount {
  /** The fewest it can be, as far as there are any. Defaults to 1. */
  min?: number;
  /** The most it can be */
  max: number;
  /** How often there are any at all, from 0 (never) to 1 (always). Defaults to 1. */
  chance?: number;
  /**
   * How rare the larger amounts are, as far as there are any. With 1, every amount from `min` to `max` is as likely;
   * the higher, the more often it is only a few. Defaults to 2: then from 1 to 2, it is 1 in 71% of the cases.
   */
  rarity?: number;
}

const DEFAULT_RARITY = 2;

/** `random` returns a number from 0 up to, but not including, 1 */
export function rollAmount(
  { min = 1, max, chance = 1, rarity = DEFAULT_RARITY }: Amount,
  random = Math.random
): number {
  if (random() >= chance) return 0;
  return min + Math.floor(random() ** rarity * (max - min + 1));
}
