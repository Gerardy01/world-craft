import type { WorldAccess } from '@/game/protocol';

/** An account */
export interface Member {
  readonly id: string;
  readonly name: string;
}

/** Someone who can't enter a world for a while */
export interface Ban extends Member {
  /** In ms since 1970 */
  readonly until: number;
}

/** Who can enter and change a world. Never changed itself, only replaced: it may be in the middle of being saved. */
export interface WorldOwnership {
  /** The player who locked the world. Without one, everyone can build. */
  readonly admin: Member | null;
  /** Those who may do nearly all that the admin can. In the database these are the sub admins. */
  readonly coAdmins: readonly Member[];
  /** May include some that are over */
  readonly bans: readonly Ban[];
}

/** The bans go with the owner: nobody else could undo them */
export const NO_OWNER: WorldOwnership = { admin: null, coAdmins: [], bans: [] };

export function getAccess({ admin, coAdmins }: WorldOwnership, accountId: string): WorldAccess {
  if (!admin) return { owner: null, role: 'builder' };
  if (admin.id === accountId) return { owner: admin.name, role: 'owner' };
  return { owner: admin.name, role: coAdmins.some(({ id }) => id === accountId) ? 'builder' : 'visitor' };
}

/** The ones that aren't over */
export function getActiveBans({ bans }: WorldOwnership): Ban[] {
  const now = Date.now();
  return bans.filter(({ until }) => until > now);
}
