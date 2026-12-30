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
}

/** A behavior as written in the block data. */
export type BehaviorData =
  | { type: 'hurt'; damage: number }
  | { type: 'bounce' }
  | { type: 'kill' };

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

/** Factory: turns behavior data into the object that does it. */
export function createBehavior(data: BehaviorData): BlockBehavior {
  switch (data.type) {
    case 'hurt':
      return new HurtBehavior(data.damage);
    case 'bounce':
      return new BounceBehavior();
    case 'kill':
      return new KillBehavior();
  }
}
