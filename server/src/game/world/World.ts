import { AIR, getBlock } from '@/game/blocks/blocks';
import type { Block } from '@/game/blocks/Block';
import type { TileState, WorldData } from '@/game/protocol';

export type HitResult = 'none' | 'damaged' | 'broken';

export interface DamagedTile {
  x: number;
  y: number;
  damage: number;
  block: Block;
}

/**
 * The tile grid: a layer of blocks, and a layer of walls behind it. The game has its own, that works the same.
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

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.tiles = new Uint16Array(width * height).fill(AIR);
    this.walls = new Uint16Array(width * height).fill(AIR);
  }

  static fromData({ width, height, spawn, blocks, walls }: Omit<WorldData, 'name' | 'droppedItems'>): World {
    const world = new World(width, height);
    world.spawn = { ...spawn };
    world.tiles.set(blocks);
    world.walls.set(walls);
    return world;
  }

  /** Both layers, in the format of WorldData. */
  getLayers(): Pick<WorldData, 'blocks' | 'walls'> {
    return { blocks: [...this.tiles], walls: [...this.walls] };
  }

  getTile(x: number, y: number): TileState {
    const damage = this.damage.get(y * this.width + x)?.amount ?? 0;
    return { x, y, blockId: this.getBlockId(x, y), wallId: this.getWallId(x, y), damage };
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
    if (amount >= block.hitPoints) {
      this.setId(block.layer === 'wall' ? this.walls : this.tiles, x, y, AIR);
      return 'broken';
    }
    this.damage.set(index, { amount, lastHitAt: now });
    return 'damaged';
  }

  /**
   * Puts a block in its layer of a tile, so a wall can also go behind a block. Returns false if
   * that layer isn't free.
   */
  place(x: number, y: number, id: number): boolean {
    if (!this.inBounds(x, y)) return false;
    const isWall = getBlock(id)?.layer === 'wall';
    if ((isWall ? this.getWallId(x, y) : this.getBlockId(x, y)) !== AIR) return false;
    if (isWall) this.setWallId(x, y, id);
    else this.setBlockId(x, y, id);
    return true;
  }

  /** Takes away everything that can be broken, except a world lock: whose world it is stays the same. */
  clear(): void {
    for (const layer of [this.tiles, this.walls]) {
      layer.forEach((id, index) => {
        const block = getBlock(id);
        if (block?.breakable && !block.locksWorld) layer[index] = AIR;
      });
    }
    this.damage.clear();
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
