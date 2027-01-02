import type { WorldAccess } from '../net/protocol';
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
  readonly access: WorldAccess;
  /** Shows a short message. */
  tell(message: string): void;
  /** Opens the window about the world lock. */
  manageWorld(): void;
  /** Opens the window to lock or unlock this block. */
  manageLock(): void;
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
  /**
   * On top of the rules for every block in a world with an owner, see world/access.ts: returns
   * what to tell a player who can't hit this.
   */
  refuseHit?(access: WorldAccess): string | undefined;
  /** Same for placing it. */
  refusePlace?(access: WorldAccess): string | undefined;
  /** Called on every physics step for as long as the player touches the block. */
  onTouch?(touch: Touch): void;
  /** Called when a player standing at the block presses hit. Instead of hitting something. */
  onInteract?(player: InteractingPlayer): void;
  /** Called when a player uses the wrench on the block, from any distance. */
  onWrench?(player: WrenchingPlayer): void;
  /** Goes with `onWrench`: whether to show a player with the wrench that it does something here. */
  showsWrench?(access: WorldAccess): boolean;
}

/** A behavior as written in the block data. */
export type BehaviorData =
  | { type: 'hurt'; damage: number }
  | { type: 'bounce' }
  | { type: 'kill' }
  | { type: 'exit' }
  | { type: 'worldLock' };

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

  refuseHit({ owner, role }: WorldAccess): string | undefined {
    return role === 'owner' ? undefined : `Only ${owner} can remove the world lock.`;
  }

  refusePlace({ owner }: WorldAccess): string | undefined {
    return owner === null ? undefined : 'This world already has a lock.';
  }

  showsWrench({ role }: WorldAccess): boolean {
    return role === 'owner';
  }

  onWrench(player: WrenchingPlayer): void {
    if (player.access.role === 'owner') player.manageWorld();
  }
}

/** For blocks with a `lock`, which get this by themselves. */
export class LockableBehavior implements BlockBehavior {
  /** Also without an owner, to tell that there has to be one. */
  showsWrench({ role }: WorldAccess): boolean {
    return role !== 'visitor';
  }

  onWrench(player: WrenchingPlayer): void {
    const { owner, role } = player.access;
    if (owner === null) player.tell('Nobody owns this world. Place a world lock first to lock this.');
    else if (role === 'visitor') player.tell(`Only ${owner} and co-admins can lock or unlock this.`);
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
  }
}
