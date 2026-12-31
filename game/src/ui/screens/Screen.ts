import { ApiError } from '../../api/ApiClient';
import './screen.css';

interface FieldOptions {
  label: string;
  type?: 'text' | 'email' | 'password';
  /** What the browser or password manager may fill in. */
  autocomplete: AutoFill;
  inputMode?: string;
  maxLength?: number;
  value?: string;
}

/** A page of the menu: a form on top of a landscape. Shown from the moment it is made. */
export class Screen {
  readonly form = document.createElement('form');
  private readonly root = document.createElement('main');
  private readonly error = document.createElement('p');
  private busy = false;

  constructor(title: string) {
    this.root.className = 'screen';
    const logo = document.createElement('h1');
    logo.textContent = 'World Craft';
    const heading = document.createElement('h2');
    heading.textContent = title;
    this.form.className = 'screen-form';
    // The server checks everything and says what is wrong; browsers do so in their own style.
    this.form.noValidate = true;
    this.form.append(heading);
    this.error.className = 'screen-error';
    this.error.role = 'alert';
    this.root.append(logo, this.form);
    document.body.append(this.root);
  }

  addText(text: string): void {
    const paragraph = document.createElement('p');
    paragraph.textContent = text;
    this.form.append(paragraph);
  }

  addField({ label, type = 'text', autocomplete, inputMode, maxLength, value }: FieldOptions): HTMLInputElement {
    const wrapper = document.createElement('label');
    const input = document.createElement('input');
    input.type = type;
    input.autocomplete = autocomplete;
    input.autocapitalize = 'none';
    input.spellcheck = false;
    input.enterKeyHint = 'go';
    if (inputMode) input.inputMode = inputMode;
    if (maxLength) input.maxLength = maxLength;
    if (value) input.value = value;
    wrapper.append(label, input);
    this.form.append(wrapper);
    return input;
  }

  /** Adds the main button, and what it (or Enter) does. */
  addSubmit(text: string, action: () => Promise<void>): void {
    const button = document.createElement('button');
    button.className = 'screen-submit';
    button.textContent = text;
    this.form.append(this.error, button);
    this.form.addEventListener('submit', (e) => {
      e.preventDefault();
      void this.run(action);
    });
  }

  addLink(text: string, action: () => Promise<void> | void): HTMLButtonElement {
    return this.addButton('screen-link', text, action);
  }

  /** Less prominent than the main button, but more than a link. */
  addSecondary(text: string, action: () => Promise<void> | void): HTMLButtonElement {
    return this.addButton('screen-secondary', text, action);
  }

  private addButton(className: string, text: string, action: () => Promise<void> | void): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.textContent = text;
    button.addEventListener('click', () => void this.run(async () => action()));
    this.form.append(button);
    return button;
  }

  showError(message: string): void {
    this.error.textContent = message;
  }

  /** Does one thing at a time, showing what went wrong if it fails. */
  async run(action: () => Promise<void>): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.form.classList.add('busy');
    this.showError('');
    try {
      await action();
    } catch (error) {
      if (!(error instanceof ApiError)) console.error(error);
      this.showError(error instanceof ApiError ? error.message : 'Something went wrong. Please try again.');
    } finally {
      this.busy = false;
      this.form.classList.remove('busy');
    }
  }

  close(): void {
    this.root.remove();
  }
}
