import { ApiError } from '../api/ApiClient';
import { createText, FriendDialog } from '../friends/FriendDialog';
import type { Permission, Power } from '../net/protocol';
import '../ui/hudButton.css';
import './mod.css';
import type { ModPowers } from './ModPowers';

interface ModActions {
  /** Throws an ApiError with a message for the player if it can't be done. */
  setPower(key: Permission, active: boolean): Promise<void>;
  /** What the ones that aren't switched on and off do when pressed. Those without anything here don't show. */
  open: Partial<Record<Permission, () => void>>;
}

/** Button with a menu of what the player may do because of their role. Not there for players without one. */
export class ModMenu {
  private readonly button = document.createElement('button');
  private readonly powers: ModPowers;
  private readonly actions: ModActions;
  private dialog?: FriendDialog;

  constructor(powers: ModPowers, actions: ModActions, parent: HTMLElement = document.body) {
    this.powers = powers;
    this.actions = actions;
    this.button.type = 'button';
    this.button.className = 'hud-button mod-button';
    this.button.ariaLabel = 'Mod tools';
    this.button.textContent = 'MOD';
    this.button.addEventListener('click', () => {
      // Otherwise the button keeps focus and Space (jump) would press it again.
      this.button.blur();
      this.open();
    });
    parent.append(this.button);
    this.update();
  }

  /** Call when the powers changed. */
  update(): void {
    const list = this.shown;
    this.button.hidden = list.length === 0;
    // So that being invisible or the like isn't forgotten
    this.button.classList.toggle('active', list.some(({ toggle, active, alias }) => (toggle && active) || alias));
    if (list.length === 0) this.dialog?.close();
  }

  /** Puts the button in the corner: there are no others there. */
  showAtHome(): void {
    this.button.classList.add('at-home');
  }

  destroy(): void {
    this.dialog?.close();
    this.button.remove();
  }

  private get shown(): Power[] {
    return this.powers.list.filter(({ toggle, key }) => toggle || this.actions.open[key]);
  }

  private open(): void {
    this.dialog?.close();
    const dialog = new FriendDialog('Mod tools');
    dialog.makeLarge();
    this.dialog = dialog;
    const buttons = this.shown.filter(({ toggle }) => !toggle).map((power) => this.createButton(power, dialog));
    const checkboxes = this.shown.filter(({ toggle }) => toggle).map((power) => this.createCheckbox(power, dialog));
    const groups = [createGroup('mod-buttons', buttons), createGroup('mod-checkboxes', checkboxes)];
    dialog.show(...groups.filter((group) => group.childElementCount > 0));
  }

  private createButton({ key, name, alias }: Power, dialog: FriendDialog): HTMLElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'friend-main';
    button.textContent = alias ? `${name} (${alias})` : name;
    button.addEventListener('click', () => {
      dialog.close();
      this.actions.open[key]?.();
    });
    return button;
  }

  private createCheckbox({ key, name, description, active }: Power, dialog: FriendDialog): HTMLElement {
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = active;
    checkbox.addEventListener('change', async () => {
      dialog.showProblem('');
      const { checked } = checkbox;
      checkbox.disabled = true;
      try {
        await this.actions.setPower(key, checked);
      } catch (error) {
        checkbox.checked = !checked;
        dialog.showProblem(error instanceof ApiError ? error.message : 'Something went wrong. Please try again.');
      }
      checkbox.disabled = false;
    });
    const text = document.createElement('div');
    text.append(name, createText(description, 'friend-note'));
    const label = document.createElement('label');
    label.className = 'friend-checkbox';
    label.append(checkbox, text);
    return label;
  }
}

function createGroup(className: string, content: HTMLElement[]): HTMLElement {
  const group = document.createElement('div');
  group.className = className;
  group.append(...content);
  return group;
}
