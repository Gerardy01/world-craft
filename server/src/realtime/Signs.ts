import type { SignText } from '@/game/protocol';
import type { World } from '@/game/world/World';

/** What is written on the blocks of a world that are `writable` */
export class Signs {
  private readonly texts = new Map<number, SignText>();

  /** `onChange` is called with what a sign says now: nothing, if it is gone. */
  constructor(
    private world: World,
    signs: readonly SignText[],
    private onChange: (sign: SignText) => void
  ) {
    for (const sign of signs) this.texts.set(this.toIndex(sign), sign);
  }

  get all(): SignText[] {
    return [...this.texts.values()];
  }

  /** An empty text takes away what was there */
  write(sign: SignText): void {
    const index = this.toIndex(sign);
    if ((this.texts.get(index)?.text ?? '') === sign.text) return;
    if (sign.text) this.texts.set(index, sign);
    else this.texts.delete(index);
    this.onChange(sign);
  }

  /** Call after blocks were taken away other than by breaking them. Everyone has to know that already. */
  tidyUp(): void {
    for (const [index, { x, y }] of this.texts) {
      if (!this.world.getBlock(x, y)?.writable) this.texts.delete(index);
    }
  }

  private toIndex({ x, y }: { x: number; y: number }): number {
    return y * this.world.width + x;
  }
}
