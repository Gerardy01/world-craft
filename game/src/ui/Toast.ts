import './toast.css';

/** How long a message shows, in ms. */
const SHOW_TIME = 2500;

/** Short messages about the game, one at a time, that go away by themselves. */
export class Toast {
  private readonly root = document.createElement('div');
  private timer?: number;

  constructor(parent: HTMLElement = document.body) {
    this.root.className = 'toast';
    this.root.role = 'status';
    parent.append(this.root);
  }

  /** Showing the same message again only keeps it there for longer. */
  show(text: string): void {
    if (this.root.textContent !== text) this.root.textContent = text;
    this.root.classList.add('visible');
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.root.classList.remove('visible'), SHOW_TIME);
  }

  destroy(): void {
    clearTimeout(this.timer);
    this.root.remove();
  }
}
