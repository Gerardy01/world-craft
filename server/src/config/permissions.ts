import permissions from '@/config/permissions.json';
import type { Permission, PermissionData } from '@/game/protocol';

/** Everything a role can allow. Which ones it does is in the `permissions` of the roles table. */
export const PERMISSIONS: Readonly<Record<Permission, PermissionData>> = permissions;

export function isPermission(key: unknown): key is Permission {
  return typeof key === 'string' && Object.hasOwn(PERMISSIONS, key);
}
