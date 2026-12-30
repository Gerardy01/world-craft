import { AIR, BLOCKS, getBlock } from '../blocks/blocks';
import type { Block } from '../blocks/Block';
import {
  BEDROCK_LAYERS,
  DIRT_LAYERS,
  LAVA_CHANCE,
  LAVA_LAYERS,
  ROCK_CHANCE,
  TILE_SIZE,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from '../config';
import type { Side, TileArea } from './reach';
import type { WorldData } from './WorldStore';

export type HitResult = 'none' | 'damaged' | 'broken';

export interface DamagedTile {
  x: number;
  y: number;
  damage: number;
  block: Block;
}

/**
 * The tile grid: a layer of blocks, and a layer of walls behind it. Pure data with no Phaser dependency, so a server can run it too.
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
   * Hits taken and time of the last one, by tile index. Only damaged tiles have an
   * entry. One per tile is enough, as only its front-most block can be hit.
   */
  private readonly damage = new Map<number, { hits: number; lastHitAt: number }>();

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.tiles = new Uint16Array(width * height).fill(AIR);
    this.walls = new Uint16Array(width * height).fill(AIR);
  }

  /**
   * Flat world: bedrock at the bottom, dirt on top of it, air above. Rocks are spread
   * through the dirt below the surface, and its lowest layers are mostly lava. All of that has
   * soil wall behind it. The main door is standing on the surface in a random column. The door has bedrock under it,
   * so that the ground there can't be dug away.
   */
  static generate(): World {
    const world = new World(WORLD_WIDTH, WORLD_HEIGHT);
    const bedrockTop = WORLD_HEIGHT - BEDROCK_LAYERS;
    const dirtTop = bedrockTop - DIRT_LAYERS;

    for (let y = dirtTop; y < WORLD_HEIGHT; y++) {
      for (let x = 0; x < WORLD_WIDTH; x++) {
        let block = BLOCKS.dirt;
        if (y >= bedrockTop) block = BLOCKS.bedrock;
        else if (y >= bedrockTop - LAVA_LAYERS && Math.random() < LAVA_CHANCE) block = BLOCKS.lava;
        else if (y > dirtTop && Math.random() < ROCK_CHANCE) block = BLOCKS.rock;
        world.setBlockId(x, y, block.id);
        if (y < bedrockTop) world.setWallId(x, y, BLOCKS.soilWall.id);
      }
    }

    world.spawn = { x: Math.floor(Math.random() * WORLD_WIDTH), y: dirtTop - 1 };
    world.setBlockId(world.spawn.x, world.spawn.y, BLOCKS.mainDoor.id);
    world.setBlockId(world.spawn.x, world.spawn.y + 1, BLOCKS.bedrock.id);
    return world;
  }

  static fromData({ width, height, spawn, blocks, walls }: WorldData): World {
    const world = new World(width, height);
    world.spawn = { ...spawn };
    world.tiles.set(blocks);
    world.walls.set(walls);
    return world;
  }

  toData(): Omit<WorldData, 'droppedItems'> {
    const { width, height, spawn } = this;
    return { width, height, spawn, blocks: [...this.tiles], walls: [...this.walls] };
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
    this.damage.delete(index);
  }

  /**
   * Hits a tile's `getHitTarget` once. That turns to air when it runs out of hit points.
   * `now` is in ms, on the same clock as for `restoreBlocks`.
   */
  hit(x: number, y: number, now: number): HitResult {
    const block = this.getHitTarget(x, y);
    if (!block?.breakable) return 'none';

    const index = y * this.width + x;
    const hits = (this.damage.get(index)?.hits ?? 0) + 1;
    if (hits >= block.hitPoints) {
      this.setId(block.layer === 'wall' ? this.walls : this.tiles, x, y, AIR);
      return 'broken';
    }
    this.damage.set(index, { hits, lastHitAt: now });
    return 'damaged';
  }

  /**
   * Puts a block in its layer of a tile. Returns false if that isn't free, or for a
   * wall, if there is a block in front of it.
   */
  place(x: number, y: number, id: number): boolean {
    if (!this.inBounds(x, y) || this.getBlockId(x, y) !== AIR) return false;
    if (getBlock(id)?.layer !== 'wall') this.setBlockId(x, y, id);
    else if (this.getWallId(x, y) === AIR) this.setWallId(x, y, id);
    else return false;
    return true;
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
    return [...this.damage].map(([index, { hits }]) => {
      const x = index % this.width;
      const y = Math.floor(index / this.width);
      return { x, y, damage: hits, block: this.getHitTarget(x, y)! };
    });
  }
}
