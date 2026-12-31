import type { Socket } from 'socket.io';
import { getBlock } from '@/game/blocks/blocks';
import { TILE_SIZE } from '@/game/config';
import { DEV_ITEMS } from '@/game/items/devItems';
import type {
  BannedPlayer,
  ClientEvents,
  PlayerInfo,
  PlayerPosition,
  ServerEvents,
  TileState,
  WorldData,
  WorldSnapshot,
} from '@/game/protocol';
import { type DroppedItem, DroppedItems } from '@/game/world/DroppedItems';
import { mayHit, mayPlace } from '@/game/world/access';
import { getDropTile } from '@/game/world/dropTile';
import { getPlayerBox, standingIn } from '@/game/world/playerBox';
import { getReach, isInArea, overlapsTile } from '@/game/world/reach';
import { World } from '@/game/world/World';
import { MovementLimit, TokenBucket } from '@/realtime/limits';
import { type Ban, getAccess, getActiveBans, NO_OWNER, type WorldOwnership } from '@/realtime/WorldOwnership';
import type { PlayerInventory } from '@/realtime/PlayerInventory';

export type PlayerSocket = Socket<ClientEvents, ServerEvents>;

/** Someone who lost the connection can continue where they were for this long, in ms */
const RESUME_TIME = 60_000;
/** How long a ban lasts, in ms */
const BAN_TIME = 60 * 60 * 1000;
/** How far around the middle of a tile dropped items end up, in pixels. Leaves a gap to whoever dropped them. */
const DROP_SPREAD = 8;

/** A player in a world */
export interface RoomPlayer extends PlayerPosition {
  name: string;
  accountId: string;
  socket: PlayerSocket;
  inventory: PlayerInventory;
  movement: MovementLimit;
  /** A bit over how fast the game itself does these */
  hits: TokenBucket;
  places: TokenBucket;
  /** For equipping, dropping, trashing, getting hurt, the dev tool, and what only the owner can do */
  changes: TokenBucket;
}

/** A world with players in it. Decides what happens there, and tells everyone. */
export class WorldRoom {
  /** Whether there are changes to save */
  dirty = false;

  private world: World;
  private items: DroppedItems;
  private players = new Map<number, RoomPlayer>();
  private nextPlayerId = 1;
  /** Players to tell the others about, see `sendMoves` */
  private moved = new Set<RoomPlayer>();
  /** Where players were when they lost the connection, by account */
  private lastSeen = new Map<string, { x: number; y: number; at: number }>();

  constructor(
    readonly id: number,
    private data: WorldData,
    private owners: WorldOwnership
  ) {
    this.world = World.fromData(data);
    this.items = new DroppedItems(data.droppedItems);
  }

  get name(): string {
    return this.data.name;
  }

  get ownership(): WorldOwnership {
    return this.owners;
  }

  get isEmpty(): boolean {
    return this.players.size === 0;
  }

  /** The world as it is now */
  getData(): WorldData {
    const { name, width, height, spawn } = this.data;
    return { name, width, height, spawn, ...this.world.getLayers(), droppedItems: [...this.items.all] };
  }

  join(accountId: string, name: string, socket: PlayerSocket, inventory: PlayerInventory): RoomPlayer {
    const seen = this.lastSeen.get(accountId);
    this.lastSeen.delete(accountId);
    const position = seen && Date.now() - seen.at < RESUME_TIME ? { x: seen.x, y: seen.y } : this.spawnPoint;
    const player: RoomPlayer = {
      id: this.nextPlayerId++,
      name,
      ...position,
      facing: 1,
      accountId,
      socket,
      inventory,
      movement: new MovementLimit(),
      hits: new TokenBucket(12, 12),
      places: new TokenBucket(15, 15),
      changes: new TokenBucket(10, 20),
    };
    this.broadcast((other) => other.emit('playerJoined', this.toInfo(player)));
    this.players.set(player.id, player);
    return player;
  }

  getSnapshot(player: RoomPlayer): WorldSnapshot {
    this.world.restoreBlocks(Date.now());
    return {
      world: this.getData(),
      damaged: this.world.damagedTiles().map(({ x, y }) => this.world.getTile(x, y)),
      you: this.toInfo(player),
      players: [...this.players.values()].filter((other) => other !== player).map((other) => this.toInfo(other)),
      inventory: player.inventory.stacks,
      access: getAccess(this.owners, player.accountId),
      devTool: mayUseDevTool(player),
    };
  }

  /** `mayResume` is for a player who didn't choose to leave */
  leave(player: RoomPlayer, mayResume: boolean): void {
    this.players.delete(player.id);
    this.moved.delete(player);
    for (const [accountId, { at }] of this.lastSeen) {
      if (Date.now() - at >= RESUME_TIME) this.lastSeen.delete(accountId);
    }
    if (mayResume) this.lastSeen.set(player.accountId, { x: player.x, y: player.y, at: Date.now() });
    this.broadcast((other) => other.emit('playerLeft', player.id));
  }

  move(player: RoomPlayer, x: number, y: number, facing: 1 | -1): void {
    if (!this.canMoveTo(player, x, y)) {
      player.socket.emit('moveTo', player.x, player.y);
      return;
    }
    player.x = x;
    player.y = y;
    player.facing = facing;
    this.moved.add(player);
    this.pickUpItems(player);
  }

  /** Returns what the tile is afterwards, whether or not the player could hit it */
  hit(player: RoomPlayer, x: number, y: number): TileState {
    const now = Date.now();
    this.world.restoreBlocks(now);
    if (!this.canReach(player, x, y) || !player.hits.take()) return this.world.getTile(x, y);

    const block = this.world.getHitTarget(x, y);
    // Whoever is there takes the hit, rather than the wall behind them
    const shoved = block?.solid ? [] : this.playersAt(x, y).filter((other) => other !== player);
    if (!block || shoved.length > 0 || !mayHit(getAccess(this.owners, player.accountId), block)) {
      const shovedIds = shoved.map(({ id }) => id);
      this.broadcast((other) => other.emit('playerSwung', player.id, x, y, player.facing, shovedIds), player);
      return this.world.getTile(x, y);
    }

    const result = this.world.hit(x, y, player.inventory.stats.hitPower, now);
    const tile = this.world.getTile(x, y);
    this.broadcast((other) => other.emit('tile', tile, true, player.id), player);
    if (result === 'broken') {
      this.dirty = true;
      if (block.locksWorld) this.setOwners(NO_OWNER);
      const { itemId, count, mode } = block.drop;
      // Whatever doesn't go into their items ends up on the ground
      const given = mode === 'inventory' ? this.give(player, itemId, count) : 0;
      if (given < count) this.dropItem(itemId, x, y, count - given);
    }
    return tile;
  }

  /** Like `hit` */
  place(player: RoomPlayer, x: number, y: number, blockId: number): TileState {
    if (this.canPlace(player, x, y, blockId) && player.places.take() && this.world.place(x, y, blockId)) {
      player.inventory.remove(blockId, 1);
      this.dirty = true;
      const tile = this.world.getTile(x, y);
      this.broadcast((other) => other.emit('tile', tile, false, player.id), player);
      if (getBlock(blockId)?.locksWorld) {
        this.setOwners({ admin: { id: player.accountId, name: player.name }, subAdminIds: [], bans: [] });
      }
    }
    return this.world.getTile(x, y);
  }

  equip(player: RoomPlayer, itemId: number, equipped: boolean): void {
    if (player.changes.take() && player.inventory.setEquipped(itemId, equipped)) {
      this.broadcast((other) => other.emit('playerEquipped', player.id, player.inventory.equipped), player);
    }
    player.socket.emit('inventory', player.inventory.stacks);
  }

  drop(player: RoomPlayer, itemId: number, count: number): void {
    const tile = getDropTile(this.world, getPlayerBox(player), player.facing);
    if (tile && player.changes.take() && this.takeAway(player, itemId, count)) {
      const item = this.items.drop(itemId, tile.x, tile.y, count, DROP_SPREAD);
      this.announceDrop(item, player);
    }
    player.socket.emit('inventory', player.inventory.stacks);
  }

  trash(player: RoomPlayer, itemId: number, count: number): void {
    if (player.changes.take()) this.takeAway(player, itemId, count);
    player.socket.emit('inventory', player.inventory.stacks);
  }

  /** Health is up to the game for now, so this only tells the others */
  hurt(player: RoomPlayer, died: boolean): void {
    if (player.changes.take()) this.broadcast((other) => other.emit('playerHurt', player.id, died), player);
  }

  devGive(player: RoomPlayer, itemId: number): void {
    const item = DEV_ITEMS.find((other) => other.itemId === itemId);
    if (item && mayUseDevTool(player) && player.changes.take()) this.give(player, itemId, item.count);
  }

  /** Undefined if they may enter */
  getBan(accountId: string): Ban | undefined {
    return getActiveBans(this.owners).find(({ id }) => id === accountId);
  }

  /** Returns who is banned now, and has to be put out. Undefined if this player can't ban them. */
  ban(owner: RoomPlayer, name: string): RoomPlayer | undefined {
    const target = this.findOther(owner, name);
    if (!target || !this.mayManage(owner)) return undefined;
    const { id, name: bannedName, accountId } = target;
    this.owners = {
      ...this.owners,
      // Coming back later, they shouldn't be able to build
      subAdminIds: this.owners.subAdminIds.filter((other) => other !== accountId),
      bans: [...getActiveBans(this.owners), { id: accountId, name: bannedName, until: Date.now() + BAN_TIME }],
    };
    this.dirty = true;
    this.broadcast((other) => other.emit('playerBanned', id), target);
    return target;
  }

  unban(owner: RoomPlayer, name: string): BannedPlayer[] {
    if (this.mayManage(owner)) {
      this.owners = { ...this.owners, bans: getActiveBans(this.owners).filter((ban) => ban.name !== name) };
      this.dirty = true;
    }
    return this.getBans(owner);
  }

  /** Nobody, for a player who doesn't own the world */
  getBans(owner: RoomPlayer): BannedPlayer[] {
    if (!this.isOwner(owner)) return [];
    return getActiveBans(this.owners).map(({ name, until }) => ({ name, timeLeft: until - Date.now() }));
  }

  /** Returns false if this player can't do that */
  setCoAdmin(owner: RoomPlayer, name: string, coAdmin: boolean): boolean {
    const target = this.findOther(owner, name);
    if (!target || !this.mayManage(owner)) return false;
    const { id, accountId, socket } = target;
    const others = this.owners.subAdminIds.filter((other) => other !== accountId);
    this.owners = { ...this.owners, subAdminIds: coAdmin ? [...others, accountId] : others };
    this.dirty = true;
    this.broadcast((other) => other.emit('playerCoAdmin', id, coAdmin));
    socket.emit('access', getAccess(this.owners, accountId));
    return true;
  }

  /** Gives a player the items they are touching, as far as they can carry more */
  pickUpItems(player: RoomPlayer): void {
    const picked = this.items.pickUp(getPlayerBox(player), ({ itemId, count }) => player.inventory.add(itemId, count));
    if (picked.length === 0) return;
    this.dirty = true;
    for (const { id, left } of picked) {
      this.broadcast((other) => other.emit('itemPickedUp', id, player.id));
      if (left) this.broadcast((other) => other.emit('itemDropped', left));
    }
    player.socket.emit('inventory', player.inventory.stacks);
  }

  /** Tells everyone who moved since the last time. Not on every move, as there may be many players. */
  sendMoves(): void {
    if (this.moved.size === 0) return;
    const moved = [...this.moved];
    this.moved.clear();
    for (const receiver of this.players.values()) {
      const others = moved.filter((player) => player !== receiver);
      if (others.length > 0) receiver.socket.emit('playersMoved', others.map(toPosition));
    }
  }

  private get spawnPoint(): { x: number; y: number } {
    return standingIn(this.world.spawn);
  }

  private canMoveTo(player: RoomPlayer, x: number, y: number): boolean {
    const box = getPlayerBox({ x, y });
    // A pixel of room, for rounding
    const [width, height] = [this.world.width * TILE_SIZE + 1, this.world.height * TILE_SIZE + 1];
    if (box.left < -1 || box.top < -1 || box.right > width || box.bottom > height) return false;
    // Back to the main door after dying
    const spawn = this.spawnPoint;
    if (Math.abs(x - spawn.x) < TILE_SIZE && Math.abs(y - spawn.y) < TILE_SIZE) return true;
    return player.movement.allows(x - player.x, y - player.y);
  }

  private canReach(player: RoomPlayer, x: number, y: number): boolean {
    return this.world.inBounds(x, y) && isInArea(getReach(getPlayerBox(player)), x, y);
  }

  private canPlace(player: RoomPlayer, x: number, y: number, blockId: number): boolean {
    const block = getBlock(blockId);
    if (!block || !this.canReach(player, x, y) || player.inventory.count(blockId) === 0) return false;
    if (!mayPlace(getAccess(this.owners, player.accountId), block)) return false;
    return !block.solid || this.playersAt(x, y).length === 0;
  }

  private playersAt(x: number, y: number): RoomPlayer[] {
    return [...this.players.values()].filter((player) => overlapsTile(getPlayerBox(player), x, y));
  }

  private isOwner({ accountId }: RoomPlayer): boolean {
    return this.owners.admin?.id === accountId;
  }

  /** Whether a player can change something now that only the owner can */
  private mayManage(player: RoomPlayer): boolean {
    return this.isOwner(player) && player.changes.take();
  }

  private findOther(player: RoomPlayer, name: string): RoomPlayer | undefined {
    return [...this.players.values()].find((other) => other !== player && other.name === name);
  }

  private toInfo(player: RoomPlayer): PlayerInfo {
    const { name, accountId, inventory } = player;
    const coAdmin = this.owners.subAdminIds.includes(accountId);
    return { ...toPosition(player), name, equipped: inventory.equipped, coAdmin };
  }

  private setOwners(owners: WorldOwnership): void {
    this.owners = owners;
    this.dirty = true;
    for (const { socket, accountId } of this.players.values()) {
      socket.emit('access', getAccess(owners, accountId));
    }
  }

  /** Returns how many of them the player could take */
  private give(player: RoomPlayer, itemId: number, count: number): number {
    const added = player.inventory.add(itemId, count);
    player.socket.emit('inventory', player.inventory.stacks);
    return added;
  }

  private dropItem(itemId: number, x: number, y: number, count: number): void {
    this.announceDrop(this.items.drop(itemId, x, y, count));
  }

  /** Returns false, changing nothing, if the player doesn't have this many */
  private takeAway(player: RoomPlayer, itemId: number, count: number): boolean {
    const { inventory } = player;
    const before = inventory.equipped.length;
    if (!inventory.remove(itemId, count)) return false;
    // It may have been the last one of something they had on
    if (inventory.equipped.length !== before) {
      this.broadcast((other) => other.emit('playerEquipped', player.id, inventory.equipped), player);
    }
    return true;
  }

  private announceDrop(item: DroppedItem, dropper?: RoomPlayer): void {
    this.dirty = true;
    // Not passing undefined, which would arrive as null
    this.broadcast((other) => (dropper ? other.emit('itemDropped', item, dropper.id) : other.emit('itemDropped', item)));
    // It may land on someone who is standing still
    for (const player of this.players.values()) this.pickUpItems(player);
  }

  private broadcast(send: (socket: PlayerSocket) => void, except?: RoomPlayer): void {
    for (const player of this.players.values()) {
      if (player !== except) send(player.socket);
    }
  }
}

/** Everyone, for as long as the game is only being tested. Decide here who may once it is public. */
function mayUseDevTool(_player: RoomPlayer): boolean {
  return true;
}

function toPosition({ id, x, y, facing }: RoomPlayer): PlayerPosition {
  // A tenth of a pixel is plenty for drawing
  return { id, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, facing };
}
