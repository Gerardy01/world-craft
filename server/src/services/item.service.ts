import type { ItemStack } from '@/game/protocol';
import type { IItemRepository } from '@/repositories/item.repository';

export interface IItemService {
  getItems(accountId: string): Promise<ItemStack[]>;
}

export class ItemService implements IItemService {
  constructor(private itemRepository: IItemRepository) {}

  async getItems(accountId: string): Promise<ItemStack[]> {
    const items = await this.itemRepository.findAllByAccountId(accountId);
    return items.map(({ item_id, count, equipped }) => ({ itemId: item_id, count, equipped }));
  }
}
