import type { WorldData } from '@/game/protocol';
import type { WorldOwnership } from '@/realtime/WorldOwnership';
import type { IWorldRepository } from '@/repositories/world.repository';
import { generateWorld } from '@/utils/worldGenerator';

export interface StoredWorld {
  id: number;
  data: WorldData;
  ownership: WorldOwnership;
}

export interface IWorldService {
  /** `name` has to be in uppercase */
  getOrCreateWorld(name: string): Promise<StoredWorld>;
}

export class WorldService implements IWorldService {
  constructor(private worldRepository: IWorldRepository) {}

  async getOrCreateWorld(name: string): Promise<StoredWorld> {
    let world = await this.worldRepository.findOneByName(name);
    if (!world) {
      await this.worldRepository.createIfMissing(name, generateWorld());
      // Read back, as someone else may have created it at the same moment
      world = await this.worldRepository.findOneByName(name);
    }
    if (!world) throw new Error(`World ${name} could not be created`);

    const { id, width, height, spawn_x, spawn_y, blocks, walls, dropped_items, admin, sub_admin_ids } = world;
    const spawn = { x: spawn_x, y: spawn_y };
    return {
      id,
      data: { name, width, height, spawn, blocks, walls, droppedItems: dropped_items },
      ownership: {
        admin: admin ? { id: admin.id, name: admin.username ?? '' } : null,
        subAdminIds: sub_admin_ids,
      },
    };
  }
}
