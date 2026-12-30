import { DEV_ITEMS } from '../items/devItems';
import { getItemName } from '../items/items';
import './hudButton.css';
import './devTool.css';

/** For testing: a button that opens a list of items, and gives the player those they tap. */
export class DevTool {
  private readonly root = document.createElement('div');

  constructor(
    createIcon: (itemId: number) => HTMLElement,
    onGive: (itemId: number) => void,
    parent: HTMLElement = document.body,
  ) {
    this.root.className = 'dev-tool';
    const list = document.createElement('div');
    list.className = 'dev-tool-items';
    list.hidden = true;

    const toggle = createButton('hud-button', 'Dev tool', () => {
      list.hidden = !list.hidden;
      toggle.ariaExpanded = String(!list.hidden);
    });
    toggle.textContent = 'DEV';
    toggle.ariaExpanded = 'false';

    for (const { itemId, count } of DEV_ITEMS) {
      const name = getItemName(itemId);
      const button = createButton('dev-tool-item', `Give ${count} ${name}`, () => onGive(itemId));
      button.append(createIcon(itemId), `${name} +${count}`);
      list.append(button);
    }
    this.root.append(toggle, list);
    parent.append(this.root);
  }

  destroy(): void {
    this.root.remove();
  }
}

function createButton(className: string, label: string, onClick: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.ariaLabel = label;
  button.addEventListener('click', () => {
    // Otherwise the button keeps focus and Space (jump) would press it again.
    button.blur();
    onClick();
  });
  return button;
}
