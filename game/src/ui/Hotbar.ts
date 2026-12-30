import { getBlock } from '../blocks/blocks';
import type { ItemStack } from '../inventory/InventoryStore';
import './hotbar.css';
import { HIT_ICON } from './icons';

interface Slot {
  /** Undefined for the first slot, which is for hitting. */
  itemId?: number;
  button: HTMLButtonElement;
  count?: HTMLElement;
}

/**
 * The player's items (top left). The first slot is for hitting; selecting another
 * one places that block instead. Number keys select slots too.
 */
export class Hotbar {
  /** Block to place, or undefined to hit. */
  selected?: number;

  private readonly root = document.createElement('div');
  private readonly createIcon: (blockId: number) => HTMLElement;
  private readonly onSelect: () => void;
  private readonly listeners = new AbortController();
  private slots: Slot[];

  constructor(
    createIcon: (blockId: number) => HTMLElement,
    onSelect: () => void,
    parent: HTMLElement = document.body,
  ) {
    this.createIcon = createIcon;
    this.onSelect = onSelect;
    this.root.className = 'hotbar';
    parent.append(this.root);

    const hitButton = this.createButton('Hit', undefined);
    hitButton.innerHTML = `<svg viewBox="0 0 24 24">${HIT_ICON}</svg>`;
    this.slots = [{ button: hitButton }];
    this.highlight();

    window.addEventListener(
      'keydown',
      (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey || !/^[1-9]$/.test(e.key)) return;
        const slot = this.slots[Number(e.key) - 1];
        if (slot) this.select(slot.itemId);
      },
      { signal: this.listeners.signal },
    );
  }

  /** Slots are updated in place, so a tap in progress on one isn't lost. */
  update(stacks: readonly ItemStack[]): void {
    this.slots = this.slots.filter(({ itemId, button }) => {
      const keep = itemId === undefined || stacks.some((s) => s.itemId === itemId);
      if (!keep) button.remove();
      return keep;
    });
    for (const { itemId, count } of stacks) {
      let slot = this.slots.find((s) => s.itemId === itemId);
      if (!slot) {
        slot = this.createItemSlot(itemId);
        this.slots.push(slot);
      }
      slot.count!.textContent = String(count);
    }
    // Ran out of the selected block: go back to hitting.
    if (!this.slots.some((s) => s.itemId === this.selected)) this.select(undefined);
  }

  destroy(): void {
    this.listeners.abort();
    this.root.remove();
  }

  private select(itemId: number | undefined): void {
    if (itemId === this.selected) return;
    this.selected = itemId;
    this.highlight();
    this.onSelect();
  }

  private highlight(): void {
    for (const { itemId, button } of this.slots) {
      button.classList.toggle('selected', itemId === this.selected);
    }
  }

  private createItemSlot(itemId: number): Slot {
    const button = this.createButton(getBlock(itemId)?.name ?? `item ${itemId}`, itemId);
    const count = document.createElement('span');
    count.className = 'hotbar-count';
    button.append(this.createIcon(itemId), count);
    return { itemId, button, count };
  }

  private createButton(label: string, itemId: number | undefined): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'hotbar-slot';
    button.ariaLabel = label;
    button.addEventListener('click', () => {
      // Otherwise the button keeps focus and Space (jump) would press it again.
      button.blur();
      this.select(itemId);
    });
    this.root.append(button);
    return button;
  }
}
