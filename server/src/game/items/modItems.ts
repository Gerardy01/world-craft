import type { Block } from '@/game/blocks/Block';
import { ALL_BLOCKS } from '@/game/blocks/blocks';
import type { EquipmentSlot } from '@/game/items/equipmentData';
import { ALL_EQUIPMENT } from '@/game/items/items';
import type { ModItemPage } from '@/game/protocol';

/** For finding items. The game shows them in this order, and has the same in its items/modItems.ts. */
export const ITEM_CATEGORIES = [
  'Blocks', 'Walls', 'Seeds', 'Hand', 'Hats', 'Hair', 'Face', 'Neck', 'Clothes', 'Pants', 'Shoes', 'Back',
] as const;
export type ItemCategory = (typeof ITEM_CATEGORIES)[number];

const SLOT_CATEGORIES: Record<EquipmentSlot, ItemCategory> = {
  hand: 'Hand',
  hat: 'Hats',
  hair: 'Hair',
  face: 'Face',
  neck: 'Neck',
  clothes: 'Clothes',
  pants: 'Pants',
  shoes: 'Shoes',
  back: 'Back',
};

function getBlockCategory({ grows, layer }: Block): ItemCategory {
  if (grows) return 'Seeds';
  return layer === 'wall' ? 'Walls' : 'Blocks';
}

interface ModItem {
  itemId: number;
  /** How many at a time */
  count: number;
  name: string;
  category: ItemCategory;
}

/**
 * What moderators can add to their items, by id. Not the blocks that can't be broken:
 * once placed, nobody could remove them. Nor what is not an item.
 */
export const MOD_ITEMS: readonly ModItem[] = [
  ...ALL_BLOCKS.filter(({ breakable, isItem }) => breakable && isItem).map(
    (block): ModItem => ({ itemId: block.id, count: 10, name: block.itemName, category: getBlockCategory(block) })
  ),
  ...ALL_EQUIPMENT.map(
    ({ id, name, slot }): ModItem => ({ itemId: id, count: 1, name, category: SLOT_CATEGORIES[slot] })
  ),
].sort((a, b) => a.itemId - b.itemId);

/** How many items are in a ModItemPage at most */
const PAGE_SIZE = 24;

export interface ModItemQuery {
  /** Part of the name, or empty for all */
  search: string;
  /** All of them by default */
  category?: ItemCategory;
  /** `nextCursor` of the page before this one. The first page by default. */
  cursor?: number;
}

/** One page of MOD_ITEMS. The cursor is the id of the last item before it, so that new items don't shift the pages. */
export function findModItems({ search, category, cursor = 0 }: ModItemQuery): ModItemPage {
  const words = search.trim().toLowerCase();
  const found = MOD_ITEMS.filter(
    (item) =>
      item.itemId > cursor &&
      (category === undefined || item.category === category) &&
      item.name.toLowerCase().includes(words)
  );
  const items = found.slice(0, PAGE_SIZE).map(({ itemId, count }) => ({ itemId, count }));
  return { items, nextCursor: found.length > PAGE_SIZE ? items[PAGE_SIZE - 1].itemId : null };
}

/** How many gems moderators can add to their own at a time. */
export const MOD_GEMS: readonly number[] = [100, 1000, 10000];
