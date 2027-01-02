import type { SeedPattern } from '../treePicture';
import { Block } from './Block';

/** How a tree grows, as written in the data of the block it is for. What it gives is up to the server. */
export interface TreeData {
  /** How long it takes until it can be harvested, in ms. */
  growTime: number;
  /** What its seed has on it, to tell it apart from others of the same color. */
  pattern: SeedPattern;
}

/** The id of a tree, and so of its seed, is that of its block plus this. They are in saved worlds: never change it. */
const SEED_IDS = 10_000;
/** While it is growing, so that it is hard to destroy. */
const GROWING_HIT_POINTS = 10;

/**
 * What grows from a seed. In the world it is a block like any other, always in front of the walls, so the rules for
 * placing, hitting and locks are the same. As an item it is the seed: nobody can have a tree itself.
 * The server has its own, with what it gives, in server/src/game/blocks/Tree.ts.
 */
export class Tree extends Block {
  override readonly grows = true;
  /** The block that it gives. */
  readonly fruit: Block;
  /** What its seed has on it. */
  readonly pattern: SeedPattern;
  private readonly growTime: number;

  constructor(fruit: Block, { growTime, pattern }: TreeData) {
    super({
      id: SEED_IDS + fruit.id,
      name: `${fruit.name} tree`,
      hitPoints: GROWING_HIT_POINTS,
      solid: false,
      // All of them have the same one, see treePicture.ts.
      image: 'blocks/tree.png',
      color: fruit.color,
    });
    this.fruit = fruit;
    this.growTime = growTime;
    this.pattern = pattern;
  }

  override get itemName(): string {
    return `${this.fruit.name} seed`;
  }

  /** One hit is enough to harvest it. */
  override getHitPoints(age: number): number {
    return this.getProgress(age) === 1 ? 1 : this.hitPoints;
  }

  /** It needs something to stand on. */
  override fitsOn(below: Block | undefined): boolean {
    return !!below?.hasSurface;
  }

  /** Only where it can be planted. */
  override marksTile(here: Block | undefined, below: Block | undefined): boolean {
    return !here && this.fitsOn(below);
  }

  override describe(age: number): string {
    const timeLeft = this.growTime - age;
    return `${this.name}\n${timeLeft > 0 ? `${formatTime(timeLeft)} left` : 'Ready to harvest'}`;
  }

  /** How far it is, from 0 for just planted to 1 for done. */
  getProgress(age: number): number {
    return Math.min(Math.max(age / this.growTime, 0), 1);
  }
}

/** For example '1 min 5 sec'. */
function formatTime(ms: number): string {
  const seconds = Math.ceil(ms / 1000);
  const parts = [
    [Math.floor(seconds / 3600), 'h'],
    [Math.floor(seconds / 60) % 60, 'min'],
    [seconds % 60, 'sec'],
  ] as const;
  return parts
    .filter(([count]) => count > 0)
    .map(([count, unit]) => `${count} ${unit}`)
    .join(' ');
}
