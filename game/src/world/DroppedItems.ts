import { DROPPED_ITEM_SIZE } from '../config';
import type { TileArea } from './reach';

/** Something lying around in the world. */
export interface Dropped {
  id: number;
  /** Its centre, in pixels. */
  x: number;
  y: number;
}

export interface DroppedItem extends Dropped {
  itemId: number;
  count: number;
}

/**
 * Items, or with another type gems, floating in the world, waiting to be picked up. The server
 * decides what is dropped and who picks it up; the game keeps a copy.
 */
export class DroppedItems<Item extends Dropped = DroppedItem> {
  private items: Item[];

  constructor(items: Item[] = []) {
    this.items = [...items];
  }

  add(item: Item): void {
    this.items.push(item);
  }

  /** Returns the removed item, if there was one with this id. */
  remove(id: number): Item | undefined {
    const item = this.items.find((other) => other.id === id);
    if (item) this.items = this.items.filter((other) => other !== item);
    return item;
  }

  /** The items that are at least partly in an area given in pixels. */
  inArea(area: TileArea): Item[] {
    const half = DROPPED_ITEM_SIZE / 2;
    return this.items.filter(
      ({ x, y }) =>
        x + half > area.left && x - half < area.right && y + half > area.top && y - half < area.bottom,
    );
  }
}
