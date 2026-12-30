import type { InventoryStore, ItemStack } from './InventoryStore';

/**
 * The player's items as the game sees them. Changes show immediately and are sent to
 * the store, whose answer then wins, so playing doesn't wait for the network.
 */
export class Inventory {
  private readonly store: InventoryStore;
  private readonly onChange: (stacks: readonly ItemStack[]) => void;
  private stacks: ItemStack[] = [];
  /** Requests still waiting for an answer. */
  private pending = 0;

  constructor(store: InventoryStore, onChange: (stacks: readonly ItemStack[]) => void) {
    this.store = store;
    this.onChange = onChange;
    void this.sync(store.load());
  }

  count(itemId: number): number {
    return this.stacks.find((s) => s.itemId === itemId)?.count ?? 0;
  }

  add(itemId: number, count = 1): void {
    this.change(itemId, count);
    void this.sync(this.store.add(itemId, count));
  }

  /** Returns false, changing nothing, if there are not enough items. */
  remove(itemId: number, count = 1): boolean {
    if (this.count(itemId) < count) return false;
    this.change(itemId, -count);
    void this.sync(this.store.remove(itemId, count));
    return true;
  }

  private change(itemId: number, amount: number): void {
    const stack = this.stacks.find((s) => s.itemId === itemId);
    if (stack) stack.count += amount;
    else this.stacks.push({ itemId, count: amount });
    this.replace(this.stacks.filter((s) => s.count > 0));
  }

  private async sync(request: Promise<ItemStack[]>): Promise<void> {
    this.pending++;
    let stacks: ItemStack[] | undefined;
    try {
      stacks = await request;
    } catch (error) {
      console.warn('Inventory request failed', error);
    }
    this.pending--;
    // Earlier answers don't include the changes still on their way.
    if (this.pending > 0) return;
    if (stacks) this.replace(stacks);
    else await this.reload();
  }

  /** Drops changes the store refused. */
  private async reload(): Promise<void> {
    try {
      const stacks = await this.store.load();
      if (this.pending === 0) this.replace(stacks);
    } catch (error) {
      console.warn('Could not load the inventory', error);
    }
  }

  private replace(stacks: ItemStack[]): void {
    this.stacks = stacks;
    this.onChange(stacks);
  }
}
