import { MAX_GEMS, MAX_ITEM_COUNT } from '@/game/config';
import { getEquipment, getStats } from '@/game/items/items';
import type { PlayerStats } from '@/game/items/stats';
import type { ItemStack } from '@/game/protocol';
import type { ShopOffer } from '@/game/shop/offers';

/** What a player carries, and their gems. */
export class PlayerInventory {
  /** Whether there are changes to save */
  dirty = false;
  /** Whether the player is in a world */
  inUse = false;

  constructor(
    readonly accountId: string,
    private items: ItemStack[],
    private gemCount: number
  ) {}

  get gems(): number {
    return this.gemCount;
  }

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

  /** Adds as many as there is room for, and returns how many that was */
  add(itemId: number, count: number): number {
    const added = Math.max(Math.min(count, MAX_ITEM_COUNT - this.count(itemId)), 0);
    if (added === 0) return 0;
    const stack = this.items.find((other) => other.itemId === itemId);
    if (stack) stack.count += added;
    else this.items.push({ itemId, count: added, equipped: false });
    this.dirty = true;
    return added;
  }

  /** As many as there is room for */
  addGems(amount: number): void {
    this.gemCount = Math.min(this.gemCount + amount, MAX_GEMS);
    this.dirty = true;
  }

  /** Buys this `amount` times. Returns a code of what is wrong, changing nothing, or null */
  buy({ itemId, count, price }: ShopOffer, amount: number): string | null {
    if (this.gemCount < price * amount) return 'SHOP001';
    if (this.count(itemId) + count * amount > MAX_ITEM_COUNT) return 'SHOP002';
    this.gemCount -= price * amount;
    this.add(itemId, count * amount);
    return null;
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
