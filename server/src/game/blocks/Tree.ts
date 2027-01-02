import { type Amount, rollAmount } from '@/game/amount';
import { Block, type BlockYield, type Drop, getSeedId } from '@/game/blocks/Block';

/** How a tree grows, as written in the data of the block it is for */
export interface TreeData {
  /** How long it takes until it can be harvested, in ms */
  growTime: number;
  /** How many blocks it then gives. Has a default. */
  blocks?: Amount;
  /** And how many seeds. Has a default. */
  seeds?: Amount;
}

const DEFAULT_BLOCKS: Amount = { min: 2, max: 5 };
const DEFAULT_SEEDS: Amount = { max: 1, chance: 0.4 };
/** While it is growing, so that it is hard to destroy */
const GROWING_HIT_POINTS = 10;

/**
 * What grows from a seed. In the world it is a block like any other, always in front of the walls, so the rules for
 * placing, hitting and locks are the same. As an item it is the seed: nobody can have a tree itself, and it never drops one.
 * The game has its own, in game/src/blocks/Tree.ts.
 */
export class Tree extends Block {
  override readonly grows = true;

  /** `fruit` is the block that it gives */
  constructor(
    private readonly fruit: Block,
    private readonly data: TreeData
  ) {
    super({
      id: getSeedId(fruit.id),
      name: `${fruit.name} tree`,
      hitPoints: GROWING_HIT_POINTS,
      gems: null,
      loot: null,
      solid: false,
    });
  }

  override get itemName(): string {
    return `${this.fruit.name} seed`;
  }

  /** One hit is enough to harvest it */
  override getHitPoints(age: number): number {
    return this.isGrown(age) ? 1 : this.hitPoints;
  }

  /** It needs something to stand on */
  override fitsOn(below: Block | undefined): boolean {
    return !!below?.hasSurface;
  }

  /** Nothing before it is done */
  override getYield(age: number, random = Math.random): BlockYield {
    if (!this.isGrown(age)) return { drops: [], gems: 0 };
    const { blocks = DEFAULT_BLOCKS, seeds: seedAmount = DEFAULT_SEEDS } = this.data;
    const drops: Drop[] = [
      { ...this.fruit.drop, count: rollAmount(blocks, random) },
      { itemId: this.id, count: rollAmount(seedAmount, random), mode: 'floating' },
    ];
    return {
      drops: drops.filter(({ count }) => count > 0),
      gems: this.fruit.gems ? rollAmount(this.fruit.gems, random) : 0,
    };
  }

  private isGrown(age: number): boolean {
    return age >= this.data.growTime;
  }
}
