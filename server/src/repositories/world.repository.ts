import type { Transaction } from 'sequelize';
import type { WorldData } from '@/game/protocol';
import { World } from '@/models';

export interface IWorldRepository {
  findOneByName(name: string): Promise<World | null>;
  /** Does nothing if a world with this name exists */
  createIfMissing(name: string, layout: Omit<WorldData, 'name' | 'droppedItems'>): Promise<void>;
  /** Saves the parts of a world that can change */
  update(id: number, data: WorldData, transaction: Transaction): Promise<void>;
}

export class WorldRepository implements IWorldRepository {
  async findOneByName(name: string): Promise<World | null> {
    return await World.findOne({ where: { name } });
  }

  async createIfMissing(
    name: string,
    { width, height, spawn, blocks, walls }: Omit<WorldData, 'name' | 'droppedItems'>
  ): Promise<void> {
    await World.bulkCreate([{ name, width, height, spawn_x: spawn.x, spawn_y: spawn.y, blocks, walls }], {
      ignoreDuplicates: true,
    });
  }

  async update(id: number, { blocks, walls, droppedItems }: WorldData, transaction: Transaction): Promise<void> {
    await World.update({ blocks, walls, dropped_items: droppedItems }, { where: { id }, transaction });
  }
}
