import { ApiError } from '../api/ApiClient';
import { FriendDialog, createText } from '../friends/FriendDialog';
import { getItemName } from '../items/items';
import { ITEM_CATEGORIES, type ItemCategory } from '../items/modItems';
import type { ModItemPage } from '../net/protocol';
import { createForm } from './createForm';
import './mod.css';

/** No searching until the player stopped typing for this long, in ms. */
const TYPING_TIME = 250;
/** How far before the end of the list the next part is fetched, in px. */
const LOAD_AHEAD = '150px';

/** What to look for. Without a category, it is in all of them. */
export interface ItemQuery {
  search: string;
  category?: ItemCategory;
  cursor?: number;
}

interface AddItemOptions {
  createIcon: (itemId: number) => HTMLElement;
  /** Gets a page of items. May throw an ApiError with a message for the player, like `onAdd`. */
  find: (query: ItemQuery) => Promise<ModItemPage>;
  onAdd: (itemId: number) => void | Promise<void>;
}

/** What is being shown, which grows while scrolling. Another search starts a new one. */
interface Results {
  query: ItemQuery;
  loading: boolean;
  /** Whether the first page is there. */
  started: boolean;
  done: boolean;
}

/** The items to add to the player's own, by category and with a search field. The server does the searching, a page at a time. */
export class AddItemDialog {
  private readonly dialog = new FriendDialog('Add item');
  private readonly options: AddItemOptions;
  private readonly search = document.createElement('input');
  private readonly scroller = document.createElement('div');
  private readonly grid = document.createElement('div');
  /** At the end of the items. Seeing it means that more are needed. */
  private readonly end = createText('', 'friend-note mod-end');
  private readonly retry = createButton('mod-retry', 'Try again', () => void this.loadMore());
  private readonly tabs = new Map<ItemCategory | undefined, HTMLButtonElement>();
  private readonly observer: IntersectionObserver;
  private category?: ItemCategory;
  private results!: Results;
  private typing?: number;

  constructor(options: AddItemOptions) {
    this.options = options;
    const { search, scroller, grid, end, retry } = this;
    search.type = 'search';
    search.className = 'mod-search';
    search.placeholder = 'Search';
    search.ariaLabel = 'Search items';
    search.autocomplete = 'off';
    search.enterKeyHint = 'search';
    search.maxLength = 50;
    search.addEventListener('input', () => {
      clearTimeout(this.typing);
      this.typing = window.setTimeout(() => this.start(), TYPING_TIME);
    });

    const tabs = document.createElement('div');
    tabs.className = 'mod-tabs';
    for (const category of [undefined, ...ITEM_CATEGORIES]) {
      const tab = createButton('mod-tab', category ?? 'All', () => {
        this.category = category;
        this.start();
      });
      this.tabs.set(category, tab);
      tabs.append(tab);
    }

    const filters = document.createElement('div');
    filters.className = 'mod-filters';
    // Enter puts away a phone's keyboard, which covers the items
    filters.append(createForm(search, () => search.blur()), tabs);
    scroller.className = 'mod-scroller';
    grid.className = 'mod-items';
    scroller.append(grid, end, retry);
    this.dialog.makeLarge();
    this.dialog.show(filters, scroller);

    this.observer = new IntersectionObserver(
      (entries) => {
        if (entries.at(-1)?.isIntersecting) void this.loadMore();
      },
      { root: scroller, rootMargin: LOAD_AHEAD },
    );
    this.dialog.signal.addEventListener('abort', () => {
      clearTimeout(this.typing);
      this.observer.disconnect();
    });
    this.start();
  }

  close(): void {
    this.dialog.close();
  }

  /** Shows the first items of what is being looked for now. Until they are there, what was found before stays. */
  private start(): void {
    clearTimeout(this.typing);
    const query = { search: this.search.value, category: this.category };
    this.results = { query, loading: false, started: false, done: false };
    for (const [category, tab] of this.tabs) tab.ariaPressed = String(category === this.category);
    void this.loadMore();
  }

  private async loadMore(): Promise<void> {
    const { results } = this;
    if (results.loading || results.done) return;
    results.loading = true;
    this.retry.hidden = true;
    this.end.textContent = 'Loading…';
    let problem = '';
    try {
      const { items, nextCursor } = await this.options.find(results.query);
      // The player is looking for something else by now.
      if (results !== this.results) return;
      if (!results.started) {
        this.grid.replaceChildren();
        this.scroller.scrollTop = 0;
      }
      results.started = true;
      results.done = nextCursor === null;
      results.query = { ...results.query, cursor: nextCursor ?? undefined };
      this.grid.append(...items.map((item) => this.createItem(item)));
    } catch (error) {
      if (results !== this.results) return;
      problem = getMessage(error);
    }
    results.loading = false;
    this.end.textContent = problem || (this.grid.childElementCount === 0 ? 'No items found.' : '');
    this.retry.hidden = !problem;
    // It only tells about changes: this makes it look again, as the end may still be in sight.
    this.observer.unobserve(this.end);
    if (!problem && !results.done) this.observer.observe(this.end);
  }

  private createItem({ itemId, count }: ModItemPage['items'][number]): HTMLElement {
    const name = getItemName(itemId);
    const button = createButton('mod-item', name, () => void this.add(itemId));
    button.ariaLabel = `Add ${count} ${name}`;
    button.prepend(this.options.createIcon(itemId));
    return button;
  }

  private async add(itemId: number): Promise<void> {
    this.dialog.showProblem('');
    try {
      await this.options.onAdd(itemId);
    } catch (error) {
      this.dialog.showProblem(getMessage(error));
    }
  }
}

function getMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : 'Something went wrong. Please try again.';
}

function createButton(className: string, text: string, onClick: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.textContent = text;
  button.addEventListener('click', onClick);
  return button;
}
