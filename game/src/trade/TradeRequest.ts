import './trade.css';

interface TradeRequestActions {
  onAgree: () => void;
  onDecline: () => void;
}

/** Asks whether the player wants to trade with someone, without keeping them from playing. */
export class TradeRequest {
  private readonly root = document.createElement('div');

  constructor(name: string, { onAgree, onDecline }: TradeRequestActions, parent: HTMLElement = document.body) {
    this.root.className = 'trade-request';
    this.root.role = 'alert';
    const text = document.createElement('span');
    text.textContent = `${name} wants to trade`;
    this.root.append(text, this.createButton('No', '', onDecline), this.createButton('Trade', 'main', onAgree));
    parent.append(this.root);
  }

  close(): void {
    this.root.remove();
  }

  private createButton(text: string, className: string, onClick: () => void): HTMLElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.textContent = text;
    button.addEventListener('click', () => {
      // Otherwise the button keeps focus and Space (jump) would press it again.
      button.blur();
      button.disabled = true;
      onClick();
    });
    return button;
  }
}
