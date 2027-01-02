import Phaser from 'phaser';
import type { Block } from './blocks/Block';
import { TILE_SIZE } from './config';
import { CRACK_COUNT, CRACKS_KEY, tilePosition, TILESET_KEY } from './textures';
import type { TileArea } from './world/reach';
import type { World } from './world/World';

/** Draws the squares of the tiles in reach, cracks in damaged blocks, and a flash on each hit. */
export class BlockOverlay {
  private readonly scene: Phaser.Scene;
  private readonly cracks: Phaser.GameObjects.Container;
  private readonly reach: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.cracks = scene.add.container();
    this.reach = scene.add.graphics();
  }

  drawReach(area: TileArea, world: World, placing: Block): void {
    this.reach.clear().fillStyle(0xffffff, 0.12).lineStyle(2, 0xffffff, 0.45);
    for (let y = area.top; y <= area.bottom; y++) {
      for (let x = area.left; x <= area.right; x++) {
        if (!world.inBounds(x, y) || !placing.marksTile(world.getBlock(x, y), world.getBlock(x, y + 1))) continue;
        // Inset, so that neighbouring squares stay separate.
        const left = x * TILE_SIZE + 2;
        const top = y * TILE_SIZE + 2;
        this.reach
          .fillRect(left, top, TILE_SIZE - 4, TILE_SIZE - 4)
          .strokeRect(left, top, TILE_SIZE - 4, TILE_SIZE - 4);
      }
    }
  }

  hideReach(): void {
    this.reach.clear();
  }

  drawCracks(world: World): void {
    this.cracks.removeAll(true);
    for (const { x, y, damage, block } of world.damagedTiles()) {
      // The last stage is for blocks that break with the next hit, even with bare hands.
      const stage = Math.min(
        Math.ceil((damage / (block.hitPoints - 1)) * CRACK_COUNT),
        CRACK_COUNT,
      );
      this.cracks.add(
        this.scene.make
          .image({ x: x * TILE_SIZE, y: y * TILE_SIZE, key: CRACKS_KEY, frame: stage - 1 }, false)
          .setOrigin(0),
      );
    }
  }

  /** Lights up a tile in the shape of what is on it: its position in the tileset. */
  flash(x: number, y: number, tileIndex: number): void {
    const tile = tilePosition(tileIndex);
    const flash = this.scene.add
      // The whole tileset, cropped to and lined up by that one tile.
      .image(x * TILE_SIZE - tile.x, y * TILE_SIZE - tile.y, TILESET_KEY)
      .setCrop(tile.x, tile.y, TILE_SIZE, TILE_SIZE)
      .setOrigin(0)
      .setTint(0xffffff)
      .setTintMode(Phaser.TintModes.FILL)
      .setAlpha(0.45);
    this.scene.tweens.add({
      targets: flash,
      alpha: 0,
      duration: 120,
      onComplete: () => flash.destroy(),
    });
  }
}
