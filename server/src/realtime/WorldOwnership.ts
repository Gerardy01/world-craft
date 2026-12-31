import type { WorldAccess } from '@/game/protocol';

/** Who can change a world. Never changed itself, only replaced: it may be in the middle of being saved. */
export interface WorldOwnership {
  /** The player who locked the world. Without one, everyone can build. */
  readonly admin: { readonly id: string; readonly name: string } | null;
  /** Accounts that the admin lets build too */
  readonly subAdminIds: readonly string[];
}

export const NO_OWNER: WorldOwnership = { admin: null, subAdminIds: [] };

export function getAccess({ admin, subAdminIds }: WorldOwnership, accountId: string): WorldAccess {
  if (!admin) return { owner: null, role: 'builder' };
  if (admin.id === accountId) return { owner: admin.name, role: 'owner' };
  return { owner: admin.name, role: subAdminIds.includes(accountId) ? 'builder' : 'visitor' };
}
