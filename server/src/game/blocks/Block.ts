import { createBehavior, type BehaviorData, type BlockBehavior, type ChangingWorld } from '@/game/blocks/behaviors';
import { BLOCK_RESTORE_TIME } from '@/game/config';
import type { TileAccess } from '@/game/world/access';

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
  /** Whether only those who may build where it is can pass through. Defaults to false. */
  membersOnly?: boolean;
  /**
   * For a block that can be locked by those who may build where a lock is: whether this is its locked form, and the id of
   * its other form. The world only stores ids, so each form is a block of its own.
   */
  lock?: BlockLock;
  /** What the block does, besides being there. Defaults to nothing. */
  behaviors?: BehaviorData[];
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
  readonly membersOnly: boolean;
  readonly lock?: BlockLock;
  readonly drop: Drop;
  private readonly behaviors: BlockBehavior[];

  constructor(data: BlockData) {
    this.id = data.id;
    this.name = data.name;
    this.hitPoints = data.hitPoints ?? Infinity;
    this.restoreTime = data.restoreTime ?? BLOCK_RESTORE_TIME;
    this.layer = data.layer ?? 'block';
    this.solid = data.solid ?? this.layer === 'block';
    this.membersOnly = data.membersOnly ?? false;
    this.lock = data.lock;
    this.drop = { itemId: data.id, count: 1, mode: 'floating', ...data.drop };
    this.behaviors = (data.behaviors ?? []).map(createBehavior);
  }

  get breakable(): boolean {
    return Number.isFinite(this.hitPoints);
  }

  /** Whether clearing the world takes it away. */
  get clearable(): boolean {
    return this.breakable && !this.behaviors.some((behavior) => behavior.staysOnClear);
  }

  /** Whether players can write something on it */
  get writable(): boolean {
    return this.behaviors.some((behavior) => behavior.writable);
  }

  /** Whether what the block does lets this player hit it. For all of the rules, see world/access.ts. */
  mayHit(access: TileAccess): boolean {
    return this.behaviors.every((behavior) => behavior.mayHit?.(access) ?? true);
  }

  /** Same for placing it. */
  mayPlace(access: TileAccess, anywhere: boolean): boolean {
    return this.behaviors.every((behavior) => behavior.mayPlace?.(access, anywhere) ?? true);
  }

  onPlace(world: ChangingWorld): void {
    for (const behavior of this.behaviors) behavior.onPlace?.(world);
  }

  onBreak(world: ChangingWorld): void {
    for (const behavior of this.behaviors) behavior.onBreak?.(world);
  }

  /** Whether players can have it as an item. Not the locked form of a block: that is only made by locking it. */
  get isItem(): boolean {
    return !this.lock?.locked;
  }
}
