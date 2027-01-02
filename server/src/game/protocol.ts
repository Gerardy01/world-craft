import type { PlayerStats } from '@/game/items/stats';
import type { DroppedGem } from '@/game/gems/DroppedGems';
import type { DroppedItem } from '@/game/world/DroppedItems';

// Everything that goes over the live connection. The game has the same in
// game/src/net/protocol.ts: change both.

/** Path of the connection, on the same address as the game itself. */
export const SOCKET_PATH = '/api/socket';

/** A whole world: only plain values and arrays, so it can be sent and saved as it is. */
export interface WorldData {
  name: string;
  /** In tiles. */
  width: number;
  height: number;
  /** Tile holding the main door. */
  spawn: { x: number; y: number };
  /**
   * Block id of every tile, row by row from the top left, with 0 for air. So tile
   * (x, y) is at `y * width + x`.
   */
  blocks: number[];
  /** Same for the walls behind them. */
  walls: number[];
  droppedItems: DroppedItem[];
  droppedGems: DroppedGem[];
  /** Without those that nothing is written on. */
  signs: SignText[];
  /** When each block that grows was placed. */
  plants: Plant[];
}

/** A block that grows. */
export interface Plant {
  x: number;
  y: number;
  /** In ms, on the clock of the server. */
  plantedAt: number;
}

/** Only what a world is made of. */
export type WorldLayout = Pick<WorldData, 'width' | 'height' | 'spawn' | 'blocks' | 'walls'>;

/** What is written on a block that is `writable`. */
export interface SignText {
  /** Tile of the block. */
  x: number;
  y: number;
  text: string;
}

export interface ItemStack {
  /** Id of a block, or of something in EQUIPMENT_DATA. */
  itemId: number;
  count: number;
  equipped: boolean;
}

/** What is in a tile, and how many hit points its front-most block has lost. */
export interface TileState {
  x: number;
  y: number;
  blockId: number;
  wallId: number;
  damage: number;
}

export interface PlayerPosition {
  /** Number of this player in the world, for as long as they are in it. */
  id: number;
  /** Top left of the player's collision box, in pixels. */
  x: number;
  y: number;
  /** 1 for right, -1 for left. */
  facing: 1 | -1;
}

/** What shows above a player. */
export interface PlayerTag {
  /** Maybe not their own, see `changeName`. So others can have the same: only the id says who someone is. */
  name: string;
  /** Color of the name of someone with a role, like '#4b0082'. Null for most players. */
  roleColor: string | null;
  /** Whether the world is theirs. Not for someone under another name. */
  owner: boolean;
  /** Whether they may do nearly all that the owner of this world can. */
  coAdmin: boolean;
}

/** What a player is busy with, which shows beside them: writing a message, or being in a menu or other window. */
export type PlayerStatus = 'typing' | 'away' | null;

export interface PlayerInfo extends PlayerPosition, PlayerTag {
  /** Ids of the items they have equipped. */
  equipped: number[];
  status: PlayerStatus;
}

/** What a role can allow. The server has the details of each in config/permissions.json. */
export type Permission =
  | 'addItem'
  | 'addGems'
  | 'changeName'
  | 'clearWorld'
  | 'moveAnywhere'
  | 'invisible'
  | 'buildAnywhere'
  | 'reachAnywhere'
  | 'zoomOut'
  | 'oneHit';

export interface PermissionData {
  name: string;
  description: string;
  /** Whether the player switches it on and off. */
  toggle: boolean;
  /** Added to the player's stats while it is on. */
  bonus?: Partial<PlayerStats>;
}

/** Something this player may do because of their role. */
export interface Power extends PermissionData {
  key: Permission;
  active: boolean;
  /** For `changeName`: the name they go by now, or null for their own. */
  alias?: string | null;
}

/** For what moderators can do outside of worlds: over HTTP, not the live connection. */
export interface ModTools {
  /** Empty for most players. */
  powers: Power[];
  /** Empty without any powers. */
  inventory: ItemStack[];
  /** Like `WorldSnapshot.gems`, or 0 without any powers. */
  gems: number;
}

/** Some of the items that moderators can add to their own: over HTTP too. */
export interface ModItemPage {
  /** `count` is how many they get at a time. */
  items: { itemId: number; count: number }[];
  /** To ask for the next page with, or null if this is the last one. */
  nextCursor: number | null;
}

/** Who a world belongs to, and what that means for this player. */
export interface WorldAccess {
  /** Name of the player who locked the world, or null if nobody did. */
  owner: string | null;
  /** A builder can do all but touch the lock: with an owner, that is a co-admin. Without one, it is everyone. */
  role: 'owner' | 'builder' | 'visitor';
}

/** A lock that makes a part of the world someone's own. Never covers what another one does. */
export interface AreaLockInfo {
  /** Tile of the lock. */
  x: number;
  y: number;
  /** Name of the player who placed it. */
  owner: string;
  /** What it allows this player. A builder can do all but touch the lock. */
  role: WorldAccess['role'];
  /** The tiles it covers, by index as in WorldData. */
  tiles: number[];
}

/** A square around the lock, or only the blocks and walls that are connected to it. */
export type AreaShape = 'square' | 'blocks';

/** What the owner of a lock can change about it. To `give` access goes by player, to `take` it by their own name. */
export type AreaLockChange =
  | { type: 'shape'; shape: AreaShape }
  | { type: 'give'; playerId: number }
  | { type: 'take'; name: string };

/** What the owner of a lock sees about it. */
export interface AreaLockDetails {
  /** Width of the square, in tiles. It never covers more tiles than are in that. */
  size: number;
  /** How many tiles it covers. */
  covered: number;
  /** Names of those with access, also if they aren't here. */
  members: string[];
  /** The players who are here and can't build there yet. */
  others: { id: number; name: string }[];
}

/** All there is to know when entering a world. After that, only changes are sent. */
export interface WorldSnapshot {
  world: WorldData;
  /** What time it is on the server, to compare with that of plants. */
  now: number;
  /** Tiles that have been hit but not broken. */
  damaged: TileState[];
  you: PlayerInfo;
  /** The others. */
  players: PlayerInfo[];
  inventory: ItemStack[];
  /** How many the player has, to pay with in the shop. */
  gems: number;
  access: WorldAccess;
  areaLocks: AreaLockInfo[];
  /** Empty for most players. */
  powers: Power[];
}

/** `banTimeLeft` is in ms, for a player who is banned from the world. */
export type JoinResult =
  | { ok: true; snapshot: WorldSnapshot }
  | { ok: false; code: string; banTimeLeft?: number };

/** A player who can't enter the world for a while. */
export interface BannedPlayer {
  name: string;
  /** In ms. */
  timeLeft: number;
}

export interface PlaceResult {
  tile: TileState;
  inventory: ItemStack[];
}

/** Why the server ended a player's visit. */
export type KickReason = 'otherDevice' | 'passwordChanged' | 'banned';

/** What another player did about being friends. */
export interface FriendNews {
  type: 'requested' | 'accepted';
  username: string;
}

/** What the owner of a world sees about it. */
export interface WorldMembers {
  /** Names, also of those who aren't here. */
  coAdmins: string[];
  banned: BannedPlayer[];
}

/** Items a player offers in a trade. */
export interface TradeItem {
  itemId: number;
  count: number;
}

export interface TradeSide {
  items: TradeItem[];
  /** Whether they agreed to `TradeState.stage` as it is now. */
  accepted: boolean;
}

/** A trade between two players, as one of them sees it. */
export interface TradeState {
  id: number;
  /** The other player. */
  partnerId: number;
  /** Whether that player answered yet. */
  partnerJoined: boolean;
  /** Once both accept what is offered, that can't change any more and both have to confirm it. */
  stage: 'offering' | 'confirming';
  /** Goes up with everything that makes earlier accepting no longer count. */
  version: number;
  mine: TradeSide;
  theirs: TradeSide;
  /** Why it could not go on: one of them can't carry this many of an item. */
  full: { itemId: number; mine: boolean } | null;
}

/**
 * Why a trade ended without anything changing hands. With 'changed', someone no longer had what they offered;
 * with 'tooLate', only one of them confirmed.
 */
export type TradeEndReason = 'cancelled' | 'declined' | 'noAnswer' | 'left' | 'changed' | 'tooLate';

/** What the game can ask of the server. It answers through `done`, also if it refuses. */
export interface ClientEvents {
  join(worldName: string, done: (result: JoinResult) => void): void;
  move(x: number, y: number, facing: 1 | -1): void;
  /** Hits whatever is at a tile, which may be a player or nothing at all. */
  hit(x: number, y: number, done: (tile: TileState) => void): void;
  place(x: number, y: number, blockId: number, done: (result: PlaceResult) => void): void;
  /** Equips an item, or puts it away. The answer is an `inventory`. */
  equip(itemId: number, equipped: boolean): void;
  /** Drops items in front of the player, if there is room: see `getDropTile`. The answer is an `inventory`. */
  drop(itemId: number, count: number): void;
  /** Destroys items. The answer is an `inventory`. */
  trash(itemId: number, count: number): void;
  /** The player got hurt, or died of it. Only for the others to see. */
  hurt(died: boolean): void;
  /** Says something to everyone in the world. The answer is whether they got it: not if it is too much at once. */
  chat(text: string, done: (ok: boolean) => void): void;
  /** What the player is busy with now, for the others to see. */
  status(status: PlayerStatus): void;
  /** Asks a player to trade, or agrees to if they asked. The answer is a code of what is wrong, or null. */
  trade(playerId: number, done: (problem: string | null) => void): void;
  /** Offers this many of an item in the trade, instead of any before. With 0 it is taken back. The answer is a `trade`. */
  offer(itemId: number, count: number): void;
  /** Accepts or confirms the trade. Does nothing if `version` is no longer that of the trade. */
  acceptTrade(version: number): void;
  /** Stops a trade, or declines it. */
  leaveTrade(tradeId: number): void;
  /** Buys one of SHOP_OFFERS, by its id, `amount` times at once. The answer is a code of what is wrong, or null after an `inventory` and `gems`. */
  buy(offerId: string, amount: number, done: (problem: string | null) => void): void;
  /** Gives one of MOD_ITEMS. This and the next ones are only for those with the permission. The answer is an `inventory`. */
  addItem(itemId: number): void;
  /** Gives one of MOD_GEMS. The answer is whether that was possible, after a `gems`. */
  addGems(amount: number, done: (ok: boolean) => void): void;
  /** Switches a power on or off. The answer is whether that was possible. */
  setPower(key: Permission, active: boolean, done: (ok: boolean) => void): void;
  /** Shows the player to others under another name, or with null, their own. The answer is whether that was possible. */
  setAlias(alias: string | null, done: (ok: boolean) => void): void;
  /** Takes everything out of the world, see `World.clear`, and all dropped items. Also only for those with the permission. */
  clearWorld(done: (ok: boolean) => void): void;
  /**
   * Brings a player to where this one is. This and the next ones are only for the owner of the
   * world and co-admins, and never do anything to the owner. The answer is whether it was
   * possible: that player may have just left.
   */
  pull(playerId: number, done: (ok: boolean) => void): void;
  /** Sends a player back to the main door. */
  kill(playerId: number, done: (ok: boolean) => void): void;
  /** Puts a player out for an hour. */
  ban(playerId: number, done: (ok: boolean) => void): void;
  /** Locks or unlocks a block, see BlockLock. Also for those who may build in the area it is in. */
  lockBlock(x: number, y: number, locked: boolean, done: (ok: boolean) => void): void;
  /** Changes what is written on a block: also for those who may build where it is. Everyone gets a `sign`. */
  write(x: number, y: number, text: string, done: (ok: boolean) => void): void;
  /** About the AreaLockInfo at a tile, for who placed it. Others get null. */
  getAreaLock(x: number, y: number, done: (details: AreaLockDetails | null) => void): void;
  /** The answer is how it is afterwards, or null if that was not possible. */
  changeAreaLock(
    x: number,
    y: number,
    change: AreaLockChange,
    done: (details: AreaLockDetails | null) => void
  ): void;
  /** This and the ones below are only for the owner of the world. Makes a player who is here a co-admin, or no longer one. */
  setCoAdmin(playerId: number, coAdmin: boolean, done: (ok: boolean) => void): void;
  /** Same for someone who may not be here, by their own name. */
  removeCoAdmin(name: string, done: (ok: boolean) => void): void;
  /** Others get empty lists. The names are players' own. */
  getMembers(done: (members: WorldMembers) => void): void;
  /** Lets a banned player enter again. The answer is as for `getMembers`. */
  unban(name: string, done: (members: WorldMembers) => void): void;
}

/** What the server tells the players in a world. */
export interface ServerEvents {
  /** Another player changed a tile. `hit` says whether that was by hitting it. */
  tile(tile: TileState, hit: boolean, playerId: number): void;
  /**
   * Another player hit at a tile without changing it. Any players there, in `shoved`,
   * are pushed the way that player was facing.
   */
  playerSwung(playerId: number, x: number, y: number, facing: 1 | -1, shoved: number[]): void;
  /** `playerId` is who dropped it, unless it came out of a block. */
  itemDropped(item: DroppedItem, playerId?: number): void;
  itemPickedUp(itemId: number, playerId: number): void;
  /** Gems came out of a block, the largest first. Those with an id in `merged` were there already, and became part of them. */
  gemsDropped(gems: DroppedGem[], merged: number[]): void;
  gemsPickedUp(ids: number[], playerId: number): void;
  /** The world was locked, its lock was removed, or the player became a co-admin or no longer is one. */
  access(access: WorldAccess): void;
  /** The lock at a tile is new or different, or with null, gone. */
  areaLock(x: number, y: number, lock: AreaLockInfo | null): void;
  /** What is written on a block now, which may be nothing. */
  sign(sign: SignText): void;
  /** Any player said something, also this one. It isn't saved anywhere. */
  chat(playerId: number, text: string): void;
  /** The player's own items. */
  inventory(stacks: ItemStack[]): void;
  /** How many gems the player has now. */
  gems(gems: number): void;
  /** Another player wants to trade. Ends with a `trade` after agreeing, or with `tradeEnded`. */
  tradeAsked(tradeId: number, playerId: number): void;
  /** The player's trade as it is now. */
  trade(state: TradeState): void;
  /** Not for who ended it. */
  tradeEnded(reason: TradeEndReason): void;
  /** Two players, who may include this one, traded. With what each of them gave. */
  traded(players: [number, number], given: [TradeItem[], TradeItem[]]): void;
  /** All of the player's powers, after one changed other than by `setPower`. */
  powers(powers: Power[]): void;
  playerJoined(player: PlayerInfo): void;
  playerLeft(playerId: number): void;
  playerEquipped(playerId: number, equipped: number[]): void;
  playerStatus(playerId: number, status: PlayerStatus): void;
  playerHurt(playerId: number, died: boolean): void;
  /** Of any player, also this one. */
  playerTag(playerId: number, tag: PlayerTag): void;
  /** `by` is the name of who brought this player to them. The position is as in PlayerPosition. */
  playerPulled(playerId: number, by: string, x: number, y: number): void;
  /** The player has to die. `by` is the name of who did that. */
  killed(by: string): void;
  /** A block was locked or unlocked. */
  blockLocked(tile: TileState): void;
  /** Someone used `clearWorld`. */
  worldCleared(): void;
  /** A player was put out, who is still here until `playerLeft`. */
  playerBanned(playerId: number): void;
  playersMoved(players: PlayerPosition[]): void;
  /** The player's friends or requests are different now. With null there is nothing to tell them about it. */
  friendsChanged(news: FriendNews | null): void;
  /** A friend, by account id, entered this world, or stopped playing if it is null. */
  friendMoved(accountId: string, world: string | null): void;
  /** The player has to be here: the server refused their last move. */
  moveTo(x: number, y: number): void;
  kicked(reason: KickReason): void;
}
