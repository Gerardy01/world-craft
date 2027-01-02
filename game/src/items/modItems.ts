// Which items moderators can add is up to the server, in its items/modItems.ts.

/** For finding items, in this order. The server has the same. */
export const ITEM_CATEGORIES = [
  'Blocks', 'Walls', 'Seeds', 'Hand', 'Hats', 'Hair', 'Face', 'Neck', 'Clothes', 'Pants', 'Shoes', 'Back',
] as const;
export type ItemCategory = (typeof ITEM_CATEGORIES)[number];

/** How many gems moderators can add to their own at a time. */
export const MOD_GEMS: readonly number[] = [100, 1000, 10000];
