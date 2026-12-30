import { getStats } from '../items/items';
import type { PlayerStats } from '../items/stats';
import type { ItemStack } from '../net/protocol';

/**
 * The player's items. The server decides what those are; blocks that were just placed
 * are already taken off here, so that playing doesn't wait for its answer.
 */
export class Inventory {
  private readonly onChange: (stacks: readonly ItemStack[]) => void;
  /** As last heard from the server. */
  private known: ItemStack[] = [];
  /** Number of items used that the server hasn't answered to yet, by item id. */
  private used = new Map<number, number>();

  constructor(onChange: (stacks: readonly ItemStack[]) => void) {
    this.onChange = onChange;
  }

  count(itemId: number): number {
    const known = this.known.find((stack) => stack.itemId === itemId)?.count ?? 0;
    return Math.max(known - (this.used.get(itemId) ?? 0), 0);
  }

  /** Ids of the items the player has equipped. */
  get equipped(): number[] {
    return this.known.filter(({ equipped }) => equipped).map(({ itemId }) => itemId);
  }

  get stats(): PlayerStats {
    return getStats(this.equipped);
  }

  /** What the server says the player has. */
  update(stacks: ItemStack[]): void {
    this.known = stacks;
    this.changed();
  }

  /** Uses one item, while asking the server. Once that answers, call `answered`. */
  use(itemId: number): void {
    this.used.set(itemId, (this.used.get(itemId) ?? 0) + 1);
    this.changed();
  }

  answered(itemId: number, stacks: ItemStack[]): void {
    this.used.set(itemId, (this.used.get(itemId) ?? 0) - 1);
    this.update(stacks);
  }

  /** Starts over, no longer expecting any answers. */
  reset(stacks: ItemStack[]): void {
    this.used.clear();
    this.update(stacks);
  }

  private changed(): void {
    this.onChange(
      this.known
        .map((stack) => ({ ...stack, count: this.count(stack.itemId) }))
        .filter(({ count }) => count > 0),
    );
  }
}
