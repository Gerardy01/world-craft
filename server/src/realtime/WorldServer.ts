import { findModItems, type ModItemQuery } from '@/game/items/modItems';
import type { FriendNews, ItemStack, KickReason, ModItemPage, ModTools, Permission, Power, WorldSnapshot } from '@/game/protocol';
import type { RoleReturn } from '@/interfaces/IRole';
import { TokenBucket } from '@/realtime/limits';
import { LoadingCache } from '@/realtime/LoadingCache';
import { PlayerInventory } from '@/realtime/PlayerInventory';
import { addModGems, addModItem, PlayerPowers } from '@/realtime/PlayerPowers';
import { type PlayerSocket, type RoomPlayer, WorldRoom } from '@/realtime/WorldRoom';
import type { IAccountService } from '@/services/account.service';
import type { IFriendService } from '@/services/friend.service';
import type { IItemService } from '@/services/item.service';
import type { IProgressService } from '@/services/progress.service';
import type { IRoleService } from '@/services/role.service';
import type { IWorldService } from '@/services/world.service';

/** Time between telling players about each other's moves, in ms */
const MOVES_INTERVAL = 50;
/** Time between saving to the database, in ms. A crash loses at most this much. */
const SAVE_INTERVAL = 5000;
/** How long a world without players, or the items of someone who left, stay in memory, in ms */
const IDLE_TIME = 60_000;

/** A player's visit to a world */
export interface Visit {
  room: WorldRoom;
  player: RoomPlayer;
}

/**
 * All worlds that have players in them. What happens there is kept in memory and saved every few
 * seconds, so there can only be one of these: a second server would not know about its changes.
 */
export class WorldServer {
  private rooms: LoadingCache<WorldRoom>;
  private inventories: LoadingCache<PlayerInventory>;
  /** By account. A player can only be in one world at a time. */
  private visits = new Map<string, Visit>();
  /** By account. Entering may create a world, so not without limit. */
  private joinLimits = new Map<string, TokenBucket>();
  /** By account, only of those with a role. Kept until the server stops, so that they stay invisible from world to world. */
  private powers = new Map<string, PlayerPowers>();
  private saving?: Promise<void>;
  private timers: NodeJS.Timeout[] = [];

  constructor(
    worldService: IWorldService,
    itemService: IItemService,
    accountService: Pick<IAccountService, 'getGems'>,
    private progressService: IProgressService,
    private friendService: Pick<IFriendService, 'getFriendIds'>,
    private roleService: IRoleService
  ) {
    this.rooms = new LoadingCache(async (name) => {
      const { id, data, ownership, areaLocks } = await worldService.getOrCreateWorld(name);
      return new WorldRoom(id, data, ownership, areaLocks);
    });
    this.inventories = new LoadingCache(async (accountId) => {
      const [items, gems] = await Promise.all([itemService.getItems(accountId), accountService.getGems(accountId)]);
      return new PlayerInventory(accountId, items, gems);
    });
  }

  start(): void {
    this.timers = [
      setInterval(() => this.rooms.loaded().forEach((room) => room.sendMoves()), MOVES_INTERVAL),
      setInterval(() => void this.save().then(() => this.tidyUp()), SAVE_INTERVAL),
    ];
  }

  /** Call when no more players can join */
  async stop(): Promise<void> {
    this.timers.forEach(clearInterval);
    // One that was already going on may have missed the latest changes
    await this.saving;
    await this.save();
  }

  mayJoin(accountId: string): boolean {
    let limit = this.joinLimits.get(accountId);
    if (!limit) this.joinLimits.set(accountId, (limit = new TokenBucket(0.5, 15)));
    return limit.take();
  }

  /**
   * `worldName` has to be in uppercase. A player who is banned there gets for how long that still is, in ms.
   * Undefined if the player was gone before it was done.
   */
  async join(
    account: { accountId: string; username: string },
    worldName: string,
    socket: PlayerSocket
  ): Promise<{ visit: Visit; snapshot: WorldSnapshot } | { banTimeLeft: number } | undefined> {
    const { accountId, username } = account;
    const [room, inventory, role] = await Promise.all([
      this.rooms.get(worldName),
      this.inventories.get(accountId),
      this.roleService.getRole(accountId),
    ]);
    if (!socket.connected) return undefined;

    const ban = room.getBan(accountId);
    if (ban) return { banTimeLeft: ban.until - Date.now() };

    // Nothing below waits, so nothing can come in between
    this.kick(accountId, 'otherDevice', socket);
    const powers = this.renewPowers(accountId, role);
    const player = room.join(accountId, username, socket, inventory, powers, role?.color ?? null);
    inventory.inUse = true;
    const visit = { room, player };
    this.visits.set(accountId, visit);
    void this.tellFriendsWhere(accountId);
    return { visit, snapshot: room.getSnapshot(player) };
  }

  /** Does nothing if the visit is over already. For `mayResume` see WorldRoom. */
  leave(visit: Visit, mayResume: boolean): void {
    const { room, player } = visit;
    if (this.visits.get(player.accountId) !== visit) return;
    this.visits.delete(player.accountId);
    player.inventory.inUse = false;
    room.leave(player, mayResume);
    void this.tellFriendsWhere(player.accountId);
  }

  /** Puts another player out of the world for a while. Returns false if this player can't do that. */
  ban({ room, player }: Visit, playerId: number): boolean {
    const banned = room.ban(player, playerId);
    if (banned) this.kick(banned.accountId, 'banned');
    return banned !== undefined;
  }

  /** Switches a power of the player's role on or off. Returns false if they can't do that. */
  setPower({ room, player }: Visit, key: Permission, active: boolean): boolean {
    const wasHidden = player.powers.has('invisible');
    if (!room.setPower(player, key, active)) return false;
    if (player.powers.has('invisible') !== wasHidden) void this.tellFriendsWhere(player.accountId);
    return true;
  }

  /** What a player's role lets them do, wherever they are */
  async getModTools(accountId: string): Promise<ModTools> {
    const powers = await this.getPowers(accountId);
    if (powers.isEmpty) return { powers: [], inventory: [], gems: 0 };
    const { stacks, gems } = await this.inventories.get(accountId);
    return { powers: powers.list, inventory: stacks, gems };
  }

  /** Some of what the player can add to their items, or undefined if they can't do that */
  async findModItems(accountId: string, query: ModItemQuery): Promise<ModItemPage | undefined> {
    return (await this.getPowers(accountId)).has('addItem') ? findModItems(query) : undefined;
  }

  /** Like `setPower`, wherever the player is. Returns all of their powers, or undefined if they can't do that. */
  async setPowerAnywhere(accountId: string, key: Permission, active: boolean): Promise<Power[] | undefined> {
    const powers = await this.getPowers(accountId);
    // On another device
    const visit = this.visits.get(accountId);
    if (!visit) return powers.set(key, active) ? powers.list : undefined;
    if (!this.setPower(visit, key, active)) return undefined;
    visit.player.socket.emit('powers', visit.player.powers.list);
    return visit.player.powers.list;
  }

  /** Like `setPowerAnywhere`, for the name that others see. Null for their own. */
  async setAliasAnywhere(accountId: string, alias: string | null): Promise<Power[] | undefined> {
    const powers = await this.getPowers(accountId);
    const visit = this.visits.get(accountId);
    const done = visit ? visit.room.setAlias(visit.player, alias) : powers.setAlias(alias);
    return done ? powers.list : undefined;
  }

  /** Returns all items of the player, or undefined if they can't do that */
  async addItemAnywhere(accountId: string, itemId: number): Promise<ItemStack[] | undefined> {
    const powers = await this.getPowers(accountId);
    const inventory = await this.inventories.get(accountId);
    if (!addModItem(powers, inventory, itemId)) return undefined;
    this.visits.get(accountId)?.player.socket.emit('inventory', inventory.stacks);
    return inventory.stacks;
  }

  /** Returns how many gems the player has now, or undefined if they can't do that */
  async addGemsAnywhere(accountId: string, amount: number): Promise<{ gems: number } | undefined> {
    const powers = await this.getPowers(accountId);
    const inventory = await this.inventories.get(accountId);
    if (!addModGems(powers, inventory, amount)) return undefined;
    this.visits.get(accountId)?.player.socket.emit('gems', inventory.gems);
    return { gems: inventory.gems };
  }

  /** Of a player who may not be in any world */
  private async getPowers(accountId: string): Promise<PlayerPowers> {
    const role = await this.roleService.getRole(accountId);
    // While they are in one, their role counts as it was when they entered
    return this.visits.get(accountId)?.player.powers ?? this.renewPowers(accountId, role);
  }

  private renewPowers(accountId: string, role: RoleReturn | null): PlayerPowers {
    const powers = new PlayerPowers(role?.permissions ?? [], this.powers.get(accountId));
    if (powers.isEmpty) this.powers.delete(accountId);
    else this.powers.set(accountId, powers);
    return powers;
  }

  /** Ends an account's visit, if any. `successor` is the connection that takes over. */
  kick(accountId: string, reason: KickReason, successor?: PlayerSocket): void {
    const visit = this.visits.get(accountId);
    if (!visit) return;
    this.leave(visit, successor !== undefined);
    const { socket } = visit.player;
    if (socket === successor) return;
    socket.emit('kicked', reason);
    socket.disconnect();
  }

  /** Of the world a player is in, or null if they aren't playing, or don't want anyone to know */
  getWorldName(accountId: string): string | null {
    const visit = this.visits.get(accountId);
    return !visit || visit.player.powers.has('invisible') ? null : visit.room.name;
  }

  /** Tells the friends who are playing too that this player is now in another world, or in none */
  private async tellFriendsWhere(accountId: string): Promise<void> {
    // Nobody to tell
    if (this.visits.size === 0) return;
    try {
      for (const friendId of await this.friendService.getFriendIds(accountId)) {
        // Where they are by now: finding the friends took a moment
        this.visits.get(friendId)?.player.socket.emit('friendMoved', accountId, this.getWorldName(accountId));
      }
    } catch (error) {
      console.error('Could not tell the friends of a player where they are', error);
    }
  }

  /** Lets a player who is in a world know that their friends or requests are different now */
  tellFriendsChanged(accountId: string, news: FriendNews | null): void {
    this.visits.get(accountId)?.player.socket.emit('friendsChanged', news);
  }

  /** Saves everything that changed, all or nothing: a block is never in both a world and someone's items. */
  private async save(): Promise<void> {
    this.saving ??= this.saveChanges().finally(() => {
      this.saving = undefined;
    });
    await this.saving;
  }

  private async saveChanges(): Promise<void> {
    const rooms = this.rooms.loaded().filter(({ dirty }) => dirty);
    const inventories = this.inventories.loaded().filter(({ dirty }) => dirty);
    if (rooms.length === 0 && inventories.length === 0) return;

    const worlds = rooms.map((room) => ({
      id: room.id,
      data: room.getData(),
      ownership: room.ownership,
      areaLocks: room.locks,
    }));
    const belongings = inventories.map(({ accountId, stacks, gems }) => ({ accountId, stacks, gems }));
    // Before saving, as more may change in the meantime
    for (const changed of [...rooms, ...inventories]) changed.dirty = false;
    try {
      await this.progressService.save(worlds, belongings);
    } catch (error) {
      console.error('Could not save, trying again soon', error);
      for (const changed of [...rooms, ...inventories]) changed.dirty = true;
    }
  }

  private tidyUp(): void {
    this.rooms.evict(IDLE_TIME, (room) => room.isEmpty && !room.dirty);
    this.inventories.evict(IDLE_TIME, ({ inUse, dirty }) => !inUse && !dirty);
    for (const [accountId, limit] of this.joinLimits) {
      if (limit.isFull) this.joinLimits.delete(accountId);
    }
  }
}
