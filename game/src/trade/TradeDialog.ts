import { TRADE_SLOTS } from '../config';
import '../friends/friends.css';
import { getItemName } from '../items/items';
import type { TradeItem, TradeSide, TradeState } from '../net/protocol';
import { TICK_ICON } from '../ui/icons';
import { ItemDialog } from '../ui/ItemDialog';
import './trade.css';

/** No agreeing this soon after what there is to agree to changed, in ms: that tap was meant for what was there before. */
const LOOK_TIME = 700;

interface TradeDialogOptions {
  createIcon: (itemId: number) => HTMLElement;
  /** How many the player has of an item at this moment. */
  getCount: (itemId: number) => number;
  /** Offers this many of an item, or takes it back with 0. */
  onOffer: (itemId: number, count: number) => void;
  /** For both accepting and confirming. */
  onAccept: (version: number) => void;
  onCancel: () => void;
}

/**
 * The window of a trade: first to put items in, and once both accepted that, to confirm it. Shows what the server says.
 * It keeps the player from doing anything else, except with the inventory while that is for picking items.
 */
export class TradeDialog {
  private readonly partner: string;
  private readonly options: TradeDialogOptions;
  /** Over the whole game. */
  private readonly root = document.createElement('div');
  private readonly dialog = document.createElement('dialog');
  private readonly heading = document.createElement('h2');
  private readonly mine: SideView;
  private readonly theirs: SideView;
  private readonly message = document.createElement('p');
  private readonly acceptButton: HTMLButtonElement;
  private readonly closing = new AbortController();
  private state?: TradeState;
  /** Asking how many, or already closed. */
  private itemDialog?: ItemDialog;
  private lookTimer?: number;

  constructor(partner: string, options: TradeDialogOptions, parent: HTMLElement = document.body) {
    this.partner = partner;
    this.options = options;
    const { root, dialog, heading, message } = this;
    root.className = 'trade-layer';
    dialog.className = 'friend-dialog trade-dialog';
    dialog.ariaLabel = `Trade with ${partner}`;
    this.mine = new SideView(options.createIcon, (itemId) => options.onOffer(itemId, 0));
    this.theirs = new SideView(options.createIcon);
    const sides = document.createElement('div');
    sides.className = 'trade-sides';
    sides.append(this.mine.root, this.theirs.root);
    message.className = 'trade-message';
    message.role = 'status';

    const cancel = createButton('Cancel', '', options.onCancel);
    this.acceptButton = createButton('Accept', 'friend-main', () => {
      if (this.state) options.onAccept(this.state.version);
    });
    const buttons = document.createElement('div');
    buttons.className = 'friend-answer trade-buttons';
    buttons.append(cancel, this.acceptButton);
    dialog.append(heading, sides, message, buttons);
    root.append(dialog);
    parent.append(root);
    // Not as a modal: those don't let anything else be used.
    dialog.show();
    cancel.focus();
    window.addEventListener('keydown', (e) => this.handleKey(e), { signal: this.closing.signal, capture: true });
  }

  show(state: TradeState): void {
    const { partner, state: previous } = this;
    this.state = state;
    const confirming = state.stage === 'confirming';
    if (previous?.version !== state.version) this.waitToLook();
    if (confirming) this.itemDialog?.close();
    this.root.classList.toggle('confirming', confirming);
    this.heading.textContent = confirming ? 'Is this right?' : `Trade with ${partner}`;
    this.mine.show(state.mine, confirming ? 'You give' : 'You', confirming);
    this.theirs.show(state.theirs, confirming ? 'You get' : partner, confirming);
    this.updateAccept();
    this.showMessage();
  }

  /** Call when the player's items changed. */
  updateItems(): void {
    this.itemDialog?.update();
  }

  close(): void {
    clearTimeout(this.lookTimer);
    this.itemDialog?.close();
    this.closing.abort();
    this.root.remove();
  }

  private waitToLook(): void {
    clearTimeout(this.lookTimer);
    this.lookTimer = window.setTimeout(() => {
      this.lookTimer = undefined;
      this.updateAccept();
    }, LOOK_TIME);
  }

  private updateAccept(): void {
    if (!this.state) return;
    const { stage, mine, theirs } = this.state;
    const empty = mine.items.length + theirs.items.length === 0;
    this.acceptButton.disabled = mine.accepted || empty || this.lookTimer !== undefined;
    this.acceptButton.textContent = mine.accepted ? 'Waiting…' : stage === 'confirming' ? 'Confirm' : 'Accept';
  }

  private showMessage(problem?: string): void {
    const { partner, state } = this;
    if (!state) return;
    const { full, stage, partnerJoined, mine } = state;
    let text = 'Tap an item in your inventory to offer it.';
    if (full) problem ??= `${full.mine ? 'You' : partner} can't carry that much ${getItemName(full.itemId)}.`;
    if (!partnerJoined) text = `Waiting for ${partner} to answer…`;
    else if (stage === 'confirming') text = "Once both of you confirm, this can't be undone.";
    else if (mine.accepted) text = `Waiting for ${partner}…`;
    this.message.textContent = problem ?? text;
    this.message.classList.toggle('problem', problem !== undefined);
  }

  /** Like in a modal, no key reaches the game. */
  private handleKey(event: KeyboardEvent): void {
    event.stopImmediatePropagation();
    // Asking how many is one, and has its own use for Escape.
    if (event.key === 'Escape' && !document.querySelector('dialog:modal')) this.options.onCancel();
  }

  /** The player picked one of their items, to offer. */
  pick(itemId: number): void {
    const { state, options } = this;
    if (state?.stage !== 'offering') return;
    const offered = state.mine.items;
    const getCount = () => options.getCount(itemId);
    if (offered.length >= TRADE_SLOTS && !offered.some((item) => item.itemId === itemId)) {
      this.showMessage('All your slots are full. Tap one to empty it.');
      return;
    }
    if (getCount() === 1) {
      options.onOffer(itemId, 1);
      return;
    }
    this.itemDialog?.close();
    this.itemDialog = new ItemDialog({
      action: 'Offer',
      itemName: getItemName(itemId),
      icon: options.createIcon(itemId),
      getMax: getCount,
      onDone: (count) => {
        options.onOffer(itemId, count);
        return undefined;
      },
    });
  }
}

/** What one of the players offers. */
class SideView {
  readonly root = document.createElement('section');
  private readonly heading = document.createElement('h3');
  private readonly name = document.createElement('span');
  private readonly slots = document.createElement('div');
  private readonly createIcon: (itemId: number) => HTMLElement;
  private readonly onTake?: (itemId: number) => void;
  /** What the slots were made for: not again for nothing, as one may be being pressed. */
  private shown = '';

  /** `onTake` is for tapping an item. */
  constructor(createIcon: (itemId: number) => HTMLElement, onTake?: (itemId: number) => void) {
    this.createIcon = createIcon;
    this.onTake = onTake;
    this.slots.className = 'trade-slots';
    this.heading.append(this.name);
    this.heading.insertAdjacentHTML('beforeend', `<svg viewBox="0 0 24 24" aria-label="Accepted">${TICK_ICON}</svg>`);
    this.root.append(this.heading, this.slots);
  }

  /** With `named`, as a list of only what is there, which can't be changed. Then it doesn't show who agreed either. */
  show({ items, accepted }: TradeSide, title: string, named: boolean): void {
    this.name.textContent = title;
    this.root.classList.toggle('accepted', accepted && !named);
    const shown = JSON.stringify([items, named]);
    if (shown === this.shown) return;
    this.shown = shown;
    if (named) {
      const rows = items.map((item) => {
        const row = document.createElement('div');
        row.className = 'trade-row';
        row.append(this.createIcon(item.itemId), `${item.count} ${getItemName(item.itemId)}`);
        return row;
      });
      this.slots.replaceChildren(...rows);
      if (items.length === 0) this.slots.textContent = 'Nothing';
      return;
    }
    const slots = Array.from({ length: TRADE_SLOTS }, (_, index) => {
      const item = items[index] as TradeItem | undefined;
      const { onTake } = this;
      const slot = createSlot(this.createIcon, item, item && onTake && (() => onTake(item.itemId)));
      if (item) slot.ariaLabel = `${onTake ? 'Take back ' : ''}${item.count} ${getItemName(item.itemId)}`;
      return slot;
    });
    this.slots.replaceChildren(...slots);
  }
}

function createSlot(
  createIcon: (itemId: number) => HTMLElement,
  item?: TradeItem,
  onClick?: () => void,
): HTMLElement {
  const slot = onClick ? createButton('', '', onClick) : document.createElement('div');
  slot.className = 'trade-slot';
  if (!item) return slot;
  slot.append(createIcon(item.itemId));
  if (item.count > 1) {
    const count = document.createElement('span');
    count.textContent = String(item.count);
    slot.append(count);
  }
  return slot;
}

function createButton(text: string, className: string, onClick: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.textContent = text;
  button.addEventListener('click', onClick);
  return button;
}
