import type { Socket } from 'socket.io';
import type { Drop } from '@/game/blocks/Block';
import type { ChangingWorld } from '@/game/blocks/behaviors';
import { getBlock } from '@/game/blocks/blocks';
import { TILE_SIZE } from '@/game/config';
import { DroppedGems } from '@/game/gems/DroppedGems';
import { addBonuses } from '@/game/items/items';
import type {
  AreaLockChange,
  AreaLockDetails,
  ClientEvents,
  Permission,
  PlayerInfo,
  PlayerPosition,
  PlayerStatus,
  PlayerTag,
  ServerEvents,
  TileState,
  WorldAccess,
  WorldData,
  WorldMembers,
  WorldSnapshot,
} from '@/game/protocol';
import { SHOP_OFFERS } from '@/game/shop/offers';
import { type DroppedItem, DroppedItems } from '@/game/world/DroppedItems';
import { getTileAccess, mayHit, mayPlace, type TileAccess } from '@/game/world/access';
import { getDropTile } from '@/game/world/dropTile';
import { getPlayerBox, standingIn } from '@/game/world/playerBox';
import { getReach, isInArea, overlapsTile } from '@/game/world/reach';
import { World } from '@/game/world/World';
import { type AreaLock, AreaLocks, getLockRole, toLockInfo } from '@/realtime/AreaLocks';
import { type TradeParty, Trades } from '@/realtime/Trades';
import { Signs } from '@/realtime/Signs';
import { MovementLimit, TokenBucket } from '@/realtime/limits';
import { type Ban, getAccess, getActiveBans, type Member, NO_OWNER, type WorldOwnership } from '@/realtime/WorldOwnership';
import type { PlayerInventory } from '@/realtime/PlayerInventory';
import { addModGems, addModItem, type PlayerPowers } from '@/realtime/PlayerPowers';

export type PlayerSocket = Socket<ClientEvents, ServerEvents>;

/** Someone who lost the connection can continue where they were for this long, in ms */
const RESUME_TIME = 60_000;
/** How long a ban lasts, in ms */
const BAN_TIME = 60 * 60 * 1000;
/** How far around the middle of a tile dropped items end up, in pixels. Leaves a gap to whoever dropped them. */
const DROP_SPREAD = 8;

/** A player in a world */
export interface RoomPlayer extends PlayerPosition {
  /** Their own, which others may not get to see: use `getShownName` for them */
  name: string;
  accountId: string;
  socket: PlayerSocket;
  inventory: PlayerInventory;
  powers: PlayerPowers;
  /** See PlayerTag */
  roleColor: string | null;
  movement: MovementLimit;
  /** A bit over how fast the game itself does these */
  hits: TokenBucket;
  places: TokenBucket;
  /** For equipping, dropping, trashing, getting hurt, using the wrench, and what a role allows */
  changes: TokenBucket;
  messages: TokenBucket;
  status: PlayerStatus;
  statuses: TokenBucket;
  /** For asking others to trade */
  tradeRequests: TokenBucket;
}

/** A world with players in it. Decides what happens there, and tells everyone. */
export class WorldRoom {
  /** Whether there are changes to save */
  dirty = false;
  /** Those going on here */
  readonly trades = new Trades((a, b) => this.exchange(a, b));

  private world: World;
  private items: DroppedItems;
  private gems: DroppedGems;
  private areaLocks: AreaLocks;
  private signs: Signs;
  private players = new Map<number, RoomPlayer>();
  private nextPlayerId = 1;
  /** Players to tell the others about, see `sendMoves` */
  private moved = new Set<RoomPlayer>();
  /** Where players were when they lost the connection, by account */
  private lastSeen = new Map<string, { x: number; y: number; at: number }>();

  constructor(
    readonly id: number,
    private data: WorldData,
    private owners: WorldOwnership,
    areaLocks: readonly AreaLock[]
  ) {
    this.world = World.fromData(data);
    this.world.setPlants(data.plants);
    this.items = new DroppedItems(data.droppedItems);
    this.gems = new DroppedGems(data.droppedGems);
    this.areaLocks = new AreaLocks(this.world, areaLocks, (x, y) => this.announceLock(x, y));
    this.signs = new Signs(this.world, data.signs, (sign) => {
      this.dirty = true;
      this.broadcast((other) => other.emit('sign', sign));
    });
  }

  get name(): string {
    return this.data.name;
  }

  get ownership(): WorldOwnership {
    return this.owners;
  }

  get locks(): AreaLock[] {
    return this.areaLocks.all;
  }

  get isEmpty(): boolean {
    return this.players.size === 0;
  }

  /** The world as it is now */
  getData(): WorldData {
    const { name, width, height, spawn } = this.data;
    return {
      name,
      width,
      height,
      spawn,
      ...this.world.getLayers(),
      droppedItems: [...this.items.all],
      droppedGems: [...this.gems.all],
      signs: this.signs.all,
      plants: this.world.plants,
    };
  }

  join(
    accountId: string,
    name: string,
    socket: PlayerSocket,
    inventory: PlayerInventory,
    powers: PlayerPowers,
    roleColor: string | null
  ): RoomPlayer {
    const seen = this.lastSeen.get(accountId);
    this.lastSeen.delete(accountId);
    const mayResume =
      seen && Date.now() - seen.at < RESUME_TIME && (powers.has('moveAnywhere') || !this.isInSolid(seen));
    const position = mayResume ? { x: seen.x, y: seen.y } : this.spawnPoint;
    const player: RoomPlayer = {
      id: this.nextPlayerId++,
      name,
      ...position,
      facing: 1,
      accountId,
      socket,
      inventory,
      powers,
      roleColor,
      movement: new MovementLimit(),
      hits: new TokenBucket(12, 12),
      places: new TokenBucket(15, 15),
      changes: new TokenBucket(10, 20),
      messages: new TokenBucket(1, 5),
      status: null,
      statuses: new TokenBucket(5, 20),
      tradeRequests: new TokenBucket(0.2, 4),
    };
    this.broadcastAbout(player, (other) => other.emit('playerJoined', this.toInfo(player)));
    this.players.set(player.id, player);
    return player;
  }

  getSnapshot(player: RoomPlayer): WorldSnapshot {
    this.world.restoreBlocks(Date.now());
    return {
      world: this.getData(),
      now: Date.now(),
      damaged: this.world.damagedTiles().map(({ x, y }) => this.world.getTile(x, y)),
      you: this.toInfo(player),
      players: [...this.players.values()]
        .filter((other) => other !== player && !isHidden(other))
        .map((other) => this.toInfo(other)),
      inventory: player.inventory.stacks,
      gems: player.inventory.gems,
      access: getAccess(this.owners, player.accountId),
      areaLocks: this.areaLocks.all.map((lock) => toLockInfo(lock, player.accountId)),
      powers: player.powers.list,
    };
  }

  /** `mayResume` is for a player who didn't choose to leave */
  leave(player: RoomPlayer, mayResume: boolean): void {
    this.trades.stop(player, 'left');
    this.players.delete(player.id);
    this.moved.delete(player);
    for (const [accountId, { at }] of this.lastSeen) {
      if (Date.now() - at >= RESUME_TIME) this.lastSeen.delete(accountId);
    }
    if (mayResume) this.lastSeen.set(player.accountId, { x: player.x, y: player.y, at: Date.now() });
    this.broadcastAbout(player, (other) => other.emit('playerLeft', player.id));
  }

  move(player: RoomPlayer, x: number, y: number, facing: 1 | -1): void {
    if (!this.canMoveTo(player, x, y)) {
      player.socket.emit('moveTo', player.x, player.y);
      return;
    }
    player.x = x;
    player.y = y;
    player.facing = facing;
    if (!isHidden(player)) this.moved.add(player);
    this.pickUpItems(player);
  }

  /** Returns what the tile is afterwards, whether or not the player could hit it */
  hit(player: RoomPlayer, x: number, y: number): TileState {
    const now = Date.now();
    this.world.restoreBlocks(now);
    if (!this.canReach(player, x, y) || !player.hits.take()) return this.world.getTile(x, y);

    const block = this.world.getHitTarget(x, y);
    // Whoever is there takes the hit, rather than the wall behind them
    const shoved = block?.solid ? [] : this.playersInTheWay(player, x, y).filter((other) => other !== player);
    const access = this.getAccessAt(player, x, y);
    if (!block || shoved.length > 0 || !mayHit(access, block, player.powers.has('buildAnywhere'))) {
      const shovedIds = shoved.map(({ id }) => id);
      const send = (other: PlayerSocket) => other.emit('playerSwung', player.id, x, y, player.facing, shovedIds);
      // Hitting the air gives away someone hidden, but whoever is shoved has to know
      if (shoved.length > 0) this.broadcast(send, player);
      else this.broadcastAbout(player, send);
      return this.world.getTile(x, y);
    }

    const { hitPower } = addBonuses(player.inventory.stats, player.powers.bonuses);
    const age = this.world.getAge(x, y, now);
    const result = this.world.hit(x, y, hitPower, now);
    const tile = this.world.getTile(x, y);
    this.broadcast((other) => other.emit('tile', tile, true, player.id), player);
    if (result === 'broken') {
      this.dirty = true;
      block.onBreak(this.changesBy(player, x, y));
      const { drops, gems } = block.getYield(age);
      for (const drop of drops) this.handOut(player, drop, x, y);
      this.dropGems(x, y, gems);
    }
    return tile;
  }

  /** Gives or drops something that came out of a block that a player broke */
  private handOut(player: RoomPlayer, { itemId, count, mode }: Drop, x: number, y: number): void {
    // Whatever doesn't go into their items ends up on the ground
    const given = mode === 'inventory' ? this.give(player, itemId, count) : 0;
    if (given < count) this.dropItem(itemId, x, y, count - given);
  }

  /** Like `hit` */
  place(player: RoomPlayer, x: number, y: number, blockId: number): TileState {
    if (this.canPlace(player, x, y, blockId) && player.places.take() && this.world.place(x, y, blockId, Date.now())) {
      player.inventory.remove(blockId, 1);
      this.dirty = true;
      const tile = this.world.getTile(x, y);
      this.broadcast((other) => other.emit('tile', tile, false, player.id), player);
      getBlock(blockId)?.onPlace(this.changesBy(player, x, y));
    }
    return this.world.getTile(x, y);
  }

  /** What a block that this player placed or broke at a tile can do to the world */
  private changesBy({ accountId, name }: RoomPlayer, x: number, y: number): ChangingWorld {
    return {
      claim: () => this.setOwners({ admin: { id: accountId, name }, coAdmins: [], bans: [] }),
      release: () => this.setOwners(NO_OWNER),
      claimArea: (size) => this.areaLocks.add(x, y, size, { id: accountId, name }),
      releaseArea: () => this.areaLocks.remove(x, y),
      erase: () => this.signs.write({ x, y, text: '' }),
    };
  }

  equip(player: RoomPlayer, itemId: number, equipped: boolean): void {
    if (player.changes.take() && player.inventory.setEquipped(itemId, equipped)) {
      this.broadcastAbout(player, (other) => other.emit('playerEquipped', player.id, player.inventory.equipped));
    }
    player.socket.emit('inventory', player.inventory.stacks);
  }

  drop(player: RoomPlayer, itemId: number, count: number): void {
    const box = getPlayerBox(player);
    const tile = getDropTile(this.world, box, player.facing);
    if (tile && player.changes.take() && this.takeAway(player, itemId, count)) {
      const item = this.items.drop(itemId, tile.x, tile.y, count, DROP_SPREAD, box);
      this.announceDrop(item, player);
    }
    player.socket.emit('inventory', player.inventory.stacks);
  }

  trash(player: RoomPlayer, itemId: number, count: number): void {
    if (player.changes.take()) this.takeAway(player, itemId, count);
    player.socket.emit('inventory', player.inventory.stacks);
  }

  /** Returns a code of what is wrong, or null */
  trade(player: RoomPlayer, playerId: number): string | null {
    // Trading would give them away
    if (isHidden(player)) return 'TRADE002';
    const other = this.findOther(player, playerId);
    return other ? this.trades.start(player, other) : 'WORLD003';
  }

  /** Health is up to the game for now, so this only tells the others */
  hurt(player: RoomPlayer, died: boolean): void {
    if (player.changes.take()) this.broadcastAbout(player, (other) => other.emit('playerHurt', player.id, died));
  }

  /** Returns a code of what is wrong, or null */
  buy(player: RoomPlayer, offerId: string, amount: number): string | null {
    const offer = SHOP_OFFERS.find(({ id }) => id === offerId);
    if (!offer) return 'SHOP004';
    if (!player.changes.take()) return 'SHOP003';
    const problem = player.inventory.buy(offer, amount);
    if (problem) return problem;
    player.socket.emit('inventory', player.inventory.stacks);
    player.socket.emit('gems', player.inventory.gems);
    return null;
  }

  /** Returns false if this player can't do that */
  addGems(player: RoomPlayer, amount: number): boolean {
    if (!player.changes.take() || !addModGems(player.powers, player.inventory, amount)) return false;
    player.socket.emit('gems', player.inventory.gems);
    return true;
  }

  addItem(player: RoomPlayer, itemId: number): void {
    if (!player.changes.take() || !addModItem(player.powers, player.inventory, itemId)) return;
    player.socket.emit('inventory', player.inventory.stacks);
  }

  /** Returns false if this player can't do that */
  setPower(player: RoomPlayer, key: Permission, active: boolean): boolean {
    const wasHidden = isHidden(player);
    if (!player.changes.take() || !player.powers.set(key, active)) return false;
    if (isHidden(player) === wasHidden) return true;
    // To the others it is as if they leave, or enter
    this.moved.delete(player);
    if (wasHidden) {
      this.broadcastAbout(player, (other) => other.emit('playerJoined', this.toInfo(player)));
      this.pickUpItems(player);
    } else {
      this.trades.stop(player, 'left');
      this.broadcast((other) => other.emit('playerLeft', player.id), player);
    }
    return true;
  }

  /** Returns false if this player can't do that */
  clear(player: RoomPlayer): boolean {
    if (!player.powers.has('clearWorld') || !player.changes.take()) return false;
    this.world.clear();
    this.items.clear();
    this.gems.clear();
    this.signs.tidyUp();
    this.dirty = true;
    this.broadcast((other) => other.emit('worldCleared'));
    return true;
  }

  /** Passes on what a player says, without keeping it. Returns false if that is too much, or they are hidden: it would give them away. */
  chat(player: RoomPlayer, text: string): boolean {
    if (isHidden(player) || !player.messages.take()) return false;
    this.broadcast((other) => other.emit('chat', player.id, text));
    return true;
  }

  /** Shows the others what a player is busy with */
  setStatus(player: RoomPlayer, status: PlayerStatus): void {
    // Stopping always gets through, or it would stay there
    if (status === player.status || (status !== null && !player.statuses.take())) return;
    player.status = status;
    this.broadcastAbout(player, (other) => other.emit('playerStatus', player.id, status));
  }

  /** Returns false if this player can't do that */
  pull(player: RoomPlayer, playerId: number): boolean {
    const target = this.findOther(player, playerId);
    if (!target || !this.mayCommand(player, target)) return false;
    const { x, y } = player;
    target.x = x;
    target.y = y;
    // They didn't get here by moving
    target.movement = new MovementLimit();
    this.moved.add(target);
    this.broadcast((other) => other.emit('playerPulled', target.id, getShownName(player), x, y));
    this.pickUpItems(target);
    return true;
  }

  /** Like `pull`. Health is up to the game, so that is what lets them die. */
  kill(player: RoomPlayer, playerId: number): boolean {
    const target = this.findOther(player, playerId);
    if (!target || !this.mayCommand(player, target)) return false;
    target.socket.emit('killed', getShownName(player));
    return true;
  }

  /** Returns false if this player can't do that, or it is not a block that can be locked */
  lockBlock(player: RoomPlayer, x: number, y: number, locked: boolean): boolean {
    const lock = this.world.getBlock(x, y)?.lock;
    if (!lock || !this.mayManage(player, this.getAccessAt(player, x, y))) return false;
    if (lock.locked === locked) return true;
    this.world.setBlockId(x, y, lock.otherId);
    this.dirty = true;
    const tile = this.world.getTile(x, y);
    this.broadcast((other) => other.emit('blockLocked', tile));
    return true;
  }

  /** Returns false if this player can't do that, or there is nothing to write on */
  write(player: RoomPlayer, x: number, y: number, text: string): boolean {
    const mayWrite = this.world.getBlock(x, y)?.writable && this.getAccessAt(player, x, y).role !== 'visitor';
    if (!mayWrite || !player.changes.take()) return false;
    this.signs.write({ x, y, text });
    return true;
  }

  /** Null for who isn't the owner of an area lock there */
  getAreaLock(player: RoomPlayer, x: number, y: number): AreaLockDetails | null {
    const lock = this.areaLocks.get(x, y);
    if (!lock || lock.owner.id !== player.accountId) return null;
    const others = [...this.players.values()].filter(
      (other) => !isHidden(other) && this.getAccessAt(other, x, y).role === 'visitor'
    );
    return {
      size: lock.size,
      covered: lock.tiles.length,
      members: lock.members.map(({ name }) => name),
      others: others.map((other) => ({ id: other.id, name: getShownName(other) })),
    };
  }

  /** Returns how the lock is afterwards, or null if this player can't do that */
  changeAreaLock(player: RoomPlayer, x: number, y: number, change: AreaLockChange): AreaLockDetails | null {
    const lock = this.areaLocks.get(x, y);
    if (!lock || lock.owner.id !== player.accountId || !player.changes.take()) return null;
    switch (change.type) {
      case 'shape':
        this.areaLocks.reshape(lock, change.shape);
        break;
      case 'give': {
        const target = this.findOther(player, change.playerId);
        if (!target) return null;
        const { accountId: id, name } = target;
        this.areaLocks.setMembers(lock, [...lock.members.filter((member) => member.id !== id), { id, name }]);
        break;
      }
      case 'take':
        this.areaLocks.setMembers(
          lock,
          lock.members.filter(({ name }) => name !== change.name)
        );
    }
    return this.getAreaLock(player, x, y);
  }

  /** Undefined if they may enter */
  getBan(accountId: string): Ban | undefined {
    return getActiveBans(this.owners).find(({ id }) => id === accountId);
  }

  /** Returns who is banned now, and has to be put out. Undefined if this player can't ban them. */
  ban(player: RoomPlayer, playerId: number): RoomPlayer | undefined {
    const target = this.findOther(player, playerId);
    if (!target || !this.mayCommand(player, target)) return undefined;
    const { id, name: bannedName, accountId } = target;
    this.owners = {
      ...this.owners,
      // Banned by the owner, they are no co-admin when they come back. Another co-admin can't decide that.
      coAdmins: this.owners.coAdmins.filter((member) => member.id !== accountId || !this.isOwner(player)),
      bans: [...getActiveBans(this.owners), { id: accountId, name: bannedName, until: Date.now() + BAN_TIME }],
    };
    this.dirty = true;
    this.broadcast((other) => other.emit('playerBanned', id), target);
    return target;
  }

  unban(player: RoomPlayer, name: string): WorldMembers {
    if (this.isOwner(player) && player.changes.take()) {
      this.owners = { ...this.owners, bans: getActiveBans(this.owners).filter((ban) => ban.name !== name) };
      this.dirty = true;
    }
    return this.getMembers(player);
  }

  /** Nobody, for a player who doesn't own the world */
  getMembers(player: RoomPlayer): WorldMembers {
    if (!this.isOwner(player)) return { coAdmins: [], banned: [] };
    return {
      coAdmins: this.owners.coAdmins.map((member) => member.name),
      banned: getActiveBans(this.owners).map(({ name, until }) => ({ name, timeLeft: until - Date.now() })),
    };
  }

  /** Returns false if this player can't do that */
  setCoAdmin(player: RoomPlayer, playerId: number, coAdmin: boolean): boolean {
    const target = this.findOther(player, playerId);
    if (!target) return false;
    return this.changeCoAdmin(player, { id: target.accountId, name: target.name }, coAdmin);
  }

  /** Same for someone who may not be here, by their own name */
  removeCoAdmin(player: RoomPlayer, name: string): boolean {
    const member = this.owners.coAdmins.find((other) => other.name === name);
    return member !== undefined && this.changeCoAdmin(player, member, false);
  }

  private changeCoAdmin(player: RoomPlayer, member: Member, coAdmin: boolean): boolean {
    if (!this.isOwner(player) || !player.changes.take()) return false;
    const others = this.owners.coAdmins.filter(({ id }) => id !== member.id);
    this.owners = { ...this.owners, coAdmins: coAdmin ? [...others, member] : others };
    this.dirty = true;
    const target = this.findByAccount(member.id);
    if (target) {
      target.socket.emit('access', getAccess(this.owners, member.id));
      this.sendTag(target);
    }
    return true;
  }

  /** Shows a player under another name, or with null, their own. Returns false if they can't do that. */
  setAlias(player: RoomPlayer, alias: string | null): boolean {
    if (!player.changes.take() || !player.powers.setAlias(alias)) return false;
    player.socket.emit('powers', player.powers.list);
    this.sendTag(player);
    return true;
  }

  /** Gives a player the items and gems they are touching, as far as they can carry more. Not to someone hidden: the others would see them go. */
  pickUpItems(player: RoomPlayer): void {
    if (isHidden(player)) return;
    this.pickUpGems(player);
    const picked = this.items.pickUp(getPlayerBox(player), ({ itemId, count }) => player.inventory.add(itemId, count));
    if (picked.length === 0) return;
    this.dirty = true;
    for (const { id, left } of picked) {
      this.broadcast((other) => other.emit('itemPickedUp', id, player.id));
      if (left) this.broadcast((other) => other.emit('itemDropped', left));
    }
    player.socket.emit('inventory', player.inventory.stacks);
  }

  private pickUpGems(player: RoomPlayer): void {
    const picked = this.gems.pickUp(getPlayerBox(player));
    if (picked.length === 0) return;
    this.dirty = true;
    player.inventory.addGems(picked.reduce((total, { value }) => total + value, 0));
    const ids = picked.map(({ id }) => id);
    this.broadcast((other) => other.emit('gemsPickedUp', ids, player.id));
    player.socket.emit('gems', player.inventory.gems);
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

  /** Whether a player at this position is in a solid block, like someone who could move anywhere */
  private isInSolid({ x, y }: { x: number; y: number }): boolean {
    const box = getPlayerBox({ x, y });
    const [right, bottom] = [Math.floor(box.right / TILE_SIZE), Math.floor(box.bottom / TILE_SIZE)];
    for (let tileY = Math.floor(box.top / TILE_SIZE); tileY <= bottom; tileY++) {
      for (let tileX = Math.floor(box.left / TILE_SIZE); tileX <= right; tileX++) {
        if (this.world.getBlock(tileX, tileY)?.solid && overlapsTile(box, tileX, tileY)) return true;
      }
    }
    return false;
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
    return player.powers.has('moveAnywhere') || player.movement.allows(x - player.x, y - player.y);
  }

  private canReach(player: RoomPlayer, x: number, y: number): boolean {
    if (!this.world.inBounds(x, y)) return false;
    return player.powers.has('reachAnywhere') || isInArea(getReach(getPlayerBox(player)), x, y);
  }

  private canPlace(player: RoomPlayer, x: number, y: number, blockId: number): boolean {
    const block = getBlock(blockId);
    if (!block || !this.canReach(player, x, y) || player.inventory.count(blockId) === 0) return false;
    const access = this.getAccessAt(player, x, y);
    if (!mayPlace(access, block, player.powers.has('buildAnywhere'))) return false;
    return !block.solid || this.playersInTheWay(player, x, y).length === 0;
  }

  /** Everyone at a tile, as far as `player` can know */
  private playersInTheWay(player: RoomPlayer, x: number, y: number): RoomPlayer[] {
    return [...this.players.values()].filter(
      (other) => (other === player || !isHidden(other)) && overlapsTile(getPlayerBox(other), x, y)
    );
  }

  private getAccessAt({ accountId }: RoomPlayer, x: number, y: number): TileAccess {
    const lock = this.areaLocks.findCovering(x, y);
    return getTileAccess(
      getAccess(this.owners, accountId),
      lock && { owner: lock.owner.name, role: getLockRole(lock, accountId) },
      this.areaLocks.othersHaveAny(accountId)
    );
  }

  private isOwner({ accountId }: RoomPlayer): boolean {
    return this.owners.admin?.id === accountId;
  }

  /** Whether a player can use the wrench now, for what the owner and everyone else with access can do */
  private mayManage(player: RoomPlayer, { owner, role }: WorldAccess): boolean {
    return owner !== null && role !== 'visitor' && player.changes.take();
  }

  /** Same for using it on another player, which is only for the owner of the world and co-admins. Nobody can on the owner. */
  private mayCommand(player: RoomPlayer, target: RoomPlayer): boolean {
    return !this.isOwner(target) && this.mayManage(player, getAccess(this.owners, player.accountId));
  }

  /** Undefined too if they are hidden */
  private findOther(player: RoomPlayer, playerId: number): RoomPlayer | undefined {
    const other = this.players.get(playerId);
    return other && other !== player && !isHidden(other) ? other : undefined;
  }

  private findByAccount(accountId: string): RoomPlayer | undefined {
    return [...this.players.values()].find((player) => player.accountId === accountId);
  }

  private toInfo(player: RoomPlayer): PlayerInfo {
    return { ...toPosition(player), ...this.getTag(player), equipped: player.inventory.equipped, status: player.status };
  }

  private getTag(player: RoomPlayer): PlayerTag {
    const { accountId, powers, roleColor } = player;
    const disguised = powers.alias !== null;
    return {
      name: getShownName(player),
      roleColor: disguised ? null : roleColor,
      // Everyone can know whose world it is, and so who that would be
      owner: !disguised && this.isOwner(player),
      coAdmin: this.owners.coAdmins.some((member) => member.id === accountId),
    };
  }

  /** Tells everyone who can see a player, and themselves, that something about it changed */
  private sendTag(player: RoomPlayer): void {
    const tag = this.getTag(player);
    player.socket.emit('playerTag', player.id, tag);
    this.broadcastAbout(player, (other) => other.emit('playerTag', player.id, tag));
  }

  /** Tells everyone what the area lock at a tile is now, if there still is one */
  private announceLock(x: number, y: number): void {
    this.dirty = true;
    const lock = this.areaLocks.get(x, y);
    for (const { socket, accountId } of this.players.values()) {
      socket.emit('areaLock', x, y, lock ? toLockInfo(lock, accountId) : null);
    }
  }

  private setOwners(owners: WorldOwnership): void {
    this.owners = owners;
    this.dirty = true;
    for (const { socket, accountId } of this.players.values()) {
      socket.emit('access', getAccess(owners, accountId));
    }
    // Without an owner, the game knows that nobody has any of this
    const owner = owners.admin && this.findByAccount(owners.admin.id);
    if (owner) this.sendTag(owner);
  }

  /** Returns how many of them the player could take */
  private give(player: RoomPlayer, itemId: number, count: number): number {
    const added = player.inventory.add(itemId, count);
    player.socket.emit('inventory', player.inventory.stacks);
    return added;
  }

  /** Gives two players what the other offers. Both have to have that, and room for it. */
  private exchange(a: TradeParty, b: TradeParty): void {
    for (const { player, items } of [a, b]) {
      for (const { itemId, count } of items) this.takeAway(player, itemId, count);
    }
    for (const [{ player }, { items }] of [[a, b], [b, a]] as const) {
      for (const { itemId, count } of items) player.inventory.add(itemId, count);
      player.socket.emit('inventory', player.inventory.stacks);
    }
    this.broadcast((other) => other.emit('traded', [a.player.id, b.player.id], [a.items, b.items]));
  }

  private dropItem(itemId: number, x: number, y: number, count: number): void {
    this.announceDrop(this.items.drop(itemId, x, y, count));
  }

  private dropGems(x: number, y: number, amount: number): void {
    if (amount === 0) return;
    const { added, merged } = this.gems.drop(x, y, amount);
    this.dirty = true;
    this.broadcast((other) => other.emit('gemsDropped', added, merged));
    // Like for items
    for (const player of this.players.values()) this.pickUpItems(player);
  }

  /** Returns false, changing nothing, if the player doesn't have this many */
  private takeAway(player: RoomPlayer, itemId: number, count: number): boolean {
    const { inventory } = player;
    const before = inventory.equipped.length;
    if (!inventory.remove(itemId, count)) return false;
    // It may have been the last one of something they had on
    if (inventory.equipped.length !== before) {
      this.broadcastAbout(player, (other) => other.emit('playerEquipped', player.id, inventory.equipped));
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

  /** Tells the others something about a player, unless that is hidden from them */
  private broadcastAbout(player: RoomPlayer, send: (socket: PlayerSocket) => void): void {
    if (!isHidden(player)) this.broadcast(send, player);
  }

  private broadcast(send: (socket: PlayerSocket) => void, except?: RoomPlayer): void {
    for (const player of this.players.values()) {
      if (player !== except) send(player.socket);
    }
  }
}

/** Whether the others must not notice that this player is here */
function isHidden(player: RoomPlayer): boolean {
  return player.powers.has('invisible');
}

/** The name for others to see */
function getShownName(player: RoomPlayer): string {
  return player.powers.alias ?? player.name;
}

function toPosition({ id, x, y, facing }: RoomPlayer): PlayerPosition {
  // A tenth of a pixel is plenty for drawing
  return { id, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, facing };
}
