import { BLOCK_RESTORE_TIME } from '../config';
import type { TreeData } from './Tree';
import type { TileAccess } from '../world/access';
import type { SoundName } from '../Sounds';
import {
  createBehavior,
  LockableBehavior,
  type BehaviorData,
  type BlockBehavior,
  type InteractingPlayer,
  type Touch,
  type WrenchingPlayer,
} from './behaviors';

/** 'wall' blocks are the background: behind the normal blocks, and never in anyone's way. */
export type BlockLayer = 'block' | 'wall';

/** How a block opens for as long as a player is in it. */
export interface BlockOpening {
  /** How many sprites the image has side by side, from closed to open. */
  frames: number;
  openSound: SoundName;
  closeSound: SoundName;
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
  /** For a block that has a seed: the tree that it grows into, and which gives this block. */
  tree?: TreeData;
  /** Time after the last hit until the block is whole again, in ms. Has a default. */
  restoreTime?: number;
  /** Defaults to 'block'. */
  layer?: BlockLayer;
  /** Whether players collide with the block. Defaults to true, except for walls. */
  solid?: boolean;
  /** For a block that isn't solid: whether players stand on top of it, while they pass through from all other sides. Defaults to false. */
  platform?: boolean;
  /** Whether only those who may build where it is can pass through, see `isSolidFor`. Defaults to false. */
  membersOnly?: boolean;
  /**
   * For a block that can be locked by those who may build where a lock is: whether this is its locked form, and the id of
   * its other form. The world only stores ids, so each form is a block of its own. The wrench works on both.
   */
  lock?: BlockLock;
  /** What the block does, besides being there. Defaults to nothing. */
  behaviors?: BehaviorData[];
  /** PNG in the `public` folder, e.g. 'blocks/dirt.png'. */
  image?: string;
  /** For a block that opens. Its `image` has more than one sprite then. */
  opening?: BlockOpening;
  /** Instead of `image`: a PNG with a sprite per position, picked by which neighbours the block has. See SPRITE_CELLS. */
  smartTile?: string;
  /** Whether blocks with a `smartTile` connect to this one when it is next to them. Defaults to true for walls and solid blocks. */
  connects?: boolean;
  /** Placeholder look for as long as there is no image. */
  color?: { base: string; edge: string };
}

/**
 * A type of block. There is one shared instance per type; the world grid only
 * stores ids, so per-tile state (e.g. damage taken) does not belong here.
 */
export class Block {
  readonly id: number;
  readonly name: string;
  readonly hitPoints: number;
  /** Whether it changes with its age. Then the world keeps when it was placed. */
  readonly grows: boolean = false;
  readonly restoreTime: number;
  readonly layer: BlockLayer;
  readonly solid: boolean;
  readonly platform: boolean;
  readonly membersOnly: boolean;
  readonly lock?: BlockLock;
  readonly image?: string;
  readonly opening?: BlockOpening;
  readonly smartTile?: string;
  readonly connects: boolean;
  readonly color?: { base: string; edge: string };
  private readonly behaviors: BlockBehavior[];

  constructor(data: BlockData) {
    this.id = data.id;
    this.name = data.name;
    this.hitPoints = data.hitPoints ?? Infinity;
    this.restoreTime = data.restoreTime ?? BLOCK_RESTORE_TIME;
    this.layer = data.layer ?? 'block';
    this.solid = data.solid ?? this.layer === 'block';
    this.platform = data.platform ?? false;
    this.membersOnly = data.membersOnly ?? false;
    this.lock = data.lock;
    this.image = data.image;
    this.opening = data.opening;
    this.smartTile = data.smartTile;
    this.connects = data.connects ?? (this.solid || this.layer === 'wall');
    this.color = data.color;
    this.behaviors = (data.behaviors ?? []).map(createBehavior);
    if (data.lock) this.behaviors.push(new LockableBehavior());
  }

  /** What it is called as an item. */
  get itemName(): string {
    return this.name;
  }

  /** Hits with bare hands needed to break it. `age` is how long ago it was placed, in ms, for one that `grows`. */
  getHitPoints(_age: number): number {
    return this.hitPoints;
  }

  /** Whether something can stand on top of it. */
  get hasSurface(): boolean {
    return this.solid || this.platform;
  }

  /** Whether it can be placed right above `below`, the block there if any. */
  fitsOn(_below: Block | undefined): boolean {
    return true;
  }

  /**
   * Whether the grid, shown while a player is about to place it, marks a tile: `here` is the block there if any, and
   * `below` the one under it. By default all of what the player can reach is marked.
   */
  marksTile(_here: Block | undefined, _below: Block | undefined): boolean {
    return true;
  }

  /** What to tell a player standing in front of it, besides what is written on it. `age` is as for `getHitPoints`. */
  describe(_age: number): string {
    return '';
  }

  get breakable(): boolean {
    return Number.isFinite(this.hitPoints);
  }

  /** Whether clearing the world takes it away. */
  get clearable(): boolean {
    return this.breakable && !this.behaviors.some((behavior) => behavior.staysOnClear);
  }

  /** Whether what is covered by locks stands out more for a player who is about to place it. */
  get showsLockedAreas(): boolean {
    return this.behaviors.some((behavior) => behavior.showsLockedAreas);
  }

  /** Whether players can write something on it. */
  get writable(): boolean {
    return this.behaviors.some((behavior) => behavior.writable);
  }

  /** Why what the block does keeps this player from hitting it, if it does. For all of the rules, see world/access.ts. */
  getHitRefusal(access: TileAccess): string | undefined {
    return this.findRefusal((behavior) => behavior.refuseHit?.(access));
  }

  /** Same for placing it. */
  getPlaceRefusal(access: TileAccess, anywhere: boolean): string | undefined {
    return this.findRefusal((behavior) => behavior.refusePlace?.(access, anywhere));
  }

  mayHit(access: TileAccess): boolean {
    return this.getHitRefusal(access) === undefined;
  }

  mayPlace(access: TileAccess, anywhere: boolean): boolean {
    return this.getPlaceRefusal(access, anywhere) === undefined;
  }

  private findRefusal(ask: (behavior: BlockBehavior) => string | undefined): string | undefined {
    return this.behaviors.map(ask).find((refusal) => refusal !== undefined);
  }

  /** Whether players can have it as an item. Not the locked form of a block: that is only made by locking it. */
  get isItem(): boolean {
    return !this.lock?.locked;
  }

  /** Whether there is something to interact with. */
  get interactive(): boolean {
    return this.behaviors.some((behavior) => behavior.onInteract);
  }

  onInteract(player: InteractingPlayer): void {
    for (const behavior of this.behaviors) behavior.onInteract?.(player);
  }

  /** Whether to show a player with the wrench that it does something here. */
  showsWrench(access: TileAccess): boolean {
    return this.behaviors.some((behavior) => behavior.showsWrench?.(access));
  }

  onWrench(player: WrenchingPlayer): void {
    for (const behavior of this.behaviors) behavior.onWrench?.(player);
  }

  onTouch(touch: Touch): void {
    for (const behavior of this.behaviors) behavior.onTouch?.(touch);
  }
}
