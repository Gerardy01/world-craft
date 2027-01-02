import { DROPPED_ITEM_SIZE, TILE_SIZE } from '@/game/config';
import type { TileArea } from '@/game/world/reach';

/** Between an item and whoever dropped it, in pixels, so that they don't pick it up again at once */
const DROPPER_GAP = 2;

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
   * `dropper` is the body (in pixels) of a player beside or partly in the tile, which the item stays clear of.
   */
  drop(
    itemId: number,
    tileX: number,
    tileY: number,
    count = 1,
    spread = TILE_SIZE - DROPPED_ITEM_SIZE,
    dropper?: TileArea
  ): DroppedItem {
    const offset = () => TILE_SIZE / 2 + (Math.random() - 0.5) * spread;
    let x = tileX * TILE_SIZE + offset();
    if (dropper) {
      const distance = DROPPED_ITEM_SIZE / 2 + DROPPER_GAP;
      const isRight = (tileX + 0.5) * TILE_SIZE > (dropper.left + dropper.right) / 2;
      x = isRight ? Math.max(x, dropper.right + distance) : Math.min(x, dropper.left - distance);
    }
    const item: DroppedItem = {
      id: this.nextId++,
      itemId,
      count,
      x,
      y: tileY * TILE_SIZE + offset(),
    };
    this.items.push(item);
    return item;
  }

  clear(): void {
    this.items = [];
  }

  /** The items that are at least partly in an area given in pixels. */
  inArea(area: TileArea): DroppedItem[] {
    const half = DROPPED_ITEM_SIZE / 2;
    return this.items.filter(
      ({ x, y }) =>
        x + half > area.left && x - half < area.right && y + half > area.top && y - half < area.bottom,
    );
  }

  /**
   * Takes from the items touching a body (in pixels). `take` is given each of those, and returns how
   * many of it were taken. What is left stays where it is. Returns the ids of the items that something
   * was taken from, each with what is `left` of it, if anything.
   */
  pickUp(body: TileArea, take: (item: DroppedItem) => number): { id: number; left?: DroppedItem }[] {
    return this.inArea(body).flatMap((item) => {
      const taken = take(item);
      if (taken === 0) return [];
      // A new one instead of a change to it, as it may be in the middle of being saved
      const left = taken < item.count ? { ...item, count: item.count - taken } : undefined;
      this.items = this.items.flatMap((other) => (other !== item ? [other] : left ? [left] : []));
      return [{ id: item.id, left }];
    });
  }
}
