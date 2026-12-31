import { DROPPED_ITEM_SIZE, TILE_SIZE } from '@/game/config';
import type { TileArea } from '@/game/world/reach';

export interface DroppedItem {
  id: number;
  itemId: number;
  count: number;
  /** Centre of the item, in pixels. */
  x: number;
  y: number;
}

/** Items floating in the world, waiting to be picked up. */
export class DroppedItems {
  private items: DroppedItem[];
  private nextId: number;

  constructor(items: DroppedItem[] = []) {
    this.items = [...items];
    this.nextId = items.reduce((max, { id }) => Math.max(max, id), 0) + 1;
  }

  get all(): readonly DroppedItem[] {
    return this.items;
  }

  /**
   * Drops an item in a tile, slightly off-centre so that several stay visible. `spread` is the size of
   * the area around the centre of the tile that it can be in, in pixels: anywhere in the tile by default.
   */
  drop(
    itemId: number,
    tileX: number,
    tileY: number,
    count = 1,
    spread = TILE_SIZE - DROPPED_ITEM_SIZE
  ): DroppedItem {
    const offset = () => TILE_SIZE / 2 + (Math.random() - 0.5) * spread;
    const item: DroppedItem = {
      id: this.nextId++,
      itemId,
      count,
      x: tileX * TILE_SIZE + offset(),
      y: tileY * TILE_SIZE + offset(),
    };
    this.items.push(item);
    return item;
  }

  /** The items that are at least partly in an area given in pixels. */
  inArea(area: TileArea): DroppedItem[] {
    const half = DROPPED_ITEM_SIZE / 2;
    return this.items.filter(
      ({ x, y }) =>
        x + half > area.left && x - half < area.right && y + half > area.top && y - half < area.bottom,
    );
  }

  /** Removes and returns the items touching a body (in pixels). */
  pickUp(body: TileArea): DroppedItem[] {
    const touched = this.inArea(body);
    if (touched.length > 0) this.items = this.items.filter((item) => !touched.includes(item));
    return touched;
  }
}
