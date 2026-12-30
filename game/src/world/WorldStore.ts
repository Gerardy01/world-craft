import type { DroppedItem } from './DroppedItems';

/** A whole world as the server sends it: only plain values and arrays, so it can be JSON. */
export interface WorldData {
  /** In tiles. */
  width: number;
  height: number;
  /** Tile holding the main door. */
  spawn: { x: number; y: number };
  /**
   * Block id of every tile, row by row from the top left, with 0 for air. So tile
   * (x, y) is at `y * width + x`.
   */
  blocks: number[];
  /** Same for the walls behind them. */
  walls: number[];
  droppedItems: DroppedItem[];
}

/** What is now in one tile. */
export interface TileChange {
  x: number;
  y: number;
  blockId: number;
  wallId: number;
}

/**
 * Where the world lives. Async because this will be the server; until then
 * MemoryWorldStore stands in for it. After loading, only changes are sent.
 */
export interface WorldStore {
  load(): Promise<WorldData>;
  setTile(change: TileChange): Promise<void>;
  addDroppedItem(item: DroppedItem): Promise<void>;
  removeDroppedItem(id: number): Promise<void>;
}
