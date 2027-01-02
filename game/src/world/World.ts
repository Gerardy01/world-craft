import { AIR, getBlock } from '../blocks/blocks';
import type { Block } from '../blocks/Block';
import { TILE_SIZE } from '../config';
import { overlapsTile, type Side, type TileArea } from './reach';
import type { Plant, TileState, WorldLayout } from '../net/protocol';

export type HitResult = 'none' | 'damaged' | 'broken';

export interface DamagedTile {
  x: number;
  y: number;
  damage: number;
  block: Block;
}

/**
 * The tile grid: a layer of blocks, and a layer of walls behind it. Pure data. The server
 * has its own, that works the same and has the last word.
 * Coordinates are in tiles, with (0, 0) at the top left.
 */
export class World {
  readonly width: number;
  readonly height: number;
  /** Tile holding the main door, where players enter. */
  spawn = { x: 0, y: 0 };
  private readonly tiles: Uint16Array;
  private readonly walls: Uint16Array;
  /**
   * Hit points lost and time of the last hit, by tile index. Only damaged tiles have an
   * entry. One per tile is enough, as only its front-most block can be hit.
   */
  private readonly damage = new Map<number, { amount: number; lastHitAt: number }>();

  /** When the blocks that grow were placed, by tile index, on the same clock. */
  private readonly plantedAt = new Map<number, number>();

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.tiles = new Uint16Array(width * height).fill(AIR);
    this.walls = new Uint16Array(width * height).fill(AIR);
  }

  static fromData({ width, height, spawn, blocks, walls }: WorldLayout): World {
    const world = new World(width, height);
    world.spawn = { ...spawn };
    world.tiles.set(blocks);
    world.walls.set(walls);
    return world;
  }

  getTile(x: number, y: number): TileState {
    const damage = this.damage.get(y * this.width + x)?.amount ?? 0;
    return { x, y, blockId: this.getBlockId(x, y), wallId: this.getWallId(x, y), damage };
  }

  /** Makes a tile what it is elsewhere. `now` is as for `hit`. Returns whether its block or wall changed. */
  setTile({ x, y, blockId, wallId, damage }: TileState, now: number): boolean {
    const changed = this.getBlockId(x, y) !== blockId || this.getWallId(x, y) !== wallId;
    if (changed) {
      this.setBlockId(x, y, blockId);
      this.setWallId(x, y, wallId);
      if (getBlock(blockId)?.grows) this.plantedAt.set(y * this.width + x, now);
    }
    const index = y * this.width + x;
    if (damage === 0) this.damage.delete(index);
    // Keeps the time of the last hit if this only confirms what was known already.
    else if (this.damage.get(index)?.amount !== damage) this.damage.set(index, { amount: damage, lastHitAt: now });
    return changed;
  }

  /** When each block that grows was placed. */
  get plants(): Plant[] {
    return [...this.plantedAt].map(([index, plantedAt]) => ({
      x: index % this.width,
      y: Math.floor(index / this.width),
      plantedAt,
    }));
  }

  /** Takes that over from elsewhere, where the clock was this much behind. */
  setPlants(plants: readonly Plant[], clockDifference = 0): void {
    for (const { x, y, plantedAt } of plants) {
      if (this.getBlock(x, y)?.grows) this.plantedAt.set(y * this.width + x, plantedAt + clockDifference);
    }
  }

  /** How long ago a block that grows was placed, in ms. Forever, if that isn't known. */
  getAge(x: number, y: number, now: number): number {
    return now - (this.plantedAt.get(y * this.width + x) ?? -Infinity);
  }

  inBounds(x: number, y: number): boolean {
    return x >= 0 && x < this.width && y >= 0 && y < this.height;
  }

  /** Out-of-bounds tiles read as air. */
  getBlockId(x: number, y: number): number {
    return this.inBounds(x, y) ? this.tiles[y * this.width + x] : AIR;
  }

  getBlock(x: number, y: number): Block | undefined {
    return getBlock(this.getBlockId(x, y));
  }

  /** Out-of-bounds tiles read as air. */
  getWallId(x: number, y: number): number {
    return this.inBounds(x, y) ? this.walls[y * this.width + x] : AIR;
  }

  /** What a hit on this tile lands on: its block, or if there is none, its wall. */
  getHitTarget(x: number, y: number): Block | undefined {
    return this.getBlock(x, y) ?? getBlock(this.getWallId(x, y));
  }

  /**
   * The kinds of blocks a body (in pixels) is touching: solid ones along the sides
   * where it is stopped by something, and non-solid ones it is inside of.
   */
  getTouched(body: TileArea, stopped: Record<Side, boolean>): { block: Block; side?: Side }[] {
    const inside = { left: body.left + 1, right: body.right - 1, top: body.top + 1, bottom: body.bottom - 1 };
    const touched: { block: Block; side?: Side }[] = [];
    const collect = (area: TileArea, side?: Side) => {
      const blocks = this.blocksIn(area).filter((block) => block.solid === (side !== undefined));
      for (const block of blocks) touched.push({ block, side });
    };
    // Floor and ceiling last, so that bouncing off those wins from bouncing off a wall.
    if (stopped.left) collect({ ...inside, left: body.left - 1, right: body.left - 1 }, 'left');
    if (stopped.right) collect({ ...inside, left: body.right + 1, right: body.right + 1 }, 'right');
    if (stopped.down) collect({ ...inside, top: body.bottom + 1, bottom: body.bottom + 1 }, 'down');
    if (stopped.up) collect({ ...inside, top: body.top - 1, bottom: body.top - 1 }, 'up');
    collect(inside);
    return touched;
  }

  /** A tile that a body (in pixels) is in, with a block that `matches`. */
  findTile(
    body: TileArea,
    matches: (block: Block, x: number, y: number) => boolean,
  ): { x: number; y: number } | undefined {
    for (let y = Math.floor(body.top / TILE_SIZE); y * TILE_SIZE < body.bottom; y++) {
      for (let x = Math.floor(body.left / TILE_SIZE); x * TILE_SIZE < body.right; x++) {
        const block = this.getBlock(x, y);
        if (block && matches(block, x, y) && overlapsTile(body, x, y)) return { x, y };
      }
    }
    return undefined;
  }

  /** The different kinds of blocks in an area given in pixels. */
  private blocksIn(area: TileArea): Block[] {
    const toTile = (px: number) => Math.floor(px / TILE_SIZE);
    const blocks = new Set<Block>();
    for (let y = toTile(area.top); y <= toTile(area.bottom); y++) {
      for (let x = toTile(area.left); x <= toTile(area.right); x++) {
        const block = this.getBlock(x, y);
        if (block) blocks.add(block);
      }
    }
    return [...blocks];
  }

  setBlockId(x: number, y: number, id: number): void {
    this.setId(this.tiles, x, y, id);
  }

  setWallId(x: number, y: number, id: number): void {
    this.setId(this.walls, x, y, id);
  }

  private setId(layer: Uint16Array, x: number, y: number, id: number): void {
    if (!this.inBounds(x, y)) {
      throw new RangeError(`Tile (${x}, ${y}) is outside the world`);
    }
    const index = y * this.width + x;
    layer[index] = id;
    // What is behind a block doesn't repair it.
    if (layer === this.tiles || this.tiles[index] === AIR) this.damage.delete(index);
    if (layer === this.tiles) this.plantedAt.delete(index);
  }

  /**
   * Hits a tile's `getHitTarget` once, taking `power` hit points. It turns to air when it runs out of those.
   * `now` is in ms, on the same clock as for `restoreBlocks`.
   */
  hit(x: number, y: number, power: number, now: number): HitResult {
    const block = this.getHitTarget(x, y);
    if (!block?.breakable) return 'none';

    const index = y * this.width + x;
    // Rounded, as 5 times 1.4 should be 7 and not a tiny bit less.
    const amount = Math.round(((this.damage.get(index)?.amount ?? 0) + power) * 1000) / 1000;
    if (amount >= block.getHitPoints(this.getAge(x, y, now))) {
      this.setId(block.layer === 'wall' ? this.walls : this.tiles, x, y, AIR);
      return 'broken';
    }
    this.damage.set(index, { amount, lastHitAt: now });
    return 'damaged';
  }

  /**
   * Puts a block in its layer of a tile, so a wall can also go behind a block. Returns false if
   * that layer isn't free, or the block needs another one below it. `now` is as for `hit`.
   */
  place(x: number, y: number, id: number, now: number): boolean {
    if (!this.inBounds(x, y)) return false;
    const isWall = getBlock(id)?.layer === 'wall';
    if ((isWall ? this.getWallId(x, y) : this.getBlockId(x, y)) !== AIR) return false;
    if (!getBlock(id)?.fitsOn(this.getBlock(x, y + 1))) return false;
    if (isWall) this.setWallId(x, y, id);
    else this.setBlockId(x, y, id);
    if (getBlock(id)?.grows) this.plantedAt.set(y * this.width + x, now);
    return true;
  }

  /** Takes away every block that is `clearable`. */
  clear(): void {
    for (const layer of [this.tiles, this.walls]) {
      layer.forEach((id, index) => {
        if (getBlock(id)?.clearable) layer[index] = AIR;
      });
    }
    this.damage.clear();
    this.plantedAt.clear();
  }

  /** Restores blocks that haven't been hit for a while. Returns whether any were. */
  restoreBlocks(now: number): boolean {
    let restored = false;
    for (const [index, { lastHitAt }] of this.damage) {
      const target = this.getHitTarget(index % this.width, Math.floor(index / this.width))!;
      if (now - lastHitAt < target.restoreTime) continue;
      this.damage.delete(index);
      restored = true;
    }
    return restored;
  }

  damagedTiles(): DamagedTile[] {
    return [...this.damage].map(([index, { amount }]) => {
      const x = index % this.width;
      const y = Math.floor(index / this.width);
      return { x, y, damage: amount, block: this.getHitTarget(x, y)! };
    });
  }
}
