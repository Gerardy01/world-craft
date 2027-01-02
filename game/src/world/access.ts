import type { Block } from '../blocks/Block';
import type { AreaLockInfo, WorldAccess } from '../net/protocol';

// What a player may change in a world. Without any locks, that is everything.

/** What a player may do at a tile: because of the lock that covers it, or else as anywhere in the world. */
export interface TileAccess extends WorldAccess {
  /** What they may do in the world outside of such locks. */
  readonly world: WorldAccess;
  /** Whether a lock for a part of the world covers the tile. */
  readonly covered: boolean;
  /** Whether other players have any of those locks in this world. */
  readonly othersHaveLocks: boolean;
}

/** `lock` is the one that covers the tile, if any. */
export function getTileAccess(
  world: WorldAccess,
  lock: Pick<AreaLockInfo, 'owner' | 'role'> | undefined,
  othersHaveLocks: boolean,
): TileAccess {
  if (!lock) return { ...world, world, covered: false, othersHaveLocks };
  // The owner of the world can build everywhere in it. Co-admins only where they were given access, like anyone else.
  const isWorldOwner = world.owner !== null && world.role === 'owner';
  const role = lock.role === 'visitor' && isWorldOwner ? 'builder' : lock.role;
  return { owner: lock.owner, role, world, covered: true, othersHaveLocks };
}

/**
 * Whether a player may hit this block. It can have a say in that itself.
 * `anywhere` is for someone who may do so in every world, as if it were theirs.
 */
export function mayHit(access: TileAccess, block: Block, anywhere: boolean): boolean {
  return anywhere || (access.role !== 'visitor' && block.mayHit(access));
}

/** Same for placing it. */
export function mayPlace(access: TileAccess, block: Block, anywhere: boolean): boolean {
  return (access.role !== 'visitor' || anywhere) && block.mayPlace(access, anywhere);
}

/** Whether a player can't pass through this block. The server leaves that to the game, like all walking. */
export function isSolidFor({ role }: WorldAccess, block: Block): boolean {
  return block.solid || (block.membersOnly && role === 'visitor');
}
