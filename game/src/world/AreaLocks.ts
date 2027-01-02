import type { AreaLockInfo } from '../net/protocol';

/** The locks that each cover a part of the world, as the server told. */
export class AreaLocks {
  private readonly worldWidth: number;
  private locks: AreaLockInfo[] = [];
  /** The lock that covers each tile, by index. */
  private covered = new Map<number, AreaLockInfo>();
  /** Whether other players have any. */
  othersHaveAny = false;

  constructor(worldWidth: number) {
    this.worldWidth = worldWidth;
  }

  get all(): readonly AreaLockInfo[] {
    return this.locks;
  }

  /** The lock that is at this tile itself. */
  get(x: number, y: number): AreaLockInfo | undefined {
    return this.locks.find((lock) => lock.x === x && lock.y === y);
  }

  /** The lock that covers this tile. */
  findCovering(x: number, y: number): AreaLockInfo | undefined {
    return this.covered.get(y * this.worldWidth + x);
  }

  /** Puts a lock at a tile, in place of any before. With null there is none any more. */
  set(x: number, y: number, lock: AreaLockInfo | null): void {
    const others = this.locks.filter((other) => other.x !== x || other.y !== y);
    this.reset(lock ? [...others, lock] : others);
  }

  reset(locks: AreaLockInfo[]): void {
    this.locks = locks;
    this.covered = new Map(locks.flatMap((lock) => lock.tiles.map((tile) => [tile, lock] as const)));
    this.othersHaveAny = locks.some(({ role }) => role !== 'owner');
  }
}
