import type { ItemStack } from '@/game/protocol';
import { sequelize } from '@/models';
import type { IAccountRepository } from '@/repositories/account.repository';
import type { IItemRepository } from '@/repositories/item.repository';
import type { IWorldRepository } from '@/repositories/world.repository';
import type { StoredWorld } from '@/services/world.service';

/** What a player has */
export interface StoredBelongings {
  accountId: string;
  stacks: ItemStack[];
  gems: number;
}

export interface IProgressService {
  /** Saves all of it, or nothing if any of it fails */
  save(worlds: StoredWorld[], belongings: StoredBelongings[]): Promise<void>;
}

export class ProgressService implements IProgressService {
  constructor(
    private worldRepository: IWorldRepository,
    private itemRepository: IItemRepository,
    private accountRepository: IAccountRepository
  ) {}

  async save(worlds: StoredWorld[], belongings: StoredBelongings[]): Promise<void> {
    await sequelize.transaction(async (transaction) => {
      for (const { id, data, ownership, areaLocks } of worlds) {
        await this.worldRepository.update(id, data, ownership, areaLocks, transaction);
      }
      for (const { accountId, stacks, gems } of belongings) {
        await this.itemRepository.replaceAll(accountId, stacks, transaction);
        await this.accountRepository.updateGems(accountId, gems, transaction);
      }
    });
  }
}
