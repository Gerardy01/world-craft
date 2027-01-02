import { openModal } from '../ui/modal';
import './friends.css';

/** A window over the game about other players. What is in it is made again with every change. */
export class FriendDialog {
  /** Aborted when it closes. */
  readonly signal: AbortSignal;
  private readonly closing = new AbortController();
  private readonly dialog = document.createElement('dialog');
  private readonly content = document.createElement('div');
  private readonly problem = document.createElement('p');

  constructor(title: string, parent: HTMLElement = document.body) {
    this.signal = this.closing.signal;
    this.dialog.className = 'friend-dialog';
    this.dialog.ariaLabel = title;
    const heading = document.createElement('h2');
    heading.textContent = title;
    this.content.className = 'friend-content';
    this.problem.className = 'friend-problem';
    this.problem.role = 'status';
    const back = document.createElement('button');
    back.type = 'button';
    back.textContent = 'Back';
    back.addEventListener('click', () => this.close());
    this.dialog.append(heading, this.content, this.problem, back);
    parent.append(this.dialog);
    openModal(this.dialog, () => this.close(), this.signal);
    back.focus();
  }

  /** As large as the screen allows, and the same whatever is in it. */
  makeLarge(): void {
    this.dialog.classList.add('large');
  }

  show(...content: HTMLElement[]): void {
    this.content.replaceChildren(...content);
  }

  /** An empty text takes it away. */
  showProblem = (text: string): void => {
    this.problem.textContent = text;
  };

  close(): void {
    this.closing.abort();
    this.dialog.remove();
  }
}

export function createText(text: string, className = ''): HTMLParagraphElement {
  const paragraph = document.createElement('p');
  paragraph.className = className;
  paragraph.textContent = text;
  return paragraph;
}

export function createHeading(text: string): HTMLElement {
  const heading = document.createElement('h3');
  heading.textContent = text;
  return heading;
}

export function createList(rows: HTMLElement[]): HTMLElement {
  const list = document.createElement('ul');
  list.append(...rows);
  return list;
}

export function createRow(...content: HTMLElement[]): HTMLElement {
  const row = document.createElement('li');
  row.append(...content);
  return row;
}
