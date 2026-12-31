import type { WorldAccess } from '@/game/protocol';

/** Someone who can't enter a world for a while */
export interface Ban {
  /** Of their account */
  readonly id: string;
  readonly name: string;
  /** In ms since 1970 */
  readonly until: number;
}

/** Who can enter and change a world. Never changed itself, only replaced: it may be in the middle of being saved. */
export interface WorldOwnership {
  /** The player who locked the world. Without one, everyone can build. */
  readonly admin: { readonly id: string; readonly name: string } | null;
  /** Accounts that the admin lets build too. The game calls them co-admins. */
  readonly subAdminIds: readonly string[];
  /** May include some that are over */
  readonly bans: readonly Ban[];
}

/** The bans go with the owner: nobody else could undo them */
export const NO_OWNER: WorldOwnership = { admin: null, subAdminIds: [], bans: [] };

export function getAccess({ admin, subAdminIds }: WorldOwnership, accountId: string): WorldAccess {
  if (!admin) return { owner: null, role: 'builder' };
  if (admin.id === accountId) return { owner: admin.name, role: 'owner' };
  return { owner: admin.name, role: subAdminIds.includes(accountId) ? 'builder' : 'visitor' };
}

/** The ones that aren't over */
export function getActiveBans({ bans }: WorldOwnership): Ban[] {
  const now = Date.now();
  return bans.filter(({ until }) => until > now);
}
