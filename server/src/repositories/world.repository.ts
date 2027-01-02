import type { Transaction } from 'sequelize';
import type { WorldData, WorldLayout } from '@/game/protocol';
import { Account, World } from '@/models';
import type { AreaLockData } from '@/models/world.model';
import type { AreaLock } from '@/realtime/AreaLocks';
import type { WorldOwnership } from '@/realtime/WorldOwnership';

export interface IWorldRepository {
  /** Includes the name of its admin */
  findOneByName(name: string): Promise<World | null>;
  /** Does nothing if a world with this name exists */
  createIfMissing(name: string, layout: WorldLayout): Promise<void>;
  /** Saves the parts of a world that can change */
  update(
    id: number,
    data: WorldData,
    ownership: WorldOwnership,
    areaLocks: readonly AreaLock[],
    transaction: Transaction
  ): Promise<void>;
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
    { width, height, spawn, blocks, walls }: WorldLayout
  ): Promise<void> {
    await World.bulkCreate([{ name, width, height, spawn_x: spawn.x, spawn_y: spawn.y, blocks, walls }], {
      ignoreDuplicates: true,
    });
  }

  async update(
    id: number,
    { blocks, walls, droppedItems, droppedGems, signs, plants }: WorldData,
    { admin, coAdmins, bans }: WorldOwnership,
    areaLocks: readonly AreaLock[],
    transaction: Transaction
  ): Promise<void> {
    await World.update(
      {
        blocks,
        walls,
        dropped_items: droppedItems,
        dropped_gems: droppedGems,
        signs,
        plants,
        admin_id: admin?.id ?? null,
        sub_admin_ids: coAdmins.map((member) => member.id),
        bans,
        area_locks: areaLocks.map(toData),
      },
      { where: { id }, transaction }
    );
  }
}

function toData({ x, y, size, owner, members, tiles }: AreaLock): AreaLockData {
  return { x, y, size, ownerId: owner.id, memberIds: members.map(({ id }) => id), tiles: [...tiles] };
}
