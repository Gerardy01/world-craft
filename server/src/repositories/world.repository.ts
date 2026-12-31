import type { Transaction } from 'sequelize';
import type { WorldData } from '@/game/protocol';
import { Account, World } from '@/models';
import type { WorldOwnership } from '@/realtime/WorldOwnership';

export interface IWorldRepository {
  /** Includes the name of its admin */
  findOneByName(name: string): Promise<World | null>;
  /** Does nothing if a world with this name exists */
  createIfMissing(name: string, layout: Omit<WorldData, 'name' | 'droppedItems'>): Promise<void>;
  /** Saves the parts of a world that can change */
  update(id: number, data: WorldData, ownership: WorldOwnership, transaction: Transaction): Promise<void>;
}

export class WorldRepository implements IWorldRepository {
  async findOneByName(name: string): Promise<World | null> {
    return await World.findOne({
      where: { name },
      include: { model: Account, as: 'admin', attributes: ['id', 'username'] },
    });
  }

  async createIfMissing(
    name: string,
    { width, height, spawn, blocks, walls }: Omit<WorldData, 'name' | 'droppedItems'>
  ): Promise<void> {
    await World.bulkCreate([{ name, width, height, spawn_x: spawn.x, spawn_y: spawn.y, blocks, walls }], {
      ignoreDuplicates: true,
    });
  }

  async update(
    id: number,
    { blocks, walls, droppedItems }: WorldData,
    { admin, coAdmins, bans }: WorldOwnership,
    transaction: Transaction
  ): Promise<void> {
    await World.update(
      {
        blocks,
        walls,
        dropped_items: droppedItems,
        admin_id: admin?.id ?? null,
        sub_admin_ids: coAdmins.map((member) => member.id),
        bans,
      },
      { where: { id }, transaction }
    );
  }
}
