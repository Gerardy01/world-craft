import { DROPPED_ITEM_SIZE } from '../config';
import type { TileArea } from './reach';

export interface DroppedItem {
  id: number;
  itemId: number;
  count: number;
  /** Centre of the item, in pixels. */
  x: number;
  y: number;
}

/**
 * Items floating in the world, waiting to be picked up. The server
 * decides what is dropped and who picks it up; the game keeps a copy.
 */
export class DroppedItems {
  private items: DroppedItem[];

  constructor(items: DroppedItem[] = []) {
    this.items = [...items];
  }

  add(item: DroppedItem): void {
    this.items.push(item);
  }

  /** Returns the removed item, if there was one with this id. */
  remove(id: number): DroppedItem | undefined {
    const item = this.items.find((other) => other.id === id);
    if (item) this.items = this.items.filter((other) => other !== item);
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
}
