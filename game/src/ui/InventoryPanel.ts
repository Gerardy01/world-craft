import { getEquipment, getItemName } from '../items/items';
import type { ItemStack } from '../net/protocol';
import { DROP_ICON, HIT_ICON, TICK_ICON, TRASH_ICON, WRENCH_ICON } from './icons';
import './inventoryPanel.css';

/** Rows shown when open. The rest can be scrolled to. */
const MIN_OPEN_ROWS = 2;
const MAX_OPEN_ROWS = 4;
/** The most of the screen's height the open panel takes, so the player stays visible. */
const MAX_OPEN_SHARE = 0.42;
/** A finger that moved less than this is a tap, in px. */
const DRAG_THRESHOLD = 6;
/** Flicking faster than this opens or closes the panel however far it was dragged, in px/ms. */
const FLICK_SPEED = 0.3;
/** That speed is measured over this long before letting go, in ms. */
const FLICK_TIME = 100;
/** How long the name of a picked item shows, in ms. */
const NAME_TIME = 1500;
/** Room left between that and the sides of the panel, in px. */
const NAME_MARGIN = 4;

/** How far up the panel is, from lowest to highest: only the handle, one row, or more rows. */
const enum Level {
  Hidden,
  Row,
  Open,
}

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

interface Drag {
  pointerId: number;
  startY: number;
  startRise: number;
  moved: boolean;
  /** Where the finger has been, oldest first. */
  recent: { y: number; time: number }[];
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
  private readonly parent: HTMLElement;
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
  /** Boxes without an item, filling up the rows. */
  private readonly emptySlots: HTMLElement[] = [];

  private level = Level.Row;
  /** How far the panel is pulled up from showing one row, in px. Negative if lower. */
  private rise = 0;
  private minRise = 0;
  private maxRise = 0;
  /** Whether there are more rows than the open panel shows. */
  private hasMoreRows = false;
  private drag?: Drag;
  /** Whether the last press on the panel was a drag, not a tap. */
  private dragged = false;

  constructor(
    createIcon: (itemId: number) => HTMLElement,
    actions: InventoryActions,
    parent: HTMLElement = document.body,
  ) {
    this.createIcon = createIcon;
    this.actions = actions;
    this.parent = parent;
    this.root.className = 'inventory';
    this.handle.type = 'button';
    this.handle.className = 'inventory-handle';
    this.handle.ariaLabel = 'Inventory';
    this.grid.className = 'inventory-grid';
    this.itemName.className = 'inventory-name';
    this.dropButton = this.createAction('Drop', DROP_ICON, actions.onDrop);
    this.trashButton = this.createAction('Trash', TRASH_ICON, actions.onTrash);
    this.root.append(this.handle, this.dropButton, this.trashButton, this.grid, this.itemName);
    parent.append(this.root);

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

  destroy(): void {
    this.listeners.abort();
    clearTimeout(this.nameTimer);
    this.root.remove();
    this.parent.classList.remove('inventory-dragging');
    this.parent.style.removeProperty('--inventory-rise');
  }

  private listen(): void {
    const { signal } = this.listeners;
    this.handle.addEventListener(
      'click',
      () => {
        // Otherwise the button keeps focus and Space (jump) would press it again.
        this.handle.blur();
        this.toggle();
      },
      { signal },
    );
    this.root.addEventListener('pointerdown', (e) => this.startDrag(e), { signal });
    this.grid.addEventListener('scroll', () => this.hideName(), { signal });
    // Letting go after a drag must not also press the slot or handle under the finger.
    this.root.addEventListener(
      'click',
      (e) => {
        if (!this.dragged) return;
        this.dragged = false;
        e.stopPropagation();
      },
      { signal, capture: true },
    );
    this.root.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });
    window.addEventListener('pointermove', (e) => this.moveDrag(e), { signal });
    window.addEventListener('pointerup', (e) => this.endDrag(e), { signal });
    window.addEventListener('pointercancel', (e) => this.endDrag(e), { signal });
    window.addEventListener('resize', () => this.layout(), { signal });
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
        if (e.key.toLowerCase() === 'i') this.toggle();
        else if (/^[1-9]$/.test(e.key)) {
          const slot = this.slots[Number(e.key) - 1];
          if (slot) this.press(slot.itemId);
        }
      },
      { signal },
    );
  }

  private startDrag(event: PointerEvent): void {
    if (this.drag || event.button !== 0) return;
    this.dragged = false;
    // More rows than fit: dragging the open grid scrolls it, only the handle closes it.
    const onGrid = this.grid.contains(event.target as Node);
    if (onGrid && this.grid.classList.contains('scrollable')) return;
    this.drag = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startRise: this.rise,
      moved: false,
      recent: [{ y: event.clientY, time: event.timeStamp }],
    };
  }

  private moveDrag(event: PointerEvent): void {
    const { drag } = this;
    if (drag?.pointerId !== event.pointerId) return;
    drag.recent.push({ y: event.clientY, time: event.timeStamp });
    const distance = drag.startY - event.clientY;
    if (!drag.moved) {
      if (Math.abs(distance) < DRAG_THRESHOLD) return;
      drag.moved = true;
      this.dragged = true;
      // Follow the finger directly instead of easing towards it.
      this.parent.classList.add('inventory-dragging');
    }
    this.setRise(drag.startRise + distance);
  }

  private endDrag(event: PointerEvent): void {
    const { drag } = this;
    if (drag?.pointerId !== event.pointerId) return;
    this.drag = undefined;
    if (!drag.moved) return;
    this.parent.classList.remove('inventory-dragging');
    this.setLevel(this.levelAfterDrag(getSpeed(drag.recent, event.timeStamp)));
  }

  /** A flick goes on to the next level that way; otherwise it is the nearest one. */
  private levelAfterDrag(speed: number): Level {
    const rises = [this.minRise, 0, this.maxRise];
    if (speed > FLICK_SPEED) return Math.min(rises.filter((rise) => rise <= this.rise).length, Level.Open);
    if (speed < -FLICK_SPEED) return Math.max(rises.filter((rise) => rise < this.rise).length - 1, Level.Hidden);
    const distances = rises.map((rise) => Math.abs(rise - this.rise));
    return distances.indexOf(Math.min(...distances));
  }

  /** For a tap: one level up, or from the highest back to one row. */
  private toggle(): void {
    this.setLevel(this.level === Level.Row ? Level.Open : Level.Row);
  }

  private setLevel(level: Level): void {
    // Its item may move or go out of sight.
    if (level !== this.level) this.hideName();
    this.level = level;
    this.handle.ariaExpanded = String(level === Level.Open);
    this.setRise([this.minRise, 0, this.maxRise][level]);
    this.updateScrolling();
    this.highlight();
  }

  private setRise(rise: number): void {
    this.rise = Math.min(Math.max(rise, this.minRise), this.maxRise);
    this.root.classList.toggle('put-away', this.rise === this.minRise);
    // On the parent, as the touch buttons move along with the panel.
    this.parent.style.setProperty('--inventory-rise', `${this.rise}px`);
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

    this.minRise = -this.slots[0].button.offsetHeight;
    this.maxRise = (openRows - 1) * rowHeight;
    this.hasMoreRows = rows > openRows;
    if (this.drag?.moved) this.setRise(this.rise);
    else this.setLevel(this.level);
  }

  private updateScrolling(): void {
    const open = this.level === Level.Open;
    this.grid.classList.toggle('scrollable', open && this.hasMoreRows);
    // Otherwise it always shows the row with the hit slot.
    if (!open) this.grid.scrollTop = 0;
  }

  private setTool(tool: Tool): void {
    this.tool = tool;
    const { button } = this.slots[0];
    button.ariaLabel = tool;
    button.innerHTML = `<svg viewBox="0 0 24 24">${TOOL_ICONS[tool]}</svg>`;
  }

  private press(itemId: number | undefined): void {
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
    // Put away, only the handle is left.
    const noActions = this.selected === undefined || this.level === Level.Hidden;
    this.dropButton.hidden = this.trashButton.hidden = noActions;
    for (const { itemId, button } of this.slots) {
      button.classList.toggle('selected', itemId === this.selected);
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

/** How fast the finger was moving up just before `now`, in px/ms. */
function getSpeed(recent: Drag['recent'], now: number): number {
  const last = recent[recent.length - 1];
  const first = recent.find(({ time }) => now - time <= FLICK_TIME);
  return first && now > first.time ? (first.y - last.y) / (now - first.time) : 0;
}
