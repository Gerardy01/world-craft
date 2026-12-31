import { isPermission } from '@/config/permissions';
import type { RoleReturn } from '@/interfaces/IRole';
import type { IRoleRepository } from '@/repositories/role.repository';

export interface IRoleService {
  /** Null for an account without a role */
  getRole(accountId: string): Promise<RoleReturn | null>;
}

export class RoleService implements IRoleService {
  constructor(private roleRepository: IRoleRepository) {}

  async getRole(accountId: string): Promise<RoleReturn | null> {
    const role = await this.roleRepository.findOneByAccountId(accountId);
    // The table may still have permissions that no longer exist
    return role && { color: role.color, permissions: role.permissions.filter(isPermission) };
  }
}
