import { createBehavior, type BehaviorData, type BlockBehavior, type ChangingWorld } from '@/game/blocks/behaviors';
import { type Amount, rollAmount } from '@/game/amount';
import { BLOCK_RESTORE_TIME } from '@/game/config';
import type { TreeData } from '@/game/blocks/Tree';
import type { TileAccess } from '@/game/world/access';

/** 'wall' blocks are the background: behind the normal blocks, and never in anyone's way. */
export type BlockLayer = 'block' | 'wall';

/**
 * What happens to a block's item when that is left of it: it floats in the world until someone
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

/** What is left of a block when it breaks: one of these, or nothing. That is different every time. */
export interface LootChances {
  /** How often it is the block itself, from 0 (never) to 1 (always). See also its `drop`. */
  block: number;
  /** How often it is a seed of it. Defaults to 0. What is left up to 1 is how often it is nothing. */
  seed?: number;
}

/** What comes out of a block that breaks */
export interface BlockYield {
  drops: Drop[];
  gems: number;
}

/** The id of a seed, and of the tree it grows into, is that of its block plus this. They are in saved worlds: never change it. */
const SEED_IDS = 10_000;

/** The seed of a block with a `tree` in its data */
export function getSeedId(blockId: number): number {
  return SEED_IDS + blockId;
}

/** The settings of a block, as written in blockData.ts. */
export interface BlockData {
  id: number;
  name: string;
  /** Hits with bare hands needed to break the block, or null if it is unbreakable. */
  hitPoints: number | null;
  /** How many gems come out when it breaks, or null if it never has any. Besides its `drop`. */
  gems: Amount | null;
  /** What is left of it when it breaks: itself, a seed or nothing. Null if it never breaks. */
  loot: LootChances | null;
  /** For a block that has a seed: the tree that it grows into, and which gives this block. */
  tree?: TreeData;
  /** Time after the last hit until the block is whole again, in ms. Has a default. */
  restoreTime?: number;
  /** Defaults to 'block'. */
  layer?: BlockLayer;
  /** Whether players collide with the block. Defaults to true, except for walls. */
  solid?: boolean;
  /** For a block that isn't solid: whether players stand on top of it. Defaults to false. */
  platform?: boolean;
  /** Whether only those who may build where it is can pass through. Defaults to false. */
  membersOnly?: boolean;
  /**
   * For a block that can be locked by those who may build where a lock is: whether this is its locked form, and the id of
   * its other form. The world only stores ids, so each form is a block of its own.
   */
  lock?: BlockLock;
  /** What the block does, besides being there. Defaults to nothing. */
  behaviors?: BehaviorData[];
  /** The item for the block itself, as far as its `loot` is that. Defaults to one of it, floating. */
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
  readonly gems: Amount | null;
  readonly loot: LootChances | null;
  /** Whether it changes with its age. Then the world keeps when it was placed. */
  readonly grows: boolean = false;
  readonly restoreTime: number;
  readonly layer: BlockLayer;
  readonly solid: boolean;
  readonly platform: boolean;
  readonly membersOnly: boolean;
  readonly lock?: BlockLock;
  readonly drop: Drop;
  private readonly behaviors: BlockBehavior[];

  constructor(data: BlockData) {
    this.id = data.id;
    this.name = data.name;
    this.hitPoints = data.hitPoints ?? Infinity;
    this.gems = data.gems;
    this.loot = data.loot;
    this.restoreTime = data.restoreTime ?? BLOCK_RESTORE_TIME;
    this.layer = data.layer ?? 'block';
    this.solid = data.solid ?? this.layer === 'block';
    this.platform = data.platform ?? false;
    this.membersOnly = data.membersOnly ?? false;
    this.lock = data.lock;
    this.drop = { itemId: data.id, count: 1, mode: 'floating', ...data.drop };
    this.behaviors = (data.behaviors ?? []).map(createBehavior);
  }

  /** What it is called as an item */
  get itemName(): string {
    return this.name;
  }

  /** Hits with bare hands needed to break it. `age` is how long ago it was placed, in ms, for one that `grows`. */
  getHitPoints(_age: number): number {
    return this.hitPoints;
  }

  /** What comes out when it breaks. `random` returns a number from 0 up to, but not including, 1. */
  getYield(_age: number, random = Math.random): BlockYield {
    const gems = this.gems ? rollAmount(this.gems, random) : 0;
    const { block, seed = 0 } = this.loot ?? { block: 0 };
    const roll = random();
    if (roll < block) return { drops: [this.drop], gems };
    if (roll < block + seed) return { drops: [{ itemId: getSeedId(this.drop.itemId), count: 1, mode: 'floating' }], gems };
    return { drops: [], gems };
  }

  /** Whether something can stand on top of it */
  get hasSurface(): boolean {
    return this.solid || this.platform;
  }

  /** Whether it can be placed right above `below`, the block there if any */
  fitsOn(_below: Block | undefined): boolean {
    return true;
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
