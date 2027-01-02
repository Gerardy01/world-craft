import { createGemAmount } from './gemAmount';

/** Shows how many gems the player has, below the round buttons. Pressing it opens the shop. */
export class GemCounter {
  private readonly root = document.createElement('button');

  /** `parent` is the column of round buttons. */
  constructor(parent: HTMLElement, onPress: () => void) {
    this.root.type = 'button';
    this.root.className = 'gem-counter';
    this.root.addEventListener('click', () => {
      // Otherwise it keeps focus and Space (jump) would press it again.
      this.root.blur();
      onPress();
    });
    parent.append(this.root);
  }

  show(gems: number): void {
    this.root.ariaLabel = `${gems} gems, open the shop`;
    this.root.replaceChildren(createGemAmount(gems));
  }
}
