import { PERMISSIONS } from '@/config/permissions';
import { MOD_GEMS, MOD_ITEMS } from '@/game/items/modItems';
import type { Permission, Power } from '@/game/protocol';
import type { PlayerStats } from '@/game/items/stats';
import type { PlayerInventory } from '@/realtime/PlayerInventory';

/** What a player may do because of their role, and which of that is switched on. Nothing, for most players. */
export class PlayerPowers {
  private active: Set<Permission>;
  /** The name they go by instead of their own */
  private shownName: string | null;

  /** Goes on with what was switched on in `previous`, as far as that is still allowed. */
  constructor(
    private permissions: readonly Permission[],
    previous?: PlayerPowers
  ) {
    this.active = new Set(permissions.filter((key) => previous?.active.has(key)));
    this.shownName = (this.has('changeName') && previous?.alias) || null;
  }

  /** Whether they may do this, and if it can be switched on, whether it is */
  has(key: Permission): boolean {
    return PERMISSIONS[key].toggle ? this.active.has(key) : this.permissions.includes(key);
  }

  /** Returns false, changing nothing, if the player can't switch this */
  set(key: Permission, active: boolean): boolean {
    if (!this.permissions.includes(key) || !PERMISSIONS[key].toggle) return false;
    if (active) this.active.add(key);
    else this.active.delete(key);
    return true;
  }

  get alias(): string | null {
    return this.shownName;
  }

  /** Like `set` */
  setAlias(alias: string | null): boolean {
    if (!this.has('changeName')) return false;
    this.shownName = alias;
    return true;
  }

  get isEmpty(): boolean {
    return this.permissions.length === 0;
  }

  /** To add to the stats of the player */
  get bonuses(): Partial<PlayerStats>[] {
    return this.permissions.filter((key) => this.has(key)).map((key) => PERMISSIONS[key].bonus ?? {});
  }

  /** For the player themselves */
  get list(): Power[] {
    return this.permissions.map((key) => ({
      ...PERMISSIONS[key],
      key,
      active: this.has(key),
      ...(key === 'changeName' && { alias: this.alias }),
    }));
  }
}

/** Gives a moderator one of MOD_ITEMS, as far as they can carry more. Returns false if they can't do that. */
export function addModItem(powers: PlayerPowers, inventory: PlayerInventory, itemId: number): boolean {
  const item = MOD_ITEMS.find((other) => other.itemId === itemId);
  if (!item || !powers.has('addItem')) return false;
  inventory.add(itemId, item.count);
  return true;
}

/** Like `addModItem`, for one of MOD_GEMS */
export function addModGems(powers: PlayerPowers, inventory: PlayerInventory, amount: number): boolean {
  if (!MOD_GEMS.includes(amount) || !powers.has('addGems')) return false;
  inventory.addGems(amount);
  return true;
}
