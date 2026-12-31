import { Op, type Transaction } from 'sequelize';
import type { ItemStack } from '@/game/protocol';
import { Item } from '@/models';

export interface IItemRepository {
  /** In the order the player got them */
  findAllByAccountId(accountId: string): Promise<Item[]>;
  /** Makes these the only items of the account */
  replaceAll(accountId: string, stacks: ItemStack[], transaction: Transaction): Promise<void>;
}

export class ItemRepository implements IItemRepository {
  async findAllByAccountId(accountId: string): Promise<Item[]> {
    return await Item.findAll({
      where: { account_id: accountId },
      order: [
        ['created_at', 'ASC'],
        ['item_id', 'ASC'],
      ],
    });
  }

  async replaceAll(accountId: string, stacks: ItemStack[], transaction: Transaction): Promise<void> {
    await Item.destroy({
      where: { account_id: accountId, item_id: { [Op.notIn]: stacks.map(({ itemId }) => itemId) } },
      transaction,
    });
    if (stacks.length === 0) return;
    await Item.bulkCreate(
      stacks.map(({ itemId, count, equipped }) => ({ account_id: accountId, item_id: itemId, count, equipped })),
      { updateOnDuplicate: ['count', 'equipped', 'updated_at'], transaction }
    );
  }
}
