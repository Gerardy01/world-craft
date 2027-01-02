import type { SignText } from '../net/protocol';
import type { World } from './World';

/** What is written on blocks, as the server told. */
export class Signs {
  private readonly world: World;
  private texts = new Map<string, string>();

  constructor(world: World) {
    this.world = world;
  }

  reset(signs: readonly SignText[]): void {
    this.texts.clear();
    for (const sign of signs) this.set(sign);
  }

  set({ x, y, text }: SignText): void {
    this.texts.set(`${x},${y}`, text);
  }

  /** What is written at a tile. Empty if that is nothing, or the block is gone already. */
  read({ x, y }: { x: number; y: number }): string {
    return (this.world.getBlock(x, y)?.writable && this.texts.get(`${x},${y}`)) || '';
  }
}
