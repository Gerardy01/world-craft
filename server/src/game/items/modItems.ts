import { ALL_BLOCKS } from '@/game/blocks/blocks';
import { ALL_EQUIPMENT } from '@/game/items/items';

/**
 * What moderators can add to their items, and how many at a time. Not the blocks that can't be broken:
 * once placed, nobody could remove them. Nor what is not an item.
 */
export const MOD_ITEMS: readonly { itemId: number; count: number }[] = [
  ...ALL_EQUIPMENT.map(({ id }) => ({ itemId: id, count: 1 })),
  ...ALL_BLOCKS.filter(({ breakable, isItem }) => breakable && isItem).map(({ id }) => ({ itemId: id, count: 10 })),
];

/** How many gems moderators can add to their own at a time. */
export const MOD_GEMS: readonly number[] = [100, 1000, 10000];
