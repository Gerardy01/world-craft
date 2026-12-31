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

export interface Touch {
  player: TouchingPlayer;
  /** Side of the player's body touching the block. Undefined if inside a non-solid one. */
  side?: Side;
}

/**
 * Something a block does. Blocks combine any number of these. For a new kind of
 * event, add an optional method here and call it from Block.
 */
export interface BlockBehavior {
  /** Called on every physics step for as long as the player touches the block. */
  onTouch?(touch: Touch): void;
  /** Called when a player standing at the block presses hit. Instead of hitting something. */
  onInteract?(player: InteractingPlayer): void;
}

/** A behavior as written in the block data. */
export type BehaviorData =
  | { type: 'hurt'; damage: number }
  | { type: 'bounce' }
  | { type: 'kill' }
  | { type: 'exit' };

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
  }
}
