import { ApiError } from '../api/ApiClient';
import { FriendDialog, createText } from '../friends/FriendDialog';
import { getItemName } from '../items/items';
import { getCategory, ITEM_CATEGORIES, MOD_ITEMS, type ItemCategory } from '../items/modItems';
import { createForm } from './createForm';
import './mod.css';

interface AddItemOptions {
  createIcon: (itemId: number) => HTMLElement;
  /** How many the player has at this moment. */
  getCount: (itemId: number) => number;
  /** May throw an ApiError with a message for the player. */
  onAdd: (itemId: number) => void | Promise<void>;
}

/** All items there are, by category and with a search field, to add to the player's own. */
export class AddItemDialog {
  private readonly dialog = new FriendDialog('Add item');
  private readonly options: AddItemOptions;
  private readonly search = document.createElement('input');
  private readonly grid = document.createElement('div');
  private readonly nothing = createText('No items found.', 'friend-note');
  private readonly tabs = new Map<ItemCategory | 'All', HTMLButtonElement>();
  private readonly items: { itemId: number; name: string; button: HTMLElement; count: HTMLElement }[];
  private category: ItemCategory | 'All' = 'All';

  constructor(options: AddItemOptions) {
    this.options = options;
    const { search, grid, nothing } = this;
    search.type = 'search';
    search.className = 'mod-search';
    search.placeholder = 'Search';
    search.ariaLabel = 'Search items';
    search.autocomplete = 'off';
    search.enterKeyHint = 'search';
    search.addEventListener('input', () => this.filter());

    const tabs = document.createElement('div');
    tabs.className = 'mod-tabs';
    for (const category of ['All', ...ITEM_CATEGORIES] as const) {
      const tab = createButton('mod-tab', category, () => {
        this.category = category;
        this.filter();
      });
      tab.textContent = category;
      this.tabs.set(category, tab);
      tabs.append(tab);
    }

    grid.className = 'mod-items';
    this.items = MOD_ITEMS.map(({ itemId, count }) => {
      const name = getItemName(itemId);
      const button = createButton('mod-item', `Add ${count} ${name}`, () => void this.add(itemId));
      const owned = document.createElement('small');
      button.append(options.createIcon(itemId), name, owned);
      return { itemId, name, button, count: owned };
    });
    grid.append(...this.items.map(({ button }) => button));
    // Enter puts away a phone's keyboard, which covers the items
    this.dialog.show(createForm(search, () => search.blur()), tabs, grid, nothing);
    this.filter();
    this.update();
  }

  /** Call when the player's items changed. */
  update(): void {
    for (const { itemId, count } of this.items) {
      const owned = this.options.getCount(itemId);
      count.textContent = owned > 0 ? `You have ${owned}` : '';
    }
  }

  close(): void {
    this.dialog.close();
  }

  private async add(itemId: number): Promise<void> {
    this.dialog.showProblem('');
    try {
      await this.options.onAdd(itemId);
    } catch (error) {
      this.dialog.showProblem(error instanceof ApiError ? error.message : 'Something went wrong. Please try again.');
    }
  }

  private filter(): void {
    const words = this.search.value.trim().toLowerCase();
    let found = 0;
    for (const { itemId, name, button } of this.items) {
      const inCategory = this.category === 'All' || getCategory(itemId) === this.category;
      button.hidden = !inCategory || !name.toLowerCase().includes(words);
      if (!button.hidden) found++;
    }
    this.nothing.hidden = found > 0;
    for (const [category, tab] of this.tabs) tab.ariaPressed = String(category === this.category);
  }
}

function createButton(className: string, label: string, onClick: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.ariaLabel = label;
  button.addEventListener('click', onClick);
  return button;
}
