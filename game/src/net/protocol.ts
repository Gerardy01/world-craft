import type { DroppedItem } from '../world/DroppedItems';

// Everything that goes over the live connection. The server has the same in
// server/src/game/protocol.ts: change both.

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

export interface PlayerInfo extends PlayerPosition {
  name: string;
  /** Ids of the items they have equipped. */
  equipped: number[];
  /** Whether they may do nearly all that the owner of this world can. */
  coAdmin: boolean;
}

/** Who a world belongs to, and what that means for this player. */
export interface WorldAccess {
  /** Name of the player who locked the world, or null if nobody did. */
  owner: string | null;
  /** A builder can do all but touch the lock: with an owner, that is a co-admin. Without one, it is everyone. */
  role: 'owner' | 'builder' | 'visitor';
}

/** All there is to know when entering a world. After that, only changes are sent. */
export interface WorldSnapshot {
  world: WorldData;
  /** Tiles that have been hit but not broken. */
  damaged: TileState[];
  you: PlayerInfo;
  /** The others. */
  players: PlayerInfo[];
  inventory: ItemStack[];
  access: WorldAccess;
  /** Whether this player may use the dev tool. */
  devTool: boolean;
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

/** What the game can ask of the server. It answers through `done`, also if it refuses. */
export interface ClientEvents {
  join(worldName: string, done: (result: JoinResult) => void): void;
  move(x: number, y: number, facing: 1 | -1): void;
  /** Hits whatever is at a tile, which may be a player or nothing at all. */
  hit(x: number, y: number, done: (tile: TileState) => void): void;
  place(x: number, y: number, blockId: number, done: (result: PlaceResult) => void): void;
  /** Equips an item, or puts it away. The answer is an `inventory`. */
  equip(itemId: number, equipped: boolean): void;
  /** Drops items next to the player, see `getDropTile`. The answer is an `inventory`. */
  drop(itemId: number, count: number): void;
  /** Destroys items. The answer is an `inventory`. */
  trash(itemId: number, count: number): void;
  /** The player got hurt, or died of it. Only for the others to see. */
  hurt(died: boolean): void;
  /** The dev tool: gives one of DEV_ITEMS. The answer is an `inventory`. */
  devGive(itemId: number): void;
  /**
   * Brings a player to where this one is. This and the next ones are only for the owner of the
   * world and co-admins, and never do anything to the owner. The answer is whether it was
   * possible: that player may have just left.
   */
  pull(name: string, done: (ok: boolean) => void): void;
  /** Sends a player back to the main door. */
  kill(name: string, done: (ok: boolean) => void): void;
  /** Puts a player out for an hour. */
  ban(name: string, done: (ok: boolean) => void): void;
  /** Locks or unlocks a block, see BlockLock. */
  lockBlock(x: number, y: number, locked: boolean, done: (ok: boolean) => void): void;
  /** This and the ones below are only for the owner. Makes a player who is here a co-admin, or anyone no longer one. */
  setCoAdmin(name: string, coAdmin: boolean, done: (ok: boolean) => void): void;
  /** Others get empty lists. */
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
  /** The world was locked, its lock was removed, or the player became a co-admin or no longer is one. */
  access(access: WorldAccess): void;
  /** The player's own items. */
  inventory(stacks: ItemStack[]): void;
  playerJoined(player: PlayerInfo): void;
  playerLeft(playerId: number): void;
  playerEquipped(playerId: number, equipped: number[]): void;
  playerHurt(playerId: number, died: boolean): void;
  playerCoAdmin(playerId: number, coAdmin: boolean): void;
  /** `by` is the name of who brought this player to them. The position is as in PlayerPosition. */
  playerPulled(playerId: number, by: string, x: number, y: number): void;
  /** The player has to die. `by` is the name of who did that. */
  killed(by: string): void;
  /** A block was locked or unlocked. */
  blockLocked(tile: TileState): void;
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
