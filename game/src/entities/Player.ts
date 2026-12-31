import Phaser from 'phaser';
import {
  PLAYER_BOUNCE_SIDE_SPEED,
  PLAYER_FALL_SPEED,
  PLAYER_HITBOX_HEIGHT,
  PLAYER_HITBOX_WIDTH,
  PLAYER_JUMP_SPEED,
  PLAYER_WALK_SPEED,
  TILE_SIZE,
} from '../config';
import type { PlayerStats } from '../items/stats';
import type { Side } from '../world/reach';

/** Flying, in every direction, in pixels per second. */
const FLY_SPEED = 400;
/** Speeds of being bounced: up off a floor, down off a ceiling. */
const BOUNCE_UP_SPEED = 360;
const BOUNCE_DOWN_SPEED = 150;
/** How long a bounce off a wall overrides walking, in ms. */
const BOUNCE_SIDE_TIME = 200;
/** Being shoved by another player: to the side, and up if they are standing. */
const SHOVE_SIDE_SPEED = 220;
const SHOVE_UP_SPEED = 120;
/** How long a shove overrides walking, in ms. */
const SHOVE_TIME = 150;
/**
 * How long facing what was hit or placed overrides walking, in ms. Longer than the time
 * between hits while holding, so that it doesn't turn back and forth.
 */
const ACTION_TURN_TIME = 300;

/** What the player wants to do this frame, regardless of where it came from. */
export interface PlayerInput {
  left: boolean;
  right: boolean;
  /** Also up, while flying. */
  jump: boolean;
  /** Only while flying. */
  down: boolean;
}

/** Where to draw a player whose collision box has its top left here: centred on it, feet on the ground. */
export function toSpriteCentre({ x, y }: { x: number; y: number }): { x: number; y: number } {
  return { x: x + PLAYER_HITBOX_WIDTH / 2, y: y + PLAYER_HITBOX_HEIGHT - TILE_SIZE / 2 };
}

/** The other way around. */
export function fromSpriteCentre({ x, y }: { x: number; y: number }): { x: number; y: number } {
  return { x: x - PLAYER_HITBOX_WIDTH / 2, y: y - PLAYER_HITBOX_HEIGHT + TILE_SIZE / 2 };
}

/** The player's own body: walks, jumps and collides. It has no looks; those are up to `Character`. */
export class Player extends Phaser.GameObjects.Zone {
  declare body: Phaser.Physics.Arcade.Body;
  /** Direction the player is facing: 1 for right, -1 for left. */
  facing: 1 | -1 = 1;
  /** Upward speed (negative) left in the current jump, even while against a ceiling. */
  private riseVelocity = 0;
  private wasJumpHeld = false;
  /** Jumps done in the air since last standing on something. */
  private airJumpsUsed = 0;
  /** Rising from a jump, as opposed to a bounce, which letting go doesn't stop. */
  private jumping = false;
  private flies = false;
  private walkBlockedUntil = 0;
  private turnBlockedUntil = 0;

  /** The position is the top left of their collision box. */
  constructor(scene: Phaser.Scene, position: { x: number; y: number }) {
    const { x, y } = toSpriteCentre(position);
    super(scene, x, y, TILE_SIZE, TILE_SIZE);
    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.body.setSize(PLAYER_HITBOX_WIDTH, PLAYER_HITBOX_HEIGHT, false);
    this.body.setOffset(
      (this.width - PLAYER_HITBOX_WIDTH) / 2,
      this.height - PLAYER_HITBOX_HEIGHT,
    );
    this.body.setMaxVelocityY(PLAYER_FALL_SPEED);
    this.body.setCollideWorldBounds(true);

    const { world } = scene.physics;
    world.on(Phaser.Physics.Arcade.Events.WORLD_STEP, this.keepRising, this);
    this.once(Phaser.GameObjects.Events.DESTROY, () => {
      world.off(Phaser.Physics.Arcade.Events.WORLD_STEP, this.keepRising, this);
    });
  }

  get flying(): boolean {
    return this.flies;
  }

  /** Flying is without gravity, and through everything but the edges of the world. */
  setFlying(flying: boolean): void {
    if (flying === this.flies) return;
    this.flies = flying;
    this.body.setAllowGravity(!flying);
    this.body.checkCollision.none = flying;
    this.body.setVelocity(0, 0);
    this.riseVelocity = 0;
    this.jumping = false;
    this.walkBlockedUntil = 0;
  }

  /** Returns whether this started a jump, and if so whether that was from the ground or in the air. */
  applyInput(input: PlayerInput, { walkSpeed, airJumps }: PlayerStats): 'ground' | 'air' | undefined {
    const direction = Number(input.right) - Number(input.left);
    if (this.flies) {
      this.body.setVelocity(direction * FLY_SPEED, (Number(input.down) - Number(input.jump)) * FLY_SPEED);
    } else if (this.scene.time.now >= this.walkBlockedUntil) {
      this.body.setVelocityX(direction * PLAYER_WALK_SPEED * walkSpeed);
    }
    if (direction !== 0 && this.scene.time.now >= this.turnBlockedUntil) this.facing = direction < 0 ? -1 : 1;

    // Each jump needs its own press; holding the button doesn't jump again on landing.
    const jumpPressed = input.jump && !this.wasJumpHeld;
    this.wasJumpHeld = input.jump;
    if (this.flies) return undefined;

    const onGround = this.body.blocked.down;
    if (onGround) this.airJumpsUsed = 0;
    const jumps = jumpPressed && (onGround || this.airJumpsUsed < airJumps);
    if (jumps) {
      if (!onGround) this.airJumpsUsed++;
      this.body.setVelocityY(-PLAYER_JUMP_SPEED);
      this.riseVelocity = -PLAYER_JUMP_SPEED;
      this.jumping = true;
    } else if (!input.jump && this.jumping && this.riseVelocity < 0) {
      // Let go on the way up (or while held against a ceiling): drop right away.
      this.body.setVelocityY(0);
      this.riseVelocity = 0;
    }
    if (!jumps) return undefined;
    return onGround ? 'ground' : 'air';
  }

  /**
   * Faces the side that something is done to, given the column of that tile. Right above
   * or below, they keep facing where they were.
   */
  faceColumn(column: number): void {
    const side = Math.sign(column - Math.floor(this.body.center.x / TILE_SIZE));
    if (side === 0) return;
    this.facing = side < 0 ? -1 : 1;
    this.turnBlockedUntil = this.scene.time.now + ACTION_TURN_TIME;
  }

  /** Throws the player off something they touched with the given side of their body. */
  bounce(side: Side): void {
    this.jumping = false;
    // Thrown up off a floor counts as having stood on it
    if (side === 'down') this.airJumpsUsed = 0;
    if (side === 'up') {
      this.body.setVelocityY(BOUNCE_DOWN_SPEED);
    } else {
      this.body.setVelocityY(side === 'down' ? -BOUNCE_UP_SPEED : -BOUNCE_UP_SPEED / 2);
    }
    if (side === 'left' || side === 'right') {
      this.body.setVelocityX(side === 'left' ? PLAYER_BOUNCE_SIDE_SPEED : -PLAYER_BOUNCE_SIDE_SPEED);
      this.walkBlockedUntil = this.scene.time.now + BOUNCE_SIDE_TIME;
    }
    this.riseVelocity = Math.min(this.body.velocity.y, 0);
  }

  /** Pushes the player to the right (1) or left (-1). */
  shove(direction: 1 | -1): void {
    if (this.flies) return;
    this.body.setVelocityX(direction * SHOVE_SIDE_SPEED);
    this.walkBlockedUntil = this.scene.time.now + SHOVE_TIME;
    if (!this.body.blocked.down) return;
    this.jumping = false;
    this.body.setVelocityY(-SHOVE_UP_SPEED);
    this.riseVelocity = -SHOVE_UP_SPEED;
  }

  /** Puts the player somewhere else, standing still. The position is the top left of their collision box. */
  teleport(position: { x: number; y: number }): void {
    const { x, y } = toSpriteCentre(position);
    this.body.reset(x, y);
    this.riseVelocity = 0;
    this.jumping = false;
    this.walkBlockedUntil = 0;
    this.airJumpsUsed = 0;
  }

  /**
   * Phaser stops a body dead when it hits a ceiling, which would make the player drop
   * right away. Instead let the jump run its course: they stay against the ceiling
   * until the moment the jump would have peaked. `delta` is in seconds.
   */
  private keepRising(delta: number): void {
    if (this.riseVelocity < 0 && this.body.blocked.up) {
      const gravity = this.scene.physics.world.gravity.y;
      this.body.velocity.y = Math.min(this.riseVelocity + gravity * delta, 0);
    }
    this.riseVelocity = Math.min(this.body.velocity.y, 0);
    if (this.riseVelocity === 0) this.jumping = false;
  }
}
