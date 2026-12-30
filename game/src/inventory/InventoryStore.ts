export interface ItemStack {
  /** Items are blocks for now, so this is a block id. */
  itemId: number;
  count: number;
}

/**
 * Where a player's inventory lives. Async because this will be the server; until
 * then MemoryInventoryStore stands in for it. Changes return the new contents.
 */
export interface InventoryStore {
  load(): Promise<ItemStack[]>;
  add(itemId: number, count: number): Promise<ItemStack[]>;
  /** Rejects if there are not enough items. */
  remove(itemId: number, count: number): Promise<ItemStack[]>;
}
