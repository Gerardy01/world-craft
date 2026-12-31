import type { Socket } from 'socket.io';
import { getBlock } from '@/game/blocks/blocks';
import { TILE_SIZE } from '@/game/config';
import { DEV_ITEMS } from '@/game/items/devItems';
import type {
  ClientEvents,
  PlayerInfo,
  PlayerPosition,
  ServerEvents,
  TileState,
  WorldData,
  WorldSnapshot,
} from '@/game/protocol';
import { type DroppedItem, DroppedItems } from '@/game/world/DroppedItems';
import { getDropTile } from '@/game/world/dropTile';
import { getPlayerBox, standingIn } from '@/game/world/playerBox';
import { getReach, isInArea, overlapsTile } from '@/game/world/reach';
import { World } from '@/game/world/World';
import { MovementLimit, TokenBucket } from '@/realtime/limits';
import type { PlayerInventory } from '@/realtime/PlayerInventory';

export type PlayerSocket = Socket<ClientEvents, ServerEvents>;

/** Someone who lost the connection can continue where they were for this long, in ms */
const RESUME_TIME = 60_000;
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
  /** For equipping, dropping, trashing, getting hurt and the dev tool */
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
    private data: WorldData
  ) {
    this.world = World.fromData(data);
    this.items = new DroppedItems(data.droppedItems);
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
    this.broadcast((other) => other.emit('playerJoined', toInfo(player)));
    this.players.set(player.id, player);
    return player;
  }

  getSnapshot(player: RoomPlayer): WorldSnapshot {
    this.world.restoreBlocks(Date.now());
    return {
      world: this.getData(),
      damaged: this.world.damagedTiles().map(({ x, y }) => this.world.getTile(x, y)),
      you: toInfo(player),
      players: [...this.players.values()].filter((other) => other !== player).map(toInfo),
      inventory: player.inventory.stacks,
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
    const block = this.world.getHitTarget(x, y);
    if (!block || !this.canReach(player, x, y) || !player.hits.take()) return this.world.getTile(x, y);

    const result = this.world.hit(x, y, player.inventory.stats.hitPower, now);
    const tile = this.world.getTile(x, y);
    this.broadcast((other) => other.emit('tile', tile, true, player.id), player);
    if (result === 'broken') {
      this.dirty = true;
      const { itemId, count, mode } = block.drop;
      if (mode === 'inventory') this.give(player, itemId, count);
      else this.dropItem(itemId, x, y, count);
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

  /** Gives a player the items they are touching */
  pickUpItems(player: RoomPlayer): void {
    const items = this.items.pickUp(getPlayerBox(player));
    if (items.length === 0) return;
    this.dirty = true;
    for (const item of items) {
      player.inventory.add(item.itemId, item.count);
      this.broadcast((other) => other.emit('itemPickedUp', item.id, player.id));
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
    if (!block.solid) return true;
    return ![...this.players.values()].some((other) => overlapsTile(getPlayerBox(other), x, y));
  }

  private give(player: RoomPlayer, itemId: number, count: number): void {
    player.inventory.add(itemId, count);
    player.socket.emit('inventory', player.inventory.stacks);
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
    this.broadcast((other) => other.emit('itemDropped', item, dropper?.id));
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

function toInfo(player: RoomPlayer): PlayerInfo {
  return { ...toPosition(player), name: player.name, equipped: player.inventory.equipped };
}
