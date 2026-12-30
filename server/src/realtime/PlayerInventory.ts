import { getEquipment, getStats } from '@/game/items/items';
import type { PlayerStats } from '@/game/items/stats';
import type { ItemStack } from '@/game/protocol';

/** What a player carries. */
export class PlayerInventory {
  /** Whether there are changes to save */
  dirty = false;
  /** Whether the player is in a world */
  inUse = false;

  constructor(
    readonly accountId: string,
    private items: ItemStack[]
  ) {}

  get stacks(): ItemStack[] {
    return this.items.map((stack) => ({ ...stack }));
  }

  count(itemId: number): number {
    return this.items.find((stack) => stack.itemId === itemId)?.count ?? 0;
  }

  /** Ids of the items the player has equipped */
  get equipped(): number[] {
    return this.items.filter(({ equipped }) => equipped).map(({ itemId }) => itemId);
  }

  get stats(): PlayerStats {
    return getStats(this.equipped);
  }

  /** Returns false, changing nothing, if the player doesn't have this or it can't be equipped */
  setEquipped(itemId: number, equipped: boolean): boolean {
    const equipment = getEquipment(itemId);
    const stack = this.items.find((other) => other.itemId === itemId);
    if (!equipment || !stack) return false;
    if (equipped) {
      // It takes the place of what was there
      for (const other of this.items) {
        if (getEquipment(other.itemId)?.slot === equipment.slot) other.equipped = false;
      }
    }
    stack.equipped = equipped;
    this.dirty = true;
    return true;
  }

  add(itemId: number, count: number): void {
    const stack = this.items.find((other) => other.itemId === itemId);
    if (stack) stack.count += count;
    else this.items.push({ itemId, count, equipped: false });
    this.dirty = true;
  }

  /** Returns false, changing nothing, if there are not enough items */
  remove(itemId: number, count: number): boolean {
    const stack = this.items.find((other) => other.itemId === itemId);
    if (!stack || stack.count < count) return false;
    stack.count -= count;
    this.items = this.items.filter((other) => other.count > 0);
    this.dirty = true;
    return true;
  }
}
