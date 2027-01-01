import { getEquipment, getItemName } from '../items/items';
import type { ItemStack } from '../net/protocol';
import { DROP_ICON, HIT_ICON, TICK_ICON, TRASH_ICON, WRENCH_ICON } from './icons';
import './inventoryPanel.css';
import { Level, PanelSlider } from './PanelSlider';

/** Rows shown when open. The rest can be scrolled to. */
const MIN_OPEN_ROWS = 2;
const MAX_OPEN_ROWS = 4;
/** The most of the screen's height the open panel takes, so the player stays visible. */
const MAX_OPEN_SHARE = 0.42;
/** How long the name of a picked item shows, in ms. */
const NAME_TIME = 1500;
/** Room left between that and the sides of the panel, in px. */
const NAME_MARGIN = 4;

interface Slot {
  /** Undefined for the first slot, which is for tools. */
  itemId?: number;
  button: HTMLButtonElement;
  count?: HTMLElement;
  equipped?: boolean;
}

/** What the first slot is for, by name: hitting blocks, or doing something with other players. */
type Tool = 'Hit' | 'Wrench';
const TOOL_ICONS: Record<Tool, string> = { Hit: HIT_ICON, Wrench: WRENCH_ICON };

/** What the player can do with their items. */
export interface InventoryActions {
  /** Something else was selected, or the other tool. */
  onSelect: () => void;
  onEquip: (itemId: number, equipped: boolean) => void;
  onDrop: (itemId: number) => void;
  onTrash: (itemId: number) => void;
}

/**
 * The player's items, at the bottom of the screen. It shows one row; dragging it up
 * (or tapping the handle, or the I key) shows more, and dragging it down leaves only
 * the handle, to bring it back with. The first slot is for
 * hitting, or tapped again for the wrench and back; selecting a block places that instead. Something to equip is put on or away by
 * tapping it twice. Number keys do the same as tapping. The selected item can be dropped or
 * trashed with the buttons on either side of the handle.
 */
export class InventoryPanel {
  private readonly slider: PanelSlider;
  private readonly root = document.createElement('div');
  private readonly handle = document.createElement('button');
  private readonly grid = document.createElement('div');
  private readonly itemName = document.createElement('div');
  private nameTimer?: number;
  private readonly createIcon: (itemId: number) => HTMLElement;
  private readonly actions: InventoryActions;
  private readonly dropButton: HTMLButtonElement;
  private readonly trashButton: HTMLButtonElement;
  private readonly listeners = new AbortController();
  private slots: Slot[];
  /** Item id, or undefined for the slot for tools. */
  private selected?: number;
  /** What is in the first slot. */
  private tool: Tool = 'Hit';
  /** Item to equip that was tapped once: the next tap on it puts it on or away. */
  private tappedOnce?: number;
  /** While items are being picked for something else: what to do with one. */
  private onPick?: (itemId: number) => void;
  /** Those that were picked. */
  private picked: readonly number[] = [];
  /** Boxes without an item, filling up the rows. */
  private readonly emptySlots: HTMLElement[] = [];

  /** Small is a single row. */
  private level = Level.Small;
  /** Whether there are more rows than the open panel shows. */
  private hasMoreRows = false;

  constructor(
    createIcon: (itemId: number) => HTMLElement,
    actions: InventoryActions,
    parent: HTMLElement = document.body,
  ) {
    this.createIcon = createIcon;
    this.actions = actions;
    this.root.className = 'inventory';
    this.handle.type = 'button';
    this.handle.className = 'panel-handle inventory-handle';
    this.handle.ariaLabel = 'Inventory';
    this.grid.className = 'inventory-grid';
    this.itemName.className = 'inventory-name';
    this.dropButton = this.createAction('Drop', DROP_ICON, actions.onDrop);
    this.trashButton = this.createAction('Trash', TRASH_ICON, actions.onTrash);
    this.root.append(this.handle, this.dropButton, this.trashButton, this.grid, this.itemName);
    parent.append(this.root);
    this.slider = new PanelSlider({
      root: this.root,
      handle: this.handle,
      name: 'inventory',
      opens: 'up',
      parent,
      // More rows than fit: dragging the open grid scrolls it, only the handle closes it.
      mayDrag: (target) => !(this.grid.contains(target) && this.grid.classList.contains('scrollable')),
      onLevel: (level) => this.showLevel(level),
    });

    this.slots = [{ button: this.createButton('', undefined) }];
    this.setTool('Hit');
    this.highlight();
    this.layout();
    this.listen();
  }

  /** Whether the wrench is selected. */
  get isWrenching(): boolean {
    return this.selected === undefined && this.tool === 'Wrench';
  }

  /** Block to place, or undefined to hit or use the wrench. */
  get selectedBlock(): number | undefined {
    return this.selected !== undefined && getEquipment(this.selected) ? undefined : this.selected;
  }

  /** Slots are updated in place, so a tap in progress on one isn't lost. */
  update(stacks: readonly ItemStack[]): void {
    const before = this.slots.length;
    this.slots = this.slots.filter(({ itemId, button }) => {
      const keep = itemId === undefined || stacks.some((s) => s.itemId === itemId);
      if (!keep) button.remove();
      return keep;
    });
    let changed = this.slots.length !== before;
    for (const { itemId, count, equipped } of stacks) {
      let slot = this.slots.find((s) => s.itemId === itemId);
      if (!slot) {
        slot = this.createItemSlot(itemId);
        this.slots.push(slot);
        changed = true;
      }
      // There is no use for more than one of these, so having one goes without saying.
      const single = count === 1 && getEquipment(itemId);
      slot.count!.textContent = single ? '' : String(count);
      slot.equipped = equipped;
      slot.button.classList.toggle('equipped', equipped);
      if (getEquipment(itemId)) slot.button.ariaPressed = String(equipped);
    }
    if (changed) this.layout();
    // Ran out of the selected item: go back to hitting.
    if (!this.slots.some((s) => s.itemId === this.selected)) {
      this.setTool('Hit');
      this.select(undefined);
    }
  }

  /** From now on, tapping an item only passes it to `onPick`. The panel is in front of what else is on the screen. */
  startPicking(onPick: (itemId: number) => void): void {
    this.onPick = onPick;
    this.root.classList.add('picking');
    this.slider.show();
    this.highlight();
  }

  /** Marks these items instead of the selected one, while picking. */
  showPicked(itemIds: readonly number[]): void {
    this.picked = itemIds;
    this.highlight();
  }

  /** Back to what tapping does normally. */
  stopPicking(): void {
    this.onPick = undefined;
    this.picked = [];
    this.root.classList.remove('picking');
    this.highlight();
  }

  destroy(): void {
    this.listeners.abort();
    this.slider.destroy();
    clearTimeout(this.nameTimer);
    this.root.remove();
  }

  private listen(): void {
    const { signal } = this.listeners;
    this.grid.addEventListener('scroll', () => this.hideName(), { signal });
    this.root.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });
    window.addEventListener('resize', () => this.layout(), { signal });
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
        if (e.key.toLowerCase() === 'i') this.slider.toggle();
        else if (/^[1-9]$/.test(e.key)) {
          const slot = this.slots[Number(e.key) - 1];
          if (slot) this.press(slot.itemId);
        }
      },
      { signal },
    );
  }

  /** Works out how many rows fit on this screen and fills them up with empty slots. */
  private layout(): void {
    const style = getComputedStyle(this.grid);
    const columns = style.gridTemplateColumns.split(' ').length;
    const rowHeight = this.slots[0].button.offsetHeight + parseFloat(style.rowGap);
    const space = window.innerHeight * MAX_OPEN_SHARE - this.handle.offsetHeight;
    const openRows = Math.min(
      Math.max(Math.floor(space / rowHeight), MIN_OPEN_ROWS),
      MAX_OPEN_ROWS,
    );
    const rows = Math.max(Math.ceil(this.slots.length / columns), openRows);

    const emptyCount = rows * columns - this.slots.length;
    while (this.emptySlots.length > emptyCount) this.emptySlots.pop()!.remove();
    while (this.emptySlots.length < emptyCount) {
      const empty = document.createElement('div');
      empty.className = 'inventory-slot empty';
      this.emptySlots.push(empty);
      this.grid.append(empty);
    }

    this.hasMoreRows = rows > openRows;
    this.slider.setRange(this.slots[0].button.offsetHeight, (openRows - 1) * rowHeight);
  }

  private showLevel(level: Level): void {
    // Its item may move or go out of sight.
    if (level !== this.level) this.hideName();
    this.level = level;
    const open = level === Level.Open;
    this.grid.classList.toggle('scrollable', open && this.hasMoreRows);
    // Otherwise it always shows the row with the hit slot.
    if (!open) this.grid.scrollTop = 0;
    this.highlight();
  }

  private setTool(tool: Tool): void {
    this.tool = tool;
    const { button } = this.slots[0];
    button.ariaLabel = tool;
    button.innerHTML = `<svg viewBox="0 0 24 24">${TOOL_ICONS[tool]}</svg>`;
  }

  private press(itemId: number | undefined): void {
    if (this.onPick) {
      if (itemId === undefined) return;
      this.showName(itemId);
      this.onPick(itemId);
      return;
    }
    if (itemId === undefined && this.selected === undefined) {
      this.setTool(this.tool === 'Hit' ? 'Wrench' : 'Hit');
      this.actions.onSelect();
    }
    this.showName(itemId);
    // Taps count in pairs, so that a double tap always does it once, selected already or not.
    if (itemId === undefined || itemId !== this.tappedOnce || !getEquipment(itemId)) {
      this.tappedOnce = itemId;
      this.select(itemId);
      return;
    }
    this.tappedOnce = undefined;
    const slot = this.slots.find((other) => other.itemId === itemId);
    if (slot) this.actions.onEquip(itemId, !slot.equipped);
  }

  /** Shows what was picked for a moment, right above it. */
  private showName(itemId: number | undefined): void {
    this.hideName();
    const button = this.slots.find((slot) => slot.itemId === itemId)?.button;
    if (!button) return;
    const { itemName, grid, root } = this;
    itemName.textContent = itemId === undefined ? this.tool : getItemName(itemId);
    const panel = root.getBoundingClientRect();
    const slot = button.getBoundingClientRect();
    // Not beyond the sides of the panel, nor below it for a row that isn't showing.
    const room = panel.width / 2 - itemName.offsetWidth / 2 - NAME_MARGIN;
    const fromMiddle = slot.left + slot.width / 2 - panel.left - panel.width / 2;
    const lastTop = grid.getBoundingClientRect().bottom - slot.height;
    itemName.style.left = `${panel.width / 2 + Math.min(Math.max(fromMiddle, -room), room)}px`;
    itemName.style.top = `${Math.min(slot.top, lastTop) - panel.top}px`;
    itemName.classList.add('visible');
    this.nameTimer = window.setTimeout(() => this.hideName(), NAME_TIME);
  }

  private hideName(): void {
    clearTimeout(this.nameTimer);
    this.itemName.classList.remove('visible');
  }

  private select(itemId: number | undefined): void {
    if (itemId === this.selected) return;
    this.selected = itemId;
    this.highlight();
    this.actions.onSelect();
  }

  private highlight(): void {
    const picking = this.onPick !== undefined;
    // Put away, only the handle is left.
    const noActions = picking || this.selected === undefined || this.level === Level.Hidden;
    this.dropButton.hidden = this.trashButton.hidden = noActions;
    for (const { itemId, button } of this.slots) {
      button.classList.toggle('selected', picking ? this.picked.includes(itemId ?? 0) : itemId === this.selected);
    }
  }

  /** A button for something to do with the selected item. */
  private createAction(name: string, icon: string, onPress: (itemId: number) => void): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `inventory-action inventory-${name.toLowerCase()}`;
    button.innerHTML = `<svg viewBox="0 0 24 24">${icon}</svg>${name}`;
    button.addEventListener('click', () => {
      // Otherwise the button keeps focus and Space (jump) would press it again.
      button.blur();
      if (this.selected !== undefined) onPress(this.selected);
    });
    return button;
  }

  private createItemSlot(itemId: number): Slot {
    const button = this.createButton(getItemName(itemId), itemId);
    const count = document.createElement('span');
    count.className = 'inventory-count';
    button.append(this.createIcon(itemId), count);
    if (getEquipment(itemId)) {
      const tick = `<svg class="inventory-tick" viewBox="0 0 24 24">${TICK_ICON}</svg>`;
      button.insertAdjacentHTML('beforeend', tick);
    }
    return { itemId, button, count };
  }

  private createButton(label: string, itemId: number | undefined): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'inventory-slot';
    button.ariaLabel = label;
    button.addEventListener('click', () => {
      // Otherwise the button keeps focus and Space (jump) would press it again.
      button.blur();
      this.press(itemId);
    });
    this.grid.insertBefore(button, this.emptySlots[0] ?? null);
    return button;
  }
}
