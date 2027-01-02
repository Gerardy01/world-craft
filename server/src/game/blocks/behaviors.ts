import type { TileAccess } from '@/game/world/access';

/** What a behavior can do to the world that its block is in */
export interface ChangingWorld {
  /** Makes it the own world of the player who did this */
  claim(): void;
  /** Makes it nobody's world */
  release(): void;
  /** Makes the part of it around the block their own: a square this many tiles wide, to begin with */
  claimArea(size: number): void;
  /** Undoes that */
  releaseArea(): void;
  /** Takes away what is written on the block */
  erase(): void;
}

/**
 * Something a block does, as far as the server is concerned. Blocks combine any number of these. For a new kind
 * of event or rule, add an optional method here and call it from Block. The game has the rest in
 * game/src/blocks/behaviors.ts, and its own copy of the rules.
 */
export interface BlockBehavior {
  /** Whether clearing the world leaves the block there */
  readonly staysOnClear?: boolean;
  /** Whether players can write something on the block */
  readonly writable?: boolean;
  /** On top of the rules for every block where a lock is, see world/access.ts */
  mayHit?(access: TileAccess): boolean;
  /** Same for placing it. `anywhere` is for someone who may build in every world, as if it were theirs. */
  mayPlace?(access: TileAccess, anywhere: boolean): boolean;
  onPlace?(world: ChangingWorld): void;
  onBreak?(world: ChangingWorld): void;
}

/** A behavior as written in the block data */
export type BehaviorData = { type: 'worldLock' } | { type: 'areaLock'; size: number } | { type: 'sign' };

/** Makes the world the player's own for as long as it is there. Only they can break it, and there can only be one. Not in a world where others have a lock already. */
class WorldLockBehavior implements BlockBehavior {
  readonly staysOnClear = true;

  mayHit({ world }: TileAccess): boolean {
    return world.owner === null || world.role === 'owner';
  }

  mayPlace({ world, othersHaveLocks }: TileAccess): boolean {
    return world.owner === null && !othersHaveLocks;
  }

  onPlace(world: ChangingWorld): void {
    world.claim();
  }

  onBreak(world: ChangingWorld): void {
    world.release();
  }
}

/** Same for the part of the world around it. Only who placed it can break it, whoever else may build there. */
class AreaLockBehavior implements BlockBehavior {
  readonly staysOnClear = true;

  constructor(private size: number) {}

  /** Covering nothing, it is nobody's: like after the account of its owner was deleted */
  mayHit({ covered, role }: TileAccess): boolean {
    return !covered || role === 'owner';
  }

  /** In someone's world, only they decide which parts are for others */
  mayPlace({ covered, world }: TileAccess, anywhere: boolean): boolean {
    return !covered && (world.owner === null || world.role === 'owner' || anywhere);
  }

  onPlace(world: ChangingWorld): void {
    world.claimArea(this.size);
  }

  onBreak(world: ChangingWorld): void {
    world.releaseArea();
  }
}

/** Has a text, which players change with the wrench. The game shows it to who stands there. */
class SignBehavior implements BlockBehavior {
  readonly writable = true;

  onBreak(world: ChangingWorld): void {
    world.erase();
  }
}

/** Factory: turns behavior data into the object that does it */
export function createBehavior(data: BehaviorData): BlockBehavior {
  switch (data.type) {
    case 'worldLock':
      return new WorldLockBehavior();
    case 'areaLock':
      return new AreaLockBehavior(data.size);
    case 'sign':
      return new SignBehavior();
  }
}
