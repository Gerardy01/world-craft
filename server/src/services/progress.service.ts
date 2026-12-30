import type { ItemStack, WorldData } from '@/game/protocol';
import { sequelize } from '@/models';
import type { IItemRepository } from '@/repositories/item.repository';
import type { IWorldRepository } from '@/repositories/world.repository';

export interface IProgressService {
  /** Saves all of it, or nothing if any of it fails */
  save(
    worlds: { id: number; data: WorldData }[],
    items: { accountId: string; stacks: ItemStack[] }[]
  ): Promise<void>;
}

export class ProgressService implements IProgressService {
  constructor(
    private worldRepository: IWorldRepository,
    private itemRepository: IItemRepository
  ) {}

  async save(
    worlds: { id: number; data: WorldData }[],
    items: { accountId: string; stacks: ItemStack[] }[]
  ): Promise<void> {
    await sequelize.transaction(async (transaction) => {
      for (const { id, data } of worlds) await this.worldRepository.update(id, data, transaction);
      for (const { accountId, stacks } of items) {
        await this.itemRepository.replaceAll(accountId, stacks, transaction);
      }
    });
  }
}
