import './itemDialog.css';
import { openModal } from './modal';

/** A second tap this soon after the first, in ms, was not meant to agree to the warning. */
const DOUBLE_TAP_TIME = 500;

interface ItemDialogOptions {
  /** What happens to the items, as on the button, e.g. 'Drop'. */
  action: string;
  itemName: string;
  icon: HTMLElement;
  /** The most there can be at this moment: how many the player has, unless there is a `getHint`. */
  getMax: () => number;
  /** To show below the amount instead of how many they have. */
  getHint?: (count: number) => (string | Node)[];
  /** For what can't be undone: shown to agree to before it is done. */
  warning?: string;
  /** Does it. Returns what is wrong if that isn't possible. */
  onDone: (count: number) => string | undefined | Promise<string | undefined>;
}

/** Asks how many of an item to do something with. The game goes on behind it, without getting any keys. */
export class ItemDialog {
  private readonly options: ItemDialogOptions;
  private readonly dialog = document.createElement('dialog');
  private readonly heading = document.createElement('h2');
  private readonly input = document.createElement('input');
  private readonly amountRow = document.createElement('div');
  private readonly message = document.createElement('p');
  private readonly submitButton = createButton('Next', 'item-dialog-submit');
  private readonly listeners = new AbortController();
  /** The number to agree to, once that is being asked. */
  private asked?: number;
  private askedAt = -Infinity;

  constructor(options: ItemDialogOptions, parent: HTMLElement = document.body) {
    this.options = options;
    const { action, itemName, icon, warning } = options;
    this.dialog.className = 'item-dialog';
    this.dialog.ariaLabel = `${action} ${itemName}`;

    const form = document.createElement('form');
    form.noValidate = true;
    const title = document.createElement('div');
    title.className = 'item-dialog-title';
    this.heading.textContent = `${action} ${itemName}`;
    title.append(icon, this.heading);

    this.input.type = 'text';
    this.input.inputMode = 'numeric';
    this.input.autocomplete = 'off';
    this.input.enterKeyHint = 'done';
    this.input.ariaLabel = 'How many';
    this.input.value = '1';
    const less = createButton('−', 'item-dialog-step', () => this.setAmount(this.amount - 1));
    less.ariaLabel = 'One less';
    const more = createButton('+', 'item-dialog-step', () => this.setAmount(this.amount + 1));
    more.ariaLabel = 'One more';
    const all = createButton(options.getHint ? 'Max' : 'All', 'item-dialog-step', () => this.setAmount(options.getMax()));
    this.amountRow.className = 'item-dialog-amount';
    this.amountRow.append(less, this.input, more, all);

    this.message.role = 'status';
    this.submitButton.type = 'submit';
    if (!warning) this.submitButton.textContent = action;
    const buttons = document.createElement('div');
    buttons.className = 'item-dialog-buttons';
    buttons.append(
      createButton('Cancel', 'item-dialog-cancel', () => this.close()),
      this.submitButton,
    );
    form.append(title, this.amountRow, this.message, buttons);
    this.dialog.append(form);
    parent.append(this.dialog);
    this.showHint();
    this.listen(form);

    openModal(this.dialog, () => this.close(), this.listeners.signal);
    // On a phone that would bring up the keyboard, over half of the game.
    if (matchMedia('(pointer: fine)').matches) this.input.select();
    else this.submitButton.focus();
  }

  close(): void {
    this.listeners.abort();
    this.dialog.remove();
  }

  /** Call when the player's items changed. */
  update(): void {
    // Then it is about to close, or to say what is wrong.
    if (this.submitButton.disabled) return;
    const max = this.options.getMax();
    if (max === 0 || (this.asked ?? 0) > max) this.close();
    else if (this.asked === undefined) {
      if (this.amount > max) this.setAmount(max);
      this.showHint();
    }
  }

  /** 0 if nothing is filled in. */
  private get amount(): number {
    return Number(this.input.value);
  }

  private setAmount(amount: number): void {
    this.input.value = String(Math.max(Math.min(amount, this.options.getMax()), 1));
    this.showHint();
  }

  private listen(form: HTMLFormElement): void {
    const { signal } = this.listeners;
    this.input.addEventListener(
      'input',
      () => {
        this.input.value = this.input.value.replace(/\D/g, '');
        if (this.amount > this.options.getMax()) this.setAmount(this.amount);
        this.showHint();
      },
      { signal },
    );
    form.addEventListener(
      'submit',
      (e) => {
        e.preventDefault();
        void this.submit();
      },
      { signal },
    );
  }

  private async submit(): Promise<void> {
    const { action, itemName, warning, onDone } = this.options;
    const count = this.asked ?? this.amount;
    if (count < 1) {
      this.showProblem('Fill in how many.');
      return;
    }
    if (warning && this.asked === undefined) {
      this.asked = count;
      this.askedAt = performance.now();
      this.heading.textContent = `${action} ${count} ${itemName}?`;
      this.amountRow.hidden = true;
      this.showProblem(warning);
      this.submitButton.textContent = action;
      this.submitButton.classList.add('danger');
      // Also puts away a phone's keyboard
      this.submitButton.focus();
      return;
    }
    if (performance.now() - this.askedAt < DOUBLE_TAP_TIME) return;
    // Not again until it is done
    this.submitButton.disabled = true;
    const problem = await onDone(count);
    this.submitButton.disabled = false;
    if (problem) this.showProblem(problem);
    else this.close();
  }

  private showHint(): void {
    this.message.className = '';
    const { getHint, getMax } = this.options;
    this.message.replaceChildren(...(getHint?.(this.amount) ?? [`You have ${getMax()}.`]));
  }

  private showProblem(text: string): void {
    this.message.className = 'problem';
    this.message.textContent = text;
  }
}

function createButton(text: string, className: string, onClick?: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.textContent = text;
  if (onClick) button.addEventListener('click', onClick);
  return button;
}
