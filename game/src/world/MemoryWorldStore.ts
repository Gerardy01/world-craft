import type { DroppedItem } from './DroppedItems';
import { World } from './World';
import type { TileChange, WorldData, WorldStore } from './WorldStore';

/** Mock of the future server: a new random world on every page load. */
export class MemoryWorldStore implements WorldStore {
  private readonly data: WorldData = { ...World.generate().toData(), droppedItems: [] };

  /** A copy by way of JSON, like what would arrive from a real server. */
  async load(): Promise<WorldData> {
    return JSON.parse(JSON.stringify(this.data)) as WorldData;
  }

  async setTile({ x, y, blockId, wallId }: TileChange): Promise<void> {
    const index = y * this.data.width + x;
    this.data.blocks[index] = blockId;
    this.data.walls[index] = wallId;
  }

  async addDroppedItem(item: DroppedItem): Promise<void> {
    this.data.droppedItems.push({ ...item });
  }

  async removeDroppedItem(id: number): Promise<void> {
    this.data.droppedItems = this.data.droppedItems.filter((item) => item.id !== id);
  }
}
