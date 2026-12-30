import Phaser from 'phaser';
import { PLAYER_HITBOX_HEIGHT, PLAYER_HITBOX_WIDTH } from '../config';
import { PLAYER_KEY } from '../textures';
import type { Side } from '../world/reach';

const MOVE_SPEED = 220;
/** With the world gravity of 1200 this jumps a little over 2 tiles high when held. */
const JUMP_SPEED = 420;
const MAX_FALL_SPEED = 800;
/** Speeds of being bounced: up off a floor, down off a ceiling, away from a wall. */
const BOUNCE_UP_SPEED = 360;
const BOUNCE_DOWN_SPEED = 150;
const BOUNCE_SIDE_SPEED = 260;
/** How long a bounce off a wall overrides walking, in ms. */
const BOUNCE_SIDE_TIME = 200;

/** What the player wants to do this frame, regardless of where it came from. */
export interface PlayerInput {
  left: boolean;
  right: boolean;
  jump: boolean;
}

export class Player extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.Body;
  /** Upward speed (negative) left in the current jump, even while against a ceiling. */
  private riseVelocity = 0;
  private wasJumpHeld = false;
  /** Rising from a jump, as opposed to a bounce, which letting go doesn't stop. */
  private jumping = false;
  private walkBlockedUntil = 0;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, PLAYER_KEY);
    scene.add.existing(this);
    scene.physics.add.existing(this);

    // Positioned from the image's size, so art of another size still stands on its feet.
    this.body.setSize(PLAYER_HITBOX_WIDTH, PLAYER_HITBOX_HEIGHT, false);
    this.body.setOffset(
      (this.width - PLAYER_HITBOX_WIDTH) / 2,
      this.height - PLAYER_HITBOX_HEIGHT,
    );
    this.body.setMaxVelocityY(MAX_FALL_SPEED);
    this.setCollideWorldBounds(true);

    const { world } = scene.physics;
    world.on(Phaser.Physics.Arcade.Events.WORLD_STEP, this.keepRising, this);
    this.once(Phaser.GameObjects.Events.DESTROY, () => {
      world.off(Phaser.Physics.Arcade.Events.WORLD_STEP, this.keepRising, this);
    });
  }

  /** Direction the player is facing: 1 for right, -1 for left. */
  get facing(): 1 | -1 {
    return this.flipX ? -1 : 1;
  }

  applyInput(input: PlayerInput): void {
    const direction = Number(input.right) - Number(input.left);
    if (this.scene.time.now >= this.walkBlockedUntil) this.setVelocityX(direction * MOVE_SPEED);
    if (direction !== 0) this.setFlipX(direction < 0);

    // Each jump needs its own press; holding the button doesn't jump again on landing.
    const jumpPressed = input.jump && !this.wasJumpHeld;
    this.wasJumpHeld = input.jump;

    if (jumpPressed && this.body.blocked.down) {
      this.setVelocityY(-JUMP_SPEED);
      this.riseVelocity = -JUMP_SPEED;
      this.jumping = true;
    } else if (!input.jump && this.jumping && this.riseVelocity < 0) {
      // Let go on the way up (or while held against a ceiling): drop right away.
      this.setVelocityY(0);
      this.riseVelocity = 0;
    }
  }

  /** Throws the player off something they touched with the given side of their body. */
  bounce(side: Side): void {
    this.jumping = false;
    if (side === 'up') {
      this.setVelocityY(BOUNCE_DOWN_SPEED);
    } else {
      this.setVelocityY(side === 'down' ? -BOUNCE_UP_SPEED : -BOUNCE_UP_SPEED / 2);
    }
    if (side === 'left' || side === 'right') {
      this.setVelocityX(side === 'left' ? BOUNCE_SIDE_SPEED : -BOUNCE_SIDE_SPEED);
      this.walkBlockedUntil = this.scene.time.now + BOUNCE_SIDE_TIME;
    }
    this.riseVelocity = Math.min(this.body.velocity.y, 0);
  }

  /** Puts the player somewhere else, standing still. `x` and `y` are in pixels. */
  teleport(x: number, y: number): void {
    this.body.reset(x, y);
    this.riseVelocity = 0;
    this.jumping = false;
    this.walkBlockedUntil = 0;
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
