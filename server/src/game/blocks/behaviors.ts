import type { WorldAccess } from '@/game/protocol';

/** What a behavior can do to the world that its block is in */
export interface ChangingWorld {
  /** Makes it the own world of the player who did this */
  claim(): void;
  /** Makes it nobody's world */
  release(): void;
}

/**
 * Something a block does, as far as the server is concerned. Blocks combine any number of these. For a new kind
 * of event or rule, add an optional method here and call it from Block. The game has the rest in
 * game/src/blocks/behaviors.ts, and its own copy of the rules.
 */
export interface BlockBehavior {
  /** Whether clearing the world leaves the block there */
  readonly staysOnClear?: boolean;
  /** On top of the rules for every block in a world with an owner, see world/access.ts */
  mayHit?(access: WorldAccess): boolean;
  /** Same for placing it */
  mayPlace?(access: WorldAccess): boolean;
  onPlace?(world: ChangingWorld): void;
  onBreak?(world: ChangingWorld): void;
}

/** A behavior as written in the block data */
export type BehaviorData = { type: 'worldLock' };

/** Makes the world the player's own for as long as it is there. Only they can break it, and there can only be one. */
class WorldLockBehavior implements BlockBehavior {
  readonly staysOnClear = true;

  mayHit({ role }: WorldAccess): boolean {
    return role === 'owner';
  }

  mayPlace({ owner }: WorldAccess): boolean {
    return owner === null;
  }

  onPlace(world: ChangingWorld): void {
    world.claim();
  }

  onBreak(world: ChangingWorld): void {
    world.release();
  }
}

/** Factory: turns behavior data into the object that does it */
export function createBehavior(data: BehaviorData): BlockBehavior {
  switch (data.type) {
    case 'worldLock':
      return new WorldLockBehavior();
  }
}
