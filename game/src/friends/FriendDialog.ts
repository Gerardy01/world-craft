import { openModal } from '../ui/modal';
import './friends.css';

/** A window over the game about friends. What is in it is made again with every change. */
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
