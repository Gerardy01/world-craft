import { BLOCK_RESTORE_TIME } from '../config';
import { createBehavior, type BehaviorData, type BlockBehavior, type Touch } from './behaviors';
import type { SmartTileSprites } from './smartTile';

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

/** The settings of a block, as written in blockData.ts. */
export interface BlockData {
  id: number;
  name: string;
  /** Hits needed to break the block, or null if it is unbreakable. */
  hitPoints: number | null;
  /** Time after the last hit until the block is whole again, in ms. Has a shared default. */
  restoreTime?: number;
  /** Defaults to 'block'. */
  layer?: BlockLayer;
  /** Whether players collide with the block. Defaults to true, except for walls. */
  solid?: boolean;
  /** Defaults to one of the block itself, floating. */
  drop?: Partial<Drop>;
  /** What the block does to players. Defaults to nothing. */
  behaviors?: BehaviorData[];
  /** PNG in the `public` folder, e.g. 'blocks/dirt.png'. */
  image?: string;
  /** Instead of `image`: a PNG per position, picked by which neighbours the block has. */
  smartTile?: SmartTileSprites;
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
  readonly restoreTime: number;
  readonly layer: BlockLayer;
  readonly solid: boolean;
  readonly drop: Drop;
  readonly image?: string;
  readonly smartTile?: SmartTileSprites;
  readonly color?: { base: string; edge: string };
  private readonly behaviors: BlockBehavior[];

  constructor(data: BlockData) {
    this.id = data.id;
    this.name = data.name;
    this.hitPoints = data.hitPoints ?? Infinity;
    this.restoreTime = data.restoreTime ?? BLOCK_RESTORE_TIME;
    this.layer = data.layer ?? 'block';
    this.solid = data.solid ?? this.layer === 'block';
    this.drop = { itemId: data.id, count: 1, mode: 'floating', ...data.drop };
    this.image = data.image;
    this.smartTile = data.smartTile;
    this.color = data.color;
    this.behaviors = (data.behaviors ?? []).map(createBehavior);
  }

  get breakable(): boolean {
    return Number.isFinite(this.hitPoints);
  }

  onTouch(touch: Touch): void {
    for (const behavior of this.behaviors) behavior.onTouch?.(touch);
  }
}
