import './hudButton.css';
import './gameMenu.css';
import { openModal } from './modal';

const ICON = '<path d="M3 5h18v3H3zM3 10.5h18v3H3zM3 16h18v3H3z"/>';

interface GameMenuActions {
  onShop: () => void;
  onRespawn: () => void;
  onExit: () => void;
}

/** Button (top left) that opens a menu for the shop, to respawn or to leave the world. It also tells which world this is. */
export class GameMenu {
  private readonly worldName: string;
  private readonly actions: GameMenuActions;
  private readonly parent: HTMLElement;
  private readonly button = document.createElement('button');
  /** While the menu is open. */
  private closing?: AbortController;

  constructor(worldName: string, actions: GameMenuActions, parent: HTMLElement = document.body) {
    this.worldName = worldName;
    this.actions = actions;
    this.parent = parent;
    this.button.type = 'button';
    this.button.className = 'hud-button menu-button';
    this.button.ariaLabel = 'Menu';
    this.button.innerHTML = `<svg viewBox="0 0 24 24">${ICON}</svg>`;
    this.button.addEventListener('click', () => {
      // Otherwise the button keeps focus and Space (jump) would press it again.
      this.button.blur();
      this.open();
    });
    parent.append(this.button);
  }

  close(): void {
    this.closing?.abort();
    this.closing = undefined;
  }

  destroy(): void {
    this.close();
    this.button.remove();
  }

  private open(): void {
    this.close();
    this.closing = new AbortController();
    const { signal } = this.closing;
    const dialog = document.createElement('dialog');
    dialog.className = 'game-menu';
    dialog.ariaLabel = 'Menu';
    const heading = document.createElement('h2');
    heading.textContent = 'Menu';
    const world = document.createElement('p');
    world.append('World: ', document.createElement('b'));
    world.lastElementChild!.textContent = this.worldName;
    const { onShop, onRespawn, onExit } = this.actions;
    const back = this.createItem('Back', () => {});
    back.className = 'game-menu-back';
    dialog.append(
      heading,
      world,
      this.createItem('Shop', onShop),
      this.createItem('Respawn', onRespawn),
      this.createItem('Exit world', onExit),
      back,
    );
    signal.addEventListener('abort', () => dialog.remove());
    this.parent.append(dialog);
    openModal(dialog, () => this.close(), signal);
    back.focus();
  }

  private createItem(text: string, action: () => void): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = text;
    button.addEventListener('click', () => {
      this.close();
      action();
    });
    return button;
  }
}
