import { BLOCK_RESTORE_TIME } from '@/game/config';

/** 'wall' blocks are the background: behind the normal blocks, and never in anyone's way. */
export type BlockLayer = 'block' | 'wall';

/**
 * What happens to a block's item when it breaks: it floats in the world until someone
 * picks it up, or goes straight to the inventory of the player who broke it.
 */
export type DropMode = 'floating' | 'inventory';

export interface Drop {
  itemId: number;
  count: number;
  mode: DropMode;
}

export interface BlockLock {
  locked: boolean;
  otherId: number;
}

/** The settings of a block, as written in blockData.ts. */
export interface BlockData {
  id: number;
  name: string;
  /** Hits with bare hands needed to break the block, or null if it is unbreakable. */
  hitPoints: number | null;
  /** Time after the last hit until the block is whole again, in ms. Has a default. */
  restoreTime?: number;
  /** Defaults to 'block'. */
  layer?: BlockLayer;
  /** Whether players collide with the block. Defaults to true, except for walls. */
  solid?: boolean;
  /** Whether placing it makes the world the player's own, see world/access.ts. Defaults to false. */
  locksWorld?: boolean;
  /** Whether only the owner of the world and co-admins can pass through. Defaults to false. */
  membersOnly?: boolean;
  /**
   * For a block that the owner of the world can lock: whether this is its locked form, and the id of
   * its other form. The world only stores ids, so each form is a block of its own.
   */
  lock?: BlockLock;
  /** Defaults to one of the block itself, floating. */
  drop?: Partial<Drop>;
}

/**
 * A type of block. There is one shared instance per type; the world grid only
 * stores ids, so per-tile state (e.g. damage taken) does not belong here.
 */
export class Block {
  readonly id: number;
  readonly name: string;
  readonly hitPoints: number;
  readonly restoreTime: number;
  readonly layer: BlockLayer;
  readonly solid: boolean;
  readonly locksWorld: boolean;
  readonly membersOnly: boolean;
  readonly lock?: BlockLock;
  readonly drop: Drop;

  constructor(data: BlockData) {
    this.id = data.id;
    this.name = data.name;
    this.hitPoints = data.hitPoints ?? Infinity;
    this.restoreTime = data.restoreTime ?? BLOCK_RESTORE_TIME;
    this.layer = data.layer ?? 'block';
    this.solid = data.solid ?? this.layer === 'block';
    this.locksWorld = data.locksWorld ?? false;
    this.membersOnly = data.membersOnly ?? false;
    this.lock = data.lock;
    this.drop = { itemId: data.id, count: 1, mode: 'floating', ...data.drop };
  }

  get breakable(): boolean {
    return Number.isFinite(this.hitPoints);
  }

  /** Whether players can have it as an item. Not the locked form of a block: that is only made by locking it. */
  get isItem(): boolean {
    return !this.lock?.locked;
  }
}
