import type { InventoryStore, ItemStack } from './InventoryStore';

/** Mock of the future server: keeps the items in an array, lost on page reload. */
export class MemoryInventoryStore implements InventoryStore {
  private stacks: ItemStack[] = [];

  async load(): Promise<ItemStack[]> {
    return this.copy();
  }

  async add(itemId: number, count: number): Promise<ItemStack[]> {
    const stack = this.stacks.find((s) => s.itemId === itemId);
    if (stack) stack.count += count;
    else this.stacks.push({ itemId, count });
    return this.copy();
  }

  async remove(itemId: number, count: number): Promise<ItemStack[]> {
    const stack = this.stacks.find((s) => s.itemId === itemId);
    if (!stack || stack.count < count) throw new Error(`Not enough of item ${itemId}`);
    stack.count -= count;
    this.stacks = this.stacks.filter((s) => s.count > 0);
    return this.copy();
  }

  /** Callers must not be able to change the stored items, as with a real server. */
  private copy(): ItemStack[] {
    return this.stacks.map((stack) => ({ ...stack }));
  }
}
