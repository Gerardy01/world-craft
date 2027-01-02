import type { TileAccess } from '../world/access';
import type { Side } from '../world/reach';

/** What a behavior can do to the player touching the block. */
export interface TouchingPlayer {
  /** Takes hit points, unless the player was hurt only just before. */
  hurt(damage: number): void;
  /** Sends the player back to the main door, whatever their hit points. */
  kill(): void;
  /** Throws the player off the block they touched with this side of their body. */
  bounce(side: Side): void;
}

/** What a behavior can do to the player interacting with the block. */
export interface InteractingPlayer {
  /** Takes the player out of the world. */
  exit(): void;
}

/** What a behavior can do for the player using the wrench on the block. */
export interface WrenchingPlayer {
  /** At the block. */
  readonly access: TileAccess;
  /** Shows a short message. */
  tell(message: string): void;
  /** Opens the window about the world lock. */
  manageWorld(): void;
  /** Opens the window about this lock for a part of the world. */
  manageArea(): void;
  /** Opens the window to lock or unlock this block. */
  manageLock(): void;
  /** Opens the window to change what is written on this block. */
  write(): void;
}

export interface Touch {
  player: TouchingPlayer;
  /** Side of the player's body touching the block. Undefined if inside a non-solid one. */
  side?: Side;
}

/**
 * Something a block does. Blocks combine any number of these. For a new kind of
 * event or rule, add an optional method here and call it from Block. What the server has to know
 * about goes in server/src/game/blocks/behaviors.ts too.
 */
export interface BlockBehavior {
  /** Whether clearing the world leaves the block there. */
  readonly staysOnClear?: boolean;
  /** Whether what is covered by locks already stands out more, for a player who is about to place the block. */
  readonly showsLockedAreas?: boolean;
  /** Whether players can write something on the block. It shows to who stands in front of it. */
  readonly writable?: boolean;
  /**
   * On top of the rules for every block where a lock is, see world/access.ts: returns
   * what to tell a player who can't hit this.
   */
  refuseHit?(access: TileAccess): string | undefined;
  /** Same for placing it. `anywhere` is for someone who may build in every world, as if it were theirs. */
  refusePlace?(access: TileAccess, anywhere: boolean): string | undefined;
  /** Called on every physics step for as long as the player touches the block. */
  onTouch?(touch: Touch): void;
  /** Called when a player standing at the block presses hit. Instead of hitting something. */
  onInteract?(player: InteractingPlayer): void;
  /** Called when a player uses the wrench on the block, from any distance. */
  onWrench?(player: WrenchingPlayer): void;
  /** Goes with `onWrench`: whether to show a player with the wrench that it does something here. */
  showsWrench?(access: TileAccess): boolean;
}

/** A behavior as written in the block data. */
export type BehaviorData =
  | { type: 'hurt'; damage: number }
  | { type: 'bounce' }
  | { type: 'kill' }
  | { type: 'exit' }
  | { type: 'worldLock' }
  | { type: 'areaLock' }
  | { type: 'sign' };

class HurtBehavior implements BlockBehavior {
  private readonly damage: number;

  constructor(damage: number) {
    this.damage = damage;
  }

  onTouch({ player }: Touch): void {
    player.hurt(this.damage);
  }
}

class BounceBehavior implements BlockBehavior {
  onTouch({ player, side }: Touch): void {
    if (side) player.bounce(side);
  }
}

class KillBehavior implements BlockBehavior {
  onTouch({ player }: Touch): void {
    player.kill();
  }
}

class ExitBehavior implements BlockBehavior {
  onInteract(player: InteractingPlayer): void {
    player.exit();
  }
}

/** Makes the world the player's own for as long as it is there: the server does that. */
class WorldLockBehavior implements BlockBehavior {
  readonly staysOnClear = true;

  refuseHit({ world }: TileAccess): string | undefined {
    const allowed = world.owner === null || world.role === 'owner';
    return allowed ? undefined : `Only ${world.owner} can remove the world lock.`;
  }

  refusePlace({ world, othersHaveLocks }: TileAccess): string | undefined {
    if (world.owner !== null) return 'This world already has a world lock.';
    return othersHaveLocks ? 'Other players have locks here, so this world can\'t be yours.' : undefined;
  }

  showsWrench({ world }: TileAccess): boolean {
    return world.role === 'owner';
  }

  onWrench(player: WrenchingPlayer): void {
    if (player.access.world.role === 'owner') player.manageWorld();
  }
}

/** Same for the part of the world around it. How much that is, is in the data of the server. */
class AreaLockBehavior implements BlockBehavior {
  readonly staysOnClear = true;
  readonly showsLockedAreas = true;

  /** Covering nothing, it is nobody's. */
  refuseHit({ covered, owner, role }: TileAccess): string | undefined {
    return !covered || role === 'owner' ? undefined : `Only ${owner} can remove this lock.`;
  }

  /** In someone's world, only they decide which parts are for others. */
  refusePlace({ covered, world }: TileAccess, anywhere: boolean): string | undefined {
    const allowed = world.owner === null || world.role === 'owner' || anywhere;
    if (!allowed) return `Only ${world.owner} can place locks in this world.`;
    return covered ? 'This area already has a lock.' : undefined;
  }

  showsWrench({ covered, role }: TileAccess): boolean {
    return covered && role === 'owner';
  }

  onWrench(player: WrenchingPlayer): void {
    const { covered, owner, role } = player.access;
    if (!covered) return;
    if (role === 'owner') player.manageArea();
    else player.tell(`This lock belongs to ${owner}.`);
  }
}

/** Has a text, which everyone who may build where it is can change. */
class SignBehavior implements BlockBehavior {
  readonly writable = true;

  showsWrench({ role }: TileAccess): boolean {
    return role !== 'visitor';
  }

  onWrench(player: WrenchingPlayer): void {
    const { owner, role } = player.access;
    if (role === 'visitor') player.tell(`Only ${owner} and players with access can write on this.`);
    else player.write();
  }
}

/** For blocks with a `lock`, which get this by themselves. */
export class LockableBehavior implements BlockBehavior {
  /** Also without an owner, to tell that there has to be one. */
  showsWrench({ role }: TileAccess): boolean {
    return role !== 'visitor';
  }

  onWrench(player: WrenchingPlayer): void {
    const { owner, role } = player.access;
    if (owner === null) player.tell('Nobody owns this place. Put down a lock first to lock this.');
    else if (role === 'visitor') player.tell(`Only ${owner} and players with access can lock or unlock this.`);
    else player.manageLock();
  }
}

/** Factory: turns behavior data into the object that does it. */
export function createBehavior(data: BehaviorData): BlockBehavior {
  switch (data.type) {
    case 'hurt':
      return new HurtBehavior(data.damage);
    case 'bounce':
      return new BounceBehavior();
    case 'kill':
      return new KillBehavior();
    case 'exit':
      return new ExitBehavior();
    case 'worldLock':
      return new WorldLockBehavior();
    case 'areaLock':
      return new AreaLockBehavior();
    case 'sign':
      return new SignBehavior();
  }
}
