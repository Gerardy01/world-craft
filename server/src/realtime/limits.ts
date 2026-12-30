import {
  PLAYER_BOUNCE_SIDE_SPEED,
  PLAYER_FALL_SPEED,
  PLAYER_JUMP_SPEED,
  PLAYER_WALK_SPEED,
} from '@/game/config';

/** Allows `rate` per second on average, and up to `burst` at once. */
export class TokenBucket {
  private tokens: number;
  private updatedAt = Date.now();

  constructor(
    private rate: number,
    private burst: number
  ) {
    this.tokens = burst;
  }

  /** Returns false, using up nothing, if that is too much right now */
  take(amount = 1): boolean {
    this.refill();
    if (amount > this.tokens) return false;
    this.tokens -= amount;
    return true;
  }

  get isFull(): boolean {
    this.refill();
    return this.tokens === this.burst;
  }

  private refill(): void {
    const now = Date.now();
    this.tokens = Math.min(this.tokens + ((now - this.updatedAt) / 1000) * this.rate, this.burst);
    this.updatedAt = now;
  }
}

/** Room for clocks and game loops that aren't exact */
const SPEED_MARGIN = 1.5;
/** After a bad connection several seconds of moves may arrive at once; this many are accepted */
const MAX_CATCH_UP = 2;

/**
 * Checks that a player doesn't move faster than the game lets them. That is all it checks: where
 * exactly they are comes from the game, so walking through blocks would not be noticed.
 */
export class MovementLimit {
  private side = this.bucket(Math.max(PLAYER_WALK_SPEED, PLAYER_BOUNCE_SIDE_SPEED));
  private up = this.bucket(PLAYER_JUMP_SPEED);
  private down = this.bucket(PLAYER_FALL_SPEED);

  allows(dx: number, dy: number): boolean {
    return this.side.take(Math.abs(dx)) && (dy < 0 ? this.up : this.down).take(Math.abs(dy));
  }

  private bucket(speed: number): TokenBucket {
    return new TokenBucket(speed * SPEED_MARGIN, speed * SPEED_MARGIN * MAX_CATCH_UP);
  }
}
