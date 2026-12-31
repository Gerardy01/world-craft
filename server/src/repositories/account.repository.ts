import { col, fn, where } from 'sequelize';
import { Account } from '@/models';

export interface IAccountRepository {
  findOneById(id: string): Promise<Account | null>;
  findOneByEmail(email: string): Promise<Account | null>;
  findOneByUsername(username: string): Promise<Account | null>;
  create(record: { email: string; password: string }): Promise<Account>;
  updateUsername(account: Account, username: string): Promise<Account>;
  updatePassword(account: Account, hashedPassword: string): Promise<Account>;
}

export class AccountRepository implements IAccountRepository {
  async findOneById(id: string): Promise<Account | null> {
    return await Account.findByPk(id);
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
}
