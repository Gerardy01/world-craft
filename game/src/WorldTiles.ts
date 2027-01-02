import type Phaser from 'phaser';
import type { Block } from './blocks/Block';
import { ALL_BLOCKS, getBlock } from './blocks/blocks';
import { getShape } from './blocks/smartTile';
import { Tree } from './blocks/Tree';
import { TILE_SIZE } from './config';
import { getTileIndex, getTileIndexes, isOpaque, TILE_MARGIN, TILE_SPACING, TILESET_KEY } from './textures';
import { getTreeCell } from './treePicture';
import type { World } from './world/World';

/** Phaser's index for "no tile". */
const EMPTY = -1;
/** How often to look whether trees look different by now, in ms. */
const GROW_INTERVAL = 500;

/** Draws the blocks and walls of the world, and gives solid blocks their collision. */
export class WorldTiles {
  /** For players to collide with. */
  readonly blockLayer: Phaser.Tilemaps.TilemapLayer;
  private readonly wallLayer: Phaser.Tilemaps.TilemapLayer;
  private readonly world: World;
  private readonly scene: Phaser.Scene;
  private readonly isSolid: (block: Block, x: number, y: number) => boolean;
  /** Of blocks that aren't closed, by tile. */
  private readonly frames = new Map<string, number>();

  /** `isSolid` is for `membersOnly` blocks: whether the player collides with one at this tile. */
  constructor(scene: Phaser.Scene, world: World, isSolid: (block: Block, x: number, y: number) => boolean) {
    this.world = world;
    this.scene = scene;
    this.isSolid = isSolid;
    // Walls first, so that they are drawn behind the blocks.
    this.wallLayer = this.createLayer(scene, (x, y) => this.wallIndex(x, y));
    this.blockLayer = this.createLayer(scene, (x, y) => this.blockIndex(x, y));

    this.blockLayer.setCollision(ALL_BLOCKS.filter((block) => block.solid).flatMap(getTileIndexes));
    this.refreshSolid();
    scene.time.addEvent({ delay: GROW_INTERVAL, loop: true, callback: this.drawPlants, callbackScope: this });
  }

  /** Trees look different while they grow. */
  private drawPlants(): void {
    for (const { x, y } of this.world.plants) this.draw(x, y);
  }

  /** Call when what `isSolid` returns may have changed. */
  refreshSolid(): void {
    for (let y = 0; y < this.world.height; y++) {
      for (let x = 0; x < this.world.width; x++) this.updateSolid(x, y);
    }
  }

  /** Phaser only knows about kinds of blocks that are solid everywhere. */
  private updateSolid(x: number, y: number): void {
    const block = this.world.getBlock(x, y);
    if (!block?.membersOnly) return;
    const tile = this.blockLayer.getTileAt(x, y);
    const solid = this.isSolid(block, x, y);
    if (tile && tile.collides !== solid) tile.setCollision(solid);
  }

  /** Shows a block that opens this far open, see BlockOpening. */
  setFrame(x: number, y: number, frame: number): void {
    const key = `${x},${y}`;
    if ((this.frames.get(key) ?? 0) === frame) return;
    if (frame === 0) this.frames.delete(key);
    else this.frames.set(key, frame);
    this.setTile(this.blockLayer, x, y, this.blockIndex(x, y));
  }

  /** Call after a tile changed. Also redraws its neighbours, as their shape may change. */
  refresh(tileX: number, tileY: number): void {
    for (let y = tileY - 1; y <= tileY + 1; y++) {
      for (let x = tileX - 1; x <= tileX + 1; x++) {
        if (this.world.inBounds(x, y)) this.draw(x, y);
      }
    }
  }

  /** Same for when any tile may have changed. */
  refreshAll(): void {
    for (let y = 0; y < this.world.height; y++) {
      for (let x = 0; x < this.world.width; x++) this.draw(x, y);
    }
  }

  /** Position in the tileset of what is showing at a tile: its block, or if there is none, its wall. */
  getIndex(x: number, y: number): number | undefined {
    const tile = this.blockLayer.getTileAt(x, y) ?? this.wallLayer.getTileAt(x, y);
    return tile?.index;
  }

  /** Whether the sky shows anywhere in a part of the world, given in pixels. */
  isSkyVisible({ left, right, top, bottom }: Phaser.Geom.Rectangle): boolean {
    // One tile extra on every side, as the camera may still move this frame.
    const startX = Math.max(Math.floor(left / TILE_SIZE) - 1, 0);
    const endX = Math.min(Math.floor(right / TILE_SIZE) + 1, this.world.width - 1);
    const startY = Math.max(Math.floor(top / TILE_SIZE) - 1, 0);
    const endY = Math.min(Math.floor(bottom / TILE_SIZE) + 1, this.world.height - 1);
    for (let y = startY; y <= endY; y++) {
      for (let x = startX; x <= endX; x++) {
        if (!isOpaque(this.getIndex(x, y) ?? EMPTY) && !this.hasOpaqueWall(x, y)) return true;
      }
    }
    return false;
  }

  private draw(x: number, y: number): void {
    this.setTile(this.wallLayer, x, y, this.wallIndex(x, y));
    this.setTile(this.blockLayer, x, y, this.blockIndex(x, y));
  }

  private hasOpaqueWall(x: number, y: number): boolean {
    return isOpaque(this.wallLayer.getTileAt(x, y)?.index ?? EMPTY);
  }

  private setTile(layer: Phaser.Tilemaps.TilemapLayer, x: number, y: number, index: number): void {
    if ((layer.getTileAt(x, y)?.index ?? EMPTY) === index) return;
    if (index === EMPTY) layer.removeTileAt(x, y);
    else layer.putTileAt(index, x, y);
    if (layer === this.blockLayer) this.updateSolid(x, y);
  }

  private blockIndex(x: number, y: number): number {
    return this.tileIndex(x, y, (tx, ty) => this.world.getBlock(tx, ty));
  }

  private wallIndex(x: number, y: number): number {
    // Don't waste time on drawing walls that are completely behind a block.
    if (isOpaque(this.blockIndex(x, y))) return EMPTY;
    return this.tileIndex(x, y, (tx, ty) => getBlock(this.world.getWallId(tx, ty)));
  }

  private tileIndex(x: number, y: number, blockAt: (x: number, y: number) => Block | undefined): number {
    const block = blockAt(x, y);
    if (!block) return EMPTY;
    if (block.opening) return getTileIndex(block, this.frames.get(`${x},${y}`) ?? 0);
    if (block instanceof Tree) {
      const age = this.world.getAge(x, y, this.scene.time.now);
      return getTileIndex(block, getTreeCell(block.getProgress(age)));
    }
    if (!block.smartTile) return getTileIndex(block);

    // There are no edges along the border of the world.
    const shape = getShape(
      (dx, dy) => !this.world.inBounds(x + dx, y + dy) || !!blockAt(x + dx, y + dy)?.connects,
    );
    return getTileIndex(block, shape);
  }

  private createLayer(
    scene: Phaser.Scene,
    indexAt: (x: number, y: number) => number,
  ): Phaser.Tilemaps.TilemapLayer {
    const data = Array.from({ length: this.world.height }, (_, y) =>
      Array.from({ length: this.world.width }, (_, x) => indexAt(x, y)),
    );
    const map = scene.make.tilemap({ data, tileWidth: TILE_SIZE, tileHeight: TILE_SIZE });
    const tileset = map.addTilesetImage(
      TILESET_KEY,
      TILESET_KEY,
      TILE_SIZE,
      TILE_SIZE,
      TILE_MARGIN,
      TILE_SPACING,
    )!;
    return map.createLayer(0, tileset) as Phaser.Tilemaps.TilemapLayer;
  }
}
