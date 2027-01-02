import { ApiError } from '../api/ApiClient';
import { MAX_ITEM_COUNT } from '../config';
import { createActionButton } from '../friends/friendButtons';
import { createText, FriendDialog } from '../friends/FriendDialog';
import { CountingGems } from '../gems/CountingGems';
import { createGemAmount, createGemIcon } from '../gems/gemAmount';
import { BLOCK_DATA } from '../blocks/blockData';
import { getItemName } from '../items/items';
import { ItemDialog } from '../ui/ItemDialog';
import { Toast } from '../ui/Toast';
import { GEM_PACKS, SHOP_OFFERS, type ShopOffer } from './offers';
import './shop.css';

interface ShopOptions {
  createIcon: (itemId: number) => HTMLElement;
  /** How many the player has of an item at this moment. */
  getCount: (itemId: number) => number;
  getGems: () => number;
  /** Throws an ApiError with a message for the player if it can't be done. */
  onBuy: (offerId: string, amount: number) => Promise<void>;
}

/** A kind of thing to buy. */
interface ShopTab {
  name: string;
  createLogo: () => HTMLElement;
  createBoxes: () => HTMLElement[];
}

/** Where the player buys items with gems. */
export class ShopDialog {
  private readonly dialog = new FriendDialog('Shop');
  private readonly options: ShopOptions;
  private readonly gems = new CountingGems();
  /** Inside the window, as that is in front of everything else. */
  private readonly toast: Toast;
  /** Asking how many to buy, or already closed. */
  private itemDialog?: ItemDialog;
  private readonly grid = document.createElement('div');
  /** What changes with every purchase: how many the player has of each item. */
  private readonly owned = new Map<HTMLElement, number>();
  private readonly tabs: readonly ShopTab[] = [
    {
      name: 'Stuff',
      createLogo: () => this.options.createIcon(BLOCK_DATA.worldLock.id),
      createBoxes: () => SHOP_OFFERS.map((offer) => this.createOffer(offer)),
    },
    { name: 'Gems', createLogo: createGemIcon, createBoxes: () => GEM_PACKS.map(createGemPack) },
  ];

  constructor(options: ShopOptions) {
    this.options = options;
    this.grid.className = 'shop-grid';
    const bar = document.createElement('div');
    bar.className = 'shop-tabs';
    const buttons = this.tabs.map((tab) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.append(tab.createLogo(), tab.name);
      button.addEventListener('click', () => open(tab));
      return button;
    });
    const open = (tab: ShopTab) => {
      this.dialog.showProblem('');
      this.owned.clear();
      this.grid.replaceChildren(...tab.createBoxes());
      this.grid.scrollTop = 0;
      buttons.forEach((button, index) => (button.ariaPressed = String(this.tabs[index] === tab)));
      this.update();
    };
    bar.append(...buttons);
    const balance = createText('You have ', 'shop-balance');
    balance.append(this.gems.root);
    const notices = document.createElement('div');
    notices.className = 'shop-notices';
    this.toast = new Toast(notices);
    this.dialog.signal.addEventListener('abort', () => {
      this.itemDialog?.close();
      this.toast.destroy();
    });
    this.dialog.makeLarge();
    this.dialog.show(balance, bar, this.grid, notices);
    open(this.tabs[0]);
  }

  /** Call when the player's gems or items changed. */
  update(): void {
    this.gems.show(this.options.getGems());
    this.itemDialog?.update();
    for (const [text, itemId] of this.owned) text.textContent = `You have ${this.options.getCount(itemId)}`;
  }

  close(): void {
    this.dialog.close();
  }

  /** Asks how many, and whether that is what they want to pay. Throws an ApiError if they can't buy any. */
  private ask({ id, itemId, count, price }: ShopOffer): void {
    const { createIcon, getCount, getGems, onBuy } = this.options;
    const getAffordable = () => Math.floor(getGems() / price);
    const getRoom = () => Math.floor((MAX_ITEM_COUNT - getCount(itemId)) / count);
    if (getAffordable() < 1) throw ApiError.fromCode('SHOP001');
    if (getRoom() < 1) throw ApiError.fromCode('SHOP002');
    const itemName = getItemName(itemId);
    this.itemDialog?.close();
    this.itemDialog = new ItemDialog({
      action: 'Buy',
      itemName: count === 1 ? itemName : `${count} ${itemName}`,
      icon: createIcon(itemId),
      getMax: () => Math.min(getAffordable(), getRoom()),
      getHint: (amount) => ['Total: ', createGemAmount(amount * price)],
      onDone: async (amount) => {
        try {
          await onBuy(id, amount);
        } catch (error) {
          if (!(error instanceof ApiError)) throw error;
          return error.message;
        }
        this.toast.show(`You bought ${amount * count} × ${itemName}!`);
        return undefined;
      },
    });
  }

  private createOffer(offer: ShopOffer): HTMLElement {
    const { itemId, count, price } = offer;
    const itemName = getItemName(itemId);
    const name = createText(count === 1 ? itemName : `${count} ${itemName}`, 'shop-name');
    const owned = createText('', 'friend-note');
    this.owned.set(owned, itemId);
    const buy = createActionButton('', 'friend-main', async () => this.ask(offer), this.dialog.showProblem);
    buy.ariaLabel = `Buy ${count} ${itemName} for ${price} gems`;
    buy.append(createGemAmount(price));
    const box = document.createElement('div');
    box.className = 'shop-box';
    box.append(this.options.createIcon(itemId), name, owned, buy);
    return box;
  }
}

/** Does nothing when pressed: there is no way to pay yet. */
function createGemPack(amount: number): HTMLElement {
  const box = document.createElement('button');
  box.type = 'button';
  box.className = 'shop-box';
  box.append(createGemIcon(), createText(`${amount} gems`, 'shop-name'));
  return box;
}
