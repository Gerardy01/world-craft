import { col, fn, type Transaction, where } from 'sequelize';
import { Account } from '@/models';

export interface IAccountRepository {
  findOneById(id: string): Promise<Account | null>;
  /** Only with their names. Without the ones that don't exist. */
  findNames(ids: string[]): Promise<Account[]>;
  findOneByEmail(email: string): Promise<Account | null>;
  findOneByUsername(username: string): Promise<Account | null>;
  create(record: { email: string; password: string }): Promise<Account>;
  updateUsername(account: Account, username: string): Promise<Account>;
  updatePassword(account: Account, hashedPassword: string): Promise<Account>;
  updateGems(id: string, gems: number, transaction: Transaction): Promise<void>;
}

export class AccountRepository implements IAccountRepository {
  async findOneById(id: string): Promise<Account | null> {
    return await Account.findByPk(id);
  }

  async findNames(ids: string[]): Promise<Account[]> {
    if (ids.length === 0) return [];
    return await Account.findAll({ where: { id: ids }, attributes: ['id', 'username'] });
  }

  async findOneByEmail(email: string): Promise<Account | null> {
    return await Account.findOne({ where: { email } });
  }

  async findOneByUsername(username: string): Promise<Account | null> {
    return await Account.findOne({ where: where(fn('LOWER', col('username')), username.toLowerCase()) });
  }

  async create(record: { email: string; password: string }): Promise<Account> {
    return await Account.create(record);
  }

  async updateUsername(account: Account, username: string): Promise<Account> {
    return await account.update({ username });
  }

  async updatePassword(account: Account, hashedPassword: string): Promise<Account> {
    return await account.update({ password: hashedPassword });
  }

  async updateGems(id: string, gems: number, transaction: Transaction): Promise<void> {
    await Account.update({ gems }, { where: { id }, transaction });
  }
}
