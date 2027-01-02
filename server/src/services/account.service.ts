import { UniqueConstraintError } from 'sequelize';
import type { AccountReturn, CreateAccountDTO } from '@/interfaces/IAccount';
import type { Account } from '@/models';
import type { IHashProvider } from '@/provider/hash.provider';
import type { IAccountRepository } from '@/repositories/account.repository';
import { DataNotFound, ExistData, Unauthorized } from '@/utils/exceptions';

export interface IAccountService {
  createAccount(data: CreateAccountDTO): Promise<AccountReturn>;
  getAccountById(id: string): Promise<AccountReturn>;
  /** Null if there is none */
  findAccountByEmail(email: string): Promise<AccountReturn | null>;
  /** By email or username. Throws the same error whether the account or the password is wrong. */
  checkCredentials(identifier: string, password: string): Promise<AccountReturn>;
  updateUsername(id: string, username: string): Promise<AccountReturn>;
  updatePassword(id: string, password: string): Promise<void>;
  /** As last saved: while the account is in use, the WorldServer knows better */
  getGems(id: string): Promise<number>;
}

export class AccountService implements IAccountService {
  constructor(
    private accountRepository: IAccountRepository,
    private hashProvider: IHashProvider
  ) {}

  async createAccount({ email, password }: CreateAccountDTO): Promise<AccountReturn> {
    if (await this.accountRepository.findOneByEmail(email)) throw this.emailTaken();

    const hashedPassword = await this.hashProvider.hashString(password);
    try {
      return this.toReturn(await this.accountRepository.create({ email, password: hashedPassword }));
    } catch (e) {
      // Registered by another request in the meantime
      if (e instanceof UniqueConstraintError) throw this.emailTaken();
      throw e;
    }
  }

  async getAccountById(id: string): Promise<AccountReturn> {
    return this.toReturn(await this.findAccount(id));
  }

  async findAccountByEmail(email: string): Promise<AccountReturn | null> {
    const account = await this.accountRepository.findOneByEmail(email);
    return account && this.toReturn(account);
  }

  async checkCredentials(identifier: string, password: string): Promise<AccountReturn> {
    const account = identifier.includes('@')
      ? await this.accountRepository.findOneByEmail(identifier.toLowerCase())
      : await this.accountRepository.findOneByUsername(identifier);

    if (!account || !(await this.hashProvider.compareHash(password, account.password))) {
      throw new Unauthorized('Invalid username/email or password', 'AUTH003');
    }
    return this.toReturn(account);
  }

  async updateUsername(id: string, username: string): Promise<AccountReturn> {
    const account = await this.findAccount(id);
    try {
      return this.toReturn(await this.accountRepository.updateUsername(account, username));
    } catch (e) {
      if (e instanceof UniqueConstraintError) throw new ExistData('Username already taken', 'ACCOUNT003');
      throw e;
    }
  }

  async updatePassword(id: string, password: string): Promise<void> {
    const account = await this.findAccount(id);
    await this.accountRepository.updatePassword(account, await this.hashProvider.hashString(password));
  }

  async getGems(id: string): Promise<number> {
    return (await this.findAccount(id)).gems;
  }

  private async findAccount(id: string): Promise<Account> {
    const account = await this.accountRepository.findOneById(id);
    if (!account) throw new DataNotFound('Account not found', 'ACCOUNT002');
    return account;
  }

  private emailTaken(): ExistData {
    return new ExistData('Email already in use', 'ACCOUNT001');
  }

  private toReturn({ id, username, email, created_at }: Account): AccountReturn {
    return { id, username, email, createdAt: created_at };
  }
}
