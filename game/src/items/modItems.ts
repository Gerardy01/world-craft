import { ALL_BLOCKS, getBlock } from '../blocks/blocks';
import type { EquipmentSlot } from './equipmentData';
import { ALL_EQUIPMENT, getEquipment } from './items';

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

/** For finding them, in this order. */
export const ITEM_CATEGORIES = [
  'Blocks', 'Walls', 'Hand', 'Hats', 'Hair', 'Face', 'Neck', 'Clothes', 'Pants', 'Shoes', 'Back',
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

export function getCategory(itemId: number): ItemCategory {
  const equipment = getEquipment(itemId);
  if (equipment) return SLOT_CATEGORIES[equipment.slot];
  return getBlock(itemId)?.layer === 'wall' ? 'Walls' : 'Blocks';
}
