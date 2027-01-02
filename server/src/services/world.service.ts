import type { Account } from '@/models';
import type { WorldData } from '@/game/protocol';
import type { AreaLockData } from '@/models/world.model';
import type { AreaLock } from '@/realtime/AreaLocks';
import { type Member, NO_OWNER, type WorldOwnership } from '@/realtime/WorldOwnership';
import type { IAccountRepository } from '@/repositories/account.repository';
import type { IWorldRepository } from '@/repositories/world.repository';
import { generateWorld } from '@/utils/worldGenerator';

export interface StoredWorld {
  id: number;
  data: WorldData;
  ownership: WorldOwnership;
  areaLocks: AreaLock[];
}

export interface IWorldService {
  /** `name` has to be in uppercase */
  getOrCreateWorld(name: string): Promise<StoredWorld>;
}

export class WorldService implements IWorldService {
  constructor(
    private worldRepository: IWorldRepository,
    private accountRepository: Pick<IAccountRepository, 'findNames'>
  ) {}

  async getOrCreateWorld(name: string): Promise<StoredWorld> {
    let world = await this.worldRepository.findOneByName(name);
    if (!world) {
      await this.worldRepository.createIfMissing(name, generateWorld());
      // Read back, as someone else may have created it at the same moment
      world = await this.worldRepository.findOneByName(name);
    }
    if (!world) throw new Error(`World ${name} could not be created`);

    const { id, width, height, spawn_x, spawn_y, blocks, walls, dropped_items } = world;
    const { admin, sub_admin_ids, bans, area_locks, dropped_gems, signs, plants } = world;
    const coAdmins = admin ? await this.accountRepository.findNames(sub_admin_ids) : [];
    const spawn = { x: spawn_x, y: spawn_y };
    return {
      id,
      data: {
        name,
        width,
        height,
        spawn,
        blocks,
        walls,
        droppedItems: dropped_items,
        droppedGems: dropped_gems,
        signs,
        plants,
      },
      // Without an admin, like after their account was deleted, the rest no longer means anything
      ownership: admin
        ? { admin: toMember(admin), coAdmins: coAdmins.map(toMember), bans }
        : NO_OWNER,
      areaLocks: await this.nameLocks(area_locks),
    };
  }

  /** Without the locks of accounts that were deleted, and those as members */
  private async nameLocks(locks: AreaLockData[]): Promise<AreaLock[]> {
    const ids = new Set(locks.flatMap(({ ownerId, memberIds }) => [ownerId, ...memberIds]));
    const accounts = await this.accountRepository.findNames([...ids]);
    const members = new Map(accounts.map((account) => [account.id, toMember(account)]));
    return locks.flatMap(({ ownerId, memberIds, ...lock }) => {
      const owner = members.get(ownerId);
      if (!owner) return [];
      return [{ ...lock, owner, members: memberIds.flatMap((id) => members.get(id) ?? []) }];
    });
  }
}

function toMember({ id, username }: Account): Member {
  return { id, name: username ?? '' };
}
