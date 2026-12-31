import Phaser from 'phaser';
import { TILE_SIZE } from './config';
import type { Player } from './entities/Player';
import type { World } from './world/World';

/** Ignores differences this small (in pixels), such as rounding. */
const TOLERANCE = 0.5;

/**
 * Lets the player land and stand on blocks with `platform`. Not left to the tiles of Phaser: those take away
 * the top of what is right below another one, so the player would fall through the ground under a platform.
 *
 * Has to be made before the collider with the tiles. Otherwise the player, who sinks a little into what they
 * stand on in every step until that is corrected, would get stuck walking from a platform onto solid ground.
 */
export class PlatformCollider extends Phaser.Physics.Arcade.Collider {
  private readonly player: Player;
  private readonly grid: World;

  constructor(scene: Phaser.Scene, player: Player, grid: World) {
    // The callbacks are not used, as `update` is all there is to it.
    super(scene.physics.world, false, player, player, () => {}, () => {}, undefined);
    this.player = player;
    this.grid = grid;
    scene.physics.world.colliders.add(this);
  }

  /** Called by Phaser in every step, once the player has moved. */
  override update(): void {
    const { body } = this.player;
    if (!body.enable || body.checkCollision.none || body.velocity.y < 0) return;
    // The first row whose top the feet were not below yet
    const row = Math.ceil((body.prev.y + body.height - TOLERANCE) / TILE_SIZE);
    const top = row * TILE_SIZE;
    if (body.bottom < top || !this.isPlatform(row, body.left + TOLERANCE, body.right - TOLERANCE)) return;
    body.y = top - body.height;
    body.updateCenter();
    body.velocity.y = 0;
    body.blocked.down = true;
  }

  private isPlatform(row: number, left: number, right: number): boolean {
    for (let x = Math.floor(left / TILE_SIZE); x * TILE_SIZE < right; x++) {
      if (this.grid.getBlock(x, row)?.platform) return true;
    }
    return false;
  }
}
