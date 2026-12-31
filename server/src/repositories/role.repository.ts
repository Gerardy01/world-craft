import { Account, Role } from '@/models';

export interface IRoleRepository {
  /** Null for an account without a role */
  findOneByAccountId(accountId: string): Promise<Role | null>;
}

export class RoleRepository implements IRoleRepository {
  async findOneByAccountId(accountId: string): Promise<Role | null> {
    return await Role.findOne({
      include: { model: Account, as: 'accounts', where: { id: accountId }, attributes: [] },
    });
  }
}
