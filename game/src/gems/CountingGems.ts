import { createGemIcon } from './gemAmount';

/** From one number to the next, in ms. */
const COUNT_TIME = 900;

/** A number of gems that counts up or down to what it changes to. */
export class CountingGems {
  readonly root = document.createElement('span');
  private readonly number = document.createElement('span');
  /** What is on the screen now. */
  private shown = 0;
  private target?: number;
  private frame = 0;

  constructor() {
    this.root.className = 'gem-amount';
    this.root.append(this.number, createGemIcon());
  }

  /** The first one shows right away. */
  show(gems: number): void {
    if (gems === this.target) return;
    const from = this.target === undefined ? gems : this.shown;
    this.target = gems;
    cancelAnimationFrame(this.frame);
    const start = performance.now();
    const count = () => {
      const progress = Math.min(Math.max((performance.now() - start) / COUNT_TIME, 0), 1);
      // Slower towards the end
      this.shown = Math.round(gems + (from - gems) * (1 - progress) ** 3);
      this.number.textContent = String(this.shown);
      if (this.shown !== gems) this.frame = requestAnimationFrame(count);
    };
    count();
  }
}
