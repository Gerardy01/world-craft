import type { AreaLockInfo, AreaShape, WorldAccess } from '@/game/protocol';
import { getConnected, getSquare } from '@/game/world/lockArea';
import type { World } from '@/game/world/World';
import type { Member } from '@/realtime/WorldOwnership';

/** A lock that makes a part of the world someone's own. Never changed itself, only replaced. */
export interface AreaLock {
  /** Where the lock is */
  readonly x: number;
  readonly y: number;
  /** It covers at most this many tiles squared */
  readonly size: number;
  /** Who placed it */
  readonly owner: Member;
  /** Who else may build there */
  readonly members: readonly Member[];
  /** What it covers, by index as in WorldData. No other lock does. */
  readonly tiles: readonly number[];
}

/** All of those in a world */
export class AreaLocks {
  private readonly locks = new Map<number, AreaLock>();
  /** The lock that covers each tile */
  private covered = new Map<number, AreaLock>();

  /** `onChange` is called with where a lock is, after it was added, changed or removed. */
  constructor(
    private world: World,
    locks: readonly AreaLock[],
    private onChange: (x: number, y: number) => void
  ) {
    for (const lock of locks) this.locks.set(this.toIndex(lock.x, lock.y), lock);
    this.updateCovered();
  }

  get all(): AreaLock[] {
    return [...this.locks.values()];
  }

  /** The lock that is at this tile itself */
  get(x: number, y: number): AreaLock | undefined {
    return this.world.inBounds(x, y) ? this.locks.get(this.toIndex(x, y)) : undefined;
  }

  /** The lock that covers this tile */
  findCovering(x: number, y: number): AreaLock | undefined {
    return this.world.inBounds(x, y) ? this.covered.get(this.toIndex(x, y)) : undefined;
  }

  /** Whether anyone but this player has a lock here */
  othersHaveAny(accountId: string): boolean {
    return this.all.some(({ owner }) => owner.id !== accountId);
  }

  /** Starts as a square, without what other locks cover already. */
  add(x: number, y: number, size: number, owner: Member): void {
    this.replace({ x, y, size, owner, members: [], tiles: getSquare(this.world, { x, y }, size, this.isFreeFor()) });
  }

  remove(x: number, y: number): void {
    if (!this.locks.delete(this.toIndex(x, y))) return;
    this.updateCovered();
    this.onChange(x, y);
  }

  reshape(lock: AreaLock, shape: AreaShape): void {
    const { world } = this;
    const isFree = this.isFreeFor(lock);
    const tiles =
      shape === 'square'
        ? getSquare(world, lock, lock.size, isFree)
        : getConnected(world, lock, lock.size ** 2, isFree);
    this.replace({ ...lock, tiles });
  }

  setMembers(lock: AreaLock, members: readonly Member[]): void {
    this.replace({ ...lock, members });
  }

  private replace(lock: AreaLock): void {
    this.locks.set(this.toIndex(lock.x, lock.y), lock);
    this.updateCovered();
    this.onChange(lock.x, lock.y);
  }

  /** Whether a tile isn't covered by any other lock than this one */
  private isFreeFor(lock?: AreaLock): (tile: number) => boolean {
    return (tile) => {
      const other = this.covered.get(tile);
      return other === undefined || other === lock;
    };
  }

  private updateCovered(): void {
    this.covered = new Map(this.all.flatMap((lock) => lock.tiles.map((tile) => [tile, lock] as const)));
  }

  private toIndex(x: number, y: number): number {
    return y * this.world.width + x;
  }
}

/** What someone may do where a lock is, without looking at whose world it is */
export function getLockRole({ owner, members }: AreaLock, accountId: string): WorldAccess['role'] {
  if (owner.id === accountId) return 'owner';
  return members.some(({ id }) => id === accountId) ? 'builder' : 'visitor';
}

/** A lock as this player gets to know it */
export function toLockInfo(lock: AreaLock, accountId: string): AreaLockInfo {
  const { x, y, owner, tiles } = lock;
  return { x, y, owner: owner.name, role: getLockRole(lock, accountId), tiles: [...tiles] };
}
