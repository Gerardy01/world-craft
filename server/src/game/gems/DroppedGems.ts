import { DROPPED_ITEM_SIZE, TILE_SIZE } from '@/game/config';
import { overlapsArea, type TileArea } from '@/game/world/reach';

/** What one gem in the world can be worth, from small to large. The game has a look for each in gems/gemSizes.ts: change both. */
export const GEM_SIZES: readonly number[] = [1, 10, 30, 50, 100];

/** One of GEM_SIZES, floating in the world. Never changed itself. */
export interface DroppedGem {
  id: number;
  value: number;
  /** Centre of the gem, in pixels */
  x: number;
  y: number;
}

/** What changed in a tile */
export interface GemChange {
  /** New ones, the largest first */
  added: DroppedGem[];
  /** Ids of those that went into the new ones */
  merged: number[];
}

/** The fewest gems that are worth this much together: how many of each size */
function splitGems(amount: number): Map<number, number> {
  const counts = new Map<number, number>();
  for (const size of [...GEM_SIZES].reverse()) {
    counts.set(size, Math.floor(amount / size));
    amount %= size;
  }
  return counts;
}

/** Gems waiting to be picked up. Those in the same tile merge into larger ones as soon as they can. */
export class DroppedGems {
  private gems: DroppedGem[];
  private nextId: number;

  constructor(gems: readonly DroppedGem[] = []) {
    this.gems = [...gems];
    this.nextId = gems.reduce((max, { id }) => Math.max(max, id), 0) + 1;
  }

  get all(): readonly DroppedGem[] {
    return this.gems;
  }

  /** Adds gems to a tile. What is there and still fits stays as it is. */
  drop(tileX: number, tileY: number, amount: number): GemChange {
    const here = this.gems.filter(
      ({ x, y }) => Math.floor(x / TILE_SIZE) === tileX && Math.floor(y / TILE_SIZE) === tileY
    );
    const needed = splitGems(here.reduce((total, { value }) => total + value, amount));
    const merged = new Set<number>();
    for (const { id, value } of here) {
      const left = needed.get(value) ?? 0;
      if (left > 0) needed.set(value, left - 1);
      else merged.add(id);
    }
    const added = [...needed].flatMap(([value, count]) =>
      Array.from({ length: count }, () => this.create(value, tileX, tileY))
    );
    this.gems = [...this.gems.filter(({ id }) => !merged.has(id)), ...added];
    return { added, merged: [...merged] };
  }

  /** Takes away those touching a body (in pixels), and returns them */
  pickUp(body: TileArea): DroppedGem[] {
    const picked = this.gems.filter((gem) => overlapsArea(body, gem, DROPPED_ITEM_SIZE));
    if (picked.length > 0) this.gems = this.gems.filter((gem) => !picked.includes(gem));
    return picked;
  }

  clear(): void {
    this.gems = [];
  }

  /** Somewhere in the tile, so that several stay visible */
  private create(value: number, tileX: number, tileY: number): DroppedGem {
    const offset = () => TILE_SIZE / 2 + (Math.random() - 0.5) * (TILE_SIZE - DROPPED_ITEM_SIZE);
    return { id: this.nextId++, value, x: tileX * TILE_SIZE + offset(), y: tileY * TILE_SIZE + offset() };
  }
}
